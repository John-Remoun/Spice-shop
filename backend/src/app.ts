import './middleware/asyncErrors';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import morgan from 'morgan';
import routes from './routes';

const app = express();

// Render sits behind a proxy: needed so req.ip (rate limiting) is the real client, not the proxy.
app.set('trust proxy', 1);

app.use(helmet());
app.use(
  cors({
    origin: (origin, callback) => {
      // Allow requests with no origin (like mobile apps, curl, server-to-server)
      if (!origin) return callback(null, true);
      const envOrigins = process.env.CORS_ORIGIN
        ? process.env.CORS_ORIGIN.split(',').map((o) => o.trim().replace(/\/$/, ''))
        : [];
      // Production frontend is always allowed so a missing/stale CORS_ORIGIN can't lock the app out.
      const allowedOrigins = [...envOrigins, 'https://spice-shop-eight.vercel.app'];

      const cleanOrigin = origin.replace(/\/$/, '');
      if (allowedOrigins.includes(cleanOrigin) || process.env.NODE_ENV !== 'production') {
        return callback(null, cleanOrigin);
      }
      return callback(new Error(`Origin "${cleanOrigin}" not allowed by CORS`), false);
    },
    credentials: true, // required so the httpOnly refresh cookie is sent/received
  })
);
app.use(express.json({ limit: '2mb' }));
app.use(cookieParser());
app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev'));

app.get('/health', (_req, res) => res.json({ status: 'ok', timestamp: new Date().toISOString() }));

app.use('/api', routes);

// 404
app.use((_req, res) => res.status(404).json({ message: 'Not found' }));

// Central error handler — catches anything thrown/rejected in a route that
// wasn't already handled locally (async errors bubble here via Express 5's
// native promise handling).
app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('[unhandled error]', err);
  // Don't leak internals (DB errors, stack hints) to clients in production.
  const message =
    process.env.NODE_ENV !== 'production' && err instanceof Error ? err.message : 'Internal server error';
  res.status(500).json({ message });
});

export default app;
