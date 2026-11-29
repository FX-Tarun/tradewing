
"use client";

import VectorAssistant from "./VectorAssistant";
import type { ReactNode } from "react";
import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { Bell } from "lucide-react";
import Sidebar from "./Sidebar";
import StartupAnimation from "./StartupAnimation";
import ActivationScene, {
  ACTIVATION_FADE_START,
  ACTIVATION_REVEAL_TIME,
  TL as ACTIVATION_TIMELINE,
} from "./ActivationScene";

const ACTIVATION_TRACK = "/audio/vector-intro.mp3";

const DASHBOARD_TRACKS = [
  "/Audio/dashboard/dashboard-01-startup.mp3",
  "/Audio/dashboard/dashboard-02.mp3",
  "/Audio/dashboard/dashboard-03.mp3",
  "/Audio/dashboard/dashboard-04.mp3",
];

const JOURNAL_TRACKS = [
  "/Audio/journal/journal-01.mp3",
  "/Audio/journal/journal-02.mp3",
];

function isDashboardPath(pathname: string) {
  const path = pathname.toLowerCase();
  return path === "/" || path.includes("dashboard");
}

function isJournalPath(pathname: string) {
  return pathname.toLowerCase().includes("journal");
}

function formatDate(date: Date) {
  return new Intl.DateTimeFormat("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(date);
}

function formatTime(date: Date) {
  return new Intl.DateTimeFormat("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  }).format(date);
}

type AudioManager = {
  activation: HTMLAudioElement | null;
  activationStarted: boolean;
  activationFinished: boolean;
  activationWaitingForGesture: boolean;

  dashboard: HTMLAudioElement | null;
  journal: HTMLAudioElement | null;

  dashboardTrackIndex: number;
  journalTrackIndex: number;

  dashboardStarted: boolean;
  journalStarted: boolean;

  dashboardFadeTimer: number | null;
  dashboardVolumeTimer: number | null;
  journalRestartTimer: number | null;

  dashboardReturnVolume: boolean;
  journalWaiting: boolean;
  initialized: boolean;
};

declare global {
  interface Window {
    __TRADEWING_AUDIO__?: AudioManager;
  }
}

function getAudioManager(): AudioManager {
  if (typeof window === "undefined") {
    throw new Error("Audio manager can only be created in the browser.");
  }

  if (!window.__TRADEWING_AUDIO__) {
    window.__TRADEWING_AUDIO__ = {
      activation: null,
      activationStarted: false,
      activationFinished: false,
      activationWaitingForGesture: false,

      dashboard: null,
      journal: null,

      dashboardTrackIndex: 0,
      journalTrackIndex: 0,

      dashboardStarted: false,
      journalStarted: false,

      dashboardFadeTimer: null,
      dashboardVolumeTimer: null,
      journalRestartTimer: null,

      dashboardReturnVolume: false,
      journalWaiting: false,
      initialized: false,
    };
  }

  return window.__TRADEWING_AUDIO__;
}

// Accessors handed to the cinematic scene. The scene reads the activation
// soundtrack's currentTime directly as its master clock.
function getActivationAudio(): HTMLAudioElement | null {
  return window.__TRADEWING_AUDIO__?.activation ?? null;
}

function isWaitingForActivationGesture(): boolean {
  return window.__TRADEWING_AUDIO__?.activationWaitingForGesture ?? false;
}

function getTimeInZone(timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date());

  const hour = Number(
    parts.find((part) => part.type === "hour")?.value
  );

  const minute = Number(
    parts.find((part) => part.type === "minute")?.value
  );

  return hour * 60 + minute;
}

function isSessionOpen(timeZone: string) {
  const minutes = getTimeInZone(timeZone);
  return minutes >= 8 * 60 && minutes < 17 * 60;
}

function getForexSession() {
  const london = isSessionOpen("Europe/London");
  const newYork = isSessionOpen("America/New_York");
  const tokyo = isSessionOpen("Asia/Tokyo");

  if (london && newYork) {
    return "London · NY Overlap";
  }

  if (london) return "London";
  if (newYork) return "New York";
  if (tokyo) return "Tokyo";

  return "Sydney";
}

export default function AppShell({
  children,
}: {
  children: ReactNode;
}) {
  const pathname = usePathname();
  const routeRef = useRef(pathname || "/");


  const [now, setNow] = useState<Date | null>(null);
  const [session, setSession] = useState("Loading...");

  // Intro sequence states.
  const [startupComplete, setStartupComplete] = useState(false);
  const [introFinished, setIntroFinished] = useState(false);
  const [sceneUnmounted, setSceneUnmounted] = useState(false);

  // Guards the one-step hand-off from the final glare to the dashboard.
  const revealedRef = useRef(false);
  const activationBaseVolumeRef = useRef<number | null>(null);

  // The final canvas glare is the only transition. At its completed endpoint,
  // the canvas is hidden synchronously and the dashboard is exposed immediately.
  const revealDashboard = useCallback(() => {
    if (revealedRef.current) return;
    revealedRef.current = true;

    setIntroFinished(true);
    setSceneUnmounted(true);
  }, []);

  // The audio manager's listeners are registered once, so they reach the
  // current reveal callback through this ref.
  const revealRef = useRef(revealDashboard);
  revealRef.current = revealDashboard;
  // Left-click anywhere on the activation scene to skip directly
// to the dashboard while preserving the soundtrack's final fade.
const handleSkipActivation = useCallback(() => {
  if (revealedRef.current) return;

  const audio = window.__TRADEWING_AUDIO__?.activation;

  // Reveal and permanently unmount the activation scene.
  revealDashboard();

  // Skip to the existing final soundtrack segment rather than
  // abruptly cutting the activation music.
  if (audio && !audio.ended) {
    try {
      if (audio.currentTime < ACTIVATION_REVEAL_TIME) {
        audio.currentTime = Math.min(
          ACTIVATION_REVEAL_TIME,
          audio.duration || ACTIVATION_REVEAL_TIME
        );
      }
    } catch {
      // Dashboard reveal should not depend on audio seeking.
    }
  }
}, [revealDashboard]);

  // Called every frame with the soundtrack's playback time. The music fade
  // remains unchanged and continues naturally until the MP3 ends at 36.741678 s.
  const handleActivationTime = useCallback((t: number) => {
    if (t < ACTIVATION_FADE_START) return;

    const audio = window.__TRADEWING_AUDIO__?.activation;
    if (!audio) return;

    if (activationBaseVolumeRef.current === null) {
      activationBaseVolumeRef.current = audio.volume;
    }

    // Preserve the existing soundtrack fade exactly; do not pause or alter playback.
    const k = Math.min(
      1,
      Math.max(
        0,
        (t - ACTIVATION_FADE_START) /
          (ACTIVATION_TIMELINE.END - ACTIVATION_FADE_START)
      )
    );
    const gain = 1 - k * k * (3 - 2 * k);

    audio.volume = Math.min(
      1,
      Math.max(0, activationBaseVolumeRef.current * gain)
    );
  }, []);

  // Clock and forex session.
  useEffect(() => {
    const updateClock = () => {
      setNow(new Date());
      setSession(getForexSession());
    };

    updateClock();

    const timer = window.setInterval(updateClock, 1000);

    return () => window.clearInterval(timer);
  }, []);

  // Keep the current route available to the audio manager.
  useEffect(() => {
    routeRef.current = pathname || "/";
  }, [pathname]);

  // Audio manager.
  useEffect(() => {
    const manager = getAudioManager();

    // Activation audio.
    if (!manager.activation) {
      manager.activation = new Audio(ACTIVATION_TRACK);
      manager.activation.preload = "auto";
      manager.activation.volume = 0.85;
      manager.activation.loop = false;
    }

    // Dashboard audio.
    if (!manager.dashboard) {
      manager.dashboard = new Audio(DASHBOARD_TRACKS[0]);
      manager.dashboard.preload = "auto";
      manager.dashboard.volume = 0.8;
    }

    // Journal audio.
    if (!manager.journal) {
      manager.journal = new Audio(JOURNAL_TRACKS[0]);
      manager.journal.preload = "auto";
      manager.journal.volume = 0.65;
    }

    const activationAudio = manager.activation;
    const dashboardAudio = manager.dashboard;
    const journalAudio = manager.journal;

    const safePlay = async (audio: HTMLAudioElement) => {
      try {
        await audio.play();
      } catch {
        // Browser autoplay restrictions may block playback.
      }
    };

    const clearDashboardFade = () => {
      if (manager.dashboardFadeTimer !== null) {
        window.clearInterval(manager.dashboardFadeTimer);
        manager.dashboardFadeTimer = null;
      }
    };

    const clearJournalRestart = () => {
      if (manager.journalRestartTimer !== null) {
        window.clearTimeout(manager.journalRestartTimer);
        manager.journalRestartTimer = null;
      }

      manager.journalWaiting = false;
    };

    const pauseDashboard = () => {
      clearDashboardFade();
      manager.dashboardReturnVolume = false;
      dashboardAudio.pause();
    };

    const pauseJournal = () => {
      journalAudio.pause();
    };

    const startDashboardTrack = (index: number) => {
      if (!isDashboardPath(routeRef.current)) return;

      clearDashboardFade();

      manager.dashboardTrackIndex = index;
      manager.dashboardReturnVolume = false;

      dashboardAudio.src = DASHBOARD_TRACKS[index];
      dashboardAudio.currentTime = 0;
      dashboardAudio.volume = index === 0 ? 0.8 : 0.65;

      manager.dashboardStarted = true;

      void safePlay(dashboardAudio);
    };

    const fadeDashboardBackIn = () => {
      clearDashboardFade();

      manager.dashboardReturnVolume = true;
      dashboardAudio.volume = 0.4;

      const startedAt = Date.now();
      const duration = 2000;

      manager.dashboardFadeTimer = window.setInterval(() => {
        const progress = Math.min(
          1,
          (Date.now() - startedAt) / duration
        );

        dashboardAudio.volume = 0.4 + 0.25 * progress;

        if (progress >= 1) {
          clearDashboardFade();
          dashboardAudio.volume = 0.65;
        }
      }, 50);
    };

    const startOrResumeDashboard = () => {
      if (!isDashboardPath(routeRef.current)) return;

      pauseJournal();

      if (!manager.dashboardStarted) {
        startDashboardTrack(0);
        return;
      }

      if (dashboardAudio.paused && !dashboardAudio.ended) {
        fadeDashboardBackIn();
        void safePlay(dashboardAudio);
      }
    };

    const startJournalTrack = (index: number) => {
      if (!isJournalPath(routeRef.current)) return;

      clearJournalRestart();

      manager.journalTrackIndex = index;
      manager.journalWaiting = false;

      journalAudio.src = JOURNAL_TRACKS[index];
      journalAudio.currentTime = 0;
      journalAudio.volume = 0.65;

      manager.journalStarted = true;

      void safePlay(journalAudio);
    };

    const queueJournalRestart = () => {
      if (manager.journalRestartTimer !== null) return;

      manager.journalWaiting = true;

      manager.journalRestartTimer = window.setTimeout(() => {
        manager.journalRestartTimer = null;

        if (!isJournalPath(routeRef.current)) {
          manager.journalWaiting = false;
          return;
        }

        startJournalTrack(0);
      }, 5000);
    };

    const startOrResumeJournal = () => {
      if (!isJournalPath(routeRef.current)) return;

      pauseDashboard();

      if (!manager.journalStarted) {
        startJournalTrack(0);
        return;
      }

      if (manager.journalWaiting) return;

      if (journalAudio.paused && !journalAudio.ended) {
        void safePlay(journalAudio);
      }
    };

    const handleDashboardEnded = () => {
      if (!isDashboardPath(routeRef.current)) return;

      const nextTrack = manager.dashboardTrackIndex + 1;

      if (nextTrack < DASHBOARD_TRACKS.length) {
        startDashboardTrack(nextTrack);
      } else {
        manager.dashboardTrackIndex = 0;
        manager.dashboardStarted = false;
      }
    };

    const handleJournalEnded = () => {
      if (!isJournalPath(routeRef.current)) return;

      const nextTrack = manager.journalTrackIndex + 1;

      if (nextTrack < JOURNAL_TRACKS.length) {
        startJournalTrack(nextTrack);
      } else {
        queueJournalRestart();
      }
    };

    const startDashboardVolumeController = () => {
      if (manager.dashboardVolumeTimer !== null) return;

      manager.dashboardVolumeTimer = window.setInterval(() => {
        if (
          !isDashboardPath(routeRef.current) ||
          dashboardAudio.paused ||
          manager.dashboardTrackIndex !== 0
        ) {
          return;
        }

        if (
          manager.dashboardFadeTimer !== null ||
          manager.dashboardReturnVolume
        ) {
          return;
        }

        const time = dashboardAudio.currentTime;

        if (time < 25) {
          dashboardAudio.volume = 0.8;
        } else if (time < 40) {
          const progress = (time - 25) / 15;

          dashboardAudio.volume = Math.max(
            0.45,
            0.8 - 0.35 * progress
          );
        } else {
          dashboardAudio.volume = 0.45;
        }
      }, 100);
    };

    // Activation playback fallback.
    const retryActivation = () => {
      clearActivationRetry();
      void startActivation();
    };

    const waitForActivationGesture = () => {
      if (manager.activationWaitingForGesture) return;

      manager.activationWaitingForGesture = true;

      window.addEventListener("pointerdown", retryActivation);
      window.addEventListener("keydown", retryActivation);
      window.addEventListener("touchstart", retryActivation);
    };

    const clearActivationRetry = () => {
      if (!manager.activationWaitingForGesture) return;

      window.removeEventListener("pointerdown", retryActivation);
      window.removeEventListener("keydown", retryActivation);
      window.removeEventListener("touchstart", retryActivation);

      manager.activationWaitingForGesture = false;
    };

    const startActivation = async () => {
      if (manager.activationFinished) return;

      if (manager.activationStarted) return;

      try {
        await activationAudio.play();

        manager.activationStarted = true;
        clearActivationRetry();
      } catch {
        waitForActivationGesture();
      }
    };

    const finishActivation = () => {
      if (manager.activationFinished) return;

      manager.activationFinished = true;
      clearActivationRetry();

      // The canvas has already revealed the dashboard at 36.0 s on the normal
      // path. This remains an idempotent fallback for audio errors/background tabs.
      revealRef.current();

      // Dashboard / journal music starts only after the activation
      // soundtrack has completely finished (unchanged behaviour).
      if (isDashboardPath(routeRef.current)) {
        startOrResumeDashboard();
      } else if (isJournalPath(routeRef.current)) {
        startOrResumeJournal();
      }
    };

    const syncAudioForRoute = () => {
      routeRef.current = pathname || "/";

      if (!manager.activationFinished || !introFinished) {
        pauseDashboard();
        pauseJournal();
        return;
      }

      if (isDashboardPath(routeRef.current)) {
        startOrResumeDashboard();
        return;
      }

      if (isJournalPath(routeRef.current)) {
        startOrResumeJournal();
        return;
      }

      pauseDashboard();
      pauseJournal();
    };

    if (!manager.initialized) {
      manager.initialized = true;

      dashboardAudio.addEventListener(
        "ended",
        handleDashboardEnded
      );

      journalAudio.addEventListener(
        "ended",
        handleJournalEnded
      );

      activationAudio.addEventListener(
        "ended",
        finishActivation
      );

      activationAudio.addEventListener(
        "error",
        finishActivation
      );

      startDashboardVolumeController();
    }

    syncAudioForRoute();

    // Start the activation soundtrack only when the logo animation is complete,
    // so it does not lose time while the startup animation is still playing.
    if (startupComplete && !manager.activationStarted && !manager.activationFinished) {
      void startActivation();
    }

    return () => {
      // Keep audio alive across navigation.
    };
  }, [pathname, startupComplete, introFinished]);

  // Background-tab fallback: reveal at the same 36.0 s endpoint if animation
  // frames are throttled and the canvas callback cannot run on time.
  useEffect(() => {
    const audio = getAudioManager().activation;
    if (!audio) return;

    const onTimeUpdate = () => {
      if (audio.currentTime >= ACTIVATION_REVEAL_TIME) {
        revealDashboard();
      }
    };

    audio.addEventListener("timeupdate", onTimeUpdate);

    return () => {
      audio.removeEventListener("timeupdate", onTimeUpdate);
    };
  }, [revealDashboard]);

  return (
    <div className="relative h-screen overflow-hidden bg-[#05090E] text-slate-100">

      {/* Existing logo animation; unmount immediately when its own sequence completes. */}
      {!startupComplete && (
        <StartupAnimation
          onComplete={() => setStartupComplete(true)}
        />
      )}

      {/* Browser-rendered VECTOR cinematic activation scene.
          Its timeline is driven by the soundtrack's playback time. */}
      {!sceneUnmounted && (
  <div
    className="fixed inset-0 z-[9998] overflow-hidden bg-[#03070d] cursor-pointer"
    onClick={(event) => {
      // Only a left mouse click should skip the activation.
      if (event.button !== 0) return;

      handleSkipActivation();
    }}
  >
    <ActivationScene
      getAudio={getActivationAudio}
      isWaitingForGesture={isWaitingForActivationGesture}
      active={!introFinished}
      onFlash={revealDashboard}
      onTime={handleActivationTime}
    />
  </div>
)}

      {/* Existing header. */}
      <header className="flex h-[80px] shrink-0 items-center justify-between border-b border-[#142A3D] bg-[#05090E] px-7">
        <div className="text-[27px] font-extrabold tracking-[-0.03em] text-white">
          Trade
          <span className="text-[#159BFF]">Wing</span>
        </div>

        <div className="flex items-center gap-5 text-[13px] font-bold">
          <VectorAssistant />

          <span className="text-slate-400">
            {now ? formatDate(now) : "Loading date…"}
          </span>

          <span className="h-5 w-px bg-[#23384C]" />

          <span className="text-slate-300 tabular-nums">
            {now ? formatTime(now) : "--:--:--"}
          </span>

          <span className="h-5 w-px bg-[#23384C]" />

          <span className="flex items-center gap-2 text-[#159BFF]">
            <span className="h-2 w-2 rounded-full bg-[#159BFF]" />
            {session}
          </span>

          <span className="h-5 w-px bg-[#23384C]" />

          <button
            type="button"
            aria-label="Notifications"
            className="flex h-8 w-8 items-center justify-center rounded-full text-slate-400 transition hover:bg-[#0C1A26] hover:text-slate-200"
          >
            <Bell size={17} />
          </button>
        </div>
      </header>

      {/* Existing sidebar and page content. */}
      <div className="flex h-[calc(100vh-80px)] min-h-0">
        <Sidebar />

        <main className="min-w-0 flex-1 overflow-y-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
