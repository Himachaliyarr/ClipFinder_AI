import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  BarChart3,
  Bookmark,
  Film,
  MoreVertical,
  Pencil,
  Play,
} from "lucide-react";
import api from "../services/apiClient.js";
import PodcastJobProgress, {
  canRestartPodcastJob,
  isPodcastJobActive,
} from "./PodcastJobProgress.jsx";
import {
  getYouTubeSourcePreviewUrl,
  getYouTubeThumbnailUrl,
} from "../utils/youtubePreview.js";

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
  theme = "dark",
  viewMode = "grid",
  canDelete,
  selected,
  busy,
  onOpen,
  onUpdateMetadata,
  onToggleSelection,
  onStop,
  onRestart,
}) {
  const duration = Number(podcast.duration);
  const durationLabel =
    Number.isFinite(duration) && duration > 0
      ? (() => {
          const totalSeconds = Math.floor(duration);
          const hours = Math.floor(totalSeconds / 3600);
          const minutes = Math.floor((totalSeconds % 3600) / 60);
          const seconds = totalSeconds % 60;
          return hours
            ? `${hours}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`
            : `${minutes}:${String(seconds).padStart(2, "0")}`;
        })()
      : "";
  const podcastDate = new Date(podcast.createdAt);
  const createdDate = Number.isFinite(podcastDate.getTime())
    ? `${podcastDate.toLocaleDateString("en-US", {
        month: "short",
        day: "2-digit",
        year: "numeric",
      })} · ${podcastDate.toLocaleTimeString("en-US", {
        hour: "numeric",
        minute: "2-digit",
      })}`
    : "Date unavailable";
  const statusLabels = {
    clips_ready: "Completed",
    transcribed: "Completed",
    downloading: "Processing",
    processing: "Processing",
    queued: "Pending",
    cancelled: "Cancelled",
    failed: "Failed",
  };
  const status = podcast.status || "unknown";
  const statusLabel =
    statusLabels[status] || status.replaceAll("_", " ");
  const uploadedVideoAvailable = (podcast.sourceFiles || []).some(
    (file) => file.kind === "video",
  );
  const hasPreviewableSource =
    Boolean(getYouTubeSourcePreviewUrl(podcast.sourceUrl)) ||
    uploadedVideoAvailable;
  const [previewSource, setPreviewSource] = useState(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState("");
  const previewRequestRef = useRef(null);
  const previewOpen = Boolean(previewSource || previewLoading || previewError);
  const previewTitleId = `podcast-source-preview-title-${podcast._id}`;

  useEffect(() => {
    if (!previewOpen) return undefined;
    const previousBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event) => {
      if (event.key === "Escape") closeSourcePreview();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousBodyOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [previewOpen]);

  useEffect(
    () => () => previewRequestRef.current?.abort(),
    [],
  );

  async function playSourceVideo(event) {
    event.stopPropagation();
    previewRequestRef.current?.abort();
    const controller = new AbortController();
    previewRequestRef.current = controller;
    setPreviewSource(null);
    setPreviewError("");
    setPreviewLoading(true);
    try {
      const youtubeUrl = getYouTubeSourcePreviewUrl(podcast.sourceUrl);
      if (youtubeUrl) {
        setPreviewSource({ type: "youtube", url: youtubeUrl });
        return;
      }
      if (!uploadedVideoAvailable) {
        throw new Error("No previewable source video is available.");
      }
      const { data } = await api.post(
        `/podcasts/${podcast._id}/source-preview`,
        null,
        { signal: controller.signal },
      );
      setPreviewSource({ type: "uploaded", url: data.url });
    } catch (error) {
      if (controller.signal.aborted) return;
      setPreviewError(
        error.response?.data?.error ||
          error.message ||
          "Could not load the source video.",
      );
    } finally {
      if (previewRequestRef.current === controller) {
        previewRequestRef.current = null;
        setPreviewLoading(false);
      }
    }
  }

  function closeSourcePreview() {
    previewRequestRef.current?.abort();
    previewRequestRef.current = null;
    setPreviewSource(null);
    setPreviewError("");
    setPreviewLoading(false);
  }

  function closeMoreMenu(event, callback) {
    event.stopPropagation();
    const menu = event.currentTarget.closest("details");
    if (menu) menu.open = false;
    callback();
  }

  return (
    <article
      className={`podcard recent-podcast-card${viewMode === "list" ? " is-list" : ""}`}
      onClick={() => onOpen(podcast)}
    >
      <div className="podcard-media">
        <PodcastThumbnail podcast={podcast} />
        <span className="podcard-bookmark" aria-hidden="true">
          <Bookmark size={16} fill="currentColor" />
        </span>
        <button
          type="button"
          className="secondary podcard-play"
          aria-label={`Play source video for ${podcast.title}`}
          title={
            hasPreviewableSource
              ? "Play source video"
              : "No source video is available"
          }
          onClick={playSourceVideo}
          disabled={!hasPreviewableSource || previewLoading}
        >
          <Play size={16} fill="currentColor" aria-hidden="true" />
        </button>
        {durationLabel && (
          <span className="podcard-duration">{durationLabel}</span>
        )}
        {canDelete && (
          <label
            className="podcard-select"
            onClick={(event) => event.stopPropagation()}
          >
            <input
              type="checkbox"
              aria-label={`Select ${podcast.title}`}
              checked={selected}
              onChange={() => onToggleSelection(podcast._id)}
            />
          </label>
        )}
      </div>
      <div className="podcard-content">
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
        <div className="podcard-meta-row">
          <span
            className={`status ${status} recent-podcast-status`}
            aria-label={`Status: ${statusLabel}`}
          >
            {statusLabel}
          </span>
          <div
            className="podcard-actions"
            role="group"
            aria-label={`Actions for ${podcast.title}`}
          >
            <button
              type="button"
              className="secondary podcard-action"
              aria-label={`Open ${podcast.title} details`}
              title="Open podcast details"
              onClick={(event) => {
                event.stopPropagation();
                onOpen(podcast);
              }}
            >
              <BarChart3 size={15} aria-hidden="true" />
            </button>
            <details
              className="podcast-organization-edit podcard-organize"
              key={podcast.updatedAt || podcast._id}
              onClick={(event) => event.stopPropagation()}
            >
              <summary
                className="secondary podcard-action"
                aria-label={`Edit ${podcast.title} organization`}
                title="Edit folder and tags"
              >
                <Pencil size={15} aria-hidden="true" />
              </summary>
              <div className="podcard-organization-fields">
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
              </div>
            </details>
            <details
              className="podcard-more"
              onClick={(event) => event.stopPropagation()}
            >
              <summary
                className="secondary podcard-action"
                aria-label={`More actions for ${podcast.title}`}
                title="More actions"
              >
                <MoreVertical size={16} aria-hidden="true" />
              </summary>
              <div className="podcard-more-menu" role="menu">
                <button
                  type="button"
                  className="secondary"
                  role="menuitem"
                  onClick={(event) =>
                    closeMoreMenu(event, () => onOpen(podcast))
                  }
                >
                  Open podcast
                </button>
                {podcast.jobId && isPodcastJobActive(status) && (
                  <button
                    type="button"
                    className="secondary"
                    role="menuitem"
                    disabled={busy}
                    onClick={(event) =>
                      closeMoreMenu(event, () => onStop(podcast._id))
                    }
                  >
                    Stop processing
                  </button>
                )}
                {canRestartPodcastJob(podcast) && (
                  <button
                    type="button"
                    className="secondary"
                    role="menuitem"
                    disabled={busy}
                    onClick={(event) =>
                      closeMoreMenu(event, () => onRestart(podcast._id))
                    }
                  >
                    Restart processing
                  </button>
                )}
              </div>
            </details>
          </div>
        </div>
        <p className="muted podcard-date">{createdDate}</p>
        {(isPodcastJobActive(status) || canRestartPodcastJob(podcast)) && (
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
      </div>
      {previewOpen &&
        createPortal(
          <div className="clip-preview-portal" data-theme={theme}>
            <div
              className="clip-preview-backdrop"
              role="presentation"
              onClick={closeSourcePreview}
            >
              <section
                className="clip-preview-modal"
                role="dialog"
                aria-modal="true"
                aria-labelledby={previewTitleId}
                onClick={(event) => event.stopPropagation()}
              >
                <div className="clip-preview-header">
                  <h3 id={previewTitleId}>
                    {`Source video · ${podcast.title}`}
                  </h3>
                  <button
                    type="button"
                    className="secondary"
                    onClick={closeSourcePreview}
                  >
                    Close preview
                  </button>
                </div>
                {previewLoading ? (
                  <p className="muted" role="status">
                    Loading source video…
                  </p>
                ) : previewError ? (
                  <p className="error" role="alert">
                    {previewError}
                  </p>
                ) : previewSource?.type === "youtube" ? (
                  <>
                    <iframe
                      key={previewSource.url}
                      src={previewSource.url}
                      title={`${podcast.title} source video`}
                      allow="autoplay; encrypted-media; picture-in-picture"
                      allowFullScreen
                      referrerPolicy="strict-origin-when-cross-origin"
                    />
                    <p className="muted">
                      Some YouTube videos may not allow embedded playback.
                    </p>
                  </>
                ) : (
                  <video
                    key={previewSource?.url}
                    src={previewSource?.url}
                    controls
                    autoPlay
                    playsInline
                    aria-label={`${podcast.title} source video`}
                    onError={() =>
                      setPreviewError("The uploaded source video could not be played.")
                    }
                  />
                )}
              </section>
            </div>
          </div>,
          document.body,
        )}
    </article>
  );
}
