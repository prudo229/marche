import { ask } from './budget.js';

// Envoi des notifications sur le téléphone par OneSignal.
export const pushReady = (env) => Boolean(env.ONESIGNAL_APP_ID && env.ONESIGNAL_API_KEY);

/** Identifiant stable tiré d'une clé : OneSignal ignore un second envoi portant le même identifiant pendant 30 jours. */
export async function stableUuid(key) {
  const b = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key))).slice(0, 16);
  b[6] = (b[6] & 0x0f) | 0x50;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/** Envoie un même message à une liste d'utilisateurs (identifiants Firebase), 20 000 au plus par appel. */
export async function sendPush(env, { key, uids, title, body, path = '/', ttl = 6 * 3600 }) {
  for (let i = 0; i < uids.length; i += 20000) {
    const id = await stableUuid(`${key}#${i}`);
    const res = await ask(env, 'https://api.onesignal.com/notifications?c=push', {
      method: 'POST',
      headers: { Authorization: `Key ${env.ONESIGNAL_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        app_id: env.ONESIGNAL_APP_ID,
        target_channel: 'push',
        include_aliases: { external_id: uids.slice(i, i + 20000) },
        headings: { en: title, fr: title },
        contents: { en: body, fr: body },
        url: env.SITE_URL + path,
        ttl,
        priority: 10, // sans cela, un téléphone en veille garde le message pour plus tard
        web_push_topic: id.replaceAll('-', ''), // deux marchés à la même heure : deux notifications, pas une seule
        chrome_web_icon: `${env.SITE_URL}/icons/icon-192.png`,
        chrome_web_badge: `${env.SITE_URL}/icons/badge-96.png`,
        idempotency_key: id,
      }),
    });
    if (!res.ok) throw new Error(`OneSignal ${res.status}`);
    // 200 sans identifiant : aucun de ces utilisateurs n'a activé les notifications. Ce n'est pas une panne.
    const sent = await res.json().catch(() => ({}));
    console.log(`Notification ${key} : ${sent.id ? 'transmise' : 'aucun appareil inscrit'}`);
  }
}

/** Efface un utilisateur et tous ses appareils chez OneSignal. */
export async function deleteUser(env, uid) {
  const res = await ask(env, `https://api.onesignal.com/apps/${env.ONESIGNAL_APP_ID}/users/by/external_id/${encodeURIComponent(uid)}`, { method: 'DELETE', headers: { Authorization: `Key ${env.ONESIGNAL_API_KEY}` } });
  if (!res.ok && res.status !== 404) throw new Error(`OneSignal suppression ${res.status}`); // 404 : jamais inscrit aux notifications
}
