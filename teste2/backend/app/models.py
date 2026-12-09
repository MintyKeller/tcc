from sqlalchemy import Column, Integer, String, Float, ForeignKey, DateTime
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
from .database import Base

class Project(Base):
    __tablename__ = "projects"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String(255), nullable=False)
    bpm = Column(Integer, default=120)
    time_signature = Column(String(10), default="4/4")
    musical_key = Column(String(10), default="C")
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    tracks = relationship("Track", back_populates="project", cascade="all, delete-orphan")


class Track(Base):
    __tablename__ = "tracks"

    id = Column(Integer, primary_key=True, index=True)
    project_id = Column(Integer, ForeignKey("projects.id", ondelete="CASCADE"), nullable=False)
    name = Column(String(100), nullable=False)
    file_url = Column(String, nullable=False)
    color = Column(String(20), default="#38bdf8")
    volume = Column(Float, default=0.0)  # em dB
    pan = Column(Float, default=0.0)     # -1.0 (L) a 1.0 (R)

    project = relationship("Project", back_populates="tracks")