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
  impostors: "Impostors",
  impostorsCap: "With 3 or 4 players there is only 1 impostor, and with 5 or 6 at most 2.",
  words: "Words",
  mode: "Mode",
  mixed: "Mixed",
  modes: [
    ["Classic", "The impostor gets no word."],
    ["With hint", "The impostor gets a similar word as a hint and knows they're the impostor."],
    ["Undercover", "The impostor gets a similar word and doesn't know they're the impostor."],
  ] as [string, string][],
  createGame: "Create game",
  gameCode: "Game code",
  scanToJoin: "Scan to join",
  friendsHow: (code: string) =>
    `Friends: scan the QR code, or open this site, tap “Join with a code” and enter ${code}. Everyone who joins gets a card.`,
  joined: (n: number): string => (n === 1 ? "player joined" : "players joined"),
  online: (n: number) => `${n} online`,
  offline: (n: number) => `${n} offline`,
  dealCards: "Deal the cards",
  needMore: (n: number) => `You need at least 3 players. Waiting for ${n} more.`,
  waitHost: "The host deals the cards once everyone has joined.",
  enterCode: "Enter the code",
  askHost: "Ask the host for the 4-character code.",
  joinBtn: "Join",
  badCode: "That code doesn't look right. Check it with the host.",
  noGame: "No game with that code is running. Check it with the host.",
  roomFull: "That game is full.",
  tryAgain: "Something went wrong. Please try again.",
  connecting: "Connecting…",
  reconnecting: "Connection lost. Reconnecting…",
  leave: "Leave",
  round: (n: number) => `Round ${n}`,
  tapToSee: "Tap to see your card",
  tapToHide: "Tap the card to hide it.",
  noPeeking: "Make sure nobody is peeking.",
  youFirst: "You go first! Say one word, then go clockwise.",
  someoneFirst: "One phone says “You go first”. That person starts, then go clockwise.",
  midRound: "This round had already started when you joined. You'll get a card next round.",
  nextRound: "Next round",
  nextRoundHelp: "New cards are dealt when everyone has tapped Next round.",
  readyCount: (r: number, n: number) => `${r} of ${n} ready`,
  youReady: "You're ready. Waiting for everyone else…",
  notReady: "Not yet",
  skipOffline: (n: number) => (n === 1 ? "Don't wait for the offline player" : `Don't wait for the ${n} offline players`),
  addPlayers: "Add players",
  hideCode: "Hide code",
  yourWord: "Your word",
  describeTip: "Describe it with one word. Don't make it too easy.",
  undercoverTip: "Someone may have a slightly different word.",
  impostor: "Impostor",
  impostorTip: "Listen first, then blend in.",
  hint: "Hint",
  language: "Language",
  settingsLine: (i: number, cat: string, mode: string) => `${i} impostor${i > 1 ? "s" : ""} · ${cat} · ${mode}`,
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
  impostors: "Тагнуулын тоо",
  impostorsCap: "3–4 тоглогчтой бол 1 тагнуул, 5–6 тоглогчтой бол хамгийн ихдээ 2 тагнуул байна.",
  words: "Үгс",
  mode: "Горим",
  mixed: "Холимог",
  modes: [
    ["Энгийн", "Тагнуул үг авахгүй."],
    ["Сануулгатай", "Тагнуул төстэй үгийг сануулга болгон авна. Өөрийгөө тагнуул гэдгийг мэднэ."],
    ["Далд", "Тагнуул төстэй үг авна. Өөрийгөө тагнуул гэдгийг мэдэхгүй."],
  ],
  createGame: "Тоглоом үүсгэх",
  gameCode: "Тоглоомын код",
  scanToJoin: "Уншуулж нэгдэнэ үү",
  friendsHow: (code) =>
    `Найзууд: QR кодыг уншуулах, эсвэл энэ сайтыг нээгээд «Кодоор нэгдэх»-ийг дарж ${code} кодыг оруулна. Нэгдсэн хүн бүр карт авна.`,
  joined: () => "тоглогч нэгдсэн",
  online: (n) => `${n} онлайн`,
  offline: (n) => `${n} офлайн`,
  dealCards: "Карт тараах",
  needMore: (n) => `Дор хаяж 3 тоглогч хэрэгтэй. Дахиад ${n} хүн хүлээж байна.`,
  waitHost: "Бүгд нэгдсэний дараа тоглоом эхлүүлсэн хүн карт тараана.",
  enterCode: "Код оруулах",
  askHost: "Тоглоом эхлүүлсэн хүнээс 4 тэмдэгттэй кодыг асуугаарай.",
  joinBtn: "Нэгдэх",
  badCode: "Код буруу байна. Дахин шалгаарай.",
  noGame: "Ийм кодтой тоглоом алга. Дахин шалгаарай.",
  roomFull: "Энэ тоглоом дүүрсэн байна.",
  tryAgain: "Алдаа гарлаа. Дахин оролдоно уу.",
  connecting: "Холбогдож байна…",
  reconnecting: "Холболт тасарлаа. Дахин холбогдож байна…",
  leave: "Гарах",
  round: (n) => `${n}-р тойрог`,
  tapToSee: "Картаа харахын тулд дар",
  tapToHide: "Нуухын тулд картаа дар.",
  noPeeking: "Хэн ч харахгүй байгааг шалгаарай.",
  youFirst: "Чи эхэлнэ! Нэг үг хэлээд, цагийн зүүний дагуу үргэлжлүүлээрэй.",
  someoneFirst: "Нэг утсан дээр «Чи эхэлнэ» гэж гарна. Тэр хүн эхэлж, цагийн зүүний дагуу үргэлжилнэ.",
  midRound: "Чамайг нэгдэхэд энэ тойрог эхэлчихсэн байсан. Дараагийн тойрогт карт авна.",
  nextRound: "Дараагийн тойрог",
  nextRoundHelp: "Бүгд «Дараагийн тойрог»-ийг дарахад шинэ карт тарагдана.",
  readyCount: (r, n) => `Бэлэн: ${r} / ${n}`,
  youReady: "Чи бэлэн боллоо. Бусдыг хүлээж байна…",
  notReady: "Болих",
  skipOffline: (n) => `Офлайн ${n} хүнийг хүлээлгүй тараах`,
  addPlayers: "Тоглогч нэмэх",
  hideCode: "Кодыг нуух",
  yourWord: "Чиний үг",
  describeTip: "Нэг үгээр тайлбарла. Хэт амархан битгий болго.",
  undercoverTip: "Хэн нэгэнд арай өөр үг байж магадгүй.",
  impostor: "Тагнуул",
  impostorTip: "Эхлээд сонсоод, бусадтай адилхан бай.",
  hint: "Сануулга",
  language: "Хэл",
  settingsLine: (i, cat, mode) => `${i} тагнуул · ${cat} · ${mode}`,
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
