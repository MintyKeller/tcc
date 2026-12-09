import React, { useState, useEffect, useRef, useCallback } from 'react';
import * as Tone from 'tone';
import WaveSurfer from 'wavesurfer.js';
import { Play, Pause, Square, Plus, ArrowLeft, Download, Undo2, Redo2 } from 'lucide-react';
import TrackRow from '../components/TrackRow';
import MetronomeTrack from '../components/MetronomeTrack';
import TimelineRuler from '../components/TimelineRuler';
import {
  getProjectById,
  updateProjectBpm,
  uploadTrack,
  renameTrack,
  deleteTrack,
} from '../../services/api';
import {
  renderMixdownAudioBuffer,
  audioBufferToMp3Blob,
  triggerBlobDownload,
} from '../utils/exportMp3';

function audioBufferToWavBlob(buffer) {
  const numChannels = buffer.numberOfChannels;
  const sampleRate = buffer.sampleRate;
  const format = 1;
  const bitDepth = 16;
  const numSamples = buffer.length;
  const blockAlign = (numChannels * bitDepth) / 8;
  const byteRate = sampleRate * blockAlign;
  const dataSize = numSamples * blockAlign;
  const headerSize = 44;
  const totalSize = headerSize + dataSize;

  const arrayBuffer = new ArrayBuffer(totalSize);
  const view = new DataView(arrayBuffer);

  const writeString = (offset, str) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeString(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, format, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitDepth, true);
  writeString(36, 'data');
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    for (let ch = 0; ch < numChannels; ch++) {
      const sample = Math.max(-1, Math.min(1, buffer.getChannelData(ch)[i]));
      const intSample = sample < 0 ? sample * 0x8000 : sample * 0x7fff;
      view.setInt16(offset, intSample, true);
      offset += 2;
    }
  }

  return new Blob([arrayBuffer], { type: 'audio/wav' });
}

function sliceAudioBuffer(ctx, sourceBuffer, startSec, endSec) {
  const sr = sourceBuffer.sampleRate;
  const s = Math.max(0, Math.min(Math.floor(startSec * sr), sourceBuffer.length));
  const e = Math.max(s, Math.min(Math.floor(endSec * sr), sourceBuffer.length));
  const len = Math.max(1, e - s);

  const out = ctx.createBuffer(sourceBuffer.numberOfChannels, len, sr);
  for (let ch = 0; ch < sourceBuffer.numberOfChannels; ch++) {
    const src = sourceBuffer.getChannelData(ch);
    const dst = out.getChannelData(ch);
    for (let i = 0; i < len; i++) {
      dst[i] = src[s + i];
    }
  }
  return out;
}

function mergeTwoBuffers(ctx, bufA, bufB) {
  const sr = bufA.sampleRate;
  const channels = Math.max(bufA.numberOfChannels, bufB.numberOfChannels);
  const totalLen = bufA.length + bufB.length;
  const merged = ctx.createBuffer(channels, totalLen, sr);

  for (let ch = 0; ch < channels; ch++) {
    const dst = merged.getChannelData(ch);
    const srcA = bufA.getChannelData(ch % bufA.numberOfChannels);
    const srcB = bufB.getChannelData(ch % bufB.numberOfChannels);
    dst.set(srcA, 0);
    dst.set(srcB, bufA.length);
  }
  return merged;
}

function cloneClipsSnapshot(clipsMap) {
  const copy = {};
  Object.keys(clipsMap || {}).forEach((trackId) => {
    copy[trackId] = (clipsMap[trackId] || []).map((c) => ({ ...c }));
  });
  return copy;
}

