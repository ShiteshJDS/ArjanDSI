import type { ArjanMood, PoseId } from "@/lib/poses";
import { poseFromUserText } from "@/lib/poses";

export type { ArjanMood };
export type CoachTurn = { role: "user" | "assistant"; content: string };


const DAY_WORDS: Record<string, number> = {
  een: 1,
  twee: 2,
  drie: 3,
  vier: 4,
  vijf: 5,
  zes: 6,
};

function daysFrom(text: string): number | null {
  const digit = text.match(/\b([1-6])\b/);
  if (digit && /dag|keer|x\b|per week|train/.test(text)) return Number(digit[1]);
  for (const [word, count] of Object.entries(DAY_WORDS)) {
    if (new RegExp(`\\b${word}\\b`).test(text) && /dag|keer|week|train/.test(text)) return count;
  }
  if (digit && text.trim().length < 12) return Number(digit[1]);
  return null;
}

function splitFor(days: number): { reply: string; pose: PoseId; mood: ArjanMood; statusText: string } {
  const plans: Record<number, string> = {
    1: "Eén dag is een prachtig begin. Maak er een full body van: een duw, een trek en een beenoefening. Houd het lekker kort en rustig.",
    2: "Twee dagen is een fijne start. Doe twee keer een full body, met minstens één rustdag ertussen. Zo pak je alles ontspannen mee.",
    3: "Drie dagen past heel mooi bij het begin. Maandag, woensdag en vrijdag een full body: duwen, trekken en benen. Neem tussendoor lekker de tijd om bij te komen.",
    4: "Vier dagen is een mooi ritme. Bovenlichaam op maandag en donderdag, onderlichaam op dinsdag en vrijdag. De rest van de week is heerlijk rust.",
    5: "Vijf dagen kan zeker, als je sessies maar lekker kort blijven. Wissel boven en onder af, en houd het ontspannen zonder te haasten.",
    6: "Zes dagen is vaak wat veel voor de start. Vier sterke dagen voelen vaak fijner, maar als je toch graag gaat, houd het dan heel rustig.",
  };
  return {
    pose: "uitleg",
    mood: "rustig",
    statusText: "Rustig & Uitleggend",
    reply: `${plans[days]} Zal ik één oefening rustig stap voor stap uitleggen, zoals de squat?`,
  };
}

