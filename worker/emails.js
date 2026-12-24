import { SUPPORT_EMAIL, TEAM } from '../src/lib/contact.js';

// Mise en page commune et textes des e-mails.
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/** `paragraphs` : textes ; `list` : points ; `rows` : tableau [libellé, valeur] ; `code` : code de confirmation. */
export function emailHtml(site, { title, paragraphs = [], list = [], rows = [], code, cta, after = [] }) {
  const fr = (t) => esc(t).replace(/ ([:;!?»])/g, '&nbsp;$1').replace(/« /g, '«&nbsp;');
  const p = (t) => `<p style="color:#1f1a14;font-size:16px;line-height:1.6;margin:0 0 14px">${fr(t).replace(/\n/g, '<br>')}</p>`;
  const td = 'padding:8px 0;border-bottom:1px solid #eee';
  return `<!doctype html><html lang="fr"><body style="margin:0;background:#fbf6ec;padding:24px 12px;font-family:Arial,Helvetica,sans-serif">
<div style="max-width:540px;margin:auto;background:#fff;border:1px solid #e6dac4;border-radius:16px;overflow:hidden">
<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;background:#0e7a4b"><tr><td style="width:44px;padding:14px 0 14px 24px"><img src="${esc(site)}/icons/icon-192.png" width="44" height="44" alt="" style="display:block;border-radius:12px;border:0"></td><td style="padding:14px 24px 14px 12px;color:#fff;font-size:20px;font-weight:bold">MarketDay</td></tr></table>
<div style="padding:24px"><h1 style="color:#0e7a4b;font-size:21px;margin:0 0 16px">${fr(title)}</h1>
${paragraphs.map(p).join('')}${code ? `<div style="font-size:34px;letter-spacing:8px;font-weight:bold;text-align:center;background:#dff1e7;color:#0b5c39;border-radius:12px;padding:18px 8px;margin:0 0 16px">${esc(code)}</div>` : ''}${rows.length ? `<table style="width:100%;border-collapse:collapse;margin:0 0 16px;font-size:15px;color:#1f1a14">${rows.map(([k, v]) => `<tr><td style="${td};color:#6b5f50">${esc(k)}</td><td style="${td};text-align:right;font-weight:bold">${esc(v)}</td></tr>`).join('')}</table>` : ''}${list.length ? `<ul style="color:#1f1a14;font-size:16px;line-height:1.6;padding-left:20px;margin:0 0 16px">${list.map((l) => `<li>${fr(l)}</li>`).join('')}</ul>` : ''}${cta ? `<p style="margin:20px 0"><a href="${esc(site + cta.path)}" style="display:inline-block;background:#0e7a4b;color:#fff;padding:13px 22px;border-radius:999px;text-decoration:none;font-weight:bold">${esc(cta.label)}</a></p>` : ''}${after.map(p).join('')}</div>
<div style="padding:16px 24px;background:#f3ead8;color:#6b5f50;font-size:12px;line-height:1.5">MarketDay, par l'équipe ${esc(TEAM)}<br>Une question ? <a href="mailto:${SUPPORT_EMAIL}" style="color:#0e7a4b">${SUPPORT_EMAIL}</a></div>
</div></body></html>`;
}
export const emailText = (site, { title, paragraphs = [], list = [], rows = [], code, cta, after = [] }) =>
  [title, ...paragraphs, code, ...rows.map(([k, v]) => `${k} : ${v}`), ...list.map((l) => `- ${l}`), cta && `${cta.label} : ${site}${cta.path}`, ...after, `MarketDay, par l'équipe ${TEAM} - ${SUPPORT_EMAIL}`].filter(Boolean).join('\n\n');

const IGNORE = "Si vous n'êtes pas à l'origine de cette demande, ignorez ce message";
export const codeEmail = (firstName, code) => ({
  subject: `${code} : votre code MarketDay`,
  title: `Bonjour ${firstName},`,
  paragraphs: ['Voici votre code de confirmation :'],
  code,
  after: ['Il est valable 2 minutes. Passé ce délai, recommencez la création du compte.', `${IGNORE}.`],
});
export const resetEmail = (firstName, oobCode) => ({
  subject: 'Votre nouveau mot de passe MarketDay',
  title: `Bonjour ${firstName || ''}`.trim() + ',',
  paragraphs: ['Vous avez demandé à changer le mot de passe de votre compte MarketDay. Touchez le bouton ci-dessous pour en choisir un nouveau.'],
  cta: { label: 'Choisir un nouveau mot de passe', path: `/nouveau-mot-de-passe#code=${encodeURIComponent(oobCode)}` },
  after: ["Ce lien est valable 1 heure et ne sert qu'une fois.", `${IGNORE} : votre mot de passe reste inchangé.`],
});
export const inviteEmail = (name, by, oobCode) => ({
  subject: 'Votre accès administrateur MarketDay',
  title: `Bonjour ${name},`,
  paragraphs: [`${by} vous a donné un accès administrateur à MarketDay. Choisissez votre mot de passe pour l'activer.`],
  cta: { label: 'Choisir mon mot de passe', path: `/nouveau-mot-de-passe#code=${encodeURIComponent(oobCode)}` },
  after: ["Ce lien est valable 1 heure. Ensuite, utilisez « Mot de passe oublié » sur la page de connexion.", "Si vous n'attendiez pas ce message, ignorez-le."],
});
export const welcomeEmail = (firstName) => ({
  subject: 'Bienvenue sur MarketDay',
  title: `Bienvenue ${firstName}, ton compte est confirmé`,
  paragraphs: [
    "Tes vivres sont finis, ou tu viens de t'installer dans une zone, et tu ne connais pas le jour du marché ? MarketDay est là pour toi.",
    'Ton premier mois est offert : toutes les fonctionnalités sont ouvertes pendant 30 jours, sans engagement.',
  ],
  list: [
    "Suis tes marchés avec l'étoile ★ pour être prévenu avant leur ouverture.",
    'Active les notifications sur ton téléphone dans Mon espace › Notifications.',
    'Prépare tes achats dans ton bloc-notes.',
  ],
  cta: { label: 'Choisir mes marchés', path: '/marches' },
});
export const receiptEmail = (firstName, { first, planName, amount, receipt, start, end }) => ({
  subject: `Votre reçu MarketDay ${receipt}`,
  title: first ? 'Votre abonnement est activé' : 'Votre abonnement est renouvelé',
  paragraphs: [`Bonjour ${firstName || ''}`.trim() + ',', 'Nous confirmons la réception de votre paiement. Voici votre reçu :'],
  rows: [['Formule', planName], ['Montant payé', `${String(amount).replace(/\B(?=(\d{3})+$)/g, ' ')} FCFA`], ['Début de la période', start], ['Valable jusqu’au', end], ['Reçu n°', receipt]],
  cta: { label: 'Ouvrir mon espace', path: '/compte/paiements' },
  after: ["Vous serez prévenu avant l'expiration. Le renouvellement n'est jamais automatique."],
});
export const supportEmail = (m) => ({
  subject: `Message client : ${String(m.subject || 'sans objet').slice(0, 80)}`,
  title: 'Nouveau message client',
  paragraphs: [m.message],
  rows: [['Nom', m.name || ''], ['E-mail', m.email || ''], ['Type', m.kind || '']],
  cta: { label: 'Ouvrir la messagerie', path: '/admin/messages' },
});
