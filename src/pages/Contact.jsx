import { useState } from 'react';
import { Link } from 'react-router-dom';
import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { db } from '../firebase';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { SUPPORT_EMAIL } from '../lib/contact';

export const KINDS = { question: 'Question', suggestion: 'Suggestion', probleme: 'Problème', paiement: 'Paiement' };

// Service client et boîte à suggestions.
export default function Contact() {
  const { user, profile } = useAuth();
  const { general } = useData();
  const email = general?.supportEmail || SUPPORT_EMAIL;
  const [f, setF] = useState({ kind: 'question', subject: '', message: '' });
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const send = async (e) => {
    e.preventDefault();
    if (!f.message.trim()) return;
    setBusy(true);
    setMsg(null);
    try {
      await addDoc(collection(db, 'messages'), {
        uid: user.uid, email: user.email, name: `${profile?.firstName || ''} ${profile?.lastName || ''}`.trim() || user.displayName || '',
        kind: f.kind, subject: f.subject.trim(), message: f.message.trim(), status: 'nouveau', createdAt: serverTimestamp(),
      });
      setF({ kind: 'question', subject: '', message: '' });
      setMsg({ t: 'ok', m: `Message envoyé. Nous vous répondrons à ${user.email}.` });
    } catch {
      setMsg({ t: 'error', m: `Le message n'a pas pu être envoyé. Écrivez-nous à ${email}.` });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="container" style={{ maxWidth: 680, paddingBottom: '4rem' }}>
      <div className="page-head">
        <h1 style={{ fontSize: 'clamp(2rem,5vw,3rem)' }}>Aide et suggestions</h1>
        <p className="muted">Une question, un problème, une idée pour améliorer le service ? Écrivez-nous ici ou à <a href={`mailto:${email}`}>{email}</a>.</p>
      </div>
      {user ? (
        <form className="card" onSubmit={send}>
          {msg && <div className={`alert alert-${msg.t}`} role="status">{msg.m}</div>}
          <div className="field"><label htmlFor="ck">Type de message</label><select id="ck" value={f.kind} onChange={set('kind')}>{Object.entries(KINDS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
          <div className="field"><label htmlFor="cs">Objet</label><input id="cs" className="input" required maxLength={120} value={f.subject} onChange={set('subject')} /></div>
          <div className="field"><label htmlFor="cm">Message</label><textarea id="cm" rows={6} required maxLength={2000} value={f.message} onChange={set('message')} /></div>
          <button className="btn btn-primary" disabled={busy}>{busy ? 'Envoi…' : 'Envoyer le message'}</button>
        </form>
      ) : (
        <div className="card"><p>Pour écrire depuis cette page, connectez-vous. Sans compte, utilisez l'adresse e-mail ci-dessus.</p><Link className="btn btn-primary" to="/connexion" state={{ from: '/contact' }}>Se connecter</Link></div>
      )}
    </div>
  );
}
