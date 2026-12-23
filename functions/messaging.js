import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { logger } from 'firebase-functions';
import { defineSecret } from 'firebase-functions/params';
import crypto from 'node:crypto';
import nodemailer from 'nodemailer';
import * as webpush from 'web-push';

const db = () => getFirestore();
export const SMTP_URL = defineSecret('SMTP_URL');
export const CONTACT_EMAIL = 'pionniermodeste@gmail.com';
export const TEAM = "Let's Work";
export const siteUrl = () => (process.env.SITE_URL || 'https://marketday-benin.prudencegohoungo7.workers.dev').replace(/\/$/, '');

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ---------------------------------------------------------------- e-mail
/** Mise en page commune. `paragraphs` : textes ; `list` : points ; `rows` : tableau [libellé, valeur] ; `code` : code de confirmation. */
export function emailHtml({ title, paragraphs = [], list = [], rows = [], code, cta, after = [] }) {
  const fr = (t) => esc(t).replace(/ ([:;!?»])/g, '&nbsp;$1').replace(/« /g, '«&nbsp;');
  const p = (t) => `<p style="color:#1f1a14;font-size:16px;line-height:1.6;margin:0 0 14px">${fr(t).replace(/\n/g, '<br>')}</p>`;
  return `<!doctype html><html lang="fr"><body style="margin:0;background:#fbf6ec;padding:24px 12px;font-family:Arial,Helvetica,sans-serif">
<div style="max-width:540px;margin:auto;background:#fff;border:1px solid #e6dac4;border-radius:16px;overflow:hidden">
  <div style="background:#0e7a4b;color:#fff;padding:18px 24px;font-size:20px;font-weight:bold">${esc(TEAM)}</div>
  <div style="padding:24px">
    <h1 style="color:#0e7a4b;font-size:21px;margin:0 0 16px">${esc(title)}</h1>
    ${paragraphs.map(p).join('')}
    ${code ? `<div style="font-size:34px;letter-spacing:8px;font-weight:bold;text-align:center;background:#dff1e7;color:#0b5c39;border-radius:12px;padding:18px 8px;margin:0 0 16px">${esc(code)}</div>` : ''}
    ${rows.length ? `<table style="width:100%;border-collapse:collapse;margin:0 0 16px;font-size:15px;color:#1f1a14">${rows.map(([k, v]) => `<tr><td style="padding:8px 0;border-bottom:1px solid #eee;color:#6b5f50">${esc(k)}</td><td style="padding:8px 0;border-bottom:1px solid #eee;text-align:right;font-weight:bold">${esc(v)}</td></tr>`).join('')}</table>` : ''}
    ${list.length ? `<ul style="color:#1f1a14;font-size:16px;line-height:1.6;padding-left:20px;margin:0 0 16px">${list.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>` : ''}
    ${cta ? `<p style="margin:20px 0"><a href="${esc(siteUrl() + cta.path)}" style="display:inline-block;background:#0e7a4b;color:#fff;padding:13px 22px;border-radius:999px;text-decoration:none;font-weight:bold">${esc(cta.label)}</a></p>` : ''}
    ${after.map(p).join('')}
  </div>
  <div style="padding:16px 24px;background:#f3ead8;color:#6b5f50;font-size:12px;line-height:1.5">L'équipe ${esc(TEAM)}<br>Une question ? <a href="mailto:${CONTACT_EMAIL}" style="color:#0e7a4b">${CONTACT_EMAIL}</a></div>
</div></body></html>`;
}
export const emailText = ({ title, paragraphs = [], list = [], rows = [], code, cta, after = [] }) =>
  [title, ...paragraphs, code, ...rows.map(([k, v]) => `${k} : ${v}`), ...list.map((l) => `- ${l}`), cta && `${cta.label} : ${siteUrl()}${cta.path}`, ...after, `L'équipe ${TEAM} - ${CONTACT_EMAIL}`].filter(Boolean).join('\n\n');

let transport;
export async function sendEmail(to, subject, content, { replyTo } = {}) {
  const url = SMTP_URL.value();
  if (!url || !url.startsWith('smtp')) throw new Error('SMTP_URL non configuré');
  transport ||= nodemailer.createTransport(url);
  const user = decodeURIComponent(new URL(url).username);
  await transport.sendMail({
    from: { name: TEAM, address: process.env.MAIL_FROM || user },
    to,
    replyTo: replyTo || CONTACT_EMAIL,
    subject,
    html: emailHtml(content),
    text: emailText(content),
  });
}

// ---------------------------------------------------------------- notifications sur le téléphone (Web Push)
// La paire de clés est créée une seule fois par le serveur ; la clé privée reste dans une
// collection que les règles Firestore interdisent à tout navigateur.
let vapid;
export async function getVapid() {
  if (vapid) return vapid;
  const ref = db().collection('serverPrivate').doc('vapid');
  vapid = await db().runTransaction(async (t) => {
    const d = await t.get(ref);
    if (d.exists) return d.data();
    const keys = webpush.generateVAPIDKeys();
    t.set(ref, keys);
    return keys;
  });
  return vapid;
}

// Seuls les services officiels des navigateurs sont contactés.
const PUSH_HOSTS = [/^fcm\.googleapis\.com$/, /^updates\.push\.services\.mozilla\.com$/, /\.push\.apple\.com$/, /\.notify\.windows\.com$/];
export function isPushEndpoint(endpoint) {
  try {
    const u = new URL(endpoint);
    return u.protocol === 'https:' && !u.port && PUSH_HOSTS.some((r) => r.test(u.hostname));
  } catch {
    return false;
  }
}

async function sendPush(uid, payload) {
  const subs = await db().collection('users').doc(uid).collection('pushSubs').limit(10).get();
  if (subs.empty) return;
  const keys = await getVapid();
  await Promise.all(
    subs.docs.map(async (d) => {
      const { endpoint, p256dh, auth } = d.data();
      if (!isPushEndpoint(endpoint)) return d.ref.delete();
      try {
        await webpush.sendNotification({ endpoint, keys: { p256dh, auth } }, JSON.stringify(payload), {
          vapidDetails: { subject: `mailto:${CONTACT_EMAIL}`, publicKey: keys.publicKey, privateKey: keys.privateKey },
          TTL: 6 * 3600,
          urgency: 'high',
          timeout: 10000,
        });
      } catch (e) {
        if (e.statusCode === 404 || e.statusCode === 410) await d.ref.delete(); // téléphone désabonné
        else logger.error('Push', uid, e.statusCode || e.message);
      }
    })
  );
}

/**
 * Prévient un utilisateur sur les canaux autorisés à la fois par l'administrateur (allowed)
 * et par l'utilisateur (prefs). Un canal en panne n'empêche pas les autres.
 * `email` : contenu détaillé de l'e-mail (sinon titre + texte).
 */
export async function notifyUser(uid, user, { title, body, cta, type = 'info', email, tag }, allowed = {}, { always = false } = {}) {
  const prefs = { inapp: true, push: true, email: true, ...(user.notificationPrefs || {}) };
  const on = (k) => always || (allowed[k] !== false && prefs[k] !== false);
  const jobs = [];
  if (on('inapp')) jobs.push(db().collection('users').doc(uid).collection('notifications').add({ title, body, type, path: cta?.path || '', read: false, createdAt: FieldValue.serverTimestamp() }));
  if (on('push')) jobs.push(sendPush(uid, { title, body, path: cta?.path || '/', tag: tag || crypto.randomUUID() }));
  if (on('email') && user.email) jobs.push(sendEmail(user.email, title, email || { title, paragraphs: [body], cta }));
  for (const r of await Promise.allSettled(jobs)) if (r.status === 'rejected') logger.error('Notification', uid, r.reason?.message || r.reason);
}
