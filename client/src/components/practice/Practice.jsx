import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import styled, { keyframes } from 'styled-components';
import { useTranslation } from 'react-i18next';
import { useAuthStore } from '../../store/auth';

const pulse = keyframes`
  50% { opacity: 0.35; }
`;

const Page = styled.main`
  box-sizing: border-box;
  width: 100%;
  max-width: 430px;
  min-height: 100dvh;
  margin: 0 auto;
  padding: 20px 16px calc(20px + env(safe-area-inset-bottom));
  display: flex;
  flex-direction: column;
  gap: 14px;
`;

const Label = styled.p`
  margin: 0;
  font-size: 0.8rem;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: #666;
`;

const Prompt = styled.h1`
  margin: 0;
  font-size: 1.8rem;
  line-height: 1.25;
`;

const Row = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
`;

const Button = styled.button`
  min-height: 44px;
  padding: 10px 14px;
  border-radius: 24px;
  border: 1px solid #ccc;
  background: ${(props) => (props.$primary ? 'var(--primary)' : 'white')};
  color: ${(props) => (props.$primary ? 'white' : 'inherit')};
  font-weight: 700;
  cursor: pointer;

  &:disabled {
    opacity: 0.6;
    cursor: default;
  }

  ${(props) => props.$suggested && `
    border: 2px solid var(--primary);
    background: #fff4ea;
  `}
`;

const Note = styled.p`
  margin: 0;
  font-size: 0.95rem;
  line-height: 1.4;
`;

const Word = styled.button`
  border: none;
  background: transparent;
  font: inherit;
  font-weight: 700;
  padding: 2px 4px;
  color: ${(props) => props.$color || 'inherit'};
  cursor: ${(props) => (props.$tappable ? 'pointer' : 'default')};
`;

const Dot = styled.span`
  width: 12px;
  height: 12px;
  border-radius: 50%;
  background: #c0392b;
  display: inline-block;
  animation: ${pulse} 1s step-end infinite;
`;

const Panel = styled.details`
  border-top: 1px solid #ddd;
  padding-top: 12px;
  margin-top: auto;
`;

const Field = styled.input`
  width: 100%;
  box-sizing: border-box;
  min-height: 44px;
  margin-top: 8px;
  padding: 8px 10px;
  border-radius: 8px;
  border: 1px solid #ccc;
  font: inherit;
