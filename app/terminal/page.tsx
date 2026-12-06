
"use client";

import { useEffect, useMemo, useState } from "react";
import {
  ArrowDownRight,
  ArrowUpRight,
  ChevronDown,
  ChevronRight,
  Crosshair,
  Plus,
  Save,
  Target,
  Trash2,
} from "lucide-react";

const STORAGE_KEY = "tradewing.marketAnalysis.v1";
const ACTIVE_PAIR_STORAGE_KEY = "tradewing.marketAnalysis.activePair.v1";
const MARKET_ANALYSIS_EVENT = "tradewing:market-analysis-updated";

type TrendDirection = "Bullish" | "Bearish" | "Neutral";

type StructuralDraft = {
  hh: string;
  hl: string;
  lh: string;
  ll: string;
};

type AreaDraft = {
  upper: string;
  lower: string;
  paste: string;
};

type MarketAnalysis = {
  pair: string;
  trend: TrendDirection;
  structure: {
    hh?: number;
    hl?: number;
    lh?: number;
    ll?: number;
  };
  areas: {
    id: string;
    upper: number;
    lower: number;
  }[];
  updatedAt: number;
};

const PAIR_OPTIONS = [
  "EURUSD",
  "GBPUSD",
  "USDJPY",
  "USDCHF",
  "USDCAD",
  "AUDUSD",
  "NZDUSD",
  "EURGBP",
  "EURJPY",
  "GBPJPY",
  "AUDJPY",
  "CADJPY",
];

const EMPTY_STRUCTURE: StructuralDraft = {
  hh: "",
  hl: "",
  lh: "",
  ll: "",
};

const EMPTY_AREAS: AreaDraft[] = [
  { upper: "", lower: "", paste: "" },
  { upper: "", lower: "", paste: "" },
];

function normalizePair(value: string) {
  return value.replace(/\s+/g, "").replace("/", "").toUpperCase();
}

function decimalPlaces(pair: string) {
  return pair.endsWith("JPY") ? 3 : 5;
}

function parsePrice(value: string): number | null {
  const parsed = Number(value.trim().replace(/,/g, ""));

  return value.trim() && Number.isFinite(parsed) && parsed > 0
    ? parsed
    : null;
}

function parsePriceRange(value: string) {
  const matches = value.match(/\d+(?:\.\d+)?/g);

  if (!matches || matches.length !== 2) return null;

  return {
    upper: matches[0],
    lower: matches[1],
  };
}

function readSavedAnalyses(): Record<string, MarketAnalysis> {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};

    const parsed: unknown = JSON.parse(raw);

    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return {};
    }

    const result: Record<string, MarketAnalysis> = {};

    for (const [rawKey, rawValue] of Object.entries(parsed)) {
      if (!rawValue || typeof rawValue !== "object") continue;

      const item = rawValue as Record<string, unknown>;
      const pair = normalizePair(
        typeof item.pair === "string" ? item.pair : rawKey
      );

      if (!/^[A-Z]{6}$/.test(pair)) continue;

      const trend: TrendDirection =
        item.trend === "Bullish" ||
        item.trend === "Bearish" ||
        item.trend === "Neutral"
          ? item.trend
          : "Neutral";

      const rawStructure =
        item.structure && typeof item.structure === "object"
          ? (item.structure as Record<string, unknown>)
          : {};

      const structure: MarketAnalysis["structure"] = {};

      for (const key of ["hh", "hl", "lh", "ll"] as const) {
        const value = Number(rawStructure[key]);

        if (Number.isFinite(value) && value > 0) {
          structure[key] = value;
        }
      }

      const areas = Array.isArray(item.areas)
        ? item.areas.flatMap((area, index) => {
            if (!area || typeof area !== "object") return [];

            const zone = area as Record<string, unknown>;
            const upper = Number(zone.upper);
            const lower = Number(zone.lower);

            if (
              !Number.isFinite(upper) ||
              !Number.isFinite(lower) ||
              upper <= lower
            ) {
              return [];
            }

            return [
              {
                id:
                  typeof zone.id === "string"
                    ? zone.id
                    : `AOI-${index + 1}`,
                upper,
                lower,
              },
            ];
          })
        : [];

      if (areas.length < 2) continue;

      result[pair] = {
        pair,
        trend,
        structure,
        areas: areas.slice(0, 3),
        updatedAt:
          typeof item.updatedAt === "number" &&
          Number.isFinite(item.updatedAt)
            ? item.updatedAt
            : 0,
      };
    }

    return result;
  } catch (error) {
    console.error("[TradeWing] Could not read saved analyses:", error);
    return {};
  }
}

function getMostRecentlySavedPair(
  analyses: Record<string, MarketAnalysis>
): string | null {
  return (
    Object.values(analyses).sort(
      (a, b) => b.updatedAt - a.updatedAt
    )[0]?.pair ?? null
  );
}

