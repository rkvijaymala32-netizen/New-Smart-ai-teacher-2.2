import React from "react";
import { Check, Download, Play, Trash2 } from "lucide-react";
import { SUBJECTS, getLessonsForSubject } from "../data/curriculum";
import type { AppLanguage, Lesson, SubjectId } from "../types";

interface SubjectBrowserProps {
  language: AppLanguage;
  activeSubjectId: SubjectId;
  activeLessonId: string;
  activeTableNum: number;
  customLessons: Lesson[];
  downloadedIds: string[];
  completedIds: string[];
  isOnline: boolean;
  onSelectSubject: (id: SubjectId) => void;
  onSelectTableNum: (num: number) => void;
  onStartLesson: (lesson: Lesson) => void;
  onToggleDownload: (lessonId: string) => void;
  onDeleteCustomLesson: (lessonId: string) => void;
}

export const SubjectBrowser: React.FC<SubjectBrowserProps> = ({
  language,
  activeSubjectId,
  activeLessonId,
  activeTableNum,
  customLessons,
  downloadedIds,
  completedIds,
  isOnline,
  onSelectSubject,
  onSelectTableNum,
  onStartLesson,
  onToggleDownload,
  onDeleteCustomLesson,
}) => {
  const lessons = getLessonsForSubject(activeSubjectId, customLessons, activeTableNum);
  const activeSubject = SUBJECTS.find((s) => s.id === activeSubjectId) ?? SUBJECTS[0];

  return (
    <section className="max-w-6xl mx-auto w-full px-4 sm:px-6 py-6 flex flex-col gap-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-[#142033] dark:text-white">
          {language === "hi" ? "सभी विषय — एक ही AI रोबोट शिक्षक" : "All Subjects — One AI Robot Teacher"}
        </h1>
        <p className="mt-1 text-sm sm:text-base text-[#475569] dark:text-slate-300">
          {language === "hi"
            ? "रोबोगुरु इंग्लिश, गणित, पहाड़े, हिंदी, विज्ञान, सामान्य ज्ञान और ड्राइंग सभी विषय बोर्ड पर पढ़ाते हैं।"
            : "RoboGuru teaches English, Math, Tables, Hindi, Science, General Knowledge, and Drawing on the 3D digital blackboard."}
        </p>
      </div>

      {/* Clean Subject Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
        {SUBJECTS.map((subj) => {
          const isSelected = subj.id === activeSubjectId;
          return (
            <button
              key={subj.id}
              type="button"
              onClick={() => onSelectSubject(subj.id)}
              className={`text-left rounded-xl border p-4 transition-all ${
                isSelected
                  ? "border-[#1D4ED8] dark:border-sky-500 bg-[#EFF6FF] dark:bg-sky-950/50 shadow-xs"
                  : "border-[#DCE4EE] dark:border-slate-800 bg-white dark:bg-[#111827] hover:border-[#94A3B8] dark:hover:border-slate-600"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-base font-semibold text-[#142033] dark:text-white">
                  {language === "hi" ? subj.titleHi : subj.titleEn}
                </span>
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: subj.accentHex }}
                  aria-hidden="true"
                />
              </div>
              <p className="mt-1 text-xs text-[#475569] dark:text-slate-400">
                {language === "hi" ? subj.subtitleHi : subj.subtitleEn}
              </p>
            </button>
          );
        })}
      </div>

      {/* Multiplication Tables 2–20 Picker */}
      {activeSubjectId === "tables" && (
        <div className="rounded-xl border border-[#DCE4EE] dark:border-slate-800 bg-white dark:bg-[#111827] p-4 sm:p-5 transition-colors">
          <div className="flex items-baseline justify-between gap-3 mb-3">
            <h2 className="text-base font-semibold text-[#142033] dark:text-white">
              {language === "hi" ? "पहाड़ा चुनें (2 से 20)" : "Choose a Table (2 to 20)"}
            </h2>
            <span className="text-xs text-[#64748B] dark:text-slate-400 font-mono tabular-nums">
              {language === "hi" ? `चयनित: ${activeTableNum} का पहाड़ा` : `Selected: Table of ${activeTableNum}`}
            </span>
          </div>
          <div className="grid grid-cols-5 sm:grid-cols-10 gap-2">
            {Array.from({ length: 19 }, (_, idx) => idx + 2).map((num) => (
              <button
                key={num}
                type="button"
                onClick={() => onSelectTableNum(num)}
                className={`h-10 rounded-lg font-mono text-sm font-semibold tabular-nums transition-colors ${
                  activeTableNum === num
                    ? "bg-[#1D4ED8] text-white"
                    : "border border-[#DCE4EE] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-800 text-[#1E293B] dark:text-slate-200 hover:bg-[#EFF6FF] dark:hover:bg-slate-700"
                }`}
              >
                {num}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Lessons List */}
      <div className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold text-[#142033] dark:text-white">
          {language === "hi" ? `${activeSubject.titleHi} के पाठ` : `${activeSubject.titleEn} Lessons`}
        </h2>

        <div className="divide-y divide-[#E2E8F0] dark:divide-slate-800 rounded-xl border border-[#DCE4EE] dark:border-slate-800 bg-white dark:bg-[#111827] overflow-hidden transition-colors">
          {lessons.map((lesson) => {
            const availableOffline = lesson.bundledOffline || downloadedIds.includes(lesson.id);
            const isCompleted = completedIds.includes(lesson.id);
            const isCurrent = lesson.id === activeLessonId;
            return (
              <div
                key={lesson.id}
                className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 ${
                  isCurrent ? "bg-[#F8FAFF] dark:bg-sky-950/30" : ""
                }`}
              >
                <div className="min-w-0">
                  <div className="text-base font-semibold text-[#142033] dark:text-white flex flex-wrap items-center gap-2">
                    <span>{language === "hi" ? lesson.titleHi : lesson.titleEn}</span>
                    {isCompleted && (
                      <span className="text-xs font-medium text-[#059669] dark:text-emerald-400 inline-flex items-center gap-1">
                        <Check className="w-3.5 h-3.5" />
                        {language === "hi" ? "पूर्ण" : "Done"}
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-sm text-[#475569] dark:text-slate-300">
                    {language === "hi" ? lesson.summaryHi : lesson.summaryEn}
                  </p>
                  <p className="mt-1 text-xs text-[#64748B] dark:text-slate-400">
                    {language === "hi" ? lesson.levelHi : lesson.levelEn}
                    {" · "}
                    {lesson.steps.length} {language === "hi" ? "चरण" : "steps"}
                    {" · "}
                    {availableOffline
                      ? language === "hi"
                        ? "ऑफलाइन उपलब्ध"
                        : "Available offline"
                      : language === "hi"
                        ? "डाउनलोड योग्य"
                        : "Download for offline"}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {!lesson.bundledOffline && (
                    <button
                      type="button"
                      onClick={() => onToggleDownload(lesson.id)}
                      disabled={!isOnline && !downloadedIds.includes(lesson.id)}
                      className="h-9 px-3 rounded-lg border border-[#DCE4EE] dark:border-slate-700 text-xs font-medium text-[#1E293B] dark:text-slate-200 hover:bg-[#F3F5F9] dark:hover:bg-slate-800 disabled:opacity-45 flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <Download className="w-3.5 h-3.5" />
                      {downloadedIds.includes(lesson.id)
                        ? language === "hi"
                          ? "सेव है"
                          : "Saved"
                        : language === "hi"
                          ? "ऑफलाइन सेव"
                          : "Save Offline"}
                    </button>
                  )}
                  {lesson.isCustom && (
                    <button
                      type="button"
                      onClick={() => onDeleteCustomLesson(lesson.id)}
                      aria-label="Delete custom lesson"
                      className="h-9 w-9 rounded-lg border border-[#DCE4EE] dark:border-slate-700 text-[#64748B] dark:text-slate-400 hover:text-[#DC2626] dark:hover:text-red-400 hover:border-[#FCA5A5] dark:hover:border-red-700 flex items-center justify-center"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onStartLesson(lesson)}
                    className="h-9 px-4 rounded-lg bg-[#1D4ED8] text-white hover:bg-[#1E40AF] text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Play className="w-3.5 h-3.5" />
                    {language === "hi" ? "कक्षा शुरू करें" : "Start Class"}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};
