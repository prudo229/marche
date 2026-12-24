// Le forfait gratuit de Cloudflare accepte 50 appels extérieurs par passage ; au-delà, tout s'arrête net.
// Chaque appel est donc compté : quand la réserve s'épuise, la suite attend le passage suivant, cinq minutes plus tard.
export const withBudget = (env) => ({ ...env, calls: { n: 0 } });
export const callsMade = (env) => env.calls?.n || 0;
export const countCall = (env) => { if (env.calls) env.calls.n++; };

/** Appel extérieur, compté. */
export function ask(env, url, init) {
  countCall(env);
  return fetch(url, init);
}
