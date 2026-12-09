import React, { useState, useEffect, useRef } from 'react';
import * as Tone from 'tone';
import WaveSurfer from 'wavesurfer.js';
import { Play, Pause, Square, Plus, ArrowLeft } from 'lucide-react';
import TrackRow from '../components/TrackRow';
import MetronomeTrack from '../components/MetronomeTrack';
import {
  getProjectById,
  updateProjectBpm,
  uploadTrack,
  deleteTrack,
} from '../../services/api';

export default function StudioEditor({ projectId, onBack }) {
  const [project, setProject] = useState({ title: 'Carregando...', bpm: 120, musical_key: 'C' });
  const [tracks, setTracks] = useState([]);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [metronomeOn, setMetronomeOn] = useState(true);
  const [metronomeVol, setMetronomeVol] = useState(-3);

  const playersRef = useRef({});
  const pannersRef = useRef({});
  const waveSurfersRef = useRef({});
  const metroSynthRef = useRef(null);
  const metroLoopRef = useRef(null);

  const attachAudioNode = (trackData) => {
    if (playersRef.current[trackData.id]) return;
    const panner = new Tone.Panner(trackData.pan || 0).toDestination();
    const player = new Tone.Player({
      url: trackData.file_url,
      volume: trackData.volume || 0,
    })
      .connect(panner)
      .sync()
      .start(0);

    playersRef.current[trackData.id] = player;
    pannersRef.current[trackData.id] = panner;
  };

  useEffect(() => {
    getProjectById(projectId)
      .then((data) => {
        setProject(data);
        Tone.Transport.bpm.value = data.bpm || 120;
        const normalized = (data.tracks || []).map((t) => ({
          ...t,
          muted: false,
          solo: false,
        }));
        normalized.forEach(attachAudioNode);
        setTracks(normalized);
      })
      .catch(console.error);

    return () => {
      Object.values(playersRef.current).forEach((p) => p.dispose());
      Object.values(pannersRef.current).forEach((pn) => pn.dispose());
      Object.values(waveSurfersRef.current).forEach((ws) => ws.destroy());
      playersRef.current = {};
      pannersRef.current = {};
      waveSurfersRef.current = {};
    };
  }, [projectId]);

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
      attachAudioNode(fullTrack);
      setTracks((prev) => [...prev, fullTrack]);
    } catch (err) {
      console.error(err);
    }
    e.target.value = '';
  };

  const handleDeleteTrack = async (trackId) => {
    await deleteTrack(trackId).catch(console.error);
    playersRef.current[trackId]?.dispose();
    pannersRef.current[trackId]?.dispose();
    waveSurfersRef.current[trackId]?.destroy();
    delete playersRef.current[trackId];
    delete pannersRef.current[trackId];
    delete waveSurfersRef.current[trackId];
    setTracks((prev) => prev.filter((t) => t.id !== trackId));
  };

  const mountWaveform = (container, track) => {
    if (!container || waveSurfersRef.current[track.id]) return;
    const ws = WaveSurfer.create({
      container,
      waveColor: 'rgba(0, 0, 0, 0.45)',
      progressColor: 'rgba(255, 255, 255, 0.85)',
      cursorColor: '#ffffff',
      height: 54,
      barWidth: 2,
      barGap: 1,
      interact: false,
      url: track.file_url,
    });
    waveSurfersRef.current[track.id] = ws;
  };

  const togglePlay = async () => {
    await Tone.start();
    if (isPlaying) {
      Tone.Transport.pause();
      setIsPlaying(false);
    } else {
      Tone.Transport.start();
      setIsPlaying(true);
    }
  };

  const handleStop = () => {
    Tone.Transport.stop();
    setIsPlaying(false);
    setCurrentTime(0);
    Object.values(waveSurfersRef.current).forEach((ws) => ws.seekTo(0));
  };

  useEffect(() => {
    let animId;
    const tick = () => {
      if (isPlaying) {
        const seconds = Tone.Transport.seconds;
        setCurrentTime(seconds);
        Object.values(waveSurfersRef.current).forEach((ws) => {
          const duration = ws.getDuration();
          if (duration > 0) ws.seekTo(Math.min(seconds / duration, 1));
        });
      }
      animId = requestAnimationFrame(tick);
    };
    animId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(animId);
  }, [isPlaying]);

  const updateMix = (updated) => {
    const anySolo = updated.some((t) => t.solo);
    updated.forEach((t) => {
      const player = playersRef.current[t.id];
      const panner = pannersRef.current[t.id];
      if (player) {
        player.mute = t.muted || (anySolo && !t.solo);
        player.volume.value = t.volume;
      }
      if (panner) {
        panner.pan.value = t.pan;
      }
    });
    setTracks(updated);
  };

  return (
    <div style={{ backgroundColor: '#121214', color: '#fff', minHeight: '100vh', fontFamily: 'sans-serif', display: 'flex', flexDirection: 'column' }}>
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '14px 24px', borderBottom: '1px solid #27272a' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <button onClick={onBack} style={{ background: '#27272a', color: '#fff', border: 'none', padding: '8px', borderRadius: '8px', cursor: 'pointer' }}>
            <ArrowLeft size={16} />
          </button>
          <h2 style={{ margin: 0, fontSize: '18px' }}>{project.title}</h2>
          <span style={{ fontSize: '12px', color: '#a1a1aa', background: '#1e1e22', padding: '4px 8px', borderRadius: '6px' }}>
            Tom: {project.musical_key}
          </span>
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

          <label style={{ background: '#2563eb', padding: '8px 14px', borderRadius: '8px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px', fontSize: '14px', fontWeight: '500' }}>
            <Plus size={16} /> Adicionar Faixa
            <input type="file" accept="audio/*" onChange={handleAddTrack} style={{ display: 'none' }} />
          </label>
        </div>
      </header>

      <main style={{ flex: 1, padding: '20px', display: 'flex', flexDirection: 'column', gap: '10px', overflowY: 'auto' }}>
        {tracks.length === 0 && (
          <div style={{ textAlign: 'center', color: '#71717a', marginTop: '40px', marginBottom: '20px' }}>
            Clique em <strong>+ Adicionar Faixa</strong> para sobrepor arquivos de áudio (Bateria, Baixo, Voz, etc.).
          </div>
        )}

        {tracks.map((track) => (
          <TrackRow
            key={track.id}
            track={track}
            onToggleMute={(id) => updateMix(tracks.map((t) => (t.id === id ? { ...t, muted: !t.muted } : t)))}
            onToggleSolo={(id) => updateMix(tracks.map((t) => (t.id === id ? { ...t, solo: !t.solo } : t)))}
            onChangeVolume={(id, vol) => updateMix(tracks.map((t) => (t.id === id ? { ...t, volume: vol } : t)))}
            onChangePan={(id, pan) => updateMix(tracks.map((t) => (t.id === id ? { ...t, pan } : t)))}
            onDelete={handleDeleteTrack}
            onMountWaveform={mountWaveform}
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
          {currentTime.toFixed(1)}s
        </span>
      </footer>
    </div>
  );
}