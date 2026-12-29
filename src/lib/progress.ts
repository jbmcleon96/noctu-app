import { celebrate } from "./celebrate";

const RANKS = ["Access", "Silver", "Gold", "Obsidian"];

interface Progress {
  points: number;
  tier: string;
  joinedAt: number;
  rewards: { id: string; name?: string; pts: number }[];
}

/** Compares a member's balance with what this phone last saw and celebrates what is new. */
export function noticeProgress(uid: string, clubId: string, clubName: string, now: Progress) {
  const key = `noctu:seen:${uid}:${clubId}`;
  const ready = now.rewards.filter((r) => now.points >= r.pts);
  const before = JSON.parse(localStorage.getItem(key) ?? "null") as
    | { points: number; tier: string; ready: string[] }
    | null;
  localStorage.setItem(key, JSON.stringify({ points: now.points, tier: now.tier, ready: ready.map((r) => r.id) }));

  if (!before) {
    // Only greet people who just joined, not long-time members on a new phone.
    if (Date.now() - now.joinedAt < 10 * 60 * 1000) {
      sessionStorage.removeItem("noctu:welcome");
      celebrate(
        `Welcome to ${clubName} 🎉`,
        ready.length ? `${now.points} points. Reward ready: ${ready[0].name ?? "see your dashboard"}` : `You have ${now.points} points`
      );
    }
    return;
  }

  const unlocked = ready.find((r) => !before.ready.includes(r.id));
  const gained = now.points - before.points;

  if (RANKS.indexOf(now.tier) > RANKS.indexOf(before.tier)) {
    celebrate(`You reached ${now.tier} 🏆`, `${clubName} · ${now.points} points`);
  } else if (unlocked && gained > 0) {
    celebrate("Reward unlocked 🎁", `${unlocked.name ?? "A new reward"} at ${clubName}`);
  } else if (gained > 0) {
    celebrate(`+${gained} points`, clubName, "small");
  } else if (gained < 0) {
    celebrate("Reward redeemed 🥂", `Enjoy it. ${now.points} points left`);
  }
}
