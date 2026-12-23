import { useEffect } from 'react';

export default function Modal({ title, onClose, children, keepOpen = false }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose?.();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  // La page derrière la fenêtre ne défile plus.
  useEffect(() => {
    const before = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = before; };
  }, []);
  return (
    <div className="modal-back" onClick={(e) => !keepOpen && e.target === e.currentTarget && onClose?.()}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-head">
          <h3>{title}</h3>
          {onClose && <button className="btn btn-ghost btn-sm" onClick={onClose} aria-label="Fermer">✕</button>}
        </div>
        {children}
      </div>
    </div>
  );
}
