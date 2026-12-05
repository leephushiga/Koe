export type GeminiTtsVoice =
  | "Charon"
  | "Algieba"
  | "Callirrhoe"
  | "Aoede"
  | "Umbriel"
  | "Leda"
  | "Kore"
  | "Orus"
  | "Fenrir"
  | "Iapetus"
  | "Erinome"
  | "Gacrux"
  | "Autonoe"
  | "Puck"
  | "Despina"
  | "Algenib"
  | "Enceladus"
  | "Zephyr";

export type DialectTier = "CHUẨN" | "KANSAI NHẸ" | "KANSAI VỪA" | "KANSAI MẠNH";

export interface GeminiTtsVoiceOption {
  value: GeminiTtsVoice;
  gender: "male" | "female";
  label: string;
}

export const GEMINI_TTS_VOICE_OPTIONS: GeminiTtsVoiceOption[] = [
  // Male voices
  { value: "Charon", gender: "male", label: "Charon · Nam trầm ấm, chân thành (Phú)" },
  { value: "Algieba", gender: "male", label: "Algieba · Nam trầm điềm tĩnh, đáng tin (Tanaka / Watanabe)" },
  { value: "Umbriel", gender: "male", label: "Umbriel · Nam trung thoải mái, vui vẻ (Kenji)" },
  { value: "Orus", gender: "male", label: "Orus · Nam chững chạc, dứt khoát (Yamada / Kimura)" },
  { value: "Fenrir", gender: "male", label: "Fenrir · Nam rất trầm, hào sảng (Takahashi)" },
  { value: "Iapetus", gender: "male", label: "Iapetus · Nam rõ ràng, ấm áp, an tâm (Kobayashi / Nakamura)" },
  { value: "Gacrux", gender: "male", label: "Gacrux · Nam trầm rộng lượng, sôi nổi (Inoue)" },
  { value: "Puck", gender: "male", label: "Puck · Nam tươi sáng, hoạt bát (Shimizu / Cậu bé 10T)" },
  { value: "Algenib", gender: "male", label: "Algenib · Nam lớn tuổi trầm khàn, ấm áp (Okada)" },
  { value: "Enceladus", gender: "male", label: "Enceladus · Nam trẻ trung, chân thành (Fujita)" },
  // Female voices
  { value: "Kore", gender: "female", label: "Kore · Nữ trong trẻo, lịch sự chuẩn dịch vụ (Suzuki)" },
  { value: "Callirrhoe", gender: "female", label: "Callirrhoe · Nữ trầm dịu, thanh lịch công sở (Tanaka nữ)" },
  { value: "Aoede", gender: "female", label: "Aoede · Nữ tươi sáng, rạng rỡ, chuyên nghiệp (Satou)" },
  { value: "Leda", gender: "female", label: "Leda · Nữ trẻ trung, nhẹ nhàng / hoạt bát (Yuki / Mori)" },
  { value: "Erinome", gender: "female", label: "Erinome · Nữ chuẩn mực, dịu dàng sư phạm (Ogawa)" },
  { value: "Autonoe", gender: "female", label: "Autonoe · Nữ sáng ấm, ân cần chăm sóc (Hayashi)" },
  { value: "Despina", gender: "female", label: "Despina · Nữ trầm mượt, chuyên nghiệp (Yamaguchi)" },
  { value: "Zephyr", gender: "female", label: "Zephyr · Nữ dịu êm, hơi thở nhẹ (Whisper)" },
];

export const GEMINI_TTS_VOICE_NAMES: GeminiTtsVoice[] = GEMINI_TTS_VOICE_OPTIONS.map(
  (v) => v.value
);

export interface SerialKaiwaCharacter {
  index: number;
  id: string;
  name: string;
  japaneseName: string;
  furigana: string;
  gender: "male" | "female";
  age: number;
  role: string;
  personality: string;
  speechStyle: "casual" | "polite" | "keigo";
  dialectTier: DialectTier;
  icon: string;
  badge: string;
  shortDesc: string;
  voiceName: GeminiTtsVoice;
  voiceNote?: string;
  recommendedSpeed: number;
  dialogueSpeed: number;
  stylePrompt: string;
  sampleText: string;
  isMainCharacter?: boolean;
}

/**
 * SERIAL KAIWA 21 NHÂN VẬT — Vùng Kansai (Osaka)
 * Kansai Mạnh: Okada, Inoue, Takahashi
 * Kansai Vừa: Kenji, Mori
 * Kansai Nhẹ: Yamada, Hayashi, Fujita, Kimura
 * Chuẩn: Phú + các nhân vật còn lại
 */
