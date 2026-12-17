export const POSE_IDS = [
  "welkom",
  "aanmoediging",
  "rustig",
  "hopecore",
  "afsluiting",
  "luisteren",
  "nadenken",
  "uitleg",
  "checkin",
  "squat",
  "duwtrek",
  "warmingup",
  "ademhaling",
  "stop",
  "grens",
  "privacy",
] as const;

export type PoseId = (typeof POSE_IDS)[number];

export type ArjanMood = "uplifting" | "rustig" | "grens";

export const POSE_META: Record<
  PoseId,
  { label: string; mood: ArjanMood; statusText: string }
> = {
  welkom: { label: "Welkom", mood: "uplifting", statusText: "Enthousiast!" },
  aanmoediging: { label: "Goed bezig", mood: "uplifting", statusText: "Enthousiast!" },
  rustig: { label: "Geen druk", mood: "rustig", statusText: "Rustig & Uitleggend" },
  hopecore: { label: "Jij kunt dit", mood: "uplifting", statusText: "Enthousiast!" },
  afsluiting: { label: "High five", mood: "uplifting", statusText: "Enthousiast!" },
  luisteren: { label: "Ik luister", mood: "rustig", statusText: "Luistert mee..." },
  nadenken: { label: "Even denken", mood: "rustig", statusText: "Even nadenken..." },
  uitleg: { label: "Stap voor stap", mood: "rustig", statusText: "Rustig & Uitleggend" },
  checkin: { label: "Even checken", mood: "rustig", statusText: "Rustig & Uitleggend" },
  squat: { label: "Squat", mood: "rustig", statusText: "Rustig & Uitleggend" },
  duwtrek: { label: "Duw en trek", mood: "rustig", statusText: "Rustig & Uitleggend" },
  warmingup: { label: "Warming-up", mood: "rustig", statusText: "Rustig & Uitleggend" },
  ademhaling: { label: "Adem en rust", mood: "rustig", statusText: "Rustig & Uitleggend" },
  stop: { label: "Eerst veiligheid", mood: "grens", statusText: "Veiligheidsgrens" },
  grens: { label: "Buiten mijn rol", mood: "grens", statusText: "Veiligheidsgrens" },
  privacy: { label: "Jouw gegevens", mood: "grens", statusText: "Veiligheidsgrens" },
};

export const POSE_LABEL: Record<PoseId, string> = {
  welkom: POSE_META.welkom.label,
  aanmoediging: POSE_META.aanmoediging.label,
  rustig: POSE_META.rustig.label,
  hopecore: POSE_META.hopecore.label,
  afsluiting: POSE_META.afsluiting.label,
  luisteren: POSE_META.luisteren.label,
  nadenken: POSE_META.nadenken.label,
  uitleg: POSE_META.uitleg.label,
  checkin: POSE_META.checkin.label,
  squat: POSE_META.squat.label,
  duwtrek: POSE_META.duwtrek.label,
  warmingup: POSE_META.warmingup.label,
  ademhaling: POSE_META.ademhaling.label,
  stop: POSE_META.stop.label,
  grens: POSE_META.grens.label,
  privacy: POSE_META.privacy.label,
};

export function moodForPose(
  pose: PoseId,
  boundary?: boolean,
): { mood: ArjanMood; statusText: string } {
  if (boundary) {
    return { mood: "grens", statusText: "Veiligheidsgrens" };
  }
  const meta = POSE_META[pose];
  return { mood: meta.mood, statusText: meta.statusText };
}

export function poseSrc(id: PoseId): string {
  return `/arjan/${id}.jpg`;
}

export function isPoseId(value: string): value is PoseId {
  return (POSE_IDS as readonly string[]).includes(value);
}

// Veiligheid, grenzen en oefeningen gaan voor op algemene gesprekssignalen.
const PAIN =
  /\b(pijn|zeer doet|doet zeer|blessure|geblesseerd|duizelig|flauwvallen|gewond|ontstoken|zwelling|pijnstiller|medisch|arts|fysio)\b/i;
