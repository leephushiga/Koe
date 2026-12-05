export interface RubyToken {
  base: string;
  ruby?: string;
}

/**
 * Checks if a character is a Japanese Kanji
 */
export function isKanji(char: string): boolean {
  return /[\u4E00-\u9FAF\u3400-\u4DBF々〆ヵヶ]/.test(char);
}

/**
 * Checks if a character is Hiragana or Katakana
 */
export function isKana(char: string): boolean {
  return /[\u3040-\u309F\u30A0-\u30FF]/.test(char);
}

/**
 * Checks if a character is alphanumeric
 */
export function isAlphanumeric(char: string): boolean {
  return /[0-9０-９A-Za-z]/.test(char);
}

/**
 * Checks if a string contains at least one Kanji or number
 */
export function hasKanjiOrNum(str: string): boolean {
  return /[\u4E00-\u9FAF\u3400-\u4DBF々〆ヵヶ0-9０-９]/.test(str);
}

/**
 * Known per-kanji decompositions for multi-kanji compounds.
 * Ensures that instead of one giant floating reading, every individual Kanji gets its exact reading.
 */
export const COMPOUND_DECOMPOSITIONS: Record<string, RubyToken[]> = {
  // Core Branding & Lesson Terms
  "日本語": [{ base: "日", ruby: "に" }, { base: "本", ruby: "ほん" }, { base: "語", ruby: "ご" }],
  "日本": [{ base: "日", ruby: "に" }, { base: "本", ruby: "ほん" }],
  "毎日": [{ base: "毎", ruby: "まい" }, { base: "日", ruby: "にち" }],
  "1分": [{ base: "1" }, { base: "分", ruby: "いっぷん" }],
  "1日": [{ base: "1" }, { base: "日", ruby: "いちにち" }],
  "一分": [{ base: "一", ruby: "いっ" }, { base: "分", ruby: "ぷん" }],
  "一日": [{ base: "一", ruby: "いち" }, { base: "日", ruby: "にち" }],

  // Time & Dates
  "時間": [{ base: "時", ruby: "じ" }, { base: "間", ruby: "かん" }],
  "午前": [{ base: "午", ruby: "ご" }, { base: "前", ruby: "ぜん" }],
  "午後": [{ base: "午", ruby: "ご" }, { base: "後", ruby: "ご" }],
  "今晩": [{ base: "今", ruby: "こん" }, { base: "晩", ruby: "ばん" }],
  "毎朝": [{ base: "毎", ruby: "まい" }, { base: "朝", ruby: "あさ" }],
  "毎晩": [{ base: "毎", ruby: "まい" }, { base: "晩", ruby: "ばん" }],
  "毎週": [{ base: "毎", ruby: "まい" }, { base: "週", ruby: "しゅう" }],
  "毎月": [{ base: "毎", ruby: "まい" }, { base: "月", ruby: "つき" }],
  "毎年": [{ base: "毎", ruby: "まい" }, { base: "年", ruby: "とし" }],
  "今週": [{ base: "今", ruby: "こん" }, { base: "週", ruby: "しゅう" }],
  "来週": [{ base: "来", ruby: "らい" }, { base: "週", ruby: "しゅう" }],
  "先週": [{ base: "先", ruby: "せん" }, { base: "週", ruby: "しゅう" }],
  "今月": [{ base: "今", ruby: "こん" }, { base: "月", ruby: "げつ" }],
  "来月": [{ base: "来", ruby: "らい" }, { base: "月", ruby: "げつ" }],
  "先月": [{ base: "先", ruby: "せん" }, { base: "月", ruby: "げつ" }],
  "来年": [{ base: "来", ruby: "らい" }, { base: "年", ruby: "ねん" }],
  "去年": [{ base: "去", ruby: "きょ" }, { base: "年", ruby: "ねん" }],
  "月曜日": [{ base: "月", ruby: "げつ" }, { base: "曜", ruby: "よう" }, { base: "日", ruby: "び" }],
  "火曜日": [{ base: "火", ruby: "か" }, { base: "曜", ruby: "よう" }, { base: "日", ruby: "び" }],
  "水曜日": [{ base: "水", ruby: "すい" }, { base: "曜", ruby: "よう" }, { base: "日", ruby: "び" }],
  "木曜日": [{ base: "木", ruby: "もく" }, { base: "曜", ruby: "よう" }, { base: "日", ruby: "び" }],
  "金曜日": [{ base: "金", ruby: "きん" }, { base: "曜", ruby: "よう" }, { base: "日", ruby: "び" }],
  "土曜日": [{ base: "土", ruby: "ど" }, { base: "曜", ruby: "よう" }, { base: "日", ruby: "び" }],
  "日曜日": [{ base: "日", ruby: "にち" }, { base: "曜", ruby: "よう" }, { base: "日", ruby: "び" }],
  "何時": [{ base: "何", ruby: "なん" }, { base: "時", ruby: "じ" }],
  "何分": [{ base: "何", ruby: "なん" }, { base: "分", ruby: "ぷん" }],
  "何曜日": [{ base: "何", ruby: "なん" }, { base: "曜", ruby: "よう" }, { base: "日", ruby: "び" }],
  "時計": [{ base: "時", ruby: "と" }, { base: "計", ruby: "けい" }],

  // People
  "友達": [{ base: "友", ruby: "とも" }, { base: "達", ruby: "だち" }],
  "家族": [{ base: "家", ruby: "か" }, { base: "族", ruby: "ぞく" }],
  "先生": [{ base: "先", ruby: "せん" }, { base: "生", ruby: "せい" }],
  "学生": [{ base: "学", ruby: "がく" }, { base: "生", ruby: "せい" }],
  "留学生": [{ base: "留", ruby: "りゅう" }, { base: "学", ruby: "がく" }, { base: "生", ruby: "せい" }],
  "子供": [{ base: "子", ruby: "こ" }, { base: "供", ruby: "ども" }],
  "両親": [{ base: "両", ruby: "りょう" }, { base: "親", ruby: "しん" }],
  "皆さん": [{ base: "皆", ruby: "みな" }, { base: "さん" }],
  "お父さん": [{ base: "お" }, { base: "父", ruby: "とう" }, { base: "さん" }],
  "お母さん": [{ base: "お" }, { base: "母", ruby: "かあ" }, { base: "さん" }],

  // Places & Transit
  "学校": [{ base: "学", ruby: "がっ" }, { base: "校", ruby: "こう" }],
  "大学": [{ base: "大", ruby: "だい" }, { base: "学", ruby: "がく" }],
  "高校": [{ base: "高", ruby: "こう" }, { base: "校", ruby: "こう" }],
  "教室": [{ base: "教", ruby: "きょう" }, { base: "室", ruby: "しつ" }],
  "図書館": [{ base: "図", ruby: "と" }, { base: "書", ruby: "しょ" }, { base: "館", ruby: "かん" }],
  "病院": [{ base: "病", ruby: "びょう" }, { base: "院", ruby: "いん" }],
  "会社": [{ base: "会", ruby: "かい" }, { base: "社", ruby: "しゃ" }],
  "喫茶店": [{ base: "喫", ruby: "きっ" }, { base: "茶", ruby: "さ" }, { base: "店", ruby: "てん" }],
  "銀行": [{ base: "銀", ruby: "ぎん" }, { base: "行", ruby: "こう" }],
  "郵便局": [{ base: "郵", ruby: "ゆう" }, { base: "便", ruby: "びん" }, { base: "局", ruby: "きょく" }],
  "交番": [{ base: "交", ruby: "こう" }, { base: "番", ruby: "ばん" }],
  "公園": [{ base: "公", ruby: "こう" }, { base: "園", ruby: "えん" }],
  "東京": [{ base: "東", ruby: "とう" }, { base: "京", ruby: "きょう" }],
  "京都": [{ base: "京", ruby: "きょう" }, { base: "都", ruby: "と" }],
  "大阪": [{ base: "大", ruby: "おお" }, { base: "阪", ruby: "さか" }],
  "海外": [{ base: "海", ruby: "かい" }, { base: "外", ruby: "がい" }],
  "外国": [{ base: "外", ruby: "がい" }, { base: "国", ruby: "こく" }],
  "電車": [{ base: "電", ruby: "でん" }, { base: "車", ruby: "しゃ" }],
  "地下鉄": [{ base: "地", ruby: "ち" }, { base: "下", ruby: "か" }, { base: "鉄", ruby: "てつ" }],
  "新幹線": [{ base: "新", ruby: "しん" }, { base: "幹", ruby: "かん" }, { base: "線", ruby: "せん" }],
  "飛行機": [{ base: "飛", ruby: "ひ" }, { base: "行", ruby: "こう" }, { base: "機", ruby: "き" }],
  "自動車": [{ base: "自", ruby: "じ" }, { base: "動", ruby: "どう" }, { base: "車", ruby: "しゃ" }],
  "自転車": [{ base: "自", ruby: "じ" }, { base: "転", ruby: "てん" }, { base: "車", ruby: "しゃ" }],

  // Food & Objects
  "お茶": [{ base: "お" }, { base: "茶", ruby: "ちゃ" }],
  "ご飯": [{ base: "ご" }, { base: "飯", ruby: "はん" }],
  "朝ご飯": [{ base: "朝", ruby: "あさ" }, { base: "ご" }, { base: "飯", ruby: "はん" }],
  "昼ご飯": [{ base: "昼", ruby: "ひる" }, { base: "ご" }, { base: "飯", ruby: "はん" }],
  "晩ご飯": [{ base: "晩", ruby: "ばん" }, { base: "ご" }, { base: "飯", ruby: "はん" }],
  "料理": [{ base: "料", ruby: "りょう" }, { base: "理", ruby: "り" }],
  "趣味": [{ base: "趣", ruby: "しゅ" }, { base: "味", ruby: "み" }],

  // Study & Work
  "勉強": [{ base: "勉", ruby: "べん" }, { base: "強", ruby: "きょう" }],
  "練習": [{ base: "練", ruby: "れん" }, { base: "習", ruby: "しゅう" }],
  "仕事": [{ base: "仕", ruby: "し" }, { base: "事", ruby: "ごと" }],
  "宿題": [{ base: "宿", ruby: "しゅく" }, { base: "題", ruby: "だい" }],
  "試験": [{ base: "試", ruby: "し" }, { base: "験", ruby: "けん" }],
  "質問": [{ base: "質", ruby: "しつ" }, { base: "問", ruby: "もん" }],
  "問題": [{ base: "問", ruby: "もん" }, { base: "題", ruby: "だい" }],
  "言葉": [{ base: "言", ruby: "こと" }, { base: "葉", ruby: "ば" }],
  "会話": [{ base: "会", ruby: "かい" }, { base: "話", ruby: "わ" }],
  "発音": [{ base: "発", ruby: "はつ" }, { base: "音", ruby: "おん" }],
  "文法": [{ base: "文", ruby: "ぶん" }, { base: "法", ruby: "ぽう" }],
  "意味": [{ base: "意", ruby: "い" }, { base: "味", ruby: "み" }],
  "漢字": [{ base: "漢", ruby: "かん" }, { base: "字", ruby: "じ" }],
  "平仮名": [{ base: "平", ruby: "ひら" }, { base: "仮", ruby: "が" }, { base: "名", ruby: "な" }],
  "片仮名": [{ base: "片", ruby: "かた" }, { base: "仮", ruby: "か" }, { base: "名", ruby: "な" }],

  // Adjectives & Expressions
  "大丈夫": [{ base: "大", ruby: "だい" }, { base: "丈", ruby: "じょう" }, { base: "夫", ruby: "ぶ" }],
  "簡単": [{ base: "簡", ruby: "かん" }, { base: "単", ruby: "たん" }],
  "便利": [{ base: "便", ruby: "べん" }, { base: "利", ruby: "り" }],
  "不便": [{ base: "不", ruby: "ふ" }, { base: "便", ruby: "べん" }],
  "有名": [{ base: "有", ruby: "ゆう" }, { base: "名", ruby: "めい" }],
  "元気": [{ base: "元", ruby: "げん" }, { base: "気", ruby: "き" }],
  "大切": [{ base: "大", ruby: "たい" }, { base: "切", ruby: "せつ" }],
  "上手": [{ base: "上", ruby: "じょう" }, { base: "手", ruby: "ず" }],
  "下手": [{ base: "下", ruby: "へ" }, { base: "手", ruby: "た" }],
};

