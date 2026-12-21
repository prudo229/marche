import { Link } from 'react-router-dom';
import { APP_NAME } from '../firebase';
import { asset } from '../lib/asset';

export default function Logo() {
  return (
    <Link to="/" className="brand" aria-label={`${APP_NAME} — accueil`}>
      <img src={asset('logo-mark.svg')} alt="" width="40" height="40" />
      <span>Market<span style={{ color: 'var(--primary)' }}>Day</span></span>
    </Link>
  );
}
