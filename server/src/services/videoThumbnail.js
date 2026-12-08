import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import { nanoid } from "nanoid";
import { config } from "../config/settings.js";

const execFileAsync = promisify(execFile);
const thumbnailJobs = new Map();

async function isThumbnailFile(filePath) {
  try {
    const stat = await fs.stat(filePath);
    return stat.isFile() && stat.size > 0;
  } catch (error) {
    if (error.code === "ENOENT") return false;
    throw error;
  }
}

async function generateThumbnail(sourcePath, thumbnailPath) {
  const temporaryPath = `${thumbnailPath}.${nanoid()}.tmp.jpg`;
  try {
    await execFileAsync(
      config.ffmpegPath,
      [
        "-nostdin",
        "-hide_banner",
        "-loglevel",
        "error",
        "-y",
        "-i",
        sourcePath,
        "-frames:v",
        "1",
        "-vf",
        "scale=640:360:force_original_aspect_ratio=increase,crop=640:360",
        "-q:v",
        "5",
        temporaryPath,
      ],
      { windowsHide: true, timeout: 30_000, maxBuffer: 1024 * 1024 },
    );
    if (await isThumbnailFile(thumbnailPath)) return thumbnailPath;
    if (!(await isThumbnailFile(temporaryPath))) {
      throw new Error("FFmpeg did not produce a video thumbnail");
    }
    await fs.rename(temporaryPath, thumbnailPath);
    return thumbnailPath;
  } finally {
    await fs.rm(temporaryPath, { force: true });
  }
}

export async function getVideoThumbnailPath(sourcePath) {
  const resolvedSourcePath = path.resolve(sourcePath);
  const sourceStat = await fs.stat(resolvedSourcePath);
  if (!sourceStat.isFile() || sourceStat.size === 0) {
    throw new Error("Video source file is empty or unavailable");
  }

  const thumbnailPath = `${resolvedSourcePath}.thumbnail.jpg`;
  if (await isThumbnailFile(thumbnailPath)) return thumbnailPath;

  const pendingJob = thumbnailJobs.get(thumbnailPath);
  if (pendingJob) return pendingJob;

  const job = generateThumbnail(resolvedSourcePath, thumbnailPath);
  thumbnailJobs.set(thumbnailPath, job);
  try {
    return await job;
  } finally {
    if (thumbnailJobs.get(thumbnailPath) === job) {
      thumbnailJobs.delete(thumbnailPath);
    }
  }
}
