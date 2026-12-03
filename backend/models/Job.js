import mongoose from 'mongoose';

const jobSchema = new mongoose.Schema(
  {
    externalId: {
      type: String,
      unique: true,
      sparse: true,
    },
    source: {
      type: String,
      enum: ['curated', 'remotive', 'arbeitnow', 'himalayas', 'user', 'external'],
      default: 'curated',
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    company: {
      type: String,
      required: true,
      trim: true,
    },
    companyLogo: {
      type: String,
      default: '',
    },
    location: {
      type: String,
      required: true,
      trim: true,
    },
    isRemote: {
      type: Boolean,
      default: false,
    },
    roleCategory: {
      type: String,
      default: 'Software Engineering',
    },
    jobType: {
      type: String,
      default: 'Full-time',
    },
    experienceLevel: {
      type: String,
      default: 'Mid-Level',
    },
    packageDisplay: {
      type: String,
      required: true,
    },
    packageMinLPA: {
      type: Number,
      default: 0,
    },
    packageMaxLPA: {
      type: Number,
      default: 0,
    },
    deadline: {
      type: Date,
      required: true,
    },
    postedAt: {
      type: Date,
      default: Date.now,
    },
    skills: {
      type: [String],
      default: [],
    },
    keywords: {
      type: [String],
      default: [],
    },
    description: {
      type: String,
      required: true,
    },
    responsibilities: {
      type: [String],
      default: [],
    },
    requirements: {
      type: [String],
      default: [],
    },
    applyUrl: {
      type: String,
      default: '',
    },
    postedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    language: {
      type: String,
      default: 'en',
    },
    translations: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
  },
  { timestamps: true }
);

jobSchema.index({ title: 'text', company: 'text', location: 'text', description: 'text', skills: 'text' });

export const Job = mongoose.model('Job', jobSchema);
