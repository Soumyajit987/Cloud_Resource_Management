"""
Cloud Resource Management System (CRMS) - FastAPI Backend
Run locally:   uvicorn app:app --reload --port 8000
Run on Render: uvicorn app:app --host 0.0.0.0 --port $PORT
"""

import base64
import os
from contextlib import asynccontextmanager
from typing import Any, Dict, Optional

from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import FileResponse, JSONResponse, Response
from fastapi.staticfiles import StaticFiles

from db import (
    delete_cloud_file,
    get_cloud_file,
    init_db,
    list_files,
    load_state,
    save_cloud_file,
    save_state,
)

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
STATIC_DIR = os.path.join(BASE_DIR, "static")


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    yield


app = FastAPI(title="Cloud Resource Management System (CRMS)", lifespan=lifespan)

app.mount("/css", StaticFiles(directory=os.path.join(STATIC_DIR, "css")), name="css")
app.mount("/js", StaticFiles(directory=os.path.join(STATIC_DIR, "js")), name="js")


@app.get("/")
async def serve_index():
    return FileResponse(os.path.join(STATIC_DIR, "index.html"))


@app.get("/api/health")
async def health_check():
    return {"status": "ok", "framework": "fastapi"}


@app.get("/api/state")
async def api_get_state():
    try:
        data = load_state()
        return JSONResponse(content=data, headers={"Cache-Control": "no-store"})
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc))


@app.post("/api/state")
async def api_save_state(request: Request):
    try:
        payload: Dict[str, Any] = await request.json()
        if not isinstance(payload, dict):
            raise ValueError("Payload must be a JSON object.")
        save_state(payload)
        return {"status": "ok"}
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@app.get("/api/files")
async def api_list_files(storage_id: Optional[str] = None):
    try:
        return {"files": list_files(storage_id)}
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc))


@app.post("/api/files")
async def api_upload_file(request: Request):
    try:
        body = await request.json()
        storage_id = body.get("storage_id", "")
        owner_id = body.get("owner_id", "")
        filename = body.get("filename", "file.bin")
        content_type = body.get("content_type", "application/octet-stream")
        data_b64 = body.get("data_base64", "")
        if "," in data_b64:
            data_b64 = data_b64.split(",", 1)[1]
        raw_bytes = base64.b64decode(data_b64)
        file_id = save_cloud_file(storage_id, owner_id, filename, content_type, raw_bytes)
        return {"status": "ok", "id": file_id}
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@app.get("/api/files/{file_id}")
async def api_download_file(file_id: int):
    record = get_cloud_file(file_id)
    if not record:
        raise HTTPException(status_code=404, detail="File not found")
    return Response(
        content=record["data"],
        media_type=record["content_type"],
        headers={"Content-Disposition": f'inline; filename="{record["filename"]}"'},
    )


@app.delete("/api/files/{file_id}")
async def api_delete_file(file_id: int):
    try:
        delete_cloud_file(file_id)
        return {"status": "ok"}
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc))
