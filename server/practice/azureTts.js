function escapeXml(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function ttsVoice() {
  return process.env.AZURE_TTS_VOICE || 'es-CO-SalomeNeural';
}

export function buildSsml(text, speed) {
  const voice = ttsVoice();
  const spoken = escapeXml(text);
  const inner = speed === 'slow'
    ? `<prosody rate="-30%">${spoken}</prosody>`
    : spoken;
  return `<?xml version="1.0" encoding="UTF-8"?>
<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="es-CO">
  <voice name="${escapeXml(voice)}">${inner}</voice>
</speak>`;
}

export async function synthesizeSpeech(text, speed) {
  const region = process.env.AZURE_SPEECH_REGION;
  const response = await fetch(
    `https://${region}.tts.speech.microsoft.com/cognitiveservices/v1`,
    {
      method: 'POST',
      headers: {
        'Ocp-Apim-Subscription-Key': process.env.AZURE_SPEECH_KEY,
        'Content-Type': 'application/ssml+xml',
        'X-Microsoft-OutputFormat': 'audio-16khz-128kbitrate-mono-mp3',
        'User-Agent': 'palabrotas-practice',
      },
      body: buildSsml(text, speed),
    }
  );

  if (!response.ok) {
    const error = new Error(`Azure speech synthesis failed (${response.status})`);
    error.status = response.status;
    throw error;
  }

  return Buffer.from(await response.arrayBuffer());
}
