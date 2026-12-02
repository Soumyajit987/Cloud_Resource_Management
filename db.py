"""
Shared PostgreSQL Database Helper for CRMS (used by both FastAPI and Flask).
Supports Render's DATABASE_URL environment variable as well as local PostgreSQL.
Seeds initial demo data into PostgreSQL on first run if the table is empty.
"""

import json
import os
import psycopg2

DEFAULT_INITIAL_STATE = {
    "currentUserId": None,
    "nextResourceSeq": 1005,
    "nextStorageSeq": 2004,
    "nextUserSeq": 4,
    "users": [
        {
            "id": "USR-001",
            "name": "Dr. Ananya Sharma (Admin)",
            "email": "admin@crms.edu",
            "password": "Admin@123",
            "role": "admin",
            "status": "Active",
            "quota": {"cpu": 0, "ram": 0, "storage": 0},
            "createdAt": "2026-11-01",
        },
        {
            "id": "USR-002",
            "name": "Rohan Verma",
            "email": "student@crms.edu",
            "password": "User@123",
            "role": "user",
            "status": "Active",
            "quota": {"cpu": 16, "ram": 32, "storage": 500},
            "createdAt": "2026-11-05",
        },
        {
            "id": "USR-003",
            "name": "Priya Nair",
            "email": "priya@crms.edu",
            "password": "User@123",
            "role": "user",
            "status": "Active",
            "quota": {"cpu": 12, "ram": 24, "storage": 400},
            "createdAt": "2026-11-10",
        },
    ],
    "resources": [
        {
            "id": "VM-1001",
            "name": "Web Server",
            "type": "VM",
            "cpu": 4,
            "ram": 8,
            "storage": 100,
            "os": "Ubuntu 22.04 LTS",
            "status": "Running",
            "ownerId": "USR-002",
            "cpuUsage": 62,
            "ramUsage": 48,
            "storageUsage": 71,
            "networkMbps": 35,
            "createdAt": "2026-11-12",
        },
        {
            "id": "VM-1002",
            "name": "Database Server",
            "type": "VM",
            "cpu": 8,
            "ram": 16,
            "storage": 250,
            "os": "Debian 12",
            "status": "Running",
            "ownerId": "USR-003",
            "cpuUsage": 74,
            "ramUsage": 68,
            "storageUsage": 79,
            "networkMbps": 52,
            "createdAt": "2026-11-14",
        },
        {
            "id": "VM-1003",
            "name": "Test Server",
            "type": "VM",
            "cpu": 2,
            "ram": 4,
            "storage": 50,
            "os": "CentOS Stream 9",
            "status": "Stopped",
            "ownerId": "USR-002",
            "cpuUsage": 0,
            "ramUsage": 0,
            "storageUsage": 38,
            "networkMbps": 0,
            "createdAt": "2026-11-18",
        },
        {
            "id": "CT-1004",
            "name": "Auth Microservice",
            "type": "Container",
            "cpu": 2,
            "ram": 4,
            "storage": 40,
            "os": "Alpine Linux",
            "status": "Error",
            "ownerId": "USR-003",
            "cpuUsage": 12,
            "ramUsage": 88,
            "storageUsage": 64,
            "networkMbps": 8,
            "createdAt": "2026-11-22",
        },
    ],
    "storages": [
        {
            "id": "STR-2001",
            "name": "Web-Root-SSD",
            "type": "SSD Block",
            "capacity": 150,
            "used": 105,
            "attachedResourceId": "VM-1001",
            "ownerId": "USR-002",
            "createdAt": "2026-11-12",
        },
        {
            "id": "STR-2002",
            "name": "DB-Primary-NVMe",
            "type": "NVMe High-IOPS",
            "capacity": 300,
            "used": 235,
            "attachedResourceId": "VM-1002",
            "ownerId": "USR-003",
            "createdAt": "2026-11-14",
        },
        {
            "id": "STR-2003",
            "name": "Lab-Backup-Archive",
            "type": "HDD Archive",
            "capacity": 200,
            "used": 76,
            "attachedResourceId": "",
            "ownerId": "USR-002",
            "createdAt": "2026-11-19",
        },
    ],
    "usageLogs": [
        {"date": "2026-11-24", "cpuAvg": 48, "ramAvg": 42, "storageUsed": 380, "networkMbps": 24, "activeVms": 2},
        {"date": "2026-11-25", "cpuAvg": 53, "ramAvg": 47, "storageUsed": 392, "networkMbps": 29, "activeVms": 2},
        {"date": "2026-11-26", "cpuAvg": 57, "ramAvg": 51, "storageUsed": 405, "networkMbps": 33, "activeVms": 3},
        {"date": "2026-11-27", "cpuAvg": 64, "ramAvg": 56, "storageUsed": 410, "networkMbps": 41, "activeVms": 3},
        {"date": "2026-11-28", "cpuAvg": 59, "ramAvg": 52, "storageUsed": 412, "networkMbps": 36, "activeVms": 2},
        {"date": "2026-11-29", "cpuAvg": 61, "ramAvg": 54, "storageUsed": 416, "networkMbps": 38, "activeVms": 2},
        {"date": "2026-11-30", "cpuAvg": 62, "ramAvg": 48, "storageUsed": 416, "networkMbps": 35, "activeVms": 2},
    ],
}


