
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Lightbulb, Plus, BarChart3 } from "lucide-react";
import DepthText from "@/components/DepthText";
import { useRouter } from "next/navigation";
import {
  getSavedJournalEntries,
  getJournalSummary,
  type SavedJournalEntry,
} from "@/lib/journalStorage";
import {
  getAllSnapshots,
  type ChecklistSnapshot,
  type MarketBias,
} from "@/lib/checklistSnapshots";
import {
  MAX_WEEKLY_FOCUS,
  WEEKLY_FOCUS_STORAGE_KEY,
  getWeeklyFocus,
  saveWeeklyFocus,
  type WeeklyFocusState,
} from "@/lib/weeklyFocusStorage";

const Card = ({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) => (
  <div
    className={`relative rounded-2xl border border-white/[0.12] bg-[linear-gradient(135deg,rgba(17,36,54,0.78),rgba(7,15,24,0.70))] shadow-[0_12px_38px_rgba(0,0,0,0.30),inset_0_1px_0_rgba(255,255,255,0.10)] backdrop-blur-2xl ${className}`}
  >
    {children}
  </div>
);

type WatchlistBias = MarketBias | "Mixed";

type WatchlistPair = {
  pair: string;
  bias: WatchlistBias;
  type: "blue" | "red" | "neutral";
};

const WATCHLIST_SIZE = 5;

const CHART_DRAWINGS_STORAGE_KEY = "tradewing.chartDrawings.v1";
const MARKET_ANALYSIS_STORAGE_KEY = "tradewing.marketAnalysis.v1";
const MARKET_ANALYSIS_EVENT = "tradewing:market-analysis-updated";

type SavedAOI = {
  id: string;
  upper: number;
  lower: number;
};

type SavedMarketAnalysis = {
  pair: string;
  trend: "Bullish" | "Bearish" | "Neutral" | null;
  areas: SavedAOI[];
  updatedAt: number | null;
};

type AOIStatus = {
  id: string;
  upper: number;
  lower: number;
  status: string;
  distancePips: number | null;
};

type ChartStructureDrawing = {
  id: string;
  symbol: string;
  interval: string;
  tool: "ray" | "trendline" | "horizontal";
  label: "HH" | "HL" | "LH" | "LL";
  price1?: number;
  price2?: number;
  time1?: number;
  time2?: number;
  price?: number;
  createdAt: number;
};

type StructureLevel = {
  price: number;
  timestamp: number;
  createdAt: number;
};

type ActiveMarketStructure = {
  interval: string;
  direction: "Bullish" | "Bearish";
  levels: Partial<Record<"HH" | "HL" | "LH" | "LL", StructureLevel>>;
  updatedAt: number;
};

type MarketStructureResult = {
  pair: string;
  structureUpdatedAt: number;
  trend: "Bullish" | "Bearish";
  shift: "Bullish" | "Bearish" | null;
};

type CandleApiValue = {
  datetime: string;
  close: string | number;
};

function normalizeChartSymbol(value: string): string {
  return value.replace(/\s+/g, "").replace("/", "").toUpperCase();
}

function isChartStructureDrawing(value: unknown): value is ChartStructureDrawing {
  if (!value || typeof value !== "object") return false;

  const item = value as Record<string, unknown>;

  return (
    typeof item.id === "string" &&
    typeof item.symbol === "string" &&
    typeof item.interval === "string" &&
    (item.tool === "ray" ||
      item.tool === "trendline" ||
      item.tool === "horizontal") &&
    (item.label === "HH" ||
      item.label === "HL" ||
      item.label === "LH" ||
      item.label === "LL") &&
    typeof item.createdAt === "number"
  );
}

function parseChartTimestamp(value: string): number | null {
  const trimmed = value.trim();

  const normalized =
    /^\d{4}-\d{2}-\d{2}$/.test(trimmed)
      ? `${trimmed}T00:00:00Z`
      : /(?:Z|[+-]\d{2}:?\d{2})$/i.test(trimmed)
        ? trimmed
        : `${trimmed.replace(" ", "T")}Z`;

  const parsed = Date.parse(normalized);

  return Number.isFinite(parsed) ? parsed : null;
}

function getIntervalMilliseconds(interval: string): number | null {
  const known: Record<string, number> = {
    "1min": 60_000,
    "5min": 300_000,
    "15min": 900_000,
    "30min": 1_800_000,
    "1h": 3_600_000,
    "2h": 7_200_000,
    "4h": 14_400_000,
    "1day": 86_400_000,
    "1week": 604_800_000,
  };

  return known[interval] ?? null;
}

function getDrawingLevel(
  drawing: ChartStructureDrawing
): StructureLevel | null {
  const price =
    drawing.tool === "horizontal" ? drawing.price : drawing.price2;

  const timestamp =
    drawing.tool === "horizontal"
      ? drawing.createdAt / 1000
      : drawing.time2;

  if (
    typeof price !== "number" ||
    !Number.isFinite(price) ||
    typeof timestamp !== "number" ||
    !Number.isFinite(timestamp)
  ) {
    return null;
  }

  return {
    price,
    timestamp,
    createdAt: drawing.createdAt,
  };
}

function getActiveMarketStructure(
  drawings: ChartStructureDrawing[],
  pair: string
): ActiveMarketStructure | null {
  const byInterval = new Map<string, ChartStructureDrawing[]>();

  for (const drawing of drawings) {
    if (normalizeChartSymbol(drawing.symbol) !== pair) continue;

    const list = byInterval.get(drawing.interval) ?? [];

    list.push(drawing);
    byInterval.set(drawing.interval, list);
  }

  const candidates: ActiveMarketStructure[] = [];

  for (const [interval, items] of byInterval) {
    const levels: Partial<
      Record<"HH" | "HL" | "LH" | "LL", StructureLevel>
    > = {};

    for (const drawing of items) {
      const level = getDrawingLevel(drawing);

      if (!level) continue;

      const old = levels[drawing.label];

      if (
        !old ||
        level.timestamp > old.timestamp ||
        (level.timestamp === old.timestamp &&
          level.createdAt > old.createdAt)
      ) {
        levels[drawing.label] = level;
      }
    }

    const bull = Boolean(levels.HH && levels.HL);
    const bear = Boolean(levels.LH && levels.LL);

    if (bull && bear) {
      const bullTime = Math.max(
        levels.HH!.timestamp,
        levels.HL!.timestamp
      );

      const bearTime = Math.max(
        levels.LH!.timestamp,
        levels.LL!.timestamp
      );

      if (bullTime === bearTime) continue;

      candidates.push({
        interval,
        direction: bullTime > bearTime ? "Bullish" : "Bearish",
        levels,
        updatedAt: Math.max(bullTime, bearTime),
      });
    } else if (bull) {
      candidates.push({
        interval,
        direction: "Bullish",
        levels,
        updatedAt: Math.max(
          levels.HH!.timestamp,
          levels.HL!.timestamp
        ),
      });
    } else if (bear) {
      candidates.push({
        interval,
        direction: "Bearish",
        levels,
        updatedAt: Math.max(
          levels.LH!.timestamp,
          levels.LL!.timestamp
        ),
      });
    }
  }

  candidates.sort((a, b) => b.updatedAt - a.updatedAt);

  if (
    candidates.length > 1 &&
    candidates[0].updatedAt === candidates[1].updatedAt
  ) {
    return null;
  }

  return candidates[0] ?? null;
}

function evaluateMarketStructure(
  structure: ActiveMarketStructure,
  close: number,
  pair: string
): MarketStructureResult | null {
  if (!Number.isFinite(close)) return null;

  const resultBase = {
    pair,
    structureUpdatedAt: structure.updatedAt,
  };

  if (structure.direction === "Bearish") {
    const lh = structure.levels.LH?.price;
    const ll = structure.levels.LL?.price;

    if (lh === undefined || ll === undefined) return null;

    return close > lh
      ? { ...resultBase, trend: "Bullish", shift: "Bullish" }
      : { ...resultBase, trend: "Bearish", shift: null };
  }

  const hl = structure.levels.HL?.price;
  const hh = structure.levels.HH?.price;

  if (hh === undefined || hl === undefined) return null;

  return close < hl
    ? { ...resultBase, trend: "Bearish", shift: "Bearish" }
    : { ...resultBase, trend: "Bullish", shift: null };
}

// -----------------------------------------------------------------------------
// AOI STORAGE AND PROXIMITY
// -----------------------------------------------------------------------------

function readMarketAnalyses(): Record<string, SavedMarketAnalysis> {
  try {
    const raw = window.localStorage.getItem(
      MARKET_ANALYSIS_STORAGE_KEY
    );

    if (!raw) return {};

    const parsed: unknown = JSON.parse(raw);

    if (
      !parsed ||
      typeof parsed !== "object" ||
      Array.isArray(parsed)
    ) {
      return {};
    }

    const result: Record<string, SavedMarketAnalysis> = {};

    for (const [key, value] of Object.entries(parsed)) {
      if (!value || typeof value !== "object") continue;

      const analysis = value as Record<string, unknown>;

      if (!Array.isArray(analysis.areas)) continue;

      const areas = analysis.areas.filter(
        (area): area is SavedAOI => {
          if (!area || typeof area !== "object") return false;

          const item = area as Record<string, unknown>;

          return (
            typeof item.id === "string" &&
            typeof item.upper === "number" &&
            Number.isFinite(item.upper) &&
            typeof item.lower === "number" &&
            Number.isFinite(item.lower) &&
            item.upper > item.lower
          );
        }
      );

      const trend =
        analysis.trend === "Bullish" ||
        analysis.trend === "Bearish" ||
        analysis.trend === "Neutral"
          ? analysis.trend
          : null;

      result[normalizePair(key)] = {
        pair: normalizePair(key),
        trend,
        areas,
        updatedAt:
          typeof analysis.updatedAt === "number" &&
          Number.isFinite(analysis.updatedAt)
            ? analysis.updatedAt
            : null,
      };
    }

    return result;
  } catch (error) {
    console.error(
      "Could not read saved market analyses:",
      error
    );

    return {};
  }
}

function getAOIStatus(
  pair: string,
  price: number,
  area: SavedAOI
): AOIStatus {
  const pipSize = pair.endsWith("JPY") ? 0.01 : 0.0001;

  const inside =
    price >= area.lower && price <= area.upper;

  const distance = inside
    ? 0
    : Math.min(
        Math.abs(price - area.upper),
        Math.abs(price - area.lower)
      );

  const distancePips = distance / pipSize;

  let status = "Outside Range";

  if (inside) {
    status = "At AOI";
  } else if (distancePips <= 5) {
    status = "Very Near";
  } else if (distancePips <= 15) {
    status = "Approaching";
  }

  return {
    id: area.id,
    upper: area.upper,
    lower: area.lower,
    status,
    distancePips,
  };
}

// -----------------------------------------------------------------------------
// GENERAL DASHBOARD HELPERS
// -----------------------------------------------------------------------------

const TRADING_QUOTES = [
  "The stock market is a device for transferring money from the impatient to the patient",
  "Markets can remain irrational longer than you can remain solvent",
  "The trend is your friend until the end when it bends.”",
  "It is not the strongest of the species that survives, nor the most intelligent, but the one most responsive to change.",
  "“In investing, what is comfortable is rarely profitable.”",
  "The market is a pendulum that forever swings between unsustainable optimism and unjustified pessimism.”",
  "“I believe in analysis and not forecasting.”",
  "The four most dangerous words in investing are: this time it is different.”",
  "“Bull markets are born on pessimism, grow on skepticism, mature on optimism, and die on euphoria.”",
  "There is no single market secret to discover, no single correct way to trade the markets. Those looking for the one true answer to the markets have not yet even gotten as far as asking the right question.”",
  "The game of speculation is the most uniformly fascinating game in the world. But it is not a game for the stupid, the mentally lazy, the person of inferior emotional balance, or the get-rich-quick adventurer.”",
  "It is not about being right or wrong, but about how much money you make when you are right and how much you lose when you are wrong.”",
  "“Rule number one: never lose money. Rule number two: never forget rule number one",
  "Risk comes from not knowing what you are doing.”",
  "I am always thinking about losing money as opposed to making money. Do not focus on making money; focus on protecting what you have.”",
  "The most important thing in making money is not letting your losses get out of hand.”",
  "“If you personalize losses, you cannot trade.”",
  "The key to trading success is emotional discipline. If intelligence were the key, there would be a lot more people making money trading.”",
  "Losers average losers.”",
  "You have to know when to hold them, know when to fold them, know when to walk away, and know when to run.”",
  "Discipline is the bridge between goals and accomplishment",
  "Plan your trade, trade your plan",
  "The hard work in trading comes in the preparation. The actual process of trading should be effortless.”",
  "“Do not think about what the market is going to do. You have absolutely no control over that. Think about what you are going to do if it gets there.”",
  "I just wait until there is money lying in the corner, and all I have to do is go over there and pick it up. I do nothing in the meantime.”",
  "Throughout my financial career, I have continually witnessed examples of other people that I have known being ruined by a failure to respect risk. If you do not take a hard look at risk, it will take you.”",
  "It takes 20 years to build a reputation and five minutes to ruin it.”",
  "Every day I assume every position I have is wrong",
  "Do not try to be a jack of all trades. Focus on one thing and do it well.”",
  "Win or lose, everybody gets what they want out of the market. Some people seem to like to lose, so they win by losing money.”",
  "The market does not beat them. They beat themselves, because though they have brains they cannot sit tight.”",
  "“Trading is a psychological game. Most people think that they are playing against the market, but the market does not care. You are really playing against yourself.”",
  "The biggest risk of all is not taking one.”",
  "You can be free. You can live and work anywhere in the world. You can be independent from routine and not answer to anybody. This is the life of a successful trader.”",
  "An investment in knowledge pays the best interest.”",
  "Fear and greed are the two emotional forces that dominate the market. Successful traders learn to manage both.”",
  "The most important quality for an investor is temperament, not intellect.”",
  "I have learned the hard way that in trading, the big money is made in the waiting.”",
  "The secret to being successful from a trading perspective is to have an indefatigable and an undying and unquenchable thirst for information and knowledge.”",
  "There is a huge difference between a good trade and good trading.”",
  "“Pain is temporary. Quitting lasts forever.”",
  "“The only true wisdom is in knowing you know nothing.”",
] as const;

function getTimeGreeting(date: Date): string {
  const hour = date.getHours();

  if (hour >= 5 && hour < 12) return "Good morning";
  if (hour >= 12 && hour < 17) return "Good afternoon";

  return "Good evening";
}

const EMPTY_WATCHLIST: WatchlistPair[] = Array.from(
  { length: WATCHLIST_SIZE },
  () => ({
    pair: "—",
    bias: "Neutral" as const,
    type: "neutral" as const,
  })
);

const quickActionClass =
  "group relative inline-flex h-9 items-center gap-2 overflow-hidden rounded-lg border border-white/[0.16] bg-[rgba(12,31,48,0.58)] px-3.5 text-sm font-semibold text-zinc-100 backdrop-blur-xl shadow-[inset_0_1px_0_rgba(255,255,255,0.10)] " +
  "transition-[transform,background-color,border-color,box-shadow] duration-200 ease-out " +
  "hover:-translate-y-[2px] hover:border-[#1BA8FF] hover:bg-[#0D2032] " +
  "hover:shadow-[0_6px_18px_rgba(21,155,255,0.14)] " +
  "active:translate-y-[1px] active:scale-[0.97] " +
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#159BFF]/60 " +
  "motion-reduce:transition-none";

function formatJournalDate(value: string) {
  const parsed = new Date(value);

  if (Number.isNaN(parsed.getTime())) {
    return value || "Date unavailable";
  }

  return parsed.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
  });
}

