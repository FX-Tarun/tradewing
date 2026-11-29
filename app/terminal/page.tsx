"use client";

import { useEffect, useMemo, useState } from "react";

const STORAGE_KEY = "tradewing.marketAnalysis.v1";
const MARKET_ANALYSIS_EVENT = "tradewing:market-analysis-updated";

type TrendDirection = "Bullish" | "Bearish" | "Neutral";
type StructuralPrices = {
  hh?: number;
  hl?: number;
  lh?: number;
  ll?: number;
};
type StructuralDraft = { hh: string; hl: string; lh: string; ll: string };
type AreaOfInterest = {
  id: string;
  upper: number;
  lower: number;
};
type MarketAnalysis = {
  pair: string;
  trend: TrendDirection;
  structure: StructuralPrices;
  areas: AreaOfInterest[];
  updatedAt: number;
};

type AreaDraft = { upper: string; lower: string; paste: string };

const DEFAULT_PAIR = "EURUSD";
const PAIR_OPTIONS = [
  "EURUSD", "GBPUSD", "USDJPY", "USDCHF", "USDCAD", "AUDUSD",
  "NZDUSD", "EURGBP", "EURJPY", "GBPJPY", "AUDJPY", "CADJPY",
];

function normalizePair(value: string): string {
  return value.replace(/\s+/g, "").replace("/", "").toUpperCase();
}

function decimalPlaces(pair: string): number {
  return pair.endsWith("JPY") ? 3 : 5;
}

function parsePrice(value: string): number | null {
  const normalized = value.trim().replace(/,/g, "");
  if (!normalized) return null;
  const parsed = Number(normalized);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function parsePriceRange(value: string): { upper: string; lower: string } | null {
  const matches = value.match(/\d+(?:\.\d+)?/g);
  if (!matches || matches.length !== 2) return null;
  return { upper: matches[0], lower: matches[1] };
}

function readSavedAnalyses(): Record<string, MarketAnalysis> {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    return parsed as Record<string, MarketAnalysis>;
  } catch (error) {
    console.error("[TradeWing] Could not read saved market analysis:", error);
    return {};
  }
}

function PriceInput({
  label,
  value,
  onChange,
  pair,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  pair: string;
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
      <span className="mb-1.5 block text-xs font-medium text-[#8FA6BC]">{label}</span>
      <div className="flex min-w-0 items-center rounded-lg border border-[#24394D] bg-[#07121D] focus-within:border-[#3986C8]">
        <input
          type="text"
          inputMode="decimal"
          value={value}
          onChange={(event) => onChange(event.target.value.replace(/[^0-9.]/g, ""))}
          placeholder={precision === 3 ? "150.000" : "1.27500"}
          className="w-full min-w-0 bg-transparent px-3 py-2.5 text-sm tabular-nums text-[#E5EEF8] outline-none placeholder:text-[#52677B]"
        />
        <div className="flex shrink-0 border-l border-[#24394D]">
          <button
            type="button"
            onClick={() => adjust(-step)}
            aria-label={`Decrease ${label}`}
            className="px-2 py-2 text-sm text-[#91A8BE] hover:bg-[#132538] hover:text-white"
          >−</button>
          <button
            type="button"
            onClick={() => adjust(step)}
            aria-label={`Increase ${label}`}
            className="border-l border-[#24394D] px-2 py-2 text-sm text-[#91A8BE] hover:bg-[#132538] hover:text-white"
          >+</button>
        </div>
      </div>
    </label>
  );
}