/**
 * Cleans and aligns a single (base, ruby) pair:
 * 1. Checks known per-kanji compound decompositions
 * 2. Trims matching leading and trailing kana (okurigana)
 * 3. Strips ruby from words with zero Kanji
 */
export function sanitizeRubyPair(rawBase: string, rawRuby: string): RubyToken[] {
  let base = rawBase.trim();
  let ruby = rawRuby.trim();

  // If already in compound decompositions, return pristine per-kanji tokens
  if (COMPOUND_DECOMPOSITIONS[base]) {
    return COMPOUND_DECOMPOSITIONS[base];
  }

  // If no Kanji or alphanumeric characters exist in base, ruby is invalid in Japanese
  if (!hasKanjiOrNum(base) && !/[A-Za-z]/.test(base)) {
    return Array.from(base).map((ch) => ({ base: ch }));
  }

  // 1. Strip matching leading kana (e.g. お茶 + おちゃ -> お + 茶[ちゃ])
  const leadingTokens: RubyToken[] = [];
  while (base.length > 1 && ruby.length > 1 && isKana(base[0]) && base[0] === ruby[0]) {
    leadingTokens.push({ base: base[0] });
    base = base.slice(1);
    ruby = ruby.slice(1);
  }

  // 2. Strip matching trailing kana / okurigana (e.g. 食べます + たべます -> 食[た] + べます)
  const trailingTokens: RubyToken[] = [];
  while (
    base.length > 1 &&
    ruby.length > 1 &&
    isKana(base[base.length - 1]) &&
    base[base.length - 1] === ruby[ruby.length - 1]
  ) {
    trailingTokens.unshift({ base: base[base.length - 1] });
    base = base.slice(0, -1);
    ruby = ruby.slice(0, -1);
  }

  // 3. Strip any preceding particles or kana from base that are NOT part of the kanji
  while (base.length > 1 && isKana(base[0])) {
    leadingTokens.push({ base: base[0] });
    base = base.slice(1);
  }

  // 4. Re-check compound decompositions on stripped base
  if (COMPOUND_DECOMPOSITIONS[base]) {
    return [...leadingTokens, ...COMPOUND_DECOMPOSITIONS[base], ...trailingTokens];
  }

  const result: RubyToken[] = [...leadingTokens];
  if (base.length > 0) {
    if (ruby.length > 0 && (hasKanjiOrNum(base) || /[A-Za-z]/.test(base))) {
      result.push({ base, ruby });
    } else {
      for (const ch of Array.from(base)) {
        result.push({ base: ch });
      }
    }
  }
  result.push(...trailingTokens);
  return result;
}

