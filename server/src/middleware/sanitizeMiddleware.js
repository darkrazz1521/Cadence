import { isForbiddenObjectKey } from '../utils/validation.js';

/**
 * Strips NoSQL operator keys (starting with '$' or containing '.'), prototype-pollution keys
 * ('__proto__', 'constructor', 'prototype'), and control characters from incoming payloads
 * and query params (SRS Sec. 5.2).
 */
function sanitizeValue(value) {
  if (typeof value === 'string') {
    return value.replace(/[\u0000-\u001F\u007F]/g, '').trim();
  }
  if (Array.isArray(value)) {
    return value.map(sanitizeValue);
  }
  if (value && typeof value === 'object' && !(value instanceof Date)) {
    const cleanObj = {};
    for (const [key, val] of Object.entries(value)) {
      if (key.startsWith('$') || key.includes('.') || isForbiddenObjectKey(key)) {
        continue;
      }
      Object.defineProperty(cleanObj, key, {
        value: sanitizeValue(val),
        enumerable: true,
        writable: true,
        configurable: true,
      });
    }
    return cleanObj;
  }
  return value;
}

export function sanitizeMiddleware(req, _res, next) {
  if (req.body && typeof req.body === 'object') {
    req.body = sanitizeValue(req.body);
  }
  if (req.params && typeof req.params === 'object') {
    for (const key of Object.keys(req.params)) {
      if (typeof req.params[key] === 'string') {
        req.params[key] = sanitizeValue(req.params[key]);
      }
    }
  }
  if (req.query && typeof req.query === 'object') {
    for (const key of Object.keys(req.query)) {
      if (key.startsWith('$') || key.includes('.') || isForbiddenObjectKey(key)) {
        delete req.query[key];
      } else {
        req.query[key] = sanitizeValue(req.query[key]);
      }
    }
  }
  next();
}