export default function StudioEditor({ projectId, onBack }) {
  const [project, setProject] = useState({ title: 'Carregando...', bpm: 120, musical_key: 'C' });
  const [tracks, setTracks] = useState([]);
  const [trackClips, setTrackClips] = useState({});
  const [selectedTrackId, setSelectedTrackId] = useState(null);
  const [selectionRange, setSelectionRange] = useState(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [totalDuration, setTotalDuration] = useState(10);
  const [metronomeOn, setMetronomeOn] = useState(true);
  const [metronomeVol, setMetronomeVol] = useState(-3);
  const [isExporting, setIsExporting] = useState(false);
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);

  const gapFileInputRef = useRef(null);
  const pendingGapTargetRef = useRef(null);

  const clipPlayersRef = useRef({});
  const clipPannersRef = useRef({});
  const clipWaveSurfersRef = useRef({});
  const clipBlobUrlsRef = useRef({});
  const fullTrackBuffersRef = useRef({});
  const clipboardRef = useRef(null);
  const metroSynthRef = useRef(null);
  const metroLoopRef = useRef(null);

  const undoStackRef = useRef([]);
  const redoStackRef = useRef([]);

  const pushHistory = useCallback((snapshot) => {
    undoStackRef.current.push(cloneClipsSnapshot(snapshot));
    if (undoStackRef.current.length > 30) {
      undoStackRef.current.shift();
    }
    redoStackRef.current = [];
    setCanUndo(undoStackRef.current.length > 0);
    setCanRedo(false);
  }, []);

  const recalcTotalDuration = useCallback((clipsMap) => {
    let maxEnd = 10;
    Object.values(clipsMap || {}).forEach((list) => {
      (list || []).forEach((c) => {
        const end = (c.startSec || 0) + (c.durationSec || 0);
        if (end > maxEnd) maxEnd = end;
      });
    });
    setTotalDuration(maxEnd);
  }, []);

  const disposeClipNodes = (clipId) => {
    clipPlayersRef.current[clipId]?.dispose();
    clipPannersRef.current[clipId]?.dispose();
    clipWaveSurfersRef.current[clipId]?.destroy();
    if (clipBlobUrlsRef.current[clipId]) {
      URL.revokeObjectURL(clipBlobUrlsRef.current[clipId]);
    }
    delete clipPlayersRef.current[clipId];
    delete clipPannersRef.current[clipId];
    delete clipWaveSurfersRef.current[clipId];
    delete clipBlobUrlsRef.current[clipId];
  };

  const syncClipAudioNode = useCallback((track, clip, anySolo) => {
    disposeClipNodes(clip.id);
    if (!clip.buffer) return;

    const panner = new Tone.Panner(track.pan || 0).toDestination();
    const player = new Tone.Player({
      url: clip.buffer,
      volume: track.volume || 0,
    })
      .connect(panner)
      .sync();

    player.mute = Boolean(track.muted || (anySolo && !track.solo));
    player.start(clip.startSec, clip.offsetSec || 0, clip.durationSec);

    clipPlayersRef.current[clip.id] = player;
    clipPannersRef.current[clip.id] = panner;
  }, []);

  const rebuildAllClipPlayers = useCallback(
    (nextTracks, nextClipsMap) => {
      const anySolo = nextTracks.some((t) => t.solo);
      Object.keys(clipPlayersRef.current).forEach(disposeClipNodes);

      nextTracks.forEach((t) => {
        const list = nextClipsMap[t.id] || [];
        list.forEach((clip) => syncClipAudioNode(t, clip, anySolo));
      });
    },
    [syncClipAudioNode]
  );

  const handleUndo = useCallback(() => {
    if (undoStackRef.current.length === 0) return;
    const previous = undoStackRef.current.pop();
    redoStackRef.current.push(cloneClipsSnapshot(trackClips));

    setTrackClips(previous);
    setSelectionRange(null);
    recalcTotalDuration(previous);
    rebuildAllClipPlayers(tracks, previous);
    setCanUndo(undoStackRef.current.length > 0);
    setCanRedo(redoStackRef.current.length > 0);
  }, [trackClips, recalcTotalDuration, rebuildAllClipPlayers, tracks]);

  const handleRedo = useCallback(() => {
    if (redoStackRef.current.length === 0) return;
    const next = redoStackRef.current.pop();
    undoStackRef.current.push(cloneClipsSnapshot(trackClips));

    setTrackClips(next);
    setSelectionRange(null);
    recalcTotalDuration(next);
    rebuildAllClipPlayers(tracks, next);
    setCanUndo(undoStackRef.current.length > 0);
    setCanRedo(redoStackRef.current.length > 0);
  }, [trackClips, recalcTotalDuration, rebuildAllClipPlayers, tracks]);

  const initTrackFromUrl = useCallback(
    async (trackData, currentTracksList) => {
      try {
        const res = await fetch(trackData.file_url);
        const arrBuf = await res.arrayBuffer();
        await Tone.start();
        const rawCtx = Tone.getContext().rawContext;
        const decoded = await rawCtx.decodeAudioData(arrBuf);
        fullTrackBuffersRef.current[trackData.id] = decoded;

        const initialClip = {
          id: `${trackData.id}-clip-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          startSec: 0,
          durationSec: decoded.duration,
          offsetSec: 0,
          buffer: decoded,
        };

        setTrackClips((prev) => {
          const updated = { ...prev, [trackData.id]: [initialClip] };
          recalcTotalDuration(updated);
          const anySolo = currentTracksList.some((t) => t.solo);
          syncClipAudioNode(trackData, initialClip, anySolo);
          return updated;
        });
      } catch (err) {
        console.error('Erro ao decodificar faixa:', err);
      }
    },
    [recalcTotalDuration, syncClipAudioNode]
  );

  useEffect(() => {
    getProjectById(projectId)
      .then((data) => {
        setProject(data);
        Tone.Transport.bpm.value = data.bpm || 120;
        const normalized = (data.tracks || [])
          .slice()
          .sort((a, b) => a.id - b.id)
          .map((t) => ({
            ...t,
            muted: false,
            solo: false,
          }));
        setTracks(normalized);
        if (normalized.length > 0) {
          setSelectedTrackId(normalized[0].id);
        }
        normalized.forEach((t) => initTrackFromUrl(t, normalized));
      })
      .catch(console.error);

    return () => {
      Object.keys(clipPlayersRef.current).forEach(disposeClipNodes);
    };
  }, [projectId, initTrackFromUrl]);

  useEffect(() => {
    metroSynthRef.current = new Tone.MembraneSynth({
      pitchDecay: 0.008,
      octaves: 2,
      envelope: { attack: 0.001, decay: 0.1, sustain: 0 },
    }).toDestination();

    let beat = 0;
    metroLoopRef.current = new Tone.Loop((time) => {
      if (metronomeOn) {
        const note = beat % 4 === 0 ? 'C6' : 'G5';
        metroSynthRef.current.triggerAttackRelease(note, '32n', time);
      }
      beat++;
    }, '4n').start(0);

    return () => {
      metroLoopRef.current?.dispose();
      metroSynthRef.current?.dispose();
    };
  }, [metronomeOn]);

  useEffect(() => {
    if (metroSynthRef.current) {
      metroSynthRef.current.volume.value = metronomeVol;
    }
  }, [metronomeVol]);

  const handleExportMp3 = async () => {
    if (isExporting || tracks.length === 0) return;
    setIsExporting(true);
    try {
      const renderedBuffer = await renderMixdownAudioBuffer({
        tracks,
        trackClips,
        totalDuration,
      });
      const mp3Blob = audioBufferToMp3Blob(renderedBuffer, 192);
      const safeTitle = (project.title || 'projeto')
        .trim()
        .replace(/[^\w\-]+/g, '_');
      triggerBlobDownload(mp3Blob, `${safeTitle}.mp3`);
    } catch (err) {
      console.error('Erro ao exportar MP3:', err);
    } finally {
      setIsExporting(false);
    }
  };

  const handleSplitClipAt = async (trackId, clipId, splitSec) => {
    await Tone.start();
    const rawCtx = Tone.getContext().rawContext;
    const track = tracks.find((t) => t.id === trackId);
    const list = trackClips[trackId] || [];
    const target = list.find((c) => c.id === clipId);
    if (!target || !track) return;

    const clipEnd = target.startSec + target.durationSec;
    if (splitSec <= target.startSec + 0.1 || splitSec >= clipEnd - 0.1) return;

    pushHistory(trackClips);

    const firstDur = splitSec - target.startSec;
    const secondDur = clipEnd - splitSec;

    const firstBuf = sliceAudioBuffer(
      rawCtx,
      target.buffer,
      target.offsetSec || 0,
      (target.offsetSec || 0) + firstDur
    );
    const secondBuf = sliceAudioBuffer(
      rawCtx,
      target.buffer,
      (target.offsetSec || 0) + firstDur,
      (target.offsetSec || 0) + target.durationSec
    );

    const clipA = {
      ...target,
      durationSec: firstDur,
      offsetSec: 0,
      buffer: firstBuf,
    };
    const clipB = {
      id: `${trackId}-clip-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      startSec: splitSec,
      durationSec: secondDur,
      offsetSec: 0,
      buffer: secondBuf,
    };

    const nextList = list
      .filter((c) => c.id !== clipId)
      .concat([clipA, clipB])
      .sort((a, b) => a.startSec - b.startSec);

    const nextClipsMap = { ...trackClips, [trackId]: nextList };
    setTrackClips(nextClipsMap);
    recalcTotalDuration(nextClipsMap);
    rebuildAllClipPlayers(tracks, nextClipsMap);
  };

  const handleMoveClip = (trackId, clipId, nextStartSec) => {
    pushHistory(trackClips);
    const list = trackClips[trackId] || [];
    const updatedList = list
      .map((c) => (c.id === clipId ? { ...c, startSec: Math.max(0, nextStartSec) } : c))
      .sort((a, b) => a.startSec - b.startSec);

    const nextClipsMap = { ...trackClips, [trackId]: updatedList };
    setTrackClips(nextClipsMap);
    recalcTotalDuration(nextClipsMap);
    rebuildAllClipPlayers(tracks, nextClipsMap);
  };

  const handleCut = useCallback(async () => {
    if (!selectedTrackId) return;
    await Tone.start();
    const rawCtx = Tone.getContext().rawContext;
    const list = trackClips[selectedTrackId] || [];
    if (list.length === 0) return;

    let cutStart = currentTime;
    let cutEnd = Math.min(currentTime + 5, totalDuration);

    if (
      selectionRange &&
      selectionRange.trackId === selectedTrackId &&
      selectionRange.end > selectionRange.start
    ) {
      cutStart = selectionRange.start;
      cutEnd = selectionRange.end;
    }

    if (cutEnd <= cutStart) return;

    pushHistory(trackClips);

    const overlapping = list.find(
      (c) => c.startSec < cutEnd && c.startSec + c.durationSec > cutStart
    );
    if (overlapping) {
      const segStart = Math.max(cutStart, overlapping.startSec) - overlapping.startSec;
      const segEnd = Math.min(cutEnd, overlapping.startSec + overlapping.durationSec) - overlapping.startSec;
      const extracted = sliceAudioBuffer(rawCtx, overlapping.buffer, segStart, segEnd);
      clipboardRef.current = {
        buffer: extracted,
        durationSec: extracted.duration,
      };
    }

    const updatedList = [];
    list.forEach((c) => {
      const cStart = c.startSec;
      const cEnd = c.startSec + c.durationSec;

      if (cutEnd <= cStart || cutStart >= cEnd) {
        updatedList.push(c);
      } else if (cutStart <= cStart && cutEnd >= cEnd) {
        // Removido por completo -> vira espaço preto
      } else if (cutStart > cStart && cutEnd < cEnd) {
        const leftDur = cutStart - cStart;
        const rightStart = cutEnd;
        const rightDur = cEnd - cutEnd;

        updatedList.push({
          ...c,
          durationSec: leftDur,
          offsetSec: 0,
          buffer: sliceAudioBuffer(rawCtx, c.buffer, 0, leftDur),
        });
        updatedList.push({
          id: `${selectedTrackId}-clip-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          startSec: rightStart,
          durationSec: rightDur,
          offsetSec: 0,
          buffer: sliceAudioBuffer(rawCtx, c.buffer, cutEnd - cStart, c.durationSec),
        });
      } else if (cutStart > cStart && cutStart < cEnd) {
        const keptDur = cutStart - cStart;
        updatedList.push({
          ...c,
          durationSec: keptDur,
          offsetSec: 0,
          buffer: sliceAudioBuffer(rawCtx, c.buffer, 0, keptDur),
        });
      } else if (cutEnd > cStart && cutEnd < cEnd) {
        const newStart = cutEnd;
        const keptDur = cEnd - cutEnd;
        updatedList.push({
          ...c,
          startSec: newStart,
          durationSec: keptDur,
          offsetSec: 0,
          buffer: sliceAudioBuffer(rawCtx, c.buffer, cutEnd - cStart, c.durationSec),
        });
      }
    });

    updatedList.sort((a, b) => a.startSec - b.startSec);
    const nextClipsMap = { ...trackClips, [selectedTrackId]: updatedList };
    setTrackClips(nextClipsMap);
    setSelectionRange(null);
    recalcTotalDuration(nextClipsMap);
    rebuildAllClipPlayers(tracks, nextClipsMap);
  }, [selectedTrackId, trackClips, currentTime, totalDuration, selectionRange, pushHistory, recalcTotalDuration, rebuildAllClipPlayers, tracks]);

  const handleCopy = useCallback(async () => {
    if (!selectedTrackId) return;
    await Tone.start();
    const rawCtx = Tone.getContext().rawContext;
    const list = trackClips[selectedTrackId] || [];
    if (list.length === 0) return;

    let startSec = currentTime;
    let endSec = Math.min(currentTime + 5, totalDuration);

    if (
      selectionRange &&
      selectionRange.trackId === selectedTrackId &&
      selectionRange.end > selectionRange.start
    ) {
      startSec = selectionRange.start;
      endSec = selectionRange.end;
    }

    const targetClip =
      list.find((c) => startSec >= c.startSec && startSec < c.startSec + c.durationSec) ||
      list[0];

    if (!targetClip) return;
    const localStart = Math.max(0, Math.min(startSec - targetClip.startSec, targetClip.durationSec));
    const localEnd = Math.max(
      localStart + 0.1,
      Math.min(endSec - targetClip.startSec, targetClip.durationSec)
    );

    const extracted = sliceAudioBuffer(rawCtx, targetClip.buffer, localStart, localEnd);
    clipboardRef.current = {
      buffer: extracted,
      durationSec: extracted.duration,
    };
  }, [selectedTrackId, trackClips, currentTime, totalDuration, selectionRange]);

  const handlePaste = useCallback(async () => {
    if (!selectedTrackId || !clipboardRef.current) return;
    await Tone.start();

    pushHistory(trackClips);

    const clipCopy = clipboardRef.current;
    const newClip = {
      id: `${selectedTrackId}-clip-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      startSec: Math.max(0, currentTime),
      durationSec: clipCopy.durationSec,
      offsetSec: 0,
      buffer: clipCopy.buffer,
    };

    const existing = trackClips[selectedTrackId] || [];
    const nextList = [...existing, newClip].sort((a, b) => a.startSec - b.startSec);
    const nextClipsMap = { ...trackClips, [selectedTrackId]: nextList };

    setTrackClips(nextClipsMap);
    recalcTotalDuration(nextClipsMap);
    rebuildAllClipPlayers(tracks, nextClipsMap);
  }, [selectedTrackId, currentTime, trackClips, pushHistory, recalcTotalDuration, rebuildAllClipPlayers, tracks]);

  const handleCopyClipAt = async (trackId, clipId) => {
    await Tone.start();
    const rawCtx = Tone.getContext().rawContext;
    const list = trackClips[trackId] || [];
    const targetClip = list.find((c) => c.id === clipId);
    if (!targetClip) return;

    const extracted = sliceAudioBuffer(
      rawCtx,
      targetClip.buffer,
      targetClip.offsetSec || 0,
      (targetClip.offsetSec || 0) + targetClip.durationSec
    );
    clipboardRef.current = {
      buffer: extracted,
      durationSec: extracted.duration,
    };
  };

  const handlePasteAt = async (trackId, atSec) => {
    if (!clipboardRef.current) return;
    await Tone.start();

    pushHistory(trackClips);

    const clipCopy = clipboardRef.current;
    const newClip = {
      id: `${trackId}-clip-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      startSec: Math.max(0, atSec),
      durationSec: clipCopy.durationSec,
      offsetSec: 0,
      buffer: clipCopy.buffer,
    };

    const existing = trackClips[trackId] || [];
    const nextList = [...existing, newClip].sort((a, b) => a.startSec - b.startSec);
    const nextClipsMap = { ...trackClips, [trackId]: nextList };

    setTrackClips(nextClipsMap);
    recalcTotalDuration(nextClipsMap);
    rebuildAllClipPlayers(tracks, nextClipsMap);
  };

  const handleMergeAdjacentClips = async (trackId, prevClipId, nextClipId) => {
    await Tone.start();
    const rawCtx = Tone.getContext().rawContext;
    const list = trackClips[trackId] || [];
    const prevClip = list.find((c) => c.id === prevClipId);
    const nextClip = list.find((c) => c.id === nextClipId);
    if (!prevClip || !nextClip) return;

    pushHistory(trackClips);

    const mergedBuf = mergeTwoBuffers(rawCtx, prevClip.buffer, nextClip.buffer);
    const mergedClip = {
      ...prevClip,
      durationSec: prevClip.durationSec + nextClip.durationSec,
      offsetSec: 0,
      buffer: mergedBuf,
    };

    const nextList = list
      .filter((c) => c.id !== prevClipId && c.id !== nextClipId)
      .concat(mergedClip)
      .sort((a, b) => a.startSec - b.startSec);

    const nextClipsMap = { ...trackClips, [trackId]: nextList };
    setTrackClips(nextClipsMap);
    recalcTotalDuration(nextClipsMap);
    rebuildAllClipPlayers(tracks, nextClipsMap);
  };

  const handleAddClipAtGap = (trackId, gapStart, gapEnd) => {
    pendingGapTargetRef.current = { trackId, gapStart, gapEnd };
    gapFileInputRef.current?.click();
  };

  const handleGapFileChosen = async (e) => {
    const file = e.target.files?.[0];
    const target = pendingGapTargetRef.current;
    e.target.value = '';
    pendingGapTargetRef.current = null;
    if (!file || !target) return;

    try {
      await Tone.start();
      const rawCtx = Tone.getContext().rawContext;
      const arrBuf = await file.arrayBuffer();
      const decoded = await rawCtx.decodeAudioData(arrBuf);
      const maxGapDur = Math.max(0.5, target.gapEnd - target.gapStart);
      const dur = Math.min(decoded.duration, maxGapDur);
      const clippedBuf = sliceAudioBuffer(rawCtx, decoded, 0, dur);

      pushHistory(trackClips);

      const newClip = {
        id: `${target.trackId}-clip-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        startSec: target.gapStart,
        durationSec: dur,
        offsetSec: 0,
        buffer: clippedBuf,
      };

      const existing = trackClips[target.trackId] || [];
      const nextList = [...existing, newClip].sort((a, b) => a.startSec - b.startSec);
      const nextClipsMap = { ...trackClips, [target.trackId]: nextList };

      setTrackClips(nextClipsMap);
      recalcTotalDuration(nextClipsMap);
      rebuildAllClipPlayers(tracks, nextClipsMap);
    } catch (err) {
      console.error('Erro ao inserir áudio no vão:', err);
    }
  };

  const mountClipWaveform = (container, trackId, clip) => {
    if (!container || !clip?.buffer || clipWaveSurfersRef.current[clip.id]) return;

    if (clipBlobUrlsRef.current[clip.id]) {
      URL.revokeObjectURL(clipBlobUrlsRef.current[clip.id]);
    }
    const wavBlob = audioBufferToWavBlob(clip.buffer);
    const url = URL.createObjectURL(wavBlob);
    clipBlobUrlsRef.current[clip.id] = url;

    const ws = WaveSurfer.create({
      container,
      waveColor: 'rgba(0, 0, 0, 0.48)',
      progressColor: 'rgba(255, 255, 255, 0.85)',
      cursorWidth: 0,
      height: 54,
      barWidth: 2,
      barGap: 1,
      interact: false,
      url,
    });

    clipWaveSurfersRef.current[clip.id] = ws;
  };

  const togglePlay = useCallback(async () => {
    await Tone.start();
    if (isPlaying) {
      Tone.Transport.pause();
      setIsPlaying(false);
    } else {
      Tone.Transport.start();
      setIsPlaying(true);
    }
  }, [isPlaying]);

  useEffect(() => {
    const onKeyDown = (e) => {
      const tag = e.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.target?.isContentEditable) {
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        togglePlay();
        return;
      }

      if (e.ctrlKey || e.metaKey) {
        const key = e.key.toLowerCase();
        if (key === 'z' && e.shiftKey) {
          e.preventDefault();
          handleRedo();
        } else if (key === 'z') {
          e.preventDefault();
          handleUndo();
        } else if (key === 'y') {
          e.preventDefault();
          handleRedo();
        } else if (key === 'c') {
          e.preventDefault();
          handleCopy();
        } else if (key === 'x') {
          e.preventDefault();
          handleCut();
        } else if (key === 'v') {
          e.preventDefault();
          handlePaste();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [togglePlay, handleUndo, handleRedo, handleCopy, handleCut, handlePaste]);

  const handleSeek = async (targetSeconds) => {
    await Tone.start();
    const clamped = Math.max(0, Math.min(targetSeconds, totalDuration));
    Tone.Transport.seconds = clamped;
    setCurrentTime(clamped);

    if (!isPlaying) {
      Tone.Transport.start();
      setIsPlaying(true);
    }
  };

  const handleBpmChange = async (newBpm) => {
    if (!newBpm || newBpm < 30) return;
    setProject((prev) => ({ ...prev, bpm: newBpm }));
    Tone.Transport.bpm.value = newBpm;
    await updateProjectBpm(projectId, newBpm).catch(console.error);
  };

  const handleAddTrack = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const colors = ['#38bdf8', '#22d3ee', '#2dd4bf', '#34d399', '#818cf8'];
    const color = colors[tracks.length % colors.length];
    const trackName = file.name.replace(/\.[^/.]+$/, '');

    try {
      const saved = await uploadTrack(projectId, { name: trackName, color, file });
      const fullTrack = { ...saved, muted: false, solo: false };
      const nextTracks = [...tracks, fullTrack];
      setTracks(nextTracks);
      setSelectedTrackId(fullTrack.id);
      await initTrackFromUrl(fullTrack, nextTracks);
    } catch (err) {
      console.error(err);
    }
    e.target.value = '';
  };

  const handleRenameTrack = async (trackId, newName) => {
    setTracks((prev) =>
      prev.map((t) => (t.id === trackId ? { ...t, name: newName } : t))
    );
    try {
      await renameTrack(trackId, newName);
    } catch (err) {
      console.error(err);
    }
  };

  const handleDeleteTrack = async (trackId) => {
    await deleteTrack(trackId).catch(console.error);
    (trackClips[trackId] || []).forEach((c) => disposeClipNodes(c.id));
    delete fullTrackBuffersRef.current[trackId];

    const remaining = tracks.filter((t) => t.id !== trackId);
    setTracks(remaining);
    if (selectedTrackId === trackId) {
      setSelectedTrackId(remaining[0]?.id ?? null);
    }

    setTrackClips((prev) => {
      const next = { ...prev };
      delete next[trackId];
      recalcTotalDuration(next);
      return next;
    });
  };

  const handleStop = () => {
    Tone.Transport.stop();
    setIsPlaying(false);
    setCurrentTime(0);
  };

  useEffect(() => {
    let animId;
    const tick = () => {
      if (isPlaying) {
        setCurrentTime(Tone.Transport.seconds);
      }
      animId = requestAnimationFrame(tick);
    };
    animId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(animId);
  }, [isPlaying]);

  const updateMix = (updated) => {
    setTracks(updated);
    rebuildAllClipPlayers(updated, trackClips);
  };

  return (
    <div style={{ backgroundColor: '#121214', color: '#fff', minHeight: '100vh', fontFamily: 'sans-serif', display: 'flex', flexDirection: 'column', overflowX: 'hidden' }}>
      <input
        ref={gapFileInputRef}
        type="file"
        accept="audio/*"
        onChange={handleGapFileChosen}
        style={{ display: 'none' }}
      />

      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '14px 24px', borderBottom: '1px solid #27272a' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <button onClick={onBack} style={{ background: '#27272a', color: '#fff', border: 'none', padding: '8px', borderRadius: '8px', cursor: 'pointer' }}>
            <ArrowLeft size={16} />
          </button>
          <h2 style={{ margin: 0, fontSize: '18px' }}>{project.title}</h2>
          <span style={{ fontSize: '12px', color: '#a1a1aa', background: '#1e1e22', padding: '4px 8px', borderRadius: '6px' }}>
            Tom: {project.musical_key}
          </span>

          <div style={{ display: 'flex', gap: '6px', marginLeft: '8px' }}>
            <button
              type="button"
              onClick={handleUndo}
              disabled={!canUndo}
              title="Desfazer (Ctrl + Z)"
              style={{
                background: '#27272a',
                color: canUndo ? '#fff' : '#52525b',
                border: 'none',
                padding: '7px 9px',
                borderRadius: '8px',
                cursor: canUndo ? 'pointer' : 'not-allowed',
                display: 'flex',
                alignItems: 'center',
              }}
            >
              <Undo2 size={15} />
            </button>
            <button
              type="button"
              onClick={handleRedo}
              disabled={!canRedo}
              title="Refazer (Ctrl + Shift + Z)"
              style={{
                background: '#27272a',
                color: canRedo ? '#fff' : '#52525b',
                border: 'none',
                padding: '7px 9px',
                borderRadius: '8px',
                cursor: canRedo ? 'pointer' : 'not-allowed',
                display: 'flex',
                alignItems: 'center',
              }}
            >
              <Redo2 size={15} />
            </button>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
          <div style={{ background: '#1e1e22', padding: '6px 12px', borderRadius: '8px', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ fontSize: '12px', color: '#a1a1aa' }}>BPM</span>
            <input
              type="number"
              value={project.bpm}
              onChange={(e) => handleBpmChange(Number(e.target.value))}
              style={{ width: '56px', background: 'transparent', border: 'none', color: '#fff', fontWeight: 'bold', fontSize: '14px' }}
            />
          </div>

          <button
            type="button"
            onClick={handleExportMp3}
            disabled={isExporting || tracks.length === 0}
            style={{
              background: isExporting ? '#3f3f46' : '#16a34a',
              color: '#fff',
              border: 'none',
              padding: '8px 14px',
              borderRadius: '8px',
              cursor: isExporting || tracks.length === 0 ? 'not-allowed' : 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              fontSize: '14px',
              fontWeight: '500',
            }}
          >
            <Download size={16} /> {isExporting ? 'Exportando...' : 'Exportar MP3'}
          </button>

          <label style={{ background: '#2563eb', padding: '8px 14px', borderRadius: '8px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px', fontSize: '14px', fontWeight: '500' }}>
            <Plus size={16} /> Adicionar Faixa
            <input type="file" accept="audio/*" onChange={handleAddTrack} style={{ display: 'none' }} />
          </label>
        </div>
      </header>

      <main style={{ flex: 1, padding: '20px', display: 'flex', flexDirection: 'column', gap: '10px', overflowY: 'auto', minWidth: 0 }}>
        <TimelineRuler
          currentTime={currentTime}
          duration={totalDuration}
          onSeek={handleSeek}
        />

        {tracks.length === 0 && (
          <div style={{ textAlign: 'center', color: '#71717a', marginTop: '40px', marginBottom: '20px' }}>
            Clique em <strong>+ Adicionar Faixa</strong> para sobrepor arquivos de áudio (Bateria, Baixo, Voz, etc.).
          </div>
        )}

        {tracks.map((track) => (
          <TrackRow
            key={track.id}
            track={track}
            clips={trackClips[track.id] || []}
            isSelected={selectedTrackId === track.id}
            onSelect={setSelectedTrackId}
            totalDuration={totalDuration}
            currentTime={currentTime}
            selectionRange={selectionRange}
            onChangeSelection={setSelectionRange}
            onSplitClipAt={handleSplitClipAt}
            onMoveClip={handleMoveClip}
            onCopyClipAt={handleCopyClipAt}
            onPasteAt={handlePasteAt}
            onAddClipAtGap={handleAddClipAtGap}
            onMergeAdjacentClips={handleMergeAdjacentClips}
            onToggleMute={(id) => updateMix(tracks.map((t) => (t.id === id ? { ...t, muted: !t.muted } : t)))}
            onToggleSolo={(id) => updateMix(tracks.map((t) => (t.id === id ? { ...t, solo: !t.solo } : t)))}
            onChangeVolume={(id, vol) => updateMix(tracks.map((t) => (t.id === id ? { ...t, volume: vol } : t)))}
            onChangePan={(id, pan) => updateMix(tracks.map((t) => (t.id === id ? { ...t, pan } : t)))}
            onRename={handleRenameTrack}
            onDelete={handleDeleteTrack}
            onMountClipWaveform={mountClipWaveform}
            onSeekTrack={handleSeek}
          />
        ))}

        <MetronomeTrack
          isOn={metronomeOn}
          volume={metronomeVol}
          onToggle={() => setMetronomeOn(!metronomeOn)}
          onChangeVolume={setMetronomeVol}
        />
      </main>

      <footer style={{ borderTop: '1px solid #27272a', padding: '16px', display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '20px', background: '#09090b' }}>
        <button onClick={handleStop} style={{ background: '#27272a', border: 'none', color: '#fff', padding: '10px', borderRadius: '50%', cursor: 'pointer' }}>
          <Square size={18} />
        </button>
        <button onClick={togglePlay} style={{ background: '#fff', border: 'none', color: '#000', padding: '14px', borderRadius: '50%', cursor: 'pointer' }}>
          {isPlaying ? <Pause size={22} /> : <Play size={22} />}
        </button>
        <span style={{ fontFamily: 'monospace', fontSize: '14px', color: '#a1a1aa' }}>
          {currentTime.toFixed(1)}s / {totalDuration.toFixed(1)}s
        </span>
      </footer>
    </div>
  );
}