function getEntryDescription(entry: SavedJournalEntry) {
  const note =
    entry.whatLearned?.trim() || entry.whyTaken?.trim();

  return (
    note ||
    `${
      entry.result === "WIN"
        ? "Winning"
        : entry.result === "LOSS"
          ? "Losing"
          : entry.result === "BE"
            ? "Breakeven"
            : "Saved"
    } trade · ${entry.direction}`
  );
}

function normalizePair(pair: string): string {
  return pair.replace(/\s+/g, "").replace("/", "").toUpperCase();
}

function isForexPair(pair: string): boolean {
  return /^[A-Z]{6}$/.test(pair);
}

type RankedWatchlistPair = WatchlistPair & {
  confluenceScore: number;
  savedAt: number;
};

function getBiasFromSnapshot(
  snapshot: ChecklistSnapshot | undefined
): WatchlistBias {
  const bias = snapshot?.timeframeBias;

  if (!bias) return "Neutral";

  const weekly = bias.weekly ?? "Neutral";
  const daily = bias.daily ?? "Neutral";

  if (weekly === "Bullish" && daily === "Bullish") {
    return "Bullish";
  }

  if (weekly === "Bearish" && daily === "Bearish") {
    return "Bearish";
  }

  if (weekly === "Neutral" && daily === "Neutral") {
    return "Neutral";
  }

  return "Mixed";
}

