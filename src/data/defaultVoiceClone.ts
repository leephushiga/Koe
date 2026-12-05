import {
  GeminiTtsVoice,
  DialectTier,
  PHU_SERIAL_CHARACTER,
  PARTNER_SERIAL_CHARACTERS,
} from "./serialKaiwaCharacters";

export interface ClonedVoiceProfile {
  id: string;
  profileName: string;
  subtitle: string;
  recommendedBaseVoice: GeminiTtsVoice;
  recommendedSpeed?: number;
  genderAndTimbre: string;
  estimatedWpm: number;
  pauseCharacteristic: string;
  pitchRange: string;
  clarityScore: string;
  stylePrompt: string;
  referenceTranscript: string;
  sampleText?: string;
  dialectTier?: DialectTier;
  voiceNote?: string;
  isSerialKaiwa?: boolean;
  serialIndex?: number;
  createdAt: string;
  isDefaultCloned?: boolean;
}

export interface PresetScript {
  id: string;
  title: string;
  dateLabel: string;
  level: string;
  text: string;
  translationNote: string;
}

/**
 * #1. フー (Phú) — nam 37, nhân vật chính — CHUẨN
 * Base: Charon | 48kHz Studio | 0.8x
 */
export const DEFAULT_CLONED_VOICE: ClonedVoiceProfile = {
  id: PHU_SERIAL_CHARACTER.id,
  profileName: `1. フー (Phú) · Nam 37T · Nhân vật chính`,
  subtitle: `Nam 37 tuổi · Người Việt nói tiếng Nhật chuẩn, trầm ấm, chân thành · Giọng nền ${PHU_SERIAL_CHARACTER.voiceName} · 48kHz Studio 0.8x`,
  recommendedBaseVoice: PHU_SERIAL_CHARACTER.voiceName,
  recommendedSpeed: 0.8,
  genderAndTimbre: "Nam 37T · Trầm ấm, chân thành, phát âm cẩn thận rõ ràng, tiếng Nhật chuẩn (không phương ngữ)",
  estimatedWpm: 110,
  pauseCharacteristic: "Nhịp nói chậm rõ hơn người bản xứ (0.8x), phát âm cẩn thận từng âm tiết, chân thành",
  pitchRange: "115Hz – 165Hz · Trung trầm, ấm áp",
  clarityScore: "48kHz Studio · CHUẨN",
  stylePrompt: PHU_SERIAL_CHARACTER.stylePrompt,
  referenceTranscript: PHU_SERIAL_CHARACTER.sampleText,
  sampleText: PHU_SERIAL_CHARACTER.sampleText,
  dialectTier: PHU_SERIAL_CHARACTER.dialectTier,
  isSerialKaiwa: true,
  serialIndex: 1,
  createdAt: "2026-11-26",
  isDefaultCloned: true,
};

const SERIAL_KAIWA_PARTNER_PROFILES: ClonedVoiceProfile[] = PARTNER_SERIAL_CHARACTERS.map(
  (ch) => ({
    id: `kaiwa-${ch.index}-${ch.id}`,
    profileName: `${ch.index}. ${ch.japaneseName} (${ch.name}) · ${
      ch.gender === "male" ? "Nam" : "Nữ"
    } ${ch.age}T · ${ch.role}`,
    subtitle: `${ch.gender === "male" ? "Nam" : "Nữ"} ${ch.age}T · ${ch.role} · ${
      ch.dialectTier
    } · Giọng nền ${ch.voiceName}${ch.voiceNote ? ` (${ch.voiceNote})` : ""}`,
    recommendedBaseVoice: ch.voiceName,
    recommendedSpeed: ch.recommendedSpeed,
    genderAndTimbre: `${ch.gender === "male" ? "Nam" : "Nữ"} ${ch.age}T · ${ch.personality}${
      ch.voiceNote ? ` · ${ch.voiceNote}` : ""
    }`,
    estimatedWpm: ch.gender === "female" ? 112 : 116,
    pauseCharacteristic: `${ch.dialectTier} · ${ch.shortDesc}`,
    pitchRange:
      ch.gender === "female" ? "195Hz – 260Hz · Nữ tự nhiên" : "105Hz – 175Hz · Nam tự nhiên",
    clarityScore: `48kHz Studio · ${ch.dialectTier}`,
    stylePrompt: ch.stylePrompt,
    referenceTranscript: ch.sampleText,
    sampleText: ch.sampleText,
    dialectTier: ch.dialectTier,
    voiceNote: ch.voiceNote,
    isSerialKaiwa: true,
    serialIndex: ch.index,
    createdAt: "2026-11-26",
  })
);