/**
 * Decomposes any multi-kanji compound token in a token list into per-kanji tokens
 */
export function decomposeTokens(tokens: RubyToken[]): RubyToken[] {
  const result: RubyToken[] = [];
  for (const token of tokens) {
    if (token.ruby && COMPOUND_DECOMPOSITIONS[token.base]) {
      result.push(...COMPOUND_DECOMPOSITIONS[token.base]);
    } else {
      result.push(token);
    }
  }
  return result;
}

/**
 * Parses bracket notation lines: 漢[かん]字[じ] or 毎[まい]日[にち] or 食べます[たべます]
 * Isolates preceding text, cleans okurigana, and produces crisp tokens.
 */
function parseBracketLine(line: string): RubyToken[] {
  const tokens: RubyToken[] = [];
  let cursor = 0;
  const len = line.length;

  while (cursor < len) {
    const openBracket = line.indexOf("[", cursor);
    if (openBracket === -1) {
      const remainder = line.slice(cursor);
      for (const ch of Array.from(remainder)) {
        tokens.push({ base: ch });
      }
      break;
    }

    const closeBracket = line.indexOf("]", openBracket);
    if (closeBracket === -1) {
      const remainder = line.slice(cursor);
      for (const ch of Array.from(remainder)) {
        tokens.push({ base: ch });
      }
      break;
    }

    const rubyText = line.slice(openBracket + 1, closeBracket).trim();
    const precedingText = line.slice(cursor, openBracket);

    if (!precedingText) {
      cursor = closeBracket + 1;
      continue;
    }

    // Step 1: Detect matching trailing okurigana
    let pEnd = precedingText.length;
    let rEnd = rubyText.length;
    while (
      pEnd > 0 &&
      rEnd > 0 &&
      isKana(precedingText[pEnd - 1]) &&
      precedingText[pEnd - 1] === rubyText[rEnd - 1]
    ) {
      pEnd--;
      rEnd--;
    }

    const trailingKana = precedingText.slice(pEnd);
    const stemPreceding = precedingText.slice(0, pEnd);
    const stemRuby = rubyText.slice(0, rEnd);

    // Step 2: Isolate trailing Kanji cluster
    const match = stemPreceding.match(/([\u4E00-\u9FAF\u3400-\u4DBF々〆ヵヶ0-9０-９A-Za-z]+)$/);

    if (match && match.index !== undefined) {
      const prefixText = stemPreceding.slice(0, match.index);
      const targetBase = match[1];

      for (const ch of Array.from(prefixText)) {
        tokens.push({ base: ch });
      }

      const cleanPairs = sanitizeRubyPair(targetBase, stemRuby);
      tokens.push(...cleanPairs);

      for (const ch of Array.from(trailingKana)) {
        tokens.push({ base: ch });
      }
    } else {
      for (const ch of Array.from(precedingText)) {
        tokens.push({ base: ch });
      }
    }

    cursor = closeBracket + 1;
  }

  return decomposeTokens(tokens.filter((t) => t.base.length > 0));
}

