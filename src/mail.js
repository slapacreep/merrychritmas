// Sending an email. Cloudflare's own sender is used when the Worker has the binding (EMAIL), otherwise Resend when
// RESEND_API_KEY is set. Nothing is sent from here that holds a card: only sign-in links.
import { httpError } from './card.js';
export const mailReady = env => !!(env.EMAIL || env.SEND_EMAIL || env.RESEND_API_KEY);
export async function sendMail(env, { to, subject, text, html }) {
  const from = env.MAIL_FROM || 'Always Yours <hello@alwaysyours.io>';
  const m = /^\s*(?:(.*?)\s*)?<([^>]+)>\s*$/.exec(from), fromObj = m ? { email: m[2], name: m[1] || 'Always Yours' } : { email: from.trim(), name: 'Always Yours' };
  const cf = env.EMAIL || env.SEND_EMAIL;
  if (cf && typeof cf.send === 'function') {
    try { await cf.send({ to: [{ email: to }], from: fromObj, subject, text, html }); return true; }
    catch (err) { console.error('Cloudflare email failed', err && err.message); if (!env.RESEND_API_KEY) throw httpError(502, 'The email could not be sent. Please try again in a moment.'); }
  }
  if (env.RESEND_API_KEY) {
    const res = await fetch('https://api.resend.com/emails', { method: 'POST',
      headers: { Authorization: 'Bearer ' + env.RESEND_API_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from, to: [to], subject, text, html }),
      signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(9000) : undefined }).catch(() => null);
    if (res && res.ok) return true;
    console.error('Resend failed', res && res.status);
  }
  throw httpError(502, 'The email could not be sent. Please try again in a moment.');
}
