import mongoose from 'mongoose';
import { applyReview, nextReviewState } from '../scheduling/reviewSchedule.js';

const flashcardSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  content: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Content',
    required: true
  },
  lastReviewed: {
    type: Date,
    default: Date.now
  },
  nextReview: {
    type: Date,
    default: Date.now
  },
  interval: {
    type: Number,
    default: 0
  },
  ease: {
    type: Number,
    default: 2.5
  },
  reviewCount: {
    type: Number,
    default: 0
  },
}, { timestamps: true });

// Compound index to ensure a user can't have duplicate content in their flashcards
flashcardSchema.index({ user: 1, content: 1 }, { unique: true });

const PREVIEW_QUALITIES = ['Again', 'Hard', 'Good', 'Easy'];

/**
 * Pure calculation of the next review state for a given quality rating.
 * Does not mutate the document.
 * Interval is in whole days; 0 means due again today.
 */
flashcardSchema.methods.calculateNextReviewState = function(quality) {
  return nextReviewState({
    reviewCount: this.reviewCount,
    interval: this.interval,
    ease: this.ease,
    quality,
  });
};

/** Preview intervals (in days) for each quality button without saving. */
flashcardSchema.methods.previewIntervals = function() {
  return PREVIEW_QUALITIES.reduce((acc, quality) => {
    acc[quality] = this.calculateNextReviewState(quality).interval;
    return acc;
  }, {});
};

flashcardSchema.methods.updateReview = function(quality) {
  const applied = applyReview({
    reviewCount: this.reviewCount,
    interval: this.interval,
    ease: this.ease,
  }, quality, new Date());
  this.reviewCount = applied.reviewCount;
  this.lastReviewed = applied.lastReviewed;
  this.ease = applied.ease;
  this.interval = applied.interval;
  this.nextReview = applied.nextReview;
  return this.save();
};

flashcardSchema.statics.getDueFlashcards = function(userId, limit = 100) {
  const now = new Date();
  return this.find({
    user: userId,
    nextReview: { $lte: now }
  })
  .sort({ nextReview: 1 })
  .limit(limit)
  .populate('content');
};

const Flashcard = mongoose.model('Flashcard', flashcardSchema);

export default Flashcard;
