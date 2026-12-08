import test from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { config } from "../src/config/settings.js";
import { getVideoThumbnailPath } from "../src/services/videoThumbnail.js";

const execFileAsync = promisify(execFile);
const mediaToolsAvailable = await Promise.all(
  [config.ffmpegPath, config.ffprobePath].map((binary) =>
    execFileAsync(binary, ["-version"], {
      windowsHide: true,
      timeout: 10_000,
      maxBuffer: 1024 * 1024,
    }).then(
      () => true,
      () => false,
    ),
  ),
).then((results) => results.every(Boolean));

test(
  "generates and reuses a landscape thumbnail for an uploaded video",
  { skip: !mediaToolsAvailable && "FFmpeg and FFprobe are unavailable" },
  async () => {
    const directory = await fs.mkdtemp(path.join(os.tmpdir(), "clipfinder-thumbnail-"));
    const sourcePath = path.join(directory, "source.mp4");
    try {
      await execFileAsync(
        config.ffmpegPath,
        [
          "-nostdin",
          "-hide_banner",
          "-loglevel",
          "error",
          "-y",
          "-f",
          "lavfi",
          "-i",
          "color=c=red:s=320x240:r=8:d=1",
          "-c:v",
          "mpeg4",
          sourcePath,
        ],
        { windowsHide: true, timeout: 30_000, maxBuffer: 1024 * 1024 },
      );

      const [firstPath, concurrentPath] = await Promise.all([
        getVideoThumbnailPath(sourcePath),
        getVideoThumbnailPath(sourcePath),
      ]);
      assert.equal(firstPath, concurrentPath);

      const { stdout } = await execFileAsync(
        config.ffprobePath,
        [
          "-v",
          "error",
          "-select_streams",
          "v:0",
          "-show_entries",
          "stream=width,height",
          "-of",
          "csv=s=x:p=0",
          firstPath,
        ],
        { windowsHide: true, timeout: 30_000, maxBuffer: 1024 * 1024 },
      );
      assert.equal(stdout.trim(), "640x360");
      assert.equal(await getVideoThumbnailPath(sourcePath), firstPath);
    } finally {
      await fs.rm(directory, { recursive: true, force: true });
    }
  },
);
