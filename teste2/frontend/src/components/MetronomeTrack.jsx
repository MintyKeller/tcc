import React from 'react';

export default function MetronomeTrack({ isOn, volume, onToggle, onChangeVolume }) {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '16px',
        background: '#18181b',
        padding: '10px 12px',
        borderRadius: '10px',
        border: '1px solid #27272a',
      }}
    >
      <div style={{ width: '215px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <button
            onClick={onToggle}
            style={{
              background: isOn ? '#eab308' : '#27272a',
              color: isOn ? '#000' : '#fff',
              border: 'none',
              borderRadius: '4px',
              padding: '2px 8px',
              cursor: 'pointer',
              fontWeight: 'bold',
              fontSize: '11px',
            }}
          >
            {isOn ? 'ON' : 'OFF'}
          </button>
          <span style={{ fontSize: '13px', fontWeight: '500' }}>Metrônomo</span>
        </div>

        <input
          type="range"
          min="-30"
          max="6"
          step="1"
          value={volume}
          onChange={(e) => onChangeVolume(Number(e.target.value))}
          style={{ width: '100%', accentColor: '#eab308' }}
          title="Volume do Metrônomo"
        />
      </div>

      <div
        style={{
          flex: 1,
          height: '44px',
          background: '#27272a',
          borderRadius: '8px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-around',
          padding: '0 10px',
        }}
      >
        {Array.from({ length: 16 }).map((_, idx) => (
          <div
            key={idx}
            style={{
              width: '2px',
              height: idx % 4 === 0 ? '28px' : '14px',
              backgroundColor: idx % 4 === 0 ? '#eab308' : '#52525b',
            }}
          />
        ))}
      </div>
    </div>
  );
}