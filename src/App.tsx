import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Camera,
  Download,
  Mic,
  MicOff,
  Moon,
  Pause,
  PenTool,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
  Sun,
  Volume2,
  VolumeX,
  WifiOff,
  X,
} from "lucide-react";
import { CURRICULUM_LESSONS, buildTableLesson } from "./data/curriculum";
import { AskRobotPanel } from "./components/AskRobotPanel";
import { ClassroomScene3D, type ClassroomCameraPreset } from "./components/ClassroomScene3D";
import { DigitalBlackboard } from "./components/DigitalBlackboard";
import { OfflineLibraryPanel } from "./components/OfflineLibraryPanel";
import { SubjectBrowser } from "./components/SubjectBrowser";
import { useOnlineStatus, usePWAInstall } from "./hooks/usePWAInstall";
import { useRobotSpeech } from "./hooks/useRobotSpeech";
import type {
  AppLanguage,
  BoardLine,
  CheckWorkResponse,
  Lesson,
  RobotAnswerResponse,
  RobotGesture,
  RobotVoiceName,
  SubjectId,
} from "./types";
import {
  deleteCustomLesson,
  loadCompletedLessons,
  loadCustomLessons,
  loadDownloadedLessonIds,
  loadVoicePrefs,
  makeCustomLessonFromAI,
  markLessonCompleted,
  saveCustomLesson,
  saveDownloadedLessonIds,
  saveVoicePrefs,
} from "./utils/offlineStore";

type ActiveTab = "classroom" | "subjects" | "offline" | "ask";
type StageMode = "3d" | "write" | "board";

