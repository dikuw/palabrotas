/**
 * es-CO is a speech-to-text locale, but it is not one of the pronunciation
 * assessment locales (Spanish there is es-ES and es-MX only). Unscripted
 * assessment is therefore not available for es-CO on the short-audio REST API.
 * This module recognizes with es-CO, then runs scripted assessment in es-MX
 * against the card's Spanish answer. Prosody is omitted: it is en-US only.
 */

const SHORT_AUDIO_PATH = '/speech/recognition/conversation/cognitiveservices/v1';

function speechUrl(region, language) {
  const url = new URL(`https://${region}.stt.speech.microsoft.com${SHORT_AUDIO_PATH}`);
  url.searchParams.set('language', language);
  url.searchParams.set('format', 'detailed');
  return url;
}

function numberOrNull(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

export function transcriptFrom(payload) {
  if (!payload || payload.RecognitionStatus !== 'Success') return '';
  const text = payload.DisplayText
    || payload.NBest?.[0]?.Display
    || payload.NBest?.[0]?.Lexical
    || '';
  return String(text).trim();
}

export function scoresFrom(payload) {
  const best = payload?.NBest?.[0] || {};
  const overall = best.PronunciationAssessment || {};
  const words = (best.Words || []).map((word) => {
    const accuracy = numberOrNull(
      word.AccuracyScore ?? word.PronunciationAssessment?.AccuracyScore
    );
    const entry = {
      word: word.Word || '',
      accuracy,
    };
    if (accuracy != null && accuracy < 80) {
      entry.phonemes = (word.Phonemes || []).map((phoneme) => ({
        phoneme: phoneme.Phoneme || '',
        accuracy: numberOrNull(
          phoneme.AccuracyScore ?? phoneme.PronunciationAssessment?.AccuracyScore
        ),
      }));
    }
    return entry;
  });

  return {
    accuracy: numberOrNull(overall.AccuracyScore),
    fluency: numberOrNull(overall.FluencyScore),
    completeness: numberOrNull(overall.CompletenessScore),
    pronunciation: numberOrNull(overall.PronScore),
    words,
  };
}

async function postShortAudio({ language, audio, pronunciation }) {
  const region = process.env.AZURE_SPEECH_REGION;
  const headers = {
    'Ocp-Apim-Subscription-Key': process.env.AZURE_SPEECH_KEY,
    'Content-Type': 'audio/wav; codecs=audio/pcm; samplerate=16000',
    Accept: 'application/json',
  };
  if (pronunciation) {
    headers['Pronunciation-Assessment'] = Buffer
      .from(JSON.stringify(pronunciation))
      .toString('base64');
  }

  const response = await fetch(speechUrl(region, language), {
    method: 'POST',
    headers,
    body: audio,
  });

  const text = await response.text();
  let payload = null;
  try {
    payload = text ? JSON.parse(text) : null;
  } catch {
    payload = null;
  }

  if (!response.ok) {
    const error = new Error(`Azure speech request failed (${response.status})`);
    error.status = response.status;
    throw error;
  }
  return payload;
}

export async function assessPronunciation({ audio, referenceText }) {
  const heard = await postShortAudio({ language: 'es-CO', audio });
  const transcript = transcriptFrom(heard);
  if (!transcript) return { noSpeech: true };

  const scored = await postShortAudio({
    language: 'es-MX',
    audio,
    pronunciation: {
      ReferenceText: referenceText,
      GradingSystem: 'HundredMark',
      Granularity: 'Phoneme',
      Dimension: 'Comprehensive',
    },
  });

  return {
    noSpeech: false,
    transcript,
    azure: scoresFrom(scored),
  };
}
