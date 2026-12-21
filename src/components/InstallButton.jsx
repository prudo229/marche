import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { canPrompt, isStandalone, onInstallChange, promptInstall } from '../lib/install';

// Bouton « Installer l'app » : installe directement si le navigateur le permet,
// sinon mène à la page d'instructions.
export default function InstallButton({ className = 'btn btn-sm', label = "📲 Installer MarketDay" }) {
  const [, force] = useState(0);
  useEffect(() => onInstallChange(() => force((n) => n + 1)), []);
  if (isStandalone()) return null;
  if (canPrompt()) return <button className={className} onClick={promptInstall}>{label}</button>;
  return <Link className={className} to="/installer">{label}</Link>;
}
