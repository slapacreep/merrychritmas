// The Nice List on Cloudflare: one Worker. Files in public/ are served straight from Cloudflare's network;
// this code only runs for:
//   POST /api/checkout       { fp, occ }          start a Stripe payment for a card's fingerprint
//   POST /api/link           { session_id, fp, id } once paid: a signature for that fingerprint, and the edit key
//                            (or { fp, id, owner }: the site's owner, sending free with the OWNER_CODE secret)
//   POST /api/owner          { code }             checks an owner code, so the owner's device can switch on owner mode
//   POST /api/owner/overview { code }             the owner's dashboard: every affiliate and what they are owed, and messages
//   POST /api/owner/paid     { code, aff, amount }  records a payout made by hand
//   POST /api/aff/join       { name, email, password, agree } a new affiliate: their link code and a dashboard key
//   POST /api/aff/login      { email, password }  signs in on this device: a dashboard key
//   POST /api/aff/logout     { key }              signs this device out
//   POST /api/aff/bank       { key, holder, sort, account } their payout details (stored locked with BANK_KEY)
//   POST /api/owner/open     { code, aff }      opens an affiliate's dashboard, or makes a log-in link to send them
//   POST /api/aff/password   { key, password }  sets a new password from inside the dashboard
//   POST /api/owner/report   { code }             the payments report (CSV): everyone owed, with their bank details
//   POST /api/aff/me         { key }              an affiliate's own dashboard
//   POST /api/aff/visit      { code }             counts a visit to an affiliate link (a number, nothing about the visitor)
//   POST /api/contact        { kind, name, email, body }  a message or suggestion for the owner
//   POST /api/stripe/webhook                      Stripe confirms a payment: records an affiliate's sale
//   POST /api/steps, /api/steps/list, /api/steps/count   check-ins on a shared itinerary or to-do list (locked text only)
//   GET|PUT|DELETE /api/file?id=&n=place|audio|voices|end   the card's locked photos, music, voices or final photo (PUT and DELETE need the edit key)
//   GET  /k/<occasion>       the card page; the card itself is after the # and never reaches this server
//   GET  /k/app.webmanifest  what an Android phone needs to keep a card on its Home Screen
//
// Privacy: the words, names and location never reach this server, in any form. Photos and music arrive locked with a key
// that only the link holds, and are deleted a year after upload (or last opening) by the bucket's lifecycle rule.
import { OCCASIONS, httpError, isOccasion, isFingerprint } from './card.js';
import { signFingerprint, publicKeys } from './signing.js';
import { createCheckout, paidSession, fromSession, oncePence, stripePost } from './payments.js';
import * as region from './region.js';
import * as aff from './affiliates.js';
import * as rsvp from './rsvp.js';
import * as steps from './steps.js';
import * as storage from './storage.js';
import * as note from './note.js';
import * as short from './short.js';
import * as tr from './translate.js';
import * as look from './lookup.js';
import * as team from './team.js';
import * as mystories from './mystories.js';
import * as circle from './circle.js';
import * as subs from './subs.js';
import * as plans from './plans.js';
import { sendMail, mailReady } from './mail.js';
import * as stars from './stars.js';
import { fontResponse } from './fonts.js';
import * as free from './free.js';
import * as chase from './chase.js';
import * as stats from './stats.js';
import { validId, validName, editKey, keyMatches, putFile, getFile, MAX_FILE } from './files.js';
import { secure, cspWith } from './security.js';
import { sameText } from './token.js';
import { downPage } from './down.js';
import { STUDIO, STUDIO_CARD } from '../studio/pages.js';

function money(pence, cur) {
  const c = (cur || 'gbp').toUpperCase();
  try { return new Intl.NumberFormat('en-GB', { style: 'currency', currency: c }).format(pence / 100); } catch (e) { return (pence / 100).toFixed(2) + ' ' + c; }
}

// The owner's code: a long random secret (npm run keys -- --owner). Too short, or not set, and owner mode is off.
function ownerMatches(env, code) {
  if (env.OWNER_MODE !== 'on') return false;   // owner mode is switched off (see OWNER-MODE-RESTORE.md)
  const real = env.OWNER_CODE || '';
  return real.length >= 24 && typeof code === 'string' && sameText(code, real);
}

// Answers from the API are never kept by a browser or a cache in between: some carry a plan's key or a signature.
const json = (status, body, extra) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...extra } });
const html = (status, body, extra) => new Response(body, { status, headers: { 'Content-Type': 'text/html; charset=utf-8', ...extra } });
const attr = s => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// The site's own address, for payment return pages.
const origin = (env, url) => (env.PUBLIC_URL || url.origin).replace(/\/+$/, '');

async function readJson(request) {
  const text = await request.text();
  if (text.length > 160 * 1024) throw httpError(413, 'That request is too large.');
  let v; try { v = JSON.parse(text || '{}'); } catch (err) { throw httpError(400, 'That could not be read. Please try again.'); }
  // Always an object: null, a number, text or a list would trip every route that reads a field from it.
  if (v === null || typeof v !== 'object' || Array.isArray(v)) throw httpError(400, 'That could not be read. Please try again.');
  return v;
}

