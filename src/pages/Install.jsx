import { useEffect, useState } from 'react';
import { canPrompt, isStandalone, onInstallChange, platform, promptInstall } from '../lib/install';
import { asset } from '../lib/asset';

export default function Install() {
  const [, force] = useState(0);
  useEffect(() => onInstallChange(() => force((n) => n + 1)), []);
  const p = platform();
  return (
    <div className="container" style={{ maxWidth: 760, paddingBottom: '4rem' }}>
      <div className="page-head center">
        <img src={asset('icons/icon-192.png')} alt="Icône de l'application MarketDay" width="96" height="96" style={{ margin: '0 auto 1rem', borderRadius: 24, boxShadow: 'var(--shadow)' }} />
        <h1 style={{ fontSize: 'clamp(2rem,5vw,3rem)' }}>Installer MarketDay</h1>
        <p className="muted">Gratuit, léger (moins de 1 Mo), sans passer par un magasin d'applications. L'icône s'ajoute à votre écran d'accueil et l'app s'ouvre en plein écran, même avec une connexion faible.</p>
        {isStandalone() ? (
          <div className="alert alert-ok">✅ L'application est déjà installée sur cet appareil.</div>
        ) : canPrompt() ? (
          <button className="btn btn-primary btn-lg" onClick={promptInstall}>📲 Installer maintenant</button>
        ) : null}
        <div className="card install-name" style={{ marginTop: '1.25rem', textAlign: 'left', display: 'flex', gap: '1rem', alignItems: 'center' }}>
          <img src={asset('icons/icon-192.png')} alt="" width="56" height="56" style={{ borderRadius: 14, flexShrink: 0 }} />
          <div className="small">
            <strong>Sur votre téléphone, l'application s'appelle « MarketDay ».</strong>
            <div className="muted">Repérez ce panier vert sur votre écran d'accueil ou dans la liste de vos applications. C'est la même application que ce site : même compte, mêmes marchés suivis, même abonnement. Inutile de créer un nouveau compte.</div>
          </div>
        </div>
      </div>
      <div className="grid grid-2">
        <div className="card" style={{ outline: p === 'android' ? '3px solid var(--primary)' : 'none' }}>
          <h3>🤖 Android (Chrome)</h3>
          <ol className="small">
            <li>Ouvrez ce site dans <strong>Chrome</strong>.</li>
            <li>Touchez le bouton <strong>Installer maintenant</strong> ci-dessus, ou le menu <strong>⋮</strong> puis <strong>« Installer l'application »</strong> (ou « Ajouter à l'écran d'accueil »).</li>
            <li>Une fenêtre demande <strong>« Installer MarketDay ? »</strong> : touchez <strong>Installer</strong>.</li>
            <li>L'icône <strong>MarketDay</strong> apparaît sur l'écran d'accueil.</li>
          </ol>
        </div>
        <div className="card" style={{ outline: p === 'ios' ? '3px solid var(--primary)' : 'none' }}>
          <h3>🍎 iPhone / iPad (Safari)</h3>
          <ol className="small">
            <li>Ouvrez ce site dans <strong>Safari</strong>.</li>
            <li>Touchez le bouton <strong>Partager</strong> (carré avec une flèche).</li>
            <li>Choisissez <strong>« Sur l'écran d'accueil »</strong>.</li>
            <li>Laissez le nom <strong>« MarketDay »</strong> tel quel, puis touchez <strong>Ajouter</strong>.</li>
          </ol>
        </div>
        <div className="card" style={{ outline: p === 'desktop' ? '3px solid var(--primary)' : 'none' }}>
          <h3>💻 Ordinateur (Chrome, Edge)</h3>
          <ol className="small">
            <li>Cliquez sur l'icône d'installation (écran avec une flèche) à droite de la barre d'adresse,</li>
            <li>ou menu <strong>⋮</strong> → <strong>« Installer MarketDay »</strong>.</li>
          </ol>
        </div>
        <div className="card">
          <h3>Pourquoi l'installer ?</h3>
          <ul className="small">
            <li>Accès en un geste depuis l'écran d'accueil.</li>
            <li>Ouverture rapide, même avec un réseau lent.</li>
            <li>Les pages déjà consultées restent disponibles hors connexion.</li>
          </ul>
        </div>
      </div>
    </div>
  );
}
