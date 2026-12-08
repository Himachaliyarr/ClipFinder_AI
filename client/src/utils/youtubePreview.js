const YOUTUBE_HOSTS = new Set([
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "music.youtube.com",
  "youtu.be",
  "www.youtu.be",
]);
const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;

function getYouTubeVideoId(sourceUrl) {
  let url;
  try {
    url = new URL(sourceUrl);
  } catch {
    return null;
  }

  const host = url.hostname.toLowerCase();
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.port ||
    !YOUTUBE_HOSTS.has(host)
  ) {
    return null;
  }

  const videoId = host.endsWith("youtu.be")
    ? url.pathname.split("/").filter(Boolean)[0]
    : url.pathname === "/watch"
      ? url.searchParams.get("v")
      : url.pathname.match(/^\/(?:shorts|live|embed)\/([^/]+)\/?$/)?.[1];
  if (!videoId || !YOUTUBE_ID.test(videoId)) return null;
  return videoId;
}

export function getYouTubeThumbnailUrl(sourceUrl) {
  const videoId = getYouTubeVideoId(sourceUrl);
  return videoId ? `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg` : null;
}

export function getYouTubeSourcePreviewUrl(sourceUrl) {
  const videoId = getYouTubeVideoId(sourceUrl);
  if (!videoId) return null;

  const embedUrl = new URL(`https://www.youtube-nocookie.com/embed/${videoId}`);
  embedUrl.searchParams.set("autoplay", "1");
  embedUrl.searchParams.set("playsinline", "1");
  embedUrl.searchParams.set("rel", "0");
  return embedUrl.toString();
}

export function getYouTubePreviewUrl(sourceUrl, start, end) {
  if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end <= start) {
    return null;
  }

  const videoId = getYouTubeVideoId(sourceUrl);
  if (!videoId) return null;

  const embedUrl = new URL(`https://www.youtube-nocookie.com/embed/${videoId}`);
  embedUrl.searchParams.set("start", String(Math.floor(start)));
  embedUrl.searchParams.set("end", String(Math.ceil(end)));
  embedUrl.searchParams.set("autoplay", "1");
  embedUrl.searchParams.set("playsinline", "1");
  embedUrl.searchParams.set("rel", "0");
  return embedUrl.toString();
}
