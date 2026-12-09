/**
 * Suggested flashcard rating from the meaning verdict and Azure pronunciation score.
 * Pronunciation bands apply only to correct and variant.
 * 90 or more is easy, 75 through 89 is good, below 75 is hard.
 */
export function suggestRating(verdict, pronunciationScore) {
  if (verdict === 'wrong') return 'again';
  if (verdict === 'minor_error') return 'hard';
  if (verdict === 'unknown') return 'none';
  if (verdict !== 'correct' && verdict !== 'variant') return 'none';

  const score = Number(pronunciationScore);
  if (!Number.isFinite(score) || score < 75) return 'hard';
  if (score < 90) return 'good';
  return 'easy';
}
