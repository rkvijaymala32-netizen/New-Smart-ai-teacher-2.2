import React, { useState } from "react";
import { Mic, MicOff, Send, Wand2, WifiOff } from "lucide-react";
import { SUBJECTS } from "../data/curriculum";
import type { AppLanguage, SubjectId } from "../types";

interface AskRobotPanelProps {
  language: AppLanguage;
  isOnline: boolean;
  isListening: boolean;
  isTranscribing: boolean;
  isAsking: boolean;
  isGeneratingLesson: boolean;
  onStartVoiceQuestion: () => void;
  onStopVoiceQuestion: () => void;
  onAskQuestion: (question: string) => Promise<void>;
  onGenerateLesson: (topic: string, subjectId: SubjectId) => Promise<void>;
}

const SAMPLE_QUESTIONS_HI = [
  "आसमान नीला क्यों दिखता है?",
  "35 + 48 को स्टेप में हल करो",
  "Noun और Pronoun में अंतर बताओ",
  "पौधे अपना भोजन कैसे बनाते हैं?",
];

const SAMPLE_QUESTIONS_EN = [
  "Why is the sky blue?",
  "Solve 35 + 48 step by step",
  "Explain the difference between noun and pronoun",
  "How do plants make food?",
];

export const AskRobotPanel: React.FC<AskRobotPanelProps> = ({
  language,
  isOnline,
  isListening,
  isTranscribing,
  isAsking,
  isGeneratingLesson,
  onStartVoiceQuestion,
  onStopVoiceQuestion,
  onAskQuestion,
  onGenerateLesson,
}) => {
  const [question, setQuestion] = useState("");
  const [topic, setTopic] = useState("");
  const [subjectId, setSubjectId] = useState<SubjectId>("science");

  const samples = language === "hi" ? SAMPLE_QUESTIONS_HI : SAMPLE_QUESTIONS_EN;

  const handleAsk = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = question.trim();
    if (!q || isAsking) return;
    await onAskQuestion(q);
    setQuestion("");
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    const t = topic.trim();
    if (!t || isGeneratingLesson) return;
    await onGenerateLesson(t, subjectId);
    setTopic("");
  };

  return (
    <section className="max-w-4xl mx-auto w-full px-4 sm:px-6 py-6 flex flex-col gap-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-[#142033] dark:text-white">
          {language === "hi" ? "रोबोगुरु से सवाल पूछें" : "Ask RoboGuru Anything"}
        </h1>
        <p className="mt-1 text-sm sm:text-base text-[#475569] dark:text-slate-300">
          {language === "hi"
            ? "बोलकर या लिखकर अपना सवाल पूछें — रोबोगुरु 3D ब्लैकबोर्ड पर लिखकर और आवाज़ में समझाएँगे।"
            : "Speak or type your question—RoboGuru will write the answer step-by-step on the 3D blackboard and explain by voice."}
        </p>
      </div>

      {!isOnline && (
        <div className="rounded-xl border border-[#FCD34D] dark:border-amber-700/60 bg-[#FFFBEB] dark:bg-amber-950/50 px-4 py-3 flex items-start gap-3 text-sm text-[#78350F] dark:text-amber-200">
          <WifiOff className="w-5 h-5 shrink-0 mt-0.5 text-[#B45309] dark:text-amber-400" />
          <div>
            <p className="font-semibold">
              {language === "hi" ? "इंटरनेट बंद है (Offline Mode)" : "Internet is offline"}
            </p>
            <p className="mt-0.5">
              {language === "hi"
                ? "नए AI सवाल, वॉइस प्रोसेसिंग और नए पाठ बनाने के लिए इंटरनेट चालू करें। आपके डाउनलोड किए हुए सभी पाठ और अभ्यास बोर्ड अभी भी काम कर रहे हैं!"
                : "Connect to the internet for live AI answers, voice transcription, and new lessons. All your offline lessons and writing practice still work."}
            </p>
          </div>
        </div>
      )}

      {/* Ask Question Form */}
      <form onSubmit={handleAsk} className="rounded-2xl border border-[#DCE4EE] dark:border-slate-800 bg-white dark:bg-[#111827] p-5 flex flex-col gap-4 transition-colors">
        <div className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder={
              language === "hi"
                ? "अपना सवाल यहाँ लिखें (जैसे: 12 × 6 कितना होता है?)"
                : "Type your question here (e.g. How does rain happen?)"
            }
            className="flex-1 h-12 rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-900 px-4 text-sm sm:text-base text-[#142033] dark:text-slate-100 placeholder:text-[#64748B] dark:placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/30 focus:border-[#1D4ED8]"
          />

          <button
            type="button"
            onClick={isListening ? onStopVoiceQuestion : onStartVoiceQuestion}
            disabled={isTranscribing}
            className={`h-12 px-4 rounded-xl border text-sm font-semibold flex items-center justify-center gap-2 whitespace-nowrap transition-colors ${
              isListening
                ? "border-[#DC2626] dark:border-red-500 bg-[#FEF2F2] dark:bg-red-950/70 text-[#B91C1C] dark:text-red-200"
                : "border-[#DCE4EE] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-800 text-[#1E293B] dark:text-slate-100 hover:bg-[#EFF6FF] dark:hover:bg-slate-700"
            }`}
          >
            {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            {isTranscribing
              ? language === "hi"
                ? "समझ रहे हैं…"
                : "Processing…"
              : isListening
                ? language === "hi"
                  ? "बोलना रोकें"
                  : "Stop Mic"
                : language === "hi"
                  ? "बोलकर पूछें"
                  : "Speak"}
          </button>

          <button
            type="submit"
            disabled={!isOnline || !question.trim() || isAsking}
            className="h-12 px-6 rounded-xl bg-[#1D4ED8] text-white hover:bg-[#1E40AF] disabled:opacity-45 text-sm font-semibold flex items-center justify-center gap-2 whitespace-nowrap"
          >
            <Send className="w-4 h-4" />
            {isAsking
              ? language === "hi"
                ? "सोच रहे हैं…"
                : "Thinking…"
              : language === "hi"
                ? "पूछें"
                : "Ask"}
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          {samples.map((s) => (
            <button
              key={s}
              type="button"
              disabled={!isOnline || isAsking}
              onClick={() => void onAskQuestion(s)}
              className="px-3 py-1.5 rounded-lg border border-[#E2E8F0] dark:border-slate-700 bg-[#F8FAFC] dark:bg-slate-800 text-xs font-medium text-[#334155] dark:text-slate-200 hover:border-[#93C5FD] dark:hover:border-sky-500 hover:bg-[#EFF6FF] dark:hover:bg-slate-700 disabled:opacity-50 transition-colors"
            >
              {s}
            </button>
          ))}
        </div>
      </form>

      {/* Generate Custom Offline-Ready Lesson */}
      <form onSubmit={handleGenerate} className="rounded-2xl border border-[#DCE4EE] dark:border-slate-800 bg-white dark:bg-[#111827] p-5 flex flex-col gap-4 transition-colors">
        <div>
          <h2 className="text-lg font-semibold text-[#142033] dark:text-white">
            {language === "hi" ? "नया पाठ बनवाएँ और ऑफलाइन सेव करें" : "Create a New Lesson & Save Offline"}
          </h2>
          <p className="mt-0.5 text-sm text-[#475569] dark:text-slate-300">
            {language === "hi"
              ? "कोई भी विषय लिखें — रोबोगुरु 3-चरण वाला पूरा ब्लैकबोर्ड पाठ बनाकर सेव कर देंगे।"
              : "Enter any topic—RoboGuru builds a 3-step blackboard lesson and saves it locally for offline study."}
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-[1fr_200px_auto] gap-2.5">
          <input
            type="text"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder={
              language === "hi"
                ? "विषय लिखें (जैसे: Past Tense, Fractions, सौर मंडल)"
                : "Topic (e.g. Fractions, Past Tense, Digestive System)"
            }
            className="h-11 rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-900 px-4 text-sm text-[#142033] dark:text-slate-100 placeholder:text-[#64748B] dark:placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/30 focus:border-[#1D4ED8]"
          />
          <select
            value={subjectId}
            onChange={(e) => setSubjectId(e.target.value as SubjectId)}
            className="h-11 rounded-xl border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm text-[#142033] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/30 focus:border-[#1D4ED8]"
          >
            {SUBJECTS.map((s) => (
              <option key={s.id} value={s.id}>
                {language === "hi" ? s.titleHi : s.titleEn}
              </option>
            ))}
          </select>
          <button
            type="submit"
            disabled={!isOnline || !topic.trim() || isGeneratingLesson}
            className="h-11 px-5 rounded-xl bg-[#0D9488] text-white hover:bg-[#0F766E] disabled:opacity-45 text-sm font-semibold flex items-center justify-center gap-2 whitespace-nowrap"
          >
            <Wand2 className="w-4 h-4" />
            {isGeneratingLesson
              ? language === "hi"
                ? "बन रहा है…"
                : "Creating…"
              : language === "hi"
                ? "पाठ बनाएँ"
                : "Create Lesson"}
          </button>
        </div>
      </form>
    </section>
  );
};
