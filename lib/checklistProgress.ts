/**
 * Separate persistence for unfinished Direction Engine checklists.
 * Historical analysis snapshots remain in checklistSnapshots.ts.
 */
import type { MarketBias, TimeframeSnapshot } from "./checklistSnapshots";

export type ChecklistProgress = {
  pair: string;
  activeTimeframe: string;
  timeframeBias: { weekly: MarketBias; daily: MarketBias; fourHour: MarketBias };
  timeframes: TimeframeSnapshot[];
  overallScore: number;
  setupValid: boolean;
  updatedAt: string;
};

const STORAGE_KEY = "tradewing.partialChecklistProgress";
export const PARTIAL_CHECKLIST_UPDATE_EVENT = "tradewing:partial-checklist-updated";

function notifyUpdated(): void {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(PARTIAL_CHECKLIST_UPDATE_EVENT));
}

function readAll(): ChecklistProgress[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is ChecklistProgress =>
      !!item && typeof item === "object" && typeof item.pair === "string" &&
      Array.isArray(item.timeframes) && typeof item.updatedAt === "string"
    );
  } catch { return []; }
}

function writeAll(items: ChecklistProgress[]): void {
  if (typeof window === "undefined") return;
  try {
    if (items.length) window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    else window.localStorage.removeItem(STORAGE_KEY);
    notifyUpdated();
  } catch (error) { console.error("Could not save partial Checklist progress:", error); }
}

export function saveChecklistProgress(progress: Omit<ChecklistProgress, "updatedAt">): ChecklistProgress {
  const normalized = progress.pair.trim().toUpperCase();
  const full: ChecklistProgress = { ...progress, pair: normalized, updatedAt: new Date().toISOString() };
  const all = readAll().filter(item => item.pair.trim().toUpperCase() !== normalized);
  all.unshift(full);
  writeAll(all);
  return full;
}

export function getChecklistProgress(pair: string): ChecklistProgress | null {
  const normalized = pair.trim().toUpperCase();
  return readAll().find(item => item.pair.trim().toUpperCase() === normalized) ?? null;
}

export function getAllChecklistProgress(): ChecklistProgress[] {
  return readAll().sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
}

export function deleteChecklistProgress(pair: string): boolean {
  const normalized = pair.trim().toUpperCase();
  const all = readAll();
  const next = all.filter(item => item.pair.trim().toUpperCase() !== normalized);
  if (next.length === all.length) return false;
  writeAll(next);
  return true;
}

export function deleteAllChecklistProgress(): void { writeAll([]); }