// ---------- The card page: the same page for every card of an occasion ----------
let template = null;
async function page(env, url) {
  if (!template) {
    const r = await env.ASSETS.fetch(new Request(new URL('/', url)));
    // The home page's own description and preview tags make way for the card's.
    template = (await r.text()).replace(/\n?<meta (name="description"|property="og:[a-z:]+")[^>]*>/g, '');
  }
  return template;
}

// A short link's page is the same page; its preview shows the title the maker chose for the link.
async function cardPage(env, url, occ, named) {
  const o = named && named.title ? { ...OCCASIONS[occ], preview: named.title } : OCCASIONS[occ], site = origin(env, url);
  const desc = 'Tap to open.';
  const t = named ? named.shade : url.searchParams.get('t'), shade = Object.prototype.hasOwnProperty.call(SHADES, t) ? t : 'black';
  const meta = [
    '<title>' + attr(o.preview) + '</title>',
    '<meta name="description" content="' + attr(desc) + '">',
    '<meta property="og:type" content="website">',
    '<meta property="og:title" content="' + attr(o.preview) + '">',
    '<meta property="og:description" content="' + attr(desc) + '">',
    // The preview is the card's own shade with one star: the link says which shade (?t=), and nothing else about the card.
    '<meta property="og:image" content="' + attr(site + '/star-' + shade + '.png') + '">',
    '<meta name="theme-color" content="' + SHADES[shade] + '">',
    '<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">',
    '<meta name="twitter:card" content="summary_large_image">',
    '<meta name="robots" content="noindex">',
    '<meta name="referrer" content="no-referrer">',
    '<link rel="apple-touch-icon" href="/apple-touch-icon.png">',
    '<meta name="apple-mobile-web-app-capable" content="yes">',
    '<meta name="mobile-web-app-capable" content="yes">',
    '<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">',
    '<meta name="apple-mobile-web-app-title" content="' + attr(o.greeting) + '">'
  ].join('\n');
  // The public halves of the signing keys, so the phone can check the link is genuine, even offline.
  const cfgJs = 'window.NL_PUB = ' + JSON.stringify(await publicKeys(env)).replace(/</g, '\\u003c') + ';', cfg = '<script>' + cfgJs + '</script>\n';
  // This one script is added here, so its fingerprint joins the page's own in the CSP (src/security.js).
  const cfgHash = "'sha256-" + btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(cfgJs))))) + "'";
  const body = (await page(env, url))
    .replace(/<title>[^<]*<\/title>/, () => meta)
    .replace('<script id="nl-main">', () => cfg + '<script id="nl-main">');
  return html(200, body, { 'Cache-Control': 'public, max-age=300', 'Referrer-Policy': 'no-referrer', 'Content-Security-Policy': cspWith([cfgHash]) });
}

// The background of each shade, so a kept card opens on its own colour.
const SHADES = {
  deep: '#12291f', forest: '#173a2b', pine: '#3a4f45', berry: '#5c3a44', wine: '#350914', darkpink: '#7d1546',
  charcoal: '#333333', cream: '#f7f4ef', graphite: '#262626', porcelain: '#fafaf8', peony: '#e48aac', butter: '#f7e6a6', scarlet: '#a8102c', mulberry: '#4a2430', chestnut: '#7a4c3e', tan: '#c6a882', parchment: '#e8dcc0', slate: '#607e82', sagecream: '#8a9a86', darkgold: '#8a6a14', goldleaf: '#a8812a', truegold: '#c08f24', hotpink: '#ff3d97',
  champagne: '#d4af37', emerald: '#046307', navy: '#0b1d3a', burgundy: '#6b1d2f', plum: '#4a2e35', sage: '#8a9a86', dusty: '#c48b9f', taupe: '#b3a190', terracotta: '#c86d51',
  midnight: '#0e1a2f', midrose: '#2c4c9a', black: '#0b0b0d', blush: '#f6dcdd', mint: '#d6eee1', ocean: '#3a4a5c', sky: '#d5e3f1', white: '#f8f2dc',
  purple: '#47394f', gold: '#3b1b52', lemon: '#f8efc4', lilac: '#e4dbf3',
  green: '#1f4a37', blue: '#1f3954', red: '#5a0f28', violet: '#230b30', snow: '#ffffff', deepgold: '#3e2b19', richgold: '#775431', mutedgold: '#695949', sand: '#eadccc', deeporange: '#4b210c', richorange: '#9c491c', mutedorange: '#725140',
  apricot: '#fbdcc0', duckegg: '#d2e8e3', honeydew: '#e0f1d8', lavender: '#e3dbf4', marshmallow: '#fbeaf0', pistachio: '#dde9c8', rosemilk: '#f7ddda', seafoam: '#cfeee0', strawberry: '#f9ced6', vanilla: '#fcf4de', tmosaic: '#f6efe6', ttiles: '#f8f5ee', tquilt: '#f8f1e6', tknit: '#f8efe2', twashi: '#f8f2e8', tstitch: '#f9f3e8', gingham: '#fdf6e6',
  oat: '#efe8dc', buttermilk: '#f5e8c3', peach: '#f5d9c8', mist: '#dde5e8', cwhite: '#fffdfa', cpink: '#efa3bf', cred: '#cf5158', ccoral: '#f39a86', corange: '#f3aa66', cyellow: '#f7d678', cgreen: '#4c8a62', cteal: '#34807f', cblue: '#4577b4', cnavy: '#33466b', cpurple: '#7a62ae', cgrey: '#737985', cblack: '#38323a', clay: '#98583f', denim: '#4d6a82', olive: '#5f6748', cocoa: '#5b473c'
};
// Only the occasion, the shade and a short local id: nothing that says who the card is for.
function manifest(url) {
  const occ = url.searchParams.get('o'), id = url.searchParams.get('i') || '';
  if (!isOccasion(occ) || !/^[0-9a-f]{16}$/.test(id)) return json(404, { error: 'Unknown card.' });
  const bg = SHADES[url.searchParams.get('t')] || SHADES.black, start = '/k/' + occ + '?i=' + id;
  return new Response(JSON.stringify({
    name: OCCASIONS[occ].greeting, short_name: OCCASIONS[occ].greeting.slice(0, 15),
    id: start, start_url: start, scope: '/k/', display: 'standalone', background_color: bg, theme_color: bg,
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any maskable' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' }
    ]
  }), { headers: { 'Content-Type': 'application/manifest+json', 'Cache-Control': 'public, max-age=86400' } });
}

