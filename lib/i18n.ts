// UI text in English and Mongolian. Edit freely.

import type { Mode } from "./engine";
import type { Word } from "./words";

export type Lang = "en" | "mn";
export const LANGS: { id: Lang; label: string; name: string }[] = [
  { id: "en", label: "EN", name: "English" },
  { id: "mn", label: "МН", name: "Монгол" },
];

const en = {
  // The site, which has more than one game.
  site: "Ominigames",
  siteTagline: "Party games for friends in one room, each on their own phone. Free, no ads.",
  title: "Impostor",
  tagline: "Everyone gets the same secret word, except the impostor. Say one word each, then vote.",
  join: "Join with a code",
  how: [
    "One phone creates the game and hosts it, and everyone else joins on their own phone. Each person can check their card in secret at any time.",
    "Anyone can start. Going round the circle, each person says one word about the secret word.",
    "The impostor doesn't know the word, so they bluff.",
    "Talk it over, then vote for who you think the impostor is. If they're caught, they get one guess at the word to steal the win.",
    "Then the host deals the next round.",
  ],
  back: "Back",
  info: "what does it mean?",
  newGame: "New game",
  impostors: "Impostors",
  impostorsCap: "2 impostors need 5+ players, 3 need 7+.",
  words: "Words",
  mode: "Mode",
  mixed: "Mixed",
  modes: {
    0: ["Classic", "The impostor gets no word."],
    2: ["Undercover", "The impostor gets a similar word and doesn't know they're the impostor."],
  } as Record<Mode, [name: string, about: string]>,
  modeShort: { 0: "No word", 2: "A similar word" } as Record<Mode, string>, // on the mode's card
  createGame: "Create game",
  enterCode: "Enter the code",
  gameCode: "Game code",
  joinBtn: "Join",
  badCode: "Game codes have 4 digits.",
  noGame: "No game with that code is running.",
  roomFull: "That game is full.",
  tryAgain: "Something went wrong. Please try again.",
  gameEnded: "That game has ended. Start a new one or join another.",
  hostEnded: "The host ended the game. Start a new one or join another.",
  scanToJoin: "Scan to join",
  scanOrEnter: (host: string) => `Scan to join, or enter the code at ${host}`,
  joined: (n: number): string => (n === 1 ? "player joined" : "players joined"),
  online: (n: number) => `${n} online`,
  offline: (n: number) => `${n} offline`,
  dealCards: "Deal the cards",
  needThree: "You need at least 3 players.",
  waitHost: "Waiting for the host to deal…",
  waitNext: "Waiting for the host to deal the next round…",
  hostOffline: "The host is offline. The game goes on when they're back.",
  connecting: "Connecting…",
  reconnecting: "Reconnecting…",
  serverDown: "Can't reach the game server. Trying again…",
  noInternet: "No internet connection. Waiting for it to come back…",
  leave: "Leave",
  endGame: "End game",
  endTitle: "End the game for everyone?",
  endText: "Every phone goes back to the start screen.",
  keepPlaying: "Keep playing",
  addPlayers: "Add players",
  hideCode: "Hide code",
  round: (n: number) => `Round ${n}`,
  impostorCount: (n: number) => `${n} impostor${n > 1 ? "s" : ""}`,
  tapToSee: "Tap to see your card",
  yourWord: "Your word",
  describeTip: "Describe it with one word.",
  undercoverTip: "Someone may have a slightly different word.",
  impostor: "Impostor",
  impostorTip: "Listen first, then blend in.",
  midRound: "This round started without you. You'll get a card next round.",
  nextRound: "Next round",
  sitOut: (n: number) =>
    n === 1 ? "1 player is offline and will sit out the next round." : `${n} players are offline and will sit out the next round.`,
  language: "Language",
};

export type Strings = typeof en;

