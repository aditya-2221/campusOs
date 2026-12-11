# CampusOS

**[Live app](https://campus-os-lilac.vercel.app)** · **[Chrome extension: CampusOS ARK Sync](https://chromewebstore.google.com/detail/CampusOS%20ARK%20Sync/dfpoapejeogbgekgkigfhblappndpccg)** · **[Report an issue](https://github.com/aditya-2221/campusOs/issues)**

An all-in-one academic dashboard for university students. CampusOS pulls your attendance, marks and grades from the college ARK portal (via a Chrome extension), tracks them in one place, and adds an AI assistant that can answer questions about your own academic data and your uploaded study material.

> Built around **IIT (ISM) Dhanbad's ARK portal**. The extension is currently scoped to `https://ark.iitism.ac.in/*`.

## Features

**Academics**
- **Attendance tracking** with per-course targets and "classes needed to reach X%" calculations
- **Marks tracking** with component-wise weightage and target-based analysis (what you still need to score)
- **Grade sheets** with semester-wise history, SGPA/CGPA and a grade trend chart
- **Safe score guide**: students anonymously share their total and grade for finished courses; CampusOS shows the safe score and lowest score seen for each grade, per term, once a term has at least 3 reports
- **Academic insights** dashboard combining attendance, marks and grades
- **Timetable upload**: upload a timetable file, AI extracts the entries, you review and edit them in a modal before saving; "today's classes" view

**AI assistant (Google Gemini)**
- Chat that answers questions about *your* attendance, marks, grades and courses using an intent router and tool-style lookups
- Follow-up handling (e.g. "what about Maths?") and filters for semester, academic year, course code and course type
- **Study-material Q&A (RAG)**: PDFs are chunked, embedded with Gemini embeddings and retrieved by cosine similarity, scoped to your branch and year
- **Quiz generator** from study material
- Conversation history with LaTeX/Markdown rendering

**Study Drive**
- Branch- and year-scoped shared folders and file uploads (Cloudinary)
- Download, report and remove files; a scheduled job cleans up removed files from storage

**Community**
- Public student profiles with social links (GitHub, LinkedIn, portfolio)
- Student discovery page

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | React 19, Vite, Redux Toolkit, React Router 7, Recharts, react-markdown, KaTeX |
| Backend | Node.js (ESM), Express 5, Mongoose 9 (MongoDB) |
| Auth | JWT access token + httpOnly refresh-token cookie, bcryptjs |
| AI | Google Gemini (`@google/genai`) for chat, embeddings and extraction |
| Storage | Cloudinary (study files, profile pictures) |
| Jobs | node-cron |
| Extension | Chrome Manifest V3, pdf.js, content scripts ([Chrome Web Store](https://chromewebstore.google.com/detail/CampusOS%20ARK%20Sync/dfpoapejeogbgekgkigfhblappndpccg)) |
| Hosting | Vercel (frontend), Render (backend), MongoDB Atlas |

## Project Structure

```
campusOs/
├── backend/
│   ├── server.js
│   └── src/
│       ├── app.js              # Express app, route mounting
│       ├── config/             # db, gemini, cloudinary
│       ├── controllers/        # auth, attendance, marks, ai, quiz, study drive, timetable, profile
│       ├── middleware/         # JWT auth, file upload handlers
│       ├── models/             # User, Attendance, Marks, GradeSheet, Timetable, StudyFile, DocumentChunk, AIConversation...
│       ├── routes/             # /api/v1/* route definitions
│       ├── services/ai/        # intent router, academic tools, RAG (chunker, embeddings, retrieval), quiz generator
│       └── jobs/               # study file cleanup cron job
├── frontend/
│   └── src/
│       ├── pages/              # Login, Register, Dashboard, Profile, PublicProfile, Settings, StudentDiscovery
│       ├── components/         # AIChat, StudyHub, MarksTab, GradesTab, AcademicInsights, QuizGenerator...
│       ├── services/           # axios API wrappers
│       └── features/auth/      # Redux auth slice
└── extension/                  # Chrome extension that syncs ARK data
```

## How It Works

1. A student registers and logs in to CampusOS.
2. They install the **[CampusOS ARK Sync](https://chromewebstore.google.com/detail/CampusOS%20ARK%20Sync/dfpoapejeogbgekgkigfhblappndpccg)** extension from the Chrome Web Store and log in to ARK normally in their browser.
3. From CampusOS, the web app messages the extension, which reads attendance, marks and grade sheets from the ARK pages (the student's own session, nothing is sent to anyone but their CampusOS account) and returns the data to the web app, which saves it through the API.
4. The dashboard, insights and AI assistant all work off that stored data.

## API Overview

All routes are prefixed with `/api/v1`. Everything except health and auth requires `Authorization: Bearer <access token>`.

| Prefix | Purpose |
|---|---|
| `GET /health` | Health check |
| `/auth` | Register, login, refresh, logout, change password |
| `/ark` | ARK identity check |
| `/attendance` | Attendance data and targets |
| `/marks` | Marks, targets, registered courses, grade sheet sync |
| `/timetable` | Upload, review/save entries, today's classes |
| `/study-drive` | Folders, files, download, report, locations |
| `/ai` | Chat and conversation history |
| `/quiz` | Quiz generation |
| `/profile` | Own and public profile |

## Getting Started

### Prerequisites
- Node.js 18+
- A MongoDB instance (local or Atlas)
- A Google Gemini API key
- A Cloudinary account
- Google Chrome (for the extension)

### 1. Clone

```bash
git clone https://github.com/aditya-2221/campusOs.git
cd campusOs
```

### 2. Backend

```bash
cd backend
npm install
```

Create `backend/.env`:

```env
PORT=5000
CLIENT_URL=http://localhost:5173
MONGO_URI=mongodb://localhost:27017/campusos

JWT_ACCESS_SECRET=change_me
JWT_REFRESH_SECRET=change_me_too
ACCESS_TOKEN_EXPIRY=15m
REFRESH_TOKEN_EXPIRY=7d

GEMINI_API_KEY=your_key
GEMINI_MODEL=gemini-2.5-flash
GEMINI_EMBEDDING_MODEL=gemini-embedding-001
GEMINI_EMBEDDING_DIMENSIONS=768

CLOUDINARY_CLOUD_NAME=your_cloud
CLOUDINARY_API_KEY=your_key
CLOUDINARY_API_SECRET=your_secret

NODE_ENV=development
```

```bash
npm run dev
```

The API runs at `http://localhost:5000`.

### 3. Frontend

```bash
cd frontend
npm install
```

Create `frontend/.env`:

```env
VITE_API_URL=http://localhost:5000/api/v1
VITE_EXTENSION_ID=<your unpacked extension ID>
```

```bash
npm run dev
```

The app runs at `http://localhost:5173`.

### 4. Chrome extension

**Just using CampusOS?** Install [CampusOS ARK Sync from the Chrome Web Store](https://chromewebstore.google.com/detail/CampusOS%20ARK%20Sync/dfpoapejeogbgekgkigfhblappndpccg). The published extension ID is `dfpoapejeogbgekgkigfhblappndpccg`, which is the value `VITE_EXTENSION_ID` should hold in production.

**Developing the extension locally:**

1. Open `chrome://extensions` and enable **Developer mode**.
2. Click **Load unpacked** and select the `extension/` folder.
3. Copy the extension ID into `VITE_EXTENSION_ID` in `frontend/.env`.
4. Log in to ARK in another tab, then trigger a sync from the CampusOS dashboard.

## Environment Variables

| Variable | Description |
|---|---|
| `PORT` | Backend port (default 5000) |
| `CLIENT_URL` | Frontend origin, used for CORS |
| `MONGO_URI` | MongoDB connection string |
| `JWT_ACCESS_SECRET` / `JWT_REFRESH_SECRET` | Secrets for signing tokens |
| `ACCESS_TOKEN_EXPIRY` / `REFRESH_TOKEN_EXPIRY` | Token lifetimes |
| `GEMINI_API_KEY` | Google Gemini API key |
| `GEMINI_MODEL` | Chat/extraction model |
| `GEMINI_EMBEDDING_MODEL` / `GEMINI_EMBEDDING_DIMENSIONS` | Embedding model and size |
| `CLOUDINARY_*` | Cloudinary credentials |

## Roadmap

- Automated tests (unit tests for the intent router and retrieval, API tests for auth)
- Rate limiting and security headers on the API
- Move vector search to a proper vector index (e.g. MongoDB Atlas Vector Search)
- Make the extension configurable for other universities
- Deployment guide (Render/Vercel) with production extension origin settings

## Privacy

CampusOS only reads data from the logged-in student's own ARK session, initiated by the student. Passwords for ARK are never requested or stored by CampusOS.

## License

MIT (add a `LICENSE` file to the repo)