export default function TerminalPage() {
  const [pair, setPair] = useState(DEFAULT_PAIR);
  const [trend, setTrend] = useState<TrendDirection>("Bullish");
  const [structure, setStructure] = useState<StructuralDraft>({ hh: "", hl: "", lh: "", ll: "" });
  const [areas, setAreas] = useState<AreaDraft[]>([
    { upper: "", lower: "", paste: "" },
    { upper: "", lower: "", paste: "" },
  ]);
  const [savedAnalyses, setSavedAnalyses] = useState<Record<string, MarketAnalysis>>({});
  const [loaded, setLoaded] = useState(false);
  const [message, setMessage] = useState("");

  const normalizedPair = normalizePair(pair);
  const precision = decimalPlaces(normalizedPair);
  const currentSaved = savedAnalyses[normalizedPair];

  useEffect(() => {
    const saved = readSavedAnalyses();
    setSavedAnalyses(saved);
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (!loaded) return;
    if (!currentSaved) {
      setTrend("Bullish");
      setStructure({ hh: "", hl: "", lh: "", ll: "" });
      setAreas([{ upper: "", lower: "", paste: "" }, { upper: "", lower: "", paste: "" }]);
      return;
    }
    setTrend(currentSaved.trend);
    setStructure({
      hh: String(currentSaved.structure.hh ?? ""),
      hl: String(currentSaved.structure.hl ?? ""),
      lh: String(currentSaved.structure.lh ?? ""),
      ll: String(currentSaved.structure.ll ?? ""),
    });
    setAreas([
      { upper: String(currentSaved.areas[0]?.upper ?? ""), lower: String(currentSaved.areas[0]?.lower ?? ""), paste: "" },
      { upper: String(currentSaved.areas[1]?.upper ?? ""), lower: String(currentSaved.areas[1]?.lower ?? ""), paste: "" },
      { upper: String(currentSaved.areas[2]?.upper ?? ""), lower: String(currentSaved.areas[2]?.lower ?? ""), paste: "" },
    ].slice(0, currentSaved.areas.length === 3 ? 3 : 2));
  }, [normalizedPair, loaded]);

  const structureFields = useMemo(() => {
    if (trend === "Bullish") return [
      { key: "hh" as const, label: "Higher High (HH)" },
      { key: "hl" as const, label: "Higher Low (HL)" },
    ];
    if (trend === "Bearish") return [
      { key: "lh" as const, label: "Lower High (LH)" },
      { key: "ll" as const, label: "Lower Low (LL)" },
    ];
    return [];
  }, [trend]);

  const updateStructure = (key: keyof StructuralPrices, value: string) => {
    setStructure((current) => ({ ...current, [key]: value }));
  };

  const updateArea = (index: number, field: keyof AreaDraft, value: string) => {
    setAreas((current) => current.map((area, i) => i === index ? { ...area, [field]: value } : area));
  };

  const applyPaste = (index: number) => {
    const parsed = parsePriceRange(areas[index]?.paste ?? "");
    if (!parsed) {
      setMessage("Paste exactly two prices, for example: 1.27500 - 1.27000");
      return;
    }
    setAreas((current) => current.map((area, i) => i === index ? { ...area, ...parsed } : area));
    setMessage("");
  };

  const addThirdArea = () => {
    if (areas.length < 3) setAreas((current) => [...current, { upper: "", lower: "", paste: "" }]);
  };

  const removeThirdArea = () => {
    if (areas.length === 3) setAreas((current) => current.slice(0, 2));
  };

  const saveAnalysis = () => {
    if (!normalizedPair || normalizedPair.length !== 6) {
      setMessage("Enter a valid six-letter forex pair, such as EURUSD.");
      return;
    }

    const parsedAreas = areas.map((area, index) => ({
      id: `AOI-${index + 1}`,
      upper: parsePrice(area.upper),
      lower: parsePrice(area.lower),
    }));

    if (parsedAreas.some((area) => area.upper === null || area.lower === null)) {
      setMessage("Enter both upper and lower prices for every required AOI.");
      return;
    }
    if (parsedAreas.some((area) => (area.upper as number) <= (area.lower as number))) {
      setMessage("Each AOI upper price must be greater than its lower price.");
      return;
    }

    const parsedStructure: StructuralPrices = {};
    for (const field of structureFields) {
      const value = parsePrice(String(structure[field.key] ?? ""));
      if (value === null) {
        setMessage(`Enter the ${field.label} price before saving.`);
        return;
      }
      parsedStructure[field.key] = value;
    }

    const analysis: MarketAnalysis = {
      pair: normalizedPair,
      trend,
      structure: parsedStructure,
      areas: parsedAreas.map((area) => ({
        id: area.id,
        upper: area.upper as number,
        lower: area.lower as number,
      })),
      updatedAt: Date.now(),
    };

    const next = { ...savedAnalyses, [normalizedPair]: analysis };
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      setSavedAnalyses(next);
      window.dispatchEvent(new CustomEvent(MARKET_ANALYSIS_EVENT, { detail: analysis }));
      setMessage(`${normalizedPair} analysis saved successfully.`);
    } catch (error) {
      console.error("[TradeWing] Could not save market analysis:", error);
      setMessage("Could not save analysis. Check browser storage settings.");
    }
  };

  const deleteAnalysis = () => {
    if (!window.confirm(`Delete the saved analysis for ${normalizedPair}?`)) return;
    const next = { ...savedAnalyses };
    delete next[normalizedPair];
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    setSavedAnalyses(next);
    setTrend("Bullish");
    setStructure({ hh: "", hl: "", lh: "", ll: "" });
    setAreas([{ upper: "", lower: "", paste: "" }, { upper: "", lower: "", paste: "" }]);
    window.dispatchEvent(new CustomEvent(MARKET_ANALYSIS_EVENT, { detail: { pair: normalizedPair, deleted: true } }));
    setMessage(`${normalizedPair} analysis deleted.`);
  };

  const renderArea = (area: AreaDraft, index: number) => (
    <section key={index} className="rounded-xl border border-[#1A344B] bg-[#0A1723] p-4">
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h3 className="text-sm font-semibold text-[#E1EBF5]">Area of Interest {String(index + 1).padStart(2, "0")}</h3>
          <p className="mt-1 text-[11px] text-[#718BA3]">Enter the zone boundaries from TradingView.</p>
        </div>
        {index === 2 && <button type="button" onClick={removeThirdArea} className="text-xs text-[#E58B91] hover:text-red-300">Remove</button>}
      </div>

      <div className="mb-3 flex flex-col gap-2 sm:flex-row">
        <input
          value={area.paste}
          onChange={(event) => updateArea(index, "paste", event.target.value)}
          onPaste={(event) => {
            const text = event.clipboardData.getData("text");
            const parsed = parsePriceRange(text);
            if (parsed) {
              event.preventDefault();
              setAreas((current) => current.map((item, i) => i === index ? { ...item, ...parsed, paste: text } : item));
              setMessage("");
            }
          }}
          placeholder="Paste range: 1.27500 - 1.27000"
          className="min-w-0 flex-1 rounded-lg border border-[#24394D] bg-[#07121D] px-3 py-2.5 text-xs text-[#E5EEF8] outline-none placeholder:text-[#52677B] focus:border-[#3986C8]"
        />
        <button type="button" onClick={() => applyPaste(index)} className="rounded-lg border border-[#285477] bg-[#102A40] px-4 py-2 text-xs font-semibold text-[#8CCBFF] transition hover:bg-[#163750]">Apply pasted prices</button>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <PriceInput label="Upper price" value={area.upper} onChange={(value) => updateArea(index, "upper", value)} pair={normalizedPair} />
        <PriceInput label="Lower price" value={area.lower} onChange={(value) => updateArea(index, "lower", value)} pair={normalizedPair} />
      </div>
      <p className="mt-2 text-[10px] text-[#617A91]">Price precision for {normalizedPair || "this pair"}: {precision} decimal places.</p>
    </section>
  );

  return (
    <main className="min-h-[calc(100dvh-86px)] bg-[#060D15] px-4 py-6 text-[#DCE7F2] sm:px-6">
      <div className="mx-auto flex w-full max-w-[1120px] flex-col gap-6">
        <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="text-[10px] font-semibold tracking-[0.22em] text-[#55B9FF]">TRADEWING / MARKET WORKSPACE</p>
            <h1 className="mt-2 text-2xl font-semibold tracking-tight text-[#E8F0F8]">New Trade Analysis</h1>
            <p className="mt-1 text-sm text-[#8297AC]">Record your external TradingView analysis and save it for Market Insight.</p>
          </div>
          <div className="w-full sm:w-[230px]">
            <label className="mb-1.5 block text-xs font-medium text-[#8FA6BC]">Currency pair</label>
            <input list="tradewing-pair-options" value={pair} onChange={(event) => setPair(event.target.value.toUpperCase())} placeholder="EURUSD" className="w-full rounded-lg border border-[#24394D] bg-[#0B1723] px-3 py-2.5 text-sm font-semibold tracking-wide text-white outline-none focus:border-[#3986C8]" />
            <datalist id="tradewing-pair-options">{PAIR_OPTIONS.map((item) => <option key={item} value={item} />)}</datalist>
          </div>
        </header>

        <section className="rounded-2xl border border-[#17304A] bg-[#09111A] p-4 sm:p-5">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-[#E4EDF7]">01 / Trend analysis</h2>
              <p className="mt-1 text-xs text-[#718BA3]">Choose the overall direction and record its structural prices.</p>
            </div>
            {currentSaved && <span className="rounded-md border border-[#28563F] bg-[#10271D] px-2 py-1 text-[10px] font-medium text-[#79D5A5]">Saved analysis exists</span>}
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {(["Bullish", "Bearish", "Neutral"] as TrendDirection[]).map((item) => {
              const active = trend === item;
              const activeClasses = item === "Bullish" ? "border-[#286B50] bg-[#10291F] text-[#7BD7A7]" : item === "Bearish" ? "border-[#744047] bg-[#2A171D] text-[#E99AA0]" : "border-[#496078] bg-[#182635] text-[#B9C9D9]";
              return <button key={item} type="button" onClick={() => { setTrend(item); setStructure({ hh: "", hl: "", lh: "", ll: "" }); }} className={`rounded-lg border px-4 py-3 text-sm font-semibold transition ${active ? activeClasses : "border-[#20384E] bg-[#0A1723] text-[#8297AC] hover:border-[#35536D] hover:text-white"}`}>{item}</button>;
            })}
          </div>

          {structureFields.length > 0 ? (
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {structureFields.map((field) => <PriceInput key={field.key} label={field.label} value={structure[field.key]} onChange={(value) => updateStructure(field.key, value)} pair={normalizedPair} />)}
            </div>
          ) : (
            <p className="mt-4 rounded-lg border border-[#26394B] bg-[#0A1723] px-3 py-3 text-xs text-[#8297AC]">Neutral trend selected. No HH/HL or LH/LL structural prices are required.</p>
          )}
        </section>

        <section className="rounded-2xl border border-[#17304A] bg-[#09111A] p-4 sm:p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-[#E4EDF7]">02 / Areas of interest</h2>
              <p className="mt-1 text-xs text-[#718BA3]">Two zones are required. A third zone is optional.</p>
            </div>
            <span className="rounded-md border border-[#28435A] bg-[#102235] px-2 py-1 text-[10px] text-[#8CCBFF]">{areas.length} / 3 zones</span>
          </div>
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {areas.map(renderArea)}
            {areas.length === 2 && (
              <button type="button" onClick={addThirdArea} className="flex min-h-[190px] flex-col items-center justify-center rounded-xl border border-dashed border-[#35516B] bg-[#08131E] p-4 text-center transition hover:border-[#4B86B6] hover:bg-[#0B1B2A]">
                <span className="text-2xl leading-none text-[#6F9FC6]">+</span>
                <span className="mt-2 text-sm font-semibold text-[#B8CADD]">Add third AOI</span>
                <span className="mt-1 text-[11px] text-[#718BA3]">Optional additional price zone</span>
              </button>
            )}
          </div>
        </section>

        <footer className="flex flex-col gap-3 rounded-2xl border border-[#17304A] bg-[#09111A] p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
          <div className="min-w-0 flex-1">
            <p className="text-xs text-[#8297AC]">Analysis is saved locally for each currency pair and can be edited later.</p>
            {message && <p className={`mt-2 text-xs ${message.toLowerCase().includes("success") || message.toLowerCase().includes("saved") || message.toLowerCase().includes("deleted") ? "text-[#79D5A5]" : "text-[#E99AA0]"}`}>{message}</p>}
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            {currentSaved && <button type="button" onClick={deleteAnalysis} className="rounded-lg border border-[#63343B] px-4 py-2.5 text-xs font-semibold text-[#E99AA0] transition hover:bg-[#28171C]">Delete analysis</button>}
            <button type="button" onClick={saveAnalysis} className="rounded-lg border border-[#347DB5] bg-[#17619A] px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-[#2078B8]">Save market analysis</button>
          </div>
        </footer>
      </div>
    </main>
  );
}
