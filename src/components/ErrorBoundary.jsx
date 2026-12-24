import { Component } from 'react';

// Une erreur dans une page n'efface plus tout le site : on propose de recharger.
export default class ErrorBoundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(e) { console.error('Page', e); }
  componentDidUpdate(prev) { if (this.state.failed && prev.page !== this.props.page) this.setState({ failed: false }); }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="container section center">
        <h1 className="h2">Cette page n'a pas pu s'afficher</h1>
        <p className="muted">Rechargez-la. Si le problème continue, écrivez-nous à l'adresse indiquée en bas du site.</p>
        <button className="btn btn-primary" onClick={() => window.location.reload()}>Recharger</button>
      </div>
    );
  }
}
