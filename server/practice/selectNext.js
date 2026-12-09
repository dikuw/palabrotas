import { zonedDayKey } from './day.js';

function lessonNumber(card) {
  if (card.lesson === null || card.lesson === undefined || card.lesson === '') return null;
  const value = Number(card.lesson);
  return Number.isFinite(value) ? value : null;
}

function time(value) {
  const date = value instanceof Date ? value : new Date(value);
  const ms = date.getTime();
  return Number.isFinite(ms) ? ms : 0;
}

/**
 * Due reviews first. Otherwise the next new card under today's introduction cap.
 * A card with no lesson counts as lesson 0 and is eligible below PRACTICE_START_LESSON.
 * Cards already introduced today are not returned again.
 */
export function selectNextCard(cards, {
  now = new Date(),
  timeZone = 'America/New_York',
  newPerDay = 10,
  startLesson = 1,
} = {}) {
  const moment = now instanceof Date ? now : new Date(now);
  const todayKey = zonedDayKey(moment, timeZone);
  const active = (cards || []).filter((card) => !card.suspended);

  const due = active
    .filter((card) => card.reviewCount > 0 && card.nextReview && time(card.nextReview) <= moment.getTime())
    .sort((a, b) => time(a.nextReview) - time(b.nextReview) || String(a._id).localeCompare(String(b._id)));

  const nextDueCard = active
    .filter((card) => card.reviewCount > 0 && card.nextReview && time(card.nextReview) > moment.getTime())
    .sort((a, b) => time(a.nextReview) - time(b.nextReview))[0];
  const nextDue = nextDueCard ? new Date(nextDueCard.nextReview).toISOString() : null;
  const dueCount = due.length;

  if (due.length) {
    return { card: due[0], isNew: false, dueCount, nextDue };
  }

  const introducedToday = active.filter((card) => (
    card.introducedAt && zonedDayKey(new Date(card.introducedAt), timeZone) === todayKey
  )).length;

  if (introducedToday >= newPerDay) {
    return { done: true, dueCount, newRemainingToday: 0, nextDue };
  }

  const fresh = active.filter((card) => {
    if (card.reviewCount !== 0) return false;
    if (card.introducedAt && zonedDayKey(new Date(card.introducedAt), timeZone) === todayKey) {
      return false;
    }
    const lesson = lessonNumber(card);
    if (lesson === null) return true;
    return lesson >= startLesson;
  }).sort((a, b) => {
    const lessonDelta = (lessonNumber(a) ?? 0) - (lessonNumber(b) ?? 0);
    if (lessonDelta !== 0) return lessonDelta;
    const createdDelta = time(a.createdAt) - time(b.createdAt);
    if (createdDelta !== 0) return createdDelta;
    return String(a._id).localeCompare(String(b._id));
  });

  if (fresh.length) {
    return { card: fresh[0], isNew: true, dueCount, nextDue };
  }

  return { done: true, dueCount, newRemainingToday: 0, nextDue };
}
