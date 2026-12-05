// The games' rules, in English and Mongolian: the animated rules' captions (lib/wolves-show.ts and
// lib/impostor-show.ts have what each beat shows), and what each Werewolf role does (the sheet behind
// "What does my role do?"). The captions are also read aloud, so keep them short: one idea each, in
// plain words. Edit freely, but keep one caption per beat.

import type { ImpostorChapter, ImpostorSceneId } from "./impostor-show";
import type { Chapter, SceneId } from "./wolves-show";
import type { Lang } from "./i18n";
import type { Mayor, Role } from "./wolves";

// A caption, or one for each mayor: [the app, a host].
export type Caption = string | readonly [app: string, host: string];
type RoleRules = { night: string[]; day: string[] };
type TextHeads = { steps: string; roles: string; win: string };

const en = {
  watch: "How to play",
  // How to play opens on the animated rules; its other tab has them as text.
  tabs: { watch: "Watch", read: "Read" },
  chapterNav: "Chapters",
  text: { steps: "How it goes", roles: "Who does what", win: "Who wins" } as TextHeads,
  myRole: "What does my role do?",
  watchRole: "Watch it animated",
  close: "Close",
  fullScreen: "Full screen",
  exitFullScreen: "Exit full screen",
  soundOn: "Sound on",
  soundOff: "Sound off",
  play: "Play",
  pause: "Pause",
  back: "Back",
  next: "Next",
  again: "Watch again",
  mayor: "Mayor",
  mayors: { app: "The app", host: "A host" } as Record<Mayor, string>,
  says: { app: "The app says", host: "The mayor reads out" } as Record<Mayor, string>,
  chapters: { cards: "Cards", night: "Night", roles: "Who does what", day: "Day", win: "Who wins" } as Record<Chapter, string>,
  // Each role in a few words, on the animated rules' "Who does what".
  does: {
    wolf: "kill one person every night",
    seer: "checks one person a night",
    doctor: "protects one person a night",
    witch: "one save, one poison",
    hunter: "shoots someone as he dies",
    traitor: "secretly helps the wolves",
    villager: "talks and votes",
  } as Record<Role, string>,
  tag: { wolf: "Werewolf!", ok: "Not a werewolf" },
  score: { wolves: "werewolves", others: "everyone else" },

  // Impostor's animated rules: six friends, one secret word.
  impostor: {
    chapters: { game: "The game", round: "A round", win: "Who wins", modes: "Modes" } as Record<ImpostorChapter, string>,
    word: "Pizza",
    alt: "Burger", // the undercover impostor's word
    clues: ["Cheese", "Italy", "Slice", "Oven", "Food", "Round", "Bun"], // one each, going round; then the undercover one's
    wins: { players: "Everyone else wins!", impostor: "The impostor wins!" },
    scenes: {
      deal: ["Friends, one phone each. One is the impostor.", "Everyone gets a secret card.", "The same secret word for all…", "…but the impostor gets none."],
      clues: ["Take turns: one word about it.", "Not too obvious: the impostor listens.", "The impostor bluffs to blend in.", "Whose word didn't fit?"],
      vote: ["Vote: who is the impostor?", "Most votes shows their card."],
      caught: ["Caught! One guess at the word.", "Wrong guess: everyone else wins!", "Right guess: the impostor wins!"],
      missed: ["Wrong person out: the impostor wins.", "Clues: clear, but not too clear."],
      modes: [
        "Classic: the impostor gets no word.",
        "Undercover: a similar word. They don't know.",
        "The impostor could be you!",
        "1 to 3 impostors. 2 need 5+ players, 3 need 7+.",
        "Next round: a new word, new cards.",
      ],
    } as Record<ImpostorSceneId, string[]>,
  },

  team: { village: "Team: the village", wolves: "Team: the werewolves", traitor: "Team: the werewolves, in secret" },
  heads: { night: "At night", day: "By day", win: "You win when" },
  winVillage: "every werewolf is out: killed, voted out or shot.",
  winWolves: "the werewolves alive are as many as everyone else alive.",
  rules: {
    wolf: {
      night: [
        "You wake up with the other werewolves and see who they are.",
        "Together, choose who to kill: each taps the same name. If you don't agree, the most-chosen name counts.",
        "You hunt from the very first night.",
        "You can't choose a werewolf.",
      ],
      day: ["Act like a villager: talk, suspect, vote.", "Get villagers voted out, but don't always vote together: it gives you away."],
    },
    seer: {
      night: [
        "When called, check one person. Your phone answers: werewolf or not.",
        "One check a night, and no take-backs. Tap your role to see your answers.",
        "The traitor shows as not a werewolf.",
      ],
      day: ["Steer the vote toward the werewolves you found.", "Careful: if the werewolves guess you're the seer, you're next."],
    },
    doctor: {
      night: [
        "When called, protect one person, yourself included.",
        "If the werewolves chose them, they live.",
        "Never the same person two nights running.",
      ],
      day: ["Nobody tells you if it worked. A night with no deaths may be your save."],
    },
    witch: {
      night: [
        "When called, you see who the werewolves chose.",
        "Your saving potion saves them. Your poison kills anyone else.",
        "Each works once a game, and both can go on one night. Tap Done when you've finished.",
      ],
      day: ["Tap your role to see the potions you have left.", "Use the poison only when you're sure."],
    },
    hunter: {
      night: ["Nothing to do: you sleep."],
      day: [
        "If you die, at night or by vote, shoot one person: they're out too.",
        "You have 20 seconds, and may shoot no one. Killed at night: after the morning news. Voted out: right away.",
      ],
    },
    traitor: {
      night: ["When called, you see the werewolves. They don't know you.", "You choose no one: you only look."],
      day: [
        "Help the werewolves: lie, defend them, push the vote toward villagers.",
        "The seer sees you as not a werewolf.",
        "In the werewolves' win count, you count with the village.",
      ],
    },
    villager: {
      night: ["No power at night: keep your eyes closed."],
      day: ["Talk, listen, and watch who defends and votes for whom. Vote the werewolves out.", "Your vote counts as much as anyone's."],
    },
  } as Record<Role, RoleRules>,

  scenes: {
    deal: ["Everyone gets a secret card.", "3 werewolves. They know each other.", "Everyone else is the village."],
    nightfall: [["Night. The app calls each role in turn.", "Night. The mayor calls each role in turn."]],
    wolves: ["The werewolves wake up.", "They pick someone to kill. Even on night 1."],
    seer: ["The seer checks one person.", "Werewolf or not: only the seer sees."],
    traitor: ["The traitor sees the werewolves. They don't know him."],
    doctor: ["The doctor protects one person. They live."],
    witch: ["The witch can save the victim…", "…or poison anyone. Once each."],
    morning: ["Morning: who died? Roles stay secret."],
    roles: ["Who does what, at a glance."],
    talk: ["Day: talk. Who's lying?"],
    nominate: ["Nominate suspects: 20 seconds."],
    vote: ["Vote: 20 seconds. Most votes is out."],
    verdict: ["Out! Then night falls again."],
    tie: ["A tie: nobody is out."],
    hunter: ["The hunter dies…", "…and shoots one person."],
    villager: ["Villagers: no power, just the vote."],
    villageWins: ["The village wins when every werewolf is out.", "No werewolves left."],
    wolvesWin: [
      "The werewolves win when they equal the rest.",
      "3 against 5: the game goes on.",
      "Night: 3 against 4.",
      "Day: a wrong vote. 3 against 3.",
      "Equal: the werewolves win.",
    ],
    finePrint: [
      "Hunter killed: 1 against 1. He shoots first.",
      "He shot the last werewolf: the village wins.",
      "The traitor counts with the village, but wins with the werewolves.",
    ],
  } as Record<SceneId, Caption[]>,
};

