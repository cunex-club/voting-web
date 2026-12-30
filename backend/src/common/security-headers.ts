import type { NextFunction, Request, Response } from 'express';

// The API only serves JSON, CSV and redirects, so nothing it returns may load
// anything or be framed. The web app sets its own policy (frontend/proxy.ts).
// HSTS comes from the platform that terminates TLS.
const HEADERS = {
  'Content-Security-Policy':
    "default-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  'X-Frame-Options': 'DENY',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
};

export function securityHeaders(
  _req: Request,
  res: Response,
  next: NextFunction,
) {
  for (const [name, value] of Object.entries(HEADERS)) {
    res.setHeader(name, value);
  }
  next();
}
