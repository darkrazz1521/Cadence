import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { DailyReflection } from '../models/DailyReflection.js';
import { RoutineTemplate } from '../models/RoutineTemplate.js';
import { Task } from '../models/Task.js';
import { User } from '../models/User.js';
import { revokeToken } from '../middleware/authMiddleware.js';

const BCRYPT_SALT_ROUNDS = 10;

function signAuthToken(user) {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error('JWT_SECRET is not configured on the server.');
  }
  const expiresIn = process.env.JWT_EXPIRES_IN || '7d';
  return jwt.sign(
    {
      sub: user.id,
      email: user.email,
      jti: crypto.randomUUID(),
    },
    secret,
    { expiresIn, algorithm: 'HS256' }
  );
}

export async function register(req, res, next) {
  try {
    const { name, email, password } = req.body || {};

    if (typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({ error: 'Name is required.' });
    }
    const cleanEmail = typeof email === 'string' ? email.trim() : '';
    if (!cleanEmail || cleanEmail.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return res.status(400).json({ error: 'Please provide a valid email address.' });
    }
    if (typeof password !== 'string' || password.length < 8) {
      return res
        .status(400)
        .json({ error: 'Password must be at least 8 characters long.' });
    }
    if (password.length > 128) {
      return res
        .status(400)
        .json({ error: 'Password cannot exceed 128 characters.' });
    }

    const normalizedEmail = cleanEmail.toLowerCase();
    const existing = await User.findOne({ email: normalizedEmail });
    if (existing) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    const passwordHash = await bcrypt.hash(password, BCRYPT_SALT_ROUNDS);
    const user = await User.create({
      name: name.trim().slice(0, 80),
      email: normalizedEmail,
      passwordHash,
    });

    const token = signAuthToken(user);
    return res.status(201).json({
      token,
      user: user.toJSON(),
    });
  } catch (err) {
    return next(err);
  }
}

export async function login(req, res, next) {
  try {
    const { email, password } = req.body || {};

    if (
      typeof email !== 'string' ||
      !email.trim() ||
      email.trim().length > 254 ||
      typeof password !== 'string' ||
      !password
    ) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }
    if (password.length > 128) {
      return res.status(400).json({ error: 'Password cannot exceed 128 characters.' });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const user = await User.findOne({ email: normalizedEmail }).select('+passwordHash');

    if (!user) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const isMatch = await bcrypt.compare(password, user.passwordHash);
    if (!isMatch) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const token = signAuthToken(user);
    return res.status(200).json({
      token,
      user: user.toJSON(),
    });
  } catch (err) {
    return next(err);
  }
}

export async function logout(req, res) {
  if (req.token) {
    revokeToken(req.token, req.tokenPayload?.exp);
  }
  return res.status(200).json({ message: 'Logged out successfully.' });
}

export async function getMe(req, res) {
  return res.status(200).json({ user: req.user.toJSON() });
}

export async function changePassword(req, res, next) {
  try {
    const { currentPassword, newPassword } = req.body || {};

    if (
      typeof currentPassword !== 'string' ||
      !currentPassword ||
      currentPassword.length > 128
    ) {
      return res.status(400).json({ error: 'Current password is required.' });
    }
    if (typeof newPassword !== 'string' || newPassword.length < 8) {
      return res
        .status(400)
        .json({ error: 'New password must be at least 8 characters long.' });
    }
    if (newPassword.length > 128) {
      return res
        .status(400)
        .json({ error: 'New password cannot exceed 128 characters.' });
    }
    if (currentPassword === newPassword) {
      return res
        .status(400)
        .json({ error: 'New password must be different from your current password.' });
    }

    const user = await User.findById(req.user._id).select('+passwordHash');
    if (!user) {
      return res.status(401).json({ error: 'Account no longer exists.' });
    }

    const isMatch = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!isMatch) {
      return res.status(401).json({ error: 'Current password is incorrect.' });
    }

    const changedAtSec = Math.floor(Date.now() / 1000);
    user.passwordHash = await bcrypt.hash(newPassword, BCRYPT_SALT_ROUNDS);
    user.passwordChangedAt = new Date(changedAtSec * 1000);
    await user.save();

    if (req.token) {
      revokeToken(req.token, req.tokenPayload?.exp);
    }
    const token = signAuthToken(user);

    return res.status(200).json({
      message: 'Password updated successfully.',
      token,
      user: user.toJSON(),
    });
  } catch (err) {
    return next(err);
  }
}

export async function deleteAccount(req, res, next) {
  try {
    const { password } = req.body || {};
    if (typeof password !== 'string' || !password || password.length > 128) {
      return res
        .status(400)
        .json({ error: 'Password confirmation is required to delete your account.' });
    }

    const user = await User.findById(req.user._id).select('+passwordHash');
    if (!user) {
      return res.status(404).json({ error: 'Account not found.' });
    }

    const isMatch = await bcrypt.compare(password, user.passwordHash);
    if (!isMatch) {
      return res.status(401).json({ error: 'Incorrect password. Account deletion aborted.' });
    }

    await Promise.all([
      Task.deleteMany({ userId: user._id }),
      RoutineTemplate.deleteMany({ userId: user._id }),
      DailyReflection.deleteMany({ userId: user._id }),
      User.deleteOne({ _id: user._id }),
    ]);

    if (req.token) {
      revokeToken(req.token, req.tokenPayload?.exp);
    }

    return res.status(200).json({
      message: 'Account and all associated data permanently deleted.',
    });
  } catch (err) {
    return next(err);
  }
}
