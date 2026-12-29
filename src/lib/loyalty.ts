export interface TierThresholds {
  silver: number;
  gold: number;
  obsidian: number;
}

export const DEFAULT_THRESHOLDS: TierThresholds = { silver: 500, gold: 1500, obsidian: 5000 };

export function tierFor(points: number, t: TierThresholds = DEFAULT_THRESHOLDS) {
  if (points >= t.obsidian) return "Obsidian";
  if (points >= t.gold) return "Gold";
  if (points >= t.silver) return "Silver";
  return "Access";
}

// Birthdays are stored as "YYYY-MM-DD". new Date() reads that as UTC, which
// shows the previous day in US time zones, so build a local date instead.
export function parseBirthday(value?: string) {
  const [y, m, d] = String(value ?? "").split("-").map(Number);
  return y && m && d ? new Date(y, m - 1, d) : null;
}

export function isBirthdayToday(value?: string) {
  const b = parseBirthday(value);
  const t = new Date();
  return !!b && b.getMonth() === t.getMonth() && b.getDate() === t.getDate();
}
