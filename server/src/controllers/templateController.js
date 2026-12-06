import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { RoutineTemplate } from '../models/RoutineTemplate.js';
import { Task } from '../models/Task.js';
import { combineDateKeyAndHHMMToDate } from '../utils/recurrence.js';
import {
  isSafeCategoryKey,
  isValidDateKey,
  parseBoundedFiniteNumber,
  parseTimezoneOffsetMinutes,
} from '../utils/validation.js';

const HHMM_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;
const MAX_SUBTASKS_PER_TEMPLATE_ITEM = 50;

function sanitizeTemplateTasks(rawTasks) {
  if (!Array.isArray(rawTasks) || rawTasks.length === 0) {
    return { error: 'Template must include at least one task.' };
  }
  if (rawTasks.length > 50) {
    return { error: 'Template cannot exceed 50 tasks.' };
  }

  const items = [];
  for (const raw of rawTasks) {
    if (!raw || typeof raw !== 'object') {
      return { error: 'Invalid template task entry.' };
    }
    const title = typeof raw.title === 'string' ? raw.title.trim().slice(0, 140) : '';
    if (!title) {
      return { error: 'Every template task must have a title.' };
    }

    const startHHMM =
      typeof raw.startHHMM === 'string' && HHMM_REGEX.test(raw.startHHMM)
        ? raw.startHHMM
        : null;
    const endHHMM =
      typeof raw.endHHMM === 'string' && HHMM_REGEX.test(raw.endHHMM)
        ? raw.endHHMM
        : null;

    if (startHHMM && endHHMM && endHHMM <= startHHMM) {
      return { error: `Template task "${title}" has endHHMM earlier than startHHMM.` };
    }

    if (Array.isArray(raw.subtasks) && raw.subtasks.length > MAX_SUBTASKS_PER_TEMPLATE_ITEM) {
      return {
        error: `Template task "${title}" cannot exceed ${MAX_SUBTASKS_PER_TEMPLATE_ITEM} sub-tasks.`,
      };
    }

    const subtasks = Array.isArray(raw.subtasks)
      ? raw.subtasks
          .map((sub) => {
            const subTitle =
              typeof sub === 'string'
                ? sub.trim().slice(0, 160)
                : typeof sub?.title === 'string'
                ? sub.title.trim().slice(0, 160)
                : '';
            return subTitle ? { title: subTitle } : null;
          })
          .filter(Boolean)
      : [];

    let durationMinutes = 30;
    if (raw.durationMinutes !== undefined && raw.durationMinutes !== null) {
      const parsedDur = parseBoundedFiniteNumber(raw.durationMinutes, {
        min: 1,
        max: 1440,
        integer: true,
        fieldName: 'durationMinutes',
      });
      if (parsedDur.error) {
        return { error: parsedDur.error };
      }
      durationMinutes = parsedDur.value;
    }

    const category =
      typeof raw.category === 'string' && raw.category.trim() && isSafeCategoryKey(raw.category)
        ? raw.category.trim().slice(0, 40)
        : 'Deep Work';

    items.push({
      templateItemId:
        typeof raw.templateItemId === 'string' && raw.templateItemId.trim()
          ? raw.templateItemId.trim().slice(0, 64)
          : `tpl_item_${crypto.randomUUID().slice(0, 10)}`,
      title,
      description:
        typeof raw.description === 'string' ? raw.description.trim().slice(0, 400) : '',
      category,
      durationMinutes,
      startHHMM: startHHMM && endHHMM ? startHHMM : null,
      endHHMM: startHHMM && endHHMM ? endHHMM : null,
      subtasks,
    });
  }

  return { items };
}

export async function getTemplates(req, res, next) {
  try {
    const templates = await RoutineTemplate.find({ userId: req.user._id }).sort({
      createdAt: -1,
    });
    return res.status(200).json({ templates: templates.map((t) => t.toJSON()) });
  } catch (err) {
    return next(err);
  }
}