const mn: Strings = {
  site: "Ominigames",
  siteTagline: "Нэг дор цугларсан найзуудын тоглоом, хүн бүр өөрийн утсаар. Үнэгүй, зар сурталчилгаагүй.",
  title: "Тагнуул",
  tagline: "Тагнуулаас бусад бүх хүн ижил нууц үг авна. Хүн бүр нэг үг хэлээд, санал өгнө.",
  join: "Кодоор нэгдэх",
  how: [
    "Нэг хүн тоглоом үүсгэж хөтлөнө. Бусад нь өөрийн утсаар нэгдэнэ. Хүн бүр картаа хүссэн үедээ нууцаар харж болно.",
    "Хэн ч эхэлж болно. Тойрч суугаад, хүн бүр нууц үгийн талаар нэг үг хэлнэ.",
    "Тагнуул үгийг мэдэхгүй тул мэддэг дүр эсгэнэ.",
    "Ярилцаад, тагнуул гэж бодсон хүндээ санал өгнө. Тагнуул баригдвал үгийг нэг удаа таах эрхтэй — зөв таавал тэр хожно.",
    "Дараа нь хөтлөгч дараагийн тойргийн картыг тараана.",
  ],
  back: "Буцах",
  info: "юу гэсэн үг вэ?",
  newGame: "Шинэ тоглоом",
  impostors: "Тагнуулын тоо",
  impostorsCap: "2 тагнуулд 5-аас дээш, 3 тагнуулд 7-оос дээш тоглогч хэрэгтэй.",
  words: "Үгс",
  mode: "Горим",
  mixed: "Холимог",
  modes: {
    0: ["Энгийн", "Тагнуул үг авахгүй."],
    2: ["Далд", "Тагнуул төстэй үг авна. Өөрийгөө тагнуул гэдгийг мэдэхгүй."],
  },
  modeShort: { 0: "Үг байхгүй", 2: "Төстэй үг" },
  createGame: "Тоглоом үүсгэх",
  enterCode: "Код оруулах",
  gameCode: "Тоглоомын код",
  joinBtn: "Нэгдэх",
  badCode: "Тоглоомын код 4 оронтой.",
  noGame: "Ийм кодтой тоглоом алга.",
  roomFull: "Энэ тоглоом дүүрсэн байна.",
  tryAgain: "Алдаа гарлаа. Дахин оролдоно уу.",
  gameEnded: "Тэр тоглоом дууссан байна. Шинээр эхлүүлэх эсвэл өөр тоглоомд нэгдэнэ үү.",
  hostEnded: "Хөтлөгч тоглоомыг дуусгалаа. Шинээр эхлүүлэх эсвэл өөр тоглоомд нэгдэнэ үү.",
  scanToJoin: "Уншуулж нэгдэнэ үү",
  scanOrEnter: (host) => `Уншуулж нэгдэх, эсвэл ${host} хаягаар орж кодыг оруулна`,
  joined: () => "тоглогч нэгдсэн",
  online: (n) => `${n} онлайн`,
  offline: (n) => `${n} офлайн`,
  dealCards: "Карт тараах",
  needThree: "Дор хаяж 3 тоглогч хэрэгтэй.",
  waitHost: "Карт тараахыг хүлээж байна…",
  waitNext: "Хөтлөгч дараагийн тойргийг тараахыг хүлээж байна…",
  hostOffline: "Хөтлөгч офлайн байна. Түүнийг буцаж ирэхэд тоглоом үргэлжилнэ.",
  connecting: "Холбогдож байна…",
  reconnecting: "Дахин холбогдож байна…",
  serverDown: "Тоглоомын сервертэй холбогдож чадсангүй. Дахин оролдож байна…",
  noInternet: "Интернэт холболт алга. Холболт сэргэхийг хүлээж байна…",
  leave: "Гарах",
  endGame: "Тоглоомыг дуусгах",
  endTitle: "Бүх хүний тоглоомыг дуусгах уу?",
  endText: "Бүх утас эхлэл хуудас руу буцна.",
  keepPlaying: "Үргэлжлүүлэх",
  addPlayers: "Тоглогч нэмэх",
  hideCode: "Кодыг нуух",
  round: (n) => `${n}-р тойрог`,
  impostorCount: (n) => `${n} тагнуул`,
  tapToSee: "Картаа харахын тулд дар",
  yourWord: "Чиний үг",
  describeTip: "Нэг үгээр тайлбарла.",
  undercoverTip: "Хэн нэгэнд арай өөр үг байж магадгүй.",
  impostor: "Тагнуул",
  impostorTip: "Эхлээд сонсоод, бусадтай адилхан бай.",
  midRound: "Энэ тойрог чамгүйгээр эхэлсэн. Дараагийн тойрогт карт авна.",
  nextRound: "Дараагийн тойрог",
  sitOut: (n) => `Офлайн ${n} тоглогч дараагийн тойрогт оролцохгүй.`,
  language: "Хэл",
};

export const strings = (lang: Lang): Strings => (lang === "mn" ? mn : en);

export const wordText = (w: Word, lang: Lang) => (lang === "mn" ? w[1] : w[0]);

export function categoryName(index: number, lang: Lang, cats: readonly { en: string; mn: string }[]): string {
  if (index === 0) return strings(lang).mixed;
  const c = cats[index - 1];
  return lang === "mn" ? c.mn : c.en;
}
