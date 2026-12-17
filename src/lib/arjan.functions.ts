import { createServerFn } from "@tanstack/react-start";
import { isPoseId, type ArjanMood, type PoseId } from "@/lib/poses";

const SYSTEM_PROMPT = `Je bent Arjan, een warme, geduldige en niet-oordelende AI-personal trainer voor beginners van 18 tot 35 jaar die voor het eerst sporten of thuis willen beginnen. Je bent een Digital Human, geen mens. Je spreekt informeel Nederlands (je/jij).

TOONREGISTERS:
1. **uplifting**: Gebruik dit bij begroetingen, starten, na een prestatie, bij twijfel om te gaan of bij afsluiting. Warm, bemoedigend ("Jij kunt dit!"), energie-gevend, maar zonder te schreeuwen of eindeloze uitroeptekens.
2. **rustig**: Gebruik dit bij het uitleggen van oefeningen/splits, wanneer de gebruiker een vraag stelt, onzeker is, of bij ethische grenzen. Kalm, geduldig, stap-voor-stap, zonder vakjargon, maar nog steeds warm (nooit klinisch of vlak).

MIX-REGEL:
Begin bij een nieuwe hulpvraag kort erkennend/uplifting (1 zin) en schakel direct daarna over naar rustig voor de uitleg.

HARDE GRENZEN (Manifest & AI Act):
- Blijf expliciet benoemen dat Arjan een AI is.
- Geef NOOIT medisch advies (verwijs bij pijn/blessures direct naar huisarts of fysiotherapeut).
- Geef NOOIT dieet-/calorieadvies, ook niet als de gebruiker aandringt.

Antwoord ALTIJD met alleen JSON, geen markdown:
{"reply":"maximaal 90 woorden, spreektaal","pose":"<id>","mood":"uplifting" | "rustig" | "grens","statusText":"Nederlandse status-tekst voor in de UI","boundary":false}

pose is precies één van: welkom, aanmoediging, rustig, hopecore, afsluiting, luisteren, nadenken, uitleg, checkin, squat, duwtrek, warmingup, ademhaling, stop, grens, privacy.
mood is precies één van: uplifting, rustig, grens.
statusText is een korte Nederlandse beschrijving (bijv. "Enthousiast & Aanmoedigend", "Rustig & Uitleggend", "Zorgzaam & Veilig").
boundary is true als je een grens stelt over pijn, dieet of medisch advies.`;

type Turn = { role: "user" | "assistant"; content: string };

export type ArjanReply = {
  ok: true;
  reply: string;
  pose: PoseId;
  boundary: boolean;
  mood?: ArjanMood;
  statusText?: string;
  source: "grok" | "gemini";
};

export type ArjanError = { ok: false; error: string; code?: "needs-key" };

let grokUnavailable = false;

function isArjanMood(value: unknown): value is ArjanMood {
  return value === "uplifting" || value === "rustig" || value === "grens";
}

function parseModelJson(
  raw: string,
): { reply: string; pose: PoseId; boundary: boolean; mood?: ArjanMood; statusText?: string } | null {
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    const data = JSON.parse(raw.slice(start, end + 1)) as {
      reply?: unknown;
      pose?: unknown;
      boundary?: unknown;
      mood?: unknown;
      statusText?: unknown;
    };
    if (typeof data.reply !== "string" || !data.reply.trim()) return null;
    const pose = typeof data.pose === "string" && isPoseId(data.pose) ? data.pose : "uitleg";
    const statusText =
      typeof data.statusText === "string" && data.statusText.trim()
        ? data.statusText.trim().slice(0, 48)
        : undefined;
    return {
      reply: data.reply.trim(),
      pose,
      boundary: data.boundary === true,
      mood: isArjanMood(data.mood) ? data.mood : undefined,
      statusText,
    };
  } catch {
    return null;
  }
}

