import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { User } from '../models/User.js';
import { combineDateKeyAndHHMMToDate } from '../utils/recurrence.js';
import {
  getInclusiveDateSpanDays,
  isValidDateKey,
  parseTimezoneOffsetMinutes,
} from '../utils/validation.js';

const GOOGLE_AUTH_ENDPOINT = 'https://accounts.google.com/o/oauth2/v2/auth';
const GOOGLE_TOKEN_ENDPOINT = 'https://oauth2.googleapis.com/token';
const GOOGLE_USERINFO_ENDPOINT = 'https://www.googleapis.com/oauth2/v2/userinfo';
const GOOGLE_EVENTS_ENDPOINT = 'https://www.googleapis.com/calendar/v3/calendars/primary/events';
const MAX_GOOGLE_EVENTS_DAYS = 31;

// Single-use OAuth state JTI store to block callback state replay within the 10m window
const consumedOAuthStateJtis = new Map();

function consumeOAuthStateJti(jti, expSeconds) {
  const now = Date.now();
  for (const [key, expMs] of consumedOAuthStateJtis.entries()) {
    if (expMs <= now) {
      consumedOAuthStateJtis.delete(key);
    }
  }
  if (!jti || consumedOAuthStateJtis.has(jti)) {
    return false;
  }
  const expiryMs = expSeconds ? expSeconds * 1000 : now + 10 * 60 * 1000;
  consumedOAuthStateJtis.set(jti, expiryMs);
  return true;
}

export function clearConsumedOAuthStateJtis() {
  consumedOAuthStateJtis.clear();
}

export function isGoogleConfigured() {
  return Boolean(
    process.env.GOOGLE_CLIENT_ID &&
      process.env.GOOGLE_CLIENT_SECRET &&
      process.env.GOOGLE_REDIRECT_URI
  );
}

function getPrimaryClientOrigin() {
  const first = (process.env.CLIENT_URL || 'http://localhost:5173')
    .split(',')
    .map((o) => o.trim())
    .find(Boolean);
  return first || 'http://localhost:5173';
}

