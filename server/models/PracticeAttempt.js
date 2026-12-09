import mongoose from 'mongoose';

const wordSchema = new mongoose.Schema({
  word: String,
  accuracy: Number,
  phonemes: [{
    phoneme: String,
    accuracy: Number,
  }],
}, { _id: false });

const practiceAttemptSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  card: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'PracticeCard',
    required: true,
  },
  transcript: {
    type: String,
    default: '',
  },
  azure: {
    accuracy: Number,
    fluency: Number,
    completeness: Number,
    pronunciation: Number,
    words: [wordSchema],
  },
  judge: {
    verdict: String,
    notes: String,
    colombianAlternative: String,
    feedback: String,
    dialectNote: String,
    meaningOk: Boolean,
    saveAsVariant: Boolean,
  },
  suggestedRating: String,
  finalRating: String,
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

practiceAttemptSchema.index({ user: 1, createdAt: 1 });

const PracticeAttempt = mongoose.model('PracticeAttempt', practiceAttemptSchema);

export default PracticeAttempt;
