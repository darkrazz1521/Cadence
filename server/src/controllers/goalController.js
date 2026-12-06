import { User } from '../models/User.js';
import { isForbiddenObjectKey } from '../utils/validation.js';

function normalizeGoalsObject(rawGoals) {
  if (!rawGoals) return {};
  const entries =
    rawGoals instanceof Map ? Array.from(rawGoals.entries()) : Object.entries(rawGoals);
  const result = {};
  for (const [key, val] of entries) {
    const cleanKey = typeof key === 'string' ? key.trim().slice(0, 40) : '';
    if (!cleanKey || isForbiddenObjectKey(cleanKey)) continue;
    const num = Number(val);
    if (Number.isFinite(num) && num > 0) {
      Object.defineProperty(result, cleanKey, {
        value: Math.round(num * 10) / 10,
        enumerable: true,
        writable: true,
        configurable: true,
      });
    }
  }
  return result;
}

export async function getGoals(req, res, next) {
  try {
    const user = await User.findById(req.user._id);
    if (!user) {
      return res.status(404).json({ error: 'User not found.' });
    }
    return res.status(200).json({
      goals: normalizeGoalsObject(user.weeklyCategoryGoals),
    });
  } catch (err) {
    return next(err);
  }
}

export async function updateGoals(req, res, next) {
  try {
    const incoming = req.body?.goals;
    if (!incoming || typeof incoming !== 'object' || Array.isArray(incoming)) {
      return res.status(400).json({ error: 'Provide a valid goals object mapping category to hours.' });
    }

    const entries = Object.entries(incoming);
    if (entries.length > 25) {
      return res.status(400).json({ error: 'Cannot store more than 25 category goals.' });
    }

    const sanitizedGoals = {};
    for (const [rawCategory, rawHours] of entries) {
      const category = typeof rawCategory === 'string' ? rawCategory.trim().slice(0, 40) : '';
      if (
        !category ||
        category.startsWith('$') ||
        category.includes('.') ||
        isForbiddenObjectKey(rawCategory) ||
        isForbiddenObjectKey(category)
      ) {
        return res.status(400).json({ error: 'Invalid category name in goals.' });
      }
      const hours = Number(rawHours);
      if (!Number.isFinite(hours) || hours < 0 || hours > 168) {
        return res
          .status(400)
          .json({ error: `Weekly goal hours for "${category}" must be between 0 and 168.` });
      }
      if (hours > 0) {
        Object.defineProperty(sanitizedGoals, category, {
          value: Math.round(hours * 10) / 10,
          enumerable: true,
          writable: true,
          configurable: true,
        });
      }
    }

    const user = await User.findById(req.user._id);
    if (!user) {
      return res.status(404).json({ error: 'User not found.' });
    }

    user.weeklyCategoryGoals = sanitizedGoals;
    await user.save();

    return res.status(200).json({
      goals: normalizeGoalsObject(user.weeklyCategoryGoals),
    });
  } catch (err) {
    return next(err);
  }
}
