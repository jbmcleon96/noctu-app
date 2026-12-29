import { auth } from "../firebase";

export const PLANS = [
  { key: "starter", name: "Starter", price: "$9.99/mo", color: "#ff6b6b" },
  { key: "vip", name: "VIP", price: "$19.99/mo", color: "#BF00FF" },
  { key: "elite", name: "Elite", price: "$49.99/mo", color: "#FFD700" },
] as const;

export interface PaymentStatus {
  open: boolean;
  ready?: boolean;
  payouts?: "none" | "unfinished" | "ready";
  membership?: { plan: string; ending: boolean; endsAt: number | null } | null;
}

async function call(url: string, body?: object) {
  const res = await fetch(url, {
    method: body ? "POST" : "GET",
    headers: { Authorization: `Bearer ${await auth.currentUser!.getIdToken()}`, "Content-Type": "application/json" },
    body: body && JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Something went wrong.");
  return data;
}

export const paymentStatus = (clubId: string): Promise<PaymentStatus> => call(`/api/payments?clubId=${clubId}`);

export const paymentAction = (clubId: string, action: "connect" | "checkout" | "cancel" | "resume", plan?: string): Promise<{ url?: string }> =>
  call("/api/payments", { clubId, action, plan });