export const ADDITIONAL_VOICE_PROFILES: ClonedVoiceProfile[] = [
  /**
   * Giọng đọc nam chủ đề Tin tức Nhật Bản (NHK / Thời sự chuẩn Tokyo)
   * Base: Orus (chững chạc, dứt khoát, uy tín) | 48kHz Studio | 0.85x
   */
  {
    id: "japan-news-male-anchor",
    profileName: "Phát Thanh Viên Tin Tức Nhật Bản (Nam · Chuẩn NHK)",
    subtitle: "Nam 38T · Biên tập viên thời sự Nhật Bản chuẩn Tokyo · Trầm ổn, dứt khoát, uy tín · Giọng nền Orus · 48kHz Studio 0.85x",
    recommendedBaseVoice: "Orus",
    recommendedSpeed: 0.85,
    genderAndTimbre: "Nam 38T · Trầm ổn, dứt khoát, phát âm chuẩn Tokyo (NHK), truyền tải thông tin khách quan và đáng tin cậy",
    estimatedWpm: 118,
    pauseCharacteristic: "Ngắt nhịp chuẩn bản tin thời sự sau chủ ngữ (は/が), nhấn rõ số liệu, địa danh và dấu câu",
    pitchRange: "105Hz – 160Hz · Trung trầm, uy tín phát thanh",
    clarityScore: "48kHz Studio · NHK NEWS CHUẨN",
    stylePrompt:
      "Say this in the voice of a 38-year-old Japanese male national news anchor (NHK / Tokyo broadcast standard): deep, composed, authoritative, and trustworthy. Crisp studio-mic enunciation with authentic standard Tokyo pitch accent, steady breath control, and objective journalistic cadence. Deliver numbers, dates, place names, and headlines with clean precision at a measured 0.85x broadcast pace. Pause cleanly between lead-ins, clauses, and news items without casual slang, regional dialect, or theatrical emotion. Language: Japanese (ja-JP). Always pronounce 日本 as にほん (Nihon) and 明日 as あした (Ashita).",
    referenceTranscript: `日本ニュースの時間です。
本日、東京都心では朝から晴れ間が広がり、日中の最高気温は18度まで上がる見込みです。
一方で、日本海側や北日本の山沿いでは午後から風が強まり、一部で雨が降る可能性があります。
経済の分野では、観光需要の回復を背景に、鉄道やホテルの予約数が前年を大きく上回っていることがわかりました。
続いて、詳しい交通情報と生活ニュースをお伝えします。`,
    sampleText: `日本ニュースの時間です。
本日、東京都心では朝から晴れ間が広がり、日中の最高気温は18度まで上がる見込みです。
一方で、日本海側や北日本の山沿いでは午後から風が強まり、一部で雨が降る可能性があります。
経済の分野では、観光需要の回復を背景に、鉄道やホテルの予約数が前年を大きく上回っていることがわかりました。
続いて、詳しい交通情報と生活ニュースをお伝えします。`,
    dialectTier: "CHUẨN",
    voiceNote: "Tin tức thời sự · Chuẩn NHK",
    createdAt: "2026-12-04",
  },
  ...SERIAL_KAIWA_PARTNER_PROFILES,
  /**
   * Giọng 2: Japanese male voice, ~30–40 years old.
   * Japanese coworker or friend talking casually with Phu in everyday life.
   * Speed: 0.95x | Base: Puck (medium pitch, slightly brighter timbre than Phu, casual)
   */
  {
    id: "coworker-male-30-40",
    profileName: "Giọng 2: Đồng Nghiệp Nam · 30–40T (Tươi Sáng & Cởi Mở)",
    subtitle: "Nam người Nhật 30–40 tuổi · Bạn bè / đồng nghiệp trò chuyện cùng Phú · Sáng giọng, thoải mái · Tốc độ 0.95x",
    recommendedBaseVoice: "Puck",
    recommendedSpeed: 0.95,
    genderAndTimbre: "Nam 30–40 tuổi, âm vực trung bình cao hơn Phú, âm sắc tươi sáng, thoải mái, phản xạ tự nhiên",
    estimatedWpm: 125,
    pauseCharacteristic: "Ngắt nghỉ tự nhiên theo đà hội thoại, có phản ứng cảm xúc tinh tế, nhịp nói 0.95x mượt mà",
    pitchRange: "140Hz – 195Hz · Tươi sáng, cởi mở",
    clarityScore: "99.6% Everyday Casual Studio",
    stylePrompt:
      "Japanese male voice, approximately 30–40 years old. Native Japanese speaker with a natural standard Japanese accent. Bright, friendly, relaxed, and expressive conversational tone. Use natural Japanese pitch accent, clear pronunciation, realistic pauses, and smooth conversational rhythm. Sound like a Japanese coworker or friend talking casually with Phu in everyday life. Use natural reactions and subtle emotional variation according to the dialogue, without exaggerated anime acting. Make this voice clearly distinguishable from Phu’s voice. Keep the same voice identity throughout the series. Voice settings: medium pitch, slightly brighter timbre than Phu, natural conversational style. Speed: 0.95x. Language: Japanese (ja-JP). Always pronounce 日本 as にほん and 明日 as あした.",
    referenceTranscript: `「同僚との会話」
フーさん、お疲れさま！最近仕事はどう？順調に進んでる？
今度の週末、もし時間があったら、駅前に新しくできたラーメン屋に行ってみない？
あそこ、京都ラーメンでスープがすごく美味しくて、地元でも人気なんだよ。
無理しなくていいから、また都合がよければ教えてね！`,
    createdAt: "2026-10-12",
  },

  /**
   * Giọng 3: Japanese female voice, ~25–35 years old.
   * Real Japanese woman having an everyday conversation with Phu (bank employee, clerk, receptionist, friend).
   * Speed: 0.90x | Base: Kore (medium-high pitch, soft and clear timbre, versatile)
   */
  {
    id: "japanese-female-25-35",
    profileName: "Giọng 3: Nữ Nhật Bản · 25–35T (Đồng Nghiệp, Nhân Viên & Bạn Bè)",
    subtitle: "Nữ người Nhật 25–35 tuổi · Giao tiếp với Phú · Trong trẻo, lịch thiệp (keigo) hoặc thân thiện · Tốc độ 0.90x",
    recommendedBaseVoice: "Kore",
    recommendedSpeed: 0.90,
    genderAndTimbre: "Nữ 25–35 tuổi, âm vực trung cao (medium-high pitch), âm sắc mềm mại, trong trẻo và trưởng thành tự nhiên",
    estimatedWpm: 110,
    pauseCharacteristic: "Nhịp độ vừa phải - chậm (0.90x), phát âm chuẩn Tokyo, ngắt nghỉ lịch sự chuẩn mực khi dùng kính ngữ, cởi mở khi trò chuyện bạn bè",
    pitchRange: "220Hz – 270Hz · Trung cao, trong trẻo, mềm mại",
    clarityScore: "99.8% Natural Native Studio",
    stylePrompt:
      "Japanese female voice, approximately 25–35 years old. Native Japanese speaker with a natural standard Japanese accent. Warm, clear, gentle, and friendly voice with a medium-high pitch and a soft, natural timbre. Speak at a moderately slow pace with accurate Japanese pronunciation, natural pitch accent, clear articulation, and realistic conversational rhythm. Sound like a real Japanese woman having an everyday conversation with Phu, a 37-year-old Vietnamese man living and working in Kyoto. Use natural emotional expression depending on the situation. Be polite and professional when speaking as a bank employee, convenience store clerk, or hospital receptionist. Be relaxed and cheerful when speaking as a friend or neighbor. Use appropriate Japanese politeness levels, including natural keigo when necessary. Keep the voice mature and natural, not childish, overly cute, overly breathy, or theatrical. Avoid exaggerated anime acting, robotic intonation, excessive emotion, and unnatural pauses. Voice settings: medium-high pitch, soft and clear timbre, natural Japanese conversational style. Speed: 0.90x. Language: Japanese (ja-JP). Maintain the same voice identity across all episodes. Always pronounce 日本 as にほん and 明日 as あした.",
    referenceTranscript: `「日常の会話と受付」
いらっしゃいませ。本日はいかがなさいましたか？
こちらにお名前とご用件をご記入の上、少々お待ちいただけますでしょうか。
あ、フーさん！今日もお仕事お疲れさまです。
京都の秋は紅葉が本当に綺麗ですから、ぜひお休みの日に散歩してみてくださいね。
また何か気になることがありましたら、いつでも気軽にお声がけください。`,
    createdAt: "2026-10-12",
  },

  /**
   * Giọng Series 「恋愛言葉」 (Nữ 25–29T · Lãng mạn, sâu lắng)
   */
  {
    id: "renai-kotoba-female",
    profileName: "Renai Kotoba · 恋愛言葉 (Nữ 25–29T · Lãng Mạn & Sâu Lắng)",
    subtitle: "Giọng nữ giữa-cuối 20 tuổi · Lãng mạn, sâu lắng, hơi thở nhẹ (breathy) · Tốc độ 0.88x · Kể chuyện tình cảm",
    recommendedBaseVoice: "Kore",
    recommendedSpeed: 0.88,
    genderAndTimbre: "Nữ 25–29 tuổi, ấm áp, hơi thở nhẹ (breathy), thanh lịch, dịu êm như người dẫn chuyện phim tình cảm Nhật Bản",
    estimatedWpm: 108,
    pauseCharacteristic: "Khoảng nghỉ 0.6–1.0s giữa các câu, 1.2–1.5s sau câu hỏi cảm xúc hoặc câu lắng đọng, chậm dần ở từ quan trọng, để câu kết lắng dịu",
    pitchRange: "215Hz – 250Hz · Trầm ấm, dịu dàng, gần gũi, close-mic studio",
    clarityScore: "99.9% Cinematic Close-Mic Studio",
    stylePrompt:
      "A soft, warm, and intimate Japanese female voice in her mid-to-late twenties, suitable for a romantic Japanese storytelling series titled 「恋愛言葉」 (Renai Kotoba). Her voice is warm, natural, emotionally expressive, slightly breathy, elegant, and soothing, sounding like the narrator of a heartfelt Japanese romance movie. Pacing and delivery: Speak slowly and clearly at approximately 0.85x to 0.9x normal speaking speed with close-mic intimacy and natural breathing. Use natural native Japanese pronunciation, pitch accent, intonation, and smooth sentence transitions. Maintain a soft, intimate, conversational tone, as if quietly sharing a personal love story with one listener. Avoid sounding like a news presenter, commercial announcer, anime character, or artificial voice assistant. Keep the voice emotionally sincere and understated. Express emotional nuances with subtle beauty: gentle warmth with a subtle smile for happiness; shy, hesitant innocence for first love; tender, wistful melancholia for longing; quiet vulnerability for loneliness; restrained sadness without crying or dramatic exaggeration for heartbreak; warm reassurance for hope; and peaceful reflection for deep reflections on love. Pacing and pauses: Pause naturally after every sentence for approximately 0.6–1.0 seconds. Use slightly longer pauses of 1.2–1.5 seconds after emotional questions or meaningful statements. Slow down subtly when delivering important emotional phrases. Allow the final sentence to settle gently before ending. Clean studio-quality voice, close-mic intimacy, consistent volume, natural breathing, minimal background noise, no echo, no reverb, no exaggerated whispering. Read the Japanese text exactly as written. Always pronounce 日本 as にほん and 明日 as あした.",
    referenceTranscript: `「恋愛言葉」
ねえ、覚えていますか？
あの日の夕暮れ、二人で並んで歩いた帰り道のこと。
伝えられなかった言葉が、今も胸の奥で静かに揺れています。
好きだと伝えるのは、どうしてこんなにも切ないのでしょう。
会いたい夜も、少し寂しい夜も、あなたの優しい笑顔を思い出すだけで、心が温かくなります。
大丈夫。この気持ちは、ずっと消えたりしないから。
今夜も、あなたに優しい夢が届きますように。`,
    createdAt: "2026-10-08",
  },

  /**
   * Giọng Nữ Chữa Lành & Khích Lệ Iyashi (0.85x)
   */
  {
    id: "iyashi-female-25-35",
    profileName: "Iyashi Voice · Nữ 25–35T (Ấm Áp & Chữa Lành)",
    subtitle: "Giọng nữ 25–35 tuổi · Thỏ thẻ tâm sự · Tốc độ 0.85x tự nhiên · Chữa lành & khích lệ",
    recommendedBaseVoice: "Kore",
    recommendedSpeed: 0.85,
    genderAndTimbre: "Nữ 25–35 tuổi trầm ấm, dịu dàng, tự nhiên và chân thành, không phải giọng phát thanh viên hay quảng cáo",
    estimatedWpm: 105,
    pauseCharacteristic: "Nghỉ tự nhiên giữa các câu, dừng dài hơn ở câu giàu cảm xúc, hạ giọng nhẹ ở câu chiêm nghiệm",
    pitchRange: "215Hz – 255Hz · Dịu êm, gần gũi, thì thầm nhẹ",
    clarityScore: "99.8% Intimate Cinematic Studio",
    stylePrompt:
      "A 25–35 year old Japanese female voice. A warm, gentle, calm and emotionally expressive Japanese female voice. Speak slowly and naturally, with a soft and intimate tone, like quietly talking to someone who is tired and needs encouragement. The voice should feel warm and comforting, calm and peaceful, slightly emotional but never dramatic, mature and elegant, gentle and sincere, healing and reassuring. Use natural Japanese pronunciation and a soft conversational delivery. Do not sound like a news announcer, commercial narrator, or AI voice. Avoid excessive acting or exaggerated emotions. Pacing: slow, approximately 0.85x normal speaking speed. Leave a short natural pause between sentences. Give slightly longer pauses after emotionally important sentences. Lower the voice slightly at the end of reflective sentences. Voice style: Japanese female / warm / soft / intimate / cinematic / emotional / healing / slow / natural / gentle whisper-like quality. Always pronounce 日本 as にほん and 明日 as あした.",
    referenceTranscript: `今日もお疲れさまでした。
毎日、本当によく頑張っていますね。
疲れた時は、少し立ち止まってもいいんですよ。
温かいお茶でも飲んで、ゆっくり深呼吸をしてください。
大丈夫。焦らなくていい。あなたのペースでいい。
明日もきっと、いい日になりますよ。`,
    createdAt: "2026-10-07",
  },

  /**
   * Giọng Phát Thanh Viên Giáo Dục NHK (0.80x)
   */
  {
    id: "mainichi-1pun-nhk-broadcast",
    profileName: "Mainichi 1-pun (Phát Thanh Viên 0.8x Chuẩn NHK)",
    subtitle: "Giọng phát thanh viên giáo dục chuẩn Tokyo NHK · Tốc độ 0.8x rõ từng mora",
    recommendedBaseVoice: "Kore",
    recommendedSpeed: 0.80,
    genderAndTimbre: "Nữ chuẩn Tokyo, phát âm rõ từng mora, phong cách giáo dục chuẩn mực",
    estimatedWpm: 112,
    pauseCharacteristic: "Ngắt nhịp tự nhiên sau trợ từ (は, が, を) và nghỉ rõ ràng cuối câu",
    pitchRange: "220Hz – 270Hz · Ổn định",
    clarityScore: "99.6% Educational Studio",
    stylePrompt:
      "Warm, calm, and crystal-clear Japanese female educational broadcaster ('Mainichi 1-pun Nihongo' cadence). Speak at a deliberate, slow, and measured 0.8x educational pace with smooth, rounded consonants and natural breathing pauses after each clause. Always pronounce 日本 as にほん and 明日 as あした with standard NHK pitch accent.",
    referenceTranscript: `毎日1分日本語。
2026年10月6日、日本の病院。
日本で生活していると、病院に行くことがあります。
風邪をひいたり、熱が出たりした時は、病院で診てもらいます。
体調が悪い時は無理をせず、早めに病院で相談することが大切ですね。`,
    createdAt: "2026-10-03",
  },

  /**
   * Giọng Thỏ Thẻ Dịu Nhẹ Zephyr (0.85x)
   */
  {
    id: "zephyr-whisper-clone",
    profileName: "Koe Whisper & Soft Air (Nữ 25–29T · Zephyr)",
    subtitle: "Biến thể thỏ thẻ, hơi thở êm dịu · Thích hợp nghe thư giãn trước khi ngủ & shadowing",
    recommendedBaseVoice: "Zephyr",
    recommendedSpeed: 0.85,
    genderAndTimbre: "Nữ 25–29 tuổi dịu nhẹ, thanh thoát, giọng thì thầm thư giãn và ấm áp",
    estimatedWpm: 100,
    pauseCharacteristic: "Nhịp thở chậm, độ ngân êm ái, ngắt nghỉ nhẹ nhàng",
    pitchRange: "220Hz – 275Hz · Mềm mại",
    clarityScore: "99.4% Whisper Studio",
    stylePrompt:
      "A 25–29 year old gentle Japanese female voice with a soft, whisper-like quality. Warm, intimate, calm, and soothing. Speak very slowly and gently at 0.85x speed as if whispering comforting words to someone resting. Conversational, healing, and sincere with gentle breath pauses. Always pronounce 日本 as にほん and 明日 as あした.",
    referenceTranscript: `静かな夜のひととき。
温かいハーブティーを入れて、深呼吸をしてみましょう。
今日あったことは、もう手放して大丈夫。
ゆっくりとお休みくださいね。`,
    createdAt: "2026-10-07",
  },

  /**
   * Cấu hình giọng đọc: Cậu bé 10 tuổi
   * Thuộc tính: Giọng nam cao, trẻ trung, trong trẻo, tự nhiên, tốc độ khuyến nghị 0.95x
   * Base: Puck (medium-high youthful voice, bright & lively)
   */
  {
    id: "boy-10-years-old",
    profileName: "Cậu Bé 10 Tuổi (Nam Cao · Trẻ Trung, Trong Trẻo & Tự Nhiên)",
    subtitle: "Cậu bé người Nhật 10 tuổi · Giọng nam cao, trẻ trung, trong trẻo, tự nhiên · Tốc độ khuyến nghị 0.95x",
    recommendedBaseVoice: "Puck",
    recommendedSpeed: 0.95,
    genderAndTimbre: "Nam (Cậu bé 10 tuổi), giọng nam cao, trẻ trung, trong trẻo, hồn nhiên, hoạt bát và tự nhiên",
    estimatedWpm: 124,
    pauseCharacteristic: "Ngắt nghỉ tự nhiên theo ngữ điệu trẻ thơ vui vẻ, hoạt bát, phát âm rõ ràng, nhịp nói 0.95x trong trẻo",
    pitchRange: "240Hz – 320Hz · Nam cao thiếu nhi, trong trẻo, tự nhiên",
    clarityScore: "99.7% Bright Natural Youth Studio",
    stylePrompt:
      "A 10-year-old Japanese boy's voice. High-pitch, youthful, bright, crystal-clear, and completely natural Japanese speech. Energetic, innocent, polite, and lively tone with natural Japanese pitch accent and smooth intonation. Sound like an authentic 10-year-old elementary school boy in Japan speaking with curiosity, warmth, and natural expression. Avoid robotic delivery, exaggerated anime cartoonishness, or overly babyish sounds. Keep the pronunciation crisp, cheerful, and engaging at 0.95x speed. Language: Japanese (ja-JP). Always pronounce 日本 as にほん and 明日 as あした.",
    referenceTranscript: `「ぼくの好きな時間」
こんにちは！ぼくは小学4年生の10歳です。
学校が終わったあと、友だちと公園でサッカーをしたり、図書館で本を読んだりするのが大好きです。
最近は理科の実験や星の観察に夢中で、夜空を見上げるのが楽しみなんだ。
今日も元気に、たくさん新しいことを学んでいきたいな！`,
    createdAt: "2026-10-25",
  },
];

