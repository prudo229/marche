// Envoi par Gmail (SMTP chiffré, port 465) depuis Cloudflare. Une seule connexion pour plusieurs messages.
const enc = new TextEncoder();
const HOST = { hostname: 'smtp.gmail.com', port: 465 };
let open = async () => (await import('cloudflare:sockets')).connect(HOST, { secureTransport: 'on', allowHalfOpen: false });
export const setConnector = (fn) => { open = fn; }; // pour les tests

const b64 = (s) => { let o = ''; for (const b of enc.encode(s)) o += String.fromCharCode(b); return btoa(o); };
const wrap = (s) => b64(s).replace(/.{76}(?=.)/g, '$&\r\n');
const oneLine = (s) => String(s ?? '').replace(/[\r\n\0]+/g, ' ').trim();
/** Texte accentué dans un en-tête : morceaux de 42 octets au plus, sans couper un caractère. */
export function encodeHeader(text) {
  const out = [];
  let part = '';
  for (const c of oneLine(text)) {
    if (enc.encode(part + c).length > 42) { out.push(part); part = ''; }
    part += c;
  }
  return [...out, part].map((p) => `=?UTF-8?B?${b64(p)}?=`).join('\r\n ');
}
export const isEmail = (s) => typeof s === 'string' && s.length <= 200 && /^[^\s@<>,;:"()[\]\\]+@[A-Za-z0-9.-]+\.[A-Za-z0-9-]+$/.test(s);

export function buildMessage({ from, to, name, replyTo, subject, text, html }, now = new Date()) {
  const id = crypto.randomUUID();
  const part = (type, body) => `--${id}\r\nContent-Type: ${type}; charset=utf-8\r\nContent-Transfer-Encoding: base64\r\n\r\n${wrap(body)}\r\n`;
  return [
    `From: ${encodeHeader(name)} <${from}>`, `To: <${to}>`, ...(isEmail(replyTo) ? [`Reply-To: <${replyTo}>`] : []),
    `Subject: ${encodeHeader(subject)}`, `Date: ${now.toUTCString().replace('GMT', '+0000')}`, `Message-ID: <${id}@${from.split('@')[1]}>`,
    'MIME-Version: 1.0', 'Auto-Submitted: auto-generated', `Content-Type: multipart/alternative; boundary="${id}"`, '',
  ].join('\r\n') + `\r\n${part('text/plain', text)}${part('text/html', html)}--${id}--\r\n`;
}

/**
 * Envoie une liste de messages. Appelle onDone(index, statut) pour chacun : 'sent' ou 'rejected' (adresse refusée définitivement).
 * Une panne générale (connexion, mot de passe, quota) lève une erreur ; les messages restants sont à réessayer.
 */
export async function smtpSend({ user, password }, messages, onDone = () => {}) {
  const socket = await open();
  const reader = socket.readable.getReader();
  const writer = socket.writable.getWriter();
  const dec = new TextDecoder();
  let buffer = '';
  const reply = async () => {
    let timer;
    const late = new Promise((_, no) => { timer = setTimeout(() => no(new Error('Gmail ne répond pas')), 20000); });
    try {
      for (;;) {
        const m = /^(?:\d{3}-[^\n]*\n)*(\d{3})(?: [^\n]*)?\r?\n/.exec(buffer);
        if (m) { buffer = buffer.slice(m[0].length); return { code: Number(m[1]), text: m[0].trim().slice(0, 200) }; }
        const { value, done } = await Promise.race([reader.read(), late]);
        if (done) throw new Error('Connexion coupée par Gmail');
        buffer += dec.decode(value, { stream: true });
      }
    } finally { clearTimeout(timer); }
  };
  const say = async (line) => { await writer.write(enc.encode(`${line}\r\n`)); return reply(); };
  // Seul le numéro d'erreur est conservé : la réponse complète peut contenir une adresse.
  const expect = (r, code, step) => { if (r.code !== code) throw new Error(`Gmail ${step} ${r.code}`); };
  try {
    expect(await reply(), 220, 'accueil');
    expect(await say('EHLO marketday'), 250, 'EHLO');
    expect(await say(`AUTH PLAIN ${b64(`\0${user}\0${password.replace(/\s/g, '')}`)}`), 235, 'connexion');
    for (const [i, m] of messages.entries()) {
      expect(await say(`MAIL FROM:<${user}>`), 250, 'expéditeur');
      const to = await say(`RCPT TO:<${m.to}>`);
      if (to.code >= 550 && to.code <= 553 && !/5\.4\.5/.test(to.text)) { // 5.4.5 : quota du jour atteint
        expect(await say('RSET'), 250, 'RSET');
        await onDone(i, 'rejected');
        continue;
      }
      expect(to, 250, 'destinataire');
      expect(await say('DATA'), 354, 'DATA');
      expect(await say(`${buildMessage({ ...m, from: user }).replace(/^\./gm, '..')}.`), 250, 'message');
      await onDone(i, 'sent');
    }
    await say('QUIT').catch(() => {});
  } finally {
    await Promise.resolve(socket.close()).catch(() => {});
  }
}