`;

const RATINGS = [
  { id: 'again', label: 'Wrong' },
  { id: 'hard', label: 'Hard' },
  { id: 'good', label: 'Good' },
  { id: 'easy', label: 'Easy' },
];

function wordColor(accuracy) {
  if (accuracy == null || Number.isNaN(Number(accuracy))) return '#888';
  if (accuracy < 75) return '#c0392b';
  if (accuracy < 90) return '#b8860b';
  return '#1e7a46';
}

function writeString(view, offset, text) {
  for (let index = 0; index < text.length; index += 1) {
    view.setUint8(offset + index, text.charCodeAt(index));
  }
}

function encodeWav(samples, sampleRate) {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);
  writeString(view, 0, 'RIFF');
  view.setUint32(4, 36 + samples.length * 2, true);
  writeString(view, 8, 'WAVE');
  writeString(view, 12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeString(view, 36, 'data');
  view.setUint32(40, samples.length * 2, true);
  let offset = 44;
  for (let index = 0; index < samples.length; index += 1) {
    const sample = Math.max(-1, Math.min(1, samples[index]));
    view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
    offset += 2;
  }
  return new Blob([buffer], { type: 'audio/wav' });
}

async function blobToWav(blob, audioContext) {
  const bytes = await blob.arrayBuffer();
  const decoded = await audioContext.decodeAudioData(bytes.slice(0));
  const length = Math.max(1, Math.ceil(decoded.duration * 16000));
  const offline = new OfflineAudioContext(1, length, 16000);
  const source = offline.createBufferSource();
  source.buffer = decoded;
  source.connect(offline.destination);
  source.start();
  const rendered = await offline.startRendering();
  return encodeWav(rendered.getChannelData(0), 16000);
}

function recorderMime() {
  if (typeof MediaRecorder === 'undefined') return null;
  if (MediaRecorder.isTypeSupported('audio/mp4')) return 'audio/mp4';
  if (MediaRecorder.isTypeSupported('audio/webm')) return 'audio/webm';
  return '';
}

export default function Practice() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const authStatus = useAuthStore((state) => state.authStatus);
  const [phase, setPhase] = useState('loading');
  const [card, setCard] = useState(null);
  const [attempt, setAttempt] = useState(null);
  const [done, setDone] = useState(null);
  const [message, setMessage] = useState('');
  const [showHint, setShowHint] = useState(false);
  const [selectedWord, setSelectedWord] = useState(null);
  const [playbackError, setPlaybackError] = useState('');
  const [savedVariant, setSavedVariant] = useState(false);
  const [practiced, setPracticed] = useState(0);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ english: '', spanish: '', lesson: '' });
  const [formMessage, setFormMessage] = useState('');
  const recorderRef = useRef(null);
  const streamRef = useRef(null);
  const timerRef = useRef(null);
  const audioContextRef = useRef(null);
  const playContextRef = useRef(null);

  useEffect(() => {
    if (authStatus.isLoading) return;
    if (!authStatus.isLoggedIn || !authStatus.user?.isAdmin) {
      navigate('/');
    }
  }, [authStatus, navigate]);

  useEffect(() => () => {
    window.clearTimeout(timerRef.current);
    streamRef.current?.getTracks().forEach((track) => track.stop());
    audioContextRef.current?.close?.();
    playContextRef.current?.close?.();
  }, []);

  async function loadNext() {
    setPhase('loading');
    setAttempt(null);
    setShowHint(false);
    setSelectedWord(null);
    setPlaybackError('');
    setSavedVariant(false);
    setMessage('');
    const response = await fetch('/api/practice/next', { credentials: 'include' });
    if (response.status === 401 || response.status === 403) {
      navigate('/');
      return;
    }
    const body = await response.json().catch(() => ({}));
    if (!response.ok) {
      setMessage(body.error || t('Practice is unavailable.'));
      setPhase('prompt');
      return;
    }
    if (body.done) {
      setCard(null);
      setDone(body);
      setPhase('done');
      return;
    }
    setDone(null);
    setCard(body);
    setPhase('prompt');
  }

  useEffect(() => {
    if (authStatus.isLoading || !authStatus.user?.isAdmin) return;
    loadNext();
    // The first card is loaded once the admin session is known.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authStatus.isLoading, authStatus.user?.isAdmin]);

  function stopRecording() {
    window.clearTimeout(timerRef.current);
    const recorder = recorderRef.current;
    if (recorder && recorder.state !== 'inactive') recorder.stop();
    streamRef.current?.getTracks().forEach((track) => track.stop());
  }

  async function startRecording() {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    const mime = recorderMime();
    if (!AudioContextClass || !navigator.mediaDevices?.getUserMedia || mime === null) {
      setMessage(t('This browser cannot record audio. Use the latest Safari or Chrome and allow the microphone.'));
      return;
    }
    const context = new AudioContextClass();
    audioContextRef.current = context;
    context.resume();
    setMessage('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
      });
      streamRef.current = stream;
      const recorder = mime
        ? new MediaRecorder(stream, { mimeType: mime })
        : new MediaRecorder(stream);
      const chunks = [];
      recorder.ondataavailable = (event) => {
        if (event.data.size) chunks.push(event.data);
      };
      recorder.onstop = async () => {
        setPhase('scoring');
        try {
          const wav = await blobToWav(new Blob(chunks, { type: recorder.mimeType }), context);
          await sendAssessment(wav);
        } catch {
          setPhase('prompt');
          setMessage(t('This recording could not be read. Tap Record and try again.'));
        }
      };
      recorderRef.current = recorder;
      recorder.start();
      setPhase('recording');
      timerRef.current = window.setTimeout(stopRecording, 15000);
    } catch (error) {
      context.close?.();
      if (error?.name === 'NotAllowedError' || error?.name === 'SecurityError') {
        setMessage(t('Microphone permission is off. Allow the microphone for this site in your browser settings, then tap Record again.'));
      } else {
        setMessage(t('The microphone could not be started. Allow the microphone for this site, then try again.'));
      }
    }
  }

  async function sendAssessment(wav) {
    const response = await fetch(`/api/practice/assess?cardId=${encodeURIComponent(card.cardId)}`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'audio/wav' },
      body: wav,
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) {
      setPhase('prompt');
      setMessage(body.error || t('Scoring failed. Try again.'));
      return;
    }
    if (body.noSpeech) {
      setPhase('prompt');
      setMessage(t('No speech was heard. Tap Record and try the phrase again.'));
      return;
    }
    setAttempt(body);
    setPhase('result');
  }

  async function rate(rating) {
    setBusy(true);
    const response = await fetch('/api/practice/review', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        cardId: card.cardId,
        attemptId: attempt.attemptId,
        rating,
      }),
    });
    setBusy(false);
    if (!response.ok) {
      setMessage(t('That rating was not saved. Try again.'));
      return;
    }
    setPracticed((count) => count + 1);
    await loadNext();
  }

  async function skipCard() {
    setBusy(true);
    await fetch('/api/practice/skip', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ cardId: card.cardId }),
    });
    setBusy(false);
    await loadNext();
  }

  async function play(speed) {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) {
      setPlaybackError(t('Playback is unavailable. You can still rate the phrase.'));
      return;
    }
    if (!playContextRef.current) playContextRef.current = new AudioContextClass();
    const context = playContextRef.current;
    context.resume();
    try {
      const response = await fetch(
        `/api/practice/tts?text=${encodeURIComponent(attempt.spanish)}&speed=${speed}`,
        { credentials: 'include' }
      );
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        setPlaybackError(body.error || t('Playback is unavailable. You can still rate the phrase.'));
        return;
      }
      const bytes = await response.arrayBuffer();
      const buffer = await context.decodeAudioData(bytes.slice(0));
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.connect(context.destination);
      source.start();
      setPlaybackError('');
    } catch {
      setPlaybackError(t('Playback is unavailable. You can still rate the phrase.'));
    }
  }

  async function saveVariant() {
    const response = await fetch('/api/practice/accept-variant', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ cardId: card.cardId, text: attempt.transcript }),
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) {
      setMessage(body.error || t('That answer was not saved.'));
      return;
    }
    setCard((current) => ({ ...current, acceptedVariants: body.acceptedVariants || [] }));
    setSavedVariant(true);
  }

  async function addPhrase(event) {
    event.preventDefault();
    setFormMessage('');
    const response = await fetch('/api/practice/cards', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        english: form.english,
        spanish: form.spanish,
        lesson: form.lesson,
      }),
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) {
      setFormMessage(body.error || t('The phrase was not saved.'));
      return;
    }
    setForm({ english: '', spanish: '', lesson: '' });
    setFormMessage(t('Saved.'));
  }

  if (authStatus.isLoading || (phase === 'loading' && !message)) {
    return <Page><Note>{t('Loading...')}</Note></Page>;
  }

  const lessonLabel = card?.lesson != null && card.lesson !== ''
    ? `${t('Lesson')} ${card.lesson}`
    : '';
  const kindLabel = card?.isNew ? t('New') : t('Review');
  const words = attempt?.azure?.words || [];
  const judge = attempt?.judge;

  return (
    <Page>
      {phase === 'done' && (
        <>
          <Prompt>{t('Done for now')}</Prompt>
          <Note>{t('Practiced this visit')}: {practiced}</Note>
          <Note>{t('Due')}: {done?.dueCount ?? 0}</Note>
          <Note>
            {done?.nextDue
              ? `${t('Next due')}: ${new Date(done.nextDue).toLocaleString()}`
              : t('Nothing else is scheduled.')}
          </Note>
        </>
      )}

      {card && phase !== 'done' && (
        <>
          <Label>{[lessonLabel, kindLabel].filter(Boolean).join(' · ')}</Label>
          <Prompt>{card.english}</Prompt>
          {message && <Note>{message}</Note>}

          {phase === 'prompt' && (
            <Row>
              <Button type="button" $primary onClick={startRecording}>{t('Record')}</Button>
              <Button type="button" onClick={() => setShowHint((open) => !open)}>{t('Hint')}</Button>
              <Button type="button" onClick={skipCard} disabled={busy}>{t('Skip')}</Button>
            </Row>
          )}
          {showHint && phase === 'prompt' && (
            <Note>{card.hint || t('No hint for this phrase.')}</Note>
          )}

          {phase === 'recording' && (
            <Row>
              <Dot aria-hidden="true" />
              <Button type="button" $primary onClick={stopRecording}>{t('Stop')}</Button>
            </Row>
          )}

          {phase === 'scoring' && <Note>{t('Scoring...')}</Note>}

          {phase === 'result' && attempt && (
            <>
              <Note>{attempt.transcript}</Note>
              <Note>{attempt.spanish}</Note>
              {(card.acceptedVariants || []).length > 0 && (
                <Note>{card.acceptedVariants.join(' · ')}</Note>
              )}
              <Note>
                {judge?.verdict === 'unknown'
                  ? t('Score this one yourself.')
                  : `${t('Verdict')}: ${judge?.verdict || ''}`}
              </Note>
              <Note>
                {t('Pronunciation')}: {attempt.azure?.pronunciation ?? '—'}
              </Note>
              <p>
                {words.map((word, index) => {
                  const accuracy = word.accuracy;
                  const tappable = accuracy != null && accuracy < 90;
                  return (
                    <Word
                      key={`${word.word}-${index}`}
                      type="button"
                      $color={wordColor(accuracy)}
                      $tappable={tappable}
                      onClick={() => {
                        if (tappable) setSelectedWord(index === selectedWord ? null : index);
                      }}
                    >
                      {word.word}
                    </Word>
                  );
                })}
              </p>
              {selectedWord != null && words[selectedWord] && (
                <Note>
                  {(words[selectedWord].phonemes || []).length
                    ? words[selectedWord].phonemes.map((phoneme) => (
                      `${phoneme.phoneme} ${phoneme.accuracy ?? ''}`
                    )).join(' · ')
                    : t('No phoneme detail for this word.')}
                </Note>
              )}
              {judge?.feedback && <Note>{judge.feedback}</Note>}
              {judge?.dialectNote && <Note>{judge.dialectNote}</Note>}
              {judge?.colombianAlternative && <Note>{judge.colombianAlternative}</Note>}
              <Row>
                <Button type="button" onClick={() => play('normal')}>{t('Play')}</Button>
                <Button type="button" onClick={() => play('slow')}>{t('Slow')}</Button>
              </Row>
              {playbackError && <Note>{playbackError}</Note>}
              {judge?.saveAsVariant && !savedVariant && (
                <Button type="button" onClick={saveVariant}>{t('Save as accepted answer')}</Button>
              )}
              <Row>
                {RATINGS.map((rating) => (
                  <Button
                    key={rating.id}
                    type="button"
                    disabled={busy}
                    $suggested={attempt.suggestedRating === rating.id}
                    onClick={() => rate(rating.id)}
                  >
                    {t(rating.label)}
                  </Button>
                ))}
              </Row>
            </>
          )}
        </>
      )}

      <Panel>
        <summary>{t('Add a phrase')}</summary>
        <form onSubmit={addPhrase}>
          <Field
            aria-label={t('English')}
            placeholder={t('English')}
            value={form.english}
            onChange={(event) => setForm({ ...form, english: event.target.value })}
          />
          <Field
            aria-label={t('Spanish')}
            placeholder={t('Spanish')}
            value={form.spanish}
            onChange={(event) => setForm({ ...form, spanish: event.target.value })}
          />
          <Field
            aria-label={t('Lesson')}
            placeholder={t('Lesson')}
            inputMode="numeric"
            value={form.lesson}
            onChange={(event) => setForm({ ...form, lesson: event.target.value })}
          />
          <Row>
            <Button type="submit">{t('Save')}</Button>
          </Row>
          {formMessage && <Note>{formMessage}</Note>}
        </form>
      </Panel>
    </Page>
  );
}
