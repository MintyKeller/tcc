import React from 'react';
import { X, HelpCircle } from 'lucide-react';

export default function ShortcutsHelpModal({ isOpen, onClose }) {
  if (!isOpen) return null;

  return (
    <div
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(0, 0, 0, 0.72)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 50,
        padding: '16px',
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: '460px',
          backgroundColor: '#18181b',
          border: '1px solid #27272a',
          borderRadius: '12px',
          padding: '20px',
          color: '#fff',
          boxShadow: '0 16px 40px rgba(0, 0, 0, 0.6)',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <HelpCircle size={18} color="#38bdf8" />
            <h3 style={{ margin: 0, fontSize: '16px' }}>Comandos e atalhos do estúdio</h3>
          </div>
          <button
            onClick={onClose}
            style={{ background: 'transparent', border: 'none', color: '#a1a1aa', cursor: 'pointer', padding: '4px' }}
            title="Fechar"
          >
            <X size={18} />
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', fontSize: '13px', color: '#d4d4d8' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px' }}>
            <strong>Ctrl + Z</strong>
            <span style={{ color: '#a1a1aa', textAlign: 'right' }}>Desfazer última edição nos blocos</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px' }}>
            <strong>Ctrl + Shift + Z</strong>
            <span style={{ color: '#a1a1aa', textAlign: 'right' }}>Refazer edição desfeita</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px' }}>
            <strong>Ctrl + C</strong>
            <span style={{ color: '#a1a1aa', textAlign: 'right' }}>Copiar trecho selecionado</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px' }}>
            <strong>Ctrl + V</strong>
            <span style={{ color: '#a1a1aa', textAlign: 'right' }}>Colar trecho como novo bloco na agulha</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px' }}>
            <strong>Ctrl + X</strong>
            <span style={{ color: '#a1a1aa', textAlign: 'right' }}>Cortar/excluir trecho deixando espaço vazio</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px' }}>
            <strong>Alt + Arrastar</strong>
            <span style={{ color: '#a1a1aa', textAlign: 'right' }}>Mover o bloco de áudio para os lados</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px' }}>
            <strong>Arrastar sem Alt</strong>
            <span style={{ color: '#a1a1aa', textAlign: 'right' }}>Marcar faixa translúcida de seleção</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px' }}>
            <strong>Botão direito no bloco</strong>
            <span style={{ color: '#a1a1aa', textAlign: 'right' }}>Cortar aqui, copiar ou colar</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px' }}>
            <strong>Espaço</strong>
            <span style={{ color: '#a1a1aa', textAlign: 'right' }}>Play / Pause da mixagem</span>
          </div>
        </div>
      </div>
    </div>
  );
}