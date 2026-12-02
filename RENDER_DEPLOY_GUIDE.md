# CRMS — Render Deployment & Local Run Guide (FastAPI + Flask + PostgreSQL)

## Folder Structure
```
crms-render/
├── app.py                  # FastAPI backend (primary)
├── app_flask.py            # Flask backend (alternative)
├── db.py                   # Shared PostgreSQL helper (uses DATABASE_URL)
├── requirements.txt        # FastAPI, Uvicorn, Flask, Gunicorn, psycopg2-binary
├── render.yaml             # Render Blueprint (Web Service + PostgreSQL)
├── .gitignore
└── static/
    ├── index.html          # Frontend UI
    ├── css/styles.css
    └── js/
        ├── data.js         # State & /api/state sync
        └── app.js          # All 8 CRMS modules
```

---

## Option A: Deploy to Render (Recommended — Blueprint / 1-Click)

1. **Push this folder to a GitHub repository** (make sure `app.py`, `app_flask.py`, `db.py`, `requirements.txt`, `render.yaml`, and `static/` are at the root of the repo).
2. Log in to **https://dashboard.render.com**.
3. Click **New + → Blueprint**.
4. Connect your GitHub repository. Render will automatically detect `render.yaml`, create the free PostgreSQL database (`crms-db`), link `DATABASE_URL`, and deploy the FastAPI web service (`crms-web`).
5. Once the deploy finishes, click the generated `https://crms-web.onrender.com` URL.

*(To deploy using **Flask** instead of FastAPI, change `startCommand` in `render.yaml` or Render Settings to: `gunicorn app_flask:app --bind 0.0.0.0:$PORT`.)*

---

## Option B: Deploy Manually on Render (Without Blueprint)

1. **Create PostgreSQL on Render:**
   - Click **New + → PostgreSQL** → Name: `crms-db` → Plan: **Free** → **Create Database**.
   - Copy the **Internal Database URL** from the database page.
2. **Create Web Service on Render:**
   - Click **New + → Web Service** → Connect your GitHub repo.
   - **Runtime:** `Python 3`
   - **Build Command:** `pip install -r requirements.txt`
   - **Start Command:**
     - For **FastAPI:** `uvicorn app:app --host 0.0.0.0 --port $PORT`
     - For **Flask:** `gunicorn app_flask:app --bind 0.0.0.0:$PORT`
   - **Environment Variables:** Add `DATABASE_URL` = *(paste the Internal Database URL)*.
   - Click **Deploy Web Service**.

---

## Run Locally on Your PC

1. Install dependencies:
   ```bash
   pip install -r requirements.txt
   ```
2. Set your local PostgreSQL password in PowerShell:
   ```powershell
   $env:CRMS_DB_PASSWORD="your_postgres_password"
   ```
3. Start **FastAPI** OR **Flask**:
   - **FastAPI:** `uvicorn app:app --reload --port 8000`
   - **Flask:** `python app_flask.py`
4. Open **http://localhost:8000**.

## Default Demo Accounts
- **Admin:** `admin@crms.edu` / `Admin@123`
- **Student User:** `student@crms.edu` / `User@123`
- New users can register from the **Register** tab (they start with an empty dashboard).
