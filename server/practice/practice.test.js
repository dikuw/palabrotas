import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';
import express from 'express';
import { dedupeKey, normalizePhrase } from './dedupe.js';
import { zonedDayBounds, zonedDayKey } from './day.js';
import { dailyLimit, isOverDailyLimit } from './limits.js';
import practiceRouter from '../routes/practiceRoutes.js';
import { selectNextCard } from './selectNext.js';
import { suggestRating } from './suggestRating.js';
import { applyReview, nextReviewState } from '../scheduling/reviewSchedule.js';
import { buildWav, validateWav } from './wav.js';

const DAY = 24 * 60 * 60 * 1000;

function legacyNext({ reviewCount = 0, interval = 0, ease, quality }) {
  const QUALITY_MAP = { Again: 0, Hard: 2, Good: 3, Easy: 5 };
  const numericQuality = QUALITY_MAP[quality] ?? 3;
  const nextReviewCount = reviewCount + 1;
  const priorInterval = Math.max(interval, 1);
  let nextEase = ease ?? 2.5;
  if (numericQuality === 0) nextEase = Math.max(1.3, nextEase - 0.2);
  else if (numericQuality === 2) nextEase = Math.max(1.3, nextEase - 0.15);
  else if (numericQuality === 5) nextEase = nextEase + 0.15;
  else if (numericQuality === 3 && nextEase < 2.5) nextEase = Math.min(2.5, nextEase + 0.15);

  let nextInterval;
  if (numericQuality === 0) nextInterval = 0;
  else if (reviewCount === 0) {
    if (numericQuality === 2) nextInterval = 1;
    else if (numericQuality === 3) nextInterval = 1;
    else nextInterval = 4;
  } else if (numericQuality === 2) nextInterval = Math.max(1, Math.round(priorInterval * 1.2));
  else if (numericQuality === 3) nextInterval = Math.max(priorInterval + 1, Math.round(priorInterval * nextEase));
  else nextInterval = Math.max(priorInterval + 1, Math.round(priorInterval * nextEase * 1.3));
  if (nextInterval > 0) nextInterval = Math.min(3650, nextInterval);
  return { interval: nextInterval, ease: nextEase, reviewCount: nextReviewCount };
}

test('suggested rating follows verdict and pronunciation', () => {
  assert.equal(suggestRating('wrong', 99), 'again');
  assert.equal(suggestRating('minor_error', 99), 'hard');
  assert.equal(suggestRating('unknown', 99), 'none');
  assert.equal(suggestRating('correct', 90), 'easy');
  assert.equal(suggestRating('variant', 89), 'good');
  assert.equal(suggestRating('variant', 75), 'good');
  assert.equal(suggestRating('correct', 74), 'hard');
  assert.equal(suggestRating('correct', Number.NaN), 'hard');
});

test('WAV validator accepts 16-bit mono 16 kHz and rejects the rest', () => {
  assert.equal(validateWav(buildWav()).ok, true);
  assert.equal(validateWav(buildWav({ seconds: 21 })).ok, false);
  assert.equal(validateWav(buildWav({ channels: 2 })).ok, false);
  assert.equal(validateWav(buildWav({ sampleRate: 44100 })).ok, false);
  assert.equal(validateWav(buildWav({ bitsPerSample: 8 })).ok, false);
  assert.equal(validateWav(buildWav({ audioFormat: 3 })).ok, false);
  assert.equal(validateWav(Buffer.from('not wav')).ok, false);
});

test('daily assessment limit defaults to 200 and blocks at the cap', () => {
  const previous = process.env.PRACTICE_DAILY_LIMIT;
  delete process.env.PRACTICE_DAILY_LIMIT;
  assert.equal(dailyLimit(), 200);
  assert.equal(isOverDailyLimit(199, 200), false);
  assert.equal(isOverDailyLimit(200, 200), true);
  process.env.PRACTICE_DAILY_LIMIT = '5';
  assert.equal(dailyLimit(), 5);
  if (previous == null) delete process.env.PRACTICE_DAILY_LIMIT;
  else process.env.PRACTICE_DAILY_LIMIT = previous;

  const now = new Date('2026-12-09T15:00:00.000Z');
  const bounds = zonedDayBounds(now, 'America/New_York');
  assert.equal(bounds.key, '2026-12-09');
  assert.equal(zonedDayKey(new Date('2026-12-09T04:30:00.000Z'), 'America/New_York'), '2026-12-08');
  assert.ok(new Date('2026-12-09T05:00:00.000Z') >= bounds.start);
  assert.ok(new Date('2026-12-09T04:59:00.000Z') < bounds.start);
});

