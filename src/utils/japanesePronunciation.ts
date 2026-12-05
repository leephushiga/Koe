export interface PronunciationRule {
  id: string;
  kanji: string;
  reading: string;
  wrongReading: string;
  note: string;
  enabled: boolean;
}

export const DEFAULT_PRONUNCIATION_RULES: PronunciationRule[] = [
  {
    id: "rule-nihon-go",
    kanji: "日本語",
    reading: "にほんご",
    wrongReading: "にっぽんご",
    note: "Đọc chuẩn にほんご (Nihongo)",
    enabled: true,
  },
  {
    id: "rule-nihon",
    kanji: "日本",
    reading: "にほん",
    wrongReading: "にっぽん",
    note: "Đọc chuẩn にほん (Nihon), không đọc là にっぽん",
    enabled: true,
  },
  {
    id: "rule-ashita",
    kanji: "明日",
    reading: "あした",
    wrongReading: "あす",
    note: "Đọc chuẩn あした (Ashita) theo hội thoại tự nhiên, không đọc là あす",
    enabled: true,
  },
  {
    id: "rule-ippun",
    kanji: "1分",
    reading: "いっぷん",
    wrongReading: "いちふん",
    note: "Đọc chuẩn いっぷん (Ippun) trong 毎日1分日本語",
    enabled: true,
  },
  {
    id: "rule-ichinichi",
    kanji: "1日",
    reading: "いちにち",
    wrongReading: "ついたち",
    note: "Đọc chuẩn いちにち (1 ngày / mỗi ngày)",
    enabled: true,
  },
];

/**
 * Applies active pronunciation rules to the input text before sending to TTS,
 * ensuring 100% deterministic Kana pronunciation (e.g. 日本 -> にほん, 明日 -> あした)
 * while keeping the user's visual Kanji script clean in the editor.
 */
export function applyPronunciationRules(
  text: string,
  rules: PronunciationRule[]
): string {
  let processed = text;
  // Sort rules by kanji length descending so longer compounds (e.g., 日本語) match before shorter substrings (日本)
  const activeRules = [...rules]
    .filter((r) => r.enabled && r.kanji.trim() && r.reading.trim())
    .sort((a, b) => b.kanji.length - a.kanji.length);

  for (const rule of activeRules) {
    processed = processed.split(rule.kanji).join(rule.reading);
  }
  return processed;
}
