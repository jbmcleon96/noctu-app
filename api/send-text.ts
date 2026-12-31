import type { VercelRequest, VercelResponse } from '@vercel/node';

// Sends club text messages through Twilio.
// Every database call uses the club owner's own sign-in, so the database rules decide what is allowed.
const DB = `${process.env.FIRESTORE_BASE || 'https://firestore.googleapis.com/v1'}/projects/velvetkey-98565/databases/(default)/documents`;
const MAX_RECIPIENTS = 200;
const MAX_LENGTH = 300;

type Fields = Record<string, any>;

function uidFrom(token: string): string {
  try {
    const payload = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString());
    const uid = String(payload.user_id || payload.sub || '');
    return /^[A-Za-z0-9_-]+$/.test(uid) ? uid : '';
  } catch {
    return '';
  }
}

// Twilio needs numbers like +19545550123.
function usNumber(value: string): string {
  const digits = value.replace(/\D/g, '');
  if (digits.length === 10) return `+1${digits}`;
  if (digits.length === 11 && digits.startsWith('1')) return `+${digits}`;
  return '';
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'GET' && req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const token = String(req.headers.authorization || '').replace(/^Bearer /, '');
  const clubId = uidFrom(token);
  if (!clubId) return res.status(401).json({ error: 'Please sign in again.' });

  const db = (path: string, init: RequestInit = {}) =>
    fetch(`${DB}/${path}`, { ...init, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' } });

  try {
    // Only the owner of this club can list its members, so this also checks the sign-in.
    const memberIds: string[] = [];
    const plans = new Map<string, string>();
    let page = '';
    do {
      const r = await db(`clubs/${clubId}/members?pageSize=300&mask.fieldPaths=points&mask.fieldPaths=subscription${page}`);
      if (!r.ok) return res.status(401).json({ error: 'Please sign in again.' });
      const data: any = await r.json();
      for (const d of data.documents ?? []) {
        const id = d.name.split('/').pop();
        memberIds.push(id);
        plans.set(id, d.fields?.subscription?.stringValue || 'free');
      }
      page = data.nextPageToken ? `&pageToken=${encodeURIComponent(data.nextPageToken)}` : '';
    } while (page);

    // Texting comes with the three founding spots.
    const spots = await Promise.all(
      ['1', '2', '3'].map(async (spot) => {
        const r = await db(`founding/${spot}`);
        return r.ok ? ((await r.json()) as any).fields?.clubId?.stringValue : '';
      })
    );
    // Carriers register each business separately, so every club texts from its own number.
    // TWILIO_NUMBERS looks like: clubId:+19545550123,otherClubId:+13055550123
    const { TWILIO_ACCOUNT_SID: sid, TWILIO_AUTH_TOKEN: secret, TWILIO_NUMBERS } = process.env;
    const from = (TWILIO_NUMBERS || '')
      .split(',')
      .map((pair) => pair.split(':').map((part) => part.trim()))
      .find(([id]) => id === clubId)?.[1];
    if (!spots.includes(clubId)) return res.status(200).json({ status: 'not-approved' });
    if (!sid || !secret || !from) return res.status(200).json({ status: 'not-set-up' });

    // Only guests who ticked the box for this club, using the number on their own account.
    const people: { id: string; name: string; phone: string }[] = [];
    for (let i = 0; i < memberIds.length; i += 20) {
      await Promise.all(
        memberIds.slice(i, i + 20).map(async (id) => {
          const r = await db(`users/${id}`);
          if (!r.ok) return;
          const f: Fields = ((await r.json()) as any).fields ?? {};
          const agreed = (f.smsClubs?.arrayValue?.values ?? []).some((v: Fields) => v.stringValue === clubId);
          const phone = usNumber(f.phone?.stringValue ?? '');
          if (agreed && phone) people.push({ id, phone, name: f.displayName?.stringValue || f.username?.stringValue || 'Member' });
        })
      );
    }
    people.sort((a, b) => a.name.localeCompare(b.name));

    if (req.method === 'GET') {
      return res.status(200).json({ status: 'ready', people: people.map(({ id, name }) => ({ id, name, plan: plans.get(id) })) });
    }

    const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body ?? {};
    const message = String(body.message ?? '').trim();
    if (!message || message.length > MAX_LENGTH) return res.status(400).json({ error: `Write a message up to ${MAX_LENGTH} characters.` });
    const chosen = new Set(Array.isArray(body.memberIds) ? body.memberIds.map(String) : []);
    const seen = new Set<string>();
    const recipients = people.filter((p) => chosen.has(p.id) && !seen.has(p.phone) && seen.add(p.phone));
    if (!recipients.length) return res.status(400).json({ error: 'Pick at least one guest.' });
    if (recipients.length > MAX_RECIPIENTS) return res.status(400).json({ error: `Send to ${MAX_RECIPIENTS} guests or fewer at a time.` });

    // Stops the same message going out twice from a double tap or a retry.
    const logPath = `clubs/${clubId}/bubbleBlasts`;
    const last: any = await (await db(`${logPath}?pageSize=1&orderBy=createdAt%20desc`)).json();
    const previous = last.documents?.[0]?.fields;
    if (previous && previous.message?.stringValue === message && Date.now() - Date.parse(previous.createdAt?.timestampValue) < 10 * 60_000) {
      return res.status(429).json({ error: 'You just sent that message. Wait 10 minutes to send it again.' });
    }
    const logged = await db(logPath, {
      method: 'POST',
      body: JSON.stringify({
        fields: {
          message: { stringValue: message },
          recipients: { integerValue: String(recipients.length) },
          createdAt: { timestampValue: new Date().toISOString() },
        },
      }),
    });
    if (!logged.ok) return res.status(500).json({ error: 'Could not start sending. Try again.' });

    const clubDoc: any = await (await db(`clubs/${clubId}`)).json();
    const clubName = clubDoc.fields?.clubName?.stringValue || 'Your club';
    const text = `${clubName}: ${message}\nReply STOP to opt out`;

    let sent = 0;
    for (let i = 0; i < recipients.length; i += 10) {
      await Promise.all(
        recipients.slice(i, i + 10).map(async ({ phone }) => {
          const r = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
            method: 'POST',
            headers: { Authorization: `Basic ${Buffer.from(`${sid}:${secret}`).toString('base64')}` },
            body: new URLSearchParams({ To: phone, Body: text, ...(from.startsWith('MG') ? { MessagingServiceSid: from } : { From: from }) }),
          });
          if (r.ok) sent++;
          else console.error('Twilio refused a message:', r.status, await r.text());
        })
      );
    }
    return res.status(200).json({ sent, failed: recipients.length - sent });
  } catch (error) {
    console.error('send-text failed:', error);
    return res.status(500).json({ error: 'Something went wrong. Check Twilio before sending again.' });
  }
}
