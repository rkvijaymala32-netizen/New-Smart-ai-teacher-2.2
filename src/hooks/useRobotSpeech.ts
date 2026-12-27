import { useCallback, useEffect, useRef, useState } from "react";
import type { AppLanguage, RobotVoiceName } from "../types";
import { apiUrl, getNativeTtsPlugin, hasBackendApi } from "../utils/apiConfig";

export interface UseRobotSpeechOptions {
  language: AppLanguage;
  voiceName: RobotVoiceName;
  rate: number;
  muted: boolean;
  useStudioVoice: boolean;
  isOnline: boolean;
}

export interface SpeechState {
  isSpeaking: boolean;
  isLoadingVoice: boolean;
  isListening: boolean;
  isTranscribing: boolean;
  activeCaption: string;
  voiceEngineLabel: "studio" | "offline" | "visual";
  mouthLevelRef: React.MutableRefObject<number>;
  speak: (text: string, opts?: { lang?: AppLanguage; onEnd?: () => void }) => Promise<void>;
  stop: () => void;
  startListening: (onTranscript: (text: string) => void, onError?: (msg: string) => void) => Promise<void>;
  stopListening: () => void;
}

const AUDIO_CACHE_NAME = "smartkids-tts-cache-v1";

function hashKey(str: string): string {
  let h = 5381;
  for (let i = 0; i < str.length; i++) {
    h = (h * 33) ^ str.charCodeAt(i);
  }
  return (h >>> 0).toString(36);
}

function getBestLocalVoice(lang: AppLanguage): SpeechSynthesisVoice | null {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null;

  const malePattern = /\b(madhur|prabhat|ravi|hemant|male|david|mark|daniel|alex|guy|andrew|brian|christopher|eric|roger|steffan|george|ryan|thomas)\b/i;
  const femalePattern = /(swara|heera|neerja|kavya|lekha|kalpana|aditi|raveena|priya|ananya|isha|divya|female|woman|hia|hid|hie|ena|enc|google हिन्दी|samantha|aria|zira|susan)/i;

  const targetPrefixes = lang === "hi" ? ["hi-IN", "hi"] : ["en-IN", "en-US", "en-GB", "en"];
  for (const prefix of targetPrefixes) {
    const langVoices = voices.filter((v) => v.lang.toLowerCase().startsWith(prefix.toLowerCase()));
    const exactFemale = langVoices.find((v) => femalePattern.test(v.name) && !malePattern.test(v.name));
    if (exactFemale) return exactFemale;
    const nonMale = langVoices.find((v) => !malePattern.test(v.name));
    if (nonMale) return nonMale;
    if (langVoices.length) return langVoices[0];
  }
  return voices.find((v) => femalePattern.test(v.name) && !malePattern.test(v.name)) ?? voices[0] ?? null;
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const res = typeof reader.result === "string" ? reader.result : "";
      const comma = res.indexOf(",");
      resolve(comma >= 0 ? res.slice(comma + 1) : res);
    };
    reader.onerror = () => reject(new Error("Could not read recorded audio."));
    reader.readAsDataURL(blob);
  });
}

