from __future__ import annotations

from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy import text

from app.config import get_settings
from app.db import SessionLocal, init_db


@asynccontextmanager
async def lifespan(_app: FastAPI):
    cfg = get_settings()
    if cfg.cookie_secure and len(cfg.secret_key.strip()) < 32:
        raise RuntimeError(
            "Production safety error: SECRET_KEY must be set to at least 32 random characters when COOKIE_SECURE=true."
        )
    init_db()
    # Seed starter SSC CGL curriculum idempotently once seed module exists
    try:
        from app.seed import seed_system_data

        with SessionLocal() as db:
            seed_system_data(db)
    except ImportError:
        pass
    yield


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(title=settings.app_name, lifespan=lifespan)

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["Content-Type", "Authorization", settings.csrf_header_name],
    )

    @app.middleware("http")
    async def security_headers(request: Request, call_next):
        response = await call_next(request)
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("X-Frame-Options", "DENY")
        response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
        response.headers.setdefault("Cross-Origin-Opener-Policy", "same-origin")
        response.headers.setdefault("Permissions-Policy", "geolocation=(), microphone=(), camera=(self)")
        response.headers.setdefault(
            "Content-Security-Policy",
            "default-src 'self'; "
            "script-src 'self'; "
            "style-src 'self' 'unsafe-inline'; "
            "img-src 'self' data: blob: https:; "
            "font-src 'self' data:; "
            "connect-src 'self' https:; "
            "frame-ancestors 'none'; "
            "base-uri 'self'; "
            "form-action 'self'; "
            "object-src 'none'",
        )
        is_https = (
            settings.cookie_secure
            or request.url.scheme == "https"
            or (
                (request.client.host if request.client else "") in settings.trusted_proxy_list
                and request.headers.get("x-forwarded-proto", "").lower() == "https"
            )
        )
        if is_https:
            response.headers.setdefault(
                "Strict-Transport-Security", "max-age=31536000; includeSubDomains"
            )
        return response

    @app.get("/api/health")
    def health():
        try:
            with SessionLocal() as db:
                db.execute(text("SELECT 1"))
            return {"status": "ok", "database": "ok"}
        except Exception:
            return JSONResponse(status_code=503, content={"status": "error", "database": "unavailable"})

    # Register domain routers dynamically as modules are added
    for mod_name in ("auth", "profile", "routines", "learn", "quizzes", "dashboard", "analytics", "intelligence"):
        try:
            module = __import__(f"app.routers.{mod_name}", fromlist=["router"])
            app.include_router(module.router)
        except ImportError:
            pass

    # Serve built Vite SPA same-origin in production when frontend/dist exists
    dist_dir = Path(settings.frontend_dist_dir)
    if dist_dir.exists() and (dist_dir / "index.html").exists():
        assets_dir = dist_dir / "assets"
        if assets_dir.exists():
            app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")
        icons_dir = dist_dir / "icons"
        if icons_dir.exists():
            app.mount("/icons", StaticFiles(directory=str(icons_dir)), name="icons")

        no_cache_names = {
            "sw.js",
            "index.html",
            "manifest.webmanifest",
            "privacy-policy.html",
            "account-deletion.html",
        }

        @app.get("/{full_path:path}")
        def serve_spa(full_path: str):
            if full_path.startswith("api/"):
                raise HTTPException(status_code=404, detail="API endpoint not found.")
            candidate = (dist_dir / full_path).resolve()
            if full_path and candidate.is_file() and dist_dir.resolve() in candidate.parents:
                resp = FileResponse(str(candidate))
                if candidate.name in no_cache_names:
                    resp.headers["Cache-Control"] = "no-cache"
                return resp
            resp = FileResponse(str(dist_dir / "index.html"))
            resp.headers["Cache-Control"] = "no-cache"
            return resp

    return app


app = create_app()
