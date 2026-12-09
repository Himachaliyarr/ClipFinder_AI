import React, { useEffect, useRef, useState } from "react";
import { Document, HeadingLevel, Packer, Paragraph, TextRun } from "docx";
import {
  formatClipMetadataCsv,
  formatStoryMetadataCsv,
  formatStoryMetadataText,
  formatTranscriptForExport,
  formatTranscriptJson,
  formatTranscriptSrt,
  formatTranscriptTimestamp,
  formatTranscriptVtt,
  getTranscriptLines,
  getTranscriptLinesInRange,
} from "../utils/transcript.js";
import {
  BrandIntroScreen,
  LoginScreen,
  WelcomeScreen,
  WorkspaceHeader,
  WorkspaceSidebar,
} from "../components/AppChrome.jsx";
import { isPodcastJobActive } from "../components/PodcastJobProgress.jsx";
import { isSupportedExportFormat } from "../components/TranscriptPanel.jsx";
import { WorkspaceProvider } from "../context/WorkspaceContext.jsx";
import api from "../services/apiClient.js";
import { fetchAllPages } from "../services/paginatedApi.js";
import {
  chooseLocalMediaDirectory,
  copyAuthenticatedFileToDirectory,
  getPodcastDirectoryForWrite,
  rememberPodcastDirectory,
  safeMediaFilename,
  writeBlobToDirectory,
} from "../utils/localMediaStorage.js";
import { createExportBundle } from "../utils/exportBundle.js";
import { downloadBlob, escapeHtml, transcriptFilename } from "../utils/downloads.js";
import { getYouTubePreviewUrl } from "../utils/youtubePreview.js";
import DashboardPage from "./DashboardPage.jsx";
import PodcastDetailPage from "./PodcastDetailPage.jsx";
import TeamPage, { RecentActivityPage } from "./TeamPage.jsx";

function speakWelcome(name) {
  const synthesis = window.speechSynthesis;
  if (!synthesis || typeof window.SpeechSynthesisUtterance !== "function") return;

  synthesis.cancel();
  let spoken = false;
  let fallbackTimer;
  const speak = () => {
    if (spoken) return;
    spoken = true;
    synthesis.removeEventListener("voiceschanged", speak);
    window.clearTimeout(fallbackTimer);

    const voices = synthesis.getVoices().filter((voice) => /^en(-|_)/i.test(voice.lang));
    const indianVoices = voices.filter((voice) => /^en[-_]IN/i.test(voice.lang));
    const femaleVoicePattern =
      /\b(aria|ana|jenny|jessa|zira|samantha|karen|moira|tessa|ava|hazel|sara|allison|susan|victoria|heera|neerja|raveena|veena|aditi|priya|sangeeta)\b|google us english|female/i;
    const voice =
      indianVoices.find(
        (candidate) =>
          femaleVoicePattern.test(candidate.name) &&
          /natural|online|neural/i.test(candidate.name),
      ) ||
      indianVoices.find((candidate) => femaleVoicePattern.test(candidate.name)) ||
      indianVoices[0] ||
      voices.find(
        (candidate) =>
          femaleVoicePattern.test(candidate.name) && /^en-US/i.test(candidate.lang),
      ) ||
      voices.find((candidate) => femaleVoicePattern.test(candidate.name)) ||
      voices.find((candidate) => /^en-US/i.test(candidate.lang)) ||
      voices[0];
    const utterance = new window.SpeechSynthesisUtterance(
      `You're in, ${name || "creator"}.`,
    );
    if (voice) {
      utterance.voice = voice;
      utterance.lang = voice.lang;
    } else {
      utterance.lang = "en-IN";
    }
    utterance.rate = 0.93;
    utterance.pitch = 1.04;
    synthesis.speak(utterance);
  };

  if (synthesis.getVoices().length) {
    speak();
  } else {
    synthesis.addEventListener("voiceschanged", speak);
    fallbackTimer = window.setTimeout(speak, 800);
  }
}

