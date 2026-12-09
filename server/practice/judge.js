import Anthropic from '@anthropic-ai/sdk';

const VERDICTS = new Set(['correct', 'variant', 'minor_error', 'wrong']);

const SYSTEM_PROMPT = `You evaluate an English speaker's spoken Spanish translation. The target dialect is Colombian Spanish. The card's Spanish answer may come from a Spain-based course; do not treat it as the only correct answer. Accept any translation that is natural and correct in Latin America. If the learner used a Spain-only form (for example vosotros, ordenador, or coger in the vulgar sense), the verdict is variant and the dialect note says what Colombians say. The transcript comes from speech recognition: ignore punctuation, capitalization and missing accents, and if a word looks like a recognition error (the Azure accuracy for it is low), say so instead of marking it wrong. Judge only meaning and grammar; pronunciation is scored separately.

Reply with JSON only, no markdown, using this shape:
{"verdict":"correct","meaning_ok":true,"grammar_notes":"","dialect_note":"","colombian_alternative":"","feedback":"","save_as_variant":false}

verdict is one of correct, variant, minor_error, wrong.
feedback is two sentences at most, in English.
save_as_variant is true only when verdict is correct or variant and the transcript is a valid translation that differs from the card answer.`;

export function unknownJudge() {
  return {
    verdict: 'unknown',
    notes: '',
    dialectNote: '',
    colombianAlternative: '',
    feedback: '',
    meaningOk: false,
    saveAsVariant: false,
  };
}

function normalize(text) {
  return String(text || '').trim().toLocaleLowerCase('es');
}

export function parseJudge(raw, { transcript, cardAnswer }) {
  if (!raw || typeof raw !== 'object') return null;
  const verdict = raw.verdict;
  if (!VERDICTS.has(verdict)) return null;
  if (typeof raw.meaning_ok !== 'boolean') return null;

  const notes = typeof raw.grammar_notes === 'string' ? raw.grammar_notes : '';
  const dialectNote = typeof raw.dialect_note === 'string' ? raw.dialect_note : '';
  const colombianAlternative = typeof raw.colombian_alternative === 'string'
    ? raw.colombian_alternative
    : '';
  const feedback = typeof raw.feedback === 'string' ? raw.feedback : '';
  const differs = normalize(transcript) !== normalize(cardAnswer);
  const saveAsVariant = raw.save_as_variant === true
    && (verdict === 'correct' || verdict === 'variant')
    && differs;

  return {
    verdict,
    notes,
    dialectNote,
    colombianAlternative,
    feedback,
    meaningOk: raw.meaning_ok,
    saveAsVariant,
  };
}

function extractJson(text) {
  const trimmed = String(text || '').trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const source = fenced ? fenced[1] : trimmed;
  try {
    return JSON.parse(source);
  } catch {
    return null;
  }
}

function judgeModel() {
  return process.env.ANTHROPIC_MODEL || 'claude-sonnet-5-5';
}

async function requestJudgment(userMessage) {
  const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
  const message = await client.messages.create({
    model: judgeModel(),
    max_tokens: 400,
    system: SYSTEM_PROMPT,
    messages: [{ role: 'user', content: userMessage }],
  }, { timeout: 20000 });

  const text = (message.content || [])
    .filter((block) => block.type === 'text')
    .map((block) => block.text)
    .join('');
  return extractJson(text);
}

export async function judgeTranscript({
  englishPrompt,
  cardAnswer,
  acceptedVariants,
  transcript,
  wordScores,
}) {
  const userMessage = [
    `English prompt: ${englishPrompt}`,
    `Card Spanish answer: ${cardAnswer}`,
    `Accepted variants: ${(acceptedVariants || []).join(' | ') || '(none)'}`,
    `Transcript: ${transcript}`,
    `Azure word scores: ${JSON.stringify(wordScores || [])}`,
  ].join('\n');

  let lastError = null;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const parsed = await requestJudgment(userMessage);
      const judge = parseJudge(parsed, { transcript, cardAnswer });
      if (judge) return judge;
      lastError = new Error('Judge returned invalid JSON');
    } catch (error) {
      lastError = error;
    }
  }

  if (lastError) {
    console.error('Practice judge failed:', lastError.message);
  }
  return unknownJudge();
}
