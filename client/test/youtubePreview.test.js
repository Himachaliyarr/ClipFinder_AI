import test from "node:test";
import assert from "node:assert/strict";
import { getYouTubePreviewUrl } from "../src/utils/youtubePreview.js";

test("builds a bounded embed URL from supported YouTube source URLs", () => {
  const result = new URL(getYouTubePreviewUrl(
    "https://youtu.be/abcdefghijk",
    12.4,
    24.1,
  ));

  assert.equal(result.hostname, "www.youtube-nocookie.com");
  assert.equal(result.pathname, "/embed/abcdefghijk");
  assert.equal(result.searchParams.get("start"), "12");
  assert.equal(result.searchParams.get("end"), "25");
});

test("rejects non-YouTube URLs and invalid preview ranges", () => {
  assert.equal(getYouTubePreviewUrl("https://example.com/abcdefghijk", 1, 2), null);
  assert.equal(getYouTubePreviewUrl("https://youtube.com/watch?v=short", 1, 2), null);
  assert.equal(getYouTubePreviewUrl("https://youtube.com/watch?v=abcdefghijk", 2, 2), null);
});