function MountainBackdrop() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden"
    >
      <div
        className="absolute inset-0 bg-cover bg-center opacity-75"
        style={{
          backgroundImage: "url('/tradewing-mountains.png')",
          backgroundPosition: "center 43%",
        }}
      />

      <div className="absolute inset-0 bg-[linear-gradient(90deg,rgba(3,10,21,0.88)_0%,rgba(3,12,25,0.65)_48%,rgba(3,10,21,0.52)_100%)]" />

      <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(3,10,20,0.15)_0%,rgba(3,12,24,0.35)_45%,#06101d_100%)]" />

      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_75%_15%,rgba(0,117,255,0.18),transparent_48%)]" />
    </div>
  );
}

function PriceInput({
  label,
  value,
  onChange,
  pair,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  pair: string;
  placeholder?: string;
}) {
  const precision = decimalPlaces(pair);
  const step = precision === 3 ? 0.001 : 0.00001;

  const adjust = (amount: number) => {
    const current = parsePrice(value);
    if (current === null) return;

    onChange((current + amount).toFixed(precision));
  };

  return (
    <label className="block min-w-0">
      <span className="mb-1 block text-[11px] font-semibold text-[#A9BED4]">
        {label}
      </span>

      <div className="tw-price-control flex h-9 min-w-0 items-center rounded-lg border border-[#285078] bg-[#041326]/95 transition">
        <span className="flex h-full w-9 shrink-0 items-center justify-center text-[#65B9F5]">
          <Crosshair size={15} />
        </span>

        <input
          type="text"
          inputMode="decimal"
          value={value}
          onChange={(event) =>
            onChange(event.target.value.replace(/[^0-9.]/g, ""))
          }
          placeholder={
            placeholder || (precision === 3 ? "150.000" : "1.27500")
          }
          className="h-full w-full min-w-0 bg-transparent pr-2 text-[12px] font-semibold tabular-nums text-white outline-none placeholder:text-[#617D9B]"
        />

        <div className="mr-1 flex h-7 shrink-0 items-center border-l border-[#24415F]">
          <button
            type="button"
            aria-label={`Decrease ${label}`}
            onClick={() => adjust(-step)}
            className="flex h-full w-7 items-center justify-center text-[#9CB8D4] transition hover:bg-[#12385B] hover:text-white"
          >
            −
          </button>

          <button
            type="button"
            aria-label={`Increase ${label}`}
            onClick={() => adjust(step)}
            className="flex h-full w-7 items-center justify-center border-l border-[#24415F] text-[#9CB8D4] transition hover:bg-[#12385B] hover:text-white"
          >
            +
          </button>
        </div>
      </div>
    </label>
  );
}

function TrendButton({
  value,
  selected,
  onClick,
}: {
  value: TrendDirection;
  selected: boolean;
  onClick: () => void;
}) {
  const Icon =
    value === "Bullish"
      ? ArrowUpRight
      : value === "Bearish"
        ? ArrowDownRight
        : Target;

  const selectedStyle =
    value === "Bullish"
      ? "border-[#159FFF] bg-[linear-gradient(145deg,rgba(0,111,255,0.42),rgba(4,44,100,0.82))] text-white shadow-[0_0_22px_rgba(0,128,255,0.28)]"
      : value === "Bearish"
        ? "border-[#D45C70] bg-[linear-gradient(145deg,rgba(130,37,58,0.42),rgba(55,20,35,0.82))] text-[#FFD2D8] shadow-[0_0_18px_rgba(207,66,90,0.16)]"
        : "border-[#5B9DCD] bg-[#17395C] text-white";

  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={`tw-trend-button flex h-[54px] min-w-0 flex-row items-center justify-center gap-2 rounded-xl border transition-all duration-200 ${
        selected
          ? selectedStyle
          : "border-[#254566] bg-[#07182B]/90 text-[#9BB6D1] hover:border-[#4386BD] hover:bg-[#0C2541]"
      }`}
    >
      <Icon size={20} strokeWidth={2.2} />
      <span className="text-[11px] font-bold">{value}</span>
    </button>
  );
}

