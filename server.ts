import express from "express";
import { createServer as createViteServer } from "vite";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";
import dotenv from "dotenv";
import { GoogleGenAI, Type, ThinkingLevel } from "@google/genai";
import {
  parseFuriganaIntoTokens,
  tokensToHtml,
  tokensToBracketText,
  injectFuriganaIntoText,
} from "./src/utils/furiganaNormalizer";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function isApiKeyError(err: any): boolean {
  const msg = String(err?.message || err || "");
  return (
    msg.includes("API_KEY_INVALID") ||
    msg.includes("API key not valid") ||
    msg.includes("GEMINI_API_KEY is not configured") ||
    msg.includes("PERMISSION_DENIED") ||
    msg.includes("insufficient authentication scopes") ||
    err?.status === 403
  );
}

function isQuotaError(err: any): boolean {
  const msg = String(err?.message || err || "");
  return (
    err?.status === 429 ||
    msg.includes("429") ||
    msg.includes("quota") ||
    msg.includes("Quota") ||
    msg.includes("RESOURCE_EXHAUSTED")
  );
}

function formatGeminiError(err: any, fallbackMessage: string): {
  status: number;
  isQuota: boolean;
  isApiKeyInvalid: boolean;
  message: string;
} {
  if (isApiKeyError(err)) {
    return {
      status: 400,
      isQuota: false,
      isApiKeyInvalid: true,
      message:
        "API Key Gemini không hợp lệ hoặc chưa được cấu hình. Vui lòng kiểm tra hoặc chọn lại GEMINI_API_KEY trong mục Settings > Secrets.",
    };
  }
  if (isQuotaError(err)) {
    return {
      status: 429,
      isQuota: true,
      isApiKeyInvalid: false,
      message:
        "Đã đạt giới hạn hạn ngạch (Quota) Gemini API hôm nay. Vui lòng thử lại sau chu kỳ làm mới hoặc dùng API Key trả phí trong Settings > Secrets.",
    };
  }
  const raw = String(err?.message || "");
  if (raw.includes("503") || raw.includes("UNAVAILABLE") || raw.includes("high demand")) {
    return {
      status: 503,
      isQuota: false,
      isApiKeyInvalid: false,
      message: "Máy chủ AI đang chịu tải cao tạm thời. Vui lòng thử lại sau vài giây.",
    };
  }
  return {
    status: Number(err?.status) >= 400 && Number(err?.status) < 600 ? Number(err.status) : 500,
    isQuota: false,
    isApiKeyInvalid: false,
    message: raw && !raw.startsWith("{") ? raw : fallbackMessage,
  };
}

function getGenAI() {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
    throw new Error("GEMINI_API_KEY is not configured in environment.");
  }
  return new GoogleGenAI({
    apiKey,
    apiVersion: "v1beta",
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

const KNOWN_SPEAKER_LABEL_RE =
  /^\s*(?:[-•*・]\s*)?(?:フー|プー|phu|phú|fu|partner|speaker\s*[ab12]?|[ab]\s*(?:さん)?|田中|佐藤|健二|由紀|鈴木|山田|高橋|渡辺|小林|中村|小川|森|井上|木村|林|清水|山口|岡田|藤田|店員|先生|医師|医者|看護師|警察|相手|話者\s*[ab12]?)(?:\s*(?:さん|様|先生|くん|ちゃん|\([^)]*\)|（[^）]*）))?\s*[：:]\s*(?!\d)(.+)$/i;

/**
 * Strip leading character/speaker labels (e.g. "フー：", "A さん：", "田中：", "Phu:")
 * so TTS NEVER speaks character labels aloud at the start of a line.
 */
function stripDialogueSpeakerPrefix(raw: string, extraNames: string[] = []): string {
  let s = String(raw || "").trim();
  if (!s) return "";

  // Loop up to 2 times in case nested labels exist like "Phu: フー：..."
  for (let i = 0; i < 2; i++) {
    const colonMatch = s.match(
      /^\s*(?:[-•*・]\s*)?([^\d：:\n\r。、！？!?]{1,24}?)\s*[：:]\s*(?!\d)(.+)$/
    );
    if (!colonMatch) break;
    const label = colonMatch[1].trim();
    const body = colonMatch[2].trim();
    const isSentenceStart =
      /(?:は|が|を|に|で|と|も|の|へ|から|まで|って)$/.test(label) &&
      !/(?:さん|様|先生|くん|ちゃん)$/.test(label);
    const isExtra = extraNames.some(
      (n) => n && label.toLowerCase().includes(n.trim().toLowerCase())
    );
    if (
      isExtra ||
      KNOWN_SPEAKER_LABEL_RE.test(s) ||
      (!isSentenceStart && !/[。、！？!?「」『』]/.test(label) && label.length <= 18)
    ) {
      s = body;
    } else {
      break;
    }
  }

  // Strip accidental placeholder "Aさん、" / "A さん：" / "A さん ..." / "Bさん、" at the start of a turn
  s = s
    .replace(
      /^\s*(?:A|B)\s*さん(?:\s*[：:、,]|\s+(?![はがをにでものとへからまで]))\s*/i,
      ""
    )
    .trim();
  return s;
}

/**
 * Strip known character speaker prefixes line-by-line for Studio TTS when users paste script lines
 * like "フー：じゃあ、時間を計って練習したほうがいいですね。"
 */
function stripKnownSpeakerPrefixesFromText(raw: string): string {
  return String(raw || "")
    .split(/\r?\n/)
    .map((line) => {
      const m = line.match(KNOWN_SPEAKER_LABEL_RE);
      return m ? m[1].trim() : line;
    })
    .join("\n")
    .trim();
}

function isTransientModelError(err: any): boolean {
  const status = Number(err?.status || err?.code || 0);
  const msg = String(err?.message || err || "");
  return (
    status === 503 ||
    status === 502 ||
    status === 504 ||
    status === 500 ||
    msg.includes("503") ||
    msg.includes("UNAVAILABLE") ||
    msg.includes("high demand") ||
    msg.includes("overloaded") ||
    msg.includes("DEADLINE_EXCEEDED") ||
    msg.includes("ECONNRESET") ||
    msg.includes("ETIMEDOUT") ||
    msg.includes("fetch failed")
  );
}

function sleepWithJitter(baseMs: number): Promise<void> {
  const jitter = Math.floor(Math.random() * 250);
  return new Promise((resolve) => setTimeout(resolve, baseMs + jitter));
}

async function synthesizeSpeechWithFallback(
  ai: GoogleGenAI,
  options: {
    text: string;
    voiceName: string;
    style: string;
    preferFlash?: boolean;
  }
): Promise<{ base64Audio: string; modelUsed: string; mimeType: string }> {
  // Always prioritize the highest TTS model (gemini-3.8-flash-tts) for studio-grade audio synthesis and stitching.
  // Falls back to gemini-3.8-flash-lite-tts if quota limit (429) or persistent unavailability is encountered.
  const candidateModels = ["gemini-3.8-flash-tts", "gemini-3.8-flash-lite-tts"];
  const skippedModels = new Set<string>();
  const maxRounds = 2;

  let lastError: any = null;
  for (let round = 0; round < maxRounds; round++) {
    if (round > 0) {
      await sleepWithJitter(900 * round);
    }

    for (const model of candidateModels) {
      if (skippedModels.has(model)) continue;

      try {
        const response = await ai.models.generateContent({
          model,
          contents: [
            {
              role: "user",
              parts: [
                {
                  text: options.text.trim(),
                  speechMetadata: {
                    style: options.style,
                  },
                } as any,
              ],
            },
          ],
          config: {
            responseModalities: ["AUDIO"],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: {
                  voiceName: options.voiceName,
                },
              },
            },
          },
        });

        const base64Audio =
          response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
        if (base64Audio) {
          const mimeType =
            response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.mimeType ||
            "audio/wav";
          return { base64Audio, modelUsed: model, mimeType };
        }
      } catch (err: any) {
        lastError = err;
        if (isApiKeyError(err)) {
          throw err;
        }
        if (isQuotaError(err) || !isTransientModelError(err)) {
          skippedModels.add(model);
        } else {
          await sleepWithJitter(300);
        }
      }
    }

    if (skippedModels.size >= candidateModels.length) {
      break;
    }
  }

  throw lastError || new Error("Không thể tạo giọng đọc với các mô hình TTS hiện tại.");
}

// Fallback models for text generation tasks when high-demand (503) spikes occur.
// Uses active Gemini 4 & 3.1 models with low thinking latency to avoid gateway timeouts.
const TEXT_FALLBACK_MODELS = [
  "gemini-4-hydrogen",
  "gemini-3.1-flash-lite",
];

