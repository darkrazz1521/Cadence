import { DailyReflection } from '../models/DailyReflection.js';

const DATE_KEY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export async function getReflections(req, res, next) {
  try {
    const { date, limit } = req.query;

    if (date !== undefined) {
      if (typeof date !== 'string' || !DATE_KEY_REGEX.test(date.trim())) {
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

    const parsedLimit = Math.max(1, Math.min(100, Math.round(Number(limit) || 30)));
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
    if (!DATE_KEY_REGEX.test(dateKey)) {
      return res.status(400).json({ error: 'dateKey parameter must use YYYY-MM-DD format.' });
    }

    const { winOfDay, completedCount, plannedCount, focusedSeconds } = req.body || {};
    if (typeof winOfDay !== 'string') {
      return res.status(400).json({ error: 'winOfDay must be a string.' });
    }

    const cleanWin = winOfDay.trim().slice(0, 500);
    const update = {
      winOfDay: cleanWin,
      completedCount: Math.max(0, Math.round(Number(completedCount) || 0)),
      plannedCount: Math.max(0, Math.round(Number(plannedCount) || 0)),
      focusedSeconds: Math.max(0, Math.floor(Number(focusedSeconds) || 0)),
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
