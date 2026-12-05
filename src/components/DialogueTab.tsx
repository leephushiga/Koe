import React, { useState, useRef, useEffect, useMemo } from "react";
import {
  MessageSquare,
  Users,
  Volume2,
  Play,
  Pause,
  Download,
  RefreshCw,
  Copy,
  Plus,
  Trash2,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Check,
  FileText,
  Code,
  Sparkles,
  Sliders,
  Edit3,
  RotateCcw,
  Clock,
  Sparkle,
  Mic,
  BookOpen,
  Info,
  ChevronDown,
  ChevronUp,
  Layers,
  Wand2,
  Share2,
  FileDown,
  Subtitles,
  ExternalLink,
  AlertTriangle,
  X,
  ShieldAlert,
  Music,
} from "lucide-react";
import { apiFetchJson, formatClientFetchError } from "../utils/apiFetch";
import {
  DialoguePackage,
  DialogueTurn,
  JLPTLevel,
  DurationMinutes,
  SpeechStyle,
  CharacterAConfig,
  CharacterBConfig,
} from "../types/dialogue";
import { DEFAULT_PRESET_DIALOGUES } from "../data/presetDialogues";
import {
  ClonedVoiceProfile,
  DEFAULT_CLONED_VOICE,
  ADDITIONAL_VOICE_PROFILES,
} from "../data/defaultVoiceClone";
import {
  PHU_SERIAL_CHARACTER,
  PARTNER_SERIAL_CHARACTERS,
  GEMINI_TTS_VOICE_OPTIONS,
  GeminiTtsVoice,
  DialectTier,
} from "../data/serialKaiwaCharacters";
import {
  formatDialogueToPlainText,
  formatDialogueForTtsText,
  formatDialogueToSrt,
  downloadFile,
  downloadWavBlob,
} from "../utils/dialogueExporter";
import { convertWavTo48kHzStudio } from "../utils/audioProcessor";

const DIALOGUE_STORAGE_KEY = "koestudio_dialogue_current_v2";
const DIALOGUE_VOICE_LINKS_KEY = "koestudio_dialogue_voice_links_v1";

const BUILTIN_STUDIO_IDS = new Set([
  DEFAULT_CLONED_VOICE.id,
  ...ADDITIONAL_VOICE_PROFILES.map((p) => p.id),
]);

function isCustomStudioProfile(p: ClonedVoiceProfile): boolean {
  return !p.isSerialKaiwa && !BUILTIN_STUDIO_IDS.has(p.id);
}

function inferGenderFromStudioProfile(p: ClonedVoiceProfile): "male" | "female" {
  const voiceOpt = GEMINI_TTS_VOICE_OPTIONS.find((v) => v.value === p.recommendedBaseVoice);
  if (voiceOpt) return voiceOpt.gender;
  const text = `${p.profileName} ${p.subtitle} ${p.genderAndTimbre}`.toLowerCase();
  return /\b(nữ|female|woman|girl|cô|chị)\b/i.test(text) ? "female" : "male";
}

function findMatchingStudioProfile(
  profiles: ClonedVoiceProfile[],
  target: {
    id: string;
    serialIndex?: number;
    japaneseName: string;
    name?: string;
    gender: "male" | "female";
  }
): { profile?: ClonedVoiceProfile; isCustomClone: boolean } {
  const customList = profiles.filter(isCustomStudioProfile);
  const cleanEnName = (target.name || "")
    .replace(/\(.*?\)/g, "")
    .trim()
    .toLowerCase();

  // 1. Prioritize any custom cloned voice the user created in Tab Phòng Thu for this character
  const customMatch = customList.find((p) => {
    const hay = `${p.profileName} ${p.subtitle}`.toLowerCase();
    const matchesJp = target.japaneseName && hay.includes(target.japaneseName.toLowerCase());
    const matchesEn =
      cleanEnName.length >= 2 &&
      new RegExp(`(^|[^a-z])${cleanEnName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^a-z]|$)`, "i").test(
        hay
      );
    const matchesPhu =
      target.serialIndex === 1 &&
      (hay.includes("フー") || /(^|[^a-zà-ỹ])(phú|phu)([^a-zà-ỹ]|$)/i.test(hay));

    if (!matchesJp && !matchesEn && !matchesPhu) return false;

    // Disambiguate 田中 (nam) vs 田中 (nữ) when gender hint is present in custom profile
    if (target.japaneseName === "田中") {
      const hasFemaleHint = /\b(nữ|nu|female|woman)\b/i.test(hay);
      const hasMaleHint = /\b(nam|male|man)\b/i.test(hay);
      if (target.gender === "female" && hasMaleHint && !hasFemaleHint) return false;
      if (target.gender === "male" && hasFemaleHint && !hasMaleHint) return false;
    }
    return true;
  });

  if (customMatch) {
    return { profile: customMatch, isCustomClone: true };
  }

  // 2. Match exact Serial Kaiwa profile in Tab Phòng Thu (preserving all user edits from Phòng Thu)
  const exactMatch =
    profiles.find((p) => target.serialIndex !== undefined && p.serialIndex === target.serialIndex) ||
    profiles.find((p) => p.id === target.id || p.id === `kaiwa-${target.serialIndex}-${target.id}`);

  return { profile: exactMatch, isCustomClone: false };
}

const KNOWN_DIALOGUE_LABEL_RE =
  /^\s*(?:[-•*・]\s*)?(?:フー|プー|phu|phú|fu|partner|speaker\s*[ab12]?|[ab]\s*(?:さん)?|田中|佐藤|健二|由紀|鈴木|山田|高橋|渡辺|小林|中村|小川|森|井上|木村|林|清水|山口|岡田|藤田|店員|先生|医師|医者|看護師|警察|相手|話者\s*[ab12]?)(?:\s*(?:さん|様|先生|くん|ちゃん|\([^)]*\)|（[^）]*）))?\s*[：:]\s*(?!\d)(.+)$/i;

