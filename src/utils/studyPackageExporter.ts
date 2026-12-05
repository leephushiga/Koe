import { jsPDF } from "jspdf";
import {
  type RubyToken,
  parseFuriganaIntoTokens,
  parseFuriganaLine,
  tokensToHtml,
  tokensToBracketText,
  injectFuriganaIntoText,
  splitJapaneseIntoSentences,
  ensureNumberedTranslation,
  splitNumberedTranslation,
} from "./furiganaNormalizer";

export type { RubyToken };
export {
  parseFuriganaIntoTokens,
  parseFuriganaLine,
  tokensToHtml,
  tokensToBracketText,
  injectFuriganaIntoText,
  splitJapaneseIntoSentences,
  ensureNumberedTranslation,
  splitNumberedTranslation,
  drawRubySentence,
  measureRubySentenceHeight,
};

export interface GrammarExample {
  japanese: string;
  english: string;
  vietnamese: string;
}

export interface GrammarPoint {
  pattern: string;
  jlptLevel?: string; // e.g. "N5", "N4", "N3", "N2", "N1"
  meaningEn: string;
  meaningVi: string;
  explanation: string;
  exampleFromScript?: string;
  examples?: GrammarExample[];
}

export interface StudyPackage {
  title: string;
  furiganaScriptHtml: string;
  furiganaScriptText: string;
  translations: {
    en: string;
    vi: string;
    id?: string;
    ne?: string;
    tl?: string;
  };
  vocabulary: Array<{
    kanji: string;
    reading: string;
    romaji?: string;
    english: string;
    vietnamese: string;
    partOfSpeech?: string;
  }>;
  grammar: GrammarPoint[];
}

export interface PdfExportResult {
  blob: Blob;
  url: string;
  filename: string;
}

function sanitizeFilename(name: string): string {
  return (
    String(name || "Easy_Japanese_Cafe_Lesson")
      .replace(/[^\p{L}\p{N}_-]+/gu, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, 42) || "Easy_Japanese_Cafe_Lesson"
  );
}

function wrapTextForCanvas(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  if (!text || typeof text !== "string") return [];
  const wrappedLines: string[] = [];
  const paragraphs = text.split("\n");

  for (const para of paragraphs) {
    if (!para.trim()) {
      wrappedLines.push("");
      continue;
    }

    let currentLine = "";
    const chars = Array.from(para);
    for (let i = 0; i < chars.length; i++) {
      const testLine = currentLine + chars[i];
      const metrics = ctx.measureText(testLine);
      if (metrics.width > maxWidth && currentLine.length > 0) {
        wrappedLines.push(currentLine);
        currentLine = chars[i].trimStart();
      } else {
        currentLine = testLine;
      }
    }
    if (currentLine) {
      wrappedLines.push(currentLine);
    }
  }

  return wrappedLines;
}

/**
 * Measures the pixel height needed to render a Ruby sentence
 */
function measureRubySentenceHeight(
  ctx: CanvasRenderingContext2D,
  tokens: RubyToken[],
  maxWidth: number,
  baseFontSize: number = 26,
  rubyFontSize: number = 13,
  lineHeight: number = 58
): number {
  if (!tokens || tokens.length === 0) return lineHeight;

  ctx.font = `500 ${baseFontSize}px 'Noto Sans JP', sans-serif`;
  let currentLineWidth = 0;
  let visualLines = 1;

  for (const token of tokens) {
    ctx.font = `500 ${baseFontSize}px 'Noto Sans JP', sans-serif`;
    const baseW = ctx.measureText(token.base || "").width;

    let rubyW = 0;
    if (token.ruby) {
      ctx.font = `600 ${rubyFontSize}px 'Noto Sans JP', sans-serif`;
      rubyW = ctx.measureText(token.ruby).width;
    }

    const tokenW = token.ruby ? Math.max(baseW, rubyW + 1) : baseW;
    const isPunctuation = /^[、。！？,.!?:;）)]$/.test(token.base || "");

    if (!isPunctuation && currentLineWidth + tokenW > maxWidth && currentLineWidth > 0) {
      visualLines++;
      currentLineWidth = tokenW;
    } else {
      currentLineWidth += tokenW;
    }
  }

  return visualLines * lineHeight + 14;
}

/**
 * Renders a Ruby sentence directly on Canvas with native Furigana typesetting
 */
