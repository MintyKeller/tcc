import os
import shutil
import uuid
from fastapi import FastAPI, UploadFile, File, Form, Depends, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from sqlalchemy.orm import Session

from .database import engine, Base, get_db
from .models import Repertorio, Project, Track

# Cria as tabelas no Postgres se ainda não existirem
Base.metadata.create_all(bind=engine)

os.makedirs("uploads", exist_ok=True)

app = FastAPI(title="Multitrack Studio API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.mount("/uploads", StaticFiles(directory="uploads"), name="uploads")


# --- ROTAS DE REPERTÓRIO ---

@app.get("/repertorios/")
def list_repertorios(db: Session = Depends(get_db)):
    repertorios = db.query(Repertorio).order_by(Repertorio.created_at.desc()).all()
    return [
        {
            "id": r.id,
            "nome": r.nome,
            "created_at": r.created_at,
            "total_musicas": len(r.projects),
        }
        for r in repertorios
    ]


@app.post("/repertorios/")
def create_repertorio(
    nome: str = Form(...),
    db: Session = Depends(get_db)
):
    cleaned = nome.strip()
    if not cleaned:
        raise HTTPException(status_code=400, detail="O nome do repertório não pode ser vazio")

    rep = Repertorio(nome=cleaned)
    db.add(rep)
    db.commit()
    db.refresh(rep)
    return {
        "id": rep.id,
        "nome": rep.nome,
        "created_at": rep.created_at,
        "total_musicas": 0,
    }


@app.delete("/repertorios/{repertorio_id}")
def delete_repertorio(repertorio_id: int, db: Session = Depends(get_db)):
    rep = db.query(Repertorio).filter(Repertorio.id == repertorio_id).first()
    if not rep:
        raise HTTPException(status_code=404, detail="Repertório não encontrado")

    for project in list(rep.projects):
        for track in list(project.tracks):
            if track.file_url:
                filename = track.file_url.split("/uploads/")[-1]
                file_path = os.path.join("uploads", filename)
                if os.path.exists(file_path):
                    os.remove(file_path)

    db.delete(rep)
    db.commit()
    return {"ok": True}


@app.get("/repertorios/{repertorio_id}/projects/")
def list_repertorio_projects(repertorio_id: int, db: Session = Depends(get_db)):
    rep = db.query(Repertorio).filter(Repertorio.id == repertorio_id).first()
    if not rep:
        raise HTTPException(status_code=404, detail="Repertório não encontrado")
    return {
        "id": rep.id,
        "nome": rep.nome,
        "projects": db.query(Project)
        .filter(Project.repertorio_id == repertorio_id)
        .order_by(Project.created_at.desc())
        .all(),
    }


# --- ROTAS DE PROJETOS (MÚSICAS) ---

@app.get("/projects/")
def list_projects(db: Session = Depends(get_db)):
    return db.query(Project).order_by(Project.created_at.desc()).all()


@app.post("/projects/")
def create_project(
    title: str = Form(...),
    bpm: int = Form(120),
    time_signature: str = Form("4/4"),
    musical_key: str = Form("C"),
    repertorio_id: int | None = Form(None),
    db: Session = Depends(get_db)
):
    project = Project(
        title=title,
        bpm=bpm,
        time_signature=time_signature,
        musical_key=musical_key,
        repertorio_id=repertorio_id
    )
    db.add(project)
    db.commit()
    db.refresh(project)
    return project


@app.get("/projects/{project_id}")
def get_project(project_id: int, db: Session = Depends(get_db)):
    project = db.query(Project).filter(Project.id == project_id).first()
    if not project:
        raise HTTPException(status_code=404, detail="Projeto não encontrado")
    return {
        "id": project.id,
        "title": project.title,
        "bpm": project.bpm,
        "time_signature": project.time_signature,
        "musical_key": project.musical_key,
        "repertorio_id": project.repertorio_id,
        "tracks": project.tracks
    }


@app.patch("/projects/{project_id}")
def update_project(
    project_id: int,
    bpm: int | None = Form(None),
    musical_key: str | None = Form(None),
    db: Session = Depends(get_db)
):
    project = db.query(Project).filter(Project.id == project_id).first()
    if not project:
        raise HTTPException(status_code=404, detail="Projeto não encontrado")
    if bpm is not None:
        project.bpm = bpm
    if musical_key is not None:
        project.musical_key = musical_key
    db.commit()
    db.refresh(project)
    return project


@app.delete("/projects/{project_id}")
def delete_project(project_id: int, db: Session = Depends(get_db)):
    project = db.query(Project).filter(Project.id == project_id).first()
    if not project:
        raise HTTPException(status_code=404, detail="Projeto não encontrado")

    for track in list(project.tracks):
        if track.file_url:
            filename = track.file_url.split("/uploads/")[-1]
            file_path = os.path.join("uploads", filename)
            if os.path.exists(file_path):
                os.remove(file_path)
        db.delete(track)

    db.delete(project)
    db.commit()
    return {"ok": True}


# --- ROTAS DE FAIXAS DE ÁUDIO ---

@app.post("/projects/{project_id}/tracks/")
def upload_track(
    project_id: int,
    name: str = Form(...),
    color: str = Form("#38bdf8"),
    file: UploadFile = File(...),
    db: Session = Depends(get_db)
):
    project = db.query(Project).filter(Project.id == project_id).first()
    if not project:
        raise HTTPException(status_code=404, detail="Projeto não encontrado")

    ext = os.path.splitext(file.filename)[1]
    unique_filename = f"{project_id}_{uuid.uuid4().hex[:8]}{ext}"
    file_path = os.path.join("uploads", unique_filename)

    with open(file_path, "wb") as buffer:
        shutil.copyfileobj(file.file, buffer)

    track = Track(
        project_id=project_id,
        name=name,
        file_url=f"http://localhost:8000/uploads/{unique_filename}",
        color=color
    )
    db.add(track)
    db.commit()
    db.refresh(track)
    return track


@app.delete("/tracks/{track_id}")
def delete_track(track_id: int, db: Session = Depends(get_db)):
    track = db.query(Track).filter(Track.id == track_id).first()
    if not track:
        raise HTTPException(status_code=404, detail="Faixa não encontrada")
    db.delete(track)
    db.commit()
    return {"ok": True}


@app.patch("/tracks/{track_id}")
def rename_track(
    track_id: int,
    name: str = Form(...),
    db: Session = Depends(get_db)
):
    track = db.query(Track).filter(Track.id == track_id).first()
    if not track:
        raise HTTPException(status_code=404, detail="Faixa não encontrada")

    cleaned_name = name.strip()
    if not cleaned_name:
        raise HTTPException(status_code=400, detail="O nome da faixa não pode ser vazio")

    track.name = cleaned_name
    db.commit()
    db.refresh(track)
    return track