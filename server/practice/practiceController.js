import mongoose from 'mongoose';
import PracticeCard from '../models/PracticeCard.js';
import PracticeAttempt from '../models/PracticeAttempt.js';
import { applyReview } from '../scheduling/reviewSchedule.js';
import { assessPronunciation } from './azureSpeech.js';
import { synthesizeSpeech } from './azureTts.js';
import { dedupeKey } from './dedupe.js';
import { zonedDayBounds } from './day.js';
import { judgeTranscript } from './judge.js';
import { dailyLimit, isOverDailyLimit, newPerDay, practiceTimeZone, startLesson } from './limits.js';
import { ratingToQuality } from './ratings.js';
import { selectNextCard } from './selectNext.js';
import { suggestRating } from './suggestRating.js';
import { validateWav } from './wav.js';

function missing(names) {
  return names.filter((name) => !process.env[name]);
}

function ownedId(id) {
  return mongoose.isValidObjectId(id);
}

async function ownedCard(req, res, id) {
  if (!ownedId(id)) {
    res.status(404).json({ error: 'Card not found.' });
    return null;
  }
  const card = await PracticeCard.findById(id);
  if (!card) {
    res.status(404).json({ error: 'Card not found.' });
    return null;
  }
  if (String(card.user) !== String(req.user.id)) {
    res.status(403).json({ error: 'That card belongs to someone else.' });
    return null;
  }
  return card;
}

function publicCard(card, isNew) {
  return {
    cardId: String(card._id),
    english: card.english,
    hint: card.hint || '',
    lesson: card.lesson ?? null,
    isNew,
    acceptedVariants: card.acceptedVariants || [],
  };
}

export async function getNext(req, res) {
  const cards = await PracticeCard.find({ user: req.user.id }).lean();
  const selection = selectNextCard(cards, {
    now: new Date(),
    timeZone: practiceTimeZone(),
    newPerDay: newPerDay(),
    startLesson: startLesson(),
  });

  if (selection.done) {
    res.json({
      done: true,
      dueCount: selection.dueCount,
      newRemainingToday: 0,
      nextDue: selection.nextDue,
    });
    return;
  }

  const card = await PracticeCard.findById(selection.card._id);
  if (!card) {
    res.status(404).json({ error: 'Card not found.' });
    return;
  }
  if (selection.isNew && !card.introducedAt) {
    card.introducedAt = new Date();
    await card.save();
  }
  res.json(publicCard(card, selection.isNew));
}

export async function assess(req, res) {
  const absent = missing(['AZURE_SPEECH_KEY', 'AZURE_SPEECH_REGION', 'ANTHROPIC_API_KEY']);
  if (absent.length) {
    res.status(503).json({
      error: `Practice scoring is not configured. Missing ${absent.join(', ')}.`,
    });
    return;
  }

  const card = await ownedCard(req, res, req.query.cardId);
  if (!card) return;

  const wav = validateWav(req.body);
  if (!wav.ok) {
    res.status(400).json({ error: wav.error });
    return;
  }

  const bounds = zonedDayBounds(new Date(), practiceTimeZone());
  const used = await PracticeAttempt.countDocuments({
    user: req.user.id,
    createdAt: { $gte: bounds.start, $lt: bounds.end },
  });
  if (isOverDailyLimit(used, dailyLimit())) {
    res.status(429).json({ error: 'Daily practice limit reached. Try again tomorrow.' });
    return;
  }

  let heard;
  try {
    heard = await assessPronunciation({ audio: req.body, referenceText: card.spanish });
  } catch (error) {
    console.error('Practice speech scoring failed:', error.message);
    res.status(502).json({ error: 'Speech scoring failed. Try again.' });
    return;
  }

  if (heard.noSpeech) {
    res.json({ noSpeech: true });
    return;
  }

  const judge = await judgeTranscript({
    englishPrompt: card.english,
    cardAnswer: card.spanish,
    acceptedVariants: card.acceptedVariants,
    transcript: heard.transcript,
    wordScores: (heard.azure.words || []).map((word) => ({
      word: word.word,
      accuracy: word.accuracy,
    })),
  });
  const suggested = suggestRating(judge.verdict, heard.azure.pronunciation);
  const attempt = await PracticeAttempt.create({
    user: req.user.id,
    card: card._id,
    transcript: heard.transcript,
    azure: heard.azure,
    judge,
    suggestedRating: suggested,
  });

  res.json({
    attemptId: String(attempt._id),
    spanish: card.spanish,
    transcript: heard.transcript,
    azure: heard.azure,
    judge,
    suggestedRating: suggested,
  });
}

