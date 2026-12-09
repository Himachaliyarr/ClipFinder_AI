import test from 'node:test';
import assert from 'node:assert/strict';
import { formatYouTubeDlError, normalizeYouTubeUrl, parseYouTubeAudioInfo, youtubeAudioUrlOptions, youtubeVideoDownloadOptions } from '../src/services/youtube.js';

test('accepts supported YouTube video URLs and rejects other hosts', () => {
  assert.equal(
    normalizeYouTubeUrl('https://youtu.be/abcdefghijk?t=30'),
    'https://www.youtube.com/watch?v=abcdefghijk',
  );
  assert.equal(normalizeYouTubeUrl('https://example.com/watch?v=abcdefghijk'), null);
});

test('requests YouTube audio metadata without downloading media', () => {
  const options = youtubeAudioUrlOptions();

  assert.equal(options.format, 'bestaudio/best');
  assert.equal(options.dumpSingleJson, true);
  assert.equal(options.noDownload, true);
  assert.equal(options.noPlaylist, true);
  assert.equal(options.jsRuntimes, 'node');
  assert.equal('output' in options, false);
});

test('extracts a validated audio stream URL and duration from YouTube metadata', () => {
  assert.deepEqual(parseYouTubeAudioInfo(JSON.stringify({
    duration: 3600,
    requested_downloads: [{ url: 'https://r1---sn.googlevideo.com/audio' }],
  })), {
    audioUrl: 'https://r1---sn.googlevideo.com/audio',
    duration: 3600,
  });
  assert.throws(() => parseYouTubeAudioInfo(JSON.stringify({
    url: 'https://example.com/audio',
  })), /supported audio stream URL/);
});

test('surfaces yt-dlp stderr while redacting URL query strings', () => {
  const message = formatYouTubeDlError({
    message: 'yt-dlp failed',
    stderr: 'ERROR: https://example.com/watch?v=video&token=secret\nTry again',
  }, 'YouTube video download');

  assert.match(message, /ERROR:/);
  assert.match(message, /Try again/);
  assert.doesNotMatch(message, /secret/);
});

test('configures a single-video YouTube download for local rendering', () => {
  const options = youtubeVideoDownloadOptions('source.mp4');

  assert.equal(options.output, 'source.mp4');
  assert.equal(options.format, 'bestvideo[ext=mp4]+bestaudio[ext=m4a]/bestvideo+bestaudio/best');
  assert.equal(options.mergeOutputFormat, 'mp4');
  assert.equal(options.noPlaylist, true);
  assert.equal(options.jsRuntimes, 'node');
});
