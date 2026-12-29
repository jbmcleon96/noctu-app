import PayoutsCard from "../components/PayoutsCard";
import { withUsernames } from "../lib/usernames";
import { claimFoundingSpot } from "../lib/founding";
import Tour from "../components/Tour";
import HistoryTab from "./HistoryTab";
import ClubQr from "../components/ClubQr";
import MessagingTab from "./MessagingTab";
import { OWNER_TOUR } from "../lib/tours";
import { celebrate } from "../lib/celebrate";
import React, { useState, useEffect, useRef } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { useAuth } from "../providers/AuthProvider";
import { db } from "../firebase";

import {
  doc,
  getDoc,
  collection,
  getDocs,
  onSnapshot,
  addDoc,
  serverTimestamp,
  query,
  orderBy,
  setDoc,
  deleteDoc,
  runTransaction,
} from "firebase/firestore";
import { Html5QrcodeScanner } from "html5-qrcode";
import { DEFAULT_THRESHOLDS, isBirthdayToday, parseBirthday, tierFor } from "../lib/loyalty";

interface ClubProfile {
  clubName: string;
  address: string;
  city: string;
  state: string;
  coverURL: string;
  logoURL: string;
  instagram: string;
  tiktok: string;
  twitter: string;
  website: string;
  autoMessageEnabled: boolean;
  showBirthdays: boolean;
  subscription: string;
  perks?: {
    starter?: string;
    vip?: string;
    elite?: string;
  };
  primaryColor?: string;
  bio?: string;
  coverPrice?: number | null;
}

interface Member {
  id: string;
  displayName: string;
  username: string;
  photoURL: string;
  points: number;
  tier: string;
  subscription: string;
  birthday: string;
  phone?: string;
  joinedAt: number;
  lifetimePoints?: number;
  lastBirthdayGiftYear?: number;
}

interface Event {
  id: string;
  title: string;
  description: string;
  date: number;
  coverURL: string;
}

interface PointSettings {
  doorScan: number;
  barScan: number;
  referral: number;
  profilePic: number;
  welcomeBonus: number;
  tierThresholds: {
    silver: number;
    gold: number;
    obsidian: number;
  };
  tierMultipliers: {
    free: number;
    vip: number;
    elite: number;
  };
}



interface Reward {
  id: string;
  emoji: string;
  name: string;
  pts: number;
  redeemed: number;
  status: string;
  desc: string;
}

const TIER_COLORS: Record<string, string> = {
  Access: "#888",
  Silver: "#C0C0C0",
  Gold: "#FFD700",
  Obsidian: "#BF00FF",
};

const SUB_COLORS: Record<string, string> = {
  free: "#888",
  starter: "#ff6b6b",
  vip: "#BF00FF",
  elite: "#FFD700",
};

const NAV_TABS = ["Overview", "Members", "Scanner", "Messaging", "Rewards", "History", "Settings"];
const NAV_ICONS = ["📊", "👥", "📷", "💬", "🎁", "🕒", "⚙️"];