def get_connection():
    database_url = os.environ.get("DATABASE_URL")
    if database_url:
        if database_url.startswith("postgres://"):
            database_url = database_url.replace("postgres://", "postgresql://", 1)
        return psycopg2.connect(database_url)

    return psycopg2.connect(
        dbname=os.environ.get("CRMS_DB_NAME", "crms_db"),
        user=os.environ.get("CRMS_DB_USER", "postgres"),
        password=os.environ.get("CRMS_DB_PASSWORD", "student15"),
        host=os.environ.get("CRMS_DB_HOST", "localhost"),
        port=os.environ.get("CRMS_DB_PORT", "5432"),
    )


def init_db():
    with get_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                CREATE TABLE IF NOT EXISTS app_state (
                    id INTEGER PRIMARY KEY,
                    payload JSONB NOT NULL
                );
                CREATE TABLE IF NOT EXISTS cloud_files (
                    id SERIAL PRIMARY KEY,
                    storage_id TEXT NOT NULL,
                    owner_id TEXT NOT NULL,
                    filename TEXT NOT NULL,
                    content_type TEXT NOT NULL,
                    size_bytes INTEGER NOT NULL,
                    file_data BYTEA NOT NULL,
                    uploaded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                );
                """
            )
            # Seed initial data if row 1 is missing or empty
            cur.execute("SELECT payload FROM app_state WHERE id = 1;")
            row = cur.fetchone()
            if not row or not isinstance(row[0], dict) or not row[0].get("users"):
                cur.execute(
                    """
                    INSERT INTO app_state (id, payload)
                    VALUES (1, %s::jsonb)
                    ON CONFLICT (id) DO UPDATE SET payload = EXCLUDED.payload;
                    """,
                    (json.dumps(DEFAULT_INITIAL_STATE),),
                )
        conn.commit()


def load_state():
    with get_connection() as conn:
        with conn.cursor() as cur:
            cur.execute("SELECT payload FROM app_state WHERE id = 1;")
            row = cur.fetchone()
    return row[0] if row else {}


def save_state(payload_dict):
    serialized = json.dumps(payload_dict)
    with get_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                INSERT INTO app_state (id, payload)
                VALUES (1, %s::jsonb)
                ON CONFLICT (id) DO UPDATE SET payload = EXCLUDED.payload;
                """,
                (serialized,),
            )
        conn.commit()


def list_files(storage_id=None):
    with get_connection() as conn:
        with conn.cursor() as cur:
            if storage_id:
                cur.execute(
                    "SELECT id, storage_id, owner_id, filename, content_type, size_bytes, to_char(uploaded_at, 'YYYY-MM-DD HH24:MI') "
                    "FROM cloud_files WHERE storage_id = %s ORDER BY id DESC;",
                    (storage_id,),
                )
            else:
                cur.execute(
                    "SELECT id, storage_id, owner_id, filename, content_type, size_bytes, to_char(uploaded_at, 'YYYY-MM-DD HH24:MI') "
                    "FROM cloud_files ORDER BY id DESC;"
                )
            rows = cur.fetchall()
    return [
        {
            "id": r[0],
            "storage_id": r[1],
            "owner_id": r[2],
            "filename": r[3],
            "content_type": r[4],
            "size_bytes": r[5],
            "uploaded_at": r[6],
        }
        for r in rows
    ]


def save_cloud_file(storage_id, owner_id, filename, content_type, raw_bytes):
    with get_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(
                "INSERT INTO cloud_files (storage_id, owner_id, filename, content_type, size_bytes, file_data) "
                "VALUES (%s, %s, %s, %s, %s, %s) RETURNING id;",
                (storage_id, owner_id, filename, content_type, len(raw_bytes), psycopg2.Binary(raw_bytes)),
            )
            new_id = cur.fetchone()[0]
        conn.commit()
    return new_id


def get_cloud_file(file_id):
    with get_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(
                "SELECT filename, content_type, file_data FROM cloud_files WHERE id = %s;",
                (file_id,),
            )
            row = cur.fetchone()
    if not row:
        return None
    return {"filename": row[0], "content_type": row[1], "data": bytes(row[2])}


def delete_cloud_file(file_id):
    with get_connection() as conn:
        with conn.cursor() as cur:
            cur.execute("DELETE FROM cloud_files WHERE id = %s;", (file_id,))
        conn.commit()
