import React, { useState, useRef, useEffect } from "react";
import {
  Upload,
  Check,
  Volume2,
  Sliders,
  Sparkles,
  FileAudio,
  RefreshCw,
  Mic,
  MicOff,
  Play,
  Pause,
  Trash2,
  X,
  Zap,
  Info,
  ChevronRight,
  Settings,
} from "lucide-react";
import { ClonedVoiceProfile } from "../data/defaultVoiceClone";
import {
  GeminiTtsVoice,
  GEMINI_TTS_VOICE_OPTIONS,
  GEMINI_TTS_VOICE_NAMES,
} from "../data/serialKaiwaCharacters";
import { apiFetchJson, formatClientFetchError } from "../utils/apiFetch";

interface VoiceCloneManagerProps {
  profiles: ClonedVoiceProfile[];
  activeProfile: ClonedVoiceProfile;
  speedRatio: number;
  onSelectProfile: (profile: ClonedVoiceProfile) => void;
  onUpdateActiveProfile?: (updates: Partial<ClonedVoiceProfile>) => void;
  onAddClonedProfile: (profile: ClonedVoiceProfile, transcript?: string) => void;
  onDeleteProfile?: (id: string) => void;
  onLoadReferenceTranscript: (transcript: string) => void;
  isModalOpen?: boolean;
  onCloseModal?: () => void;
  onOpenModal?: () => void;
}

