import { useEffect, useState } from 'react';
import { db, doc, getDoc, setDoc } from '../../db';
import { authError } from '../../lib/authErrors';
import { DEFAULT_GENERAL_SETTINGS, DEFAULT_PLANS } from '../../lib/seed';

export default function SettingsAdmin() {
  const [plans, setPlans] = useState(null);
  const [gen, setGen] = useState(null);
  const [msg, setMsg] = useState(null);
  useEffect(() => {
    Promise.all([getDoc(doc(db, 'settings', 'plans')), getDoc(doc(db, 'settings', 'general'))]).then(([p, g]) => {
      setPlans(p.data()?.plans || DEFAULT_PLANS);
      setGen({ ...DEFAULT_GENERAL_SETTINGS, ...g.data() });
    }).catch((e) => setMsg({ t: 'error', m: `Réglages non lus : ${authError(e)} Rechargez la page.` }));
  }, []);
  // Réglages non lus : pas de formulaire, sinon « Enregistrer » remplacerait les vrais réglages par ceux d'origine.
  if (!plans || !gen) return msg ? <div className="alert alert-error" role="alert">{msg.m}</div> : <p className="muted">Chargement…</p>;
  const upd = (i, k, v) => setPlans(plans.map((p, j) => (j === i ? { ...p, [k]: v } : p)));

  const save = async () => {
    const clean = plans.map((p) => ({ ...p, id: p.id.trim(), price: Math.max(100, Math.round(Number(p.price))), days: Math.max(1, Math.round(Number(p.days))) }));
    if (!clean.length || new Set(clean.map((p) => p.id)).size !== clean.length || clean.some((p) => !p.id || !p.name.trim() || !Number.isFinite(p.price) || !Number.isFinite(p.days))) return setMsg({ t: 'error', m: 'Il faut au moins une formule, et chacune doit avoir un identifiant différent, un nom, un prix et une durée.' });
    try {
      await setDoc(doc(db, 'settings', 'plans'), { plans: clean });
      await setDoc(doc(db, 'settings', 'general'), { ...gen, graceHours: Math.max(0, Number(gen.graceHours) || 0) });
      setMsg({ t: 'ok', m: 'Paramètres enregistrés.' });
    } catch (e) {
      setMsg({ t: 'error', m: `L'enregistrement a échoué : ${authError(e)}` });
    }
  };

  return (
    <div className="stack" style={{ maxWidth: 820 }}>
      <div className="card table-wrap">
        <h3>Formules d'abonnement</h3>
        <p className="hint">Le prix est relu par le serveur au moment du paiement : modifier ici suffit. Vérifiez le montant minimum accepté par BATHOS Pay.</p>
        <table className="cards cards-form">
          <thead><tr><th>Identifiant</th><th>Nom</th><th>Prix (FCFA)</th><th>Durée (jours)</th><th>Mise en avant</th><th /></tr></thead>
          <tbody>
            {plans.map((p, i) => (
              <tr key={i}>
                <td data-l="Identifiant"><input className="input" aria-label="Identifiant de la formule" value={p.id} onChange={(e) => upd(i, 'id', e.target.value)} /></td>
                <td data-l="Nom"><input className="input" aria-label="Nom de la formule" value={p.name} onChange={(e) => upd(i, 'name', e.target.value)} /></td>
                <td data-l="Prix (FCFA)"><input className="input" type="number" min="100" aria-label="Prix en FCFA" value={p.price} onChange={(e) => upd(i, 'price', e.target.value)} /></td>
                <td data-l="Durée (jours)"><input className="input" type="number" min="1" aria-label="Durée en jours" value={p.days} onChange={(e) => upd(i, 'days', e.target.value)} /></td>
                <td data-l="Mise en avant"><input type="checkbox" aria-label="Mettre en avant" checked={!!p.highlight} onChange={(e) => upd(i, 'highlight', e.target.checked)} /></td>
                <td><button className="btn btn-ghost btn-sm" onClick={() => setPlans(plans.filter((_, j) => j !== i))} aria-label="Retirer">✕</button></td>
              </tr>
            ))}
          </tbody>
        </table>
        <button className="btn btn-sm" style={{ marginTop: '.8rem' }} onClick={() => setPlans([...plans, { id: `formule-${plans.length + 1}`, name: 'Nouvelle formule', price: 200, days: 30 }])}>+ Ajouter une formule</button>
      </div>
      <div className="card">
        <h3>Général</h3>
        <div className="field"><label htmlFor="g1">Période de grâce après expiration (heures)</label><input id="g1" className="input" type="number" min="0" value={gen.graceHours} onChange={(e) => setGen({ ...gen, graceHours: e.target.value })} /><div className="hint">Pendant ce délai, les fonctions abonnés restent actives. Appliqué aux prochains paiements.</div></div>
        <div className="field"><label htmlFor="g2">Nom de l'éditeur (pages légales)</label><input id="g2" className="input" value={gen.editorName || ''} onChange={(e) => setGen({ ...gen, editorName: e.target.value })} placeholder="Ex. : MarketDay SARL ou votre nom" /></div>
        <div className="field"><label htmlFor="g3">Adresse de l'éditeur</label><input id="g3" className="input" value={gen.editorAddress || ''} onChange={(e) => setGen({ ...gen, editorAddress: e.target.value })} placeholder="Ville, quartier, Bénin" /></div>
        <div className="field"><label htmlFor="g4">Téléphone de contact</label><input id="g4" className="input" value={gen.editorPhone || ''} onChange={(e) => setGen({ ...gen, editorPhone: e.target.value })} /></div>
        <div className="field"><label htmlFor="g5">E-mail de support</label><input id="g5" className="input" type="email" value={gen.supportEmail} onChange={(e) => setGen({ ...gen, supportEmail: e.target.value })} /></div>
        <div className="field"><label htmlFor="g6">Message d'information affiché en haut du site (vide = aucun)</label><input id="g6" className="input" value={gen.maintenanceMessage} onChange={(e) => setGen({ ...gen, maintenanceMessage: e.target.value })} /></div>
      </div>
      {msg && <div className={`alert alert-${msg.t}`} role="status">{msg.m}</div>}
      <button className="btn btn-primary" onClick={save}>Enregistrer</button>
    </div>
  );
}
