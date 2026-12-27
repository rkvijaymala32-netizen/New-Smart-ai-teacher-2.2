import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  Eraser,
  Maximize2,
  Minimize2,
  Pause,
  PenTool,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
  Trash2,
  Undo2,
  Volume2,
  VolumeX,
} from "lucide-react";
import type { AppLanguage, BoardLine, ChalkTone, CheckWorkResponse, DiagramId, LessonStep } from "../types";
import { BlackboardDiagram } from "./BlackboardDiagrams";

interface DigitalBlackboardProps {
  language: AppLanguage;
  lessonTitle: string;
  step: LessonStep | null;
  stepIndex: number;
  totalSteps: number;
  customBoard?: {
    title: string;
    lines: BoardLine[];
    example?: string;
    followUpQuestion?: string;
  } | null;
  isAutoTeaching: boolean;
  isSpeaking: boolean;
  muted: boolean;
  boardMode: "robot" | "write";
  isExpanded: boolean;
  isOnline: boolean;
  onChangeMode: (mode: "robot" | "write") => void;
  onToggleExpand: () => void;
  onPrevStep: () => void;
  onNextStep: () => void;
  onToggleAutoTeach: () => void;
  onRepeatVoice: () => void;
  onToggleMute: () => void;
  onCheckWork: (payload: { imageDataUrl?: string; typedAnswer?: string }) => Promise<CheckWorkResponse | null>;
  isCheckingWork: boolean;
  checkResult: CheckWorkResponse | null;
  onClearCheckResult: () => void;
}

const CHALK_COLORS: Array<{ id: string; hex: string; label: string }> = [
  { id: "white", hex: "#F8FAFC", label: "White" },
  { id: "yellow", hex: "#FDE047", label: "Yellow" },
  { id: "sky", hex: "#7DD3FC", label: "Blue" },
  { id: "pink", hex: "#F9A8D4", label: "Pink" },
  { id: "green", hex: "#86EFAC", label: "Green" },
];

function toneClass(tone: ChalkTone): string {
  switch (tone) {
    case "yellow":
      return "text-[#FDE047]";
    case "blue":
      return "text-[#7DD3FC]";
    case "pink":
      return "text-[#F9A8D4]";
    case "green":
      return "text-[#86EFAC]";
    default:
      return "text-[#F8FAFC]";
  }
}

