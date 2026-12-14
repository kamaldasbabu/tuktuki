# LifeLog — Personal Diary, Tasks, Event Store, Spend Analyzer & Year Planner

Full-stack local setup with **React (Vite + Tailwind CSS)** frontend and **Node.js (Express + PostgreSQL)** backend.

## Prerequisites
- **Node.js v18+** (v20+ recommended)
- **PostgreSQL 14+**

---

## 1. Database Setup (PostgreSQL)

Create a new PostgreSQL database named `lifelog`:

```bash
createdb lifelog
psql -d lifelog -f backend/schema.sql
```

*(On Windows with pgAdmin, create a database called `lifelog` and run the SQL inside `backend/schema.sql`.)*

---

## 2. Backend Setup (Express API)

```bash
cd backend
cp .env.example .env
# Edit .env with your PostgreSQL username/password
npm install
npm run dev
```

The backend API will run at **http://localhost:5000**.
Verify health at: **http://localhost:5000/api/health**

---

## 3. Frontend Setup (React + Vite)

Open a second terminal:

```bash
cd frontend
npm install
npm run dev
```

The frontend will run at **http://localhost:5173** and automatically proxy `/api` requests to `http://localhost:5000`.

---

## Project Structure

```text
lifelog-fullstack/
├── backend/
│   ├── .env.example
│   ├── db.js
│   ├── package.json
│   ├── schema.sql
│   └── server.js
└── frontend/
    ├── index.html
    ├── package.json
    ├── postcss.config.js
    ├── tailwind.config.js
    ├── vite.config.js
    └── src/
        ├── api.js
        ├── App.jsx
        ├── index.css
        └── main.jsx
```