/**
 * Parses a line containing HTML <ruby> tags: <ruby>BASE<rt>RUBY</rt></ruby>
 */
function parseRubyHtmlLine(line: string): RubyToken[] {
  const tokens: RubyToken[] = [];
  const rubyRegex = /<ruby[^>]*>\s*([\s\S]*?)\s*<rt[^>]*>\s*([\s\S]*?)\s*<\/rt>\s*<\/ruby>|([^<]+)/gi;
  let match: RegExpExecArray | null;

  while ((match = rubyRegex.exec(line)) !== null) {
    if (match[1] !== undefined && match[2] !== undefined) {
      const rawBase = match[1].replace(/<[^>]+>/g, "").trim();
      const rawRuby = match[2].replace(/<[^>]+>/g, "").trim();
      const cleanPairs = sanitizeRubyPair(rawBase, rawRuby);
      tokens.push(...cleanPairs);
    } else if (match[3] !== undefined) {
      const plainStr = match[3].replace(/<[^>]+>/g, "");
      for (const ch of Array.from(plainStr)) {
        tokens.push({ base: ch });
      }
    }
  }

  return decomposeTokens(tokens.filter((t) => t.base.length > 0));
}

/**
 * Parses a single line into a sequence of RubyTokens.
 */
export function parseFuriganaLine(rawLine: string): RubyToken[] {
  const line = rawLine.trim();
  if (!line) return [];

  // Branch 1: HTML <ruby> tags
  if (/<ruby/i.test(line)) {
    return parseRubyHtmlLine(line);
  }

  // Branch 2: Bracket notation: 漢[かん]字[じ]
  if (/\[[^\]]+\]/.test(line)) {
    return parseBracketLine(line);
  }

  // Branch 3: Plain text with no furigana annotations
  const tokens: RubyToken[] = [];
  for (const ch of Array.from(line)) {
    tokens.push({ base: ch });
  }
  return tokens;
}

