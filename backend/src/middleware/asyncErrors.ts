import { Router } from 'express';

/**
 * Express 4 does not forward rejected promises from async handlers to the error
 * middleware: the request hangs and Node 20 kills the process on the unhandled
 * rejection. Wrap every handler registered on a Router so rejections reach next().
 * Import this once, before any router is created.
 */
type Handler = (...args: any[]) => unknown;
const wrap = (fn: unknown) =>
  typeof fn === 'function' && fn.length < 4
    ? (req: unknown, res: unknown, next: (e?: unknown) => void) =>
        Promise.resolve((fn as Handler)(req, res, next)).catch(next)
    : fn;

const proto = Router as unknown as Record<string, Handler>;
for (const method of ['get', 'post', 'put', 'patch', 'delete', 'use']) {
  const original = proto[method];
  proto[method] = function (this: unknown, ...args: unknown[]) {
    return original.apply(this, args.map(wrap));
  };
}
