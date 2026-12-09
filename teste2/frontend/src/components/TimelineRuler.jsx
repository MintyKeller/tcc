import React, { useRef } from 'react';

export default function TimelineRuler({ currentTime, duration, onSeek }) {
  const rulerRef = useRef(null);
  const safeDuration = Math.max(duration || 0, 10);

  const handleClick = (e) => {
    if (!rulerRef.current) return;
    const rect = rulerRef.current.getBoundingClientRect();
    const clickX = Math.max(0, Math.min(e.clientX - rect.left, rect.width));
    const ratio = clickX / rect.width;
    onSeek(ratio * safeDuration);
  };

  // Gera marcações a cada ~5 segundos (ou no mínimo 6 marcações)
  const step = safeDuration <= 30 ? 5 : Math.ceil(safeDuration / 10);
  const ticks = [];
  for (let t = 0; t <= safeDuration; t += step) {
    ticks.push(t);
  }

  const progressPercent = Math.min((currentTime / safeDuration) * 100, 100);

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '16px', padding: '0 12px' }}>
      {/* Espaço alinhado com a coluna de controles da esquerda (215px) */}
      <div
        style={{
          width: '215px',
          fontSize: '11px',
          color: '#a1a1aa',
          display: 'flex',
          justifyContent: 'space-between',
          fontFamily: 'monospace',
        }}
      >
        <span>TIMELINE</span>
        <span>{safeDuration.toFixed(0)}s</span>
      </div>

      {/* Área clicável da régua */}
      <div
        ref={rulerRef}
        onClick={handleClick}
        title="Clique para posicionar o cursor e tocar deste ponto"
        style={{
          flex: 1,
          height: '28px',
          background: '#18181b',
          border: '1px solid #27272a',
          borderRadius: '6px',
          position: 'relative',
          cursor: 'pointer',
          userSelect: 'none',
          overflow: 'hidden',
        }}
      >
        {/* Marcações de tempo */}
        {ticks.map((sec) => {
          const leftPercent = (sec / safeDuration) * 100;
          return (
            <div
              key={sec}
              style={{
                position: 'absolute',
                left: `${leftPercent}%`,
                top: 0,
                bottom: 0,
                borderLeft: '1px solid #3f3f46',
                paddingLeft: '4px',
                fontSize: '10px',
                color: '#a1a1aa',
                fontFamily: 'monospace',
                lineHeight: '26px',
              }}
            >
              {sec}s
            </div>
          );
        })}

        {/* Agulha / Playhead */}
        <div
          style={{
            position: 'absolute',
            left: `${progressPercent}%`,
            top: 0,
            bottom: 0,
            width: '2px',
            backgroundColor: '#f43f5e',
            pointerEvents: 'none',
            zIndex: 3,
          }}
        >
          <div
            style={{
              width: 0,
              height: 0,
              marginLeft: '-4px',
              borderLeft: '5px solid transparent',
              borderRight: '5px solid transparent',
              borderTop: '7px solid #f43f5e',
            }}
          />
        </div>
      </div>
    </div>
  );
}