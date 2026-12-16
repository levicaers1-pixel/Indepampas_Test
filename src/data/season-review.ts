/** Content of the season review in the admin ("Terugblik"). For a next season: change these values. */

export const REVIEW_SEASON = "S01";
export const REVIEW_TITLE = "Terugblik seizoen 1";

/** Numbered episodes with a guest at the microphone, taken from the published descriptions. */
export const EPISODES_WITH_GUEST = new Set([4, 5, 6, 9, 11, 12, 13, 14, 15, 16, 17, 18]);

export type BlockKey = "moment" | "scorekaart" | "format" | "rollen" | "seizoen2";

export type Question = {
  key: string;
  label: string;
  /** Shown as a list of episodes to pick from, with room for the reason. */
  pickEpisode?: boolean;
  /** Part of the conversation in which the answers come back. */
  block: BlockKey;
};

export const QUESTIONS: Question[] = [
  {
    key: "showcase",
    label: "Welke aflevering laat je horen aan een golfer die ons niet kent? Waarom die?",
    pickEpisode: true,
    block: "moment",
  },
  {
    key: "dropoff",
    label: "Bij welke aflevering was je zelf afgehaakt als luisteraar? Waarom?",
    pickEpisode: true,
    block: "scorekaart",
  },
  { key: "cut", label: "Welk segment mag weg, zonder vervanging?", block: "format" },
  {
    key: "disagree",
    label: "Wanneer waren we het echt oneens op tape? Was dat goed?",
    block: "format",
  },
  {
    key: "energy",
    label: "Wat kostte jou dit seizoen het meeste tijd of energie?",
    block: "rollen",
  },
  { key: "next", label: "Wat wil jij in seizoen 2 doen dat je nu niet doet?", block: "seizoen2" },
];

export const STATEMENTS: { key: string; label: string }[] = [
  { key: "same_format", label: "Onze afleveringen volgen te veel hetzelfde stramien" },
  { key: "debate", label: "We gaan genoeg met elkaar in discussie" },
  { key: "distinct", label: "Een luisteraar hoort het verschil tussen ons drie" },
  { key: "fair_work", label: "Het werk naast de opnames is eerlijk verdeeld" },
  { key: "again", label: "Ik heb zin in nog eens achttien afleveringen" },
];

export const BLOCKS: {
  key: BlockKey;
  title: string;
  minutes: number;
  question: string;
  outcome: string;
  extra: string[];
}[] = [
  {
    key: "moment",
    title: "Beste moment",
    minutes: 10,
    question: "Waar ben je het meest trots op?",
    outcome: "Ieder één moment",
    extra: [],
  },
  {
    key: "scorekaart",
    title: "Scorekaart",
    minutes: 20,
    question: "Waar liggen onze scores het verst uit elkaar?",
    outcome: "Twee pijnpunten",
    extra: [],
  },
  {
    key: "format",
    title: "Format",
    minutes: 30,
    question: "Wat maakt een aflevering typisch Pampas?",
    outcome: "Wat we houden, schrappen en proberen",
    extra: [
      "Dragen de gasten de show, of doen wij dat? Wat blijft er over zonder gast?",
      "Moet elke aflevering alle vaste segmenten hebben, of kiezen we er telkens drie?",
      "Wat als elk van ons vooraf een standpunt krijgt dat hij moet verdedigen?",
      "Is onze huidige duur een keuze of een gewoonte?",
    ],
  },
  {
    key: "rollen",
    title: "Rollen",
    minutes: 15,
    question: "Wie trekt wat, naast de opnames?",
    outcome: "Eén eigenaar per taak",
    extra: [
      "Welke taken bleven dit seizoen liggen?",
      "Wat doe je graag, en wat doe je enkel omdat niemand anders het doet?",
      "Welk ritme is haalbaar naast job en gezin: wekelijks, tweewekelijks of in blokken?",
    ],
  },
  {
    key: "seizoen2",
    title: "Seizoen 2",
    minutes: 15,
    question: "Wanneer slaan we opnieuw af?",
    outcome: "Startdatum en ritme",
    extra: [
      "De holes van Augusta zijn op. Welke baan of welk idee geeft de volgende reeks haar namen?",
      "Wat willen we tegen eind 2027 zijn: een podcast, of een community met een podcast?",
    ],
  },
];

export const DECISIONS: { key: string; label: string }[] = [
  { key: "keep", label: "Dit houden we" },
  { key: "drop", label: "Dit schrappen we" },
  { key: "try", label: "Dit proberen we in de eerste drie afleveringen" },
  { key: "rhythm", label: "Ritme en startdatum" },
  { key: "guests", label: "Verhouding afleveringen met en zonder gast" },
  { key: "naming", label: "Naamconcept seizoen 2" },
];
