import React, { useState, useMemo, useEffect } from "react";
import {
  Volume2,
  Download,
  RefreshCw,
  Wand2,
  Trash2,
  Play,
  HardDrive,
  BookOpen,
  Plus,
  Check,
  Mic,
  Sparkles,
  MessageSquare,
  AlertCircle,
} from "lucide-react";
import {
  ClonedVoiceProfile,
  DEFAULT_CLONED_VOICE,
  ADDITIONAL_VOICE_PROFILES,
  PRESET_SCRIPTS,
} from "./data/defaultVoiceClone";
import {
  masterSlowClearAudio,
  ProcessedAudioResult,
  base64ToWavBlobUrl,
} from "./utils/audioProcessor";
import {
  PronunciationRule,
  DEFAULT_PRONUNCIATION_RULES,
  applyPronunciationRules,
} from "./utils/japanesePronunciation";
import { VoiceCloneManager } from "./components/VoiceCloneManager";
import { StudioMasterDeck } from "./components/StudioMasterDeck";
import { ScriptExportMenu } from "./components/ScriptExportMenu";
import { DialogueTab } from "./components/DialogueTab";
import { apiFetchJson, formatClientFetchError } from "./utils/apiFetch";

export interface ExportHistoryItem {
  id: string;
  title: string;
  textSnippet: string;
  fullText: string;
  voiceProfileName: string;
  createdAt: string;
  audioResult: ProcessedAudioResult;
}

interface SerializedHistoryItem {
  id: string;
  title: string;
  textSnippet: string;
  fullText: string;
  voiceProfileName: string;
  createdAt: string;
  audioMeta: {
    wavBase64: string;
    durationSeconds: number;
    originalDurationSeconds: number;
    sampleRate: number;
    tempoRatio: number;
    peaks: number[];
    fileSizeBytes: number;
  };
}

const HISTORY_STORAGE_KEY = "koestudio_export_history_v1";
const PROFILES_STORAGE_KEY = "koestudio_custom_profiles_v1";
const PROFILE_OVERRIDES_STORAGE_KEY = "koestudio_profile_overrides_v1";
const SPEED_STORAGE_KEY = "koestudio_preferred_speed_v1";
const PRONUNCIATION_STORAGE_KEY = "koestudio_pronunciation_rules_v1";

const SPEED_OPTIONS = [
  { value: 0.7, label: "0.7x", desc: "Rất chậm · Mới bắt đầu" },
  { value: 0.8, label: "0.8x", desc: "Chậm rõ · Giáo dục NHK" },
  { value: 0.85, label: "0.85x", desc: "0.85x Dịu êm · Chữa lành" },
  { value: 0.88, label: "0.88x", desc: "0.88x Lãng mạn · Series 「恋愛言葉」" },
  { value: 0.9, label: "0.90x", desc: "0.90x Điềm đạm · Giọng 1 (Phú 37T) & Giọng 3 (Nữ 25–35T)" },
  { value: 0.95, label: "0.95x", desc: "0.95x Tự nhiên · Giọng 2 (Đồng nghiệp 30–40T)" },
  { value: 1.0, label: "1.0x", desc: "1.0x Bản xứ" },
];

/**
 * Automatically derives the recording title / WAV filename directly from the audio script content
 */
export function deriveTitleFromContent(text: string): string {
  const lines = text
    .split(/\n+/)
    .map((l) => l.trim().replace(/[。、.,！？!?「」『』]+$/g, ""))
    .filter(Boolean);

  if (lines.length === 0) return "";
  if (lines.length === 1) return lines[0].slice(0, 80);

  // Combine up to the first 3 short header/content lines (e.g., "毎日1分日本語 — 2026年10月6日 — 日本の病院")
  const previewLines: string[] = [];
  let totalLen = 0;
  for (let i = 0; i < Math.min(3, lines.length); i++) {
    if (totalLen + lines[i].length <= 65 || i === 0) {
      previewLines.push(lines[i]);
      totalLen += lines[i].length;
    } else {
      break;
    }
  }
  return previewLines.join(" — ").slice(0, 80);
}

function saveHistoryToLocalStorage(items: ExportHistoryItem[]): boolean {
  try {
    const serialized: SerializedHistoryItem[] = items.map((item) => ({
      id: item.id,
      title: item.title,
      textSnippet: item.textSnippet,
      fullText: item.fullText,
      voiceProfileName: item.voiceProfileName,
      createdAt: item.createdAt,
      audioMeta: {
        wavBase64: item.audioResult.wavBase64,
        durationSeconds: item.audioResult.durationSeconds,
        originalDurationSeconds: item.audioResult.originalDurationSeconds,
        sampleRate: item.audioResult.sampleRate,
        tempoRatio: item.audioResult.tempoRatio || 0.8,
        peaks: item.audioResult.peaks,
        fileSizeBytes: item.audioResult.fileSizeBytes,
      },
    }));

    // Try saving all; if quota exceeded, progressively trim oldest entries
    for (let limit = serialized.length; limit >= 1; limit--) {
      try {
        localStorage.setItem(
          HISTORY_STORAGE_KEY,
          JSON.stringify(serialized.slice(0, limit))
        );
        return limit === serialized.length;
      } catch {
        // QuotaExceededError: try fewer items
      }
    }
    return false;
  } catch {
    return false;
  }
}