/**
 * Splits Japanese text by sentences (periods 。, ！, ？ or line breaks)
 * while keeping bracket annotations or ruby intact.
 */
export function splitJapaneseIntoSentences(text: string): string[] {
  if (!text) return [];

  const normalized = text.replace(/<br\s*\/?>/gi, "\n");
  const rawLines = normalized.split(/\n+/).map((l) => l.trim()).filter(Boolean);

  const sentences: string[] = [];
  for (const line of rawLines) {
    // If line has multiple Japanese sentences ending with 。、！、？
    let current = "";
    let insideBracket = false;

    for (let i = 0; i < line.length; i++) {
      const char = line[i];
      if (char === "[" || char === "<") insideBracket = true;
      if (char === "]" || char === ">") insideBracket = false;

      current += char;

      if (!insideBracket && (char === "。" || char === "！" || char === "？")) {
        if (current.trim()) {
          sentences.push(current.trim());
          current = "";
        }
      }
    }
    if (current.trim()) {
      sentences.push(current.trim());
    }
  }

  return sentences.length > 0 ? sentences : [text.trim()];
}

/**
 * Parses full multi-line text into lines/sentences of RubyTokens
 */
export function parseFuriganaIntoTokens(text: string): RubyToken[][] {
  if (!text) return [];

  const sentences = splitJapaneseIntoSentences(text);
  return sentences.map(parseFuriganaLine).filter((tokens) => tokens.length > 0);
}

/**
 * Converts structured RubyTokens back into pristine HTML <ruby> format
 */
export function tokensToHtml(sentenceLines: RubyToken[][]): string {
  return sentenceLines
    .map((tokens) =>
      tokens
        .map((t) =>
          t.ruby ? `<ruby>${t.base}<rt>${t.ruby}</rt></ruby>` : t.base
        )
        .join("")
    )
    .join("<br/>\n");
}

/**
 * Converts structured RubyTokens back into clean bracket notation: 漢[かん]字[じ]
 */
export function tokensToBracketText(sentenceLines: RubyToken[][]): string {
  return sentenceLines
    .map((tokens) =>
      tokens
        .map((t) => (t.ruby ? `${t.base}[${t.ruby}]` : t.base))
        .join("")
    )
    .join("\n");
}

/**
 * Dictionary of common Japanese Kanji words & compounds with accurate Furigana readings
 * modeled for daily conversation, "Mainichi 1-pun Nihongo", and JLPT N5-N3 curriculum.
 */