async function generateWithModelFallback(
  ai: GoogleGenAI,
  requestParams: {
    contents: any;
    config?: any;
  },
  candidateModels: string[] = TEXT_FALLBACK_MODELS
): Promise<{ response: any; modelUsed: string }> {
  const maxRounds = 3;
  const skippedModels = new Set<string>();
  let lastError: any = null;

  for (let round = 0; round < maxRounds; round++) {
    if (round > 0) {
      await sleepWithJitter(round === 1 ? 900 : 1900);
    }

    for (const model of candidateModels) {
      if (skippedModels.has(model)) continue;

      try {
        const mergedConfig =
          model === "gemini-4-hydrogen"
            ? {
                ...(requestParams.config || {}),
                thinkingConfig: requestParams.config?.thinkingConfig || {
                  thinkingLevel: ThinkingLevel.LOW,
                },
              }
            : requestParams.config;

        const response = await ai.models.generateContent({
          model,
          contents: requestParams.contents,
          config: mergedConfig,
        });
        return { response, modelUsed: model };
      } catch (err: any) {
        lastError = err;
        if (isApiKeyError(err)) {
          throw err;
        }
        if (!isTransientModelError(err)) {
          // Do not retry non-transient errors (e.g. 429 quota, 404, 400) on the same model
          skippedModels.add(model);
        } else {
          await sleepWithJitter(350);
        }
      }
    }

    if (skippedModels.size >= candidateModels.length) {
      break;
    }
  }

  console.warn(
    `[ModelFallback] All candidate models unavailable after retries: ${String(
      lastError?.message || lastError || "Unknown error"
    ).slice(0, 180)}`
  );
  throw lastError || new Error("Tất cả các mô hình AI đều đang bận hoặc hạn ngạch tạm thời hết, vui lòng thử lại sau.");
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  // Allow large base64 audio payloads up to 35MB
  app.use(express.json({ limit: "35mb" }));

  // Health check endpoint
  app.get("/api/health", (_req, res) => {
    res.json({ ok: true, service: "koestudio-tts" });
  });

  // 1. Endpoint to generate Slow & Clear TTS Audio using Gemini TTS
  app.post("/api/tts/generate", async (req, res) => {
    try {
      const {
        text,
        voiceName = "Kore",
        styleInstruction,
        useFlashTts = false,
        speedRatio = 0.8,
        pronunciationOverrides,
      } = req.body;

      if (!text || typeof text !== "string" || !text.trim()) {
        return res.status(400).json({ error: "Vui lòng nhập nội dung văn bản cần đọc." });
      }

      // Strip pasted speaker prefixes (e.g., "フー：", "A さん：") so TTS never reads them as "フーさん..."
      // and normalize critical Japanese readings so TTS never misreads 日本 as にっぽん or 明日 as あす
      let normalizedTtsText = stripKnownSpeakerPrefixesFromText(text);
      const defaultPairs: Array<{ kanji: string; reading: string }> =
        Array.isArray(pronunciationOverrides) && pronunciationOverrides.length > 0
          ? pronunciationOverrides
          : [
              { kanji: "日本語", reading: "にほんご" },
              { kanji: "日本", reading: "にほん" },
              { kanji: "明日", reading: "あした" },
              { kanji: "1分", reading: "いっぷん" },
            ];

      const sortedPairs = [...defaultPairs].sort(
        (a, b) => (b.kanji?.length || 0) - (a.kanji?.length || 0)
      );
      for (const pair of sortedPairs) {
        if (pair.kanji && pair.reading) {
          normalizedTtsText = normalizedTtsText
            .split(pair.kanji)
            .join(pair.reading);
        }
      }

      const ai = getGenAI();
      const speedNum = Number(speedRatio) || 0.8;
      const speedLabel = `${speedNum.toFixed(1)}x`;

      const isKansaiStyle = /\b(kansai|osaka)\b/i.test(String(styleInstruction || ""));

      const customPaceGuidance =
        speedNum <= 0.75
          ? "Speak slowly, calmly, and distinctly at a 0.7x beginner pace with unhurried pauses between sentences."
          : speedNum <= 0.92
          ? `Speak clearly and unhurriedly at approximately ${speedLabel} speed with natural breathing and brief pauses between sentences.`
          : "Speak at a relaxed, natural 1.0x conversational pace.";

      const defaultPaceGuidance =
        speedNum <= 0.75
          ? "Speak very slowly, calmly, and distinctly at a 0.7x beginner pace, with generous, unhurried pauses between every phrase."
          : speedNum <= 0.92
          ? "Pacing: slow and clear at approximately 0.85x to 0.9x normal speaking speed with close-mic intimacy. Pause naturally after every sentence for approximately 0.6–1.0 seconds. Use slightly longer pauses of 1.2–1.5 seconds after emotional questions or meaningful statements. Slow down subtly when delivering important emotional phrases. Allow the final sentence to settle gently before ending. Do not rush the narration or connect sentences without breathing space."
          : "Speak at a relaxed, natural 1.0x conversational pace with pure, warm tone.";

      const readingGuidance = isKansaiStyle
        ? "Always pronounce 日本 as にほん (Nihon, never Nippon) and 明日 as あした (Ashita, never Asu). Follow the requested Kansai / Osaka intonation authentically (do NOT override with Tokyo pitch accent). Read the Japanese text exactly as written. Do not translate, paraphrase, omit, or add words."
        : "Always pronounce 日本 as にほん (Nihon, never Nippon) and 明日 as あした (Ashita, never Asu) with natural native standard Japanese pitch accent. Read the Japanese text exactly as written. Do not translate, paraphrase, omit, or add words. Preserve all punctuation and natural Japanese sentence rhythm.";

      const defaultClonedStyle =
        `A soft, warm, and intimate Japanese female voice in her mid-to-late twenties, suitable for a romantic Japanese storytelling series titled 「恋愛言葉」 (Renai Kotoba). Her voice is warm, natural, emotionally expressive, slightly breathy, elegant, and soothing, sounding like the narrator of a heartfelt Japanese romance movie. Maintain a soft, intimate, conversational tone, as if quietly sharing a personal love story with one listener. Avoid sounding like a news presenter, commercial announcer, anime character, or artificial voice assistant. Keep the voice emotionally sincere and understated. Express emotional nuances with subtle beauty: gentle warmth with a subtle smile for happiness; shy, hesitant innocence for first love; tender, wistful melancholia for longing; quiet vulnerability for loneliness; restrained sadness without crying or dramatic exaggeration for heartbreak; warm reassurance for hope; and peaceful reflection for deep reflections on love. Clean studio-quality voice, close-mic intimacy, consistent volume, natural breathing, minimal background noise, no echo, no reverb, no exaggerated whispering. Overall feeling: A quiet Japanese romantic film at night, warm memories, unspoken feelings, gentle longing, and the beauty of loving someone, speaking directly to the listener's heart. ${readingGuidance} ${defaultPaceGuidance}`;

      const finalStyle = styleInstruction
        ? `${styleInstruction} Clean studio quality, close-mic clarity, zero vocal fry, no echo. ${readingGuidance} ${customPaceGuidance}`
        : defaultClonedStyle;

      const { base64Audio, modelUsed, mimeType } = await synthesizeSpeechWithFallback(ai, {
        text: normalizedTtsText,
        voiceName,
        style: finalStyle,
        preferFlash: useFlashTts,
      });

      return res.json({
        success: true,
        audioBase64: base64Audio,
        mimeType,
        modelUsed,
        voiceName,
        speedRatio: speedNum,
        speedLabel,
      });
    } catch (error: any) {
      const formatted = formatGeminiError(
        error,
        "Đã xảy ra lỗi khi tạo giọng đọc. Vui lòng kiểm tra cấu hình API Key trong phần Settings > Secrets."
      );
      if (!formatted.isQuota && !formatted.isApiKeyInvalid) {
        console.error("TTS Generation Error:", error?.message || error);
      }
      return res.status(formatted.status).json({
        success: false,
        isQuotaExceeded: formatted.isQuota,
        quotaExceeded: formatted.isQuota,
        isApiKeyInvalid: formatted.isApiKeyInvalid,
        error: formatted.isQuota
          ? "Đã đạt giới hạn hạn ngạch (Quota) Gemini TTS hôm nay (Gói Free Tier giới hạn 10 lượt/ngày). Vui lòng thử lại sau thời gian làm mới (reset) hoặc nâng cấp API Key."
          : formatted.message,
      });
    }
  });

  // 2. Endpoint to Clone / Analyze an uploaded reference audio file
  app.post("/api/voice/clone-analyze", async (req, res) => {
    try {
      const { audioBase64, mimeType = "audio/mp3", customName } = req.body;

      if (!audioBase64) {
        return res.status(400).json({ error: "Thiếu dữ liệu file âm thanh mẫu." });
      }

      const ai = getGenAI();

      let transcript = "";
      try {
        const { response: transcribeResponse } = await generateWithModelFallback(
          ai,
          {
            contents: {
              parts: [
                {
                  inlineData: {
                    mimeType,
                    data: audioBase64,
                  },
                },
                {
                  text: "Transcribe this audio accurately in its original language. Return only the exact transcript text.",
                },
              ],
            },
          },
          ["gemini-3.5-transcribe", ...TEXT_FALLBACK_MODELS]
        );
        transcript = transcribeResponse.text?.trim() || "";
      } catch (transcribeError: any) {
        if (isApiKeyError(transcribeError)) {
          throw transcribeError;
        }
        // If transcription fails transiently, continue with acoustic profile analysis
      }

      // Step B: Analyze vocal characteristics, timbre, pacing, and map to best base voice & style prompt
      const { response: analysisResponse } = await generateWithModelFallback(ai, {
        contents: {
          parts: [
            {
              inlineData: {
                mimeType,
                data: audioBase64,
              },
            },
            {
              text: `Analyze this voice recording in detail to create a Voice Clone Profile for a high-quality 0.8x slow-and-clear TTS system.
Provide a JSON object with:
- profileName: A descriptive name for this cloned voice (use "${customName || ""}" if provided, otherwise generate a fitting Japanese/Vietnamese title).
- recommendedBaseVoice: Choose the closest matching Gemini TTS base voice from ONLY these 5 options: "Kore" (warm, clear female), "Zephyr" (gentle, airy female), "Puck" (bright, expressive), "Charon" (calm, deep male), "Fenrir" (resonant male).
- genderAndTimbre: Short description in Vietnamese of the voice timbre and warmth (e.g., "Nữ trầm ấm, phát âm chuẩn NHK").
- estimatedWpm: Estimated speaking rate in words/mora per minute (number).
- pauseCharacteristic: Short description in Vietnamese of how the speaker pauses between clauses and sentences.
- pitchRange: Short description (e.g., "210Hz - 265Hz · Ổn định, dịu nhẹ").
- clarityScore: Clarity rating string (e.g., "99.4% Studio Broadcast").
- stylePrompt: A detailed English style instruction for Gemini 3.8 Flash TTS speechMetadata.style that replicates this exact speaker's vocal warmth, pitch contour, calm NHK/educational narration tone, and enforces a slow, clear 0.8x pace.`,
            },
          ],
        },
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              profileName: { type: Type.STRING },
              recommendedBaseVoice: { type: Type.STRING },
              genderAndTimbre: { type: Type.STRING },
              estimatedWpm: { type: Type.NUMBER },
              pauseCharacteristic: { type: Type.STRING },
              pitchRange: { type: Type.STRING },
              clarityScore: { type: Type.STRING },
              stylePrompt: { type: Type.STRING },
            },
            required: [
              "profileName",
              "recommendedBaseVoice",
              "genderAndTimbre",
              "estimatedWpm",
              "pauseCharacteristic",
              "pitchRange",
              "clarityScore",
              "stylePrompt",
            ],
          },
        },
      });

      let analysisData: any = {};
      try {
        analysisData = JSON.parse(analysisResponse.text?.trim() || "{}");
      } catch {
        analysisData = {
          profileName: customName || "Giọng Clone Cá Nhân (0.8x)",
          recommendedBaseVoice: "Kore",
          genderAndTimbre: "Giọng đọc rõ ràng, ấm áp, truyền cảm",
          estimatedWpm: 115,
          pauseCharacteristic: "Ngắt nghỉ rõ ràng sau mỗi trợ từ và dấu câu",
          pitchRange: "215Hz – 260Hz · Cân bằng",
          clarityScore: "99.2% Studio Clear",
          stylePrompt:
            "Warm, calm, and crystal-clear narrator. Speak at a deliberate, slow, and measured 0.8x pace with crisp articulation and gentle pauses between phrases.",
        };
      }

      return res.json({
        transcript,
        profile: analysisData,
      });
    } catch (error: any) {
      const formatted = formatGeminiError(
        error,
        "Không thể phân tích file âm thanh mẫu. Vui lòng thử lại."
      );
      if (!formatted.isQuota && !formatted.isApiKeyInvalid) {
        console.error("Voice Clone Analysis Error:", error?.message || error);
      }
      return res.status(formatted.status).json({
        error: formatted.message,
      });
    }
  });

  // 3. Endpoint to format script for optimal 0.8x slow-and-clear reading (adding natural pauses / breath markers or furigana hints)
  app.post("/api/script/optimize-slow", async (req, res) => {
    try {
      const { text } = req.body;
      if (!text || typeof text !== "string") {
        return res.status(400).json({ error: "Vui lòng cung cấp văn bản." });
      }

      const ai = getGenAI();
      const { response } = await generateWithModelFallback(ai, {
        contents: `You are a Japanese and multilingual broadcast script editor for 'Mainichi 1-pun Nihongo' (0.8x slow and clear TTS).
Take the following text and optimize its punctuation and line breaks so that a TTS engine reads it slowly, clearly, and with natural breathing pauses at 0.8x speed.
Rules:
- Keep the exact wording and language intact (do NOT translate or change words).
- Add subtle commas (、 or ,) after topic markers or long clauses where a slow narrator naturally pauses.
- Separate sentences cleanly onto individual lines for clear sentence-by-sentence pacing.
- Return ONLY the optimized script text without any markdown fencing or explanation.

Input text:
${text}`,
      });

      return res.json({
        optimizedText: response.text?.trim() || text,
      });
    } catch (error: any) {
      const formatted = formatGeminiError(
        error,
        "Không thể tối ưu hóa ngắt nghỉ cho văn bản."
      );
      if (!formatted.isQuota && !formatted.isApiKeyInvalid) {
        console.error("Script Optimize Error:", error?.message || error);
      }
      return res.status(formatted.status).json({
        error: formatted.message,
      });
    }
  });

  // 4. Endpoint to generate Complete Study & Export Package:
  // - 1. Script with accurate Furigana (HTML ruby and bracket notation)
  // - 2. 5-Language Translations (English, Vietnamese, Indonesian, Nepali, Tagalog/Filipino)
  // - 3. Vocabulary List: Japanese - English (with readings and definitions)
  // - 4. Key Grammar points (Ngữ pháp trọng tâm) with explanations and script examples
  app.post("/api/script/study-package", async (req, res) => {
    try {
      const { text, title = "Bài học tiếng Nhật" } = req.body;
      if (!text || typeof text !== "string" || !text.trim()) {
        return res.status(400).json({ error: "Vui lòng cung cấp văn bản tiếng Nhật." });
      }

      const ai = getGenAI();
      const prompt = `You are a professional Japanese linguist and educational annotator.
The user has provided their OWN EXACT Japanese script below.

CRITICAL INSTRUCTION - ZERO CONTENT MODIFICATION:
1. YOU MUST NEVER REWRITE, SUMMARIZE, SIMPLIFY, REPLACE, EXPAND, OR INVENT A DIFFERENT SCRIPT!
2. You MUST keep the user's provided Japanese script 100% VERBATIM (character-by-character, word-for-word, sentence-for-sentence)!
3. Do NOT invent stories about a cafe, do NOT rewrite the topic, do NOT change the user's sentences!
4. The title of this script is: "${title}". Keep this exact title in the "title" field.

Your task is to generate a comprehensive study and export package for THIS EXACT SCRIPT with 4 key sections:

1. FURIGANA SCRIPT:
   - "furiganaScriptHtml": The USER'S EXACT SCRIPT annotated with HTML <ruby> tags: <ruby>漢字<rt>かんじ</rt></ruby>.
     Preserve all original sentences. Separate each sentence on its own line using <br/>.
     STRICT RULES FOR ACCURATE FURIGANA PLACEMENT:
     a) Annotate ONLY the Kanji characters present in the user's text! Annotate per-kanji or per-compound: <ruby>日<rt>に</rt></ruby><ruby>本<rt>ほん</rt></ruby><ruby>語<rt>ご</rt></ruby>.
     b) NEVER enclose okurigana inside <ruby>! For example:
        - CORRECT: <ruby>食<rt>た</rt></ruby>べます
        - WRONG: <ruby>食べます<rt>たべます</rt></ruby>
        - CORRECT: <ruby>行<rt>い</rt></ruby>きます
        - WRONG: <ruby>行きます<rt>いきます</rt></ruby>
        - CORRECT: <ruby>面白<rt>おもしろ</rt></ruby>い
        - WRONG: <ruby>面白い<rt>おもしろい</rt></ruby>
     c) NEVER enclose particles (は, が, を, に, で, と, へ, の, から, まで) or punctuation inside <ruby> tags!
        - CORRECT: <ruby>私<rt>わたし</rt></ruby>は<ruby>病<rt>びょう</rt></ruby><ruby>院<rt>いん</rt></ruby>に
        - WRONG: <ruby>私は病院に<rt>わたしはびょういんに</rt></ruby>
     d) Pure Kana words (ありがとう, これ, それ, あれ, です, ます, あります, ください, etc.) must NEVER have ruby!
     e) Every Kanji must have its exact Hiragana reading in context.
   - "furiganaScriptText": The exact same user script using bracket notation: 漢[かん]字[じ].
     Keep every sentence on its own line (newline \\n) matching the sentence sequence.

2. TRANSLATIONS WITH NUMBERED SENTENCES (BẢN DỊCH ĐÁNH SỐ THỨ TỰ TỪNG CÂU):
   Translate the user's EXACT sentences, matching 1-to-1:
   YOU MUST NUMBER EACH SENTENCE: [01], [02], [03]... (each sentence on a separate line) matching the exact sentence order of the user's Japanese script!
   This allows learners to cross-reference every sentence directly with the Japanese script.
   - "en": English translation of the user's sentences numbered [01], [02], [03]...
   - "vi": Vietnamese translation (Tiếng Việt) of the user's sentences numbered [01], [02], [03]...
   - "id": Indonesian translation numbered sentence-by-sentence with [01], [02]...
   - "ne": Nepali translation numbered sentence-by-sentence with [01], [02]...
   - "tl": Filipino / Tagalog translation numbered sentence-by-sentence with [01], [02]...

3. VOCABULARY: JAPANESE - ENGLISH - VIETNAMESE (LIỆT KÊ 10-20 TỪ VỰNG TRỌNG TÂM):
   Extract 10 to 20 key words or phrases that appear in the USER'S PROVIDED SCRIPT:
   - "kanji": The word from the script
   - "reading": Hiragana reading
   - "romaji": Hepburn romanization
   - "english": Clear English meaning and definition
   - "vietnamese": Vietnamese translation
   - "partOfSpeech": e.g., "Noun (Danh từ)", "Verb (Động từ)", "Adjective", etc.

4. ALL GRAMMAR STRUCTURES WITH JLPT LEVEL (LIỆT KÊ TẤT CẢ NGỮ PHÁP KÈM TRÌNH ĐỘ JLPT):
   Thoroughly scan and extract ALL grammar patterns, verb forms/conjugations, sentence patterns, connective structures (te-form, conditional tara/ba/to, passive, causative, volitional, te-shimau, te-oku, te-morau, particles nuance, expressions, etc.) present anywhere in the user's script.
   Do NOT limit to just 1 to 4 points — extract ALL identifiable grammar points in the text (e.g. 5 to 15+ patterns depending on script length, cover everything present).
   FOR EACH GRAMMAR STRUCTURE:
   - "pattern": The grammatical pattern/formula (e.g. 〜てしまう, 〜ことがある, 〜ながら, 〜ようにする, 〜たら, 〜のに, 〜はずだ, etc.)
   - "jlptLevel": The official JLPT level strictly formatted as "N5", "N4", "N3", "N2", or "N1" (or "N5-N4" if bridging).
   - "meaningEn": Meaning in English
   - "meaningVi": Meaning in Vietnamese
   - "explanation": Concise, clear explanation of how it functions in Japanese grammar, nuance, and formation rules.
   - "exampleFromScript": The exact sentence or clause from this user script where this grammar pattern appears.
   - "examples": An array of 3 to 5 illustrative example sentences for this grammar pattern:
     Each with:
     - "japanese": Natural Japanese sentence (annotated with bracket furigana for Kanji, e.g. 日本[にほん]に行[い]ったことがあります。)
     - "english": Natural English translation
     - "vietnamese": Natural Vietnamese translation

USER'S EXACT JAPANESE SCRIPT TO ANNOTATE:
"""
${text}
"""`;

      const { response: studyResponse } = await generateWithModelFallback(ai, {
        contents: prompt,
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              furiganaScriptHtml: { type: Type.STRING },
              furiganaScriptText: { type: Type.STRING },
              translations: {
                type: Type.OBJECT,
                properties: {
                  en: { type: Type.STRING },
                  vi: { type: Type.STRING },
                  id: { type: Type.STRING },
                  ne: { type: Type.STRING },
                  tl: { type: Type.STRING },
                },
                required: ["en", "vi"],
              },
              vocabulary: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    kanji: { type: Type.STRING },
                    reading: { type: Type.STRING },
                    romaji: { type: Type.STRING },
                    english: { type: Type.STRING },
                    vietnamese: { type: Type.STRING },
                    partOfSpeech: { type: Type.STRING },
                  },
                  required: ["kanji", "reading", "english", "vietnamese"],
                },
              },
              grammar: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    pattern: { type: Type.STRING },
                    jlptLevel: { type: Type.STRING },
                    meaningEn: { type: Type.STRING },
                    meaningVi: { type: Type.STRING },
                    explanation: { type: Type.STRING },
                    exampleFromScript: { type: Type.STRING },
                    examples: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          japanese: { type: Type.STRING },
                          english: { type: Type.STRING },
                          vietnamese: { type: Type.STRING },
                        },
                        required: ["japanese", "english", "vietnamese"],
                      },
                    },
                  },
                  required: ["pattern", "jlptLevel", "meaningEn", "meaningVi", "explanation"],
                },
              },
            },
            required: [
              "furiganaScriptHtml",
              "furiganaScriptText",
              "translations",
              "vocabulary",
              "grammar",
            ],
          },
        },
      });

      const responseText = studyResponse.text?.trim() || "";
      let parsed: any = {};
      if (responseText) {
        try {
          parsed = JSON.parse(responseText);
        } catch (e) {
          console.error("[StudyPackage] Failed to parse JSON response:", e);
        }
      }

      const rawHtml = parsed.furiganaScriptHtml || "";
      const rawText = parsed.furiganaScriptText || text;

      // Sanitize and perfectly position Furigana tokens using furiganaNormalizer
      let parsedTokens = parseFuriganaIntoTokens(rawHtml || rawText);
      let cleanHtml = tokensToHtml(parsedTokens) || rawHtml;
      let cleanBracketText = tokensToBracketText(parsedTokens) || rawText;

      // Double-check verbatim integrity against the user's input text:
      // Strip readings, html tags, and brackets to verify base characters
      const strippedAiBase = (cleanHtml || cleanBracketText)
        .replace(/<rt>.*?<\/rt>/g, "")
        .replace(/<[^>]+>/g, "")
        .replace(/\[.*?\]/g, "")
        .replace(/[\s\r\n\u3000]/g, "");
      const strippedUserBase = text.replace(/[\s\r\n\u3000]/g, "");

      // If the AI deviated or rewrote any sentences, immediately enforce the user's exact text
      if (strippedAiBase !== strippedUserBase && strippedUserBase.length > 0) {
        console.warn("[StudyPackage] AI script base differed from user text. Enforcing verbatim user script with accurate Furigana injection.");
        const annotatedText = injectFuriganaIntoText(text);
        parsedTokens = parseFuriganaIntoTokens(annotatedText);
        cleanHtml = tokensToHtml(parsedTokens);
        cleanBracketText = tokensToBracketText(parsedTokens);
      }

      return res.json({
        success: true,
        title: title || parsed.title || "Japanese Lesson Script",
        furiganaScriptHtml: cleanHtml,
        furiganaScriptText: cleanBracketText,
        translations: parsed.translations || { en: "", vi: "", id: "", ne: "", tl: "" },
        vocabulary: Array.isArray(parsed.vocabulary) ? parsed.vocabulary : [],
        grammar: Array.isArray(parsed.grammar) ? parsed.grammar : [],
      });
    } catch (error: any) {
      const formatted = formatGeminiError(
        error,
        "Không thể tạo bộ kịch bản và tài liệu học tập."
      );
      if (!formatted.isQuota && !formatted.isApiKeyInvalid) {
        console.error("Study Package Generation Error:", error?.message || error);
      }
      return res.status(formatted.status).json({ error: formatted.message });
    }
  });
  // ========================================================
  // 5. DIALOGUE SYSTEM ENDPOINTS (毎日の日本語会話 — 2 Nhân Vật)
  // ========================================================

  // Helper to extract raw PCM chunk from a RIFF WAV buffer
  function extractPcmFromWav(wavBuffer: Buffer): { sampleRate: number; numChannels: number; pcmData: Buffer } {
    if (wavBuffer.length < 44 || wavBuffer.toString("ascii", 0, 4) !== "RIFF") {
      return { sampleRate: 24000, numChannels: 1, pcmData: wavBuffer };
    }
    let offset = 12;
    let sampleRate = 24000;
    let numChannels = 1;
    let pcmData = Buffer.alloc(0);

    while (offset < wavBuffer.length - 8) {
      const chunkId = wavBuffer.toString("ascii", offset, offset + 4);
      const chunkSize = wavBuffer.readUInt32LE(offset + 4);
      if (chunkId === "fmt ") {
        numChannels = wavBuffer.readUInt16LE(offset + 10);
        sampleRate = wavBuffer.readUInt32LE(offset + 12);
      } else if (chunkId === "data") {
        pcmData = Buffer.from(wavBuffer.subarray(offset + 8, offset + 8 + chunkSize));
        break;
      }
      offset += 8 + chunkSize;
    }
    return { sampleRate, numChannels, pcmData };
  }

  // Helper to wrap raw 16-bit PCM buffer with a standard 44-byte RIFF WAV header
  function createWavBuffer(pcmBuffer: Buffer, sampleRate = 24000, numChannels = 1, bitsPerSample = 16): Buffer {
    const byteRate = sampleRate * numChannels * (bitsPerSample / 8);
    const blockAlign = numChannels * (bitsPerSample / 8);
    const dataSize = pcmBuffer.length;
    const header = Buffer.alloc(44);

    header.write("RIFF", 0);
    header.writeUInt32LE(36 + dataSize, 4);
    header.write("WAVE", 8);
    header.write("fmt ", 12);
    header.writeUInt32LE(16, 16);
    header.writeUInt16LE(1, 20); // PCM format
    header.writeUInt16LE(numChannels, 22);
    header.writeUInt32LE(sampleRate, 24);
    header.writeUInt32LE(byteRate, 28);
    header.writeUInt16LE(blockAlign, 32);
    header.writeUInt16LE(bitsPerSample, 34);
    header.write("data", 36);
    header.writeUInt32LE(dataSize, 40);

    return Buffer.concat([header, pcmBuffer]);
  }

  // Helper to upsample 24kHz 16-bit mono PCM to 48kHz Studio Master via 6-point Catmull-Rom cubic interpolation
  function upsamplePcm24kTo48k(pcm24k: Buffer): Buffer {
    const numSamplesIn = Math.floor(pcm24k.length / 2);
    const numSamplesOut = numSamplesIn * 2;
    const pcm48k = Buffer.alloc(numSamplesOut * 2);

    const inSamples = new Int16Array(pcm24k.buffer as ArrayBuffer, pcm24k.byteOffset, numSamplesIn);
    const outSamples = new Int16Array(pcm48k.buffer as ArrayBuffer, pcm48k.byteOffset, numSamplesOut);

    for (let i = 0; i < numSamplesIn; i++) {
      outSamples[2 * i] = inSamples[i];
      const p0 = i > 0 ? inSamples[i - 1] : inSamples[0];
      const p1 = inSamples[i];
      const p2 = i < numSamplesIn - 1 ? inSamples[i + 1] : inSamples[numSamplesIn - 1];
      const p3 = i < numSamplesIn - 2 ? inSamples[i + 2] : p2;
      const interp = Math.round((-p0 + 9 * p1 + 9 * p2 - p3) / 16);
      outSamples[2 * i + 1] = Math.max(-32768, Math.min(32767, interp));
    }
    return pcm48k;
  }

  // 5A. Auto-suggest realistic Partner B based on Topic & Setting
  app.post("/api/dialogue/auto-partner", async (req, res) => {
    try {
      const { topic = "朝のあいさつ", setting = "", level = "N4" } = req.body;
      const ai = getGenAI();

      const prompt = `You are a Japanese screenplay and language curriculum designer.
For the daily Japanese conversation series '毎日の日本語会話', the main character is fixed:
- Phu (フー): 37-year-old Vietnamese man living and working in Kyoto, friendly, sincere, speaking comfortable everyday Japanese.

Given:
- Topic: "${topic}"
- Setting: "${setting || "Kyoto, Japan"}"
- JLPT Level: ${level}

Propose the ideal Japanese conversational partner (Character B).
Consider realistic Kyoto daily scenarios: coworker, friend, bank teller, convenience store clerk, hospital receptionist, neighbor, station staff, etc.
Provide a JSON response with:
- name: Japanese surname or job title (in Kanji/Katakana, e.g. 田中, 佐藤, 店員, 駅員, 医師)
- gender: "male" or "female"
- age: realistic age number (e.g. 28, 35, 42)
- role: role description in Vietnamese (e.g. "Đồng nghiệp cùng phòng", "Nhân viên quầy ngân hàng", "Bạn thân người Nhật", "Hàng xóm tại Kyoto")
- personality: personality description in Vietnamese (e.g. "Nhiệt tình, chu đáo, cởi mở")
- speechStyle: "casual" (thân mật) or "polite" (lịch sự desu/masu) or "keigo" (kính ngữ chuẩn)
- voiceName: choose from "Puck" (for bright casual male), "Charon" (for calm mature male), "Kore" (for warm clear female), or "Zephyr" (for gentle airy female)
- speed: 0.90 or 0.95 (recommended speaking speed)`;

      const { response } = await generateWithModelFallback(ai, {
        contents: prompt,
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              name: { type: Type.STRING },
              gender: { type: Type.STRING },
              age: { type: Type.NUMBER },
              role: { type: Type.STRING },
              personality: { type: Type.STRING },
              speechStyle: { type: Type.STRING },
              voiceName: { type: Type.STRING },
              speed: { type: Type.NUMBER },
            },
            required: ["name", "gender", "age", "role", "personality", "speechStyle", "voiceName", "speed"],
          },
        },
      });

      const parsed = JSON.parse(response.text?.trim() || "{}");
      return res.json({
        name: parsed.name || "田中",
        gender: parsed.gender === "female" ? "female" : "male",
        age: parsed.age || 32,
        role: parsed.role || "Đồng nghiệp người Nhật",
        personality: parsed.personality || "Thân thiện, cởi mở, chu đáo",
        speechStyle: parsed.speechStyle || "polite",
        voiceName: parsed.voiceName || (parsed.gender === "female" ? "Kore" : "Puck"),
        speed: parsed.speed || (parsed.gender === "female" ? 0.90 : 0.95),
      });
    } catch (error: any) {
      const formatted = formatGeminiError(
        error,
        "Không thể tự động gợi ý nhân vật đối thoại."
      );
      if (!formatted.isQuota && !formatted.isApiKeyInvalid) {
        console.error("Auto Partner Error:", error?.message || error);
      }
      return res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 5B. Generate Full 2-Character Dialogue
  app.post("/api/dialogue/generate", async (req, res) => {
    try {
      const {
        episode = 1,
        topic = "朝のあいさつ",
        level = "N4",
        duration_seconds = 60,
        setting = "Cổng công ty tại Kyoto vào buổi sáng",
        goals = "Chào hỏi và thăm hỏi công việc đầu ngày",
        characterB,
      } = req.body;

      const ai = getGenAI();

      const partnerName = characterB?.name || "田中";
      const partnerGender = characterB?.gender || "male";
      const partnerAge = characterB?.age || 32;
      const partnerRole = characterB?.role || "Đồng nghiệp";
      const partnerPersonality = characterB?.personality || "Thân thiện, cởi mở";
      const partnerSpeechStyle = characterB?.speechStyle || "polite";
      const partnerDialectTier = characterB?.dialectTier || "CHUẨN";

      const partnerDialectInstruction =
        partnerDialectTier === "KANSAI MẠNH"
          ? "DIALECT (KANSAI MẠNH — Full Osaka/Kansai-ben): Partner speaks authentic, hearty Osaka/Kansai dialect naturally (e.g., せやな, ほんま, やで, よろしゅうな, 〜へん, 〜やん) while remaining warm and clear for a Japanese learner."
          : partnerDialectTier === "KANSAI VỪA"
          ? "DIALECT (KANSAI VỪA — Casual Kansai): Partner uses natural, friendly Osaka/Kansai casual endings (such as やで, な, やん, ほんま) while staying easy to follow."
          : partnerDialectTier === "KANSAI NHẸ"
          ? "DIALECT (KANSAI NHẸ — Light Kansai flavor): Partner speaks mostly standard polite/business Japanese with subtle Kansai warmth and an occasional natural やで ending."
          : "DIALECT (CHUẨN — Standard Japanese): Partner speaks clean standard Japanese (no dialect).";

      const effectiveSetting =
        setting && setting.trim().length > 0
          ? setting.trim()
          : `Không gian đời thường tại vùng Kansai (Osaka / Kyoto) liên quan trực tiếp đến chủ đề "${topic}"`;
      const effectiveGoals =
        goals && goals.trim().length > 0
          ? goals.trim()
          : `Giao tiếp tiếng Nhật trình độ ${level} thực tế, tự nhiên giữa Phú và ${partnerName} (${partnerRole})`;

      const targetTurnCount = duration_seconds >= 120 ? 18 : 12;
      const maxTurnCount = duration_seconds >= 120 ? 24 : 16;

      const prompt = `You are a professional Japanese language educator and screenwriter for the series '毎日の日本語会話' (Daily Japanese Conversation, set in the Kansai / Osaka / Kyoto region of Japan).

TASK:
Write a natural, authentic Japanese dialogue between EXACTLY TWO CHARACTERS:
1. "Phu" (フー): 37-year-old Vietnamese man living and working in Kansai, Japan. Friendly, hardworking, sincere. Phu ALWAYS speaks clear, careful STANDARD Japanese only (no Kansai dialect). IMPORTANT: Always write Phu's Japanese name strictly as フー (e.g. フーさん, フー様) — NEVER write プー.
2. "Partner" (${partnerName}): Japanese ${partnerGender}, ${partnerAge} years old. Role: ${partnerRole}. Personality: ${partnerPersonality}. Speech Style: ${partnerSpeechStyle} (${partnerSpeechStyle === "casual" ? "thân mật / タメ口" : partnerSpeechStyle === "keigo" ? "kính ngữ / 敬語・丁寧語" : "lịch sự / です・ます"}). ${partnerDialectInstruction}

PARAMETERS:
- Serial: 毎日の日本語会話
- Episode: ${episode}
- Topic: "${topic}"
- Setting: "${effectiveSetting}"
- Communication Goal: "${effectiveGoals}"
- JLPT Level: ${level} (Strictly fit the grammar, syntax, and vocabulary to JLPT ${level} while retaining native naturalness and authentic Kansai setting).
- Dialogue Length: Generate between ${targetTurnCount} and ${maxTurnCount} turns (target approx ${duration_seconds} seconds when spoken at 0.80x–0.90x pace).
- NO THIRD CHARACTERS. Only "Phu" and "Partner".
- CRITICAL FORMATTING RULE: Put ONLY the spoken Japanese utterance in each item's "text" field. NEVER include speaker labels, prefixes, or colons (such as "フー：", "A：", "Aさん：", "B：", "Phu:", "Partner:", "${partnerName}：") inside "text".
- CRITICAL NAMING RULE: NEVER use placeholder labels like "Aさん" or "Bさん" anywhere in the dialogue. Phu MUST NEVER refer to himself as "Aさん" or "フーさん" at the start of his line. Use actual character names naturally only when addressing the other person.
- Realistic flow: natural opening/greeting, authentic aizuchi / reactions, organic back-and-forth exchange without repetitive filler, and a satisfying polite closing.
- Every turn must have an accurate, natural Vietnamese translation (translationVi).
- AUTOMATIC CONTEXT GENERATION: In the returned JSON, provide a refined, vivid "setting" (in Vietnamese, set in Osaka / Kyoto / Kansai) and clear "goals" (in Vietnamese) that seamlessly fit this specific topic and character.

Provide your response in strictly structured JSON matching the provided schema.`;

      const { response } = await generateWithModelFallback(ai, {
        contents: prompt,
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              setting: { type: Type.STRING },
              goals: { type: Type.STRING },
              dialogue: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    speaker: { type: Type.STRING }, // strictly "Phu" or "Partner"
                    text: { type: Type.STRING },
                    translationVi: { type: Type.STRING },
                  },
                  required: ["speaker", "text", "translationVi"],
                },
              },
            },
            required: ["title", "setting", "goals", "dialogue"],
          },
        },
      });

      const parsed = JSON.parse(response.text?.trim() || "{}");
      const turns = Array.isArray(parsed.dialogue)
        ? parsed.dialogue.map((item: any, idx: number) => ({
            id: `turn-${Date.now()}-${idx + 1}`,
            speaker: item.speaker === "Partner" ? "Partner" : "Phu",
            text: stripDialogueSpeakerPrefix(
              String(item.text || "").trim().replace(/プー/g, "フー"),
              [partnerName, "フー", "Phu", "Partner", "A", "B"]
            ),
            translationVi: String(item.translationVi || "").trim(),
          }))
        : [];

      return res.json({
        success: true,
        episode: Number(episode) || 1,
        serialName: "毎日の日本語会話",
        title: parsed.title || topic,
        level,
        duration_seconds: Number(duration_seconds) || 60,
        setting: parsed.setting || setting,
        goals: parsed.goals || goals,
        characters: [
          {
            id: "Phu",
            name: "フー",
            voice: "male",
            speed: 0.90,
            voiceName: "Charon",
          },
          {
            id: "Partner",
            name: partnerName,
            voice: partnerGender,
            role: partnerRole,
            speed: characterB?.speed || (partnerGender === "female" ? 0.90 : 0.95),
            voiceName: characterB?.voiceName || (partnerGender === "female" ? "Kore" : "Puck"),
          },
        ],
        dialogue: turns,
      });
    } catch (error: any) {
      const formatted = formatGeminiError(
        error,
        "Không thể tạo hội thoại 2 nhân vật."
      );
      if (!formatted.isQuota && !formatted.isApiKeyInvalid) {
        console.error("Dialogue Generation Error:", error?.message || error);
      }
      return res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 5B2. Import and Analyze Raw Dialogue Script (Auto-detect Characters, Setting, JLPT level and Translate)
  app.post("/api/dialogue/import-script", async (req, res) => {
    try {
      const { rawScript, preferredGender } = req.body;
      if (!rawScript || typeof rawScript !== "string" || !rawScript.trim()) {
        return res.status(400).json({ error: "Vui lòng nhập nội dung đoạn hội thoại." });
      }

      // 1. Quick Local Parse of Raw Dialogue
      const rawLines = rawScript
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter((l) => l.length > 0);

      // Clean any trailing Vietnamese instruction prompts like "việc của bạn là..." from raw lines
      const cleanedRawLines = rawLines.map((line) => {
        return line.replace(/\s*(việc của bạn là.*|bạn hãy.*|hãy chọn.*)$/i, "").trim();
      }).filter((l) => l.length > 0);

      const localTurns: Array<{ speakerName: string; text: string }> = [];
      const speakerSet = new Set<string>();

      for (const line of cleanedRawLines) {
        const match = line.match(/^\s*(?:[-•*・]\s*)?([^：:\n\r]{1,20}?)\s*[：:]\s*(?!\d)(.+)$/);
        if (match) {
          const spk = match[1].trim();
          let txt = match[2].trim();
          txt = txt.replace(/\s*(việc của bạn là.*|bạn hãy.*|hãy chọn.*)$/i, "").trim();
          localTurns.push({ speakerName: spk, text: stripDialogueSpeakerPrefix(txt, [spk]) });
          speakerSet.add(spk);
        }
      }

      // Try to identify Phu and Partner from speakerSet
      let detectedPartnerName = "田中";
      const speakers = Array.from(speakerSet);
      for (const spk of speakers) {
        if (!/^(フー|プー|phu|phú|fu|a|a\s*さん)$/i.test(spk)) {
          detectedPartnerName = spk;
          break;
        }
      }

      const ai = getGenAI();
      const genderInstruction = preferredGender === "female"
        ? `\nCRITICAL GENDER SPECIFICATION:\nThe conversational partner (${detectedPartnerName}) MUST have gender "female" with voiceName "Kore", speed 0.90, role "Đồng nghiệp nữ" or appropriate female role. Make sure the Japanese tone and Vietnamese translations reflect this female speaker.`
        : preferredGender === "male"
        ? `\nCRITICAL GENDER SPECIFICATION:\nThe conversational partner (${detectedPartnerName}) MUST have gender "male" with voiceName "Puck", speed 0.95, role "Đồng nghiệp nam".`
        : "";

      const prompt = `You are an expert Japanese linguist and script director for the daily Japanese learning series '毎日の日本語会話' (Kyoto, Japan).

TASK:
Analyze the following raw Japanese dialogue script provided by the user.

RAW SCRIPT:
\"\"\"
${cleanedRawLines.join("\n")}
\"\"\"

IMPORTANT NOTE:
If the user provided any instructions or commentary in Vietnamese (such as 'việc của bạn là chọn nhân vật ạ' or extra notes), completely ignore them as dialogue content. Extract ONLY the legitimate Japanese dialogue turns between the two characters.${genderInstruction}

INSTRUCTIONS:
1. IDENTIFY THE TWO CHARACTERS:
   - One character is Phu (written as フー, Phu, Phú, or legacy プー — the 37-year-old Vietnamese learner in Kyoto).
     Map this character to id "Phu", name "フー".
   - The other character is the conversational partner (e.g., 田中, 佐藤, 鈴木, 山田, 店員, etc.).
     Determine:
     * name: the Japanese name as written in the script (e.g. "${detectedPartnerName}")
     * gender: ${preferredGender === "female" ? '"female"' : preferredGender === "male" ? '"male"' : '"male" or "female" (infer from Japanese name, honorifics, sentence endings, or common conventions. If inviting on a casual weekend outing to Arashiyama, "female" is common)'}
     * age: approximate age in years (number between 20 and 60, e.g. 28)
     * role: Vietnamese description of their role (e.g. "Đồng nghiệp nữ", "Đồng nghiệp", "Bạn bè", "Nhân viên", etc.)
     * personality: Vietnamese description of personality (e.g. "Thân thiện, cởi mở, nhiệt tình")
     * speechStyle: "casual" (タメ口), "polite" (です/ます), or "keigo" (敬語)
     * voiceName: "Puck" if male (Giọng 2), "Kore" if female (Giọng 3)
     * speed: 0.95 for male, 0.90 for female

2. INFER METADATA:
   * title: concise Japanese title for this lesson (e.g. "週末の嵐山観光の約束")
   * level: JLPT level matching the grammar and vocabulary used ("N5", "N4", "N3", or "N2")
   * setting: realistic Kyoto setting in Vietnamese (e.g. "Văn phòng làm việc tại Kyoto trước giờ nghỉ cuối tuần")
   * goals: communication goal in Vietnamese (e.g. "Hỏi thăm dự định cuối tuần và hẹn cùng đi tham quan Arashiyama")

3. PARSE EVERY SINGLE DIALOGUE TURN IN EXACT ORDER:
   * For each line/turn, determine speaker: "Phu" (if Phu/フー/プー) or "Partner" (if the other person).
   * Clean the Japanese text (remove any speaker prefix like '田中：' or 'フー：' or 'プー:' and any non-dialogue notes).
   * Provide an accurate, natural Vietnamese translation for each turn (translationVi).

Return strictly structured JSON adhering to the specified schema.`;

      let parsed: any = null;
      try {
        const { response } = await generateWithModelFallback(ai, {
          contents: prompt,
          config: {
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                level: { type: Type.STRING },
                setting: { type: Type.STRING },
                goals: { type: Type.STRING },
                partnerCharacter: {
                  type: Type.OBJECT,
                  properties: {
                    name: { type: Type.STRING },
                    gender: { type: Type.STRING },
                    age: { type: Type.NUMBER },
                    role: { type: Type.STRING },
                    personality: { type: Type.STRING },
                    speechStyle: { type: Type.STRING },
                    voiceName: { type: Type.STRING },
                    speed: { type: Type.NUMBER },
                  },
                  required: ["name", "gender", "age", "role", "personality", "speechStyle"],
                },
                dialogue: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      speaker: { type: Type.STRING },
                      text: { type: Type.STRING },
                      translationVi: { type: Type.STRING },
                    },
                    required: ["speaker", "text", "translationVi"],
                  },
                },
              },
              required: ["title", "level", "setting", "goals", "partnerCharacter", "dialogue"],
            },
          },
        });
        parsed = JSON.parse(response.text?.trim() || "{}");
      } catch (err: any) {
        if (isApiKeyError(err)) {
          throw err;
        }
        if (localTurns.length === 0) {
          throw err;
        }
      }

      // If AI succeeded
      if (parsed && Array.isArray(parsed.dialogue) && parsed.dialogue.length > 0) {
        const partner = parsed.partnerCharacter || {};
        const isFemale = preferredGender === "female"
          ? true
          : preferredGender === "male"
          ? false
          : partner.gender === "female";

        const turns = parsed.dialogue.map((item: any, idx: number) => ({
          id: `turn-import-${Date.now()}-${idx + 1}`,
          speaker: item.speaker === "Partner" ? "Partner" : "Phu",
          text: stripDialogueSpeakerPrefix(
            String(item.text || "").trim().replace(/プー/g, "フー"),
            [partner.name || detectedPartnerName, "フー", "Phu", "Partner", "A", "B"]
          ),
          translationVi: String(item.translationVi || "").trim(),
        }));

        let roleText = partner.role || (isFemale ? "Đồng nghiệp nữ" : "Đồng nghiệp nam");
        if (isFemale && !roleText.includes("nữ")) {
          roleText = roleText.replace(/nam/i, "").trim() + " nữ";
        }

        return res.json({
          success: true,
          title: parsed.title || "Hội thoại tiếng Nhật",
          level: ["N5", "N4", "N3", "N2"].includes(parsed.level) ? parsed.level : "N4",
          setting: parsed.setting || "Thành phố Kyoto, Nhật Bản",
          goals: parsed.goals || "Giao tiếp tiếng Nhật đời sống hằng ngày",
          partnerCharacter: {
            name: partner.name || detectedPartnerName,
            gender: isFemale ? "female" : "male",
            age: Number(partner.age) || (isFemale ? 28 : 32),
            role: roleText.trim(),
            personality: partner.personality || "Thân thiện, chu đáo",
            speechStyle: partner.speechStyle || "polite",
            voiceName: isFemale ? "Kore" : "Puck",
            speed: Number(partner.speed) || (isFemale ? 0.90 : 0.95),
          },
          dialogue: turns,
        });
      }

      // Local Regex Fallback (in case of total API spike)
      if (localTurns.length > 0) {
        const fallbackTurns = localTurns.map((lt, idx) => {
          const isPhu = /^(フー|プー|phu|phú|fu)$/i.test(lt.speakerName);
          return {
            id: `turn-local-${Date.now()}-${idx + 1}`,
            speaker: isPhu ? "Phu" : "Partner",
            text: lt.text,
            translationVi: lt.text,
          };
        });

        const isFemale = preferredGender === "female";

        return res.json({
          success: true,
          title: `Hội thoại cùng ${detectedPartnerName}`,
          level: "N4",
          setting: "Văn phòng làm việc tại Kyoto",
          goals: `Trò chuyện giao tiếp tự nhiên cùng ${detectedPartnerName}`,
          partnerCharacter: {
            name: detectedPartnerName,
            gender: isFemale ? "female" : "male",
            age: isFemale ? 28 : 32,
            role: isFemale ? "Đồng nghiệp nữ" : "Đồng nghiệp người Nhật",
            personality: isFemale ? "Thân thiện, chu đáo, nhiệt tình" : "Thân thiện, cởi mở",
            speechStyle: "polite",
            voiceName: isFemale ? "Kore" : "Puck",
            speed: isFemale ? 0.90 : 0.95,
          },
          dialogue: fallbackTurns,
        });
      }

      return res.status(400).json({ error: "Không tìm thấy lượt thoại hợp lệ trong văn bản." });
    } catch (error: any) {
      const formatted = formatGeminiError(
        error,
        "Không thể phân tích đoạn kịch bản."
      );
      if (!formatted.isQuota && !formatted.isApiKeyInvalid) {
        console.error("Import Script Error:", error?.message || error);
      }
      return res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 5C. Regenerate a Single Dialogue Turn in Context
  app.post("/api/dialogue/regenerate-turn", async (req, res) => {
    try {
      const { topic, level, setting, characterB, dialogue, targetIndex } = req.body;
      if (!Array.isArray(dialogue) || targetIndex === undefined || !dialogue[targetIndex]) {
        return res.status(400).json({ error: "Dữ liệu lượt thoại không hợp lệ." });
      }

      const turn = dialogue[targetIndex];
      const speaker = turn.speaker;
      const speakerName = speaker === "Phu" ? "フー (Phú - 37T)" : `${characterB?.name || "相手"} (${characterB?.role || "Đối thoại"})`;
      const prevTurns = dialogue.slice(Math.max(0, targetIndex - 2), targetIndex);
      const nextTurns = dialogue.slice(targetIndex + 1, Math.min(dialogue.length, targetIndex + 3));

      const ai = getGenAI();
      const prompt = `You are a Japanese dialogue editor for the series '毎日の日本語会話' (JLPT ${level || "N4"}).
Topic: "${topic || "Hội thoại"}"
Setting: "${setting || "Kyoto"}"

CONTEXT:
Previous lines:
${prevTurns.map((t: any) => `${t.speaker === "Phu" ? "フー" : characterB?.name || "相手"}: ${t.text}`).join("\n") || "(Bắt đầu hội thoại)"}

TARGET LINE TO REWRITE:
Speaker: ${speakerName} (Current: "${turn.text}")

Next lines:
${nextTurns.map((t: any) => `${t.speaker === "Phu" ? "フー" : characterB?.name || "相手"}: ${t.text}`).join("\n") || "(Kết thúc hội thoại)"}

Rewrite this single turn to be natural, fresh, realistic, and smoothly connected with the preceding and succeeding turns.
Always write Phu's Japanese name strictly as フー (e.g. フーさん), NEVER プー.
CRITICAL: Output ONLY the spoken sentence in "text". NEVER include speaker prefixes/colons like "フー：", "A：", "Aさん：", or "${characterB?.name || ""}：".
Fit JLPT ${level || "N4"} vocabulary and the speaker's style. Provide a Japanese sentence and its Vietnamese translation.`;

      const { response } = await generateWithModelFallback(ai, {
        contents: prompt,
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              text: { type: Type.STRING },
              translationVi: { type: Type.STRING },
            },
            required: ["text", "translationVi"],
          },
        },
      });

      const parsed = JSON.parse(response.text?.trim() || "{}");
      return res.json({
        success: true,
        text: stripDialogueSpeakerPrefix(
          String(parsed.text || turn.text).replace(/プー/g, "フー"),
          [characterB?.name || "", "フー", "Phu", "Partner", "A", "B"]
        ),
        translationVi: parsed.translationVi || turn.translationVi,
      });
    } catch (error: any) {
      const formatted = formatGeminiError(
        error,
        "Không thể tạo lại lượt thoại này."
      );
      if (!formatted.isQuota && !formatted.isApiKeyInvalid) {
        console.error("Regenerate Turn Error:", error?.message || error);
      }
      return res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 5D. Synthesize Single Turn Audio (Google TTS / Gemini 3.8 Flash TTS)
  app.post("/api/dialogue/synthesize-turn", async (req, res) => {
    try {
      const { text, speaker = "Phu", voiceName = "Charon", speedRatio = 0.90, styleInstruction } = req.body;
      if (!text || typeof text !== "string" || !text.trim()) {
        return res.status(400).json({ error: "Nội dung lượt thoại trống." });
      }

      const ai = getGenAI();
      const cleanedTurnText = stripDialogueSpeakerPrefix(text, ["フー", "Phu", "Partner", "A", "B"]);
      if (!cleanedTurnText) {
        return res.status(400).json({ error: "Nội dung lượt thoại trống." });
      }
      const isKansaiTurn = /\b(kansai|osaka)\b/i.test(String(styleInstruction || ""));
      const readingGuidance = isKansaiTurn
        ? "Always pronounce 日本 as にほん (Nihon) and 明日 as あした (Ashita). Follow the requested Kansai / Osaka intonation authentically. Read ONLY the spoken sentence cleanly; NEVER speak any character name, speaker label, or metadata aloud."
        : "Always pronounce 日本 as にほん (Nihon) and 明日 as あした (Ashita) with natural native standard Japanese pitch accent. Read ONLY the spoken sentence cleanly; NEVER speak any character name, speaker label, or metadata aloud.";

      const finalStyle = styleInstruction
        ? `${styleInstruction} Speaking pace: ${Number(speedRatio) || 0.8}x. Clean studio quality, close-mic clarity. ${readingGuidance}`
        : speaker === "Phu"
        ? `Japanese male voice, 37 years old, Vietnamese resident in Kansai speaking standard Japanese. Warm, calm, natural conversational delivery at ${speedRatio}x speed. ${readingGuidance}`
        : `Natural Japanese conversational partner, lively, clear, and authentic at ${speedRatio}x speed. ${readingGuidance}`;

      const { base64Audio, modelUsed } = await synthesizeSpeechWithFallback(ai, {
        text: cleanedTurnText,
        voiceName,
        style: finalStyle,
      });

      const wavBuffer = Buffer.from(base64Audio, "base64");
      const { sampleRate, pcmData } = extractPcmFromWav(wavBuffer);
      const durationSeconds = pcmData.length / (sampleRate * 2);

      return res.json({
        success: true,
        audioBase64: base64Audio,
        modelUsed,
        durationSeconds: Math.round(durationSeconds * 100) / 100,
      });
    } catch (error: any) {
      const formatted = formatGeminiError(
        error,
        "Không thể tạo âm thanh cho lượt thoại này."
      );
      if (!formatted.isQuota && !formatted.isApiKeyInvalid) {
        console.error("Synthesize Turn Error:", error?.message || error);
      }
      return res.status(formatted.status).json({
        success: false,
        quotaExceeded: formatted.isQuota,
        isQuotaExceeded: formatted.isQuota,
        isApiKeyInvalid: formatted.isApiKeyInvalid,
        error: formatted.isQuota
          ? "Đã đạt giới hạn hạn ngạch (Quota) Gemini TTS hôm nay (Gói Free Tier giới hạn 10 lượt/ngày). Không thể tạo âm thanh TTS cho lượt thoại này. Vui lòng thử lại sau chu kỳ làm mới hạn ngạch."
          : formatted.message,
      });
    }
  });

  // 5E. Synthesize Full Multi-Speaker Dialogue Audio with Seamless Concatenation & Turn Timing
  app.post("/api/dialogue/synthesize-full", async (req, res) => {
    try {
      const { dialogue, characterA, characterB, sampleRate: requestedSampleRate } = req.body;
      const targetSampleRate = Number(requestedSampleRate) === 24000 ? 24000 : 48000;
      if (!Array.isArray(dialogue) || dialogue.length === 0) {
        return res.status(400).json({ error: "Không có lượt thoại nào để tạo âm thanh." });
      }

      const ai = getGenAI();

      const phuVoice = characterA?.voiceName || "Charon";
      const phuSpeed = characterA?.speed || 0.90;
      const phuStyle =
        characterA?.stylePrompt ||
        "Japanese male voice, 37 years old. Native-level natural Japanese pronunciation with a standard Japanese accent. Warm, friendly, calm, and approachable tone. Speak at a moderate-slow pace (0.90x) with clear articulation, natural intonation, and realistic conversational rhythm. Sound like a Vietnamese man who has lived and worked in Kyoto for several years.";

      const partnerVoice = characterB?.voiceName || (characterB?.gender === "female" ? "Kore" : "Puck");
      const partnerSpeed = characterB?.speed || (characterB?.gender === "female" ? 0.90 : 0.95);
      const partnerStyle =
        characterB?.stylePrompt ||
        (characterB?.gender === "female"
          ? "Japanese female voice, 25-35 years old. Warm, clear, gentle, and friendly voice with a soft, natural timbre. Natural conversational rhythm, polite or friendly Japanese."
          : "Japanese male voice, 30-40 years old. Bright, friendly, relaxed, and expressive conversational tone. Coworker or friend talking casually in everyday life.");

      const getSpeakerReadingGuidance = (styleText: string) =>
        /\b(kansai|osaka)\b/i.test(String(styleText || ""))
          ? "Always pronounce 日本 as にほん (Nihon) and 明日 as あした (Ashita). Follow the requested Kansai / Osaka intonation authentically. Read ONLY the spoken line cleanly; NEVER read or pronounce any character name, speaker tag, or metadata aloud."
          : "Always pronounce 日本 as にほん (Nihon) and 明日 as あした (Ashita) with natural native standard Japanese pitch accent. Read ONLY the spoken line cleanly; NEVER read or pronounce any character name, speaker tag, or metadata aloud.";

      const phuReadingGuidance = getSpeakerReadingGuidance(phuStyle);
      const partnerReadingGuidance = getSpeakerReadingGuidance(partnerStyle);
      const partnerNameForStrip = String(characterB?.name || "").trim();

      const normalizeDialogueText = (rawText: string) =>
        stripDialogueSpeakerPrefix(String(rawText || ""), [
          partnerNameForStrip,
          "フー",
          "Phu",
          "Partner",
          "A",
          "B",
        ])
          .split("日本語")
          .join("にほんご")
          .split("日本")
          .join("にほん")
          .split("明日")
          .join("あした");

      // Check if every turn already has cached audio
      const allTurnsCached = dialogue.every(
        (t: any) => typeof t.audioBase64 === "string" && t.audioBase64.length > 100
      );

      // Prefer 1-request native 2-speaker synthesis on gemini-3.8-flash-tts:
      // dramatically faster (~10-15s vs 60-120s, preventing gateway timeouts / "Failed to fetch")
      // and consumes only 1 TTS quota call instead of 12-24 calls.
      let fullPcm24k: Buffer | null = null;
      let turnTimings: Array<{ id: string; startSec: number; endSec: number }> = [];
      let modelUsed = "gemini-3.8-flash-tts";

      const hasPhu = dialogue.some((t: any) => t.speaker === "Phu");
      const hasPartner = dialogue.some((t: any) => t.speaker !== "Phu");

      if (!allTurnsCached && hasPhu && hasPartner) {
        try {
          const multiSpeakerParts = dialogue.map((turn: any) => {
            const isPhu = turn.speaker === "Phu";
            const speakerTag = isPhu ? "Phu" : "Partner";
            const style = isPhu
              ? `${phuStyle} Speaking pace: ${phuSpeed}x. ${phuReadingGuidance}`
              : `${partnerStyle} Speaking pace: ${partnerSpeed}x. ${partnerReadingGuidance}`;
            return {
              text: normalizeDialogueText(turn.text),
              speechMetadata: {
                speaker: speakerTag,
                style,
              },
            } as any;
          });

          let msResponse: any = null;
          for (let msAttempt = 0; msAttempt < 2; msAttempt++) {
            try {
              if (msAttempt > 0) {
                await sleepWithJitter(1000);
              }
              msResponse = await ai.models.generateContent({
                model: "gemini-3.8-flash-tts",
                contents: [
                  {
                    role: "user",
                    parts: multiSpeakerParts,
                  },
                ],
                config: {
                  responseModalities: ["AUDIO"],
                  speechConfig: {
                    multiSpeakerVoiceConfig: {
                      speakerVoiceConfigs: [
                        {
                          speaker: "Phu",
                          voiceConfig: {
                            prebuiltVoiceConfig: { voiceName: phuVoice },
                          },
                        },
                        {
                          speaker: "Partner",
                          voiceConfig: {
                            prebuiltVoiceConfig: { voiceName: partnerVoice },
                          },
                        },
                      ],
                    },
                  },
                },
              });
              break;
            } catch (attemptErr: any) {
              if (
                isApiKeyError(attemptErr) ||
                isQuotaError(attemptErr) ||
                !isTransientModelError(attemptErr) ||
                msAttempt === 1
              ) {
                throw attemptErr;
              }
            }
          }

          const msBase64 =
            msResponse?.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
          if (msBase64) {
            const msWav = Buffer.from(msBase64, "base64");
            const { sampleRate: msSr, pcmData: msPcm } = extractPcmFromWav(msWav);
            if (msPcm.length > 0) {
              fullPcm24k = msPcm;
              const totalSec = msPcm.length / (msSr * 2);
              const weights = dialogue.map((t: any) =>
                Math.max(4, String(t.text || "").trim().length)
              );
              const totalWeight = weights.reduce((a: number, b: number) => a + b, 0) || 1;
              let cursorSec = 0;
              turnTimings = dialogue.map((t: any, idx: number) => {
                const segSec = (weights[idx] / totalWeight) * totalSec;
                const startSec = Math.round(cursorSec * 100) / 100;
                cursorSec += segSec;
                const endSec = Math.round(cursorSec * 100) / 100;
                return { id: t.id || `turn-${idx}`, startSec, endSec };
              });
            }
          }
        } catch (msErr: any) {
          if (isApiKeyError(msErr) || isQuotaError(msErr)) {
            throw msErr;
          }
          console.warn(
            "[SynthesizeFull] Multi-speaker synthesis fallback to per-turn stitching:",
            msErr?.message?.slice(0, 140)
          );
        }
      }

      // Fallback (or all-cached turns): per-turn synthesis & seamless PCM concatenation
      if (!fullPcm24k) {
        const turnResults: Array<{ id: string; pcm: Buffer; durationSec: number }> = new Array(dialogue.length);

        const batchSize = 4;
        for (let i = 0; i < dialogue.length; i += batchSize) {
          const batch = dialogue.slice(i, i + batchSize);
          await Promise.all(
            batch.map(async (turn: any, bIdx: number) => {
              const index = i + bIdx;

              // Reuse existing turn audio if already synthesized to conserve API quota
              if (turn.audioBase64 && typeof turn.audioBase64 === "string" && turn.audioBase64.length > 100) {
                try {
                  const cachedWav = Buffer.from(turn.audioBase64, "base64");
                  const { sampleRate: sr, pcmData: cachedPcm } = extractPcmFromWav(cachedWav);
                  turnResults[index] = {
                    id: turn.id || `turn-${index}`,
                    pcm: cachedPcm,
                    durationSec: cachedPcm.length / (sr * 2),
                  };
                  return;
                } catch {
                  // Ignore corrupt cache and re-synthesize
                }
              }

              const isPhu = turn.speaker === "Phu";
              const voiceName = isPhu ? phuVoice : partnerVoice;
              const speed = isPhu ? phuSpeed : partnerSpeed;
              const style = isPhu
                ? `${phuStyle} Speaking pace: ${speed}x. ${phuReadingGuidance}`
                : `${partnerStyle} Speaking pace: ${speed}x. ${partnerReadingGuidance}`;

              const { base64Audio, modelUsed: turnModel } = await synthesizeSpeechWithFallback(ai, {
                text: normalizeDialogueText(turn.text),
                voiceName,
                style,
              });
              modelUsed = turnModel;

              const wavBuf = Buffer.from(base64Audio, "base64");
              const { sampleRate, pcmData } = extractPcmFromWav(wavBuf);
              turnResults[index] = {
                id: turn.id || `turn-${index}`,
                pcm: pcmData,
                durationSec: pcmData.length / (sampleRate * 2),
              };
            })
          );
        }

        // Concatenate turn PCM buffers with 0.38s silence between speakers
        const nativeSampleRate = 24000;
        const pauseDurationSec = 0.38;
        const pauseBytes = Math.floor(nativeSampleRate * pauseDurationSec * 2); // 16-bit mono = 2 bytes/sample
        const pausePcm = Buffer.alloc(pauseBytes);

        const pcmChunks: Buffer[] = [];
        turnTimings = [];

        let currentOffsetBytes = 0;

        turnResults.forEach((tr, idx) => {
          const startSec = Math.round((currentOffsetBytes / (nativeSampleRate * 2)) * 100) / 100;
          pcmChunks.push(tr.pcm);
          currentOffsetBytes += tr.pcm.length;
          const endSec = Math.round((currentOffsetBytes / (nativeSampleRate * 2)) * 100) / 100;

          turnTimings.push({
            id: tr.id,
            startSec,
            endSec,
          });

          // Add silence between turns (except after the final turn)
          if (idx < turnResults.length - 1) {
            pcmChunks.push(pausePcm);
            currentOffsetBytes += pausePcm.length;
          }
        });

        fullPcm24k = Buffer.concat(pcmChunks);
      }

      const fullPcmBuffer: any = targetSampleRate === 48000 ? upsamplePcm24kTo48k(fullPcm24k as any) : fullPcm24k;
      const fullWavBuffer = createWavBuffer(fullPcmBuffer, targetSampleRate, 1, 16);
      const totalDurationSeconds = Math.round((fullPcmBuffer.length / (targetSampleRate * 2)) * 100) / 100;

      // Return single audioBase64 field (do NOT duplicate base64 string) to stay well within HTTP payload limits
      return res.json({
        success: true,
        audioBase64: fullWavBuffer.toString("base64"),
        totalDurationSeconds,
        turnTimings,
        modelUsed,
        sampleRate: targetSampleRate,
        sampleRateLabel: targetSampleRate === 48000 ? "48kHz Studio" : "24kHz Native",
        mimeType: "audio/wav",
      });
    } catch (error: any) {
      const formatted = formatGeminiError(
        error,
        "Không thể tạo âm thanh đối thoại hoàn chỉnh."
      );
      if (!formatted.isQuota && !formatted.isApiKeyInvalid) {
        console.error("Synthesize Full Dialogue Error:", error?.message || error);
      }
      return res.status(formatted.status).json({
        success: false,
        quotaExceeded: formatted.isQuota,
        isQuotaExceeded: formatted.isQuota,
        isApiKeyInvalid: formatted.isApiKeyInvalid,
        error: formatted.isQuota
          ? "Đã đạt giới hạn hạn ngạch (Quota) Gemini TTS hôm nay (Gói Free Tier giới hạn 10 lượt/ngày). Quá trình tạo và ghép âm thanh TTS toàn bài tạm dừng. Vui lòng thử lại sau chu kỳ làm mới hạn ngạch."
          : formatted.message,
      });
    }
  });
  // Vite middleware for development or static serving in production
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(__dirname, "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  const server = app.listen(PORT, "0.0.0.0", () => {
    console.log(`KoeStudio 0.8x TTS Server running on http://localhost:${PORT}`);
  });
  server.keepAliveTimeout = 65000;
  server.headersTimeout = 66000;
  server.requestTimeout = 300000;
}

startServer();
