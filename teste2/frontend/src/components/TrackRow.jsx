import React, { useEffect, useRef } from 'react';
import { Trash2 } from 'lucide-react';

export default function TrackRow({
  track,
  onToggleMute,
  onToggleSolo,
  onChangeVolume,
  onChangePan,
  onDelete,
  onMountWaveform,
}) {
  const waveRef = useRef(null);

  useEffect(() => {
    if (waveRef.current) {
      onMountWaveform(waveRef.current, track);
    }
  }, [track.id]);

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '16px',
        background: '#18181b',
        padding: '8px 12px',
        borderRadius: '10px',
      }}
    >
      {/* Controles laterais da faixa */}
      <div style={{ width: '215px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ display: 'flex', gap: '4px' }}>
            <button
              onClick={() => onToggleMute(track.id)}
              style={{
                background: track.muted ? '#ef4444' : '#27272a',
                color: '#fff',
                border: 'none',
                borderRadius: '4px',
                width: '24px',
                height: '24px',
                cursor: 'pointer',
                fontWeight: 'bold',
                fontSize: '11px',
              }}
            >
              M
            </button>
            <button
              onClick={() => onToggleSolo(track.id)}
              style={{
                background: track.solo ? '#eab308' : '#27272a',
                color: track.solo ? '#000' : '#fff',
                border: 'none',
                borderRadius: '4px',
                width: '24px',
                height: '24px',
                cursor: 'pointer',
                fontWeight: 'bold',
                fontSize: '11px',
              }}
            >
              S
            </button>
          </div>

          <span
            style={{
              fontSize: '13px',
              fontWeight: '500',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              maxWidth: '120px',
            }}
            title={track.name}
          >
            {track.name}
          </span>

          <button
            onClick={() => onDelete(track.id)}
            style={{ background: 'transparent', color: '#71717a', border: 'none', cursor: 'pointer' }}
            title="Remover faixa"
          >
            <Trash2 size={14} />
          </button>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <input
            type="range"
            min="-40"
            max="6"
            step="1"
            value={track.volume}
            onChange={(e) => onChangeVolume(track.id, parseFloat(e.target.value))}
            style={{ flex: 1, accentColor: track.color }}
            title="Volume"
          />
          <input
            type="range"
            min="-1"
            max="1"
            step="0.1"
            value={track.pan}
            onChange={(e) => onChangePan(track.id, parseFloat(e.target.value))}
            style={{ width: '48px', accentColor: '#a1a1aa' }}
            title="Pan (L/R)"
          />
        </div>
      </div>

      {/* Forma de Onda */}
      <div
        ref={waveRef}
        style={{
          flex: 1,
          backgroundColor: track.color,
          borderRadius: '8px',
          padding: '4px 8px',
          opacity: track.muted ? 0.35 : 1,
          transition: 'opacity 0.2s',
        }}
      />
    </div>
  );
}