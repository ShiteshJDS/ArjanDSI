import { useEffect, useId, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { KeyRound, Mic, RotateCcw, Send, Volume2, VolumeX, X } from "lucide-react";
import { askArjan } from "@/lib/arjan.functions";
import { localCoach } from "@/lib/local-coach";
import { hearArjan, speakArjan } from "@/lib/speak.functions";
import {
  moodForPose,
  POSE_IDS,
  POSE_LABEL,
  poseFromUserText,
  poseSrc,
  type ArjanMood,
  type PoseId,
} from "@/lib/poses";

type ChatMessage = {
  id: string;
  role: "user" | "assistant";
  text: string;
  pose?: PoseId;
  boundary?: boolean;
  mood?: ArjanMood;
  statusText?: string;
};

const STORAGE_KEY = "arjan-session-v1";
const VOICE_KEY = "arjan-voice";
const GEMINI_KEY = "arjan-gemini-key";
const SKIP_GROK_KEY = "arjan-skip-grok";

const WELCOME: ChatMessage = {
  id: "welcome",
  role: "assistant",
  text: "Hoi! Wat goed dat je er bent, die eerste stap heb je al gezet. Ik ben Arjan, jouw digitale coach. Zonder haast of oordeel: waar zullen we vandaag samen rustig mee beginnen?",
  pose: "hopecore",
  mood: "uplifting",
  statusText: "Enthousiast!",
};

const STARTERS = [
  "Ik wil beginnen, maar ik weet niet waar.",
  "Ik voel me onzeker in de sportschool.",
  "Kun je een squat uitleggen?",
  "Mijn knie doet soms pijn.",
];

function loadSession(): {
  messages: ChatMessage[];
  pose: PoseId;
  mood: ArjanMood;
  statusText: string;
} | null {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw) as {
      messages?: ChatMessage[];
      pose?: PoseId;
      mood?: ArjanMood;
      statusText?: string;
    };
    if (!Array.isArray(data.messages) || !data.messages.some((message) => message.role === "user")) {
      return null;
    }
    const pose = data.pose && POSE_IDS.includes(data.pose) ? data.pose : "hopecore";
    const fallback = moodForPose(pose);
    return {
      messages: data.messages.slice(-24),
      pose,
      mood: data.mood ?? fallback.mood,
      statusText: data.statusText ?? fallback.statusText,
    };
  } catch {
    return null;
  }
}

type BrowserRecognition = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
};

function recognitionCtor(): (new () => BrowserRecognition) | null {
  if (typeof window === "undefined") return null;
  const host = window as Window & {
    SpeechRecognition?: new () => BrowserRecognition;
    webkitSpeechRecognition?: new () => BrowserRecognition;
  };
  return host.SpeechRecognition ?? host.webkitSpeechRecognition ?? null;
}

function blobToBase64(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? "").split(",")[1] ?? "");
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

const MOOD_VOICE: Record<ArjanMood, { rate: number; pitch: number }> = {
  uplifting: { rate: 1.04, pitch: 1.12 },
  rustig: { rate: 0.92, pitch: 0.98 },
  grens: { rate: 0.94, pitch: 1.0 },
};

function browserVoice(
  text: string,
  onStart: () => void,
  onDone: () => void,
  mood: ArjanMood = "rustig",
) {
  if (typeof window === "undefined" || !window.speechSynthesis) {
    onDone();
    return;
  }
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = "nl-NL";
    const voiceMood = MOOD_VOICE[mood] ?? MOOD_VOICE.rustig;
    utter.rate = voiceMood.rate;
    utter.pitch = voiceMood.pitch;
    const dutch = window.speechSynthesis
      .getVoices()
      .find((voice) => voice.lang.toLowerCase().startsWith("nl"));
    if (dutch) utter.voice = dutch;
    // Koppel animatie (energielijnen) direct aan speechSynthesis lifecycle
    utter.onstart = onStart;
    utter.onend = onDone;
    utter.onerror = onDone;
    window.speechSynthesis.speak(utter);
  } catch {
    onDone();
  }
}
