import cors from 'cors';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import { errorHandler, notFoundHandler } from './middleware/errorMiddleware.js';
import { sanitizeMiddleware } from './middleware/sanitizeMiddleware.js';
import authRoutes from './routes/authRoutes.js';
import goalRoutes from './routes/goalRoutes.js';
import googleCalendarRoutes from './routes/googleCalendarRoutes.js';
import reflectionRoutes from './routes/reflectionRoutes.js';
import taskRoutes from './routes/taskRoutes.js';
import templateRoutes from './routes/templateRoutes.js';

function createRateLimiter({ windowMs, limit, errorMessage }) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { error: errorMessage },
  });
}

export function createApp(options = {}) {
  const app = express();

  const trustProxyHops =
    options.trustProxy ?? Number(process.env.TRUST_PROXY ?? 1);
  if (Number.isFinite(trustProxyHops) && trustProxyHops > 0) {
    app.set('trust proxy', trustProxyHops);
  }

  const allowedOrigins = (process.env.CLIENT_URL || 'http://localhost:5173')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  app.use(helmet());
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || allowedOrigins.includes(origin)) {
          return callback(null, true);
        }
        const corsErr = new Error('Origin not allowed by CORS');
        corsErr.statusCode = 403;
        return callback(corsErr);
      },
      credentials: true,
    })
  );

  app.use(express.json({ limit: '256kb' }));
  app.use(sanitizeMiddleware);

  const windowMs = options.rateLimit?.windowMs ?? 15 * 60 * 1000;
  const apiLimiter = createRateLimiter({
    windowMs,
    limit: options.rateLimit?.apiMax ?? 300,
    errorMessage: 'Too many API requests from this IP. Please slow down and try again shortly.',
  });
  const loginLimiter = createRateLimiter({
    windowMs,
    limit: options.rateLimit?.loginMax ?? 15,
    errorMessage: 'Too many sign-in attempts. Please wait 15 minutes and try again.',
  });
  const registerLimiter = createRateLimiter({
    windowMs,
    limit: options.rateLimit?.registerMax ?? 25,
    errorMessage: 'Too many account creation attempts from this IP. Please try again later.',
  });
  const credentialLimiter = createRateLimiter({
    windowMs,
    limit: options.rateLimit?.loginMax ?? 15,
    errorMessage: 'Too many credential verification attempts. Please wait 15 minutes and try again.',
  });

  const healthPaths = ['/health', '/api/health'];

  app.head(healthPaths, (_req, res) => {
    res.status(200).end();
  });

  app.get(healthPaths, (_req, res) => {
    res.status(200).json({
      status: 'ok',
      service: 'cadence-timeblocking-api',
      uptimeSeconds: Math.floor(process.uptime()),
    });
  });

  app.use('/api', apiLimiter);
  app.use('/api/auth/login', loginLimiter);
  app.use('/api/auth/register', registerLimiter);
  app.use('/api/auth/password', credentialLimiter);
  app.use('/api/auth/account', credentialLimiter);

  app.use('/api/auth', authRoutes);
  app.use('/api/goals', goalRoutes);
  app.use('/api/reflections', reflectionRoutes);
  app.use('/api/integrations/google', googleCalendarRoutes);
  app.use('/api/tasks', taskRoutes);
  app.use('/api/templates', templateRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
