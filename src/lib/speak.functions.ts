import { createServerFn } from "@tanstack/react-start";

const VOICE_ID = "JBFqnCBsd6RMkjVDRZzb";

async function keyFromEnvFile(): Promise<string | undefined> {
  try {
    const { readFileSync } = await import("node:fs");
    const text = readFileSync(".env", "utf8");
    for (const line of text.split("\n")) {
      const trimmed = line.trim();
      if (!trimmed.startsWith("ELEVENLABS_API_KEY=")) continue;
      const value = trimmed.slice("ELEVENLABS_API_KEY=".length).trim().replace(/^["']|["']$/g, "");
      return value || undefined;
    }
  } catch {
    return undefined;
  }
  return undefined;
}

async function elevenKey(): Promise<string | undefined> {
  const fromEnv = process.env.ELEVENLABS_API_KEY?.trim();
  return fromEnv || (await keyFromEnvFile());
}

export type SpeakResult =
  | { ok: true; audioBase64: string; mime: "audio/mpeg" }
  | { ok: false; error: string };

export const speakArjan = createServerFn({ method: "POST" })
  .validator((input: unknown): { text: string } => {
    if (!input || typeof input !== "object" || !("text" in input)) {
      throw new Error("Ongeldig verzoek.");
    }
    const text = (input as { text?: unknown }).text;
    if (typeof text !== "string") throw new Error("Ongeldig verzoek.");
    const trimmed = text.replace(/\s+/g, " ").trim().slice(0, 700);
    if (!trimmed) throw new Error("Ongeldig verzoek.");
    return { text: trimmed };
  })
  .handler(async ({ data }): Promise<SpeakResult> => {
    const apiKey = await elevenKey();
    if (!apiKey) return { ok: false, error: "Stem is even niet beschikbaar." };

    try {
      const { ElevenLabsClient } = await import("@elevenlabs/elevenlabs-js");
      const client = new ElevenLabsClient({ apiKey });
      const audio = await client.textToSpeech.convert(VOICE_ID, {
        text: data.text,
        modelId: "eleven_v4",
        languageCode: "nl",
        outputFormat: "mp3_44100_128",
        applyTextNormalization: "on",
        voiceSettings: {
          stability: 0.38,
          similarityBoost: 0.8,
        },
      });
      const reader = audio.getReader();
      const chunks: Uint8Array[] = [];
      let total = 0;
      for (;;) {
        const step = await reader.read();
        if (step.done) break;
        if (step.value?.byteLength) {
          chunks.push(step.value);
          total += step.value.byteLength;
        }
      }
      if (!total) return { ok: false, error: "Lege stem." };
      const merged = new Uint8Array(total);
      let offset = 0;
      for (const chunk of chunks) {
        merged.set(chunk, offset);
        offset += chunk.byteLength;
      }
      return { ok: true, audioBase64: Buffer.from(merged).toString("base64"), mime: "audio/mpeg" };
    } catch {
      return { ok: false, error: "De warme stem lukte niet. De browserstem neemt het over." };
    }
  });

export type HearResult = { ok: true; text: string } | { ok: false; error: string };

export const hearArjan = createServerFn({ method: "POST" })
  .validator((input: unknown): { audioBase64: string; mime: string } => {
    if (!input || typeof input !== "object") throw new Error("Ongeldig verzoek.");
    const audioBase64 = (input as { audioBase64?: unknown }).audioBase64;
    const mime = (input as { mime?: unknown }).mime;
    if (typeof audioBase64 !== "string" || typeof mime !== "string") throw new Error("Ongeldig verzoek.");
    if (!mime.startsWith("audio/") || audioBase64.length < 80 || audioBase64.length > 6_000_000) {
      throw new Error("Ongeldig verzoek.");
    }
    return { audioBase64, mime: mime.split(";")[0] || "audio/webm" };
  })
  .handler(async ({ data }): Promise<HearResult> => {
    const apiKey = await elevenKey();
    if (!apiKey) return { ok: false, error: "Inspreken is even niet beschikbaar." };
    try {
      const { ElevenLabsClient } = await import("@elevenlabs/elevenlabs-js");
      const client = new ElevenLabsClient({ apiKey });
      const bytes = Buffer.from(data.audioBase64, "base64");
      const file = new File([bytes], "spraak.webm", { type: data.mime });
      const result = await client.speechToText.convert({
        file,
        modelId: "scribe_v3",
        languageCode: "nld",
        tagAudioEvents: false,
        noVerbatim: true,
      });
      const text = "text" in result && typeof result.text === "string" ? result.text.trim() : "";
      if (!text) return { ok: false, error: "Ik hoorde niks. Probeer het nog eens." };
      return { ok: true, text: text.slice(0, 700) };
    } catch {
      return { ok: false, error: "Ik kon je niet verstaan. Typ het anders even." };
    }
  });

