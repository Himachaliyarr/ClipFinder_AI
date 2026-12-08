import { useState } from "react";
import {
  Activity,
  ArrowDownWideNarrow,
  ArrowRight,
  BarChart3,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Clapperboard,
  Folder,
  Grid2X2,
  List,
  MoreVertical,
  Pencil,
  Plus,
  Search,
  Settings,
  SlidersHorizontal,
  Upload,
  X,
  Youtube,
} from "lucide-react";
import PodcastCard from "../components/PodcastCard.jsx";
import { useWorkspace } from "../context/WorkspaceContext.jsx";

function formatFileSize(bytes) {
  if (bytes < 1024 ** 2) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(1)} GiB`;
  return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
}

function formatDateInput(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

// Dashboard UI receives data and handlers from App; it does not make API requests.
export default function DashboardPage() {
  const [isDraggingFiles, setIsDraggingFiles] = useState(false);
  const [sourceMode, setSourceMode] = useState("upload");
  const [recentView, setRecentView] = useState("grid");
  const [recentSort, setRecentSort] = useState("newest");
  const [recentPageSize, setRecentPageSize] = useState(8);
  const [recentPage, setRecentPage] = useState(1);
  const [recentFiltersOpen, setRecentFiltersOpen] = useState(false);
  const [recentDateRange, setRecentDateRange] = useState("all");
  const { data, actions } = useWorkspace();
  const {
    metrics,
    metricsLoading,
    theme,
    title,
    youtubeUrl,
    sourceKind,
    speakerKey,
    files,
    localMediaDirectoryName,
    localMediaCopyStatus,
    uploadLimits,
    uploadProgress,
    busy,
    podcasts,
    filteredPodcasts,
    allPodcastsSelected,
    selectedPodcastIds,
    canDeletePodcasts,
    podcastSearch,
    podcastStatusFilter,
    podcastDateFrom,
    podcastDateTo,
    projectFolder,
    projectTags,
    folderFilter,
    folderOptions,
    podcastsLoaded,
    podcastsLoadFailed,
    podcastsLoadError,
    showRecentPodcasts,
  } = data;
  const {
    setPodcastSearch,
    setPodcastStatusFilter,
    setPodcastDateFrom,
    setPodcastDateTo,
    setProjectFolder,
    setProjectTags,
    setFolderFilter,
    refreshDashboard,
    setTitle,
    setYoutubeUrl,
    setSourceKind,
    setSpeakerKey,
    setFiles,
    chooseLocalMediaFolder,
    create,
    toggleSelectAllPodcasts,
    deleteSelectedPodcasts,
    open,
    updatePodcastMetadata,
    togglePodcastSelection,
    stopPodcastJob,
    restartPodcastJob,
  } = actions;
  const sortedPodcasts = [...filteredPodcasts].sort((first, second) => {
    if (recentSort === "title") {
      return String(first.title || "").localeCompare(String(second.title || ""));
    }

    const firstDate = new Date(first.createdAt).getTime() || 0;
    const secondDate = new Date(second.createdAt).getTime() || 0;
    return recentSort === "oldest"
      ? firstDate - secondDate
      : secondDate - firstDate;
  });
  const pageCount = Math.max(
    1,
    Math.ceil(sortedPodcasts.length / recentPageSize),
  );
  const activeRecentPage = Math.min(recentPage, pageCount);
  const firstVisiblePodcast = (activeRecentPage - 1) * recentPageSize;
  const visiblePodcasts = sortedPodcasts.slice(
    firstVisiblePodcast,
    firstVisiblePodcast + recentPageSize,
  );
  const pageNumbers = Array.from({ length: Math.min(pageCount, 5) }, (_, index) => {
    const firstPage = Math.max(
      1,
      Math.min(activeRecentPage - 2, pageCount - 4),
    );
    return firstPage + index;
  });

  function changeRecentDateRange(value) {
    setRecentDateRange(value);
    setRecentPage(1);
    if (value === "all") {
      setPodcastDateFrom("");
      setPodcastDateTo("");
      return;
    }
    if (value === "custom") {
      setRecentFiltersOpen(true);
      return;
    }

    const startDate = new Date();
    startDate.setHours(0, 0, 0, 0);
    startDate.setDate(startDate.getDate() - Number(value) + 1);
    setPodcastDateFrom(formatDateInput(startDate));
    setPodcastDateTo("");
  }

  function updateFiles(fileList) {
    setFiles(Array.from(fileList || []));
  }

  function selectSource(mode) {
    if (busy) return;
    setSourceMode(mode);
    if (mode === "upload") setYoutubeUrl("");
    if (mode === "youtube") setFiles([]);
  }

  return (
    <>
      {!showRecentPodcasts && (
        <>
          <section
            className="metricgrid"
            aria-label="Production metrics"
            aria-busy={metricsLoading}
          >
            {metricsLoading && !metrics ? (
              <div
                className="metric-skeletons"
                role="status"
                aria-label="Loading production metrics"
              >
                {Array.from({ length: 5 }, (_, index) => (
                  <span className="metric-skeleton" key={index} />
                ))}
              </div>
            ) : (
              <>
                <article>
                  <small>Podcasts</small>
                  <strong>{metrics?.podcastCount ?? "—"}</strong>
                </article>
                <article>
                  <small>AI clips</small>
                  <strong>{metrics?.clipCount ?? "—"}</strong>
                </article>
                <article>
                  <small>Editor approval</small>
                  <strong>{metrics ? `${metrics.approvalRate}%` : "—"}</strong>
                </article>
                <article>
                  <small>Published views entered</small>
                  <strong>{metrics?.totalViews ?? "—"}</strong>
                </article>
                <article>
                  <small>Average watch time</small>
                  <strong>
                    {metrics ? `${metrics.averageWatchTime}s` : "—"}
                  </strong>
                </article>
              </>
            )}
          </section>
          <section
            className="hero workflow-hero"
            aria-labelledby="workflow-hero-title"
          >
            <div className="workflow-hero-art" aria-hidden="true">
              <img src="/clipfinder-headphones.png" alt="" />
            </div>
            <div className="workflow-hero-copy">
              <h2 id="workflow-hero-title">
                Turn long podcasts into{" "}
                <span>short-form</span> moments.
              </h2>
              <p>
                Extract the best moments, generate engaging clips, and grow
                your content effortlessly.
              </p>
              <a className="hero-cta" href="#new-podcast-form">
                <Plus size={18} strokeWidth={2.5} aria-hidden="true" />
                New Podcast
                <ArrowRight size={17} aria-hidden="true" />
              </a>
            </div>
            <p className="workflow-hero-signoff" aria-hidden="true">
              Create · Clip · Share
            </p>
          </section>
          <section
            className="create upload-panel workspace-new-podcast"
            id="new-podcast-form"
            aria-labelledby="new-podcast-heading"
          >
            <div className="upload-panel-heading new-podcast-header">
              <div className="new-podcast-heading-copy">
                <div className="new-podcast-title-row">
                  <span className="new-podcast-heading-icon" aria-hidden="true">
                    <Activity size={25} />
                  </span>
                  <div>
                    <h3 id="new-podcast-heading">New Podcast</h3>
                    <p>Upload your podcast or paste a link to get started.</p>
                  </div>
                </div>
              </div>
            </div>
            <div className="upload-controls new-podcast-controls">
              <div className="new-podcast-project-fields">
                <label className="new-podcast-field">
                  <span>Podcast name <b aria-hidden="true">*</b></span>
                  <input
                    aria-label="Podcast name"
                    aria-required="true"
                    value={title ?? ""}
                    onChange={(event) => setTitle(event.target.value)}
                    placeholder="e.g. Episode 12 — Creator Stories"
                  />
                </label>
                <label className="new-podcast-field">
                  <span>Tags (optional)</span>
                  <input
                    aria-label="Tags (optional, comma separated)"
                    maxLength="819"
                    value={projectTags}
                    onChange={(event) => setProjectTags(event.target.value)}
                    placeholder="e.g. launch, Hindi"
                  />
                </label>
              </div>
              <div
                className="new-podcast-source-options"
                role="group"
                aria-label="Choose a source"
              >
                <button
                  type="button"
                  className={`new-podcast-source-card${
                    sourceMode === "upload" ? " is-active" : ""
                  }`}
                  aria-pressed={sourceMode === "upload"}
                  onClick={() => selectSource("upload")}
                  disabled={busy}
                >
                  <span className="new-podcast-source-icon upload">
                    <Upload size={24} aria-hidden="true" />
                  </span>
                  <span className="new-podcast-source-copy">
                    <strong>Upload File</strong>
                    <small>Drag &amp; drop or click to upload</small>
                  </span>
                  {sourceMode === "upload" && (
                    <span
                      className="new-podcast-source-selected"
                      aria-hidden="true"
                    >
                      <Check size={14} />
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  className={`new-podcast-source-card${
                    sourceMode === "youtube" ? " is-active" : ""
                  }`}
                  aria-pressed={sourceMode === "youtube"}
                  onClick={() => selectSource("youtube")}
                  disabled={busy}
                >
                  <span className="new-podcast-source-icon youtube">
                    <Youtube size={24} aria-hidden="true" />
                  </span>
                  <span className="new-podcast-source-copy">
                    <strong>YouTube Link</strong>
                    <small>Paste YouTube URL</small>
                  </span>
                  {sourceMode === "youtube" && (
                    <span
                      className="new-podcast-source-selected"
                      aria-hidden="true"
                    >
                      <Check size={14} />
                    </span>
                  )}
                </button>
              </div>
              <div
                className="new-podcast-source-panel"
                role="region"
                aria-label={
                  sourceMode === "youtube" ? "YouTube link" : "Upload file"
                }
              >
                {sourceMode === "youtube" ? (
                  <div className="new-podcast-youtube-panel">
                    <Youtube size={28} aria-hidden="true" />
                    <label>
                      <span>Paste YouTube URL</span>
                      <input
                        type="url"
                        aria-label="YouTube link"
                        value={youtubeUrl ?? ""}
                        onChange={(event) => setYoutubeUrl(event.target.value)}
                        placeholder="https://youtube.com/watch?v=..."
                      />
                    </label>
                  </div>
                ) : (
                  <>
                    <label className="upload-dropzone-field">
                      <div
                        className={`upload-dropzone new-podcast-dropzone${isDraggingFiles ? " is-dragging" : ""}`}
                        onDragEnter={(event) => {
                          event.preventDefault();
                          setIsDraggingFiles(true);
                        }}
                        onDragOver={(event) => event.preventDefault()}
                        onDragLeave={(event) => {
                          if (
                            !event.currentTarget.contains(event.relatedTarget)
                          )
                            setIsDraggingFiles(false);
                        }}
                        onDrop={(event) => {
                          event.preventDefault();
                          setIsDraggingFiles(false);
                          updateFiles(event.dataTransfer.files);
                        }}
                      >
                        <Upload size={28} aria-hidden="true" />
                        <span>
                          Drag and drop your file here, or click to{" "}
                          <strong>browse</strong>
                        </span>
                        <input
                          type="file"
                          multiple
                          accept="video/*,audio/*"
                          aria-label="Select audio or video files"
                          onChange={(event) => updateFiles(event.target.files)}
                        />
                      </div>
                      {files.length > 0 && (
                        <ul
                          className="selected-upload-files"
                          aria-live="polite"
                        >
                          {files.map((file, index) => (
                            <li key={`${file.name}-${file.size}-${index}`}>
                              <span>{file.name}</span>
                              <small>{formatFileSize(file.size)}</small>
                            </li>
                          ))}
                        </ul>
                      )}
                    </label>
                    <p className="new-podcast-file-note">
                      {uploadLimits ? (
                        <>
                          Supports MP4, MP3, WAV, etc. · Up to{" "}
                          {uploadLimits.maxFiles} files,{" "}
                          {formatFileSize(
                            uploadLimits.maxResumableFileBytes ||
                              uploadLimits.maxFileBytes,
                          )}{" "}
                          each.
                        </>
                      ) : (
                        "Supports MP4, MP3, WAV, etc."
                      )}
                    </p>
                  </>
                )}
              </div>
              <details className="upload-advanced new-podcast-advanced">
                <summary>
                  <Settings size={19} aria-hidden="true" />
                  <span>Advanced Options</span>
                </summary>
                <div className="upload-group-fields new-podcast-advanced-fields">
                  {sourceMode === "upload" && (
                    <>
                      <label>
                        <span>Source type</span>
                        <select
                          aria-label="Source type"
                          value={sourceKind}
                          onChange={(event) =>
                            setSourceKind(event.target.value)
                          }
                        >
                          <option value="video">Camera video</option>
                          <option value="audio">Speaker mic track</option>
                          <option value="mix">Master mix audio</option>
                        </select>
                      </label>
                      <label>
                        <span>Speaker key (optional for master mix)</span>
                        <input
                          aria-label="Speaker key (optional for master mix)"
                          value={speakerKey ?? ""}
                          onChange={(event) =>
                            setSpeakerKey(event.target.value)
                          }
                          placeholder="e.g. host_a"
                        />
                      </label>
                    </>
                  )}
                  <label>
                    <span>
                      Project folder <small>(client, show, campaign)</small>
                    </span>
                    <input
                      maxLength="100"
                      value={projectFolder}
                      onChange={(event) => setProjectFolder(event.target.value)}
                      placeholder="e.g. Client A / Season 2"
                    />
                  </label>
                  <div className="local-media-destination">
                    <button
                      type="button"
                      className="secondary"
                      onClick={chooseLocalMediaFolder}
                      disabled={busy}
                    >
                      Choose local save folder (optional)
                    </button>
                    <span className="muted">
                      {localMediaDirectoryName ||
                        "Local copy is optional; uploads still go to the workspace."}
                    </span>
                  </div>
                </div>
              </details>
              <div className="upload-submit-row new-podcast-submit-row">
                <button
                  className="upload-submit"
                  onClick={create}
                  disabled={
                    busy ||
                    !title ||
                    (!files.length && !youtubeUrl.trim()) ||
                    (files.length && youtubeUrl.trim())
                  }
                >
                  <ArrowRight size={18} aria-hidden="true" />
                  {busy
                    ? uploadProgress
                      ? "Uploading…"
                      : "Starting transcription…"
                    : youtubeUrl.trim()
                      ? "Transcribe YouTube link"
                      : "Upload & transcribe"}
                </button>
                {localMediaCopyStatus && (
                  <p className="muted" role="status" aria-live="polite">
                    {localMediaCopyStatus}…
                  </p>
                )}
              </div>
              {busy && !uploadProgress && (
                <div
                  className="upload-transfer-progress"
                  role="status"
                  aria-live="polite"
                >
                  <span>
                    {youtubeUrl.trim()
                      ? "Sending your YouTube link…"
                      : "Preparing your upload…"}
                  </span>
                </div>
              )}
              {uploadProgress && (
                <div
                  className="upload-transfer-progress"
                  role="status"
                  aria-live="polite"
                >
                  <span>
                    Uploading {uploadProgress.fileName} ·{" "}
                    {Math.floor(uploadProgress.loaded / 1024 ** 2)} /{" "}
                    {Math.ceil(uploadProgress.total / 1024 ** 2)} MiB ·{" "}
                    {uploadProgress.total > 0
                      ? Math.min(
                          100,
                          Math.floor(
                            (uploadProgress.loaded / uploadProgress.total) *
                              100,
                          ),
                        )
                      : 0}
                    %
                  </span>
                  <progress
                    max={uploadProgress.total}
                    value={uploadProgress.loaded}
                    aria-label="Video upload progress"
                  />
                </div>
              )}
            </div>
          </section>
        </>
      )}
      {showRecentPodcasts && (
        <section
          id="recent-podcasts-section"
          className="podcast-library"
          aria-labelledby="recent-podcasts-heading"
        >
          <div className="library-heading">
            <div>
              <h3 id="recent-podcasts-heading">Recent podcasts</h3>
              <p className="muted">
                {podcastsLoaded
                  ? `${filteredPodcasts.length} podcasts`
                  : "Loading podcasts..."}
              </p>
            </div>
          </div>
          <div className="recent-podcast-toolbar" role="search">
            <div className="recent-view-toggle" role="group" aria-label="Podcast view">
              <button
                type="button"
                className={`secondary recent-view-button${recentView === "grid" ? " is-active" : ""}`}
                aria-pressed={recentView === "grid"}
                onClick={() => setRecentView("grid")}
              >
                <Grid2X2 size={15} aria-hidden="true" />
                Grid
              </button>
              <button
                type="button"
                className={`secondary recent-view-button${recentView === "list" ? " is-active" : ""}`}
                aria-pressed={recentView === "list"}
                onClick={() => setRecentView("list")}
              >
                <List size={15} aria-hidden="true" />
                List
              </button>
            </div>
            <label className="podcast-search recent-search">
              <Search size={17} aria-hidden="true" />
              <input
                type="search"
                value={podcastSearch}
                onChange={(event) => {
                  setPodcastSearch(event.target.value);
                  setRecentPage(1);
                }}
                placeholder="Search podcasts..."
                aria-label="Search podcast titles and tags"
              />
              {podcastSearch && (
                <button
                  type="button"
                  className="clear-search"
                  onClick={() => {
                    setPodcastSearch("");
                    setRecentPage(1);
                  }}
                  aria-label="Clear podcast search"
                >
                  <X size={16} />
                </button>
              )}
            </label>
            <label className="recent-select-control">
              <CalendarDays size={15} aria-hidden="true" />
              <select
                value={recentDateRange}
                onChange={(event) => changeRecentDateRange(event.target.value)}
                aria-label="Filter podcasts by date"
              >
                <option value="all">All dates</option>
                <option value="7">Last 7 days</option>
                <option value="30">Last 30 days</option>
                <option value="90">Last 90 days</option>
                <option value="custom">Custom range</option>
              </select>
            </label>
            <label className="recent-select-control">
              <Check size={15} aria-hidden="true" />
              <select
                value={podcastStatusFilter}
                onChange={(event) => {
                  setPodcastStatusFilter(event.target.value);
                  setRecentPage(1);
                }}
                aria-label="Filter podcasts by status"
              >
                <option value="all">All statuses</option>
                <option value="downloading">Downloading</option>
                <option value="queued">Queued</option>
                <option value="processing">Processing</option>
                <option value="transcribed">Transcribed</option>
                <option value="clips_ready">Clips ready</option>
                <option value="failed">Failed</option>
                <option value="cancelled">Cancelled</option>
              </select>
            </label>
            <label className="recent-select-control">
              <Folder size={15} aria-hidden="true" />
              <select
                value={folderFilter}
                onChange={(event) => {
                  setFolderFilter(event.target.value);
                  setRecentPage(1);
                }}
                aria-label="Filter podcasts by folder"
              >
                <option value="all">All folders</option>
                <option value="">Unfiled</option>
                {folderOptions.map((folder) => (
                  <option value={folder} key={folder}>
                    {folder}
                  </option>
                ))}
              </select>
            </label>
            <label className="recent-select-control recent-sort-control">
              <ArrowDownWideNarrow size={15} aria-hidden="true" />
              <select
                value={recentSort}
                onChange={(event) => {
                  setRecentSort(event.target.value);
                  setRecentPage(1);
                }}
                aria-label="Sort podcasts"
              >
                <option value="newest">Sort: Newest</option>
                <option value="oldest">Sort: Oldest</option>
                <option value="title">Sort: Title</option>
              </select>
            </label>
            <button
              type="button"
              className="secondary recent-filter-toggle"
              aria-expanded={recentFiltersOpen}
              aria-controls="recent-podcast-extra-filters"
              onClick={() => setRecentFiltersOpen((open) => !open)}
            >
              <SlidersHorizontal size={15} aria-hidden="true" />
              Filters
            </button>
          </div>
          {recentFiltersOpen && (
            <div
              className="recent-podcast-filter-panel"
              id="recent-podcast-extra-filters"
              aria-label="Additional podcast filters"
            >
              <label className="recent-filter-field">
                <span>From date</span>
                <input
                  type="date"
                  value={podcastDateFrom}
                  max={podcastDateTo || undefined}
                  onChange={(event) => {
                    setRecentDateRange("custom");
                    setPodcastDateFrom(event.target.value);
                    setRecentPage(1);
                  }}
                  aria-label="Filter podcasts created from date"
                />
              </label>
              <label className="recent-filter-field">
                <span>To date</span>
                <input
                  type="date"
                  value={podcastDateTo}
                  min={podcastDateFrom || undefined}
                  onChange={(event) => {
                    setRecentDateRange("custom");
                    setPodcastDateTo(event.target.value);
                    setRecentPage(1);
                  }}
                  aria-label="Filter podcasts created until date"
                />
              </label>
              {canDeletePodcasts && podcasts.length > 0 && (
                <label className="select-all-podcasts">
                  <input
                    type="checkbox"
                    checked={allPodcastsSelected}
                    onChange={toggleSelectAllPodcasts}
                    disabled={!filteredPodcasts.length || busy}
                  />
                  Select all filtered
                </label>
              )}
              {selectedPodcastIds.length > 0 && (
                <div className="selection-actions" role="group" aria-label="Selected podcasts">
                  <span className="muted">
                    {selectedPodcastIds.length} selected
                  </span>
                  {canDeletePodcasts && (
                    <button
                      className="secondary"
                      onClick={deleteSelectedPodcasts}
                      disabled={busy}
                    >
                      {busy ? "Deleting…" : "Delete selected"}
                    </button>
                  )}
                </div>
              )}
              <button
                type="button"
                className="secondary recent-clear-filters"
                onClick={() => {
                  setPodcastSearch("");
                  setPodcastStatusFilter("all");
                  setFolderFilter("all");
                  setPodcastDateFrom("");
                  setPodcastDateTo("");
                  setRecentDateRange("all");
                  setRecentPage(1);
                }}
              >
                Clear filters
              </button>
            </div>
          )}
          {!podcastsLoaded ? (
            <div
              className="cards podcast-skeletons"
              role="status"
              aria-label="Loading podcasts"
            >
              {Array.from({ length: 3 }, (_, index) => (
                <div className="podcast-skeleton" key={index} />
              ))}
            </div>
          ) : podcastsLoadFailed ? (
            <div className="empty-state" role="status">
              <h4>Couldn’t load podcasts</h4>
              <p className="muted">
                {podcastsLoadError || "Check your connection, then try again."}
              </p>
              <button className="secondary" onClick={refreshDashboard}>
                Retry
              </button>
            </div>
          ) : podcasts.length === 0 ? (
            <div className="empty-state">
              <span className="empty-state-icon">
                <Clapperboard size={24} />
              </span>
              <h4>No podcasts yet</h4>
              <p className="muted">
                Create your first project to start turning long recordings into
                short clips.
              </p>
              <a className="empty-state-link" href="#new-podcast-form">
                Create your first podcast
              </a>
            </div>
          ) : filteredPodcasts.length === 0 ? (
            <div className="empty-state">
              <span className="empty-state-icon">
                <Search size={22} />
              </span>
              <h4>No matching podcasts</h4>
              <p className="muted">Try another title or status filter.</p>
              <button
                className="secondary"
                onClick={() => {
                  setPodcastSearch("");
                  setPodcastStatusFilter("all");
                  setFolderFilter("all");
                  setPodcastDateFrom("");
                  setPodcastDateTo("");
                  setRecentDateRange("all");
                  setRecentPage(1);
                }}
              >
                Clear filters
              </button>
            </div>
          ) : (
            <>
              <div
                className={`cards recent-podcast-cards${recentView === "list" ? " is-list" : ""}`}
                aria-live="polite"
              >
                {visiblePodcasts.map((podcast) => (
                  <PodcastCard
                    key={podcast._id}
                    podcast={podcast}
                    theme={theme}
                    viewMode={recentView}
                    canDelete={canDeletePodcasts}
                    selected={selectedPodcastIds.includes(podcast._id)}
                    busy={busy}
                    onOpen={open}
                    onUpdateMetadata={updatePodcastMetadata}
                    onToggleSelection={togglePodcastSelection}
                    onStop={stopPodcastJob}
                    onRestart={restartPodcastJob}
                  />
                ))}
              </div>
              <nav
                className="recent-podcast-pagination"
                aria-label="Recent podcast pages"
              >
                <p className="muted">
                  Showing {firstVisiblePodcast + 1}–
                  {Math.min(
                    firstVisiblePodcast + recentPageSize,
                    sortedPodcasts.length,
                  )}{" "}
                  of {sortedPodcasts.length} podcasts
                </p>
                <div className="recent-pagination-controls">
                  <button
                    type="button"
                    className="secondary recent-page-button"
                    aria-label="Previous page"
                    onClick={() =>
                      setRecentPage((page) => Math.max(1, page - 1))
                    }
                    disabled={activeRecentPage === 1}
                  >
                    <ChevronLeft size={16} aria-hidden="true" />
                  </button>
                  {pageNumbers.map((page) => (
                    <button
                      type="button"
                      className={`secondary recent-page-button${activeRecentPage === page ? " is-active" : ""}`}
                      key={page}
                      aria-label={`Page ${page}`}
                      aria-current={activeRecentPage === page ? "page" : undefined}
                      onClick={() => setRecentPage(page)}
                    >
                      {page}
                    </button>
                  ))}
                  <button
                    type="button"
                    className="secondary recent-page-button"
                    aria-label="Next page"
                    onClick={() =>
                      setRecentPage((page) => Math.min(pageCount, page + 1))
                    }
                    disabled={activeRecentPage === pageCount}
                  >
                    <ChevronRight size={16} aria-hidden="true" />
                  </button>
                  <label className="recent-page-size">
                    <span>Show</span>
                    <select
                      value={recentPageSize}
                      onChange={(event) => {
                        setRecentPageSize(Number(event.target.value));
                        setRecentPage(1);
                      }}
                      aria-label="Podcasts per page"
                    >
                      <option value="8">8</option>
                      <option value="16">16</option>
                      <option value="24">24</option>
                    </select>
                  </label>
                </div>
              </nav>
            </>
          )}
        </section>
      )}
    </>
  );
}
