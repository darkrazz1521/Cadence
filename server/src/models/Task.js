import mongoose from 'mongoose';

const DATE_KEY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

const subtaskSchema = new mongoose.Schema(
  {
    id: {
      type: String,
      required: true,
      trim: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: [160, 'Sub-task title cannot exceed 160 characters'],
    },
    isCompleted: {
      type: Boolean,
      default: false,
    },
  },
  { _id: false }
);

const taskSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: [true, 'Task title is required'],
      trim: true,
      maxlength: [140, 'Task title cannot exceed 140 characters'],
    },
    description: {
      type: String,
      default: '',
      trim: true,
      maxlength: [400, 'Description cannot exceed 400 characters'],
    },
    category: {
      type: String,
      default: 'Deep Work',
      trim: true,
      maxlength: [40, 'Category cannot exceed 40 characters'],
    },
    priority: {
      type: String,
      enum: ['p1', 'p2', 'p3'],
      default: 'p2',
    },
    energy: {
      type: String,
      enum: ['deep', 'light'],
      default: 'deep',
    },
    status: {
      type: String,
      enum: ['pending', 'in_progress', 'completed'],
      default: 'pending',
    },
    timerMode: {
      type: String,
      enum: ['countdown', 'stopwatch'],
      default: 'countdown',
    },
    scheduledStart: {
      type: Date,
      default: null,
    },
    scheduledEnd: {
      type: Date,
      default: null,
    },
    durationMinutes: {
      type: Number,
      required: true,
      min: [0, 'Duration cannot be negative'],
      max: [1440, 'Duration cannot exceed 1440 minutes'],
      default: 30,
      validate: {
        validator(val) {
          if (this.timerMode === 'stopwatch') {
            return Number.isFinite(val) && val >= 0 && val <= 1440;
          }
          return Number.isFinite(val) && val >= 1 && val <= 1440;
        },
        message: 'Countdown tasks must have durationMinutes between 1 and 1440',
      },
    },
    actualTimeSpentSeconds: {
      type: Number,
      min: 0,
      max: [31622400, 'actualTimeSpentSeconds exceeds allowed range'],
      default: 0,
    },
    isInbox: {
      type: Boolean,
      default: false,
      index: true,
    },
    dateKey: {
      type: String,
      default: null,
      validate: {
        validator(val) {
          return val === null || (typeof val === 'string' && DATE_KEY_REGEX.test(val));
        },
        message: 'dateKey must use YYYY-MM-DD format or be null for inbox tasks',
      },
      index: true,
    },
    recurrence: {
      type: String,
      enum: ['none', 'daily', 'weekdays', 'weekly'],
      default: 'none',
    },
    recurrenceSourceId: {
      type: String,
      default: null,
      maxlength: 64,
      index: true,
    },
    templateId: {
      type: String,
      default: null,
      maxlength: 64,
      index: true,
    },
    templateItemId: {
      type: String,
      default: null,
      maxlength: 64,
    },
    subtasks: {
      type: [subtaskSchema],
      default: [],
      validate: {
        validator(arr) {
          return !Array.isArray(arr) || arr.length <= 50;
        },
        message: 'Task cannot exceed 50 sub-tasks',
      },
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        ret.id = ret._id.toString();
        ret.userId = ret.userId ? ret.userId.toString() : null;
        ret.scheduledStart = ret.scheduledStart
          ? new Date(ret.scheduledStart).toISOString()
          : null;
        ret.scheduledEnd = ret.scheduledEnd
          ? new Date(ret.scheduledEnd).toISOString()
          : null;
        ret.isInbox = Boolean(ret.isInbox);
        ret.timerMode = ret.timerMode === 'stopwatch' ? 'stopwatch' : 'countdown';
        ret.priority = ret.priority || 'p2';
        ret.energy = ret.energy || 'deep';
        ret.recurrence = ret.recurrence || 'none';
        ret.recurrenceSourceId = ret.recurrenceSourceId || null;
        ret.templateId = ret.templateId || null;
        ret.templateItemId = ret.templateItemId || null;
        delete ret._id;
        delete ret.__v;
        return ret;
      },
    },
  }
);

taskSchema.index({ userId: 1, dateKey: 1, isInbox: 1 });
taskSchema.index({ userId: 1, isInbox: 1 });
taskSchema.index({ userId: 1, dateKey: 1, recurrenceSourceId: 1 });
taskSchema.index({ userId: 1, dateKey: 1, templateId: 1, templateItemId: 1 });

export const Task = mongoose.model('Task', taskSchema);
