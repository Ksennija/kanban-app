import express from 'express';
import helmet from 'helmet';
import { authRateLimiter } from './middleware/authRateLimit.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandlers.js';
import { sessionMiddleware } from './middleware/session.js';
import { boardRoutes } from './routes/board.js';
import { loginRoutes } from './routes/login.js';
import { logoutRoutes } from './routes/logout.js';
import { meRoutes } from './routes/me.js';
import { registerRoutes } from './routes/register.js';
import { trustProxySetting } from './trustProxy.js';

// The largest body PUT /api/board accepts.
const BOARD_BODY_LIMIT = '256kb';

export type AppOptions = {
  // Max login/register attempts per IP per window. Without it the default limit applies, except
  // under test, where the suites log in many times from one address.
  authRateLimit?: number;
};

export function createApp(options: AppOptions = {}) {
  const app = express();

  const trustProxy = trustProxySetting(process.env.TRUST_PROXY);
  if (trustProxy !== undefined) app.set('trust proxy', trustProxy);

  app.use(helmet());
  // A whole board is larger than the default 100 kb limit allows. This parser runs first and marks
  // the body as read, so the general one below skips it.
  app.use('/api/board', express.json({ limit: BOARD_BODY_LIMIT }));
  app.use(express.json());
  app.use(sessionMiddleware());

  if (options.authRateLimit !== undefined || process.env.NODE_ENV !== 'test') {
    const limiter = authRateLimiter(options.authRateLimit);
    app.post('/api/login', limiter);
    app.post('/api/register', limiter);
  }

  app.use(registerRoutes());
  app.use(loginRoutes());
  app.use(logoutRoutes());
  app.use(meRoutes());
  app.use(boardRoutes());

  app.use('/api', notFoundHandler);
  app.use(errorHandler);
  return app;
}
