import React, { useState, useEffect } from 'react';
import { Play, Plus, Music, HelpCircle, Trash2, Folder, FolderOpen, ArrowLeft } from 'lucide-react';
import {
  getRepertorios,
  createRepertorio,
  deleteRepertorio,
  getRepertorioProjects,
  createProject,
  deleteProject,
} from '../../services/api';
import ShortcutsHelpModal from '../components/ShortcutsHelpModal';

export default function ProjectList({ onSelectProject }) {
  const [repertorios, setRepertorios] = useState([]);
  const [newRepNome, setNewRepNome] = useState('');
  const [selectedRepertorio, setSelectedRepertorio] = useState(null);

  const [projects, setProjects] = useState([]);
  const [newTitle, setNewTitle] = useState('');
  const [newBpm, setNewBpm] = useState(120);
  const [newKey, setNewKey] = useState('C');
  const [helpOpen, setHelpOpen] = useState(false);

  const loadRepertorios = async () => {
    try {
      const data = await getRepertorios();
      setRepertorios(data);
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    loadRepertorios();
  }, []);

  const handleOpenRepertorio = async (rep) => {
    try {
      const data = await getRepertorioProjects(rep.id);
      setSelectedRepertorio({ id: data.id, nome: data.nome });
      setProjects(data.projects || []);
    } catch (err) {
      console.error(err);
    }
  };

  const handleCreateRepertorio = async (e) => {
    e.preventDefault();
    if (!newRepNome.trim()) return;

    try {
      const created = await createRepertorio(newRepNome.trim());
      setNewRepNome('');
      setRepertorios((prev) => [created, ...prev]);
    } catch (err) {
      console.error(err);
    }
  };

  const handleDeleteRepertorio = async (repId, repNome) => {
    if (!window.confirm(`Excluir o repertório "${repNome}" e todas as músicas dentro dele?`)) {
      return;
    }

    try {
      await deleteRepertorio(repId);
      setRepertorios((prev) => prev.filter((r) => r.id !== repId));
    } catch (err) {
      console.error(err);
      alert('Não foi possível excluir o repertório.');
    }
  };

  const handleCreateProject = async (e) => {
    e.preventDefault();
    if (!newTitle.trim() || !selectedRepertorio) return;

    try {
      const created = await createProject({
        title: newTitle.trim(),
        bpm: newBpm,
        musicalKey: newKey,
        repertorioId: selectedRepertorio.id,
      });
      setNewTitle('');
      setProjects((prev) => [created, ...prev]);
      setRepertorios((prev) =>
        prev.map((r) =>
          r.id === selectedRepertorio.id ? { ...r, total_musicas: (r.total_musicas || 0) + 1 } : r
        )
      );
      onSelectProject(created.id);
    } catch (err) {
      console.error(err);
    }
  };

  const handleDeleteProject = async (projectId, projectTitle) => {
    if (!window.confirm(`Tem certeza que deseja excluir a música "${projectTitle}"?`)) {
      return;
    }

    try {
      await deleteProject(projectId);
      setProjects((prev) => prev.filter((p) => p.id !== projectId));
      setRepertorios((prev) =>
        prev.map((r) =>
          r.id === selectedRepertorio.id
            ? { ...r, total_musicas: Math.max(0, (r.total_musicas || 1) - 1) }
            : r
        )
      );
    } catch (err) {
      console.error(err);
      alert('Não foi possível excluir a música.');
    }
  };

  return (
    <div style={{ backgroundColor: '#121214', color: '#fff', minHeight: '100vh', padding: '28px', fontFamily: 'sans-serif' }}>
      <div style={{ maxWidth: '960px', margin: '0 auto' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', marginBottom: '24px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            {selectedRepertorio && (
              <button
                type="button"
                onClick={() => {
                  setSelectedRepertorio(null);
                  setProjects([]);
                }}
                title="Voltar para Repertórios"
                style={{
                  background: '#27272a',
                  color: '#fff',
                  border: 'none',
                  padding: '8px',
                  borderRadius: '8px',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                }}
              >
                <ArrowLeft size={16} />
              </button>
            )}
            <Music size={24} color="#38bdf8" />
            <h1 style={{ margin: 0, fontSize: '22px' }}>
              {selectedRepertorio ? `Repertório: ${selectedRepertorio.nome}` : 'Play — Repertórios'}
            </h1>
          </div>

          <button
            type="button"
            onClick={() => setHelpOpen(true)}
            title="Ver comandos e atalhos"
            style={{
              width: '34px',
              height: '34px',
              borderRadius: '8px',
              background: '#27272a',
              color: '#fff',
              border: '1px solid #3f3f46',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
            }}
          >
            <HelpCircle size={16} />
          </button>
        </div>

        {!selectedRepertorio ? (
          <>
            <form
              onSubmit={handleCreateRepertorio}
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
                placeholder="Nome do repertório (ex: Show Acústico, Ensaio Sábado)..."
                value={newRepNome}
                onChange={(e) => setNewRepNome(e.target.value)}
                style={{
                  flex: 1,
                  minWidth: '220px',
                  padding: '8px 12px',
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
                <Plus size={16} /> Criar Repertório
              </button>
            </form>

            <div style={{ background: '#18181b', borderRadius: '10px', overflow: 'hidden', border: '1px solid #27272a' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '14px' }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid #27272a', color: '#a1a1aa', textAlign: 'left' }}>
                    <th style={{ padding: '12px 16px' }}>REPERTÓRIO</th>
                    <th style={{ padding: '12px 16px' }}>MÚSICAS</th>
                    <th style={{ padding: '12px 16px' }}>AÇÃO</th>
                  </tr>
                </thead>
                <tbody>
                  {repertorios.map((rep) => (
                    <tr key={rep.id} style={{ borderBottom: '1px solid #27272a' }}>
                      <td style={{ padding: '12px 16px', fontWeight: '500' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <Folder size={16} color="#38bdf8" />
                          {rep.nome}
                        </div>
                      </td>
                      <td style={{ padding: '12px 16px', color: '#a1a1aa' }}>
                        {rep.total_musicas ?? 0} {rep.total_musicas === 1 ? 'música' : 'músicas'}
                      </td>
                      <td style={{ padding: '12px 16px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <button
                            onClick={() => handleOpenRepertorio(rep)}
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
                            <FolderOpen size={14} /> Abrir Repertório
                          </button>

                          <button
                            type="button"
                            onClick={() => handleDeleteRepertorio(rep.id, rep.nome)}
                            title="Excluir repertório"
                            style={{
                              background: '#27272a',
                              color: '#ef4444',
                              border: 'none',
                              padding: '6px 10px',
                              borderRadius: '6px',
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {repertorios.length === 0 && (
                    <tr>
                      <td colSpan="3" style={{ padding: '24px', textAlign: 'center', color: '#71717a' }}>
                        Nenhum repertório criado ainda. Crie o primeiro acima!
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </>
        ) : (
          <>
            <form
              onSubmit={handleCreateProject}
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
                placeholder="Nome da música..."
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
                <Plus size={16} /> Adicionar Música
              </button>
            </form>

            <div style={{ background: '#18181b', borderRadius: '10px', overflow: 'hidden', border: '1px solid #27272a' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '14px' }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid #27272a', color: '#a1a1aa', textAlign: 'left' }}>
                    <th style={{ padding: '12px 16px' }}>MÚSICA</th>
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
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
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

                          <button
                            type="button"
                            onClick={() => handleDeleteProject(proj.id, proj.title)}
                            title="Excluir música"
                            style={{
                              background: '#27272a',
                              color: '#ef4444',
                              border: 'none',
                              padding: '6px 10px',
                              borderRadius: '6px',
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {projects.length === 0 && (
                    <tr>
                      <td colSpan="4" style={{ padding: '24px', textAlign: 'center', color: '#71717a' }}>
                        Nenhuma música neste repertório ainda. Adicione a primeira acima!
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      <ShortcutsHelpModal isOpen={helpOpen} onClose={() => setHelpOpen(false)} />
    </div>
  );
}