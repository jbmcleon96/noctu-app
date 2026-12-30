import type { VercelRequest, VercelResponse } from '@vercel/node';
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import Stripe from 'stripe';

// Paid memberships. Each plan belongs to one club; Stripe sends the club its share
// and Noctu keeps NOCTU_PERCENT. The billing and memberships collections can only be
// written by this server.
const NOCTU_PERCENT = 15;
const PLANS = {
  starter: { name: 'Starter', cents: 999 },
  vip: { name: 'VIP', cents: 1999 },
  elite: { name: 'Elite', cents: 4999 },
} as const;
type Plan = keyof typeof PLANS;

// While STRIPE_TEST_SECRET_KEY is set, practice mode is used and the real key is left alone.
const stripeKey = () => process.env.STRIPE_TEST_SECRET_KEY || process.env.STRIPE_SECRET_KEY || '';

// PAID_PLANS_ENABLED is "true" for every club, or a list of club IDs for trying it out first.
// Practice mode only works for listed clubs, so real guests can't get perks with test cards.
function isOpen(clubId: string) {
  const flag = (process.env.PAID_PLANS_ENABLED || '').trim();
  return (flag === 'true' && stripeKey().includes('_live_')) || flag.split(',').map((id) => id.trim()).includes(clubId);
}

function services() {
  if (!getApps().length) {
    // The local practice copy needs no key.
    initializeApp(
      process.env.FIRESTORE_EMULATOR_HOST
        ? { projectId: process.env.FIREBASE_PROJECT_ID }
        : {
            credential: cert({
              projectId: process.env.FIREBASE_PROJECT_ID,
              clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
              privateKey: process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n'),
            }),
          }
    );
  }
  return getFirestore();
}

