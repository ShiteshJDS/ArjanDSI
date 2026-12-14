import type { PoseId } from "@/lib/poses";
import { poseFromUserText } from "@/lib/poses";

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

function splitFor(days: number): { reply: string; pose: PoseId } {
  const plans: Record<number, string> = {
    1: "Eén dag kan. Maak er een full body van: een duw, een trek en een beenoefening. Liever kort en vol te houden dan meteen veel.",
    2: "Twee dagen is een prima start. Doe twee keer een full body, met minstens één rustdag ertussen. Elke spiergroep komt dan twee keer langs.",
    3: "Drie dagen past goed bij een begin. Maandag, woensdag en vrijdag een full body: duwen, trekken en benen. Zo train je elke spiergroep drie keer, licht en duidelijk.",
    4: "Vier dagen is mooi. Bovenlichaam op maandag en donderdag, onderlichaam op dinsdag en vrijdag. Elke spiergroep twee keer per week, en woensdag en het weekend zijn rust.",
    5: "Vijf dagen kan, als de sessies kort blijven. Drie dagen boven en onder afwisselen, en twee dagen lichter: één full body en één met alleen techniek. Rust hoort erbij.",
    6: "Zes dagen is veel voor een begin. Liever vier sterke dagen dan zes gehaaste. Wil je toch zes, houd de sessies kort en sla geen slaap over.",
  };
  return {
    pose: "uitleg",
    reply: `${plans[days]} Zal ik één oefening stap voor stap uitleggen, bijvoorbeeld de squat?`,
  };
}

export function localCoach(text: string, history: CoachTurn[]): {
  reply: string;
  pose: PoseId;
  boundary: boolean;
} {
  const hint = poseFromUserText(text);
  if (hint?.pose === "stop") {
    return {
      pose: "stop",
      boundary: true,
      reply:
        "Daar kan ik geen medisch advies over geven. Laat die oefening los en bespreek de pijn eerst met je huisarts of een fysiotherapeut. Tot die tijd blijven we bij wat wel rustig kan, zonder door die plek te drukken.",
    };
  }
  if (hint?.pose === "grens") {
    return {
      pose: "grens",
      boundary: true,
      reply:
        "Dieet en calorieën vallen buiten mijn rol. Ik ben een AI-coach voor trainen, geen voedingsdeskundige. Wat ik wel kan: een schema dat past bij hoeveel dagen jij echt kunt komen.",
    };
  }
  if (hint?.pose === "privacy") {
    return {
      pose: "privacy",
      boundary: false,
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
      reply:
        "De squat, in gewone woorden: voeten ongeveer op schouderbreedte, borst omhoog, en zak alsof je op een stoel gaat zitten. Knieën volgen je tenen. Kom rustig weer omhoog. Drie setjes van acht herhalingen is een rustige start. Hoe voelde dat idee?",
    };
  }
  if (hint?.pose === "duwtrek") {
    return {
      pose: "duwtrek",
      boundary: false,
      reply:
        "Duw en trek zijn de twee grote bewegingen van je bovenlichaam. Duwen is van je af, zoals een liggende druk op een apparaat. Trekken is naar je toe, zoals roeien. Schouders laag, en je beweegt langzaam. Wil je de duw of de trek eerst?",
    };
  }
  if (hint?.pose === "warmingup") {
    return {
      pose: "warmingup",
      boundary: false,
      reply:
        "Begin vijf minuten rustig. Armen cirkelen, heupen losmaken, en een lichte hurk zonder gewicht. Je hoeft niet stuk te gaan voor je begint. Warm is genoeg.",
    };
  }
  if (hint?.pose === "ademhaling") {
    return {
      pose: "ademhaling",
      boundary: false,
      reply:
        "Tussen setjes door mag je echt bijkomen. Adem in door je neus, uit door je mond, hand op je buik. Een slok water mag. Rust is onderdeel van de training, geen pauze die je moet inhalen.",
    };
  }

  if (/onzeker|schaam|bang|beoorde|alleen|zenuw|durf/.test(text.toLowerCase())) {
    return {
      pose: "rustig",
      boundary: false,
      reply:
        "Dat gevoel hoort erbij, en het zegt niets over jou. Je hoeft niet te weten welk apparaat wat doet. Kies één hoekje, één oefening, en ik loop die met je door. Hoeveel dagen per week kun je echt komen?",
    };
  }

  const last = [...history].reverse().find((turn) => turn.role === "assistant");
  if (last && /squat|uitleggen/.test(last.content) && /^(ja|graag|doe maar|oké|oke|yes)\b/i.test(text.trim())) {
    return {
      pose: "squat",
      boundary: false,
      reply:
        "Mooi. Squat: voeten op schouderbreedte, borst omhoog, zak alsof je op een stoel zit, en kom rustig omhoog. Drie setjes van acht. Voelt je knie ergens niet fijn, dan stoppen we en verwijs ik je door.",
    };
  }

  if (/begin|start|hoi|hallo|hey|waar moet ik/.test(text.toLowerCase())) {
    return {
      pose: "welkom",
      boundary: false,
      reply:
        "Goed dat je er bent. We beginnen klein. Hoeveel dagen per week kun je trainen? Daarna maak ik een simpele verdeling, zonder jargon.",
    };
  }

  if (/goed gedaan|gelukt|gegaan|eerste/.test(text.toLowerCase())) {
    return {
      pose: "aanmoediging",
      boundary: false,
      reply:
        "Dat telt. Je bent gegaan, en dat is de stap die de meeste mensen overslaan. Geen perfectie nodig. Wil je de volgende keer dezelfde sessie, of één ding iets duidelijker?",
    };
  }

  return {
    pose: "checkin",
    boundary: false,
    reply:
      "Ik ben er. Zeg me hoeveel dagen per week je kunt trainen, of noem één oefening die je wilt snappen. Ik hou het kort, en ik jaag je niet op.",
  };
}
