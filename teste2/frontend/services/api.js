const API_URL = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000';

export async function getRepertorios() {
  const res = await fetch(`${API_URL}/repertorios/`);
  if (!res.ok) throw new Error('Erro ao listar repertórios');
  return res.json();
}

export async function createRepertorio(nome) {
  const formData = new FormData();
  formData.append('nome', nome);

  const res = await fetch(`${API_URL}/repertorios/`, {
    method: 'POST',
    body: formData,
  });
  if (!res.ok) throw new Error('Erro ao criar repertório');
  return res.json();
}

export async function deleteRepertorio(repertorioId) {
  const res = await fetch(`${API_URL}/repertorios/${repertorioId}`, {
    method: 'DELETE',
  });
  if (!res.ok) throw new Error('Erro ao excluir repertório');
  return res.json();
}

export async function getRepertorioProjects(repertorioId) {
  const res = await fetch(`${API_URL}/repertorios/${repertorioId}/projects/`);
  if (!res.ok) throw new Error('Erro ao carregar músicas do repertório');
  return res.json();
}

export async function getProjects() {
  const res = await fetch(`${API_URL}/projects/`);
  if (!res.ok) throw new Error('Erro ao listar projetos');
  return res.json();
}

export async function createProject({ title, bpm, musicalKey, repertorioId }) {
  const formData = new FormData();
  formData.append('title', title);
  formData.append('bpm', String(bpm));
  formData.append('musical_key', musicalKey);
  if (repertorioId != null) {
    formData.append('repertorio_id', String(repertorioId));
  }

  const res = await fetch(`${API_URL}/projects/`, {
    method: 'POST',
    body: formData,
  });
  if (!res.ok) throw new Error('Erro ao criar projeto');
  return res.json();
}

export async function deleteProject(projectId) {
  const res = await fetch(`${API_URL}/projects/${projectId}`, {
    method: 'DELETE',
  });
  if (!res.ok) throw new Error('Erro ao excluir projeto');
  return res.json();
}

export async function getProjectById(projectId) {
  const res = await fetch(`${API_URL}/projects/${projectId}`);
  if (!res.ok) throw new Error('Erro ao carregar projeto');
  return res.json();
}

export async function updateProjectBpm(projectId, bpm) {
  const formData = new FormData();
  formData.append('bpm', String(bpm));

  const res = await fetch(`${API_URL}/projects/${projectId}`, {
    method: 'PATCH',
    body: formData,
  });
  if (!res.ok) throw new Error('Erro ao atualizar BPM');
  return res.json();
}

export async function uploadTrack(projectId, { name, color, file }) {
  const formData = new FormData();
  formData.append('name', name);
  formData.append('color', color);
  formData.append('file', file);

  const res = await fetch(`${API_URL}/projects/${projectId}/tracks/`, {
    method: 'POST',
    body: formData,
  });
  if (!res.ok) throw new Error('Erro ao enviar faixa');
  return res.json();
}

export async function deleteTrack(trackId) {
  const res = await fetch(`${API_URL}/tracks/${trackId}`, {
    method: 'DELETE',
  });
  if (!res.ok) throw new Error('Erro ao remover faixa');
  return res.json();
}

export async function renameTrack(trackId, name) {
  const formData = new FormData();
  formData.append('name', name);

  const res = await fetch(`${API_URL}/tracks/${trackId}`, {
    method: 'PATCH',
    body: formData,
  });
  if (!res.ok) throw new Error('Erro ao renomear faixa');
  return res.json();
}