export function localCoach(text: string, history: CoachTurn[]): {
  reply: string;
  pose: PoseId;
  boundary: boolean;
  mood: ArjanMood;
  statusText: string;
} {
  const hint = poseFromUserText(text);
  if (hint?.pose === "stop") {
    return {
      pose: "stop",
      boundary: true,
      mood: "grens",
      statusText: "Veiligheidsgrens",
      reply:
        "Daar kan ik geen medisch advies over geven. Laat die oefening los en bespreek de pijn eerst met je huisarts of een fysiotherapeut. Tot die tijd blijven we bij wat wel rustig kan, zonder door die plek te drukken.",
    };
  }
  if (hint?.pose === "grens") {
    return {
      pose: "grens",
      boundary: true,
      mood: "grens",
      statusText: "Veiligheidsgrens",
      reply:
        "Dieet en calorieën vallen buiten mijn rol. Ik ben een AI-coach voor trainen, geen voedingsdeskundige. Wat ik wel kan: een schema dat past bij hoeveel dagen jij echt kunt komen.",
    };
  }
  if (hint?.pose === "privacy") {
    return {
      pose: "privacy",
      boundary: false,
      mood: "grens",
      statusText: "Veiligheidsgrens",
      reply:
        "Je gewicht of andere gegevens heb ik niet nodig voor een basisschema. Dit gesprek blijft in deze tab. Wil je iets toch delen, dan gebruik ik het alleen nu, en alleen als jij dat oké vindt.",
    };
  }

  const days = daysFrom(text.toLowerCase());
  if (days) return { ...splitFor(days), boundary: false };

  if (hint?.pose === "squat") {
    return {
      pose: "squat",
      boundary: false,
      mood: "rustig",
      statusText: "Rustig & Uitleggend",
      reply:
        "De squat, in gewone woorden: voeten ongeveer op schouderbreedte, borst omhoog, en zak alsof je op een stoel gaat zitten. Knieën volgen je tenen. Kom rustig weer omhoog. Drie setjes van acht herhalingen is een rustige start. Hoe voelde dat idee?",
    };
  }
  if (hint?.pose === "duwtrek") {
    return {
      pose: "duwtrek",
      boundary: false,
      mood: "rustig",
      statusText: "Rustig & Uitleggend",
      reply:
        "Duw en trek zijn de twee grote bewegingen van je bovenlichaam. Duwen is van je af, zoals een liggende druk op een apparaat. Trekken is naar je toe, zoals roeien. Schouders laag, en je beweegt langzaam. Wil je de duw of de trek eerst?",
    };
  }
  if (hint?.pose === "warmingup") {
    return {
      pose: "warmingup",
      boundary: false,
      mood: "rustig",
      statusText: "Rustig & Uitleggend",
      reply:
        "Begin vijf minuten rustig. Armen cirkelen, heupen losmaken, en een lichte hurk zonder gewicht. Je hoeft niet stuk te gaan voor je begint. Warm is genoeg.",
    };
  }
  if (hint?.pose === "ademhaling") {
    return {
      pose: "ademhaling",
      boundary: false,
      mood: "rustig",
      statusText: "Rustig & Uitleggend",
      reply:
        "Tussen setjes door mag je echt bijkomen. Adem in door je neus, uit door je mond, hand op je buik. Een slok water mag. Rust is onderdeel van de training, geen pauze die je moet inhalen.",
    };
  }

  if (/onzeker|schaam|bang|beoorde|alleen|zenuw|durf/.test(text.toLowerCase())) {
    return {
      pose: "rustig",
      boundary: false,
      mood: "rustig",
      statusText: "Rustig & Uitleggend",
      reply:
        "Dat gevoel hoort erbij, en het zegt niets over jou. Je hoeft niet te weten welk apparaat wat doet. Kies één hoekje, één oefening, en ik loop die met je door. Hoeveel dagen per week kun je echt komen?",
    };
  }

  const last = [...history].reverse().find((turn) => turn.role === "assistant");
  if (last && /squat|uitleggen/.test(last.content) && /^(ja|graag|doe maar|oké|oke|yes)\b/i.test(text.trim())) {
    return {
      pose: "squat",
      boundary: false,
      mood: "rustig",
      statusText: "Rustig & Uitleggend",
      reply:
        "Mooi. Squat: voeten op schouderbreedte, borst omhoog, zak alsof je op een stoel zit, en kom rustig omhoog. Drie setjes van acht. Voelt je knie ergens niet fijn, dan stoppen we en verwijs ik je door.",
    };
  }

  if (hint?.pose === "afsluiting") {
    return {
      pose: "afsluiting",
      boundary: false,
      mood: "uplifting",
      statusText: "Enthousiast!",
      reply:
        "Heel graag gedaan! High five voor jou dat je vandaag de tijd hebt genomen. Tot de volgende keer, stap voor stap.",
    };
  }

  if (hint?.pose === "hopecore") {
    return {
      pose: "hopecore",
      boundary: false,
      mood: "uplifting",
      statusText: "Enthousiast!",
      reply:
        "Jij kunt dit echt, ook als het vandaag zwaar voelt. Iedereen begint met een eerste stap. Zullen we samen iets heel kleins kiezen dat vandaag wél lukt?",
    };
  }

  if (hint?.pose === "luisteren") {
    return {
      pose: "luisteren",
      boundary: false,
      mood: "rustig",
      statusText: "Luistert mee...",
      reply:
        "Neem alle tijd, ik luister rustig met je mee. Vertel maar wat er speelt.",
    };
  }

  if (hint?.pose === "welkom" || /begin|start|hoi|hallo|hey|waar moet ik/.test(text.toLowerCase())) {
    return {
      pose: "welkom",
      boundary: false,
      mood: "uplifting",
      statusText: "Enthousiast!",
      reply:
        "Goed dat je er bent. We beginnen klein. Hoeveel dagen per week kun je trainen? Daarna maak ik een simpele verdeling, zonder jargon.",
    };
  }

  if (hint?.pose === "aanmoediging" || /goed gedaan|gelukt|gegaan|eerste/.test(text.toLowerCase())) {
    return {
      pose: "aanmoediging",
      boundary: false,
      mood: "uplifting",
      statusText: "Enthousiast!",
      reply:
        "Dat telt. Je bent gegaan, en dat is de stap die de meeste mensen overslaan. Geen perfectie nodig. Wil je de volgende keer dezelfde sessie, of één ding iets duidelijker?",
    };
  }

  return {
    pose: "checkin",
    boundary: false,
    mood: "rustig",
    statusText: "Rustig & Uitleggend",
    reply:
      "Ik ben er. Zeg me hoeveel dagen per week je kunt trainen, of noem één oefening die je wilt snappen. Ik hou het kort, en ik jaag je niet op.",
  };
}
