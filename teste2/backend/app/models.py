from sqlalchemy import Column, Integer, String, Float, ForeignKey, DateTime, Text
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
from .database import Base


class Repertorio(Base):
    __tablename__ = "repertorios"

    id = Column(Integer, primary_key=True, index=True)
    nome = Column(String(255), nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    projects = relationship("Project", back_populates="repertorio", cascade="all, delete-orphan")


class Project(Base):
    __tablename__ = "projects"

    id = Column(Integer, primary_key=True, index=True)
    repertorio_id = Column(Integer, ForeignKey("repertorios.id", ondelete="CASCADE"), nullable=True)
    title = Column(String(255), nullable=False)
    bpm = Column(Integer, default=120)
    time_signature = Column(String(10), default="4/4")
    musical_key = Column(String(10), default="C")
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    repertorio = relationship("Repertorio", back_populates="projects")
    tracks = relationship("Track", back_populates="project", cascade="all, delete-orphan")


class Track(Base):
    __tablename__ = "tracks"

    id = Column(Integer, primary_key=True, index=True)
    project_id = Column(Integer, ForeignKey("projects.id", ondelete="CASCADE"))
    name = Column(String(100), nullable=False)
    file_url = Column(Text, nullable=False)
    color = Column(String(20), default="#00d2ff")
    volume = Column(Float, default=1.0)
    pan = Column(Float, default=0.0)

    project = relationship("Project", back_populates="tracks")