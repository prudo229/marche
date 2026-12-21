import { Link } from 'react-router-dom';
import { APP_NAME } from '../firebase';

export default function Logo() {
  return (
    <Link to="/" className="brand" aria-label={`${APP_NAME} — accueil`}>
      <img src="./logo-mark.svg" alt="" width="40" height="40" />
      <span>Jour de <span style={{ color: 'var(--primary)' }}>Marché</span></span>
    </Link>
  );
}
