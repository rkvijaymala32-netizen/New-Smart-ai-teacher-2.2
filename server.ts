import "dotenv/config";
import express, { Request, Response } from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === "production" || fs.existsSync(path.join(__dirname, "dist", "index.html"));

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { "User-Agent": "aistudio-build" } },
});

// Dedicated v1beta client for Gemini 3.8 TTS and Gemini 3.5 Transcribe
const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: "v1beta",
  httpOptions: { headers: { "User-Agent": "aistudio-build" } },
});

const MODEL_NAME = "gemini-helium";
const TTS_MODEL = "gemini-3.8-flash-lite-tts";
const TRANSCRIBE_MODEL = "gemini-3.5-transcribe";

// Lightweight in-memory TTS cache (max 40 clips) for instant replay
const ttsCache = new Map<string, Buffer>();
function setTtsCache(key: string, buf: Buffer) {
  if (ttsCache.size >= 40) {
    const firstKey = ttsCache.keys().next().value;
    if (firstKey) ttsCache.delete(firstKey);
  }
  ttsCache.set(key, buf);
}

function ensureApiKey(res: Response): boolean {
  if (!process.env.GEMINI_API_KEY || process.env.GEMINI_API_KEY === "MY_GEMINI_API_KEY") {
    res.status(503).json({
      error: "AI service key is not configured yet. Please check Settings > Secrets.",
      code: "MISSING_API_KEY",
    });
    return false;
  }
  return true;
}

function clampString(val: unknown, maxLen: number): string {
  if (typeof val !== "string") return "";
  return val.trim().slice(0, maxLen);
}

function safeJsonParse<T>(raw: string | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw.trim()) as T;
  } catch {
    const cleaned = raw.replace(/^```json\s*/i, "").replace(/```\s*$/, "").trim();
    try {
      return JSON.parse(cleaned) as T;
    } catch {
      return fallback;
    }
  }
}

