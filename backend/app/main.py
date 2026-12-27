import logging
import threading
from contextlib import asynccontextmanager

from fastapi import FastAPI
from sqlalchemy.orm import sessionmaker

from .config import Settings
from .db import add_missing_columns, make_engine
from .models import Base
from .routers import auth, categories, documents, master, uploads, users
from .storage import LocalAdapter
from .worker import run_forever

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")


@asynccontextmanager
async def lifespan(app: FastAPI):
    stop = threading.Event()
    thread = None
    if app.state.settings.embedded_worker:
        thread = threading.Thread(
            target=run_forever,
            args=(app.state.SessionLocal, app.state.storage, app.state.settings, stop),
            daemon=True,
        )
        thread.start()
    yield
    stop.set()
    if thread:
        thread.join(timeout=10)


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or Settings()
    engine = make_engine(settings.database_url)
    Base.metadata.create_all(engine)
    add_missing_columns(engine)

    app = FastAPI(title="DMS API", version="0.2.0", lifespan=lifespan)
    app.state.settings = settings
    app.state.engine = engine
    app.state.SessionLocal = sessionmaker(bind=engine, expire_on_commit=False)
    app.state.storage = LocalAdapter(settings.storage_root)

    for module in (auth, users, categories, master, uploads, documents):
        app.include_router(module.router)

    @app.get("/api/health")
    def health() -> dict:
        return {"status": "ok"}

    return app
