import mongoose from 'mongoose';

const DATE_KEY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

const dailyReflectionSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    dateKey: {
      type: String,
      required: true,
      validate: {
        validator(val) {
          return typeof val === 'string' && DATE_KEY_REGEX.test(val);
        },
        message: 'dateKey must use YYYY-MM-DD format',
      },
    },
    winOfDay: {
      type: String,
      default: '',
      trim: true,
      maxlength: [500, 'Reflection cannot exceed 500 characters'],
    },
    completedCount: {
      type: Number,
      min: 0,
      max: 10000,
      default: 0,
    },
    plannedCount: {
      type: Number,
      min: 0,
      max: 10000,
      default: 0,
    },
    focusedSeconds: {
      type: Number,
      min: 0,
      max: 31622400,
      default: 0,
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

dailyReflectionSchema.index({ userId: 1, dateKey: 1 }, { unique: true });

export const DailyReflection = mongoose.model('DailyReflection', dailyReflectionSchema);