export const COMMON_FURIGANA_MAP: Record<string, string> = {
  // Core Branding
  "日本語": "日[に]本[ほん]語[ご]",
  "日本": "日[に]本[ほん]",
  "毎日": "毎[まい]日[にち]",
  "明日": "明日[あした]",
  "1分": "1分[いっぷん]",
  "1日": "1日[いちにち]",
  "一分": "一[いっ]分[ぷん]",
  "一日": "一[いち]日[にち]",

  // Time & Dates
  "今日": "今日[きょう]",
  "昨日": "昨日[きのう]",
  "一昨日": "一昨日[おととい]",
  "明後日": "明後日[あさって]",
  "今朝": "今朝[けさ]",
  "今晩": "今[こん]晩[ばん]",
  "毎朝": "毎[まい]朝[あさ]",
  "毎晩": "毎[まい]晩[ばん]",
  "毎週": "毎[まい]週[しゅう]",
  "毎月": "毎[まい]月[つき]",
  "毎年": "毎[まい]年[とし]",
  "今週": "今[こん]週[しゅう]",
  "来週": "来[らい]週[しゅう]",
  "先週": "先[せん]週[しゅう]",
  "今月": "今[こん]月[げつ]",
  "来月": "来[らい]月[げつ]",
  "先月": "先[せん]月[げつ]",
  "今年": "今年[ことし]",
  "来年": "来[らい]年[ねん]",
  "去年": "去[きょ]年[ねん]",
  "時間": "時[じ]間[かん]",
  "午前": "午[ご]前[ぜん]",
  "午後": "午[ご]後[ご]",
  "朝": "朝[あさ]",
  "昼": "昼[ひる]",
  "夜": "夜[よる]",
  "夕方": "夕方[ゆうがた]",
  "月曜日": "月[げつ]曜[よう]日[び]",
  "火曜日": "火[か]曜[よう]日[び]",
  "水曜日": "水[すい]曜[よう]日[び]",
  "木曜日": "木[もく]曜[よう]日[び]",
  "金曜日": "金[きん]曜[よう]日[び]",
  "土曜日": "土[ど]曜[よう]日[び]",
  "日曜日": "日[にち]曜[よう]日[び]",
  "何時": "何[なん]時[じ]",
  "何分": "何[なん]分[ぷん]",
  "何曜日": "何[なん]曜[よう]日[び]",
  "時計": "時[と]計[けい]",

  // People & Relations
  "私": "私[わたし]",
  "僕": "僕[ぼく]",
  "彼": "彼[かれ]",
  "彼女": "彼女[かのじょ]",
  "友達": "友[とも]達[だち]",
  "家族": "家[か]族[ぞく]",
  "先生": "先[せん]生[せい]",
  "学生": "学[がく]生[せい]",
  "留学生": "留[りゅう]学[がく]生[せい]",
  "子供": "子[こ]供[ども]",
  "大人": "大人[おとな]",
  "皆さん": "皆[みな]さん",
  "両親": "両[りょう]親[しん]",
  "父": "父[ちち]",
  "母": "母[はは]",
  "お父さん": "お父[とう]さん",
  "お母さん": "お母[かあ]さん",
  "兄": "兄[あに]",
  "姉": "姉[あね]",
  "弟": "弟[おとうと]",
  "妹": "妹[いもうと]",
  "誰": "誰[だれ]",
  "方": "方[かた]",

  // Places & Transit
  "学校": "学[がっ]校[こう]",
  "大学": "大[だい]学[がく]",
  "高校": "高[こう]校[こう]",
  "教室": "教[きょう]室[しつ]",
  "図書館": "図[と]書[しょ]館[かん]",
  "病院": "病[びょう]院[いん]",
  "駅": "駅[えき]",
  "空港": "空[くう]港[こう]",
  "部屋": "部[へ]屋[や]",
  "家": "家[いえ]",
  "会社": "会[かい]社[しゃ]",
  "店": "店[みせ]",
  "喫茶店": "喫[きっ]茶[さ]店[てん]",
  "銀行": "銀[ぎん]行[こう]",
  "郵便局": "郵[ゆう]便[びん]局[きょく]",
  "交番": "交[こう]番[ばん]",
  "公園": "公[こう]園[えん]",
  "道": "道[みち]",
  "東京": "東[とう]京[きょう]",
  "京都": "京[きょう]都[と]",
  "大阪": "大[おお]阪[さか]",
  "海外": "海[かい]外[がい]",
  "外国": "外[がい]国[こく]",
  "国": "国[くに]",
  "電車": "電[でん]車[しゃ]",
  "地下鉄": "地[ち]下[か]鉄[てつ]",
  "新幹線": "新[しん]幹[かん]線[せん]",
  "飛行機": "飛[ひ]行[こう]機[き]",
  "自動車": "自[じ]動[どう]車[しゃ]",
  "車": "車[くるま]",
  "自転車": "自[じ]転[てん]車[しゃ]",
  "船": "船[ふね]",

  // Verbs (stems)
  "行きます": "行[い]きます",
  "行く": "行[い]く",
  "行った": "行[い]った",
  "行って": "行[い]って",
  "行かない": "行[い]かない",
  "来ます": "来[き]ます",
  "来る": "来[く]る",
  "来た": "来[き]た",
  "来て": "来[き]て",
  "帰ります": "帰[かえ]ります",
  "帰る": "帰[かえ]る",
  "食べます": "食[た]べます",
  "食べる": "食[た]べる",
  "食べた": "食[た]べた",
  "食べて": "食[た]べて",
  "飲みます": "飲[の]みます",
  "飲む": "飲[の]む",
  "飲んだ": "飲[の]んだ",
  "飲んで": "飲[の]んで",
  "見ます": "見[み]ます",
  "見る": "見[み]る",
  "見た": "見[み]た",
  "見て": "見[み]て",
  "聞きます": "聞[き]きます",
  "聞く": "聞[き]く",
  "聞いた": "聞[き]いた",
  "話します": "話[はな]します",
  "話す": "話[はな]す",
  "話した": "話[はな]した",
  "読みます": "読[よ]みます",
  "読む": "読[よ]む",
  "読んだ": "読[よ]んだ",
  "書きます": "書[か]きます",
  "書く": "書[か]く",
  "書いた": "書[か]いた",
  "買います": "買[か]います",
  "買う": "買[か]う",
  "買った": "買[か]った",
  "会います": "会[あ]います",
  "会う": "会[あ]う",
  "会った": "会[あ]った",
  "待ちます": "待[ま]ちます",
  "待つ": "待[ま]つ",
  "分かります": "分[わ]かります",
  "分かる": "分[わ]かる",
  "分かった": "分[わ]かった",
  "勉強します": "勉[べん]強[きょう]します",
  "勉強する": "勉[べん]強[きょう]する",
  "勉強した": "勉[べん]強[きょう]した",
  "勉強": "勉[べん]強[きょう]",
  "練習します": "練[れん]習[しゅう]します",
  "練習": "練[れん]習[しゅう]",
  "教えます": "教[おし]えます",
  "覚えます": "覚[おぼ]えます",
  "忘れます": "忘[わす]れます",
  "思います": "思[おも]います",
  "言います": "言[い]います",
  "使います": "使[つか]います",
  "作ります": "作[つく]ります",
  "入ります": "入[はい]ります",
  "出ます": "出[で]ます",
  "始まります": "始[はじ]まります",
  "終わります": "終[お]わります",
  "起きます": "起[お]きます",
  "寝ます": "寝[ね]ます",
  "休みます": "休[やす]みます",
  "働きます": "働[はたら]きます",
  "遊びます": "遊[あそ]びます",
  "歩きます": "歩[ある]きます",
  "走ります": "走[はし]ります",
  "乗ります": "乗[の]ります",
  "降ります": "降[お]ります",
  "持ちます": "持[も]ちます",
  "住みます": "住[す]みます",
  "手伝います": "手[て]伝[つだ]います",

  // Adjectives
  "新しい": "新[あたら]しい",
  "古い": "古[ふる]い",
  "大きい": "大[おお]きい",
  "小さい": "小[ちい]さい",
  "良い": "良[よ]い",
  "悪い": "悪[わる]い",
  "高い": "高[たか]い",
  "安い": "安[やす]い",
  "長い": "長[なが]い",
  "短い": "短[みじか]い",
  "多い": "多[おお]い",
  "少ない": "少[すく]ない",
  "面白い": "面白[おもしろ]い",
  "難しい": "難[むずか]しい",
  "易しい": "易[やさ]しい",
  "楽しい": "楽[たの]しい",
  "忙しい": "忙[いそが]しい",
  "近い": "近[ちか]い",
  "遠い": "遠[とお]い",
  "早い": "早[はや]い",
  "速い": "速[はや]い",
  "遅い": "遅[おそ]い",
  "暑い": "暑[あつ]い",
  "寒い": "寒[さむ]い",
  "暖かい": "暖[あたた]かい",
  "涼しい": "涼[すず]しい",
  "上手": "上[じょう]手[ず]",
  "下手": "下[へ]手[た]",
  "好き": "好[す]き",
  "嫌い": "嫌[きら]い",
  "便利": "便[べん]利[り]",
  "不便": "不[ふ]便[べん]",
  "有名": "有[ゆう]名[めい]",
  "元気": "元[げん]気[き]",
  "静か": "静[しず]か",
  "大切": "大[たい]切[せつ]",
  "大丈夫": "大[だい]丈[じょう]夫[ぶ]",
  "簡単": "簡[かん]単[たん]",
  "美味しい": "美味[おい]しい",

  // Common Nouns
  "言葉": "言[こと]葉[ば]",
  "会話": "会[かい]話[わ]",
  "発音": "発[はつ]音[おん]",
  "文法": "文[ぶん]法[ぽう]",
  "意味": "意[い]味[み]",
  "漢字": "漢[かん]字[じ]",
  "平仮名": "平[ひら]仮[が]名[な]",
  "片仮名": "片[かた]仮[が]名[な]",
  "宿題": "宿[しゅく]題[だい]",
  "試験": "試[し]験[けん]",
  "質問": "質[しつ]問[もん]",
  "問題": "問[もん]題[だい]",
  "答え": "答[こた]え",
  "本": "本[ほん]",
  "写真": "写[しゃ]真[しん]",
  "手紙": "手[て]紙[がみ]",
  "音楽": "音[おん]楽[がく]",
  "映画": "映[えい]画[が]",
  "旅行": "旅[りょ]行[こう]",
  "仕事": "仕[し]事[ごと]",
  "生活": "生[せい]活[かつ]",
  "天気": "天[てん]気[き]",
  "雨": "雨[あめ]",
  "雪": "雪[ゆき]",
  "風": "風[かぜ]",
  "空": "空[そら]",
  "海": "海[うみ]",
  "山": "山[やま]",
  "川": "川[かわ]",
  "花": "花[はな]",
  "犬": "犬[いぬ]",
  "猫": "猫[ねこ]",
  "魚": "魚[さかな]",
  "肉": "肉[にく]",
  "水": "水[みず]",
  "お茶": "お茶[ちゃ]",
  "ご飯": "ご飯[はん]",
  "朝ご飯": "朝[あさ]ご飯[はん]",
  "昼ご飯": "昼[ひる]ご飯[はん]",
  "晩ご飯": "晩[ばん]ご飯[はん]",
  "料理": "料[りょう]理[り]",
  "趣味": "趣[しゅ]味[み]",

  // Numbers & Counters
  "一つ": "一[ひと]つ",
  "二つ": "二[ふた]つ",
  "三つ": "三[みっ]つ",
  "四つ": "四[よっ]つ",
  "五つ": "五[いつ]つ",
  "六つ": "六[むっ]つ",
  "七つ": "七[なな]つ",
  "八つ": "八[やっ]つ",
  "九つ": "九[ここの]つ",
  "十": "十[とお]",
  "一人": "一人[ひとり]",
  "二人": "二人[ふたり]",
  "三人": "三[さん]人[にん]",
  "一回": "一[いっ]回[かい]",
  "二回": "二[に]回[かい]",
  "三回": "三[さん]回[かい]",
  "一冊": "一[いっ]冊[さつ]",
  "一杯": "一[いっ]杯[ぱい]",
  "一本": "一[いっ]本[ぽん]",
};