function drawRubySentence(
  ctx: CanvasRenderingContext2D,
  tokens: RubyToken[],
  startX: number,
  startY: number,
  maxWidth: number,
  baseFontSize: number = 26,
  rubyFontSize: number = 13,
  lineHeight: number = 58
): number {
  if (!tokens || tokens.length === 0) return startY + lineHeight;

  ctx.save();
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";

  let curX = startX;
  let curY = startY;

  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    ctx.font = `500 ${baseFontSize}px 'Noto Sans JP', sans-serif`;
    const baseW = ctx.measureText(token.base || "").width;

    let rubyW = 0;
    if (token.ruby) {
      ctx.font = `600 ${rubyFontSize}px 'Noto Sans JP', sans-serif`;
      rubyW = ctx.measureText(token.ruby).width;
    }

    const tokenW = token.ruby ? Math.max(baseW, rubyW + 1) : baseW;

    // Kinsoku shori: Punctuation (、 。 ！ ？) should cling to previous character rather than wrap alone
    const isPunctuation = /^[、。！？,.!?:;）)]$/.test(token.base || "");

    // Line wrap
    if (!isPunctuation && curX + tokenW > startX + maxWidth && curX > startX) {
      curX = startX;
      curY += lineHeight;
    }

    // Draw Ruby text above if exists (baseline at curY + 16, cleanly separated from kanji)
    if (token.ruby) {
      ctx.fillStyle = "#B45309"; // Crisp warm amber for reading
      ctx.font = `600 ${rubyFontSize}px 'Noto Sans JP', sans-serif`;
      const rubyX = curX + (tokenW - rubyW) / 2;
      const rubyY = curY + 16;
      ctx.fillText(token.ruby, rubyX, rubyY);
    }

    // Draw Base Kanji/Kana text at main baseline (curY + 45)
    ctx.fillStyle = "#0F172A";
    ctx.font = `500 ${baseFontSize}px 'Noto Sans JP', sans-serif`;
    const baseX = curX + (tokenW - baseW) / 2;
    const baseY = curY + 45;
    ctx.fillText(token.base || "", baseX, baseY);

    curX += tokenW;
  }

  ctx.restore();
  return curY + lineHeight + 14;
}

/**
 * Helper to draw a sleek coffee café emblem on canvas
 */
function drawStudioBadge(ctx: CanvasRenderingContext2D, x: number, y: number, color: string = "#D97706") {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 2.2;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  // Cup body
  ctx.beginPath();
  ctx.moveTo(x + 1, y + 2);
  ctx.lineTo(x + 15, y + 2);
  ctx.lineTo(x + 14, y + 10);
  ctx.quadraticCurveTo(x + 13, y + 15, x + 7.5, y + 15);
  ctx.quadraticCurveTo(x + 2, y + 15, x + 1, y + 10);
  ctx.closePath();
  ctx.stroke();

  // Cup handle
  ctx.beginPath();
  ctx.arc(x + 16, y + 6, 3.5, -Math.PI / 2, Math.PI / 2);
  ctx.stroke();

  // Steaming aroma
  ctx.beginPath();
  ctx.moveTo(x + 4, y - 1);
  ctx.quadraticCurveTo(x + 5.5, y - 3, x + 4.5, y - 5);
  ctx.moveTo(x + 9, y - 1);
  ctx.quadraticCurveTo(x + 10.5, y - 3, x + 9.5, y - 5);
  ctx.stroke();

  ctx.restore();
}

/**
 * Robust multi-method PDF download trigger designed specifically for browser iframe compatibility.
 * Performs direct Blob URL anchor download without triggering popup blocker.
 */
export function triggerPdfDownload(pdf: jsPDF, filename: string): PdfExportResult {
  const blob = pdf.output("blob");
  const url = URL.createObjectURL(blob);

  // 1. Direct Anchor Download Method (Safe in iframe without popup blocker)
  try {
    const a = document.createElement("a");
    a.style.display = "none";
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      if (document.body.contains(a)) {
        document.body.removeChild(a);
      }
    }, 1500);
  } catch (err) {
    console.warn("Direct anchor download failed, attempting jsPDF save fallback:", err);
    try {
      pdf.save(filename);
    } catch (saveErr) {
      console.warn("jsPDF save fallback also failed:", saveErr);
    }
  }

  return { blob, url, filename };
}

/**
 * 1. Export strictly the script with Furigana (.TXT)
 */
