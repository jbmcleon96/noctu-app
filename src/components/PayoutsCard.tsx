import { useEffect, useState } from "react";
import { paymentAction, paymentStatus, type PaymentStatus } from "../lib/payments";

// Owner settings: connect a bank account so the club gets its share of memberships.
export default function PayoutsCard({ clubId }: { clubId: string }) {
  const [status, setStatus] = useState<PaymentStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    paymentStatus(clubId).then(setStatus).catch(() => setStatus({ open: false }));
  }, [clubId]);

  async function connect() {
    setBusy(true);
    setError("");
    try {
      const { url } = await paymentAction(clubId, "connect");
      window.location.href = url!;
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <div style={{ background: "#110018", border: "1px solid #2a0040", borderRadius: 14, padding: 16 }}>
      <div style={{ color: "#aaa", fontSize: 11, fontWeight: 600, letterSpacing: 1, marginBottom: 8 }}>GET PAID</div>
      <div style={{ color: "#ccc", fontSize: 13, lineHeight: 1.6 }}>
        Guests can pay monthly for your Starter ($9.99), VIP ($19.99) or Elite ($49.99) plan. You get 85% and Noctu keeps 15%. A plan is
        offered once you write its perks below.
      </div>
      {!status ? null : !status.open ? (
        <div style={{ color: "#888", fontSize: 13, marginTop: 10 }}>Paid memberships are coming soon.</div>
      ) : status.payouts === "ready" ? (
        <div style={{ color: "#00ff88", fontSize: 13, fontWeight: 700, marginTop: 10 }}>✅ Payouts are set up</div>
      ) : (
        <button
          type="button"
          onClick={connect}
          disabled={busy}
          style={{ marginTop: 12, width: "100%", padding: 12, border: "none", borderRadius: 10, background: "#BF00FF", color: "#fff", fontWeight: 700, cursor: "pointer" }}
        >
          {busy ? "Opening Stripe…" : status.payouts === "unfinished" ? "Finish setting up payouts" : "Set up payouts"}
        </button>
      )}
      {error && <div role="alert" style={{ color: "#ff8fa3", fontSize: 13, marginTop: 8 }}>{error}</div>}
    </div>
  );
}