function loadHistoryFromLocalStorage(): ExportHistoryItem[] {
  try {
    const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as SerializedHistoryItem[];
    if (!Array.isArray(parsed)) return [];

    return parsed
      .filter((item) => item?.audioMeta?.wavBase64)
      .map((item) => {
        try {
          const { wavBlob, wavUrl } = base64ToWavBlobUrl(
            item.audioMeta.wavBase64
          );
          return {
            id: item.id,
            title: item.title,
            textSnippet: item.textSnippet,
            fullText: item.fullText,
            voiceProfileName: item.voiceProfileName,
            createdAt: item.createdAt,
            audioResult: {
              wavBlob,
              wavUrl,
              wavBase64: item.audioMeta.wavBase64,
              durationSeconds: item.audioMeta.durationSeconds,
              originalDurationSeconds: item.audioMeta.originalDurationSeconds,
              sampleRate: item.audioMeta.sampleRate,
              tempoRatio: item.audioMeta.tempoRatio || 0.8,
              peaks: item.audioMeta.peaks || [],
              fileSizeBytes: item.audioMeta.fileSizeBytes || wavBlob.size,
            },
          };
        } catch {
          return null;
        }
      })
      .filter((item): item is ExportHistoryItem => item !== null);
  } catch (e) {
    console.error("Failed to load export history from localStorage:", e);
    return [];
  }
}