export type RulesStrings = typeof en;

const mn: RulesStrings = {
  watch: "Хэрхэн тоглох вэ",
  tabs: { watch: "Үзэх", read: "Унших" },
  chapterNav: "Бүлгүүд",
  text: { steps: "Хэрхэн явагдах вэ", roles: "Хэн юу хийх вэ", win: "Хэн ялах вэ" },
  myRole: "Миний дүр юу хийдэг вэ?",
  watchRole: "Хөдөлгөөнт зургаар үзэх",
  close: "Хаах",
  fullScreen: "Бүтэн дэлгэц",
  exitFullScreen: "Бүтэн дэлгэцээс гарах",
  soundOn: "Дуу асаах",
  soundOff: "Дуу хаах",
  play: "Тоглуулах",
  pause: "Түр зогсоох",
  back: "Өмнөх",
  next: "Дараах",
  again: "Дахин үзэх",
  mayor: "Хотын дарга",
  mayors: { app: "Систем", host: "Хөтлөгч" },
  says: { app: "Систем хэлнэ", host: "Хотын дарга уншина" },
  chapters: { cards: "Карт", night: "Шөнө", roles: "Хэн юу хийх вэ", day: "Өдөр", win: "Хэн ялах вэ" },
  does: {
    wolf: "шөнө бүр нэгийг ална",
    seer: "шөнө нэгийг шалгана",
    doctor: "шөнө нэгийг хамгаална",
    witch: "нэг аврал, нэг хор",
    hunter: "үхэхдээ нэгийг буудна",
    traitor: "чонод нууцаар тусална",
    villager: "ярилцаж, санал өгнө",
  },
  tag: { wolf: "Хүн чоно!", ok: "Хүн чоно биш" },
  score: { wolves: "хүн чоно", others: "бусад" },

  impostor: {
    chapters: { game: "Тоглоом", round: "Тойрог", win: "Хэн ялах вэ", modes: "Горим" },
    word: "Пицца",
    alt: "Бургер",
    clues: ["Бяслаг", "Итали", "Зүсэм", "Зуух", "Хоол", "Дугуй", "Талх"],
    wins: { players: "Бусад нь яллаа!", impostor: "Тагнуул яллаа!" },
    scenes: {
      deal: ["Найзууд, хүн бүр утастай. Нэг нь тагнуул.", "Хүн бүр нууц карт авна.", "Бүгдэд ижил нууц үг…", "…харин тагнуулд үг байхгүй."],
      clues: ["Ээлжлэн: нууц үгийн талаар нэг үг.", "Хэт ил бүү хэл: тагнуул сонсож байна.", "Тагнуул мэддэг дүр эсгэнэ.", "Хэний үг таарсангүй вэ?"],
      vote: ["Санал өг: тагнуул хэн бэ?", "Хамгийн олон санал авсан нь картаа үзүүлнэ."],
      caught: ["Баригдлаа! Үгийг нэг удаа таана.", "Буруу таавал: бусад нь ялна!", "Зөв таавал: тагнуул ялна!"],
      missed: ["Буруу хүн хасагдвал тагнуул ялна.", "Сэжүүр: тодорхой, гэхдээ хэт биш."],
      modes: [
        "Энгийн: тагнуулд үг байхгүй.",
        "Далд: төстэй үг авна. Өөрөө мэдэхгүй.",
        "Тагнуул нь чи байж магадгүй!",
        "1-3 тагнуул. 2-т 5+, 3-т 7+ тоглогч.",
        "Дараагийн тойрог: шинэ үг, шинэ карт.",
      ],
    },
  },

  team: { village: "Баг: хот", wolves: "Баг: хүн чононууд", traitor: "Баг: хүн чононууд, нууцаар" },
  heads: { night: "Шөнө", day: "Өдөр", win: "Ялах нөхцөл:" },
  winVillage: "бүх хүн чоно хасагдах: алагдсан, санал хураалтаар хасагдсан эсвэл буудуулсан ч хамаагүй.",
  winWolves: "амьд хүн чононуудын тоо бусад амьд хүмүүсийн тоотой тэнцэх.",
  rules: {
    wolf: {
      night: [
        "Бусад хүн чонотойгоо хамт сэрж, тэднийг харна.",
        "Хамтдаа алах хүнээ сонго: бүгд нэг нэр дарна. Санал зөрвөл хамгийн олон сонгосон нэр тооцогдоно.",
        "Анхны шөнөөс эхлэн ан хийнэ.",
        "Хүн чоныг сонгож болохгүй.",
      ],
      day: ["Энгийн иргэн мэт бай: ярилц, сэжиглэ, санал өг.", "Иргэдийг хасуул, гэхдээ үргэлж хамт санал бүү өг: энэ чамайг илчилнэ."],
    },
    seer: {
      night: [
        "Дуудахад нэг хүнийг шалга. Утас чинь хариулна: хүн чоно эсвэл биш.",
        "Шөнөд ганц шалгалт, буцаах боломжгүй. Хариунуудаа харахын тулд дүрээ дар.",
        "Урвагч «хүн чоно биш» гэж гарна.",
      ],
      day: ["Олсон хүн чононууд руугаа саналыг чиглүүл.", "Болгоомжтой: чамайг зөнч гэдгийг хүн чононууд мэдвэл дараагийнх нь чи."],
    },
    doctor: {
      night: [
        "Дуудахад нэг хүнийг хамгаал, өөрийгөө ч болно.",
        "Хүн чононууд тэр хүнийг сонгосон бол тэр амьд үлдэнэ.",
        "Нэг хүнийг дараалан хоёр шөнө хамгаалж болохгүй.",
      ],
      day: ["Ажилласан эсэхийг хэн ч хэлэхгүй. Хэн ч үхээгүй шөнө чиний аврал байж магадгүй."],
    },
    witch: {
      night: [
        "Дуудахад хүн чононууд хэнийг сонгосныг харна.",
        "Аврах эм тэр хүнийг аварна. Хор өөр хэн нэгнийг алана.",
        "Тус бүр тоглоомд нэг удаа, хоёуланг нь нэг шөнө хэрэглэж болно. Дууссан бол «Болсон» дар.",
      ],
      day: ["Үлдсэн эмээ харахын тулд дүрээ дар.", "Хорыг зөвхөн итгэлтэй үедээ хэрэглэ."],
    },
    hunter: {
      night: ["Шөнө хийх зүйлгүй: унтана."],
      day: [
        "Шөнө эсвэл санал хураалтаар үхвэл нэг хүнийг буудна: тэр ч бас хасагдана.",
        "20 секундтэй, хэнийг ч буудахгүй байж болно. Шөнө алагдвал өглөөний мэдээний дараа, санал хураалтаар бол шууд.",
      ],
    },
    traitor: {
      night: ["Дуудахад хүн чононуудыг харна. Тэд чамайг мэдэхгүй.", "Хэнийг ч сонгохгүй: зөвхөн харна."],
      day: [
        "Хүн чононуудад тусал: худал хэл, тэднийг хамгаал, саналыг иргэд рүү чиглүүл.",
        "Зөнчид чи «хүн чоно биш» гэж харагдана.",
        "Хүн чононуудын ялалтын тоонд чи хотынхонтой хамт тоологдоно.",
      ],
    },
    villager: {
      night: ["Шөнө ид шид байхгүй: нүдээ аниастай бай."],
      day: ["Ярилц, сонс, хэн хэнийг хамгаалж, хэнд санал өгч байгааг ажигла. Хүн чононуудыг хасуул.", "Чиний санал бусдынхтай адил үнэтэй."],
    },
  },

  scenes: {
    deal: ["Хүн бүр нууц карт авна.", "3 хүн чоно. Тэд бие биеэ мэднэ.", "Бусад нь хотынхон."],
    nightfall: [["Шөнө. Систем дүр бүрийг ээлжлэн дуудна.", "Шөнө. Хотын дарга дүр бүрийг ээлжлэн дуудна."]],
    wolves: ["Хүн чононууд сэрнэ.", "Алах хүнээ сонгоно. Анхны шөнөөс эхлэн."],
    seer: ["Зөнч нэг хүнийг шалгана.", "Хүн чоно уу, биш үү: зөвхөн зөнч харна."],
    traitor: ["Урвагч хүн чононуудыг харна. Тэд түүнийг мэдэхгүй."],
    doctor: ["Эмч нэг хүнийг хамгаална. Тэр амьд үлдэнэ."],
    witch: ["Шулам золиосыг аварч болно…", "…эсвэл хэн нэгнийг хордуулна. Тус бүр нэг удаа."],
    morning: ["Өглөө: хэн үхэв? Дүр нь нууц хэвээр."],
    roles: ["Хэн юу хийх вэ, товчхон."],
    talk: ["Өдөр: ярилц. Хэн худал хэлж байна?"],
    nominate: ["Сэжигтнээ нэр дэвшүүл: 20 секунд."],
    vote: ["Санал өг: 20 секунд. Хамгийн олон санал авсан нь хасагдана."],
    verdict: ["Хасагдлаа! Тэгээд дахин шөнө болно."],
    tie: ["Тэнцвэл хэн ч хасагдахгүй."],
    hunter: ["Анчин үхвэл…", "…нэг хүнийг буудна."],
    villager: ["Иргэд: ид шидгүй, зөвхөн санал."],
    villageWins: ["Бүх хүн чоно хасагдвал хот ялна.", "Хүн чоно үлдсэнгүй."],
    wolvesWin: [
      "Хүн чононууд бусадтай тэнцвэл ялна.",
      "3 нь 5-ын эсрэг: тоглоом үргэлжилнэ.",
      "Шөнө: 3 нь 4-ийн эсрэг.",
      "Өдөр: буруу санал. 3 нь 3-ын эсрэг.",
      "Тэнцүү: хүн чононууд ялна.",
    ],
    finePrint: [
      "Анчин алагдав: 1 нь 1-ийн эсрэг. Тэр түрүүлж буудна.",
      "Тэр сүүлчийн хүн чоныг буудлаа: хот ялна.",
      "Урвагч хотынхонтой тоологдох ч хүн чононуудтай хамт ялна.",
    ],
  },
};

export const rulesStrings = (lang: Lang): RulesStrings => (lang === "mn" ? mn : en);

// A caption for the chosen mayor.
export const caption = (c: Caption, mayor: Mayor) => (typeof c === "string" ? c : c[mayor === "app" ? 0 : 1]);
