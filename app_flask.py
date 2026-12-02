"""
Cloud Resource Management System (CRMS) - Flask Backend
Run locally:   python app_flask.py
Run on Render: gunicorn app_flask:app --bind 0.0.0.0:$PORT
"""

import base64
import os
from flask import Flask, Response, jsonify, request, send_from_directory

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

app = Flask(__name__, static_folder=STATIC_DIR, static_url_path="")

with app.app_context():
    try:
        init_db()
    except Exception as exc:
        print(f"Warning: init_db deferred ({exc})")


@app.route("/")
def serve_index():
    return send_from_directory(STATIC_DIR, "index.html")


@app.route("/api/health", methods=["GET"])
def health_check():
    return jsonify({"status": "ok", "framework": "flask"})


@app.route("/api/state", methods=["GET"])
def api_get_state():
    try:
        init_db()
        data = load_state()
        resp = jsonify(data)
        resp.headers["Cache-Control"] = "no-store"
        return resp
    except Exception as exc:
        return jsonify({"error": str(exc)}), 500


@app.route("/api/state", methods=["POST"])
def api_save_state():
    try:
        payload = request.get_json(force=True)
        if not isinstance(payload, dict):
            return jsonify({"error": "Payload must be a JSON object."}), 400
        init_db()
        save_state(payload)
        return jsonify({"status": "ok"})
    except Exception as exc:
        return jsonify({"error": str(exc)}), 400


@app.route("/api/files", methods=["GET"])
def api_list_files():
    try:
        storage_id = request.args.get("storage_id")
        return jsonify({"files": list_files(storage_id)})
    except Exception as exc:
        return jsonify({"error": str(exc)}), 500


@app.route("/api/files", methods=["POST"])
def api_upload_file():
    try:
        body = request.get_json(force=True)
        storage_id = body.get("storage_id", "")
        owner_id = body.get("owner_id", "")
        filename = body.get("filename", "file.bin")
        content_type = body.get("content_type", "application/octet-stream")
        data_b64 = body.get("data_base64", "")
        if "," in data_b64:
            data_b64 = data_b64.split(",", 1)[1]
        raw_bytes = base64.b64decode(data_b64)
        file_id = save_cloud_file(storage_id, owner_id, filename, content_type, raw_bytes)
        return jsonify({"status": "ok", "id": file_id})
    except Exception as exc:
        return jsonify({"error": str(exc)}), 400


@app.route("/api/files/<int:file_id>", methods=["GET"])
def api_download_file(file_id):
    record = get_cloud_file(file_id)
    if not record:
        return jsonify({"error": "File not found"}), 404
    return Response(
        record["data"],
        mimetype=record["content_type"],
        headers={"Content-Disposition": f'inline; filename="{record["filename"]}"'},
    )


@app.route("/api/files/<int:file_id>", methods=["DELETE"])
def api_delete_file(file_id):
    try:
        delete_cloud_file(file_id)
        return jsonify({"status": "ok"})
    except Exception as exc:
        return jsonify({"error": str(exc)}), 500


if __name__ == "__main__":
    init_db()
    port = int(os.environ.get("PORT", 8000))
    app.run(host="0.0.0.0", port=port, debug=True)
