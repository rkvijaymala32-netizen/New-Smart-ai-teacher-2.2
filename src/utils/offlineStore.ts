import type { Lesson, SubjectId } from "../types";

const DOWNLOADED_IDS_KEY = "smartkids_downloaded_lesson_ids_v1";
const CUSTOM_LESSONS_KEY = "smartkids_custom_lessons_v1";
const COMPLETED_STEPS_KEY = "smartkids_completed_steps_v1";
const VOICE_PREF_KEY = "smartkids_voice_pref_v1";

export function loadDownloadedLessonIds(): string[] {
  try {
    const raw = localStorage.getItem(DOWNLOADED_IDS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export function saveDownloadedLessonIds(ids: string[]) {
  try {
    localStorage.setItem(DOWNLOADED_IDS_KEY, JSON.stringify(Array.from(new Set(ids))));
  } catch {
    // ignore storage quota errors gracefully
  }
}

export function loadCustomLessons(): Lesson[] {
  try {
    const raw = localStorage.getItem(CUSTOM_LESSONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as Lesson[]) : [];
  } catch {
    return [];
  }
}

export function saveCustomLesson(lesson: Lesson): Lesson[] {
  const existing = loadCustomLessons().filter((l) => l.id !== lesson.id);
  const updated = [lesson, ...existing].slice(0, 25);
  try {
    localStorage.setItem(CUSTOM_LESSONS_KEY, JSON.stringify(updated));
  } catch {
    // ignore quota errors
  }
  return updated;
}

export function deleteCustomLesson(id: string): Lesson[] {
  const updated = loadCustomLessons().filter((l) => l.id !== id);
  try {
    localStorage.setItem(CUSTOM_LESSONS_KEY, JSON.stringify(updated));
  } catch {
    // ignore
  }
  return updated;
}

export function loadCompletedLessons(): string[] {
  try {
    const raw = localStorage.getItem(COMPLETED_STEPS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export function markLessonCompleted(lessonId: string): string[] {
  const updated = Array.from(new Set([...loadCompletedLessons(), lessonId]));
  try {
    localStorage.setItem(COMPLETED_STEPS_KEY, JSON.stringify(updated));
  } catch {
    // ignore
  }
  return updated;
}

export interface VoicePrefs {
  voiceName: "Kore" | "Aoede" | "Zephyr";
  rate: number;
  muted: boolean;
  useStudioVoice: boolean;
}

export function loadVoicePrefs(): VoicePrefs {
  try {
    const raw = localStorage.getItem(VOICE_PREF_KEY);
    if (!raw) {
      return { voiceName: "Kore", rate: 1, muted: false, useStudioVoice: true };
    }
    const parsed = JSON.parse(raw) as Partial<VoicePrefs>;
    return {
      voiceName:
        parsed.voiceName === "Aoede" || parsed.voiceName === "Zephyr" || parsed.voiceName === "Kore"
          ? parsed.voiceName
          : "Kore",
      rate: typeof parsed.rate === "number" ? Math.min(1.4, Math.max(0.7, parsed.rate)) : 1,
      muted: Boolean(parsed.muted),
      useStudioVoice: parsed.useStudioVoice !== false,
    };
  } catch {
    return { voiceName: "Kore", rate: 1, muted: false, useStudioVoice: true };
  }
}

export function saveVoicePrefs(prefs: VoicePrefs) {
  try {
    localStorage.setItem(VOICE_PREF_KEY, JSON.stringify(prefs));
  } catch {
    // ignore
  }
}

export function makeCustomLessonFromAI(
  data: {
    titleHi: string;
    titleEn: string;
    summaryHi: string;
    summaryEn: string;
    steps: Array<{
      titleHi: string;
      titleEn: string;
      boardLines: Array<{ text: string; tone: "white" | "yellow" | "blue" | "pink" | "green"; large?: boolean }>;
      speechHi: string;
      speechEn: string;
      gesture: "point_board" | "writing" | "explain" | "wave" | "think" | "celebrate";
      practicePromptHi?: string;
      practicePromptEn?: string;
      expectedAnswer?: string;
    }>;
  },
  subjectId: SubjectId
): Lesson {
  const id = `custom-${Date.now()}`;
  return {
    id,
    subjectId,
    titleHi: data.titleHi,
    titleEn: data.titleEn,
    summaryHi: data.summaryHi,
    summaryEn: data.summaryEn,
    levelHi: "AI निर्मित पाठ (ऑफलाइन सेव)",
    levelEn: "AI Lesson (Saved Offline)",
    bundledOffline: true,
    isCustom: true,
    steps: data.steps.map((s, idx) => ({
      id: `${id}-s${idx + 1}`,
      titleHi: s.titleHi,
      titleEn: s.titleEn,
      boardLines: s.boardLines,
      speechHi: s.speechHi,
      speechEn: s.speechEn,
      gesture: s.gesture || "explain",
      practicePromptHi: s.practicePromptHi,
      practicePromptEn: s.practicePromptEn,
      expectedAnswer: s.expectedAnswer,
    })),
  };
}
