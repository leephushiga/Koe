import React, { useEffect, useRef, useState } from "react";
import {
  Play,
  Pause,
  RotateCcw,
  Download,
  Volume2,
  VolumeX,
  Repeat,
  Sliders,
} from "lucide-react";
import { ProcessedAudioResult } from "../utils/audioProcessor";
import { PronunciationRule } from "../utils/japanesePronunciation";

interface StudioMasterDeckProps {
  audioResult: ProcessedAudioResult | null;
  activeTitle: string;
  scriptText: string;
  voiceName: string;
  speedRatio: number;
  onChangeSpeedRatio: (speed: number) => void;
  sampleRateSetting: 24000 | 48000;
  onChangeSampleRate: (rate: 24000 | 48000) => void;
  sentencePauseMs: number;
  onChangeSentencePause: (ms: number) => void;
  pronunciationRules?: PronunciationRule[];
}

function formatTimecode(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "00:00.0";
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  const tenths = Math.floor((seconds % 1) * 10);
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}.${tenths}`;
}

function formatFileSize(bytes: number): string {
  if (!bytes) return "0 KB";
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const StudioMasterDeck: React.FC<StudioMasterDeckProps> = ({
  audioResult,
  activeTitle,
  scriptText,
  voiceName,
  speedRatio,
  onChangeSpeedRatio,
  sampleRateSetting,
  onChangeSampleRate,
  sentencePauseMs,
  onChangeSentencePause,
  pronunciationRules = [],
}) => {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [isMuted, setIsMuted] = useState(false);
  const [isLooping, setIsLooping] = useState(false);
  const [showSettings, setShowSettings] = useState(false);

  useEffect(() => {
    setIsPlaying(false);
    setCurrentTime(0);
    if (audioRef.current && audioResult?.wavUrl) {
      audioRef.current.src = audioResult.wavUrl;
      audioRef.current.load();
    }
  }, [audioResult?.wavUrl]);

  const togglePlay = () => {
    const el = audioRef.current;
    if (!el || !audioResult) return;

    if (isPlaying) {
      el.pause();
      setIsPlaying(false);
    } else {
      el.play()
        .then(() => setIsPlaying(true))
        .catch(() => setIsPlaying(false));
    }
  };

  const handleRestart = () => {
    const el = audioRef.current;
    if (!el) return;
    el.currentTime = 0;
    setCurrentTime(0);
  };

  const handleSeek = (ratio: number) => {
    const el = audioRef.current;
    if (!el || !audioResult) return;
    const nextTime = Math.max(
      0,
      Math.min(audioResult.durationSeconds, ratio * audioResult.durationSeconds)
    );
    el.currentTime = nextTime;
    setCurrentTime(nextTime);
  };

  const activeAudioTempo = audioResult?.tempoRatio ?? speedRatio;

  const handleDownloadWav = () => {
    if (!audioResult) return;
    const safeFilename =
      activeTitle
        .replace(/[^\p{L}\p{N}_-]+/gu, "_")
        .replace(/^_+|_+$/g, "")
        .slice(0, 42) || "KoeStudio_SlowClear";

    const a = document.createElement("a");
    a.href = audioResult.wavUrl;
    a.download = `${safeFilename}_${activeAudioTempo.toFixed(1)}x_${audioResult.sampleRate / 1000}kHz.wav`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const duration = audioResult?.durationSeconds || 0;
  const progressRatio = duration > 0 ? Math.min(1, currentTime / duration) : 0;

  return (
    <section className="border border-slate-800/90 bg-[#111722] rounded-xl p-4 sm:p-5 flex flex-col gap-4">
      <audio
        ref={audioRef}
        loop={isLooping}
        muted={isMuted}
        onTimeUpdate={() => {
          if (audioRef.current) {
            setCurrentTime(audioRef.current.currentTime);
          }
        }}
        onEnded={() => setIsPlaying(false)}
        onPause={() => setIsPlaying(false)}
        onPlay={() => setIsPlaying(true)}
      />

      {/* Header bar: Track title & metadata */}
      <div className="flex items-center justify-between gap-3 border-b border-slate-800/80 pb-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-semibold text-slate-100 truncate">
              {activeTitle || "Bản thu Master"}
            </h3>
            {audioResult && (
              <span className="text-[11px] font-mono-tabular px-2 py-0.5 rounded bg-slate-800 text-amber-400 shrink-0">
                {activeAudioTempo.toFixed(1)}x · {audioResult.sampleRate / 1000}kHz
              </span>
            )}
          </div>
          {audioResult && (
            <p className="text-[11px] text-slate-400 mt-0.5">
              {voiceName} · 16-bit PCM WAV ({formatFileSize(audioResult.fileSizeBytes)})
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={() => setShowSettings(!showSettings)}
          className={`p-1.5 rounded-lg border text-xs flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 ${
            showSettings
              ? "bg-slate-800 border-amber-500/50 text-amber-400"
              : "bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200"
          }`}
          title="Tùy chỉnh thông số âm thanh"
        >
          <Sliders className="w-3.5 h-3.5" />
          <span className="text-[11px] hidden sm:inline">Cài đặt Master</span>
        </button>
      </div>

      {/* Collapsible settings bar */}
      {showSettings && (
        <div className="bg-[#0B0F17] border border-slate-800 rounded-lg p-3 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="flex flex-col gap-1.5">
            <span className="text-slate-400">Tần số mẫu (Sinc Resampling):</span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => onChangeSampleRate(24000)}
                className={`flex-1 py-1 text-center rounded font-mono-tabular transition-colors cursor-pointer ${
                  sampleRateSetting === 24000
                    ? "bg-amber-500 text-slate-950 font-semibold"
                    : "bg-slate-800 text-slate-300 hover:text-white"
                }`}
              >
                24kHz Native
              </button>
              <button
                type="button"
                onClick={() => onChangeSampleRate(48000)}
                className={`flex-1 py-1 text-center rounded font-mono-tabular transition-colors cursor-pointer ${
                  sampleRateSetting === 48000
                    ? "bg-amber-500 text-slate-950 font-semibold"
                    : "bg-slate-800 text-slate-300 hover:text-white"
                }`}
              >
                48kHz Studio
              </button>
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <span className="text-slate-400">Độ giãn nghỉ giữa câu:</span>
            <div className="flex items-center gap-1">
              {[0, 120, 220, 350].map((ms) => (
                <button
                  key={ms}
                  type="button"
                  onClick={() => onChangeSentencePause(ms)}
                  className={`flex-1 py-1 text-center rounded font-mono-tabular transition-colors cursor-pointer ${
                    sentencePauseMs === ms
                      ? "bg-amber-500 text-slate-950 font-semibold"
                      : "bg-slate-800 text-slate-300 hover:text-white"
                  }`}
                >
                  {ms === 0 ? "Gốc" : `+${ms}ms`}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Waveform & Player */}
      {audioResult ? (
        <div className="flex flex-col gap-3">
          {/* Interactive Waveform */}
          <div
            onClick={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const ratio = (e.clientX - rect.left) / rect.width;
              handleSeek(ratio);
            }}
            className="h-20 sm:h-24 bg-[#0B0F17] border border-slate-800/90 rounded-lg px-2 sm:px-3 py-2 flex items-center gap-[2px] cursor-pointer select-none relative overflow-hidden"
            title="Nhấn để tua đến vị trí bất kỳ"
          >
            {audioResult.peaks.map((peak, idx) => {
              const barRatio = idx / audioResult.peaks.length;
              const isPassed = barRatio <= progressRatio;
              const heightPercent = Math.max(10, Math.round(peak * 92));
              return (
                <div
                  key={idx}
                  className="flex-1 h-full flex items-center justify-center"
                >
                  <div
                    className={`w-full rounded-full transition-colors duration-75 ${
                      isPassed
                        ? "bg-amber-400"
                        : "bg-slate-700/60 hover:bg-slate-600"
                    }`}
                    style={{ height: `${heightPercent}%` }}
                  />
                </div>
              );
            })}
          </div>

          {/* Time & Controls Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            {/* Left: Playback controls & Timecode */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={togglePlay}
                className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-xs rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                {isPlaying ? (
                  <>
                    <Pause className="w-3.5 h-3.5 fill-current" />
                    <span>Dừng</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                    <span>Nghe</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleRestart}
                className="p-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg transition-colors cursor-pointer"
                title="Phát lại từ đầu"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={() => setIsLooping(!isLooping)}
                className={`p-2 rounded-lg border transition-colors cursor-pointer ${
                  isLooping
                    ? "bg-amber-500/15 border-amber-500/50 text-amber-400"
                    : "bg-slate-800 border-slate-700 text-slate-400 hover:text-slate-200"
                }`}
                title="Lặp lại liên tục"
              >
                <Repeat className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={() => setIsMuted(!isMuted)}
                className="p-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg transition-colors cursor-pointer"
                title={isMuted ? "Bật tiếng" : "Tắt tiếng"}
              >
                {isMuted ? (
                  <VolumeX className="w-3.5 h-3.5 text-rose-400" />
                ) : (
                  <Volume2 className="w-3.5 h-3.5" />
                )}
              </button>

              <div className="text-xs font-mono-tabular text-slate-300 ml-2">
                <span className="text-amber-400 font-semibold">
                  {formatTimecode(currentTime)}
                </span>
                <span className="text-slate-500 mx-1">/</span>
                <span className="text-slate-400">{formatTimecode(duration)}</span>
              </div>
            </div>

            {/* Right: Direct Download Button */}
            <button
              type="button"
              onClick={handleDownloadWav}
              className="px-4 py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap ml-auto"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Tải WAV ({formatFileSize(audioResult.fileSizeBytes)})</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="py-6 px-4 bg-[#0B0F17]/50 border border-slate-800/60 rounded-lg text-center">
          <p className="text-xs text-slate-400">
            Chưa có bản thu Master nào. Nhấn{" "}
            <strong className="text-amber-400">"Xuất Âm Thanh {speedRatio.toFixed(1)}x"</strong>{" "}
            để tạo file nghe thử và tải về.
          </p>
        </div>
      )}
    </section>
  );
};
