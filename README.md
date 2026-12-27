# Smart Kids AI School

A bilingual (Hindi + English) interactive digital school featuring a **3D video-style classroom with your class teacher (`/assets/teacher-cutout.png`)**. No games—only real, joyful education with step-by-step animated chalk lessons on a digital blackboard.

## Key Features

- **Video-Style 3D Classroom (`ClassroomScene3D.tsx`)**
  - Auto-directing cinematic camera (`Auto`, `Wide`, `Teacher`, `Board`) that cuts smoothly between teacher close-up, blackboard focus, and wide classroom view as each scene plays.
  - Line-by-line chalk reveal on the 3D wall blackboard synced to live speech playback, with soft highlight focus on the active line.
  - Clickable scene timeline scrubber, live voice equalizer bars beside the teacher portrait, and one-tap **Play Next Lesson** autoplay at the end of a lesson.
  - Full-body class teacher cutout with grounded shadow, gentle breathing, gesture leans, and voice-reactive floor ring.
  - Real-time 3D classroom props (oak desk, spinning globe, stacked books, red apple, letter blocks, floating 3D Solar System, Water Cycle, Plant, and Math geometry models).
- **Digital Blackboard & Writing Practice (`DigitalBlackboard.tsx`, `BlackboardDiagrams.tsx`)**
  - Animated step-by-step chalk writing, math breakdowns, Science SVG diagrams, and dotted trace guides.
  - Child finger/mouse drawing canvas with chalk colors, brush size slider, eraser, undo, clear, and work checking.
- **All School Subjects (`src/data/curriculum.ts`)**
  - English Alphabet & Speaking, Grammar & Vocabulary, Reading & Writing, Mathematics (`+`, `−`, `×`, `÷`), Multiplication Tables (`2` to `20`), Hindi & other languages, Science, General Knowledge, and Drawing & Writing Practice.
- **Studio Voice & Lip-Sync (`useRobotSpeech.ts`, `server.ts`)**
  - Gemini TTS (`gemini-3.8-flash-lite-tts`, default warm female teacher voice `Kore`) with Web Audio waveform amplitude analysis.
  - Offline voice cache (Cache API) + automatic browser `SpeechSynthesis` fallback when offline.
  - Voice question input via `gemini-3.5-transcribe` with browser `SpeechRecognition` fallback.
- **White / Black (Light / Dark) Screen Mode**
  - Toggle button in the top bar switches both the entire UI and the 3D classroom lighting, walls, window sky, rug, and background seamlessly.
- **Offline & Online Support + PWA + CI**
  - Bundled/downloaded lessons, tables, and blackboard practice work completely offline via `localStorage` and network-first Service Worker (`/sw.js`).
  - GitHub Actions workflow (`.github/workflows/ci.yml`) runs TypeScript checks, production Vite build, and uploads the `dist` artifact.
  - Live AI Q&A, custom lesson generation, handwriting image checking, and voice transcription use the internet with clear offline notices.

## Project Folder Structure

```text
smart-kids-ai-school/
├── .github/workflows/ci.yml     # GitHub Actions CI workflow (lint + build)
├── .env.example                 # Environment variable template (no secrets)
├── .gitignore
├── index.html                   # App HTML entry, fonts, metadata, PWA links
├── metadata.json                # App metadata and capabilities
├── package.json                 # Dependencies and scripts
├── README.md                    # Setup & project guide
├── server.ts                    # Express server + Gemini API routes + Vite dev middleware
├── tsconfig.json                # TypeScript configuration
├── vite.config.ts               # Vite + Tailwind v4 configuration
├── public/
│   ├── assets/
│   │   └── teacher-cutout.png   # Class teacher transparent cutout portrait
│   ├── apple-touch-icon.png
│   ├── icon.svg
│   ├── manifest.webmanifest     # PWA Web App Manifest
│   ├── pwa-192x192.png
│   ├── pwa-512x512.png
│   ├── pwa-maskable-512x512.png
│   └── sw.js                    # Network-first offline service worker
└── src/
    ├── App.tsx                  # Main app shell, video timeline, theme & playback state
    ├── index.css                # Tailwind v4 styles, @custom-variant dark, chalkboard CSS
    ├── main.tsx                 # React mount + service worker registration
    ├── types.ts                 # Shared TypeScript interfaces
    ├── components/
    │   ├── AskRobotPanel.tsx    # Voice/text Q&A and custom lesson generator
    │   ├── BlackboardDiagrams.tsx # Animated Science diagrams & dotted trace guides
    │   ├── ClassroomScene3D.tsx # Video-style 3D classroom, auto-camera & chalk reveal
    │   ├── DigitalBlackboard.tsx # Interactive chalkboard & drawing canvas
    │   ├── OfflineLibraryPanel.tsx # Offline downloads & saved lessons
    │   └── SubjectBrowser.tsx   # 9-subject selector & 2–20 tables picker
    ├── data/
    │   └── curriculum.ts        # Bilingual offline curriculum & table generator
    ├── hooks/
    │   ├── usePWAInstall.ts     # Online/offline & PWA install hooks
    │   └── useRobotSpeech.ts    # Studio TTS, lip-sync RMS tracker, voice input
    └── utils/
        └── offlineStore.ts      # localStorage persistence helpers
```

## How to Run Locally

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Configure environment variables:**
   Copy `.env.example` to `.env` and add your Gemini API key:
   ```bash
   cp .env.example .env
   ```
   Edit `.env`:
   ```env
   GEMINI_API_KEY="YOUR_ACTUAL_GEMINI_API_KEY"
   APP_URL="http://localhost:3000"
   ```
   *(Never share or commit your real `.env` file.)*

3. **Run in development mode:**
   ```bash
   npm run dev
   ```
   Open `http://localhost:3000` in your browser.

4. **Build and run for production:**
   ```bash
   npm run lint
   npm run build
   npm start
   ```

## Build Android APK (Free via GitHub Actions)

This repository includes `.github/workflows/build-apk.yml` using Capacitor 7 and native Android Text-to-Speech:

1. Push the project to GitHub (`main` or `master`).
2. Open the **Actions** tab → **Build Android APK** → select the latest green run.
3. Under **Artifacts**, download **`Smart-Kids-AI-School-APK`**, extract the ZIP, and install `app-debug.apk` on your Android phone.
4. *(Optional)* To enable live Gemini Studio Voice, Voice Q&A, Handwriting Check, and Custom AI Lessons inside the APK over the internet, add your deployed backend URL as a GitHub Actions Repository Variable named `VITE_API_BASE_URL` and re-run the workflow.

## Note on AI & Offline Mode

- Basic English, Mathematics, Tables (2–20), Hindi, Science, GK lessons, the video-style 3D classroom, finger drawing practice, and Android/browser speech fallback work **even without an internet connection or API key**.
- Live AI Q&A (`/api/ask-teacher`), custom lesson generation (`/api/generate-lesson`), handwriting image checks (`/api/check-work`), Studio Voice (`/api/tts`), and audio transcription (`/api/transcribe`) require internet access and a valid `GEMINI_API_KEY`.
