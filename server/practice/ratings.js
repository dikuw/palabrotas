/** Practice page labels map onto the quality values updateReview already uses. */
export const RATING_TO_QUALITY = {
  again: { name: 'Again', value: 0 },
  hard: { name: 'Hard', value: 2 },
  good: { name: 'Good', value: 3 },
  easy: { name: 'Easy', value: 5 },
};

export function ratingToQuality(rating) {
  return RATING_TO_QUALITY[rating] || null;
}
