import mongoose from 'mongoose';
import { dedupeKey } from '../practice/dedupe.js';

const practiceCardSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  lesson: {
    type: Number,
  },
  english: {
    type: String,
    required: true,
    trim: true,
    maxlength: 300,
  },
  spanish: {
    type: String,
    required: true,
    trim: true,
    maxlength: 300,
  },
  hint: {
    type: String,
    trim: true,
    maxlength: 200,
    default: '',
  },
  acceptedVariants: {
    type: [{
      type: String,
      trim: true,
      maxlength: 200,
    }],
    default: [],
    validate: {
      validator: (variants) => variants.length <= 10,
      message: 'At most 10 accepted variants',
    },
  },
  source: {
    type: String,
    enum: ['import', 'manual'],
    default: 'manual',
  },
  dedupeKey: {
    type: String,
    required: true,
  },
  reviewCount: {
    type: Number,
    default: 0,
  },
  lastReviewed: {
    type: Date,
  },
  nextReview: {
    type: Date,
    default: Date.now,
  },
  interval: {
    type: Number,
    default: 0,
  },
  ease: {
    type: Number,
    default: 2.5,
  },
  introducedAt: {
    type: Date,
    default: null,
  },
  suspended: {
    type: Boolean,
    default: false,
  },
}, { timestamps: true });

practiceCardSchema.index({ dedupeKey: 1 }, { unique: true });
practiceCardSchema.index({ user: 1, nextReview: 1 });

practiceCardSchema.pre('validate', function setDedupeKey(next) {
  if (this.user && this.english && this.spanish) {
    this.dedupeKey = dedupeKey(this.user, this.english, this.spanish);
  }
  next();
});

const PracticeCard = mongoose.model('PracticeCard', practiceCardSchema);

export default PracticeCard;
