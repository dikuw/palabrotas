function positiveEnv(name, fallback) {
  const raw = process.env[name];
  if (raw == null || raw === '') return fallback;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export function dailyLimit() {
  return positiveEnv('PRACTICE_DAILY_LIMIT', 200);
}

export function newPerDay() {
  return positiveEnv('PRACTICE_NEW_PER_DAY', 10);
}

export function startLesson() {
  const raw = process.env.PRACTICE_START_LESSON;
  if (raw == null || raw === '') return 1;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : 1;
}

export function practiceTimeZone() {
  const raw = process.env.PRACTICE_TIMEZONE;
  return raw ? raw : 'America/New_York';
}

export function isOverDailyLimit(used, limit = dailyLimit()) {
  return used >= limit;
}