function getConfluenceScore(
  snapshot: ChecklistSnapshot | undefined
): number {
  const bias = snapshot?.timeframeBias;

  if (!bias) return 0;

  const weekly = bias.weekly ?? "Neutral";
  const daily = bias.daily ?? "Neutral";
  const fourHour = bias.fourHour ?? "Neutral";

  if (
    weekly === "Neutral" ||
    daily === "Neutral" ||
    weekly !== daily
  ) {
    return 0;
  }

  if (fourHour === weekly) return 3;
  if (fourHour === "Neutral") return 2;

  return 1;
}

function getBiasType(
  bias: WatchlistBias
): WatchlistPair["type"] {
  if (bias === "Bullish") return "blue";
  if (bias === "Bearish") return "red";

  return "neutral";
}

function buildWatchlist(
  _entries: SavedJournalEntry[],
  snapshots: ChecklistSnapshot[]
): WatchlistPair[] {
  const latestSnapshotByPair = new Map<
    string,
    ChecklistSnapshot
  >();

  const sortedSnapshots = [...snapshots].sort((a, b) => {
    const timeA = new Date(a.createdAt).getTime() || 0;
    const timeB = new Date(b.createdAt).getTime() || 0;

    return timeB - timeA;
  });

  for (const snapshot of sortedSnapshots) {
    const pair = normalizePair(snapshot.pair);

    if (
      pair &&
      isForexPair(pair) &&
      !latestSnapshotByPair.has(pair)
    ) {
      latestSnapshotByPair.set(pair, snapshot);
    }
  }

  const candidatePairs = new Set<string>(
    latestSnapshotByPair.keys()
  );

  const ranked: RankedWatchlistPair[] = [];

  for (const pair of candidatePairs) {
    const snapshot = latestSnapshotByPair.get(pair);
    const bias = getBiasFromSnapshot(snapshot);

    ranked.push({
      pair,
      bias,
      type: getBiasType(bias),
      confluenceScore: getConfluenceScore(snapshot),
      savedAt:
        new Date(snapshot?.createdAt ?? "").getTime() || 0,
    });
  }

  ranked.sort((a, b) => {
    if (b.confluenceScore !== a.confluenceScore) {
      return b.confluenceScore - a.confluenceScore;
    }

    return b.savedAt - a.savedAt;
  });

  const topPairs = ranked
    .slice(0, WATCHLIST_SIZE)
    .map(({ pair, bias, type }) => ({
      pair,
      bias,
      type,
    }));

  return [
    ...topPairs,
    ...EMPTY_WATCHLIST.slice(
      0,
      Math.max(0, WATCHLIST_SIZE - topPairs.length)
    ),
  ];
}

type MarketInsightData = {
  trend: "Bullish" | "Bearish" | "Neutral" | "—";
  trendType: WatchlistPair["type"] | null;
  explanation: string;
};

function getMarketInsight(
  pair: string | null,
  analysis: SavedMarketAnalysis | undefined
): MarketInsightData {
  if (!pair) {
    return {
      trend: "—",
      trendType: null,
      explanation:
        "Select a pair from Weekly Focus to view its saved market analysis.",
    };
  }

  if (!analysis?.trend) {
    return {
      trend: "—",
      trendType: null,
      explanation:
        "No saved trend for this pair. Open New Trade, select its trend, and save the analysis.",
    };
  }

  return {
    trend: analysis.trend,
    trendType: getBiasType(analysis.trend),
    explanation: `Trend saved from New Trade Analysis for ${pair}.`,
  };
}

function formatPrice(
  pair: string,
  price: string | undefined
) {
  if (
    pair === "—" ||
    price === undefined ||
    price.trim() === ""
  ) {
    return "—";
  }

  const number = Number(price);

  if (!Number.isFinite(number)) return "—";

  return number.toLocaleString("en-US", {
    minimumFractionDigits: pair.endsWith("JPY") ? 3 : 5,
    maximumFractionDigits: pair.endsWith("JPY") ? 3 : 5,
  });
}

function getBiasStyles(type: WatchlistPair["type"]) {
  if (type === "blue") {
    return {
      badge:
        "border border-[#075D91] bg-[#0B2940] text-[#45B8FF]",
      dot: "text-[#159FFF]",
    };
  }

  if (type === "red") {
    return {
      badge:
        "border border-[#71333B] bg-[#351A20] text-[#FF818B]",
      dot: "text-[#FF6978]",
    };
  }

  return {
    badge:
      "border border-[#29394A] bg-[#172331] text-[#9BAABD]",
    dot: "text-[#9BAABD]",
  };
}

function getAOIVisualStatus(status: string) {
  if (status === "At AOI") {
    return {
      label: "AT AOI",
      description: "Inside area",
      color: "text-[#42D6A0]",
      badge:
        "border-[#147D62]/60 bg-[#073A30]/60 text-[#42D6A0]",
      dot: "bg-[#42D6A0]",
    };
  }

  if (status === "Very Near") {
    return {
      label: "VERY NEAR",
      description: "Within 5 pips",
      color: "text-[#55B9FF]",
      badge:
        "border-[#155E92]/70 bg-[#0B2940]/70 text-[#55B9FF]",
      dot: "bg-[#55B9FF]",
    };
  }

  if (status === "Approaching") {
    return {
      label: "APPROACHING",
      description: "Within 15 pips",
      color: "text-[#E8C477]",
      badge:
        "border-[#80652E]/60 bg-[rgba(57,45,22,0.60)] text-[#E8C477]",
      dot: "bg-[#E8C477]",
    };
  }

  if (status === "Waiting for live price") {
    return {
      label: "WAITING",
      description: "Price unavailable",
      color: "text-[#8297AC]",
      badge:
        "border-[#29394A] bg-[#172331] text-[#9BAABD]",
      dot: "bg-[#8297AC]",
    };
  }

  return {
    label: "NOT NEAR",
    description: "Outside proximity range",
    color: "text-[#71869B]",
    badge:
      "border-[#29394A] bg-[#172331] text-[#9BAABD]",
    dot: "bg-[#71869B]",
  };
}

// -----------------------------------------------------------------------------
// DASHBOARD
// -----------------------------------------------------------------------------

