import { randomBytes, timingSafeEqual } from 'node:crypto';
import type { MiddlewareHandler } from 'hono';
import { standaloneApiPrefix } from '../shared/api-prefix.ts';

export const sessionToken = () => randomBytes(32).toString('base64url');

export function matchesToken(value: string | null, token: string) {
  if (!value || value.length !== token.length) return false;
  const bytes = Buffer.from(value);
  return bytes.length === token.length && timingSafeEqual(bytes, Buffer.from(token));
}

export function apiSession(token: string): MiddlewareHandler {
  return async (c, next) => {
    if (c.req.path === standaloneApiPrefix + '/health' && ['GET', 'HEAD'].includes(c.req.method)) return next();
    if (!matchesToken(c.req.raw.headers.get('X-OpenTV-Token'), token)) {
      return c.json({ error: 'Authentication required' }, 401, { 'Cache-Control': 'no-store' });
    }
    return next();
  };
}

export function mcpSession(token: string): MiddlewareHandler {
  return async (c, next) => {
    if (c.req.method === 'OPTIONS') return next();
    if (!matchesToken(c.req.raw.headers.get('Authorization'), 'Bearer ' + token)) {
      return c.json({ error: 'Authentication required' }, 401, {
        'WWW-Authenticate': 'Bearer', 'Cache-Control': 'no-store',
      });
    }
    return next();
  };
}