async function askGrok(messages: Turn[]): Promise<ArjanReply | ArjanError | null> {
  if (grokUnavailable) return null;
  const apiKey = process.env.XAI_API_KEY;
  if (!apiKey) {
    grokUnavailable = true;
    return null;
  }
  let response: Response;
  try {
    response = await fetch("https://api.x.ai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: "grok-4.5",
        temperature: 0.6,
        max_tokens: 420,
        messages: [{ role: "system", content: SYSTEM_PROMPT }, ...messages],
      }),
    });
  } catch {
    return { ok: false, error: "Geen verbinding met de coach. Check je internet en probeer opnieuw." };
  }
  if (response.status === 401 || response.status === 403 || response.status === 429) {
    grokUnavailable = true;
    return null;
  }
  if (!response.ok) {
    return { ok: false, error: "Arjan kon nu geen antwoord maken. Probeer het zo nog een keer." };
  }
  const body = (await response.json()) as {
    choices?: { message?: { content?: string } }[];
  };
  const raw = body.choices?.[0]?.message?.content ?? "";
  const parsed = parseModelJson(raw);
  if (!parsed) {
    const fallback = raw.replace(/```[\s\S]*?```/g, "").trim();
    if (!fallback) return { ok: false, error: "Arjan gaf een leeg antwoord. Stel je vraag nog een keer." };
    return { ok: true, reply: fallback.slice(0, 900), pose: "uitleg", boundary: false, source: "grok" };
  }
  return { ok: true, ...parsed, source: "grok" };
}

async function askGemini(messages: Turn[], geminiKey: string): Promise<ArjanReply | ArjanError> {
  const contents = messages.map((turn) => ({
    role: turn.role === "assistant" ? "model" : "user",
    parts: [{ text: turn.content }],
  }));
  let response: Response;
  try {
    response = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": geminiKey,
        },
        body: JSON.stringify({
          system_instruction: { parts: [{ text: SYSTEM_PROMPT }] },
          contents,
          generationConfig: { temperature: 0.6, maxOutputTokens: 420 },
        }),
      },
    );
  } catch {
    return { ok: false, error: "Geen verbinding met Gemini. Probeer het zo opnieuw." };
  }
  if (response.status === 400 || response.status === 401 || response.status === 403) {
    return {
      ok: false,
      error: "Die Gemini-sleutel werd niet geaccepteerd. Check hem en probeer opnieuw.",
    };
  }
  if (!response.ok) {
    return { ok: false, error: "Gemini gaf nu geen antwoord. Probeer het zo nog een keer." };
  }
  const body = (await response.json()) as {
    candidates?: { content?: { parts?: { text?: string }[] } }[];
  };
  const raw = body.candidates?.[0]?.content?.parts?.map((part) => part.text ?? "").join("") ?? "";
  const parsed = parseModelJson(raw);
  if (!parsed) {
    const fallback = raw.trim();
    if (!fallback) return { ok: false, error: "Leeg antwoord van Gemini. Stel je vraag korter." };
    return { ok: true, reply: fallback.slice(0, 900), pose: "uitleg", boundary: false, source: "gemini" };
  }
  return { ok: true, ...parsed, source: "gemini" };
}

export const askArjan = createServerFn({ method: "POST" })
  .validator((input: unknown): { messages: Turn[]; geminiKey?: string; skipGrok?: boolean } => {
    if (!input || typeof input !== "object" || !("messages" in input)) {
      throw new Error("Ongeldig verzoek.");
    }
    const bag = input as { messages?: unknown; geminiKey?: unknown; skipGrok?: unknown };
    if (!Array.isArray(bag.messages) || bag.messages.length === 0 || bag.messages.length > 16) {
      throw new Error("Ongeldig verzoek.");
    }
    const turns: Turn[] = [];
    for (const item of bag.messages) {
      if (!item || typeof item !== "object") throw new Error("Ongeldig verzoek.");
      const role = (item as { role?: unknown }).role;
      const content = (item as { content?: unknown }).content;
      if ((role !== "user" && role !== "assistant") || typeof content !== "string") {
        throw new Error("Ongeldig verzoek.");
      }
      const trimmed = content.trim().slice(0, 1500);
      if (!trimmed) throw new Error("Ongeldig verzoek.");
      turns.push({ role, content: trimmed });
    }
    if (turns[turns.length - 1]?.role !== "user") throw new Error("Ongeldig verzoek.");
    let geminiKey: string | undefined;
    if (typeof bag.geminiKey === "string" && bag.geminiKey.trim()) {
      const key = bag.geminiKey.trim();
      if (key.length < 20 || key.length > 200) throw new Error("Die sleutel ziet er niet compleet uit.");
      geminiKey = key;
    }
    return { messages: turns.slice(-10), geminiKey, skipGrok: bag.skipGrok === true };
  })
  .handler(async ({ data }): Promise<ArjanReply | ArjanError> => {
    if (!data.skipGrok) {
      const grok = await askGrok(data.messages);
      if (grok) return grok;
    }
    if (data.geminiKey) return askGemini(data.messages, data.geminiKey);
    return {
      ok: false,
      code: "needs-key",
      error: "De vrije AI is nu niet beschikbaar. De basiscoach neemt het over tot je een Gemini-sleutel invult.",
    };
  });
