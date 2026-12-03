// UI text in English and Mongolian. Edit freely.
// "both" shows English UI, with the Mongolian word under each English word on the card.

import type { Word } from "./words";

export type Lang = "en" | "mn" | "both";
export const LANGS: { id: Lang; label: string }[] = [
  { id: "en", label: "English" },
  { id: "mn", label: "Монгол" },
  { id: "both", label: "EN + МН" },
];

const en = {
  title: "Impostor",
  tagline: "Everyone gets the same secret word, except the impostor. Say one word each, then vote.",
  start: "Start a game",
  join: "Join with a code",
  howTitle: "How to play",
  how: [
    "Everyone looks at their card in secret.",
    "Going round the circle, each person says one word about the secret word.",
    "The impostor doesn't know the word, so they bluff.",
    "Talk it over, then vote for who you think the impostor is. If they're caught, they get one guess at the word to steal the win.",
  ],
  newGame: "New game",
  back: "Back",
  setup: "Set up",
  players: "Players",
  impostors: "Impostors",
  words: "Words",
  mode: "Mode",
  mixed: "Mixed",
  modes: [
    ["Classic", "The impostor gets no word."],
    ["With hint", "The impostor gets a similar word as a hint and knows they're the impostor."],
    ["Undercover", "The impostor gets a similar word and doesn't know they're the impostor."],
  ] as [string, string][],
  ownPhones: "Everyone uses their own phone",
  passPhone: "Pass this phone around",
  gameCode: "Game code",
  scanToJoin: "Scan to join",
  friendsHow: (code: string) =>
    `Friends: open this site, tap “Join with a code”, enter ${code}, and pick a seat. Everyone needs a different seat number.`,
  pickMySeat: "Pick my seat",
  cancelGame: "Cancel game",
  enterCode: "Enter the code",
  askHost: "Ask the host for the 6-letter code.",
  joinBtn: "Join",
  badCode: "That code doesn't look right. Check it with the host.",
  pickSeat: "Pick your seat",
  seatHelp: "Go round the circle: the host is seat 1, the next person seat 2, and so on. No two people on the same number.",
  leave: "Leave",
  round: (n: number) => `Round ${n}`,
  seat: (n: number) => `Seat ${n}`,
  player: (n: number) => `Player ${n}`,
  tapToSee: "Tap to see your card",
  tapToHide: "Tap the card to hide it.",
  noPeeking: "Make sure nobody is peeking.",
  goesFirst: (who: string) => `${who} goes first, then clockwise.`,
  sameRound: (n: number) => `Everyone should be on round ${n}.`,
  revealAnswer: "Reveal the answer",
  doneVoting: "Finished voting?",
  revealWarn: "This shows the impostor on this phone.",
  yesReveal: "Yes, reveal",
  notYet: "Not yet",
  impostorWas: "The impostor was",
  impostorsWere: "The impostors were",
  wordWas: "The word was",
  impostorHad: "The impostor had",
  nextRound: "Next round",
  changeSeat: "Change seat",
  leaveGame: "Leave game",
  endGame: "End game",
  passTo: (n: number) => `Pass to player ${n}`,
  tapToLook: (n: number) => `Player ${n}, tap to look`,
  hidePass: (n: number) => `Hide & pass to player ${n}`,
  hideFinish: "Hide & finish",
  allSeen: "Everyone has seen their card",
  oneWordEach: "One word each, then talk and vote.",
  yourWord: "your word",
  describeTip: "Describe it with one word. Don't make it too easy.",
  undercoverTip: "Someone may have a slightly different word.",
  impostor: "Impostor",
  impostorTip: "Listen first, then blend in.",
  hint: "Hint",
  and: "&",
  language: "Language",
  summary: (p: number, i: number, cat: string, mode: string) =>
    `${p} players · ${i} impostor${i > 1 ? "s" : ""} · ${cat} · ${mode}`,
};

type Strings = typeof en;

