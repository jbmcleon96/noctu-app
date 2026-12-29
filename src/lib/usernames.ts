import { doc, getDoc } from "firebase/firestore";
import { db } from "../firebase";

// A guest can pick a username after joining, so the club's copy may be blank.
// This fills those in from the guest's own account.
const found = new Map<string, string>();

export function withUsernames<T extends { id: string; username?: string }>(members: T[]): Promise<T[]> {
  return Promise.all(
    members.map(async (member) => {
      if (member.username) return member;
      let username = found.get(member.id);
      if (!username) {
        try {
          username = String((await getDoc(doc(db, "users", member.id))).data()?.username ?? "");
          if (username) found.set(member.id, username);
        } catch (e) {
          console.error(e);
        }
      }
      return username ? { ...member, username } : member;
    })
  );
}
