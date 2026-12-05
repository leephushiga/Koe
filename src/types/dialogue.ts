import { GeminiTtsVoice, DialectTier } from "../data/serialKaiwaCharacters";

export type JLPTLevel = "N5" | "N4" | "N3" | "N2";
export type DurationMinutes = 1 | 2;
export type SpeechStyle = "casual" | "polite" | "keigo";

export interface CharacterAConfig {
  id: "Phu";
  name: string; // "フー"
  gender: "male";
  age: number; // 37
  nationality: string; // "Việt Nam"
  location: string; // "Kansai / Osaka, Nhật Bản"
  bio: string; // "Thân thiện, chăm chỉ, chân thật, giao tiếp tự nhiên"
  voiceName: GeminiTtsVoice;
  speed: number; // 0.80
  dialectTier?: DialectTier;
  stylePrompt?: string;
  sampleText?: string;
  studioProfileId?: string;
  studioProfileName?: string;
}

export interface CharacterBConfig {
  id: "Partner";
  name: string; // e.g. "田中", "佐藤", "店員"
  gender: "male" | "female";
  age: number; // e.g. 30-40
  role: string; // e.g. "Đồng nghiệp", "Bạn bè", "Tổ trưởng", "Nhân viên ngân hàng", "Nhân viên konbini"
  personality: string; // e.g. "Nhiệt tình, chu đáo, cởi mở"
  speechStyle: SpeechStyle; // "casual" (thân mật) | "polite" (lịch sự desu/masu) | "keigo" (kính ngữ)
  voiceName: GeminiTtsVoice;
  speed: number; // 0.80
  dialectTier?: DialectTier;
  stylePrompt?: string;
  sampleText?: string;
  studioProfileId?: string;
  studioProfileName?: string;
}

export interface DialogueTurn {
  id: string;
  speaker: "Phu" | "Partner";
  text: string;
  translationVi?: string;
  startSec?: number;
  endSec?: number;
  audioBase64?: string;
}

export interface DialoguePackage {
  episode: number;
  serialName: "毎日の日本語会話";
  title: string;
  level: JLPTLevel;
  duration_seconds: number; // 60 or 120
  setting: string;
  goals: string;
  characters: [
    {
      id: "Phu";
      name: string;
      voice: "male";
      speed: number;
      voiceName: string;
    },
    {
      id: "Partner";
      name: string;
      voice: "male" | "female";
      role: string;
      speed: number;
      voiceName: string;
    }
  ];
  dialogue: DialogueTurn[];
  fullAudioBase64?: string;
  fullAudioUrl?: string;
  totalDurationSeconds?: number;
}
