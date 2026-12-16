import { useEffect, useId, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { KeyRound, Mic, RotateCcw, Send, Volume2, VolumeX, X } from "lucide-react";
import { askArjan } from "@/lib/arjan.functions";
import { localCoach, type ArjanMood } from "@/lib/local-coach";
import { hearArjan, speakArjan } from "@/lib/speak.functions";
import { POSE_IDS, POSE_LABEL, poseFromUserText, poseSrc, type PoseId } from "@/lib/poses";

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
  text: "Hoi! Wat goed dat je er bent — die eerste stap heb je al gezet. Ik ben Arjan, jouw digitale AI-coach. Geen haast, geen oordeel: waar zullen we vandaag samen rustig mee beginnen?",
  pose: "welkom",
  mood: "uplifting",
  statusText: "Enthousiast & Aanmoedigend",
};

const STARTERS = [
  "Ik wil beginnen, maar ik weet niet waar.",
  "Ik voel me onzeker in de sportschool.",
  "Kun je een squat uitleggen?",
  "Mijn knie doet soms pijn.",
];

function deriveFallbackMood(pose: PoseId, boundary?: boolean): { mood: ArjanMood; statusText: string } {
  if (boundary || pose === "stop" || pose === "grens" || pose === "privacy") {
    return { mood: "grens", statusText: "Zorgzaam & Veilig" };
  }
  if (pose === "welkom" || pose === "aanmoediging" || pose === "hopecore" || pose === "afsluiting") {
    return { mood: "uplifting", statusText: "Enthousiast & Aanmoedigend" };
  }
  return { mood: "rustig", statusText: "Rustig & Uitleggend" };
}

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
    const pose = data.pose && POSE_IDS.includes(data.pose) ? data.pose : "welkom";
    const fallback = deriveFallbackMood(pose);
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

function browserVoice(text: string) {
  if (typeof window === "undefined" || !window.speechSynthesis) return;
  window.speechSynthesis.cancel();
  const utter = new SpeechSynthesisUtterance(text);
  utter.lang = "nl-NL";
  utter.rate = 0.96;
  const dutch = window.speechSynthesis.getVoices().find((voice) => voice.lang.toLowerCase().startsWith("nl"));
  if (dutch) utter.voice = dutch;
  window.speechSynthesis.speak(utter);
}