export default function App() {
  const isOnline = useOnlineStatus();
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();

  const [language, setLanguage] = useState<AppLanguage>("hi");
  const [theme, setTheme] = useState<"light" | "dark">(() => {
    try {
      return localStorage.getItem("smartkids_theme_v1") === "dark" ? "dark" : "light";
    } catch {
      return "light";
    }
  });
  const [activeTab, setActiveTab] = useState<ActiveTab>("classroom");
  const [stageMode, setStageMode] = useState<StageMode>("3d");
  const [cameraPreset, setCameraPreset] = useState<ClassroomCameraPreset>("wide");

  useEffect(() => {
    const root = document.documentElement;
    if (theme === "dark") {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
    try {
      localStorage.setItem("smartkids_theme_v1", theme);
    } catch {
      // ignore
    }
  }, [theme]);

  const [voicePrefs, setVoicePrefs] = useState(() => loadVoicePrefs());
  const [customLessons, setCustomLessons] = useState<Lesson[]>(() => loadCustomLessons());
  const [downloadedIds, setDownloadedIds] = useState<string[]>(() => loadDownloadedLessonIds());
  const [completedIds, setCompletedIds] = useState<string[]>(() => loadCompletedLessons());

  const [activeSubjectId, setActiveSubjectId] = useState<SubjectId>("english_alpha");
  const [activeTableNum, setActiveTableNum] = useState<number>(5);
  const [activeLesson, setActiveLesson] = useState<Lesson>(CURRICULUM_LESSONS[0]);
  const [stepIndex, setStepIndex] = useState(0);

  const [customBoard, setCustomBoard] = useState<{
    title: string;
    lines: BoardLine[];
    example?: string;
    followUpQuestion?: string;
  } | null>(null);

  const [gesture, setGesture] = useState<RobotGesture>("wave");
  const [isAutoTeaching, setIsAutoTeaching] = useState(false);
  const [isAsking, setIsAsking] = useState(false);
  const [isGeneratingLesson, setIsGeneratingLesson] = useState(false);
  const [isCheckingWork, setIsCheckingWork] = useState(false);
  const [checkResult, setCheckResult] = useState<CheckWorkResponse | null>(null);
  const [inlineAnswer, setInlineAnswer] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  const autoTeachRef = useRef(false);
  autoTeachRef.current = isAutoTeaching;

  const speech = useRobotSpeech({
    language,
    voiceName: voicePrefs.voiceName,
    rate: voicePrefs.rate,
    muted: voicePrefs.muted,
    useStudioVoice: voicePrefs.useStudioVoice,
    isOnline,
  });

  useEffect(() => {
    saveVoicePrefs(voicePrefs);
  }, [voicePrefs]);

  const currentStep = useMemo(
    () => activeLesson.steps[stepIndex] ?? activeLesson.steps[0] ?? null,
    [activeLesson, stepIndex]
  );

  const lessonTitle = language === "hi" ? activeLesson.titleHi : activeLesson.titleEn;
  const currentStepSpeech = currentStep
    ? language === "hi"
      ? currentStep.speechHi
      : currentStep.speechEn
    : "";

  // Show temporary friendly notice
  const showNotice = useCallback((msg: string) => {
    setNotice(msg);
  }, []);

  // Auto-teach step runner
  const speakStep = useCallback(
    (lesson: Lesson, idx: number, continueAuto: boolean) => {
      const s = lesson.steps[idx];
      if (!s) return;
      const text = language === "hi" ? s.speechHi : s.speechEn;
      setGesture(s.gesture || "point_board");
      setCustomBoard(null);
      setCheckResult(null);
      setInlineAnswer("");

      if (s.mathBreakdown || s.diagramId) {
        setCameraPreset("wide");
      }

      void speech.speak(text, {
        lang: language,
        onEnd: () => {
          if (continueAuto && autoTeachRef.current) {
            if (idx < lesson.steps.length - 1) {
              const nextIdx = idx + 1;
              setStepIndex(nextIdx);
              window.setTimeout(() => {
                if (autoTeachRef.current) {
                  speakStep(lesson, nextIdx, true);
                }
              }, 750);
            } else {
              setIsAutoTeaching(false);
              setGesture("celebrate");
              setCompletedIds(markLessonCompleted(lesson.id));
            }
          } else {
            setGesture("idle");
          }
        },
      });
    },
    [language, speech]
  );

  const handleToggleAutoTeach = () => {
    if (isAutoTeaching) {
      setIsAutoTeaching(false);
      speech.stop();
      setGesture("idle");
      return;
    }
    setActiveTab("classroom");
    if (stageMode === "write") setStageMode("3d");
    setIsAutoTeaching(true);
    speakStep(activeLesson, stepIndex, true);
  };

  const handlePrevStep = () => {
    speech.stop();
    setIsAutoTeaching(false);
    setCustomBoard(null);
    setCheckResult(null);
    setInlineAnswer("");
    const nextIdx = Math.max(0, stepIndex - 1);
    setStepIndex(nextIdx);
    const s = activeLesson.steps[nextIdx];
    if (s) setGesture(s.gesture);
  };

  const handleNextStep = () => {
    speech.stop();
    setIsAutoTeaching(false);
    setCustomBoard(null);
    setCheckResult(null);
    setInlineAnswer("");
    const nextIdx = Math.min(activeLesson.steps.length - 1, stepIndex + 1);
    setStepIndex(nextIdx);
    const s = activeLesson.steps[nextIdx];
    if (s) {
      setGesture(s.gesture);
      if (nextIdx === activeLesson.steps.length - 1) {
        setCompletedIds(markLessonCompleted(activeLesson.id));
      }
    }
  };

  const handleRepeatVoice = () => {
    if (customBoard) {
      setGesture("explain");
      void speech.speak(speech.activeCaption || customBoard.title, {
        lang: language,
        onEnd: () => setGesture("idle"),
      });
      return;
    }
    speakStep(activeLesson, stepIndex, false);
  };

  const handleTapRobot = useCallback(() => {
    setGesture("wave");
    const greeting =
      language === "hi"
        ? "नमस्ते प्यारे दोस्त! मैं रोबोगुरु हूँ, तुम्हारा 3D AI रोबोट टीचर। चलो आज कुछ नया और मज़ेदार सीखते हैं!"
        : "Hello my friend! I am RoboGuru, your 3D AI Robot Teacher. Let's learn something awesome today!";
    void speech.speak(greeting, {
      lang: language,
      onEnd: () => setGesture("idle"),
    });
  }, [language, speech]);

  const handleStartLesson = (lesson: Lesson) => {
    speech.stop();
    setIsAutoTeaching(false);
    setActiveLesson(lesson);
    setActiveSubjectId(lesson.subjectId);
    setStepIndex(0);
    setCustomBoard(null);
    setCheckResult(null);
    setInlineAnswer("");
    setActiveTab("classroom");
    setStageMode("3d");
    setCameraPreset("wide");
    setGesture(lesson.steps[0]?.gesture || "wave");
  };

  const handleSelectTableNum = (num: number) => {
    setActiveTableNum(num);
    const tableLesson = buildTableLesson(num);
    setActiveLesson(tableLesson);
    setStepIndex(0);
    setCustomBoard(null);
  };

  const handleToggleDownload = (lessonId: string) => {
    const next = downloadedIds.includes(lessonId)
      ? downloadedIds.filter((id) => id !== lessonId)
      : [...downloadedIds, lessonId];
    setDownloadedIds(next);
    saveDownloadedLessonIds(next);
    showNotice(
      next.includes(lessonId)
        ? language === "hi"
          ? "पाठ ऑफलाइन के लिए सेव हो गया है।"
          : "Lesson saved for offline learning."
        : language === "hi"
          ? "पाठ ऑफलाइन सूची से हटा दिया गया।"
          : "Lesson removed from offline storage."
    );
  };

  const handleDownloadAll = () => {
    const allIds = CURRICULUM_LESSONS.map((l) => l.id);
    setDownloadedIds(allIds);
    saveDownloadedLessonIds(allIds);
    showNotice(
      language === "hi"
        ? "सभी उपलब्ध पाठ अब बिना इंटरनेट के भी चलेंगे!"
        : "All available lessons are now saved for offline access!"
    );
  };

  const handleDeleteCustom = (lessonId: string) => {
    const updated = deleteCustomLesson(lessonId);
    setCustomLessons(updated);
    if (activeLesson.id === lessonId) {
      setActiveLesson(CURRICULUM_LESSONS[0]);
      setStepIndex(0);
    }
  };

  const handleAskQuestion = async (question: string) => {
    if (!isOnline) {
      showNotice(
        language === "hi"
          ? "इंटरनेट बंद है। नए सवाल पूछने के लिए इंटरनेट चालू करें—डाउनलोड किए गए पाठ अभी भी चल रहे हैं।"
          : "You are offline. Connect to the internet to ask new questions—your downloaded lessons still work."
      );
      return;
    }

    speech.stop();
    setIsAutoTeaching(false);
    setIsAsking(true);
    setGesture("think");
    setActiveTab("classroom");
    setStageMode("3d");
    setCameraPreset("wide");

    try {
      const resp = await fetch("/api/ask-teacher", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question,
          language,
          subject: activeSubjectId,
        }),
      });
      const data = (await resp.json()) as RobotAnswerResponse & { error?: string };
      if (!resp.ok) {
        throw new Error(data.error || "Could not get answer.");
      }

      setCustomBoard({
        title: data.boardTitle,
        lines: data.lines || [],
        example: data.example,
        followUpQuestion: data.followUpQuestion,
      });
      setGesture(data.gesture || "point_board");
      setNotice(null);

      await speech.speak(data.speechText, {
        lang: language,
        onEnd: () => setGesture("idle"),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not reach RoboGuru.";
      showNotice(msg);
      setGesture("idle");
    } finally {
      setIsAsking(false);
    }
  };

  const handleGenerateLesson = async (topic: string, subjectId: SubjectId) => {
    if (!isOnline) {
      showNotice(
        language === "hi"
          ? "नया पाठ बनाने के लिए इंटरनेट चालू करें।"
          : "Please connect to the internet to create a new lesson."
      );
      return;
    }

    setIsGeneratingLesson(true);
    setGesture("think");
    try {
      const resp = await fetch("/api/generate-lesson", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topic, subjectId, language }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || "Lesson generation failed.");

      const newLesson = makeCustomLessonFromAI(data, subjectId);
      const updated = saveCustomLesson(newLesson);
      setCustomLessons(updated);
      handleStartLesson(newLesson);
      showNotice(
        language === "hi"
          ? "नया पाठ बनकर ऑफलाइन सेव हो गया है!"
          : "New lesson created and saved for offline learning!"
      );
    } catch (err) {
      showNotice(err instanceof Error ? err.message : "Failed to create lesson.");
      setGesture("idle");
    } finally {
      setIsGeneratingLesson(false);
    }
  };

  const handleCheckWork = async (payload: {
    imageDataUrl?: string;
    typedAnswer?: string;
  }): Promise<CheckWorkResponse | null> => {
    const promptContext = customBoard?.followUpQuestion || (currentStep ? (language === "hi" ? currentStep.practicePromptHi : currentStep.practicePromptEn) : "");
    const expected = customBoard ? "" : currentStep?.expectedAnswer || "";

    // Instant offline answer verification when typed answer matches expected!
    if (payload.typedAnswer && expected) {
      const userClean = payload.typedAnswer.trim().toLowerCase();
      const expClean = expected.trim().toLowerCase();
      if (userClean === expClean) {
        const res: CheckWorkResponse = {
          isCorrect: true,
          praiseTitle: language === "hi" ? "शाबाश! बिल्कुल सही उत्तर!" : "Awesome! Exact right answer!",
          speechText:
            language === "hi"
              ? `बहुत बढ़िया! ${expected} बिल्कुल सही उत्तर है। ऐसे ही मेहनत करते रहो!`
              : `Great job! ${expected} is the exact right answer. Keep going!`,
          tip: "",
          gesture: "celebrate",
        };
        setCheckResult(res);
        setGesture("celebrate");
        void speech.speak(res.speechText, { lang: language, onEnd: () => setGesture("idle") });
        return res;
      }
      if (!isOnline && !payload.imageDataUrl) {
        const res: CheckWorkResponse = {
          isCorrect: false,
          praiseTitle: language === "hi" ? "कोई बात नहीं, फिर से कोशिश करें" : "Good try! Let's check again",
          speechText:
            language === "hi"
              ? `लगभग पास थे! इसका सही उत्तर ${expected} है। एक बार फिर प्रयास करो।`
              : `Nice try! The right answer is ${expected}. Let's practice it once more.`,
          boardCorrection: expected,
          tip: language === "hi" ? "ऑफलाइन जाँच पूरी हुई।" : "Checked offline.",
          gesture: "explain",
        };
        setCheckResult(res);
        setGesture("explain");
        void speech.speak(res.speechText, { lang: language, onEnd: () => setGesture("idle") });
        return res;
      }
    }

    if (!isOnline) {
      const res: CheckWorkResponse = {
        isCorrect: true,
        praiseTitle: language === "hi" ? "ऑफलाइन अभ्यास" : "Offline Practice",
        speechText:
          language === "hi"
            ? "इंटरनेट बंद होने के कारण हाथ से लिखे चित्र की AI जाँच नहीं हो सकी। जब इंटरनेट चालू हो तो 'रोबोगुरु जाँचो' दबाएँ।"
            : "Handwriting image checking needs internet. Your drawing stays ready—connect online and tap Check My Work!",
        boardCorrection: expected || undefined,
        tip: language === "hi" ? "बोर्ड के गाइड से अपना अक्षर मिलाएँ।" : "Compare your writing with the dotted board guide.",
        gesture: "explain",
      };
      setCheckResult(res);
      return res;
    }

    setIsCheckingWork(true);
    setGesture("think");
    try {
      const resp = await fetch("/api/check-work", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          imageDataUrl: payload.imageDataUrl,
          typedAnswer: payload.typedAnswer,
          promptContext,
          expectedAnswer: expected,
          language,
        }),
      });
      const data = (await resp.json()) as CheckWorkResponse & { error?: string };
      if (!resp.ok) throw new Error(data.error || "Check failed.");
      setCheckResult(data);
      setGesture(data.gesture || (data.isCorrect ? "celebrate" : "explain"));
      void speech.speak(data.speechText, {
        lang: language,
        onEnd: () => setGesture("idle"),
      });
      return data;
    } catch (err) {
      showNotice(err instanceof Error ? err.message : "Could not check work right now.");
      setGesture("idle");
      return null;
    } finally {
      setIsCheckingWork(false);
    }
  };

  const handleVoiceQuestionQuick = () => {
    if (speech.isListening) {
      speech.stopListening();
      setGesture("idle");
      return;
    }
    setGesture("listen");
    void speech.startListening(
      (transcript) => {
        void handleAskQuestion(transcript);
      },
      (errMsg) => {
        showNotice(errMsg);
        setGesture("idle");
      }
    );
  };

  const toggleLanguage = () => {
    speech.stop();
    setLanguage((prev) => (prev === "hi" ? "en" : "hi"));
  };

  const practicePrompt = customBoard
    ? customBoard.followUpQuestion
    : currentStep
      ? language === "hi"
        ? currentStep.practicePromptHi
        : currentStep.practicePromptEn
      : undefined;

  return (
    <div className="min-h-screen flex flex-col bg-[#F3F5F9] dark:bg-[#0B0F17] text-[#142033] dark:text-slate-100 transition-colors">
      {/* Strict 3-Zone Top Bar */}
      <header className="sticky top-0 z-30 bg-white dark:bg-[#111827] border-b border-[#DCE4EE] dark:border-slate-800 transition-colors">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4 sm:gap-8">
          <button
            type="button"
            onClick={() => setActiveTab("classroom")}
            className="text-lg font-bold tracking-tight text-[#142033] dark:text-white whitespace-nowrap shrink-0 font-display"
          >
            Smart Kids AI School
          </button>

          <nav className="flex items-center gap-4 sm:gap-6 text-sm font-medium text-[#475569] dark:text-slate-300 overflow-x-auto">
            {(
              [
                { id: "classroom", label: language === "hi" ? "कक्षा" : "Classroom" },
                { id: "subjects", label: language === "hi" ? "विषय" : "Subjects" },
                { id: "offline", label: language === "hi" ? "ऑफलाइन" : "Offline" },
                { id: "ask", label: language === "hi" ? "पूछें" : "Ask" },
              ] as Array<{ id: ActiveTab; label: string }>
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`py-1 whitespace-nowrap shrink-0 transition-colors border-b-2 ${
                  activeTab === tab.id
                    ? "text-[#1D4ED8] dark:text-sky-400 border-[#1D4ED8] dark:border-sky-400"
                    : "border-transparent hover:text-[#142033] dark:hover:text-white"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setTheme((t) => (t === "light" ? "dark" : "light"))}
              className="h-9 px-3 rounded-lg border border-[#DCE4EE] dark:border-slate-700 bg-white dark:bg-[#1E293B] text-[#1E293B] dark:text-slate-100 hover:bg-[#F1F5F9] dark:hover:bg-slate-700 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
              aria-label={theme === "light" ? "Switch to black screen mode" : "Switch to white screen mode"}
            >
              {theme === "light" ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5 text-amber-400" />}
              <span className="hidden sm:inline">
                {theme === "light"
                  ? language === "hi"
                    ? "ब्लैक"
                    : "Black"
                  : language === "hi"
                    ? "व्हाइट"
                    : "White"}
              </span>
            </button>
            <button
              type="button"
              onClick={toggleLanguage}
              className="h-9 px-3.5 rounded-lg bg-[#1D4ED8] text-white hover:bg-[#1E40AF] text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
            >
              {language === "hi" ? "English" : "हिंदी"}
            </button>
          </div>
        </div>
      </header>

      {/* Quiet Inline Notice / Offline Status Banner */}
      {(!isOnline || notice) && (
        <div className="max-w-7xl mx-auto w-full px-4 sm:px-6 pt-3">
          {!isOnline && (
            <div className="mb-2 rounded-xl border border-[#FCD34D] dark:border-amber-700/60 bg-[#FFFBEB] dark:bg-amber-950/50 px-4 py-2.5 flex items-center gap-2.5 text-sm text-[#78350F] dark:text-amber-200">
              <WifiOff className="w-4 h-4 shrink-0 text-[#B45309] dark:text-amber-400" />
              <span>
                {language === "hi"
                  ? "ऑफलाइन मोड: डाउनलोड किए हुए पाठ, पहाड़े और अभ्यास बोर्ड पूरी तरह काम कर रहे हैं।"
                  : "Offline mode: Downloaded lessons, tables, and blackboard practice are working normally."}
              </span>
            </div>
          )}
          {notice && (
            <div className="rounded-xl border border-[#BFDBFE] dark:border-sky-800/70 bg-[#EFF6FF] dark:bg-sky-950/60 px-4 py-2.5 flex items-center justify-between gap-3 text-sm text-[#1E3A8A] dark:text-sky-100">
              <span>{notice}</span>
              <button
                type="button"
                onClick={() => setNotice(null)}
                aria-label="Close message"
                className="p-1 hover:bg-[#DBEAFE] dark:hover:bg-sky-900 rounded-md"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1">
        {activeTab === "classroom" && (
          <section className="max-w-7xl mx-auto w-full px-4 sm:px-6 py-4 sm:py-5 flex flex-col gap-3.5">
            {/* Crystal-Clear Single Title & View Mode Row */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <h1 className="text-xl sm:text-2xl font-bold text-[#142033] dark:text-white truncate">
                  {customBoard ? customBoard.title : lessonTitle}
                </h1>
                <p className="text-xs text-[#64748B] dark:text-slate-400 truncate">
                  {customBoard
                    ? language === "hi"
                      ? "रोबोगुरु का लाइव उत्तर"
                      : "RoboGuru Live Answer"
                    : `${language === "hi" ? "चरण" : "Step"} ${stepIndex + 1} / ${activeLesson.steps.length} · ${
                        language === "hi" ? currentStep?.titleHi : currentStep?.titleEn
                      }`}
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <div className="flex items-center gap-1 p-1 rounded-lg bg-[#E6ECF4] dark:bg-slate-800 shrink-0">
                  {(
                    [
                      { id: "3d", label: language === "hi" ? "3D कक्षा" : "3D Class" },
                      { id: "board", label: language === "hi" ? "बड़ा बोर्ड" : "Big Board" },
                      { id: "write", label: language === "hi" ? "लिखें" : "Write" },
                    ] as Array<{ id: StageMode; label: string }>
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setStageMode(m.id)}
                      className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                        stageMode === m.id
                          ? "bg-white dark:bg-slate-900 text-[#1D4ED8] dark:text-sky-400 shadow-xs"
                          : "text-[#475569] dark:text-slate-300 hover:text-[#142033] dark:hover:text-white"
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* HERO STAGE: Full Video-Style 3D Classroom OR Razor-Sharp Interactive Blackboard */}
            {stageMode === "3d" ? (
              <div className="flex flex-col gap-3">
                <ClassroomScene3D
                  gesture={gesture}
                  isSpeaking={speech.isSpeaking}
                  isListening={speech.isListening}
                  isThinking={isAsking || speech.isTranscribing}
                  language={language}
                  subjectId={activeSubjectId}
                  lessonTitle={lessonTitle}
                  step={currentStep}
                  customBoard={customBoard}
                  cameraPreset={cameraPreset}
                  theme={theme}
                  mouthLevelRef={speech.mouthLevelRef}
                  onTapRobot={handleTapRobot}
                />

                {/* Clean Subtitle Caption Strip */}
                <div className="rounded-xl border border-[#DCE4EE] dark:border-slate-800 bg-white dark:bg-[#111827] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 transition-colors">
                  <p className="text-sm sm:text-base text-[#1E293B] dark:text-slate-100 leading-snug">
                    {speech.isListening
                      ? language === "hi"
                        ? "मैं ध्यान से सुन रहा हूँ… अपना सवाल बोलिए।"
                        : "I am listening closely… speak your question now."
                      : speech.isTranscribing
                        ? language === "hi"
                          ? "आपकी आवाज़ समझ रहा हूँ…"
                          : "Understanding your voice…"
                        : speech.isLoadingVoice
                          ? language === "hi"
                            ? "रोबोगुरु की आवाज़ तैयार हो रही है…"
                            : "Preparing RoboGuru's studio voice…"
                          : speech.activeCaption || currentStepSpeech}
                  </p>
                  <span className="text-xs text-[#64748B] dark:text-slate-400 whitespace-nowrap shrink-0">
                    {speech.voiceEngineLabel === "studio"
                      ? "Studio Voice"
                      : speech.voiceEngineLabel === "offline"
                        ? language === "hi"
                          ? "ऑफलाइन आवाज़"
                          : "Offline Voice"
                        : language === "hi"
                          ? "कैप्शन मोड"
                          : "Captions"}
                  </span>
                </div>

                {/* Unified Clean Control Bar */}
                <div className="rounded-xl border border-[#DCE4EE] dark:border-slate-800 bg-white dark:bg-[#111827] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5 transition-colors">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handlePrevStep}
                      disabled={stepIndex <= 0 && !customBoard}
                      className="h-10 px-3 rounded-lg border border-[#DCE4EE] dark:border-slate-700 text-[#1E293B] dark:text-slate-200 hover:bg-[#F3F5F9] dark:hover:bg-slate-800 disabled:opacity-40 text-sm font-medium flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <SkipBack className="w-4 h-4" />
                      <span className="hidden sm:inline">{language === "hi" ? "पिछला" : "Prev"}</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleToggleAutoTeach}
                      className="h-10 px-4 rounded-lg bg-[#1D4ED8] text-white hover:bg-[#1E40AF] text-sm font-semibold flex items-center gap-2 whitespace-nowrap"
                    >
                      {isAutoTeaching ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                      {isAutoTeaching
                        ? language === "hi"
                          ? "रोकें"
                          : "Pause"
                        : language === "hi"
                          ? "पढ़ाना शुरू करें"
                          : "Teach Lesson"}
                    </button>

                    <button
                      type="button"
                      onClick={handleNextStep}
                      disabled={stepIndex >= activeLesson.steps.length - 1 || Boolean(customBoard)}
                      className="h-10 px-3 rounded-lg border border-[#DCE4EE] dark:border-slate-700 text-[#1E293B] dark:text-slate-200 hover:bg-[#F3F5F9] dark:hover:bg-slate-800 disabled:opacity-40 text-sm font-medium flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <span className="hidden sm:inline">{language === "hi" ? "अगला" : "Next"}</span>
                      <SkipForward className="w-4 h-4" />
                    </button>

                    <button
                      type="button"
                      onClick={handleRepeatVoice}
                      aria-label="Repeat explanation"
                      className="h-10 px-3 rounded-lg border border-[#DCE4EE] dark:border-slate-700 text-[#1E293B] dark:text-slate-200 hover:bg-[#F3F5F9] dark:hover:bg-slate-800 flex items-center gap-1.5 text-sm font-medium whitespace-nowrap"
                    >
                      <RotateCcw className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Camera Presets */}
                  <div className="flex items-center gap-1 p-1 rounded-lg bg-[#F1F5F9] dark:bg-slate-800">
                    <Camera className="w-3.5 h-3.5 text-[#64748B] dark:text-slate-400 ml-1.5 mr-0.5 hidden sm:block" />
                    {(
                      [
                        { id: "wide", label: language === "hi" ? "पूरा" : "Wide" },
                        { id: "teacher", label: language === "hi" ? "रोबोट" : "Robot" },
                        { id: "board", label: language === "hi" ? "बोर्ड" : "Board" },
                      ] as Array<{ id: ClassroomCameraPreset; label: string }>
                    ).map((cam) => (
                      <button
                        key={cam.id}
                        type="button"
                        onClick={() => setCameraPreset(cam.id)}
                        className={`px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap ${
                          cameraPreset === cam.id
                            ? "bg-white dark:bg-slate-950 text-[#142033] dark:text-white shadow-xs"
                            : "text-[#64748B] dark:text-slate-300 hover:text-[#142033] dark:hover:text-white"
                        }`}
                      >
                        {cam.label}
                      </button>
                    ))}
                  </div>

                  {/* Voice Persona, Mic & Write Action */}
                  <div className="flex items-center gap-1.5">
                    <select
                      value={voicePrefs.voiceName}
                      onChange={(e) =>
                        setVoicePrefs((prev) => ({
                          ...prev,
                          voiceName: e.target.value as RobotVoiceName,
                        }))
                      }
                      aria-label="Robot voice style"
                      className="h-10 rounded-lg border border-[#DCE4EE] dark:border-slate-700 bg-white dark:bg-slate-800 px-2 text-xs font-medium text-[#1E293B] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/25"
                    >
                      <option value="Puck">Puck (Cheerful)</option>
                      <option value="Zephyr">Zephyr (Bright)</option>
                      <option value="Kore">Kore (Warm)</option>
                    </select>

                    <button
                      type="button"
                      onClick={() => setVoicePrefs((prev) => ({ ...prev, muted: !prev.muted }))}
                      aria-label={voicePrefs.muted ? "Unmute" : "Mute"}
                      className={`h-10 w-10 rounded-lg border flex items-center justify-center transition-colors ${
                        voicePrefs.muted
                          ? "border-[#FCA5A5] dark:border-red-700 bg-[#FEF2F2] dark:bg-red-950/60 text-[#B91C1C] dark:text-red-300"
                          : "border-[#DCE4EE] dark:border-slate-700 text-[#1E293B] dark:text-slate-200 hover:bg-[#F3F5F9] dark:hover:bg-slate-800"
                      }`}
                    >
                      {voicePrefs.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                    </button>

                    <button
                      type="button"
                      onClick={handleVoiceQuestionQuick}
                      disabled={speech.isTranscribing}
                      className={`h-10 px-3.5 rounded-lg border text-sm font-semibold flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                        speech.isListening
                          ? "border-[#DC2626] dark:border-red-500 bg-[#FEF2F2] dark:bg-red-950/70 text-[#B91C1C] dark:text-red-200"
                          : "border-[#0D9488] dark:border-teal-500 bg-[#F0FDFA] dark:bg-teal-950/60 text-[#0F766E] dark:text-teal-200 hover:bg-[#CCFBF1] dark:hover:bg-teal-900/70"
                      }`}
                    >
                      {speech.isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                      <span className="hidden sm:inline">
                        {speech.isListening
                          ? language === "hi"
                            ? "रोकें"
                            : "Stop"
                          : language === "hi"
                            ? "सवाल पूछें"
                            : "Ask"}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setStageMode("write")}
                      className="h-10 px-3.5 rounded-lg border border-[#DCE4EE] dark:border-slate-700 bg-white dark:bg-slate-800 text-[#1E293B] dark:text-slate-100 hover:bg-[#F3F5F9] dark:hover:bg-slate-700 text-sm font-medium flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <PenTool className="w-4 h-4" />
                      <span className="hidden md:inline">{language === "hi" ? "लिखें" : "Write"}</span>
                    </button>
                  </div>
                </div>

                {/* Inline Quick Practice Check when step has a question */}
                {practicePrompt && (
                  <div className="rounded-xl border border-[#DCE4EE] dark:border-slate-800 bg-white dark:bg-[#111827] px-4 py-3 flex flex-col gap-2 transition-colors">
                    <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
                      <span className="text-sm font-semibold text-[#142033] dark:text-white shrink-0">
                        {practicePrompt}
                      </span>
                      <input
                        type="text"
                        value={inlineAnswer}
                        onChange={(e) => setInlineAnswer(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" && inlineAnswer.trim()) {
                            void handleCheckWork({ typedAnswer: inlineAnswer });
                          }
                        }}
                        placeholder={language === "hi" ? "उत्तर लिखें…" : "Type answer…"}
                        className="flex-1 h-9 rounded-lg border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm text-[#142033] dark:text-slate-100 placeholder:text-[#64748B] dark:placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/25"
                      />
                      <button
                        type="button"
                        disabled={isCheckingWork || !inlineAnswer.trim()}
                        onClick={() => void handleCheckWork({ typedAnswer: inlineAnswer })}
                        className="h-9 px-4 rounded-lg bg-[#0D9488] text-white hover:bg-[#0F766E] disabled:opacity-45 text-xs font-semibold whitespace-nowrap shrink-0"
                      >
                        {language === "hi" ? "जाँचो" : "Check"}
                      </button>
                    </div>
                    {checkResult && (
                      <p
                        className={`text-sm font-medium ${
                          checkResult.isCorrect
                            ? "text-[#166534] dark:text-emerald-400"
                            : "text-[#92400E] dark:text-amber-300"
                        }`}
                      >
                        {checkResult.praiseTitle} — {checkResult.speechText}
                      </p>
                    )}
                  </div>
                )}
              </div>
            ) : (
              /* Extra-Clear Interactive Blackboard / Finger-Writing Canvas Mode */
              <DigitalBlackboard
                language={language}
                lessonTitle={lessonTitle}
                step={currentStep}
                stepIndex={stepIndex}
                totalSteps={activeLesson.steps.length}
                customBoard={customBoard}
                isAutoTeaching={isAutoTeaching}
                isSpeaking={speech.isSpeaking}
                muted={voicePrefs.muted}
                boardMode={stageMode === "write" ? "write" : "robot"}
                isExpanded={true}
                isOnline={isOnline}
                onChangeMode={(m) => setStageMode(m === "write" ? "write" : "board")}
                onToggleExpand={() => setStageMode("3d")}
                onPrevStep={handlePrevStep}
                onNextStep={handleNextStep}
                onToggleAutoTeach={handleToggleAutoTeach}
                onRepeatVoice={handleRepeatVoice}
                onToggleMute={() => setVoicePrefs((prev) => ({ ...prev, muted: !prev.muted }))}
                onCheckWork={handleCheckWork}
                isCheckingWork={isCheckingWork}
                checkResult={checkResult}
                onClearCheckResult={() => setCheckResult(null)}
              />
            )}
          </section>
        )}

        {activeTab === "subjects" && (
          <SubjectBrowser
            language={language}
            activeSubjectId={activeSubjectId}
            activeLessonId={activeLesson.id}
            activeTableNum={activeTableNum}
            customLessons={customLessons}
            downloadedIds={downloadedIds}
            completedIds={completedIds}
            isOnline={isOnline}
            onSelectSubject={setActiveSubjectId}
            onSelectTableNum={handleSelectTableNum}
            onStartLesson={handleStartLesson}
            onToggleDownload={handleToggleDownload}
            onDeleteCustomLesson={handleDeleteCustom}
          />
        )}

        {activeTab === "offline" && (
          <OfflineLibraryPanel
            language={language}
            isOnline={isOnline}
            downloadedIds={downloadedIds}
            customLessons={customLessons}
            onStartLesson={handleStartLesson}
            onDownloadAll={handleDownloadAll}
            onToggleDownload={handleToggleDownload}
            onDeleteCustomLesson={handleDeleteCustom}
          />
        )}

        {activeTab === "ask" && (
          <AskRobotPanel
            language={language}
            isOnline={isOnline}
            isListening={speech.isListening}
            isTranscribing={speech.isTranscribing}
            isAsking={isAsking}
            isGeneratingLesson={isGeneratingLesson}
            onStartVoiceQuestion={handleVoiceQuestionQuick}
            onStopVoiceQuestion={speech.stopListening}
            onAskQuestion={handleAskQuestion}
            onGenerateLesson={handleGenerateLesson}
          />
        )}
      </main>

      {/* Quiet Footer with Optional In-App PWA Install */}
      <footer className="border-t border-[#DCE4EE] dark:border-slate-800 bg-white dark:bg-[#111827] mt-6 transition-colors">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-3 text-xs text-[#64748B] dark:text-slate-400">
          <span>
            Smart Kids AI School — {language === "hi" ? "एक ही 3D AI रोबोट शिक्षक" : "One 3D AI Robot Teacher"}
          </span>

          {!isInstalled && (isInstallable || isIOS) && (
            <button
              type="button"
              onClick={() => (isInstallable ? void install() : setShowIOSGuide(true))}
              className="px-3 py-1.5 rounded-lg border border-[#CBD5E1] dark:border-slate-700 text-[#1E293B] dark:text-slate-200 hover:bg-[#F3F5F9] dark:hover:bg-slate-800 font-medium flex items-center gap-1.5 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              {language === "hi" ? "ऐप इंस्टॉल करें" : "Install App"}
            </button>
          )}
        </div>
      </footer>

      {showIOSGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#111827] border border-transparent dark:border-slate-700 p-6 shadow-xl">
            <h3 className="text-lg font-bold text-[#142033] dark:text-white">
              {language === "hi" ? "iPhone / iPad पर इंस्टॉल करें" : "Install on iPhone / iPad"}
            </h3>
            <p className="mt-2 text-sm text-[#475569] dark:text-slate-300 leading-relaxed whitespace-pre-line">
              {language === "hi"
                ? "1. Safari में Share बटन दबाएँ।\n2. नीचे स्क्रॉल करके Add to Home Screen चुनें।"
                : "1. Tap the Share button in Safari.\n2. Scroll down and tap Add to Home Screen."}
            </p>
            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="mt-4 w-full h-10 rounded-lg bg-[#1D4ED8] text-white hover:bg-[#1E40AF] text-sm font-semibold"
            >
              {language === "hi" ? "बंद करें" : "Close"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