export function useRobotSpeech({
  language,
  voiceName,
  rate,
  muted,
  useStudioVoice,
  isOnline,
}: UseRobotSpeechOptions): SpeechState {
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isLoadingVoice, setIsLoadingVoice] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [activeCaption, setActiveCaption] = useState("");
  const [voiceEngineLabel, setVoiceEngineLabel] = useState<"studio" | "offline" | "visual">("studio");

  // Live 0..1 amplitude read by the 3D Robot Teacher every frame for crisp lip-sync
  const mouthLevelRef = useRef(0);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const sourceRef = useRef<AudioBufferSourceNode | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const rafRef = useRef<number | null>(null);
  const fallbackTimerRef = useRef<number | null>(null);
  const sessionTokenRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);

  // Voice recording refs
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recognitionRef = useRef<{ stop: () => void } | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);

  // In-memory WAV buffer cache for instant zero-latency replay
  const memAudioCacheRef = useRef<Map<string, ArrayBuffer>>(new Map());

  const ensureAudioContext = useCallback(async () => {
    if (typeof window === "undefined") return null;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!audioCtxRef.current || audioCtxRef.current.state === "closed") {
      audioCtxRef.current = new AudioCtx();
    }
    if (audioCtxRef.current.state === "suspended") {
      try {
        await audioCtxRef.current.resume();
      } catch {
        // Browser autoplay policy may suspend until gesture
      }
    }
    return audioCtxRef.current;
  }, []);

  const stopAllPlayback = useCallback(() => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (fallbackTimerRef.current !== null) {
      window.clearInterval(fallbackTimerRef.current);
      fallbackTimerRef.current = null;
    }
    if (sourceRef.current) {
      try {
        sourceRef.current.onended = null;
        sourceRef.current.stop();
        sourceRef.current.disconnect();
      } catch {
        // ignore if already stopped
      }
      sourceRef.current = null;
    }
    const nativeTts = getNativeTtsPlugin();
    if (nativeTts) {
      nativeTts.stop().catch(() => {});
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
    mouthLevelRef.current = 0;
  }, []);

  const stop = useCallback(() => {
    sessionTokenRef.current += 1;
    stopAllPlayback();
    setIsSpeaking(false);
    setIsLoadingVoice(false);
  }, [stopAllPlayback]);

  // Visual cadence driver used when muted or browser TTS doesn't emit waveform
  const startSyllableCadence = useCallback((text: string, speedRate: number, onFinish?: () => void, token?: number) => {
    const startTime = performance.now();
    const estDurationMs = Math.max(1400, Math.min(18000, (text.length * 68) / Math.max(0.7, speedRate)));

    if (fallbackTimerRef.current !== null) {
      window.clearInterval(fallbackTimerRef.current);
    }

    fallbackTimerRef.current = window.setInterval(() => {
      if (token !== undefined && token !== sessionTokenRef.current) {
        if (fallbackTimerRef.current !== null) {
          window.clearInterval(fallbackTimerRef.current);
          fallbackTimerRef.current = null;
        }
        return;
      }
      const elapsed = performance.now() - startTime;
      const wave =
        Math.abs(Math.sin(elapsed * 0.0145)) * 0.58 +
        Math.abs(Math.sin(elapsed * 0.031)) * 0.34 +
        0.08;
      // Micro-pauses between words feel natural
      const wordPause = Math.sin(elapsed * 0.0048) < -0.78 ? 0.12 : 1;
      mouthLevelRef.current = Math.min(1, wave * wordPause);

      if (onFinish && elapsed >= estDurationMs) {
        if (fallbackTimerRef.current !== null) {
          window.clearInterval(fallbackTimerRef.current);
          fallbackTimerRef.current = null;
        }
        mouthLevelRef.current = 0;
        setIsSpeaking(false);
        onFinish();
      }
    }, 36);
  }, []);

  const playWithBrowserTTS = useCallback(
    (text: string, lang: AppLanguage, token: number, onEnd?: () => void) => {
      if (token !== sessionTokenRef.current) return;
      if (muted) {
        setVoiceEngineLabel("visual");
        setIsSpeaking(true);
        startSyllableCadence(text, rate, onEnd, token);
        return;
      }

      // On Android APK (Capacitor), use native Google Text-to-Speech so Hindi/English voice works on Xiaomi/MIUI & all devices!
      const nativeTts = getNativeTtsPlugin();
      if (nativeTts) {
        setVoiceEngineLabel("offline");
        setIsSpeaking(true);
        startSyllableCadence(text, rate, undefined, token);
        nativeTts
          .speak({
            text,
            lang: lang === "hi" ? "hi-IN" : "en-IN",
            rate: Math.min(1.22, Math.max(0.75, rate)),
            pitch: 1.14,
            volume: 1.0,
          })
          .then(() => {
            if (token !== sessionTokenRef.current) return;
            if (fallbackTimerRef.current !== null) {
              window.clearInterval(fallbackTimerRef.current);
              fallbackTimerRef.current = null;
            }
            mouthLevelRef.current = 0;
            setIsSpeaking(false);
            onEnd?.();
          })
          .catch(() => {
            if (token !== sessionTokenRef.current) return;
            // Fallback to cadence visual mode if device has no TTS engine installed
            startSyllableCadence(text, rate, onEnd, token);
          });
        return;
      }

      if (typeof window === "undefined" || !("speechSynthesis" in window)) {
        setVoiceEngineLabel("visual");
        setIsSpeaking(true);
        startSyllableCadence(text, rate, onEnd, token);
        return;
      }

      setVoiceEngineLabel("offline");
      setIsSpeaking(true);

      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = lang === "hi" ? "hi-IN" : "en-IN";
      const chosenVoice = getBestLocalVoice(lang);
      if (chosenVoice) utterance.voice = chosenVoice;
      utterance.rate = Math.min(1.3, Math.max(0.72, rate));
      utterance.pitch = 1.16;

      let finished = false;
      const finish = () => {
        if (finished || token !== sessionTokenRef.current) return;
        finished = true;
        if (fallbackTimerRef.current !== null) {
          window.clearInterval(fallbackTimerRef.current);
          fallbackTimerRef.current = null;
        }
        mouthLevelRef.current = 0;
        setIsSpeaking(false);
        onEnd?.();
      };

      // Drive lip-sync smoothly while local TTS runs, boosted by word boundaries
      startSyllableCadence(text, rate, undefined, token);
      utterance.onboundary = () => {
        mouthLevelRef.current = 0.96;
      };
      utterance.onend = finish;
      utterance.onerror = finish;

      try {
        window.speechSynthesis.speak(utterance);
      } catch {
        startSyllableCadence(text, rate, onEnd, token);
      }
    },
    [muted, rate, startSyllableCadence]
  );

  const playAudioBufferWithLipSync = useCallback(
    async (arrayBuf: ArrayBuffer, token: number, onEnd?: () => void) => {
      const ctx = await ensureAudioContext();
      if (!ctx || token !== sessionTokenRef.current) return false;

      let decoded: AudioBuffer;
      try {
        // Clone buffer because decodeAudioData detaches it
        decoded = await ctx.decodeAudioData(arrayBuf.slice(0));
      } catch {
        return false;
      }
      if (token !== sessionTokenRef.current) return false;

      const source = ctx.createBufferSource();
      source.buffer = decoded;
      source.playbackRate.value = Math.min(1.35, Math.max(0.75, rate));

      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.35;

      source.connect(analyser);
      analyser.connect(ctx.destination);

      sourceRef.current = source;
      analyserRef.current = analyser;

      const dataArray = new Uint8Array(analyser.fftSize);
      const trackAmplitude = () => {
        if (token !== sessionTokenRef.current || !analyserRef.current) return;
        analyserRef.current.getByteTimeDomainData(dataArray);
        let sumSq = 0;
        for (let i = 0; i < dataArray.length; i++) {
          const normalized = (dataArray[i] - 128) / 128;
          sumSq += normalized * normalized;
        }
        const rms = Math.sqrt(sumSq / dataArray.length);
        // Scale rms into a responsive, punchy 0..1 lip-sync opening
        const target = Math.min(1, Math.max(0, (rms - 0.015) * 6.2));
        mouthLevelRef.current = mouthLevelRef.current * 0.38 + target * 0.62;
        rafRef.current = requestAnimationFrame(trackAmplitude);
      };

      setVoiceEngineLabel("studio");
      setIsLoadingVoice(false);
      setIsSpeaking(true);

      source.onended = () => {
        if (token !== sessionTokenRef.current) return;
        if (rafRef.current !== null) {
          cancelAnimationFrame(rafRef.current);
          rafRef.current = null;
        }
        mouthLevelRef.current = 0;
        setIsSpeaking(false);
        onEnd?.();
      };

      source.start(0);
      rafRef.current = requestAnimationFrame(trackAmplitude);
      return true;
    },
    [ensureAudioContext, rate]
  );

  const speak = useCallback(
    async (rawText: string, opts?: { lang?: AppLanguage; onEnd?: () => void }) => {
      const cleanText = rawText
        .replace(/[*_`#]/g, "")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 750);
      if (!cleanText) return;

      const lang = opts?.lang ?? language;
      const onEnd = opts?.onEnd;

      stopAllPlayback();
      const token = sessionTokenRef.current + 1;
      sessionTokenRef.current = token;
      setActiveCaption(cleanText);

      if (muted) {
        setVoiceEngineLabel("visual");
        setIsLoadingVoice(false);
        setIsSpeaking(true);
        startSyllableCadence(cleanText, rate, onEnd, token);
        return;
      }

      const cacheKey = `${lang}_${voiceName}_${hashKey(cleanText)}`;

      // 1. Check in-memory cache first for instant playback
      const memHit = memAudioCacheRef.current.get(cacheKey);
      if (memHit) {
        const played = await playAudioBufferWithLipSync(memHit, token, onEnd);
        if (played) return;
      }

      // 2. Check Cache API (keeps previously played studio voices working OFFLINE too!)
      if (typeof caches !== "undefined") {
        try {
          const cache = await caches.open(AUDIO_CACHE_NAME);
          const cachedResp = await cache.match(`/cached-tts/${cacheKey}`);
          if (cachedResp) {
            const buf = await cachedResp.arrayBuffer();
            if (buf.byteLength > 100) {
              memAudioCacheRef.current.set(cacheKey, buf);
              const played = await playAudioBufferWithLipSync(buf, token, onEnd);
              if (played) return;
            }
          }
        } catch {
          // ignore Cache API issues
        }
      }

      // 3. Try crystal-clear Gemini 3.8 Studio Voice when backend API & internet are available
      if (useStudioVoice && isOnline && hasBackendApi()) {
        setIsLoadingVoice(true);
        const controller = new AbortController();
        abortRef.current = controller;

        try {
          const resp = await fetch(apiUrl("/api/tts"), {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              text: cleanText,
              language: lang,
              voiceName,
            }),
            signal: controller.signal,
          });

          if (token !== sessionTokenRef.current) return;

          if (resp.ok) {
            const wavBuf = await resp.arrayBuffer();
            if (wavBuf.byteLength > 100) {
              memAudioCacheRef.current.set(cacheKey, wavBuf);
              if (memAudioCacheRef.current.size > 30) {
                const first = memAudioCacheRef.current.keys().next().value;
                if (first) memAudioCacheRef.current.delete(first);
              }
              if (typeof caches !== "undefined") {
                try {
                  const cache = await caches.open(AUDIO_CACHE_NAME);
                  await cache.put(
                    `/cached-tts/${cacheKey}`,
                    new Response(wavBuf.slice(0), { headers: { "Content-Type": "audio/wav" } })
                  );
                } catch {
                  // ignore cache write issues
                }
              }

              const played = await playAudioBufferWithLipSync(wavBuf, token, onEnd);
              if (played) return;
            }
          }
        } catch (err) {
          if (err instanceof DOMException && err.name === "AbortError") {
            return;
          }
          // Fall through cleanly to offline device voice
        } finally {
          if (token === sessionTokenRef.current) {
            setIsLoadingVoice(false);
          }
        }
      }

      // 4. Seamless offline fallback (device SpeechSynthesis)
      playWithBrowserTTS(cleanText, lang, token, onEnd);
    },
    [
      isOnline,
      language,
      muted,
      playAudioBufferWithLipSync,
      playWithBrowserTTS,
      rate,
      startSyllableCadence,
      stopAllPlayback,
      useStudioVoice,
      voiceName,
    ]
  );

  const stopListening = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    setIsListening(false);
  }, []);

  const startListening = useCallback(
    async (onTranscript: (text: string) => void, onError?: (msg: string) => void) => {
      if (!isOnline) {
        onError?.(
          language === "hi"
            ? "वॉइस सवाल सुनने के लिए इंटरनेट चालू करें। आप ऑफलाइन पाठ और अभ्यास बोर्ड उपयोग कर सकते हैं।"
            : "Please connect to the internet to use voice questions. Offline lessons and practice still work."
        );
        return;
      }

      stop();

      // Prefer MediaRecorder + Gemini 3.5 Transcribe when backend API is available
      if (hasBackendApi() && typeof navigator !== "undefined" && navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== "undefined") {
        try {
          const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
          const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
            ? "audio/webm;codecs=opus"
            : MediaRecorder.isTypeSupported("audio/webm")
              ? "audio/webm"
              : "audio/mp4";

          const recorder = new MediaRecorder(stream, { mimeType });
          audioChunksRef.current = [];
          mediaRecorderRef.current = recorder;

          recorder.ondataavailable = (ev) => {
            if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
          };

          recorder.onstop = async () => {
            stream.getTracks().forEach((t) => t.stop());
            setIsListening(false);
            const blob = new Blob(audioChunksRef.current, { type: mimeType.split(";")[0] });
            if (blob.size < 400) {
              onError?.(language === "hi" ? "आवाज़ साफ नहीं आई। कृपया फिर से बोलें।" : "Could not hear clearly. Please try again.");
              return;
            }
            setIsTranscribing(true);
            try {
              const audioBase64 = await blobToBase64(blob);
              const resp = await fetch(apiUrl("/api/transcribe"), {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  audioBase64,
                  mimeType: mimeType.split(";")[0],
                  language,
                }),
              });
              const data = await resp.json();
              if (!resp.ok || !data.text) {
                throw new Error(data.error || "Transcription failed");
              }
              onTranscript(data.text);
            } catch {
              onError?.(
                language === "hi"
                  ? "माफ़ कीजिए, आवाज़ समझ नहीं आई। कृपया फिर बोलें या लिखकर पूछें।"
                  : "Sorry, I could not understand the audio. Please try again or type your question."
              );
            } finally {
              setIsTranscribing(false);
            }
          };

          recorder.start();
          setIsListening(true);

          // Auto-stop after 8 seconds so kids don't forget to tap stop
          window.setTimeout(() => {
            if (mediaRecorderRef.current === recorder && recorder.state === "recording") {
              recorder.stop();
            }
          }, 8000);
          return;
        } catch {
          // Fall back to Web SpeechRecognition if mic recording denied/unavailable
        }
      }

      // Fallback: Browser SpeechRecognition
      const SpeechRec =
        (window as unknown as { SpeechRecognition?: new () => any; webkitSpeechRecognition?: new () => any })
          .SpeechRecognition ||
        (window as unknown as { webkitSpeechRecognition?: new () => any }).webkitSpeechRecognition;

      if (!SpeechRec) {
        onError?.(
          language === "hi"
            ? "माइक्रोफ़ोन उपलब्ध नहीं है। कृपया अपना सवाल लिखकर पूछें।"
            : "Microphone is not available on this device. Please type your question."
        );
        return;
      }

      const rec = new SpeechRec();
      rec.lang = language === "hi" ? "hi-IN" : "en-IN";
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      recognitionRef.current = rec;

      rec.onresult = (event: any) => {
        const transcript = event.results?.[0]?.[0]?.transcript || "";
        setIsListening(false);
        if (transcript.trim()) onTranscript(transcript.trim());
      };
      rec.onerror = () => {
        setIsListening(false);
        onError?.(
          language === "hi"
            ? "माइक से आवाज़ नहीं मिल सकी। कृपया टाइप करके पूछें।"
            : "Could not hear your voice. Please type your question."
        );
      };
      rec.onend = () => setIsListening(false);

      setIsListening(true);
      try {
        rec.start();
      } catch {
        setIsListening(false);
      }
    },
    [isOnline, language, stop]
  );

  // Preload browser speechSynthesis voices
  useEffect(() => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.getVoices();
      const onVoices = () => window.speechSynthesis.getVoices();
      window.speechSynthesis.addEventListener?.("voiceschanged", onVoices);
      return () => {
        window.speechSynthesis.removeEventListener?.("voiceschanged", onVoices);
      };
    }
  }, []);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      stopAllPlayback();
      stopListening();
      if (audioCtxRef.current && audioCtxRef.current.state !== "closed") {
        audioCtxRef.current.close().catch(() => {});
      }
    };
  }, [stopAllPlayback, stopListening]);

  return {
    isSpeaking,
    isLoadingVoice,
    isListening,
    isTranscribing,
    activeCaption,
    voiceEngineLabel,
    mouthLevelRef,
    speak,
    stop,
    startListening,
    stopListening,
  };
}
