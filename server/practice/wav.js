/**
 * Accept only RIFF PCM WAV: 16-bit, mono, 16000 Hz, at most 20 seconds.
 * Returns { ok: true } or { ok: false, error }.
 */
export function validateWav(input) {
  const buffer = Buffer.isBuffer(input) ? input : Buffer.from(input || []);
  if (buffer.length < 44) {
    return { ok: false, error: 'Audio must be a WAV file.' };
  }
  if (buffer.toString('ascii', 0, 4) !== 'RIFF' || buffer.toString('ascii', 8, 12) !== 'WAVE') {
    return { ok: false, error: 'Audio must be a RIFF WAVE file.' };
  }

  let offset = 12;
  let audioFormat = null;
  let channels = null;
  let sampleRate = null;
  let bitsPerSample = null;
  let dataSize = null;

  while (offset + 8 <= buffer.length) {
    const id = buffer.toString('ascii', offset, offset + 4);
    const size = buffer.readUInt32LE(offset + 4);
    const start = offset + 8;
    if (start + size > buffer.length) {
      return { ok: false, error: 'WAV chunk is truncated.' };
    }
    if (id === 'fmt ') {
      if (size < 16) return { ok: false, error: 'WAV format chunk is too small.' };
      audioFormat = buffer.readUInt16LE(start);
      channels = buffer.readUInt16LE(start + 2);
      sampleRate = buffer.readUInt32LE(start + 4);
      bitsPerSample = buffer.readUInt16LE(start + 14);
    } else if (id === 'data') {
      dataSize = size;
    }
    offset = start + size + (size % 2);
  }

  if (audioFormat !== 1) return { ok: false, error: 'WAV must be PCM.' };
  if (channels !== 1) return { ok: false, error: 'WAV must be mono.' };
  if (sampleRate !== 16000) return { ok: false, error: 'WAV must be 16000 Hz.' };
  if (bitsPerSample !== 16) return { ok: false, error: 'WAV must be 16-bit.' };
  if (dataSize == null) return { ok: false, error: 'WAV data chunk is missing.' };

  const duration = dataSize / (sampleRate * channels * (bitsPerSample / 8));
  if (duration > 20) return { ok: false, error: 'WAV must be 20 seconds or less.' };
  return { ok: true };
}

/** Build a valid PCM WAV for tests. */
export function buildWav({
  sampleRate = 16000,
  channels = 1,
  bitsPerSample = 16,
  seconds = 0.1,
  audioFormat = 1,
} = {}) {
  const bytesPerSample = bitsPerSample / 8;
  const dataSize = Math.max(0, Math.round(sampleRate * channels * bytesPerSample * seconds));
  const buffer = Buffer.alloc(44 + dataSize);
  buffer.write('RIFF', 0, 'ascii');
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write('WAVE', 8, 'ascii');
  buffer.write('fmt ', 12, 'ascii');
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(audioFormat, 20);
  buffer.writeUInt16LE(channels, 22);
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * channels * bytesPerSample, 28);
  buffer.writeUInt16LE(channels * bytesPerSample, 32);
  buffer.writeUInt16LE(bitsPerSample, 34);
  buffer.write('data', 36, 'ascii');
  buffer.writeUInt32LE(dataSize, 40);
  return buffer;
}