test('shared schedule matches the previous flashcard calculation', () => {
  const qualities = ['Again', 'Hard', 'Good', 'Easy'];
  const reviewCounts = [0, 1, 4];
  const intervals = [0, 1, 3, 10, 4000];
  const eases = [1.3, 2.0, 2.5, 3.1];
  const now = new Date('2026-06-01T12:00:00.000Z');

  for (const quality of qualities) {
    for (const reviewCount of reviewCounts) {
      for (const interval of intervals) {
        for (const ease of eases) {
          const state = { reviewCount, interval, ease };
          assert.deepEqual(nextReviewState({ ...state, quality }), legacyNext({ ...state, quality }));
          const shared = applyReview(state, quality, now);
          const legacy = legacyNext({ ...state, quality });
          assert.equal(shared.reviewCount, legacy.reviewCount);
          assert.equal(shared.ease, legacy.ease);
          assert.equal(shared.interval, legacy.interval === 0 ? 1 : legacy.interval);
          const expectedNext = legacy.interval === 0 ? now : new Date(now.getTime() + legacy.interval * DAY);
          assert.equal(shared.nextReview.getTime(), expectedNext.getTime());
        }
      }
    }
  }

  assert.deepEqual(
    nextReviewState({ reviewCount: 2, interval: 6, ease: 2.5, quality: 'good' }),
    nextReviewState({ reviewCount: 2, interval: 6, ease: 2.5, quality: 'Good' })
  );
});

test('next card prefers due reviews, then new cards in lesson order, under the daily cap', () => {
  const now = new Date('2026-12-09T15:00:00.000Z');
  const yesterday = new Date('2026-12-08T15:00:00.000Z');
  const cards = [
    {
      _id: 'due-later',
      reviewCount: 2,
      nextReview: new Date('2026-12-09T18:00:00.000Z'),
      lesson: 1,
      createdAt: yesterday,
    },
    {
      _id: 'due-first',
      reviewCount: 1,
      nextReview: new Date('2026-12-09T14:00:00.000Z'),
      lesson: 9,
      createdAt: yesterday,
    },
    {
      _id: 'new-lesson-3',
      reviewCount: 0,
      lesson: 3,
      createdAt: new Date('2026-12-01T00:00:00.000Z'),
    },
    {
      _id: 'new-no-lesson',
      reviewCount: 0,
      lesson: null,
      createdAt: new Date('2026-12-02T00:00:00.000Z'),
    },
    {
      _id: 'new-lesson-1',
      reviewCount: 0,
      lesson: 1,
      createdAt: new Date('2026-12-01T00:00:00.000Z'),
    },
    {
      _id: 'introduced-today',
      reviewCount: 0,
      lesson: 1,
      introducedAt: now,
      createdAt: yesterday,
    },
    {
      _id: 'suspended',
      reviewCount: 4,
      suspended: true,
      nextReview: new Date('2026-12-01T00:00:00.000Z'),
    },
  ];

  const dueFirst = selectNextCard(cards, { now, startLesson: 1, newPerDay: 10 });
  assert.equal(dueFirst.card._id, 'due-first');
  assert.equal(dueFirst.isNew, false);

  const withoutDue = cards.filter((card) => card.reviewCount === 0 || card.suspended);
  const firstNew = selectNextCard(withoutDue, { now, startLesson: 2, newPerDay: 10 });
  assert.equal(firstNew.card._id, 'new-no-lesson');
  const remaining = withoutDue.filter((card) => card._id !== 'new-no-lesson');
  const secondNew = selectNextCard(remaining, { now, startLesson: 2, newPerDay: 10 });
  assert.equal(secondNew.card._id, 'new-lesson-3');

  const capped = selectNextCard(
    [{ _id: 'fresh', reviewCount: 0, lesson: 2, createdAt: now }, ...Array.from({ length: 10 }, (_, index) => ({
      _id: `intro-${index}`,
      reviewCount: 0,
      introducedAt: now,
      createdAt: yesterday,
    }))],
    { now, startLesson: 1, newPerDay: 10 }
  );
  assert.equal(capped.done, true);
  assert.equal(capped.newRemainingToday, 0);
  assert.equal(capped.dueCount, 0);
});

test('dedupe key ignores case, accents, and punctuation', () => {
  assert.equal(normalizePhrase('¿Café,  MUNDO!'), 'cafe mundo');
  const left = dedupeKey('user-a', 'Hello!', '¿Cómo estás?');
  const right = dedupeKey('user-a', 'hello', 'Como estas');
  assert.equal(left, right);
  assert.notEqual(left, dedupeKey('user-b', 'hello', 'Como estas'));
});

test('practice routes reject anyone who is not an admin', async () => {
  const routes = [
    ['GET', '/api/practice/next'],
    ['POST', '/api/practice/assess'],
    ['POST', '/api/practice/review'],
    ['POST', '/api/practice/skip'],
    ['POST', '/api/practice/accept-variant'],
    ['POST', '/api/practice/cards'],
    ['GET', '/api/practice/tts'],
  ];

  async function listen(user) {
    const app = express();
    app.use(express.json());
    app.use((req, _res, next) => {
      req.user = user;
      req.isAuthenticated = () => Boolean(user);
      next();
    });
    app.use('/api/practice', practiceRouter);
    const server = app.listen(0);
    await once(server, 'listening');
    return server;
  }

  const outsider = await listen({ id: 'user-b', isAdmin: false });
  const loggedOut = await listen(null);
  try {
    const outsiderPort = outsider.address().port;
    const loggedOutPort = loggedOut.address().port;
    for (const [method, path] of routes) {
      const forbidden = await fetch(`http://127.0.0.1:${outsiderPort}${path}`, { method });
      assert.equal(forbidden.status, 403, path);
      const anonymous = await fetch(`http://127.0.0.1:${loggedOutPort}${path}`, { method });
      assert.equal(anonymous.status, 401, path);
    }
  } finally {
    outsider.close();
    loggedOut.close();
  }
});