export default function App() {
  const [token, setToken] = useState(localStorage.getItem("cf_token"));
  const [theme, setTheme] = useState(() => {
    const savedTheme = localStorage.getItem("cf_theme");
    return savedTheme === "light" ? "light" : "dark";
  });
  const [showWelcome, setShowWelcome] = useState(false);
  const [showBrandIntro, setShowBrandIntro] = useState(
    () => !localStorage.getItem("cf_token"),
  );
  const [currentUser, setCurrentUser] = useState(null);
  const [page, setPage] = useState(() => {
    const savedPage = sessionStorage.getItem("cf_workspace_page");
    const savedPodcastId = sessionStorage.getItem("cf_selected_podcast_id");
    if (savedPage === "detail" && savedPodcastId) return "detail";
    return ["dashboard", "team", "activity"].includes(savedPage) ? savedPage : "dashboard";
  });
  const pageTransitionRef = useRef(null);
  const previousPageRef = useRef(page);
  useEffect(() => {
    if (previousPageRef.current === page) return;
    previousPageRef.current = page;
    const main = pageTransitionRef.current;
    if (!main || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    main.classList.remove("is-page-transitioning");
    void main.offsetWidth;
    main.classList.add("is-page-transitioning");
    const timer = window.setTimeout(() => {
      main.classList.remove("is-page-transitioning");
    }, 300);
    return () => window.clearTimeout(timer);
  }, [page]);
  const [savedPodcastId] = useState(
    () => sessionStorage.getItem("cf_selected_podcast_id") || "",
  );
  const [restoringPodcast, setRestoringPodcast] = useState(() =>
    Boolean(token && page === "detail" && savedPodcastId),
  );
  const [restorePodcastError, setRestorePodcastError] = useState("");
  const [restoreAttempt, setRestoreAttempt] = useState(0);
  const [podcasts, setPodcasts] = useState([]);
  const [podcastsLoaded, setPodcastsLoaded] = useState(false);
  const [podcastsLoadError, setPodcastsLoadError] = useState("");
  const [showRecentPodcasts, setShowRecentPodcasts] = useState(false);
  const [selectedPodcastIds, setSelectedPodcastIds] = useState([]);
  const [podcastSearch, setPodcastSearch] = useState("");
  const [podcastStatusFilter, setPodcastStatusFilter] = useState("all");
  const [podcastDateFrom, setPodcastDateFrom] = useState("");
  const [podcastDateTo, setPodcastDateTo] = useState("");
  const [projectFolder, setProjectFolder] = useState("");
  const [projectTags, setProjectTags] = useState("");
  const [folderFilter, setFolderFilter] = useState("all");
  const [selected, setSelected] = useState(null);
  const [openTranscriptFor, setOpenTranscriptFor] = useState(null);
  const [clips, setClips] = useState([]);
  const [metrics, setMetrics] = useState(null);
  const [users, setUsers] = useState([]);
  const [activity, setActivity] = useState([]);
  const [backupStatus, setBackupStatus] = useState(null);
  const [newUser, setNewUser] = useState({
    name: "",
    email: "",
    password: "",
    role: "editor",
  });
  const [editingUser, setEditingUser] = useState(null);
  const [title, setTitle] = useState("");
  const [files, setFiles] = useState([]);
  const [localMediaDirectory, setLocalMediaDirectory] = useState(null);
  const [localMediaDirectoryName, setLocalMediaDirectoryName] = useState('');
  const [localMediaCopyStatus, setLocalMediaCopyStatus] = useState('');
  const [uploadLimits, setUploadLimits] = useState(null);
  const [uploadProgress, setUploadProgress] = useState(null);
  const [youtubeUrl, setYoutubeUrl] = useState("");
  const [extraFiles, setExtraFiles] = useState([]);
  const [sourceKind, setSourceKind] = useState("video");
  const [speakerKey, setSpeakerKey] = useState("");
  const [exportFormat, setExportFormat] = useState("pdf");
  const [busy, setBusy] = useState(false);
  const [savingTranscript, setSavingTranscript] = useState(false);
  const [assignees, setAssignees] = useState([]);
  const [previewSource, setPreviewSource] = useState(null);
  const [notifications, setNotifications] = useState([]);
  const [retryingNotificationIds, setRetryingNotificationIds] = useState(
    () => new Set(),
  );
  const notificationCursor = useRef(
    new Date(Date.now() - 60_000).toISOString(),
  );
  const seenNotificationIds = useRef(new Set());
  const [metricsLoading, setMetricsLoading] = useState(
    Boolean(localStorage.getItem("cf_token")),
  );
  const [error, setError] = useState("");
  const [loginError, setLoginError] = useState("");
  const canDeletePodcasts = ["admin", "editor"].includes(currentUser?.role);
  const filteredPodcasts = podcasts.filter((podcast) => {
    const search = podcastSearch.trim().toLowerCase();
    const matchesSearch =
      !search ||
      [podcast.title, ...(podcast.tags || [])].some((value) =>
        String(value || "")
          .toLowerCase()
          .includes(search),
      );
    const matchesStatus =
      podcastStatusFilter === "all" || podcast.status === podcastStatusFilter;
    const matchesFolder =
      folderFilter === "all" || (podcast.folder || "") === folderFilter;
    const createdAt = new Date(podcast.createdAt);
    const matchesDateFrom =
      !podcastDateFrom ||
      (Number.isFinite(createdAt.getTime()) &&
        createdAt >= new Date(`${podcastDateFrom}T00:00:00`));
    const dateToExclusive = podcastDateTo
      ? new Date(`${podcastDateTo}T00:00:00`)
      : null;
    if (dateToExclusive) dateToExclusive.setDate(dateToExclusive.getDate() + 1);
    const matchesDateTo =
      !dateToExclusive ||
      (Number.isFinite(createdAt.getTime()) && createdAt < dateToExclusive);
    return (
      matchesSearch &&
      matchesStatus &&
      matchesFolder &&
      matchesDateFrom &&
      matchesDateTo
    );
  });
  const folderOptions = [
    ...new Set(podcasts.map((podcast) => podcast.folder).filter(Boolean)),
  ].sort((a, b) => a.localeCompare(b));
  const allPodcastsSelected =
    filteredPodcasts.length > 0 &&
    filteredPodcasts.every((podcast) =>
      selectedPodcastIds.includes(podcast._id),
    );

  useEffect(() => {
    localStorage.setItem("cf_theme", theme);
  }, [theme]);

  useEffect(() => {
    if (page !== "dashboard") setShowRecentPodcasts(false);
  }, [page]);

  useEffect(() => {
    sessionStorage.setItem("cf_workspace_page", page);
    if (page === "detail") {
      if (selected?._id)
        sessionStorage.setItem("cf_selected_podcast_id", selected._id);
    } else {
      sessionStorage.removeItem("cf_selected_podcast_id");
    }
  }, [page, selected?._id]);

  useEffect(() => {
    if (!showWelcome) return undefined;

    const previousBodyOverflow = document.body.style.overflow;
    const previousHtmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = "hidden";
    document.documentElement.style.overflow = "hidden";

    const timer = setTimeout(() => setShowWelcome(false), 1900);
    return () => {
      clearTimeout(timer);
      document.body.style.overflow = previousBodyOverflow;
      document.documentElement.style.overflow = previousHtmlOverflow;
    };
  }, [showWelcome]);

  useEffect(() => {
    if (token || !showBrandIntro) return undefined;
    const timer = setTimeout(() => setShowBrandIntro(false), 1600);
    return () => clearTimeout(timer);
  }, [token, showBrandIntro]);

  async function load() {
    try {
      const nextPodcasts = await fetchAllPages("/podcasts");
      setPodcasts(nextPodcasts);
      setPodcastsLoadError("");
    } catch (e) {
      setPodcastsLoadError(
        e.response?.data?.error ||
          "The podcast list is temporarily unavailable.",
      );
    } finally {
      setPodcastsLoaded(true);
    }
  }

  async function chooseLocalMediaFolder() {
    try {
      const directoryHandle = await chooseLocalMediaDirectory();
      setLocalMediaDirectory(directoryHandle);
      setLocalMediaDirectoryName(directoryHandle.name);
      setError('');
    } catch (e) {
      if (e.name !== 'AbortError') setError(e.message || 'Could not access the selected local folder');
    }
  }

  useEffect(() => {
    if (!token) return;
    load();
    api
      .get("/auth/me")
      .then(({ data }) => setCurrentUser(data))
      .catch((e) => {
        setError(
          e.response?.data?.error || "Could not load the signed-in user",
        );
      });
  }, [token]);

  useEffect(() => {
    if (!token || page !== "detail" || selected?._id || !savedPodcastId)
      return undefined;
    let active = true;
    setRestoringPodcast(true);
    setRestorePodcastError("");
    Promise.all([
      api.get(`/podcasts/${savedPodcastId}`),
      fetchAllPages(`/podcasts/${savedPodcastId}/clips`),
    ])
      .then(([detail, podcastClips]) => {
        if (!active) return;
        setSelected(detail.data);
        setClips(podcastClips);
      })
      .catch((e) => {
        if (!active) return;
        setRestorePodcastError(
          e.response?.data?.error ||
            "Could not restore this podcast workspace.",
        );
      })
      .finally(() => {
        if (active) setRestoringPodcast(false);
      });
    return () => {
      active = false;
    };
  }, [token, page, selected?._id, savedPodcastId, restoreAttempt]);

  useEffect(() => {
    if (!token) return undefined;
    let active = true;
    api
      .get("/podcasts/upload-limits")
      .then(({ data }) => {
        if (active) setUploadLimits(data);
      })
      .catch((e) => {
        if (active)
          setError(e.response?.data?.error || "Could not load upload limits");
      });
    return () => {
      active = false;
    };
  }, [token]);

  useEffect(() => {
    if (!token || !currentUser) return undefined;
    if (currentUser.role === "viewer") {
      setAssignees([]);
      return undefined;
    }
    let active = true;
    api
      .get("/auth/assignable-users")
      .then(({ data }) => {
        if (active) setAssignees(data);
      })
      .catch((e) => {
        if (active)
          setError(
            e.response?.data?.error || "Could not load assignable editors",
          );
      });
    return () => {
      active = false;
    };
  }, [token, currentUser?.role]);

  useEffect(() => {
    if (!token) return undefined;
    let active = true;
    const pollNotifications = async () => {
      try {
        const since = new Date(
          Date.parse(notificationCursor.current) - 60_000,
        ).toISOString();
        const { data } = await api.get("/podcasts/notifications", {
          params: { since },
        });
        if (!active) return;
        const fresh = data.filter(
          (notification) => !seenNotificationIds.current.has(notification.id),
        );
        if (fresh.length) {
          fresh.forEach((notification) =>
            seenNotificationIds.current.add(notification.id),
          );
          if (seenNotificationIds.current.size > 500) {
            seenNotificationIds.current = new Set(
              [...seenNotificationIds.current].slice(-250),
            );
          }
          notificationCursor.current = data.reduce(
            (latest, notification) =>
              notification.createdAt > latest ? notification.createdAt : latest,
            notificationCursor.current,
          );
          setNotifications((current) => [...fresh, ...current].slice(0, 30));
        }
      } catch (e) {
        if (active)
          setError(
            e.response?.data?.error ||
              "Could not load background job notifications",
          );
      }
    };
    pollNotifications();
    const timer = setInterval(pollNotifications, 10_000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [token]);

  async function loadMetrics() {
    setMetricsLoading(true);
    try {
      const { data } = await api.get("/podcasts/analytics/summary");
      setMetrics(data);
    } catch (e) {
      setError(e.response?.data?.error || "Could not load production metrics");
    } finally {
      setMetricsLoading(false);
    }
  }

  async function refreshDashboard() {
    setError("");
    if (podcastsLoadError) {
      setPodcastsLoadError("");
      setPodcastsLoaded(false);
    }
    await Promise.all([load(), loadMetrics()]);
  }

  function togglePodcastSelection(id) {
    setSelectedPodcastIds((current) =>
      current.includes(id)
        ? current.filter((selectedId) => selectedId !== id)
        : [...current, id],
    );
  }

  function toggleSelectAllPodcasts() {
    const visibleIds = filteredPodcasts.map((podcast) => podcast._id);
    setSelectedPodcastIds((current) =>
      allPodcastsSelected
        ? current.filter((id) => !visibleIds.includes(id))
        : [...new Set([...current, ...visibleIds])],
    );
  }

  async function deleteSelectedPodcasts() {
    const ids = podcasts
      .filter((podcast) => selectedPodcastIds.includes(podcast._id))
      .map((podcast) => podcast._id);
    if (
      !ids.length ||
      !window.confirm(
        `Permanently delete ${ids.length} selected podcast${ids.length === 1 ? "" : "s"}, including clips, activity history, and media files?`,
      )
    )
      return;

    setBusy(true);
    const deletedIds = [];
    try {
      for (const id of ids) {
        await api.delete(`/podcasts/${id}`);
        deletedIds.push(id);
      }
      setError(
        `${deletedIds.length} podcast history item${deletedIds.length === 1 ? "" : "s"} deleted.`,
      );
    } catch (e) {
      setError(
        e.response?.data?.error ||
          `Deleted ${deletedIds.length} of ${ids.length} selected items; the remaining items could not be deleted.`,
      );
    } finally {
      if (deletedIds.length) {
        setPodcasts((current) =>
          current.filter((podcast) => !deletedIds.includes(podcast._id)),
        );
        setSelectedPodcastIds((current) =>
          current.filter((id) => !deletedIds.includes(id)),
        );
        if (selected && deletedIds.includes(selected._id)) {
          setSelected(null);
          setClips([]);
        }
        await loadMetrics();
      }
      setBusy(false);
    }
  }

  async function stopPodcastJob(podcastId) {
    setBusy(true);
    try {
      const { data } = await api.post(`/podcasts/${podcastId}/cancel`);
      setError(data.message || "Stop requested.");
      await refresh();
    } catch (e) {
      setError(e.response?.data?.error || "Could not stop podcast processing");
    } finally {
      setBusy(false);
    }
  }

  async function stopGeneration(podcastId, generation) {
    setBusy(true);
    try {
      const { data } = await api.post(
        `/podcasts/${podcastId}/cancel-generation`,
        { generation },
      );
      setError(data.message || "Stop requested.");
      await refresh();
    } catch (e) {
      setError(e.response?.data?.error || "Could not stop generation");
    } finally {
      setBusy(false);
    }
  }

  async function restartPodcastJob(podcastId) {
    setBusy(true);
    try {
      const { data } = await api.post(`/podcasts/${podcastId}/restart`);
      setError(data.message || "Podcast processing restarted.");
      await refresh();
    } catch (e) {
      setError(
        e.response?.data?.error || "Could not restart podcast processing",
      );
    } finally {
      setBusy(false);
    }
  }

  async function loadTeam() {
    try {
      const [userResult, activityResult] = await Promise.all([
        api.get("/auth/users"),
        api.get("/podcasts/analytics/activity"),
      ]);
      setUsers(userResult.data);
      setActivity(activityResult.data);
    } catch (e) {
      setError(e.response?.data?.error || "Could not load team and audit log");
      return;
    }
    try {
      setBackupStatus(
        (await api.get("/podcasts/analytics/backup-status")).data,
      );
    } catch (e) {
      setError(e.response?.data?.error || "Could not load backup status");
    }
  }

  async function clearActivity() {
    if (
      !window.confirm(
        "Permanently clear all activity history? This cannot be undone.",
      )
    )
      return;
    setBusy(true);
    try {
      const { data } = await api.delete("/podcasts/analytics/activity");
      setActivity([]);
      setError(
        data.message || `Cleared ${data.deletedCount} activity records.`,
      );
    } catch (e) {
      setError(e.response?.data?.error || "Could not clear activity history");
    } finally {
      setBusy(false);
    }
  }

  async function recordRestoreTest(backupFolder) {
    const notes = window.prompt(
      "Only continue after a successful restore drill. Record the test database or validation notes:",
    );
    if (!notes?.trim()) return;
    try {
      const { data } = await api.post(
        "/podcasts/analytics/backup-restore-test",
        {
          confirmed: true,
          backupFolder,
          notes: notes.trim(),
        },
      );
      setBackupStatus((current) => ({
        ...current,
        lastRestoreTest: data.lastRestoreTest,
      }));
      setError(data.message || "Restore drill recorded.");
    } catch (e) {
      setError(e.response?.data?.error || "Could not record restore drill");
    }
  }

  async function retryNotification(notificationId) {
    setRetryingNotificationIds((current) =>
      new Set(current).add(notificationId),
    );
    try {
      const { data } = await api.post(
        `/podcasts/notifications/${notificationId}/retry`,
      );
      setNotifications((current) =>
        current.map((notification) =>
          notification.id === notificationId
            ? {
                ...notification,
                retryable: false,
                message: `${notification.message} · Retry queued`,
              }
            : notification,
        ),
      );
      setError(data.message || "Job retry queued.");
      await refresh();
    } catch (e) {
      setError(e.response?.data?.error || "Could not retry this job");
    } finally {
      setRetryingNotificationIds((current) => {
        const next = new Set(current);
        next.delete(notificationId);
        return next;
      });
    }
  }

  useEffect(() => {
    if (token && page === "dashboard") loadMetrics();
    if (token && ["team", "activity"].includes(page) && currentUser?.role === "admin") loadTeam();
  }, [token, page, currentUser?.role]);

  useEffect(() => {
    if (["team", "activity"].includes(page) && currentUser && currentUser.role !== "admin")
      setPage("dashboard");
  }, [page, currentUser]);

  const hasActivePodcastJobs = podcasts.some((podcast) =>
    isPodcastJobActive(podcast.status),
  );
  useEffect(() => {
    if (!token || page !== "dashboard" || !hasActivePodcastJobs) return;
    let loading = false;
    const timer = setInterval(() => {
      if (loading) return;
      loading = true;
      load().finally(() => {
        loading = false;
      });
    }, 5000);
    return () => clearInterval(timer);
  }, [token, page, hasActivePodcastJobs]);

  const hasRenderJobs = clips.some((clip) =>
    ["queued", "processing"].includes(clip.renderStatus),
  );
  const hasOpusClipJob = ["queued", "processing"].includes(
    selected?.opusClipStatus,
  );
  const transcriptLines = getTranscriptLines(selected?.segments);
  const transcriptVisible = Boolean(
    selected?._id && openTranscriptFor === selected._id,
  );
  const hasTranscript = Boolean(selected?.transcript || transcriptLines.length);
  const hasStoryMomentJob = ["queued", "processing"].includes(
    selected?.storyMomentsStatus,
  );
  const selectedExportFormat = exportFormat;
  useEffect(() => {
    const hasPodcastJob = isPodcastJobActive(selected?.status);
    if (
      !token ||
      page !== "detail" ||
      !selected?._id ||
      (!hasPodcastJob &&
        !hasRenderJobs &&
        !hasOpusClipJob &&
        !hasStoryMomentJob)
    )
      return;
    let active = true;
    let refreshing = false;
    let lastPollError = "";
    const timer = setInterval(async () => {
      if (refreshing || !selected?._id) return;
      refreshing = true;
      try {
        const previous = selected;
        const podcast = (await api.get(`/podcasts/${previous._id}`)).data;
        if (!active) return;
        let nextClips;
        if (
          hasRenderJobs ||
          (isPodcastJobActive(previous.status) && !isPodcastJobActive(podcast.status))
        ) {
          nextClips = await fetchAllPages(`/podcasts/${podcast._id}/clips`);
        }
        if (!active) return;
        setSelected(podcast);
        setPodcasts((current) =>
          current.map((item) => item._id === podcast._id ? { ...item, ...podcast } : item),
        );
        if (nextClips) setClips(nextClips);
        if (lastPollError) {
          setError((current) => current === lastPollError ? "" : current);
          lastPollError = "";
        }
      } catch (e) {
        if (active) {
          lastPollError = e.response?.data?.error || "Could not refresh job status";
          setError(lastPollError);
        }
      } finally {
        refreshing = false;
      }
    }, 5000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [
    token,
    page,
    selected?._id,
    selected?.status,
    hasRenderJobs,
    hasOpusClipJob,
    hasStoryMomentJob,
  ]);

  useEffect(() => {
    if (youtubeUrl.trim()) setFiles([]);
  }, [youtubeUrl]);

  async function login(e) {
    e.preventDefault();
    let welcomeName = "";
    try {
      const data = (
        await api.post("/auth/login", {
          email: e.target.email.value,
          password: e.target.password.value,
        })
      ).data;
      localStorage.setItem("cf_token", data.token);
      setToken(data.token);
      setCurrentUser(data.user);
      welcomeName = data.user?.name || "";
      setShowWelcome(true);
      setNotifications([]);
      notificationCursor.current = new Date(Date.now() - 60_000).toISOString();
      seenNotificationIds.current = new Set();
      setPodcastsLoaded(false);
      setPodcasts([]);
      setError("");
      setLoginError("");
      setNotifications([]);
      notificationCursor.current = new Date().toISOString();
      seenNotificationIds.current = new Set();
      closeSourcePreview();
    } catch (e) {
      setLoginError(e.response?.data?.error || "Login failed");
      return;
    }
    speakWelcome(welcomeName);
  }

  async function create() {
    const isYoutube = Boolean(youtubeUrl.trim());
    const uploadError = isYoutube ? '' : validateUpload(files);
    if (uploadError) {
      setError(uploadError);
      return;
    }
    setBusy(true);
    setUploadProgress(null);
    let podcast;
    let uploadComplete = false;
    let transcriptionWarning = '';
    try {
      if (isYoutube) {
        const result = (
          await api.post("/podcasts/youtube", {
            title,
            url: youtubeUrl.trim(),
            folder: projectFolder,
            tags: projectTags
              .split(",")
              .map((tag) => tag.trim())
              .filter(Boolean),
          })
        ).data;
        podcast = result.podcast;
        uploadComplete = true;
        if (localMediaDirectory) {
          await rememberPodcastDirectory(podcast._id, localMediaDirectory);
        }
      } else {
        podcast = (
          await api.post("/podcasts", {
            title,
            folder: projectFolder,
            tags: projectTags
              .split(",")
              .map((tag) => tag.trim())
              .filter(Boolean),
          })
        ).data;
        if (localMediaDirectory) {
          await rememberPodcastDirectory(podcast._id, localMediaDirectory);
        }
        await uploadResumableFiles(
          podcast._id,
          files,
          sourceKind,
          speakerKey,
          localMediaDirectory,
          title,
        );
        uploadComplete = true;
        setUploadProgress(null);
        try {
          await api.post(`/podcasts/${podcast._id}/transcribe`);
        } catch (e) {
          transcriptionWarning = e.response?.data?.error || e.message;
        }
      }

      setTitle("");
      setProjectFolder("");
      setProjectTags("");
      setFiles([]);
      setYoutubeUrl("");
      setLocalMediaDirectory(null);
      setLocalMediaDirectoryName('');
      setUploadProgress(null);
      await load();
      const [detail, podcastClips] = await Promise.all([
        api.get(`/podcasts/${podcast._id}`),
        fetchAllPages(`/podcasts/${podcast._id}/clips`),
      ]);
      setSelected(detail.data);
      setClips(podcastClips);
      setShowRecentPodcasts(false);
      setPage('detail');
      setError(transcriptionWarning
        ? `Upload completed, but transcription could not be queued: ${transcriptionWarning}. Use Start transcription in the project to retry.`
        : isYoutube
          ? 'YouTube transcription is queued. The source video and rendered clips can be saved to your chosen folder after rendering.'
          : 'Upload complete. Transcription and AI reel suggestions are processing.');
    } catch (e) {
      setUploadProgress(null);
      if (podcast && !isYoutube) {
        await load();
        setError(uploadComplete
          ? `Upload completed, but the project could not be opened: ${e.response?.data?.error || e.message}. Open it from the dashboard; transcription may still be running.`
          : `${e.response?.data?.error || e.message}. Project was created; open it and reselect the same file to resume.`);
      } else {
        setError(e.response?.data?.error || e.message);
      }
    } finally {
      setBusy(false);
    }
  }

  async function uploadResumableFiles(podcastId, selectedFiles, kind, speaker, directoryHandle, podcastTitle) {
    const uploads = [...selectedFiles];
    const totalBytes = uploads.reduce((total, file) => total + file.size, 0);
    let completedBytes = 0;
    for (const file of uploads) {
      if (directoryHandle) {
        const sourceName = safeMediaFilename(`${podcastTitle} - ${file.name}`);
        setLocalMediaCopyStatus(`Saving a local copy of ${file.name}`);
        try {
          await writeBlobToDirectory(directoryHandle, sourceName, file);
        } finally {
          setLocalMediaCopyStatus('');
        }
      }
      const { data: session } = await api.post(`/podcasts/${podcastId}/uploads`, {
        name: file.name,
        size: file.size,
        mimeType: file.type || (kind === 'video' ? 'video/mp4' : 'audio/mpeg'),
        kind,
        speaker,
      });
      if (session.complete) {
        completedBytes += file.size;
        setUploadProgress({
          fileName: file.name,
          loaded: completedBytes,
          total: totalBytes,
        });
        continue;
      }
      let offset = session.offset;
      setUploadProgress({
        fileName: file.name,
        loaded: completedBytes + offset,
        total: totalBytes,
      });
      while (offset < file.size) {
        const end = Math.min(file.size, offset + session.chunkBytes);
        const chunk = file.slice(offset, end);
        let chunkSaved = false;
        let lastError;
        for (let attempt = 0; attempt < 6 && !chunkSaved; attempt += 1) {
          try {
            const result = await api.patch(
              `/podcasts/${podcastId}/uploads/${session.uploadId}`,
              chunk,
              {
                headers: {
                  "Content-Type": "application/octet-stream",
                  "Upload-Offset": String(offset),
                },
                onUploadProgress: event => {
                  const loadedInChunk = Math.min(chunk.size, event.loaded || 0);
                  setUploadProgress({
                    fileName: file.name,
                    loaded: completedBytes + offset + loadedInChunk,
                    total: totalBytes,
                  });
                },
              },
            );
            offset = result.data.offset;
            chunkSaved = true;
          } catch (error) {
            lastError = error;
            if (
              error.response &&
              (error.response.status === 507 ||
                (error.response.status !== 409 &&
                  error.response.status < 500))
            )
              throw error;
            const status = await api.get(
              `/podcasts/${podcastId}/uploads/${session.uploadId}`,
            );
            if (status.data.offset > offset) {
              offset = status.data.offset;
              chunkSaved = true;
            } else if (attempt < 5) {
              await new Promise((resolve) =>
                setTimeout(resolve, 750 * (attempt + 1)),
              );
            }
          }
        }
        if (!chunkSaved)
          throw lastError || new Error("Upload chunk could not be saved");
        setUploadProgress({
          fileName: file.name,
          loaded: completedBytes + offset,
          total: totalBytes,
        });
      }
      await api.post(
        `/podcasts/${podcastId}/uploads/${session.uploadId}/complete`,
      );
      completedBytes += file.size;
    }
    return (await api.get(`/podcasts/${podcastId}`)).data;
  }

  async function open(podcast) {
    closeSourcePreview();
    setShowRecentPodcasts(false);
    setPage("detail");
    setSelected(podcast);
    setError("");
    try {
      const [detail, podcastClips] = await Promise.all([
        api.get(`/podcasts/${podcast._id}`),
        fetchAllPages(`/podcasts/${podcast._id}/clips`),
      ]);
      setSelected(detail.data);
      setClips(podcastClips);
    } catch (e) {
      setError(e.response?.data?.error || "Could not load podcast details");
    }
  }

  async function uploadMore() {
    if (!extraFiles.length) return;
    const uploadError = validateUpload(extraFiles);
    if (uploadError) {
      setError(uploadError);
      return;
    }
    setBusy(true);
    setUploadProgress(null);
    try {
      if (localMediaDirectory) {
        await rememberPodcastDirectory(selected._id, localMediaDirectory);
      }
      await uploadResumableFiles(selected._id, extraFiles, sourceKind, speakerKey, localMediaDirectory, selected.title);
      setExtraFiles([]);
      await refresh();
      setUploadProgress(null);
      setLocalMediaDirectory(null);
      setLocalMediaDirectoryName('');
      setError('Source tracks uploaded. Use the speaker key in Camera plan.');
    } catch (e) {
      setUploadProgress(null);
      setError(e.response?.data?.error || e.message);
    } finally {
      setBusy(false);
    }
  }

  function validateUpload(selectedFiles) {
    if (!uploadLimits) return "";
    if (selectedFiles.length > uploadLimits.maxFiles) {
      return `Select no more than ${uploadLimits.maxFiles} files at a time.`;
    }
    const maxFileBytes =
      uploadLimits.maxResumableFileBytes || uploadLimits.maxFileBytes;
    const oversizedFile = [...selectedFiles].find(
      (file) => file.size > maxFileBytes,
    );
    return oversizedFile
      ? `${oversizedFile.name} exceeds the ${Math.ceil(maxFileBytes / 1024 ** 3)} GiB per-file limit.`
      : "";
  }

  async function transcribe() {
    setBusy(true);
    try {
      const { data } = await api.post(`/podcasts/${selected._id}/transcribe`);
      setError(data.message || 'Transcription job accepted.');
      await refresh();
    } catch (e) {
      setError(e.response?.data?.error || e.message);
    } finally {
      setBusy(false);
    }
  }

  async function exportTranscript() {
    if (!selected || !hasTranscript) return;
    const normalizedFormat = isSupportedExportFormat(exportFormat)
      ? exportFormat
      : "pdf";
    const filename = transcriptFilename(selected.title);
    const lines = getTranscriptLines(selected.segments);
    const rows = lines.length
      ? lines.map((line) => ({
          start: `${formatTranscriptTimestamp(line.start)} - ${formatTranscriptTimestamp(line.end)}`,
          text: line.text,
        }))
      : [{ start: "", text: selected.transcript || "" }];

    try {
      if (normalizedFormat === "json") {
        downloadBlob(
          new Blob(
            [
              formatTranscriptJson(
                selected.title,
                selected.transcript,
                selected.segments,
              ),
            ],
            { type: "application/json;charset=utf-8" },
          ),
          `${filename}-transcript.json`,
        );
        return;
      }

      if (normalizedFormat === "txt") {
        downloadBlob(
          new Blob(
            [
              `\uFEFF${formatTranscriptForExport(selected.transcript, selected.segments)}`,
            ],
            { type: "text/plain;charset=utf-8" },
          ),
          `${filename}-transcript.txt`,
        );
        return;
      }

      if (normalizedFormat === "srt" || normalizedFormat === "vtt") {
        const content =
          normalizedFormat === "srt"
            ? formatTranscriptSrt(selected.segments)
            : formatTranscriptVtt(selected.segments);
        downloadBlob(
          new Blob([content], { type: "text/plain;charset=utf-8" }),
          `${filename}-transcript.${normalizedFormat}`,
        );
        return;
      }

      if (normalizedFormat === "docx") {
        const paragraphs = [
          new Paragraph({
            text: selected.title || "Transcript",
            heading: HeadingLevel.TITLE,
          }),
          ...rows.map(
            (row) =>
              new Paragraph({
                children: [
                  ...(row.start
                    ? [new TextRun({ text: `[${row.start}] `, bold: true })]
                    : []),
                  new TextRun(row.text),
                ],
              }),
          ),
        ];
        const blob = await Packer.toBlob(
          new Document({ sections: [{ children: paragraphs }] }),
        );
        downloadBlob(blob, `${filename}-transcript.docx`);
        return;
      }

      const printWindow = window.open("", "_blank");
      if (!printWindow)
        throw new Error("Allow pop-ups to export the transcript as PDF.");
      // Transcript text is inserted into HTML for printing, so escape it before writing.
      const printRows = rows
        .map(
          (row) => `
        <p>${row.start ? `<strong>[${escapeHtml(row.start)}]</strong> ` : ""}${escapeHtml(row.text)}</p>
      `,
        )
        .join("");
      printWindow.document.write(
        `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(selected.title || "Transcript")}</title><style>body{font:12pt Arial,sans-serif;color:#111;margin:24mm}h1{font-size:18pt}p{line-height:1.5;white-space:pre-wrap;break-inside:avoid}@media print{body{margin:18mm}}</style></head><body><h1>${escapeHtml(selected.title || "Transcript")}</h1>${printRows}</body></html>`,
      );
      printWindow.document.close();
      printWindow.onafterprint = () => printWindow.close();
      setTimeout(() => {
        printWindow.focus();
        printWindow.print();
      }, 300);
    } catch (e) {
      setError(e.message || "Could not export transcript");
    }
  }

  async function saveTranscript(payload, { silent = false } = {}) {
    setSavingTranscript(true);
    try {
      const { data } = await api.patch(
        `/podcasts/${selected._id}/transcript`,
        payload,
      );
      setSelected(data);
      setPodcasts((items) =>
        items.map((item) =>
          item._id === data._id
            ? { ...item, status: data.status, jobMessage: data.jobMessage }
            : item,
        ),
      );
      if (!silent)
        setError(
          "Transcript saved. Regenerate clip suggestions to apply the edits.",
        );
      return true;
    } catch (e) {
      setError(e.response?.data?.error || "Could not save transcript");
      return false;
    } finally {
      setSavingTranscript(false);
    }
  }

  function exportClipMetadata() {
    downloadBlob(
      new Blob([formatClipMetadataCsv(clips)], {
        type: "text/csv;charset=utf-8",
      }),
      `${transcriptFilename(selected?.title)}-clips.csv`,
    );
  }

  async function exportStoryMetadata(format = "pdf") {
    const stories = (selected?.storyMoments || []).map((story) => ({
      ...story,
      script: getTranscriptLinesInRange(
        selected?.segments,
        story.start,
        story.end,
      )
        .map(
          (line) =>
            `[${formatTranscriptTimestamp(line.start)} - ${formatTranscriptTimestamp(line.end)}] ${line.text}`,
        )
        .join("\n"),
    }));
    if (!stories.length) return;
    const normalizedFormat = ["pdf", "docx", "txt", "csv"].includes(format)
      ? format
      : "pdf";
    const filename = `${transcriptFilename(selected?.title)}-stories`;
    const rows = stories.map((story, index) => ({
      title: `${index + 1}. ${story.title || "Untitled story"}`,
      time: `${formatTranscriptTimestamp(Number(story.start))} - ${formatTranscriptTimestamp(Number(story.end))}`,
    }));

    try {
      if (normalizedFormat === "csv") {
        downloadBlob(
          new Blob([formatStoryMetadataCsv(stories)], {
            type: "text/csv;charset=utf-8",
          }),
          `${filename}.csv`,
        );
        return;
      }

      if (normalizedFormat === "txt") {
        downloadBlob(
          new Blob([`\uFEFF${formatStoryMetadataText(stories)}`], {
            type: "text/plain;charset=utf-8",
          }),
          `${filename}.txt`,
        );
        return;
      }

      if (normalizedFormat === "docx") {
        const paragraphs = [
          new Paragraph({
            text: selected?.title || "Story moments",
            heading: HeadingLevel.TITLE,
          }),
          ...stories.flatMap((story, index) => [
            new Paragraph({
              text: rows[index].title,
              heading: HeadingLevel.HEADING_1,
            }),
            new Paragraph({
              children: [new TextRun({ text: rows[index].time, bold: true })],
            }),
            new Paragraph({
              children: [
                new TextRun({ text: "Summary: ", bold: true }),
                new TextRun(String(story.summary || "")),
              ],
            }),
            ...(story.excerpt
              ? [
                  new Paragraph({
                    children: [
                      new TextRun({ text: "Excerpt: ", bold: true }),
                      new TextRun(String(story.excerpt)),
                    ],
                  }),
                ]
              : []),
            new Paragraph({
              children: [
                new TextRun({ text: "Exact transcript:", bold: true }),
              ],
            }),
            ...String(story.script || "Unavailable for this time range.")
              .split("\n")
              .map((line) => new Paragraph({ text: line })),
            ...(story.reason
              ? [
                  new Paragraph({
                    children: [
                      new TextRun({ text: "Why it stands out: ", bold: true }),
                      new TextRun(String(story.reason)),
                    ],
                  }),
                ]
              : []),
            new Paragraph({
              children: [
                new TextRun({
                  text: `Score: ${String(story.score ?? "")}/10`,
                  bold: true,
                }),
              ],
            }),
          ]),
        ];
        const blob = await Packer.toBlob(
          new Document({ sections: [{ children: paragraphs }] }),
        );
        downloadBlob(blob, `${filename}.docx`);
        return;
      }

      const printWindow = window.open("", "_blank");
      if (!printWindow)
        throw new Error("Allow pop-ups to export stories as PDF.");
      const printRows = stories
        .map(
          (story, index) => `
        <article>
          <h2>${escapeHtml(rows[index].title)}</h2>
          <p><strong>${escapeHtml(rows[index].time)}</strong></p>
          <p><strong>Summary:</strong> ${escapeHtml(story.summary || "")}</p>
          ${story.excerpt ? `<p><strong>Excerpt:</strong> ${escapeHtml(story.excerpt)}</p>` : ""}
          <p><strong>Exact transcript:</strong></p>
          <pre>${escapeHtml(story.script || "Unavailable for this time range.")}</pre>
          ${story.reason ? `<p><strong>Why it stands out:</strong> ${escapeHtml(story.reason)}</p>` : ""}
          <p><strong>Score:</strong> ${escapeHtml(story.score ?? "")}/10</p>
        </article>
      `,
        )
        .join("");
      printWindow.document.write(
        `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(selected?.title || "Story moments")}</title><style>body{font:12pt Arial,sans-serif;color:#111;margin:24mm}h1{font-size:20pt}h2{font-size:15pt;margin:0 0 8px}article{margin:0 0 22px;break-inside:avoid}p{line-height:1.5;margin:6px 0;white-space:pre-wrap}pre{font:inherit;line-height:1.5;white-space:pre-wrap;margin:6px 0 12px}@media print{body{margin:18mm}}</style></head><body><h1>${escapeHtml(selected?.title || "Story moments")}</h1>${printRows}</body></html>`,
      );
      printWindow.document.close();
      printWindow.onafterprint = () => printWindow.close();
      setTimeout(() => {
        printWindow.focus();
        printWindow.print();
      }, 300);
    } catch (e) {
      setError(e.message || "Could not export stories");
    }
  }

  async function generateOpusClips(storyIndexes) {
    setBusy(true);
    try {
      const { data } = await api.post(`/podcasts/${selected._id}/opusclip`, {
        ...(Array.isArray(storyIndexes) ? { storyIndexes } : {}),
      });
      setError(data.message || "Reel generation queued.");
      await refresh();
    } catch (e) {
      setError(e.response?.data?.error || e.message);
    } finally {
      setBusy(false);
    }
  }

  async function generateStories() {
    setBusy(true);
    try {
      const { data } = await api.post(
        `/podcasts/${selected._id}/select-stories`,
      );
      setError(data.message || "Story selection queued.");
      await refresh();
    } catch (e) {
      setError(e.response?.data?.error || e.message);
    } finally {
      setBusy(false);
    }
  }

  async function generateClipSuggestions() {
    setBusy(true);
    try {
      const { data } = await api.post(
        `/podcasts/${selected._id}/select-clips`,
      );
      setError(data.message || "Reel suggestions queued.");
      await refresh();
    } catch (e) {
      setError(e.response?.data?.error || e.message);
    } finally {
      setBusy(false);
    }
  }

  async function refresh() {
    await load();
    if (selected) {
      const podcast = (await api.get(`/podcasts/${selected._id}`)).data;
      setSelected(podcast);
      const nextClips = await fetchAllPages(`/podcasts/${selected._id}/clips`);
      setClips(nextClips);
    }
  }

  async function updateClip(id, patch) {
    try {
      const clip = (await api.patch(`/podcasts/clips/${id}`, patch)).data;
      setClips((old) => old.map((item) => (item._id === id ? clip : item)));
      return true;
    } catch (e) {
      setError(e.response?.data?.error || "Could not save clip changes");
      return false;
    }
  }

  async function updatePodcastMetadata(podcast, patch) {
    try {
      const { data } = await api.patch(`/podcasts/${podcast._id}`, patch);
      setPodcasts((items) =>
        items.map((item) => (item._id === data._id ? data : item)),
      );
      setSelected((current) =>
        current?._id === data._id ? { ...current, ...data } : current,
      );
    } catch (e) {
      setError(
        e.response?.data?.error || "Could not save project organization",
      );
    }
  }

  async function renderClip(
    id,
    aspectRatio = "9:16",
    outputFormat = "mp4",
    renderOptions = {},
  ) {
    setBusy(true);
    try {
      await api.post(`/podcasts/clips/${id}/render`, {
        aspectRatio,
        outputFormat,
        ...renderOptions,
      });
      setError("Render queued. Progress will update here.");
      await refresh();
    } catch (e) {
      setError(e.response?.data?.error || e.message);
    } finally {
      setBusy(false);
    }
  }

  async function previewSourceClip(clip) {
    if (!selected?._id) return;
    if (selected.sourceUrl) {
      const url = getYouTubePreviewUrl(selected.sourceUrl, clip.start, clip.end);
      if (!url) {
        setError("This YouTube source cannot be previewed.");
        return;
      }
      setPreviewSource({
        type: "youtube",
        url,
        start: clip.start,
        end: clip.end,
        title: clip.title || "Clip preview",
      });
      return;
    }
    if (!selected.sourceFiles?.some((file) => file.kind === "video")) return;
    try {
      const { data } = await api.post(
        `/podcasts/${selected._id}/source-preview`,
      );
      setPreviewSource({
        type: "uploaded",
        url: data.url,
        start: clip.start,
        end: clip.end,
        title: clip.title || "Clip preview",
      });
    } catch (e) {
      setError(e.response?.data?.error || "Source preview unavailable");
    }
  }

  function closeSourcePreview() {
    setPreviewSource(null);
  }

  async function previewClip(id) {
    try {
      const { data } = await api.post(`/podcasts/clips/${id}/render-preview`);
      return data.url;
    } catch (e) {
      setError(e.response?.data?.error || "Rendered preview unavailable");
      return null;
    }
  }

  async function exportProject(format = "xml") {
    if (!selected) return;
    setBusy(true);
    try {
      const response = await api.get(
        `/podcasts/${selected._id}/export-project`,
        { params: { format }, responseType: "blob" },
      );
      const extension = format === "edl" ? "edl" : format === "json" ? "json" : "xml";
      downloadBlob(
        response.data,
        `${transcriptFilename(selected.title)}-clipfinder.${extension}`,
      );
      setError(
        format === "xml"
          ? "Premiere XML exported. Import it in Adobe Premiere: File > Import."
          : "Editing project file exported.",
      );
    } catch (e) {
      setError(e.response?.data?.error || e.message || "Project export unavailable");
    } finally {
      setBusy(false);
    }
  }

  async function exportProjectZip() {
    if (!selected) return;
    setBusy(true);
    try {
      setError("Collecting project, transcript, and rendered clip files…");
      const projectFormats = ["xml", "edl", "json"];
      const projectResponses = await Promise.all(projectFormats.map(format => (
        api.get(`/podcasts/${selected._id}/export-project`, {
          params: { format },
          responseType: "blob",
        })
      )));
      const projectFiles = Object.fromEntries(projectFormats.map((format, index) => (
        [format, projectResponses[index].data]
      )));
      const renderedFiles = [];
      const readyClips = clips.filter(clip => clip.renderStatus === "completed");
      for (const clip of readyClips) {
        const response = await api.get(`/podcasts/clips/${clip._id}/render`, {
          responseType: "blob",
        });
        const extension = clip.renderSettings?.outputFormat || "mp4";
        renderedFiles.push({
          name: `${transcriptFilename(selected.title)}-clip-${clip._id}-v${clip.renderVersion || 1}.${extension}`,
          blob: response.data,
        });
      }
      const archive = await createExportBundle({
        title: selected.title,
        transcript: selected.transcript,
        segments: selected.segments,
        projectFiles,
        renderedFiles,
      });
      downloadBlob(archive, `${transcriptFilename(selected.title)}-all-exports.zip`);
      setError(`ZIP exported with project files, transcript formats, and ${renderedFiles.length} previously rendered clip${renderedFiles.length === 1 ? "" : "s"}.`);
    } catch (e) {
      let message = e.response?.data?.error || e.message || "Could not create ZIP export";
      if (e.response?.data instanceof Blob) {
        try {
          const responseBody = JSON.parse(await e.response.data.text());
          message = responseBody.error || message;
        } catch {
          // Keep the original request error when the response is not a JSON error.
        }
      }
      setError(message);
    } finally {
      setBusy(false);
    }
  }

  async function downloadClip(id) {
    setBusy(true);
    try {
      const directoryHandle = await getPodcastDirectoryForWrite(selected._id);
      setLocalMediaDirectory(directoryHandle);
      setLocalMediaDirectoryName(directoryHandle.name);
      const clip = clips.find(item => item._id === id);
      const savedFiles = [];
      if (selected.sourceUrl) {
        savedFiles.push(await copyAuthenticatedFileToDirectory(
          directoryHandle,
          `/api/podcasts/${selected._id}/youtube-source`,
          safeMediaFilename(`${selected.title} - source.mp4`),
        ));
      }
      const response = await api.get(`/podcasts/clips/${id}/render`, { responseType: 'blob' });
      savedFiles.push(await writeBlobToDirectory(
        directoryHandle,
        safeMediaFilename(`${selected.title} - clip-${id}-v${clip?.renderVersion || 1}.${clip?.renderSettings?.outputFormat || 'mp4'}`),
        response.data,
      ));
      setError(`Saved ${savedFiles.length === 1 ? 'media file' : 'media files'} to "${directoryHandle.name}": ${savedFiles.join(', ')}`);
    } catch (e) {
      setError(e.response?.data?.error || e.message || 'Rendered download unavailable');
    } finally {
      setBusy(false);
    }
  }

  async function deleteRenderedClip(id) {
    if (
      !window.confirm(
        "Remove this render from the workspace? The reel suggestion will remain, and any saved rendered video will be deleted.",
      )
    )
      return;
    setBusy(true);
    try {
      const { data } = await api.delete(`/podcasts/clips/${id}/render`);
      setError(data.message || "Rendered video deleted.");
      await refresh();
    } catch (e) {
      setError(
        e.response?.data?.error || "Rendered video could not be deleted",
      );
    } finally {
      setBusy(false);
    }
  }

  async function createUser(e) {
    e.preventDefault();
    try {
      await api.post("/auth/users", newUser);
      setNewUser({ name: "", email: "", password: "", role: "editor" });
      setError("Team member created.");
      await loadTeam();
    } catch (e) {
      setError(e.response?.data?.error || "Could not create team member");
    }
  }

  function startEditingUser(user) {
    setEditingUser({
      id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
      password: "",
    });
  }

  async function updateUser(e) {
    e.preventDefault();
    setBusy(true);
    try {
      const { data } = await api.patch(`/auth/users/${editingUser.id}`, {
        name: editingUser.name,
        email: editingUser.email,
        role: editingUser.role,
        password: editingUser.password,
      });
      if (String(data.id) === String(currentUser?.id)) {
        setCurrentUser((user) => ({ ...user, ...data }));
      }
      setEditingUser(null);
      setError("Account updated.");
      await loadTeam();
    } catch (e) {
      setError(e.response?.data?.error || "Could not update account");
    } finally {
      setBusy(false);
    }
  }

  async function deleteUser(user) {
    if (
      !window.confirm(
        `Permanently delete ${user.name} (${user.email})? Their account and upload sessions will be removed. Clip assignments will be cleared.`,
      )
    )
      return;
    setBusy(true);
    try {
      const { data } = await api.delete(`/auth/users/${user._id}`);
      setEditingUser(null);
      setError(data.message || "Team member deleted.");
      await loadTeam();
    } catch (e) {
      setError(e.response?.data?.error || "Could not delete team member");
    } finally {
      setBusy(false);
    }
  }

  async function editCameraPlan(clip) {
    const current = JSON.stringify(clip.cameraSegments || [], null, 2);
    const raw = window.prompt(
      "Camera plan JSON (clip-relative seconds; speaker must match an uploaded source track):",
      current,
    );
    if (raw === null) return;
    try {
      await updateClip(clip._id, { cameraSegments: JSON.parse(raw) });
    } catch (e) {
      setError("Invalid camera plan JSON: " + e.message);
    }
  }

  if (!token) {
    if (showBrandIntro) return <BrandIntroScreen theme={theme} />;
    return (
      <LoginScreen
        theme={theme}
        onToggleTheme={() =>
          setTheme((current) => (current === "dark" ? "light" : "dark"))
        }
        onLogin={login}
        error={loginError}
      />
    );
  }

  return (
    <div
      className={`app${showWelcome ? " is-welcoming" : ""}${page === "activity" ? " activity-view" : ""}`}
      data-theme={theme}
    >
      {showWelcome && <WelcomeScreen name={currentUser?.name} />}
      <a className="skip-link" href="#workspace-main">
        Skip to main content
      </a>
      <WorkspaceSidebar
        page={page}
        user={currentUser}
        showRecentPodcasts={showRecentPodcasts}
        onNavigate={(nextPage) => {
          setShowRecentPodcasts(false);
          setPage(nextPage);
          setError("");
        }}
        onToggleRecentPodcasts={() => {
          setShowRecentPodcasts(true);
          setPage("dashboard");
          setError("");
        }}
        onSignOut={() => {
          localStorage.removeItem("cf_token");
          setToken(null);
          setCurrentUser(null);
          setLocalMediaDirectory(null);
          setLocalMediaDirectoryName('');
          setShowWelcome(false);
          setShowBrandIntro(true);
          setPage("dashboard");
          setShowRecentPodcasts(false);
          setError("");
          setLoginError("");
        }}
      />
      <main ref={pageTransitionRef} className="main" id="workspace-main" tabIndex={-1}>
        <WorkspaceHeader
          page={page}
          title={
            page === "detail"
              ? selected?.title
              : page === "team"
                ? "Team and audit log"
                  : page === "activity"
                    ? "Recent activity"
                    : "Podcast workspace"
          }
          theme={theme}
          onToggleTheme={() =>
            setTheme((current) => (current === "dark" ? "light" : "dark"))
          }
          onRefresh={
            ["team", "activity"].includes(page)
              ? loadTeam
              : page === "dashboard"
                ? refreshDashboard
                : refresh
          }
          notifications={notifications}
          onClearNotifications={() => setNotifications([])}
          onRetryNotification={retryNotification}
          retryingNotificationIds={retryingNotificationIds}
        />
        {error && (
          <div className="notice" role="status" aria-live="polite">
            <span>{error}</span>
            <button
              type="button"
              className="notice-dismiss"
              onClick={() => setError("")}
              aria-label="Dismiss message"
            >
              Dismiss
            </button>
          </div>
        )}
        {page === "activity" && currentUser?.role === "admin" ? (
          <RecentActivityPage
            activity={activity}
            busy={busy}
            onClearActivity={clearActivity}
          />
        ) : page === "team" && currentUser?.role === "admin" ? (
          <WorkspaceProvider
            value={{
              data: {
                users,
                activity,
                backupStatus,
                newUser,
                editingUser,
                busy,
                currentUser,
              },
              actions: {
                setNewUser,
                createUser,
                setEditingUser,
                updateUser,
                deleteUser,
                startEditingUser,
                recordRestoreTest,
                clearActivity,
              },
            }}
          >
            <TeamPage />
          </WorkspaceProvider>
        ) : page === "dashboard" ? (
          <WorkspaceProvider
            value={{
              data: {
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
                podcastSearch,
                podcastStatusFilter,
                podcastDateFrom,
                podcastDateTo,
                projectFolder,
                projectTags,
                folderFilter,
                folderOptions,
                allPodcastsSelected,
                selectedPodcastIds,
                canDeletePodcasts,
                showRecentPodcasts,
                podcastsLoaded,
                podcastsLoadFailed: Boolean(podcastsLoadError),
                podcastsLoadError,
              },
              actions: {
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
              },
            }}
          >
            <DashboardPage />
          </WorkspaceProvider>
        ) : page === "detail" && !selected ? (
          <section
            className="empty-state workspace-restore-state"
            role="status"
            aria-live="polite"
          >
            <h3>
              {restorePodcastError
                ? "Could not reopen podcast"
                : "Restoring podcast workspace…"}
            </h3>
            {restorePodcastError && (
              <p className="muted">{restorePodcastError}</p>
            )}
            {restorePodcastError && (
              <div className="workspace-restore-actions">
                <button
                  type="button"
                  className="secondary"
                  onClick={() => setRestoreAttempt((attempt) => attempt + 1)}
                >
                  Retry
                </button>
                <button type="button" onClick={() => setPage("dashboard")}>
                  Back to podcasts
                </button>
              </div>
            )}
          </section>
        ) : page === "detail" ? (
          <WorkspaceProvider
            value={{
              data: {
                selected,
                clips,
                busy,
                theme,
                sourceKind,
                speakerKey,
                extraFiles,
                localMediaDirectoryName,
                localMediaCopyStatus,
                transcriptLines,
                transcriptVisible,
                hasTranscript,
                selectedExportFormat,
                hasStoryMomentJob,
                hasOpusClipJob,
                assignees,
                savingTranscript,
                previewSource,
                uploadProgress,
              },
              actions: {
                setSourceKind,
                setSpeakerKey,
                setExtraFiles,
                chooseLocalMediaFolder,
                stopPodcastJob,
                stopGeneration,
                restartPodcastJob,
                transcribe,
                generateStories,
                generateClipSuggestions,
                generateOpusClips,
                uploadMore,
                setExportFormat,
                exportTranscript,
                saveTranscript,
                exportClipMetadata,
                exportStoryMetadata,
                setOpenTranscriptFor,
                updateClip,
                editCameraPlan,
                renderClip,
                previewSourceClip,
                closeSourcePreview,
                previewClip,
                downloadClip,
                exportProject,
                exportProjectZip,
                deleteRenderedClip,
              },
            }}
          >
            <PodcastDetailPage key={selected?._id || "podcast-detail"} />
          </WorkspaceProvider>
        ) : null}
      </main>
    </div>
  );
}
