import { useRef, useState } from "react";

const INITIAL_BUFFER_SECONDS = 4;

function getBufferedAhead(video) {
  for (let index = 0; index < video.buffered.length; index += 1) {
    const start = video.buffered.start(index);
    const end = video.buffered.end(index);
    if (start <= video.currentTime && video.currentTime <= end) {
      return end - video.currentTime;
    }
  }
  return 0;
}

export default function BufferedVideo({
  src,
  ariaLabel,
  onLoadedMetadata,
  onTimeUpdate,
  onError,
}) {
  const videoRef = useRef(null);
  const autoStartAttemptedRef = useRef(false);
  const [ready, setReady] = useState(false);
  const [buffering, setBuffering] = useState(true);
  const [playbackError, setPlaybackError] = useState("");

  function startWhenBuffered(canPlayNow = false) {
    const video = videoRef.current;
    if (
      !video ||
      video.seeking ||
      autoStartAttemptedRef.current ||
      !Number.isFinite(video.duration) ||
      !video.paused
    ) {
      return;
    }
    const remaining = video.duration - video.currentTime;
    const requiredBuffer = Math.min(INITIAL_BUFFER_SECONDS, remaining);
    if (
      remaining <= 0 ||
      (!canPlayNow && getBufferedAhead(video) < requiredBuffer)
    ) {
      return;
    }

    autoStartAttemptedRef.current = true;
    setReady(true);
    setBuffering(false);
    video.play().then(
      () => setPlaybackError(""),
      (error) => {
        if (error.name !== "AbortError") {
          setPlaybackError("Press play to start video playback.");
        }
      },
    );
  }

  function handleError(event) {
    setBuffering(false);
    onError?.(event);
  }

  return (
    <>
      <video
        ref={videoRef}
        src={src}
        aria-label={ariaLabel}
        controls={ready}
        preload="auto"
        playsInline
        onLoadedMetadata={(event) => {
          onLoadedMetadata?.(event);
          startWhenBuffered();
        }}
        onCanPlay={() => startWhenBuffered(true)}
        onLoadedData={() => startWhenBuffered(true)}
        onProgress={startWhenBuffered}
        onSeeked={startWhenBuffered}
        onTimeUpdate={(event) => {
          onTimeUpdate?.(event);
          startWhenBuffered();
        }}
        onWaiting={() => setBuffering(true)}
        onPlaying={() => {
          setBuffering(false);
          setPlaybackError("");
        }}
        onError={handleError}
      />
      {buffering && (
        <p className="muted" role="status">
          Buffering video…
        </p>
      )}
      {playbackError && (
        <p className="muted" role="status">
          {playbackError}
        </p>
      )}
    </>
  );
}
