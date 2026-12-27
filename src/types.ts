export type AppLanguage = "hi" | "en";

export type RobotGesture =
  | "idle"
  | "wave"
  | "point_board"
  | "writing"
  | "explain"
  | "think"
  | "celebrate"
  | "listen";

export type RobotVoiceName = "Kore" | "Aoede" | "Zephyr";

export type ChalkTone = "white" | "yellow" | "blue" | "pink" | "green";

export interface BoardLine {
  text: string;
  tone: ChalkTone;
  large?: boolean;
}

export type DiagramId =
  | "water_cycle"
  | "plant_parts"
  | "solar_system"
  | "states_of_matter"
  | "human_heart_lungs"
  | "trace_A"
  | "trace_a_hi"
  | "trace_ka_hi"
  | "trace_number_5"
  | "draw_house"
  | "draw_flower"
  | "draw_sun"
  | "draw_butterfly";

export type SubjectId =
  | "english_alpha"
  | "english_grammar"
  | "english_reading"
  | "mathematics"
  | "tables"
  | "hindi_lang"
  | "science"
  | "gk"
  | "drawing_writing";

export interface SubjectInfo {
  id: SubjectId;
  titleHi: string;
  titleEn: string;
  subtitleHi: string;
  subtitleEn: string;
  accentHex: string;
  lessonCount?: number;
}

export interface LessonStep {
  id: string;
  titleHi: string;
  titleEn: string;
  boardLines: BoardLine[];
  mathBreakdown?: {
    problem: string;
    operation: string;
    steps: string[];
    answer: string;
  };
  diagramId?: DiagramId;
  traceLabel?: string;
  speechHi: string;
  speechEn: string;
  gesture: RobotGesture;
  practicePromptHi?: string;
  practicePromptEn?: string;
  expectedAnswer?: string;
}

export interface Lesson {
  id: string;
  subjectId: SubjectId;
  titleHi: string;
  titleEn: string;
  summaryHi: string;
  summaryEn: string;
  levelHi: string;
  levelEn: string;
  bundledOffline: boolean;
  isCustom?: boolean;
  steps: LessonStep[];
}

export interface RobotAnswerResponse {
  boardTitle: string;
  lines: BoardLine[];
  speechText: string;
  example?: string;
  followUpQuestion?: string;
  gesture: RobotGesture;
}

export interface CheckWorkResponse {
  isCorrect: boolean;
  praiseTitle: string;
  speechText: string;
  boardCorrection?: string;
  tip: string;
  gesture: RobotGesture;
}
