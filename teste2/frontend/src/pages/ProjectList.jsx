import React, { useState, useEffect } from 'react';
import { Play, Plus, Music } from 'lucide-react';
import { getProjects, createProject } from '../../services/api';

export default function ProjectList({ onSelectProject }) {
  const [projects, setProjects] = useState([]);
  const [newTitle, setNewTitle] = useState('');
  const [newBpm, setNewBpm] = useState(120);
  const [newKey, setNewKey] = useState('C');

  const loadProjects = async () => {
    try {
      const data = await getProjects();
      setProjects(data);
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    loadProjects();
  }, []);

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!newTitle.trim()) return;

    try {
      const created = await createProject({
        title: newTitle.trim(),
        bpm: newBpm,
        musicalKey: newKey,
      });
      setNewTitle('');
      setProjects((prev) => [created, ...prev]);
      onSelectProject(created.id);
    } catch (err) {
      console.error(err);
    }
  };

  return (
    <div style={{ backgroundColor: '#121214', color: '#fff', minHeight: '100vh', padding: '28px', fontFamily: 'sans-serif' }}>
      <div style={{ maxWidth: '960px', margin: '0 auto' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '24px' }}>
          <Music size={24} color="#38bdf8" />
          <h1 style={{ margin: 0, fontSize: '22px' }}>Play — Projetos de Áudio</h1>
        </div>

        <form
          onSubmit={handleCreate}
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: '10px',
            background: '#18181b',
            padding: '14px',
            borderRadius: '10px',
            marginBottom: '24px',
          }}
        >
          <input
            type="text"
            placeholder="Nome da música / projeto..."
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            style={{
              flex: 1,
              minWidth: '200px',
              padding: '8px 12px',
              borderRadius: '6px',
              border: '1px solid #27272a',
              background: '#09090b',
              color: '#fff',
            }}
          />
          <input
            type="number"
            min="40"
            max="260"
            value={newBpm}
            onChange={(e) => setNewBpm(Number(e.target.value))}
            title="BPM"
            style={{
              width: '80px',
              padding: '8px 10px',
              borderRadius: '6px',
              border: '1px solid #27272a',
              background: '#09090b',
              color: '#fff',
            }}
          />
          <input
            type="text"
            value={newKey}
            onChange={(e) => setNewKey(e.target.value)}
            placeholder="Tom (ex: G, Bm)"
            style={{
              width: '90px',
              padding: '8px 10px',
              borderRadius: '6px',
              border: '1px solid #27272a',
              background: '#09090b',
              color: '#fff',
            }}
          />
          <button
            type="submit"
            style={{
              background: '#2563eb',
              color: '#fff',
              border: 'none',
              padding: '8px 16px',
              borderRadius: '6px',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              fontWeight: '600',
            }}
          >
            <Plus size={16} /> Criar Projeto
          </button>
        </form>

        <div style={{ background: '#18181b', borderRadius: '10px', overflow: 'hidden', border: '1px solid #27272a' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '14px' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid #27272a', color: '#a1a1aa', textAlign: 'left' }}>
                <th style={{ padding: '12px 16px' }}>TÍTULO</th>
                <th style={{ padding: '12px 16px' }}>BPM</th>
                <th style={{ padding: '12px 16px' }}>TOM</th>
                <th style={{ padding: '12px 16px' }}>AÇÃO</th>
              </tr>
            </thead>
            <tbody>
              {projects.map((proj) => (
                <tr key={proj.id} style={{ borderBottom: '1px solid #27272a' }}>
                  <td style={{ padding: '12px 16px', fontWeight: '500' }}>{proj.title}</td>
                  <td style={{ padding: '12px 16px' }}>{proj.bpm}</td>
                  <td style={{ padding: '12px 16px' }}>{proj.musical_key}</td>
                  <td style={{ padding: '12px 16px' }}>
                    <button
                      onClick={() => onSelectProject(proj.id)}
                      style={{
                        background: '#27272a',
                        color: '#fff',
                        border: 'none',
                        padding: '6px 12px',
                        borderRadius: '6px',
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                      }}
                    >
                      <Play size={14} /> Abrir Editor
                    </button>
                  </td>
                </tr>
              ))}
              {projects.length === 0 && (
                <tr>
                  <td colSpan="4" style={{ padding: '24px', textAlign: 'center', color: '#71717a' }}>
                    Nenhum projeto ainda. Crie o primeiro acima!
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}