export default function App() {
  // Voice Clone Profiles state (with genuine custom profiles + saved edits restored from localStorage)
  const [profiles, setProfiles] = useState<ClonedVoiceProfile[]>(() => {
    let overrides: Record<string, Partial<ClonedVoiceProfile>> = {};
    try {
      const savedOverrides = localStorage.getItem(PROFILE_OVERRIDES_STORAGE_KEY);
      if (savedOverrides) {
        const parsed = JSON.parse(savedOverrides);
        if (parsed && typeof parsed === "object") {
          overrides = parsed;
        }
      }
    } catch {
      // ignore
    }

    const builtinList = [DEFAULT_CLONED_VOICE, ...ADDITIONAL_VOICE_PROFILES].map((p) =>
      overrides[p.id] ? { ...p, ...overrides[p.id] } : p
    );
    const builtinIds = new Set(builtinList.map((p) => p.id));
    try {
      const saved = localStorage.getItem(PROFILES_STORAGE_KEY);
      if (saved) {
        const customList = JSON.parse(saved) as ClonedVoiceProfile[];
        if (Array.isArray(customList) && customList.length > 0) {
          const genuineCustom = customList.filter(
            (p) => p && p.id && !builtinIds.has(p.id) && !p.isDefaultCloned
          );
          return [...genuineCustom, ...builtinList];
        }
      }
    } catch {
      // ignore
    }
    return builtinList;
  });

  const [activeProfile, setActiveProfile] = useState<ClonedVoiceProfile>(() => {
    const found = profiles.find((p) => p.id === DEFAULT_CLONED_VOICE.id);
    return found || DEFAULT_CLONED_VOICE;
  });

  // Voice Clone Modal state
  const [isCloneModalOpen, setIsCloneModalOpen] = useState<boolean>(false);

  // Secondary Left Tool Tab (Kanji Rules vs Sentence Breakdown)
  const [leftToolTab, setLeftToolTab] = useState<"kanji" | "sentences">("kanji");

  // Script Editor state (Pre-loaded with the exact transcript from the active voice profile)
  const [scriptText, setScriptText] = useState<string>(
    DEFAULT_CLONED_VOICE.referenceTranscript
  );
  const [scriptTitle, setScriptTitle] = useState<string>(() =>
    deriveTitleFromContent(DEFAULT_CLONED_VOICE.referenceTranscript)
  );
  const [isCustomTitle, setIsCustomTitle] = useState<boolean>(false);

  // Update scriptText and automatically sync scriptTitle with the content unless manually overridden
  const updateScriptContent = (newText: string, forceAutoTitle = true) => {
    setScriptText(newText);
    if (forceAutoTitle || !isCustomTitle) {
      setScriptTitle(deriveTitleFromContent(newText));
      if (forceAutoTitle) setIsCustomTitle(false);
    }
  };

  // Speed Ratio (0.7x to 1.0x, default 0.90x matching Voice 1 & 3) persisted in localStorage
  const [speedRatio, setSpeedRatio] = useState<number>(() => {
    try {
      const savedSpeed = localStorage.getItem(SPEED_STORAGE_KEY);
      if (savedSpeed) {
        const parsed = parseFloat(savedSpeed);
        if ([0.7, 0.8, 0.85, 0.88, 0.9, 0.95, 1.0].includes(parsed)) return parsed;
      }
    } catch {
      // ignore
    }
    return DEFAULT_CLONED_VOICE.recommendedSpeed || 0.8;
  });

  // Mastering & Audio Engine settings (48kHz Studio default)
  const [sampleRateSetting, setSampleRateSetting] = useState<24000 | 48000>(
    48000
  );
  const [sentencePauseMs, setSentencePauseMs] = useState<number>(220);

  // Pronunciation Dictionary Rules (e.g., 日本 -> にほん, 明日 -> あした) persisted in localStorage
  const [pronunciationRules, setPronunciationRules] = useState<
    PronunciationRule[]
  >(() => {
    try {
      const saved = localStorage.getItem(PRONUNCIATION_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as PronunciationRule[];
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore
    }
    return DEFAULT_PRONUNCIATION_RULES;
  });

  const [newKanji, setNewKanji] = useState("");
  const [newReading, setNewReading] = useState("");

  useEffect(() => {
    try {
      localStorage.setItem(
        PRONUNCIATION_STORAGE_KEY,
        JSON.stringify(pronunciationRules)
      );
    } catch {
      // ignore
    }
  }, [pronunciationRules]);

  const handleAddPronunciationRule = (e: React.FormEvent) => {
    e.preventDefault();
    const k = newKanji.trim();
    const r = newReading.trim();
    if (!k || !r) return;

    const newRule: PronunciationRule = {
      id: `rule-${Date.now()}`,
      kanji: k,
      reading: r,
      wrongReading: "",
      note: `Luôn đọc ${k} là ${r}`,
      enabled: true,
    };
    setPronunciationRules((prev) => [newRule, ...prev]);
    setNewKanji("");
    setNewReading("");
  };

  const handleTogglePronunciationRule = (id: string) => {
    setPronunciationRules((prev) =>
      prev.map((r) => (r.id === id ? { ...r, enabled: !r.enabled } : r))
    );
  };

  const handleDeletePronunciationRule = (id: string) => {
    setPronunciationRules((prev) => prev.filter((r) => r.id !== id));
  };

  // Generation & Mastering state
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [isOptimizingPauses, setIsOptimizingPauses] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [storageNotice, setStorageNotice] = useState<string | null>(null);
  const [quotaModal, setQuotaModal] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    detail?: string;
  }>({
    isOpen: false,
    title: "",
    message: "",
  });

  // Active Master Audio & Persistent History from localStorage
  const [history, setHistory] = useState<ExportHistoryItem[]>(() =>
    loadHistoryFromLocalStorage()
  );
  const [currentAudio, setCurrentAudio] = useState<ProcessedAudioResult | null>(
    () => {
      const initial = loadHistoryFromLocalStorage();
      return initial.length > 0 ? initial[0].audioResult : null;
    }
  );

  // Active navigation section
  const [activeTab, setActiveTab] = useState<"studio" | "dialogue" | "presets" | "history">(
    "dialogue"
  );

  // Persist speedRatio changes
  useEffect(() => {
    try {
      localStorage.setItem(SPEED_STORAGE_KEY, String(speedRatio));
    } catch {
      // ignore
    }
  }, [speedRatio]);

  // Sentence-by-sentence breakdown for clear inspection & individual sentence synthesis
  const sentences = useMemo(() => {
    return scriptText
      .split(/\n+/)
      .map((s) => s.trim())
      .filter(Boolean);
  }, [scriptText]);

  // Estimate duration based on character count and selected speedRatio
  const estimatedSlowDurationSec = useMemo(() => {
    const charCount = scriptText.replace(/\s+/g, "").length;
    const baseCharsPerSecAt08 = 4.1;
    const adjustedCharsPerSec = baseCharsPerSecAt08 * (speedRatio / 0.8);
    return Math.max(2, Math.round(charCount / adjustedCharsPerSec));
  }, [scriptText, speedRatio]);

  const handleSynthesizeSlowAudio = async (
    customText?: string,
    customTitle?: string,
    overrideSpeed?: number
  ) => {
    const targetText = (customText ?? scriptText).trim();
    const targetSpeed = overrideSpeed ?? speedRatio;
    const speedTag = `${targetSpeed.toFixed(1)}x`;
    const derivedFromTarget = deriveTitleFromContent(targetText);
    const targetTitle =
      (customTitle ?? (customText ? derivedFromTarget : scriptTitle)).trim() ||
      derivedFromTarget ||
      `Bản thu ${speedTag}`;

    if (!targetText) {
      setErrorMessage(
        "Vui lòng nhập nội dung văn bản cần chuyển thành giọng đọc."
      );
      return;
    }

    // Update the displayed title to match the audio content being synthesized
    setScriptTitle(targetTitle);

    setErrorMessage(null);
    setStorageNotice(null);
    setIsGenerating(true);
    setStatusMessage(
      `Đang tổng hợp giọng đọc Clone (${speedTag}) với Gemini 3.8 Flash TTS...`
    );

    try {
      const phoneticText = applyPronunciationRules(
        targetText,
        pronunciationRules
      );
      const activeOverrides = pronunciationRules
        .filter((r) => r.enabled)
        .map((r) => ({ kanji: r.kanji, reading: r.reading }));

      const { res: response, data } = await apiFetchJson<any>("/api/tts/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: phoneticText,
          voiceName: activeProfile.recommendedBaseVoice,
          styleInstruction: activeProfile.stylePrompt,
          useFlashTts: true,
          speedRatio: targetSpeed,
          pronunciationOverrides: activeOverrides,
        }),
      });

      const isQuota =
        response.status === 429 ||
        data?.isQuotaExceeded ||
        data?.quotaExceeded ||
        (typeof data?.error === "string" &&
          (data.error.includes("hạn ngạch") ||
           data.error.includes("Hạn ngạch") ||
           data.error.includes("Quota") ||
           data.error.includes("quota") ||
           data.error.includes("RESOURCE_EXHAUSTED") ||
           data.error.includes("429")));

      if (isQuota) {
        setQuotaModal({
          isOpen: true,
          title: "Hạn ngạch Gemini TTS API đã tạm hết",
          message:
            data?.error ||
            "Đã đạt giới hạn hạn ngạch (Quota) Gemini TTS hôm nay (Gói Free Tier giới hạn 10 lượt/ngày).",
          detail:
            "Hệ thống đã dừng quá trình tạo giọng đọc AI và KHÔNG tự động chuyển sang Web Speech API theo thiết lập của bạn. Bạn có thể đợi chu kỳ làm mới hạn ngạch của Google Cloud hoặc nâng cấp API Key trong Settings > Secrets.",
        });
        throw new Error(
          data?.error ||
            "⚠️ Hạn ngạch (Quota) Gemini TTS hôm nay đã đạt giới hạn (Gói Free Tier giới hạn 10 lượt/ngày). Vui lòng thử lại sau thời gian làm mới (reset) hoặc nâng cấp API Key."
        );
      }

      if (!response.ok || !data?.audioBase64) {
        throw new Error(
          data?.error || "Không thể kết nối hoặc nhận dữ liệu âm thanh từ dịch vụ tổng hợp giọng đọc."
        );
      }

      setStatusMessage(
        `Đang xử lý Zero-Buzz Studio Mastering (${targetSpeed.toFixed(2)}x Normalized WSOLA + Lọc khử rè 10.8kHz + TPDF Dither)...`
      );

      // Process through WSOLA Pitch-Preserving Time-Stretcher + Pause Expander
      const processed = await masterSlowClearAudio(data.audioBase64, {
        tempoRatio: targetSpeed,
        sentencePauseMs,
        targetSampleRate: sampleRateSetting,
        enhanceClarity: true,
      });

      setCurrentAudio(processed);

      const newHistoryItem: ExportHistoryItem = {
        id: `export-${Date.now()}`,
        title: targetTitle,
        textSnippet:
          targetText.slice(0, 90) + (targetText.length > 90 ? "..." : ""),
        fullText: targetText,
        voiceProfileName: activeProfile.profileName,
        createdAt: new Date().toLocaleString("vi-VN", {
          hour: "2-digit",
          minute: "2-digit",
          day: "2-digit",
          month: "2-digit",
        }),
        audioResult: processed,
      };

      setHistory((prev) => {
        const updated = [newHistoryItem, ...prev];
        const savedAll = saveHistoryToLocalStorage(updated);
        if (!savedAll) {
          setStorageNotice(
            "Bộ nhớ localStorage đã đầy một phần; hệ thống tự động giữ lại các bản thu mới nhất."
          );
        }
        return updated;
      });

      setStatusMessage(null);
    } catch (err: any) {
      setErrorMessage(
        formatClientFetchError(
          err,
          `Đã xảy ra lỗi trong quá trình tạo giọng đọc ${speedTag}.`
        )
      );
      setStatusMessage(null);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleDeleteHistoryItem = (id: string) => {
    setHistory((prev) => {
      const updated = prev.filter((item) => item.id !== id);
      saveHistoryToLocalStorage(updated);
      return updated;
    });
  };

  const handleClearAllHistory = () => {
    setHistory([]);
    try {
      localStorage.removeItem(HISTORY_STORAGE_KEY);
    } catch {
      // ignore
    }
  };

  const handleOptimizeScriptPauses = async () => {
    if (!scriptText.trim() || isOptimizingPauses) return;
    setErrorMessage(null);
    setIsOptimizingPauses(true);

    try {
      const { res, data } = await apiFetchJson<any>("/api/script/optimize-slow", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: scriptText }),
      });
      if (!res.ok) {
        throw new Error(data?.error || "Không thể tối ưu ngắt câu.");
      }
      if (data.optimizedText) {
        updateScriptContent(data.optimizedText, false);
      }
    } catch (err: any) {
      setErrorMessage(formatClientFetchError(err, "Lỗi khi tối ưu hóa ngắt nhịp câu."));
    } finally {
      setIsOptimizingPauses(false);
    }
  };

  const handleAddClonedProfile = (
    newProfile: ClonedVoiceProfile,
    transcript?: string
  ) => {
    setProfiles((prev) => {
      const updated = [newProfile, ...prev];
      try {
        const customOnly = updated.filter(
          (p) =>
            p.id !== DEFAULT_CLONED_VOICE.id &&
            !ADDITIONAL_VOICE_PROFILES.some((ap) => ap.id === p.id)
        );
        localStorage.setItem(PROFILES_STORAGE_KEY, JSON.stringify(customOnly));
      } catch {
        // ignore
      }
      return updated;
    });
    setActiveProfile(newProfile);
    if (newProfile.recommendedSpeed) {
      setSpeedRatio(newProfile.recommendedSpeed);
    }
    if (transcript && transcript.trim().length > 0) {
      updateScriptContent(transcript, true);
    }
  };

  const handleDeleteClonedProfile = (id: string) => {
    setProfiles((prev) => {
      const updated = prev.filter((p) => p.id !== id);
      try {
        const customOnly = updated.filter(
          (p) =>
            p.id !== DEFAULT_CLONED_VOICE.id &&
            !ADDITIONAL_VOICE_PROFILES.some((ap) => ap.id === p.id)
        );
        localStorage.setItem(PROFILES_STORAGE_KEY, JSON.stringify(customOnly));
      } catch {
        // ignore
      }
      return updated;
    });
    if (activeProfile.id === id) {
      setActiveProfile(DEFAULT_CLONED_VOICE);
    }
  };

  return (
    <div className="min-h-screen bg-[#0B0F17] text-slate-100 flex flex-col">
      {/* Top Bar: Clean single-row header with navigation and primary controls */}
      <header className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-3 border-b border-slate-800/90 bg-[#0B0F17]/95 sticky top-0 z-30">
        {/* Wordmark */}
        <a
          href="#studio"
          onClick={(e) => {
            e.preventDefault();
            setActiveTab("studio");
          }}
          className="text-lg font-display tracking-tight text-slate-100 hover:text-amber-400 transition-colors flex items-center gap-1.5"
        >
          <span>KoeStudio</span>
          <span className="text-[11px] font-mono-tabular font-semibold px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-400 border border-amber-500/30">
            0.8x
          </span>
        </a>

        {/* Navigation segmented switcher */}
        <nav className="flex items-center gap-1 p-1 bg-[#111722] border border-slate-800 rounded-lg text-xs font-medium">
          <button
            type="button"
            onClick={() => setActiveTab("dialogue")}
            className={`px-3 py-1.5 rounded-md transition-colors cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
              activeTab === "dialogue"
                ? "bg-amber-500 text-slate-950 font-semibold shadow-sm"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span>Đối Thoại 2 Nhân Vật</span>
            <span className={`text-[10px] px-1 py-0.2 rounded font-mono hidden sm:inline ${
              activeTab === "dialogue" ? "bg-slate-950/20 text-slate-950 font-bold" : "bg-slate-800 text-amber-300"
            }`}>
              毎日の日本語会話
            </span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("studio")}
            className={`px-3 py-1.5 rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === "studio"
                ? "bg-amber-500 text-slate-950 font-semibold"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            Phòng Thu
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("presets")}
            className={`px-3 py-1.5 rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === "presets"
                ? "bg-amber-500 text-slate-950 font-semibold"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            Kịch Bản Mẫu
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("history")}
            className={`px-3 py-1.5 rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === "history"
                ? "bg-amber-500 text-slate-950 font-semibold"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            Lịch Sử ({history.length})
          </button>
        </nav>

        {/* Primary Controls */}
        <div className="flex items-center gap-2">
          {/* Authoritative Speed Selector */}
          <div className="flex items-center gap-0.5 p-0.5 bg-[#111722] border border-slate-800 rounded-lg text-xs font-mono-tabular">
            {SPEED_OPTIONS.map((opt) => {
              const active = Math.abs(speedRatio - opt.value) < 0.01;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setSpeedRatio(opt.value)}
                  className={`px-2 py-1 rounded transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? "bg-amber-500 text-slate-950 font-bold"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                  title={opt.desc}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setIsCloneModalOpen(true)}
            className="px-3 py-1.5 text-xs font-semibold text-slate-200 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Mic className="w-3.5 h-3.5 text-amber-400" />
            <span>Clone Giọng</span>
          </button>

          <button
            type="button"
            onClick={() => handleSynthesizeSlowAudio()}
            disabled={isGenerating}
            className="px-3.5 py-1.5 text-xs font-semibold text-slate-950 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-sm shadow-amber-500/20 flex items-center gap-1"
          >
            {isGenerating ? (
              <>
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                <span>Đang tạo...</span>
              </>
            ) : (
              <>
                <Volume2 className="w-3.5 h-3.5" />
                <span>Xuất WAV</span>
              </>
            )}
          </button>
        </div>
      </header>

      {/* Main Content Container (1440px desktop presence) */}
      <main className="flex-1 w-full max-w-[1380px] mx-auto px-4 sm:px-6 py-5 flex flex-col gap-5">

        {/* Preset Scripts Tab View */}
        {activeTab === "presets" && (
          <section className="border border-slate-800/90 bg-[#111722] rounded-xl p-5 flex flex-col gap-4">
            <div className="flex items-center justify-between border-b border-slate-800/80 pb-3">
              <div>
                <h2 className="text-base font-semibold text-slate-100">
                  Thư Viện Kịch Bản Mẫu Chuẩn Nhịp Đọc Chậm
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Bao gồm nguyên văn bản gốc từ file âm thanh bạn đã tải lên và các bài đọc cùng phong cách.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab("studio")}
                className="px-3 py-1.5 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg cursor-pointer"
              >
                Quay lại Phòng Thu
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {PRESET_SCRIPTS.map((preset) => (
                <div
                  key={preset.id}
                  className="bg-[#0B0F17] border border-slate-800/90 rounded-lg p-4 flex flex-col justify-between gap-4"
                >
                  <div className="flex flex-col gap-2">
                    <div className="text-xs text-slate-400">
                      <span>{preset.dateLabel}</span>
                      <span className="mx-1.5">·</span>
                      <span className="text-amber-400">{preset.level}</span>
                    </div>
                    <h3 className="text-sm font-semibold text-slate-100">
                      {preset.title}
                    </h3>
                    <p className="text-xs text-slate-400 leading-relaxed">
                      {preset.translationNote}
                    </p>
                    <pre className="text-xs font-jp text-slate-300 bg-[#111722] p-3 rounded border border-slate-800/70 whitespace-pre-wrap max-h-40 overflow-y-auto leading-relaxed">
                      {preset.text}
                    </pre>
                  </div>

                  <div className="flex items-center gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        updateScriptContent(preset.text, true);
                        setActiveTab("studio");
                      }}
                      className="flex-1 px-3 py-2 text-xs font-semibold bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                    >
                      Nạp vào Phòng Thu
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        updateScriptContent(preset.text, true);
                        setActiveTab("studio");
                        handleSynthesizeSlowAudio(
                          preset.text,
                          deriveTitleFromContent(preset.text)
                        );
                      }}
                      className="px-3 py-2 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                    >
                      Đọc {speedRatio.toFixed(1)}x Ngay
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Dedicated History Tab View */}
        {activeTab === "history" && (
          <section className="border border-slate-800/90 bg-[#111722] rounded-xl p-5 flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 pb-3">
              <div>
                <h2 className="text-base font-semibold text-slate-100 flex items-center gap-2">
                  <HardDrive className="w-4 h-4 text-amber-400" />
                  <span>Kho Lưu Trữ Bản Thu Trên Trình Duyệt (LocalStorage)</span>
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Tất cả các bản thu của bạn được lưu tự động vào bộ nhớ máy và không bị mất khi tải lại trang.
                </p>
              </div>
              <div className="flex items-center gap-2">
                {history.length > 0 && (
                  <button
                    type="button"
                    onClick={handleClearAllHistory}
                    className="px-3 py-1.5 text-xs font-medium bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 rounded-lg flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Xóa toàn bộ lịch sử</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setActiveTab("studio")}
                  className="px-3 py-1.5 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg cursor-pointer whitespace-nowrap"
                >
                  Quay lại Phòng Thu
                </button>
              </div>
            </div>

            {history.length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-500">
                Chưa có bản thu nào trong bộ nhớ localStorage. Hãy xuất một bản thu ở Phòng Thu để lưu tự động.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-800 text-slate-400">
                      <th className="py-2.5 pr-3 font-medium">Bản thu & Nội dung</th>
                      <th className="py-2.5 px-3 font-medium">Giọng Clone</th>
                      <th className="py-2.5 px-3 font-medium">Thời gian lưu</th>
                      <th className="py-2.5 px-3 font-medium text-right">
                        Tốc độ & Thời lượng
                      </th>
                      <th className="py-2.5 pl-3 font-medium text-right">
                        Thao tác
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60">
                    {history.map((item) => {
                      const itemTempo = item.audioResult.tempoRatio || 0.8;
                      return (
                        <tr
                          key={item.id}
                          className="hover:bg-slate-900/50 transition-colors"
                        >
                          <td className="py-3 pr-3 max-w-[300px]">
                            <div className="font-medium text-slate-200 truncate">
                              {item.title}
                            </div>
                            <div className="text-[11px] text-slate-500 truncate mt-0.5 font-jp">
                              {item.textSnippet}
                            </div>
                          </td>
                          <td className="py-3 px-3 text-slate-300 whitespace-nowrap">
                            {item.voiceProfileName}
                          </td>
                          <td className="py-3 px-3 font-mono-tabular text-slate-400 whitespace-nowrap">
                            {item.createdAt}
                          </td>
                          <td className="py-3 px-3 text-right font-mono-tabular text-amber-400 whitespace-nowrap">
                            {itemTempo.toFixed(1)}x ·{" "}
                            {item.audioResult.durationSeconds.toFixed(1)}s
                          </td>
                          <td className="py-3 pl-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setCurrentAudio(item.audioResult);
                                  setScriptTitle(item.title);
                                  setScriptText(item.fullText);
                                  setActiveTab("studio");
                                }}
                                className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded transition-colors cursor-pointer"
                              >
                                Mở & Nghe
                              </button>
                              <ScriptExportMenu
                                compact
                                options={{
                                  title: item.title,
                                  scriptText: item.fullText,
                                  voiceProfileName: item.voiceProfileName,
                                  speedRatio: itemTempo,
                                  durationSeconds: item.audioResult.durationSeconds,
                                  createdAt: item.createdAt,
                                  pronunciationRules,
                                }}
                              />
                              <a
                                href={item.audioResult.wavUrl}
                                download={`${item.title.replace(/[^\p{L}\p{N}_-]+/gu, "_")}_${itemTempo.toFixed(1)}x.wav`}
                                className="px-2.5 py-1 bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/30 rounded transition-colors inline-flex items-center gap-1"
                              >
                                <Download className="w-3 h-3" />
                                <span>WAV</span>
                              </a>
                              <button
                                type="button"
                                onClick={() => handleDeleteHistoryItem(item.id)}
                                className="p-1 text-slate-500 hover:text-rose-400 transition-colors cursor-pointer"
                                title="Xóa bản thu này khỏi bộ nhớ"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {/* Dedicated 2-Character Dialogue Tab View (Synced with Studio Voice Profiles) */}
        {activeTab === "dialogue" && (
          <DialogueTab
            studioProfiles={profiles}
            onOpenStudio={() => setActiveTab("studio")}
          />
        )}

        {/* Main 2-Column Studio Workspace */}
        {activeTab === "studio" && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column (5 cols): Cloned Voice Profile & Acoustic Calibration */}
          <div className="lg:col-span-5 flex flex-col gap-6">
            <VoiceCloneManager
              profiles={profiles}
              activeProfile={activeProfile}
              speedRatio={speedRatio}
              onSelectProfile={(p) => {
                setActiveProfile(p);
                if (p.recommendedSpeed) {
                  setSpeedRatio(p.recommendedSpeed);
                }
                const nextSample = p.sampleText || p.referenceTranscript;
                if (nextSample) {
                  const isCurrentBuiltinSample =
                    !scriptText.trim() ||
                    profiles.some(
                      (item) =>
                        item.sampleText === scriptText ||
                        item.referenceTranscript === scriptText
                    );
                  if (p.isSerialKaiwa || isCurrentBuiltinSample) {
                    updateScriptContent(nextSample, true);
                  }
                }
              }}
              onUpdateActiveProfile={(updates) => {
                const targetId = activeProfile.id;
                setActiveProfile((prev) => ({ ...prev, ...updates }));
                setProfiles((prev) => {
                  const nextList = prev.map((item) =>
                    item.id === targetId ? { ...item, ...updates } : item
                  );
                  const builtinIds = new Set([
                    DEFAULT_CLONED_VOICE.id,
                    ...ADDITIONAL_VOICE_PROFILES.map((ap) => ap.id),
                  ]);
                  try {
                    if (builtinIds.has(targetId)) {
                      const raw = localStorage.getItem(PROFILE_OVERRIDES_STORAGE_KEY);
                      const overrides = raw ? JSON.parse(raw) : {};
                      overrides[targetId] = { ...(overrides[targetId] || {}), ...updates };
                      localStorage.setItem(
                        PROFILE_OVERRIDES_STORAGE_KEY,
                        JSON.stringify(overrides)
                      );
                    } else {
                      const customOnly = nextList.filter((p) => !builtinIds.has(p.id));
                      localStorage.setItem(
                        PROFILES_STORAGE_KEY,
                        JSON.stringify(customOnly)
                      );
                    }
                  } catch {
                    // ignore
                  }
                  return nextList;
                });
              }}
              onAddClonedProfile={handleAddClonedProfile}
              onDeleteProfile={handleDeleteClonedProfile}
              onLoadReferenceTranscript={(text) => {
                updateScriptContent(text, true);
              }}
              isModalOpen={isCloneModalOpen}
              onCloseModal={() => setIsCloneModalOpen(false)}
              onOpenModal={() => setIsCloneModalOpen(true)}
            />

            {/* Secondary Studio Tools: Kanji Dictionary & Sentence Slicer Tabs */}
            <section className="border border-slate-800/90 bg-[#111722] rounded-xl p-4 sm:p-5 flex flex-col gap-3.5">
              <div className="flex items-center justify-between border-b border-slate-800/80 pb-2.5">
                <div className="flex items-center gap-3 text-xs">
                  <button
                    type="button"
                    onClick={() => setLeftToolTab("kanji")}
                    className={`font-semibold pb-1 border-b-2 transition-colors cursor-pointer ${
                      leftToolTab === "kanji"
                        ? "border-amber-400 text-amber-400"
                        : "border-transparent text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    Khóa Kanji ({pronunciationRules.filter((r) => r.enabled).length})
                  </button>
                  <span className="text-slate-700">·</span>
                  <button
                    type="button"
                    onClick={() => setLeftToolTab("sentences")}
                    className={`font-semibold pb-1 border-b-2 transition-colors cursor-pointer ${
                      leftToolTab === "sentences"
                        ? "border-amber-400 text-amber-400"
                        : "border-transparent text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    Tách Câu ({sentences.length})
                  </button>
                </div>
              </div>

              {leftToolTab === "kanji" ? (
                <div className="flex flex-col gap-3">
                  {/* Active Rules List */}
                  <div className="flex flex-col gap-1.5 max-h-[190px] overflow-y-auto pr-1">
                    {pronunciationRules.map((rule) => (
                      <div
                        key={rule.id}
                        className={`px-2.5 py-1.5 rounded-lg border flex items-center justify-between gap-2 text-xs transition-colors ${
                          rule.enabled
                            ? "bg-[#0B0F17] border-slate-800 text-slate-200"
                            : "bg-[#0B0F17]/40 border-slate-800/40 text-slate-500"
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <button
                            type="button"
                            onClick={() => handleTogglePronunciationRule(rule.id)}
                            className={`w-3.5 h-3.5 rounded flex items-center justify-center border cursor-pointer shrink-0 ${
                              rule.enabled
                                ? "bg-amber-500 border-amber-500 text-slate-950"
                                : "border-slate-700 bg-slate-900"
                            }`}
                            title={rule.enabled ? "Đang bật" : "Đang tắt"}
                          >
                            {rule.enabled && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                          </button>

                          <span className="font-jp font-semibold text-slate-100">
                            {rule.kanji}
                          </span>
                          <span className="text-slate-600">→</span>
                          <span className="font-jp font-semibold text-amber-400">
                            {rule.reading}
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleDeletePronunciationRule(rule.id)}
                          className="text-slate-500 hover:text-rose-400 p-0.5 cursor-pointer shrink-0"
                          title="Xóa quy tắc"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>

                  {/* Add Custom Kanji -> Kana Rule Form */}
                  <form
                    onSubmit={handleAddPronunciationRule}
                    className="flex items-center gap-1.5 pt-1"
                  >
                    <input
                      type="text"
                      value={newKanji}
                      onChange={(e) => setNewKanji(e.target.value)}
                      placeholder="Kanji (VD: 日本)"
                      className="w-1/3 bg-[#0B0F17] border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs font-jp text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-500/60"
                    />
                    <input
                      type="text"
                      value={newReading}
                      onChange={(e) => setNewReading(e.target.value)}
                      placeholder="Kana đọc (VD: にほん)"
                      className="flex-1 bg-[#0B0F17] border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs font-jp text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-500/60"
                    />
                    <button
                      type="submit"
                      className="px-2.5 py-1.5 bg-slate-800 hover:bg-amber-500 hover:text-slate-950 text-slate-200 text-xs font-medium rounded-lg transition-colors flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Plus className="w-3 h-3" />
                      <span>Thêm</span>
                    </button>
                  </form>
                </div>
              ) : (
                <div className="flex flex-col gap-1.5 max-h-[240px] overflow-y-auto pr-1">
                  {sentences.length === 0 ? (
                    <p className="text-xs text-slate-500 py-3 text-center">
                      Chưa có câu nào trong trình soạn thảo.
                    </p>
                  ) : (
                    sentences.map((line, index) => (
                      <div
                        key={index}
                        className="group bg-[#0B0F17] hover:bg-slate-900 border border-slate-800/80 rounded-lg px-2.5 py-2 flex items-center justify-between gap-2 transition-colors text-xs"
                      >
                        <div className="flex items-start gap-2 min-w-0">
                          <span className="text-[10px] font-mono-tabular text-slate-500 mt-0.5 shrink-0">
                            {String(index + 1).padStart(2, "0")}.
                          </span>
                          <p className="font-jp text-slate-200 leading-relaxed break-words">
                            {line}
                          </p>
                        </div>

                        <button
                          type="button"
                          disabled={isGenerating}
                          onClick={() =>
                            handleSynthesizeSlowAudio(
                              line,
                              deriveTitleFromContent(line)
                            )
                          }
                          className="px-2 py-0.5 text-[10px] font-mono-tabular font-medium bg-slate-800 hover:bg-amber-500 hover:text-slate-950 text-slate-300 rounded transition-colors shrink-0 flex items-center gap-1 cursor-pointer whitespace-nowrap"
                          title={`Tạo âm thanh ${speedRatio.toFixed(1)}x câu này`}
                        >
                          <Play className="w-2.5 h-2.5 fill-current" />
                          <span>{speedRatio.toFixed(1)}x</span>
                        </button>
                      </div>
                    ))
                  )}
                </div>
              )}
            </section>
          </div>

          {/* Right Column (7 cols): Script Editor, Master Deck */}
          <div className="lg:col-span-7 flex flex-col gap-5">
            {/* Script Editor Panel */}
            <section className="border border-slate-800/90 bg-[#111722] rounded-xl p-4 sm:p-5 flex flex-col gap-3.5">
              {/* Compact Title & Action Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-800/80 pb-3">
                <input
                  type="text"
                  value={scriptTitle}
                  onChange={(e) => {
                    setScriptTitle(e.target.value);
                    setIsCustomTitle(Boolean(e.target.value.trim()));
                  }}
                  placeholder="Tiêu đề bản thu (VD: 日本の病院)..."
                  className="flex-1 min-w-[200px] bg-[#0B0F17] border border-slate-800 rounded-lg px-3 py-1.5 text-xs sm:text-sm font-jp font-medium text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-500/60"
                />

                <div className="flex items-center gap-1.5 shrink-0">
                  <ScriptExportMenu
                    compact
                    options={{
                      title: scriptTitle,
                      scriptText,
                      voiceProfileName: activeProfile.profileName,
                      speedRatio,
                      durationSeconds: currentAudio?.durationSeconds,
                      pronunciationRules,
                    }}
                  />

                  <button
                    type="button"
                    onClick={handleOptimizeScriptPauses}
                    disabled={isOptimizingPauses || !scriptText.trim()}
                    className="px-2.5 py-1.5 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg transition-colors flex items-center gap-1 cursor-pointer whitespace-nowrap disabled:opacity-50"
                    title="Tự động thêm ngắt nhịp dấu phẩy cho giọng đọc 0.8x"
                  >
                    <Wand2 className="w-3.5 h-3.5 text-amber-400" />
                    <span className="hidden sm:inline">
                      {isOptimizingPauses ? "Đang chuẩn hóa..." : "Ngắt Nhịp"}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTab("presets")}
                    className="px-2.5 py-1.5 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Bài Mẫu
                  </button>

                  <button
                    type="button"
                    onClick={() => updateScriptContent("", true)}
                    className="px-2 py-1.5 text-xs text-slate-400 hover:text-rose-400 transition-colors cursor-pointer whitespace-nowrap"
                    title="Xóa trắng văn bản"
                  >
                    Xóa
                  </button>
                </div>
              </div>

              {/* Textarea */}
              <div className="relative">
                <textarea
                  value={scriptText}
                  onChange={(e) => updateScriptContent(e.target.value, false)}
                  rows={8}
                  placeholder="Nhập văn bản tiếng Nhật hoặc ngôn ngữ cần đọc chậm rõ 0.8x..."
                  className="w-full bg-[#0B0F17] border border-slate-800/90 rounded-lg p-3 sm:p-4 text-xs sm:text-sm font-jp text-slate-100 leading-relaxed placeholder:text-slate-600 focus:outline-none focus:border-amber-500/60 resize-y"
                />
              </div>

              {/* Editor Footer Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-0.5">
                <div className="flex items-center gap-2 text-xs text-slate-400 font-mono-tabular">
                  <span>{scriptText.length} ký tự</span>
                  <span>·</span>
                  <span>{sentences.length} câu</span>
                  <span>·</span>
                  <span>~{estimatedSlowDurationSec}s ({speedRatio.toFixed(1)}x)</span>
                </div>

                <button
                  type="button"
                  onClick={() => handleSynthesizeSlowAudio()}
                  disabled={isGenerating || !scriptText.trim()}
                  className="px-4 py-2 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-semibold text-xs rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap ml-auto"
                >
                  {isGenerating ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Đang tạo âm thanh...</span>
                    </>
                  ) : (
                    <>
                      <Volume2 className="w-3.5 h-3.5" />
                      <span>Xuất Âm Thanh {speedRatio.toFixed(1)}x</span>
                    </>
                  )}
                </button>
              </div>

              {/* Status or Error Banner */}
              {statusMessage && (
                <div className="px-3.5 py-2.5 bg-amber-500/10 border border-amber-500/40 rounded-lg flex items-center gap-2 text-xs text-amber-300">
                  <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0 text-amber-400" />
                  <span>{statusMessage}</span>
                </div>
              )}

              {storageNotice && (
                <div className="px-3.5 py-2 bg-slate-800/90 border border-slate-700 rounded-lg text-xs text-slate-300">
                  {storageNotice}
                </div>
              )}

              {errorMessage && (
                <div className="px-3.5 py-2.5 bg-rose-500/10 border border-rose-500/40 rounded-lg text-xs text-rose-300">
                  {errorMessage}
                </div>
              )}
            </section>

            {/* Studio Master Deck (Waveform & Lossless WAV Player/Download) */}
            <StudioMasterDeck
              audioResult={currentAudio}
              activeTitle={scriptTitle}
              scriptText={scriptText}
              voiceName={activeProfile.profileName}
              speedRatio={speedRatio}
              onChangeSpeedRatio={setSpeedRatio}
              sampleRateSetting={sampleRateSetting}
              onChangeSampleRate={setSampleRateSetting}
              sentencePauseMs={sentencePauseMs}
              onChangeSentencePause={setSentencePauseMs}
              pronunciationRules={pronunciationRules}
            />

            {/* Quiet Link to Full History Tab */}
            {history.length > 0 && (
              <div className="text-center text-xs text-slate-500 pt-1 pb-2">
                Đã lưu {history.length} bản thu trong bộ nhớ trình duyệt ·{" "}
                <button
                  type="button"
                  onClick={() => setActiveTab("history")}
                  className="text-amber-400 hover:text-amber-300 underline underline-offset-4 cursor-pointer font-medium"
                >
                  Xem toàn bộ kho lịch sử ({history.length}) →
                </button>
              </div>
            )}
          </div>
        </div>
        )}
      </main>

      {/* Quiet Studio Footer */}
      <footer className="border-t border-slate-800/80 py-4 px-6 text-xs text-slate-500 flex flex-wrap items-center justify-between gap-2 mt-auto">
        <span>
          KoeStudio — Trình tạo giọng đọc cá nhân chậm, rõ chữ chất lượng cao
        </span>
        <span className="font-mono-tabular">
          0.7x – 1.0x WSOLA Pitch-Locked · LocalStorage Persistent · 16-bit PCM WAV
        </span>
      </footer>

      {/* Quota Exceeded Modal */}
      {quotaModal.isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-fade-in">
          <div className="bg-slate-900 border border-amber-500/40 rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-start gap-3">
              <div className="p-3 bg-amber-500/20 text-amber-400 rounded-xl">
                <AlertCircle className="w-6 h-6" />
              </div>
              <div className="flex-1">
                <h3 className="text-base font-bold text-amber-300">
                  {quotaModal.title}
                </h3>
                <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                  {quotaModal.message}
                </p>
              </div>
            </div>

            {quotaModal.detail && (
              <div className="bg-slate-800/80 rounded-xl p-3 text-xs text-slate-400 leading-relaxed border border-slate-700/60">
                {quotaModal.detail}
              </div>
            )}

            <div className="pt-2 flex justify-end">
              <button
                type="button"
                onClick={() => setQuotaModal({ isOpen: false, title: "", message: "" })}
                className="px-4 py-2 bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 rounded-xl text-xs font-semibold cursor-pointer transition-colors"
              >
                Đã hiểu
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