// Ask Firebase who this sign-in belongs to. (firebase-admin/auth does not load on Vercel.)
async function signedInUser(token: string) {
  const emulator = process.env.FIREBASE_AUTH_EMULATOR_HOST;
  const base = emulator ? `http://${emulator}/identitytoolkit.googleapis.com` : 'https://identitytoolkit.googleapis.com';
  // This is the app's public web key, the same one the website uses.
  const r = await fetch(`${base}/v1/accounts:lookup?key=AIzaSyD7MnJ3cAaTuhG52nkPudw1PnOPfkW78Tk`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ idToken: token }),
  });
  if (!r.ok) return null;
  const account = ((await r.json()) as { users?: { localId: string; email?: string; disabled?: boolean }[] }).users?.[0];
  return account && !account.disabled ? { uid: account.localId, email: account.email } : null;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'GET' && req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  // Nothing to do until Stripe is set up.
  const key = stripeKey();
  if (!key || !process.env.PAID_PLANS_ENABLED) {
    return req.method === 'GET'
      ? res.status(200).json({ open: false })
      : res.status(403).json({ error: 'Paid plans are coming soon.' });
  }

  try {
    const token = String(req.headers.authorization || '').replace(/^Bearer /, '');
    const user = token ? await signedInUser(token) : null;
    if (!user) return res.status(401).json({ error: 'Please sign in again.' });
    const db = services();

    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body ?? {};
    const clubId = String((req.method === 'GET' ? req.query.clubId : body.clubId) || '');
    if (!/^[A-Za-z0-9_-]+$/.test(clubId)) return res.status(400).json({ error: 'Missing club.' });

    const stripe = new Stripe(key);
    const site = process.env.PUBLIC_URL || 'https://noctu.cc';
    const isOwner = user.uid === clubId;
    const clubRef = db.doc(`clubs/${clubId}`);
    const billingRef = db.doc(`billing/${clubId}`);
    const membershipRef = db.doc(`memberships/${user.uid}_${clubId}`);

    const [clubSnap, billingSnap, membershipSnap] = await Promise.all([clubRef.get(), billingRef.get(), membershipRef.get()]);
    if (!clubSnap.exists) return res.status(404).json({ error: 'Club not found.' });
    const club = clubSnap.data()!;
    // Practice (test key) records are ignored once real money is switched on.
    const live = key.includes('_live_');
    const billing = billingSnap.data()?.live === live ? billingSnap.data() : undefined;
    const accountId: string = billing?.accountId ?? '';
    let ready: boolean = billing?.ready === true;
    const membership = membershipSnap.data()?.live === live ? membershipSnap.data() : undefined;

    // Stripe may still be checking the club's details, so look again until it says yes.
    if (accountId && !ready) {
      const account = await stripe.accounts.retrieve(accountId);
      ready = account.capabilities?.transfers === 'active' && account.payouts_enabled === true;
      if (ready) await billingRef.set({ ready: true }, { merge: true });
    }

    if (req.method === 'GET') {
      return res.status(200).json({
        open: isOpen(clubId),
        ready,
        ...(isOwner && { payouts: ready ? 'ready' : accountId ? 'unfinished' : 'none' }),
        membership: membership?.active
          ? { plan: membership.plan, ending: membership.ending === true, endsAt: membership.periodEnd ?? null }
          : null,
      });
    }

    if (!isOpen(clubId)) return res.status(403).json({ error: 'Paid plans are coming soon.' });

    if (body.action === 'connect') {
      if (!isOwner) return res.status(403).json({ error: 'Only the club owner can set up payouts.' });
      let id = accountId;
      if (!id) {
        const account = await stripe.accounts.create(
          { type: 'express', country: 'US', email: user.email, capabilities: { transfers: { requested: true } }, metadata: { clubId } },
          { idempotencyKey: `connect-${clubId}` }
        );
        id = account.id;
        await billingRef.set({ accountId: id, ready: false, live });
      }
      const link = await stripe.accountLinks.create({
        account: id,
        type: 'account_onboarding',
        return_url: `${site}/owner-dashboard?payouts=1`,
        refresh_url: `${site}/owner-dashboard?payouts=1`,
      });
      return res.status(200).json({ url: link.url });
    }

    if (body.action === 'checkout') {
      const plan = body.plan as Plan;
      if (!Object.hasOwn(PLANS, plan)) return res.status(400).json({ error: 'Pick a plan.' });
      if (!ready) return res.status(403).json({ error: "This club isn't taking paid members yet." });
      // A plan is only for sale once the club has said what it includes.
      if (!String(club.perks?.[plan] ?? '').trim()) return res.status(403).json({ error: "This club doesn't offer that plan." });
      if (!(await db.doc(`clubs/${clubId}/members/${user.uid}`).get()).exists) {
        return res.status(403).json({ error: 'Join the club first.' });
      }
      if (membership?.active) return res.status(409).json({ error: 'You already have a plan at this club.' });

      const metadata = { uid: user.uid, clubId, plan };
      const session = await stripe.checkout.sessions.create({
        mode: 'subscription',
        line_items: [
          {
            quantity: 1,
            price_data: {
              currency: 'usd',
              unit_amount: PLANS[plan].cents,
              recurring: { interval: 'month' },
              product_data: { name: `${club.clubName || 'Club'} ${PLANS[plan].name} membership` },
            },
          },
        ],
        customer_email: user.email,
        metadata,
        subscription_data: {
          metadata,
          application_fee_percent: NOCTU_PERCENT,
          transfer_data: { destination: accountId },
        },
        success_url: `${site}/clubs/${clubId}?paid=1`,
        cancel_url: `${site}/clubs/${clubId}`,
      });
      return res.status(200).json({ url: session.url });
    }

    if (body.action === 'cancel' || body.action === 'resume') {
      if (!membership?.active) return res.status(400).json({ error: 'No active plan.' });
      const ending = body.action === 'cancel';
      await stripe.subscriptions.update(membership.subscriptionId, { cancel_at_period_end: ending });
      await membershipRef.set({ ending }, { merge: true });
      return res.status(200).json({ ok: true });
    }

    return res.status(400).json({ error: 'Unknown action.' });
  } catch (error) {
    console.error('payments failed:', error);
    return res.status(500).json({ error: 'Something went wrong with payments. Please try again.' });
  }
}
