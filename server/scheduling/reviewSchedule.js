/**
 * Shared SM-2-style schedule used by flashcard review and practice review.
 * Interval is whole days. 0 means due again at the moment of review.
 * The persisted interval is at least 1 so the next successful review can grow.
 */

const MINIMUM_INTERVAL = 1;
const MAXIMUM_INTERVAL = 3650;
const MINIMUM_EASE = 1.3;
const DEFAULT_EASE = 2.5;
const HARD_FACTOR = 1.2;
const EASY_BONUS = 1.3;
const DAY_MS = 24 * 60 * 60 * 1000;

const QUALITY_MAP = {
  Again: 0,
  Hard: 2,
  Good: 3,
  Easy: 5,
  again: 0,
  hard: 2,
  good: 3,
  easy: 5,
};

export function nextReviewState({ reviewCount = 0, interval = 0, ease, quality }) {
  const numericQuality = QUALITY_MAP[quality] ?? 3;
  const nextReviewCount = reviewCount + 1;
  const priorInterval = Math.max(interval, 1);

  let nextEase = ease ?? DEFAULT_EASE;
  if (numericQuality === 0) {
    nextEase = Math.max(MINIMUM_EASE, nextEase - 0.2);
  } else if (numericQuality === 2) {
    nextEase = Math.max(MINIMUM_EASE, nextEase - 0.15);
  } else if (numericQuality === 5) {
    nextEase = nextEase + 0.15;
  } else if (numericQuality === 3 && nextEase < DEFAULT_EASE) {
    nextEase = Math.min(DEFAULT_EASE, nextEase + 0.15);
  }

  let nextInterval;
  if (numericQuality === 0) {
    nextInterval = 0;
  } else if (reviewCount === 0) {
    if (numericQuality === 2) nextInterval = 1;
    else if (numericQuality === 3) nextInterval = 1;
    else nextInterval = 4;
  } else if (numericQuality === 2) {
    nextInterval = Math.max(MINIMUM_INTERVAL, Math.round(priorInterval * HARD_FACTOR));
  } else if (numericQuality === 3) {
    nextInterval = Math.max(priorInterval + 1, Math.round(priorInterval * nextEase));
  } else {
    nextInterval = Math.max(priorInterval + 1, Math.round(priorInterval * nextEase * EASY_BONUS));
  }

  if (nextInterval > 0) {
    nextInterval = Math.min(MAXIMUM_INTERVAL, nextInterval);
  }

  return { interval: nextInterval, ease: nextEase, reviewCount: nextReviewCount };
}

export function applyReview(state, quality, now = new Date()) {
  const next = nextReviewState({
    reviewCount: state.reviewCount,
    interval: state.interval,
    ease: state.ease,
    quality,
  });
  return {
    reviewCount: next.reviewCount,
    ease: next.ease,
    lastReviewed: now,
    interval: next.interval === 0 ? 1 : next.interval,
    nextReview: next.interval === 0
      ? now
      : new Date(now.getTime() + next.interval * DAY_MS),
  };
}