export async function createTemplate(req, res, next) {
  try {
    const { name, description, tasks } = req.body || {};
    const cleanName = typeof name === 'string' ? name.trim().slice(0, 80) : '';
    if (!cleanName) {
      return res.status(400).json({ error: 'Routine name is required.' });
    }

    const { items, error } = sanitizeTemplateTasks(tasks);
    if (error) {
      return res.status(400).json({ error });
    }

    const template = await RoutineTemplate.create({
      userId: req.user._id,
      name: cleanName,
      description:
        typeof description === 'string' ? description.trim().slice(0, 240) : '',
      tasks: items,
    });

    return res.status(201).json({ template: template.toJSON() });
  } catch (err) {
    return next(err);
  }
}

export async function deleteTemplate(req, res, next) {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ error: 'Invalid template ID format.' });
    }

    const template = await RoutineTemplate.findOneAndDelete({
      _id: id,
      userId: req.user._id,
    });
    if (!template) {
      return res.status(404).json({ error: 'Routine template not found.' });
    }

    return res.status(200).json({ message: 'Routine template deleted.', id });
  } catch (err) {
    return next(err);
  }
}

export async function applyTemplate(req, res, next) {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ error: 'Invalid template ID format.' });
    }

    const template = await RoutineTemplate.findOne({ _id: id, userId: req.user._id });
    if (!template) {
      return res.status(404).json({ error: 'Routine template not found.' });
    }

    const { dateKey, timezoneOffsetMinutes = 0 } = req.body || {};
    if (typeof dateKey !== 'string' || !isValidDateKey(dateKey.trim())) {
      return res.status(400).json({ error: 'A valid dateKey (YYYY-MM-DD) is required.' });
    }
    const offsetResult = parseTimezoneOffsetMinutes(timezoneOffsetMinutes, 0);
    if (offsetResult.error) {
      return res.status(400).json({ error: offsetResult.error });
    }
    const cleanDateKey = dateKey.trim();
    const safeTzOffset = offsetResult.value;
    const templateIdStr = template._id.toString();

    // Prevent duplicating already-applied template tasks on the same day
    const existingTasks = await Task.find({
      userId: req.user._id,
      dateKey: cleanDateKey,
      isInbox: { $ne: true },
      templateId: templateIdStr,
    }).select('templateItemId');

    const alreadyAppliedIds = new Set(
      existingTasks.map((t) => t.templateItemId).filter(Boolean)
    );

    const docsToInsert = [];
    let skippedCount = 0;

    for (const item of template.tasks) {
      if (alreadyAppliedIds.has(item.templateItemId)) {
        skippedCount += 1;
        continue;
      }

      const scheduledStart =
        item.startHHMM && item.endHHMM
          ? combineDateKeyAndHHMMToDate(cleanDateKey, item.startHHMM, safeTzOffset)
          : null;
      const scheduledEnd =
        item.startHHMM && item.endHHMM
          ? combineDateKeyAndHHMMToDate(cleanDateKey, item.endHHMM, safeTzOffset)
          : null;

      docsToInsert.push({
        userId: req.user._id,
        title: item.title,
        description: item.description,
        category: item.category,
        status: 'pending',
        scheduledStart,
        scheduledEnd,
        durationMinutes: item.durationMinutes,
        actualTimeSpentSeconds: 0,
        isInbox: false,
        dateKey: cleanDateKey,
        recurrence: 'none',
        recurrenceSourceId: null,
        templateId: templateIdStr,
        templateItemId: item.templateItemId,
        subtasks: (item.subtasks || []).map((s) => ({
          id: `sub_${crypto.randomUUID().slice(0, 12)}`,
          title: s.title,
          isCompleted: false,
        })),
      });
      alreadyAppliedIds.add(item.templateItemId);
    }

    const inserted = docsToInsert.length > 0 ? await Task.insertMany(docsToInsert) : [];

    return res.status(200).json({
      appliedTasks: inserted.map((t) => t.toJSON()),
      skippedCount,
      totalInTemplate: template.tasks.length,
    });
  } catch (err) {
    return next(err);
  }
}