export function ArjanApp() {
  const ask = useServerFn(askArjan);
  const speak = useServerFn(speakArjan);
  const inputId = useId();
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([WELCOME]);
  const [pose, setPose] = useState<PoseId>("welkom");
  const [currentMood, setCurrentMood] = useState<ArjanMood>("uplifting");
  const [currentStatusText, setCurrentStatusText] = useState<string>("Enthousiast & Aanmoedigend");
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [pending, setPending] = useState(false);
  const [voice, setVoice] = useState(true);
  const [hydrated, setHydrated] = useState(false);
  const [geminiKey, setGeminiKey] = useState("");
  const [keyDraft, setKeyDraft] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [skipGrok, setSkipGrok] = useState(false);
  const [listening, setListening] = useState(false);
  const [hearing, setHearing] = useState(false);
  const [micNote, setMicNote] = useState("");
  const skipSpeak = useRef(true);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const clipCache = useRef<Map<string, string>>(new Map());
  const heardRef = useRef("");
  const discardRef = useRef(false);
  const silenceRef = useRef<number | null>(null);
  const recogRef = useRef<BrowserRecognition | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const sendRef = useRef<(text: string) => void>(() => { });
  const hear = useServerFn(hearArjan);

  useEffect(() => {
    const saved = loadSession();
    if (saved) {
      setMessages(saved.messages);
      setPose(saved.pose);
      setCurrentMood(saved.mood);
      setCurrentStatusText(saved.statusText);
      setOpen(true);
    }
    const storedVoice = sessionStorage.getItem(VOICE_KEY);
    if (storedVoice === "off") setVoice(false);
    const storedKey = sessionStorage.getItem(GEMINI_KEY) ?? "";
    if (storedKey) setGeminiKey(storedKey);
    if (sessionStorage.getItem(SKIP_GROK_KEY) === "1") setSkipGrok(true);
    setHydrated(true);
  }, []);

  useEffect(() => {
    return () => {
      discardRef.current = true;
      recogRef.current?.abort();
      if (recorderRef.current && recorderRef.current.state !== "inactive") recorderRef.current.stop();
      streamRef.current?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    const hasUser = messages.some((message) => message.role === "user");
    if (!hasUser) {
      sessionStorage.removeItem(STORAGE_KEY);
      return;
    }
    sessionStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ messages, pose, mood: currentMood, statusText: currentStatusText }),
    );
  }, [hydrated, messages, pose, currentMood, currentStatusText]);

  useEffect(() => {
    if (!hydrated) return;
    sessionStorage.setItem(VOICE_KEY, voice ? "on" : "off");
  }, [hydrated, voice]);

  useEffect(() => {
    const node = listRef.current;
    if (!node) return;
    node.scrollTop = node.scrollHeight;
  }, [messages, open, pending]);

  function stopSpeaking() {
    window.speechSynthesis?.cancel();
    const playing = audioRef.current;
    if (playing) {
      playing.pause();
      playing.src = "";
      audioRef.current = null;
    }
  }

  async function speakDutch(text: string) {
    stopSpeaking();
    const cached = clipCache.current.get(text);
    try {
      let url = cached;
      if (!url) {
        const result = await speak({ data: { text } });
        if (!result.ok) {
          browserVoice(text);
          return;
        }
        const binary = atob(result.audioBase64);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
        url = URL.createObjectURL(new Blob([bytes], { type: result.mime }));
        clipCache.current.set(text, url);
      }
      const audio = new Audio(url);
      audioRef.current = audio;
      await audio.play();
    } catch {
      browserVoice(text);
    }
  }

  useEffect(() => {
    if (!voice || !hydrated) return;
    const last = messages[messages.length - 1];
    if (!last || last.role !== "assistant") return;
    if (skipSpeak.current) {
      skipSpeak.current = false;
      return;
    }
    void speakDutch(last.text);
  }, [messages, voice, hydrated]);

  function toggleVoice() {
    setVoice((current) => {
      if (current) stopSpeaking();
      return !current;
    });
  }

  async function send(text: string) {
    const content = text.trim();
    if (!content || pending) return;
    setOpen(true);
    setDraft("");
    const userMessage: ChatMessage = {
      id: crypto.randomUUID(),
      role: "user",
      text: content,
    };
    const history = [...messages, userMessage];
    setMessages(history);
    setPose("nadenken");
    setCurrentMood("rustig");
    setCurrentStatusText("Even nadenken…");
    setPending(true);

    const turns = history.slice(-10).map((message) => ({
      role: message.role,
      content: message.text,
    }));
    const hint = poseFromUserText(content);
    try {
      const result = await ask({
        data: {
          messages: turns,
          geminiKey: geminiKey || undefined,
          skipGrok,
        },
      });
      if (!result.ok && result.code === "needs-key") {
        setSkipGrok(true);
        sessionStorage.setItem(SKIP_GROK_KEY, "1");
        setShowKey(true);
        const local = localCoach(content, turns);
        const nextPose = hint?.pose ?? local.pose;
        const boundary = hint?.boundary || local.boundary;
        const fallback = deriveFallbackMood(nextPose, boundary);
        const nextMood = local.mood ?? fallback.mood;
        const nextStatusText = local.statusText ?? fallback.statusText;
        setMessages((current) => [
          ...current,
          {
            id: crypto.randomUUID(),
            role: "assistant",
            text: local.reply,
            pose: nextPose,
            boundary,
            mood: nextMood,
            statusText: nextStatusText,
          },
        ]);
        setPose(nextPose);
        setCurrentMood(nextMood);
        setCurrentStatusText(nextStatusText);
        return;
      }
      if (!result.ok) {
        setShowKey(true);
        setMessages((current) => [
          ...current,
          {
            id: crypto.randomUUID(),
            role: "assistant",
            text: result.error,
            pose: "rustig",
            mood: "rustig",
            statusText: "Rustig & Uitleggend",
          },
        ]);
        setPose("rustig");
        setCurrentMood("rustig");
        setCurrentStatusText("Rustig & Uitleggend");
        return;
      }
      const nextPose = hint?.pose ?? result.pose;
      const boundary = hint?.boundary || result.boundary;
      const fallback = deriveFallbackMood(nextPose, boundary);
      const apiWithMood = result as typeof result & { mood?: ArjanMood; statusText?: string };
      const nextMood = apiWithMood.mood ?? fallback.mood;
      const nextStatusText = apiWithMood.statusText ?? fallback.statusText;
      setMessages((current) => [
        ...current,
        {
          id: crypto.randomUUID(),
          role: "assistant",
          text: result.reply,
          pose: nextPose,
          boundary,
          mood: nextMood,
          statusText: nextStatusText,
        },
      ]);
      setPose(nextPose);
      setCurrentMood(nextMood);
      setCurrentStatusText(nextStatusText);
    } catch {
      setMessages((current) => [
        ...current,
        {
          id: crypto.randomUUID(),
          role: "assistant",
          text: "Er ging iets mis aan mijn kant. Je vraag is niet weg. Probeer het nog een keer.",
          pose: "rustig",
          mood: "rustig",
          statusText: "Rustig & Uitleggend",
        },
      ]);
      setPose("rustig");
      setCurrentMood("rustig");
      setCurrentStatusText("Rustig & Uitleggend");
    } finally {
      setPending(false);
      inputRef.current?.focus();
    }
  }

  sendRef.current = (text: string) => {
    void send(text);
  };

  function clearSilence() {
    if (silenceRef.current != null) window.clearTimeout(silenceRef.current);
    silenceRef.current = null;
  }

  function finishHeard() {
    clearSilence();
    recogRef.current = null;
    setListening(false);
    const discard = discardRef.current;
    discardRef.current = false;
    const text = heardRef.current.replace(/\s+/g, " ").trim();
    heardRef.current = "";
    setDraft("");
    if (!discard && text) {
      setMicNote("");
      sendRef.current(text);
    }
  }

  function stopMic(discard = false) {
    if (discard) discardRef.current = true;
    clearSilence();
    const recognition = recogRef.current;
    if (recognition) {
      try {
        recognition.stop();
      } catch {
        finishHeard();
      }
      return;
    }
    const recorder = recorderRef.current;
    if (recorder && recorder.state !== "inactive") {
      recorder.stop();
      return;
    }
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    setListening(false);
    if (discard) discardRef.current = false;
  }

  function startBrowserListen() {
    const Ctor = recognitionCtor();
    if (!Ctor) return false;
    stopSpeaking();
    setMicNote("");
    setOpen(true);
    setPose("luisteren");
    setCurrentMood("rustig");
    setCurrentStatusText("Luistert mee…");
    const recognition = new Ctor();
    recognition.lang = "nl-NL";
    recognition.interimResults = true;
    recognition.continuous = true;
    heardRef.current = "";
    recognition.onresult = (event) => {
      let text = "";
      for (let index = 0; index < event.results.length; index += 1) {
        text += event.results[index]?.[0]?.transcript ?? "";
      }
      heardRef.current = text;
      setDraft(text);
      clearSilence();
      silenceRef.current = window.setTimeout(() => {
        try {
          recognition.stop();
        } catch {
          finishHeard();
        }
      }, 1400);
    };
    recognition.onerror = (event) => {
      if (event.error === "not-allowed" || event.error === "service-not-allowed") {
        setMicNote("Microfoon is geblokkeerd. Sta de microfoon toe in je browser.");
      } else if (event.error === "no-speech") {
        setMicNote("Ik hoorde niks. Probeer het nog eens.");
      }
    };
    recognition.onend = () => finishHeard();
    recogRef.current = recognition;
    try {
      recognition.start();
      setListening(true);
      setMicNote("Ik luister. Na een korte stilte stuur ik je zin.");
      return true;
    } catch {
      recogRef.current = null;
      return false;
    }
  }

  async function uploadRecording(mime: string) {
    const discard = discardRef.current;
    discardRef.current = false;
    const blob = new Blob(chunksRef.current, { type: mime });
    chunksRef.current = [];
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    recorderRef.current = null;
    setListening(false);
    if (discard || blob.size < 800) {
      if (!discard) setMicNote("Ik hoorde niks. Probeer het nog eens.");
      return;
    }
    setHearing(true);
    setMicNote("Ik schrijf mee…");
    try {
      const audioBase64 = await blobToBase64(blob);
      const result = await hear({ data: { audioBase64, mime } });
      setMicNote("");
      if (!result.ok) {
        setMicNote(result.error);
        return;
      }
      setDraft("");
      sendRef.current(result.text);
    } catch {
      setMicNote("Ik kon je niet verstaan. Typ het anders even.");
    } finally {
      setHearing(false);
    }
  }

  async function startRecorder() {
    if (!navigator.mediaDevices?.getUserMedia) {
      setMicNote("Inspreken werkt niet in deze browser.");
      return;
    }
    stopSpeaking();
    setMicNote("");
    setOpen(true);
    setPose("luisteren");
    setCurrentMood("rustig");
    setCurrentStatusText("Luistert mee…");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
      });
      streamRef.current = stream;
      const preferred = "audio/webm;codecs=opus";
      const mime = MediaRecorder.isTypeSupported(preferred)
        ? preferred
        : MediaRecorder.isTypeSupported("audio/webm")
          ? "audio/webm"
          : "";
      const recorder = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (event) => {
        if (event.data.size) chunksRef.current.push(event.data);
      };
      recorder.onstop = () => {
        void uploadRecording(recorder.mimeType || "audio/webm");
      };
      recorder.start();
      recorderRef.current = recorder;
      setListening(true);
      setMicNote("Ik luister. Tik nog eens als je klaar bent.");
    } catch {
      setMicNote("Microfoon is geblokkeerd. Sta de microfoon toe in je browser.");
    }
  }

  async function toggleMic() {
    if (pending || hearing) return;
    if (listening) {
      stopMic(false);
      return;
    }
    if (!startBrowserListen()) await startRecorder();
  }

  function saveKey() {
    const next = keyDraft.trim();
    if (next.length < 20) return;
    sessionStorage.setItem(GEMINI_KEY, next);
    setGeminiKey(next);
    setKeyDraft("");
    setShowKey(false);
  }

  function clearKey() {
    sessionStorage.removeItem(GEMINI_KEY);
    setGeminiKey("");
    setShowKey(true);
  }

  function resetChat() {
    stopMic(true);
    stopSpeaking();
    skipSpeak.current = true;
    setMessages([WELCOME]);
    setPose("welkom");
    setCurrentMood("uplifting");
    setCurrentStatusText("Enthousiast & Aanmoedigend");
    setDraft("");
    sessionStorage.removeItem(STORAGE_KEY);
  }

  return (
    <div className="arjan-app">
      <header className="flex items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <div className="min-w-0">
          <p className="text-xs font-semibold tracking-[0.18em] text-muted uppercase">AI-coach</p>
          <h1 className="truncate text-lg font-extrabold tracking-tight text-ink">Arjan</h1>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowKey((current) => !current)}
            aria-pressed={showKey || Boolean(geminiKey)}
            aria-label={geminiKey ? "Gemini-sleutel beheren" : "Gemini-sleutel invullen"}
            className="grid size-11 place-items-center rounded-full border border-line bg-cream text-ink"
          >
            <KeyRound className="size-5" />
          </button>
          <button
            type="button"
            onClick={toggleVoice}
            aria-pressed={voice}
            aria-label={voice ? "Stem uit" : "Stem aan"}
            className="grid size-11 place-items-center rounded-full border border-line bg-cream text-ink"
          >
            {voice ? <Volume2 className="size-5" /> : <VolumeX className="size-5" />}
          </button>
          <button
            type="button"
            onClick={resetChat}
            aria-label="Gesprek wissen"
            className="grid size-11 place-items-center rounded-full border border-line bg-cream text-ink"
          >
            <RotateCcw className="size-5" />
          </button>
        </div>
      </header>

      {showKey && (
        <form
          className="mx-4 mb-1 flex flex-col gap-2 rounded-2xl border border-line bg-cream px-3 py-3 sm:mx-6 sm:flex-row sm:items-center"
          onSubmit={(event) => {
            event.preventDefault();
            saveKey();
          }}
        >
          <p className="text-sm text-ink sm:max-w-xs">
            {geminiKey
              ? "Gemini-sleutel staat in deze tab. Wis hem wanneer je wilt."
              : "Voor vrije vragen: plak je Gemini-sleutel. Alleen in deze tab, niet in een account."}
          </p>
          {geminiKey ? (
            <button
              type="button"
              onClick={clearKey}
              className="h-11 rounded-full bg-sun px-4 text-sm font-extrabold text-ink"
            >
              Sleutel wissen
            </button>
          ) : (
            <>
              <label className="sr-only" htmlFor="gemini-key">
                Gemini API-sleutel
              </label>
              <input
                id="gemini-key"
                value={keyDraft}
                onChange={(event) => setKeyDraft(event.target.value)}
                autoComplete="off"
                spellCheck={false}
                placeholder="Gemini API-sleutel"
                className="h-11 min-w-0 flex-1 rounded-2xl border border-line bg-paper px-3 text-base text-ink outline-none"
              />
              <button
                type="submit"
                className="h-11 rounded-full bg-sun px-4 text-sm font-extrabold text-ink"
              >
                Bewaar in deze tab
              </button>
            </>
          )}
        </form>
      )}

      <main className={open ? "arjan-stage is-open" : "arjan-stage"}>
        <div className="arjan-frame">
          <img
            key={pose}
            src={poseSrc(pose)}
            alt={`Arjan, pose: ${POSE_LABEL[pose]}`}
            className="arjan-photo pose-fade"
            width={880}
            height={880}
          />
        </div>
        <p className="mt-1 rounded-full bg-cream px-3 py-1 text-sm font-semibold text-ink">
          {pending ? "Even denken…" : currentStatusText || POSE_LABEL[pose]}
        </p>
      </main>

      {!open && (
        <div className="arjan-dock">
          <div className="max-w-md text-center">
            <p className="text-base font-semibold text-ink">
              Goed dat je er bent. We doen dit stap voor stap.
            </p>
            <p className="mt-1 text-sm text-muted">
              Ik ben een AI, geen mens. Bij pijn verwijs ik je door. Ik geef geen dieetadvies.
            </p>
          </div>
          <div className="arjan-starters">
            {STARTERS.map((starter) => (
              <button
                key={starter}
                type="button"
                onClick={() => void send(starter)}
                className="shrink-0 rounded-full border border-line bg-cream px-3 py-2 text-sm font-semibold text-ink"
              >
                {starter}
              </button>
            ))}
          </div>
          <div className="flex items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => {
                setOpen(true);
                setPose("luisteren");
                setCurrentMood("rustig");
                setCurrentStatusText("Luistert mee…");
                requestAnimationFrame(() => inputRef.current?.focus());
              }}
              className="h-12 rounded-full bg-sun px-6 text-base font-extrabold text-ink"
            >
              Start gesprek
            </button>
            <button
              type="button"
              onClick={() => void toggleMic()}
              aria-label="Inspreken"
              className="grid size-12 place-items-center rounded-full bg-ink text-cream"
            >
              <Mic className="size-5" />
            </button>
          </div>
        </div>
      )}

      <section
        className={open ? "arjan-sheet is-open" : "arjan-sheet"}
        aria-hidden={!open}
        inert={hydrated && !open ? true : undefined}
        aria-label="Gesprek met Arjan"
      >
        <div className="flex items-center justify-between px-4 pt-3 pb-2">
          <p className="text-sm font-bold text-ink">Gesprek</p>
          <button
            type="button"
            onClick={() => {
              stopMic(true);
              setOpen(false);
            }}
            aria-label="Gesprek inklappen"
            className="grid size-11 place-items-center rounded-full text-ink"
          >
            <X className="size-5" />
          </button>
        </div>
        <div ref={listRef} className="flex-1 space-y-3 overflow-y-auto px-4 pb-2" aria-live="polite">
          {messages.map((message) => (
            <div
              key={message.id}
              className={message.role === "user" ? "flex justify-end" : "flex justify-start"}
            >
              <div
                className={
                  message.role === "user"
                    ? "max-w-[85%] rounded-2xl bg-navy px-3 py-2 text-sm text-cream"
                    : `max-w-[85%] rounded-2xl bg-cream px-3 py-2 text-sm text-ink ${message.boundary ? "boundary-bubble" : ""
                    }`
                }
              >
                <p>{message.text}</p>
                {message.role === "assistant" && (
                  <button
                    type="button"
                    onClick={() => speakDutch(message.text)}
                    className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-muted"
                    aria-label="Bericht voorlezen"
                  >
                    <Volume2 className="size-3.5" />
                    Voorlezen
                  </button>
                )}
              </div>
            </div>
          ))}
          {pending && <p className="text-sm font-semibold text-muted">Arjan denkt mee…</p>}
        </div>
        <form
          className="flex items-end gap-2 border-t border-line px-3 py-3"
          onSubmit={(event) => {
            event.preventDefault();
            void send(draft);
          }}
        >
          <label className="sr-only" htmlFor={inputId}>
            Bericht aan Arjan
          </label>
          <textarea
            id={inputId}
            ref={inputRef}
            rows={1}
            value={draft}
            disabled={pending || hearing}
            placeholder={listening ? "Ik luister…" : "Typ of spreek je vraag…"}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                void send(draft);
              }
            }}
            className="max-h-24 min-h-11 flex-1 resize-none rounded-2xl border border-line bg-cream px-3 py-2 text-base text-ink outline-none"
          />
          <button
            type="button"
            onClick={() => void toggleMic()}
            disabled={pending || hearing}
            aria-pressed={listening}
            aria-label={listening ? "Stop met inspreken" : "Inspreken"}
            className={`grid size-11 shrink-0 place-items-center rounded-full disabled:opacity-40 ${listening ? "animate-pulse bg-sun text-ink" : "border border-line bg-cream text-ink"
              }`}
          >
            <Mic className="size-5" />
          </button>
          <button
            type="submit"
            disabled={pending || !draft.trim()}
            aria-label="Verstuur"
            className="grid size-11 shrink-0 place-items-center rounded-full bg-sun text-ink disabled:opacity-40"
          >
            <Send className="size-5" />
          </button>
        </form>
        {micNote && (
          <p className="px-4 text-xs font-semibold text-ink" aria-live="polite">
            {micNote}
          </p>
        )}
        <p className="px-4 pb-3 text-xs text-muted">
          Het gesprek blijft in deze tab. Bij pijn: huisarts of fysio. Geen dieetadvies.
        </p>
      </section>
    </div>
  );
}