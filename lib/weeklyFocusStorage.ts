/**
 * Weekly Focus — the user's hand-picked priority pairs for the week.
 *
 * Focus pairs are always a subset of the Dashboard Watchlist (max 3).
 * They are chosen manually by the user and never derived from market data.
 * Persistence is localStorage, following the same pattern as the Checklist
 * snapshot and Journal storage modules.
 */

export const MAX_WEEKLY_FOCUS = 3;

export type WeeklyFocusState = {
  /** Focus pairs in the order the user selected them (max 3). */
  pairs: string[];
  /** The focus pair currently shown in Market Insight, or null if none. */
  active: string | null;
};

export const WEEKLY_FOCUS_STORAGE_KEY = "tradewing.weeklyFocus";

const EMPTY_STATE: WeeklyFocusState = { pairs: [], active: null };

function normalizeFocusPair(pair: unknown): string {
  return typeof pair === "string"
    ? pair.replace(/\s+/g, "").replace("/", "").toUpperCase()
    : "";
}

/** Dedupes, normalises, caps at MAX_WEEKLY_FOCUS and keeps `active` valid. */
export function sanitizeWeeklyFocus(
  state: Partial<WeeklyFocusState> | null | undefined
): WeeklyFocusState {
  const pairs: string[] = [];

  for (const raw of Array.isArray(state?.pairs) ? state.pairs : []) {
    const pair = normalizeFocusPair(raw);

    if (pair && !pairs.includes(pair) && pairs.length < MAX_WEEKLY_FOCUS) {
      pairs.push(pair);
    }
  }

  const active = normalizeFocusPair(state?.active);

  return {
    pairs,
    active: pairs.includes(active) ? active : (pairs[0] ?? null),
  };
}

export function getWeeklyFocus(): WeeklyFocusState {
  if (typeof window === "undefined") return EMPTY_STATE;

  try {
    const raw = window.localStorage.getItem(WEEKLY_FOCUS_STORAGE_KEY);
    if (!raw) return EMPTY_STATE;

    return sanitizeWeeklyFocus(JSON.parse(raw) as Partial<WeeklyFocusState>);
  } catch {
    return EMPTY_STATE;
  }
}

/** Saves and returns the sanitised state that was actually stored. */
export function saveWeeklyFocus(
  state: Partial<WeeklyFocusState>
): WeeklyFocusState {
  const clean = sanitizeWeeklyFocus(state);

  if (typeof window === "undefined") return clean;

  try {
    if (clean.pairs.length === 0) {
      window.localStorage.removeItem(WEEKLY_FOCUS_STORAGE_KEY);
    } else {
      window.localStorage.setItem(
        WEEKLY_FOCUS_STORAGE_KEY,
        JSON.stringify(clean)
      );
    }
  } catch (error) {
    console.error("Could not save Weekly Focus:", error);
  }

  return clean;
}