export default function OwnerDashboard() {
  const { user, loading: authLoading, logout } = useAuth();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState(() => (new URLSearchParams(window.location.search).has("payouts") ? 6 : 0));
  const [tourReplay, setTourReplay] = useState(0);
  const [club, setClub] = useState<ClubProfile | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [events, setEvents] = useState<Event[]>([]);
  const [pointSettings, setPointSettings] = useState<PointSettings | null>(null);
  const [rewards, setRewards] = useState<Reward[]>([]);
  const [clubStatus, setClubStatus] = useState<"loading" | "found" | "missing" | "error">("loading");


  const clubId = user?.uid ?? "";
  useEffect(() => {
    if (!user) return;

    async function load() {
      try {
        const clubSnap = await getDoc(doc(db, "clubs", clubId));
        if (!clubSnap.exists()) {
          setClubStatus("missing");
          return;
        }
        setClub(clubSnap.data() as ClubProfile);
        setClubStatus("found");

        const eventsSnap = await getDocs(
          query(collection(db, "clubs", clubId, "events"), orderBy("date", "asc"))
        );
        setEvents(eventsSnap.docs.map((d) => ({ id: d.id, ...d.data() } as Event)));

      

      

        const psSnap = await getDoc(doc(db, "clubs", clubId, "settings", "points"));
        if (psSnap.exists()) setPointSettings(psSnap.data() as PointSettings);

        const rewardsSnap = await getDocs(collection(db, "clubs", clubId, "rewards"));
        setRewards(rewardsSnap.docs.map((d) => ({ id: d.id, ...d.data() } as Reward)));

      } catch (e) {
        console.error(e);
        setClubStatus((s) => (s === "loading" ? "error" : s));
      }
    }

    load();
  }, [user, clubId]);

  // Keep the member list and totals current as guests join and earn points.
  useEffect(() => {
    if (!user) return;
    let latest = 0;
    const stop = onSnapshot(
      collection(db, "clubs", clubId, "members"),
      (snap) => {
        const version = ++latest;
        const list = snap.docs.map((d) => ({ id: d.id, ...d.data() } as Member));
        setMembers(list);
        withUsernames(list).then((named) => {
          if (version === latest) setMembers(named);
        });
      },
      (e) => console.error(e)
    );
    return () => {
      latest = -1;
      stop();
    };
  }, [user, clubId]);

  useEffect(() => {
    if (!club || sessionStorage.getItem("noctu:welcome") !== "owner") return;
    sessionStorage.removeItem("noctu:welcome");
    celebrate(`${club.clubName || "Your club"} is live 🎉`, "Add your first reward and event next");
  }, [club]);

  

  if (!authLoading && !user) return <Navigate to="/owner-signin" replace />;
  if (clubStatus === "missing") return <Navigate to="/owner-onboarding" replace />;

  if (!club) {
    return (
      <div style={{ minHeight: "100vh", background: "#0a0010", display: "flex", alignItems: "center", justifyContent: "center", color: "#fff" }}>
        {clubStatus === "error" ? "Couldn't load your club. Please refresh." : "Loading your club…"}
      </div>
    );
  }

  const topMembers = [...members].sort((a, b) => b.points - a.points).slice(0, 5);

  const birthdayMembers = members.filter((m) => isBirthdayToday(m.birthday));

  const upcomingEvents = events.filter((e) => e.date >= Date.now());

  const totalPoints = members.reduce((sum, m) => sum + (m.points ?? 0), 0);

  function updateMember(id: string, patch: Partial<Member>) {
    setMembers((prev) =>
      prev.some((m) => m.id === id)
        ? prev.map((m) => (m.id === id ? { ...m, ...patch } : m))
        : [...prev, { id, ...patch } as Member]
    );
  }

  return (
    <div
      style={{
        minHeight: "100vh",
        maxWidth: 520,
        margin: "0 auto",
        background: "#0a0010",
        fontFamily: "'Inter', sans-serif",
        paddingBottom: 90,
      }}
    >
      <div
        style={{
          padding: "14px 20px",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          borderBottom: "1px solid #1a0030",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <img src="/assets/noctu-logo-transparent.png" alt="NOCTU" style={{ height: 56, width: "auto" }} />
        </div>

                <button
  onClick={async () => {
    try {
      await logout();
      navigate("/owner-signin");
    } catch (error) {
      console.error("SIGN OUT ERROR:", error);
    }
  }}
  style={{
    padding: "8px 14px",
    background: "transparent",
    border: "1px solid #3a0055",
    borderRadius: 10,
    color: "#888",
    fontSize: 13,
    cursor: "pointer",
  }}
>
  Sign Out
</button>
      </div>

      <Tour storageKey={`noctu:tour:${clubId}`} steps={OWNER_TOUR} ready={activeTab === 0} replay={tourReplay} />

      <div style={{ padding: "0 16px" }}>
        {activeTab === 0 && <OverviewTab clubId={clubId} club={club} members={members} topMembers={topMembers} birthdayMembers={birthdayMembers} upcomingEvents={upcomingEvents} onEventsChange={setEvents} totalPoints={totalPoints} pointSettings={pointSettings} onMemberUpdate={updateMember} />}
        {activeTab === 1 && <MembersTab members={members} showBirthdays={club.showBirthdays} />}
        {activeTab === 2 && <ScannerTab
          clubId={clubId}
          clubName={club.clubName}
          pointSettings={pointSettings}
          onMemberUpdate={updateMember}
          rewards={rewards}
          onRedeemed={(id) => setRewards((prev) => prev.map((r) => (r.id === id ? { ...r, redeemed: (r.redeemed ?? 0) + 1 } : r)))}
        />}
        {activeTab === 3 && <MessagingTab />}
        {activeTab === 4 && (
          <RewardsTab
            clubId={clubId}
            rewards={rewards}
            onRewardAdded={(r) => setRewards((prev) => [...prev, r])}
            onRewardRemoved={(id) => setRewards((prev) => prev.filter((r) => r.id !== id))}
          />
        )}
        {activeTab === 5 && <HistoryTab clubId={clubId} members={members} />}
        {activeTab === 6 && (
          <>
          <button
            onClick={() => {
              setActiveTab(0);
              setTourReplay((n) => n + 1);
            }}
            style={{ width: "100%", marginTop: 20, padding: 14, background: "#BF00FF22", border: "1px solid #BF00FF", borderRadius: 12, color: "#fff", fontSize: 15, fontWeight: 700, cursor: "pointer" }}
          >
            🎮 Show me around
          </button>
          <button
            onClick={() => navigate("/how-it-works?for=owner")}
            style={{ width: "100%", marginTop: 8, padding: 14, background: "transparent", border: "1px solid #3a0055", borderRadius: 12, color: "#ddd", fontSize: 15, cursor: "pointer" }}
          >
            How it works
          </button>
          <SettingsTab
            clubId={clubId}
            pointSettings={pointSettings}
            club={club}
            onSaved={(nextClub, nextSettings) => {
              setClub(nextClub);
              setPointSettings(nextSettings);
            }}
          />
          </>
        )}
      </div>

      <div
        style={{
          position: "fixed",
          bottom: 0,
          left: "50%",
          transform: "translateX(-50%)",
          width: "100%",
          maxWidth: 520,
          background: "#0d0018",
          borderTop: "1px solid #1a0030",
          display: "flex",
          justifyContent: "space-around",
          padding: "10px 0 16px",
          zIndex: 100,
        }}
      >
        {NAV_TABS.map((tab, i) => (
          <button
            key={tab}
            data-tour={`nav-${tab.toLowerCase()}`}
            onClick={() => setActiveTab(i)}
            style={{
              background: "transparent",
              border: "none",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: 2,
              cursor: "pointer",
              padding: "2px 6px",
            }}
          >
            <span style={{ fontSize: 18 }}>{NAV_ICONS[i]}</span>
            <span
              style={{
                fontSize: 9,
                color: activeTab === i ? "#BF00FF" : "#555",
                fontWeight: activeTab === i ? 700 : 400,
              }}
            >
              {tab}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

function OverviewTab({
  clubId,
  club,
  members,
  topMembers,
  birthdayMembers,
  upcomingEvents,
  onEventsChange,
  totalPoints,
  pointSettings,
  onMemberUpdate,
}: {
  clubId: string;
  club: ClubProfile;
  members: Member[];
  topMembers: Member[];
  birthdayMembers: Member[];
  upcomingEvents: Event[];
  onEventsChange: React.Dispatch<React.SetStateAction<Event[]>>;
  totalPoints: number;
  pointSettings: PointSettings | null;
  onMemberUpdate: (id: string, patch: Partial<Member>) => void;
}) {
  const [founding, setFounding] = useState(false);
  useEffect(() => {
    claimFoundingSpot(clubId).then(setFounding).catch((e) => console.error(e));
  }, [clubId]);

  const [sendingGiftId, setSendingGiftId] = useState<string | null>(null);
  const [giftError, setGiftError] = useState("");
  const thisYear = new Date().getFullYear();

  async function sendBirthdayGift(m: Member) {
    setGiftError("");
    setSendingGiftId(m.id);
    try {
      const memberRef = doc(db, "clubs", clubId, "members", m.id);
      const result = await runTransaction(db, async (tx) => {
        const data = (await tx.get(memberRef)).data() ?? {};
        if (data.lastBirthdayGiftYear === thisYear) return null;
        const points = Number(data.points ?? 0) + 200;
        const lifetimePoints = Number(data.lifetimePoints ?? data.points ?? 0) + 200;
        const patch = {
          points,
          lifetimePoints,
          tier: tierFor(lifetimePoints, pointSettings?.tierThresholds ?? DEFAULT_THRESHOLDS),
          lastBirthdayGiftYear: thisYear,
        };
        tx.update(memberRef, patch);
        const entry = {
          type: "birthday_bonus",
          points: 200,
          description: `🎂 Birthday gift from ${club.clubName} · +200 pts`,
          clubId,
          createdAt: serverTimestamp(),
        };
        tx.set(doc(collection(db, "users", m.id, "activity")), entry);
        tx.set(doc(collection(db, "clubs", clubId, "activity")), { ...entry, memberId: m.id, memberName: m.displayName ?? "" });
        return patch;
      });

      if (!result) {
        onMemberUpdate(m.id, { lastBirthdayGiftYear: thisYear });
        return;
      }
      onMemberUpdate(m.id, result);

    } catch (e) {
      console.error(e);
      setGiftError("Could not add the birthday gift.");
    } finally {
      setSendingGiftId(null);
    }
  }

  return (
    <div style={{ paddingTop: 20 }}>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-start",
          marginBottom: 20,
        }}
      >
        <div>
          <div style={{ color: "#fff", fontSize: 24, fontWeight: 800 }}>{club.clubName}</div>
          <div style={{ color: "#888", fontSize: 13 }}>
            {[[club.city, club.state].filter(Boolean).join(", "), founding && "Founding club · free for life"].filter(Boolean).join(" · ")}
          </div>
          <button
            data-tour="club-link"
            onClick={async () => {
              const link = `${window.location.origin}/clubs/${clubId}`;
              try {
                await navigator.clipboard.writeText(link);
                celebrate("Club link copied", "Send it to your guests", "small");
              } catch {
                window.prompt("Copy your club link:", link);
              }
            }}
            style={{ marginTop: 10, padding: "8px 14px", background: "#BF00FF22", border: "1px solid #BF00FF", borderRadius: 10, color: "#fff", fontSize: 13, fontWeight: 700, cursor: "pointer" }}
          >
            Copy club link
          </button>
          <div>
            <ClubQr clubName={club.clubName || "Our club"} link={`${window.location.origin}/clubs/${clubId}`} />
          </div>
        </div>

        <div
          style={{
            background: "#003300",
            border: "1px solid #00ff88",
            borderRadius: 20,
            padding: "4px 12px",
            display: "flex",
            alignItems: "center",
            gap: 6,
          }}
        >
          <div style={{ width: 8, height: 8, borderRadius: "50%", background: "#00ff88" }} />
          <span style={{ color: "#00ff88", fontSize: 12, fontWeight: 600 }}>Active</span>
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginBottom: 12 }}>
        <StatCard
          label="TOTAL MEMBERS"
          value={members.length.toString()}
          sub="joined your club"
          subColor="#00ff88"
          icon="👥"
        />
        <StatCard
          label="MEMBER POINTS"
          value={totalPoints.toLocaleString()}
          sub="current balances"
          subColor="#00ff88"
          icon="✨"
        />
      </div>

      <div style={{ color: "#888", fontSize: 12, textAlign: "center", marginBottom: 16 }}>
        Set up paid memberships in Settings, under Get paid.
      </div>

      <div style={{ marginBottom: 16 }}>
        <div style={{ background: "#110018", border: "1px solid #2a0040", borderRadius: 14, padding: 16 }}>
          <div style={{ color: "#fff", fontSize: 14, fontWeight: 700, marginBottom: 14 }}>Top 5 members</div>
          {topMembers.length === 0 && <div style={{ color: "#555", fontSize: 12 }}>No members yet</div>}
          {topMembers.map((m, i) => (
            <div key={m.id} style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
              <div
                style={{
                  width: 22,
                  height: 22,
                  borderRadius: "50%",
                  background: i === 0 ? "#FFD700" : i === 1 ? "#C0C0C0" : i === 2 ? "#CD7F32" : "#333",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  color: i < 3 ? "#000" : "#888",
                  fontSize: 11,
                  fontWeight: 800,
                  flexShrink: 0,
                }}
              >
                {i + 1}
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div
                  style={{
                    color: "#fff",
                    fontSize: 12,
                    fontWeight: 600,
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                  }}
                >
                  {m.displayName || m.username}
                </div>
              </div>
              <div style={{ color: "#FFD700", fontSize: 11, fontWeight: 700, flexShrink: 0 }}>
                {(m.points ?? 0).toLocaleString()}
              </div>
            </div>
          ))}
        </div>
      </div>

      {birthdayMembers.length > 0 && (
        <div
          style={{
            background: "#110018",
            border: "1px solid #ff3366",
            borderRadius: 14,
            padding: 16,
            marginBottom: 16,
          }}
        >
          <div
            style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <span style={{ fontSize: 20 }}>🎂</span>
              <div>
                <div style={{ color: "#fff", fontSize: 14, fontWeight: 700 }}>Birthdays Today</div>
                <div style={{ color: "#888", fontSize: 12 }}>
                  Add a 200 point birthday gift
                </div>
              </div>
            </div>
          </div>

          {birthdayMembers.map((m) => (
            <div
              key={m.id}
              style={{
                background: "#1a0020",
                borderRadius: 10,
                padding: "12px 14px",
                marginBottom: 8,
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <div
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: "50%",
                    background: `linear-gradient(135deg, ${SUB_COLORS[m.subscription] || "#888"}, #BF00FF)`,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    color: "#fff",
                    fontSize: 13,
                    fontWeight: 700,
                  }}
                >
                  {(m.displayName || m.username || "?")[0].toUpperCase()}
                </div>
                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <span style={{ color: "#fff", fontSize: 13, fontWeight: 600 }}>
                      {m.displayName || m.username}
                    </span>
                    <span>🎂</span>
                    <span
                      style={{
                        background: "#ff336633",
                        border: "1px solid #ff3366",
                        borderRadius: 20,
                        padding: "1px 8px",
                        color: "#ff6688",
                        fontSize: 10,
                        fontWeight: 700,
                      }}
                    >
                      Today
                    </span>
                  </div>
                  <div style={{ color: "#888", fontSize: 11 }}>
                    {m.subscription} · {(m.points ?? 0).toLocaleString()} pts
                    {m.lastBirthdayGiftYear === thisYear ? " · gift given 🎂" : ""}
                  </div>
                </div>
              </div>

              <button
                disabled={sendingGiftId === m.id || m.lastBirthdayGiftYear === thisYear}
                onClick={() => sendBirthdayGift(m)}
                style={{
                  background: sendingGiftId === m.id ? "#222" : "transparent",
                  border: "1px solid #3a0055",
                  borderRadius: 8,
                  padding: "6px 10px",
                  color: m.lastBirthdayGiftYear === thisYear ? "#00ff88" : "#aaa",
                  fontSize: 11,
                  cursor: sendingGiftId === m.id ? "default" : "pointer",
                }}
              >
                {sendingGiftId === m.id ? "Adding..." : m.lastBirthdayGiftYear === thisYear ? "Given ✓" : "Give 200 pts"}
              </button>
            </div>
          ))}
          {giftError && (
            <div style={{ color: "#ff6688", fontSize: 11, marginTop: 6 }}>{giftError}</div>
          )}
        </div>
      )}

      <EventsCard clubId={clubId} events={upcomingEvents} onChange={onEventsChange} />
    </div>
  );
}

function EventsCard({
  clubId,
  events,
  onChange,
}: {
  clubId: string;
  events: Event[];
  onChange: React.Dispatch<React.SetStateAction<Event[]>>;
}) {
  const [title, setTitle] = useState("");
  const [when, setWhen] = useState("");
  const [description, setDescription] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const inputStyle: React.CSSProperties = { width: "100%", background: "#1a002a", border: "1px solid #3a0055", borderRadius: 8, padding: "9px 12px", color: "#fff", fontSize: 13, boxSizing: "border-box", outline: "none", marginBottom: 10, colorScheme: "dark" };

  async function addEvent() {
    const date = new Date(when).getTime();
    if (!title.trim() || !date || date < Date.now()) {
      setError("Add a name and a future date and time.");
      return;
    }
    setError("");
    setSaving(true);
    try {
      const data = { title: title.trim(), description: description.trim(), date, coverURL: "" };
      const created = await addDoc(collection(db, "clubs", clubId, "events"), data);
      onChange((prev) => [...prev, { id: created.id, ...data }].sort((a, b) => a.date - b.date));
      setTitle("");
      setWhen("");
      setDescription("");
    } catch (e) {
      console.error(e);
      setError("Could not save the event.");
    } finally {
      setSaving(false);
    }
  }

  async function removeEvent(ev: Event) {
    if (!window.confirm(`Remove "${ev.title}"?`)) return;
    try {
      await deleteDoc(doc(db, "clubs", clubId, "events", ev.id));
      onChange((prev) => prev.filter((e) => e.id !== ev.id));
    } catch (e) {
      console.error(e);
      setError("Could not remove the event.");
    }
  }

  return (
    <div data-tour="events" style={{ background: "#110018", border: "1px solid #2a0040", borderRadius: 14, padding: 16, marginBottom: 16 }}>
      <div style={{ color: "#fff", fontSize: 14, fontWeight: 700, marginBottom: 12 }}>Upcoming Events</div>
      {events.map((ev) => (
        <div key={ev.id} style={{ display: "flex", gap: 12, alignItems: "center", marginBottom: 10 }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ color: "#fff", fontSize: 13, fontWeight: 600 }}>{ev.title}</div>
            <div style={{ color: "#888", fontSize: 11 }}>
              {new Date(ev.date).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}
              {ev.description ? ` · ${ev.description}` : ""}
            </div>
          </div>
          <button onClick={() => removeEvent(ev)} style={{ background: "transparent", border: "1px solid #3a0055", borderRadius: 6, padding: "4px 8px", color: "#888", fontSize: 11, cursor: "pointer" }}>
            Remove
          </button>
        </div>
      ))}
      <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Event name" style={inputStyle} />
      <input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} style={inputStyle} />
      <input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Short description (optional)" style={inputStyle} />
      {error && <div style={{ color: "#ff6688", fontSize: 11, marginBottom: 8 }}>{error}</div>}
      <button onClick={addEvent} disabled={saving} style={{ width: "100%", padding: 11, background: "linear-gradient(135deg, #BF00FF, #ff6b9d)", border: "none", borderRadius: 10, color: "#fff", fontSize: 13, fontWeight: 700, cursor: "pointer" }}>
        {saving ? "Saving..." : "Add event"}
      </button>
    </div>
  );
}

function MembersTab({ members, showBirthdays }: { members: Member[]; showBirthdays: boolean }) {
  const [search, setSearch] = useState("");
  const [filterTier, setFilterTier] = useState("All");

  const filtered = members.filter((m) => {
    const ms =
      !search || `${m.displayName || ""}${m.username || ""}`.toLowerCase().includes(search.toLowerCase());
    const mt = filterTier === "All" || m.tier === filterTier;
    return ms && mt;
  });

  return (
    <div style={{ paddingTop: 20 }}>
      <div style={{ color: "#fff", fontSize: 22, fontWeight: 800, marginBottom: 14 }}>
        Members <span style={{ color: "#BF00FF", fontSize: 14 }}>({members.length})</span>
      </div>

      <input
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Search members..."
        style={{
          width: "100%",
          background: "#1a002a",
          border: "1px solid #3a0055",
          borderRadius: 10,
          padding: "10px 14px",
          color: "#fff",
          fontSize: 14,
          boxSizing: "border-box",
          outline: "none",
          marginBottom: 12,
        }}
      />

      <div style={{ display: "flex", gap: 8, marginBottom: 16, overflowX: "auto", paddingBottom: 4 }}>
        {["All", "Access", "Silver", "Gold", "Obsidian"].map((t) => (
          <button
            key={t}
            onClick={() => setFilterTier(t)}
            style={{
              background: filterTier === t ? "#BF00FF" : "#1a002a",
              border: `1px solid ${filterTier === t ? "#BF00FF" : "#3a0055"}`,
              borderRadius: 20,
              padding: "6px 14px",
              color: filterTier === t ? "#fff" : TIER_COLORS[t] || "#aaa",
              fontSize: 12,
              fontWeight: 600,
              cursor: "pointer",
              whiteSpace: "nowrap",
              flexShrink: 0,
            }}
          >
            {t}
          </button>
        ))}
      </div>

      {filtered.length === 0 && <div style={{ textAlign: "center", color: "#555", padding: "40px 0" }}>No members found</div>}

      {filtered.map((m) => {
        const isBday = showBirthdays && isBirthdayToday(m.birthday);

        return (
          <div
            key={m.id}
            style={{
              background: "#110018",
              border: "1px solid #2a0040",
              borderRadius: 12,
              padding: "12px 14px",
              marginBottom: 10,
              display: "flex",
              alignItems: "center",
              gap: 12,
            }}
          >
            <div
              style={{
                width: 42,
                height: 42,
                borderRadius: "50%",
                background: `linear-gradient(135deg, ${SUB_COLORS[m.subscription] || "#888"}, #BF00FF)`,
                overflow: "hidden",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "#fff",
                fontSize: 14,
                fontWeight: 700,
                flexShrink: 0,
              }}
            >
              {m.photoURL ? (
                <img src={m.photoURL} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
              ) : (
                (m.displayName || m.username || "?")[0].toUpperCase()
              )}
            </div>

            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <span style={{ color: "#fff", fontSize: 14, fontWeight: 600 }}>{m.displayName || m.username}</span>
                {isBday && <span>🎂</span>}
              </div>
              {m.username && <div style={{ color: "#666", fontSize: 12 }}>@{m.username}</div>}
              {showBirthdays && m.birthday && (
                <div style={{ color: "#555", fontSize: 11 }}>🗓 {parseBirthday(m.birthday)?.toLocaleDateString()}</div>
              )}
            </div>

            <div style={{ textAlign: "right", flexShrink: 0 }}>
              <div style={{ color: TIER_COLORS[m.tier] || "#888", fontSize: 12, fontWeight: 700 }}>{m.tier}</div>
              <div style={{ color: "#BF00FF", fontSize: 13, fontWeight: 700 }}>
                {(m.points ?? 0).toLocaleString()} pts
              </div>
              <div style={{ color: SUB_COLORS[m.subscription] || "#888", fontSize: 11, fontWeight: 600 }}>
                {m.subscription?.toUpperCase()}
              </div>
            </div>
          </div>
        );
      })}

    </div>
  );
}

function ScannerTab({
  clubId,
  clubName,
  pointSettings,
  onMemberUpdate,
  rewards,
  onRedeemed,
}: {
  clubId: string;
  clubName: string;
  pointSettings: PointSettings | null;
  onMemberUpdate: (id: string, patch: Partial<Member>) => void;
  rewards: Reward[];
  onRedeemed: (rewardId: string) => void;
}) {
  const [mode, setMode] = useState<"door" | "bar" | "redeem">("door");
  const [redeemer, setRedeemer] = useState<{ id: string; name: string; points: number } | null>(null);
  const [redeemNote, setRedeemNote] = useState("");
  const [scanning, setScanning] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [scanResult, setScanResult] = useState<{
    success: boolean;
    name: string;
    pts: number;
    tier: string;
    msg: string;
  } | null>(null);
  const [search, setSearch] = useState("");
  // Staff share one login, so each person types their name for the history.
  const [staff, setStaff] = useState(() => localStorage.getItem(`noctu:staff:${clubId}`) ?? "");
  const staffRef = useRef(staff);
  staffRef.current = staff.trim();
  const scannerRef = useRef<Html5QrcodeScanner | null>(null);
  // The camera callback is created once, so it reads the current mode from a ref.
  const modeRef = useRef(mode);
  const busyRef = useRef(false);
  modeRef.current = mode;

  useEffect(() => {
    return () => {
      scannerRef.current?.clear().catch(() => {});
    };
  }, []);

  function stopScanner() {
    scannerRef.current?.clear().catch(() => {});
    scannerRef.current = null;
    setScanning(false);
  }

  async function openRedeem(memberId: string) {
    setProcessing(true);
    setRedeemNote("");
    try {
      const data = (await getDoc(doc(db, "clubs", clubId, "members", memberId))).data();
      if (!data) {
        setScanResult({ success: false, name: "", pts: 0, tier: "", msg: "This person has not joined your club yet." });
        return;
      }
      setRedeemer({ id: memberId, name: data.displayName || data.username || "Member", points: Number(data.points ?? 0) });
    } catch (e) {
      console.error(e);
      setScanResult({ success: false, name: "", pts: 0, tier: "", msg: "Could not load this member." });
    } finally {
      setProcessing(false);
    }
  }

  async function redeem(reward: Reward) {
    if (!redeemer || busyRef.current) return;
    if (!window.confirm(`Give ${redeemer.name} "${reward.name}" for ${reward.pts} points?`)) return;
    busyRef.current = true;
    setProcessing(true);
    setRedeemNote("");
    try {
      const memberRef = doc(db, "clubs", clubId, "members", redeemer.id);
      const rewardRef = doc(db, "clubs", clubId, "rewards", reward.id);
      const patch = await runTransaction(db, async (tx) => {
        const member = (await tx.get(memberRef)).data();
        const current = (await tx.get(rewardRef)).data();
        const balance = Number(member?.points ?? 0);
        const cost = Number(current?.pts ?? 0);
        if (!member || !current || cost <= 0 || balance < cost) return null;
        const next = { points: balance - cost, lifetimePoints: Number(member.lifetimePoints ?? balance) };
        tx.update(memberRef, next);
        tx.update(rewardRef, { redeemed: Number(current.redeemed ?? 0) + 1 });
        const entry = {
          type: "redemption",
          points: -cost,
          reward: String(current.name ?? reward.name),
          description: `🎁 ${current.name ?? reward.name} at ${clubName || "the club"} · -${cost} pts`,
          clubId,
          createdAt: serverTimestamp(),
        };
        tx.set(doc(collection(db, "users", redeemer.id, "activity")), entry);
        tx.set(doc(collection(db, "clubs", clubId, "activity")), {
          ...entry,
          memberId: redeemer.id,
          memberName: redeemer.name,
          by: staffRef.current,
        });
        return next;
      });

      if (!patch) {
        setRedeemNote("Not enough points, or this reward was removed.");
        return;
      }
      setRedeemer({ ...redeemer, points: patch.points });
      onMemberUpdate(redeemer.id, patch);
      onRedeemed(reward.id);
      setRedeemNote(`✅ ${reward.name} redeemed`);
      celebrate("Redeemed 🥂", `${reward.name} for ${redeemer.name}`, "small");

    } catch (e) {
      console.error(e);
      setRedeemNote("Something went wrong. Check the balance before trying again.");
    } finally {
      busyRef.current = false;
      setProcessing(false);
    }
  }

  function startScanner() {
    setScanResult(null);
    setRedeemer(null);
    setScanning(true);

    setTimeout(() => {
      const scanner = new Html5QrcodeScanner(
        "qr-reader-real",
        { fps: 10, qrbox: { width: 220, height: 220 } },
        false
      );

      scannerRef.current = scanner;

      scanner.render(
        async (text) => {
          stopScanner();
          await processScan(text);
        },
        () => {}
      );
    }, 100);
  }

  async function awardPointsToMember(memberId: string) {
    if (busyRef.current) return;
    busyRef.current = true;
    const mode = modeRef.current === "bar" ? "bar" : "door";
    setProcessing(true);

    try {
      const ps = pointSettings ?? {
        doorScan: 50,
        barScan: 25,
        referral: 150,
        profilePic: 200,
        welcomeBonus: 100,
        tierThresholds: { silver: 500, gold: 1500, obsidian: 5000 },
        tierMultipliers: { free: 1, vip: 2, elite: 3 },
      };

      const userRef = doc(db, "users", memberId);
      const clubMemberRef = doc(db, "clubs", clubId, "members", memberId);

      const userSnap = await getDoc(userRef);
      if (!userSnap.exists()) {
        setScanResult({
          success: false,
          name: "",
          pts: 0,
          tier: "",
          msg: "Member not found.",
        });
        return;
      }

      const member = userSnap.data() as any;
      const base = mode === "door" ? (ps.doorScan ?? 50) : (ps.barScan ?? 25);

      const multipliers: Record<string, number> = {
        free: ps.tierMultipliers?.free ?? 1,
        starter: 1.25,
        vip: ps.tierMultipliers?.vip ?? 2,
        elite: ps.tierMultipliers?.elite ?? 3,
      };

      // Points belong to this club only, so the balance lives on the club's member record.
      const thresholds = ps.tierThresholds ?? DEFAULT_THRESHOLDS;
      const saved = await runTransaction(db, async (tx) => {
        const existing = (await tx.get(clubMemberRef)).data();
        const subscription = String(existing?.subscription ?? "free");
        const pts = Math.round(base * (multipliers[subscription] ?? 1));
        const newPoints = Number(existing?.points ?? 0) + pts;
        const lifetimePoints = Number(existing?.lifetimePoints ?? existing?.points ?? 0) + pts;
        const record = {
          displayName: member.displayName ?? "",
          username: member.username ?? "",
          photoURL: member.photoURL ?? "",
          birthday: member.birthday ?? "",
          phone: member.phone ?? "",
          joinedAt: existing?.joinedAt ?? Date.now(),
          subscription,
          points: newPoints,
          lifetimePoints,
          tier: tierFor(lifetimePoints, thresholds),
        };
        tx.set(clubMemberRef, { ...record, lastScanType: mode, lastScanAt: serverTimestamp() }, { merge: true });
        const entry = {
          type: mode === "door" ? "door_scan" : "bar_scan",
          points: pts,
          description: `${mode === "door" ? "🚪 Door" : "🍹 Bar"} scan at ${clubName || "the club"} · +${pts} pts`,
          clubId,
          clubName: clubName || "",
          createdAt: serverTimestamp(),
        };
        tx.set(doc(collection(db, "users", memberId, "activity")), entry);
        tx.set(doc(collection(db, "clubs", clubId, "activity")), {
          ...entry,
          memberId,
          memberName: member.displayName || member.username || "Member",
          by: staffRef.current,
        });
        return { record, pts };
      });
      const { record, pts } = saved;
      onMemberUpdate(memberId, record);
      const newTier = record.tier;

      setScanResult({
        success: true,
        name: member.displayName || member.username || "Member",
        pts,
        tier: newTier,
        msg: `+${pts} pts awarded!`,
      });
      celebrate(`+${pts} points`, member.displayName || member.username || "Member", "small");
    } catch (e) {
      console.error(e);
      setScanResult({
        success: false,
        name: "",
        pts: 0,
        tier: "",
        msg: "Something went wrong.",
      });
    } finally {
      busyRef.current = false;
      setProcessing(false);
    }
  }

  async function processScan(qrData: string) {
    if (!qrData.startsWith("noctu:member:")) {
      setScanResult({
        success: false,
        name: "",
        pts: 0,
        tier: "",
        msg: "Invalid QR — not a Noctu member.",
      });
      return;
    }

    const uid = qrData.replace("noctu:member:", "");
    if (modeRef.current === "redeem") await openRedeem(uid);
    else await awardPointsToMember(uid);
  }

  async function handleManualSearch() {
    if (!search.trim()) return;

    try {
      setProcessing(true);

      const membersSnap = await getDocs(collection(db, "clubs", clubId, "members"));
      const q = search.trim().toLowerCase().replace(/^@/, "");
      const digits = /^[\d\s()+.-]+$/.test(q) ? q.replace(/\D/g, "") : "";

      const list = await withUsernames(membersSnap.docs.map((d) => ({ ...d.data(), id: d.id } as Member & { phone?: string })));
      const found = list.find((data) => {
        const name = String(data.displayName ?? "").toLowerCase();
        const username = String(data.username ?? "").toLowerCase();
        const phone = String(data.phone ?? "").toLowerCase();
        return (
          name.includes(q) ||
          username.includes(q) ||
          (digits.length >= 4 && phone.replace(/\D/g, "").includes(digits))
        );
      });

      if (!found) {
        setScanResult({
          success: false,
          name: "",
          pts: 0,
          tier: "",
          msg: "No matching member found.",
        });
        return;
      }

      setScanResult(null);
      if (modeRef.current === "redeem") await openRedeem(found.id);
      else await awardPointsToMember(found.id);
      setSearch("");
    } catch (e) {
      console.error(e);
      setScanResult({
        success: false,
        name: "",
        pts: 0,
        tier: "",
        msg: "Search failed.",
      });
    } finally {
      setProcessing(false);
    }
  }

  return (
    <div style={{ paddingTop: 20 }}>
      <div style={{ color: "#fff", fontSize: 22, fontWeight: 800, marginBottom: 4 }}>
        {mode === "door" ? "Door Check-In" : mode === "bar" ? "Bar Scan" : "Redeem Reward"}
      </div>
      <div style={{ color: "#888", fontSize: 13, marginBottom: 20 }}>
        {mode === "redeem" ? "Scan or find a member to spend their points" : "Scan member QR to verify entry and award points"}
      </div>

      <label style={{ display: "block", color: "#aaa", fontSize: 11, letterSpacing: 1, marginBottom: 14 }}>
        WHO IS SCANNING?
        <input
          value={staff}
          maxLength={30}
          onChange={(e) => {
            setStaff(e.target.value);
            localStorage.setItem(`noctu:staff:${clubId}`, e.target.value);
          }}
          placeholder="Your first name"
          style={{ display: "block", width: "100%", marginTop: 6, background: "#1a002a", border: "1px solid #3a0055", borderRadius: 10, padding: "11px 14px", color: "#fff", fontSize: 14, boxSizing: "border-box", outline: "none" }}
        />
      </label>

      <div
        data-tour="scan-modes"
        style={{
          display: "flex",
          background: "#110018",
          border: "1px solid #2a0040",
          borderRadius: 12,
          padding: 4,
          gap: 4,
          marginBottom: 20,
        }}
      >
        {(["door", "bar", "redeem"] as const).map((m) => (
          <button
            key={m}
            onClick={() => {
              setMode(m);
              setScanResult(null);
              setRedeemer(null);
            }}
            style={{
              flex: 1,
              padding: "11px",
              background: mode === m ? "linear-gradient(135deg, #BF00FF, #ff6b9d)" : "transparent",
              border: "none",
              borderRadius: 10,
              color: mode === m ? "#fff" : "#666",
              fontSize: 14,
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            {m === "door" ? "🚪 Door" : m === "bar" ? "🍹 Bar" : "🎁 Redeem"}
          </button>
        ))}
      </div>

      <div
        style={{
          background: "#110018",
          border: "1px solid #2a0040",
          borderRadius: 16,
          padding: 20,
          marginBottom: 16,
        }}
      >
        <div style={{ color: "#fff", fontSize: 15, fontWeight: 700, textAlign: "center", marginBottom: 16 }}>
          Scan Member QR Code
        </div>

        {!scanning && !processing && !scanResult && (
          <div
            style={{
              background: "#0a0010",
              borderRadius: 12,
              height: 160,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              marginBottom: 16,
              position: "relative",
            }}
          >
            {[{ top: 12, left: 12 }, { top: 12, right: 12 }, { bottom: 12, left: 12 }, { bottom: 12, right: 12 }].map(
              (pos, i) => (
                <div
                  key={i}
                  style={{
                    position: "absolute",
                    ...pos,
                    width: 28,
                    height: 28,
                    borderTop: i < 2 ? "3px solid #BF00FF" : "none",
                    borderBottom: i >= 2 ? "3px solid #BF00FF" : "none",
                    borderLeft: i % 2 === 0 ? "3px solid #BF00FF" : "none",
                    borderRight: i % 2 === 1 ? "3px solid #BF00FF" : "none",
                  }}
                />
              )
            )}
            <div style={{ color: "#555", fontSize: 13 }}>Waiting for QR...</div>
          </div>
        )}

        {scanning && <div id="qr-reader-real" style={{ borderRadius: 12, overflow: "hidden", marginBottom: 16 }} />}

        {processing && (
          <div style={{ textAlign: "center", padding: "30px 0", color: "#BF00FF", fontSize: 15 }}>
            Processing scan...
          </div>
        )}

        {scanResult && (
          <div
            style={{
              background: scanResult.success ? "#00301a" : "#2a0010",
              border: `1px solid ${scanResult.success ? "#00ff88" : "#ff3366"}`,
              borderRadius: 12,
              padding: "20px",
              textAlign: "center",
              marginBottom: 16,
            }}
          >
            <div style={{ fontSize: 36, marginBottom: 10 }}>{scanResult.success ? "✅" : "❌"}</div>

            {scanResult.success ? (
              <>
                <div style={{ color: "#fff", fontSize: 18, fontWeight: 700 }}>{scanResult.name}</div>
                <div style={{ color: TIER_COLORS[scanResult.tier] || "#888", fontSize: 12, margin: "4px 0 10px" }}>
                  {scanResult.tier}
                </div>
                <div style={{ color: "#00ff88", fontSize: 30, fontWeight: 800 }}>+{scanResult.pts} pts</div>
                <div style={{ color: "#aaa", fontSize: 12, marginTop: 8 }}>{scanResult.msg}</div>
              </>
            ) : (
              <div style={{ color: "#ff3366", fontSize: 14 }}>{scanResult.msg}</div>
            )}
          </div>
        )}

        {mode === "redeem" && redeemer && (
          <div style={{ background: "#1a0020", borderRadius: 12, padding: 14, marginBottom: 16 }}>
            <div style={{ color: "#fff", fontSize: 16, fontWeight: 700 }}>{redeemer.name}</div>
            <div style={{ color: "#BF00FF", fontSize: 13, fontWeight: 700, marginBottom: 10 }}>{redeemer.points.toLocaleString()} pts available</div>
            {rewards.length === 0 && <div style={{ color: "#888", fontSize: 12 }}>Create a reward in the Rewards tab first.</div>}
            {rewards.map((r) => (
              <div key={r.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, marginBottom: 8 }}>
                <div style={{ color: "#ccc", fontSize: 13 }}>{r.emoji} {r.name} · {r.pts} pts</div>
                <button
                  onClick={() => redeem(r)}
                  disabled={processing || r.pts <= 0 || redeemer.points < r.pts}
                  style={{ background: redeemer.points >= r.pts ? "#BF00FF" : "#2a0040", border: "none", borderRadius: 8, padding: "7px 14px", color: redeemer.points >= r.pts ? "#fff" : "#666", fontSize: 12, fontWeight: 700, cursor: "pointer" }}
                >
                  Redeem
                </button>
              </div>
            ))}
            {redeemNote && <div style={{ color: "#aaa", fontSize: 12, marginTop: 6 }}>{redeemNote}</div>}
          </div>
        )}

        <div style={{ color: "#aaa", fontSize: 11, letterSpacing: 1, marginBottom: 8 }}>
          OR SEARCH BY NAME / USERNAME / PHONE
        </div>

        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="e.g. Marcus Thompson or @marcust"
          style={{
            width: "100%",
            background: "#1a002a",
            border: "1px solid #3a0055",
            borderRadius: 10,
            padding: "11px 14px",
            color: "#fff",
            fontSize: 13,
            boxSizing: "border-box",
            outline: "none",
            marginBottom: 12,
          }}
        />

        <div style={{ display: "flex", gap: 10 }}>
          <button
            onClick={scanning ? stopScanner : startScanner}
            style={{
              flex: 1,
              padding: "13px",
              background: "linear-gradient(135deg, #BF00FF, #ff6b9d)",
              border: "none",
              borderRadius: 10,
              color: "#fff",
              fontSize: 13,
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            {scanning ? "⏹ Stop" : "📷 Start Camera Scan"}
          </button>

          <button
            onClick={handleManualSearch}
            disabled={!search.trim() || processing}
            style={{
              flex: 1,
              padding: "13px",
              background: search.trim() ? "#1a002a" : "#14001d",
              border: "1px solid #3a0055",
              borderRadius: 10,
              color: search.trim() ? "#fff" : "#666",
              fontSize: 13,
              fontWeight: 700,
              cursor: search.trim() ? "pointer" : "not-allowed",
            }}
          >
            🔎 Find Member
          </button>
        </div>

        {scanResult && (
          <button
            onClick={() => {
              setScanResult(null);
              setSearch("");
            }}
            style={{
              width: "100%",
              marginTop: 10,
              padding: "12px",
              background: "transparent",
              border: "1px solid #3a0055",
              borderRadius: 10,
              color: "#aaa",
              fontSize: 13,
              cursor: "pointer",
            }}
          >
            Clear Result
          </button>
        )}
      </div>
    </div>
  );
}


function RewardsTab({
  clubId,
  rewards,
  onRewardAdded,
  onRewardRemoved,
}: {
  clubId: string;
  rewards: Reward[];
  onRewardAdded: (r: Reward) => void;
  onRewardRemoved: (id: string) => void;
}) {
  const [form, setForm] = useState({ name: "", pts: 500, emoji: "🍾", desc: "" });
  const [saving, setSaving] = useState(false);

  async function removeReward(r: Reward) {
    if (!window.confirm(`Remove "${r.name}"?`)) return;
    try {
      await deleteDoc(doc(db, "clubs", clubId, "rewards", r.id));
      onRewardRemoved(r.id);
    } catch (e) {
      console.error(e);
    }
  }

  async function publishReward() {
    if (!form.name.trim() || !(form.pts > 0)) return;
    setSaving(true);

    try {
      const ref2 = await addDoc(collection(db, "clubs", clubId, "rewards"), {
        ...form,
        redeemed: 0,
        status: "Active",
        createdAt: serverTimestamp(),
      });

      onRewardAdded({ id: ref2.id, ...form, redeemed: 0, status: "Active" });
      setForm({ name: "", pts: 500, emoji: "🍾", desc: "" });
    } catch (e) {
      console.error(e);
    } finally {
      setSaving(false);
    }
  }

  const inputStyle: React.CSSProperties = {
    width: "100%",
    background: "#1a002a",
    border: "1px solid #3a0055",
    borderRadius: 8,
    padding: "9px 12px",
    color: "#fff",
    fontSize: 13,
    boxSizing: "border-box",
    outline: "none",
  };

  return (
    <div style={{ paddingTop: 20 }}>
      <div style={{ color: "#fff", fontSize: 22, fontWeight: 800, marginBottom: 6 }}>Rewards</div>
      <div style={{ color: "#888", fontSize: 13, marginBottom: 16 }}>
        Members see these in their app. To give one out, open Scanner and choose Redeem.
      </div>

      {rewards.length > 0 && (
        <div
          style={{
            background: "#110018",
            border: "1px solid #2a0040",
            borderRadius: 14,
            overflow: "hidden",
            marginBottom: 20,
          }}
        >
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 70px 40px 70px 70px",
              padding: "10px 14px",
              borderBottom: "1px solid #1a0030",
            }}
          >
            {["Reward", "Points", "Used", "Status", ""].map((h) => (
              <div key={h} style={{ color: "#555", fontSize: 10, fontWeight: 600, letterSpacing: 1 }}>
                {h}
              </div>
            ))}
          </div>

          {rewards.map((r) => (
            <div
              key={r.id}
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 70px 40px 70px 70px",
                padding: "13px 14px",
                borderBottom: "1px solid #1a0030",
                alignItems: "center",
              }}
            >
              <div style={{ color: "#fff", fontSize: 12, fontWeight: 600 }}>
                {r.emoji} {r.name}
              </div>
              <div style={{ color: "#aaa", fontSize: 12 }}>{r.pts} pts</div>
              <div style={{ color: "#aaa", fontSize: 12 }}>{r.redeemed}</div>
              <div
                style={{
                  background: r.status === "Active" ? "#00ff8822" : "#ffffff11",
                  border: `1px solid ${r.status === "Active" ? "#00ff88" : "#555"}`,
                  borderRadius: 20,
                  padding: "3px 8px",
                  color: r.status === "Active" ? "#00ff88" : "#888",
                  fontSize: 10,
                  fontWeight: 700,
                  textAlign: "center",
                  width: "fit-content",
                }}
              >
                {r.status}
              </div>
              <button
                onClick={() => removeReward(r)}
                style={{
                  background: "transparent",
                  border: "1px solid #3a0055",
                  borderRadius: 6,
                  padding: "4px 8px",
                  color: "#888",
                  fontSize: 11,
                  cursor: "pointer",
                }}
              >
                Remove
              </button>
            </div>
          ))}
        </div>
      )}

      <div data-tour="reward-form" style={{ background: "#110018", border: "1px solid #2a0040", borderRadius: 14, padding: 16, marginBottom: 16 }}>
        <div style={{ color: "#fff", fontSize: 15, fontWeight: 700, marginBottom: 14 }}>Create new reward</div>

        <div style={{ color: "#aaa", fontSize: 11, letterSpacing: 1, marginBottom: 4 }}>REWARD NAME</div>
        <input
          value={form.name}
          onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
          placeholder="e.g. Bottle of Grey Goose"
          style={{ ...inputStyle, marginBottom: 10 }}
        />

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginBottom: 10 }}>
          <div>
            <div style={{ color: "#aaa", fontSize: 11, letterSpacing: 1, marginBottom: 4 }}>COST (PTS)</div>
            <input
              type="number"
              value={form.pts}
              onChange={(e) => setForm((p) => ({ ...p, pts: Number(e.target.value) }))}
              style={inputStyle}
            />
          </div>

          <div>
            <div style={{ color: "#aaa", fontSize: 11, letterSpacing: 1, marginBottom: 4 }}>EMOJI</div>
            <input
              value={form.emoji}
              onChange={(e) => setForm((p) => ({ ...p, emoji: e.target.value }))}
              style={inputStyle}
            />
          </div>
        </div>

        <div style={{ color: "#aaa", fontSize: 11, letterSpacing: 1, marginBottom: 4 }}>DESCRIPTION</div>
        <textarea
          value={form.desc}
          onChange={(e) => setForm((p) => ({ ...p, desc: e.target.value }))}
          placeholder="What the member gets..."
          rows={2}
          style={{ ...inputStyle, resize: "none", fontFamily: "inherit", marginBottom: 14 }}
        />

        <button
          onClick={publishReward}
          disabled={saving || !form.name.trim()}
          style={{
            width: "100%",
            padding: "12px",
            background: form.name.trim() ? "linear-gradient(135deg, #BF00FF, #ff6b9d)" : "#2a0040",
            border: "none",
            borderRadius: 10,
            color: form.name.trim() ? "#fff" : "#555",
            fontSize: 14,
            fontWeight: 700,
            cursor: form.name.trim() ? "pointer" : "not-allowed",
          }}
        >
          {saving ? "Publishing..." : "Publish reward"}
        </button>
      </div>
    </div>
  );
}