export default function Dashboard() {
  const router = useRouter();

  const handleNewTrade = useCallback(() => {
    router.push("/terminal");
  }, [router]);

  const [journalEntries, setJournalEntries] = useState<
    SavedJournalEntry[]
  >([]);

  const [checklistSnapshots, setChecklistSnapshots] = useState<
    ChecklistSnapshot[]
  >([]);

  const [checklistLoaded, setChecklistLoaded] = useState(false);

  const [weeklyFocus, setWeeklyFocus] =
    useState<WeeklyFocusState>({
      pairs: [],
      active: null,
    });

  const [focusLoaded, setFocusLoaded] = useState(false);

  const [checklistProgress, setChecklistProgress] = useState(0);
  const [livePrices, setLivePrices] = useState<
    Record<string, string>
  >({});
  const [priceError, setPriceError] = useState(false);

  const [currentTime, setCurrentTime] = useState<Date | null>(
    null
  );

  const [dailyQuote, setDailyQuote] = useState("");

  const [chartDrawings, setChartDrawings] = useState<
    ChartStructureDrawing[]
  >([]);

  const [marketStructureResult, setMarketStructureResult] =
    useState<MarketStructureResult | null>(null);

  const [marketAnalyses, setMarketAnalyses] = useState<
    Record<string, SavedMarketAnalysis>
  >({});
  const [marketAnalysisVersion, setMarketAnalysisVersion] =
    useState(0);

  useEffect(() => {
    const updateClock = () => setCurrentTime(new Date());

    updateClock();

    const intervalId = window.setInterval(
      updateClock,
      60_000
    );

    return () => window.clearInterval(intervalId);
  }, []);

  useEffect(() => {
    const randomIndex = Math.floor(
      Math.random() * TRADING_QUOTES.length
    );

    setDailyQuote(TRADING_QUOTES[randomIndex]);
  }, []);

  const [journalSummary, setJournalSummary] = useState({
    totalEntries: 0,
    closedTrades: 0,
    wins: 0,
    losses: 0,
    breakeven: 0,
    winRate: null as number | null,
    averageR: null as number | null,
    latestEntry: null as SavedJournalEntry | null,
  });

  const refreshJournalData = useCallback(() => {
    try {
      setJournalEntries(getSavedJournalEntries());
      setJournalSummary(getJournalSummary());
    } catch (error) {
      console.error(
        "Could not load saved Journal data:",
        error
      );

      setJournalEntries([]);

      setJournalSummary({
        totalEntries: 0,
        closedTrades: 0,
        wins: 0,
        losses: 0,
        breakeven: 0,
        winRate: null,
        averageR: null,
        latestEntry: null,
      });
    }
  }, []);

  const refreshChecklistData = useCallback(() => {
    try {
      const snapshots = getAllSnapshots();

      setChecklistSnapshots(snapshots);
      setChecklistLoaded(true);

      const latestSnapshot = snapshots[0];

      if (!latestSnapshot) {
        setChecklistProgress(0);
        return;
      }

      const allItems = latestSnapshot.timeframes.flatMap(
        (timeframe) => timeframe.items
      );

      const totalWeight = allItems.reduce(
        (sum, item) => sum + item.weight,
        0
      );

      const completedWeight = allItems
        .filter((item) => item.done)
        .reduce((sum, item) => sum + item.weight, 0);

      setChecklistProgress(
        totalWeight > 0
          ? Math.round(
              (completedWeight / totalWeight) * 100
            )
          : 0
      );
    } catch (error) {
      console.error(
        "Could not load checklist snapshots:",
        error
      );

      setChecklistSnapshots([]);
      setChecklistProgress(0);
    }
  }, []);

  const refreshDashboardData = useCallback(() => {
    refreshJournalData();
    refreshChecklistData();
  }, [refreshJournalData, refreshChecklistData]);

  useEffect(() => {
    refreshDashboardData();

    const handleStorage = (event: StorageEvent) => {
      if (
        !event.key ||
        event.key === "tradewing.journalEntries" ||
        event.key === "tradewing.checklistSnapshots"
      ) {
        refreshDashboardData();
      }
    };

    window.addEventListener("storage", handleStorage);

    window.addEventListener(
      "tradewing:checklist-updated",
      refreshDashboardData
    );

    window.addEventListener("focus", refreshDashboardData);

    return () => {
      window.removeEventListener("storage", handleStorage);

      window.removeEventListener(
        "tradewing:checklist-updated",
        refreshDashboardData
      );

      window.removeEventListener(
        "focus",
        refreshDashboardData
      );
    };
  }, [refreshDashboardData]);

  useEffect(() => {
    setWeeklyFocus(getWeeklyFocus());
    setFocusLoaded(true);

    const handleFocusStorage = (event: StorageEvent) => {
      if (
        !event.key ||
        event.key === WEEKLY_FOCUS_STORAGE_KEY
      ) {
        setWeeklyFocus(getWeeklyFocus());
      }
    };

    window.addEventListener(
      "storage",
      handleFocusStorage
    );

    return () => {
      window.removeEventListener(
        "storage",
        handleFocusStorage
      );
    };
  }, []);

  const watchlistPairs = useMemo(
    () => buildWatchlist(journalEntries, checklistSnapshots),
    [journalEntries, checklistSnapshots]
  );

  const requestedSymbols = useMemo(
    () =>
      watchlistPairs
        .map(({ pair }) => pair)
        .filter((pair) => pair !== "—"),
    [watchlistPairs]
  );

  // Fetch prices for saved New Trade pairs as well as Watchlist pairs.
  // Keep this separate from requestedSymbols so saved pairs do not silently
  // become Watchlist/Weekly Focus entries.
  const priceSymbols = useMemo(
    () =>
      Array.from(
        new Set([
          ...requestedSymbols,
          ...Object.keys(marketAnalyses).map(normalizeChartSymbol),
        ])
      ).filter((pair) => /^[A-Z]{6}$/.test(pair)),
    [requestedSymbols, marketAnalyses]
  );

  const priceSymbolsKey = priceSymbols.join(",");

  const updateWeeklyFocus = useCallback(
    (next: Partial<WeeklyFocusState>) => {
      setWeeklyFocus(saveWeeklyFocus(next));
    },
    []
  );

  useEffect(() => {
    if (!focusLoaded || !checklistLoaded) return;

    const kept = weeklyFocus.pairs.filter((pair) =>
      requestedSymbols.includes(pair)
    );

    if (kept.length !== weeklyFocus.pairs.length) {
      updateWeeklyFocus({
        pairs: kept,
        active: weeklyFocus.active,
      });
    }
  }, [
    focusLoaded,
    checklistLoaded,
    weeklyFocus,
    requestedSymbols,
    updateWeeklyFocus,
  ]);

  const focusFull =
    weeklyFocus.pairs.length >= MAX_WEEKLY_FOCUS;

  const toggleFocusPair = useCallback(
    (pair: string) => {
      if (weeklyFocus.pairs.includes(pair)) {
        updateWeeklyFocus({
          pairs: weeklyFocus.pairs.filter(
            (item) => item !== pair
          ),
          active: weeklyFocus.active,
        });

        return;
      }

      if (
        !requestedSymbols.includes(pair) ||
        focusFull
      ) {
        return;
      }

      updateWeeklyFocus({
        pairs: [...weeklyFocus.pairs, pair],
        active: pair,
      });
    },
    [
      weeklyFocus,
      requestedSymbols,
      focusFull,
      updateWeeklyFocus,
    ]
  );

  const selectFocusPair = useCallback(
    (pair: string) => {
      if (!weeklyFocus.pairs.includes(pair)) return;

      updateWeeklyFocus({
        pairs: weeklyFocus.pairs,
        active: pair,
      });
    },
    [weeklyFocus, updateWeeklyFocus]
  );

  const activeFocusPair =
    weeklyFocus.active &&
    weeklyFocus.pairs.includes(weeklyFocus.active)
      ? weeklyFocus.active
      : (weeklyFocus.pairs[0] ?? null);

  // Read Terminal chart drawings.
  useEffect(() => {
    const refreshChartDrawings = () => {
      try {
        const raw = window.localStorage.getItem(
          CHART_DRAWINGS_STORAGE_KEY
        );

        if (!raw) {
          setChartDrawings([]);
          return;
        }

        const parsed: unknown = JSON.parse(raw);

        setChartDrawings(
          Array.isArray(parsed)
            ? parsed.filter(isChartStructureDrawing)
            : []
        );
      } catch (error) {
        console.error(
          "Could not read Terminal chart drawings:",
          error
        );

        setChartDrawings([]);
      }
    };

    refreshChartDrawings();

    const handleStorage = (event: StorageEvent) => {
      if (
        !event.key ||
        event.key === CHART_DRAWINGS_STORAGE_KEY
      ) {
        refreshChartDrawings();
      }
    };

    const intervalId = window.setInterval(
      refreshChartDrawings,
      15_000
    );

    window.addEventListener("storage", handleStorage);

    window.addEventListener(
      "tradewing:chart-drawings-updated",
      refreshChartDrawings
    );

    window.addEventListener("focus", refreshChartDrawings);

    return () => {
      window.clearInterval(intervalId);

      window.removeEventListener(
        "storage",
        handleStorage
      );

      window.removeEventListener(
        "tradewing:chart-drawings-updated",
        refreshChartDrawings
      );

      window.removeEventListener("focus", refreshChartDrawings);
    };
  }, []);

  // Read manually configured Market Analysis and AOI zones.
  useEffect(() => {
    const refreshMarketAnalyses = () => {
      setMarketAnalyses(readMarketAnalyses());
      setMarketAnalysisVersion((version) => version + 1);
    };

    refreshMarketAnalyses();

    const handleStorage = (event: StorageEvent) => {
      if (
        !event.key ||
        event.key === MARKET_ANALYSIS_STORAGE_KEY
      ) {
        refreshMarketAnalyses();
      }
    };

    window.addEventListener("storage", handleStorage);

    window.addEventListener(
      MARKET_ANALYSIS_EVENT,
      refreshMarketAnalyses
    );

    window.addEventListener(
      "focus",
      refreshMarketAnalyses
    );

    return () => {
      window.removeEventListener("storage", handleStorage);

      window.removeEventListener(
        MARKET_ANALYSIS_EVENT,
        refreshMarketAnalyses
      );

      window.removeEventListener(
        "focus",
        refreshMarketAnalyses
      );
    };
  }, []);

  const marketInsight = useMemo(
    () =>
      getMarketInsight(
        activeFocusPair,
        activeFocusPair
          ? marketAnalyses[activeFocusPair]
          : undefined
      ),
    [activeFocusPair, marketAnalyses]
  );

  const activeMarketStructure = useMemo(
    () =>
      activeFocusPair
        ? getActiveMarketStructure(
            chartDrawings,
            activeFocusPair
          )
        : null,
    [activeFocusPair, chartDrawings]
  );

  const currentStructureResult =
    marketStructureResult &&
    marketStructureResult.pair === activeFocusPair &&
    marketStructureResult.structureUpdatedAt ===
      activeMarketStructure?.updatedAt
      ? marketStructureResult
      : null;

  // The manually saved New Trade direction is authoritative for Market Insight.
  // Candle-based structure evaluation is only a fallback when no saved trend exists.
  const marketInsightTrend =
    marketInsight.trend !== "—"
      ? marketInsight.trend
      : currentStructureResult?.trend ?? "—";

  const marketInsightTrendType: WatchlistPair["type"] | null =
    marketInsight.trend !== "—"
      ? marketInsight.trendType
      : currentStructureResult
        ? getBiasType(currentStructureResult.trend)
        : null;

  const marketShiftMessage = !activeFocusPair
    ? marketInsight.explanation
    : currentStructureResult?.shift === "Bullish"
      ? "Bullish Market Shift Detected"
      : currentStructureResult?.shift === "Bearish"
        ? "Bearish Market Shift Detected"
        : "No confirmed market shift detected.";

  // Evaluate the current selected pair's saved AOI zones using live prices.
  const activeAOIStatus = useMemo(() => {
    if (!activeFocusPair) return [];

    const analysis = marketAnalyses[activeFocusPair];

    if (!analysis) return [];

    const currentPrice = Number(
      livePrices[activeFocusPair]
    );

    if (
      !Number.isFinite(currentPrice) ||
      currentPrice <= 0
    ) {
      return analysis.areas.map((area) => ({
        id: area.id,
        upper: area.upper,
        lower: area.lower,
        status: "Waiting for live price",
        distancePips: null,
      }));
    }

    return analysis.areas.map((area) =>
      getAOIStatus(activeFocusPair, currentPrice, area)
    );
  }, [
    activeFocusPair,
    marketAnalyses,
    livePrices,
  ]);

  const nearbyAOIs = useMemo(
    () =>
      activeAOIStatus.filter(
        (area) =>
          area.status === "At AOI" ||
          area.status === "Very Near" ||
          area.status === "Approaching"
      ),
    [activeAOIStatus]
  );

  // Evaluate market structure from confirmed candles.
  useEffect(() => {
    let cancelled = false;
    let refreshTimer: number | undefined;
    let controller: AbortController | null = null;

    const structure = activeMarketStructure;

    if (!activeFocusPair || !structure) {
      setMarketStructureResult(null);

      return () => {
        cancelled = true;
      };
    }

    const intervalMs = getIntervalMilliseconds(
      structure.interval
    );

    if (!intervalMs) {
      setMarketStructureResult(null);

      return () => {
        cancelled = true;
      };
    }

    const loadStructureState = async () => {
      controller?.abort();
      controller = new AbortController();

      try {
        const query = new URLSearchParams({
          symbol: activeFocusPair,
          interval: structure.interval,
          outputsize: "300",
        });

        const response = await fetch(
          `/api/market/candles?${query.toString()}`,
          {
            cache: "no-store",
            signal: controller.signal,
          }
        );

        if (!response.ok) {
          if (!cancelled) setMarketStructureResult(null);
          return;
        }

        const payload: {
          values?: CandleApiValue[];
          message?: string;
        } | null = await response.json().catch(() => null);

        if (!payload || !Array.isArray(payload.values)) {
          if (!cancelled) setMarketStructureResult(null);
          return;
        }

        const now = Date.now();

        const confirmed = payload.values
          .map((candle) => ({
            timestamp: parseChartTimestamp(
              candle.datetime
            ),
            close: Number(candle.close),
          }))
          .filter(
            (
              candle
            ): candle is {
              timestamp: number;
              close: number;
            } =>
              candle.timestamp !== null &&
              Number.isFinite(candle.close) &&
              candle.timestamp + intervalMs <= now
          )
          .sort(
            (a, b) => a.timestamp - b.timestamp
          );

        const latest = confirmed[confirmed.length - 1];

        if (!cancelled) {
          const evaluated = latest
            ? evaluateMarketStructure(
                structure,
                latest.close,
                activeFocusPair
              )
            : null;

          setMarketStructureResult(evaluated);
        }
      } catch (error) {
        // Provider/network failures are non-fatal and should not trigger
        // the Next.js development error overlay.
        if (
          !cancelled &&
          !(error instanceof Error &&
            error.name === "AbortError")
        ) {
          setMarketStructureResult(null);
        }
      }
    };

    void loadStructureState();

    refreshTimer = window.setInterval(
      () => void loadStructureState(),
      60_000
    );

    return () => {
      cancelled = true;

      controller?.abort();

      if (refreshTimer) {
        window.clearInterval(refreshTimer);
      }
    };
  }, [activeFocusPair, activeMarketStructure]);

  // Existing live-price feed. AOI monitoring reuses this data.
  useEffect(() => {
    let cancelled = false;

    let retryTimer:
      | ReturnType<typeof setTimeout>
      | undefined;

    let controller: AbortController | undefined;

    if (!priceSymbolsKey) {
      setLivePrices({});
      setPriceError(false);

      return () => {
        cancelled = true;
      };
    }

    setLivePrices({});

    const fetchPrices = async (
      attempt = 0
    ): Promise<void> => {
      if (cancelled) return;

      controller = new AbortController();

      try {
        const response = await fetch(
          `/api/market/prices?symbols=${encodeURIComponent(
            priceSymbolsKey
          )}`,
          {
            cache: "no-store",
            signal: controller.signal,
          }
        );

        if (!response.ok) {
          throw new Error(
            `Market price request failed: ${response.status}`
          );
        }

        const data: unknown = await response.json();

        if (
          !data ||
          typeof data !== "object" ||
          Array.isArray(data)
        ) {
          throw new Error(
            "Invalid market price response"
          );
        }

        const result: Record<string, string> = {};

        for (const [symbol, value] of Object.entries(data)) {
          const normalizedSymbol = normalizePair(symbol);

          if (
            !priceSymbols.includes(normalizedSymbol)
          ) {
            continue;
          }

          let rawPrice: unknown;

          if (
            value &&
            typeof value === "object" &&
            "price" in value
          ) {
            rawPrice = (
              value as { price: unknown }
            ).price;
          } else {
            rawPrice = value;
          }

          if (
            (typeof rawPrice === "string" ||
              typeof rawPrice === "number") &&
            String(rawPrice).trim() !== "" &&
            Number.isFinite(Number(rawPrice))
          ) {
            result[normalizedSymbol] = String(rawPrice);
          }
        }

        if (cancelled) return;

        setLivePrices((previous) => {
          const next: Record<string, string> = {};

          for (const symbol of priceSymbols) {
            if (result[symbol] !== undefined) {
              next[symbol] = result[symbol];
            } else if (
              previous[symbol] !== undefined
            ) {
              next[symbol] = previous[symbol];
            }
          }

          return next;
        });

        setPriceError(false);
      } catch (error) {
        if (cancelled) return;

        if (
          error instanceof Error &&
          error.name === "AbortError"
        ) {
          return;
        }

        // The Watchlist already shows price availability in the UI.
        // Keep transient provider failures from becoming dev-overlay errors.
        if (attempt < 2) {
          const delay = 1000 * Math.pow(2, attempt);

          retryTimer = setTimeout(() => {
            void fetchPrices(attempt + 1);
          }, delay);
        } else {
          setPriceError(true);
        }
      }
    };

    void fetchPrices();

    return () => {
      cancelled = true;

      if (retryTimer) {
        clearTimeout(retryTimer);
      }

      controller?.abort();
    };
  }, [
    priceSymbolsKey,
    priceSymbols,
    marketAnalysisVersion,
  ]);

  const latestEntry = journalEntries.reduce<
    SavedJournalEntry | null
  >((latest, entry) => {
    if (!latest) return entry;

    const latestTime =
      new Date(latest.savedAt).getTime() || 0;

    const entryTime =
      new Date(entry.savedAt).getTime() || 0;

    return entryTime > latestTime ? entry : latest;
  }, null);

  return (
    <>
      <main className="relative isolate h-full min-h-0 overflow-hidden px-5 py-4">
        <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden bg-[#05090E]">
          <div className="absolute -left-[12%] -top-[28%] h-[78%] w-[72%] rounded-full bg-[radial-gradient(ellipse,rgba(18,126,214,0.22)_0%,rgba(12,69,112,0.12)_38%,transparent_72%)] blur-3xl" />
          <div className="absolute -bottom-[38%] -right-[14%] h-[90%] w-[78%] rounded-full bg-[radial-gradient(ellipse,rgba(0,178,190,0.13)_0%,rgba(0,104,150,0.08)_42%,transparent_72%)] blur-3xl" />
          <div className="absolute left-[38%] top-[8%] h-[54%] w-[42%] rounded-full bg-[radial-gradient(ellipse,rgba(31,91,160,0.11)_0%,transparent_70%)] blur-3xl" />
        </div>

        <div className="relative z-10 mx-auto flex h-full min-h-0 w-full max-w-[1360px] flex-col gap-3">
          <div className="grid min-h-0 flex-[1.3] grid-cols-[minmax(0,1.48fr)_minmax(460px,0.92fr)] gap-4">
            <Card className="relative min-h-0 overflow-hidden px-7 py-4">
              <svg
                className="pointer-events-none absolute inset-y-0 right-0 h-full w-[42%] opacity-[0.14]"
                viewBox="0 0 400 220"
                preserveAspectRatio="xMaxYMax slice"
                aria-hidden="true"
              >
                <polygon
                  points="40,220 140,70 210,150 260,90 400,220"
                  fill="#0E3A66"
                />
                <polygon
                  points="150,220 230,110 300,170 400,120 400,220"
                  fill="#0A2C4E"
                />
              </svg>

              <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_78%_40%,rgba(0,119,255,0.08),transparent_38%)]" />

              <div className="relative z-10 flex h-full min-h-0 flex-col">
                <div className="shrink-0">
                  <div className="mb-2 text-[11px] font-bold uppercase tracking-[0.14em] text-[#6D86A0]">
                    Quick Actions
                  </div>

                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={handleNewTrade}
                      className={quickActionClass}
                      aria-label="Create a new trade"
                    >
                      <span className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-[#159BFF]/10 to-transparent transition-transform duration-500 group-hover:translate-x-full" />

                      <Plus
                        size={15}
                        strokeWidth={2.2}
                        className="relative z-10 text-[#19A8FF] transition-transform duration-200 group-hover:rotate-90"
                      />

                      <span className="relative z-10">
                        New trade
                      </span>
                    </button>

                    <a
                      href="https://www.tradingview.com/chart/l3meMj9x/?symbol=OANDA%3AEURUSD"
                      target="_blank"
                      rel="noopener noreferrer"
                      className={quickActionClass}
                      aria-label="Open TradingView EURUSD chart"
                    >
                      <span className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-[#159BFF]/10 to-transparent transition-transform duration-500 group-hover:translate-x-full" />

                      <BarChart3
                        size={15}
                        strokeWidth={2.2}
                        className="relative z-10 text-[#19A8FF] transition-transform duration-200 group-hover:scale-110"
                      />

                      <span className="relative z-10">
                        TradingView
                      </span>
                    </a>
                  </div>
                </div>

                <div className="mt-3 flex min-h-0 flex-1 flex-col justify-center">
                  <div className="text-sm font-bold uppercase tracking-[0.08em] text-[#149FFF]">
                    {currentTime
                      ? getTimeGreeting(currentTime)
                      : "Good day"}
                  </div>

                  <h1 className="mt-1 text-[30px] font-extrabold leading-tight tracking-[-0.02em] text-zinc-100">
                    {new Intl.DateTimeFormat("en-IN", {
                      weekday: "long",
                      day: "numeric",
                      month: "long",
                    })
                      .format(new Date())
                      .replace(",", " ·")}
                  </h1>

                  <div className="mt-1.5 inline-flex w-fit rounded-full border border-[#0B8B72]/70 bg-[rgba(0,91,76,0.34)] px-3 py-1 text-xs font-bold text-[#31F0BC] shadow-[inset_0_1px_0_rgba(255,255,255,0.10),0_0_18px_rgba(0,229,160,0.08)] backdrop-blur-lg">
                    Mission status · ready
                  </div>

                  <p className="mt-2 max-w-[65%] break-words text-[13px] font-bold italic leading-[1.6] tracking-[0.01em] text-[#DCEBFF] [text-shadow:0_0_12px_rgba(96,165,250,0.35)]">
                    {dailyQuote}
                  </p>

                  <div className="mt-5 flex items-center gap-8">
                    <div>
                      <div className="text-[11px] font-bold uppercase tracking-wide text-[#6D86A0]">
                        Max risk
                      </div>

                      <div className="mt-0.5 text-lg font-extrabold text-zinc-100">
                        1%
                      </div>
                    </div>

                    <div className="h-8 w-px bg-[#1B3045]" />

                    <div>
                      <div className="text-[11px] font-bold uppercase tracking-wide text-[#6D86A0]">
                        Max trades
                      </div>

                      <div className="mt-0.5 text-lg font-extrabold text-zinc-100">
                        1
                      </div>
                    </div>

                    <div className="ml-auto hidden items-center gap-1.5 xl:flex">
                      <span className="depth-text-glow inline-flex items-center">
                        <DepthText
                          text="Discipline"
                          layers={20}
                          depth={0.55}
                          faceColor="#35B7FF"
                          depthColor="#075D91"
                          gradientDepth={false}
                          hoverPush={0.12}
                          float
                          tilt={2.8}
                          pointerTracking
                          smoothing={0.12}
                          perspective={900}
                          autoOrbit
                          orbitSpeed={0.075}
                          fontSize="clamp(1rem, 1.25vw, 1.15rem)"
                          fontWeight={800}
                          shadow
                          outline={false}
                          intro
                          className="depth-text-dashboard"
                        />
                      </span>

                      <span className="text-sm font-bold italic text-[#159FFF]">
                        beats frequency.
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </Card>

            {/* MARKET INSIGHT — VISUAL REDESIGN ONLY */}
            <Card className="relative flex min-h-0 flex-col overflow-hidden border-[#155E92]/70 bg-[linear-gradient(145deg,rgba(11,31,49,0.96),rgba(5,14,24,0.96))] px-5 py-4 shadow-[0_14px_44px_rgba(0,0,0,0.35),inset_0_1px_0_rgba(255,255,255,0.10),0_0_28px_rgba(21,155,255,0.06)]">
              <div className="pointer-events-none absolute -right-20 -top-24 h-56 w-56 rounded-full bg-[#087BDA]/[0.12] blur-3xl" />
              <div className="pointer-events-none absolute -bottom-28 -left-16 h-48 w-48 rounded-full bg-[#00A9B7]/[0.08] blur-3xl" />

              {/* Header */}
              <div className="relative z-10 flex shrink-0 items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-2.5">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#1679B5]/50 bg-[#0A2942] shadow-[inset_0_1px_0_rgba(255,255,255,0.10),0_0_16px_rgba(21,155,255,0.10)]">
                    <Lightbulb
                      size={17}
                      strokeWidth={2}
                      className="text-[#35B7FF]"
                    />
                  </div>

                  <div className="min-w-0">
                    <h2 className="text-[15px] font-extrabold tracking-[0.01em] text-zinc-100">
                      Market Insight
                    </h2>
                    <div className="mt-0.5 text-[9px] font-bold uppercase tracking-[0.15em] text-[#66839D]">
                      Focus market overview
                    </div>
                  </div>
                </div>

                {weeklyFocus.pairs.length > 0 ? (
                  <div
                    role="tablist"
                    aria-label="Weekly Focus pairs"
                    className="flex shrink-0 items-center gap-1 rounded-lg border border-white/[0.07] bg-[#061522]/80 p-1"
                  >
                    {weeklyFocus.pairs.map((pair) => {
                      const selected =
                        pair === activeFocusPair;

                      return (
                        <button
                          key={pair}
                          type="button"
                          role="tab"
                          aria-selected={selected}
                          onClick={() =>
                            selectFocusPair(pair)
                          }
                          className={`whitespace-nowrap rounded-md border px-2 py-1 text-[9px] font-extrabold tracking-wide transition-all duration-200 ${
                            selected
                              ? "border-[#238DCA]/70 bg-[linear-gradient(135deg,#10466A,#0B2B44)] text-[#8DD7FF] shadow-[0_0_12px_rgba(21,155,255,0.13),inset_0_1px_0_rgba(255,255,255,0.12)]"
                              : "border-transparent text-[#7890A7] hover:border-white/[0.08] hover:bg-white/[0.04] hover:text-zinc-100"
                          }`}
                        >
                          {pair}
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <span className="rounded-md border border-white/[0.08] bg-[#081927] px-2 py-1 text-[9px] font-bold uppercase tracking-[0.09em] text-[#71869B]">
                    No focus pair
                  </span>
                )}
              </div>

              {/* Scroll-safe main content */}
              <div className="relative z-10 mt-3 flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto pr-1">
                {/* Market trend */}
                <section className="relative shrink-0 overflow-hidden rounded-xl border border-[#1B5278]/60 bg-[linear-gradient(110deg,rgba(10,39,61,0.90),rgba(8,23,37,0.88))] p-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]">
                  <div className="pointer-events-none absolute inset-y-0 right-0 w-1/2 bg-[radial-gradient(ellipse_at_right,rgba(21,155,255,0.12),transparent_72%)]" />

                  <div className="relative flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="h-1.5 w-1.5 rounded-full bg-[#35B7FF] shadow-[0_0_8px_rgba(53,183,255,0.75)]" />
                        <span className="text-[9px] font-extrabold uppercase tracking-[0.16em] text-[#82A4BF]">
                          Market trend
                        </span>
                      </div>

                      <div
                        className={`mt-1 text-[21px] font-black leading-none tracking-[-0.025em] ${
                          marketInsightTrendType === null
                            ? "text-[#71869B]"
                            : getBiasStyles(
                                marketInsightTrendType
                              ).dot
                        }`}
                      >
                        {marketInsightTrend}
                      </div>
                    </div>

                    <div
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${
                        marketInsightTrendType === "blue"
                          ? "border-[#167CB8]/50 bg-[#0B3451] text-[#45B8FF]"
                          : marketInsightTrendType === "red"
                            ? "border-[#8B414B]/50 bg-[#351A20] text-[#FF818B]"
                            : "border-[#29394A] bg-[#172331] text-[#8297AC]"
                      }`}
                    >
                      <span className="text-xl font-black leading-none">
                        {marketInsightTrendType === "blue"
                          ? "↗"
                          : marketInsightTrendType === "red"
                            ? "↘"
                            : "—"}
                      </span>
                    </div>
                  </div>
                </section>

                {/* AOI monitoring */}
                {activeFocusPair && (
                  <section className="flex shrink-0 flex-col gap-2">
                    <div className="flex items-center justify-between gap-2 px-0.5">
                      <div className="flex items-center gap-2">
                        <span className="h-4 w-[2px] rounded-full bg-[#159FFF]" />
                        <h3 className="text-[10px] font-extrabold uppercase tracking-[0.15em] text-[#A3B8CA]">
                          Area of Interest
                        </h3>
                      </div>

                      <span className="rounded-md border border-white/[0.07] bg-white/[0.025] px-2 py-1 text-[9px] font-bold uppercase tracking-[0.08em] text-[#718BA2]">
                        {activeAOIStatus.length}{" "}
                        {activeAOIStatus.length === 1
                          ? "zone"
                          : "zones"}{" "}
                        configured
                      </span>
                    </div>

                    {activeAOIStatus.length > 0 ? (
                      <div className="grid grid-cols-1 gap-2">
                        {activeAOIStatus.map(
                          (area, index) => {
                            const visual =
                              getAOIVisualStatus(area.status);

                            const isRelevant =
                              area.status === "At AOI" ||
                              area.status === "Very Near" ||
                              area.status === "Approaching";

                            return (
                              <div
                                key={area.id}
                                className={`group relative overflow-hidden rounded-xl border px-3 py-2.5 transition-all duration-200 ${
                                  isRelevant
                                    ? "border-[#23658B]/65 bg-[linear-gradient(110deg,rgba(12,48,71,0.80),rgba(8,25,39,0.82))] shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]"
                                    : "border-white/[0.075] bg-[rgba(7,20,32,0.68)]"
                                }`}
                              >
                                {isRelevant && (
                                  <div className="pointer-events-none absolute inset-y-0 left-0 w-[2px] bg-gradient-to-b from-[#35B7FF] to-[#087BDA]" />
                                )}

                                <div className="flex min-w-0 items-center justify-between gap-3">
                                  <div className="flex min-w-0 items-center gap-2.5">
                                    <span className="flex h-6 w-7 shrink-0 items-center justify-center rounded-md border border-white/[0.08] bg-white/[0.035] text-[9px] font-black tracking-wide text-[#A9BED1]">
                                      {String(index + 1).padStart(
                                        2,
                                        "0"
                                      )}
                                    </span>

                                    <div className="min-w-0">
                                      <div className="text-[8px] font-bold uppercase tracking-[0.13em] text-[#617F98]">
                                        AOI zone
                                      </div>
                                      <div className="mt-0.5 truncate text-[10px] font-bold tabular-nums text-[#C6D5E2]">
                                        {formatPrice(
                                          activeFocusPair,
                                          String(area.lower)
                                        )}
                                        <span className="px-1.5 text-[#5F7B93]">
                                          –
                                        </span>
                                        {formatPrice(
                                          activeFocusPair,
                                          String(area.upper)
                                        )}
                                      </div>
                                    </div>
                                  </div>

                                  <span
                                    className={`inline-flex shrink-0 items-center gap-1.5 rounded-md border px-2 py-1.5 text-[8px] font-black tracking-[0.08em] ${visual.badge}`}
                                  >
                                    <span
                                      className={`h-1.5 w-1.5 rounded-full ${visual.dot}`}
                                    />
                                    {visual.label}
                                  </span>
                                </div>

                                <div className="mt-2 flex items-center justify-between gap-2 border-t border-white/[0.055] pt-1.5">
                                  <span className="text-[9px] font-medium text-[#71869B]">
                                    {visual.description}
                                  </span>

                                  <span className="text-[9px] font-bold tabular-nums text-[#9BAFC2]">
                                    {area.distancePips !== null &&
                                    area.status !== "At AOI" &&
                                    area.status !== "Outside Range"
                                      ? `${area.distancePips.toFixed(1)} pips away`
                                      : area.status === "At AOI"
                                        ? "Price inside zone"
                                        : area.status ===
                                            "Waiting for live price"
                                          ? "Awaiting price data"
                                          : "Monitoring zone"}
                                  </span>
                                </div>
                              </div>
                            );
                          }
                        )}
                      </div>
                    ) : (
                      <div className="rounded-xl border border-dashed border-[#31516B]/80 bg-[rgba(7,22,35,0.72)] px-3 py-4 text-center">
                        <div className="mx-auto mb-2 flex h-8 w-8 items-center justify-center rounded-lg border border-[#244A67] bg-[#0B2940] text-[#55B9FF]">
                          <span className="text-base font-bold">
                            +
                          </span>
                        </div>

                        <div className="text-[10px] font-semibold text-[#8EA2B8]">
                          No AOI zones configured for{" "}
                          <span className="font-extrabold text-[#DCE7F2]">
                            {activeFocusPair}
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={handleNewTrade}
                          className="mt-2 rounded-md border border-[#155E92]/70 bg-[#0B2940]/60 px-2.5 py-1 text-[9px] font-extrabold text-[#55B9FF] transition hover:border-[#35B7FF] hover:bg-[#10466A]/60 hover:text-white"
                        >
                          Configure AOI
                        </button>
                      </div>
                    )}

                    {activeAOIStatus.length > 0 &&
                      nearbyAOIs.length === 0 && (
                        <div className="flex items-center gap-2 rounded-lg border border-white/[0.06] bg-[rgba(7,20,32,0.55)] px-2.5 py-2">
                          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#71869B]" />
                          <span className="text-[9px] font-semibold text-[#8297AC]">
                            No AOI currently near price. Monitoring configured zones.
                          </span>
                        </div>
                      )}
                  </section>
                )}

                {/* Market shift */}
                <section className="relative flex min-h-[56px] shrink-0 items-center gap-3 overflow-hidden rounded-xl border border-white/[0.09] bg-[linear-gradient(110deg,rgba(13,34,51,0.86),rgba(8,21,33,0.86))] px-3 py-2.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]">
                  <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[#1B5278]/60 bg-[#0B2940] text-[#55B9FF]">
                    <span className="text-sm font-black">↗</span>
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="text-[8px] font-extrabold uppercase tracking-[0.14em] text-[#66839D]">
                      Market shift
                    </div>
                    <div className="mt-0.5 text-[10px] font-bold leading-[15px] text-[#C2D1DE]">
                      {marketShiftMessage}
                    </div>
                  </div>
                </section>
              </div>

              {/* Footer */}
              <div className="relative z-10 mt-3 flex shrink-0 items-center justify-between border-t border-white/[0.08] pt-2.5">
                <span className="text-[9px] font-semibold uppercase tracking-[0.11em] text-[#5F7890]">
                  {activeFocusPair
                    ? `Monitoring ${activeFocusPair}`
                    : "Weekly focus required"}
                </span>

                <button
                  type="button"
                  onClick={() => router.push("/checklist")}
                  className="group inline-flex shrink-0 items-center gap-2 rounded-lg border border-[#176B9E]/70 bg-[linear-gradient(135deg,rgba(12,64,99,0.72),rgba(9,37,58,0.78))] px-3 py-2 text-[10px] font-extrabold text-[#D8EDFF] shadow-[inset_0_1px_0_rgba(255,255,255,0.10)] transition-all duration-200 hover:-translate-y-0.5 hover:border-[#35B7FF] hover:shadow-[0_5px_18px_rgba(21,155,255,0.13)]"
                >
                  Next task
                  <span className="text-[#55B9FF] transition-transform duration-200 group-hover:translate-x-0.5">
                    →
                  </span>
                </button>
              </div>
            </Card>
          </div>

          {/* LOWER DASHBOARD */}
          <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1.48fr)_minmax(460px,0.92fr)] gap-4">
            <div className="grid min-h-0 grid-rows-[minmax(0,0.78fr)_minmax(0,1fr)] gap-5">
              <Card className="flex min-h-0 flex-col justify-between px-5 py-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-extrabold text-zinc-100">
                    Checklist
                  </h2>

                  <span className="text-lg font-extrabold text-[#159FFF]">
                    {checklistProgress}%
                  </span>
                </div>

                <div className="mt-3 h-2 shrink-0 rounded-full bg-[#132337]">
                  <div
                    className="h-2 rounded-full bg-gradient-to-r from-[#087BDA] to-[#1CB8FF] transition-[width] duration-300"
                    style={{
                      width: `${checklistProgress}%`,
                    }}
                  />
                </div>

                <div className="mt-3 flex items-center justify-between gap-4">
                  <span className="text-xs font-semibold text-[#8BA0B5]">
                    <span className="text-[#159FFF]">
                      {checklistProgress}%
                    </span>{" "}
                    · latest saved checklist
                  </span>

                  <button
                    type="button"
                    onClick={() =>
                      router.push("/checklist?resume=1")
                    }
                    className="shrink-0 rounded-lg border border-[#155E92] px-3 py-1.5 text-xs font-bold text-zinc-100 transition hover:border-[#1BA8FF]"
                  >
                    Next task
                  </button>
                </div>
              </Card>

              <Card className="flex min-h-0 flex-col justify-between px-5 py-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-extrabold text-zinc-100">
                    Recent journal
                  </h2>

                  <span className="text-sm font-extrabold text-[#159FFF]">
                    {latestEntry
                      ? formatJournalDate(
                          latestEntry.date ||
                            latestEntry.savedAt
                        )
                      : "No entries"}
                  </span>
                </div>

                <div className="flex min-h-0 items-center justify-between gap-5">
                  {latestEntry ? (
                    <>
                      <div className="min-w-0">
                        <div className="text-base font-extrabold text-zinc-100">
                          {latestEntry.pair}{" "}
                          {latestEntry.direction.toLowerCase()}
                        </div>

                        <div className="mt-1 line-clamp-2 text-sm font-semibold text-[#8EA2B8]">
                          {getEntryDescription(latestEntry)}
                        </div>
                      </div>

                      <div className="hidden shrink-0 text-[11px] font-bold uppercase tracking-[0.12em] text-[#6D86A0] md:block">
                        Latest saved entry
                      </div>
                    </>
                  ) : (
                    <div className="text-sm font-semibold text-[#8EA2B8]">
                      No journal entries yet. Save a trade in
                      Journal to see it here.
                    </div>
                  )}
                </div>
              </Card>
            </div>

            <div className="grid min-h-0 grid-cols-[minmax(0,1.2fr)_minmax(200px,0.8fr)] gap-4">
              <Card className="flex min-h-0 flex-col px-5 py-4">
                <div className="flex shrink-0 items-center justify-between">
                  <h2 className="text-base font-extrabold text-zinc-100">
                    Watchlist
                  </h2>

                  <span className="whitespace-nowrap text-[10px] font-bold uppercase tracking-[0.12em] text-[#6D86A0]">
                    {priceError
                      ? "Price unavailable"
                      : "Live prices"}
                  </span>
                </div>

                <div className="mt-4 flex min-h-0 flex-1 flex-col justify-center gap-3">
                  {watchlistPairs.map(
                    ({ pair, bias, type }, index) => {
                      const styles = getBiasStyles(type);

                      const isFocus =
                        weeklyFocus.pairs.includes(pair);

                      return (
                        <div
                          key={
                            pair === "—"
                              ? `empty-${index}`
                              : pair
                          }
                          className="grid min-w-0 grid-cols-[64px_76px_minmax(0,1fr)_20px] items-center gap-3"
                        >
                          <span className="truncate text-sm font-extrabold text-zinc-100">
                            {pair}
                          </span>

                          <span
                            className={`w-fit justify-self-start whitespace-nowrap rounded-full px-2.5 py-1 text-[10px] font-bold ${styles.badge}`}
                          >
                            {bias}
                          </span>

                          <span className="justify-self-end whitespace-nowrap text-sm font-bold text-zinc-100">
                            {pair === "—"
                              ? "—"
                              : formatPrice(
                                  pair,
                                  livePrices[pair]
                                )}
                          </span>

                          <span className="flex justify-self-end">
                            {pair === "—" ? (
                              <span className={styles.dot}>
                                •
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() =>
                                  toggleFocusPair(pair)
                                }
                                disabled={
                                  !isFocus && focusFull
                                }
                                aria-pressed={isFocus}
                                aria-label={
                                  isFocus
                                    ? `Remove ${pair} from Weekly Focus`
                                    : `Add ${pair} to Weekly Focus`
                                }
                                title={
                                  isFocus
                                    ? "Remove from Weekly Focus"
                                    : focusFull
                                      ? `Weekly Focus is full (${MAX_WEEKLY_FOCUS})`
                                      : "Add to Weekly Focus"
                                }
                                className={`flex h-[18px] w-[18px] items-center justify-center rounded-full border text-sm leading-none transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                                  isFocus
                                    ? "border-[#1BA8FF] bg-[#0B2940]"
                                    : "border-[#1B3045] hover:border-[#155E92]"
                                } ${styles.dot}`}
                              >
                                •
                              </button>
                            )}
                          </span>
                        </div>
                      );
                    }
                  )}
                </div>
              </Card>

              <Card className="flex min-h-0 flex-col px-5 py-4">
                <h2 className="shrink-0 text-base font-extrabold text-zinc-100">
                  Performance
                </h2>

                <div className="mt-4 flex min-h-0 flex-1 flex-col justify-center gap-6 text-sm font-bold">
                  <div className="flex items-center justify-between gap-3">
                    <span className="whitespace-nowrap text-[#8EA2B8]">
                      Win rate
                    </span>

                    <span className="whitespace-nowrap text-zinc-100">
                      {journalSummary.winRate !== null
                        ? `${journalSummary.winRate.toFixed(1)}%`
                        : "—"}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-3">
                    <span className="whitespace-nowrap text-[#8EA2B8]">
                      Avg R
                    </span>

                    <span className="whitespace-nowrap text-zinc-100">
                      {journalSummary.averageR !== null
                        ? `${journalSummary.averageR.toFixed(2)}R`
                        : "—"}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-3 text-[#159FFF]">
                    <span>Saved</span>
                    <span>{journalSummary.totalEntries}</span>
                  </div>
                </div>
              </Card>
            </div>
          </div>
        </div>
      </main>
    </>
  );
}