function getLocalDateKeyFallback(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate()
  ).padStart(2, '0')}`;
}

export async function getGoogleStatus(req, res, next) {
  try {
    const configured = isGoogleConfigured();
    if (!configured) {
      return res.status(200).json({
        configured: false,
        connected: false,
        email: null,
        message: 'Configure Google Calendar env vars in server/.env',
      });
    }

    const user = await User.findById(req.user._id);
    if (!user) {
      return res.status(404).json({ error: 'User not found.' });
    }

    return res.status(200).json({
      configured: true,
      connected: Boolean(user.googleCalendar?.connected),
      email: user.googleCalendar?.email || null,
      message: user.googleCalendar?.connected
        ? 'Connected to Google Calendar'
        : 'Ready to connect Google Calendar',
    });
  } catch (err) {
    return next(err);
  }
}

export async function getGoogleAuthUrl(req, res, next) {
  try {
    if (!isGoogleConfigured()) {
      return res.status(503).json({
        configured: false,
        error: 'Configure Google Calendar OAuth variables in server/.env first.',
      });
    }

    const secret = process.env.JWT_SECRET;
    if (!secret) {
      return res.status(500).json({ error: 'Server JWT_SECRET is not configured.' });
    }

    const state = jwt.sign(
      {
        sub: req.user._id.toString(),
        purpose: 'google_calendar_oauth',
        jti: crypto.randomUUID(),
      },
      secret,
      { expiresIn: '10m', algorithm: 'HS256' }
    );

    const params = new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID,
      redirect_uri: process.env.GOOGLE_REDIRECT_URI,
      response_type: 'code',
      scope:
        'https://www.googleapis.com/auth/calendar.readonly https://www.googleapis.com/auth/userinfo.email',
      access_type: 'offline',
      prompt: 'consent',
      state,
    });

    return res.status(200).json({
      configured: true,
      url: `${GOOGLE_AUTH_ENDPOINT}?${params.toString()}`,
    });
  } catch (err) {
    return next(err);
  }
}

export async function googleAuthCallback(req, res) {
  const clientUrl = getPrimaryClientOrigin();
  try {
    if (!isGoogleConfigured()) {
      return res.redirect(`${clientUrl}/?gcal=unconfigured`);
    }

    const { code, state, error: oauthError } = req.query;
    if (oauthError || typeof code !== 'string' || typeof state !== 'string') {
      return res.redirect(`${clientUrl}/?gcal=error`);
    }

    const secret = process.env.JWT_SECRET;
    if (!secret) {
      return res.redirect(`${clientUrl}/?gcal=error`);
    }
    const decoded = jwt.verify(state, secret, { algorithms: ['HS256'] });
    if (
      !decoded ||
      decoded.purpose !== 'google_calendar_oauth' ||
      typeof decoded.sub !== 'string' ||
      !mongoose.isValidObjectId(decoded.sub) ||
      !consumeOAuthStateJti(decoded.jti, decoded.exp)
    ) {
      return res.redirect(`${clientUrl}/?gcal=error`);
    }

    const tokenRes = await fetch(GOOGLE_TOKEN_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: process.env.GOOGLE_CLIENT_ID,
        client_secret: process.env.GOOGLE_CLIENT_SECRET,
        redirect_uri: process.env.GOOGLE_REDIRECT_URI,
        grant_type: 'authorization_code',
      }),
    });

    if (!tokenRes.ok) {
      return res.redirect(`${clientUrl}/?gcal=error`);
    }

    const tokenData = await tokenRes.json();
    let calendarEmail = null;

    if (tokenData.access_token) {
      try {
        const profileRes = await fetch(GOOGLE_USERINFO_ENDPOINT, {
          headers: { Authorization: `Bearer ${tokenData.access_token}` },
        });
        if (profileRes.ok) {
          const profile = await profileRes.json();
          calendarEmail = profile.email || null;
        }
      } catch {
        // Optional profile lookup failure is non-fatal
      }
    }

    const user = await User.findById(decoded.sub).select('+googleCalendar.refreshToken');
    if (!user) {
      return res.redirect(`${clientUrl}/?gcal=error`);
    }

    const expiresInSec = Number(tokenData.expires_in) || 3600;
    user.googleCalendar = {
      connected: true,
      email: calendarEmail || user.googleCalendar?.email || null,
      accessToken: tokenData.access_token || null,
      refreshToken: tokenData.refresh_token || user.googleCalendar?.refreshToken || null,
      expiryDate: new Date(Date.now() + expiresInSec * 1000),
    };
    await user.save();

    return res.redirect(`${clientUrl}/?gcal=connected`);
  } catch {
    return res.redirect(`${clientUrl}/?gcal=error`);
  }
}

export async function disconnectGoogle(req, res, next) {
  try {
    const user = await User.findById(req.user._id);
    if (!user) {
      return res.status(404).json({ error: 'User not found.' });
    }

    user.googleCalendar = {
      connected: false,
      email: null,
      accessToken: null,
      refreshToken: null,
      expiryDate: null,
    };
    await user.save();

    return res.status(200).json({
      configured: isGoogleConfigured(),
      connected: false,
      email: null,
    });
  } catch (err) {
    return next(err);
  }
}

async function ensureValidAccessToken(user) {
  const accessToken = user.googleCalendar?.accessToken;
  const refreshToken = user.googleCalendar?.refreshToken;
  const expiryMs = user.googleCalendar?.expiryDate
    ? new Date(user.googleCalendar.expiryDate).getTime()
    : 0;

  if (accessToken && expiryMs > Date.now() + 60000) {
    return accessToken;
  }

  if (!refreshToken) {
    return accessToken || null;
  }

  const refreshRes = await fetch(GOOGLE_TOKEN_ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID,
      client_secret: process.env.GOOGLE_CLIENT_SECRET,
      refresh_token: refreshToken,
      grant_type: 'refresh_token',
    }),
  });

  if (!refreshRes.ok) {
    return null;
  }

  const refreshed = await refreshRes.json();
  if (!refreshed.access_token) return null;

  user.googleCalendar.accessToken = refreshed.access_token;
  user.googleCalendar.expiryDate = new Date(
    Date.now() + (Number(refreshed.expires_in) || 3600) * 1000
  );
  await user.save();
  return refreshed.access_token;
}

export async function getGoogleEvents(req, res, next) {
  try {
    const configured = isGoogleConfigured();
    if (!configured) {
      return res.status(200).json({
        configured: false,
        connected: false,
        events: [],
        message: 'Configure Google Calendar env vars in server/.env',
      });
    }

    const user = await User.findById(req.user._id).select(
      '+googleCalendar.accessToken +googleCalendar.refreshToken'
    );
    if (!user || !user.googleCalendar?.connected) {
      return res.status(200).json({
        configured: true,
        connected: false,
        events: [],
      });
    }

    const startKey =
      typeof req.query.startDate === 'string'
        ? req.query.startDate.trim()
        : typeof req.query.date === 'string'
        ? req.query.date.trim()
        : getLocalDateKeyFallback(new Date());
    const endKey =
      typeof req.query.endDate === 'string' ? req.query.endDate.trim() : startKey;

    if (!isValidDateKey(startKey) || !isValidDateKey(endKey) || endKey < startKey) {
      return res.status(400).json({ error: 'Invalid date range for Google Calendar events.' });
    }
    if (getInclusiveDateSpanDays(startKey, endKey) > MAX_GOOGLE_EVENTS_DAYS) {
      return res
        .status(400)
        .json({ error: `Google Calendar date range cannot exceed ${MAX_GOOGLE_EVENTS_DAYS} days.` });
    }

    const tzResult = parseTimezoneOffsetMinutes(req.query.tzOffset, 0);
    if (tzResult.error) {
      return res.status(400).json({ error: tzResult.error });
    }
    const tzOffset = tzResult.value;
    const minDate = combineDateKeyAndHHMMToDate(startKey, '00:00', tzOffset);
    const maxBase = combineDateKeyAndHHMMToDate(endKey, '23:59', tzOffset);
    const maxDate = new Date(maxBase.getTime() + 59999);

    const token = await ensureValidAccessToken(user);
    if (!token) {
      return res.status(200).json({
        configured: true,
        connected: false,
        events: [],
        message: 'Google session expired. Please reconnect Google Calendar.',
      });
    }

    const params = new URLSearchParams({
      singleEvents: 'true',
      orderBy: 'startTime',
      timeMin: minDate.toISOString(),
      timeMax: maxDate.toISOString(),
    });

    const apiRes = await fetch(`${GOOGLE_EVENTS_ENDPOINT}?${params.toString()}`, {
      headers: { Authorization: `Bearer ${token}` },
    });

    if (apiRes.status === 401) {
      user.googleCalendar.connected = false;
      user.googleCalendar.accessToken = null;
      await user.save();
      return res.status(200).json({
        configured: true,
        connected: false,
        events: [],
        message: 'Google authorization revoked. Please reconnect.',
      });
    }

    if (!apiRes.ok) {
      return res.status(502).json({ error: 'Failed to fetch events from Google Calendar.' });
    }

    const data = await apiRes.json();
    const events = (data.items || [])
      .filter((item) => item?.status !== 'cancelled')
      .filter((item) => item?.transparency !== 'transparent')
      .filter((item) => item?.start?.dateTime && item?.end?.dateTime)
      .map((item) => ({
        id: `gcal_${item.id}`,
        summary: item.summary ? `Busy · ${item.summary}` : 'Busy (Google Calendar)',
        start: item.start.dateTime,
        end: item.end.dateTime,
        isBusyBlock: true,
        source: 'google',
      }));

    return res.status(200).json({
      configured: true,
      connected: true,
      email: user.googleCalendar.email || null,
      events,
    });
  } catch (err) {
    return next(err);
  }
}
