"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Mic, MicOff } from "lucide-react";
import { useRouter } from "next/navigation";

type AssistantState =
  | "idle"
  | "starting"
  | "listening"
  | "processing"
  | "speaking"
  | "unsupported"
  | "error";

type SpeechRecognitionLike = {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorLike) => void) | null;
  onend: (() => void) | null;
  onstart?: (() => void) | null;
};

type SpeechRecognitionEventLike = {
  results: {
    [index: number]: {
      [index: number]: { transcript: string };
      isFinal: boolean;
    };
    length: number;
  };
};

type SpeechRecognitionErrorLike = { error: string };

type JournalEntry = {
  id?: string;
  pair?: string;
  savedAt?: string;
  result?: string;
  rMultiple?: string;
  pnl?: string;
  direction?: string;
  date?: string;
  setupType?: string;
  exitReason?: string;
};

type ChecklistSnapshot = {
  id?: string;
  pair?: string;
  createdAt?: string;
  overallScore?: number;
  setupValid?: boolean;
  timeframes?: { label?: string; score?: number }[];
};

declare global {
  interface Window {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  }
}

const JOURNAL_KEY = "tradewing.journalEntries";
const SNAPSHOT_KEY = "tradewing.checklistSnapshots";

function getSpeechRecognition() {
  if (typeof window === "undefined") return null;
  return window.SpeechRecognition || window.webkitSpeechRecognition || null;
}

function getPreferredVoice() {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    return undefined;
  }
  const voices = window.speechSynthesis.getVoices();
  return (
    voices.find((voice) => /david|mark|daniel|george|james|ryan|alex/i.test(voice.name)) ||
    voices.find((voice) => voice.lang.toLowerCase().startsWith("en")) ||
    voices[0]
  );
}

function normalizeSpeech(value: string) {
  return value
    .toLowerCase()
    .replace(/[.,!?]/g, " ")
    .replace(/\b(victor|vectors)\b/g, "vector")
    .replace(/\bcheck list\b/g, "checklist")
    .replace(/\bsunday swing\b/g, "sunday planning")
    .replace(/\s+/g, " ")
    .trim();
}

function includesAny(text: string, values: string[]) {
  return values.some((value) => text.includes(value));
}

function readArray<T>(key: string): T[] {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const value: unknown = JSON.parse(raw);
    return Array.isArray(value) ? (value as T[]) : [];
  } catch {
    return [];
  }
}

function formatR(value: unknown): number | null {
  const text = String(value ?? "").trim();
  if (!text) return null;
  const match = text.match(/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)\s*R?$/i);
  if (!match) return null;
  const parsed = Number(text.replace(/R$/i, "").trim());
  return Number.isFinite(parsed) ? parsed : null;
}