export async function review(req, res) {
  const quality = ratingToQuality(req.body?.rating);
  if (!quality) {
    res.status(400).json({ error: 'Rating must be again, hard, good, or easy.' });
    return;
  }

  const card = await ownedCard(req, res, req.body?.cardId);
  if (!card) return;
  if (!ownedId(req.body?.attemptId)) {
    res.status(404).json({ error: 'Attempt not found.' });
    return;
  }

  const attempt = await PracticeAttempt.findById(req.body.attemptId);
  if (!attempt) {
    res.status(404).json({ error: 'Attempt not found.' });
    return;
  }
  if (String(attempt.user) !== String(req.user.id)) {
    res.status(403).json({ error: 'That attempt belongs to someone else.' });
    return;
  }
  if (String(attempt.card) !== String(card._id)) {
    res.status(400).json({ error: 'That attempt is for a different card.' });
    return;
  }

  if (!attempt.finalRating) {
    const applied = applyReview(card, quality.name, new Date());
    card.reviewCount = applied.reviewCount;
    card.lastReviewed = applied.lastReviewed;
    card.ease = applied.ease;
    card.interval = applied.interval;
    card.nextReview = applied.nextReview;
    attempt.finalRating = req.body.rating;
    await card.save();
    await attempt.save();
  }

  res.json({
    nextReview: card.nextReview,
    interval: card.interval,
  });
}

export async function skip(req, res) {
  const card = await ownedCard(req, res, req.body?.cardId);
  if (!card) return;
  res.json({ ok: true });
}

export async function acceptVariant(req, res) {
  const card = await ownedCard(req, res, req.body?.cardId);
  if (!card) return;

  const text = String(req.body?.text || '').trim();
  if (!text) {
    res.status(400).json({ error: 'Variant text is required.' });
    return;
  }
  if (text.length > 200) {
    res.status(400).json({ error: 'Variant text must be 200 characters or fewer.' });
    return;
  }

  const folded = text.toLocaleLowerCase('es');
  const exists = card.acceptedVariants.some((variant) => variant.toLocaleLowerCase('es') === folded);
  if (!exists) {
    if (card.acceptedVariants.length >= 10) {
      res.status(400).json({ error: 'This card already has 10 accepted variants.' });
      return;
    }
    card.acceptedVariants.push(text);
    await card.save();
  }

  res.json({ acceptedVariants: card.acceptedVariants });
}

export async function addCard(req, res) {
  const english = String(req.body?.english || '').trim();
  const spanish = String(req.body?.spanish || '').trim();
  if (!english || !spanish) {
    res.status(400).json({ error: 'English and Spanish are required.' });
    return;
  }
  if (english.length > 300 || spanish.length > 300) {
    res.status(400).json({ error: 'English and Spanish must be 300 characters or fewer.' });
    return;
  }

  let hint = '';
  if (req.body?.hint != null && String(req.body.hint).trim()) {
    hint = String(req.body.hint).trim();
    if (hint.length > 200) {
      res.status(400).json({ error: 'Hint must be 200 characters or fewer.' });
      return;
    }
  }

  let lesson;
  if (req.body?.lesson != null && req.body.lesson !== '') {
    lesson = Number(req.body.lesson);
    if (!Number.isFinite(lesson)) {
      res.status(400).json({ error: 'Lesson must be a number.' });
      return;
    }
  }

  const key = dedupeKey(req.user.id, english, spanish);
  const existing = await PracticeCard.findOne({ dedupeKey: key }).select('_id');
  if (existing) {
    res.status(409).json({ error: 'That phrase is already in your practice deck.' });
    return;
  }

  try {
    const card = await PracticeCard.create({
      user: req.user.id,
      english,
      spanish,
      hint,
      lesson,
      source: 'manual',
      dedupeKey: key,
    });
    res.status(201).json({ cardId: String(card._id) });
  } catch (error) {
    if (error?.code === 11000) {
      res.status(409).json({ error: 'That phrase is already in your practice deck.' });
      return;
    }
    throw error;
  }
}

export async function speak(req, res) {
  const absent = missing(['AZURE_SPEECH_KEY', 'AZURE_SPEECH_REGION']);
  if (absent.length) {
    res.status(503).json({
      error: `Practice audio is not configured. Missing ${absent.join(', ')}.`,
    });
    return;
  }

  const text = String(req.query.text || '').trim();
  if (!text || text.length > 300) {
    res.status(400).json({ error: 'Text must be between 1 and 300 characters.' });
    return;
  }
  const speed = req.query.speed === 'slow' ? 'slow' : 'normal';

  try {
    const audio = await synthesizeSpeech(text, speed);
    res.set('Content-Type', 'audio/mpeg');
    res.send(audio);
  } catch (error) {
    console.error('Practice speech synthesis failed:', error.message);
    res.status(502).json({ error: 'Playback failed.' });
  }
}