export function exportFuriganaOnlyTxt(pkg: StudyPackage): void {
  const cleanBracket = tokensToBracketText(
    parseFuriganaIntoTokens(pkg.furiganaScriptHtml || pkg.furiganaScriptText)
  );

  const content = [
    `# ${pkg.title || "Japanese Reading Script with Furigana"}`,
    "Source: Easy Japanese Café ☕",
    "",
    cleanBracket || pkg.furiganaScriptText,
  ].join("\n");

  const blob = new Blob(["\uFEFF" + content], {
    type: "text/plain;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${sanitizeFilename(pkg.title)}_Script_Furigana.txt`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/**
 * 2. Export full comprehensive study document as UTF-8 TXT / Markdown (English)
 */
export function exportStudyPackageAsTxt(pkg: StudyPackage): void {
  const cleanBracket = tokensToBracketText(
    parseFuriganaIntoTokens(pkg.furiganaScriptHtml || pkg.furiganaScriptText)
  );
  const vocabList = Array.isArray(pkg.vocabulary) ? pkg.vocabulary : [];
  const grammarList = Array.isArray(pkg.grammar) ? pkg.grammar : [];
  const translations = pkg.translations || { en: "", vi: "", id: "", ne: "", tl: "" };

  const lines: string[] = [
    "==================================================================",
    `☕ EASY JAPANESE CAFÉ — COMPREHENSIVE STUDY GUIDE (${pkg.title || "Lesson"})`,
    "==================================================================",
    "",
    "1. JAPANESE SCRIPT (WITH FURIGANA) / BÀI VIẾT KÈM FURIGANA:",
    "------------------------------------------------------------------",
    cleanBracket || pkg.furiganaScriptText,
    "",
    "2. TRANSLATIONS: ENGLISH & VIETNAMESE / BẢN DỊCH: ANH - VIỆT:",
    "------------------------------------------------------------------",
    "[🇬🇧 English Translation]:",
    translations.en || "(Not available)",
    "",
    "[🇻🇳 Vietnamese Translation / Bản dịch Tiếng Việt]:",
    translations.vi || "(Chưa có)",
    "",
    `3. CORE VOCABULARY (${vocabList.length} WORDS / TỪ VỰNG TRỌNG TÂM):`,
    "------------------------------------------------------------------",
    ...vocabList.map(
      (v, i) =>
        `${String(i + 1).padStart(2, "0")}. ${v.kanji || ""} (${v.reading || ""}${v.romaji ? ` · ${v.romaji}` : ""}) : ${v.english || ""} [${v.vietnamese || ""}]`
    ),
    "",
    "4. ALL GRAMMAR STRUCTURES & JLPT LEVELS / TOÀN BỘ NGỮ PHÁP KÈM TRÌNH ĐỘ JLPT:",
    "------------------------------------------------------------------",
    ...grammarList.flatMap((g, i) => [
      `[Structure ${i + 1}] ${g.pattern || ""}${g.jlptLevel ? `  [JLPT ${g.jlptLevel.toUpperCase().replace("JLPT", "").trim()}]` : ""}`,
      `    JLPT Level      : ${g.jlptLevel || "N/A"}`,
      `    English Meaning : ${g.meaningEn || ""}`,
      `    Vietnamese      : ${g.meaningVi || ""}`,
      `    Explanation     : ${g.explanation || ""}`,
      g.exampleFromScript ? `    Script Example  : ${g.exampleFromScript}` : "",
      ...(Array.isArray(g.examples) && g.examples.length > 0
        ? [
            "    5 Illustrative Examples / 5 Ví dụ minh họa:",
            ...g.examples.map(
              (ex, eIdx) =>
                `      [Ex ${eIdx + 1}] ${ex.japanese}\n             EN: ${ex.english}\n             VI: ${ex.vietnamese}`
            ),
          ]
        : []),
      "",
    ]),
    "==================================================================",
    "☕️ Easy Japanese Café — Slow & Clear Japanese Learning Studio",
  ];

  const blob = new Blob(["\uFEFF" + lines.join("\n")], {
    type: "text/plain;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${sanitizeFilename(pkg.title)}_Study_Guide.txt`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/**
 * 3. Export complete beautifully-styled HTML document with native <ruby> tags (English & Vietnamese)
 */
export function exportStudyPackageAsHtml(pkg: StudyPackage): void {
  const vocabList = Array.isArray(pkg.vocabulary) ? pkg.vocabulary : [];
  const grammarList = Array.isArray(pkg.grammar) ? pkg.grammar : [];
  const translations = pkg.translations || { en: "", vi: "", id: "", ne: "", tl: "" };

  const cleanHtml = tokensToHtml(
    parseFuriganaIntoTokens(pkg.furiganaScriptHtml || pkg.furiganaScriptText)
  );

  const vocabRows = vocabList
    .map(
      (v, idx) => `
      <tr>
        <td style="padding: 8px 12px; border-bottom: 1px solid #e2e8f0; font-weight: 600; color: #1e293b;">
          ${idx + 1}. ${v.kanji || ""}
        </td>
        <td style="padding: 8px 12px; border-bottom: 1px solid #e2e8f0; color: #b45309; font-weight: 500;">
          ${v.reading || ""} ${v.romaji ? `<span style="color:#64748b; font-size:11px;">(${v.romaji})</span>` : ""}
        </td>
        <td style="padding: 8px 12px; border-bottom: 1px solid #e2e8f0; color: #0f172a; font-weight: 600;">
          ${v.english || ""}
        </td>
        <td style="padding: 8px 12px; border-bottom: 1px solid #e2e8f0; color: #475569;">
          ${v.vietnamese || ""}
        </td>
      </tr>`
    )
    .join("");

  const grammarCards = grammarList
    .map(
      (g, idx) => `
      <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-left: 4px solid #f59e0b; border-radius: 8px; padding: 14px 16px; margin-bottom: 16px;">
        <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 6px;">
          <h4 style="margin: 0; font-size: 16px; color: #0f172a; font-weight: 700;">
            ${idx + 1}. ${g.pattern || ""}
          </h4>
          <div style="display: flex; align-items: center; gap: 6px;">
            ${
              g.jlptLevel
                ? `<span style="font-size: 12px; background: #e0e7ff; color: #3730a3; padding: 2px 8px; border-radius: 4px; font-weight: 700; border: 1px solid #c7d2fe;">
                    JLPT ${g.jlptLevel.toUpperCase().replace("JLPT", "").trim()}
                  </span>`
                : ""
            }
            <span style="font-size: 12px; background: #fef3c7; color: #92400e; padding: 2px 8px; border-radius: 4px; font-weight: 600;">
              Grammar Point
            </span>
          </div>
        </div>
        <p style="margin: 4px 0 6px; font-size: 13px; color: #0f172a; font-weight: 600;">
          <strong>JLPT:</strong> <span style="color: #4338ca; font-weight: 700;">${g.jlptLevel || "N/A"}</span> &nbsp;|&nbsp; <strong>Meaning:</strong> ${g.meaningEn || ""} <span style="color:#64748b; font-weight:400;">(VI: ${g.meaningVi || ""})</span>
        </p>
        <p style="margin: 4px 0; font-size: 13px; color: #475569; line-height: 1.5;">
          ${g.explanation || ""}
        </p>
        ${
          g.exampleFromScript
            ? `<div style="margin-top: 8px; padding: 8px 12px; background: #ffffff; border: 1px dashed #cbd5e1; border-radius: 6px; font-size: 13px; color: #0f172a;">
                 <strong>Example from script:</strong> "${g.exampleFromScript}"
               </div>`
            : ""
        }
        ${
          Array.isArray(g.examples) && g.examples.length > 0
            ? `<div style="margin-top: 12px;">
                 <h5 style="margin: 0 0 8px 0; font-size: 13px; color: #b45309; font-weight: 700; text-transform: uppercase;">
                   5 Illustrative Examples / 5 Ví Dụ Minh Họa:
                 </h5>
                 <div style="display: flex; flex-direction: column; gap: 8px;">
                   ${g.examples
                     .map(
                       (ex, eIdx) => `
                     <div style="background: #ffffff; border: 1px solid #e2e8f0; border-radius: 6px; padding: 8px 12px; font-size: 13px;">
                       <div style="font-weight: 700; color: #0f172a;">
                         <span style="color: #d97706; margin-right: 6px;">[Ex ${eIdx + 1}]</span>${ex.japanese}
                       </div>
                       <div style="color: #475569; margin-top: 2px; font-size: 12px;">🇬🇧 ${ex.english}</div>
                       <div style="color: #64748b; margin-top: 1px; font-size: 12px;">🇻🇳 ${ex.vietnamese}</div>
                     </div>`
                     )
                     .join("")}
                 </div>
               </div>`
            : ""
        }
      </div>`
    )
    .join("");

  const htmlContent = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>${pkg.title || "Lesson"} — Easy Japanese Café Study Guide</title>
  <style>
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Hiragino Sans", "Noto Sans JP", sans-serif;
      line-height: 1.8;
      color: #1e293b;
      max-width: 860px;
      margin: 40px auto;
      padding: 0 24px;
      background-color: #ffffff;
    }
    h1 {
      font-size: 24px;
      color: #0f172a;
      border-bottom: 2px solid #f59e0b;
      padding-bottom: 10px;
      margin-bottom: 24px;
    }
    h2 {
      font-size: 18px;
      color: #0f172a;
      background: #f1f5f9;
      padding: 8px 14px;
      border-radius: 6px;
      margin-top: 32px;
      margin-bottom: 16px;
      border-left: 4px solid #f59e0b;
    }
    .ruby-script {
      font-size: 20px;
      line-height: 2.6;
      background: #fdfaf3;
      border: 1px solid #fef3c7;
      border-radius: 8px;
      padding: 20px 24px;
      margin-bottom: 24px;
      color: #0f172a;
    }
    ruby {
      ruby-align: center;
      ruby-position: over;
    }
    rt {
      font-size: 11px;
      color: #b45309;
      font-weight: 600;
      user-select: none;
    }
    .translations-grid {
      display: grid;
      grid-template-columns: 1fr;
      gap: 16px;
      margin-bottom: 24px;
    }
    .trans-box {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      padding: 14px 18px;
    }
    .trans-box h4 {
      margin: 0 0 6px 0;
      font-size: 13px;
      color: #475569;
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }
    .trans-box p {
      margin: 0;
      font-size: 14px;
      color: #1e293b;
      white-space: pre-line;
      line-height: 1.6;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      font-size: 13px;
      margin-top: 8px;
    }
    th {
      background: #f1f5f9;
      padding: 10px 12px;
      font-weight: 700;
      color: #475569;
      text-align: left;
      border-bottom: 2px solid #cbd5e1;
    }
    .footer {
      margin-top: 48px;
      border-top: 1px solid #e2e8f0;
      padding-top: 16px;
      font-size: 12px;
      color: #94a3b8;
      text-align: center;
    }
  </style>
</head>
<body>
  <h1>${pkg.title || "Japanese Lesson"} — KoeStudio Japanese Study Guide</h1>

  <h2>1. Japanese Script (with Furigana)</h2>
  <div class="ruby-script">
    ${cleanHtml || pkg.furiganaScriptHtml}
  </div>

  <h2>2. Multilingual Translations (5 Languages)</h2>
  <div class="translations-grid">
    <div class="trans-box">
      <h4>🇬🇧 English</h4>
      <p>${translations.en || ""}</p>
    </div>
    <div class="trans-box">
      <h4>🇻🇳 Vietnamese (Tiếng Việt)</h4>
      <p>${translations.vi || ""}</p>
    </div>
    <div class="trans-box">
      <h4>🇮🇩 Indonesian (Bahasa Indonesia)</h4>
      <p>${translations.id || ""}</p>
    </div>
    <div class="trans-box">
      <h4>🇳🇵 Nepali (नेपाली)</h4>
      <p>${translations.ne || ""}</p>
    </div>
    <div class="trans-box">
      <h4>🇵🇭 Filipino (Tagalog)</h4>
      <p>${translations.tl || ""}</p>
    </div>
  </div>

  <h2>3. Core Vocabulary (Japanese – English)</h2>
  <table>
    <thead>
      <tr>
        <th style="width: 25%;">Word (Kanji)</th>
        <th style="width: 25%;">Reading (Kana/Romaji)</th>
        <th style="width: 30%;">English Meaning</th>
        <th style="width: 20%;">Vietnamese</th>
      </tr>
    </thead>
    <tbody>
      ${vocabRows}
    </tbody>
  </table>

  <h2>4. Key Grammar Points</h2>
  <div>
    ${grammarCards}
  </div>

  <div class="footer">
    ☕️ Easy Japanese Café — Slow & Clear Japanese Learning Studio
  </div>
</body>
</html>`;

  const blob = new Blob([htmlContent], { type: "text/html;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${sanitizeFilename(pkg.title)}_Study_Guide.html`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/**
 * 4. DEDICATED PDF: CHỈ XUẤT SCRIPT CÓ FURIGANA (.PDF)
 */
export async function exportFuriganaOnlyPdf(pkg: StudyPackage): Promise<PdfExportResult> {
  if (typeof document !== "undefined" && document.fonts && document.fonts.ready) {
    try {
      await Promise.race([
        document.fonts.ready,
        new Promise((resolve) => setTimeout(resolve, 800)),
      ]);
    } catch {
      // ignore
    }
  }

  const PAGE_WIDTH = 1588;
  const PAGE_HEIGHT = 2246;
  const MARGIN_X = 110;
  const MARGIN_TOP = 110;
  const MARGIN_BOTTOM = 120;
  const CONTENT_WIDTH = PAGE_WIDTH - MARGIN_X * 2;

  const pdf = new jsPDF({
    orientation: "portrait",
    unit: "pt",
    format: "a4",
  });

  const a4WidthPt = pdf.internal.pageSize.getWidth();
  const a4HeightPt = pdf.internal.pageSize.getHeight();

  const createPageCanvas = () => {
    const canvas = document.createElement("canvas");
    canvas.width = PAGE_WIDTH;
    canvas.height = PAGE_HEIGHT;
    const ctx = canvas.getContext("2d")!;

    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, PAGE_WIDTH, PAGE_HEIGHT);

    // Amber top banner
    ctx.fillStyle = "#F59E0B";
    ctx.fillRect(0, 0, PAGE_WIDTH, 12);

    return { canvas, ctx };
  };

  const pages: HTMLCanvasElement[] = [];
  let { canvas, ctx } = createPageCanvas();
  let cursorY = MARGIN_TOP;

  const checkPageBreak = (neededHeight: number) => {
    if (cursorY + neededHeight > PAGE_HEIGHT - MARGIN_BOTTOM) {
      pages.push(canvas);
      const next = createPageCanvas();
      canvas = next.canvas;
      ctx = next.ctx;
      cursorY = MARGIN_TOP;
      return true;
    }
    return false;
  };

  // Header Cover with Studio Emblem
  drawStudioBadge(ctx, MARGIN_X, cursorY - 14, "#D97706");

  ctx.fillStyle = "#D97706";
  ctx.font = "700 20px 'JetBrains Mono', 'Plus Jakarta Sans', monospace";
  ctx.fillText("EASY JAPANESE CAFÉ — JAPANESE READING SCRIPT (WITH FURIGANA)", MARGIN_X + 32, cursorY);
  cursorY += 40;

  // Title
  ctx.fillStyle = "#0F172A";
  ctx.font = "700 38px 'Noto Sans JP', 'Plus Jakarta Sans', sans-serif";
  const titleLines = wrapTextForCanvas(ctx, pkg.title || "Japanese Lesson Script", CONTENT_WIDTH);
  for (const tl of titleLines) {
    ctx.fillText(tl, MARGIN_X, cursorY);
    cursorY += 50;
  }

  // Subtitle in English
  const dateStr = new Date().toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
  ctx.fillStyle = "#64748B";
  ctx.font = "500 20px 'Plus Jakarta Sans', sans-serif";
  ctx.fillText(
    `Dedicated Furigana Reading Script · 0.8x Slow & Clear Cadence · ${dateStr}`,
    MARGIN_X,
    cursorY
  );
  cursorY += 28;

  // Divider
  ctx.strokeStyle = "#E2E8F0";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(MARGIN_X, cursorY);
  ctx.lineTo(PAGE_WIDTH - MARGIN_X, cursorY);
  ctx.stroke();
  cursorY += 44;

  // Parse Furigana lines into tokens with automatic Furigana injection
  const rawScript = pkg.furiganaScriptHtml || pkg.furiganaScriptText || "";
  const annotatedScript = injectFuriganaIntoText(rawScript);
  const sentenceTokenList = parseFuriganaIntoTokens(annotatedScript);

  const SCRIPT_CONTENT_WIDTH = CONTENT_WIDTH - 65;

  sentenceTokenList.forEach((tokens, idx) => {
    const sentenceH = measureRubySentenceHeight(
      ctx,
      tokens,
      SCRIPT_CONTENT_WIDTH,
      28,
      14,
      60
    );

    checkPageBreak(sentenceH + 20);

    // Sentence number in amber JetBrains Mono
    ctx.fillStyle = "#D97706";
    ctx.font = "700 24px 'JetBrains Mono', monospace";
    ctx.fillText(`${String(idx + 1).padStart(2, "0")}.`, MARGIN_X, cursorY + 42);

    // Draw True Ruby Sentence
    cursorY = drawRubySentence(
      ctx,
      tokens,
      MARGIN_X + 60,
      cursorY,
      SCRIPT_CONTENT_WIDTH,
      28,
      14,
      60
    );

    // Subtle sentence divider
    ctx.strokeStyle = "#F1F5F9";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(MARGIN_X + 60, cursorY - 6);
    ctx.lineTo(PAGE_WIDTH - MARGIN_X, cursorY - 6);
    ctx.stroke();
    cursorY += 16;
  });

  pages.push(canvas);

  // Assemble PDF with page numbering & Credit: ☕️ Easy Japanese Café
  const totalPages = pages.length;
  pages.forEach((pageCanvas, idx) => {
    const pCtx = pageCanvas.getContext("2d")!;
    
    // Credit at page footer: ☕️ Easy Japanese Café
    pCtx.fillStyle = "#64748B";
    pCtx.font = "600 20px 'Apple Color Emoji', 'Segoe UI Emoji', 'Noto Color Emoji', 'Plus Jakarta Sans', sans-serif";
    pCtx.fillText(
      "☕️ Easy Japanese Café",
      MARGIN_X,
      PAGE_HEIGHT - 50
    );

    const pageNumText = `Page ${idx + 1} of ${totalPages}`;
    const pWidth = pCtx.measureText(pageNumText).width;
    pCtx.fillStyle = "#94A3B8";
    pCtx.font = "500 20px 'Plus Jakarta Sans', sans-serif";
    pCtx.fillText(pageNumText, PAGE_WIDTH - MARGIN_X - pWidth, PAGE_HEIGHT - 50);

    if (idx > 0) {
      pdf.addPage();
    }
    const imgData = pageCanvas.toDataURL("image/jpeg", 0.96);
    pdf.addImage(imgData, "JPEG", 0, 0, a4WidthPt, a4HeightPt);
  });

  const filename = `${sanitizeFilename(pkg.title)}_Script_Furigana.pdf`;
  return triggerPdfDownload(pdf, filename);
}

/**
 * 5. FULL STUDY PACKAGE PRINT-READY A4 PDF FILE (.PDF)
 */
export async function exportStudyPackageAsPdf(pkg: StudyPackage): Promise<PdfExportResult> {
  if (typeof document !== "undefined" && document.fonts && document.fonts.ready) {
    try {
      await Promise.race([
        document.fonts.ready,
        new Promise((resolve) => setTimeout(resolve, 800)),
      ]);
    } catch {
      // ignore
    }
  }

  const vocabList = Array.isArray(pkg.vocabulary) ? pkg.vocabulary : [];
  const translations = pkg.translations || { en: "", vi: "", id: "", ne: "", tl: "" };

  const PAGE_WIDTH = 1588;
  const PAGE_HEIGHT = 2246;
  const MARGIN_X = 110;
  const MARGIN_TOP = 110;
  const MARGIN_BOTTOM = 120;
  const CONTENT_WIDTH = PAGE_WIDTH - MARGIN_X * 2;

  const pdf = new jsPDF({
    orientation: "portrait",
    unit: "pt",
    format: "a4",
  });

  const a4WidthPt = pdf.internal.pageSize.getWidth();
  const a4HeightPt = pdf.internal.pageSize.getHeight();

  const createPageCanvas = () => {
    const canvas = document.createElement("canvas");
    canvas.width = PAGE_WIDTH;
    canvas.height = PAGE_HEIGHT;
    const ctx = canvas.getContext("2d")!;

    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, PAGE_WIDTH, PAGE_HEIGHT);

    // Gold accent bar on top of page
    ctx.fillStyle = "#F59E0B";
    ctx.fillRect(0, 0, PAGE_WIDTH, 12);

    return { canvas, ctx };
  };

  const pages: HTMLCanvasElement[] = [];
  let { canvas, ctx } = createPageCanvas();
  let cursorY = MARGIN_TOP;

  const checkPageBreak = (neededHeight: number) => {
    if (cursorY + neededHeight > PAGE_HEIGHT - MARGIN_BOTTOM) {
      pages.push(canvas);
      const next = createPageCanvas();
      canvas = next.canvas;
      ctx = next.ctx;
      cursorY = MARGIN_TOP;
      return true;
    }
    return false;
  };

  const drawSectionHeader = (title: string, badge?: string) => {
    checkPageBreak(70);
    ctx.fillStyle = "#F1F5F9";
    ctx.fillRect(MARGIN_X, cursorY, CONTENT_WIDTH, 44);

    ctx.fillStyle = "#F59E0B";
    ctx.fillRect(MARGIN_X, cursorY, 6, 44);

    ctx.fillStyle = "#0F172A";
    ctx.font = "700 24px 'Plus Jakarta Sans', 'Noto Sans JP', sans-serif";
    ctx.fillText(title, MARGIN_X + 20, cursorY + 30);

    if (badge) {
      ctx.fillStyle = "#64748B";
      ctx.font = "600 18px 'Plus Jakarta Sans', sans-serif";
      const bw = ctx.measureText(badge).width;
      ctx.fillText(badge, PAGE_WIDTH - MARGIN_X - bw - 15, cursorY + 29);
    }
    cursorY += 64;
  };

  // --- COVER / HEADER ON PAGE 1 WITH STUDIO EMBLEM ---
  drawStudioBadge(ctx, MARGIN_X, cursorY - 14, "#D97706");

  ctx.fillStyle = "#D97706";
  ctx.font = "700 20px 'JetBrains Mono', 'Plus Jakarta Sans', monospace";
  ctx.fillText("EASY JAPANESE CAFÉ — COMPREHENSIVE STUDY GUIDE & SCRIPT", MARGIN_X + 32, cursorY);
  cursorY += 40;

  // Title
  ctx.fillStyle = "#0F172A";
  ctx.font = "700 38px 'Noto Sans JP', 'Plus Jakarta Sans', sans-serif";
  const titleLines = wrapTextForCanvas(ctx, pkg.title || "Japanese Lesson Script", CONTENT_WIDTH);
  for (const tl of titleLines) {
    ctx.fillText(tl, MARGIN_X, cursorY);
    cursorY += 50;
  }

  // Subtitle / Date in English
  const dateStr = new Date().toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
  ctx.fillStyle = "#64748B";
  ctx.font = "500 20px 'Plus Jakarta Sans', sans-serif";
  ctx.fillText(
    `Multilingual Translations (5 Languages) · ${vocabList.length} Core Vocabulary Words · ${dateStr}`,
    MARGIN_X,
    cursorY
  );
  cursorY += 28;

  // Thin line
  ctx.strokeStyle = "#E2E8F0";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(MARGIN_X, cursorY);
  ctx.lineTo(PAGE_WIDTH - MARGIN_X, cursorY);
  ctx.stroke();
  cursorY += 44;

  // ==========================================
  // SECTION 1: JAPANESE SCRIPT WITH FURIGANA
  // ==========================================
  drawSectionHeader("1. JAPANESE SCRIPT (WITH FURIGANA)", "NATIVE RUBY ANNOTATION");

  const rawScript = pkg.furiganaScriptHtml || pkg.furiganaScriptText || "";
  const annotatedScript = injectFuriganaIntoText(rawScript);
  const sentenceTokenList = parseFuriganaIntoTokens(annotatedScript);

  const SCRIPT_WIDTH = CONTENT_WIDTH - 65;

  sentenceTokenList.forEach((tokens, idx) => {
    const sentenceH = measureRubySentenceHeight(
      ctx,
      tokens,
      SCRIPT_WIDTH,
      26,
      13,
      56
    );

    checkPageBreak(sentenceH + 16);

    // Sentence Number
    ctx.fillStyle = "#D97706";
    ctx.font = "700 22px 'JetBrains Mono', monospace";
    ctx.fillText(`${String(idx + 1).padStart(2, "0")}.`, MARGIN_X, cursorY + 40);

    // Draw Ruby sentence
    cursorY = drawRubySentence(
      ctx,
      tokens,
      MARGIN_X + 60,
      cursorY,
      SCRIPT_WIDTH,
      26,
      13,
      56
    );

    // Light divider
    ctx.strokeStyle = "#F1F5F9";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(MARGIN_X + 60, cursorY - 8);
    ctx.lineTo(PAGE_WIDTH - MARGIN_X, cursorY - 8);
    ctx.stroke();
    cursorY += 14;
  });
  cursorY += 28;

  // ==========================================
  // SECTION 2: TRANSLATIONS (ENGLISH & VIETNAMESE - NUMBERED SENTENCES)
  // ==========================================
  drawSectionHeader("2. TRANSLATIONS: ENGLISH & VIETNAMESE", "BẢN DỊCH: ANH - VIỆT (TỪNG CÂU)");

  const translationItems = [
    { label: "🇬🇧 English Translation (Numbered Sentences)", text: translations.en },
    { label: "🇻🇳 Vietnamese Translation (Bản Dịch Đánh Số Từng Câu)", text: translations.vi },
  ];

  for (const trans of translationItems) {
    if (!trans.text) continue;

    const sentences = splitNumberedTranslation(trans.text);

    // Section sub-header banner
    checkPageBreak(50);
    ctx.fillStyle = "#F8FAFC";
    ctx.fillRect(MARGIN_X, cursorY, CONTENT_WIDTH, 42);
    ctx.strokeStyle = "#CBD5E1";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(MARGIN_X, cursorY, CONTENT_WIDTH, 42);

    ctx.fillStyle = "#0F172A";
    ctx.font = "700 20px 'Plus Jakarta Sans', sans-serif";
    ctx.fillText(trans.label, MARGIN_X + 18, cursorY + 28);
    cursorY += 54;

    // Render each sentence with index badge [01], [02]...
    for (const item of sentences) {
      const numLabel = `[${String(item.index).padStart(2, "0")}]`;
      const numColW = 60;
      const textColW = CONTENT_WIDTH - numColW - 24;

      ctx.font = "400 20px 'Plus Jakarta Sans', 'Noto Sans JP', sans-serif";
      const wrapped = wrapTextForCanvas(ctx, item.text, textColW);
      const rowHeight = Math.max(wrapped.length * 30 + 14, 40);

      checkPageBreak(rowHeight + 8);

      // Amber sentence index number
      ctx.fillStyle = "#D97706";
      ctx.font = "700 18px 'JetBrains Mono', monospace";
      ctx.fillText(numLabel, MARGIN_X + 12, cursorY + 22);

      // Translation text in crisp dark slate
      ctx.fillStyle = "#1E293B";
      ctx.font = "400 20px 'Plus Jakarta Sans', 'Noto Sans JP', sans-serif";
      let lineY = cursorY + 22;
      for (const line of wrapped) {
        ctx.fillText(line, MARGIN_X + numColW + 12, lineY);
        lineY += 30;
      }

      // Subtle sentence divider
      ctx.strokeStyle = "#F1F5F9";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(MARGIN_X + 12, cursorY + rowHeight - 2);
      ctx.lineTo(PAGE_WIDTH - MARGIN_X - 12, cursorY + rowHeight - 2);
      ctx.stroke();

      cursorY += rowHeight;
    }

    cursorY += 24;
  }
  cursorY += 12;

  // ==========================================
  // SECTION 3: CORE VOCABULARY (10–20 KEY WORDS)
  // ==========================================
  drawSectionHeader(`3. CORE VOCABULARY (${vocabList.length} KEY WORDS)`, "TỪ VỰNG TRỌNG TÂM");

  const tableHeaderHeight = 44;
  checkPageBreak(tableHeaderHeight + 60);

  ctx.fillStyle = "#0F172A";
  ctx.fillRect(MARGIN_X, cursorY, CONTENT_WIDTH, tableHeaderHeight);

  ctx.fillStyle = "#FFFFFF";
  ctx.font = "700 18px 'Plus Jakarta Sans', sans-serif";
  ctx.fillText("#", MARGIN_X + 15, cursorY + 28);
  ctx.fillText("Kanji / Word", MARGIN_X + 60, cursorY + 28);
  ctx.fillText("Reading (Kana)", MARGIN_X + 320, cursorY + 28);
  ctx.fillText("English Meaning", MARGIN_X + 650, cursorY + 28);
  ctx.fillText("Vietnamese Reference", MARGIN_X + 1050, cursorY + 28);
  cursorY += tableHeaderHeight;

  vocabList.forEach((v, idx) => {
    checkPageBreak(46);

    ctx.fillStyle = idx % 2 === 0 ? "#FFFFFF" : "#F8FAFC";
    ctx.fillRect(MARGIN_X, cursorY, CONTENT_WIDTH, 44);

    ctx.strokeStyle = "#E2E8F0";
    ctx.lineWidth = 1;
    ctx.strokeRect(MARGIN_X, cursorY, CONTENT_WIDTH, 44);

    // Number
    ctx.fillStyle = "#94A3B8";
    ctx.font = "500 17px 'JetBrains Mono', monospace";
    ctx.fillText(String(idx + 1).padStart(2, "0"), MARGIN_X + 15, cursorY + 28);

    // Kanji
    ctx.fillStyle = "#0F172A";
    ctx.font = "700 21px 'Noto Sans JP', sans-serif";
    ctx.fillText(String(v.kanji || ""), MARGIN_X + 60, cursorY + 28);

    // Reading
    ctx.fillStyle = "#B45309";
    ctx.font = "500 19px 'Noto Sans JP', sans-serif";
    ctx.fillText(`${v.reading || ""}${v.romaji ? ` (${v.romaji})` : ""}`, MARGIN_X + 320, cursorY + 28);

    // English
    ctx.fillStyle = "#0F172A";
    ctx.font = "600 19px 'Plus Jakarta Sans', sans-serif";
    const engStr = String(v.english || "");
    ctx.fillText(engStr.slice(0, 38), MARGIN_X + 650, cursorY + 28);

    // Vietnamese
    ctx.fillStyle = "#475569";
    ctx.font = "400 19px 'Plus Jakarta Sans', sans-serif";
    const viStr = String(v.vietnamese || "");
    ctx.fillText(viStr.slice(0, 32), MARGIN_X + 1050, cursorY + 28);

    cursorY += 44;
  });
  cursorY += 36;

  pages.push(canvas);

  // Add all pages to jsPDF with page numbering & Credit: ☕️ Easy Japanese Café
  const totalPages = pages.length;
  pages.forEach((pageCanvas, idx) => {
    const pCtx = pageCanvas.getContext("2d")!;
    
    // Credit at page footer: ☕️ Easy Japanese Café
    pCtx.fillStyle = "#64748B";
    pCtx.font = "600 20px 'Apple Color Emoji', 'Segoe UI Emoji', 'Noto Color Emoji', 'Plus Jakarta Sans', sans-serif";
    pCtx.fillText(
      "☕️ Easy Japanese Café",
      MARGIN_X,
      PAGE_HEIGHT - 50
    );

    const pageNumText = `Page ${idx + 1} of ${totalPages}`;
    const pWidth = pCtx.measureText(pageNumText).width;
    pCtx.fillStyle = "#94A3B8";
    pCtx.font = "500 20px 'Plus Jakarta Sans', sans-serif";
    pCtx.fillText(pageNumText, PAGE_WIDTH - MARGIN_X - pWidth, PAGE_HEIGHT - 50);

    if (idx > 0) {
      pdf.addPage();
    }
    const imgData = pageCanvas.toDataURL("image/jpeg", 0.96);
    pdf.addImage(imgData, "JPEG", 0, 0, a4WidthPt, a4HeightPt);
  });

  const filename = `${sanitizeFilename(pkg.title)}_Study_Guide.pdf`;
  return triggerPdfDownload(pdf, filename);
}
