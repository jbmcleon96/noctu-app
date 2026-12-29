import { useCallback, useEffect, useState } from "react";
import { auth } from "../firebase";
import { celebrate } from "../lib/celebrate";

interface Person {
  id: string;
  name: string;
}

async function callTexts(body?: object) {
  const res = await fetch("/api/send-text", {
    method: body ? "POST" : "GET",
    headers: { Authorization: `Bearer ${await auth.currentUser!.getIdToken()}`, "Content-Type": "application/json" },
    body: body && JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Something went wrong.");
  return data;
}

const card = { background: "#110018", border: "1px solid #2a0040", borderRadius: 14, padding: 16, marginBottom: 12 };

export default function MessagingTab() {
  const [status, setStatus] = useState<"loading" | "ready" | "not-approved" | "not-set-up" | "error">("loading");
  const [people, setPeople] = useState<Person[]>([]);
  const [everyone, setEveryone] = useState(true);
  const [picked, setPicked] = useState<string[]>([]);
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [note, setNote] = useState("");

  const load = useCallback(() => {
    callTexts()
      .then((data) => {
        setPeople(data.people ?? []);
        setStatus(data.status);
      })
      .catch(() => setStatus("error"));
  }, []);
  useEffect(load, [load]);

  const ids = everyone ? people.map((p) => p.id) : picked.filter((id) => people.some((p) => p.id === id));

  async function send() {
    const hour = new Date().getHours();
    const late = hour < 8 || hour >= 20 ? "It is early or late for a text. " : "";
    if (!window.confirm(`${late}Send this to ${ids.length} ${ids.length === 1 ? "guest" : "guests"}?`)) return;
    setSending(true);
    setNote("");
    try {
      const { sent, failed } = await callTexts({ message, memberIds: ids });
      if (sent) {
        setMessage("");
        celebrate("Sent 📣", `${sent} ${sent === 1 ? "text is" : "texts are"} on the way`, "small");
      }
      setNote(failed ? `${sent} sent, ${failed} did not go. Check your Twilio logs.` : `✅ ${sent} sent`);
    } catch (e) {
      setNote((e as Error).message);
    } finally {
      setSending(false);
    }
  }

  const closed = {
    loading: ["⏳", "Loading…", ""],
    "not-approved": ["📣", "Texting is for founding clubs", "It comes with the first three clubs' free-for-life spots."],
    "not-set-up": ["🛠️", "Almost ready", "Texting is still being set up for your club."],
    error: ["⚠️", "Couldn't load texting", "Please refresh and try again."],
  };

  return (
    <div style={{ paddingTop: 20 }}>
      <div style={{ color: "#fff", fontSize: 22, fontWeight: 800, marginBottom: 16 }}>Messages</div>

      {status !== "ready" ? (
        <div style={{ ...card, padding: 24, textAlign: "center" }}>
          <div style={{ fontSize: 32, marginBottom: 10 }}>{closed[status][0]}</div>
          <div style={{ color: "#fff", fontSize: 15, fontWeight: 700, marginBottom: 6 }}>{closed[status][1]}</div>
          <div style={{ color: "#888", fontSize: 13 }}>{closed[status][2]}</div>
        </div>
      ) : (
        <>
          <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
            {[true, false].map((all) => (
              <button
                key={String(all)}
                onClick={() => setEveryone(all)}
                aria-pressed={everyone === all}
                style={{ flex: 1, padding: 12, borderRadius: 10, border: "1px solid #3a0055", background: everyone === all ? "#BF00FF" : "transparent", color: "#fff", fontWeight: 700, cursor: "pointer" }}
              >
                {all ? `Everyone (${people.length})` : "Pick people"}
              </button>
            ))}
          </div>

          {people.length === 0 && (
            <div style={{ ...card, color: "#999", fontSize: 13 }}>
              No guests have said yes to texts yet. They tick “Text me” on your club page or in their Settings.
            </div>
          )}

          {!everyone && people.length > 0 && (
            <div style={{ ...card, maxHeight: 220, overflowY: "auto" }}>
              {people.map((p) => (
                <label key={p.id} style={{ display: "flex", gap: 10, alignItems: "center", color: "#fff", fontSize: 14, padding: "8px 0" }}>
                  <input
                    type="checkbox"
                    checked={picked.includes(p.id)}
                    onChange={(e) => setPicked((old) => (e.target.checked ? [...old, p.id] : old.filter((id) => id !== p.id)))}
                  />
                  {p.name}
                </label>
              ))}
            </div>
          )}

          <textarea
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            maxLength={300}
            rows={4}
            placeholder="Ladies free till 11 tonight. Show your QR at the door."
            style={{ width: "100%", background: "#1a002a", border: "1px solid #3a0055", borderRadius: 10, padding: 12, color: "#fff", fontSize: 14, fontFamily: "inherit", boxSizing: "border-box", resize: "none" }}
          />
          <div style={{ color: "#777", fontSize: 12, margin: "4px 0 12px" }}>
            {message.length}/300. Your club name and “Reply STOP to opt out” are added for you.
          </div>

          <button
            onClick={send}
            disabled={sending || !message.trim() || ids.length === 0}
            style={{ width: "100%", padding: 14, border: "none", borderRadius: 12, background: "linear-gradient(135deg, #BF00FF, #ff6b9d)", color: "#fff", fontSize: 15, fontWeight: 700, cursor: "pointer", opacity: sending || !message.trim() || ids.length === 0 ? 0.45 : 1 }}
          >
            {sending ? "Sending…" : `📣 Send to ${ids.length}`}
          </button>
          {note && <div role="status" style={{ color: "#ddd", fontSize: 13, marginTop: 10, textAlign: "center" }}>{note}</div>}
        </>
      )}
    </div>
  );
}
