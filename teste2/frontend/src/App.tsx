import React, { useState } from 'react';
import * as Tone from 'tone';
import ProjectList from './pages/ProjectList';
import StudioEditor from './pages/StudioEditor';

export default function App() {
  const [selectedProjectId, setSelectedProjectId] = useState<number | null>(null);

  if (selectedProjectId !== null) {
    return (
      <StudioEditor
        projectId={selectedProjectId}
        onBack={() => {
          Tone.Transport.stop();
          setSelectedProjectId(null);
        }}
      />
    );
  }

  return <ProjectList onSelectProject={(id: number) => setSelectedProjectId(id)} />;
}