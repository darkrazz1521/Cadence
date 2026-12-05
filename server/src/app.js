import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { errorHandler, notFoundHandler } from './middleware/errorMiddleware.js';
import { sanitizeMiddleware } from './middleware/sanitizeMiddleware.js';
import authRoutes from './routes/authRoutes.js';
import goalRoutes from './routes/goalRoutes.js';
import googleCalendarRoutes from './routes/googleCalendarRoutes.js';
import reflectionRoutes from './routes/reflectionRoutes.js';
import taskRoutes from './routes/taskRoutes.js';
import templateRoutes from './routes/templateRoutes.js';

export function createApp() {
  const app = express();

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
        return callback(new Error('Origin not allowed by CORS'));
      },
      credentials: true,
    })
  );

  app.use(express.json({ limit: '256kb' }));
  app.use(sanitizeMiddleware);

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
