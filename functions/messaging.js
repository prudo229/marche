import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { logger } from 'firebase-functions';

const db = () => getFirestore();
const SITE_URL = () => process.env.SITE_URL || 'https://marche-4e224.web.app';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function emailHtml(title, body, cta) {
  return `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;padding:24px;background:#fbf6ec;border-radius:16px">
  <h2 style="color:#0e7a4b;margin:0 0 12px">${esc(title)}</h2>
  <p style="color:#1f1a14;font-size:16px;line-height:1.5">${esc(body).replace(/\n/g, '<br>')}</p>
  ${cta ? `<p><a href="${SITE_URL()}/#${cta.path}" style="display:inline-block;background:#0e7a4b;color:#fff;padding:12px 20px;border-radius:999px;text-decoration:none;font-weight:bold">${esc(cta.label)}</a></p>` : ''}
  <p style="color:#6b5f50;font-size:12px">Jour de Marché — vous recevez ce message selon vos préférences de notification.</p></div>`;
}

// SMS : envoyé via un fournisseur HTTP si SMS_API_URL est configuré, sinon mis en file d'attente.
async function sendSms(to, message) {
  const ref = db().collection('sms').doc();
  const url = process.env.SMS_API_URL;
  if (!url) {
    await ref.set({ to, message, status: 'non_configure', createdAt: FieldValue.serverTimestamp() });
    return;
  }
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(process.env.SMS_API_KEY ? { Authorization: `Bearer ${process.env.SMS_API_KEY}` } : {}) },
      body: JSON.stringify({ to, message }),
    });
    await ref.set({ to, message, status: res.ok ? 'envoye' : `erreur_${res.status}`, createdAt: FieldValue.serverTimestamp() });
  } catch (e) {
    logger.error('SMS', e);
    await ref.set({ to, message, status: 'erreur', createdAt: FieldValue.serverTimestamp() });
  }
}

/**
 * Envoie un message à un utilisateur sur les canaux autorisés à la fois
 * par l'administrateur (allowed) et par l'utilisateur (prefs).
 */
export async function notifyUser(uid, user, { title, body, cta, type = 'info' }, allowed = { inapp: true, email: true, sms: false }, force = null) {
  const prefs = { inapp: true, email: true, sms: false, ...(user.notificationPrefs || {}) };
  const ch = force || { inapp: allowed.inapp && prefs.inapp, email: allowed.email && prefs.email, sms: allowed.sms && prefs.sms };
  const jobs = [];
  if (ch.inapp) jobs.push(db().collection('users').doc(uid).collection('notifications').add({ title, body, type, read: false, createdAt: FieldValue.serverTimestamp() }));
  if (ch.email && user.email) jobs.push(db().collection('mail').add({ to: user.email, message: { subject: title, html: emailHtml(title, body, cta), text: body } }));
  if (ch.sms && user.phone) jobs.push(sendSms(user.phone, `${title} - ${body}`.slice(0, 300)));
  await Promise.all(jobs);
}
