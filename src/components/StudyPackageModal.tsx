import React, { useState, useEffect } from "react";
import {
  X,
  BookOpen,
  Languages,
  Layers,
  Sparkles,
  Download,
  Copy,
  Check,
  RefreshCw,
  FileText,
  FileCode,
  Globe,
  FileDown,
  CheckCircle,
  ExternalLink,
} from "lucide-react";
import {
  StudyPackage,
  exportFuriganaOnlyTxt,
  exportFuriganaOnlyPdf,
  exportStudyPackageAsTxt,
  exportStudyPackageAsHtml,
  exportStudyPackageAsPdf,
} from "../utils/studyPackageExporter";
import { apiFetchJson, formatClientFetchError } from "../utils/apiFetch";
import {
  parseFuriganaIntoTokens,
  tokensToHtml,
  tokensToBracketText,
  ensureNumberedTranslation,
  splitNumberedTranslation,
} from "../utils/furiganaNormalizer";

interface StudyPackageModalProps {
  isOpen: boolean;
  onClose: () => void;
  scriptText: string;
  scriptTitle: string;
}

export const StudyPackageModal: React.FC<StudyPackageModalProps> = ({
  isOpen,
  onClose,
  scriptText,
  scriptTitle,
}) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pkg, setPkg] = useState<StudyPackage | null>(null);
  const [activeTab, setActiveTab] = useState<"furigana" | "translations" | "vocab" | "grammar">("furigana");
  const [selectedLang, setSelectedLang] = useState<"en" | "vi" | "id" | "ne" | "tl">("vi");
  const [furiganaMode, setFuriganaMode] = useState<"ruby" | "brackets">("ruby");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [pdfLabel, setPdfLabel] = useState<string>("");
  const [downloadReady, setDownloadReady] = useState<{
    url: string;
    filename: string;
    title: string;
  } | null>(null);

  useEffect(() => {
    if (isOpen && scriptText?.trim()) {
      fetchStudyPackage();
    }
  }, [isOpen, scriptText]);

  const fetchStudyPackage = async () => {
    setLoading(true);
    setError(null);
    try {
      const { res: response, data } = await apiFetchJson<any>("/api/script/study-package", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: scriptText,
          title: scriptTitle || "Bài học tiếng Nhật",
        }),
      });

      if (!response.ok) {
        let errMessage = data?.error || "Không thể tạo bộ kịch bản học tập.";
        if (typeof errMessage === "string" && (errMessage.includes("503") || errMessage.includes("high demand") || errMessage.includes("UNAVAILABLE"))) {
          errMessage = "Máy chủ AI hiện đang chịu tải cao tạm thời (503). Bạn có thể bấm Thử Lại hoặc xuất trực tiếp file PDF kịch bản bên dưới.";
        }
        throw new Error(errMessage);
      }

      const parsedTokens = parseFuriganaIntoTokens(data.furiganaScriptHtml || data.furiganaScriptText);
      const cleanHtml = tokensToHtml(parsedTokens) || data.furiganaScriptHtml;
      const cleanBracketText = tokensToBracketText(parsedTokens) || data.furiganaScriptText;

      const normalizedTranslations = {
        en: ensureNumberedTranslation(data.translations?.en || ""),
        vi: ensureNumberedTranslation(data.translations?.vi || ""),
        id: ensureNumberedTranslation(data.translations?.id || ""),
        ne: ensureNumberedTranslation(data.translations?.ne || ""),
        tl: ensureNumberedTranslation(data.translations?.tl || ""),
      };

      setPkg({
        title: data.title || scriptTitle || "Bài học tiếng Nhật",
        furiganaScriptHtml: cleanHtml,
        furiganaScriptText: cleanBracketText,
        translations: normalizedTranslations,
        vocabulary: data.vocabulary,
        grammar: data.grammar,
      });
    } catch (err: any) {
      console.error("Study package error:", err);
      let msg = formatClientFetchError(err, "Đã xảy ra lỗi khi tạo bộ kịch bản.");
      if (typeof msg === "string" && (msg.includes("503") || msg.includes("high demand") || msg.includes("UNAVAILABLE"))) {
        msg = "Máy chủ AI hiện đang chịu tải cao tạm thời (503). Bạn có thể bấm Thử Lại sau ít giây hoặc xuất trực tiếp file PDF kịch bản.";
      }
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1800);
  };

  const handleExportFullPdf = async () => {
    if (!pkg) return;
    setIsExportingPdf(true);
    setPdfLabel("Đang kết xuất PDF trọn bộ...");
    try {
      const result = await exportStudyPackageAsPdf(pkg);
      setDownloadReady({
        url: result.url,
        filename: result.filename,
        title: `${pkg.title || "KoeStudio"} — Study Guide (PDF)`,
      });
    } catch (err: any) {
      console.error("PDF export error:", err);
      setError("Lỗi xuất PDF: " + (err.message || "Không thể tạo file PDF"));
    } finally {
      setIsExportingPdf(false);
      setPdfLabel("");
    }
  };

  const handleExportFuriganaPdf = async () => {
    if (!pkg) return;
    setIsExportingPdf(true);
    setPdfLabel("Đang kết xuất PDF Furigana...");
    try {
      const result = await exportFuriganaOnlyPdf(pkg);
      setDownloadReady({
        url: result.url,
        filename: result.filename,
        title: `${pkg.title || "KoeStudio"} — Furigana Script (PDF)`,
      });
    } catch (err: any) {
      console.error("PDF Furigana error:", err);
      setError("Lỗi xuất PDF Furigana: " + (err.message || "Không thể tạo file PDF"));
    } finally {
      setIsExportingPdf(false);
      setPdfLabel("");
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
      <div className="bg-[#111722] border border-amber-500/40 rounded-2xl w-full max-w-4xl shadow-2xl overflow-hidden flex flex-col my-auto max-h-[92vh]">
        {/* Modal Top Header */}
        <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between bg-[#0B0F17]">
          <div className="min-w-0 pr-3">
            <div className="text-[11px] text-amber-400 font-medium flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Gói Xuất Kịch Bản & Tài Liệu Học Tập Dưới Dạng PDF</span>
            </div>
            <h3 className="text-base sm:text-lg font-semibold text-slate-100 truncate mt-0.5">
              {pkg?.title || scriptTitle || "Kịch bản bài học"}
            </h3>
          </div>

          <div className="flex items-center gap-2">
            {pkg && !loading && (
              <div className="flex items-center gap-2">
                {/* 1. BUTTON XUẤT PDF TRỌN BỘ */}
                <button
                  type="button"
                  disabled={isExportingPdf}
                  onClick={handleExportFullPdf}
                  className="px-3 py-1.5 text-xs font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-lg transition-colors cursor-pointer whitespace-nowrap flex items-center gap-1.5 shadow-md shadow-amber-500/20 disabled:opacity-50"
                  title="Xuất PDF trọn bộ 4 mục: 1. Script Furigana, 2. Dịch 5 thứ tiếng, 3. Từ vựng Nhật-Anh, 4. Ngữ pháp"
                >
                  {isExportingPdf ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <FileDown className="w-3.5 h-3.5" />
                  )}
                  <span>{isExportingPdf ? pdfLabel || "Đang tạo PDF..." : "Xuất PDF Trọn Bộ"}</span>
                </button>

                {/* 2. BUTTON XUẤT PDF CHỈ SCRIPT FURIGANA */}
                <button
                  type="button"
                  disabled={isExportingPdf}
                  onClick={handleExportFuriganaPdf}
                  className="px-2.5 py-1.5 text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-amber-300 border border-amber-500/30 rounded-lg transition-colors cursor-pointer whitespace-nowrap hidden sm:flex items-center gap-1.5 disabled:opacity-50"
                  title="Chỉ xuất riêng kịch bản có Furigana dưới dạng PDF (A4)"
                >
                  <BookOpen className="w-3.5 h-3.5 text-amber-400" />
                  <span>PDF Script Furigana</span>
                </button>

                {/* 3. HTML / Word */}
                <button
                  type="button"
                  onClick={() => exportStudyPackageAsHtml(pkg)}
                  className="px-2 py-1.5 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 rounded-lg transition-colors cursor-pointer whitespace-nowrap hidden md:flex items-center gap-1"
                  title="Tải trọn bộ tài liệu HTML/Word có Furigana ruby, từ vựng và ngữ pháp"
                >
                  <Download className="w-3.5 h-3.5 text-slate-400" />
                  <span>HTML</span>
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={onClose}
              className="text-slate-400 hover:text-slate-100 p-1.5 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer ml-1"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* DOWNLOAD READY DIRECT BANNER */}
        {downloadReady && (
          <div className="mx-5 my-2.5 p-3 bg-amber-500/10 border border-amber-500/40 rounded-xl flex flex-wrap items-center justify-between gap-3 animate-in fade-in">
            <div className="flex items-center gap-2.5 min-w-0">
              <CheckCircle className="w-5 h-5 text-emerald-400 shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-bold text-amber-300 truncate">
                  Đã tạo file: {downloadReady.filename}
                </div>
                <div className="text-[11px] text-slate-300">
                  Nếu trình duyệt chặn tự động tải, hãy bấm nút dưới đây để lưu file về máy:
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <a
                href={downloadReady.url}
                download={downloadReady.filename}
                className="px-3 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-lg flex items-center gap-1.5 shadow-md shadow-amber-500/20 transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Bấm Tải File PDF</span>
              </a>
              <a
                href={downloadReady.url}
                target="_blank"
                rel="noopener noreferrer"
                className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold rounded-lg flex items-center gap-1 border border-slate-700 transition-colors"
                title="Mở xem trên tab mới để xem hoặc in"
              >
                <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
                <span>Xem / In</span>
              </a>
              <button
                type="button"
                onClick={() => setDownloadReady(null)}
                className="text-slate-400 hover:text-slate-100 p-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* 4 Main Tabs matching user requirements */}
        <div className="px-5 pt-2.5 border-b border-slate-800/80 flex items-center gap-4 bg-[#111722] text-xs font-semibold overflow-x-auto">
          <button
            type="button"
            onClick={() => setActiveTab("furigana")}
            className={`pb-2.5 flex items-center gap-1.5 border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === "furigana"
                ? "border-amber-400 text-amber-400"
                : "border-transparent text-slate-400 hover:text-slate-200"
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>1. Script Furigana</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("translations")}
            className={`pb-2.5 flex items-center gap-1.5 border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === "translations"
                ? "border-amber-400 text-amber-400"
                : "border-transparent text-slate-400 hover:text-slate-200"
            }`}
          >
            <Languages className="w-3.5 h-3.5" />
            <span>2. Bản Dịch 5 Thứ Tiếng</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("vocab")}
            className={`pb-2.5 flex items-center gap-1.5 border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === "vocab"
                ? "border-amber-400 text-amber-400"
                : "border-transparent text-slate-400 hover:text-slate-200"
            }`}
          >
            <Globe className="w-3.5 h-3.5" />
            <span>3. Từ Vựng (Nhật - Anh)</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("grammar")}
            className={`pb-2.5 flex items-center gap-1.5 border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === "grammar"
                ? "border-amber-400 text-amber-400"
                : "border-transparent text-slate-400 hover:text-slate-200"
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>4. Ngữ Pháp Trọng Tâm</span>
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex-1 p-5 overflow-y-auto bg-[#0B0F17]">
          {loading ? (
            <div className="py-16 flex flex-col items-center justify-center text-center gap-3">
              <RefreshCw className="w-7 h-7 text-amber-400 animate-spin" />
              <div>
                <p className="text-sm font-semibold text-slate-200">
                  Đang phân tích và tạo gói tài liệu học tập...
                </p>
                <p className="text-xs text-slate-400 mt-1 max-w-md mx-auto">
                  Đang gắn Furigana chuẩn, biên dịch sang 5 thứ tiếng (Anh - Việt - Indonesia - Nepal - Philippines), trích xuất từ vựng Nhật-Anh & ngữ pháp trọng tâm.
                </p>
              </div>
            </div>
          ) : error ? (
            <div className="p-5 bg-rose-500/10 border border-rose-500/30 rounded-xl text-center flex flex-col items-center gap-3">
              <p className="text-xs text-rose-300 max-w-lg">{error}</p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={fetchStudyPackage}
                  className="px-3.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold rounded-lg transition-colors cursor-pointer"
                >
                  Thử lại
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const fallbackPkg: StudyPackage = {
                      title: scriptTitle || "Bài học tiếng Nhật",
                      furiganaScriptHtml: "",
                      furiganaScriptText: scriptText,
                      translations: { en: "", vi: "", id: "", ne: "", tl: "" },
                      vocabulary: [],
                      grammar: [],
                    };
                    const res = await exportFuriganaOnlyPdf(fallbackPkg);
                    setDownloadReady({
                      url: res.url,
                      filename: res.filename,
                      title: "Easy Japanese Café — Japanese Furigana Reading Script",
                    });
                  }}
                  className="px-3.5 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-lg transition-colors cursor-pointer flex items-center gap-1.5 shadow-md shadow-amber-500/20"
                >
                  <FileDown className="w-3.5 h-3.5" />
                  <span>Tải File PDF Kịch Bản Ngay</span>
                </button>
              </div>
            </div>
          ) : !pkg ? null : (
            <div>
              {/* TAB 1: SCRIPT WITH FURIGANA */}
              {activeTab === "furigana" && (
                <div className="flex flex-col gap-4">
                  <div className="flex flex-wrap items-center justify-between gap-3 bg-[#111722] border border-slate-800 rounded-lg p-3 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="text-slate-400">Định dạng hiển thị:</span>
                      <button
                        type="button"
                        onClick={() => setFuriganaMode("ruby")}
                        className={`px-2.5 py-1 rounded font-medium transition-colors cursor-pointer ${
                          furiganaMode === "ruby"
                            ? "bg-amber-500 text-slate-950 font-bold"
                            : "bg-slate-800 text-slate-300"
                        }`}
                      >
                        Ruby Chuẩn (&lt;ruby&gt;)
                      </button>
                      <button
                        type="button"
                        onClick={() => setFuriganaMode("brackets")}
                        className={`px-2.5 py-1 rounded font-medium transition-colors cursor-pointer ${
                          furiganaMode === "brackets"
                            ? "bg-amber-500 text-slate-950 font-bold"
                            : "bg-slate-800 text-slate-300"
                        }`}
                      >
                        Dấu ngoặc 漢[かん]字[じ]
                      </button>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          handleCopy(
                            furiganaMode === "ruby"
                              ? pkg.furiganaScriptHtml
                              : pkg.furiganaScriptText,
                            "furigana"
                          )
                        }
                        className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded transition-colors flex items-center gap-1 cursor-pointer"
                      >
                        {copiedKey === "furigana" ? (
                          <>
                            <Check className="w-3 h-3 text-emerald-400" />
                            <span>Đã sao chép!</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3 text-slate-400" />
                            <span>Sao chép script Furigana</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        disabled={isExportingPdf}
                        onClick={handleExportFuriganaPdf}
                        className="px-2.5 py-1 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded transition-colors flex items-center gap-1 cursor-pointer"
                      >
                        <FileDown className="w-3.5 h-3.5" />
                        <span>Tải PDF Script Furigana</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => exportFuriganaOnlyTxt(pkg)}
                        className="px-2 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded transition-colors flex items-center gap-1 cursor-pointer text-[11px]"
                      >
                        <FileText className="w-3 h-3 text-slate-400" />
                        <span>File .TXT</span>
                      </button>
                    </div>
                  </div>

                  {furiganaMode === "ruby" ? (
                    <div
                      className="p-5 bg-[#111722] border border-amber-500/20 rounded-xl text-lg sm:text-xl font-jp leading-[2.6] text-slate-100 select-text"
                      dangerouslySetInnerHTML={{
                        __html: pkg.furiganaScriptHtml,
                      }}
                      style={{
                        wordBreak: "break-word",
                      }}
                    />
                  ) : (
                    <pre className="p-5 bg-[#111722] border border-slate-800 rounded-xl text-sm font-jp leading-relaxed text-slate-200 whitespace-pre-wrap select-text font-mono">
                      {pkg.furiganaScriptText}
                    </pre>
                  )}
                </div>
              )}

              {/* TAB 2: 5-LANGUAGE TRANSLATIONS */}
              {activeTab === "translations" && (
                <div className="flex flex-col gap-4">
                  {/* Language Selector Sub-tabs */}
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 pb-3">
                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      {[
                        { key: "en" as const, label: "🇬🇧 Tiếng Anh (English)" },
                        { key: "vi" as const, label: "🇻🇳 Tiếng Việt" },
                        { key: "id" as const, label: "🇮🇩 Indonesia" },
                        { key: "ne" as const, label: "🇳🇵 Nepal (नेपाली)" },
                        { key: "tl" as const, label: "🇵🇭 Philippines (Tagalog)" },
                      ].map((lang) => (
                        <button
                          key={lang.key}
                          type="button"
                          onClick={() => setSelectedLang(lang.key)}
                          className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                            selectedLang === lang.key
                              ? "bg-amber-500 text-slate-950 font-semibold"
                              : "bg-slate-900 border border-slate-800 text-slate-300 hover:text-white"
                          }`}
                        >
                          {lang.label}
                        </button>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        handleCopy(pkg.translations[selectedLang] || "", `trans-${selectedLang}`)
                      }
                      className="px-2.5 py-1 text-xs bg-slate-800 hover:bg-slate-700 text-slate-200 rounded transition-colors flex items-center gap-1 cursor-pointer"
                    >
                      {copiedKey === `trans-${selectedLang}` ? (
                        <>
                          <Check className="w-3 h-3 text-emerald-400" />
                          <span>Đã sao chép!</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3 text-slate-400" />
                          <span>Sao chép bản dịch này</span>
                        </>
                      )}
                    </button>
                  </div>

                  {/* Active Translation Card */}
                  <div className="p-5 bg-[#111722] border border-slate-800 rounded-xl flex flex-col gap-2">
                    <div className="text-xs text-amber-400 font-semibold uppercase tracking-wider">
                      {selectedLang === "en" && "English Translation"}
                      {selectedLang === "vi" && "Bản dịch Tiếng Việt"}
                      {selectedLang === "id" && "Terjemahan Bahasa Indonesia"}
                      {selectedLang === "ne" && "नेपाली अनुवाद (Nepali Translation)"}
                      {selectedLang === "tl" && "Salin sa Wikang Tagalog / Filipino (Philippines)"}
                    </div>
                    <div className="flex flex-col gap-2.5 mt-2">
                      {splitNumberedTranslation(pkg.translations[selectedLang] || "").length > 0 ? (
                        splitNumberedTranslation(pkg.translations[selectedLang] || "").map((item, tIdx) => (
                          <div
                            key={`trans-${item.index}-${tIdx}`}
                            className="flex items-start gap-3 p-3 rounded-xl bg-slate-900/60 border border-slate-800/80 hover:border-amber-500/30 transition-colors"
                          >
                            <span className="px-2 py-0.5 text-xs font-bold font-mono text-amber-400 bg-amber-500/10 border border-amber-500/30 rounded shrink-0 select-none">
                              [{String(item.index).padStart(2, "0")}]
                            </span>
                            <span className="text-sm sm:text-base text-slate-100 leading-relaxed select-text font-sans">
                              {item.text}
                            </span>
                          </div>
                        ))
                      ) : (
                        <div className="text-sm text-slate-400">
                          {pkg.translations[selectedLang] || "Chưa có bản dịch."}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Quick Preview of other 4 languages in quiet collapsible rows */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2">
                    {(
                      [
                        { key: "en" as const, title: "🇬🇧 English" },
                        { key: "vi" as const, title: "🇻🇳 Tiếng Việt" },
                        { key: "id" as const, title: "🇮🇩 Bahasa Indonesia" },
                        { key: "ne" as const, title: "🇳🇵 नेपाली (Nepali)" },
                        { key: "tl" as const, title: "🇵🇭 Tagalog / Filipino" },
                      ] as const
                    )
                      .filter((l) => l.key !== selectedLang)
                      .map((lang) => (
                        <div
                          key={lang.key}
                          onClick={() => setSelectedLang(lang.key)}
                          className="p-3 bg-slate-900/60 border border-slate-800 hover:border-slate-700 rounded-lg cursor-pointer transition-colors"
                        >
                          <div className="flex items-center justify-between text-xs text-slate-400 font-medium mb-1">
                            <span>{lang.title}</span>
                            <span className="text-[10px] text-amber-400">Xem toàn văn →</span>
                          </div>
                          <p className="text-xs text-slate-300 line-clamp-3 leading-relaxed">
                            {pkg.translations[lang.key]}
                          </p>
                        </div>
                      ))}
                  </div>
                </div>
              )}

              {/* TAB 3: VOCABULARY (JAPANESE - ENGLISH) */}
              {activeTab === "vocab" && (
                <div className="flex flex-col gap-4">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-400">
                      Tổng số từ vựng trọng tâm:{" "}
                      <strong className="text-amber-400">{pkg.vocabulary.length} từ</strong>
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        handleCopy(
                          pkg.vocabulary
                            .map((v, i) => `${i + 1}. ${v.kanji} (${v.reading}) : ${v.english} [${v.vietnamese}]`)
                            .join("\n"),
                          "vocab"
                        )
                      }
                      className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded transition-colors flex items-center gap-1 cursor-pointer"
                    >
                      {copiedKey === "vocab" ? (
                        <>
                          <Check className="w-3 h-3 text-emerald-400" />
                          <span>Đã sao chép!</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3 text-slate-400" />
                          <span>Sao chép danh sách từ vựng</span>
                        </>
                      )}
                    </button>
                  </div>

                  <div className="overflow-x-auto border border-slate-800 rounded-xl bg-[#111722]">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-slate-800 bg-[#0B0F17] text-slate-400">
                          <th className="py-2.5 px-3 font-semibold">STT</th>
                          <th className="py-2.5 px-3 font-semibold">Từ vựng Kanji</th>
                          <th className="py-2.5 px-3 font-semibold">Cách đọc (Kana / Romaji)</th>
                          <th className="py-2.5 px-3 font-semibold text-amber-400">Nghĩa tiếng Anh (English)</th>
                          <th className="py-2.5 px-3 font-semibold">Tiếng Việt</th>
                          <th className="py-2.5 px-3 font-semibold">Từ loại</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/60">
                        {pkg.vocabulary.map((vocab, idx) => (
                          <tr key={idx} className="hover:bg-slate-900/60 transition-colors">
                            <td className="py-2.5 px-3 font-mono text-slate-500">
                              {String(idx + 1).padStart(2, "0")}
                            </td>
                            <td className="py-2.5 px-3 font-jp font-bold text-slate-100 text-sm">
                              {vocab.kanji}
                            </td>
                            <td className="py-2.5 px-3 text-amber-300 font-jp">
                              {vocab.reading}
                              {vocab.romaji && (
                                <span className="text-slate-500 font-sans text-[11px] ml-1.5">
                                  ({vocab.romaji})
                                </span>
                              )}
                            </td>
                            <td className="py-2.5 px-3 font-medium text-slate-100">
                              {vocab.english}
                            </td>
                            <td className="py-2.5 px-3 text-slate-300">
                              {vocab.vietnamese}
                            </td>
                            <td className="py-2.5 px-3 text-slate-400 text-[11px]">
                              {vocab.partOfSpeech || "—"}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* TAB 4: KEY GRAMMAR POINTS */}
              {activeTab === "grammar" && (
                <div className="flex flex-col gap-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                    <div className="flex flex-col gap-1">
                      <span className="text-slate-300 font-medium">
                        Tổng số ngữ pháp trong bài:{" "}
                        <strong className="text-amber-400">{pkg.grammar.length} cấu trúc</strong>
                      </span>
                      {/* JLPT Breakdown Badges */}
                      <div className="flex flex-wrap items-center gap-1.5">
                        {(() => {
                          const counts: Record<string, number> = {};
                          pkg.grammar.forEach((g) => {
                            const raw = (g.jlptLevel || "Khác").toUpperCase().replace("JLPT", "").trim() || "Khác";
                            counts[raw] = (counts[raw] || 0) + 1;
                          });
                          return Object.entries(counts).map(([lvl, count]) => {
                            let badgeCls = "bg-indigo-500/20 text-indigo-300 border-indigo-500/30";
                            if (lvl.includes("N5")) badgeCls = "bg-emerald-500/20 text-emerald-300 border-emerald-500/30";
                            else if (lvl.includes("N4")) badgeCls = "bg-teal-500/20 text-teal-300 border-teal-500/30";
                            else if (lvl.includes("N3")) badgeCls = "bg-sky-500/20 text-sky-300 border-sky-500/30";
                            else if (lvl.includes("N2")) badgeCls = "bg-purple-500/20 text-purple-300 border-purple-500/30";
                            else if (lvl.includes("N1")) badgeCls = "bg-rose-500/20 text-rose-300 border-rose-500/30";
                            return (
                              <span
                                key={lvl}
                                className={`px-2 py-0.5 rounded text-[11px] font-mono font-bold border ${badgeCls}`}
                              >
                                JLPT {lvl}: {count}
                              </span>
                            );
                          });
                        })()}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        handleCopy(
                          pkg.grammar
                            .map(
                              (g, i) =>
                                `[${i + 1}] ${g.pattern} (JLPT: ${g.jlptLevel || "N/A"})\nÝ nghĩa: ${g.meaningVi} (${g.meaningEn})\nGiải thích: ${g.explanation}\nVí dụ: ${g.exampleFromScript || ""}\n`
                            )
                            .join("\n"),
                          "grammar"
                        )
                      }
                      className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded transition-colors flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      {copiedKey === "grammar" ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                          <span>Đã sao chép!</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5 text-slate-400" />
                          <span>Sao chép toàn bộ ngữ pháp</span>
                        </>
                      )}
                    </button>
                  </div>

                  <div className="grid grid-cols-1 gap-3.5">
                    {pkg.grammar.map((item, idx) => {
                      const rawLvl = (item.jlptLevel || "").toUpperCase().replace("JLPT", "").trim();
                      let jlptCls = "bg-indigo-500/20 text-indigo-300 border-indigo-500/30";
                      if (rawLvl.includes("N5")) jlptCls = "bg-emerald-500/20 text-emerald-300 border-emerald-500/30";
                      else if (rawLvl.includes("N4")) jlptCls = "bg-teal-500/20 text-teal-300 border-teal-500/30";
                      else if (rawLvl.includes("N3")) jlptCls = "bg-sky-500/20 text-sky-300 border-sky-500/30";
                      else if (rawLvl.includes("N2")) jlptCls = "bg-purple-500/20 text-purple-300 border-purple-500/30";
                      else if (rawLvl.includes("N1")) jlptCls = "bg-rose-500/20 text-rose-300 border-rose-500/30";

                      return (
                        <div
                          key={idx}
                          className="bg-[#111722] border border-slate-800 rounded-xl p-4 flex flex-col gap-2 relative overflow-hidden"
                        >
                          <div className="flex items-center justify-between border-b border-slate-800/80 pb-2">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="w-5 h-5 rounded-full bg-amber-500/20 text-amber-400 font-mono text-[11px] font-bold flex items-center justify-center">
                                {idx + 1}
                              </span>
                              <h4 className="text-sm sm:text-base font-jp font-bold text-amber-400">
                                {item.pattern}
                              </h4>
                              {rawLvl && (
                                <span
                                  className={`px-2 py-0.5 rounded font-mono text-[11px] font-bold border ${jlptCls}`}
                                >
                                  JLPT {rawLvl}
                                </span>
                              )}
                            </div>
                            <span className="text-[11px] text-slate-400 font-sans">
                              Ngữ pháp tiếng Nhật
                            </span>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs py-1">
                            <div className="bg-[#0B0F17] rounded-lg p-2.5 border border-slate-800/70">
                              <span className="text-[10px] text-slate-400 uppercase tracking-wider block mb-0.5">
                                Trình độ JLPT
                              </span>
                              <span className="text-indigo-300 font-mono font-bold">
                                {rawLvl ? `JLPT ${rawLvl}` : "Đang cập nhật"}
                              </span>
                            </div>
                            <div className="bg-[#0B0F17] rounded-lg p-2.5 border border-slate-800/70">
                              <span className="text-[10px] text-slate-400 uppercase tracking-wider block mb-0.5">
                                Ý nghĩa tiếng Việt
                              </span>
                              <span className="text-slate-200 font-medium">{item.meaningVi}</span>
                            </div>
                            <div className="bg-[#0B0F17] rounded-lg p-2.5 border border-slate-800/70">
                              <span className="text-[10px] text-slate-400 uppercase tracking-wider block mb-0.5">
                                English Meaning
                              </span>
                              <span className="text-slate-200 font-medium">{item.meaningEn}</span>
                            </div>
                          </div>

                        <p className="text-xs text-slate-300 leading-relaxed">
                          {item.explanation}
                        </p>

                        {item.exampleFromScript && (
                          <div className="mt-1 p-3 bg-amber-500/10 border border-amber-500/20 rounded-lg text-xs">
                            <span className="text-[11px] text-amber-400 font-semibold block mb-0.5">
                              Câu ví dụ trong bài kịch bản:
                            </span>
                            <span className="font-jp text-slate-100 leading-relaxed">
                              "{item.exampleFromScript}"
                            </span>
                          </div>
                        )}

                        {Array.isArray(item.examples) && item.examples.length > 0 && (
                          <div className="mt-2 flex flex-col gap-2">
                            <span className="text-[11px] text-amber-300 font-bold uppercase tracking-wider">
                              5 Ví dụ minh họa (5 Illustrative Examples):
                            </span>
                            <div className="grid grid-cols-1 gap-2">
                              {item.examples.map((ex, exIdx) => (
                                <div
                                  key={exIdx}
                                  className="p-3 bg-[#0B0F17] border border-slate-800/90 rounded-lg text-xs flex flex-col gap-1"
                                >
                                  <div className="flex items-start gap-2">
                                    <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[10px] font-mono font-bold shrink-0">
                                      Ex {exIdx + 1}
                                    </span>
                                    <span className="font-jp text-slate-100 font-bold text-sm">
                                      {ex.japanese}
                                    </span>
                                  </div>
                                  <div className="text-slate-300 pl-8 text-xs">
                                    <span className="text-slate-500 font-medium mr-1.5">🇬🇧 EN:</span>
                                    {ex.english}
                                  </div>
                                  <div className="text-slate-400 pl-8 text-xs">
                                    <span className="text-slate-500 font-medium mr-1.5">🇻🇳 VI:</span>
                                    {ex.vietnamese}
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="px-5 py-3 border-t border-slate-800 bg-[#0B0F17] flex flex-wrap items-center justify-between gap-3 text-xs text-slate-400">
          <div className="flex items-center gap-2">
            <span>☕ Easy Japanese Café — A4 Print-Ready PDF</span>
          </div>

          <div className="flex items-center gap-2">
            {pkg && !loading && (
              <button
                type="button"
                disabled={isExportingPdf}
                onClick={handleExportFullPdf}
                className="px-3.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold cursor-pointer transition-colors flex items-center gap-1.5 disabled:opacity-50"
              >
                <FileDown className="w-3.5 h-3.5" />
                <span>Xuất PDF Trọn Bộ (A4)</span>
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className="px-4 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
            >
              Đóng
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