const SORTED_KANJI_KEYS = Object.keys(COMMON_FURIGANA_MAP).sort(
  (a, b) => b.length - a.length
);

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const COMPOUND_REGEX = new RegExp(
  SORTED_KANJI_KEYS.map(escapeRegex).join("|"),
  "g"
);

/**
 * Injects Furigana (bracket annotations) into unannotated Japanese text.
 * Preserves existing bracket or ruby annotations.
 */
export function injectFuriganaIntoText(text: string): string {
  if (!text || typeof text !== "string") return "";

  const lines = text.split("\n");

  const annotatedLines = lines.map((line) => {
    if (!line.trim()) return line;

    if (/<ruby/i.test(line)) {
      return line;
    }

    const segments: string[] = [];
    let lastIndex = 0;
    const bracketRegex = /[^\s\[\]]+\[[^\]]+\]/g;
    let match: RegExpExecArray | null;

    while ((match = bracketRegex.exec(line)) !== null) {
      if (match.index > lastIndex) {
        segments.push(line.slice(lastIndex, match.index));
      }
      segments.push(match[0]);
      lastIndex = bracketRegex.lastIndex;
    }
    if (lastIndex < line.length) {
      segments.push(line.slice(lastIndex));
    }

    const processedSegments = segments.map((seg) => {
      if (seg.includes("[") && seg.includes("]")) {
        return seg;
      }
      return seg.replace(COMPOUND_REGEX, (m) => COMMON_FURIGANA_MAP[m] || m);
    });

    return processedSegments.join("");
  });

  return annotatedLines.join("\n");
}