function cleanDialogueTurnText(rawText: string, extraNames: string[] = []): string {
  let s = String(rawText || "").replace(/プー/g, "フー").trim();
  if (!s) return "";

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
      KNOWN_DIALOGUE_LABEL_RE.test(s) ||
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

export interface DialogueTabProps {
  studioProfiles?: ClonedVoiceProfile[];
  onOpenStudio?: () => void;
}

const DIALECT_BADGE_STYLE: Record<DialectTier, string> = {
  "CHUẨN": "bg-slate-800 text-slate-300 border-slate-700",
  "KANSAI NHẸ": "bg-teal-500/15 text-teal-300 border-teal-500/35",
  "KANSAI VỪA": "bg-amber-500/15 text-amber-300 border-amber-500/40",
  "KANSAI MẠNH": "bg-orange-500/20 text-orange-300 border-orange-500/45",
};

const DIALECT_SHORT_LABEL: Record<DialectTier, string> = {
  "CHUẨN": "Chuẩn",
  "KANSAI NHẸ": "KS Nhẹ",
  "KANSAI VỪA": "KS Vừa",
  "KANSAI MẠNH": "KS Mạnh",
};

const PHU_DEFAULT_CONFIG: CharacterAConfig = {
  id: "Phu",
  name: PHU_SERIAL_CHARACTER.japaneseName,
  gender: "male",
  age: PHU_SERIAL_CHARACTER.age,
  nationality: "Việt Nam",
  location: "Kansai (Osaka / Kyoto), Nhật Bản",
  bio: PHU_SERIAL_CHARACTER.personality,
  voiceName: PHU_SERIAL_CHARACTER.voiceName,
  speed: PHU_SERIAL_CHARACTER.recommendedSpeed,
  stylePrompt: PHU_SERIAL_CHARACTER.stylePrompt,
  dialectTier: PHU_SERIAL_CHARACTER.dialectTier,
  sampleText: PHU_SERIAL_CHARACTER.sampleText,
};

const PARTNER_MALE_VOICE_STYLE =
  "Say this in the voice of a 32-year-old Japanese office worker: calm, low-pitched, polite and dependable. Natural Tokyo-standard Japanese, relaxed business tone, speaks at an even, unhurried pace.";

const PARTNER_FEMALE_VOICE_STYLE =
  "Say this in the voice of a 28-year-old Japanese office woman: soft, low-pitched for a woman, friendly and composed. Standard Japanese, gentle professional tone, clear articulation.";

export interface QuickPartnerPreset {
  serialIndex: number;
  id: string;
  name: string;
  japaneseName: string;
  furigana?: string;
  gender: "male" | "female";
  age: number;
  role: string;
  personality: string;
  speechStyle: SpeechStyle;
  dialectTier: DialectTier;
  icon: string;
  badge: string;
  shortDesc: string;
  voiceName: GeminiTtsVoice;
  voiceNote?: string;
  speed: number;
  stylePrompt: string;
  sampleText: string;
  studioProfileId?: string;
  studioProfileName?: string;
  isCustomStudioClone?: boolean;
}

export const QUICK_PARTNER_PRESETS: QuickPartnerPreset[] = PARTNER_SERIAL_CHARACTERS.map(
  (ch) => ({
    serialIndex: ch.index,
    id: ch.id,
    name: ch.name,
    japaneseName: ch.japaneseName,
    furigana: ch.furigana,
    gender: ch.gender,
    age: ch.age,
    role: ch.role,
    personality: ch.personality,
    speechStyle: ch.speechStyle,
    dialectTier: ch.dialectTier,
    icon: ch.icon,
    badge: ch.badge,
    shortDesc: ch.shortDesc,
    voiceName: ch.voiceName,
    voiceNote: ch.voiceNote,
    speed: ch.recommendedSpeed,
    stylePrompt: ch.stylePrompt,
    sampleText: ch.sampleText,
  })
);

const TOPIC_SUGGESTIONS: Record<JLPTLevel, Array<{ topic: string; setting: string; goals: string }>> = {
  N5: [
    {
      topic: "朝のあいさつと出勤",
      setting: "Cổng công ty tại Kyoto vào buổi sáng",
      goals: "Chào hỏi đầu giờ sáng và hỏi thăm sức khỏe đồng nghiệp",
    },
    {
      topic: "コンビニでお弁当と温め",
      setting: "Cửa hàng tiện lợi gần ga Kyoto giờ nghỉ trưa",
      goals: "Mua cơm hộp, yêu cầu hâm nóng và thanh toán nhanh bằng thẻ IC",
    },
    {
      topic: "京都駅で電車の乗り場を尋ねる",
      setting: "Sảnh trung tâm ga Kyoto",
      goals: "Hỏi nhân viên nhà ga chuyến tàu đi Arashiyama và cách mua vé",
    },
    {
      topic: "カフェで注文とテイクアウト",
      setting: "Quán cà phê nhỏ ven sông Kamo Kyoto",
      goals: "Gọi đồ uống, chọn độ ngọt/đá và xin túi mang về",
    },
  ],
  N4: [
    {
      topic: "同僚と週末の予定と京都観光",
      setting: "Giờ giải lao tại phòng nghỉ công ty",
      goals: "Hỏi thăm kế hoạch cuối tuần, gợi ý điểm ngắm lá đỏ Kiyomizudera",
    },
    {
      topic: "スーパーで探している食材を聞く",
      setting: "Siêu thị Fressay Kyoto",
      goals: "Hỏi nhân viên vị trí quầy nước tương đặc sản và rau củ tươi",
    },
    {
      topic: "ご近所さんへの挨拶とゴミ出し相談",
      setting: "Khu vực đổ rác chung khu phố cổ Kyoto",
      goals: "Chào hỏi hàng xóm và xác nhận ngày phân loại rác cháy được",
    },
    {
      topic: "京都の病院で受付と症状説明",
      setting: "Bàn tiếp tân phòng khám nội khoa tại Kyoto",
      goals: "Trình thẻ bảo hiểm y tế, mô tả triệu chứng cảm cúm và đau họng",
    },
  ],
  N3: [
    {
      topic: "銀行窓口での口座手続き相談",
      setting: "Quầy giao dịch ngân hàng Kyoto vào buổi chiều",
      goals: "Cập nhật thông tin thẻ lưu trú và địa chỉ liên lạc",
    },
    {
      topic: "仕事の進捗報告とリーダーへの相談",
      setting: "Bàn làm việc tại văn phòng công ty",
      goals: "Báo cáo hoàn thành giai đoạn 1, xin chỉ dẫn xử lý công việc phát sinh",
    },
    {
      topic: "区役所で住民票の発行手続き",
      setting: "Văn phòng ủy ban quận Nakagyo, Kyoto",
      goals: "Điền đơn xin cấp phiếu cư trú và nộp lệ phí hành chính",
    },
    {
      topic: "不動産屋で京都のアパート賃貸相談",
      setting: "Công ty bất động sản gần ga Karasuma",
      goals: "Trao đổi tiêu chí phòng trọ: gần ga, yên tĩnh, chi phí đầu vào hợp lý",
    },
  ],
  N2: [
    {
      topic: "取引先との打ち合わせと日程調整",
      setting: "Phòng họp trực tuyến công ty",
      goals: "Trao đổi kế hoạch hợp tác quý mới và thống nhất lịch làm việc",
    },
    {
      topic: "職場の後輩へのアドバイスと業務改善",
      setting: "Khu vực cà phê công ty",
      goals: "Lắng nghe khó khăn của đồng nghiệp mới và chia sẻ kinh nghiệm xử lý",
    },
    {
      topic: "京都の伝統工芸体験の予約と確認",
      setting: "Xưởng làm quạt truyền thống Kyoto",
      goals: "Đặt lịch trải nghiệm làm quạt xếp và xác nhận yêu cầu trang phục",
    },
    {
      topic: "地域の防災訓練と自治会ミーティング",
      setting: "Nhà sinh hoạt cộng đồng khu phố Kyoto",
      goals: "Thảo luận phân công nhiệm vụ phòng chống bão và kiểm tra bình cứu hỏa",
    },
  ],
};

export const DialogueTab: React.FC<DialogueTabProps> = ({
  studioProfiles,
  onOpenStudio,
}) => {
  const effectiveStudioProfiles = useMemo<ClonedVoiceProfile[]>(
    () =>
      studioProfiles && studioProfiles.length > 0
        ? studioProfiles
        : [DEFAULT_CLONED_VOICE, ...ADDITIONAL_VOICE_PROFILES],
    [studioProfiles]
  );

  const customStudioProfiles = useMemo(
    () => effectiveStudioProfiles.filter(isCustomStudioProfile),
    [effectiveStudioProfiles]
  );

  const serialStudioProfiles = useMemo(
    () => effectiveStudioProfiles.filter((p) => p.isSerialKaiwa),
    [effectiveStudioProfiles]
  );

  const otherStudioProfiles = useMemo(
    () => effectiveStudioProfiles.filter((p) => !p.isSerialKaiwa && !isCustomStudioProfile(p)),
    [effectiveStudioProfiles]
  );

  // Resolve all 20 Partner presets directly against live voices created/edited in Tab Phòng Thu
  const resolvedPartnerPresets = useMemo<QuickPartnerPreset[]>(() => {
    return QUICK_PARTNER_PRESETS.map((preset) => {
      const { profile, isCustomClone } = findMatchingStudioProfile(effectiveStudioProfiles, {
        id: preset.id,
        serialIndex: preset.serialIndex,
        japaneseName: preset.japaneseName,
        name: preset.name,
        gender: preset.gender,
      });
      if (!profile) return preset;
      return {
        ...preset,
        voiceName: profile.recommendedBaseVoice || preset.voiceName,
        speed: profile.recommendedSpeed || preset.speed,
        stylePrompt: profile.stylePrompt || preset.stylePrompt,
        sampleText: profile.sampleText || preset.sampleText,
        dialectTier: profile.dialectTier || preset.dialectTier,
        studioProfileId: profile.id,
        studioProfileName: profile.profileName,
        isCustomStudioClone: isCustomClone,
      };
    });
  }, [effectiveStudioProfiles]);

  // 1. Lesson Metadata State
  const [episode, setEpisode] = useState<number>(1);
  const [topic, setTopic] = useState<string>("朝のあいさつと出勤");
  const [level, setLevel] = useState<JLPTLevel>("N5");
  const [durationMinutes, setDurationMinutes] = useState<DurationMinutes>(1);
  const [setting, setSetting] = useState<string>("Cổng công ty tại Kyoto vào buổi sáng");
  const [goals, setGoals] = useState<string>("Chào hỏi đầu giờ sáng và hỏi thăm sức khỏe đồng nghiệp");

  // Restore saved Studio voice links so switching tabs keeps exact Studio bindings
  const savedVoiceLinks = useMemo<{
    phuProfileId?: string;
    partnerPresetId?: string;
    partnerProfileId?: string;
  }>(() => {
    try {
      const raw = localStorage.getItem(DIALOGUE_VOICE_LINKS_KEY);
      if (raw) return JSON.parse(raw);
    } catch {
      // ignore
    }
    return {};
  }, []);

  // 2. Character State (Initialized directly from Tab Phòng Thu voices)
  const [characterA, setCharacterA] = useState<CharacterAConfig>(() => {
    const savedProfile = savedVoiceLinks.phuProfileId
      ? effectiveStudioProfiles.find((p) => p.id === savedVoiceLinks.phuProfileId)
      : undefined;
    const resolved =
      savedProfile ||
      findMatchingStudioProfile(effectiveStudioProfiles, {
        id: PHU_SERIAL_CHARACTER.id,
        serialIndex: 1,
        japaneseName: PHU_SERIAL_CHARACTER.japaneseName,
        name: PHU_SERIAL_CHARACTER.name,
        gender: "male",
      }).profile;

    if (resolved) {
      return {
        ...PHU_DEFAULT_CONFIG,
        voiceName: resolved.recommendedBaseVoice || PHU_DEFAULT_CONFIG.voiceName,
        speed: resolved.recommendedSpeed || PHU_DEFAULT_CONFIG.speed,
        stylePrompt: resolved.stylePrompt || PHU_DEFAULT_CONFIG.stylePrompt,
        sampleText: resolved.sampleText || PHU_DEFAULT_CONFIG.sampleText,
        dialectTier: resolved.dialectTier || PHU_DEFAULT_CONFIG.dialectTier,
        studioProfileId: resolved.id,
        studioProfileName: resolved.profileName,
      };
    }
    return PHU_DEFAULT_CONFIG;
  });

  const initialPreset =
    resolvedPartnerPresets.find((p) => p.id === savedVoiceLinks.partnerPresetId) ||
    resolvedPartnerPresets[0];

  const [characterB, setCharacterB] = useState<CharacterBConfig>(() => {
    const savedProfile = savedVoiceLinks.partnerProfileId
      ? effectiveStudioProfiles.find((p) => p.id === savedVoiceLinks.partnerProfileId)
      : undefined;

    if (savedProfile && savedVoiceLinks.partnerPresetId === "studio_custom") {
      const inferredGender = inferGenderFromStudioProfile(savedProfile);
      return {
        id: "Partner",
        name: savedProfile.profileName.replace(/^\d+\.\s*/, "").slice(0, 24),
        gender: inferredGender,
        age: 30,
        role: "Nhân vật từ Phòng Thu",
        personality: savedProfile.genderAndTimbre || "Tự nhiên, chân thực",
        speechStyle: "polite",
        voiceName: savedProfile.recommendedBaseVoice,
        speed: savedProfile.recommendedSpeed || 0.8,
        stylePrompt: savedProfile.stylePrompt,
        dialectTier: savedProfile.dialectTier || "CHUẨN",
        sampleText: savedProfile.sampleText || savedProfile.referenceTranscript?.slice(0, 120),
        studioProfileId: savedProfile.id,
        studioProfileName: savedProfile.profileName,
      };
    }

    const activeStudio = savedProfile ||
      (initialPreset.studioProfileId
        ? effectiveStudioProfiles.find((p) => p.id === initialPreset.studioProfileId)
        : undefined);

    return {
      id: "Partner",
      name: initialPreset.japaneseName,
      gender: initialPreset.gender,
      age: initialPreset.age,
      role: initialPreset.role,
      personality: initialPreset.personality,
      speechStyle: initialPreset.speechStyle,
      voiceName: activeStudio?.recommendedBaseVoice || initialPreset.voiceName,
      speed: activeStudio?.recommendedSpeed || initialPreset.speed,
      stylePrompt: activeStudio?.stylePrompt || initialPreset.stylePrompt,
      dialectTier: activeStudio?.dialectTier || initialPreset.dialectTier,
      sampleText: activeStudio?.sampleText || initialPreset.sampleText,
      studioProfileId: activeStudio?.id || initialPreset.studioProfileId,
      studioProfileName: activeStudio?.profileName || initialPreset.studioProfileName,
    };
  });

  const [selectedPresetPartnerId, setSelectedPresetPartnerId] = useState<string>(
    savedVoiceLinks.partnerPresetId || initialPreset.id
  );
  const [showAdvancedSettings, setShowAdvancedSettings] = useState<boolean>(false);

  // Persist Studio voice link selection
  useEffect(() => {
    try {
      localStorage.setItem(
        DIALOGUE_VOICE_LINKS_KEY,
        JSON.stringify({
          phuProfileId: characterA.studioProfileId,
          partnerPresetId: selectedPresetPartnerId,
          partnerProfileId: characterB.studioProfileId,
        })
      );
    } catch {
      // ignore
    }
  }, [characterA.studioProfileId, characterB.studioProfileId, selectedPresetPartnerId]);

  // Live auto-sync whenever voices in Tab Phòng Thu are edited or newly cloned
  useEffect(() => {
    setCharacterA((prev) => {
      const linked =
        (prev.studioProfileId
          ? effectiveStudioProfiles.find((p) => p.id === prev.studioProfileId)
          : undefined) ||
        findMatchingStudioProfile(effectiveStudioProfiles, {
          id: PHU_SERIAL_CHARACTER.id,
          serialIndex: 1,
          japaneseName: PHU_SERIAL_CHARACTER.japaneseName,
          name: PHU_SERIAL_CHARACTER.name,
          gender: "male",
        }).profile;
      if (!linked) return prev;
      if (
        prev.studioProfileId === linked.id &&
        prev.studioProfileName === linked.profileName &&
        prev.voiceName === linked.recommendedBaseVoice &&
        prev.stylePrompt === linked.stylePrompt &&
        prev.sampleText === (linked.sampleText || prev.sampleText)
      ) {
        return prev;
      }
      return {
        ...prev,
        voiceName: linked.recommendedBaseVoice || prev.voiceName,
        stylePrompt: linked.stylePrompt || prev.stylePrompt,
        speed: linked.recommendedSpeed || prev.speed,
        sampleText: linked.sampleText || prev.sampleText,
        dialectTier: linked.dialectTier || prev.dialectTier,
        studioProfileId: linked.id,
        studioProfileName: linked.profileName,
      };
    });

    setCharacterB((prev) => {
      const linked = prev.studioProfileId
        ? effectiveStudioProfiles.find((p) => p.id === prev.studioProfileId)
        : undefined;
      if (!linked) return prev;
      if (
        prev.studioProfileName === linked.profileName &&
        prev.voiceName === linked.recommendedBaseVoice &&
        prev.stylePrompt === linked.stylePrompt &&
        prev.sampleText === (linked.sampleText || prev.sampleText)
      ) {
        return prev;
      }
      return {
        ...prev,
        voiceName: linked.recommendedBaseVoice || prev.voiceName,
        stylePrompt: linked.stylePrompt || prev.stylePrompt,
        speed: linked.recommendedSpeed || prev.speed,
        sampleText: linked.sampleText || prev.sampleText,
        dialectTier: linked.dialectTier || prev.dialectTier,
        studioProfileName: linked.profileName,
      };
    });
  }, [effectiveStudioProfiles]);

  const handleAssignStudioProfileToPhu = (profileId: string) => {
    const profile = effectiveStudioProfiles.find((p) => p.id === profileId);
    if (!profile) return;
    setCharacterA((prev) => ({
      ...prev,
      voiceName: profile.recommendedBaseVoice,
      speed: profile.recommendedSpeed || prev.speed,
      stylePrompt: profile.stylePrompt,
      sampleText: profile.sampleText || prev.sampleText,
      dialectTier: profile.dialectTier || prev.dialectTier,
      studioProfileId: profile.id,
      studioProfileName: profile.profileName,
    }));
    setTurns((prev) => prev.map((t) => (t.speaker === "Phu" ? { ...t, audioBase64: undefined } : t)));
    setFullAudioBase64(null);
    setAudioTotalDuration(0);
    showToast(`Đã gắn giọng Phòng Thu cho フー: ${profile.profileName} (${profile.recommendedBaseVoice})`);
  };

  const handleAssignStudioProfileToPartner = (profileId: string, useAsCustomCharacter = false) => {
    const profile = effectiveStudioProfiles.find((p) => p.id === profileId);
    if (!profile) return;

    // If user selected one of the 20 Serial Kaiwa profiles directly, also sync matching preset metadata
    const matchingPreset = resolvedPartnerPresets.find(
      (p) => p.studioProfileId === profile.id || (profile.serialIndex && p.serialIndex === profile.serialIndex)
    );

    if (matchingPreset && !useAsCustomCharacter) {
      setSelectedPresetPartnerId(matchingPreset.id);
      setCharacterB({
        id: "Partner",
        name: matchingPreset.japaneseName,
        gender: matchingPreset.gender,
        age: matchingPreset.age,
        role: matchingPreset.role,
        personality: matchingPreset.personality,
        speechStyle: matchingPreset.speechStyle,
        voiceName: profile.recommendedBaseVoice,
        speed: profile.recommendedSpeed || matchingPreset.speed,
        stylePrompt: profile.stylePrompt,
        dialectTier: profile.dialectTier || matchingPreset.dialectTier,
        sampleText: profile.sampleText || matchingPreset.sampleText,
        studioProfileId: profile.id,
        studioProfileName: profile.profileName,
      });
    } else if (useAsCustomCharacter) {
      const inferredGender = inferGenderFromStudioProfile(profile);
      setSelectedPresetPartnerId("studio_custom");
      setCharacterB((prev) => ({
        ...prev,
        name: profile.profileName.replace(/^\d+\.\s*/, "").slice(0, 24),
        gender: inferredGender,
        role: "Giọng tạo từ Phòng Thu",
        personality: profile.genderAndTimbre || prev.personality,
        voiceName: profile.recommendedBaseVoice,
        speed: profile.recommendedSpeed || 0.8,
        stylePrompt: profile.stylePrompt,
        dialectTier: profile.dialectTier || "CHUẨN",
        sampleText:
          profile.sampleText ||
          profile.referenceTranscript?.split(/\n+/).find(Boolean)?.slice(0, 120) ||
          prev.sampleText,
        studioProfileId: profile.id,
        studioProfileName: profile.profileName,
      }));
    } else {
      setCharacterB((prev) => ({
        ...prev,
        voiceName: profile.recommendedBaseVoice,
        speed: profile.recommendedSpeed || prev.speed,
        stylePrompt: profile.stylePrompt,
        dialectTier: profile.dialectTier || prev.dialectTier,
        sampleText: profile.sampleText || prev.sampleText,
        studioProfileId: profile.id,
        studioProfileName: profile.profileName,
      }));
    }

    setTurns((prev) => prev.map((t) => (t.speaker !== "Phu" ? { ...t, audioBase64: undefined } : t)));
    setFullAudioBase64(null);
    setAudioTotalDuration(0);
    showToast(`Đã dùng giọng Phòng Thu cho Nhân vật B: ${profile.profileName} (${profile.recommendedBaseVoice})`);
  };

  const handleSelectQuickPartner = (preset: QuickPartnerPreset) => {
    setSelectedPresetPartnerId(preset.id);
    const isFemale = preset.gender === "female";
    setCharacterB({
      id: "Partner",
      name: preset.japaneseName,
      gender: preset.gender,
      age: preset.age,
      role: preset.role,
      personality: preset.personality,
      speechStyle: preset.speechStyle,
      voiceName: preset.voiceName,
      speed: preset.speed,
      stylePrompt: preset.stylePrompt,
      dialectTier: preset.dialectTier,
      sampleText: preset.sampleText,
      studioProfileId: preset.studioProfileId,
      studioProfileName: preset.studioProfileName,
    });
    // Invalidate cached audio so new voice takes effect
    setTurns((prev) => prev.map((t) => ({ ...t, audioBase64: undefined })));
    setFullAudioBase64(null);
    setAudioTotalDuration(0);
    showToast(
      `Đã chọn #${preset.serialIndex} ${preset.japaneseName} (${preset.role} · ${
        isFemale ? "Nữ" : "Nam"
      } · Giọng Phòng Thu: ${preset.voiceName}${preset.isCustomStudioClone ? " · Clone" : ""})`
    );
  };

  const handleTogglePartnerGender = (targetGender: "female" | "male", voice?: GeminiTtsVoice) => {
    const isFemale = targetGender === "female";
    const voiceName: GeminiTtsVoice = voice || (isFemale ? "Callirrhoe" : "Algieba");
    setCharacterB((prev) => {
      let updatedRole = prev.role;
      if (isFemale && prev.role.includes("nam")) {
        updatedRole = prev.role.replace(/nam/i, "nữ");
      } else if (!isFemale && prev.role.includes("nữ")) {
        updatedRole = prev.role.replace(/nữ/i, "nam");
      } else if (isFemale && !prev.role.includes("nữ")) {
        updatedRole = `${prev.role} (Nữ)`;
      }
      return {
        ...prev,
        gender: targetGender,
        role: updatedRole,
        voiceName,
        speed: 0.8,
        stylePrompt: isFemale ? PARTNER_FEMALE_VOICE_STYLE : PARTNER_MALE_VOICE_STYLE,
      };
    });
    // Invalidate cached turn audio so new voice is synthesized immediately
    setTurns((prev) => prev.map((t) => ({ ...t, audioBase64: undefined })));
    setFullAudioBase64(null);
    setAudioTotalDuration(0);
    showToast(
      `Đã chuyển nhân vật sang ${
        isFemale
          ? `NỮ (Giọng nền: ${voiceName} · 0.80x)`
          : `NAM (Giọng nền: ${voiceName} · 0.80x)`
      }`
    );
  };

  // Tab Mode: 'auto' (Tạo tự động 3 bước) vs 'import' (Dán kịch bản thoại có sẵn)
  const [creationMode, setCreationMode] = useState<"auto" | "import">("auto");
  const [rawScriptInput, setRawScriptInput] = useState<string>("");
  const [importGender, setImportGender] = useState<"female" | "male" | "auto">("female");
  const [isImportingScript, setIsImportingScript] = useState<boolean>(false);

  const SAMPLE_USER_SCRIPT = `田中：フーさん、今週末は何か予定がありますか。

フー：まだ決めていません。天気がよかったら、どこかへ出かけたいと思っています。

田中：いいですね。京都には観光する場所がたくさんありますよね。

フー：そうですね。京都に住んでいますが、まだ行ったことがない場所も多いんです。

田中：それなら、嵐山に行ってみたらどうですか。景色がきれいですし、散歩するのにもいいですよ。

フー：嵐山ですか。名前は聞いたことがありますが、まだ行ったことがありません。

田中：渡月橋の近くを歩いたり、おいしいものを食べたりできますよ。

フー：いいですね。一人で行くより、誰かと一緒に行ったほうが楽しそうですね。

田中：じゃあ、よかったら一緒に行きませんか。

フー：本当ですか。ぜひ行きたいです！

田中：じゃあ、土曜日の朝、駅で待ち合わせましょう。

フー：わかりました。楽しみにしています！

田中：私もです。じゃあ、また明日！`;

  const handleImportRawScript = async (customScript?: string) => {
    const textToImport = (typeof customScript === "string" ? customScript : rawScriptInput).trim();
    if (!textToImport) {
      showToast("Vui lòng dán hoặc nhập nội dung kịch bản thoại!");
      return;
    }
    setIsImportingScript(true);
    if (audioRef.current) {
      audioRef.current.pause();
      setIsPlayingFullAudio(false);
    }
    try {
      const { res, data } = await apiFetchJson<any>("/api/dialogue/import-script", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          rawScript: textToImport,
          preferredGender: importGender,
        }),
      });
      if (!res.ok) {
        throw new Error(data?.error || "Không thể phân tích kịch bản.");
      }

      if (data.title) setTopic(data.title);
      if (data.level) setLevel(data.level);
      if (data.setting) setSetting(data.setting);
      if (data.goals) setGoals(data.goals);

      if (data.partnerCharacter) {
        const p = data.partnerCharacter;
        const isFemale = p.gender === "female";
        const matchedStudioPreset =
          resolvedPartnerPresets.find(
            (pr) => pr.japaneseName === p.name && pr.gender === (isFemale ? "female" : "male")
          ) || resolvedPartnerPresets.find((pr) => pr.japaneseName === p.name);

        if (matchedStudioPreset) {
          setCharacterB({
            id: "Partner",
            name: matchedStudioPreset.japaneseName,
            gender: matchedStudioPreset.gender,
            age: Number(p.age) || matchedStudioPreset.age,
            role: p.role || matchedStudioPreset.role,
            personality: p.personality || matchedStudioPreset.personality,
            speechStyle: p.speechStyle || matchedStudioPreset.speechStyle,
            voiceName: matchedStudioPreset.voiceName,
            speed: matchedStudioPreset.speed,
            stylePrompt: matchedStudioPreset.stylePrompt,
            dialectTier: matchedStudioPreset.dialectTier,
            sampleText: matchedStudioPreset.sampleText,
            studioProfileId: matchedStudioPreset.studioProfileId,
            studioProfileName: matchedStudioPreset.studioProfileName,
          });
          setSelectedPresetPartnerId(matchedStudioPreset.id);
        } else {
          setCharacterB({
            id: "Partner",
            name: p.name || "田中",
            gender: isFemale ? "female" : "male",
            age: Number(p.age) || (isFemale ? 28 : 32),
            role: p.role || (isFemale ? "Đồng nghiệp nữ" : "Đồng nghiệp nam"),
            personality: p.personality || "Thân thiện, cởi mở",
            speechStyle: p.speechStyle || "polite",
            voiceName: isFemale ? "Callirrhoe" : "Algieba",
            speed: 0.8,
            stylePrompt: isFemale ? PARTNER_FEMALE_VOICE_STYLE : PARTNER_MALE_VOICE_STYLE,
          });
          setSelectedPresetPartnerId("custom");
        }
      }

      if (Array.isArray(data.dialogue) && data.dialogue.length > 0) {
        const partnerNameList = data.partnerCharacter?.name ? [data.partnerCharacter.name] : [];
        setTurns(
          data.dialogue.map((t: any) => ({
            ...t,
            text: cleanDialogueTurnText(t.text, partnerNameList),
            audioBase64: undefined,
          }))
        );
        setFullAudioBase64(null);
        setAudioTotalDuration(0);
        showToast(
          `Đã nhận diện nhân vật "${data.partnerCharacter?.name}" (đồng bộ giọng Phòng Thu) & tải ${data.dialogue.length} câu thoại!`
        );
      } else {
        throw new Error("Không tìm thấy câu thoại hợp lệ.");
      }
    } catch (err: any) {
      showToast(`Lỗi: ${formatClientFetchError(err, "Phân tích kịch bản thất bại")}`);
    } finally {
      setIsImportingScript(false);
    }
  };

  // 3. Dialogue turns state
  const [turns, setTurns] = useState<DialogueTurn[]>(() => {
    try {
      const saved = localStorage.getItem(DIALOGUE_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed?.dialogue) && parsed.dialogue.length > 0) {
          return parsed.dialogue.map((t: DialogueTurn) => ({
            ...t,
            text: typeof t.text === "string" ? cleanDialogueTurnText(t.text) : t.text,
          }));
        }
      }
    } catch {
      // fallback
    }
    return DEFAULT_PRESET_DIALOGUES[0].dialogue;
  });

  // Edit inline mode
  const [isEditingMode, setIsEditingMode] = useState<boolean>(false);

  // Audio generation & playback state
  const [isGeneratingDialogue, setIsGeneratingDialogue] = useState<boolean>(false);
  const [isSuggestingPartner, setIsSuggestingPartner] = useState<boolean>(false);
  const [isSynthesizingFull, setIsSynthesizingFull] = useState<boolean>(false);
  const [synthesizingTurnId, setSynthesizingTurnId] = useState<string | null>(null);
  const [regeneratingTurnIndex, setRegeneratingTurnIndex] = useState<number | null>(null);
  const [testingVoiceSpeaker, setTestingVoiceSpeaker] = useState<"Phu" | "Partner" | null>(null);

  // Audio Playback
  const [fullAudioBase64, setFullAudioBase64] = useState<string | null>(null);
  const [isPlayingFullAudio, setIsPlayingFullAudio] = useState<boolean>(false);
  const [audioCurrentTime, setAudioCurrentTime] = useState<number>(0);
  const [audioTotalDuration, setAudioTotalDuration] = useState<number>(0);
  const [activePlaybackTurnIndex, setActivePlaybackTurnIndex] = useState<number | null>(null);
  // Master Dialogue Export Sample Rate (48kHz Studio Master by default)
  const [dialogueSampleRate, setDialogueSampleRate] = useState<48000 | 24000>(48000);

  // Device SpeechSynthesis Full Audio Playback State
  const [isPlayingDeviceFullAudio, setIsPlayingDeviceFullAudio] = useState<boolean>(false);
  const [devicePlaybackTurnIndex, setDevicePlaybackTurnIndex] = useState<number | null>(null);
  const deviceSpeechPlayingRef = useRef<boolean>(false);

  // Notification Toast
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 3200);
  };

  // Quota Exceeded Notification Modal State
  const [quotaExceededNotice, setQuotaExceededNotice] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    detail?: string;
  } | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const singleAudioRef = useRef<HTMLAudioElement | null>(null);

  // Persist current package state
  const currentPackage: DialoguePackage = useMemo(
    () => ({
      episode,
      serialName: "毎日の日本語会話",
      title: topic,
      level,
      duration_seconds: durationMinutes * 60,
      setting,
      goals,
      characters: [
        {
          id: "Phu",
          name: characterA.name,
          voice: "male",
          speed: characterA.speed,
          voiceName: characterA.voiceName,
        },
        {
          id: "Partner",
          name: characterB.name,
          voice: characterB.gender,
          role: characterB.role,
          speed: characterB.speed,
          voiceName: characterB.voiceName,
        },
      ],
      dialogue: turns,
      fullAudioBase64: fullAudioBase64 || undefined,
      totalDurationSeconds: audioTotalDuration || undefined,
    }),
    [
      episode,
      topic,
      level,
      durationMinutes,
      setting,
      goals,
      characterA,
      characterB,
      turns,
      fullAudioBase64,
      audioTotalDuration,
    ]
  );

  useEffect(() => {
    try {
      localStorage.setItem(DIALOGUE_STORAGE_KEY, JSON.stringify(currentPackage));
    } catch {
      // ignore quota
    }
  }, [currentPackage]);

  // Audio timeupdate tracking
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const handleTimeUpdate = () => {
      setAudioCurrentTime(audio.currentTime);
      // Determine which turn is active
      const activeIdx = turns.findIndex((t) => {
        if (t.startSec === undefined || t.endSec === undefined) return false;
        return audio.currentTime >= t.startSec && audio.currentTime <= t.endSec + 0.1;
      });
      setActivePlaybackTurnIndex(activeIdx >= 0 ? activeIdx : null);
    };

    const handleEnded = () => {
      setIsPlayingFullAudio(false);
      setActivePlaybackTurnIndex(null);
      setAudioCurrentTime(0);
    };

    audio.addEventListener("timeupdate", handleTimeUpdate);
    audio.addEventListener("ended", handleEnded);
    return () => {
      audio.removeEventListener("timeupdate", handleTimeUpdate);
      audio.removeEventListener("ended", handleEnded);
    };
  }, [turns]);

  // Handler: Load Preset Dialogue
  const handleLoadPreset = (preset: DialoguePackage) => {
    if (audioRef.current) {
      audioRef.current.pause();
      setIsPlayingFullAudio(false);
    }
    setEpisode(preset.episode);
    setTopic(preset.title);
    setLevel(preset.level);
    setDurationMinutes((preset.duration_seconds >= 120 ? 2 : 1) as DurationMinutes);
    setSetting(preset.setting);
    setGoals(preset.goals);
    setTurns(
      preset.dialogue.map((t) => ({
        ...t,
        text: cleanDialogueTurnText(t.text),
      }))
    );

    const partnerChar = preset.characters.find((c) => c.id === "Partner");
    if (partnerChar) {
      const isFemale = partnerChar.voice === "female";
      const matchedStudioPreset =
        resolvedPartnerPresets.find(
          (pr) => pr.japaneseName === partnerChar.name && pr.gender === (isFemale ? "female" : "male")
        ) || resolvedPartnerPresets.find((pr) => pr.japaneseName === partnerChar.name);

      if (matchedStudioPreset) {
        setSelectedPresetPartnerId(matchedStudioPreset.id);
        setCharacterB({
          id: "Partner",
          name: matchedStudioPreset.japaneseName,
          gender: matchedStudioPreset.gender,
          age: matchedStudioPreset.age,
          role: partnerChar.role || matchedStudioPreset.role,
          personality: matchedStudioPreset.personality,
          speechStyle: matchedStudioPreset.speechStyle,
          voiceName: matchedStudioPreset.voiceName,
          speed: matchedStudioPreset.speed,
          stylePrompt: matchedStudioPreset.stylePrompt,
          dialectTier: matchedStudioPreset.dialectTier,
          sampleText: matchedStudioPreset.sampleText,
          studioProfileId: matchedStudioPreset.studioProfileId,
          studioProfileName: matchedStudioPreset.studioProfileName,
        });
      } else {
        setCharacterB({
          id: "Partner",
          name: partnerChar.name,
          gender: isFemale ? "female" : "male",
          age: isFemale ? 28 : 34,
          role: partnerChar.role || (isFemale ? "Nhân viên" : "Đồng nghiệp"),
          personality: isFemale ? "Ân cần, chu đáo, lịch thiệp" : "Thân thiện, cởi mở",
          speechStyle: isFemale ? "polite" : "casual",
          voiceName: (partnerChar.voiceName as GeminiTtsVoice) || (isFemale ? "Callirrhoe" : "Algieba"),
          speed: partnerChar.speed || 0.8,
          stylePrompt: isFemale ? PARTNER_FEMALE_VOICE_STYLE : PARTNER_MALE_VOICE_STYLE,
        });
      }
    }
    setFullAudioBase64(null);
    setAudioTotalDuration(0);
    showToast(`Đã tải kịch bản: Tập ${preset.episode} · ${preset.title}`);
  };

  // Handler: Suggest Partner automatically
  const handleAutoSuggestPartner = async () => {
    setIsSuggestingPartner(true);
    try {
      const { res, data } = await apiFetchJson<any>("/api/dialogue/auto-partner", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topic, setting, level }),
      });
      if (!res.ok) {
        throw new Error(data?.error || "Không thể tự động gợi ý nhân vật.");
      }
      const isFemale = data.gender === "female";
      const matchedStudioPreset =
        resolvedPartnerPresets.find(
          (pr) => pr.japaneseName === data.name && pr.gender === (isFemale ? "female" : "male")
        ) || resolvedPartnerPresets.find((pr) => pr.japaneseName === data.name);

      if (matchedStudioPreset) {
        setSelectedPresetPartnerId(matchedStudioPreset.id);
        setCharacterB({
          id: "Partner",
          name: matchedStudioPreset.japaneseName,
          gender: matchedStudioPreset.gender,
          age: Number(data.age) || matchedStudioPreset.age,
          role: data.role || matchedStudioPreset.role,
          personality: data.personality || matchedStudioPreset.personality,
          speechStyle: (data.speechStyle as SpeechStyle) || matchedStudioPreset.speechStyle,
          voiceName: matchedStudioPreset.voiceName,
          speed: matchedStudioPreset.speed,
          stylePrompt: matchedStudioPreset.stylePrompt,
          dialectTier: matchedStudioPreset.dialectTier,
          sampleText: matchedStudioPreset.sampleText,
          studioProfileId: matchedStudioPreset.studioProfileId,
          studioProfileName: matchedStudioPreset.studioProfileName,
        });
        showToast(
          `Đã gợi ý ${matchedStudioPreset.japaneseName} · Dùng giọng Phòng Thu (${matchedStudioPreset.voiceName})`
        );
      } else {
        setCharacterB({
          id: "Partner",
          name: data.name || (isFemale ? "佐藤" : "田中"),
          gender: isFemale ? "female" : "male",
          age: Number(data.age) || (isFemale ? 28 : 34),
          role: data.role || (isFemale ? "Nhân viên dịch vụ" : "Đồng nghiệp người Nhật"),
          personality: data.personality || "Thân thiện, cởi mở, chu đáo",
          speechStyle: (data.speechStyle as SpeechStyle) || (isFemale ? "polite" : "casual"),
          voiceName: (data.voiceName as GeminiTtsVoice) || (isFemale ? "Callirrhoe" : "Algieba"),
          speed: Number(data.speed) || 0.8,
          stylePrompt: isFemale ? PARTNER_FEMALE_VOICE_STYLE : PARTNER_MALE_VOICE_STYLE,
        });
        setSelectedPresetPartnerId("custom");
        showToast(`Đã gợi ý nhân vật B: ${data.name} (${data.role})`);
      }
    } catch (err: any) {
      showToast(`Lỗi: ${formatClientFetchError(err, "Gợi ý nhân vật thất bại")}`);
    } finally {
      setIsSuggestingPartner(false);
    }
  };

  // Handler: Generate Full Dialogue
  const handleGenerateDialogue = async (isRegenerate = false) => {
    setIsGeneratingDialogue(true);
    if (audioRef.current) {
      audioRef.current.pause();
      setIsPlayingFullAudio(false);
    }
    try {
      const { res, data } = await apiFetchJson<any>("/api/dialogue/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          episode,
          topic,
          level,
          duration_seconds: durationMinutes * 60,
          setting,
          goals,
          characterA,
          characterB,
        }),
      });
      if (!res.ok) {
        throw new Error(data?.error || "Không thể tạo hội thoại.");
      }
      if (data.setting) {
        setSetting(data.setting);
      }
      if (data.goals) {
        setGoals(data.goals);
      }
      if (Array.isArray(data.dialogue) && data.dialogue.length > 0) {
        setTurns(
          data.dialogue.map((t: DialogueTurn) => ({
            ...t,
            text: cleanDialogueTurnText(t.text, [characterA.name, characterB.name]),
          }))
        );
        setFullAudioBase64(null);
        setAudioTotalDuration(0);
        showToast(
          isRegenerate
            ? `Đã tạo lại hội thoại (${data.dialogue.length} câu thoại)`
            : `Đã tự động tạo ${data.dialogue.length} câu thoại cho chủ đề: "${topic}"!`
        );
      } else {
        throw new Error("Dữ liệu hội thoại trả về không có lượt thoại nào.");
      }
    } catch (err: any) {
      showToast(`Lỗi: ${formatClientFetchError(err, "Tạo hội thoại thất bại")}`);
    } finally {
      setIsGeneratingDialogue(false);
    }
  };

  // Handler: Regenerate Single Turn
  const handleRegenerateSingleTurn = async (turnIndex: number) => {
    setRegeneratingTurnIndex(turnIndex);
    try {
      const lightweightTurns = turns.map(({ id, speaker, text, translationVi }) => ({
        id,
        speaker,
        text,
        translationVi,
      }));
      const { res, data } = await apiFetchJson<any>("/api/dialogue/regenerate-turn", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic,
          level,
          setting,
          characterB,
          dialogue: lightweightTurns,
          targetIndex: turnIndex,
        }),
      });
      if (!res.ok) {
        throw new Error(data?.error || "Không thể tạo lại câu này.");
      }
      setTurns((prev) =>
        prev.map((t, idx) =>
          idx === turnIndex
            ? {
                ...t,
                text: cleanDialogueTurnText(data.text || t.text, [characterA.name, characterB.name]),
                translationVi: data.translationVi || t.translationVi,
                audioBase64: undefined,
              }
            : t
        )
      );
      showToast(`Đã tạo lại câu thoại #${turnIndex + 1}!`);
    } catch (err: any) {
      showToast(`Lỗi: ${formatClientFetchError(err, "Tạo lại câu thất bại")}`);
    } finally {
      setRegeneratingTurnIndex(null);
    }
  };

  // Dedicated helper to play a single turn via browser SpeechSynthesis
  const playDeviceTurnSpeech = (turn: DialogueTurn) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      showToast("Trình duyệt không hỗ trợ Web Speech API.");
      return;
    }
    try {
      window.speechSynthesis.cancel();
      const cleanedText = cleanDialogueTurnText(turn.text, [characterA.name, characterB.name]);
      const utter = new SpeechSynthesisUtterance(cleanedText);
      utter.lang = "ja-JP";
      const isPhu = turn.speaker === "Phu";
      utter.rate = isPhu ? characterA.speed || 0.9 : characterB.speed || 0.9;
      const isFemale = isPhu ? false : characterB.gender === "female";
      utter.pitch = isFemale ? 1.25 : 0.92;

      const voices = window.speechSynthesis.getVoices();
      const jaVoices = voices.filter((v) => v.lang.startsWith("ja"));
      if (jaVoices.length > 0) {
        const matched =
          jaVoices.find((v) =>
            isFemale
              ? /female|kyoko|otoya|ayumi|haruka|nanami|yuka/i.test(v.name)
              : /male|ichiro|keita|naoki|kenji|takumi/i.test(v.name)
          ) || jaVoices[0];
        if (matched) utter.voice = matched;
      }

      window.speechSynthesis.speak(utter);
      showToast(`Đang phát câu #${turns.findIndex((t) => t.id === turn.id) + 1} bằng giọng thiết bị`);
    } catch {
      showToast("Không thể phát âm thanh trên thiết bị.");
    }
  };

  // Handler: Synthesize Single Turn Audio
  const handleSynthesizeTurnAudio = async (turn: DialogueTurn) => {
    if (synthesizingTurnId === turn.id) return;

    // If turn already has audio synthesized, play directly
    if (turn.audioBase64) {
      playBase64Audio(turn.audioBase64);
      return;
    }

    setSynthesizingTurnId(turn.id);
    try {
      const isPhu = turn.speaker === "Phu";
      const voiceName = isPhu ? characterA.voiceName : characterB.voiceName;
      const speedRatio = isPhu ? characterA.speed : characterB.speed;
      const styleInstruction = isPhu ? characterA.stylePrompt : characterB.stylePrompt;
      const cleanedText = cleanDialogueTurnText(turn.text, [characterA.name, characterB.name]);

      const { res, data } = await apiFetchJson<any>("/api/dialogue/synthesize-turn", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: cleanedText,
          speaker: turn.speaker,
          voiceName,
          speedRatio,
          styleInstruction,
        }),
      });

      if (data?.quotaExceeded || res.status === 429) {
        setQuotaExceededNotice({
          isOpen: true,
          title: "Hạn ngạch Gemini TTS API đã tạm hết",
          message: data?.error || "Hạn ngạch miễn phí hàng ngày (Free Tier: 10 yêu cầu/ngày) của Gemini TTS đã đạt giới hạn.",
          detail: "Hệ thống dừng quá trình tạo giọng đọc TTS và KHÔNG tự động chuyển sang Web Speech API theo thiết lập của bạn. Bạn có thể đợi hệ thống reset hạn ngạch vào chu kỳ tiếp theo, hoặc tự chọn phát giọng đọc thiết bị nếu cần nghe tạm.",
        });
        showToast("⚠️ Đã hết hạn ngạch Gemini TTS API hôm nay!");
        return;
      }

      if (!res.ok || !data?.audioBase64) {
        showToast(data?.error || "Không thể tạo âm thanh cho lượt thoại này.");
        return;
      }

      setTurns((prev) =>
        prev.map((t) =>
          t.id === turn.id ? { ...t, audioBase64: data.audioBase64 } : t
        )
      );

      playBase64Audio(data.audioBase64);
      showToast(`Đang phát âm thanh câu #${turns.findIndex((t) => t.id === turn.id) + 1}`);
    } catch (err: any) {
      showToast(formatClientFetchError(err, "Lỗi kết nối khi gửi yêu cầu tạo âm thanh câu thoại."));
    } finally {
      setSynthesizingTurnId(null);
    }
  };

  const playBase64Audio = (base64: string) => {
    stopDeviceFullAudio();
    if (audioRef.current && isPlayingFullAudio) {
      audioRef.current.pause();
      setIsPlayingFullAudio(false);
    }
    if (!singleAudioRef.current) {
      singleAudioRef.current = new Audio();
    }
    const audio = singleAudioRef.current;
    audio.src = `data:audio/wav;base64,${base64}`;
    audio.play().catch(() => {});
  };

  // Audition a character's Serial Kaiwa sample line (Câu thử) with their exact voice & style prompt
  const handleTestCharacterVoice = async (speaker: "Phu" | "Partner") => {
    if (testingVoiceSpeaker) return;
    const isPhu = speaker === "Phu";
    const charName = isPhu ? characterA.name : characterB.name;
    const voiceName = isPhu ? characterA.voiceName : characterB.voiceName;
    const speedRatio = isPhu ? characterA.speed : characterB.speed;
    const styleInstruction = isPhu ? characterA.stylePrompt : characterB.stylePrompt;
    const sampleText =
      (isPhu ? characterA.sampleText : characterB.sampleText)?.trim() ||
      `こんにちは。私は${charName}です。よろしくお願いします。`;

    setTestingVoiceSpeaker(speaker);
    try {
      const { res, data } = await apiFetchJson<any>("/api/dialogue/synthesize-turn", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: sampleText,
          speaker,
          voiceName,
          speedRatio,
          styleInstruction,
        }),
      });

      if (data?.quotaExceeded || res.status === 429) {
        setQuotaExceededNotice({
          isOpen: true,
          title: "Hạn ngạch Gemini TTS API đã tạm hết",
          message:
            data?.error ||
            "Hạn ngạch miễn phí hàng ngày (Free Tier) của Gemini TTS đã đạt giới hạn.",
          detail:
            "Vui lòng thử lại sau chu kỳ làm mới hạn ngạch hoặc nâng cấp API Key.",
        });
        showToast("⚠️ Đã hết hạn ngạch Gemini TTS API hôm nay!");
        return;
      }

      if (!res.ok || !data?.audioBase64) {
        showToast(data?.error || `Không thể nghe thử giọng ${charName}.`);
        return;
      }

      playBase64Audio(data.audioBase64);
      showToast(`Đang phát câu thử: ${charName} (${voiceName} · ${speedRatio.toFixed(2)}x)`);
    } catch (err: any) {
      showToast(formatClientFetchError(err, "Lỗi kết nối khi nghe thử giọng nhân vật."));
    } finally {
      setTestingVoiceSpeaker(null);
    }
  };

  // Web Speech Full Dialogue Sequential Player
  const stopDeviceFullAudio = () => {
    deviceSpeechPlayingRef.current = false;
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setIsPlayingDeviceFullAudio(false);
    setDevicePlaybackTurnIndex(null);
    setActivePlaybackTurnIndex(null);
  };

  const startDeviceFullAudioPlayback = (startIdx = 0) => {
    if (turns.length === 0) {
      showToast("Vui lòng tạo hoặc thêm câu thoại trước khi phát!");
      return;
    }
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      showToast("Trình duyệt không hỗ trợ Web Speech API.");
      return;
    }

    if (audioRef.current && isPlayingFullAudio) {
      audioRef.current.pause();
      setIsPlayingFullAudio(false);
    }
    window.speechSynthesis.cancel();

    deviceSpeechPlayingRef.current = true;
    setIsPlayingDeviceFullAudio(true);

    const playNextTurn = (idx: number) => {
      if (!deviceSpeechPlayingRef.current) return;
      if (idx >= turns.length) {
        setIsPlayingDeviceFullAudio(false);
        setDevicePlaybackTurnIndex(null);
        setActivePlaybackTurnIndex(null);
        deviceSpeechPlayingRef.current = false;
        showToast("Đã hoàn tất phát toàn bộ bài hội thoại!");
        return;
      }

      setDevicePlaybackTurnIndex(idx);
      setActivePlaybackTurnIndex(idx);

      const turn = turns[idx];
      const isPhu = turn.speaker === "Phu";
      const cleanedText = cleanDialogueTurnText(turn.text, [characterA.name, characterB.name]);
      const utter = new SpeechSynthesisUtterance(cleanedText);
      utter.lang = "ja-JP";

      const speed = isPhu ? (characterA.speed || 0.90) : (characterB.speed || 0.90);
      utter.rate = speed;

      const isFemale = isPhu ? false : characterB.gender === "female";
      utter.pitch = isFemale ? 1.25 : 0.92;

      const voices = window.speechSynthesis.getVoices();
      const jaVoices = voices.filter((v) => v.lang.startsWith("ja"));
      if (jaVoices.length > 0) {
        const matched =
          jaVoices.find((v) =>
            isFemale
              ? /female|kyoko|otoya|ayumi|haruka|nanami|yuka/i.test(v.name)
              : /male|ichiro|keita|naoki|kenji|takumi/i.test(v.name)
          ) || jaVoices[0];
        if (matched) utter.voice = matched;
      }

      utter.onend = () => {
        if (!deviceSpeechPlayingRef.current) return;
        setTimeout(() => {
          if (deviceSpeechPlayingRef.current) {
            playNextTurn(idx + 1);
          }
        }, 450);
      };

      utter.onerror = () => {
        if (!deviceSpeechPlayingRef.current) return;
        setTimeout(() => {
          if (deviceSpeechPlayingRef.current) {
            playNextTurn(idx + 1);
          }
        }, 300);
      };

      window.speechSynthesis.speak(utter);
    };

    playNextTurn(startIdx);
  };

  // Handler: Synthesize Full Multi-Speaker Audio
  const handleSynthesizeFullAudio = async (autoDownloadOnComplete = false) => {
    if (turns.length === 0) {
      showToast("Vui lòng tạo hoặc thêm câu thoại trước khi xuất âm thanh!");
      return;
    }
    setIsSynthesizingFull(true);
    if (audioRef.current) {
      audioRef.current.pause();
      setIsPlayingFullAudio(false);
    }
    stopDeviceFullAudio();

    try {
      showToast(
        dialogueSampleRate === 48000
          ? "Đang kết nối trình TTS cao nhất tạo file ghép toàn bài chuẩn 48kHz Studio..."
          : "Đang kết nối trình TTS cao nhất tạo file ghép toàn bài..."
      );
      // Send cached audioBase64 ONLY if every turn is already synthesized; otherwise keep POST body tiny (<5KB) for fast 1-request multi-speaker TTS
      const allCached = turns.every((t) => Boolean(t.audioBase64));
      const payloadTurns = turns.map((t) => ({
        id: t.id,
        speaker: t.speaker,
        text: cleanDialogueTurnText(t.text, [characterA.name, characterB.name]),
        ...(allCached ? { audioBase64: t.audioBase64 } : {}),
      }));

      const { res, data } = await apiFetchJson<any>("/api/dialogue/synthesize-full", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dialogue: payloadTurns,
          characterA,
          characterB,
          sampleRate: dialogueSampleRate,
        }),
        retries: 1,
        timeoutMs: 240000,
      });

      if (data?.quotaExceeded || res.status === 429) {
        setQuotaExceededNotice({
          isOpen: true,
          title: "Hạn ngạch Gemini TTS API đã tạm hết",
          message:
            data?.error ||
            "Trình tổng hợp giọng đọc Gemini 3.8 Flash TTS đã vượt quá hạn mức trong ngày.",
          detail:
            "Quá trình tạo và ghép file âm thanh TTS toàn bài tạm dừng và KHÔNG tự động chuyển sang Web Speech API theo yêu cầu của bạn. Bạn có thể đợi chu kỳ làm mới hạn ngạch của Google Cloud, hoặc tự chọn phát giọng đọc thiết bị nếu cần nghe tạm.",
        });
        showToast("⚠️ Đã hết hạn ngạch Gemini TTS hôm nay. Quá trình ghép âm thanh tạm dừng!");
        return;
      }

      const audioData = data?.audioBase64 || data?.fullAudioBase64;
      if (!res.ok || !audioData) {
        showToast(data?.error || "Không thể tạo file âm thanh ghép TTS.");
        return;
      }

      setFullAudioBase64(audioData);
      setAudioTotalDuration(data.totalDurationSeconds || 0);

      // Update turns with accurate startSec / endSec markers from turnTimings
      if (Array.isArray(data.turnTimings) && data.turnTimings.length === turns.length) {
        const timingMap = new Map<string, { startSec: number; endSec: number }>(
          data.turnTimings.map((tm: any) => [tm.id, { startSec: tm.startSec, endSec: tm.endSec }])
        );
        setTurns((prev) =>
          prev.map((t, idx) => {
            const tm = timingMap.get(t.id) || data.turnTimings[idx];
            return tm ? { ...t, startSec: tm.startSec, endSec: tm.endSec } : t;
          })
        );
      } else if (Array.isArray(data.dialogue) && data.dialogue.length === turns.length) {
        setTurns(data.dialogue);
      }

      if (audioRef.current) {
        audioRef.current.src = `data:audio/wav;base64,${audioData}`;
        audioRef.current.play().catch(() => {});
        setIsPlayingFullAudio(true);
      }

      showToast(
        dialogueSampleRate === 48000
          ? `Hoàn tất tạo & ghép âm thanh TTS toàn bài chuẩn 48kHz Studio (${Math.round(data.totalDurationSeconds || 0)}s)!`
          : `Hoàn tất tạo & ghép âm thanh TTS toàn bài (${Math.round(data.totalDurationSeconds || 0)}s)!`
      );

      if (autoDownloadOnComplete) {
        downloadWavFromBase64(audioData);
      }
    } catch (err: any) {
      showToast(formatClientFetchError(err, "Lỗi kết nối khi gửi yêu cầu tổng hợp & ghép âm thanh TTS."));
    } finally {
      setIsSynthesizingFull(false);
    }
  };

  // Toggle Play / Pause Full Audio
  const handleTogglePlayFull = () => {
    if (isPlayingDeviceFullAudio) {
      stopDeviceFullAudio();
      return;
    }
    if (fullAudioBase64) {
      if (!audioRef.current) {
        audioRef.current = new Audio(`data:audio/wav;base64,${fullAudioBase64}`);
      }
      if (isPlayingFullAudio) {
        audioRef.current.pause();
        setIsPlayingFullAudio(false);
      } else {
        audioRef.current.play().catch(() => {});
        setIsPlayingFullAudio(true);
      }
      return;
    }
    // If no full audio file exists, inform the user clearly instead of silently switching
    showToast("Chưa có file âm thanh ghép TTS. Vui lòng bấm '🎙️ Tạo & Ghép file TTS' để tổng hợp!");
  };

  // Turn management helpers
  const handleSwitchSpeaker = (turnIndex: number) => {
    setTurns((prev) =>
      prev.map((t, idx) =>
        idx === turnIndex
          ? {
              ...t,
              speaker: t.speaker === "Phu" ? "Partner" : "Phu",
              audioBase64: undefined, // invalidate cached audio
            }
          : t
      )
    );
  };

  const handleMoveTurn = (index: number, direction: "up" | "down") => {
    if (
      (direction === "up" && index === 0) ||
      (direction === "down" && index === turns.length - 1)
    ) {
      return;
    }
    const newIdx = direction === "up" ? index - 1 : index + 1;
    setTurns((prev) => {
      const copy = [...prev];
      const temp = copy[index];
      copy[index] = copy[newIdx];
      copy[newIdx] = temp;
      return copy;
    });
  };

  const handleDeleteTurn = (index: number) => {
    if (turns.length <= 2) {
      showToast("Bài hội thoại cần tối thiểu 2 lượt thoại!");
      return;
    }
    setTurns((prev) => prev.filter((_, idx) => idx !== index));
    showToast(`Đã xóa lượt thoại #${index + 1}`);
  };

  const handleAddTurn = (afterIndex?: number) => {
    const insertAt = afterIndex !== undefined ? afterIndex + 1 : turns.length;
    const prevSpeaker = insertAt > 0 ? turns[insertAt - 1].speaker : "Partner";
    const nextSpeaker = prevSpeaker === "Phu" ? "Partner" : "Phu";

    const newTurn: DialogueTurn = {
      id: `turn-new-${Date.now()}`,
      speaker: nextSpeaker,
      text: "はい、そうですね。",
      translationVi: "Vâng, đúng vậy nhỉ.",
    };

    setTurns((prev) => {
      const copy = [...prev];
      copy.splice(insertAt, 0, newTurn);
      return copy;
    });
    showToast(`Đã thêm lượt thoại mới tại vị trí #${insertAt + 1}`);
  };

  const handleUpdateTurnText = (index: number, newText: string) => {
    setTurns((prev) =>
      prev.map((t, idx) =>
        idx === index ? { ...t, text: newText, audioBase64: undefined } : t
      )
    );
  };

  const handleUpdateTurnVi = (index: number, newVi: string) => {
    setTurns((prev) =>
      prev.map((t, idx) => (idx === index ? { ...t, translationVi: newVi } : t))
    );
  };

  // Copy helpers
  const handleCopyFormattedScript = () => {
    const text = formatDialogueToPlainText(currentPackage, true);
    navigator.clipboard.writeText(text);
    showToast("Đã sao chép kịch bản đầy đủ vào bộ nhớ tạm!");
  };

  const handleCopyTtsText = () => {
    const text = formatDialogueForTtsText(currentPackage);
    navigator.clipboard.writeText(text);
    showToast("Đã sao chép văn bản tiếng Nhật thuần cho Google TTS!");
  };

  const handleCopySingleTurn = (turn: DialogueTurn) => {
    const speakerName = turn.speaker === "Phu" ? characterA.name : characterB.name;
    const content = `${speakerName}：${turn.text}`;
    navigator.clipboard.writeText(content);
    showToast(`Đã sao chép: ${content}`);
  };

  // Download helpers
  const handleDownloadTxt = () => {
    const content = formatDialogueToPlainText(currentPackage, false);
    const filename = `Mainichi-Nihongo-Ep${episode}-${topic.replace(/[/\\?%*:|"<>]/g, "_")}.txt`;
    downloadFile(content, filename);
    showToast(`Đã tải file TXT: ${filename}`);
  };

  const handleDownloadTtsTxt = () => {
    const content = formatDialogueForTtsText(currentPackage);
    const filename = `Google-TTS-Input-Ep${episode}.txt`;
    downloadFile(content, filename);
    showToast(`Đã tải file văn bản TTS: ${filename}`);
  };

  const handleDownloadJson = () => {
    const jsonStr = JSON.stringify(currentPackage, null, 2);
    const filename = `Dialogue-Ep${episode}-${level}.json`;
    downloadFile(jsonStr, filename, "application/json;charset=utf-8");
    showToast(`Đã tải file JSON bài học: ${filename}`);
  };

  const handleDownloadSrt = () => {
    const srtContent = formatDialogueToSrt(currentPackage);
    const filename = `Subtitle-Ep${episode}-${topic.replace(/[/\\?%*:|"<>]/g, "_")}.srt`;
    downloadFile(srtContent, filename);
    showToast(`Đã tải phụ đề SRT: ${filename}`);
  };

  const downloadWavFromBase64 = (base64Data: string, forceSampleRate = dialogueSampleRate) => {
    try {
      if (!base64Data || typeof base64Data !== "string") {
        showToast("Dữ liệu âm thanh chưa sẵn sàng hoặc không hợp lệ để tải về.");
        return;
      }
      // Strip data URI prefix if present
      let clean = base64Data.replace(/^data:[^;]+;base64,/, "").trim().replace(/\s+/g, "");
      // Convert URL-safe base64 (- and _) to standard (+ and /)
      clean = clean.replace(/-/g, "+").replace(/_/g, "/");
      // Pad with '=' if length is not multiple of 4
      const mod = clean.length % 4;
      if (mod !== 0) {
        clean += "=".repeat(4 - mod);
      }
      const binary = atob(clean);
      const len = binary.length;
      let buffer: any = new Uint8Array(len);
      for (let i = 0; i < len; i++) {
        buffer[i] = binary.charCodeAt(i);
      }

      const is48k = forceSampleRate === 48000;
      if (is48k) {
        buffer = convertWavTo48kHzStudio(buffer);
      }

      const blob = new Blob([buffer], { type: "audio/wav" });
      const cleanTopic = (topic || "Hoi_Thoai").replace(/[/\\?%*:|"<>]/g, "_").trim();
      const filename = is48k
        ? `Mainichi-Ep${episode}-${cleanTopic}-Studio-48kHz.wav`
        : `Mainichi-Ep${episode}-${cleanTopic}-HQ-24kHz.wav`;

      downloadWavBlob(blob, filename);
      const sizeMb = (blob.size / (1024 * 1024)).toFixed(2);
      showToast(
        is48k
          ? `Đã tải file âm thanh đối thoại 48kHz Studio Master (${sizeMb} MB): ${filename}`
          : `Đã tải file âm thanh đối thoại 24kHz (${sizeMb} MB): ${filename}`
      );
    } catch (err) {
      console.error("WAV download error:", err);
      showToast("Lỗi khi tạo và tải file âm thanh WAV. Vui lòng thử tạo lại âm thanh.");
    }
  };

  const handleDownloadWav = () => {
    if (fullAudioBase64) {
      downloadWavFromBase64(fullAudioBase64);
      return;
    }
    showToast("Đang tự động khởi chạy tổng hợp âm thanh ghép chất lượng cao toàn bài để tải về...");
    handleSynthesizeFullAudio(true);
  };

  return (
    <div className="flex flex-col gap-5 w-full">
      {/* Invisible audio element for master playback */}
      <audio ref={audioRef} />

      {/* Floating Notification Toast */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 bg-slate-900/95 border border-amber-500/80 text-amber-300 text-xs sm:text-sm font-medium px-4 py-2.5 rounded-xl shadow-2xl backdrop-blur-md flex items-center gap-2 animate-in fade-in slide-in-from-bottom-3 duration-200">
          <Sparkle className="w-4 h-4 text-amber-400 animate-spin" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Quota Exceeded Notification Modal */}
      {quotaExceededNotice && quotaExceededNotice.isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="relative w-full max-w-lg bg-slate-900 border border-amber-500/70 rounded-2xl shadow-2xl p-6 overflow-hidden text-slate-100 flex flex-col gap-4">
            {/* Ambient amber glow */}
            <div className="absolute -top-12 -right-12 w-48 h-48 bg-amber-500/15 rounded-full blur-3xl pointer-events-none" />

            {/* Header */}
            <div className="flex items-start justify-between gap-3 relative z-10">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-6 h-6 text-amber-400" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-100 flex items-center gap-2">
                    {quotaExceededNotice.title}
                  </h3>
                  <span className="text-[11px] font-semibold text-amber-400 uppercase tracking-wider">
                    Google Gemini TTS Quota Limit
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setQuotaExceededNotice(null)}
                className="p-1 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white transition-colors cursor-pointer"
                title="Đóng thông báo"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Content Card */}
            <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-4 text-xs text-slate-300 leading-relaxed flex flex-col gap-2.5 relative z-10">
              <p className="font-semibold text-slate-200 text-sm">
                {quotaExceededNotice.message}
              </p>
              {quotaExceededNotice.detail && (
                <p className="text-slate-400 text-xs">
                  {quotaExceededNotice.detail}
                </p>
              )}
              <div className="p-3 bg-amber-950/30 border border-amber-500/30 rounded-lg text-xs text-amber-300 flex items-start gap-2.5 mt-1">
                <Info className="w-4 h-4 shrink-0 text-amber-400 mt-0.5" />
                <span>
                  <strong>Quy tắc hệ thống:</strong> Đã tắt tính năng tự chuyển Web Speech API khi hết hạn ngạch. Bạn hoàn toàn chủ động quyết định cách thức nghe lại hoặc xuất tệp.
                </span>
              </div>
            </div>

            {/* Action Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 relative z-10">
              <button
                type="button"
                onClick={() => {
                  setQuotaExceededNotice(null);
                  startDeviceFullAudioPlayback(0);
                }}
                className="text-xs text-slate-400 hover:text-amber-300 hover:underline cursor-pointer flex items-center gap-1.5 py-1 px-2.5 rounded-lg bg-slate-800/60 border border-slate-700/60"
              >
                <span>🔊 Nghe bằng giọng Thiết bị (Tùy chọn thủ công)</span>
              </button>
              <button
                type="button"
                onClick={() => setQuotaExceededNotice(null)}
                className="px-5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs transition-colors cursor-pointer shadow-lg"
              >
                Đã hiểu
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Header Banner: 毎日の日本語会話 */}
      <section className="border border-slate-800 bg-[#111722] rounded-2xl p-4 sm:p-5 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-amber-500/20 via-orange-500/10 to-transparent border border-amber-500/30 flex items-center justify-center shrink-0">
            <MessageSquare className="w-6 h-6 text-amber-400" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30">
                SERIAL ĐỐI THOẠI
              </span>
              <span className="text-xs text-slate-400 font-mono">JLPT N5–N2</span>
            </div>
            <h1 className="text-lg sm:text-xl font-bold text-slate-100 flex items-center gap-2 mt-0.5">
              毎日の日本語会話 <span className="text-sm font-normal text-slate-400 hidden sm:inline">— Đối Thoại 2 Nhân Vật</span>
            </h1>
            <p className="text-xs text-slate-400">
              Serial đối thoại thực tế tại Kyoto: <strong className="text-amber-300">Phú (37T)</strong> × Nhân vật đối thoại theo bối cảnh.
            </p>
          </div>
        </div>

        {/* Quick Preset Selector Pills */}
        <div className="flex flex-wrap items-center gap-1.5 w-full md:w-auto">
          <span className="text-[11px] font-medium text-slate-400 w-full sm:w-auto">Kịch bản mẫu có sẵn:</span>
          {DEFAULT_PRESET_DIALOGUES.map((preset, pIdx) => (
            <button
              key={`preset-${preset.episode}-${pIdx}-${preset.title}`}
              type="button"
              onClick={() => handleLoadPreset(preset)}
              className={`text-xs px-2.5 py-1.5 rounded-lg border transition-all cursor-pointer flex items-center gap-1.5 ${
                episode === preset.episode && topic === preset.title
                  ? "bg-amber-500/20 border-amber-500/50 text-amber-300 font-semibold"
                  : "bg-slate-900/60 border-slate-800 text-slate-300 hover:border-slate-700 hover:text-white"
              }`}
            >
              <span className="w-4 h-4 rounded-full bg-slate-800 text-[10px] flex items-center justify-center font-bold text-amber-400">
                {preset.episode}
              </span>
              <span className="truncate max-w-[120px]">{preset.title}</span>
              <span className="text-[10px] px-1 py-0.2 rounded bg-slate-800 text-slate-400">
                {preset.level}
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* Main Grid: Left Setup (Lesson Info & Characters) + Right Dialogue List */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* LEFT COLUMN: Lesson Info & Character Settings (5 cols on lg) */}
        <div className="lg:col-span-5 flex flex-col gap-4">
          {/* CARD 1: 3-STEP QUICK GENERATOR */}
          <div className="border border-slate-800 bg-[#111722] rounded-2xl p-4 sm:p-5 flex flex-col gap-4 shadow-xl relative overflow-hidden">
            {/* Header Badge */}
            <div className="flex items-center justify-between border-b border-slate-800/80 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-amber-500/20 border border-amber-500/40 flex items-center justify-center">
                  {creationMode === "auto" ? (
                    <Sparkles className="w-4 h-4 text-amber-400" />
                  ) : (
                    <FileText className="w-4 h-4 text-amber-400" />
                  )}
                </div>
                <div>
                  <h2 className="text-sm font-bold text-slate-100 flex items-center gap-1.5">
                    {creationMode === "auto" ? "Tạo Nội Dung Tự Động" : "Nhập Kịch Bản Có Sẵn"}
                  </h2>
                  <p className="text-[11px] text-slate-400">
                    {creationMode === "auto"
                      ? "3 bước nhanh: Tiêu đề + Cấp độ + Nhân vật"
                      : "Dán kịch bản thoại (AI tự động chọn nhân vật & dịch)"}
                  </p>
                </div>
              </div>
              <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-slate-900 border border-slate-800 text-amber-300 font-bold">
                Tập #{episode}
              </span>
            </div>

            {/* Mode Switcher Tabs */}
            <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-900/90 rounded-xl border border-slate-800">
              <button
                type="button"
                onClick={() => setCreationMode("auto")}
                className={`py-2 px-2 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                  creationMode === "auto"
                    ? "bg-amber-500 text-slate-950 shadow-md shadow-amber-500/20"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Tạo tự động 3 bước</span>
              </button>
              <button
                type="button"
                onClick={() => setCreationMode("import")}
                className={`py-2 px-2 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                  creationMode === "import"
                    ? "bg-amber-500 text-slate-950 shadow-md shadow-amber-500/20"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Dán kịch bản (Tự chọn vai)</span>
              </button>
            </div>

            {creationMode === "import" ? (
              /* IMPORT SCRIPT PANEL */
              <div className="flex flex-col gap-3">
                <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-3 flex flex-col gap-1.5">
                  <div className="flex items-center justify-between flex-wrap gap-1">
                    <span className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
                      <FileText className="w-3.5 h-3.5 text-amber-400" />
                      Dán văn bản hội thoại vào đây:
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setRawScriptInput(SAMPLE_USER_SCRIPT);
                        showToast("Đã điền kịch bản mẫu: Tanaka & Phú đi Arashiyama!");
                      }}
                      className="text-[11px] text-amber-400 hover:text-amber-300 font-semibold cursor-pointer underline underline-offset-2 flex items-center gap-1"
                    >
                      <Copy className="w-3 h-3" />
                      <span>Dán mẫu: Tanaka & Phú</span>
                    </button>
                  </div>
                  <p className="text-[11px] text-slate-400 leading-relaxed">
                    Hỗ trợ định dạng: <code className="text-amber-300 font-mono">Tên_người_nói：Câu_thoại</code> (VD: 田中：... / フー：...). Hệ thống sẽ <strong>tự động nhận diện nhân vật Phú & Tanaka</strong>, chọn đúng giọng đọc Google TTS, xác định cấp độ JLPT, bối cảnh Kyoto và dịch câu sang tiếng Việt.
                  </p>
                </div>

                <div className="relative">
                  <textarea
                    rows={9}
                    value={rawScriptInput}
                    onChange={(e) => setRawScriptInput(e.target.value)}
                    placeholder={`田中：フーさん、今週末は何か予定がありますか。\nフー：まだ決めていません。天気がよかったら、どこかへ出かけたいと思っています。\n田中：いいですね。京都には観光する場所がたくさんありますよね。\nフー：そうですね。京都に住んでいますが、まだ行ったことがない場所も多いんです。\n...`}
                    className="w-full bg-slate-950 border border-slate-700/80 focus:border-amber-500 rounded-xl p-3 text-xs sm:text-sm text-slate-100 font-mono placeholder:text-slate-600 focus:outline-none transition-all leading-relaxed resize-y"
                  />
                  {rawScriptInput && (
                    <button
                      type="button"
                      onClick={() => setRawScriptInput("")}
                      className="absolute right-3 top-3 text-slate-400 hover:text-slate-200 text-xs px-2 py-0.5 rounded bg-slate-850 border border-slate-700 cursor-pointer"
                    >
                      ✕ Xóa
                    </button>
                  )}
                </div>

                {/* Chọn giới tính & giọng đọc nhân vật đối thoại trước khi phân tích */}
                <div className="bg-slate-900/85 border border-slate-800 rounded-xl p-3 flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
                      <span>Giới tính & Giọng đọc nhân vật đối thoại (Tanaka / Người nói cùng Phú):</span>
                    </span>
                    <span className="text-[10px] text-amber-300 font-semibold">
                      {importGender === "female" ? "🌸 Giọng Nữ" : importGender === "male" ? "👔 Giọng Nam" : "✨ Tự động"}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => setImportGender("female")}
                      className={`py-2 px-2.5 rounded-xl border text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                        importGender === "female"
                          ? "bg-pink-500/20 border-pink-500 text-pink-300 ring-1 ring-pink-500 shadow-sm shadow-pink-500/20"
                          : "bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700 hover:text-slate-200"
                      }`}
                    >
                      <span>🌸 Nữ ♀ (Giọng Kore)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setImportGender("male")}
                      className={`py-2 px-2.5 rounded-xl border text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                        importGender === "male"
                          ? "bg-sky-500/20 border-sky-500 text-sky-300 ring-1 ring-sky-500 shadow-sm shadow-sky-500/20"
                          : "bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700 hover:text-slate-200"
                      }`}
                    >
                      <span>👔 Nam ♂ (Giọng Puck)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setImportGender("auto")}
                      className={`py-2 px-2.5 rounded-xl border text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                        importGender === "auto"
                          ? "bg-amber-500/20 border-amber-500 text-amber-300 ring-1 ring-amber-500 shadow-sm shadow-amber-500/20"
                          : "bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700 hover:text-slate-200"
                      }`}
                    >
                      <span>✨ Tự động nhận diện</span>
                    </button>
                  </div>
                  <p className="text-[11px] text-slate-400">
                    {importGender === "female"
                      ? "✓ Đang chọn Giọng Nữ (Kore · 25–35T · 0.90x): Nhân vật Tanaka sẽ là nữ, đọc bằng giọng nữ Nhật tự nhiên, nhẹ nhàng."
                      : importGender === "male"
                      ? "✓ Đang chọn Giọng Nam (Puck · 30–40T · 0.95x): Nhân vật Tanaka sẽ là đồng nghiệp nam."
                      : "✓ AI sẽ tự động phân tích xưng hô và văn cảnh để gán giới tính & giọng đọc phù hợp."}
                  </p>
                </div>

                {/* Import Action Button */}
                <button
                  type="button"
                  disabled={isImportingScript || !rawScriptInput.trim()}
                  onClick={() => handleImportRawScript()}
                  className="w-full py-3.5 px-4 rounded-xl bg-gradient-to-r from-amber-500 via-amber-400 to-amber-500 hover:from-amber-400 hover:to-amber-300 text-slate-950 font-black text-sm shadow-xl shadow-amber-500/25 flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed transform hover:-translate-y-0.5 active:translate-y-0"
                >
                  {isImportingScript ? (
                    <>
                      <RefreshCw className="w-5 h-5 animate-spin text-slate-950" />
                      <span>ĐANG PHÂN TÍCH & TỰ ĐỘNG CHỌN NHÂN VẬT...</span>
                    </>
                  ) : (
                    <>
                      <Wand2 className="w-5 h-5 text-slate-950" />
                      <span>✨ PHÂN TÍCH & TỰ ĐỘNG CHỌN NHÂN VẬT</span>
                    </>
                  )}
                </button>
                <div className="text-[11px] text-slate-400 text-center">
                  ⚡ Tự động gán giọng Phú (0.90x) & Tanaka ({importGender === "female" ? "Nữ Kore · 0.90x" : "Nam Puck · 0.95x"}), dịch nghĩa và sẵn sàng phát âm thanh!
                </div>
              </div>
            ) : (
              /* AUTO 3-STEP GENERATOR PANEL */
              <>
                {/* BƯỚC 1: Tiêu đề hội thoại */}
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
                      <span className="w-4 h-4 rounded-full bg-amber-500 text-slate-950 text-[10px] flex items-center justify-center font-black">
                        1
                      </span>
                      <span>Nhập tiêu đề / chủ đề hội thoại:</span>
                    </label>
                    <span className="text-[10px] text-amber-400/80 font-medium">Bắt buộc</span>
                  </div>
                  <div className="relative">
                    <input
                      type="text"
                      value={topic}
                      onChange={(e) => setTopic(e.target.value)}
                      placeholder="VD: Đi ăn mì ramen Kyoto, Mua vé tàu tại ga, Hỏi đường..."
                      className="w-full bg-slate-900 border border-slate-700/80 focus:border-amber-500 rounded-xl px-3.5 py-2.5 text-sm text-slate-100 font-medium placeholder:text-slate-500 focus:outline-none transition-all pr-8"
                    />
                    {topic && (
                      <button
                        type="button"
                        onClick={() => setTopic("")}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300 text-xs px-1"
                        title="Xóa tiêu đề"
                      >
                        ✕
                      </button>
                    )}
                  </div>

                  {/* Topic suggestions chips */}
                  <div className="flex flex-wrap items-center gap-1 mt-1">
                    <span className="text-[10px] text-slate-400 font-medium mr-0.5">Gợi ý {level}:</span>
                    {TOPIC_SUGGESTIONS[level]?.map((sug, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => {
                          setTopic(sug.topic);
                          setSetting(sug.setting);
                          setGoals(sug.goals);
                          showToast(`Đã chọn chủ đề: ${sug.topic}`);
                        }}
                        className={`text-[11px] px-2 py-0.5 rounded-lg border transition-all cursor-pointer ${
                          topic === sug.topic
                            ? "bg-amber-500/20 border-amber-500/60 text-amber-300 font-semibold"
                            : "bg-slate-900/80 border-slate-800 text-slate-400 hover:border-slate-700 hover:text-slate-200"
                        }`}
                      >
                        {sug.topic}
                      </button>
                    ))}
                  </div>
                </div>

                {/* BƯỚC 2: Cấp độ JLPT */}
                <div className="flex flex-col gap-1.5 pt-1">
                  <label className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
                    <span className="w-4 h-4 rounded-full bg-amber-500 text-slate-950 text-[10px] flex items-center justify-center font-black">
                      2
                    </span>
                    <span>Lựa chọn cấp độ JLPT:</span>
                  </label>
                  <div className="grid grid-cols-4 gap-2">
                    {(
                      [
                        { lvl: "N5", label: "Sơ cấp 1" },
                        { lvl: "N4", label: "Sơ cấp 2" },
                        { lvl: "N3", label: "Trung cấp 1" },
                        { lvl: "N2", label: "Trung cấp 2" },
                      ] as Array<{ lvl: JLPTLevel; label: string }>
                    ).map(({ lvl, label }) => (
                      <button
                        key={lvl}
                        type="button"
                        onClick={() => setLevel(lvl)}
                        className={`py-2 px-1.5 rounded-xl text-center border transition-all cursor-pointer flex flex-col items-center justify-center ${
                          level === lvl
                            ? "bg-amber-500 text-slate-950 border-amber-400 shadow-md shadow-amber-500/20 font-bold"
                            : "bg-slate-900/80 border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700"
                        }`}
                      >
                        <span className="text-sm font-black">{lvl}</span>
                        <span className={`text-[10px] ${level === lvl ? "text-slate-900" : "text-slate-400"}`}>
                          {label}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* BƯỚC 3: Chọn Nhân Vật Đối Thoại (Đồng bộ 100% giọng từ Tab Phòng Thu) */}
                <div className="flex flex-col gap-2 pt-1">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <label className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
                      <span className="w-4 h-4 rounded-full bg-amber-500 text-slate-950 text-[10px] flex items-center justify-center font-black">
                        3
                      </span>
                      <span>
                        Chọn nhân vật đối thoại ({resolvedPartnerPresets.length} tuyến nhân vật):
                      </span>
                    </label>
                    <div className="flex items-center gap-1.5">
                      {onOpenStudio && (
                        <button
                          type="button"
                          onClick={onOpenStudio}
                          title="Mở tab Phòng Thu để chỉnh sửa hoặc Clone thêm giọng nhân vật"
                          className="text-[11px] px-2 py-0.5 rounded-lg bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 border border-amber-500/30 flex items-center gap-1 transition-all cursor-pointer"
                        >
                          <Mic className="w-3 h-3" />
                          <span>Phòng Thu</span>
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={isSuggestingPartner}
                        onClick={handleAutoSuggestPartner}
                        title="Để AI tự động phân tích chủ đề và chọn nhân vật phù hợp"
                        className="text-[11px] px-2 py-0.5 rounded-lg bg-sky-500/10 hover:bg-sky-500/20 text-sky-400 border border-sky-500/30 flex items-center gap-1 transition-all cursor-pointer disabled:opacity-50"
                      >
                        {isSuggestingPartner ? (
                          <RefreshCw className="w-3 h-3 animate-spin" />
                        ) : (
                          <Wand2 className="w-3 h-3" />
                        )}
                        <span>AI tự nhận diện</span>
                      </button>
                    </div>
                  </div>

                  {/* Studio Voice Sync Banner for Character A (Phú) */}
                  <div className="bg-amber-500/10 border border-amber-500/30 rounded-xl px-2.5 py-2 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      <div className="w-6 h-6 rounded-md bg-amber-500/20 border border-amber-500/40 flex items-center justify-center font-bold text-amber-300 text-[11px] shrink-0">
                        普
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-[10px] font-bold text-amber-300 flex items-center gap-1.5">
                          <span>Nhân vật A: フー</span>
                          <span className="text-[9px] font-mono px-1.5 py-0.2 rounded bg-slate-900/80 text-emerald-300 border border-emerald-500/30">
                            {characterA.voiceName} · {characterA.speed.toFixed(2)}x
                          </span>
                        </div>
                        <select
                          aria-label="Chọn giọng Phòng Thu cho nhân vật A (フー)"
                          value={characterA.studioProfileId || ""}
                          onChange={(e) => handleAssignStudioProfileToPhu(e.target.value)}
                          className="mt-1 w-full bg-slate-950/80 border border-slate-700/80 text-slate-200 text-[10px] rounded px-1.5 py-1 focus:outline-none focus:border-amber-400 cursor-pointer truncate"
                        >
                          {customStudioProfiles.length > 0 && (
                            <optgroup label="⭐ Giọng đã Clone / Tạo bên Phòng Thu">
                              {customStudioProfiles.map((p) => (
                                <option key={p.id} value={p.id}>
                                  {p.profileName} ({p.recommendedBaseVoice})
                                </option>
                              ))}
                            </optgroup>
                          )}
                          <optgroup label="🎭 Serial Kaiwa 21 nhân vật (Phòng Thu)">
                            {serialStudioProfiles.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.profileName} ({p.recommendedBaseVoice})
                              </option>
                            ))}
                          </optgroup>
                          {otherStudioProfiles.length > 0 && (
                            <optgroup label="🎙️ Giọng đặc biệt khác (Phòng Thu)">
                              {otherStudioProfiles.map((p) => (
                                <option key={p.id} value={p.id}>
                                  {p.profileName} ({p.recommendedBaseVoice})
                                </option>
                              ))}
                            </optgroup>
                          )}
                        </select>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={testingVoiceSpeaker !== null}
                      onClick={() => handleTestCharacterVoice("Phu")}
                      title="Nghe thử giọng nhân vật A (フー)"
                      className="px-2 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/35 text-[10px] font-bold flex items-center gap-1 shrink-0 cursor-pointer disabled:opacity-50"
                    >
                      {testingVoiceSpeaker === "Phu" ? (
                        <RefreshCw className="w-3 h-3 animate-spin" />
                      ) : (
                        <Volume2 className="w-3 h-3" />
                      )}
                      <span>Thử</span>
                    </button>
                  </div>

                  {/* Custom Cloned Voices created in Tab Phòng Thu */}
                  {customStudioProfiles.length > 0 && (
                    <div className="bg-slate-900/70 border border-emerald-500/30 rounded-xl p-2 flex flex-col gap-1.5">
                      <div className="text-[10px] font-bold text-emerald-300 flex items-center justify-between">
                        <span>⭐ Giọng bạn đã Clone / Tạo bên Phòng Thu ({customStudioProfiles.length})</span>
                        <span className="text-[9px] text-slate-400 font-normal">Bấm để dùng cho Nhân vật B</span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {customStudioProfiles.map((cp) => {
                          const isSelectedCustom = characterB.studioProfileId === cp.id;
                          return (
                            <button
                              key={cp.id}
                              type="button"
                              onClick={() => handleAssignStudioProfileToPartner(cp.id, true)}
                              className={`px-2 py-1 rounded-lg text-[10px] font-semibold border transition-all cursor-pointer flex items-center gap-1.5 ${
                                isSelectedCustom
                                  ? "bg-emerald-500/20 border-emerald-400 text-emerald-200"
                                  : "bg-slate-950/70 border-slate-800 text-slate-300 hover:border-emerald-500/50"
                              }`}
                            >
                              <Mic className="w-3 h-3 text-emerald-400" />
                              <span className="truncate max-w-[160px]">{cp.profileName}</span>
                              <span className="text-[9px] font-mono text-slate-400">
                                {cp.recommendedBaseVoice}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Quick Partner Cards Grid (Serial Kaiwa 20 Đối Thoại — đồng bộ giọng từ Phòng Thu) */}
                  <div className="grid grid-cols-3 gap-1.5 max-h-[340px] overflow-y-auto pr-1">
                    {resolvedPartnerPresets.map((p) => {
                      const isSelected =
                        selectedPresetPartnerId === p.id ||
                        (characterB.studioProfileId &&
                          p.studioProfileId &&
                          characterB.studioProfileId === p.studioProfileId);
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => handleSelectQuickPartner(p)}
                          title={`#${p.serialIndex} ${p.japaneseName}${p.furigana ? ` (${p.furigana})` : ""} · ${p.age}T · ${p.role} · Giọng Phòng Thu: ${p.voiceName} · ${p.dialectTier} — ${p.shortDesc}`}
                          className={`p-2 rounded-xl border text-left transition-all cursor-pointer flex flex-col gap-1 relative ${
                            isSelected
                              ? "bg-sky-500/20 border-sky-500/60 shadow-sm shadow-sky-500/20"
                              : "bg-slate-900/60 border-slate-800 hover:border-slate-700 hover:bg-slate-900"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-base leading-none flex items-center gap-0.5">
                              <span>{p.icon}</span>
                              <span className="text-[9px] font-mono text-slate-500">#{p.serialIndex}</span>
                            </span>
                            {p.isCustomStudioClone ? (
                              <span className="text-[8px] px-1 py-0.2 rounded border font-semibold shrink-0 bg-emerald-500/20 text-emerald-300 border-emerald-500/40">
                                Clone
                              </span>
                            ) : p.dialectTier !== "CHUẨN" ? (
                              <span
                                className={`text-[8px] px-1 py-0.2 rounded border font-semibold shrink-0 ${DIALECT_BADGE_STYLE[p.dialectTier]}`}
                              >
                                {DIALECT_SHORT_LABEL[p.dialectTier]}
                              </span>
                            ) : (
                              <span
                                className={`text-[9px] px-1 py-0.2 rounded font-medium shrink-0 ${
                                  p.gender === "female"
                                    ? "bg-pink-500/20 text-pink-300"
                                    : "bg-blue-500/20 text-blue-300"
                                }`}
                              >
                                {p.badge}
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5">
                            {p.furigana && (
                              <div className="text-[9px] text-amber-300/80 leading-tight font-normal">
                                {p.furigana}
                              </div>
                            )}
                            <div className="text-xs font-bold text-slate-100 flex items-center gap-1">
                              <span>{p.japaneseName}</span>
                              <span className="text-[10px] text-slate-400 font-normal">
                                ({p.age}T)
                              </span>
                            </div>
                            <div className="text-[10px] text-slate-400 truncate">
                              {p.role}
                            </div>
                            <div className="text-[9px] font-mono text-slate-500 truncate mt-0.5">
                              🎙️ {p.voiceName}
                            </div>
                          </div>
                          {isSelected && (
                            <div className="absolute top-1 right-1 w-2 h-2 rounded-full bg-sky-400" />
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {/* Selected Partner Summary Pill */}
                  <div className={`bg-slate-900/90 rounded-xl px-3 py-2 flex flex-col gap-2 border transition-all ${
                    characterB.gender === "female"
                      ? "border-pink-500/40 shadow-sm shadow-pink-500/10"
                      : "border-sky-500/40 shadow-sm shadow-sky-500/10"
                  }`}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <div
                          className={`w-7 h-7 rounded-lg flex items-center justify-center font-bold text-xs shrink-0 ${
                            characterB.gender === "female"
                              ? "bg-pink-500/20 text-pink-300 border border-pink-500/40"
                              : "bg-sky-500/20 text-sky-300 border border-sky-500/40"
                          }`}
                        >
                          {characterB.gender === "female" ? "女" : "男"}
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-200 flex items-center gap-1.5 flex-wrap">
                            <span className={characterB.gender === "female" ? "text-pink-300" : "text-sky-300"}>
                              {characterB.name}
                            </span>
                            <span className="text-slate-400 truncate">· {characterB.role}</span>
                            {characterB.dialectTier && (
                              <span
                                className={`text-[9px] px-1.5 py-0.2 rounded border font-semibold ${DIALECT_BADGE_STYLE[characterB.dialectTier]}`}
                              >
                                {characterB.dialectTier}
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] text-slate-400 flex items-center gap-1.5 flex-wrap">
                            <span className={characterB.gender === "female" ? "text-pink-300/90 font-medium" : "text-sky-300/90 font-medium"}>
                              {characterB.gender === "female"
                                ? `Nữ · ${characterB.voiceName} · ${characterB.speed.toFixed(2)}x`
                                : `Nam · ${characterB.voiceName} · ${characterB.speed.toFixed(2)}x`}
                            </span>
                            <span className="text-slate-600">|</span>
                            <span className="text-slate-400">
                              {characterB.speechStyle === "casual"
                                ? "Thân mật"
                                : characterB.speechStyle === "keigo"
                                ? "Kính ngữ"
                                : "Lịch sự"}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={testingVoiceSpeaker !== null}
                          onClick={() => handleTestCharacterVoice("Partner")}
                          title={`Nghe thử câu mẫu: ${characterB.sampleText || `こんにちは。私は${characterB.name}です。`}`}
                          className="px-2 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/35 text-[10px] font-bold flex items-center gap-1 transition-all cursor-pointer disabled:opacity-50"
                        >
                          {testingVoiceSpeaker === "Partner" ? (
                            <RefreshCw className="w-3 h-3 animate-spin" />
                          ) : (
                            <Volume2 className="w-3 h-3" />
                          )}
                          <span>Thử giọng</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setShowAdvancedSettings((prev) => !prev)}
                          className="text-[11px] text-amber-400 hover:text-amber-300 font-medium flex items-center gap-1 cursor-pointer pl-1"
                        >
                          <Sliders className="w-3 h-3" />
                          <span className="hidden sm:inline">Sửa chi tiết</span>
                        </button>
                      </div>
                    </div>

                    {/* Direct Studio Voice Profile Selector for Partner B */}
                    <div className="flex items-center gap-2 pt-1.5 border-t border-slate-800/80">
                      <span className="text-[10px] text-emerald-300/90 font-semibold whitespace-nowrap flex items-center gap-1">
                        <Mic className="w-3 h-3" />
                        <span>Giọng Phòng Thu:</span>
                      </span>
                      <select
                        aria-label="Chọn giọng Phòng Thu cho Nhân vật B"
                        value={characterB.studioProfileId || ""}
                        onChange={(e) => {
                          const pid = e.target.value;
                          if (!pid) return;
                          const picked = effectiveStudioProfiles.find((p) => p.id === pid);
                          handleAssignStudioProfileToPartner(
                            pid,
                            picked ? isCustomStudioProfile(picked) : false
                          );
                        }}
                        className="flex-1 min-w-0 bg-slate-950/90 border border-slate-700/80 text-slate-200 text-[10px] rounded px-2 py-1 focus:outline-none focus:border-sky-400 cursor-pointer"
                      >
                        {!characterB.studioProfileId && (
                          <option value="">— Chưa liên kết giọng Phòng Thu —</option>
                        )}
                        {customStudioProfiles.length > 0 && (
                          <optgroup label="⭐ Giọng đã Clone / Tạo bên Phòng Thu">
                            {customStudioProfiles.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.profileName} ({p.recommendedBaseVoice})
                              </option>
                            ))}
                          </optgroup>
                        )}
                        <optgroup label="🎭 Serial Kaiwa 21 nhân vật (Phòng Thu)">
                          {serialStudioProfiles.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.profileName} ({p.recommendedBaseVoice})
                            </option>
                          ))}
                        </optgroup>
                        {otherStudioProfiles.length > 0 && (
                          <optgroup label="🎙️ Giọng đặc biệt khác (Phòng Thu)">
                            {otherStudioProfiles.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.profileName} ({p.recommendedBaseVoice})
                              </option>
                            ))}
                          </optgroup>
                        )}
                      </select>
                    </div>
                  </div>
                </div>

                {/* MAIN ACTION BUTTON: TẠO NỘI DUNG TỰ ĐỘNG */}
                <div className="flex flex-col gap-2 pt-2 border-t border-slate-800/80">
                  <button
                    type="button"
                    disabled={isGeneratingDialogue || !topic.trim()}
                    onClick={() => handleGenerateDialogue(false)}
                    className="w-full py-3.5 px-4 rounded-xl bg-gradient-to-r from-amber-500 via-amber-400 to-amber-500 hover:from-amber-400 hover:to-amber-300 text-slate-950 font-black text-sm shadow-xl shadow-amber-500/25 flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed transform hover:-translate-y-0.5 active:translate-y-0"
                  >
                    {isGeneratingDialogue ? (
                      <>
                        <RefreshCw className="w-5 h-5 animate-spin text-slate-950" />
                        <span>ĐANG TỰ ĐỘNG TẠO NỘI DUNG...</span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-5 h-5 text-slate-950 fill-slate-950" />
                        <span>✨ TẠO NỘI DUNG TỰ ĐỘNG</span>
                      </>
                    )}
                  </button>
                  <div className="flex items-center justify-between text-[11px] text-slate-400 px-1">
                    <span>⚡ Tự tạo bối cảnh Kyoto, mục tiêu và 12–24 câu thoại</span>
                    <button
                      type="button"
                      disabled={isGeneratingDialogue}
                      onClick={() => handleGenerateDialogue(true)}
                      title="Tạo lại phiên bản khác giữ nguyên tiêu đề và nhân vật"
                      className="text-amber-400 hover:text-amber-300 font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Tạo lại</span>
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>

          {/* CARD 2: CHI TIẾT BỐI CẢNH & TÙY CHỈNH NÂNG CAO (Collapsible) */}
          <div className="border border-slate-800 bg-[#111722] rounded-2xl overflow-hidden shadow-md">
            <button
              type="button"
              onClick={() => setShowAdvancedSettings((prev) => !prev)}
              className="w-full p-4 flex items-center justify-between bg-slate-900/40 hover:bg-slate-900/80 transition-colors cursor-pointer text-left"
            >
              <div className="flex items-center gap-2">
                <Sliders className="w-4 h-4 text-amber-400" />
                <div>
                  <h3 className="text-xs sm:text-sm font-bold text-slate-200">
                    Bối Cảnh Kyoto & Tùy Chỉnh Chi Tiết
                  </h3>
                  <p className="text-[10px] text-slate-400">
                    Bối cảnh, mục tiêu giao tiếp, thời lượng, và cấu hình từng nhân vật
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1 text-slate-400">
                {showAdvancedSettings ? (
                  <ChevronUp className="w-4 h-4 text-amber-400" />
                ) : (
                  <ChevronDown className="w-4 h-4" />
                )}
              </div>
            </button>

            {showAdvancedSettings && (
              <div className="p-4 sm:p-5 flex flex-col gap-4 border-t border-slate-800 bg-slate-950/40">
                {/* Episode & Duration */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-[11px] font-semibold text-slate-400 block mb-1">
                      Số bài (Episode):
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={999}
                      value={episode}
                      onChange={(e) => setEpisode(Math.max(1, parseInt(e.target.value) || 1))}
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-slate-100 font-bold focus:outline-none focus:border-amber-500"
                    />
                  </div>

                  <div>
                    <label className="text-[11px] font-semibold text-slate-400 block mb-1">
                      Thời lượng hội thoại:
                    </label>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => setDurationMinutes(1)}
                        className={`py-1.5 text-xs font-semibold rounded-lg border transition-all cursor-pointer ${
                          durationMinutes === 1
                            ? "bg-amber-500/20 border-amber-500/60 text-amber-300"
                            : "bg-slate-900/60 border-slate-800 text-slate-400 hover:text-slate-200"
                        }`}
                      >
                        1 phút (~12 câu)
                      </button>
                      <button
                        type="button"
                        onClick={() => setDurationMinutes(2)}
                        className={`py-1.5 text-xs font-semibold rounded-lg border transition-all cursor-pointer ${
                          durationMinutes === 2
                            ? "bg-amber-500/20 border-amber-500/60 text-amber-300"
                            : "bg-slate-900/60 border-slate-800 text-slate-400 hover:text-slate-200"
                        }`}
                      >
                        2 phút (~20 câu)
                      </button>
                    </div>
                  </div>
                </div>

                {/* Setting & Communication Goals */}
                <div className="flex flex-col gap-3 pt-1 border-t border-slate-800/80">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-[11px] font-semibold text-slate-300">
                        Bối cảnh diễn ra hội thoại (Setting tại Kyoto):
                      </label>
                      <span className="text-[10px] text-amber-400 font-medium">
                        ✨ Tự động cập nhật
                      </span>
                    </div>
                    <input
                      type="text"
                      value={setting}
                      onChange={(e) => setSetting(e.target.value)}
                      placeholder="VD: Cổng công ty tại Kyoto vào buổi sáng"
                      className="w-full bg-slate-900 border border-slate-700/80 rounded-lg px-3 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-amber-500"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-[11px] font-semibold text-slate-300">
                        Mục tiêu giao tiếp của bài:
                      </label>
                      <span className="text-[10px] text-amber-400 font-medium">
                        ✨ Tự động cập nhật
                      </span>
                    </div>
                    <input
                      type="text"
                      value={goals}
                      onChange={(e) => setGoals(e.target.value)}
                      placeholder="VD: Chào hỏi đầu giờ sáng và hỏi thăm sức khỏe..."
                      className="w-full bg-slate-900 border border-slate-700/80 rounded-lg px-3 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-amber-500"
                    />
                  </div>
                </div>

                {/* Character A (Phu Fixed Profile) */}
                <div className="bg-slate-900/80 border border-amber-500/30 rounded-xl p-3 flex flex-col gap-2 relative">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <div className="w-7 h-7 rounded-lg bg-amber-500/20 border border-amber-500/40 flex items-center justify-center font-bold text-amber-400 text-xs">
                        普
                      </div>
                      <div>
                        <div className="text-xs font-bold text-amber-300 flex items-center gap-1.5 flex-wrap">
                          <span>#1 Phú · フー</span>
                          <span className="text-[10px] text-slate-400 font-normal">
                            (Nam · 37T · CHUẨN)
                          </span>
                        </div>
                        <div className="text-[10px] text-slate-400">
                          Giọng nền: {characterA.voiceName} · Tốc độ: {characterA.speed.toFixed(2)}x
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={testingVoiceSpeaker !== null}
                        onClick={() => handleTestCharacterVoice("Phu")}
                        className="px-2 py-0.5 rounded bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/35 text-[10px] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        {testingVoiceSpeaker === "Phu" ? (
                          <RefreshCw className="w-3 h-3 animate-spin" />
                        ) : (
                          <Volume2 className="w-3 h-3" />
                        )}
                        <span>Thử giọng</span>
                      </button>
                      <div className="text-[9px] font-bold px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30">
                        CỐ ĐỊNH
                      </div>
                    </div>
                  </div>
                  {/* Speed buttons for Phu */}
                  <div className="flex items-center gap-1 pt-1 border-t border-slate-800 flex-wrap">
                    <span className="text-[10px] text-slate-400 mr-1">Tốc độ Phú:</span>
                    {[0.8, 0.85, 0.9, 0.95, 1.0].map((spd) => (
                      <button
                        key={spd}
                        type="button"
                        onClick={() => setCharacterA((prev) => ({ ...prev, speed: spd }))}
                        className={`text-[10px] px-2 py-0.5 rounded font-mono border transition-all cursor-pointer ${
                          Math.abs(characterA.speed - spd) < 0.01
                            ? "bg-amber-500/20 border-amber-500/60 text-amber-300 font-bold"
                            : "bg-slate-800 border-slate-700/60 text-slate-400 hover:text-slate-200"
                        }`}
                      >
                        {spd.toFixed(2)}x
                      </button>
                    ))}
                  </div>
                  <div className="text-[10px] text-slate-400 bg-slate-950/60 rounded-lg px-2 py-1.5 border border-slate-800/80">
                    <span className="text-amber-300/90 font-semibold">Câu thử: </span>
                    <span className="text-slate-200">{characterA.sampleText}</span>
                  </div>
                </div>

                {/* Character B Customization Details */}
                <div className="bg-slate-900/80 border border-sky-500/30 rounded-xl p-3 flex flex-col gap-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-sky-300">
                      Tùy chỉnh chi tiết Nhân vật B
                    </span>
                    {/* Gender toggle */}
                    <div className="flex items-center gap-1 bg-slate-800/80 p-0.5 rounded-lg border border-slate-700">
                      <button
                        type="button"
                        onClick={() => handleTogglePartnerGender("male")}
                        className={`text-[10px] px-2 py-0.5 rounded font-medium cursor-pointer transition-colors ${
                          characterB.gender === "male"
                            ? "bg-sky-500 text-slate-950 font-bold shadow-sm shadow-sky-500/20"
                            : "text-slate-400 hover:text-slate-200"
                        }`}
                      >
                        Nam ♂
                      </button>
                      <button
                        type="button"
                        onClick={() => handleTogglePartnerGender("female")}
                        className={`text-[10px] px-2 py-0.5 rounded font-medium cursor-pointer transition-colors ${
                          characterB.gender === "female"
                            ? "bg-pink-500 text-white font-bold shadow-sm shadow-pink-500/20"
                            : "text-slate-400 hover:text-slate-200"
                        }`}
                      >
                        Nữ ♀
                      </button>
                    </div>
                  </div>

                  {/* Voice Model Selector (All 18 Gemini TTS Prebuilt Voices) */}
                  <div className="bg-slate-950/70 border border-slate-800 rounded-lg p-2 flex items-center justify-between gap-2">
                    <label className="text-[10px] text-slate-300 font-medium whitespace-nowrap">
                      Giọng nền:
                    </label>
                    <select
                      value={characterB.voiceName}
                      onChange={(e) => {
                        const vName = e.target.value as GeminiTtsVoice;
                        setCharacterB((prev) => ({ ...prev, voiceName: vName }));
                        setTurns((prev) => prev.map((t) => ({ ...t, audioBase64: undefined })));
                        setFullAudioBase64(null);
                        showToast(`Đã đổi giọng nền sang: ${vName}`);
                      }}
                      className="bg-slate-900 border border-slate-700 text-slate-200 text-xs rounded px-2 py-1 focus:outline-none focus:border-amber-400 cursor-pointer flex-1 min-w-0"
                    >
                      <optgroup label="Giọng Nam (Male)">
                        {GEMINI_TTS_VOICE_OPTIONS.filter((v) => v.gender === "male").map((v) => (
                          <option key={v.value} value={v.value}>
                            {v.label}
                          </option>
                        ))}
                      </optgroup>
                      <optgroup label="Giọng Nữ (Female)">
                        {GEMINI_TTS_VOICE_OPTIONS.filter((v) => v.gender === "female").map((v) => (
                          <option key={v.value} value={v.value}>
                            {v.label}
                          </option>
                        ))}
                      </optgroup>
                    </select>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="text-[10px] text-slate-400 font-medium block mb-1">
                        Tên nhân vật:
                      </label>
                      <input
                        type="text"
                        value={characterB.name}
                        onChange={(e) =>
                          setCharacterB((prev) => ({ ...prev, name: e.target.value }))
                        }
                        className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-100 font-bold focus:outline-none focus:border-sky-500"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-slate-400 font-medium block mb-1">
                        Tuổi:
                      </label>
                      <input
                        type="number"
                        value={characterB.age}
                        onChange={(e) =>
                          setCharacterB((prev) => ({
                            ...prev,
                            age: parseInt(e.target.value) || 30,
                          }))
                        }
                        className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-100 font-bold focus:outline-none focus:border-sky-500"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-slate-400 font-medium block mb-1">
                        Vai trò:
                      </label>
                      <input
                        type="text"
                        value={characterB.role}
                        onChange={(e) =>
                          setCharacterB((prev) => ({ ...prev, role: e.target.value }))
                        }
                        className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-100 focus:outline-none focus:border-sky-500"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[10px] text-slate-400 font-medium block mb-1">
                        Phương ngữ (Vùng Kansai):
                      </label>
                      <select
                        value={characterB.dialectTier || "CHUẨN"}
                        onChange={(e) =>
                          setCharacterB((prev) => ({
                            ...prev,
                            dialectTier: e.target.value as DialectTier,
                          }))
                        }
                        className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-200 focus:outline-none focus:border-sky-500 cursor-pointer"
                      >
                        <option value="CHUẨN">CHUẨN (Tiếng Nhật tiêu chuẩn)</option>
                        <option value="KANSAI NHẸ">KANSAI NHẸ (Ngữ điệu + đuôi やで nhẹ)</option>
                        <option value="KANSAI VỪA">KANSAI VỪA (Thân mật Osaka)</option>
                        <option value="KANSAI MẠNH">KANSAI MẠNH (Osaka đậm đặc)</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-[10px] text-slate-400 font-medium block mb-1">
                        Phong cách nói:
                      </label>
                      <select
                        value={characterB.speechStyle}
                        onChange={(e) =>
                          setCharacterB((prev) => ({
                            ...prev,
                            speechStyle: e.target.value as SpeechStyle,
                          }))
                        }
                        className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-200 focus:outline-none focus:border-sky-500 cursor-pointer"
                      >
                        <option value="casual">Thân mật (タメ口 · Bạn bè)</option>
                        <option value="polite">Lịch sự (です/ます · Đồng nghiệp)</option>
                        <option value="keigo">Kính ngữ (敬語 · Khách/Ngân hàng)</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="text-[10px] text-slate-400 font-medium block mb-1">
                      Tính cách:
                    </label>
                    <input
                      type="text"
                      value={characterB.personality}
                      onChange={(e) =>
                        setCharacterB((prev) => ({ ...prev, personality: e.target.value }))
                      }
                      className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-200 focus:outline-none focus:border-sky-500"
                    />
                  </div>

                  {/* Style Prompt (Editable) */}
                  <div>
                    <label className="text-[10px] text-slate-400 font-medium block mb-1">
                      Prompt phong cách (Style Prompt gửi Gemini TTS):
                    </label>
                    <textarea
                      rows={3}
                      value={characterB.stylePrompt}
                      onChange={(e) => {
                        setCharacterB((prev) => ({ ...prev, stylePrompt: e.target.value }));
                        setTurns((prev) => prev.map((t) => ({ ...t, audioBase64: undefined })));
                        setFullAudioBase64(null);
                      }}
                      className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-[11px] text-slate-200 leading-relaxed focus:outline-none focus:border-sky-500 resize-y"
                    />
                  </div>

                  {/* Sample Text + Test Voice */}
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={characterB.sampleText || ""}
                      onChange={(e) =>
                        setCharacterB((prev) => ({ ...prev, sampleText: e.target.value }))
                      }
                      placeholder={`こんにちは。私は${characterB.name}です。よろしくお願いします。`}
                      className="flex-1 bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1 text-[11px] text-slate-200 focus:outline-none focus:border-emerald-500"
                    />
                    <button
                      type="button"
                      disabled={testingVoiceSpeaker !== null}
                      onClick={() => handleTestCharacterVoice("Partner")}
                      className="px-2.5 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/35 text-[11px] font-bold flex items-center gap-1 shrink-0 cursor-pointer disabled:opacity-50"
                    >
                      {testingVoiceSpeaker === "Partner" ? (
                        <RefreshCw className="w-3 h-3 animate-spin" />
                      ) : (
                        <Volume2 className="w-3 h-3" />
                      )}
                      <span>Nghe thử</span>
                    </button>
                  </div>

                  {/* Speed buttons for character B */}
                  <div className="flex items-center gap-1 pt-1 border-t border-slate-800 flex-wrap">
                    <span className="text-[10px] text-slate-400 mr-1">Tốc độ đọc:</span>
                    {[0.8, 0.85, 0.9, 0.95, 1.0].map((spd) => (
                      <button
                        key={spd}
                        type="button"
                        onClick={() => setCharacterB((prev) => ({ ...prev, speed: spd }))}
                        className={`text-[10px] px-2 py-0.5 rounded font-mono border transition-all cursor-pointer ${
                          Math.abs(characterB.speed - spd) < 0.01
                            ? "bg-sky-500/20 border-sky-500/60 text-sky-300 font-bold"
                            : "bg-slate-800 border-slate-700/60 text-slate-400 hover:text-slate-200"
                        }`}
                      >
                        {spd.toFixed(2)}x
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* RIGHT COLUMN: Dialogue Content, Turns List, Audio & Exporters (7 cols on lg) */}
        <div className="lg:col-span-7 flex flex-col gap-4">
          {/* Master Audio Player Deck */}
          <div className="border border-slate-800 bg-[#111722] rounded-2xl p-4 sm:p-5 flex flex-col gap-3 shadow-lg">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 pb-3">
              <div className="flex items-center gap-2">
                <Volume2 className="w-5 h-5 text-emerald-400" />
                <div>
                  <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2 flex-wrap">
                    Âm Thanh Toàn Bài (Gemini 3.8 Flash TTS Đa Nhân Vật)
                    <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 flex items-center gap-1 shadow-sm">
                      <Sparkles className="w-2.5 h-2.5 text-emerald-400" />
                      48kHz Studio Master
                    </span>
                    <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold bg-amber-500/20 text-amber-300 border border-amber-500/40">
                      Trình TTS cao nhất
                    </span>
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Phú ({characterA.voiceName} {characterA.speed}x) × {characterB.name} ({characterB.voiceName} {characterB.speed}x) · Ghép nối Lossless WAV {dialogueSampleRate === 48000 ? "48kHz Studio" : "24kHz Native"} · Khoảng nghỉ 0.38s
                  </p>
                </div>
              </div>

              {/* Master Buttons */}
              <div className="flex items-center gap-2 flex-wrap">
                {/* Sample Rate Selector */}
                <div className="flex items-center bg-slate-900 border border-slate-700/80 rounded-xl p-0.5 shadow-inner">
                  <button
                    type="button"
                    onClick={() => setDialogueSampleRate(48000)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer flex items-center gap-1 ${
                      dialogueSampleRate === 48000
                        ? "bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-sm"
                        : "text-slate-400 hover:text-slate-200"
                    }`}
                    title="Chế độ xuất âm thanh 48kHz Studio Master (Chuẩn phòng thu âm cao cấp)"
                  >
                    <span>💎 48kHz Studio</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDialogueSampleRate(24000)}
                    className={`px-2 py-1 rounded-lg text-[11px] font-medium transition-all cursor-pointer ${
                      dialogueSampleRate === 24000
                        ? "bg-slate-750 text-amber-300 font-bold shadow-sm"
                        : "text-slate-400 hover:text-slate-200"
                    }`}
                    title="Chế độ xuất âm thanh 24kHz Native (Gốc Gemini TTS)"
                  >
                    <span>24kHz Native</span>
                  </button>
                </div>

                {/* High Quality Audio Download Button */}
                <button
                  type="button"
                  onClick={handleDownloadWav}
                  disabled={isSynthesizingFull}
                  className="px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-emerald-500/20 to-teal-500/20 hover:from-emerald-500/30 hover:to-teal-500/30 text-emerald-300 border border-emerald-500/50 text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer shadow-sm disabled:opacity-50"
                  title="Tải toàn bộ file âm thanh ghép đối thoại chuẩn 48kHz Studio (WAV 48kHz 16-bit Lossless Studio Master)"
                >
                  <Download className="w-3.5 h-3.5 text-emerald-400" />
                  <span>📥 Tải Audio Ghép ({dialogueSampleRate === 48000 ? "48kHz Studio" : "24kHz"})</span>
                </button>

                {/* Direct Web Speech Playback Button (Unlimited & Free) */}
                <button
                  type="button"
                  onClick={() => {
                    if (isPlayingDeviceFullAudio) {
                      stopDeviceFullAudio();
                    } else {
                      startDeviceFullAudioPlayback(0);
                    }
                  }}
                  className={`px-3 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                    isPlayingDeviceFullAudio
                      ? "bg-amber-500 text-slate-950 border-amber-400 shadow-md ring-2 ring-amber-500/50 animate-pulse"
                      : "bg-slate-800 hover:bg-slate-750 text-slate-200 border-slate-700 hover:border-amber-500/50"
                  }`}
                  title="Phát toàn bộ bài hội thoại bằng giọng đọc tiếng Nhật tự nhiên trên máy tính/điện thoại (Không giới hạn lượt dùng)"
                >
                  {isPlayingDeviceFullAudio ? (
                    <>
                      <Pause className="w-3.5 h-3.5 fill-current" />
                      <span>Dừng giọng Thiết bị</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5 fill-current text-amber-400" />
                      <span>Phát giọng Thiết bị</span>
                    </>
                  )}
                </button>

                {/* Master Synthesize Button */}
                <button
                  type="button"
                  disabled={isSynthesizingFull}
                  onClick={() => handleSynthesizeFullAudio(false)}
                  className="px-3.5 py-1.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/50 text-xs font-bold flex items-center gap-2 transition-all cursor-pointer disabled:opacity-50"
                  title="Sử dụng trình TTS cao nhất (Gemini 3.8 Flash TTS) để tổng hợp từng câu thoại và ghép thành file WAV 48kHz Studio Master"
                >
                  {isSynthesizingFull ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Đang tổng hợp & ghép...</span>
                    </>
                  ) : (
                    <>
                      <Mic className="w-3.5 h-3.5" />
                      <span>🎙️ Tạo & Ghép file TTS</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Audio Playback Controls */}
            {isPlayingDeviceFullAudio ? (
              <div className="bg-slate-900/90 border border-amber-500/50 rounded-xl p-3 flex flex-col gap-2.5 shadow-md shadow-amber-500/10">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={stopDeviceFullAudio}
                      className="w-10 h-10 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 flex items-center justify-center font-bold shadow-md cursor-pointer transition-all"
                      title="Dừng phát giọng đọc thiết bị"
                    >
                      <Pause className="w-5 h-5 fill-current" />
                    </button>
                    <div>
                      <div className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
                        <span className="inline-block w-2 h-2 rounded-full bg-amber-400 animate-ping" />
                        <span>Đang phát qua giọng đọc Thiết bị (Web Speech API)</span>
                      </div>
                      <div className="text-[11px] text-slate-300 font-mono">
                        Câu #{((devicePlaybackTurnIndex ?? 0) + 1)} / {turns.length} lượt thoại · Tự nhiên & không giới hạn
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={stopDeviceFullAudio}
                    className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-medium cursor-pointer transition-all"
                  >
                    Dừng phát
                  </button>
                </div>

                {/* Progress bar for device playback */}
                <div className="w-full bg-slate-800 rounded-full h-2 overflow-hidden relative">
                  <div
                    className="bg-amber-400 h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${
                        turns.length > 0
                          ? Math.min(100, (((devicePlaybackTurnIndex ?? 0) + 1) / turns.length) * 100)
                          : 0
                      }%`,
                    }}
                  />
                </div>
              </div>
            ) : fullAudioBase64 ? (
              <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-3 flex flex-col gap-2.5">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={handleTogglePlayFull}
                      className="w-10 h-10 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 flex items-center justify-center font-bold shadow-md cursor-pointer transition-all"
                    >
                      {isPlayingFullAudio ? (
                        <Pause className="w-5 h-5 fill-current" />
                      ) : (
                        <Play className="w-5 h-5 fill-current ml-0.5" />
                      )}
                    </button>
                    <div>
                      <div className="text-xs font-bold text-slate-100">
                        {isPlayingFullAudio ? "Đang phát hội thoại..." : "Sẵn sàng phát"}
                      </div>
                      <div className="text-[11px] text-slate-400 font-mono">
                        {Math.floor(audioCurrentTime)}s / {Math.round(audioTotalDuration)}s
                        {activePlaybackTurnIndex !== null && (
                          <span className="ml-2 text-amber-400 font-sans font-semibold">
                            (Đang đọc câu #{activePlaybackTurnIndex + 1})
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* High Quality Audio Download Button */}
                  <button
                    type="button"
                    onClick={handleDownloadWav}
                    className="px-3.5 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/50 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-all shadow-sm"
                    title={`Tải file âm thanh đã ghép chất lượng cao Studio Master (WAV ${dialogueSampleRate === 48000 ? "48kHz Studio" : "24kHz"} 16-bit Lossless)`}
                  >
                    <Download className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Tải file ghép WAV ({dialogueSampleRate === 48000 ? "48kHz Studio" : "24kHz"})</span>
                  </button>
                </div>

                {/* Progress bar */}
                <div
                  className="w-full bg-slate-800 rounded-full h-2 overflow-hidden cursor-pointer relative"
                  onClick={(e) => {
                    const rect = e.currentTarget.getBoundingClientRect();
                    const ratio = (e.clientX - rect.left) / rect.width;
                    if (audioRef.current && audioTotalDuration > 0) {
                      audioRef.current.currentTime = ratio * audioTotalDuration;
                    }
                  }}
                >
                  <div
                    className="bg-amber-500 h-full rounded-full transition-all duration-100"
                    style={{
                      width: `${
                        audioTotalDuration > 0
                          ? Math.min(100, (audioCurrentTime / audioTotalDuration) * 100)
                          : 0
                      }%`,
                    }}
                  />
                </div>
              </div>
            ) : (
              <div className="bg-slate-900/40 border border-dashed border-slate-800 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
                <div className="flex items-center gap-2">
                  <Info className="w-4 h-4 text-slate-500 shrink-0" />
                  <span>
                    Chưa có file ghép WAV. Nhấn <strong>Tạo & Ghép file TTS</strong> hoặc <strong>Tải file ghép WAV (48kHz Studio)</strong> để tổng hợp file âm thanh đối thoại 48kHz Studio Lossless.
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleDownloadWav}
                    disabled={isSynthesizingFull}
                    className="px-3 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/50 text-xs font-bold cursor-pointer transition-all flex items-center gap-1.5 shadow-sm disabled:opacity-50"
                    title="Tạo và tải về file ghép âm thanh chất lượng cao WAV 48kHz Studio"
                  >
                    <Download className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Tải file ghép WAV ({dialogueSampleRate === 48000 ? "48kHz Studio" : "24kHz"})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => startDeviceFullAudioPlayback(0)}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 text-xs font-medium cursor-pointer transition-all"
                  >
                    ▶️ Giọng thiết bị
                  </button>
                </div>
              </div>
            )}

            {/* Quick Action Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-800/60">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setIsEditingMode(!isEditingMode)}
                  className={`text-xs px-2.5 py-1.5 rounded-lg border transition-all cursor-pointer flex items-center gap-1.5 ${
                    isEditingMode
                      ? "bg-amber-500/20 border-amber-500/50 text-amber-300 font-bold"
                      : "bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700"
                  }`}
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>{isEditingMode ? "Xong chỉnh sửa" : "✏️ Chỉnh sửa"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleAddTurn()}
                  className="text-xs px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-300 hover:border-slate-700 transition-all cursor-pointer flex items-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5 text-amber-400" />
                  <span>Thêm câu</span>
                </button>
              </div>

              {/* Export Buttons */}
              <div className="flex items-center gap-1.5 flex-wrap">
                <button
                  type="button"
                  onClick={handleDownloadWav}
                  title={`Tải toàn bộ file âm thanh ghép đối thoại chuẩn ${dialogueSampleRate === 48000 ? "48kHz Studio" : "24kHz"} (WAV 16-bit Lossless)`}
                  className="text-xs px-2.5 py-1.5 rounded-lg bg-emerald-500/20 border border-emerald-500/50 text-emerald-300 hover:bg-emerald-500/30 hover:text-emerald-200 transition-all cursor-pointer flex items-center gap-1.5 font-bold shadow-sm"
                >
                  <Download className="w-3.5 h-3.5 text-emerald-400" />
                  <span>🎵 Tải Audio Ghép ({dialogueSampleRate === 48000 ? "48kHz Studio" : "24kHz"})</span>
                </button>
                <button
                  type="button"
                  onClick={handleCopyFormattedScript}
                  title="Sao chép toàn bộ kịch bản đối thoại"
                  className="text-xs px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-300 hover:text-amber-300 hover:border-slate-700 transition-all cursor-pointer flex items-center gap-1"
                >
                  <Copy className="w-3 h-3" />
                  <span>📋 Sao chép</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadTxt}
                  title="Xuất kịch bản ra file TXT"
                  className="text-xs px-2 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-300 hover:text-white hover:border-slate-700 transition-all cursor-pointer flex items-center gap-1"
                >
                  <FileText className="w-3 h-3" />
                  <span>TXT</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadTtsTxt}
                  title="Xuất văn bản chỉ gồm câu thoại cho Google TTS"
                  className="text-xs px-2 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-300 hover:text-white hover:border-slate-700 transition-all cursor-pointer flex items-center gap-1"
                >
                  <span>TTS TXT</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadJson}
                  title="Xuất dữ liệu đầy đủ dạng JSON"
                  className="text-xs px-2 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-300 hover:text-white hover:border-slate-700 transition-all cursor-pointer flex items-center gap-1"
                >
                  <Code className="w-3 h-3" />
                  <span>JSON</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadSrt}
                  title="Xuất phụ đề SRT khớp thời gian"
                  className="text-xs px-2 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-300 hover:text-white hover:border-slate-700 transition-all cursor-pointer flex items-center gap-1"
                >
                  <Subtitles className="w-3 h-3 text-amber-400" />
                  <span>SRT</span>
                </button>
              </div>
            </div>
          </div>

          {/* Dialogue Turns List */}
          <div className="flex flex-col gap-2.5">
            <div className="flex items-center justify-between px-1">
              <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                Nội Dung Hội Thoại ({turns.length} lượt thoại)
              </span>
              <span className="text-[11px] text-slate-400">
                Nhấp <Volume2 className="w-3 h-3 inline text-amber-400" /> để nghe thử từng câu
              </span>
            </div>

            {turns.map((turn, index) => {
              const isPhu = turn.speaker === "Phu";
              const isFemalePartner = !isPhu && characterB.gender === "female";
              const speakerName = isPhu ? characterA.name : characterB.name;
              const speakerRole = isPhu
                ? "Phú · Nam 37T (Charon)"
                : `${characterB.name} · ${characterB.gender === "female" ? "Nữ" : "Nam"} (${characterB.voiceName})`;
              const isActive = activePlaybackTurnIndex === index;
              const isTurnSynthesizing = synthesizingTurnId === turn.id;
              const isTurnRegenerating = regeneratingTurnIndex === index;

              return (
                <div
                  key={turn.id ? `turn-${turn.id}` : `turn-idx-${index}`}
                  className={`border rounded-xl p-3.5 transition-all flex flex-col gap-2.5 ${
                    isActive
                      ? "bg-amber-500/10 border-amber-500 shadow-lg shadow-amber-500/10 ring-1 ring-amber-500"
                      : isPhu
                      ? "bg-[#111722]/90 border-amber-500/30 hover:border-amber-500/50"
                      : isFemalePartner
                      ? "bg-[#111722]/90 border-pink-500/30 hover:border-pink-500/50"
                      : "bg-[#111722]/90 border-sky-500/30 hover:border-sky-500/50"
                  }`}
                >
                  {/* Turn Header: Speaker badge, Actions */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-mono text-slate-400 w-5">
                        #{index + 1}
                      </span>
                      <div
                        className={`text-xs font-bold px-2.5 py-0.5 rounded-md flex items-center gap-1.5 ${
                          isPhu
                            ? "bg-amber-500/20 text-amber-300 border border-amber-500/40"
                            : isFemalePartner
                            ? "bg-pink-500/20 text-pink-300 border border-pink-500/40"
                            : "bg-sky-500/20 text-sky-300 border border-sky-500/40"
                        }`}
                      >
                        <span className="w-1.5 h-1.5 rounded-full bg-current"></span>
                        <span>{speakerName}</span>
                        <span className="text-[10px] font-normal opacity-90">
                          ({speakerRole})
                        </span>
                      </div>
                    </div>

                    {/* Turn Quick Action Buttons */}
                    <div className="flex items-center gap-1">
                      {/* Play Single Turn TTS */}
                      <button
                        type="button"
                        disabled={isTurnSynthesizing}
                        onClick={() => handleSynthesizeTurnAudio(turn)}
                        title={`Nghe câu #${index + 1} bằng giọng ${isPhu ? "Phú (Nam Charon)" : `${characterB.name} (${characterB.gender === "female" ? "Nữ " + characterB.voiceName : "Nam " + characterB.voiceName})`}`}
                        className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-amber-300 transition-colors cursor-pointer"
                      >
                        {isTurnSynthesizing ? (
                          <RefreshCw className="w-3.5 h-3.5 animate-spin text-amber-400" />
                        ) : (
                          <Volume2 className="w-3.5 h-3.5 text-amber-400" />
                        )}
                      </button>

                      {/* Copy Single Turn */}
                      <button
                        type="button"
                        onClick={() => handleCopySingleTurn(turn)}
                        title="Sao chép riêng lượt thoại này"
                        className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-slate-200 transition-colors cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>

                      {/* Switch Speaker */}
                      <button
                        type="button"
                        onClick={() => handleSwitchSpeaker(index)}
                        title="Chuyển đổi người nói giữa Phú và đối tác"
                        className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-amber-300 transition-colors cursor-pointer"
                      >
                        <ArrowUpDown className="w-3.5 h-3.5" />
                      </button>

                      {/* Regenerate Single Turn */}
                      <button
                        type="button"
                        disabled={isTurnRegenerating}
                        onClick={() => handleRegenerateSingleTurn(index)}
                        title="Tạo lại riêng lượt thoại này theo ngữ cảnh"
                        className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-amber-300 transition-colors cursor-pointer"
                      >
                        {isTurnRegenerating ? (
                          <RefreshCw className="w-3.5 h-3.5 animate-spin text-amber-400" />
                        ) : (
                          <RotateCcw className="w-3.5 h-3.5" />
                        )}
                      </button>

                      {/* Move Up */}
                      {index > 0 && (
                        <button
                          type="button"
                          onClick={() => handleMoveTurn(index, "up")}
                          title="Di chuyển lên trên"
                          className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-slate-200 transition-colors cursor-pointer"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                      )}

                      {/* Move Down */}
                      {index < turns.length - 1 && (
                        <button
                          type="button"
                          onClick={() => handleMoveTurn(index, "down")}
                          title="Di chuyển xuống dưới"
                          className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-slate-200 transition-colors cursor-pointer"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                      )}

                      {/* Delete */}
                      <button
                        type="button"
                        onClick={() => handleDeleteTurn(index)}
                        title="Xóa lượt thoại"
                        className="p-1.5 rounded-lg bg-slate-800 hover:bg-red-500/20 text-slate-400 hover:text-red-400 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Japanese Text Input / Display */}
                  <div>
                    {isEditingMode ? (
                      <textarea
                        value={turn.text}
                        onChange={(e) => handleUpdateTurnText(index, e.target.value)}
                        onBlur={(e) => {
                          const cleaned = cleanDialogueTurnText(e.target.value, [
                            characterA.name,
                            characterB.name,
                          ]);
                          if (cleaned && cleaned !== e.target.value) {
                            handleUpdateTurnText(index, cleaned);
                          }
                        }}
                        rows={2}
                        className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2 text-sm text-slate-100 font-medium focus:outline-none focus:border-amber-500 resize-none"
                      />
                    ) : (
                      <div
                        onClick={() => setIsEditingMode(true)}
                        className="text-base sm:text-lg text-slate-100 font-medium leading-relaxed tracking-wide cursor-text hover:text-amber-100"
                      >
                        {turn.text}
                      </div>
                    )}
                  </div>

                  {/* Vietnamese Translation */}
                  <div>
                    {isEditingMode ? (
                      <input
                        type="text"
                        value={turn.translationVi || ""}
                        onChange={(e) => handleUpdateTurnVi(index, e.target.value)}
                        placeholder="Bản dịch tiếng Việt..."
                        className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2 py-1 text-xs text-slate-300 focus:outline-none focus:border-amber-500"
                      />
                    ) : (
                      <div className="text-xs text-slate-400 italic">
                        {turn.translationVi ? `( ${turn.translationVi} )` : ""}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}

            {/* Bottom Add Turn Button */}
            <button
              type="button"
              onClick={() => handleAddTurn()}
              className="w-full py-3 rounded-xl border border-dashed border-slate-800 hover:border-amber-500/50 hover:bg-amber-500/5 text-slate-400 hover:text-amber-300 text-xs font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Thêm lượt thoại tiếp theo</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