const mn: Strings = {
  title: "Тагнуул",
  tagline: "Тагнуулаас бусад бүх хүн ижил нууц үг авна. Хүн бүр нэг үг хэлээд, санал өгнө.",
  start: "Тоглоом эхлүүлэх",
  join: "Кодоор нэгдэх",
  howTitle: "Хэрхэн тоглох вэ",
  how: [
    "Хүн бүр картаа нууцаар харна.",
    "Тойрч суугаад, хүн бүр нууц үгийн талаар нэг үг хэлнэ.",
    "Тагнуул үгийг мэдэхгүй тул мэддэг дүр эсгэнэ.",
    "Ярилцаад, тагнуул гэж бодсон хүндээ санал өгнө. Тагнуул баригдвал үгийг нэг удаа таах эрхтэй — зөв таавал тэр хожно.",
  ],
  newGame: "Шинэ тоглоом",
  back: "Буцах",
  setup: "Тохиргоо",
  players: "Тоглогчид",
  impostors: "Тагнуулын тоо",
  words: "Үгс",
  mode: "Горим",
  mixed: "Холимог",
  modes: [
    ["Энгийн", "Тагнуул үг авахгүй."],
    ["Сануулгатай", "Тагнуул төстэй үгийг сануулга болгон авна. Өөрийгөө тагнуул гэдгийг мэднэ."],
    ["Далд", "Тагнуул төстэй үг авна. Өөрийгөө тагнуул гэдгийг мэдэхгүй."],
  ],
  ownPhones: "Хүн бүр өөрийн утсаар",
  passPhone: "Нэг утсыг дамжуулах",
  gameCode: "Тоглоомын код",
  scanToJoin: "Уншуулж нэгдэнэ үү",
  friendsHow: (code) =>
    `Найзууд: энэ сайтыг нээгээд «Кодоор нэгдэх»-ийг дарж, ${code} кодыг оруулаад суудлаа сонгоно. Хүн бүр өөр дугаартай байх ёстой.`,
  pickMySeat: "Суудлаа сонгох",
  cancelGame: "Тоглоом цуцлах",
  enterCode: "Код оруулах",
  askHost: "Тоглоом эхлүүлсэн хүнээс 6 тэмдэгттэй кодыг асуугаарай.",
  joinBtn: "Нэгдэх",
  badCode: "Код буруу байна. Дахин шалгаарай.",
  pickSeat: "Суудлаа сонго",
  seatHelp: "Тойргоороо: эхлүүлсэн хүн 1, дараагийн хүн 2 гэх мэт. Хоёр хүн нэг дугаар сонгож болохгүй.",
  leave: "Гарах",
  round: (n) => `${n}-р тойрог`,
  seat: (n) => `Суудал ${n}`,
  player: (n) => `Тоглогч ${n}`,
  tapToSee: "Картаа харахын тулд дар",
  tapToHide: "Нуухын тулд картаа дар.",
  noPeeking: "Хэн ч харахгүй байгааг шалгаарай.",
  goesFirst: (who) => `${who} эхэлнэ, дараа нь цагийн зүүний дагуу.`,
  sameRound: (n) => `Бүгд ${n}-р тойрог дээр байх ёстой.`,
  revealAnswer: "Хариуг харах",
  doneVoting: "Санал өгч дууссан уу?",
  revealWarn: "Энэ утсан дээр тагнуулыг харуулна.",
  yesReveal: "Тийм, харуулах",
  notYet: "Хараахан үгүй",
  impostorWas: "Тагнуул нь",
  impostorsWere: "Тагнуулууд нь",
  wordWas: "Нууц үг",
  impostorHad: "Тагнуулын үг",
  nextRound: "Дараагийн тойрог",
  changeSeat: "Суудал солих",
  leaveGame: "Тоглоомоос гарах",
  endGame: "Тоглоом дуусгах",
  passTo: (n) => `${n}-р тоглогчид дамжуул`,
  tapToLook: (n) => `Тоглогч ${n}, харахын тулд дар`,
  hidePass: (n) => `Нуугаад ${n}-р тоглогчид өг`,
  hideFinish: "Нуугаад дуусгах",
  allSeen: "Бүгд картаа харлаа",
  oneWordEach: "Хүн бүр нэг үг хэлээд, ярилцаж санал өгнө.",
  yourWord: "чиний үг",
  describeTip: "Нэг үгээр тайлбарла. Хэт амархан битгий болго.",
  undercoverTip: "Хэн нэгэнд арай өөр үг байж магадгүй.",
  impostor: "Тагнуул",
  impostorTip: "Эхлээд сонсоод, бусадтай адилхан бай.",
  hint: "Сануулга",
  and: "ба",
  language: "Хэл",
  summary: (p, i, cat, mode) => `${p} тоглогч · ${i} тагнуул · ${cat} · ${mode}`,
};

export const strings = (lang: Lang): Strings => (lang === "mn" ? mn : en);

export function wordText(w: Word, lang: Lang): { main: string; sub?: string } {
  if (lang === "mn") return { main: w[1] };
  if (lang === "both") return { main: w[0], sub: w[1] };
  return { main: w[0] };
}

export function categoryName(index: number, lang: Lang, cats: readonly { en: string; mn: string }[]): string {
  const t = strings(lang);
  if (index === 0) return t.mixed;
  const c = cats[index - 1];
  return lang === "mn" ? c.mn : c.en;
}