/**
 * Formats a translation string into cleanly numbered sentences: [01] ..., [02] ...
 * Ensures that if the input doesn't already have [01] numbers, it automatically splits into
 * sentences and attaches matching [01], [02], [03]... indexes.
 */
export function ensureNumberedTranslation(rawTranslation: string): string {
  if (!rawTranslation || typeof rawTranslation !== "string") return "";

  const lines = rawTranslation
    .split(/\n+/)
    .map((l) => l.trim())
    .filter(Boolean);

  // Check if lines already have [01], [1], (1), 1. style numbering
  const alreadyNumbered = lines.some((line) =>
    /^(?:\[\s*\d+\s*\]|\(\s*\d+\s*\)|\d+[\.:\-])\s+/i.test(line)
  );

  if (alreadyNumbered) {
    // Normalize existing numbering to clean [01], [02]... format
    let counter = 1;
    return lines
      .map((line) => {
        const clean = line.replace(/^(?:\[\s*\d+\s*\]|\(\s*\d+\s*\)|\d+[\.:\-])\s*/, "").trim();
        const prefix = `[${String(counter++).padStart(2, "0")}] `;
        return prefix + clean;
      })
      .join("\n");
  }

  // Not numbered: split into sentences by punctuation (. , ! , ?)
  const rawText = rawTranslation.replace(/\n+/g, " ").trim();
  const rawSentences = rawText
    .split(/(?<=[.!?。！？])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  if (rawSentences.length <= 1) {
    // If only one sentence or split didn't find multiple
    return `[01] ${rawText}`;
  }

  return rawSentences
    .map((sentence, idx) => `[${String(idx + 1).padStart(2, "0")}] ${sentence}`)
    .join("\n");
}

/**
 * Splits a translation into an array of numbered sentences for structured display in UI and PDF.
 */
export function splitNumberedTranslation(rawTranslation: string): Array<{ index: number; text: string }> {
  const formatted = ensureNumberedTranslation(rawTranslation);
  if (!formatted) return [];

  const lines = formatted.split(/\n+/).map((l) => l.trim()).filter(Boolean);
  return lines.map((line, fallbackIdx) => {
    const match = line.match(/^\[(\d+)\]\s*(.*)$/);
    if (match) {
      return {
        index: parseInt(match[1], 10),
        text: match[2].trim(),
      };
    }
    return {
      index: fallbackIdx + 1,
      text: line,
    };
  });
}