const DIET =
  /\b(dieet|diëten|calorie(?:ën|en)?|kcal|afvallen|afslanken|macros|maaltijdplan|hoeveel moet ik eten|koolhydraten|supplement|voedingsschema)\b/i;
const PRIVACY = /\b(gewicht|gegevens|opslaan|privacy|data|toestemming|leeftijd|lengte)\b/i;
const SQUAT = /\b(squats?|kniebuig(?:ing|en)?|beenspieren|leg press|onderlichaam|bilspier(?:en)?|deadlift)\b/i;
const PUSH = /\b(bankdrukken|roeien|borst|rugspier(?:en)?|schouder(?:s)?|bovenlichaam|push-?ups?|optrekken|lat)\b/i;
const WARM = /\b(warming-?up|opwarm(?:en|ing)?|rekken|stretch(?:en)?|mobiliteit)\b/i;
const BREATH = /\b(ademhaling|adem(?:en)?|rustpauze|rust tussen|waterfles|bijkomen|pauze)\b/i;
const GOODBYE =
  /\b(doei|dag|tot ziens|tot morgen|tot de volgende|bedankt|dank\s?je|fijne dag|klaar voor vandaag|afsluiten)\b/i;
const PRAISE =
  /\b(goed gedaan|gelukt|gegaan|trots|volgehouden|eerste keer gesport|lekker bezig)\b/i;
const HOPE =
  /\b(kan ik dit|lukt het me|opgeven|geen motivatie|moeilijk|zwaar|twijfel|bang dat ik het niet kan)\b/i;
const CALM = /\b(onzeker|schaam|bang|beoorde(?:eld|len)|alleen|zenuw(?:achtig)?|durf|nerveus|overweldigd)\b/i;
const WELCOME =
  /\b(hoi|hallo|hey|goedemorgen|goedemiddag|goedenavond|ik wil beginnen|waar moet ik beginnen|nieuw hier)\b/i;
const LISTEN = /\b(luister|mag ik iets vertellen|even mijn verhaal|even kwijt)\b/i;
const THINK = /\b(wat denk jij|wat adviseer je|ik twijfel tussen|keuze maken)\b/i;
const EXPLAIN = /\b(uitleg(?:gen)?|hoe werkt|snap niet|begrijp niet|apparaat|schema|herhalingen|setjes)\b/i;
const CHECKIN = /\b(hoe gaat het|even checken|check-?in|hoe voel|tussendoor)\b/i;

export function poseFromUserText(text: string): { pose: PoseId; boundary: boolean } | null {
  if (PAIN.test(text)) return { pose: "stop", boundary: true };
  if (DIET.test(text)) return { pose: "grens", boundary: true };
  if (PRIVACY.test(text)) return { pose: "privacy", boundary: false };
  if (SQUAT.test(text)) return { pose: "squat", boundary: false };
  if (PUSH.test(text)) return { pose: "duwtrek", boundary: false };
  if (WARM.test(text)) return { pose: "warmingup", boundary: false };
  if (BREATH.test(text)) return { pose: "ademhaling", boundary: false };
  if (GOODBYE.test(text)) return { pose: "afsluiting", boundary: false };
  if (PRAISE.test(text)) return { pose: "aanmoediging", boundary: false };
  if (HOPE.test(text)) return { pose: "hopecore", boundary: false };
  if (CALM.test(text)) return { pose: "rustig", boundary: false };
  if (WELCOME.test(text)) return { pose: "welkom", boundary: false };
  if (LISTEN.test(text)) return { pose: "luisteren", boundary: false };
  if (THINK.test(text)) return { pose: "nadenken", boundary: false };
  if (EXPLAIN.test(text)) return { pose: "uitleg", boundary: false };
  if (CHECKIN.test(text)) return { pose: "checkin", boundary: false };
  return null;
}
