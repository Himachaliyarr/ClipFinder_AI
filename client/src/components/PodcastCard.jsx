import { useEffect, useRef, useState } from "react";
import { Film } from "lucide-react";
import api from "../services/apiClient.js";
import PodcastJobProgress, {
  canRestartPodcastJob,
  isPodcastJobActive,
} from "./PodcastJobProgress.jsx";
import { getYouTubeThumbnailUrl } from "../utils/youtubePreview.js";

function PodcastThumbnail({ podcast }) {
  const containerRef = useRef(null);
  const videoFiles = (podcast.sourceFiles || []).filter(
    (file) => file.kind === "video",
  );
  const youtubeThumbnailUrl = getYouTubeThumbnailUrl(podcast.sourceUrl);
  const hasUploadedVideo = videoFiles.length > 0 && !youtubeThumbnailUrl;
  const localThumbnailKey = `${podcast._id}:${podcast.updatedAt || ""}:${videoFiles
    .map((file) => `${file.originalName || ""}:${file.size || 0}`)
    .join("|")}`;
  const [requestedThumbnailKey, setRequestedThumbnailKey] = useState(null);
  const [uploadedThumbnail, setUploadedThumbnail] = useState(null);
  const [failedThumbnailUrl, setFailedThumbnailUrl] = useState(null);

  useEffect(() => {
    if (!hasUploadedVideo || requestedThumbnailKey === localThumbnailKey) return;
    const element = containerRef.current;
    if (!element || typeof IntersectionObserver === "undefined") {
      setRequestedThumbnailKey(localThumbnailKey);
      return;
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setRequestedThumbnailKey(localThumbnailKey);
          observer.disconnect();
        }
      },
      { rootMargin: "160px" },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [hasUploadedVideo, localThumbnailKey, requestedThumbnailKey]);

  useEffect(() => {
    if (!hasUploadedVideo || requestedThumbnailKey !== localThumbnailKey) return;
    const controller = new AbortController();
    let active = true;
    let objectUrl;

    api
      .get(`/podcasts/${podcast._id}/thumbnail`, {
        responseType: "blob",
        signal: controller.signal,
      })
      .then(({ data }) => {
        objectUrl = URL.createObjectURL(data);
        if (active) setUploadedThumbnail({ key: localThumbnailKey, url: objectUrl });
        else URL.revokeObjectURL(objectUrl);
      })
      .catch(() => {
        if (active) setUploadedThumbnail({ key: localThumbnailKey, url: null });
      });

    return () => {
      active = false;
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [
    hasUploadedVideo,
    localThumbnailKey,
    podcast._id,
    requestedThumbnailKey,
  ]);

  const thumbnailUrl =
    youtubeThumbnailUrl ||
    (uploadedThumbnail?.key === localThumbnailKey
      ? uploadedThumbnail.url
      : null);
  const showThumbnail = thumbnailUrl && failedThumbnailUrl !== thumbnailUrl;

  return (
    <div
      ref={containerRef}
      className="podcard-thumbnail"
      aria-hidden="true"
    >
      <Film size={24} />
      {showThumbnail && (
        <img
          key={thumbnailUrl}
          src={thumbnailUrl}
          alt=""
          loading="lazy"
          decoding="async"
          onError={() => setFailedThumbnailUrl(thumbnailUrl)}
        />
      )}
    </div>
  );
}

// A card owns only the rendering and selection behavior for one podcast.
export default function PodcastCard({
  podcast,
  canDelete,
  selected,
  busy,
  onOpen,
  onUpdateMetadata,
  onToggleSelection,
  onStop,
  onRestart,
}) {
  return (
    <article className="podcard" onClick={() => onOpen(podcast)}>
      <PodcastThumbnail podcast={podcast} />
      {canDelete && (
        <label onClick={(event) => event.stopPropagation()}>
          <input
            type="checkbox"
            aria-label={`Select ${podcast.title}`}
            checked={selected}
            onChange={() => onToggleSelection(podcast._id)}
            style={{
              width: 18,
              height: 18,
              padding: 0,
              accentColor: "#c79b41",
            }}
          />
          Select
        </label>
      )}
      <h3>
        <button
          type="button"
          className="podcard-title"
          onClick={(event) => {
            event.stopPropagation();
            onOpen(podcast);
          }}
        >
          {podcast.title}
        </button>
      </h3>
      <details
        className="podcast-organization-edit"
        key={podcast.updatedAt || podcast._id}
        onClick={(event) => event.stopPropagation()}
      >
        <summary onClick={(event) => event.stopPropagation()}>Organize</summary>
        <label>
          <span>Folder</span>
          <input
            maxLength="100"
            defaultValue={podcast.folder || ""}
            aria-label={`Folder for ${podcast.title}`}
            onBlur={(event) => {
              const folder = event.target.value.trim();
              if (folder !== (podcast.folder || ""))
                onUpdateMetadata(podcast, { folder });
            }}
          />
        </label>
        <label>
          <span>Tags</span>
          <input
            maxLength="200"
            defaultValue={(podcast.tags || []).join(", ")}
            aria-label={`Tags for ${podcast.title}`}
            onBlur={(event) => {
              const tags = event.target.value
                .split(",")
                .map((tag) => tag.trim())
                .filter(Boolean);
              if (JSON.stringify(tags) !== JSON.stringify(podcast.tags || []))
                onUpdateMetadata(podcast, { tags });
            }}
          />
        </label>
      </details>
      <span
        className={`status ${podcast.status}`}
        aria-label={`Status: ${podcast.status.replace("_", " ")}`}
      >
        {podcast.status.replace("_", " ")}
      </span>
      <p className="muted">{new Date(podcast.createdAt).toLocaleString()}</p>
      {(podcast.jobId ||
        isPodcastJobActive(podcast.status) ||
        canRestartPodcastJob(podcast)) && (
        <PodcastJobProgress
          podcast={podcast}
          busy={busy}
          onStop={(event) => {
            event.stopPropagation();
            onStop(podcast._id);
          }}
          onRestart={(event) => {
            event.stopPropagation();
            onRestart(podcast._id);
          }}
          compact
        />
      )}
    </article>
  );
}
