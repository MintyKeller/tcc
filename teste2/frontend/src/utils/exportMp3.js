import { Mp3Encoder } from '@breezystack/lamejs';

/**
 * Renderiza offline a mixagem de todas as faixas e clipes (respeitando Mute, Solo, Volume e Pan)
 */
export async function renderMixdownAudioBuffer({ tracks, trackClips, totalDuration }) {
  const sampleRate = 44100;
  const length = Math.max(1, Math.ceil(totalDuration * sampleRate));
  const offlineCtx = new OfflineAudioContext(2, length, sampleRate);

  const anySolo = tracks.some((t) => t.solo);

  for (const track of tracks) {
    const isMuted = Boolean(track.muted || (anySolo && !track.solo));
    if (isMuted) continue;

    const clips = trackClips[track.id] || [];
    if (clips.length === 0) continue;

    const gainNode = offlineCtx.createGain();
    const db = track.volume || 0;
    gainNode.gain.value = Math.pow(10, db / 20);

    const panNode = offlineCtx.createStereoPanner();
    panNode.pan.value = Math.max(-1, Math.min(1, track.pan || 0));

    gainNode.connect(panNode);
    panNode.connect(offlineCtx.destination);

    for (const clip of clips) {
      if (!clip.buffer) continue;
      const source = offlineCtx.createBufferSource();
      source.buffer = clip.buffer;
      source.connect(gainNode);
      source.start(clip.startSec || 0, clip.offsetSec || 0, clip.durationSec);
    }
  }

  return await offlineCtx.startRendering();
}

/**
 * Converte um AudioBuffer em um Blob MP3 usando @breezystack/lamejs
 */
export function audioBufferToMp3Blob(audioBuffer, kbps = 192) {
  const numChannels = Math.min(audioBuffer.numberOfChannels, 2);
  const sampleRate = audioBuffer.sampleRate;
  const mp3Encoder = new Mp3Encoder(numChannels, sampleRate, kbps);

  const sampleBlockSize = 1152;
  const mp3Data = [];

  const leftFloat = audioBuffer.getChannelData(0);
  const rightFloat = numChannels > 1 ? audioBuffer.getChannelData(1) : null;

  const leftInt16 = floatTo16BitPCM(leftFloat);
  const rightInt16 = rightFloat ? floatTo16BitPCM(rightFloat) : null;

  for (let i = 0; i < leftInt16.length; i += sampleBlockSize) {
    const leftChunk = leftInt16.subarray(i, i + sampleBlockSize);
    let mp3buf;

    if (numChannels === 1) {
      mp3buf = mp3Encoder.encodeBuffer(leftChunk);
    } else {
      const rightChunk = rightInt16.subarray(i, i + sampleBlockSize);
      mp3buf = mp3Encoder.encodeBuffer(leftChunk, rightChunk);
    }

    if (mp3buf.length > 0) {
      mp3Data.push(mp3buf);
    }
  }

  const endBuf = mp3Encoder.flush();
  if (endBuf.length > 0) {
    mp3Data.push(endBuf);
  }

  return new Blob(mp3Data, { type: 'audio/mp3' });
}

/**
 * Dispara o download do Blob no navegador
 */
export function triggerBlobDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.style.display = 'none';
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, 100);
}

function floatTo16BitPCM(float32Array) {
  const int16Array = new Int16Array(float32Array.length);
  for (let i = 0; i < float32Array.length; i++) {
    const s = Math.max(-1, Math.min(1, float32Array[i]));
    int16Array[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  return int16Array;
}