/** Lowercase, strip accents and punctuation, collapse whitespace. */
export function normalizePhrase(text) {
  return String(text || '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function dedupeKey(userId, english, spanish) {
  return `${String(userId)}:${normalizePhrase(english)}:${normalizePhrase(spanish)}`;
}
