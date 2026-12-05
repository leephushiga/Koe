import { DialoguePackage, DialogueTurn } from "../types/dialogue";

/**
 * Format dialogue as clean standard script text:
 * フー：おはようございます、田中さん。
 * 田中：おはようございます、フーさん。
 */
export function formatDialogueToPlainText(pkg: DialoguePackage, includeTranslation = false): string {
  const phuName = pkg.characters.find((c) => c.id === "Phu")?.name || "フー";
  const partnerName = pkg.characters.find((c) => c.id === "Partner")?.name || "相手";

  const lines: string[] = [
    `==================================================================`,
    `【${pkg.serialName}】第${pkg.episode}話：${pkg.title}`,
    `レベル: JLPT ${pkg.level} | 予定時間: ${pkg.duration_seconds}秒`,
    `場面: ${pkg.setting}`,
    `目標: ${pkg.goals}`,
    `登場人物: ${phuName}（ベトナム人・37歳・京都住まい） × ${partnerName}（${pkg.characters[1]?.role || "会話相手"}）`,
    `==================================================================`,
    "",
  ];

  for (const turn of pkg.dialogue) {
    const speakerName = turn.speaker === "Phu" ? phuName : partnerName;
    lines.push(`${speakerName}：${turn.text}`);
    if (includeTranslation && turn.translationVi) {
      lines.push(`   （${turn.translationVi}）`);
    }
  }

  lines.push("");
  lines.push(`==================================================================`);
  lines.push(`☕️ Easy Japanese Café — 毎日の日本語会話 (Daily Japanese Conversation)`);

  return lines.join("\n");
}

/**
 * Format dialogue text exclusively for Google TTS input (lines only, no labels, no technical brackets)
 */
export function formatDialogueForTtsText(pkg: DialoguePackage): string {
  return pkg.dialogue.map((turn) => turn.text.trim()).join("\n");
}

/**
 * Generate standard SRT subtitle content with precise timestamps
 */
export function formatDialogueToSrt(pkg: DialoguePackage): string {
  const phuName = pkg.characters.find((c) => c.id === "Phu")?.name || "フー";
  const partnerName = pkg.characters.find((c) => c.id === "Partner")?.name || "相手";

  const srtBlocks: string[] = [];
  let currentSec = 0;

  pkg.dialogue.forEach((turn, idx) => {
    const speakerName = turn.speaker === "Phu" ? phuName : partnerName;
    // Estimate or use real timing
    const startSec = turn.startSec ?? currentSec;
    const charCount = turn.text.length;
    const estDuration = Math.max(2.2, charCount * 0.22);
    const endSec = turn.endSec ?? startSec + estDuration;
    currentSec = endSec + 0.4;

    const startTimeFormatted = formatSecondsToSrtTime(startSec);
    const endTimeFormatted = formatSecondsToSrtTime(endSec);

    const srtText = `${speakerName}: ${turn.text}${turn.translationVi ? `\n${turn.translationVi}` : ""}`;

    srtBlocks.push(`${idx + 1}\n${startTimeFormatted} --> ${endTimeFormatted}\n${srtText}\n`);
  });

  return srtBlocks.join("\n");
}

function formatSecondsToSrtTime(totalSec: number): string {
  const hours = Math.floor(totalSec / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = Math.floor(totalSec % 60);
  const millis = Math.floor((totalSec % 1) * 1000);

  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")},${String(millis).padStart(3, "0")}`;
}

/**
 * Helper to trigger file download in browser
 */
export function downloadFile(content: string, filename: string, mimeType = "text/plain;charset=utf-8"): void {
  const blob = new Blob(["\uFEFF" + content], { type: mimeType });
  const url = URL.createObjectURL(blob);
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
    URL.revokeObjectURL(url);
  }, 1500);
}

/**
 * Helper to download WAV Blob
 */
export function downloadWavBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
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
    URL.revokeObjectURL(url);
  }, 1500);
}