const DEMO_CLONE_SAMPLES = [
  {
    id: "phu-kyoto-male-37",
    title: "Giọng 1: Phú · Nam 37T (Kyoto · Ấm Áp & Điềm Đạm · 0.90x)",
    gender: "Nam 37 tuổi · Người Việt sống tại Kyoto · Trầm ấm, tự nhiên, nhịp thở đời thường",
    baseVoice: "Charon" as const,
    recommendedSpeed: 0.90,
    wpm: 112,
    pitch: "115Hz – 165Hz · Trung trầm, ấm áp",
    pause: "Nhịp độ 0.90x vừa phải - chậm, ngắt nghỉ chân thực theo hội thoại",
    stylePrompt:
      "Japanese male voice, 37 years old. Native-level natural Japanese pronunciation with a standard Japanese accent. Warm, friendly, calm, and approachable tone. Speak at a moderate-slow pace with clear articulation, natural intonation, and realistic conversational rhythm. Sound like a Vietnamese man who has lived and worked in Kyoto for several years and speaks Japanese comfortably. Use natural Japanese pitch accent and connected speech. Avoid exaggerated anime acting, robotic delivery, excessive emotion, and overly formal narration. Keep the voice consistent across all episodes. Voice settings: medium-low pitch, warm timbre, natural breathing, conversational style. Speed: 0.90x. Language: Japanese (ja-JP). Always pronounce 日本 as にほん (Nihon) and 明日 as あした (Ashita).",
    transcript: `「京都での暮らし」
こんにちは、フーです。京都に住んで今年で7年目になります。
最初は言葉や生活習慣に戸惑うことも多かったですが、今では京都の街並みや四季の移り変わりが大好きになりました。
仕事帰りに鴨川のほとりを歩いたり、近所の人と挨拶を交わしたりする時間が、日々の何よりの楽しみです。
今日も一日、自分らしいペースで頑張っていきましょう。`,
  },
  {
    id: "coworker-male-30-40",
    title: "Giọng 2: Đồng Nghiệp Nam · 30–40T (Tươi Sáng & Cởi Mở · 0.95x)",
    gender: "Nam người Nhật 30–40 tuổi · Đồng nghiệp của Phú · Sáng giọng, tự nhiên, thoải mái",
    baseVoice: "Puck" as const,
    recommendedSpeed: 0.95,
    wpm: 125,
    pitch: "140Hz – 195Hz · Tươi sáng, cởi mở",
    pause: "Ngắt nghỉ tự nhiên theo đà hội thoại, có phản xạ tương tác chân thực",
    stylePrompt:
      "Japanese male voice, approximately 30–40 years old. Native Japanese speaker with a natural standard Japanese accent. Bright, friendly, relaxed, and expressive conversational tone. Use natural Japanese pitch accent, clear pronunciation, realistic pauses, and smooth conversational rhythm. Sound like a Japanese coworker or friend talking casually with Phu in everyday life. Use natural reactions and subtle emotional variation according to the dialogue, without exaggerated anime acting. Make this voice clearly distinguishable from Phu’s voice. Keep the same voice identity throughout the series. Voice settings: medium pitch, slightly brighter timbre than Phu, natural conversational style. Speed: 0.95x. Language: Japanese (ja-JP). Always pronounce 日本 as にほん and 明日 as あした.",
    transcript: `「同僚との会話」
フーさん、お疲れさま！最近仕事はどう？順調に進んでる？
今度の週末、もし時間があったら、駅前に新しくできたラーメン屋に行ってみない？
あそこ、京都ラーメンでスープがすごく美味しくて、地元でも人気なんだよ。
無理しなくていいから、また都合がよければ教えてね！`,
  },
  {
    id: "japanese-female-25-35",
    title: "Giọng 3: Nữ Nhật Bản · 25–35T (Đồng Nghiệp, Nhân Viên & Bạn Bè · 0.90x)",
    gender: "Nữ 25–35 tuổi · Giao tiếp với Phú · Trong trẻo, mềm mại, chuẩn mực keigo hoặc thân thiện",
    baseVoice: "Kore" as const,
    recommendedSpeed: 0.90,
    wpm: 110,
    pitch: "220Hz – 270Hz · Trung cao, mềm mại, trong trẻo",
    pause: "Nhịp độ 0.90x vừa phải - chậm, phát âm chuẩn Tokyo, ngắt nghỉ lịch sự chuẩn mực",
    stylePrompt:
      "Japanese female voice, approximately 25–35 years old. Native Japanese speaker with a natural standard Japanese accent. Warm, clear, gentle, and friendly voice with a medium-high pitch and a soft, natural timbre. Speak at a moderately slow pace with accurate Japanese pronunciation, natural pitch accent, clear articulation, and realistic conversational rhythm. Sound like a real Japanese woman having an everyday conversation with Phu, a 37-year-old Vietnamese man living and working in Kyoto. Use natural emotional expression depending on the situation. Be polite and professional when speaking as a bank employee, convenience store clerk, or hospital receptionist. Be relaxed and cheerful when speaking as a friend or neighbor. Use appropriate Japanese politeness levels, including natural keigo when necessary. Keep the voice mature and natural, not childish, overly cute, overly breathy, or theatrical. Avoid exaggerated anime acting, robotic intonation, excessive emotion, and unnatural pauses. Voice settings: medium-high pitch, soft and clear timbre, natural Japanese conversational style. Speed: 0.90x. Language: Japanese (ja-JP). Maintain the same voice identity across all episodes. Always pronounce 日本 as にほん and 明日 as あした.",
    transcript: `「日常の会話と受付」
いらっしゃいませ。本日はいかがなさいましたか？
こちらにお名前とご用件をご記入の上、少々お待ちいただけますでしょうか。
あ、フーさん！今日もお仕事お疲れさまです。
京都の秋は紅葉が本当に綺麗ですから、ぜひお休みの日に散歩してみてくださいね。
また何か気になることがありましたら、いつでも気軽にお声がけください。`,
  },
  {
    id: "renai-kotoba-female",
    title: "Mẫu Kể Chuyện Tình Cảm 「恋愛言葉」 (0.88x Sâu Lắng & Điện Ảnh)",
    gender: "Nữ giữa-cuối 20 tuổi (mid-to-late 20s) · Hơi thở nhẹ (breathy), ấm áp, thanh lịch",
    baseVoice: "Kore" as const,
    recommendedSpeed: 0.88,
    wpm: 108,
    pitch: "215Hz – 250Hz · Trầm ấm, close-mic studio",
    pause: "Nghỉ 0.6–1.0s giữa câu, 1.2–1.5s sau câu cảm xúc, chậm dần ở từ quan trọng",
    stylePrompt:
      "A soft, warm, and intimate Japanese female voice in her mid-to-late twenties, suitable for a romantic Japanese storytelling series titled 「恋愛言葉」 (Renai Kotoba). Her voice is warm, natural, emotionally expressive, slightly breathy, elegant, and soothing, sounding like the narrator of a heartfelt Japanese romance movie. Pacing and delivery: Speak slowly and clearly at approximately 0.85x to 0.9x normal speaking speed with close-mic intimacy and natural breathing. Use natural native Japanese pronunciation, pitch accent, intonation, and smooth sentence transitions. Maintain a soft, intimate, conversational tone, as if quietly sharing a personal love story with one listener. Avoid sounding like a news presenter, commercial announcer, anime character, or artificial voice assistant. Keep the voice emotionally sincere and understated. Express emotional nuances with subtle beauty: gentle warmth with a subtle smile for happiness; shy, hesitant innocence for first love; tender, wistful melancholia for longing; quiet vulnerability for loneliness; restrained sadness without crying or dramatic exaggeration for heartbreak; warm reassurance for hope; and peaceful reflection for deep reflections on love. Pacing and pauses: Pause naturally after every sentence for approximately 0.6–1.0 seconds. Use slightly longer pauses of 1.2–1.5 seconds after emotional questions or meaningful statements. Slow down subtly when delivering important emotional phrases. Allow the final sentence to settle gently before ending. Clean studio-quality voice, close-mic intimacy, consistent volume, natural breathing, minimal background noise, no echo, no reverb, no exaggerated whispering. Read the Japanese text exactly as written. Preserve all punctuation and rhythm. Always pronounce 日本 as にほん and 明日 as あした.",
    transcript: `「恋愛言葉」
ねえ、覚えていますか？
あの日の夕暮れ、二人で並んで歩いた帰り道のこと。
伝えられなかった言葉が、今も胸の奥で静かに揺れています。
好きだと伝えるのは、どうしてこんなにも切ないのでしょう。
会いたい夜も、少し寂しい夜も、あなたの優しい笑顔を思い出すだけで、心が温かくなります。
大丈夫。この気持ちは、ずっと消えたりしないから。
今夜も、あなたに優しい夢が届きますように。`,
  },
  {
    id: "iyashi-female-25-35",
    title: "Mẫu Giọng Nữ Chữa Lành & Khích Lệ (0.85x)",
    gender: "Nữ 25–35 tuổi · Dịu dàng, tâm sự thân tình, thỏ thẻ khích lệ",
    baseVoice: "Kore" as const,
    recommendedSpeed: 0.85,
    wpm: 105,
    pitch: "215Hz – 255Hz · Dịu êm, gần gũi",
    pause: "Nghỉ tự nhiên giữa câu, dừng nhẹ ở câu cảm xúc, hạ giọng cuối câu",
    stylePrompt:
      "A 25–35 year old Japanese female voice. A warm, gentle, calm and emotionally expressive Japanese female voice. Speak slowly and naturally, with a soft and intimate tone, like quietly talking to someone who is tired and needs encouragement. The voice should feel warm and comforting, calm and peaceful, slightly emotional but never dramatic, mature and elegant, gentle and sincere, healing and reassuring. Use natural Japanese pronunciation and a soft conversational delivery. Do not sound like a news announcer, commercial narrator, or AI voice. Avoid excessive acting or exaggerated emotions. Pacing: slow, approximately 0.85x normal speaking speed. Leave a short natural pause between sentences. Give slightly longer pauses after emotionally important sentences. Lower the voice slightly at the end of reflective sentences. The overall feeling should be: 「大丈夫。焦らなくていい。あなたのペースでいい。」 as if speaking directly to one person who needs a little courage. Voice style: Japanese female / warm / soft / intimate / cinematic / emotional / healing / slow / natural / gentle whisper-like quality.",
    transcript: `今日もお疲れさまでした。
毎日、本当によく頑張っていますね。
疲れた時は、少し立ち止まってもいいんですよ。
温かいお茶でも飲んで、ゆっくり深呼吸をしてください。
大丈夫。焦らなくていい。あなたのペースでいい。
明日もきっと、いい日になりますよ。`,
  },
  {
    id: "nhk-educator-08",
    title: "Mẫu Phát Thanh Viên Giáo Dục NHK (0.8x)",
    gender: "Nữ chuẩn Tokyo · Trong trẻo, phát âm từng mora",
    baseVoice: "Kore" as const,
    recommendedSpeed: 0.80,
    wpm: 112,
    pitch: "220Hz – 270Hz · Ổn định",
    pause: "Nghỉ 0.5s sau trợ từ は/が/を, 0.7s cuối câu",
    stylePrompt:
      "Warm, calm, and crystal-clear Japanese female educational broadcaster ('Mainichi 1-pun Nihongo' cadence). Speak at a deliberate, slow, and measured 0.8x pace with smooth, rounded consonants and natural breathing pauses after each clause.",
    transcript: `毎日1分日本語。
2026年10月6日、日本の病院。
日本で生活していると、病院に行くことがあります。
風邪をひいたり、熱が出たりした時は、病院で診てもらいます。
体調が悪い時は無理をせず、早めに病院で相談することが大切ですね。`,
  },
  {
    id: "kyoto-story-08",
    title: "Mẫu Kể Chuyện Thỏ Thẻ Dịu Nhẹ (0.85x)",
    gender: "Nữ dịu nhẹ · Truyền cảm, hơi thở êm dịu, thì thầm",
    baseVoice: "Zephyr" as const,
    recommendedSpeed: 0.85,
    wpm: 100,
    pitch: "225Hz – 285Hz · Dịu êm",
    pause: "Nhịp thở chậm, độ ngân êm ái ở cuối mệnh đề",
    stylePrompt:
      "A 25–35 year old gentle Japanese female voice with a soft, whisper-like quality. Warm, intimate, calm, and soothing. Speak very slowly and gently at 0.85x speed as if whispering comforting words to someone resting. Conversational, healing, and sincere with gentle breath pauses.",
    transcript: `静かな夜のひととき。
温かいハーブティーを入れて、深呼吸をしてみましょう。
今日あったことは、もう手放して大丈夫。
ゆっくりとお休みくださいね。`,
  },
  {
    id: "japan-news-male-anchor",
    title: "Phát Thanh Viên Tin Tức Nhật Bản (Nam · Chuẩn NHK · 0.85x)",
    gender: "Nam 38T · Giọng đọc tin tức thời sự Nhật Bản chuẩn Tokyo, trầm ổn, dứt khoát, uy tín",
    baseVoice: "Orus" as const,
    recommendedSpeed: 0.85,
    wpm: 118,
    pitch: "105Hz – 160Hz · Trung trầm, uy tín phát thanh",
    pause: "Ngắt nhịp chuẩn bản tin thời sự, nhấn rõ số liệu, địa danh và dấu câu",
    stylePrompt:
      "Say this in the voice of a 38-year-old Japanese male national news anchor (NHK / Tokyo broadcast standard): deep, composed, authoritative, and trustworthy. Crisp studio-mic enunciation with authentic standard Tokyo pitch accent, steady breath control, and objective journalistic cadence. Deliver numbers, dates, place names, and headlines with clean precision at a measured 0.85x broadcast pace. Pause cleanly between lead-ins, clauses, and news items without casual slang, regional dialect, or theatrical emotion. Language: Japanese (ja-JP). Always pronounce 日本 as にほん (Nihon) and 明日 as あした (Ashita).",
    transcript: `日本ニュースの時間です。
本日、東京都心では朝から晴れ間が広がり、日中の最高気温は18度まで上がる見込みです。
一方で、日本海側や北日本の山沿いでは午後から風が強まり、一部で雨が降る可能性があります。
経済の分野では、観光需要の回復を背景に、鉄道やホテルの予約数が前年を大きく上回っていることがわかりました。
続いて、詳しい交通情報と生活ニュースをお伝えします。`,
  },
];