export const SERIAL_KAIWA_21_CHARACTERS: SerialKaiwaCharacter[] = [
  {
    index: 1,
    id: "phu-kyoto-male-37",
    name: "Phú",
    japaneseName: "フー",
    furigana: "ふー",
    gender: "male",
    age: 37,
    role: "Nhân vật chính (Người Việt sống tại Nhật)",
    personality: "Chân thành, ấm áp, cẩn thận, chăm chỉ",
    speechStyle: "polite",
    dialectTier: "CHUẨN",
    icon: "🎙️",
    badge: "Nhân vật chính",
    shortDesc: "Nam 37T người Việt nói tiếng Nhật chuẩn, chậm rõ, chân thành",
    voiceName: "Charon",
    recommendedSpeed: 0.8,
    dialogueSpeed: 0.9,
    stylePrompt:
      "Say this in the voice of a 37-year-old Vietnamese man speaking Japanese as a second language: warm, low-pitched and sincere. His pronunciation is careful and clear, slightly slower than a native speaker, with a gentle, earnest tone. Standard Japanese only, no dialect.",
    sampleText: "こんにちは。私はフーです。よろしくお願いします。",
    isMainCharacter: true,
  },
  {
    index: 2,
    id: "coworker_male",
    name: "Tanaka (nam)",
    japaneseName: "田中",
    furigana: "たなか",
    gender: "male",
    age: 32,
    role: "Đồng nghiệp nam",
    personality: "Điềm tĩnh, lịch sự, đáng tin cậy",
    speechStyle: "polite",
    dialectTier: "CHUẨN",
    icon: "👔",
    badge: "Đồng nghiệp",
    shortDesc: "Đồng nghiệp nam 32T, trầm ấm, lịch sự, nhịp nói đều đặn chuẩn Tokyo",
    voiceName: "Algieba",
    recommendedSpeed: 0.8,
    dialogueSpeed: 0.95,
    stylePrompt:
      "Say this in the voice of a 32-year-old Japanese office worker: calm, low-pitched, polite and dependable. Natural Tokyo-standard Japanese, relaxed business tone, speaks at an even, unhurried pace.",
    sampleText: "こんにちは。私は田中です。よろしくお願いします。",
  },
  {
    index: 3,
    id: "coworker_female_tanaka",
    name: "Tanaka (nữ)",
    japaneseName: "田中",
    furigana: "たなか",
    gender: "female",
    age: 28,
    role: "Đồng nghiệp nữ",
    personality: "Dịu dàng, thân thiện, điềm đạm, chuyên nghiệp",
    speechStyle: "polite",
    dialectTier: "CHUẨN",
    icon: "👩‍💼",
    badge: "Đồng nghiệp",
    shortDesc: "Đồng nghiệp nữ 28T, giọng trầm dịu, lịch thiệp, phát âm rõ nét",
    voiceName: "Callirrhoe",
    recommendedSpeed: 0.8,
    dialogueSpeed: 0.9,
    stylePrompt:
      "Say this in the voice of a 28-year-old Japanese office woman: soft, low-pitched for a woman, friendly and composed. Standard Japanese, gentle professional tone, clear articulation.",
    sampleText: "こんにちは。私は田中です。よろしくお願いします。",
  },
  {
    index: 4,
    id: "coworker_female",
    name: "Satou",
    japaneseName: "佐藤",
    furigana: "さとう",
    gender: "female",
    age: 28,
    role: "Đồng nghiệp nữ",
    personality: "Tươi sáng, vui vẻ, năng lượng tích cực, chuyên nghiệp",
    speechStyle: "polite",
    dialectTier: "CHUẨN",
    icon: "🌸",
    badge: "Đồng nghiệp",
    shortDesc: "Đồng nghiệp nữ 28T, tươi tắn rạng rỡ, giọng nói giàu năng lượng",
    voiceName: "Aoede",
    recommendedSpeed: 0.8,
    dialogueSpeed: 0.9,
    stylePrompt:
      "Say this in the voice of a 28-year-old Japanese woman: bright and breezy, moderate pitch, cheerful but professional. Standard Japanese, lively energy, smiles in her voice.",
    sampleText: "こんにちは。私は佐藤です。よろしくお願いします。",
  },
  {
    index: 5,
    id: "friend_male",
    name: "Kenji",
    japaneseName: "健二",
    furigana: "けんじ",
    gender: "male",
    age: 30,
    role: "Bạn thân của Phú",
    personality: "Thoải mái, vui tính, ấm áp, hay đùa như bạn thân",
    speechStyle: "casual",
    dialectTier: "KANSAI VỪA",
    icon: "🤝",
    badge: "Bạn bè",
    shortDesc: "Bạn thân người Osaka 30T · Kansai vừa (やで, な), thân mật dễ nghe",
    voiceName: "Umbriel",
    recommendedSpeed: 0.8,
    dialogueSpeed: 0.95,
    stylePrompt:
      "Say this in the voice of a 30-year-old man from Osaka: easy-going, moderate pitch, warm and joking like a close friend. Natural Kansai dialect in casual speech — endings like やで and な, relaxed Osaka intonation, but still easy to understand.",
    sampleText: "こんにちは。俺は健二やで。よろしくな。",
  },
  {
    index: 6,
    id: "friend_female",
    name: "Yuki",
    japaneseName: "由紀",
    furigana: "ゆき",
    gender: "female",
    age: 27,
    role: "Bạn bè nữ",
    personality: "Trẻ trung, tốt bụng, hơi ngại ngùng dịu dàng",
    speechStyle: "casual",
    dialectTier: "CHUẨN",
    icon: "🌼",
    badge: "Bạn bè",
    shortDesc: "Bạn nữ 27T, tiếng Nhật chuẩn, mềm mại, trong trẻo và nhịp dịu",
    voiceName: "Leda",
    recommendedSpeed: 0.8,
    dialogueSpeed: 0.9,
    stylePrompt:
      "Say this in the voice of a 27-year-old Japanese woman: youthful, moderate pitch, kind and slightly shy. Standard Japanese, soft and clear, gentle pace.",
    sampleText: "こんにちは。私は由紀です。よろしくお願いします。",
  },
  {
    index: 7,
    id: "clerk",
    name: "Suzuki",
    japaneseName: "鈴木",
    furigana: "すずき",
    gender: "female",
    age: 24,
    role: "Nhân viên konbini",
    personality: "Tươi trẻ, nhanh nhẹn, lịch sự, kính ngữ chuẩn mực",
    speechStyle: "keigo",
    dialectTier: "CHUẨN",
    icon: "🏪",
    badge: "Dịch vụ",
    shortDesc: "Nhân viên konbini 24T, giọng sáng gọn gàng, kính ngữ dịch vụ chuẩn",
    voiceName: "Kore",
    recommendedSpeed: 0.8,
    dialogueSpeed: 0.9,
    stylePrompt:
      "Say this in the voice of a 24-year-old Japanese convenience-store clerk: fresh, moderate pitch, crisp and polite customer-service tone. Standard Japanese, bright and efficient, perfect keigo.",
    sampleText: "こんにちは。私は鈴木です。よろしくお願いします。",
  },
  {
    index: 8,
    id: "supervisor",
    name: "Yamada",
    japaneseName: "山田",
    furigana: "やまだ",
    gender: "male",
    age: 46,
    role: "Tổ trưởng",
    personality: "Chững chạc, uy tín, quan tâm nhân viên như đàn anh",
    speechStyle: "polite",
    dialectTier: "KANSAI NHẸ",
    icon: "💼",
    badge: "Cấp trên",
    shortDesc: "Tổ trưởng 46T vùng Kansai · Kansai nhẹ, ấm áp, thỉnh thoảng đuôi やで",
    voiceName: "Orus",
    recommendedSpeed: 0.8,
    dialogueSpeed: 0.95,
    stylePrompt:
      "Say this in the voice of a 46-year-old Japanese factory team leader from Kansai: firm, moderate pitch, authoritative but caring like a veteran boss. Mostly standard business Japanese with a light Kansai warmth in intonation and the occasional やで ending.",
    sampleText: "こんにちは。私は山田です。よろしくお願いします。",
  },
  {
    index: 9,
    id: "neighbor",
    name: "Takahashi",
    japaneseName: "高橋",
    furigana: "たかはし",
    gender: "male",
    age: 55,
    role: "Hàng xóm Osaka",
    personality: "Bề ngoài có vẻ cộc cằn nhưng rất tốt bụng, hào sảng",
    speechStyle: "casual",
    dialectTier: "KANSAI MẠNH",
    icon: "🍵",
    badge: "Hàng xóm",
    shortDesc: "Bác hàng xóm Osaka 55T · Kansai mạnh (せやな, ほんま, やで), trầm khàn ấm áp",
    voiceName: "Fenrir",
    recommendedSpeed: 0.8,
    dialogueSpeed: 0.9,
    stylePrompt:
      "Say this in the voice of a 55-year-old Osaka man: very low-pitched, gruff on the surface but kind-hearted, like a longtime neighbour. Full natural Kansai dialect — せやな, ほんま, やで endings, hearty Osaka rhythm, unhurried pace.",
    sampleText: "こんにちは。わしは高橋や。よろしゅうな。",
  },
  {
    index: 10,
    id: "official",
    name: "Watanabe",
    japaneseName: "渡辺",
    furigana: "わたなべ",
    gender: "male",
    age: 33,
    role: "Nhân viên ngân hàng",
    personality: "Chuẩn xác, lịch thiệp, đáng tin cậy, kính ngữ trang trọng",
    speechStyle: "keigo",
    dialectTier: "CHUẨN",
    icon: "🏦",
    badge: "Kính ngữ",
    shortDesc: "Nhân viên ngân hàng nam 33T · Algieba đọc trang trọng hơn bản 田中",
    voiceName: "Algieba",
    voiceNote: "đọc trang trọng hơn bản 田中",
    recommendedSpeed: 0.8,
    dialogueSpeed: 0.9,
    stylePrompt:
      "Say this in the voice of a 33-year-old Japanese bank clerk: low-pitched, precise, courteous and trustworthy. Formal standard Japanese, measured pace, flawless polite keigo.",
    sampleText: "こんにちは。私は渡辺です。よろしくお願いします。",
  },
  {
    index: 11,
    id: "doctor",
    name: "Kobayashi",
    japaneseName: "小林",
    furigana: "こばやし",
    gender: "male",
    age: 42,
    role: "Bác sĩ phòng khám",
    personality: "Điềm tĩnh, ân cần, tạo cảm giác an tâm cho bệnh nhân",
    speechStyle: "polite",
    dialectTier: "CHUẨN",
    icon: "🩺",
    badge: "Y tế",
    shortDesc: "Bác sĩ 42T, giọng rõ ràng chậm rãi, ân cần giúp bệnh nhân dễ theo dõi",
    voiceName: "Iapetus",
    recommendedSpeed: 0.8,
    dialogueSpeed: 0.9,
    stylePrompt:
      "Say this in the voice of a 42-year-old Japanese doctor: clear, moderate pitch, calm and reassuring. Standard Japanese, speaks slowly and kindly so patients can follow every word.",
    sampleText: "こんにちは。私は小林です。よろしくお願いします。",
  },
  {
    index: 12,
    id: "post_office_nakamura",
    name: "Nakamura",
    japaneseName: "中村",
    furigana: "なかむら",
    gender: "male",
    age: 40,
    role: "Nhân viên bưu điện",
    personality: "Thân thiện, nhiệt tình hỗ trợ, kiên nhẫn, đời thường",
    speechStyle: "polite",
    dialectTier: "CHUẨN",
    icon: "📮",
    badge: "Dịch vụ",
    shortDesc: "Nhân viên bưu điện 40T · Iapetus đọc thân thiện, đời thường hơn bản 小林",
    voiceName: "Iapetus",
    voiceNote: "đọc thân thiện, đời thường hơn bản 小林",
    recommendedSpeed: 0.8,
    dialogueSpeed: 0.95,
    stylePrompt:
      "Say this in the voice of a 40-year-old Japanese post-office clerk: moderate pitch, friendly and helpful, everyday polite tone. Standard Japanese, clear and patient.",
    sampleText: "こんにちは。私は中村です。よろしくお願いします。",
  },
  {
    index: 13,
    id: "teacher_ogawa",
    name: "Ogawa",
    japaneseName: "小川",
    furigana: "おがわ",
    gender: "female",
    age: 35,
    role: "Giáo viên tiếng Nhật",
    personality: "Rõ ràng, điềm đạm, ấm áp, luôn khích lệ học viên",
    speechStyle: "polite",
    dialectTier: "CHUẨN",
    icon: "📚",
    badge: "Kính ngữ",
    shortDesc: "Giáo viên tiếng Nhật nữ 35T, phát âm chuẩn sách giáo khoa, nhịp lớp học dịu nhẹ",
    voiceName: "Erinome",
    recommendedSpeed: 0.8,
    dialogueSpeed: 0.9,
    stylePrompt:
      "Say this in the voice of a 35-year-old Japanese language teacher: very clear, calm, slightly low-pitched for a woman, warm and encouraging. Model standard Japanese with textbook-perfect pronunciation, gentle classroom pace.",
    sampleText: "こんにちは。私は小川です。よろしくお願いします。",
  },
  {
    index: 14,
    id: "classmate_mori",
    name: "Mori",
    japaneseName: "森",
    furigana: "もり",
    gender: "female",
    age: 29,
    role: "Bạn cùng lớp tiếng Nhật",
    personality: "Thân thiện, hoạt bát, thích trò chuyện, gần gũi",
    speechStyle: "casual",
    dialectTier: "KANSAI VỪA",
    icon: "🗣️",
    badge: "Bạn bè",
    shortDesc: "Bạn cùng lớp nữ 29T vùng Kansai · Kansai vừa (やで, やん) · Leda hoạt bát hơn 由紀",
    voiceName: "Leda",
    voiceNote: "đọc hoạt bát hơn bản 由紀",
    recommendedSpeed: 0.8,
    dialogueSpeed: 0.95,
    stylePrompt:
      "Say this in the voice of a 29-year-old woman from Kansai: low-pitched for a woman, friendly and chatty like a classmate. Light natural Kansai dialect — soft やで and やん endings, warm Osaka intonation, casual and approachable.",
    sampleText: "こんにちは。私は森やで。よろしくお願いします。",
  },
  {
    index: 15,
    id: "landlord_inoue",
    name: "Inoue",
    japaneseName: "井上",
    furigana: "いのうえ",
    gender: "male",
    age: 50,
    role: "Chủ nhà cho thuê",
    personality: "Rộng lượng, hay quan tâm một cách đáng yêu, vui tính",
    speechStyle: "casual",
    dialectTier: "KANSAI MẠNH",
    icon: "🔑",
    badge: "Hàng xóm",
    shortDesc: "Chủ nhà nam Osaka 50T · Kansai mạnh (やで, せやせや), giọng trầm rộng lượng",
    voiceName: "Gacrux",
    recommendedSpeed: 0.8,
    dialogueSpeed: 0.95,
    stylePrompt:
      "Say this in the voice of a 50-year-old Osaka landlord: low-pitched, big-hearted and a little nosy in a lovable way. Full Kansai dialect — やで, せやせや, hearty laughs in his voice, speaks like he has known you for years.",
    sampleText: "こんにちは。わしは井上や。よろしく頼むで。",
  },
  {
    index: 16,
    id: "police_kimura",
    name: "Kimura",
    japaneseName: "木村",
    furigana: "きむら",
    gender: "male",
    age: 45,
    role: "Cảnh sát khu vực",
    personality: "Vững vàng, nghiêm túc, rõ ràng, đáng tin cậy",
    speechStyle: "polite",
    dialectTier: "KANSAI NHẸ",
    icon: "👮",
    badge: "Dịch vụ",
    shortDesc: "Cảnh sát 45T vùng Kansai · Kansai nhẹ · Orus đọc nghiêm, rõ hơn bản 山田",
    voiceName: "Orus",
    voiceNote: "đọc nghiêm, rõ hơn bản 山田",
    recommendedSpeed: 0.8,
    dialogueSpeed: 0.95,
    stylePrompt:
      "Say this in the voice of a 45-year-old Japanese police officer from Kansai: low-pitched, steady, clear and trustworthy. Official standard Japanese while on duty, with only a trace of Kansai warmth in his intonation.",
    sampleText: "こんにちは。私は木村です。よろしくお願いします。",
  },
  {
    index: 17,
    id: "pharmacist_hayashi",
    name: "Hayashi",
    japaneseName: "林",
    furigana: "はやし",
    gender: "female",
    age: 26,
    role: "Nhân viên hiệu thuốc",
    personality: "Tươi sáng, ân cần, chu đáo, tư vấn tận tâm",
    speechStyle: "polite",
    dialectTier: "KANSAI NHẸ",
    icon: "💊",
    badge: "Y tế",
    shortDesc: "Nhân viên hiệu thuốc nữ 26T · Kansai nhẹ, lịch sự pha ngữ điệu Kansai mềm mại",
    voiceName: "Autonoe",
    recommendedSpeed: 0.8,
    dialogueSpeed: 0.9,
    stylePrompt:
      "Say this in the voice of a 26-year-old Japanese pharmacy clerk from Kansai: bright, low-pitched for a woman, kind and attentive. Polite standard customer-service Japanese with a soft Kansai lilt in her intonation.",
    sampleText: "こんにちは。私は林です。よろしくお願いします。",
  },
  {
    index: 18,
    id: "barber_shimizu",
    name: "Shimizu",
    japaneseName: "清水",
    furigana: "しみず",
    gender: "male",
    age: 31,
    role: "Thợ cắt tóc",
    personality: "Vui vẻ, hay bắt chuyện, thoải mái, ấm áp",
    speechStyle: "polite",
    dialectTier: "CHUẨN",
    icon: "💈",
    badge: "Dịch vụ",
    shortDesc: "Thợ cắt tóc nam 31T, tiếng Nhật chuẩn, tươi vui gần gũi kiểu tiệm tóc khu phố",
    voiceName: "Puck",
    recommendedSpeed: 0.8,
    dialogueSpeed: 0.95,
    stylePrompt:
      "Say this in the voice of a 31-year-old Japanese barber: low-pitched, upbeat and chatty, the friendly tone of a neighbourhood hair salon. Standard Japanese, relaxed and warm, small-talk energy.",
    sampleText: "こんにちは。私は清水です。よろしくお願いします。",
  },
  {
    index: 19,
    id: "hr_yamaguchi",
    name: "Yamaguchi",
    japaneseName: "山口",
    furigana: "やまぐち",
    gender: "female",
    age: 38,
    role: "Nhân sự (HR)",
    personality: "Điềm tĩnh, chuyên nghiệp, mượt mà, chuẩn xác",
    speechStyle: "keigo",
    dialectTier: "CHUẨN",
    icon: "📦",
    badge: "Đồng nghiệp",
    shortDesc: "Nhân sự nữ 38T, giọng trầm mượt, tiếng Nhật công sở trang trọng chuẩn mực",
    voiceName: "Despina",
    recommendedSpeed: 0.8,
    dialogueSpeed: 0.9,
    stylePrompt:
      "Say this in the voice of a 38-year-old Japanese HR officer: smooth, low-pitched, professional and composed. Formal standard business Japanese, calm and precise, interview-room tone.",
    sampleText: "こんにちは。私は山口です。よろしくお願いします。",
  },
  {
    index: 20,
    id: "teahouse_okada",
    name: "Okada",
    japaneseName: "岡田",
    furigana: "おかだ",
    gender: "male",
    age: 60,
    role: "Chủ tiệm trà Osaka",
    personality: "Trầm ấm, từng trải, giàu chuyện đời, khoan thai như ông lão hiền hậu",
    speechStyle: "casual",
    dialectTier: "KANSAI MẠNH",
    icon: "🍵",
    badge: "Hàng xóm",
    shortDesc: "Chủ tiệm trà Osaka 60T · Kansai mạnh (せやな, ほんまに, ゆっくりやで), trầm khàn ấm áp",
    voiceName: "Algenib",
    recommendedSpeed: 0.8,
    dialogueSpeed: 0.85,
    stylePrompt:
      "Say this in the voice of a 60-year-old Osaka tea-shop owner: low-pitched, gravelly and warm, an old merchant full of stories. Deep natural Kansai dialect — せやな, ほんまに, ゆっくりやで — slow, generous, grandfatherly delivery.",
    sampleText: "こんにちは。わしは岡田や。ぼちぼちやっていこな。",
  },
  {
    index: 21,
    id: "station_staff_fujita",
    name: "Fujita",
    japaneseName: "藤田",
    furigana: "ふじた",
    gender: "male",
    age: 23,
    role: "Nhân viên nhà ga",
    personality: "Trẻ trung, chân thành, nhiệt tình, hơi hồi hộp kiểu nhân viên mới",
    speechStyle: "polite",
    dialectTier: "KANSAI NHẸ",
    icon: "🚆",
    badge: "Dịch vụ",
    shortDesc: "Nhân viên nhà ga nam 23T · Kansai nhẹ, chuẩn mực công việc pha nét mềm Kansai",
    voiceName: "Enceladus",
    recommendedSpeed: 0.8,
    dialogueSpeed: 0.95,
    stylePrompt:
      "Say this in the voice of a 23-year-old Japanese station attendant from Kansai: moderate pitch, fresh, earnest and a little nervous like a young employee. Clear standard Japanese for work, with a light Kansai softness in casual moments. Pronounce everything purely in Japanese.",
    sampleText: "こんにちは。私は藤田です。よろしくお願いします。",
  },
];

export const PHU_SERIAL_CHARACTER = SERIAL_KAIWA_21_CHARACTERS[0];
export const PARTNER_SERIAL_CHARACTERS = SERIAL_KAIWA_21_CHARACTERS.slice(1);
