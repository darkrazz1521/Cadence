import { DailyReflection } from '../models/DailyReflection.js';
import { isValidDateKey, parseBoundedFiniteNumber } from '../utils/validation.js';

export async function getReflections(req, res, next) {
  try {
    const { date, limit } = req.query;

    if (date !== undefined) {
      if (typeof date !== 'string' || !isValidDateKey(date.trim())) {
        return res.status(400).json({ error: 'Query parameter "date" must use YYYY-MM-DD.' });
      }
      const doc = await DailyReflection.findOne({
        userId: req.user._id,
        dateKey: date.trim(),
      });
      return res.status(200).json({
        reflection: doc ? doc.toJSON() : null,
      });
    }

    const parsedLimit =
      limit !== undefined && Number.isFinite(Number(limit))
        ? Math.max(1, Math.min(100, Math.round(Number(limit))))
        : 30;
    const docs = await DailyReflection.find({ userId: req.user._id })
      .sort({ dateKey: -1 })
      .limit(parsedLimit);

    return res.status(200).json({
      reflections: docs.map((d) => d.toJSON()),
    });
  } catch (err) {
    return next(err);
  }
}

export async function upsertReflection(req, res, next) {
  try {
    const dateKey = typeof req.params.dateKey === 'string' ? req.params.dateKey.trim() : '';
    if (!isValidDateKey(dateKey)) {
      return res.status(400).json({ error: 'dateKey parameter must use YYYY-MM-DD format.' });
    }

    const { winOfDay, completedCount, plannedCount, focusedSeconds } = req.body || {};
    if (typeof winOfDay !== 'string') {
      return res.status(400).json({ error: 'winOfDay must be a string.' });
    }

    let safeCompleted = 0;
    if (completedCount !== undefined && completedCount !== null) {
      const parsed = parseBoundedFiniteNumber(completedCount, {
        min: 0,
        max: 10000,
        integer: true,
        fieldName: 'completedCount',
      });
      if (parsed.error) return res.status(400).json({ error: parsed.error });
      safeCompleted = parsed.value;
    }

    let safePlanned = 0;
    if (plannedCount !== undefined && plannedCount !== null) {
      const parsed = parseBoundedFiniteNumber(plannedCount, {
        min: 0,
        max: 10000,
        integer: true,
        fieldName: 'plannedCount',
      });
      if (parsed.error) return res.status(400).json({ error: parsed.error });
      safePlanned = parsed.value;
    }

    let safeFocusedSeconds = 0;
    if (focusedSeconds !== undefined && focusedSeconds !== null) {
      const parsed = parseBoundedFiniteNumber(focusedSeconds, {
        min: 0,
        max: 31622400,
        integer: true,
        fieldName: 'focusedSeconds',
      });
      if (parsed.error) return res.status(400).json({ error: parsed.error });
      safeFocusedSeconds = parsed.value;
    }

    const cleanWin = winOfDay.trim().slice(0, 500);
    const update = {
      winOfDay: cleanWin,
      completedCount: safeCompleted,
      plannedCount: safePlanned,
      focusedSeconds: safeFocusedSeconds,
    };

    const doc = await DailyReflection.findOneAndUpdate(
      { userId: req.user._id, dateKey },
      { $set: update, $setOnInsert: { userId: req.user._id, dateKey } },
      { new: true, upsert: true, runValidators: true }
    );

    return res.status(200).json({ reflection: doc.toJSON() });
  } catch (err) {
    return next(err);
  }
}
