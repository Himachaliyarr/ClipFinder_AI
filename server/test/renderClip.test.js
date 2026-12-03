import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { buildSentenceCameraPlan, getAudioCrossfadeCurves, getFinalAudioFilter, getFinalRenderOptions, getProgressPercent, getRenderDimensions, getSpliceTransitions, getVideoFilter, parseFfmpegProgressLine, resolveRenderSources, runFfmpeg } from '../src/services/renderClip.js';

test('parses FFmpeg timestamps and reports clamped whole-percent progress', () => {
  assert.equal(parseFfmpegProgressLine('out_time_us=5000000'), 5);
  assert.equal(parseFfmpegProgressLine('out_time=00:00:07.500'), 7.5);
  assert.equal(parseFfmpegProgressLine('progress=continue'), null);
  assert.equal(getProgressPercent(1, 100), 1);
  assert.equal(getProgressPercent(99.9, 100), 99);
  assert.equal(getProgressPercent(120, 100), 100);
  assert.equal(getProgressPercent(1, 0), null);
});

test('streams whole-percent FFmpeg progress to the render callback', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'render-progress-'));
  try {
    const script = path.join(root, 'fake-ffmpeg.js');
    await fs.writeFile(script, `
      const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
      for (const seconds of [0, 0.25, 0.5, 0.75, 1]) {
        process.stdout.write(\`out_time_us=\${seconds * 1_000_000}\\nprogress=continue\\n\`);
        await delay(10);
      }
    `);
    const updates = [];
    await runFfmpeg(process.execPath, [script, path.join(root, 'output.mp4')], {
      duration: 1,
      onProgress: fraction => updates.push(Math.floor(fraction * 100)),
    });
    assert.deepEqual(updates, [0, 25, 50, 75, 100]);
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});

test('maps supported social formats to even render dimensions', () => {
  assert.deepEqual(getRenderDimensions('9:16'), { width: 1080, height: 1920 });
  assert.deepEqual(getRenderDimensions('1:1'), { width: 1080, height: 1080 });
  assert.deepEqual(getRenderDimensions('16:9'), { width: 1920, height: 1080 });
});

test('rejects unsupported render formats', () => {
  assert.throws(() => getRenderDimensions('4:3'), /Aspect ratio must be/);
});

test('selects delivery codecs for MP4 and ProRes MOV renders', () => {
  assert.equal(getFinalRenderOptions('mp4').extension, 'mp4');
  assert.deepEqual(getFinalRenderOptions('mp4').audioArgs, ['-c:a', 'aac', '-b:a', '160k']);
  assert.equal(getFinalRenderOptions('mov').extension, 'mov');
  assert.deepEqual(getFinalRenderOptions('mov').videoArgs, ['-c:v', 'prores_ks', '-profile:v', '3', '-pix_fmt', 'yuv422p10le']);
  assert.deepEqual(getFinalRenderOptions('mov').audioArgs, ['-c:a', 'pcm_s16le']);
  assert.throws(() => getFinalRenderOptions('avi'), /Output format must be mp4 or mov/);
});

test('selects balanced, J-cut and L-cut audio crossfade curves', () => {
  assert.deepEqual(getAudioCrossfadeCurves(), { first: 'tri', second: 'tri' });
  assert.deepEqual(getAudioCrossfadeCurves('j-cut'), { first: 'tri', second: 'squ' });
  assert.deepEqual(getAudioCrossfadeCurves('l-cut'), { first: 'squ', second: 'tri' });
});

test('builds safe crop filters and optional audio fade/normalization filters', () => {
  assert.equal(getVideoFilter(1080, 1920), 'scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,setsar=1,fps=30');
  assert.equal(getVideoFilter(1080, 1920, true), 'scale=1166:2074:force_original_aspect_ratio=increase,crop=1080:1920,setsar=1,fps=30');
  assert.equal(
    getFinalAudioFilter(20, true),
    'afade=t=in:st=0:d=0.06,afade=t=out:st=19.94:d=0.06,loudnorm=I=-16:TP=-1.5:LRA=11',
  );
  assert.throws(() => getFinalAudioFilter(0), /Audio duration must be positive/);
});

test('crossfades adjacent kept ranges and shortens the transition for very short ranges', () => {
  const composition = getSpliceTransitions([0.8, 0.3, 1.2]);
  assert.deepEqual(composition.transitions.map(transition => transition.duration), [0.1, 0.1]);
  assert.ok(Math.abs(composition.transitions[0].offset - 0.7) < 0.000001);
  assert.ok(Math.abs(composition.transitions[1].offset - 0.9) < 0.000001);
  assert.ok(Math.abs(composition.duration - 2.1) < 0.000001);

  const shortComposition = getSpliceTransitions([0.06, 0.04]);
  assert.equal(shortComposition.transitions[0].duration, 0.02);
  assert.ok(Math.abs(shortComposition.duration - 0.08) < 0.000001);
});

test('builds the edited video plan in sentence order and uses the original camera map', () => {
  const plan = buildSentenceCameraPlan({
    start: 10,
    end: 20,
    sentenceEdits: [
      { start: 15, end: 18 },
      { start: 11, end: 13 },
    ],
    cameraSegments: [{ start: 0, end: 5, speaker: 'host' }],
  }, 'wide.mp4', new Map([['host', 'host.mp4']]));

  assert.deepEqual(plan, [
    { start: 5, end: 8, file: 'wide.mp4' },
    { start: 1, end: 3, file: 'host.mp4' },
  ]);
});

test('builds a sentence plan from saved edits when the stored clip trim is invalid', () => {
  const plan = buildSentenceCameraPlan({
    start: 641,
    end: 640,
    sentenceEdits: [{ start: 706.315, end: 708.955 }],
  }, 'primary-camera.mp4');

  assert.deepEqual(plan, [{
    start: 0,
    end: 708.955 - 706.315,
    file: 'primary-camera.mp4',
  }]);
});

test('uses and caches a downloaded YouTube video when a podcast has no uploaded video', async t => {
  const mediaRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'render-source-test-'));
  t.after(() => fs.rm(mediaRoot, { recursive: true, force: true }));
  let downloadCount = 0;
  const podcast = { _id: 'youtube-podcast', sourceUrl: 'https://www.youtube.com/watch?v=abcdefghijk', sourceFiles: [] };
  const downloadVideo = async (_url, outputPath) => {
    downloadCount += 1;
    await fs.writeFile(outputPath, Buffer.from('video'));
  };

  const first = await resolveRenderSources(podcast, mediaRoot, undefined, downloadVideo);
  const second = await resolveRenderSources(podcast, mediaRoot, undefined, downloadVideo);

  assert.equal(first[0].kind, 'video');
  assert.equal(first[0].path, second[0].path);
  assert.equal(downloadCount, 1);
});

test('prefers an uploaded video over a YouTube source', async t => {
  const mediaRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'render-source-test-'));
  t.after(() => fs.rm(mediaRoot, { recursive: true, force: true }));
  const localVideo = path.join(mediaRoot, 'uploaded.mp4');
  await fs.writeFile(localVideo, Buffer.from('video'));

  const sources = await resolveRenderSources({
    _id: 'uploaded-podcast',
    sourceUrl: 'https://www.youtube.com/watch?v=abcdefghijk',
    sourceFiles: [{ kind: 'video', path: localVideo }],
  }, mediaRoot, undefined, async () => {
    throw new Error('Should use the uploaded video');
  });

  assert.equal(sources[0].path, localVideo);
});