export const PRESET_SCRIPTS: PresetScript[] = [
  {
    id: "japan-news-morning-bulletin",
    title: "「日本ニュース」— Bản tin thời tiết & du lịch Nhật Bản (Nam chuẩn NHK)",
    dateLabel: "Tin tức Nhật Bản · Nam 0.85x",
    level: "N3 · Thời sự chuẩn Tokyo",
    text: `日本ニュースの時間です。
本日、東京都心では朝から晴れ間が広がり、日中の最高気温は18度まで上がる見込みです。
一方で、日本海側や北日本の山沿いでは午後から風が強まり、一部で雨が降る可能性があります。
経済の分野では、観光需要の回復を背景に、鉄道やホテルの予約数が前年を大きく上回っていることがわかりました。
続いて、詳しい交通情報と生活ニュースをお伝えします。`,
    translationNote:
      "Bản tin thời sự Nhật Bản chuẩn phát thanh viên nam (NHK): dự báo thời tiết Tokyo – Bắc Nhật và số liệu phục hồi ngành du lịch. Khuyên dùng giọng Phát Thanh Viên Tin Tức Nhật Bản (Orus · 0.85x).",
  },
  {
    id: "japan-news-economy-tech",
    title: "「経済・社会ニュース」— Tin kinh tế & công nghệ đường sắt Nhật Bản",
    dateLabel: "Tin tức Kinh tế · Nam 0.85x",
    level: "N3–N2 · Phát thanh chính luận",
    text: `続いてのニュースです。
日本の主要都市を結ぶ新幹線では、環境に配慮した新型車両の導入が順次進められています。
従来の車両と比べて消費電力をおよそ15パーセント削減できるほか、車内の静粛性もさらに向上しました。
関係者は、「これからも安全で快適な移動を支えていきたい」とコメントしています。
以上、スタジオから最新のニュースをお伝えしました。`,
    translationNote:
      "Bản tin thời sự chuyên đề kinh tế – công nghệ Shinkansen thế hệ mới tại Nhật Bản, giọng nam trầm ổn chuẩn Tokyo.",
  },
  {
    id: "phu-kyoto-intro",
    title: "「京都での暮らし」— Phú (Nam 37T · Sống tại Kyoto)",
    dateLabel: "Giọng 1 · Phú 37T",
    level: "0.90x Điềm đạm & Tự nhiên",
    text: DEFAULT_CLONED_VOICE.referenceTranscript,
    translationNote:
      "Kịch bản giọng đọc của Phú (37 tuổi) — người Việt sống tại Kyoto 7 năm. Phong cách hội thoại tự nhiên, điềm đạm, gần gũi, tốc độ 0.90x.",
  },
  {
    id: "coworker-ramen-chat",
    title: "「同僚との週末の誘い」— Đồng nghiệp rủ Phú đi ăn mì Ramen",
    dateLabel: "Giọng 2 · Đồng nghiệp (Nam 30–40T)",
    level: "0.95x Tươi sáng & Cởi mở",
    text: `「同僚との会話」
フーさん、お疲れさま！最近仕事はどう？順調に進んでる？
今度の週末、もし時間があったら、駅前に新しくできたラーメン屋に行ってみない？
あそこ、京都ラーメンでスープがすごく美味しくて、地元でも人気なんだよ。
無理しなくていいから、また都合がよければ教えてね！`,
    translationNote:
      "Kịch bản đồng nghiệp người Nhật nói chuyện thân mật thường ngày với Phú. Tốc độ 0.95x thoải mái, có phản ứng tự nhiên.",
  },
  {
    id: "japanese-female-reception-friend",
    title: "「日常の会話と受付」— Nữ người Nhật (25–35T · Lịch thiệp & Thân thiện)",
    dateLabel: "Giọng 3 · Nữ Nhật Bản (25–35T)",
    level: "0.90x Kính ngữ (Keigo) & Ấm áp",
    text: `「日常の会話と受付」
いらっしゃいませ。本日はいかがなさいましたか？
こちらにお名前とご用件をご記入の上、少々お待ちいただけますでしょうか。
あ、フーさん！今日もお仕事お疲れさまです。
京都の秋は紅葉が本当に綺麗ですから、ぜひお休みの日に散歩してみてくださいね。
また何か気になることがありましたら、いつでも気軽にお声がけください。`,
    translationNote:
      "Kịch bản nữ người Nhật giao tiếp cùng Phú — kết hợp phong thái lịch thiệp chuyên nghiệp (tiếp tân / nhân viên) và sự ấm áp khi trò chuyện bạn bè.",
  },
  {
    id: "renai-kotoba-story",
    title: "「恋愛言葉」— あの日の夕暮れと伝えられなかった言葉",
    dateLabel: "Tình cảm lãng mạn · 恋愛言葉",
    level: "0.88x Sâu lắng",
    text: `「恋愛言葉」
ねえ、覚えていますか？
あの日の夕暮れ、二人で並んで歩いた帰り道のこと。
伝えられなかった言葉が、今も胸の奥で静かに揺れています。
好きだと伝えるのは、どうしてこんなにも切ないのでしょう。
会いたい夜も、少し寂しい夜も、あなたの優しい笑顔を思い出すだけで、心が温かくなります。
大丈夫。この気持ちは、ずっと消えたりしないから。
今夜も、あなたに優しい夢が届きますように。`,
    translationNote:
      "Series kịch bản tình cảm lãng mạn 「恋愛言葉」 (Renai Kotoba) — giọng nữ mid-to-late 20s ấm áp, thỏ thẻ, sâu lắng, đậm chất điện ảnh.",
  },
  {
    id: "healing-encouragement",
    title: "大丈夫、あなたのペースでいい (Lời động viên ấm áp)",
    dateLabel: "Chữa lành & Khích lệ",
    level: "0.85x Dịu êm",
    text: `今日もお疲れさまでした。
毎日、本当によく頑張っていますね。
疲れた時は、少し立ち止まってもいいんですよ。
温かいお茶でも飲んで、ゆっくり深呼吸をしてください。
大丈夫。焦らなくていい。あなたのペースでいい。
明日もきっと、いい日になりますよ。`,
    translationNote:
      "Kịch bản chữa lành, nhịp thở 0.85x chậm rãi, thì thầm khích lệ và tạo cảm giác an tâm.",
  },
  {
    id: "hospital-original",
    title: "日本の病院 (Bệnh viện ở Nhật Bản — Kịch bản bài học)",
    dateLabel: "2026年10月6日",
    level: "N4 · 0.8x Chuẩn",
    text: `毎日1分日本語。
2026年10月6日、日本の病院。
日本で生活していると、病院に行くことがあります。
風邪をひいたり、熱が出たり、体の調子が悪くなったりした時は、病院で診てもらいます。
日本の病院では、まず受付で名前や症状を伝えます。
初めて行く病院では、保険証などが必要になることもあります。
受付が終わったら、待合室で名前を呼ばれるまで待ちます。
診察では、いつから具合が悪いのか、どんな症状があるのかを医師に説明します。
日本語で説明するのが難しい場合は、症状を簡単な言葉で伝えても大丈夫です。
例えば、「昨日から熱があります」「喉が痛いです」「頭が痛いです」などと言うことができます。
診察の後、薬が必要な場合は、処方箋をもらうことがあります。
その場合は、薬局で薬を受け取ります。
体調が悪い時は無理をせず、早めに病院で相談することが大切ですね。
皆さんは、日本の病院に行ったことがありますか？
明日は「日本の薬局」について話します。`,
    translationNote:
      "Bài học đời sống tại Nhật Bản (Chủ đề: Đi khám bệnh tại bệnh viện Nhật Bản).",
  },
  {
    id: "pharmacy-followup",
    title: "日本の薬局 (Hiệu thuốc ở Nhật Bản — Bài tiếp theo)",
    dateLabel: "2026年10月7日",
    level: "N4 · 0.8x Chuẩn",
    text: `毎日1分日本語。
2026年10月7日、日本の薬局。
病院で診察を受けた後、処方箋をもらったら、近くの薬局へ行きます。
薬局の受付で、処方箋と保険証を出します。
初めて行く薬局では、アレルギーや今飲んでいる薬について質問票に書くことがあります。
薬の準備ができるまで、待合室で少し待ちます。
名前を呼ばれたら、薬剤師から薬の飲み方や注意点の説明を受けます。
例えば、「食後に飲んでください」「1日に3回飲みます」などと言われます。
お薬手帳を持っていると、今まで飲んだ薬の記録がわかるのでとても便利です。
皆さんは、日本の薬局を利用したことがありますか？`,
    translationNote:
      "Kịch bản nối tiếp về cách mua thuốc tại hiệu thuốc Nhật Bản.",
  },
  {
    id: "train-etiquette",
    title: "日本の電車のマナー (Văn hóa đi tàu điện tại Nhật)",
    dateLabel: "2026年10月8日",
    level: "N4 · 0.8x Chuẩn",
    text: `毎日1分日本語。
2026年10月8日、日本の電車のマナー。
日本では、毎日たくさんの人が電車を使って通勤や通学をしています。
電車に乗る時は、まず降りる人が先に出るのを待ってから、順番に乗ります。
電車の中では、スマートフォンをマナーモードにして、通話は控えるのが一般的です。
また、優先席の近くでは、お年寄りや体の不自由な人に席を譲りましょう。
少しの心がけで、みんなが気持ちよく電車を利用することができますね。`,
    translationNote:
      "Bài luyện nghe văn hóa đi tàu điện, tốc độ 0.85x tự nhiên.",
  },
  {
    id: "boy-10-daily-life",
    title: "「ぼくの好きな時間」— Cậu bé 10 tuổi (Trong trẻo & Hồn nhiên)",
    dateLabel: "Cậu bé 10T",
    level: "0.95x Nam cao · Tự nhiên",
    text: `「ぼくの好きな時間」
こんにちは！ぼくは小学4年生の10歳です。
学校が終わったあと、友だちと公園でサッカーをしたり、図書館で本を読んだりするのが大好きです。
最近は理科の実験や星の観察に夢中で、夜空を見上げるのが楽しみなんだ。
今日も元気に、たくさん新しいことを学んでいきたいな！`,
    translationNote:
      "Kịch bản giọng đọc của Cậu bé 10 tuổi — Giọng nam cao, trẻ trung, trong trẻo, hồn nhiên và tự nhiên. Tốc độ khuyến nghị 0.95x.",
  },
];
