import jwt from 'jsonwebtoken';
import { User } from '../models/User.js';

// In-memory revoked token store (keyed by token -> expiry epoch ms) for logout invalidation
const revokedTokens = new Map();

export function revokeToken(token, expSeconds) {
  if (!token) return;
  const expiresAtMs = expSeconds ? expSeconds * 1000 : Date.now() + 7 * 24 * 60 * 60 * 1000;
  revokedTokens.set(token, expiresAtMs);

  // Prune expired entries opportunistically
  const now = Date.now();
  for (const [t, exp] of revokedTokens.entries()) {
    if (exp <= now) {
      revokedTokens.delete(t);
    }
  }
}

export function isTokenRevoked(token) {
  const exp = revokedTokens.get(token);
  if (!exp) return false;
  if (exp <= Date.now()) {
    revokedTokens.delete(token);
    return false;
  }
  return true;
}

export function clearRevokedTokens() {
  revokedTokens.clear();
}

export async function authMiddleware(req, res, next) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Authentication required. Missing Bearer token.' });
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      return res.status(401).json({ error: 'Authentication required. Empty token.' });
    }

    if (isTokenRevoked(token)) {
      return res.status(401).json({ error: 'Session has been logged out. Please sign in again.' });
    }

    const secret = process.env.JWT_SECRET;
    if (!secret) {
      return res.status(500).json({ error: 'Server authentication is not configured.' });
    }

    const decoded = jwt.verify(token, secret, { algorithms: ['HS256'] });
    if (!decoded || typeof decoded.sub !== 'string') {
      return res.status(401).json({ error: 'Invalid authentication token.' });
    }
    const user = await User.findById(decoded.sub);
    if (!user) {
      return res.status(401).json({ error: 'Account no longer exists or token is invalid.' });
    }
    if (
      user.passwordChangedAt &&
      typeof decoded.iat === 'number' &&
      decoded.iat * 1000 < user.passwordChangedAt.getTime()
    ) {
      return res.status(401).json({ error: 'Password was recently changed. Please sign in again.' });
    }

    req.user = user;
    req.token = token;
    req.tokenPayload = decoded;
    return next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return res.status(401).json({ error: 'Session expired. Please log in again.' });
    }
    return res.status(401).json({ error: 'Invalid authentication token.' });
  }
}