export default function VectorAssistant() {
  const router = useRouter();
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const activeRef = useRef(false);
  const listeningRef = useRef(false);
  const speakingRef = useRef(false);
  const pausedForSpeechRef = useRef(false);
  const restartTimerRef = useRef<number | null>(null);
  const lastCommandRef = useRef("");
  const lastCommandTimeRef = useRef(0);
  const [enabled, setEnabled] = useState(false);
  const [state, setState] = useState<AssistantState>("idle");

  const clearRestartTimer = useCallback(() => {
    if (restartTimerRef.current !== null && typeof window !== "undefined") {
      window.clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
  }, []);

  const restartRecognitionSoon = useCallback((delay = 300) => {
    clearRestartTimer();
    restartTimerRef.current = window.setTimeout(() => {
      restartTimerRef.current = null;
      const recognition = recognitionRef.current;
      if (!activeRef.current || speakingRef.current || !recognition) return;
      try {
        pausedForSpeechRef.current = false;
        recognition.start();
        listeningRef.current = true;
        setState("starting");
      } catch {
        listeningRef.current = false;
        setState("error");
        clearRestartTimer();
        restartTimerRef.current = window.setTimeout(() => {
          restartTimerRef.current = null;
          if (activeRef.current && !speakingRef.current) restartRecognitionSoon(500);
        }, 500);
      }
    }, delay);
  }, [clearRestartTimer]);

  const stopRecognitionForSpeech = useCallback(() => {
    listeningRef.current = false;
    pausedForSpeechRef.current = true;
    try {
      recognitionRef.current?.stop();
    } catch {
      // Recognition may already have stopped.
    }
  }, []);

  const speak = useCallback((message: string) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      setState(activeRef.current ? "listening" : "idle");
      if (activeRef.current) restartRecognitionSoon(250);
      return;
    }

    stopRecognitionForSpeech();
    speakingRef.current = true;
    setState("speaking");
    window.speechSynthesis.cancel();

    const utterance = new SpeechSynthesisUtterance(message);
    const voice = getPreferredVoice();
    if (voice) utterance.voice = voice;
    utterance.rate = 1.02;
    utterance.pitch = 0.92;
    utterance.volume = 0.9;

    const finishSpeaking = () => {
      speakingRef.current = false;
      if (activeRef.current) restartRecognitionSoon(350);
      else setState("idle");
    };
    utterance.onend = finishSpeaking;
    utterance.onerror = finishSpeaking;
    window.speechSynthesis.speak(utterance);
  }, [restartRecognitionSoon, stopRecognitionForSpeech]);

  const runCommand = useCallback((rawText: string) => {
    const fullText = normalizeSpeech(rawText);
    const text = fullText.replace(/\bvector\b/g, "").trim() || fullText;
    const now = Date.now();

    if (text === lastCommandRef.current && now - lastCommandTimeRef.current < 1800) return;
    lastCommandRef.current = text;
    lastCommandTimeRef.current = now;
    setState("processing");

    const say = (message: string) => speak(message);
    const pairMatch = text.match(/\b(xau\s?usd|eur\s?usd|gbp\s?usd|usd\s?jpy|aud\s?usd|nzd\s?usd|usd\s?cad|usd\s?chf|cad\s?jpy|eur\s?jpy|gbp\s?jpy)\b/i);
    const pair = pairMatch?.[0].replace(/\s+/g, "").toUpperCase();

    if (includesAny(text, ["delete", "clear all", "remove all", "erase"])) {
      say("I will not delete or modify saved data by voice. Please use the controls on the page.");
      return;
    }

    if (includesAny(text, ["what can you do", "help", "commands", "how can you help"])) {
      say("I can navigate TradeWing, summarize your saved journal, report win rate and average R, find recent trades by pair, summarize checklist snapshots, and explain your trading rules. I cannot place trades or delete records.");
      return;
    }

    if (includesAny(text, ["dashboard", "home", "main page"])) {
      router.push("/");
      say("Opening dashboard.");
      return;
    }
    if (text.includes("checklist") || text.includes("direction engine")) {
      if (includesAny(text, ["score", "snapshot", "valid", "ready", "status"])) {
        const snapshots = readArray<ChecklistSnapshot>(SNAPSHOT_KEY);
        const selected = snapshots
          .filter((item) => !pair || item.pair?.toUpperCase() === pair)
          .sort((a, b) => Date.parse(b.createdAt ?? "") - Date.parse(a.createdAt ?? ""));
        if (!selected.length) {
          say(pair ? `I could not find a saved checklist snapshot for ${pair}.` : "I could not find a saved checklist snapshot.");
          return;
        }
        const latest = selected[0];
        say(`${latest.pair ?? "Your pair"} latest saved checklist score is ${Math.round(Number(latest.overallScore) || 0)} percent. ${latest.setupValid ? "It was marked setup valid." : "It was marked not ready."}`);
        return;
      }
      router.push("/checklist");
      say("Opening checklist.");
      return;
    }

    if (includesAny(text, ["journal", "journaling", "trade log", "saved trades", "how many trades", "win rate", "average r", "average return", "latest trade", "last trade", "trade result", "profit and loss"])) {
      const entries = readArray<JournalEntry>(JOURNAL_KEY)
        .filter((entry) => !pair || entry.pair?.toUpperCase() === pair)
        .sort((a, b) => Date.parse(b.savedAt ?? "") - Date.parse(a.savedAt ?? ""));
      const closed = entries.filter((entry) => ["WIN", "LOSS"].includes(String(entry.result).toUpperCase()));
      const wins = closed.filter((entry) => String(entry.result).toUpperCase() === "WIN").length;
      const losses = closed.length - wins;
      const winRate = closed.length ? Math.round((wins / closed.length) * 100) : null;
      const rs = closed.map((entry) => formatR(entry.rMultiple)).filter((n): n is number => n !== null);
      const averageR = rs.length ? rs.reduce((sum, n) => sum + n, 0) / rs.length : null;

      if (includesAny(text, ["win rate", "winning percentage"])) {
        say(closed.length ? `${pair ? pair + " " : ""}win rate is ${winRate} percent across ${closed.length} closed trades.` : "There are no closed trades recorded for that selection yet.");
        return;
      }
      if (includesAny(text, ["average r", "average return"])) {
        say(averageR !== null ? `${pair ? pair + " " : ""}average recorded R is ${averageR.toFixed(2)} R across ${rs.length} trades with an R multiple entered.` : "There are no valid R multiples recorded for that selection yet.");
        return;
      }
      if (includesAny(text, ["how many trades", "total trades", "trade count"])) {
        say(`There ${entries.length === 1 ? "is" : "are"} ${entries.length} saved journal ${entries.length === 1 ? "entry" : "entries"}${pair ? " for " + pair : ""}. ${closed.length} are closed wins or losses.`);
        return;
      }
      if (includesAny(text, ["latest trade", "last trade", "trade result", "profit and loss"])) {
        const latest = entries[0];
        if (!latest) {
          say("I could not find a saved journal entry for that selection.");
          return;
        }
        const result = latest.result ? String(latest.result).toLowerCase() : "not recorded";
        const r = formatR(latest.rMultiple);
        say(`Latest ${latest.pair ?? ""} journal entry is marked ${result}${r !== null ? ` at ${r} R` : ""}${latest.direction ? ", " + latest.direction : ""}.`);
        return;
      }
      if (includesAny(text, ["summary", "performance", "analytics", "statistics", "journal stats"])) {
        say(`Journal summary${pair ? " for " + pair : ""}: ${entries.length} entries, ${wins} wins, ${losses} losses${winRate !== null ? `, win rate ${winRate} percent` : ""}${averageR !== null ? `, average R ${averageR.toFixed(2)}` : ""}.`);
        return;
      }
      router.push("/journal");
      say("Opening journal.");
      return;
    }

    if (includesAny(text, ["review", "history"])) {
      router.push("/review");
      say("Opening review.");
      return;
    }
    if (includesAny(text, ["sunday", "weekly planning", "week planning"])) {
      router.push("/sunday-planning");
      say("Opening Sunday planning.");
      return;
    }
    if (includesAny(text, ["settings", "preferences"])) {
      router.push("/settings");
      say("Opening settings.");
      return;
    }
    if (includesAny(text, ["terminal", "new trade", "trading workspace"])) {
      router.push("/terminal");
      say("Opening the trading workspace.");
      return;
    }
    if (includesAny(text, ["today focus", "today's focus", "mission", "focus today"])) {
      say("Today's focus is discipline. One setup. Maximum quality. No forced trades.");
      return;
    }
    if (includesAny(text, ["explain checklist", "what is checklist"])) {
      say("The checklist is your pre-trade Direction Engine. Use it to assess higher-timeframe bias, confluence, entry confirmation, and whether the setup meets your rules.");
      return;
    }
    if (includesAny(text, ["explain journal", "what is journal"])) {
      say("The journal records trade details, execution, emotions, results, lessons, and any linked checklist snapshot.");
      return;
    }
    if (includesAny(text, ["explain sunday", "what is sunday planning"])) {
      say("Sunday planning helps you prepare pairs for the week, mark areas of interest, and define what confirmation you are waiting for.");
      return;
    }
    if (includesAny(text, ["explain review", "what is review"])) {
      say("Review is where you study completed trades and performance using your saved records.");
      return;
    }
    if (includesAny(text, ["aoi", "area of interest"])) {
      say("AOI means area of interest: a price zone you have identified for possible support, resistance, rejection, or a trading decision.");
      return;
    }
    if (includesAny(text, ["sos", "sign of strength"])) {
      say("SOS means sign of strength. Treat it as confirmation within your strategy, not a reason to force an entry.");
      return;
    }
    if (includesAny(text, ["risk to reward", "risk reward", "rr"])) {
      say("Risk to reward compares the amount you risk with your potential target. A one to two ratio means risking one unit to target two units.");
      return;
    }
    if (text.includes("discipline")) {
      say("Discipline means waiting for your rules, respecting risk limits, and avoiding revenge trades or forced entries.");
      return;
    }
    if (text.includes("where") && text.includes("data")) {
      say("Your journal entries and checklist snapshots are stored in this browser's local storage on this device. Clearing browser data can remove them.");
      return;
    }
    if (includesAny(text, ["live price", "current price", "news", "alert", "market alert"])) {
      say("I do not yet provide live prices or news through voice commands. Please check the market data shown in TradeWing and verify it with your source.");
      return;
    }
    if (includesAny(text, ["open", "show", "explain", "what", "how", "where"]) || fullText.includes("vector")) {
      say("I do not have that command yet. Say help to hear the available commands.");
    } else {
      say("I did not catch a supported command. Say help to hear what I can do.");
    }
  }, [router, speak]);

  const createRecognition = useCallback(() => {
    const Recognition = getSpeechRecognition();
    if (!Recognition) {
      setState("unsupported");
      setEnabled(false);
      return null;
    }

    const recognition = new Recognition();
    recognition.continuous = true;
    recognition.interimResults = false;
    recognition.lang = "en-US";

    recognition.onstart = () => {
      listeningRef.current = true;
      if (activeRef.current && !speakingRef.current) setState("listening");
    };
    recognition.onresult = (event) => {
      const latest = event.results[event.results.length - 1];
      if (!latest?.isFinal || speakingRef.current) return;
      listeningRef.current = false;
      runCommand(latest[0].transcript);
    };
    recognition.onerror = (event) => {
      listeningRef.current = false;
      if (!activeRef.current || speakingRef.current) return;

      if (event.error === "no-speech" || event.error === "aborted") {
        restartRecognitionSoon(250);
        return;
      }
      if (event.error === "not-allowed" || event.error === "service-not-allowed") {
        activeRef.current = false;
        setEnabled(false);
        setState("error");
        return;
      }
      if (event.error === "audio-capture") {
        activeRef.current = false;
        setEnabled(false);
        setState("error");
        return;
      }
      if (event.error === "network") {
        activeRef.current = false;
        setEnabled(false);
        setState("error");
        return;
      }
      setState("error");
      restartRecognitionSoon(700);
    };
    recognition.onend = () => {
      listeningRef.current = false;
      if (!activeRef.current || speakingRef.current || pausedForSpeechRef.current) return;
      restartRecognitionSoon(250);
    };
    return recognition;
  }, [restartRecognitionSoon, runCommand]);

  const startAssistant = useCallback(() => {
    if (activeRef.current) return;
    if (!("speechSynthesis" in window)) {
      setState("unsupported");
      return;
    }
    const recognition = createRecognition();
    if (!recognition) return;

    recognitionRef.current = recognition;
    activeRef.current = true;
    setEnabled(true);
    setState("starting");
    speak("Vector online. Listening for your command.");
  }, [createRecognition, speak]);

  const stopAssistant = useCallback(() => {
    activeRef.current = false;
    listeningRef.current = false;
    speakingRef.current = false;
    pausedForSpeechRef.current = false;
    clearRestartTimer();

    try {
      recognitionRef.current?.abort();
    } catch {
      // Already stopped.
    }
    recognitionRef.current = null;
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setEnabled(false);
    setState("idle");
  }, [clearRestartTimer]);

  useEffect(() => {
    if ("speechSynthesis" in window) window.speechSynthesis.getVoices();
    return () => {
      activeRef.current = false;
      listeningRef.current = false;
      speakingRef.current = false;
      pausedForSpeechRef.current = false;
      if (restartTimerRef.current !== null) window.clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
      try {
        recognitionRef.current?.abort();
      } catch {
        // Already stopped.
      }
      recognitionRef.current = null;
      if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    };
  }, []);

  const statusText: Record<AssistantState, string> = {
    idle: "Activate VECTOR",
    starting: "VECTOR starting",
    listening: "VECTOR listening",
    processing: "VECTOR processing command",
    speaking: "VECTOR speaking",
    unsupported: "Voice recognition is not supported in this browser",
    error: "VECTOR voice error — check microphone permission and browser connection",
  };

  const unavailable = state === "unsupported";
  const activeTone = enabled && ["starting", "listening", "processing", "speaking"].includes(state);

  return (
    <button
      type="button"
      onClick={enabled ? stopAssistant : startAssistant}
      title={statusText[state]}
      aria-label={enabled ? "Deactivate VECTOR assistant" : statusText[state]}
      aria-pressed={enabled}
      className={`relative flex h-8 w-8 items-center justify-center rounded-full border transition ${
        state === "error" || unavailable
          ? "border-red-500/70 bg-red-950/30 text-red-300"
          : activeTone
            ? "border-[#159BFF] bg-[#0D2A41] text-[#159BFF] shadow-[0_0_10px_rgba(21,155,255,0.25)]"
            : "border-[#23384C] text-slate-400 hover:bg-[#0C1A26] hover:text-[#159BFF]"
      }`}
    >
      {enabled ? <Mic size={16} /> : <MicOff size={16} />}
      {enabled && (
        <span
          className={`absolute -right-[2px] -top-[2px] h-[7px] w-[7px] rounded-full ${
            state === "error" ? "bg-red-400" : "bg-[#19D5A2]"
          }`}
          aria-hidden="true"
        />
      )}
    </button>
  );
}
