import { jsPDF } from "jspdf";
import {
  PronunciationRule,
  applyPronunciationRules,
} from "./japanesePronunciation";
import {
  triggerPdfDownload,
  PdfExportResult,
  drawRubySentence,
  measureRubySentenceHeight,
} from "./studyPackageExporter";
import {
  injectFuriganaIntoText,
  parseFuriganaLine,
} from "./furiganaNormalizer";

export interface ScriptExportOptions {
  title: string;
  scriptText: string;
  voiceProfileName: string;
  speedRatio: number;
  durationSeconds?: number;
  createdAt?: string;
  pronunciationRules?: PronunciationRule[];
}

function sanitizeFilename(name: string): string {
  return (
    name
      .replace(/[^\p{L}\p{N}_-]+/gu, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, 48) || "KoeStudio_Script"
  );
}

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
 * Exports the script as a clean UTF-8 .txt file in English
 */
export function exportScriptAsTxt(options: ScriptExportOptions): void {
  const {
    title,
    scriptText,
    voiceProfileName,
    speedRatio,
    durationSeconds,
    createdAt,
    pronunciationRules = [],
  } = options;

  const lines = scriptText
    .split(/\n+/)
    .map((l) => l.trim())
    .filter(Boolean);

  const dateStr =
    createdAt ||
    new Date().toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });

  const activeRules = pronunciationRules.filter((r) => r.enabled);

  const contentParts: string[] = [
    "==================================================================",
    `☕ EASY JAPANESE CAFÉ — LISTENING PRACTICE SCRIPT (${speedRatio.toFixed(1)}x)`,
    "==================================================================",
    `Title        : ${title || "Easy Japanese Café Recording"}`,
    `Voice        : ${voiceProfileName}`,
    `Pace         : ${speedRatio.toFixed(2)}x (Pitch-Preserved WSOLA)`,
    durationSeconds
      ? `Duration     : ${durationSeconds.toFixed(1)} seconds`
      : `Sentences    : ${lines.length}`,
    `Export Date  : ${dateStr}`,
    "------------------------------------------------------------------",
    "",
    "I. ORIGINAL SCRIPT CONTENT (SENTENCE-BY-SENTENCE):",
    "",
    ...lines.map((line, idx) => `${String(idx + 1).padStart(2, "0")}. ${line}`),
    "",
  ];

  if (activeRules.length > 0) {
    const phoneticFull = applyPronunciationRules(scriptText, activeRules);
    if (phoneticFull !== scriptText) {
      const phoneticLines = phoneticFull
        .split(/\n+/)
        .map((l) => l.trim())
        .filter(Boolean);

      contentParts.push(
        "------------------------------------------------------------------",
        "II. STANDARD KANA PRONUNCIATION GUIDE:",
        "   (Applied custom dictionary rules: e.g. 日本 -> にほん, 明日 -> あした)",
        "",
        ...phoneticLines.map(
          (line, idx) => `${String(idx + 1).padStart(2, "0")}. ${line}`
        ),
        ""
      );
    }
  }

  contentParts.push(
    "==================================================================",
    "☕ Easy Japanese Café — Slow & Clear Japanese Learning Studio"
  );

  const blob = new Blob(["\uFEFF" + contentParts.join("\n")], {
    type: "text/plain;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${sanitizeFilename(title)}_${speedRatio.toFixed(1)}x_Script.txt`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/**
 * Helper to wrap text on a Canvas 2D context
 */
function wrapTextForCanvas(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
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
 * Exports a high-resolution, print-ready A4 PDF in English with Easy Japanese Café credit
 */
export async function exportScriptAsPdf(
  options: ScriptExportOptions
): Promise<PdfExportResult> {
  const {
    title,
    scriptText,
    voiceProfileName,
    speedRatio,
    durationSeconds,
    createdAt,
    pronunciationRules = [],
  } = options;

  if (document.fonts && document.fonts.ready) {
    await document.fonts.ready.catch(() => {});
  }

  const sentences = scriptText
    .split(/\n+/)
    .map((l) => l.trim())
    .filter(Boolean);

  const activeRules = pronunciationRules.filter((r) => r.enabled);

  const PAGE_WIDTH = 1588;
  const PAGE_HEIGHT = 2246;
  const MARGIN_X = 110;
  const MARGIN_TOP = 120;
  const MARGIN_BOTTOM = 130;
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

    ctx.fillStyle = "#F59E0B";
    ctx.fillRect(0, 0, PAGE_WIDTH, 12);

    return { canvas, ctx };
  };

  const pages: HTMLCanvasElement[] = [];
  let { canvas, ctx } = createPageCanvas();
  let cursorY = MARGIN_TOP;

  // Draw Studio Emblem & Header on Page 1
  drawStudioBadge(ctx, MARGIN_X, cursorY - 14, "#D97706");

  ctx.fillStyle = "#D97706";
  ctx.font = "700 20px 'JetBrains Mono', 'Plus Jakarta Sans', monospace";
  ctx.fillText(
    `EASY JAPANESE CAFÉ — LISTENING SCRIPT (${speedRatio.toFixed(1)}x)`,
    MARGIN_X + 32,
    cursorY
  );
  cursorY += 46;

  // Main Title
  ctx.fillStyle = "#0F172A";
  ctx.font = "700 40px 'Noto Sans JP', 'Plus Jakarta Sans', sans-serif";
  const titleLines = wrapTextForCanvas(
    ctx,
    title || "Japanese Lesson Recording",
    CONTENT_WIDTH
  );
  for (const tLine of titleLines) {
    ctx.fillText(tLine, MARGIN_X, cursorY);
    cursorY += 52;
  }
  cursorY += 8;

  // Metadata row in English
  const dateStr =
    createdAt ||
    new Date().toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  const metaString = [
    `Voice: ${voiceProfileName}`,
    `Speed: ${speedRatio.toFixed(2)}x Slow & Clear`,
    durationSeconds
      ? `Duration: ${durationSeconds.toFixed(1)}s`
      : `${sentences.length} sentences`,
    `Date: ${dateStr}`,
  ].join("   ·   ");

  ctx.fillStyle = "#475569";
  ctx.font = "500 22px 'Plus Jakarta Sans', sans-serif";
  ctx.fillText(metaString, MARGIN_X, cursorY);
  cursorY += 32;

  // Divider line
  ctx.strokeStyle = "#E2E8F0";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(MARGIN_X, cursorY);
  ctx.lineTo(PAGE_WIDTH - MARGIN_X, cursorY);
  cursorY += 48;
  ctx.stroke();

  // Pronunciation Note Box if rules exist
  if (activeRules.length > 0) {
    ctx.fillStyle = "#FFFBEB";
    ctx.strokeStyle = "#FDE68A";
    ctx.lineWidth = 2;
    const ruleSummary = activeRules
      .map((r) => `${r.kanji} → ${r.reading}`)
      .join("   |   ");
    ctx.font = "500 22px 'Noto Sans JP', 'Plus Jakarta Sans', sans-serif";
    const ruleLines = wrapTextForCanvas(
      ctx,
      `Standard Reading Rules Applied:  ${ruleSummary}`,
      CONTENT_WIDTH - 48
    );
    const boxHeight = ruleLines.length * 34 + 32;

    ctx.fillRect(MARGIN_X, cursorY - 26, CONTENT_WIDTH, boxHeight);
    ctx.strokeRect(MARGIN_X, cursorY - 26, CONTENT_WIDTH, boxHeight);

    ctx.fillStyle = "#92400E";
    let ry = cursorY + 4;
    for (const rLine of ruleLines) {
      ctx.fillText(rLine, MARGIN_X + 24, ry);
      ry += 34;
    }
    cursorY += boxHeight + 32;
  }

  // Render numbered sentences with automatic Furigana injection & ruby annotations
  for (let i = 0; i < sentences.length; i++) {
    const lineText = sentences[i];
    const annotatedLine = injectFuriganaIntoText(lineText);
    const tokens = parseFuriganaLine(annotatedLine);
    const sentenceH = measureRubySentenceHeight(
      ctx,
      tokens,
      CONTENT_WIDTH - 75,
      28,
      14,
      58
    );

    const blockHeight = sentenceH + 20;

    // Check page break
    if (cursorY + blockHeight > PAGE_HEIGHT - MARGIN_BOTTOM) {
      pages.push(canvas);
      const next = createPageCanvas();
      canvas = next.canvas;
      ctx = next.ctx;
      cursorY = MARGIN_TOP;
    }

    // Sentence index number in amber JetBrains Mono
    ctx.fillStyle = "#D97706";
    ctx.font = "700 24px 'JetBrains Mono', monospace";
    ctx.fillText(
      `${String(i + 1).padStart(2, "0")}.`,
      MARGIN_X,
      cursorY + 40
    );

    // Main Japanese sentence with NATIVE RUBY FURIGANA ANNOTATIONS
    cursorY = drawRubySentence(
      ctx,
      tokens,
      MARGIN_X + 70,
      cursorY,
      CONTENT_WIDTH - 75,
      28,
      14,
      58
    );

    // Subtle row separator
    cursorY += 8;
    ctx.strokeStyle = "#F1F5F9";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(MARGIN_X + 70, cursorY);
    ctx.lineTo(PAGE_WIDTH - MARGIN_X, cursorY);
    ctx.stroke();
    cursorY += 24;
  }

  pages.push(canvas);

  // Draw page numbers and assemble into jsPDF with Credit: ☕️ Easy Japanese Café
  const totalPages = pages.length;
  pages.forEach((pageCanvas, idx) => {
    const pCtx = pageCanvas.getContext("2d")!;
    
    // Credit at page footer: ☕️ Easy Japanese Café
    pCtx.fillStyle = "#64748B";
    pCtx.font = "600 20px 'Apple Color Emoji', 'Segoe UI Emoji', 'Noto Color Emoji', 'Plus Jakarta Sans', sans-serif";
    pCtx.fillText(
      "☕️ Easy Japanese Café",
      MARGIN_X,
      PAGE_HEIGHT - 55
    );

    const pageLabel = `Page ${idx + 1} of ${totalPages}`;
    const labelWidth = pCtx.measureText(pageLabel).width;
    pCtx.fillStyle = "#94A3B8";
    pCtx.font = "500 20px 'Plus Jakarta Sans', sans-serif";
    pCtx.fillText(
      pageLabel,
      PAGE_WIDTH - MARGIN_X - labelWidth,
      PAGE_HEIGHT - 55
    );

    if (idx > 0) {
      pdf.addPage();
    }
    const imgData = pageCanvas.toDataURL("image/jpeg", 0.95);
    pdf.addImage(imgData, "JPEG", 0, 0, a4WidthPt, a4HeightPt);
  });

  const filename = `${sanitizeFilename(title)}_${speedRatio.toFixed(1)}x_Script.pdf`;
  return triggerPdfDownload(pdf, filename);
}
