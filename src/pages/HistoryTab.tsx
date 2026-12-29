import { useEffect, useState } from "react";
import { collection, limit, onSnapshot, orderBy, query } from "firebase/firestore";
import { db } from "../firebase";

interface Person {
  id: string;
  displayName?: string;
  username?: string;
  joinedAt?: number;
}

interface Row {
  id: string;
  when: number;
  kind: "points" | "prize" | "join";
  who: string;
  what: string;
  points: number;
  by: string;
}

const LABELS: Record<string, string> = {
  door_scan: "🚪 Door scan",
  bar_scan: "🍹 Bar scan",
  birthday_bonus: "🎂 Birthday gift",
};

const FILTERS = [
  ["all", "All"],
  ["points", "Points"],
  ["prize", "Prizes"],
  ["join", "Joins"],
] as const;

const when = (ms: number) =>
  new Date(ms).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

// Spreadsheet apps run cells that start with these characters as formulas.
const cell = (value: string | number) => {
  const text = String(value);
  const safe = typeof value === "string" && /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return `"${safe.replace(/"/g, '""')}"`;
};

export default function HistoryTab({ clubId, members }: { clubId: string; members: Person[] }) {
  const [entries, setEntries] = useState<Array<Record<string, any>> | null>(null);
  const [failed, setFailed] = useState(false);
  const [filter, setFilter] = useState<(typeof FILTERS)[number][0]>("all");
  const [search, setSearch] = useState("");

  useEffect(
    () =>
      onSnapshot(
        query(collection(db, "clubs", clubId, "activity"), orderBy("createdAt", "desc"), limit(500)),
        (snap) => setEntries(snap.docs.map((d) => ({ id: d.id, ...d.data({ serverTimestamps: "estimate" }) }))),
        (e) => {
          console.error(e);
          setFailed(true);
        }
      ),
    [clubId]
  );

  const names = new Map(members.map((m) => [m.id, m.displayName || m.username || "Member"]));

  const rows: Row[] = [
    ...(entries ?? []).map((e): Row => {
      const prize = e.type === "redemption";
      return {
        id: e.id,
        when: e.createdAt?.toMillis?.() ?? 0,
        kind: prize ? "prize" : "points",
        who: names.get(e.memberId) ?? e.memberName ?? "Member",
        // Prize entries read "🎁 Name at Club · -150 pts"; keep the prize name.
        what: prize ? String(e.reward ? `🎁 ${e.reward}` : e.description ?? "🎁 Prize").split(" at ")[0] : LABELS[e.type] ?? "✨ Points",
        points: Number(e.points ?? 0),
        by: e.by ?? "",
      };
    }),
    ...members
      .filter((m) => m.joinedAt)
      .map((m): Row => ({ id: `join-${m.id}`, when: Number(m.joinedAt), kind: "join", who: names.get(m.id)!, what: "👋 Joined the club", points: 0, by: "" })),
  ].sort((a, b) => b.when - a.when);

  const term = search.trim().toLowerCase();
  const shown = rows.filter(
    (r) => (filter === "all" || r.kind === filter) && (!term || `${r.who} ${r.by}`.toLowerCase().includes(term))
  );

  function download() {
    const lines = [
      ["Time", "Member", "What happened", "Points", "Staff"],
      ...shown.map((r) => [new Date(r.when).toLocaleString("en-US"), r.who, r.what.replace(/^\S+\s/, ""), r.points, r.by]),
    ];
    const url = URL.createObjectURL(new Blob(["\uFEFF" + lines.map((l) => l.map(cell).join(",")).join("\n")], { type: "text/csv" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "noctu-history.csv";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <div style={{ paddingTop: 20 }}>
      <div style={{ color: "#fff", fontSize: 22, fontWeight: 800, marginBottom: 4 }}>History</div>
      <div style={{ color: "#888", fontSize: 13, marginBottom: 14 }}>Every point, prize and new member, newest first.</div>

      <div style={{ display: "flex", gap: 6, marginBottom: 10 }}>
        {FILTERS.map(([key, label]) => (
          <button
            key={key}
            onClick={() => setFilter(key)}
            aria-pressed={filter === key}
            style={{ flex: 1, padding: "9px 4px", borderRadius: 10, border: "1px solid #3a0055", background: filter === key ? "#BF00FF" : "transparent", color: "#fff", fontSize: 13, fontWeight: 700, cursor: "pointer" }}
          >
            {label}
          </button>
        ))}
      </div>

      <input
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Search member or staff name"
        style={{ width: "100%", background: "#1a002a", border: "1px solid #3a0055", borderRadius: 10, padding: "11px 14px", color: "#fff", fontSize: 14, boxSizing: "border-box", outline: "none", marginBottom: 12 }}
      />

      {failed && <div style={{ color: "#ff8fab", fontSize: 13, marginBottom: 10 }}>Couldn't load history. Please refresh.</div>}

      <div style={{ background: "#110018", border: "1px solid #2a0040", borderRadius: 14, padding: "4px 14px" }}>
        {shown.length === 0 && (
          <div style={{ color: "#777", fontSize: 13, textAlign: "center", padding: "20px 0" }}>
            {entries === null && !failed ? "Loading…" : "Nothing here yet."}
          </div>
        )}
        {shown.map((r) => (
          <div key={r.id} style={{ display: "flex", justifyContent: "space-between", gap: 10, padding: "12px 0", borderBottom: "1px solid #1a0030" }}>
            <div style={{ minWidth: 0 }}>
              <div style={{ color: "#fff", fontSize: 14, fontWeight: 700 }}>{r.who}</div>
              <div style={{ color: "#bbb", fontSize: 13, marginTop: 2 }}>{r.what}</div>
              <div style={{ color: "#777", fontSize: 12, marginTop: 2 }}>
                {when(r.when)}
                {r.by && ` · by ${r.by}`}
              </div>
            </div>
            {r.points !== 0 && (
              <div style={{ color: r.points > 0 ? "#00e676" : "#ff6b9d", fontSize: 14, fontWeight: 800, flexShrink: 0 }}>
                {r.points > 0 ? `+${r.points}` : r.points}
              </div>
            )}
          </div>
        ))}
      </div>

      {shown.length > 0 && (
        <button
          onClick={download}
          style={{ width: "100%", marginTop: 12, padding: 13, background: "transparent", border: "1px solid #3a0055", borderRadius: 12, color: "#ddd", fontSize: 14, cursor: "pointer" }}
        >
          ⬇️ Download as spreadsheet
        </button>
      )}
    </div>
  );
}