function StructuralCard({
  title,
  type,
  fields,
  structure,
  pair,
  onChange,
  selected,
}: {
  title: string;
  type: "bullish" | "bearish";
  fields: { key: keyof StructuralDraft; label: string }[];
  structure: StructuralDraft;
  pair: string;
  onChange: (key: keyof StructuralDraft, value: string) => void;
  selected: boolean;
}) {
  const bullish = type === "bullish";

  return (
    <section
      className={`tw-structure-card ${
        bullish ? "tw-structure-bullish" : "tw-structure-bearish"
      } relative min-w-0 overflow-hidden rounded-xl border ${
        selected
          ? bullish
            ? "border-[#168B91]/70 bg-[#06313B]/60"
            : "border-[#91485C]/75 bg-[#351A2A]/65"
          : "border-[#244563] bg-[#061326]/85"
      }`}
    >
      <div
        className={`relative z-[1] flex h-10 items-center gap-2.5 border-b px-3 ${
          bullish
            ? "border-[#147D83]/25 bg-[#0A4D4C]/30"
            : "border-[#8A4055]/25 bg-[#672A3D]/30"
        }`}
      >
        <span
          className={`flex h-6 w-6 items-center justify-center rounded-full ${
            bullish
              ? "bg-[#0B8D76]/30 text-[#5AF0C1]"
              : "bg-[#B63D59]/30 text-[#FF9BAB]"
          }`}
        >
          {bullish ? <ArrowUpRight size={18} /> : <ArrowDownRight size={18} />}
        </span>

        <span
          className={`text-[12px] font-bold ${
            bullish ? "text-[#75EBC7]" : "text-[#FFA7B5]"
          }`}
        >
          {title}
        </span>

        {selected && (
          <span className="ml-auto rounded border border-white/10 bg-white/[0.07] px-2 py-0.5 text-[9px] font-bold uppercase text-white/80">
            Active
          </span>
        )}
      </div>

      <div className="relative z-[1] grid grid-cols-1 gap-2 p-2.5">
        {fields.map((field) => (
          <PriceInput
            key={field.key}
            label={field.label}
            value={structure[field.key]}
            onChange={(value) => onChange(field.key, value)}
            pair={pair}
          />
        ))}
      </div>
    </section>
  );
}

