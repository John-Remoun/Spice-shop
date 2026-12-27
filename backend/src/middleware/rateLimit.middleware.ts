import { Request, Response, NextFunction } from 'express';

/**
 * Tiny in-memory fixed-window limiter (single Render instance, so no shared store needed).
 * shortcut: counters reset on restart and aren't shared across instances, move to Redis if we ever scale out.
 * `keyBy` lets a route also bind the limit to something in the body (e.g. the account being attacked).
 */
export function rateLimit(max: number, windowMs: number, keyBy: (req: Request) => string = () => '') {
  const hits = new Map<string, { count: number; resetAt: number }>();
  setInterval(() => {
    const now = Date.now();
    for (const [k, v] of hits) if (v.resetAt <= now) hits.delete(k);
  }, windowMs).unref();

  return (req: Request, res: Response, next: NextFunction) => {
    const key = `${req.ip}|${keyBy(req)}`;
    const now = Date.now();
    const entry = hits.get(key);
    if (!entry || entry.resetAt <= now) {
      hits.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }
    if (++entry.count > max) {
      res.setHeader('Retry-After', String(Math.ceil((entry.resetAt - now) / 1000)));
      return res.status(429).json({ message: 'محاولات كتير، استنى شوية وجرّب تاني' });
    }
    return next();
  };
}
