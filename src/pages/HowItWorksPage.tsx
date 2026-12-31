import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";

const GUIDES = {
  member: {
    label: "Members",
    start: { text: "Create free account", path: "/signup" },
    steps: [
      ["Sign up", "Create a free account with your name, email, phone and birthday."],
      ["Join a club", "Open your club's link, or tap Clubs on your dashboard and pick one."],
      ["Show your QR code", "Staff scan it at the door and the bar. You can also give them your phone number."],
      ["Earn points", "Every check-in adds points. Each club keeps its own balance."],
      ["Get rewards", "When a reward says Ready to redeem, show your QR code to staff."],
      ["Go further", "Want more perks? Upgrade to a club's Starter, VIP or Elite plan when it offers them."],
      ["Get a plan", "On a club page, pick a monthly plan to get its perks. You can cancel there any time."],
      ["Texts are your choice", "Tick Text me on a club page or in Settings. Untick it or reply STOP any time."],
      ["Check your history", "Your Home screen lists the points you earned and the prizes you used."],
    ],
  },
  owner: {
    label: "Club owners & staff",
    start: { text: "Create club account", path: "/owner-signup" },
    steps: [
      ["Create your club", "Sign up and add your club name, address, logo, cover photo and color."],
      ["Add rewards", "Open Rewards and set what members can trade points for."],
      ["Add events", "On Overview, add your next night so members see it."],
      ["Invite guests", "On Overview, tap Copy club link to send it, or Club QR code to save a picture for Instagram or your door."],
      ["Check guests in", "Open Scanner, choose Door or Bar, then scan their QR code or search for them."],
      ["Redeem rewards", "In Scanner, choose Redeem, find the guest and tap the reward."],
      ["Text your guests", "The first three clubs are founding clubs. They can open Messaging and text everyone or picked guests who said yes to texts."],
      ["Get paid", "In Settings, write your plan perks and tap Set up payouts. You keep 85% of each membership."],
      ["Check the history", "History shows every point, prize and new member with the time. Staff type their name in Scanner so you can see who did it."],
      ["Keep your login safe", "Staff use the owner login to scan, so only share it with people you trust."],
    ],
  },
} as const;

export default function HowItWorksPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [who, setWho] = useState<keyof typeof GUIDES>(params.get("for") === "owner" ? "owner" : "member");
  const guide = GUIDES[who];

  return (
    <div style={{ minHeight: "100vh", background: "#0a0010", color: "#fff", fontFamily: "'Inter', sans-serif", padding: "20px 16px 40px" }}>
      <div style={{ maxWidth: 480, margin: "0 auto" }}>
        <button
          onClick={() => (window.history.length > 1 ? navigate(-1) : navigate("/"))}
          style={{ background: "transparent", border: "1px solid #3a0055", borderRadius: 10, color: "#bbb", padding: "8px 14px", cursor: "pointer" }}
        >
          ← Back
        </button>
        <h1 style={{ fontSize: 28, textAlign: "center", margin: "18px 0" }}>How it works</h1>
        <div style={{ display: "flex", gap: 8, marginBottom: 18 }}>
          {(Object.keys(GUIDES) as (keyof typeof GUIDES)[]).map((key) => (
            <button
              key={key}
              onClick={() => setWho(key)}
              aria-pressed={who === key}
              style={{ flex: 1, padding: "12px 8px", borderRadius: 12, border: "1px solid #3a0055", background: who === key ? "#BF00FF" : "transparent", color: "#fff", fontWeight: 700, cursor: "pointer" }}
            >
              {GUIDES[key].label}
            </button>
          ))}
        </div>
        {guide.steps.map(([title, text], i) => (
          <div key={title} style={{ display: "flex", gap: 14, background: "#110018", border: "1px solid #2a0040", borderRadius: 14, padding: 16, marginBottom: 10 }}>
            <div style={{ width: 30, height: 30, flexShrink: 0, borderRadius: "50%", background: "linear-gradient(135deg, #BF00FF, #ff6b9d)", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 800 }}>
              {i + 1}
            </div>
            <div>
              <div style={{ fontWeight: 700, marginBottom: 4 }}>{title}</div>
              <div style={{ color: "#aaa", fontSize: 14, lineHeight: 1.5 }}>{text}</div>
            </div>
          </div>
        ))}
        <button
          onClick={() => navigate(guide.start.path)}
          style={{ width: "100%", marginTop: 8, padding: 14, border: "none", borderRadius: 12, background: "linear-gradient(135deg, #BF00FF, #ff6b9d)", color: "#fff", fontWeight: 700, fontSize: 15, cursor: "pointer" }}
        >
          {guide.start.text}
        </button>
      </div>
    </div>
  );
}
