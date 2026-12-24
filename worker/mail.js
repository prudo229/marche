import { SUPPORT_EMAIL } from '../src/lib/contact.js';
import { countCall } from './budget.js';
import { emailHtml, emailText } from './emails.js';
import { createMany, deleteMany, getDoc, increment, query, setDoc } from './firestore.js';
import { isEmail, smtpSend } from './smtp.js';

// Gmail gratuit : 500 messages par 24 heures. Les codes et mots de passe gardent toujours une réserve.
const URGENT_CAP = 480;
const QUEUE_CAP = 350;
const PER_RUN = 20;
const DAY = 86400000;
export const mailReady = (env) => Boolean(env.GMAIL_USER && env.GMAIL_APP_PASSWORD);

const dayPath = (t) => `serverPrivate/mail-${new Date(t).toISOString().slice(0, 10)}`;
/** Envois des dernières 24 heures : le compte du jour, plus la part d'hier encore dans la fenêtre. */
async function used(env, now, today) {
  const [t, y] = await Promise.all([today ?? getDoc(env, dayPath(now)).then((d) => d?.n || 0), getDoc(env, dayPath(now - DAY)).then((d) => d?.n || 0)]);
  return t + Math.ceil(y * (1 - (now % DAY) / DAY));
}
const record = (env, now, error) => setDoc(env, 'serverPrivate/mail', { at: new Date(now), error }).catch(() => {});

async function deliver(env, now, list, onDone) {
  const messages = list.map(({ to, replyTo, content }) => ({
    to, name: 'MarketDay', replyTo: replyTo || SUPPORT_EMAIL, subject: content.subject || content.title,
    html: emailHtml(env.SITE_URL, content), text: emailText(env.SITE_URL, content),
  }));
  countCall(env);
  try {
    await smtpSend({ user: env.GMAIL_USER, password: env.GMAIL_APP_PASSWORD }, messages, onDone);
  } catch (e) {
    await record(env, now, e.message);
    throw e;
  }
  await record(env, now, '');
}

/** Envoi immédiat : code d'inscription, mot de passe oublié. */
export async function sendNow(env, to, content, now = Date.now()) {
  const n = await increment(env, dayPath(now), 'n', 1);
  if ((await used(env, now, n)) > URGENT_CAP) throw new Error('Quota Gmail atteint');
  let status;
  await deliver(env, now, [{ to, content }], (_i, s) => { status = s; });
  if (status !== 'sent') throw new Error('Adresse refusée par Gmail');
}

/**
 * E-mails à mettre en attente, sous forme de documents pour createMany().
 * rank : ordre d'envoi, 0 avant 1, avant 2a, avant 2b… Le même identifiant n'est jamais mis deux fois en attente.
 */
export function mailDocs(env, rank, items, ttl = DAY, now = Date.now()) {
  if (!mailReady(env)) return [];
  return items.filter((x) => isEmail(x.to)).map(({ id, to, replyTo, content }) => ({
    path: `mailQueue/${rank}_${id}`, fields: { to, replyTo, content: JSON.stringify(content), expiresAt: new Date(now + ttl) },
  }));
}
/** Met des e-mails en attente ; ils partent au passage suivant (5 minutes au plus). */
export async function queueMail(env, rank, items, ttl, now) {
  const docs = mailDocs(env, rank, items, ttl, now);
  if (docs.length) await createMany(env, docs);
}

/** Envoie les e-mails en attente, dans la limite du quota. */
export async function flushMail(env, now = Date.now()) {
  if (!mailReady(env)) return 0;
  const queue = await query(env, 'mailQueue', { limit: PER_RUN });
  if (!queue.length) return 0;
  const over = queue.filter((m) => m.expiresAt.getTime() <= now).map((m) => m.id);
  const valid = queue.filter((m) => m.expiresAt.getTime() > now);
  const room = valid.length ? Math.max(0, QUEUE_CAP - (await used(env, now))) : 0;
  const list = valid.slice(0, room).map((m) => ({ ...m, content: JSON.parse(m.content) }));
  let sent = 0;
  try {
    if (list.length) await deliver(env, now, list, (i, s) => { over.push(list[i].id); if (s === 'sent') sent++; });
  } finally {
    if (over.length) await deleteMany(env, over.map((id) => `mailQueue/${id}`));
    if (sent) await increment(env, dayPath(now), 'n', sent);
  }
  return sent;
}