// ---------- The API ----------
async function api(env, request, url) {
  const route = url.pathname.slice(5), method = request.method;
  if (route === 'checkout' && method === 'POST') {
    const body = await readJson(request);
    const kind = body.kind === 'once' || body.kind === 'plan' ? body.kind : '';
    if (kind === 'plan') body.fp = 'plan';
    if (!isFingerprint(body.fp) && kind !== 'plan') throw httpError(400, 'Your card could not be read. Please try again.');
    const occ = isOccasion(body.occ) ? body.occ : 'other';
    // A sale through an affiliate's link carries their code to Stripe, with their share, so it can be counted.
    const ref = aff.validCode(body.ref) && await aff.exists(env, body.ref) ? body.ref : undefined;
    const one = plans.tierFor(env, body.tier), qty = kind === 'once' ? 1 : plans.goodQty(env, one.term, body.qty), tier = plans.tierFor(env, body.tier, qty), pence = kind === 'once' ? oncePence(env) : one.pence;
    // Each country pays in its own currency, at a price that suits it. A country that is not known pays the British price.
    // A pack is priced from the one plan's price in that currency, exactly as the page works it out.
    const price = env.REGIONAL === '0' ? undefined : region.localPence(env, region.countryOf(request, env), pence);
    if (price && qty > 1) price.pence = plans.packPence(env, one.term, price.pence, qty);
    const commission = ref ? money(Math.round((price ? price.pence : kind === 'once' ? pence : tier.pence) * aff.share(env)), price ? price.currency : env.CURRENCY) + ' (' + Math.round(aff.share(env) * 100) + '%)' : undefined;
    if (!validId(body.pid)) throw httpError(400, 'Your card could not be read. Please try again.');
    return json(200, await createCheckout(env, { fingerprint: body.fp, title: kind === 'plan' ? 'Always Yours plan' : OCCASIONS[occ].item, origin: origin(env, url), affiliate: ref, commission, pid: body.pid, tier, kind, occ, price, ...stats.geo(request) }));
  }
  if (route === 'plans' && method === 'GET') {
    // The prices for where this visitor is: the same plans, in their own currency, at a price that suits their country.
    const cc = region.countryOf(request, env), loc = p => env.REGIONAL === '0' ? { currency: (env.CURRENCY || 'gbp').toLowerCase(), pence: p } : region.localPence(env, cc, p);
    const once = loc(oncePence(env));
    return json(200, { steps: plans.steps(env), tiers: plans.tiers(env).map(t => ({ ...t, pence: loc(t.pence).pence })), once: { pence: once.pence }, currency: once.currency, country: cc });
  }
  if (route === 'free' && method === 'GET') return json(200, { on: await free.open(env) });
  if (route === 'link' && method === 'POST') {
    const body = await readJson(request);
    if (!isFingerprint(body.fp) || !validId(body.id)) throw httpError(400, 'Your card could not be read. Please try again.');
    // A free keepsake: signed as free, with no key to store files and none to collect replies.
    if (body.free === true) { await free.allow(env, request); await stats.record(env, { kind: 'free', occ: isOccasion(body.occ) ? body.occ : 'other', ...stats.geo(request) }); return json(200, { sig: await free.signFree(env, body.fp), free: true }); }
    let plan, once = false;
    if (body.owner !== undefined) {
      if (!ownerMatches(env, body.owner)) throw httpError(403, 'That owner code is not right.');
      await storage.note(env, body.id, 'owner');
    } else if (body.pkey !== undefined) {
      // A send on a plan this phone already holds.
      if (!await plans.holds(env, body.pid, body.pkey)) throw httpError(403, 'This plan could not be found on this phone.');
      plan = await plans.use(env, body.pid, body.id);
    } else {
      if (!validId(body.pid)) throw httpError(400, 'Your card could not be read. Please try again.');
      const paid = await paidSession(env, { sessionId: body.session_id, fingerprint: body.fp });
      if (!paid || (!paid.test && paid.pid !== body.pid)) throw httpError(402, 'We could not confirm the payment for this card. If you were charged, reply to your receipt and we will sort it out.');
      // The affiliate's sale, if the webhook has not already counted it. In test mode the page says who referred it;
      // on the live site only Stripe's record counts.
      const code = paid.test ? body.ref : paid.affiliate;
      if (code) await aff.recordSale(env, { sessionId: paid.id, code, amount: paid.base ?? paid.amount, currency: paid.base == null ? paid.currency : 'gbp' }).catch(err => console.error(err));
      // The first payment opens the plan; this keepsake is its first send.
      // A one-off card is paid for by itself: it opens no plan and uses no send.
      if (paid.test) await stats.record(env, { kind: body.once === true ? 'once' : 'card', occ: isOccasion(body.occ) ? body.occ : 'other', amount: paid.base ?? paid.amount, sid: paid.id, ...stats.geo(request) });
      if (paid.kind === 'once' || (paid.test && body.once === true)) { once = true; await storage.note(env, body.id, paid.id); } // a one-off card: its payment is noted, so its storage can be counted
      else { await plans.open(env, body.pid, paid.sub, Date.now(), null, paid.cap || (paid.test ? plans.tierFor(env, body.term, body.qty).sends : 0), paid.email || (paid.test ? body.email : ''), paid.term || (paid.test ? body.term : '')); plan = await plans.use(env, body.pid, body.id); }
    }
    return json(200, { sig: await signFingerprint(env, body.fp), key: await editKey(env, body.id), rk: await rsvp.hostKey(env, body.fp), plan, once });
  }
  // The plan held on this phone: whether it runs, and how many sends are left this year.
  // The plan bought on its own, with no card yet: claimed once paid, and held on this phone from then on.
  if (route === 'plan/claim' && method === 'POST') {
    const body = await readJson(request);
    if (!validId(body.pid)) throw httpError(400, 'Your plan could not be read. Please try again.');
    const paid = await paidSession(env, { sessionId: body.session_id, fingerprint: 'plan' });
    if (!paid || (!paid.test && (paid.pid !== body.pid || paid.kind !== 'plan'))) throw httpError(402, 'We could not confirm the payment. If you were charged, reply to your receipt and we will sort it out.');
    const code = paid.test ? body.ref : paid.affiliate;
    if (code) await aff.recordSale(env, { sessionId: paid.id, code, amount: paid.base ?? paid.amount, currency: paid.base == null ? paid.currency : 'gbp' }).catch(err => console.error(err));
    await plans.open(env, body.pid, paid.sub, Date.now(), null, paid.cap || (paid.test ? plans.tierFor(env, body.term, body.qty).sends : 0), paid.email || (paid.test ? body.email : ''), paid.term || (paid.test ? body.term : ''));
    return json(200, { plan: { key: await plans.planKey(env, body.pid), ...(await plans.status(env, body.pid)) } });
  }
  // Back on a new phone: the email paid with is sent a link, good once for fifteen minutes in the browser that asked.
  // The reply is the same whether or not a plan was found.
  if (route === 'plan/signin' && method === 'POST') {
    const body = await readJson(request), test = !env.STRIPE_SECRET_KEY && env.ALLOW_FREE === '1';
    if (!test && !mailReady(env)) throw httpError(503, 'Signing in by email is not switched on yet.');
    const to = plans.cleanEmail(body.email);
    const link = await plans.askSignin(env, body.email, body.bind, origin(env, url), l => test && !mailReady(env) ? null : sendMail(env, { to,
      subject: 'Your Always Yours sign-in link',
      text: 'Tap this link to get your plan back. It works once, for 15 minutes, in the browser you asked from:\n\n' + l + '\n\nIf you did not ask for this, you can ignore it. Nothing will change.\n\nAlways yours,',
      html: '<p>Tap the link to get your plan back. It works once, for 15 minutes, in the browser you asked from.</p><p><a href="' + l + '">Sign in to Always Yours</a></p><p>If you did not ask for this, you can ignore it. Nothing will change.</p><p>Always yours,</p>' }));
    return json(200, test && link ? { ok: true, dev: link } : { ok: true });
  }
  if (route === 'plan/signin/use' && method === 'POST') {
    const body = await readJson(request);
    return json(200, { plan: await plans.useSignin(env, body.token, body.bind) });
  }
  if (route === 'plan' && method === 'POST') {
    const body = await readJson(request);
    if (!await plans.holds(env, body.pid, body.key)) throw httpError(403, 'This plan could not be found on this phone.');
    return json(200, await plans.status(env, body.pid));
  }
  // Cancelling: free, here in a tap, and confirmed by email when Stripe has one for the plan.
  if (route === 'plan/cancel' && method === 'POST') {
    const body = await readJson(request);
    if (!await plans.holds(env, body.pid, body.key)) throw httpError(403, 'This plan could not be found on this phone.');
    const r = await plans.cancel(env, body.pid, body.how);
    if (r.email && mailReady(env) && body.how !== 'quote') {
      const when = new Date(r.ends).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }), back = r.back ? money(r.back, r.currency) : '';
      const line = body.how === 'keep' ? 'Your plan carries on. Nothing has changed.' : body.how === 'end' ? 'Your plan is cancelled. It runs until ' + when + ', then stops. You will not be charged again.' : 'Your plan is cancelled and has stopped today.' + (back ? ' ' + back + ' is on its way back to your card.' : '');
      await sendMail(env, { to: r.email, subject: body.how === 'keep' ? 'Your Always Yours plan carries on' : 'Your Always Yours plan is cancelled', text: line + '\n\nEverything you have sent stays exactly as it is.\n\nAlways yours,', html: '<p>' + line + '</p><p>Everything you have sent stays exactly as it is.</p><p>Always yours,</p>' }).catch(err => console.error('Cancel email', err && err.message));
    }
    return json(200, { ...(await plans.status(env, body.pid)), ends: r.ends, back: r.back, currency: r.currency });
  }
  if (route === 'plan/manage' && method === 'POST') {
    const body = await readJson(request);
    if (!await plans.holds(env, body.pid, body.key)) throw httpError(403, 'This plan could not be found on this phone.');
    return json(200, await plans.portal(env, body.pid, origin(env, url) + '/'));
  }
  // A keepsake sent on a plan, changed: a signature for its new fingerprint, given only to whoever holds its
  // edit key and only while the subscription runs.
  if (route === 'update' && method === 'POST') {
    const body = await readJson(request);
    if (!isFingerprint(body.fp) || !validId(body.id) || typeof body.key !== 'string' || !sameText(body.key, await editKey(env, body.id))) throw httpError(403, 'This keepsake cannot be changed from here.');
    if (!await subs.active(env, body.id)) throw httpError(402, 'Your plan has ended. What you have sent stays as it is.');
    return json(200, { sig: await signFingerprint(env, body.fp), rk: await rsvp.hostKey(env, body.fp) });
  }
  if (route === 'short/update' && method === 'POST') {
    const body = await readJson(request);
    if (!validId(body.card) || typeof body.key !== 'string' || !sameText(body.key, await editKey(env, body.card))) throw httpError(403, 'This keepsake cannot be changed from here.');
    if (!await subs.active(env, body.card)) throw httpError(402, 'Your plan has ended. What you have sent stays as it is.');
    const done = await short.update(env, body);
    // Those who asked to be told of new stars hear of it now.
    await stars.changed(env, body.sid).catch(err => console.error(err));
    return json(200, done);
  }
  if (route === 'star/sub' && method === 'POST') return json(200, await stars.subscribe(env, await readJson(request)));
  if (route === 'star/stop' && method === 'POST') return json(200, await stars.stop(env, await readJson(request)));
  if (route === 'short/ver' && method === 'POST') return json(200, await short.ver(env, await readJson(request)));
  if (route === 'rsvp' && method === 'POST') {
    const body = await readJson(request), done = await rsvp.reply(env, body);
    await chase.forget(env, body.fp, body.gid); // they have replied: no more reminders
    await rsvp.notifyHost(env, body.fp).catch(err => console.error(err)); // and the host is told, if they asked
    return json(200, done);
  }
  if (route === 'steps' && method === 'POST') {
    const body = await readJson(request), done = await steps.check(env, body);
    // The sender is told once, when this person has finished the whole list (their phone says so: the list itself is locked text here).
    if (body.fin === true) await rsvp.notifyHost(env, body.fp).catch(err => console.error(err));
    return json(200, done);
  }
  if (route === 'steps/list' && method === 'POST') return json(200, await steps.list(env, await readJson(request)));
  if (route === 'steps/count' && method === 'POST') return json(200, await steps.count(env, await readJson(request)));
  if (route === 'rsvp/seats' && method === 'POST') return json(200, await rsvp.seats(env, await readJson(request)));
  if (route === 'rsvp/count' && method === 'POST') return json(200, await rsvp.count(env, await readJson(request)));
  if (route === 'rsvp/watch' && method === 'POST') return json(200, await rsvp.watch(env, await readJson(request)));
  if (route === 'push/key' && method === 'GET') return json(200, chase.publicKey(env));
  if (route === 'push/sub' && method === 'POST') return json(200, await chase.subscribe(env, await readJson(request)));
  if (route === 'push/stop' && method === 'POST') return json(200, await chase.stop(env, await readJson(request)));
  if (route === 'rsvp/list' && method === 'POST') return json(200, await rsvp.list(env, await readJson(request)));
  if (route === 'note' && method === 'POST') return json(200, await note.post(env, await readJson(request)));
  if (route === 'note/get' && method === 'POST') return json(200, await note.get(env, await readJson(request)));
  if (route === 'short' && method === 'POST') {
    const body = await readJson(request);
    // A keepsake that can be changed later ties its short link to itself, proved by its edit key.
    const card = validId(body.card) && typeof body.key === 'string' && sameText(body.key, await editKey(env, body.card)) ? body.card : '';
    return json(200, await short.create(env, body, card));
  }
  if (route === 'short/get' && method === 'POST') return json(200, await short.get(env, await readJson(request)));
  // The sender's own words, put into another language (and checked), when they change the card's language.
  // A circle: its members post what they have completed (locked) and read each other's.
  if (route === 'circle/post' && method === 'POST') return json(200, await circle.post(env, await readJson(request)));
  if (route === 'circle/feed' && method === 'POST') return json(200, await circle.feed(env, await readJson(request)));
  if (route === 'stories/save' && method === 'POST') return json(200, await mystories.save(env, await readJson(request)));
  if (route === 'stories/get' && method === 'POST') return json(200, await mystories.get(env, await readJson(request)));
  // Workplaces: seats paid for by the month, and what a company's people share.
  if (route.startsWith('team/') && method === 'POST') {
    const body = await readJson(request);
    if (route === 'team/checkout') return json(200, await team.checkout(env, body, origin(env, url), (path, f) => stripePost(env, path, f)));
    if (route === 'team/claim') {
      const paid = await paidSession(env, { sessionId: body.session_id, fingerprint: 'team' });
      if (!paid || (!paid.test && (paid.kind !== 'team' || paid.team !== body.tid))) throw httpError(402, 'We could not confirm the payment. If you were charged, reply to your receipt and we will sort it out.');
      const made = await team.open(env, body.tid, paid.test ? team.goodSeats(body.seats) || team.MIN_SEATS : paid.seats, paid.sub);
      return json(200, paid.again ? { tid: made.tid } : made);
    }
    const go = { join: team.join, sync: team.sync, put: team.put, del: team.del, brand: team.brand, rename: team.rename, invite: team.invite, member: team.member, seats: team.seats, cancel: team.cancel }[route.slice(5)];
    if (go) return json(200, await go(env, body));
    if (route === 'team/portal') return json(200, await team.portal(env, body, origin(env, url) + '/'));
  }
  // Exchange rates, and the meaning of a word.
  if (route === 'rates' && method === 'GET') return json(200, await look.rates());
  if (route === 'define' && method === 'GET') return json(200, await look.define(url.searchParams.get('w')));
  if (route === 'translate' && method === 'POST') return json(200, await tr.translate(env, await readJson(request)));
  if (route === 'stripe/webhook' && method === 'POST') {
    const event = await aff.stripeEvent(env, request);
    const s = event.data && event.data.object;
    if ((event.type === 'customer.subscription.updated' || event.type === 'customer.subscription.deleted') && s) { await plans.fromStripe(env, s); await team.fromStripe(env, s); }
    if ((event.type === 'checkout.session.completed' || event.type === 'checkout.session.async_payment_succeeded') && s && s.payment_status === 'paid') {
      const p = fromSession(s);
      const m = s.metadata || {};
      await stats.record(env, { kind: p.kind === 'once' ? 'once' : p.kind === 'plan' || p.kind === 'team' ? 'plan' : 'card', occ: m.occ, tier: m.cap || '', seg: 'p', amount: p.base ?? p.amount, cc: m.cc, rg: m.rg, sid: p.id });
      // Seats paid for, even if the buyer's browser closed before it came back.
      if (p.kind === 'team' && p.team && p.seats) await team.open(env, p.team, p.seats, p.sub);
      if (p.affiliate) await aff.recordSale(env, { sessionId: p.id, code: p.affiliate, amount: p.base ?? p.amount, currency: p.base == null ? p.currency : 'gbp' });
    }
    // Every renewal counts for the affiliate too, for as long as the customer they brought keeps paying.
    if (event.type === 'invoice.paid' && s && s.billing_reason === 'subscription_cycle' && s.amount_paid > 0) {
      const md = (s.subscription_details && s.subscription_details.metadata) || (s.parent && s.parent.subscription_details && s.parent.subscription_details.metadata) || {};
      const base = region.toBase(undefined, s.amount_paid, s.currency);
      if (md.affiliate) await aff.recordSale(env, { sessionId: s.id, code: md.affiliate, amount: base ?? s.amount_paid, currency: base == null ? s.currency : 'gbp' });
    }
    return json(200, { received: true });
  }
  // A business enquiry: only the industry, counted.
  // Unsend: the sender takes a card or invitation back. Only whoever holds its host key (given to the sender alone
  // when the link was made) can do it. From then on the link opens to a short note that it was unsent.
  if (route === 'unsend' && method === 'POST') {
    const body = await readJson(request);
    if (!isFingerprint(body.fp) || typeof body.key !== 'string' || !sameText(body.key, await rsvp.hostKey(env, body.fp))) throw httpError(403, 'This cannot be unsent from here.');
    if (!env.DB) throw httpError(503, 'Unsend is not switched on yet.');
    await env.DB.prepare('INSERT OR IGNORE INTO unsent (fp, at) VALUES (?, ?)').bind(body.fp, Date.now()).run();
    return json(200, { ok: true });
  }
  if (route === 'gone' && method === 'POST') {
    const body = await readJson(request);
    if (!isFingerprint(body.fp) || !env.DB) return json(200, { gone: false });
    let row = null; try { row = await env.DB.prepare('SELECT 1 AS x FROM unsent WHERE fp = ?').bind(body.fp).first(); } catch (err) {}
    return json(200, { gone: !!row });
  }
  if (route === 'stat' && method === 'POST') {
    const body = await readJson(request);
    if (body.k === 'enquiry') await stats.record(env, { kind: 'enquiry', occ: String(body.ind || '').slice(0, 16), seg: 'b', ...stats.geo(request) });
    return json(200, { ok: true });
  }
  if (route === 'aff/join' && method === 'POST') return json(200, await aff.join(env, await readJson(request)));
  if (route === 'aff/me' && method === 'POST') return json(200, await aff.dashboard(env, (await readJson(request)).key));
  if (route === 'aff/login' && method === 'POST') return json(200, await aff.login(env, await readJson(request)));
  if (route === 'aff/logout' && method === 'POST') { await aff.logout(env, (await readJson(request)).key); return json(200, { ok: true }); }
  if (route === 'aff/password' && method === 'POST') return json(200, await aff.setPassword(env, await readJson(request)));
  if (route === 'aff/bank' && method === 'POST') return json(200, await aff.setBank(env, await readJson(request)));
  if (route === 'aff/visit' && method === 'POST') { await aff.visit(env, (await readJson(request)).code).catch(() => {}); return json(200, { ok: true }); }
  if (route === 'contact' && method === 'POST') { await aff.saveMessage(env, await readJson(request)); return json(200, { ok: true }); }
  if (route.startsWith('owner/') && method === 'POST') {
    const body = await readJson(request);
    if (!ownerMatches(env, body.code)) throw httpError(403, 'That code is not right.');
    if (route === 'owner/overview') return json(200, await aff.overview(env));
    if (route === 'owner/stats') return json(200, await stats.ownerReport(env, body));
    if (route === 'owner/storage') return json(200, await storage.report(env));
    if (route === 'owner/storage.csv') return new Response(storage.csv(await storage.report(env)), { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="storage-by-customer.csv"', 'Cache-Control': 'no-store' } });
    if (route === 'owner/report') return new Response(await aff.report(env), { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="affiliate-payments.csv"', 'Cache-Control': 'no-store' } });
    if (route === 'owner/open') return json(200, await aff.ownerOpen(env, body.aff));
    if (route === 'owner/paid') return json(200, await aff.markPaid(env, { code: body.aff, amount: body.amount, note: body.note }));
    if (route === 'owner/delete-message') { await aff.deleteMessage(env, body.id); return json(200, { ok: true }); }
  }
  if (route === 'owner' && method === 'POST') {
    const body = await readJson(request);
    if (!ownerMatches(env, body.code)) throw httpError(403, 'That code is not right.');
    return json(200, { ok: true });
  }
  if (route === 'file') {
    const id = url.searchParams.get('id'), name = url.searchParams.get('n');
    if (!validId(id) || !validName(name)) return json(404, { error: 'No file.' });
    if (method === 'GET') {
      const obj = await getFile(env, id, name);
      if (!obj) return json(404, { error: 'No file.' }, { 'Cache-Control': 'no-store' });
      return new Response(obj.body, { headers: { 'Content-Type': 'application/octet-stream', 'Cache-Control': 'private, no-cache' } });
    }
    if (method !== 'PUT' && method !== 'DELETE') return json(405, { error: 'Use GET, PUT or DELETE.' });
    if (!(await keyMatches(env, id, url.searchParams.get('key')))) throw httpError(403, "Only the buyer's browser can change this.");
    if (method === 'DELETE') { await putFile(env, id, name, null); return json(200, { ok: true }); }
    // The size must be stated before anything is read, so an endless upload is turned away at once.
    const size = request.headers.get('content-length');
    if (size === null || !/^\d+$/.test(size)) throw httpError(411, 'Please try the upload again.');
    if (+size > MAX_FILE) throw httpError(413, 'That file is too big. Try a shorter clip.');
    await putFile(env, id, name, await request.arrayBuffer());
    return json(200, { ok: true });
  }
  return json(404, { error: 'Not found.' });
}

function notFound() {
  return '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">' +
    '<title>This card could not be opened</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#12291f;color:#f6ecd2;' +
    'font-family:Georgia,serif;text-align:center;padding:24px}h1{font-weight:500;font-style:italic;font-size:2rem;margin:0 0 12px}p{font-family:system-ui,sans-serif;opacity:.85;max-width:30ch;margin:0 auto}</style>' +
    '</head><body><div><h1>This card could not be opened</h1><p>The link may have been cut short when it was copied. Ask the sender to send it again.</p></div></body></html>';
}

// The trailer studio: the owner's private page for recording trailers. The browser asks for a password
// (any user name, and the OWNER_CODE secret as the password). Without OWNER_CODE set, it does not exist.
function studio(env, request, url) {
  if (url.pathname === '/studio') return new Response(null, { status: 301, headers: { Location: '/studio/' } });
  const m = /^Basic\s+([A-Za-z0-9+/=]+)$/.exec(request.headers.get('Authorization') || '');
  let pass = '';
  try { if (m) pass = atob(m[1]).split(':').slice(1).join(':'); } catch (e) {}
  if (!ownerMatches(env, pass)) {
    return new Response('Owner only.', { status: 401, headers: { 'WWW-Authenticate': 'Basic realm="Always Yours studio", charset="UTF-8"', 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } });
  }
  const page = url.pathname === '/studio/card.html' ? STUDIO_CARD : STUDIO;
  return new Response(page, { headers: {
    'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow',
    // The studio shows the card in a frame of its own and records this tab, so it relaxes just those two rules.
    'Content-Security-Policy': "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; media-src 'self' data: blob: mediastream:; connect-src 'self' data: blob:; worker-src 'self' blob: data:; frame-src 'self'; frame-ancestors 'self'; object-src 'none'; base-uri 'none'; form-action 'none'",
    'X-Frame-Options': 'SAMEORIGIN',
    'Permissions-Policy': 'camera=(), geolocation=(), microphone=(), payment=(), usb=(), display-capture=(self), autoplay=(self)'
  } });
}

export default {
  async fetch(request, env) {
    // Whatever goes wrong, a visitor never sees a broken page: only the quiet black one that says we will be back.
    const page = request.method === 'GET' && !new URL(request.url).pathname.startsWith('/api/');
    try {
      if (page && env.MAINTENANCE === '1' && !/\.(js|css|json|png|jpg|svg|ico|woff2|webmanifest|txt|xml)$/.test(new URL(request.url).pathname)) return secure(downPage(request));
      return secure(await route(request, env));
    } catch (err) {
      console.error(err && err.stack || err);
      return page ? downPage(request) : new Response(JSON.stringify({ error: 'Something went wrong. Please try again.' }), { status: 500, headers: { 'content-type': 'application/json' } });
    }
  },
  // The timer (see [triggers] in wrangler.toml): reminds guests who asked to be reminded and have not yet replied.
  async scheduled(event, env, ctx) {
    ctx.waitUntil(chase.run(env));
    // And tells those who asked when a new star has arrived, or when the day is coming round.
    ctx.waitUntil(stars.run(env));
    // And clears away circle updates older than three months.
    ctx.waitUntil(circle.sweep(env));
    ctx.waitUntil(team.sweep(env));
  }
};

// A flood from one address is slowed down, for the forms anyone can send. It is kept in memory, per server, and forgotten
// within a minute: nothing about a visitor is stored. (Cloudflare's own rate-limiting rules, in the dashboard, add a second
// wall in front of this one; see README.)
const HITS = new Map();
const OPEN_FORMS = /^\/api\/(translate|plan\/signin|contact|aff\/join|aff\/login|owner\/open|note|stat|stories|star\/sub|push\/sub|short|rsvp|steps|circle)/;
function throttled(request, env, url) {
  if (request.method === 'GET' || request.method === 'HEAD' || (env && env.ALLOW_FREE === '1' && !env.STRIPE_SECRET_KEY) || url.pathname === '/api/stripe/webhook') return false;
  const ip = request.headers.get('cf-connecting-ip') || 'x', open = OPEN_FORMS.test(url.pathname), now = Math.floor(Date.now() / 60000);
  const k = ip + (open ? '|f' : '|a'); let h = HITS.get(k);
  if (!h || h.m !== now) { if (HITS.size > 5000) HITS.clear(); h = { m: now, n: 0 }; HITS.set(k, h); }
  return ++h.n > (open ? 60 : 180);
}

async function route(request, env) {
    const url = new URL(request.url);
    try {
      if (url.pathname.startsWith('/api/') && throttled(request, env, url)) return json(429, { error: 'Too many requests. Please wait a minute and try again.' });
      if (url.pathname.startsWith('/api/')) return await api(env, request, url);
      if (url.pathname === '/studio' || url.pathname === '/studio/' || url.pathname === '/studio/card.html') return studio(env, request, url);
      const fnt = url.pathname.match(/^\/font\/([a-z0-9-]{1,60})\.woff2$/);
      if (fnt && request.method === 'GET') return await fontResponse(request, fnt[1]);
      if (url.pathname === '/k/app.webmanifest') return manifest(url);
      const k = url.pathname.match(/^\/k\/([a-z]+)\/?$/);
      if (k && isOccasion(k[1])) return await cardPage(env, url, k[1]);
      if (url.pathname.startsWith('/k/')) return html(404, notFound());
      // A short link:  /<words-of-the-title>/<id> . Anything else of that shape is an ordinary page.
      const sl = request.method === 'GET' && url.pathname.match(/^\/[a-z0-9-]{1,60}\/([A-Za-z0-9]{8})\/?$/);
      if (sl) { const row = await short.meta(env, sl[1]); if (row && isOccasion(row.occ)) return await cardPage(env, url, row.occ, row); }
      return env.ASSETS.fetch(request);
    } catch (err) {
      const status = err.status || 500;
      if (status >= 500) console.error(err && err.stack || err);
      if (status >= 500 && request.method === 'GET' && !url.pathname.startsWith('/api/')) return downPage(request);
      return json(status, { error: status >= 500 && !err.status ? 'Something went wrong. Please try again.' : err.message });
    }
}
