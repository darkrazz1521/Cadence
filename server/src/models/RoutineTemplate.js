import mongoose from 'mongoose';

const HHMM_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

const templateSubtaskSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: [160, 'Sub-task title cannot exceed 160 characters'],
    },
  },
  { _id: false }
);

const templateItemSchema = new mongoose.Schema(
  {
    templateItemId: {
      type: String,
      required: true,
      trim: true,
    },
    title: {
      type: String,
      required: [true, 'Template task title is required'],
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
    durationMinutes: {
      type: Number,
      min: 1,
      max: 1440,
      default: 30,
    },
    startHHMM: {
      type: String,
      default: null,
      validate: {
        validator(val) {
          return val === null || (typeof val === 'string' && HHMM_REGEX.test(val));
        },
        message: 'startHHMM must be HH:mm or null',
      },
    },
    endHHMM: {
      type: String,
      default: null,
      validate: {
        validator(val) {
          return val === null || (typeof val === 'string' && HHMM_REGEX.test(val));
        },
        message: 'endHHMM must be HH:mm or null',
      },
    },
    subtasks: {
      type: [templateSubtaskSchema],
      default: [],
      validate: {
        validator(arr) {
          return !Array.isArray(arr) || arr.length <= 50;
        },
        message: 'Template task cannot exceed 50 sub-tasks.',
      },
    },
  },
  { _id: false }
);

const routineTemplateSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: [true, 'Routine name is required'],
      trim: true,
      maxlength: [80, 'Routine name cannot exceed 80 characters'],
    },
    description: {
      type: String,
      default: '',
      trim: true,
      maxlength: [240, 'Routine description cannot exceed 240 characters'],
    },
    tasks: {
      type: [templateItemSchema],
      validate: {
        validator(arr) {
          return Array.isArray(arr) && arr.length > 0 && arr.length <= 50;
        },
        message: 'A routine template must contain between 1 and 50 tasks.',
      },
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        ret.id = ret._id.toString();
        ret.userId = ret.userId ? ret.userId.toString() : null;
        delete ret._id;
        delete ret.__v;
        return ret;
      },
    },
  }
);

export const RoutineTemplate = mongoose.model('RoutineTemplate', routineTemplateSchema);