function NumberRow({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
      <span style={{ color: "#ccc", fontSize: 13 }}>{label}</span>
      <input
        type="number"
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        style={{ width: 80, background: "#1a002a", border: "1px solid #3a0055", borderRadius: 8, padding: "8px 10px", color: "#fff", fontSize: 13, outline: "none", textAlign: "center" }}
      />
    </div>
  );
}

function SettingsTab({
  clubId,
  pointSettings,
  club,
  onSaved,
}: {
  clubId: string;
  pointSettings: PointSettings | null;
  club: ClubProfile;
  onSaved: (club: ClubProfile, settings: PointSettings) => void;
}) {
  const [ps, setPs] = useState<PointSettings>(
    pointSettings || {
      doorScan: 50,
      barScan: 25,
      referral: 150,
      profilePic: 200,
      welcomeBonus: 100,
      tierThresholds: { silver: 500, gold: 1500, obsidian: 5000 },
      tierMultipliers: { free: 1, vip: 2, elite: 3 },
    }
  );
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [clubDraft, setClubDraft] = useState(club);

useEffect(() => {
  setClubDraft(club);
}, [club]);

  async function save() {
  setSaving(true);
  try {
    await setDoc(doc(db, "clubs", clubId, "settings", "points"), { ...ps }, { merge: true });

    await setDoc(
      doc(db, "clubs", clubId),
      {
        clubName: clubDraft.clubName || "",
        address: clubDraft.address || "",
        city: clubDraft.city || "",
        state: clubDraft.state || "",
        instagram: clubDraft.instagram || "",
        tiktok: clubDraft.tiktok || "",
        twitter: clubDraft.twitter || "",
        website: clubDraft.website || "",
        coverURL: clubDraft.coverURL || "",
        logoURL: clubDraft.logoURL || "",
        autoMessageEnabled: !!clubDraft.autoMessageEnabled,
        showBirthdays: !!clubDraft.showBirthdays,
        subscription: clubDraft.subscription || "basic",
        perks: clubDraft.perks || {},
        primaryColor: clubDraft.primaryColor || "",
        bio: clubDraft.bio || "",
        coverPrice: clubDraft.coverPrice ?? null,
      },
      { merge: true }
    );

    onSaved(clubDraft, ps);
    setSaved(true);
    setTimeout(() => setSaved(false), 2500);
  } catch (e) {
    console.error(e);
  } finally {
    setSaving(false);
  }
}

  const fStyle: React.CSSProperties = {
    width: "100%",
    background: "#1a002a",
    border: "1px solid #3a0055",
    borderRadius: 8,
    padding: "8px 10px",
    color: "#fff",
    fontSize: 13,
    boxSizing: "border-box",
    outline: "none",
  };

  return (
    <div style={{ paddingTop: 20, display: "flex", flexDirection: "column", gap: 14 }}>
      <div style={{ color: "#fff", fontSize: 22, fontWeight: 800 }}>Settings</div>

      {saved && (
        <div
          style={{
            background: "#00301a",
            border: "1px solid #00ff88",
            borderRadius: 10,
            padding: "10px 14px",
            color: "#00ff88",
            fontSize: 13,
            textAlign: "center",
          }}
        >
          ✅ Settings saved!
        </div>
      )}

      <div style={{ background: "#110018", border: "1px solid #2a0040", borderRadius: 14, padding: 16 }}>
        <div style={{ color: "#aaa", fontSize: 11, fontWeight: 600, letterSpacing: 1, marginBottom: 12 }}>
          POINTS EARNED
        </div>
        <NumberRow label="Door scan" value={ps.doorScan} onChange={(v) => setPs((p) => ({ ...p, doorScan: v }))} />
        <NumberRow label="Bar scan" value={ps.barScan} onChange={(v) => setPs((p) => ({ ...p, barScan: v }))} />
        <NumberRow label="Welcome bonus" value={ps.welcomeBonus} onChange={(v) => setPs((p) => ({ ...p, welcomeBonus: v }))} />
      </div>

      <div style={{ background: "#110018", border: "1px solid #2a0040", borderRadius: 14, padding: 16 }}>
        <div style={{ color: "#aaa", fontSize: 11, fontWeight: 600, letterSpacing: 1, marginBottom: 12 }}>
          TIER THRESHOLDS
        </div>
        <NumberRow
          label="Silver"
          value={ps.tierThresholds.silver}
          onChange={(v) => setPs((p) => ({ ...p, tierThresholds: { ...p.tierThresholds, silver: v } }))}
        />
        <NumberRow
          label="Gold"
          value={ps.tierThresholds.gold}
          onChange={(v) => setPs((p) => ({ ...p, tierThresholds: { ...p.tierThresholds, gold: v } }))}
        />
        <NumberRow
          label="Obsidian"
          value={ps.tierThresholds.obsidian}
          onChange={(v) => setPs((p) => ({ ...p, tierThresholds: { ...p.tierThresholds, obsidian: v } }))}
        />
      </div>

      <div style={{ background: "#110018", border: "1px solid #2a0040", borderRadius: 14, padding: 16 }}>
        <div style={{ color: "#aaa", fontSize: 11, fontWeight: 600, letterSpacing: 1, marginBottom: 12 }}>
          EARN MULTIPLIERS
        </div>
        <NumberRow
          label="Free"
          value={ps.tierMultipliers.free}
          onChange={(v) => setPs((p) => ({ ...p, tierMultipliers: { ...p.tierMultipliers, free: v } }))}
        />
        <NumberRow
          label="VIP"
          value={ps.tierMultipliers.vip}
          onChange={(v) => setPs((p) => ({ ...p, tierMultipliers: { ...p.tierMultipliers, vip: v } }))}
        />
        <NumberRow
          label="Elite"
          value={ps.tierMultipliers.elite}
          onChange={(v) => setPs((p) => ({ ...p, tierMultipliers: { ...p.tierMultipliers, elite: v } }))}
        />
      </div>

      <div style={{ background: "#110018", border: "1px solid #2a0040", borderRadius: 14, padding: 16 }}>
  <div style={{ color: "#aaa", fontSize: 11, fontWeight: 600, letterSpacing: 1, marginBottom: 12 }}>
    CLUB PROFILE
  </div>

  <div style={{ marginBottom: 10 }}>
    <div style={{ color: "#ccc", fontSize: 13, marginBottom: 6 }}>Club name</div>
    <input
      type="text"
      value={clubDraft.clubName || ""}
      onChange={(e) => setClubDraft((prev) => ({ ...prev, clubName: e.target.value }))}
      style={fStyle}
    />
  </div>

  <div style={{ marginBottom: 10 }}>
    <div style={{ color: "#ccc", fontSize: 13, marginBottom: 6 }}>Address</div>
    <input
      type="text"
      value={clubDraft.address || ""}
      onChange={(e) => setClubDraft((prev) => ({ ...prev, address: e.target.value }))}
      style={fStyle}
    />
  </div>

  <div style={{ display: "grid", gridTemplateColumns: "1fr 90px", gap: 10, marginBottom: 10 }}>
    <div>
      <div style={{ color: "#ccc", fontSize: 13, marginBottom: 6 }}>City</div>
      <input
        type="text"
        value={clubDraft.city || ""}
        onChange={(e) => setClubDraft((prev) => ({ ...prev, city: e.target.value }))}
        style={fStyle}
      />
    </div>

    <div>
      <div style={{ color: "#ccc", fontSize: 13, marginBottom: 6 }}>State</div>
      <input
        type="text"
        value={clubDraft.state || ""}
        onChange={(e) => setClubDraft((prev) => ({ ...prev, state: e.target.value }))}
        style={fStyle}
      />
    </div>
  </div>

  <div style={{ marginBottom: 10 }}>
    <div style={{ color: "#ccc", fontSize: 13, marginBottom: 6 }}>Instagram</div>
    <input
      type="text"
      value={clubDraft.instagram || ""}
      onChange={(e) => setClubDraft((prev) => ({ ...prev, instagram: e.target.value }))}
      style={fStyle}
    />
  </div>

  <div style={{ marginBottom: 10 }}>
    <div style={{ color: "#ccc", fontSize: 13, marginBottom: 6 }}>TikTok</div>
    <input
      type="text"
      value={clubDraft.tiktok || ""}
      onChange={(e) => setClubDraft((prev) => ({ ...prev, tiktok: e.target.value }))}
      style={fStyle}
    />
  </div>

  <div style={{ marginBottom: 10 }}>
    <div style={{ color: "#ccc", fontSize: 13, marginBottom: 6 }}>Website</div>
    <input
      type="text"
      value={clubDraft.website || ""}
      onChange={(e) => setClubDraft((prev) => ({ ...prev, website: e.target.value }))}
      style={fStyle}
    />
  </div>

  <div style={{ marginBottom: 10 }}>
    <div style={{ color: "#ccc", fontSize: 13, marginBottom: 6 }}>About your club</div>
    <textarea
      value={clubDraft.bio || ""}
      onChange={(e) => setClubDraft((prev) => ({ ...prev, bio: e.target.value }))}
      rows={3}
      style={{ ...fStyle, resize: "vertical", fontFamily: "inherit" }}
    />
  </div>

  <div style={{ marginBottom: 10 }}>
    <div style={{ color: "#ccc", fontSize: 13, marginBottom: 6 }}>Cover price ($, leave blank to hide)</div>
    <input
      type="number"
      min="0"
      value={clubDraft.coverPrice ?? ""}
      onChange={(e) => setClubDraft((prev) => ({ ...prev, coverPrice: e.target.value === "" ? null : Number(e.target.value) }))}
      style={fStyle}
    />
  </div>
</div>

      <div style={{ background: "#110018", border: "1px solid #2a0040", borderRadius: 14, padding: 16, marginBottom: 16 }}>
        <div style={{ color: "#aaa", fontSize: 11, fontWeight: 600, letterSpacing: 1, marginBottom: 4 }}>
          BRANDING
        </div>
        <div style={{ color: "#666", fontSize: 12, marginBottom: 12 }}>
          Set your club's accent color. Members see this color when viewing your club's page.
        </div>
        <div style={{ marginBottom: 4 }}>
          <div style={{ color: "#ccc", fontSize: 13, marginBottom: 6 }}>Primary color</div>
          <input
            type="color"
            value={clubDraft.primaryColor || "#BF00FF"}
            onChange={(e) => setClubDraft((prev) => ({ ...prev, primaryColor: e.target.value }))}
            style={{ width: 60, height: 40, border: "1px solid #2a0040", borderRadius: 8, cursor: "pointer", background: "none" }}
          />
        </div>
      </div>

      <PayoutsCard clubId={clubId} />

      <div style={{ background: "#110018", border: "1px solid #2a0040", borderRadius: 14, padding: 16 }}>
        <div style={{ color: "#aaa", fontSize: 11, fontWeight: 600, letterSpacing: 1, marginBottom: 4 }}>
          TIER PERKS
        </div>
        <div style={{ color: "#666", fontSize: 12, marginBottom: 12 }}>
          Tell members what each tier unlocks at your club (e.g. "Skip the line", "$10 off cover", "30% off bottles").
        </div>

        <div style={{ marginBottom: 10 }}>
          <div style={{ color: "#ccc", fontSize: 13, marginBottom: 6 }}>Starter perks</div>
          <textarea
            value={clubDraft.perks?.starter || ""}
            onChange={(e) => setClubDraft((prev) => ({ ...prev, perks: { ...prev.perks, starter: e.target.value } }))}
            placeholder="e.g. Skip the line, $5 off cover"
            rows={2}
            style={{ ...fStyle, resize: "vertical", fontFamily: "inherit" }}
          />
        </div>

        <div style={{ marginBottom: 10 }}>
          <div style={{ color: "#ccc", fontSize: 13, marginBottom: 6 }}>VIP perks</div>
          <textarea
            value={clubDraft.perks?.vip || ""}
            onChange={(e) => setClubDraft((prev) => ({ ...prev, perks: { ...prev.perks, vip: e.target.value } }))}
            placeholder="e.g. Skip the line, $10 off cover, priority entry"
            rows={2}
            style={{ ...fStyle, resize: "vertical", fontFamily: "inherit" }}
          />
        </div>

        <div style={{ marginBottom: 10 }}>
          <div style={{ color: "#ccc", fontSize: 13, marginBottom: 6 }}>Elite perks</div>
          <textarea
            value={clubDraft.perks?.elite || ""}
            onChange={(e) => setClubDraft((prev) => ({ ...prev, perks: { ...prev.perks, elite: e.target.value } }))}
            placeholder="e.g. Free cover, 30% off bottles, VIP table priority"
            rows={2}
            style={{ ...fStyle, resize: "vertical", fontFamily: "inherit" }}
          />
        </div>
      </div>

      <button
        onClick={save}
        disabled={saving}
        style={{
          width: "100%",
          padding: "14px",
          background: saving ? "#5a0099" : "linear-gradient(135deg, #BF00FF, #ff6b9d)",
          border: "none",
          borderRadius: 12,
          color: "#fff",
          fontSize: 15,
          fontWeight: 700,
          cursor: saving ? "not-allowed" : "pointer",
          marginBottom: 8,
        }}
      >
        {saving ? "Saving..." : "Save Settings"}
      </button>
    </div>
  );
}

function StatCard({
  label,
  value,
  sub,
  subColor,
  icon,
}: {
  label: string;
  value: string;
  sub: string;
  subColor: string;
  icon: string;
}) {
  return (
    <div style={{ background: "#110018", border: "1px solid #2a0040", borderRadius: 14, padding: "14px 16px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8 }}>
        <div style={{ color: "#aaa", fontSize: 10, fontWeight: 600, letterSpacing: 1 }}>{label}</div>
        <span style={{ fontSize: 18 }}>{icon}</span>
      </div>
      <div style={{ color: "#fff", fontSize: 24, fontWeight: 800, marginBottom: 4 }}>{value}</div>
      <div style={{ color: subColor, fontSize: 11 }}>{sub}</div>
    </div>
  );
}
