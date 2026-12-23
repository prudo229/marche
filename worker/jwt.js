// Encodage et décodage des jetons JWT, avec la cryptographie intégrée au serveur.
const enc = new TextEncoder();
export const b64url = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const fromB64url = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const part = (o) => b64url(enc.encode(JSON.stringify(o)));
const RS256 = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' };

export async function signJwt(payload, privateKeyPem, kid) {
  const der = atob(privateKeyPem.replace(/-----[^-]+-----/g, '').replace(/\s/g, ''));
  const key = await crypto.subtle.importKey('pkcs8', Uint8Array.from(der, (c) => c.charCodeAt(0)), RS256, false, ['sign']);
  const data = `${part({ alg: 'RS256', typ: 'JWT', kid })}.${part(payload)}`;
  return `${data}.${b64url(await crypto.subtle.sign(RS256.name, key, enc.encode(data)))}`;
}

export function decodeJwt(token) {
  const [h, p, s, ...rest] = String(token).split('.');
  if (!h || !p || !s || rest.length) throw new Error('jeton mal formé');
  const read = (x) => JSON.parse(new TextDecoder().decode(fromB64url(x)));
  return { header: read(h), payload: read(p), signature: fromB64url(s), data: enc.encode(`${h}.${p}`) };
}

export async function verifyRs256(jwk, signature, data) {
  const key = await crypto.subtle.importKey('jwk', { kty: jwk.kty, n: jwk.n, e: jwk.e }, RS256, false, ['verify']);
  return crypto.subtle.verify(RS256.name, key, signature, data);
}
