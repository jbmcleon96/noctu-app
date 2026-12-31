import { doc, runTransaction } from "firebase/firestore";
import { db } from "../firebase";

// The first three clubs are founding clubs. This returns true if the club holds a spot,
// and takes a free one for it if there is one.
export function claimFoundingSpot(clubId: string): Promise<boolean> {
  // The app owner's own test club never takes a spot meant for a real club.
  if (clubId === "jLvqZY0RBHZZGmrAo5UDU080bmE2") return Promise.resolve(false);
  return runTransaction(db, async (tx) => {
    const spots = ["1", "2", "3"].map((id) => doc(db, "founding", id));
    const taken = await Promise.all(spots.map((spot) => tx.get(spot)));
    if (taken.some((s) => s.data()?.clubId === clubId)) return true;
    const free = taken.findIndex((s) => !s.exists());
    if (free === -1) return false;
    tx.set(spots[free], { clubId });
    return true;
  });
}
