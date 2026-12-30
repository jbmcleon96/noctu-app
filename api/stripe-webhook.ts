import type { VercelRequest, VercelResponse } from "@vercel/node";
import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import Stripe from "stripe";

// Keeps each member's plan in step with Stripe: new, renewed, unpaid and cancelled.
function database() {
  if (!getApps().length) {
    initializeApp(
      process.env.FIRESTORE_EMULATOR_HOST
        ? { projectId: process.env.FIREBASE_PROJECT_ID }
        : {
            credential: cert({
              projectId: process.env.FIREBASE_PROJECT_ID,
              clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
              privateKey: process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n"),
            }),
          }
    );
  }
  return getFirestore();
}

// Stripe needs the body exactly as sent to check the signature.
export const config = { api: { bodyParser: false } };

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") return res.status(405).end();

  // Practice mode has its own key and signing secret, next to the real ones.
  const practice = process.env.STRIPE_TEST_SECRET_KEY;
  const stripe = new Stripe((practice || process.env.STRIPE_SECRET_KEY) as string);
  let event: Stripe.Event;
  try {
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(Buffer.from(chunk));
    event = stripe.webhooks.constructEvent(
      Buffer.concat(chunks),
      req.headers["stripe-signature"] as string,
      (practice ? process.env.STRIPE_TEST_WEBHOOK_SECRET : process.env.STRIPE_WEBHOOK_SECRET) as string
    );
  } catch (error) {
    console.error("Webhook signature failed:", error);
    return res.status(400).send("Bad signature");
  }

  try {
    let id = "";
    if (event.type === "checkout.session.completed") id = String(event.data.object.subscription ?? "");
    if (event.type === "customer.subscription.updated" || event.type === "customer.subscription.deleted") id = event.data.object.id;
    if (!id) return res.status(200).json({ received: true });

    // Messages can arrive out of order, so ask Stripe how things stand now.
    const subscription = await stripe.subscriptions.retrieve(id);
    const { uid, clubId, plan } = subscription.metadata;
    if (!uid || !clubId || !plan) return res.status(200).json({ received: true });

    const active = ["active", "trialing", "past_due"].includes(subscription.status);
    const db = database();
    const membershipRef = db.doc(`memberships/${uid}_${clubId}`);
    const memberRef = db.doc(`clubs/${clubId}/members/${uid}`);

    const replaced = await db.runTransaction(async (tx) => {
      const [stored, member] = await Promise.all([tx.get(membershipRef), tx.get(memberRef)]);
      const current = stored.data()?.live === subscription.livemode ? stored.data() : undefined;
      const other = current?.active && current.subscriptionId !== id ? String(current.subscriptionId) : "";
      // An old plan ending must not switch off a newer one.
      if (other && !active) return "";
      tx.set(membershipRef, {
        uid,
        clubId,
        plan,
        active,
        subscriptionId: id,
        live: subscription.livemode,
        ending: subscription.cancel_at_period_end,
        periodEnd: (subscription.items.data[0]?.current_period_end ?? 0) * 1000 || null,
      });
      if (member.exists) tx.update(memberRef, { subscription: active ? plan : "free" });
      return other;
    });

    // Never bill a guest twice for the same club.
    if (replaced) await stripe.subscriptions.cancel(replaced);

    return res.status(200).json({ received: true });
  } catch (error) {
    console.error("Webhook error:", error);
    return res.status(500).json({ error: "Webhook failed" });
  }
}