export const DigitalBlackboard: React.FC<DigitalBlackboardProps> = ({
  language,
  lessonTitle,
  step,
  stepIndex,
  totalSteps,
  customBoard,
  isAutoTeaching,
  isSpeaking,
  muted,
  boardMode,
  isExpanded,
  onChangeMode,
  onToggleExpand,
  onPrevStep,
  onNextStep,
  onToggleAutoTeach,
  onRepeatVoice,
  onToggleMute,
  onCheckWork,
  isCheckingWork,
  checkResult,
  onClearCheckResult,
}) => {
  const [chalkColor, setChalkColor] = useState("#F8FAFC");
  const [isEraser, setIsEraser] = useState(false);
  const [brushSize, setBrushSize] = useState(6);
  const [hasStrokes, setHasStrokes] = useState(false);
  const [typedAnswer, setTypedAnswer] = useState("");
  const [revealedLines, setRevealedLines] = useState(0);
  const [revealedMathSteps, setRevealedMathSteps] = useState(0);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isDrawingRef = useRef(false);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);
  const historyRef = useRef<ImageData[]>([]);

  const activeTitle = customBoard ? customBoard.title : step ? (language === "hi" ? step.titleHi : step.titleEn) : lessonTitle;
  const activeLines = customBoard ? customBoard.lines : step ? step.boardLines : [];
  const activeMath = customBoard ? undefined : step?.mathBreakdown;
  const activeDiagram: DiagramId | undefined = customBoard ? undefined : step?.diagramId;
  const practicePrompt = customBoard
    ? customBoard.followUpQuestion || ""
    : step
      ? (language === "hi" ? step.practicePromptHi : step.practicePromptEn) || ""
      : "";

  // Animated step-by-step chalk writing reveal!
  useEffect(() => {
    setTypedAnswer("");
    onClearCheckResult();
    setRevealedLines(0);
    setRevealedMathSteps(0);

    const totalL = activeLines.length;
    const totalM = activeMath?.steps.length ?? 0;

    let countL = 0;
    let countM = 0;

    const timer = window.setInterval(() => {
      if (countL < totalL) {
        countL += 1;
        setRevealedLines(countL);
      } else if (countM < totalM) {
        countM += 1;
        setRevealedMathSteps(countM);
      } else {
        window.clearInterval(timer);
      }
    }, 340);

    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step?.id, customBoard?.title]);

  // Size canvas cleanly for crisp HiDPI finger/mouse writing
  const resizeCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const parent = canvas.parentElement;
    if (!parent) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = parent.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) return;

    let snapshot: HTMLCanvasElement | null = null;
    if (canvas.width > 0 && canvas.height > 0 && hasStrokes) {
      snapshot = document.createElement("canvas");
      snapshot.width = canvas.width;
      snapshot.height = canvas.height;
      snapshot.getContext("2d")?.drawImage(canvas, 0, 0);
    }

    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
    canvas.style.width = `${rect.width}px`;
    canvas.style.height = `${rect.height}px`;

    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      if (snapshot) {
        ctx.drawImage(snapshot, 0, 0, rect.width, rect.height);
      }
    }
  }, [hasStrokes]);

  useEffect(() => {
    if (boardMode !== "write") return;
    const t = window.setTimeout(resizeCanvas, 30);
    window.addEventListener("resize", resizeCanvas);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("resize", resizeCanvas);
    };
  }, [boardMode, isExpanded, resizeCanvas]);

  const getPointerPos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    e.currentTarget.setPointerCapture(e.pointerId);
    // Save undo snapshot (keep max 12)
    try {
      const snap = ctx.getImageData(0, 0, canvas.width, canvas.height);
      historyRef.current.push(snap);
      if (historyRef.current.length > 12) historyRef.current.shift();
    } catch {
      // ignore
    }

    const pt = getPointerPos(e);
    isDrawingRef.current = true;
    lastPointRef.current = pt;

    ctx.globalCompositeOperation = isEraser ? "destination-out" : "source-over";
    ctx.strokeStyle = isEraser ? "rgba(0,0,0,1)" : chalkColor;
    ctx.lineWidth = isEraser ? brushSize * 3.4 : brushSize;
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
    ctx.lineTo(pt.x + 0.1, pt.y + 0.1);
    ctx.stroke();
    setHasStrokes(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current || !lastPointRef.current) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const pt = getPointerPos(e);
    ctx.globalCompositeOperation = isEraser ? "destination-out" : "source-over";
    ctx.strokeStyle = isEraser ? "rgba(0,0,0,1)" : chalkColor;
    ctx.lineWidth = isEraser ? brushSize * 3.4 : brushSize;
    ctx.beginPath();
    ctx.moveTo(lastPointRef.current.x, lastPointRef.current.y);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
    lastPointRef.current = pt;
  };

  const handlePointerUp = () => {
    isDrawingRef.current = false;
    lastPointRef.current = null;
  };

  const handleUndo = () => {
    const canvas = canvasRef.current;
    if (!canvas || historyRef.current.length === 0) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const prev = historyRef.current.pop();
    if (prev) {
      ctx.putImageData(prev, 0, 0);
      if (historyRef.current.length === 0) setHasStrokes(false);
    }
  };

  const handleClearCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.restore();
    historyRef.current = [];
    setHasStrokes(false);
    onClearCheckResult();
  };

  const exportBoardPng = (): string | undefined => {
    const canvas = canvasRef.current;
    if (!canvas || !hasStrokes) return undefined;
    const out = document.createElement("canvas");
    out.width = canvas.width;
    out.height = canvas.height;
    const octx = out.getContext("2d");
    if (!octx) return undefined;
    octx.fillStyle = "#1C312B";
    octx.fillRect(0, 0, out.width, out.height);
    octx.drawImage(canvas, 0, 0);
    return out.toDataURL("image/png");
  };

  const handleCheckClick = async () => {
    const imageDataUrl = boardMode === "write" ? exportBoardPng() : undefined;
    await onCheckWork({
      imageDataUrl,
      typedAnswer: typedAnswer.trim() || undefined,
    });
  };

  return (
    <div className="flex flex-col gap-3">
      {/* Wooden-framed Digital Chalkboard */}
      <div className="rounded-2xl bg-[#9B6E43] p-2.5 shadow-sm">
        <div className="chalkboard-surface chalk-frame relative rounded-xl overflow-hidden flex flex-col min-h-[370px] lg:min-h-[440px]">
          {/* Subtle top header strip on the chalkboard */}
          <div className="flex items-center justify-between gap-3 px-5 py-3 border-b border-white/10">
            <div className="min-w-0">
              <p className="text-xs text-[#CBD5E1] truncate">
                {customBoard
                  ? language === "hi"
                    ? "रोबोगुरु का उत्तर बोर्ड"
                    : "RoboGuru Answer Board"
                  : `${lessonTitle} · ${language === "hi" ? "चरण" : "Step"} ${stepIndex + 1}/${totalSteps}`}
              </p>
              <h2 className="text-lg sm:text-xl font-semibold text-[#FDE047] chalk-text truncate">
                {activeTitle}
              </h2>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onChangeMode(boardMode === "robot" ? "write" : "robot")}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                  boardMode === "write"
                    ? "bg-[#FDE047] text-[#142033]"
                    : "bg-white/12 text-[#F8FAFC] hover:bg-white/20"
                }`}
              >
                <PenTool className="w-3.5 h-3.5" />
                {boardMode === "write"
                  ? language === "hi"
                    ? "बोर्ड देखें"
                    : "View Lesson"
                  : language === "hi"
                    ? "मेरी बारी (लिखें)"
                    : "My Turn to Write"}
              </button>
              <button
                type="button"
                onClick={onToggleExpand}
                title={isExpanded ? "Exit Full Board" : "Full Clear Board"}
                className="p-1.5 rounded-lg bg-white/10 text-[#F8FAFC] hover:bg-white/20 transition-colors"
                aria-label={isExpanded ? "Show robot teacher" : "Expand blackboard"}
              >
                {isExpanded ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* Board Content Area */}
          {boardMode === "robot" ? (
            <div className="flex-1 p-5 sm:p-7 flex flex-col justify-between gap-5">
              <div
                className={`grid gap-6 items-center ${
                  activeDiagram ? "grid-cols-1 xl:grid-cols-[1fr_auto]" : "grid-cols-1"
                }`}
              >
                {/* Chalk-written lesson text */}
                <div className="flex flex-col gap-3.5">
                  {activeLines.slice(0, revealedLines).map((line, i) => (
                    <p
                      key={`${step?.id ?? "custom"}-${i}`}
                      className={`animate-chalk-in chalk-text leading-snug tracking-wide ${toneClass(line.tone)} ${
                        line.large
                          ? "text-2xl sm:text-[28px] font-semibold font-mono tabular-nums"
                          : "text-lg sm:text-xl font-medium"
                      }`}
                    >
                      {line.text}
                    </p>
                  ))}

                  {/* Step-by-step Math Breakdown */}
                  {activeMath && (
                    <div className="mt-1 rounded-xl border border-white/15 bg-black/15 p-4 flex flex-col gap-2.5">
                      <div className="flex items-baseline justify-between gap-3 border-b border-white/10 pb-2">
                        <span className="font-mono text-2xl sm:text-3xl font-semibold text-[#FDE047] tabular-nums">
                          {activeMath.problem}
                        </span>
                        <span className="text-xs text-[#CBD5E1]">{activeMath.operation}</span>
                      </div>
                      <ol className="flex flex-col gap-1.5 text-base sm:text-lg text-[#F8FAFC]">
                        {activeMath.steps.slice(0, revealedMathSteps).map((s, idx) => (
                          <li key={idx} className="animate-chalk-in flex items-start gap-2.5">
                            <span className="font-mono text-[#7DD3FC] font-semibold shrink-0 tabular-nums">
                              {idx + 1}.
                            </span>
                            <span>{s}</span>
                          </li>
                        ))}
                      </ol>
                      {revealedMathSteps >= activeMath.steps.length && (
                        <div className="animate-chalk-in pt-2 border-t border-white/10 text-xl font-mono font-semibold text-[#86EFAC] tabular-nums">
                          {language === "hi" ? "सही उत्तर" : "Final Answer"} = {activeMath.answer}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Extra example on AI Q&A */}
                  {customBoard?.example && (
                    <p className="animate-chalk-in mt-1 text-base text-[#86EFAC] chalk-text">
                      {language === "hi" ? "उदाहरण: " : "Example: "}
                      {customBoard.example}
                    </p>
                  )}
                </div>

                {/* Animated Science Diagram or Trace Preview */}
                {activeDiagram && (
                  <div className="flex flex-col items-center justify-center rounded-xl bg-black/15 border border-white/10 p-3.5 shrink-0">
                    <BlackboardDiagram diagramId={activeDiagram} />
                  </div>
                )}
              </div>

              {/* Prompt bar inside board bottom if practice exists */}
              {practicePrompt && (
                <div className="pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-2 text-sm text-[#E2E8F0]">
                  <span>
                    {language === "hi" ? "अभ्यास: " : "Practice: "}
                    <strong className="text-[#FDE047] font-semibold">{practicePrompt}</strong>
                  </span>
                </div>
              )}
            </div>
          ) : (
            /* Child's Interactive Finger/Mouse Writing Canvas */
            <div className="relative flex-1 min-h-[300px] sm:min-h-[350px] touch-none select-none">
              {/* Faint dotted trace guide behind the drawing canvas */}
              {activeDiagram && (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-55">
                  <BlackboardDiagram diagramId={activeDiagram} />
                </div>
              )}
              {!activeDiagram && (
                <div className="pointer-events-none absolute inset-0 flex flex-col justify-evenly px-8 opacity-15">
                  <div className="border-b border-dashed border-white" />
                  <div className="border-b border-dashed border-white" />
                  <div className="border-b border-dashed border-white" />
                  <div className="border-b border-dashed border-white" />
                </div>
              )}
              {!hasStrokes && (
                <div className="pointer-events-none absolute top-4 left-5 text-sm text-white/55">
                  {language === "hi"
                    ? "अपनी उंगली या माउस से यहाँ लिखें या चित्र बनाएँ…"
                    : "Draw or write here with your finger or mouse…"}
                </div>
              )}

              <canvas
                ref={canvasRef}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                onPointerLeave={handlePointerUp}
                className="relative z-10 w-full h-full cursor-crosshair touch-none"
              />
            </div>
          )}

          {/* Chalk Tray Controls inside bottom of frame when Writing */}
          {boardMode === "write" && (
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 bg-[#13221D] border-t border-white/10">
              <div className="flex items-center gap-2">
                {CHALK_COLORS.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      setIsEraser(false);
                      setChalkColor(c.hex);
                    }}
                    aria-label={`${c.label} chalk`}
                    className={`w-7 h-7 rounded-full transition-transform ${
                      !isEraser && chalkColor === c.hex ? "ring-2 ring-white ring-offset-2 ring-offset-[#13221D] scale-110" : "opacity-80 hover:opacity-100"
                    }`}
                    style={{ backgroundColor: c.hex }}
                  />
                ))}
                <button
                  type="button"
                  onClick={() => setIsEraser((v) => !v)}
                  className={`ml-1 px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                    isEraser ? "bg-[#FDE047] text-[#142033]" : "bg-white/10 text-white hover:bg-white/20"
                  }`}
                >
                  <Eraser className="w-3.5 h-3.5" />
                  {language === "hi" ? "रबड़" : "Eraser"}
                </button>
              </div>

              <div className="flex items-center gap-3">
                <label className="flex items-center gap-2 text-xs text-[#CBD5E1] whitespace-nowrap">
                  <span>{language === "hi" ? "मोटाई" : "Size"}: {brushSize}px</span>
                  <input
                    type="range"
                    min={3}
                    max={18}
                    value={brushSize}
                    onChange={(e) => setBrushSize(Number(e.target.value))}
                    className="w-20 accent-[#FDE047]"
                  />
                </label>
                <button
                  type="button"
                  onClick={handleUndo}
                  className="p-1.5 rounded-lg bg-white/10 text-white hover:bg-white/20 transition-colors"
                  aria-label="Undo last stroke"
                >
                  <Undo2 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={handleClearCanvas}
                  className="p-1.5 rounded-lg bg-white/10 text-white hover:bg-white/20 transition-colors"
                  aria-label="Clear drawing board"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Minimal, Crystal-Clear One-Row Playback Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#DCE4EE] dark:border-slate-800 bg-white dark:bg-[#111827] px-3.5 py-2.5 transition-colors">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onPrevStep}
            disabled={stepIndex <= 0 && !customBoard}
            className="h-10 px-3 rounded-lg border border-[#DCE4EE] dark:border-slate-700 text-[#1E293B] dark:text-slate-200 hover:bg-[#F3F5F9] dark:hover:bg-slate-800 disabled:opacity-40 transition-colors flex items-center gap-1.5 text-sm font-medium whitespace-nowrap"
          >
            <SkipBack className="w-4 h-4" />
            <span className="hidden sm:inline">{language === "hi" ? "पिछला" : "Prev"}</span>
          </button>

          <button
            type="button"
            onClick={onToggleAutoTeach}
            className="h-10 px-4 rounded-lg bg-[#1D4ED8] text-white hover:bg-[#1E40AF] transition-colors flex items-center gap-2 text-sm font-semibold whitespace-nowrap"
          >
            {isAutoTeaching ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            {isAutoTeaching
              ? language === "hi"
                ? "रोकें"
                : "Pause"
              : language === "hi"
                ? "रोबोट पढ़ाएँ"
                : "Teach Lesson"}
          </button>

          <button
            type="button"
            onClick={onNextStep}
            disabled={stepIndex >= totalSteps - 1 || Boolean(customBoard)}
            className="h-10 px-3 rounded-lg border border-[#DCE4EE] dark:border-slate-700 text-[#1E293B] dark:text-slate-200 hover:bg-[#F3F5F9] dark:hover:bg-slate-800 disabled:opacity-40 transition-colors flex items-center gap-1.5 text-sm font-medium whitespace-nowrap"
          >
            <span className="hidden sm:inline">{language === "hi" ? "अगला" : "Next"}</span>
            <SkipForward className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onRepeatVoice}
            className="h-10 px-3 rounded-lg border border-[#DCE4EE] dark:border-slate-700 text-[#1E293B] dark:text-slate-200 hover:bg-[#F3F5F9] dark:hover:bg-slate-800 transition-colors flex items-center gap-1.5 text-sm font-medium whitespace-nowrap"
          >
            <RotateCcw className="w-4 h-4" />
            <span className="hidden sm:inline">{language === "hi" ? "दोहराएँ" : "Repeat"}</span>
          </button>
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? "Unmute robot voice" : "Mute robot voice"}
            className={`h-10 px-3 rounded-lg border transition-colors flex items-center gap-1.5 text-sm font-medium whitespace-nowrap ${
              muted
                ? "border-[#FCA5A5] dark:border-red-700 bg-[#FEF2F2] dark:bg-red-950/60 text-[#B91C1C] dark:text-red-300"
                : "border-[#DCE4EE] dark:border-slate-700 text-[#1E293B] dark:text-slate-200 hover:bg-[#F3F5F9] dark:hover:bg-slate-800"
            }`}
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            <span className="hidden sm:inline">{isSpeaking ? (language === "hi" ? "बोल रहे" : "Speaking") : muted ? (language === "hi" ? "मौन" : "Muted") : language === "hi" ? "आवाज़" : "Voice"}</span>
          </button>
        </div>
      </div>

      {/* Practice & Robot Check Strip (only shown when writing or practice prompt exists) */}
      {(boardMode === "write" || practicePrompt) && (
        <div className="rounded-xl border border-[#DCE4EE] dark:border-slate-800 bg-white dark:bg-[#111827] px-4 py-3 flex flex-col gap-2.5 transition-colors">
          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
            <input
              type="text"
              value={typedAnswer}
              onChange={(e) => setTypedAnswer(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !isCheckingWork) {
                  void handleCheckClick();
                }
              }}
              placeholder={
                boardMode === "write"
                  ? language === "hi"
                    ? "वैकल्पिक: उत्तर यहाँ टाइप करें या सीधे बोर्ड पर लिखाई जाँचें…"
                    : "Optional: type answer or tap Check to inspect your drawing…"
                  : practicePrompt
              }
              className="flex-1 h-10 rounded-lg border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 text-sm text-[#142033] dark:text-slate-100 placeholder:text-[#64748B] dark:placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/30 focus:border-[#1D4ED8]"
            />
            <button
              type="button"
              onClick={() => void handleCheckClick()}
              disabled={isCheckingWork || (!typedAnswer.trim() && !hasStrokes)}
              className="h-10 px-5 rounded-lg bg-[#0D9488] text-white hover:bg-[#0F766E] disabled:opacity-45 transition-colors text-sm font-semibold flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
            >
              <CheckCircle2 className="w-4 h-4" />
              {isCheckingWork
                ? language === "hi"
                  ? "जाँच रहे हैं…"
                  : "Checking…"
                : language === "hi"
                  ? "रोबोगुरु जाँचो"
                  : "Check My Work"}
            </button>
          </div>

          {checkResult && (
            <div
              className={`rounded-lg border px-3.5 py-2.5 text-sm ${
                checkResult.isCorrect
                  ? "border-[#86EFAC] dark:border-emerald-700/70 bg-[#F0FDF4] dark:bg-emerald-950/50 text-[#14532D] dark:text-emerald-200"
                  : "border-[#FDE68A] dark:border-amber-700/70 bg-[#FFFBEB] dark:bg-amber-950/50 text-[#78350F] dark:text-amber-200"
              }`}
            >
              <div className="font-semibold">{checkResult.praiseTitle}</div>
              <p className="mt-0.5 leading-relaxed">{checkResult.speechText}</p>
              {checkResult.boardCorrection && (
                <p className="mt-1 font-mono text-xs font-semibold">
                  {language === "hi" ? "सही उत्तर: " : "Correct: "}
                  {checkResult.boardCorrection}
                </p>
              )}
              {checkResult.tip && (
                <p className="mt-1 text-xs opacity-90">{checkResult.tip}</p>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
