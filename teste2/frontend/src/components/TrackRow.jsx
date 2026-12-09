import React, { useEffect, useRef, useState } from 'react';
import { Trash2, Pencil, Scissors, Plus, Merge, FileAudio, Copy, ClipboardPaste } from 'lucide-react';

export default function TrackRow({
  track,
  clips = [],
  isSelected = false,
  onSelect,
  totalDuration = 10,
  currentTime = 0,
  selectionRange = null,
  onChangeSelection,
  onSplitClipAt,
  onMoveClip,
  onCopyClipAt,
  onPasteAt,
  onAddClipAtGap,
  onMergeAdjacentClips,
  onToggleMute,
  onToggleSolo,
  onChangeVolume,
  onChangePan,
  onRename,
  onDelete,
  onMountClipWaveform,
  onSeekTrack,
}) {
  const laneRef = useRef(null);
  const inputRef = useRef(null);
  const dragStartSecRef = useRef(null);
  const isDraggingSelectionRef = useRef(false);
  const movingClipRef = useRef(null);

  const [isEditing, setIsEditing] = useState(false);
  const [draftName, setDraftName] = useState(track.name);

  const [clipMenu, setClipMenu] = useState(null);
  const [hoveredGapIndex, setHoveredGapIndex] = useState(null);
  const [gapMenu, setGapMenu] = useState(null);

  useEffect(() => {
    setDraftName(track.name);
  }, [track.name]);

  useEffect(() => {
    if (isEditing && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [isEditing]);

  useEffect(() => {
    const closeMenus = () => {
      setClipMenu(null);
      setGapMenu(null);
    };
    window.addEventListener('click', closeMenus);
    return () => window.removeEventListener('click', closeMenus);
  }, []);

  const commitRename = () => {
    const trimmed = draftName.trim();
    setIsEditing(false);
    if (!trimmed || trimmed === track.name) {
      setDraftName(track.name);
      return;
    }
    onRename?.(track.id, trimmed);
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      commitRename();
    } else if (e.key === 'Escape') {
      setDraftName(track.name);
      setIsEditing(false);
    }
  };

  const safeTotal = Math.max(totalDuration || 0, 10);
  const playheadPercent = Math.min(Math.max((currentTime / safeTotal) * 100, 0), 100);

  const clientXToSeconds = (clientX) => {
    const el = laneRef.current;
    if (!el) return 0;
    const rect = el.getBoundingClientRect();
    const x = Math.max(0, Math.min(clientX - rect.left, rect.width));
    const ratio = rect.width > 0 ? x / rect.width : 0;
    return ratio * safeTotal;
  };

  const sortedClips = [...clips].sort((a, b) => a.startSec - b.startSec);

  const gaps = [];
  for (let i = 0; i < sortedClips.length - 1; i++) {
    const prevClip = sortedClips[i];
    const nextClip = sortedClips[i + 1];
    const gapStart = prevClip.startSec + prevClip.durationSec;
    const gapEnd = Math.max(gapStart, nextClip.startSec);
    const leftPct = Math.min(Math.max((gapStart / safeTotal) * 100, 0), 100);
    const rawWidthPct = Math.max(((gapEnd - gapStart) / safeTotal) * 100, 0);

    gaps.push({
      index: i,
      prevClipId: prevClip.id,
      nextClipId: nextClip.id,
      gapStart,
      gapEnd,
      leftPct,
      widthPct: Math.max(rawWidthPct, 2.2),
    });
  }

  const handleLaneMouseDown = (e) => {
    if (e.button !== 0 || e.altKey) return;
    e.stopPropagation();
    onSelect?.(track.id);
    setClipMenu(null);
    setGapMenu(null);

    const startSec = clientXToSeconds(e.clientX);
    dragStartSecRef.current = startSec;
    isDraggingSelectionRef.current = false;

    const handleWindowMouseMove = (moveEvent) => {
      const currentSec = clientXToSeconds(moveEvent.clientX);
      if (Math.abs(currentSec - dragStartSecRef.current) > 0.15) {
        isDraggingSelectionRef.current = true;
        const a = Math.min(dragStartSecRef.current, currentSec);
        const b = Math.max(dragStartSecRef.current, currentSec);
        onChangeSelection?.({ trackId: track.id, start: a, end: b });
      }
    };

    const handleWindowMouseUp = (upEvent) => {
      window.removeEventListener('mousemove', handleWindowMouseMove);
      window.removeEventListener('mouseup', handleWindowMouseUp);

      if (!isDraggingSelectionRef.current) {
        onChangeSelection?.(null);
        const clickSec = clientXToSeconds(upEvent.clientX);
        onSeekTrack?.(clickSec);
      }
      dragStartSecRef.current = null;
      isDraggingSelectionRef.current = false;
    };

    window.addEventListener('mousemove', handleWindowMouseMove);
    window.addEventListener('mouseup', handleWindowMouseUp);
  };

  // Só move o clipe se segurar Alt; sem Alt, permite arrastar para fazer a faixa translúcida
  const handleClipMouseDown = (e, clip) => {
    if (e.button !== 0) return;
    onSelect?.(track.id);
    setClipMenu(null);
    setGapMenu(null);

    if (!e.altKey) return;

    e.stopPropagation();
    const originMouseSec = clientXToSeconds(e.clientX);
    movingClipRef.current = {
      clipId: clip.id,
      originMouseSec,
      originClipStartSec: clip.startSec,
    };

    const handleWindowMouseMove = (moveEvent) => {
      const state = movingClipRef.current;
      if (!state) return;
      const nowSec = clientXToSeconds(moveEvent.clientX);
      const deltaSec = nowSec - state.originMouseSec;

      if (Math.abs(deltaSec) > 0.12) {
        const nextStart = Math.max(0, state.originClipStartSec + deltaSec);
        onMoveClip?.(track.id, state.clipId, nextStart);
      }
    };

    const handleWindowMouseUp = () => {
      window.removeEventListener('mousemove', handleWindowMouseMove);
      window.removeEventListener('mouseup', handleWindowMouseUp);
      movingClipRef.current = null;
    };

    window.addEventListener('mousemove', handleWindowMouseMove);
    window.addEventListener('mouseup', handleWindowMouseUp);
  };

  const handleClipContextMenu = (e, clip) => {
    e.preventDefault();
    e.stopPropagation();
    onSelect?.(track.id);
    setGapMenu(null);

    const sec = clientXToSeconds(e.clientX);
    const leftPercent = Math.min(Math.max((sec / safeTotal) * 100, 2), 76);
    setClipMenu({
      clipId: clip.id,
      sec,
      leftPercent,
    });
  };

  const hasSelectionOnThisTrack =
    selectionRange &&
    selectionRange.trackId === track.id &&
    selectionRange.end > selectionRange.start;

  const selLeftPercent = hasSelectionOnThisTrack
    ? Math.min(Math.max((selectionRange.start / safeTotal) * 100, 0), 100)
    : 0;
  const selWidthPercent = hasSelectionOnThisTrack
    ? Math.min(
        Math.max(((selectionRange.end - selectionRange.start) / safeTotal) * 100, 0),
        100 - selLeftPercent
      )
    : 0;

  return (
    <div
      onClick={() => onSelect?.(track.id)}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '16px',
        background: isSelected ? '#1f1f26' : '#18181b',
        border: isSelected ? '1px solid #38bdf8' : '1px solid #27272a',
        padding: '8px 12px',
        borderRadius: '10px',
        cursor: 'pointer',
        transition: 'border-color 0.15s, background-color 0.15s',
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{ width: '215px', flexShrink: 0, display: 'flex', flexDirection: 'column', gap: '8px', cursor: 'default' }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px' }}>
          <div style={{ display: 'flex', gap: '4px' }}>
            <button
              onClick={() => {
                onSelect?.(track.id);
                onToggleMute(track.id);
              }}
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
              onClick={() => {
                onSelect?.(track.id);
                onToggleSolo(track.id);
              }}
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

          {isEditing ? (
            <input
              ref={inputRef}
              type="text"
              value={draftName}
              onChange={(e) => setDraftName(e.target.value)}
              onBlur={commitRename}
              onKeyDown={handleKeyDown}
              style={{
                flex: 1,
                minWidth: 0,
                background: '#09090b',
                color: '#fff',
                border: '1px solid #38bdf8',
                borderRadius: '4px',
                padding: '2px 6px',
                fontSize: '12px',
              }}
            />
          ) : (
            <div
              onClick={() => {
                onSelect?.(track.id);
                setIsEditing(true);
              }}
              title="Clique para renomear a faixa"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '4px',
                cursor: 'text',
                minWidth: 0,
                flex: 1,
                justifyContent: 'center',
              }}
            >
              <span
                style={{
                  fontSize: '13px',
                  fontWeight: '500',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {track.name}
              </span>
              <Pencil size={11} color="#a1a1aa" style={{ flexShrink: 0 }} />
            </div>
          )}

          <button
            onClick={() => onDelete(track.id)}
            style={{ background: 'transparent', color: '#71717a', border: 'none', cursor: 'pointer', padding: 0 }}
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

      <div
        ref={laneRef}
        onMouseDown={handleLaneMouseDown}
        style={{
          flex: 1,
          minWidth: 0,
          height: '62px',
          background: '#121214',
          borderRadius: '8px',
          position: 'relative',
          overflow: 'visible',
          userSelect: 'none',
        }}
      >
        {sortedClips.map((clip) => {
          const leftPct = Math.min(Math.max((clip.startSec / safeTotal) * 100, 0), 100);
          const widthPct = Math.min(
            Math.max((clip.durationSec / safeTotal) * 100, 0.8),
            100 - leftPct
          );

          return (
            <div
              key={clip.id}
              onMouseDown={(e) => handleClipMouseDown(e, clip)}
              onContextMenu={(e) => handleClipContextMenu(e, clip)}
              onClick={(e) => e.stopPropagation()}
              title={`${track.name} (${clip.startSec.toFixed(1)}s – ${(clip.startSec + clip.durationSec).toFixed(1)}s) — arraste para selecionar, Alt + arraste para mover, botão direito para cortar/copiar/colar`}
              style={{
                position: 'absolute',
                left: `${leftPct}%`,
                width: `${widthPct}%`,
                top: '2px',
                bottom: '2px',
                backgroundColor: track.color,
                borderRadius: '6px',
                padding: '2px 6px',
                opacity: track.muted ? 0.35 : 1,
                overflow: 'hidden',
                cursor: 'grab',
                zIndex: 2,
                boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.2)',
              }}
            >
              <div
                ref={(el) => {
                  if (el) onMountClipWaveform?.(el, track.id, clip);
                }}
                style={{ width: '100%', height: '100%', pointerEvents: 'none' }}
              />
            </div>
          );
        })}

        {gaps.map((gap) => {
          const isHovered = hoveredGapIndex === gap.index;
          const centerPct = Math.min(Math.max(gap.leftPct + gap.widthPct / 2, 2), 96);

          return (
            <div
              key={`gap-${gap.index}`}
              onMouseEnter={() => setHoveredGapIndex(gap.index)}
              onMouseLeave={() => setHoveredGapIndex(null)}
              onMouseDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                setClipMenu(null);
                setGapMenu({
                  gapIndex: gap.index,
                  prevClipId: gap.prevClipId,
                  nextClipId: gap.nextClipId,
                  gapStart: gap.gapStart,
                  gapEnd: gap.gapEnd,
                  leftPercent: Math.min(Math.max(centerPct, 4), 86),
                });
              }}
              style={{
                position: 'absolute',
                left: `calc(${centerPct}% - 12px)`,
                width: '24px',
                top: 0,
                bottom: 0,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                zIndex: 4,
                cursor: 'pointer',
              }}
            >
              {(isHovered || gapMenu?.gapIndex === gap.index) && (
                <div
                  title="Adicionar faixa ou mesclar faixas"
                  style={{
                    width: '22px',
                    height: '22px',
                    borderRadius: '50%',
                    background: '#2563eb',
                    color: '#fff',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    boxShadow: '0 2px 8px rgba(0,0,0,0.65)',
                  }}
                >
                  <Plus size={14} />
                </div>
              )}
            </div>
          );
        })}

        {clipMenu && (
          <div
            onMouseDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
            style={{
              position: 'absolute',
              left: `${clipMenu.leftPercent}%`,
              top: '-42px',
              background: '#27272a',
              border: '1px solid #3f3f46',
              borderRadius: '8px',
              padding: '4px',
              zIndex: 10,
              boxShadow: '0 6px 18px rgba(0,0,0,0.55)',
              display: 'flex',
              gap: '5px',
            }}
          >
            <button
              onClick={() => {
                onSplitClipAt?.(track.id, clipMenu.clipId, clipMenu.sec);
                setClipMenu(null);
              }}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '5px',
                background: '#38bdf8',
                color: '#09090b',
                border: 'none',
                borderRadius: '6px',
                padding: '5px 9px',
                fontSize: '12px',
                fontWeight: '600',
                cursor: 'pointer',
                whiteSpace: 'nowrap',
              }}
            >
              <Scissors size={13} /> Cortar ({clipMenu.sec.toFixed(1)}s)
            </button>

            <button
              onClick={() => {
                onCopyClipAt?.(track.id, clipMenu.clipId);
                setClipMenu(null);
              }}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '5px',
                background: '#18181b',
                color: '#fff',
                border: '1px solid #52525b',
                borderRadius: '6px',
                padding: '5px 9px',
                fontSize: '12px',
                fontWeight: '500',
                cursor: 'pointer',
                whiteSpace: 'nowrap',
              }}
            >
              <Copy size={13} /> Copiar
            </button>

            <button
              onClick={() => {
                onPasteAt?.(track.id, clipMenu.sec);
                setClipMenu(null);
              }}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '5px',
                background: '#18181b',
                color: '#fff',
                border: '1px solid #52525b',
                borderRadius: '6px',
                padding: '5px 9px',
                fontSize: '12px',
                fontWeight: '500',
                cursor: 'pointer',
                whiteSpace: 'nowrap',
              }}
            >
              <ClipboardPaste size={13} /> Colar aqui
            </button>
          </div>
        )}

        {gapMenu && (
          <div
            onMouseDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
            style={{
              position: 'absolute',
              left: `${gapMenu.leftPercent}%`,
              top: '-42px',
              background: '#27272a',
              border: '1px solid #3f3f46',
              borderRadius: '8px',
              padding: '4px',
              zIndex: 10,
              boxShadow: '0 6px 18px rgba(0,0,0,0.55)',
              display: 'flex',
              gap: '6px',
            }}
          >
            <button
              onClick={() => {
                onAddClipAtGap?.(track.id, gapMenu.gapStart, gapMenu.gapEnd);
                setGapMenu(null);
              }}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '5px',
                background: '#2563eb',
                color: '#fff',
                border: 'none',
                borderRadius: '6px',
                padding: '5px 10px',
                fontSize: '12px',
                fontWeight: '500',
                cursor: 'pointer',
                whiteSpace: 'nowrap',
              }}
            >
              <FileAudio size={13} /> Adicionar faixa
            </button>
            <button
              onClick={() => {
                onMergeAdjacentClips?.(track.id, gapMenu.prevClipId, gapMenu.nextClipId);
                setGapMenu(null);
              }}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '5px',
                background: '#18181b',
                color: '#fff',
                border: '1px solid #52525b',
                borderRadius: '6px',
                padding: '5px 10px',
                fontSize: '12px',
                fontWeight: '500',
                cursor: 'pointer',
                whiteSpace: 'nowrap',
              }}
            >
              <Merge size={13} /> Mesclar faixas
            </button>
          </div>
        )}

        {hasSelectionOnThisTrack && (
          <div
            style={{
              position: 'absolute',
              left: `${selLeftPercent}%`,
              width: `${selWidthPercent}%`,
              top: 0,
              bottom: 0,
              backgroundColor: 'rgba(255, 255, 255, 0.22)',
              borderLeft: '2px solid #ffffff',
              borderRight: '2px solid #ffffff',
              pointerEvents: 'none',
              zIndex: 3,
            }}
          />
        )}

        <div
          style={{
            position: 'absolute',
            left: `${playheadPercent}%`,
            top: 0,
            bottom: 0,
            width: '2px',
            backgroundColor: '#f43f5e',
            pointerEvents: 'none',
            zIndex: 5,
          }}
        />
      </div>
    </div>
  );
}