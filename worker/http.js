// Erreur destinée à l'utilisateur : son message est affiché tel quel dans le site.
export class ApiError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

// Protections de toutes les réponses du serveur. Les mêmes sont dans public/_headers pour les fichiers du site.
export const SECURITY = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Content-Security-Policy': "frame-ancestors 'self'; object-src 'none'; base-uri 'self'",
  'Permissions-Policy': 'camera=(), microphone=(), payment=(), geolocation=(self)',
};

export const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...SECURITY },
  });
