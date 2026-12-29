import { useCallback, useEffect, useState } from "react";
import { PLANS, paymentAction, paymentStatus, type PaymentStatus } from "../lib/payments";

interface Props {
  clubId: string;
  perks?: { starter?: string; vip?: string; elite?: string };
  isMember: boolean;
}

// A club's paid plans, with subscribe, cancel and resume.
export default function ClubPlans({ clubId, perks, isMember }: Props) {
  const [status, setStatus] = useState<PaymentStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const justPaid = new URLSearchParams(window.location.search).has("paid");

  const load = useCallback(() => {
    paymentStatus(clubId).then(setStatus).catch(() => setStatus({ open: false }));
  }, [clubId]);
  useEffect(load, [load, isMember]);

  // Stripe confirms a moment after the guest returns, so check again shortly.
  useEffect(() => {
    if (!justPaid) return;
    const timer = setTimeout(load, 4000);
    return () => clearTimeout(timer);
  }, [justPaid, load]);

  const offered = PLANS.filter((p) => perks?.[p.key]?.trim());
  const mine = status?.membership;
  if (!offered.length && !mine) return null;
  const canBuy = isMember && status?.open && status.ready;

  async function act(action: "checkout" | "cancel" | "resume", plan?: string) {
    if (action === "cancel" && !window.confirm("Cancel your plan? You keep it until the end of the month you paid for.")) return;
    setBusy(true);
    setError("");
    try {
      const { url } = await paymentAction(clubId, action, plan);
      if (url) {
        window.location.href = url;
        return;
      }
      load();
    } catch (e) {
      setError((e as Error).message);
    }
    setBusy(false);
  }

  const button = { width: "100%", marginTop: 8, padding: 11, borderRadius: 10, border: "1px solid #BF00FF", background: "#BF00FF22", color: "#fff", fontWeight: 700, cursor: "pointer" };

  return (
    <>
      <div className="noctu-divider" />
      <div className="noctu-card-title">Memberships</div>
      {justPaid && !mine && <p className="noctu-subtext">Payment received. Your plan is turning on…</p>}
      {offered.map((p) => (
        <div key={p.key} style={{ marginBottom: 14 }}>
          <div style={{ color: p.color, fontSize: 12, fontWeight: 700, letterSpacing: 0.5, marginBottom: 2 }}>
            {p.name.toUpperCase()} · {p.price}
            {mine?.plan === p.key && " · YOUR PLAN"}
          </div>
          <p className="noctu-subtext" style={{ margin: 0 }}>{perks![p.key]}</p>
          {canBuy && !mine && (
            <button type="button" style={button} disabled={busy} onClick={() => act("checkout", p.key)}>
              Get {p.name}
            </button>
          )}
        </div>
      ))}
      {mine ? (
        <>
          <p className="noctu-subtext">
            {mine.ending
              ? `Your plan ends ${mine.endsAt ? new Date(mine.endsAt).toLocaleDateString() : "at the end of this month"}.`
              : "Renews every month."}
          </p>
          <button type="button" style={button} disabled={busy} onClick={() => act(mine.ending ? "resume" : "cancel")}>
            {mine.ending ? "Keep my plan" : "Cancel plan"}
          </button>
        </>
      ) : (
        status &&
        !canBuy && (
          <p className="noctu-subtext">{!status.open || !status.ready ? "Paid plans are coming soon." : "Join the club to get a plan."}</p>
        )
      )}
      {error && <p role="alert" style={{ color: "#ff8fa3", fontSize: 13 }}>{error}</p>}
    </>
  );
}
