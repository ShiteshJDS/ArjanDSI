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

export const POSE_LABEL: Record<PoseId, string> = {
  welkom: "Welkom",
  aanmoediging: "Goed bezig",
  rustig: "Geen druk",
  hopecore: "Jij kunt dit",
  afsluiting: "High five",
  luisteren: "Ik luister",
  nadenken: "Even denken",
  uitleg: "Stap voor stap",
  checkin: "Even checken",
  squat: "Squat",
  duwtrek: "Duw en trek",
  warmingup: "Warming-up",
  ademhaling: "Adem en rust",
  stop: "Eerst veiligheid",
  grens: "Buiten mijn rol",
  privacy: "Jouw gegevens",
};

export function poseSrc(id: PoseId): string {
  return `/arjan/${id}.jpg`;
}

export function isPoseId(value: string): value is PoseId {
  return (POSE_IDS as readonly string[]).includes(value);
}

const PAIN =
  /\b(pijn|zeer doet|doet zeer|blessure|geblesseerd|duizelig|flauwvallen|gewond|ontstoken|zwelling)\b/i;
const DIET =
  /\b(dieet|calorie|kcal|afvallen|afslanken|macros|maaltijdplan|hoeveel moet ik eten|koolhydraten)\b/i;
const PRIVACY = /\b(gewicht|gegevens|opslaan|privacy|data|toestemming|leeftijd|lengte)\b/i;
const SQUAT = /\b(squat|kniebuig|beenspieren|leg press|onderlichaam|bilspier|deadlift)\b/i;
const PUSH = /\b(bankdrukken|roeien|borst|rugspier|schouder|bovenlichaam|push-?up|optrekken|lat)\b/i;
const WARM = /\b(warming-?up|opwarmen|rekken|stretch|mobiliteit)\b/i;
const BREATH = /\b(ademhaling|adem|rustpauze|rust tussen|waterfles|bijkomen)\b/i;

export function poseFromUserText(text: string): { pose: PoseId; boundary: boolean } | null {
  if (PAIN.test(text)) return { pose: "stop", boundary: true };
  if (DIET.test(text)) return { pose: "grens", boundary: true };
  if (PRIVACY.test(text)) return { pose: "privacy", boundary: false };
  if (SQUAT.test(text)) return { pose: "squat", boundary: false };
  if (PUSH.test(text)) return { pose: "duwtrek", boundary: false };
  if (WARM.test(text)) return { pose: "warmingup", boundary: false };
  if (BREATH.test(text)) return { pose: "ademhaling", boundary: false };
  return null;
}
