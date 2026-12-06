import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
      minlength: [1, 'Name cannot be empty'],
      maxlength: [80, 'Name cannot exceed 80 characters'],
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Please provide a valid email address'],
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },
    passwordChangedAt: {
      type: Date,
      default: null,
    },
    weeklyCategoryGoals: {
      type: Map,
      of: Number,
      default: () => ({}),
    },
    googleCalendar: {
      connected: { type: Boolean, default: false },
      email: { type: String, default: null, trim: true },
      accessToken: { type: String, default: null, select: false },
      refreshToken: { type: String, default: null, select: false },
      expiryDate: { type: Date, default: null },
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        ret.id = ret._id.toString();
        if (ret.weeklyCategoryGoals instanceof Map) {
          ret.weeklyCategoryGoals = Object.fromEntries(ret.weeklyCategoryGoals);
        } else if (!ret.weeklyCategoryGoals || typeof ret.weeklyCategoryGoals !== 'object') {
          ret.weeklyCategoryGoals = {};
        }
        ret.googleCalendar = {
          connected: Boolean(ret.googleCalendar?.connected),
          email: ret.googleCalendar?.email || null,
        };
        delete ret._id;
        delete ret.__v;
        delete ret.passwordHash;
        delete ret.passwordChangedAt;
        return ret;
      },
    },
  }
);

export const User = mongoose.model('User', userSchema);