export default function TerminalPage() {
  const [pair, setPair] = useState("EURUSD");
  const [trend, setTrend] = useState<TrendDirection>("Bullish");
  const [structure, setStructure] =
    useState<StructuralDraft>(EMPTY_STRUCTURE);
  const [areas, setAreas] = useState<AreaDraft[]>(EMPTY_AREAS);
  const [savedAnalyses, setSavedAnalyses] = useState<
    Record<string, MarketAnalysis>
  >({});
  const [loaded, setLoaded] = useState(false);
  const [message, setMessage] = useState("");
  const [pasteOpen, setPasteOpen] = useState<number | null>(null);

  const normalizedPair = normalizePair(pair);
  const precision = decimalPlaces(normalizedPair);
  const currentSaved = savedAnalyses[normalizedPair];

  const savedPairs = useMemo(
    () =>
      Object.values(savedAnalyses).sort(
        (a, b) => b.updatedAt - a.updatedAt
      ),
    [savedAnalyses]
  );

  const otherPairOptions = useMemo(
    () => PAIR_OPTIONS.filter((option) => !savedAnalyses[option]),
    [savedAnalyses]
  );

  useEffect(() => {
    const saved = readSavedAnalyses();
    setSavedAnalyses(saved);

    let rememberedPair = "";

    try {
      rememberedPair = normalizePair(
        window.localStorage.getItem(ACTIVE_PAIR_STORAGE_KEY) ?? ""
      );
    } catch {
      rememberedPair = "";
    }

    const initialPair =
      (rememberedPair && saved[rememberedPair] ? rememberedPair : "") ||
      getMostRecentlySavedPair(saved) ||
      "EURUSD";

    setPair(initialPair);
    setLoaded(true);

    const refreshSavedAnalyses = () => {
      setSavedAnalyses(readSavedAnalyses());
    };

    const handleStorage = (event: StorageEvent) => {
      if (!event.key || event.key === STORAGE_KEY) {
        refreshSavedAnalyses();
      }
    };

    window.addEventListener("storage", handleStorage);
    window.addEventListener(MARKET_ANALYSIS_EVENT, refreshSavedAnalyses);

    return () => {
      window.removeEventListener("storage", handleStorage);
      window.removeEventListener(
        MARKET_ANALYSIS_EVENT,
        refreshSavedAnalyses
      );
    };
  }, []);

  useEffect(() => {
    if (!loaded) return;

    try {
      window.localStorage.setItem(
        ACTIVE_PAIR_STORAGE_KEY,
        normalizedPair
      );
    } catch {
      // Pair selection remains usable if browser storage is unavailable.
    }
  }, [loaded, normalizedPair]);

  useEffect(() => {
    if (!loaded) return;

    const saved = savedAnalyses[normalizedPair];

    setMessage("");
    setPasteOpen(null);

    if (!saved) {
      setTrend("Bullish");
      setStructure(EMPTY_STRUCTURE);
      setAreas(EMPTY_AREAS);
      return;
    }

    setTrend(saved.trend);

    setStructure({
      hh: String(saved.structure.hh ?? ""),
      hl: String(saved.structure.hl ?? ""),
      lh: String(saved.structure.lh ?? ""),
      ll: String(saved.structure.ll ?? ""),
    });

    setAreas([
      {
        upper: String(saved.areas[0]?.upper ?? ""),
        lower: String(saved.areas[0]?.lower ?? ""),
        paste: "",
      },
      {
        upper: String(saved.areas[1]?.upper ?? ""),
        lower: String(saved.areas[1]?.lower ?? ""),
        paste: "",
      },
      ...(saved.areas.length === 3
        ? [
            {
              upper: String(saved.areas[2]?.upper ?? ""),
              lower: String(saved.areas[2]?.lower ?? ""),
              paste: "",
            },
          ]
        : []),
    ]);
  }, [normalizedPair, loaded, savedAnalyses]);

  const updateStructure = (
    key: keyof StructuralDraft,
    value: string
  ) => {
    setStructure((current) => ({ ...current, [key]: value }));
  };

  const updateArea = (
    index: number,
    field: keyof AreaDraft,
    value: string
  ) => {
    setAreas((current) =>
      current.map((area, i) =>
        i === index ? { ...area, [field]: value } : area
      )
    );
  };

  const applyPaste = (index: number) => {
    const parsed = parsePriceRange(areas[index]?.paste ?? "");

    if (!parsed) {
      setMessage(
        "Paste exactly two prices, for example: 1.27500 - 1.27000."
      );
      return;
    }

    setAreas((current) =>
      current.map((area, i) =>
        i === index ? { ...area, ...parsed } : area
      )
    );

    setPasteOpen(null);
    setMessage("");
  };

  const addThirdArea = () => {
    if (areas.length < 3) {
      setAreas((current) => [
        ...current,
        { upper: "", lower: "", paste: "" },
      ]);
    }
  };

  const removeThirdArea = () => {
    if (areas.length === 3) {
      setAreas((current) => current.slice(0, 2));
    }
  };

  const saveAnalysis = () => {
    if (
      normalizedPair.length !== 6 ||
      !/^[A-Z]{6}$/.test(normalizedPair)
    ) {
      setMessage("Enter a valid six-letter forex pair, such as EURUSD.");
      return;
    }

    const parsedAreas = areas.map((area, index) => ({
      id: `AOI-${index + 1}`,
      upper: parsePrice(area.upper),
      lower: parsePrice(area.lower),
    }));

    if (
      parsedAreas.some(
        (area) => area.upper === null || area.lower === null
      )
    ) {
      setMessage(
        "Enter both upper and lower prices for every required AOI."
      );
      return;
    }

    if (
      parsedAreas.some(
        (area) => area.upper! <= area.lower!
      )
    ) {
      setMessage(
        "Each AOI upper price must be greater than its lower price."
      );
      return;
    }

    // Structural prices remain optional and independent of trend selection.
    const parsedStructure: MarketAnalysis["structure"] = {};

    for (const key of ["hh", "hl", "lh", "ll"] as const) {
      const value = parsePrice(structure[key]);

      if (value !== null) {
        parsedStructure[key] = value;
      }
    }

    const analysis: MarketAnalysis = {
      pair: normalizedPair,
      trend,
      structure: parsedStructure,
      areas: parsedAreas.map((area) => ({
        id: area.id,
        upper: area.upper!,
        lower: area.lower!,
      })),
      updatedAt: Date.now(),
    };

    const latestSaved = readSavedAnalyses();
    const next = {
      ...latestSaved,
      [normalizedPair]: analysis,
    };

    try {
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify(next)
      );

      setSavedAnalyses(next);

      window.dispatchEvent(
        new CustomEvent(MARKET_ANALYSIS_EVENT, {
          detail: analysis,
        })
      );

      setMessage(`${normalizedPair} analysis saved successfully.`);
    } catch (error) {
      console.error("[TradeWing] Could not save analysis:", error);
      setMessage(
        "Could not save analysis. Check browser storage settings."
      );
    }
  };

  const deleteAnalysis = () => {
    if (!currentSaved) return;

    if (
      !window.confirm(
        `Delete the saved analysis for ${normalizedPair}?`
      )
    ) {
      return;
    }

    const next = { ...readSavedAnalyses() };
    delete next[normalizedPair];

    try {
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify(next)
      );

      setSavedAnalyses(next);

      const fallbackPair =
        getMostRecentlySavedPair(next) || "EURUSD";

      setPair(fallbackPair);

      if (!next[fallbackPair]) {
        setTrend("Bullish");
        setStructure(EMPTY_STRUCTURE);
        setAreas(EMPTY_AREAS);
      }

      window.dispatchEvent(
        new CustomEvent(MARKET_ANALYSIS_EVENT, {
          detail: {
            pair: normalizedPair,
            deleted: true,
          },
        })
      );

      setMessage(`${normalizedPair} analysis deleted.`);
    } catch (error) {
      console.error("[TradeWing] Could not delete analysis:", error);
      setMessage("Could not delete the saved analysis.");
    }
  };

  const renderArea = (area: AreaDraft, index: number) => (
    <section
      key={index}
      className="tw-aoi-card relative min-w-0 overflow-hidden rounded-xl border border-[#28577F] bg-[linear-gradient(145deg,rgba(8,34,63,0.91),rgba(5,19,37,0.96))] p-2.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)] transition"
    >
      <div className="relative z-[1] mb-2 flex min-w-0 items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#0878E7] text-[11px] font-extrabold text-white shadow-[0_0_14px_rgba(0,128,255,0.35)]">
            {index + 1}
          </span>

          <h3 className="truncate text-[12px] font-bold text-[#E9F3FF]">
            AOI {String(index + 1).padStart(2, "0")}
          </h3>
        </div>

        <button
          type="button"
          onClick={() =>
            setPasteOpen((current) =>
              current === index ? null : index
            )
          }
          className="shrink-0 rounded-md border border-[#3474A6] bg-[#0A2542] px-2 py-1.5 text-[10px] font-bold text-[#9BD6FF] transition hover:border-[#35B7FF] hover:bg-[#10385D]"
        >
          Paste range
        </button>
      </div>

      {pasteOpen === index && (
        <div className="tw-paste-reveal relative z-[1] mb-3 flex min-w-0 gap-2">
          <input
            value={area.paste}
            onChange={(event) =>
              updateArea(index, "paste", event.target.value)
            }
            onPaste={(event) => {
              const pasted = event.clipboardData.getData("text");
              const parsed = parsePriceRange(pasted);

              if (parsed) {
                event.preventDefault();

                setAreas((current) =>
                  current.map((item, i) =>
                    i === index
                      ? { ...item, ...parsed, paste: pasted }
                      : item
                  )
                );

                setPasteOpen(null);
                setMessage("");
              }
            }}
            placeholder="1.27500 - 1.27000"
            className="h-9 min-w-0 flex-1 rounded-lg border border-[#28517A] bg-[#041326] px-3 text-[11px] text-white outline-none placeholder:text-[#6483A3] focus:border-[#24A9FF]"
          />

          <button
            type="button"
            onClick={() => applyPaste(index)}
            className="shrink-0 rounded-lg border border-[#1B8EEB] bg-[#0B4E8A] px-3 text-[10px] font-bold text-white transition hover:bg-[#0D65B1]"
          >
            Apply
          </button>
        </div>
      )}

      <div className="relative z-[1] grid grid-cols-1 gap-2">
        <PriceInput
          label="Upper price"
          value={area.upper}
          onChange={(value) =>
            updateArea(index, "upper", value)
          }
          pair={normalizedPair}
        />

        <PriceInput
          label="Lower price"
          value={area.lower}
          onChange={(value) =>
            updateArea(index, "lower", value)
          }
          pair={normalizedPair}
        />
      </div>

      {index === 2 && (
        <button
          type="button"
          onClick={removeThirdArea}
          className="relative z-[1] mt-2 text-[10px] font-bold text-[#FF9BA9] transition hover:text-white"
        >
          Remove third zone
        </button>
      )}
    </section>
  );

  const isSuccessMessage =
    message.toLowerCase().includes("success") ||
    message.toLowerCase().includes("saved") ||
    message.toLowerCase().includes("deleted");

  return (
    <main className="relative isolate min-h-full overflow-hidden bg-[#06101D] px-3 py-3 text-[#EAF3FF] sm:px-4 xl:h-full xl:min-h-0">
      <MountainBackdrop />

      <div className="tw-workspace relative z-10 mx-auto flex w-full max-w-[1600px] flex-col gap-3 xl:h-full xl:min-h-0">
        {/* PAGE HEADER */}
        <header className="flex min-w-0 shrink-0 items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-3">
            <span className="h-9 w-1.5 shrink-0 rounded-full bg-gradient-to-b from-[#48D8FF] to-[#0878FF] shadow-[0_0_18px_rgba(21,159,255,0.55)]" />

            <div className="min-w-0">
              <p className="text-[9px] font-extrabold uppercase tracking-[0.22em] text-[#55B9FF]">
                TradeWing / Market Workspace
              </p>

              <h1 className="text-[23px] font-bold tracking-[-0.035em] text-white sm:text-[25px]">
                New Trade Analysis
              </h1>

              <p className="text-[10px] text-[#A0B8D3]">
                Record your external TradingView analysis and save it for
                Market Insight.
              </p>
            </div>
          </div>

          <div className="hidden shrink-0 items-center gap-2 rounded-xl border border-[#28618E] bg-[#06182D]/80 px-3 py-2 text-[10px] font-semibold text-[#9ACBEE] lg:flex">
            <Crosshair size={14} className="text-[#45BFFF]" />
            {precision} decimal places
          </div>
        </header>

        {/* PAIR AND TREND CONTROLS */}
        <section className="tw-control-panel grid min-w-0 shrink-0 grid-cols-1 gap-3 rounded-[18px] border border-[#1B4771] bg-[linear-gradient(145deg,rgba(5,23,44,0.96),rgba(4,17,33,0.97))] p-3 shadow-[0_10px_32px_rgba(0,0,0,0.18),inset_0_1px_0_rgba(255,255,255,0.04)] lg:grid-cols-[minmax(220px,0.72fr)_minmax(0,1.28fr)] lg:items-center">
          <div className="min-w-0">
            <label
              htmlFor="terminal-pair"
              className="mb-1.5 block text-[11px] font-bold text-[#EAF3FF]"
            >
              Currency Pair
            </label>

            <div className="relative">
              <select
                id="terminal-pair"
                value={normalizedPair}
                onChange={(event) => {
                  setPair(normalizePair(event.target.value));
                  setMessage("");
                }}
                className="tw-pair-select h-10 w-full appearance-none rounded-xl border border-[#28527B] bg-[#06162B] px-3 pr-10 text-[12px] font-extrabold tracking-wide text-white outline-none transition focus:border-[#25A9FF] focus:shadow-[0_0_0_3px_rgba(21,159,255,0.10)]"
              >
                {savedPairs.length > 0 && (
                  <optgroup label="Saved analyses">
                    {savedPairs.map((analysis) => (
                      <option
                        key={analysis.pair}
                        value={analysis.pair}
                      >
                        {analysis.pair} · {analysis.trend}
                      </option>
                    ))}
                  </optgroup>
                )}

                <optgroup label="All currency pairs">
                  {otherPairOptions.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </optgroup>
              </select>

              <ChevronDown
                size={16}
                className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[#8DB9E4]"
              />
            </div>
          </div>

          <div className="min-w-0">
            <h2 className="mb-1.5 text-[11px] font-bold text-[#EAF3FF]">
              Trend Direction
            </h2>

            <div className="grid grid-cols-3 gap-2">
              {(
                ["Bullish", "Bearish", "Neutral"] as TrendDirection[]
              ).map((item) => (
                <TrendButton
                  key={item}
                  value={item}
                  selected={trend === item}
                  onClick={() => {
                    setTrend(item);
                    setMessage("");
                  }}
                />
              ))}
            </div>
          </div>
        </section>

        {/* STRUCTURAL PRICES AND AOIs */}
        <div
          key={normalizedPair}
          className="tw-pair-transition grid min-w-0 grid-cols-1 gap-3 xl:min-h-0 xl:flex-1 xl:grid-cols-[minmax(0,0.92fr)_minmax(0,1.08fr)]"
        >
          {/* STRUCTURAL PRICES */}
          <section className="tw-section-panel flex min-w-0 flex-col rounded-[20px] border border-[#126BB1] bg-[linear-gradient(145deg,rgba(5,24,46,0.93),rgba(4,16,33,0.94))] p-3 shadow-[0_0_28px_rgba(0,117,255,0.08),inset_0_1px_0_rgba(255,255,255,0.05)]">
            <div className="mb-2.5 flex shrink-0 items-center gap-2.5">
              <span className="h-5 w-1.5 rounded-full bg-[#27C5FF] shadow-[0_0_12px_rgba(39,197,255,0.55)]" />

              <div>
                <h2 className="text-[14px] font-bold text-white">
                  Structural Prices
                </h2>

                <p className="text-[10px] text-[#87A7C9]">
                  Record the structure for the selected market direction.
                </p>
              </div>
            </div>

            <div className="grid min-w-0 flex-1 grid-cols-1 gap-2 sm:grid-cols-2">
              <StructuralCard
                title="Bullish Structure"
                type="bullish"
                selected={trend === "Bullish"}
                fields={[
                  { key: "hh", label: "Higher High (HH)" },
                  { key: "hl", label: "Higher Low (HL)" },
                ]}
                structure={structure}
                pair={normalizedPair}
                onChange={updateStructure}
              />

              <StructuralCard
                title="Bearish Structure"
                type="bearish"
                selected={trend === "Bearish"}
                fields={[
                  { key: "lh", label: "Lower High (LH)" },
                  { key: "ll", label: "Lower Low (LL)" },
                ]}
                structure={structure}
                pair={normalizedPair}
                onChange={updateStructure}
              />
            </div>

            {trend === "Neutral" && (
              <p className="mt-2 shrink-0 rounded-lg border border-[#345575]/60 bg-[#0A1B30] px-3 py-2 text-[10px] text-[#A2B9D2]">
                Neutral trend selected. Structural prices are optional.
              </p>
            )}
          </section>

          {/* AREAS OF INTEREST */}
          <section className="tw-section-panel flex min-w-0 flex-col rounded-[20px] border border-[#1B4771] bg-[linear-gradient(145deg,rgba(6,25,47,0.93),rgba(4,17,34,0.95))] p-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]">
            <div className="mb-2.5 flex shrink-0 items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[#168DFF]/60 bg-[#0878E7]/20 text-[11px] font-extrabold text-[#67C3FF]">
                  2
                </span>

                <div className="min-w-0">
                  <h2 className="text-[14px] font-bold text-white">
                    Areas of Interest (AOI)
                  </h2>

                  <p className="text-[10px] text-[#8BA8C7]">
                    Two zones required. Third zone optional.
                  </p>
                </div>
              </div>

              <span className="shrink-0 rounded-lg border border-[#285987] bg-[#0B2947] px-2.5 py-1.5 text-[10px] font-bold text-[#85CBFF]">
                {areas.length} / 3 zones
              </span>
            </div>

            <div className="grid min-w-0 flex-1 grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
              {areas.map(renderArea)}

              {areas.length === 2 && (
                <button
                  type="button"
                  onClick={addThirdArea}
                  className="tw-add-aoi flex min-h-[150px] min-w-0 flex-col items-center justify-center rounded-xl border border-dashed border-[#2673B1] bg-[#071A30]/75 p-3 text-center transition"
                >
                  <span className="tw-add-aoi-icon flex h-9 w-9 items-center justify-center rounded-full border border-[#149FFF] bg-[#0878E7]/20 text-[#65C9FF] shadow-[0_0_18px_rgba(21,159,255,0.22)]">
                    <Plus size={20} />
                  </span>

                  <span className="mt-2 text-[11px] font-bold text-white">
                    Add Third AOI
                  </span>

                  <span className="mt-1 text-[10px] text-[#91AFCE]">
                    Optional additional zone
                  </span>
                </button>
              )}
            </div>
          </section>
        </div>

        {/* SAVE / DELETE ACTION BAR */}
        <footer className="tw-footer flex min-w-0 shrink-0 flex-col gap-2 rounded-[18px] border border-[#1B4771] bg-[linear-gradient(110deg,rgba(5,23,44,0.97),rgba(6,28,54,0.97))] p-2.5 shadow-[0_10px_30px_rgba(0,0,0,0.18),inset_0_1px_0_rgba(255,255,255,0.045)] sm:flex-row sm:items-center sm:justify-between sm:px-4">
          <div className="min-w-0">
            <p className="text-[10px] leading-4 text-[#A5BED8]">
              {currentSaved
                ? `Saved analysis exists for ${normalizedPair}.`
                : "Analysis is saved locally for each currency pair."}
            </p>

            {message && (
              <p
                role="status"
                aria-live="polite"
                className={`mt-0.5 text-[10px] font-semibold ${
                  isSuccessMessage
                    ? "tw-success-message text-[#6EE7B7]"
                    : "text-[#FF9BA9]"
                }`}
              >
                {message}
              </p>
            )}
          </div>

          <div className="flex shrink-0 flex-row items-center justify-end gap-2">
            {currentSaved && (
              <button
                type="button"
                onClick={deleteAnalysis}
                className="inline-flex min-h-9 items-center justify-center gap-2 rounded-lg border border-[#B54B61] bg-[#321725]/70 px-3.5 text-[10px] font-bold text-[#FFB0BC] transition hover:border-[#FF708A] hover:bg-[#512031] hover:text-white"
              >
                <Trash2 size={14} />
                Delete Analysis
              </button>
            )}

            <button
              type="button"
              onClick={saveAnalysis}
              className="tw-save-button group inline-flex min-h-9 items-center justify-center gap-2 rounded-lg border border-[#39B9FF] bg-gradient-to-r from-[#0878E7] to-[#0756D9] px-4 text-[10px] font-extrabold text-white shadow-[0_0_0_1px_rgba(35,169,255,0.18),0_0_22px_rgba(0,117,255,0.25),inset_0_1px_0_rgba(255,255,255,0.22)] transition-all duration-200 hover:-translate-y-0.5 hover:from-[#159FFF] hover:to-[#0878E7]"
            >
              <Save size={14} />
              Save Market Analysis
              <ChevronRight
                size={14}
                className="transition-transform group-hover:translate-x-1"
              />
            </button>
          </div>
        </footer>
      </div>

      {/* NEW TRADE PAGE-ONLY ANIMATIONS */}
      <style jsx global>{`
        .tw-workspace {
          animation: tw-workspace-enter 550ms ease-out both;
        }

        .tw-control-panel,
        .tw-footer,
        .tw-section-panel {
          position: relative;
          isolation: isolate;
        }

        .tw-control-panel::after,
        .tw-section-panel::after {
          content: "";
          position: absolute;
          inset: 0;
          z-index: -1;
          pointer-events: none;
          border-radius: inherit;
          background: linear-gradient(
            115deg,
            transparent 15%,
            rgba(85, 185, 255, 0.035) 48%,
            transparent 78%
          );
          background-size: 220% 100%;
          animation: tw-panel-reflection 12s ease-in-out infinite;
        }

        .tw-structure-card {
          isolation: isolate;
          transition:
            border-color 250ms ease,
            box-shadow 250ms ease,
            transform 250ms ease;
        }

        .tw-structure-card::before {
          content: "";
          position: absolute;
          inset: 0;
          z-index: 0;
          pointer-events: none;
          opacity: 0;
          transform: translateX(-110%);
          background: linear-gradient(
            110deg,
            transparent 20%,
            rgba(255, 255, 255, 0.075) 48%,
            transparent 76%
          );
        }

        .tw-structure-card:hover {
          transform: translateY(-2px);
        }

        .tw-structure-card:hover::before {
          opacity: 1;
          animation: tw-card-sweep 850ms ease-out;
        }

        .tw-structure-bullish:hover {
          border-color: rgba(42, 202, 174, 0.75);
          box-shadow: 0 8px 24px rgba(14, 165, 145, 0.09);
        }

        .tw-structure-bearish:hover {
          border-color: rgba(226, 105, 128, 0.75);
          box-shadow: 0 8px 24px rgba(190, 65, 91, 0.09);
        }

        .tw-trend-button {
          position: relative;
          overflow: hidden;
        }

        .tw-trend-button[aria-pressed="true"] {
          animation: tw-trend-select 280ms ease-out;
        }

        .tw-price-control:focus-within {
          border-color: #24b8ff;
          box-shadow:
            0 0 0 3px rgba(21, 159, 255, 0.1),
            0 0 18px rgba(21, 159, 255, 0.1);
        }

        .tw-aoi-card {
          isolation: isolate;
          transition:
            border-color 250ms ease,
            box-shadow 250ms ease,
            transform 250ms ease;
        }

        .tw-aoi-card::before {
          content: "";
          position: absolute;
          inset: 0;
          z-index: 0;
          pointer-events: none;
          opacity: 0;
          transform: translateX(-110%);
          background: linear-gradient(
            110deg,
            transparent 20%,
            rgba(67, 176, 255, 0.12) 48%,
            transparent 76%
          );
        }

        .tw-aoi-card:hover {
          transform: translateY(-2px);
          border-color: #3688c5;
          box-shadow:
            0 8px 24px rgba(0, 117, 255, 0.09),
            inset 0 1px 0 rgba(255, 255, 255, 0.045);
        }

        .tw-aoi-card:hover::before {
          opacity: 1;
          animation: tw-card-sweep 900ms ease-out;
        }

        .tw-add-aoi {
          transition:
            border-color 250ms ease,
            background-color 250ms ease,
            box-shadow 250ms ease,
            transform 250ms ease;
        }

        .tw-add-aoi:hover {
          transform: translateY(-2px);
          border-color: #32b9ff;
          background-color: #0a2747;
          box-shadow: 0 0 22px rgba(21, 159, 255, 0.12);
        }

        .tw-add-aoi-icon {
          transition:
            transform 300ms ease,
            box-shadow 300ms ease;
        }

        .tw-add-aoi:hover .tw-add-aoi-icon {
          transform: rotate(90deg);
          box-shadow: 0 0 22px rgba(21, 159, 255, 0.35);
        }

        .tw-paste-reveal {
          animation: tw-reveal 220ms ease-out both;
          transform-origin: top;
        }

        .tw-pair-select {
          transition:
            border-color 220ms ease,
            box-shadow 220ms ease,
            background-color 220ms ease;
        }

        .tw-pair-transition {
          animation: tw-pair-enter 350ms ease-out both;
        }

        .tw-save-button {
          position: relative;
          isolation: isolate;
          overflow: hidden;
        }

        .tw-save-button::before {
          content: "";
          position: absolute;
          inset: -2px;
          z-index: -1;
          pointer-events: none;
          transform: translateX(-130%);
          background: linear-gradient(
            110deg,
            transparent 25%,
            rgba(255, 255, 255, 0.23) 50%,
            transparent 75%
          );
        }

        .tw-save-button:hover::before {
          animation: tw-save-sweep 850ms ease-out;
        }

        .tw-success-message {
          animation: tw-success-enter 380ms ease-out both;
        }

        @keyframes tw-workspace-enter {
          from {
            opacity: 0;
            transform: translateY(5px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }

        @keyframes tw-panel-reflection {
          0%,
          100% {
            background-position: 100% 0;
            opacity: 0.35;
          }
          50% {
            background-position: 0% 0;
            opacity: 0.8;
          }
        }

        @keyframes tw-card-sweep {
          from {
            transform: translateX(-110%);
          }
          to {
            transform: translateX(110%);
          }
        }

        @keyframes tw-trend-select {
          0% {
            transform: scale(0.985);
          }
          65% {
            transform: scale(1.012);
          }
          100% {
            transform: scale(1);
          }
        }

        @keyframes tw-reveal {
          from {
            opacity: 0;
            transform: translateY(-5px) scaleY(0.96);
          }
          to {
            opacity: 1;
            transform: translateY(0) scaleY(1);
          }
        }

        @keyframes tw-pair-enter {
          from {
            opacity: 0.65;
            transform: translateY(5px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }

        @keyframes tw-save-sweep {
          from {
            transform: translateX(-130%);
          }
          to {
            transform: translateX(130%);
          }
        }

        @keyframes tw-success-enter {
          0% {
            opacity: 0;
            transform: translateY(3px);
          }
          70% {
            opacity: 1;
            transform: translateY(-1px);
          }
          100% {
            opacity: 1;
            transform: translateY(0);
          }
        }

        @media (prefers-reduced-motion: reduce) {
          .tw-workspace,
          .tw-pair-transition,
          .tw-success-message,
          .tw-paste-reveal,
          .tw-trend-button[aria-pressed="true"] {
            animation: none !important;
          }

          .tw-control-panel::after,
          .tw-section-panel::after {
            animation: none !important;
          }

          .tw-structure-card,
          .tw-aoi-card,
          .tw-add-aoi,
          .tw-add-aoi-icon,
          .tw-save-button,
          .tw-pair-select {
            transition: none !important;
          }

          .tw-structure-card:hover,
          .tw-aoi-card:hover,
          .tw-add-aoi:hover {
            transform: none !important;
          }
        }
      `}</style>
    </main>
  );
}
