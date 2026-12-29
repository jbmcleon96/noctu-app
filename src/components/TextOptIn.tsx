import { useEffect, useState } from "react";
import { arrayRemove, arrayUnion, doc, onSnapshot, serverTimestamp, updateDoc } from "firebase/firestore";
import { db } from "../firebase";

// A guest's own yes or no to texts from one club. It starts unticked and only they can change it.
export default function TextOptIn({ uid, clubId, clubName }: { uid: string; clubId: string; clubName: string }) {
  const [agreed, setAgreed] = useState<boolean | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(
    () =>
      onSnapshot(doc(db, "users", uid), (snap) =>
        setAgreed(snap.exists() && snap.data().phone ? (snap.data().smsClubs ?? []).includes(clubId) : null)
      ),
    [uid, clubId]
  );

  // Without a saved phone number there is nothing to text.
  if (agreed === null) return null;

  return (
    <label style={{ display: "flex", gap: 10, alignItems: "flex-start", textAlign: "left", margin: "12px 0", cursor: "pointer" }}>
      <input
        type="checkbox"
        checked={agreed}
        onChange={async (e) => {
          const yes = e.target.checked;
          setFailed(false);
          setAgreed(yes); // show the tick at once, then save it
          try {
            await updateDoc(doc(db, "users", uid), {
              smsClubs: yes ? arrayUnion(clubId) : arrayRemove(clubId),
              [`smsConsent.${clubId}`]: { agreed: yes, at: serverTimestamp() },
            });
          } catch (error) {
            console.error(error);
            setAgreed(!yes);
            setFailed(true);
          }
        }}
        style={{ width: 20, height: 20, flexShrink: 0, accentColor: "#BF00FF" }}
      />
      <span style={{ color: "#ddd", fontSize: 13 }}>
        Text me about events and offers from {clubName}
        <span style={{ display: "block", color: "#888", fontSize: 11, marginTop: 3 }}>
          Optional. Message frequency varies. Message and data rates may apply. Reply STOP to stop, HELP for help.{" "}
          <a href="/privacy" style={{ color: "#c9a" }}>Privacy</a>
        </span>
        {failed && <span style={{ display: "block", color: "#ff8fab" }}>Couldn't save. Try again.</span>}
      </span>
    </label>
  );
}
