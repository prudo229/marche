/** Appel au serveur MarketDay. L'erreur porte un code « api/… » ; « api/unavailable » si le serveur n'est pas joignable. */
export async function api(path, body, { timeout = 30000, user } = {}) {
  const fail = (code, message) => Object.assign(new Error(message || 'Le serveur ne répond pas. Réessayez dans un instant.'), { code: `api/${code}` });
  let res;
  try {
    res = await fetch(`/api/${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(user ? { Authorization: `Bearer ${await user.getIdToken()}` } : {}) }, body: JSON.stringify(body), signal: AbortSignal.timeout(timeout) });
  } catch {
    throw fail('unavailable');
  }
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) throw fail(data?.code || 'unavailable', data?.message);
  return data;
}
