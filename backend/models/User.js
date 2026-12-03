import mongoose from 'mongoose';

const resumeVersionSchema = new mongoose.Schema(
  {
    label: { type: String, required: true, trim: true, maxlength: 80 },
    fileName: { type: String, required: true, trim: true },
    text: { type: String, required: true },
    wordCount: { type: Number, default: 0 },
    fileUrl: { type: String, default: '' },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    passwordHash: {
      type: String,
      default: null,
    },
    authProvider: {
      type: String,
      enum: ['local', 'google', 'both'],
      default: 'local',
    },
    googleId: {
      type: String,
      default: null,
    },
    avatar: {
      type: String,
      default: '',
    },
    isVerified: {
      type: Boolean,
      default: false,
    },
    otpHash: {
      type: String,
      default: null,
    },
    otpExpiresAt: {
      type: Date,
      default: null,
    },
    otpAttempts: {
      type: Number,
      default: 0,
    },
    otpLastSentAt: {
      type: Date,
      default: null,
    },
    resumeText: {
      type: String,
      default: '',
    },
    resumeFileName: {
      type: String,
      default: '',
    },
    resumeUpdatedAt: {
      type: Date,
      default: null,
    },
    resumes: {
      type: [resumeVersionSchema],
      default: [],
    },
    activeResumeId: {
      type: String,
      default: null,
    },
    savedJobIds: {
      type: [String],
      default: [],
    },
    savedSearches: {
      type: [
        new mongoose.Schema(
          {
            name: { type: String, required: true, trim: true, maxlength: 80 },
            q: { type: String, default: '' },
            skill: { type: String, default: '' },
            role: { type: String, default: 'All' },
            location: { type: String, default: 'All' },
            minPackage: { type: Number, default: 0 },
            remoteOnly: { type: Boolean, default: false },
            emailAlert: { type: Boolean, default: true },
            createdAt: { type: Date, default: Date.now },
          },
          { _id: true }
        ),
      ],
      default: [],
    },
    followedCompanies: {
      type: [String],
      default: [],
    },
    weeklyGoal: {
      type: Number,
      default: 5,
      min: 1,
      max: 50,
    },
  },
  { timestamps: true }
);

export const User = mongoose.model('User', userSchema);