async function createApp() {
  const app = express();
  app.use(express.json({ limit: "6mb" }));

  // Health check
  app.get("/api/health", (_req: Request, res: Response) => {
    res.json({ ok: true, mode: "robot-school" });
  });

  // 1. Ask AI Robot Teacher any question (writes step-by-step on blackboard + speaks!)
  app.post("/api/ask-teacher", async (req: Request, res: Response) => {
    if (!ensureApiKey(res)) return;

    const question = clampString(req.body?.question, 500);
    const language = req.body?.language === "en" ? "en" : "hi";
    const subject = clampString(req.body?.subject, 80) || "General";

    if (!question) {
      res.status(400).json({ error: "Please ask a question first." });
      return;
    }

    try {
      const langRule =
        language === "hi"
          ? "Respond in very simple, warm, child-friendly Hindi (Devanagari script). Keep English terms only when helpful (like nouns, letters, or math words)."
          : "Respond in very simple, warm, child-friendly English suitable for primary school children.";

      const interaction = await ai.interactions.create({
        model: MODEL_NAME,
        input: `Student question (subject context: ${subject}): "${question}"`,
        system_instruction: `You are RoboGuru (रोबोगुरु), the single cute 3D AI Robot Teacher who runs Smart Kids AI School. There are NO human teachers and NO games—only real, joyful education.
${langRule}
Rules:
1. Always answer accurately and step-by-step as if writing on a digital blackboard for a child aged 5 to 12.
2. Keep board lines concise, clear, and easy to read on a chalkboard (max 6 lines).
3. Include a concrete example whenever possible.
4. Choose a natural robot gesture from: "explain", "point_board", "writing", "think", "celebrate".
5. Keep speechText warm, encouraging, and short (2 to 4 clear spoken sentences, no markdown symbols, no emojis).`,
        store: false,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              boardTitle: { type: "string" },
              lines: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    text: { type: "string" },
                    tone: { type: "string", enum: ["white", "yellow", "blue", "pink", "green"] },
                    large: { type: "boolean" },
                  },
                  required: ["text", "tone"],
                },
              },
              speechText: { type: "string" },
              example: { type: "string" },
              followUpQuestion: { type: "string" },
              gesture: { type: "string", enum: ["explain", "point_board", "writing", "think", "celebrate"] },
            },
            required: ["boardTitle", "lines", "speechText", "gesture"],
          },
        },
      });

      const parsed = safeJsonParse(interaction.output_text, {
        boardTitle: language === "hi" ? "रोबोगुरु का उत्तर" : "RoboGuru's Answer",
        lines: [{ text: interaction.output_text || "", tone: "white", large: false }],
        speechText: interaction.output_text || "",
        example: "",
        followUpQuestion: "",
        gesture: "explain",
      });

      res.json(parsed);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to reach AI teacher.";
      console.error("ask-teacher error:", msg);
      res.status(502).json({ error: msg });
    }
  });

  // 2. Generate a custom step-by-step blackboard lesson (can be saved offline!)
  app.post("/api/generate-lesson", async (req: Request, res: Response) => {
    if (!ensureApiKey(res)) return;

    const topic = clampString(req.body?.topic, 180);
    const subjectId = clampString(req.body?.subjectId, 40) || "gk";
    const language = req.body?.language === "en" ? "en" : "hi";

    if (!topic) {
      res.status(400).json({ error: "Please enter a lesson topic." });
      return;
    }

    try {
      const interaction = await ai.interactions.create({
        model: MODEL_NAME,
        input: `Create a structured 3-step classroom lesson on the topic: "${topic}" (subject: ${subjectId}).`,
        system_instruction: `You are RoboGuru (रोबोगुरु), a friendly 3D AI Robot Teacher for children aged 5 to 12.
Create an accurate, engaging 3-step real educational lesson that works on a digital blackboard.
Provide both Hindi (Devanagari) and English fields for title, step titles, and spoken explanations.
Every board line must be concise and chalk-friendly (max 5 lines per step). No markdown symbols, no emojis.
Primary focus language: ${language === "hi" ? "Hindi with English terms" : "English with simple Hindi support"}.`,
        store: false,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              titleHi: { type: "string" },
              titleEn: { type: "string" },
              summaryHi: { type: "string" },
              summaryEn: { type: "string" },
              steps: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    titleHi: { type: "string" },
                    titleEn: { type: "string" },
                    boardLines: {
                      type: "array",
                      items: {
                        type: "object",
                        properties: {
                          text: { type: "string" },
                          tone: { type: "string", enum: ["white", "yellow", "blue", "pink", "green"] },
                          large: { type: "boolean" },
                        },
                        required: ["text", "tone"],
                      },
                    },
                    speechHi: { type: "string" },
                    speechEn: { type: "string" },
                    gesture: { type: "string", enum: ["point_board", "writing", "explain", "wave", "think", "celebrate"] },
                    practicePromptHi: { type: "string" },
                    practicePromptEn: { type: "string" },
                    expectedAnswer: { type: "string" },
                  },
                  required: ["titleHi", "titleEn", "boardLines", "speechHi", "speechEn", "gesture"],
                },
              },
            },
            required: ["titleHi", "titleEn", "summaryHi", "summaryEn", "steps"],
          },
        },
      });

      const parsed = safeJsonParse<Record<string, unknown> | null>(interaction.output_text, null);
      if (!parsed || !Array.isArray(parsed.steps) || parsed.steps.length === 0) {
        res.status(502).json({ error: "Could not format the generated lesson. Please try another topic." });
        return;
      }

      res.json(parsed);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to generate lesson.";
      console.error("generate-lesson error:", msg);
      res.status(502).json({ error: msg });
    }
  });

  // 3. Check child's handwriting/drawing canvas OR typed answer
  app.post("/api/check-work", async (req: Request, res: Response) => {
    if (!ensureApiKey(res)) return;

    const imageDataUrl = clampString(req.body?.imageDataUrl, 4_500_000);
    const typedAnswer = clampString(req.body?.typedAnswer, 200);
    const promptContext = clampString(req.body?.promptContext, 300);
    const expectedAnswer = clampString(req.body?.expectedAnswer, 120);
    const language = req.body?.language === "en" ? "en" : "hi";

    if (!imageDataUrl && !typedAnswer) {
      res.status(400).json({ error: "Please write or draw on the board first." });
      return;
    }

    try {
      const inputBlocks: Array<
        | { type: "image"; mime_type: string; data: string }
        | { type: "text"; text: string }
      > = [];

      if (imageDataUrl) {
        const match = imageDataUrl.match(/^data:(image\/(?:png|jpeg|webp));base64,(.+)$/);
        if (!match) {
          res.status(400).json({ error: "Invalid drawing image format." });
          return;
        }
        inputBlocks.push({
          type: "image",
          mime_type: match[1],
          data: match[2],
        });
      }

      inputBlocks.push({
        type: "text",
        text: `Check this child's blackboard work.
Task prompt: ${promptContext || "Free writing/drawing practice"}
Expected answer (if any): ${expectedAnswer || "Open practice"}
Typed answer (if any): ${typedAnswer || "None (check the chalkboard drawing image)"}
Language for response: ${language === "hi" ? "simple warm Hindi (Devanagari)" : "simple warm English"}.`,
      });

      const interaction = await ai.interactions.create({
        model: MODEL_NAME,
        input: inputBlocks,
        system_instruction: `You are RoboGuru (रोबोगुरु), a kind, encouraging 3D AI Robot Teacher checking a child's digital blackboard handwriting, math work, or drawing.
Be honest yet gentle and supportive. Never scold a child.
If the image is nearly blank or unreadable, kindly ask them to write a bit bigger and clearer.
If they made a mistake, show the right answer clearly in "boardCorrection" and give one helpful tip.
Do not use markdown or emojis in speechText.`,
        store: false,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              isCorrect: { type: "boolean" },
              praiseTitle: { type: "string" },
              speechText: { type: "string" },
              boardCorrection: { type: "string" },
              tip: { type: "string" },
              gesture: { type: "string", enum: ["celebrate", "explain", "think", "point_board"] },
            },
            required: ["isCorrect", "praiseTitle", "speechText", "tip", "gesture"],
          },
        },
      });

      const parsed = safeJsonParse(interaction.output_text, {
        isCorrect: true,
        praiseTitle: language === "hi" ? "शाबाश!" : "Great effort!",
        speechText: interaction.output_text || "",
        boardCorrection: expectedAnswer || "",
        tip: "",
        gesture: "celebrate",
      });

      res.json(parsed);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to check blackboard work.";
      console.error("check-work error:", msg);
      res.status(502).json({ error: msg });
    }
  });

  // 4. Studio-quality TTS voice using Gemini 3.8 Flash Lite TTS (24kHz WAV)
  app.post("/api/tts", async (req: Request, res: Response) => {
    if (!ensureApiKey(res)) return;

    const text = clampString(req.body?.text, 750);
    const language = req.body?.language === "en" ? "en" : "hi";
    const allowedVoices = new Set(["Kore", "Aoede", "Zephyr"]);
    const requestedVoice = typeof req.body?.voiceName === "string" ? req.body.voiceName : "Kore";
    const voice = allowedVoices.has(requestedVoice) ? requestedVoice : "Kore";

    if (!text) {
      res.status(400).json({ error: "Text is required for speech generation." });
      return;
    }

    const cacheKey = `${language}:${voice}:${text}`;
    const cached = ttsCache.get(cacheKey);
    if (cached) {
      res.setHeader("Content-Type", "audio/wav");
      res.setHeader("Cache-Control", "public, max-age=86400");
      res.send(cached);
      return;
    }

    try {
      const styleHint =
        language === "hi"
          ? "Warm, crystal-clear, caring female Indian primary school class teacher speaking natural, slow-paced Hindi for young kids with joyful expression and clear pronunciation."
          : "Warm, crystal-clear, caring female Indian primary school class teacher speaking clear, encouraging English for young kids with lively expression and crisp diction.";

      const interaction = await audioAi.interactions.create({
        model: TTS_MODEL,
        input: [
          {
            type: "text",
            text,
            annotations: [
              {
                type: "speech_metadata",
                style: styleHint,
              },
            ],
          },
        ],
        response_format: { type: "audio" },
        generation_config: {
          speech_config: [
            {
              language: language === "hi" ? "hi-IN" : "en-IN",
              voice,
            },
          ],
        },
        store: false,
      });

      const audio = interaction.output_audio;
      if (!audio?.data) {
        res.status(502).json({ error: "No audio returned by voice model." });
        return;
      }

      const wavBuffer = Buffer.from(audio.data, "base64");
      setTtsCache(cacheKey, wavBuffer);

      res.setHeader("Content-Type", "audio/wav");
      res.setHeader("Cache-Control", "public, max-age=86400");
      res.send(wavBuffer);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Voice synthesis failed.";
      console.error("tts error:", msg);
      res.status(502).json({ error: msg });
    }
  });

  // 5. Crisp Hindi/English voice transcription using Gemini 3.5 Transcribe
  app.post("/api/transcribe", async (req: Request, res: Response) => {
    if (!ensureApiKey(res)) return;

    const audioBase64 = clampString(req.body?.audioBase64, 5_000_000);
    const mimeTypeRaw = clampString(req.body?.mimeType, 40) || "audio/webm";
    const allowedMimes = new Set(["audio/webm", "audio/mp4", "audio/mp3", "audio/wav", "audio/ogg", "audio/mpeg"]);
    const mimeType = allowedMimes.has(mimeTypeRaw) ? mimeTypeRaw : "audio/webm";
    const language = req.body?.language === "en" ? "English" : "Hindi or Hinglish/English";

    if (!audioBase64) {
      res.status(400).json({ error: "Audio recording is required." });
      return;
    }

    try {
      const interaction = await audioAi.interactions.create({
        model: TRANSCRIBE_MODEL,
        input: [
          {
            type: "audio",
            data: audioBase64,
            mime_type: mimeType,
          },
          {
            type: "text",
            text: `Transcribe the child's spoken school question accurately in ${language}. Return only the spoken question text, nothing else.`,
          },
        ],
        store: false,
      });

      const transcript = (interaction.output_text || "").trim();
      res.json({ text: transcript });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Audio transcription failed.";
      console.error("transcribe error:", msg);
      res.status(502).json({ error: msg });
    }
  });

  // Mount Vite in dev, static dist in prod
  if (!isProd) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(__dirname, "dist");
    app.use(express.static(distPath));
    app.get("*", (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Smart Kids AI School running on http://0.0.0.0:${PORT} (${isProd ? "prod" : "dev"})`);
  });
}

createApp().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
