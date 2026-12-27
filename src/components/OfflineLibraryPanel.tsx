import React from "react";
import { Download, HardDrive, Play, Trash2, Wifi, WifiOff } from "lucide-react";
import { CURRICULUM_LESSONS } from "../data/curriculum";
import type { AppLanguage, Lesson } from "../types";

interface OfflineLibraryPanelProps {
  language: AppLanguage;
  isOnline: boolean;
  downloadedIds: string[];
  customLessons: Lesson[];
  onStartLesson: (lesson: Lesson) => void;
  onDownloadAll: () => void;
  onToggleDownload: (lessonId: string) => void;
  onDeleteCustomLesson: (lessonId: string) => void;
}

export const OfflineLibraryPanel: React.FC<OfflineLibraryPanelProps> = ({
  language,
  isOnline,
  downloadedIds,
  customLessons,
  onStartLesson,
  onDownloadAll,
  onToggleDownload,
  onDeleteCustomLesson,
}) => {
  const downloadable = CURRICULUM_LESSONS.filter((l) => !l.bundledOffline);
  const bundled = CURRICULUM_LESSONS.filter((l) => l.bundledOffline);
  const savedCount = bundled.length + customLessons.length + downloadable.filter((l) => downloadedIds.includes(l.id)).length;

  return (
    <section className="max-w-5xl mx-auto w-full px-4 sm:px-6 py-6 flex flex-col gap-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#142033] dark:text-white">
            {language === "hi" ? "ऑफलाइन पाठ लाइब्रेरी" : "Offline Lesson Library"}
          </h1>
          <p className="mt-1 text-sm sm:text-base text-[#475569] dark:text-slate-300">
            {language === "hi"
              ? "डाउनलोड किए गए सभी पाठ बिना इंटरनेट के भी पूरे 3D ब्लैकबोर्ड और आवाज़ के साथ चलते हैं।"
              : "All downloaded lessons keep working offline with the 3D classroom, blackboard, and practice mode."}
          </p>
        </div>

        <button
          type="button"
          onClick={onDownloadAll}
          disabled={!isOnline}
          className="h-10 px-4 rounded-xl bg-[#1D4ED8] text-white hover:bg-[#1E40AF] disabled:opacity-45 text-sm font-semibold flex items-center gap-2 whitespace-nowrap shrink-0"
        >
          <Download className="w-4 h-4" />
          {language === "hi" ? "सभी पाठ डाउनलोड करें" : "Save All Offline"}
        </button>
      </div>

      {/* Clear Connection Summary */}
      <div className="rounded-xl border border-[#DCE4EE] dark:border-slate-800 bg-white dark:bg-[#111827] px-4 py-3.5 flex flex-wrap items-center justify-between gap-3 text-sm transition-colors">
        <div className="flex items-center gap-2.5 text-[#142033] dark:text-slate-100 font-medium">
          {isOnline ? <Wifi className="w-4 h-4 text-[#059669] dark:text-emerald-400" /> : <WifiOff className="w-4 h-4 text-[#B45309] dark:text-amber-400" />}
          <span>
            {isOnline
              ? language === "hi"
                ? "इंटरनेट चालू है — Studio Voice, AI सवाल और सभी पाठ उपलब्ध हैं।"
                : "Online — Studio Voice, AI Q&A, and all lessons are available."
              : language === "hi"
                ? "इंटरनेट बंद है — सेव किए गए ऑफलाइन पाठ पूरी तरह काम कर रहे हैं।"
                : "Offline — Your saved lessons and blackboard practice continue working."}
          </span>
        </div>
        <span className="inline-flex items-center gap-1.5 text-xs text-[#475569] dark:text-slate-400 font-mono tabular-nums">
          <HardDrive className="w-3.5 h-3.5" />
          {savedCount} {language === "hi" ? "पाठ सेव" : "lessons saved"}
        </span>
      </div>

      {/* Extra Downloadable Lessons */}
      <div className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold text-[#142033] dark:text-white">
          {language === "hi" ? "अतिरिक्त डाउनलोड योग्य पाठ" : "Downloadable Extra Lessons"}
        </h2>
        <div className="divide-y divide-[#E2E8F0] dark:divide-slate-800 rounded-xl border border-[#DCE4EE] dark:border-slate-800 bg-white dark:bg-[#111827] overflow-hidden transition-colors">
          {downloadable.map((lesson) => {
            const isSaved = downloadedIds.includes(lesson.id);
            return (
              <div key={lesson.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <p className="font-semibold text-[#142033] dark:text-white">
                    {language === "hi" ? lesson.titleHi : lesson.titleEn}
                  </p>
                  <p className="text-sm text-[#475569] dark:text-slate-300">
                    {language === "hi" ? lesson.summaryHi : lesson.summaryEn}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onToggleDownload(lesson.id)}
                    disabled={!isOnline && !isSaved}
                    className={`h-9 px-3.5 rounded-lg border text-xs font-medium whitespace-nowrap ${
                      isSaved
                        ? "border-[#86EFAC] dark:border-emerald-700/70 bg-[#F0FDF4] dark:bg-emerald-950/50 text-[#166534] dark:text-emerald-300"
                        : "border-[#DCE4EE] dark:border-slate-700 text-[#1E293B] dark:text-slate-200 hover:bg-[#F3F5F9] dark:hover:bg-slate-800"
                    }`}
                  >
                    {isSaved
                      ? language === "hi"
                        ? "डाउनलोड है"
                        : "Saved Offline"
                      : language === "hi"
                        ? "डाउनलोड करें"
                        : "Download"}
                  </button>
                  <button
                    type="button"
                    onClick={() => onStartLesson(lesson)}
                    className="h-9 px-4 rounded-lg bg-[#1D4ED8] text-white hover:bg-[#1E40AF] text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Play className="w-3.5 h-3.5" />
                    {language === "hi" ? "पढ़ें" : "Open"}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Custom Saved AI Lessons */}
      {customLessons.length > 0 && (
        <div className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold text-[#142033] dark:text-white">
            {language === "hi" ? "आपके सेव किए गए AI पाठ" : "Your Saved AI Lessons"}
          </h2>
          <div className="divide-y divide-[#E2E8F0] dark:divide-slate-800 rounded-xl border border-[#DCE4EE] dark:border-slate-800 bg-white dark:bg-[#111827] overflow-hidden transition-colors">
            {customLessons.map((lesson) => (
              <div key={lesson.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <p className="font-semibold text-[#142033] dark:text-white">
                    {language === "hi" ? lesson.titleHi : lesson.titleEn}
                  </p>
                  <p className="text-sm text-[#475569] dark:text-slate-300">
                    {language === "hi" ? lesson.summaryHi : lesson.summaryEn}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onDeleteCustomLesson(lesson.id)}
                    aria-label="Delete lesson"
                    className="h-9 w-9 rounded-lg border border-[#DCE4EE] dark:border-slate-700 text-[#64748B] dark:text-slate-400 hover:text-[#DC2626] dark:hover:text-red-400 flex items-center justify-center"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onStartLesson(lesson)}
                    className="h-9 px-4 rounded-lg bg-[#1D4ED8] text-white hover:bg-[#1E40AF] text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Play className="w-3.5 h-3.5" />
                    {language === "hi" ? "पढ़ें" : "Open"}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
};
