import React, { useState, useRef, useEffect } from "react";
import {
  FileText,
  ChevronDown,
  FileDown,
  Sparkles,
  BookOpen,
  Languages,
  RefreshCw,
  Globe,
  Layers,
  FileCode,
  CheckCircle,
  ExternalLink,
  Download,
  X,
  AlertCircle,
} from "lucide-react";
import {
  ScriptExportOptions,
  exportScriptAsTxt,
  exportScriptAsPdf,
} from "../utils/scriptExporter";
import { apiFetchJson, formatClientFetchError } from "../utils/apiFetch";
import {
  exportFuriganaOnlyTxt,
  exportFuriganaOnlyPdf,
  exportStudyPackageAsHtml,
  exportStudyPackageAsTxt,
  exportStudyPackageAsPdf,
  StudyPackage,
  PdfExportResult,
} from "../utils/studyPackageExporter";
import { ensureNumberedTranslation } from "../utils/furiganaNormalizer";
import { StudyPackageModal } from "./StudyPackageModal";

interface ScriptExportMenuProps {
  options: ScriptExportOptions;
  compact?: boolean;
}

export const ScriptExportMenu: React.FC<ScriptExportMenuProps> = ({
  options,
  compact = false,
}) => {
  const [open, setOpen] = useState(false);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [exportingLabel, setExportingLabel] = useState<string>("");
  const [showStudyModal, setShowStudyModal] = useState(false);
  const [downloadReady, setDownloadReady] = useState<{
    url: string;
    filename: string;
    title: string;
  } | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [cachedPackage, setCachedPackage] = useState<{
    key: string;
    pkg: StudyPackage;
  } | null>(null);

  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    if (open) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [open]);

  // Helper to fetch or get cached study package
  const getStudyPackage = async (): Promise<StudyPackage> => {
    const cacheKey = `${options.title}_${options.scriptText}`;
    if (cachedPackage && cachedPackage.key === cacheKey) {
      return cachedPackage.pkg;
    }

    try {
      const { res: response, data } = await apiFetchJson<any>("/api/script/study-package", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: options.scriptText,
          title: options.title || "Lesson Script",
        }),
      });

      if (!response.ok) {
        let errMessage = data?.error || "Không thể tạo bộ kịch bản và tài liệu.";
        if (typeof errMessage === "string" && (errMessage.includes("503") || errMessage.includes("high demand") || errMessage.includes("UNAVAILABLE"))) {
          errMessage = "Máy chủ AI hiện đang chịu tải cao tạm thời (503). Vui lòng thử lại sau vài giây.";
        }
        throw new Error(errMessage);
      }

      const pkg: StudyPackage = {
        title: data.title || options.title || "Lesson Script",
        furiganaScriptHtml: data.furiganaScriptHtml,
        furiganaScriptText: data.furiganaScriptText,
        translations: {
          en: ensureNumberedTranslation(data.translations?.en || ""),
          vi: ensureNumberedTranslation(data.translations?.vi || ""),
          id: ensureNumberedTranslation(data.translations?.id || ""),
          ne: ensureNumberedTranslation(data.translations?.ne || ""),
          tl: ensureNumberedTranslation(data.translations?.tl || ""),
        },
        vocabulary: data.vocabulary,
        grammar: data.grammar,
      };

      setCachedPackage({ key: cacheKey, pkg });
      return pkg;
    } catch (err: any) {
      let msg = formatClientFetchError(err, "Không thể kết nối.");
      if (typeof msg === "string" && (msg.includes("503") || msg.includes("high demand") || msg.includes("UNAVAILABLE"))) {
        msg = "Máy chủ AI hiện đang chịu tải cao tạm thời (503). Vui lòng thử lại sau vài giây hoặc chọn xuất kịch bản nhanh.";
      }
      throw new Error(msg);
    }
  };

  // 1-Click: Export Full Study Package as PDF (Furigana + 5 Translations + Vocab + Grammar)
  const handleExportFullPdf = async () => {
    setOpen(false);
    setIsExportingPdf(true);
    setExportingLabel("Đang tạo PDF trọn bộ...");
    setErrorMessage(null);
    try {
      const pkg = await getStudyPackage();
      const finalPkg: StudyPackage = {
        ...pkg,
        title: options.title || pkg.title || "Lesson Script",
      };
      const result = await exportStudyPackageAsPdf(finalPkg);
      setDownloadReady({
        url: result.url,
        filename: result.filename,
        title: `${options.title || "KoeStudio"} — Study Guide & Script (PDF)`,
      });
    } catch (err: any) {
      console.error("Full PDF export error:", err);
      setErrorMessage("Lỗi xuất PDF trọn bộ: " + (err.message || "Không thể kết nối."));
    } finally {
      setIsExportingPdf(false);
      setExportingLabel("");
    }
  };

  // 1-Click: Export ONLY Furigana Script as PDF (Guaranteed never to block even if AI translations are busy)
  const handleExportFuriganaOnlyPdf = async () => {
    setOpen(false);
    setIsExportingPdf(true);
    setExportingLabel("Đang tạo PDF Furigana...");
    setErrorMessage(null);
    try {
      let pkg: StudyPackage;
      try {
        pkg = await getStudyPackage();
      } catch (fallbackErr) {
        console.warn("Using local Furigana fallback for PDF export:", fallbackErr);
        pkg = {
          title: options.title || "Lesson Script",
          furiganaScriptHtml: "",
          furiganaScriptText: options.scriptText,
          translations: { en: "", vi: "", id: "", ne: "", tl: "" },
          vocabulary: [],
          grammar: [],
        };
      }
      const finalPkg: StudyPackage = {
        ...pkg,
        title: options.title || pkg.title || "Lesson Script",
        furiganaScriptText: pkg.furiganaScriptText || options.scriptText,
      };
      const result = await exportFuriganaOnlyPdf(finalPkg);
      setDownloadReady({
        url: result.url,
        filename: result.filename,
        title: `${options.title || "KoeStudio"} — Japanese Furigana Reading Script (PDF)`,
      });
    } catch (err: any) {
      console.error("Furigana PDF export error:", err);
      setErrorMessage("Lỗi xuất PDF Furigana: " + (err.message || "Không thể tạo file."));
    } finally {
      setIsExportingPdf(false);
      setExportingLabel("");
    }
  };

  // 1-Click: Export ONLY Furigana Script as TXT
  const handleQuickDownloadFuriganaOnlyTxt = async () => {
    setOpen(false);
    setIsExportingPdf(true);
    setExportingLabel("Đang xuất file text...");
    setErrorMessage(null);
    try {
      const pkg = await getStudyPackage();
      const finalPkg: StudyPackage = {
        ...pkg,
        title: options.title || pkg.title || "Lesson Script",
        furiganaScriptText: pkg.furiganaScriptText || options.scriptText,
      };
      exportFuriganaOnlyTxt(finalPkg);
    } catch (err: any) {
      setErrorMessage("Lỗi xuất file kịch bản: " + (err.message || "Không thể kết nối."));
    } finally {
      setIsExportingPdf(false);
      setExportingLabel("");
    }
  };

  const handleTxt = () => {
    setOpen(false);
    exportScriptAsTxt(options);
  };

  const handleRawPdf = async () => {
    setOpen(false);
    setIsExportingPdf(true);
    setExportingLabel("Đang tạo bản in...");
    setErrorMessage(null);
    try {
      const result = await exportScriptAsPdf(options);
      setDownloadReady({
        url: result.url,
        filename: result.filename,
        title: `${options.title || "KoeStudio"} — Listening Practice Script (PDF)`,
      });
    } catch (err: any) {
      setErrorMessage("Lỗi xuất PDF: " + (err.message || "Không thể tạo file."));
    } finally {
      setIsExportingPdf(false);
      setExportingLabel("");
    }
  };

  return (
    <>
      <div ref={menuRef} className="relative inline-block text-left">
        <button
          type="button"
          disabled={!options.scriptText?.trim() || isExportingPdf}
          onClick={() => setOpen((prev) => !prev)}
          className={
            compact
              ? "px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded transition-colors inline-flex items-center gap-1 text-xs cursor-pointer whitespace-nowrap disabled:opacity-50"
              : "px-3 py-1.5 bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 border border-amber-500/30 rounded-lg transition-colors inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap disabled:opacity-50 shadow-sm"
          }
          title="Xuất kịch bản Furigana, bản dịch 5 thứ tiếng và từ vựng dưới dạng PDF"
        >
          {isExportingPdf ? (
            <RefreshCw className="w-3.5 h-3.5 animate-spin text-amber-400 shrink-0" />
          ) : (
            <FileDown className="w-3.5 h-3.5 text-amber-400 shrink-0" />
          )}
          <span>{isExportingPdf ? exportingLabel || "Đang xử lý..." : "Xuất Kịch Bản (PDF)"}</span>
          <ChevronDown className="w-3 h-3 text-amber-400/80 shrink-0" />
        </button>

        {open && (
          <div className="absolute right-0 mt-1.5 w-80 rounded-xl bg-[#111722] border border-amber-500/40 shadow-2xl z-40 py-1.5 text-xs overflow-hidden">
            {/* PRIMARY OPTION 1: FULL PDF STUDY PACKAGE */}
            <div className="p-1 border-b border-slate-800">
              <button
                type="button"
                onClick={handleExportFullPdf}
                className="w-full p-2.5 text-left bg-amber-500/15 hover:bg-amber-500/25 text-slate-100 rounded-lg flex items-start gap-2.5 cursor-pointer transition-colors"
              >
                <FileDown className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <div className="font-bold text-amber-300 text-xs flex items-center justify-between">
                    <span>Xuất PDF Trọn Bộ (A4)</span>
                    <span className="text-[10px] bg-amber-500 text-slate-950 font-bold px-1.5 py-0.2 rounded ml-1">
                      PDF
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-300 mt-1 leading-snug">
                    1. Script Furigana · 2. Dịch 5 tiếng · 3. Từ vựng cốt lõi
                  </div>
                </div>
              </button>
            </div>

            {/* PRIMARY OPTION 2: FURIGANA-ONLY SCRIPT PDF */}
            <button
              type="button"
              onClick={handleExportFuriganaOnlyPdf}
              className="w-full px-3 py-2 text-left text-slate-200 hover:bg-slate-800 flex items-center justify-between gap-2 cursor-pointer transition-colors"
            >
              <div className="flex items-center gap-2">
                <BookOpen className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <div>
                  <div className="font-semibold text-slate-100">1. Chỉ xuất Script có Furigana</div>
                  <div className="text-[10px] text-slate-400">Phiên âm Ruby chuẩn in ấn luyện đọc</div>
                </div>
              </div>
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-800 text-amber-300 border border-slate-700">
                PDF
              </span>
            </button>

            {/* OPTION 3: OPEN INTERACTIVE STUDY PACKAGE MODAL */}
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                setShowStudyModal(true);
              }}
              className="w-full px-3 py-2 text-left text-slate-200 hover:bg-slate-800 flex items-center justify-between gap-2 cursor-pointer transition-colors"
            >
              <div className="flex items-center gap-2">
                <Sparkles className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                <div>
                  <div className="font-medium text-slate-200">Xem & Tùy Chọn Chi Tiết</div>
                  <div className="text-[10px] text-slate-400">Duyệt 4 tab, sao chép văn bản, xem 5 bản dịch</div>
                </div>
              </div>
              <span className="text-[10px] text-sky-400">Mở bảng →</span>
            </button>

            <div className="border-t border-slate-800 my-1" />

            {/* SECONDARY EXPORTS: TXT & WORD */}
            <button
              type="button"
              onClick={handleQuickDownloadFuriganaOnlyTxt}
              className="w-full px-3 py-1.5 text-left text-slate-300 hover:bg-slate-800 flex items-center justify-between gap-2 cursor-pointer transition-colors"
            >
              <div className="flex items-center gap-2">
                <FileText className="w-3.5 h-3.5 text-slate-400" />
                <span>Script Furigana dạng văn bản</span>
              </div>
              <span className="text-[10px] font-mono text-slate-500">.TXT</span>
            </button>

            <button
              type="button"
              onClick={handleRawPdf}
              className="w-full px-3 py-1.5 text-left text-slate-300 hover:bg-slate-800 flex items-center justify-between gap-2 cursor-pointer transition-colors"
            >
              <div className="flex items-center gap-2">
                <FileDown className="w-3.5 h-3.5 text-slate-400" />
                <span>Bản in kịch bản đơn giản</span>
              </div>
              <span className="text-[10px] font-mono text-slate-500">.PDF</span>
            </button>

            <button
              type="button"
              onClick={handleTxt}
              className="w-full px-3 py-1.5 text-left text-slate-300 hover:bg-slate-800 flex items-center justify-between gap-2 cursor-pointer transition-colors"
            >
              <div className="flex items-center gap-2">
                <FileCode className="w-3.5 h-3.5 text-slate-400" />
                <span>Kịch bản gốc (.TXT)</span>
              </div>
              <span className="text-[10px] font-mono text-slate-500">.TXT</span>
            </button>
          </div>
        )}
      </div>

      {/* FLOATING SUCCESS TOAST WITH GUARANTEED DIRECT USER CLICK DOWNLOAD */}
      {downloadReady && (
        <div className="fixed bottom-5 right-5 z-50 bg-[#111722] border border-amber-500/80 shadow-2xl rounded-2xl p-4 max-w-sm w-full animate-in fade-in slide-in-from-bottom-5">
          <div className="flex items-start justify-between gap-2 mb-2">
            <div className="flex items-center gap-2 text-amber-300 font-semibold text-xs">
              <CheckCircle className="w-4 h-4 text-emerald-400 shrink-0" />
              <span className="truncate">File PDF Đã Sẵn Sàng!</span>
            </div>
            <button
              type="button"
              onClick={() => setDownloadReady(null)}
              className="text-slate-400 hover:text-slate-100 p-0.5 rounded cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <p className="text-[11px] text-slate-300 leading-snug mb-3">
            Đã gửi lệnh tải file. Nếu trình duyệt của bạn chặn tự động tải, vui lòng bấm trực tiếp vào nút dưới đây để lưu file về máy:
          </p>

          <div className="flex items-center gap-2">
            <a
              href={downloadReady.url}
              download={downloadReady.filename}
              className="flex-1 py-2 px-3 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 shadow-md shadow-amber-500/20 transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Tải File PDF Về Máy</span>
            </a>
            <a
              href={downloadReady.url}
              target="_blank"
              rel="noopener noreferrer"
              className="py-2 px-3 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold rounded-xl flex items-center gap-1 border border-slate-700 transition-colors"
              title="Mở xem trên tab mới để xem hoặc in"
            >
              <ExternalLink className="w-3.5 h-3.5 text-slate-300" />
              <span>Xem / In</span>
            </a>
          </div>
        </div>
      )}

      {/* ERROR TOAST (Non-intrusive, no window.alert) */}
      {errorMessage && (
        <div className="fixed bottom-5 right-5 z-50 bg-[#1e1316] border border-rose-500/80 shadow-2xl rounded-2xl p-4 max-w-sm w-full">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2 text-rose-300 font-semibold text-xs">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
              <span>Thông Báo</span>
            </div>
            <button
              type="button"
              onClick={() => setErrorMessage(null)}
              className="text-slate-400 hover:text-slate-100 p-0.5 rounded cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <p className="text-xs text-rose-200 mt-1">{errorMessage}</p>
        </div>
      )}

      {/* Comprehensive Study Package Modal */}
      <StudyPackageModal
        isOpen={showStudyModal}
        onClose={() => setShowStudyModal(false)}
        scriptText={options.scriptText}
        scriptTitle={options.title}
      />
    </>
  );
};
