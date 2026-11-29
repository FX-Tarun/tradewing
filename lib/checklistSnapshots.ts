/**
 * ChecklistSnapshot — bridge between the Direction Engine and the Journal.
 * Direction Engine = LIVE ANALYSIS; Journal = HISTORICAL TRADE RECORD.
 * Persistence is localStorage.
 */

export type ChecklistItemSnapshot = { name: string; weight: number; done: boolean };
export type MarketBias = "Bullish" | "Bearish" | "Neutral";
export type TimeframeSnapshot = { label: string; short: string; score: number; items: ChecklistItemSnapshot[] };
export type ChecklistSnapshot = {
  id: string; pair: string; direction?: "Long" | "Short";
  timeframeBias?: { weekly?: MarketBias; daily?: MarketBias; fourHour?: MarketBias };
  createdAt: string; timeframes: TimeframeSnapshot[]; overallScore: number; setupValid: boolean;
};

const STORAGE_KEY = "tradewing.checklistSnapshots";
const UPDATE_EVENT = "tradewing:checklist-updated";
function notifyChecklistUpdated(): void {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(UPDATE_EVENT));
}
function readAll(): ChecklistSnapshot[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is ChecklistSnapshot =>
      !!item && typeof item === "object" && typeof item.id === "string" &&
      typeof item.pair === "string" && Array.isArray(item.timeframes)
    );
  } catch { return []; }
}
function writeAll(snapshots: ChecklistSnapshot[]): void {
  if (typeof window === "undefined") return;
  try {
    if (snapshots.length === 0) window.localStorage.removeItem(STORAGE_KEY);
    else window.localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshots));
    notifyChecklistUpdated();
  } catch (error) { console.error("Could not update Checklist snapshots:", error); }
}
export function saveChecklistSnapshot(snapshot: Omit<ChecklistSnapshot, "id" | "createdAt">): ChecklistSnapshot {
  const full: ChecklistSnapshot = { ...snapshot, id: `snap_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`, createdAt: new Date().toISOString() };
  const all = readAll(); all.unshift(full); writeAll(all); return full;
}
export function getSnapshotsForPair(pair: string): ChecklistSnapshot[] {
  const normalized = pair.trim().toUpperCase();
  return readAll().filter(s => s.pair.trim().toUpperCase() === normalized).sort((a,b) => Date.parse(b.createdAt || "") - Date.parse(a.createdAt || ""));
}
export function getAllSnapshots(): ChecklistSnapshot[] {
  return readAll().sort((a,b) => Date.parse(b.createdAt || "") - Date.parse(a.createdAt || ""));
}
export function getSnapshotById(id: string): ChecklistSnapshot | null { return readAll().find(s => s.id === id) ?? null; }
export function deleteChecklistSnapshot(id: string): boolean {
  const all = readAll(); const next = all.filter(s => s.id !== id);
  if (next.length === all.length) return false; writeAll(next); return true;
}
/** Delete every saved analysis snapshot for one currency pair. Journal data is never touched. */
export function deleteSnapshotsForPair(pair: string): number {
  const normalized = pair.trim().toUpperCase(); if (!normalized) return 0;
  const all = readAll(); const next = all.filter(s => s.pair.trim().toUpperCase() !== normalized);
  const deleted = all.length - next.length; if (deleted > 0) writeAll(next); return deleted;
}
export function deleteAllSnapshots(): void { if (typeof window !== "undefined") writeAll([]); }