const SUGGESTED_READING_PROMPTS = [
  "毎日1分日本語。今日は日本の病院について話します。",
  "日本で生活していると、病院や薬局に行くことがあります。",
  "風邪をひいたり、熱が出たりした時は、無理をせず休みましょう。",
];

export const VoiceCloneManager: React.FC<VoiceCloneManagerProps> = ({
  profiles,
  activeProfile,
  speedRatio,
  onSelectProfile,
  onUpdateActiveProfile,
  onAddClonedProfile,
  onDeleteProfile,
  onLoadReferenceTranscript,
  isModalOpen = false,
  onCloseModal,
  onOpenModal,
}) => {
  const [internalShowModal, setInternalShowModal] = useState(false);
  const showModal = isModalOpen || internalShowModal;
  const setShowModal = (val: boolean) => {
    setInternalShowModal(val);
    if (!val && onCloseModal) onCloseModal();
    if (val && onOpenModal) onOpenModal();
  };

  const [activeTab, setActiveTab] = useState<"mic" | "upload" | "demo">("mic");
  const [profileFilter, setProfileFilter] = useState<"all" | "studio" | "kaiwa" | "kansai">("all");
  const [isCloning, setIsCloning] = useState(false);
  const [cloneError, setCloneError] = useState<string | null>(null);
  const [cloneSuccess, setCloneSuccess] = useState<string | null>(null);
  const [customVoiceName, setCustomVoiceName] = useState("");

  // Microphone recording states
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [recordedAudioUrl, setRecordedAudioUrl] = useState<string | null>(null);
  const [isPlayingPreview, setIsPlayingPreview] = useState(false);
  const [audioLevel, setAudioLevel] = useState(0);

  // Prompt style tuning drawer for active voice
  const [showStyleInspector, setShowStyleInspector] = useState(false);
  const [editedStylePrompt, setEditedStylePrompt] = useState(
    activeProfile.stylePrompt
  );
  const [promptSavedFeedback, setPromptSavedFeedback] = useState(false);

  useEffect(() => {
    setEditedStylePrompt(activeProfile.stylePrompt);
  }, [activeProfile.id, activeProfile.stylePrompt]);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const timerIntervalRef = useRef<number | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const animFrameRef = useRef<number | null>(null);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Clean up audio preview & recording on unmount
  useEffect(() => {
    return () => {
      if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
      if (audioContextRef.current && audioContextRef.current.state !== "closed") {
        audioContextRef.current.close().catch(() => {});
      }
      if (recordedAudioUrl) {
        URL.revokeObjectURL(recordedAudioUrl);
      }
    };
  }, []);

  // Start live microphone recording
  const handleStartRecording = async () => {
    setCloneError(null);
    setCloneSuccess(null);
    setRecordedBlob(null);
    if (recordedAudioUrl) {
      URL.revokeObjectURL(recordedAudioUrl);
      setRecordedAudioUrl(null);
    }
    setIsPlayingPreview(false);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });

      // Setup audio analyzer for live volume meter
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      const audioCtx = new AudioCtx();
      audioContextRef.current = audioCtx;
      const source = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 64;
      source.connect(analyser);
      analyserRef.current = analyser;

      const dataArray = new Uint8Array(analyser.frequencyBinCount);
      const updateLevel = () => {
        analyser.getByteFrequencyData(dataArray);
        let sum = 0;
        for (let i = 0; i < dataArray.length; i++) {
          sum += dataArray[i];
        }
        const avg = sum / dataArray.length;
        setAudioLevel(Math.min(100, Math.round((avg / 128) * 100)));
        animFrameRef.current = requestAnimationFrame(updateLevel);
      };
      updateLevel();

      const mimeTypes = [
        "audio/webm;codecs=opus",
        "audio/webm",
        "audio/ogg;codecs=opus",
        "audio/mp4",
        "audio/wav",
      ];
      let selectedMime = "";
      for (const m of mimeTypes) {
        if (MediaRecorder.isTypeSupported(m)) {
          selectedMime = m;
          break;
        }
      }

      const recorder = new MediaRecorder(
        stream,
        selectedMime ? { mimeType: selectedMime } : undefined
      );
      mediaRecorderRef.current = recorder;
      audioChunksRef.current = [];

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          audioChunksRef.current.push(e.data);
        }
      };

      recorder.onstop = () => {
        const finalBlob = new Blob(audioChunksRef.current, {
          type: selectedMime || "audio/webm",
        });
        setRecordedBlob(finalBlob);
        const url = URL.createObjectURL(finalBlob);
        setRecordedAudioUrl(url);

        // Stop stream tracks
        stream.getTracks().forEach((track) => track.stop());
        if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
        setAudioLevel(0);
      };

      recorder.start(100);
      setIsRecording(true);
      setRecordingSeconds(0);

      timerIntervalRef.current = window.setInterval(() => {
        setRecordingSeconds((prev) => {
          if (prev >= 60) {
            handleStopRecording();
            return prev;
          }
          return prev + 1;
        });
      }, 1000);
    } catch (err: any) {
      console.error("Microphone access error:", err);
      setCloneError(
        "Không thể truy cập microphone. Vui lòng cấp quyền micro cho trình duyệt hoặc thử tải lên file âm thanh."
      );
    }
  };

  // Stop live recording
  const handleStopRecording = () => {
    if (timerIntervalRef.current) {
      clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }
    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state !== "inactive"
    ) {
      mediaRecorderRef.current.stop();
    }
    setIsRecording(false);
  };

  // Toggle playback preview of recorded audio
  const handleTogglePreviewAudio = () => {
    if (!previewAudioRef.current) return;
    if (isPlayingPreview) {
      previewAudioRef.current.pause();
      setIsPlayingPreview(false);
    } else {
      previewAudioRef.current.play();
      setIsPlayingPreview(true);
    }
  };

  // Execute clone analysis API
  const runCloneAnalysis = async (
    audioBlob: Blob,
    filename: string,
    providedName?: string
  ) => {
    setCloneError(null);
    setCloneSuccess(null);
    setIsCloning(true);

    try {
      const base64Audio = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const result = reader.result as string;
          const base64 = result.includes(",") ? result.split(",")[1] : result;
          resolve(base64);
        };
        reader.onerror = () => reject(new Error("Lỗi đọc dữ liệu âm thanh"));
        reader.readAsDataURL(audioBlob);
      });

      const { res: response, data } = await apiFetchJson<any>("/api/voice/clone-analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          audioBase64: base64Audio,
          mimeType: audioBlob.type || "audio/webm",
          customName:
            providedName?.trim() ||
            customVoiceName.trim() ||
            filename.replace(/\.[^/.]+$/, ""),
        }),
      });

      if (!response.ok) {
        throw new Error(data?.error || "Phân tích đặc trưng giọng đọc thất bại.");
      }

      const baseVoice = GEMINI_TTS_VOICE_NAMES.includes(data.profile?.recommendedBaseVoice)
        ? (data.profile.recommendedBaseVoice as GeminiTtsVoice)
        : "Kore";

      const finalName =
        providedName?.trim() ||
        customVoiceName.trim() ||
        data.profile?.profileName ||
        "Giọng Clone Cá Nhân (0.8x)";

      const newProfile: ClonedVoiceProfile = {
        id: `cloned-${Date.now()}`,
        profileName: finalName,
        subtitle: `Đã nhân bản từ ${filename} · Chuẩn hóa nhịp đọc 0.8x`,
        recommendedBaseVoice: baseVoice as ClonedVoiceProfile["recommendedBaseVoice"],
        genderAndTimbre:
          data.profile?.genderAndTimbre || "Giọng đọc truyền cảm, ấm áp",
        estimatedWpm: data.profile?.estimatedWpm || 112,
        pauseCharacteristic:
          data.profile?.pauseCharacteristic ||
          "Ngắt nhịp tự nhiên sau mỗi mệnh đề",
        pitchRange: data.profile?.pitchRange || "215Hz – 265Hz · Ổn định",
        clarityScore: data.profile?.clarityScore || "99.4% Studio Clear",
        stylePrompt:
          data.profile?.stylePrompt ||
          "Warm, calm, and crystal-clear narrator. Speak at a deliberate, slow 0.8x pace with crisp articulation and gentle pauses.",
        referenceTranscript: data.transcript || "",
        createdAt: new Date().toISOString().split("T")[0],
      };

      onAddClonedProfile(newProfile, data.transcript);
      setCloneSuccess(
        `Đã nhân bản thành công giọng "${newProfile.profileName}"! Giọng đã được chọn làm giọng đọc hiện tại.`
      );
      setCustomVoiceName("");
      setRecordedBlob(null);
      if (recordedAudioUrl) {
        URL.revokeObjectURL(recordedAudioUrl);
        setRecordedAudioUrl(null);
      }

      setTimeout(() => {
        setShowModal(false);
        setCloneSuccess(null);
      }, 1400);
    } catch (err: any) {
      console.error("Clone error:", err);
      setCloneError(formatClientFetchError(err, "Có lỗi khi phân tích và nhân bản giọng."));
    } finally {
      setIsCloning(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  // Submit from microphone recording
  const handleCloneFromMic = () => {
    if (!recordedBlob) return;
    runCloneAnalysis(
      recordedBlob,
      `Bản thu âm trực tiếp (${recordingSeconds}s)`,
      customVoiceName || "Giọng Micro Cá Nhân (0.8x)"
    );
  };

  // Submit from file upload
  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    runCloneAnalysis(file, file.name, customVoiceName);
  };

  // 1-Click clone from Instant Demo Sample
  const handleCloneDemoSample = (demo: (typeof DEMO_CLONE_SAMPLES)[0]) => {
    const newProfile: ClonedVoiceProfile = {
      id: `cloned-demo-${Date.now()}`,
      profileName: demo.title,
      subtitle: `Clone từ mẫu thử nghiệm · ${demo.gender}`,
      recommendedBaseVoice: demo.baseVoice,
      recommendedSpeed: demo.recommendedSpeed,
      genderAndTimbre: demo.gender,
      estimatedWpm: demo.wpm,
      pauseCharacteristic: demo.pause,
      pitchRange: demo.pitch,
      clarityScore: "99.8% Studio Grade",
      stylePrompt: demo.stylePrompt,
      referenceTranscript: demo.transcript,
      createdAt: new Date().toISOString().split("T")[0],
    };

    onAddClonedProfile(newProfile, demo.transcript);
    setCloneSuccess(`Đã nạp thành công giọng mẫu "${demo.title}"!`);
    setTimeout(() => {
      setShowModal(false);
      setCloneSuccess(null);
    }, 1000);
  };

  return (
    <>
      {/* Main Left-Rail Card */}
      <section className="border border-slate-800/90 bg-[#111722] rounded-xl p-4 sm:p-5 flex flex-col gap-3.5">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-800/80 pb-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[11px] text-amber-400 font-medium">Giọng Đang Dùng</span>
              {activeProfile.dialectTier && (
                <span
                  className={`text-[9px] px-1.5 py-0.5 rounded font-bold tracking-wide ${
                    activeProfile.dialectTier === "KANSAI MẠNH"
                      ? "bg-rose-500/20 text-rose-300 border border-rose-500/40"
                      : activeProfile.dialectTier === "KANSAI VỪA"
                      ? "bg-orange-500/20 text-orange-300 border border-orange-500/40"
                      : activeProfile.dialectTier === "KANSAI NHẸ"
                      ? "bg-teal-500/20 text-teal-300 border border-teal-500/40"
                      : "bg-slate-800 text-slate-300 border border-slate-700"
                  }`}
                >
                  {activeProfile.dialectTier}
                </span>
              )}
            </div>
            <h2 className="text-base font-semibold text-slate-100 truncate mt-0.5">
              {activeProfile.profileName}
            </h2>
            <p className="text-[11px] text-slate-400 truncate mt-0.5">
              Giọng nền: <span className="text-amber-300 font-mono">{activeProfile.recommendedBaseVoice}</span>
              {activeProfile.voiceNote ? ` (${activeProfile.voiceNote})` : ""} · {activeProfile.genderAndTimbre}
            </p>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {(activeProfile.sampleText || activeProfile.referenceTranscript) && (
              <button
                type="button"
                onClick={() =>
                  onLoadReferenceTranscript(
                    activeProfile.sampleText || activeProfile.referenceTranscript
                  )
                }
                title="Dán Câu thử của nhân vật này vào ô văn bản"
                className="px-2.5 py-1.5 text-[11px] font-semibold text-emerald-300 bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                Nạp Câu thử
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowModal(true)}
              className="px-3 py-1.5 text-xs font-semibold text-slate-950 bg-amber-500 hover:bg-amber-400 rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Mic className="w-3.5 h-3.5" />
              <span>+ Clone Mới</span>
            </button>
          </div>
        </div>

        {/* Voice Selector List */}
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2 flex-wrap text-xs text-slate-400">
            <div className="flex items-center gap-1 flex-wrap">
              <button
                type="button"
                onClick={() => setProfileFilter("all")}
                className={`px-2 py-0.5 rounded text-[10px] font-semibold cursor-pointer transition-colors ${
                  profileFilter === "all"
                    ? "bg-amber-500/20 text-amber-300 border border-amber-500/40"
                    : "bg-slate-900 text-slate-400 border border-slate-800 hover:text-slate-200"
                }`}
              >
                Tất cả ({profiles.length})
              </button>
              <button
                type="button"
                onClick={() => setProfileFilter("studio")}
                className={`px-2 py-0.5 rounded text-[10px] font-semibold cursor-pointer transition-colors ${
                  profileFilter === "studio"
                    ? "bg-sky-500/20 text-sky-300 border border-sky-500/40"
                    : "bg-slate-900 text-slate-400 border border-slate-800 hover:text-slate-200"
                }`}
              >
                Tin tức & Studio ({profiles.filter((p) => !p.isSerialKaiwa).length})
              </button>
              <button
                type="button"
                onClick={() => setProfileFilter("kaiwa")}
                className={`px-2 py-0.5 rounded text-[10px] font-semibold cursor-pointer transition-colors ${
                  profileFilter === "kaiwa"
                    ? "bg-amber-500/20 text-amber-300 border border-amber-500/40"
                    : "bg-slate-900 text-slate-400 border border-slate-800 hover:text-slate-200"
                }`}
              >
                Serial Kaiwa (21)
              </button>
              <button
                type="button"
                onClick={() => setProfileFilter("kansai")}
                className={`px-2 py-0.5 rounded text-[10px] font-semibold cursor-pointer transition-colors ${
                  profileFilter === "kansai"
                    ? "bg-orange-500/20 text-orange-300 border border-orange-500/40"
                    : "bg-slate-900 text-slate-400 border border-slate-800 hover:text-slate-200"
                }`}
              >
                Kansai (9)
              </button>
            </div>
            <button
              type="button"
              onClick={() => setShowStyleInspector(!showStyleInspector)}
              className="text-[11px] text-slate-400 hover:text-amber-400 flex items-center gap-1 cursor-pointer"
            >
              <Settings className="w-3 h-3" />
              <span>{showStyleInspector ? "Ẩn Giọng nền & Prompt" : "Giọng nền & Prompt"}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 gap-1.5 max-h-[250px] overflow-y-auto pr-1">
            {profiles
              .filter((p) => {
                if (profileFilter === "studio") return !p.isSerialKaiwa;
                if (profileFilter === "kaiwa") return Boolean(p.isSerialKaiwa);
                if (profileFilter === "kansai")
                  return Boolean(p.dialectTier && p.dialectTier !== "CHUẨN");
                return true;
              })
              .map((profile) => {
                const isSelected = profile.id === activeProfile.id;
                const isDeletable =
                  !profile.isDefaultCloned &&
                  !profile.isSerialKaiwa &&
                  profiles.length > 1 &&
                  onDeleteProfile;

                return (
                  <div
                    key={profile.id}
                    onClick={() => onSelectProfile(profile)}
                    className={`w-full rounded-lg border px-2.5 py-2 flex items-center justify-between gap-2 transition-colors cursor-pointer text-xs ${
                      isSelected
                        ? "bg-amber-500/10 border-amber-500/50 text-slate-100 font-medium"
                        : "bg-[#0B0F17]/80 border-slate-800/80 text-slate-400 hover:text-slate-200 hover:border-slate-700"
                    }`}
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <Volume2
                        className={`w-3.5 h-3.5 shrink-0 ${
                          isSelected ? "text-amber-400" : "text-slate-500"
                        }`}
                      />
                      <span className="truncate">{profile.profileName}</span>
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-amber-300/90 font-mono-tabular shrink-0">
                        {profile.recommendedBaseVoice}
                      </span>
                      {profile.dialectTier && profile.dialectTier !== "CHUẨN" && (
                        <span
                          className={`text-[9px] px-1 py-0.5 rounded font-bold shrink-0 ${
                            profile.dialectTier === "KANSAI MẠNH"
                              ? "bg-rose-500/20 text-rose-300"
                              : profile.dialectTier === "KANSAI VỪA"
                              ? "bg-orange-500/20 text-orange-300"
                              : "bg-teal-500/20 text-teal-300"
                          }`}
                        >
                          {profile.dialectTier.replace("KANSAI ", "KS ")}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {isSelected && (
                        <Check className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      )}
                      {isDeletable && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (
                              confirm(
                                `Bạn có chắc muốn xóa giọng clone "${profile.profileName}"?`
                              )
                            ) {
                              onDeleteProfile(profile.id);
                            }
                          }}
                          className="text-slate-500 hover:text-rose-400 p-0.5 cursor-pointer transition-colors"
                          title="Xóa giọng clone này"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
          </div>
        </div>

        {/* Base Voice & Style Prompt Inspector Drawer */}
        {showStyleInspector && (
          <div className="bg-[#0B0F17] border border-slate-800 rounded-lg p-3 text-xs flex flex-col gap-2.5 mt-1">
            {/* Base Voice Dropdown */}
            <div className="flex items-center justify-between gap-2">
              <label className="text-[11px] text-slate-300 font-medium whitespace-nowrap">
                Giọng nền (Gemini TTS):
              </label>
              <select
                value={activeProfile.recommendedBaseVoice}
                onChange={(e) => {
                  const nextVoice = e.target.value as GeminiTtsVoice;
                  if (onUpdateActiveProfile) {
                    onUpdateActiveProfile({ recommendedBaseVoice: nextVoice });
                  }
                }}
                className="flex-1 bg-slate-900 border border-slate-700 text-slate-200 text-xs rounded px-2 py-1 focus:outline-none focus:border-amber-500/70 cursor-pointer"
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

            <div className="flex items-center justify-between text-slate-400">
              <span className="text-[11px]">Prompt phong cách (Style Prompt):</span>
              <span className="text-[10px] font-mono text-emerald-400">{activeProfile.clarityScore}</span>
            </div>
            <textarea
              value={editedStylePrompt}
              onChange={(e) => setEditedStylePrompt(e.target.value)}
              rows={4}
              className="w-full p-2 bg-slate-900 border border-slate-800 rounded text-slate-200 text-xs font-mono leading-relaxed focus:outline-none focus:border-amber-500/60"
            />
            <div className="flex justify-between items-center gap-2">
              {activeProfile.sampleText || activeProfile.referenceTranscript ? (
                <button
                  type="button"
                  onClick={() =>
                    onLoadReferenceTranscript(
                      activeProfile.sampleText || activeProfile.referenceTranscript
                    )
                  }
                  className="text-[11px] text-amber-400 hover:underline cursor-pointer"
                >
                  Nạp Câu thử: "{(activeProfile.sampleText || activeProfile.referenceTranscript).slice(0, 26)}..."
                </button>
              ) : (
                <div />
              )}
              <button
                type="button"
                onClick={() => {
                  if (onUpdateActiveProfile) {
                    onUpdateActiveProfile({ stylePrompt: editedStylePrompt });
                  } else {
                    activeProfile.stylePrompt = editedStylePrompt;
                  }
                  setPromptSavedFeedback(true);
                  setTimeout(() => setPromptSavedFeedback(false), 1500);
                }}
                className="px-2.5 py-1 bg-amber-500 text-slate-950 font-semibold rounded text-[11px] hover:bg-amber-400 cursor-pointer shrink-0"
              >
                {promptSavedFeedback ? "Đã lưu!" : "Lưu Prompt"}
              </button>
            </div>
          </div>
        )}
      </section>

      {/* CLONE VOICE MODAL / DIALOG */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-[#111722] border border-amber-500/40 rounded-2xl w-full max-w-2xl shadow-2xl overflow-hidden flex flex-col my-8">
            {/* Modal Header */}
            <div className="px-6 py-5 border-b border-slate-800 flex items-center justify-between bg-[#0B0F17]">
              <div>
                <div className="text-xs text-amber-400 font-medium tracking-wide flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Xưởng Nhân Bản Giọng Nói Chuyên Nghiệp · 0.8x Slow Studio</span>
                </div>
                <h3 className="text-xl font-display font-semibold text-slate-100 mt-1">
                  Nhân Bản Giọng Đọc Của Bạn (Clone Voice)
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="text-slate-400 hover:text-slate-100 p-2 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Tabs */}
            <div className="px-6 pt-4 border-b border-slate-800/80 flex items-center gap-4 bg-[#111722]">
              <button
                type="button"
                onClick={() => setActiveTab("mic")}
                className={`pb-3 text-xs font-semibold flex items-center gap-2 border-b-2 transition-colors cursor-pointer ${
                  activeTab === "mic"
                    ? "border-amber-400 text-amber-400"
                    : "border-transparent text-slate-400 hover:text-slate-200"
                }`}
              >
                <Mic className="w-4 h-4" />
                <span>Thu âm qua Microphone</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("upload")}
                className={`pb-3 text-xs font-semibold flex items-center gap-2 border-b-2 transition-colors cursor-pointer ${
                  activeTab === "upload"
                    ? "border-amber-400 text-amber-400"
                    : "border-transparent text-slate-400 hover:text-slate-200"
                }`}
              >
                <Upload className="w-4 h-4" />
                <span>Tải lên file âm thanh (.mp3, .wav)</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("demo")}
                className={`pb-3 text-xs font-semibold flex items-center gap-2 border-b-2 transition-colors cursor-pointer ${
                  activeTab === "demo"
                    ? "border-amber-400 text-amber-400"
                    : "border-transparent text-slate-400 hover:text-slate-200"
                }`}
              >
                <Zap className="w-4 h-4" />
                <span>Mẫu Thử Nghiệm 1-Click</span>
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 flex flex-col gap-5">
              {/* Optional Voice Name Input */}
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-medium text-slate-300">
                  Đặt tên cho giọng clone mới (Tùy chọn):
                </label>
                <input
                  type="text"
                  value={customVoiceName}
                  onChange={(e) => setCustomVoiceName(e.target.value)}
                  placeholder="Ví dụ: Giọng đọc của tôi, Phát thanh viên Hà Nội, Giọng nữ Kyoto 0.8x..."
                  className="px-3.5 py-2.5 text-xs bg-[#0B0F17] border border-slate-800 rounded-lg text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-500/70"
                />
              </div>

              {/* TAB 1: LIVE MICROPHONE RECORDING */}
              {activeTab === "mic" && (
                <div className="bg-[#0B0F17] border border-slate-800 rounded-xl p-5 flex flex-col gap-4">
                  <div className="flex flex-col gap-1">
                    <span className="text-xs font-semibold text-slate-200">
                      Đọc thử 1 câu mẫu từ 5 đến 20 giây để AI học âm sắc & nhịp thở của bạn:
                    </span>
                    <div className="grid grid-cols-1 gap-1.5 mt-1.5">
                      {SUGGESTED_READING_PROMPTS.map((p, idx) => (
                        <div
                          key={idx}
                          className="px-3 py-1.5 bg-slate-900 border border-slate-800/80 rounded text-xs font-jp text-amber-300/90 leading-relaxed"
                        >
                          "{p}"
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Recording Control & Audio Visualizer */}
                  <div className="flex flex-col items-center justify-center gap-3 py-4 border-y border-slate-800/80">
                    {/* Live Duration Timer */}
                    <div className="text-2xl font-mono-tabular font-bold text-slate-100">
                      00:{recordingSeconds < 10 ? `0${recordingSeconds}` : recordingSeconds}
                      <span className="text-xs text-slate-500 font-normal ml-2">
                        {isRecording ? "Đang ghi âm..." : recordedBlob ? "Đã thu xong" : "Chưa ghi âm"}
                      </span>
                    </div>

                    {/* Visualizer Level Bar */}
                    {isRecording && (
                      <div className="w-full max-w-xs flex items-center gap-1.5 h-3 bg-slate-900 rounded-full px-1 overflow-hidden">
                        <div
                          className="h-2 bg-gradient-to-r from-emerald-500 via-amber-500 to-rose-500 rounded-full transition-all duration-75"
                          style={{ width: `${Math.max(5, audioLevel)}%` }}
                        />
                      </div>
                    )}

                    {/* Mic Button */}
                    <div className="flex items-center gap-3">
                      {!isRecording ? (
                        <button
                          type="button"
                          onClick={handleStartRecording}
                          disabled={isCloning}
                          className="px-6 py-3 rounded-full text-xs font-semibold bg-rose-500 hover:bg-rose-400 text-white flex items-center gap-2 transition-transform active:scale-95 cursor-pointer shadow-lg shadow-rose-500/20"
                        >
                          <Mic className="w-4 h-4" />
                          <span>{recordedBlob ? "Ghi âm lại từ đầu" : "Bắt đầu thu âm giọng nói"}</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={handleStopRecording}
                          className="px-6 py-3 rounded-full text-xs font-semibold bg-amber-500 hover:bg-amber-400 text-slate-950 flex items-center gap-2 animate-pulse cursor-pointer shadow-lg shadow-amber-500/20"
                        >
                          <MicOff className="w-4 h-4" />
                          <span>Dừng thu âm (Đã đủ mẫu)</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Playback preview of recorded audio */}
                  {recordedAudioUrl && !isRecording && (
                    <div className="flex items-center justify-between bg-slate-900/90 border border-slate-800 rounded-lg p-3">
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={handleTogglePreviewAudio}
                          className="w-8 h-8 rounded-full bg-slate-800 hover:bg-slate-700 text-amber-400 flex items-center justify-center cursor-pointer transition-colors"
                        >
                          {isPlayingPreview ? (
                            <Pause className="w-4 h-4" />
                          ) : (
                            <Play className="w-4 h-4 fill-current ml-0.5" />
                          )}
                        </button>
                        <span className="text-xs text-slate-300">
                          Bản thu âm của bạn ({recordingSeconds}s)
                        </span>
                        <audio
                          ref={previewAudioRef}
                          src={recordedAudioUrl}
                          onEnded={() => setIsPlayingPreview(false)}
                          className="hidden"
                        />
                      </div>

                      <button
                        type="button"
                        onClick={handleCloneFromMic}
                        disabled={isCloning}
                        className="px-4 py-2 text-xs font-semibold bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer"
                      >
                        {isCloning ? (
                          <>
                            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                            <span>Đang phân tích & clone...</span>
                          </>
                        ) : (
                          <>
                            <Sparkles className="w-3.5 h-3.5" />
                            <span>Nhân Bản Giọng Này Ngay</span>
                          </>
                        )}
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* TAB 2: FILE UPLOAD */}
              {activeTab === "upload" && (
                <div className="bg-[#0B0F17] border border-dashed border-slate-700 hover:border-amber-500/70 rounded-xl p-8 flex flex-col items-center justify-center text-center gap-4 transition-colors">
                  <div className="w-12 h-12 rounded-full bg-slate-900 border border-slate-800 flex items-center justify-center text-amber-400">
                    <FileAudio className="w-6 h-6" />
                  </div>
                  <div>
                    <h4 className="text-sm font-semibold text-slate-100">
                      Tải lên file giọng nói mẫu
                    </h4>
                    <p className="text-xs text-slate-400 mt-1 max-w-md">
                      Hỗ trợ định dạng MP3, WAV, M4A, AAC, OGG, WEBM (khuyến nghị từ 10 giây đến 3 phút để phân tích tối ưu nhất).
                    </p>
                  </div>

                  <label className="px-5 py-2.5 text-xs font-semibold bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-lg transition-colors cursor-pointer flex items-center gap-2">
                    {isCloning ? (
                      <>
                        <RefreshCw className="w-4 h-4 animate-spin" />
                        <span>Đang giải mã âm sắc...</span>
                      </>
                    ) : (
                      <>
                        <Upload className="w-4 h-4" />
                        <span>Chọn file từ máy tính</span>
                      </>
                    )}
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="audio/*"
                      onChange={handleFileChange}
                      disabled={isCloning}
                      className="hidden"
                    />
                  </label>
                </div>
              )}

              {/* TAB 3: INSTANT DEMO CLONES */}
              {activeTab === "demo" && (
                <div className="flex flex-col gap-3">
                  <span className="text-xs text-slate-400">
                    Chọn một mẫu giọng đã được tinh chỉnh sẵn để thử nghiệm tính năng clone chỉ trong 1 giây:
                  </span>
                  <div className="grid grid-cols-1 gap-3">
                    {DEMO_CLONE_SAMPLES.map((demo) => (
                      <div
                        key={demo.id}
                        className="bg-[#0B0F17] border border-slate-800 hover:border-slate-700 rounded-xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 transition-colors"
                      >
                        <div className="flex flex-col gap-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-semibold text-slate-100">
                              {demo.title}
                            </span>
                            <span className="text-[10px] px-2 py-0.5 rounded bg-slate-800 text-amber-400 font-mono-tabular">
                              Base: {demo.baseVoice}
                            </span>
                          </div>
                          <span className="text-xs text-slate-400">
                            {demo.gender}
                          </span>
                          <span className="text-[11px] text-slate-500">
                            Nhịp đọc: {demo.pause}
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleCloneDemoSample(demo)}
                          className="px-4 py-2 text-xs font-semibold bg-slate-800 hover:bg-amber-500 hover:text-slate-950 text-slate-200 rounded-lg transition-colors flex items-center gap-1.5 shrink-0 cursor-pointer whitespace-nowrap"
                        >
                          <Zap className="w-3.5 h-3.5" />
                          <span>Nhân bản giọng này</span>
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Status & Error Messages */}
              {cloneError && (
                <div className="p-3 bg-rose-500/10 border border-rose-500/30 rounded-lg text-xs text-rose-300">
                  {cloneError}
                </div>
              )}

              {cloneSuccess && (
                <div className="p-3 bg-emerald-500/10 border border-emerald-500/30 rounded-lg text-xs text-emerald-300 flex items-center gap-2">
                  <Check className="w-4 h-4 text-emerald-400" />
                  <span>{cloneSuccess}</span>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-4 border-t border-slate-800 bg-[#0B0F17] flex items-center justify-between text-xs text-slate-500">
              <span>Hệ thống phân tích giọng độc quyền Gemini 3.5 & 3.8 Flash TTS</span>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
