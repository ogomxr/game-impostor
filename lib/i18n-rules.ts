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

const en = {
  watch: "Watch how to play",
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
  chapters: { game: "The game", night: "Night", day: "Day", win: "Who wins", mayor: "The mayor" } as Record<Chapter, string>,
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
      deal: [
        "Friends in one room, each on their own phone. One of them is secretly the impostor.",
        "Everyone gets a secret card. Only you see yours, and you can check it any time.",
        "Every card has the same secret word, except the impostor's.",
        "The impostor's card just says Impostor. They know that, but not the word.",
      ],
      clues: [
        "Anyone starts. Going round the circle, each person says one word about the secret word.",
        "Don't make it too obvious: the impostor is listening.",
        "The impostor doesn't know the word, so they bluff: listen first, then blend in.",
        "Talk it over. Whose word didn't quite fit?",
      ],
      vote: ["Then everyone votes for who they think the impostor is.", "The one with the most votes shows their card."],
      caught: [
        "Caught! But the impostor gets one guess at the secret word.",
        "A wrong guess: everyone else wins!",
        "A right guess: the impostor steals the win!",
      ],
      missed: [
        "Vote out the wrong person, and the impostor wins.",
        "So give clues clear enough to find the impostor, but not so clear they guess the word.",
      ],
      modes: [
        "Classic mode: the impostor gets no word.",
        "Undercover mode: the impostor gets a similar word, and doesn't know they're the impostor.",
        "Their word is a little off, and so is their clue. The impostor could be you!",
        "Play with 1 to 3 impostors. 2 need 5 or more players, 3 need 7 or more.",
        "Then the host deals the next round: a new word, new cards.",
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
    village: [
      "Friends in one room, each on their own phone. Some are secretly werewolves.",
      "Everyone gets a secret role card. Only you see yours.",
      "Two teams: the werewolves know each other. The village doesn't.",
      "At night, eyes closed. Each role wakes up in turn and chooses on their phone.",
      "By day, everyone talks, then votes someone out. Until one team wins.",
    ],
    nightfall: [["Eyes closed. The app calls each role in turn.", "Eyes closed. The mayor calls each role, then taps Next."]],
    wolves: [
      "The werewolves wake up and see each other.",
      "They choose who to kill: each taps the same name.",
      "If they don't agree, the most-chosen name counts. Then they sleep.",
    ],
    seer: [
      "The seer wakes up and checks one person.",
      "The phone answers: werewolf or not. Only the seer sees it.",
      "A villager shows as “not a werewolf”. One check a night.",
    ],
    traitor: [
      "With a traitor: he wakes up and sees the werewolves. They don't know him.",
      "By day he helps them, and wins with them. The seer sees him as “not a werewolf”.",
    ],
    doctor: [
      "The doctor protects one person, even themselves. Never the same one two nights running.",
      "If the werewolves chose that person, nobody dies.",
    ],
    witch: [
      "The witch sees who the werewolves chose.",
      "Her saving potion saves that person.",
      "Her poison can kill anyone else. Each potion works once a game.",
    ],
    morning: ["Morning: everyone hears who died, but not their role. A save stays secret."],
    talk: [
      "Day: everyone talks. Who's lying? The werewolves act like villagers.",
      ["The app keeps time: 1 to 5 minutes. Then the vote.", "When the talk is over, the mayor starts the vote."],
    ],
    nominate: ["Nominate: in 20 seconds, tap who you suspect, or pass. Only nominees can be voted out."],
    vote: ["Vote: in 20 seconds, everyone alive picks a nominee, or no one."],
    verdict: ["Most votes is out, and their role stays secret. Then night falls."],
    tie: ["A tie, even with “no one”, means nobody is out."],
    hunter: [
      "If the hunter dies, everyone hears he was the hunter. He shoots one person.",
      "They're out too. He has 20 seconds: after the morning news, or right after the vote.",
    ],
    villager: ["Villagers sleep at night. Their power is the vote: find the werewolves."],
    villageWins: ["The village wins when every werewolf is out: killed, voted out or shot.", "No werewolves left: the village wins!"],
    wolvesWin: [
      "The werewolves win when they're as many as everyone else alive. No need to kill everyone.",
      "3 werewolves, 5 others: fewer. The game goes on.",
      "Night: one killed. 3 against 4: the game goes on.",
      "Day: a villager is voted out by mistake. 3 against 3.",
      "Equal: the werewolves win at once. The village can't out-vote them now.",
      "So with 3 werewolves, just 2 more gone ends it, not 5. Every vote counts!",
    ],
    finePrint: [
      "The win is checked after every death: night, vote, hunter's shot, or someone leaving.",
      "The werewolves kill the hunter: 1 against 1. But he shoots before the count.",
      "He shot the last werewolf: the village wins!",
      "In this count the traitor is with the village, but he wins with the werewolves.",
    ],
    mayor: [
      "Each game has a mayor who runs it: the app or a host. You choose when you create it.",
      "The app: everyone plays. The host's phone or a TV calls the roles, keeps time and counts votes.",
      "A host: they don't play. They see every role, read the calls aloud and tap Next.",
    ],
  } as Record<SceneId, Caption[]>,
};

export type RulesStrings = typeof en;

const mn: RulesStrings = {
  watch: "Хэрхэн тоглохыг үзэх",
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
  chapters: { game: "Тоглоом", night: "Шөнө", day: "Өдөр", win: "Хэн ялах вэ", mayor: "Хотын дарга" },
  tag: { wolf: "Хүн чоно!", ok: "Хүн чоно биш" },
  score: { wolves: "хүн чоно", others: "бусад" },

  impostor: {
    chapters: { game: "Тоглоом", round: "Тойрог", win: "Хэн ялах вэ", modes: "Горим" },
    word: "Пицца",
    alt: "Бургер",
    clues: ["Бяслаг", "Итали", "Зүсэм", "Зуух", "Хоол", "Дугуй", "Талх"],
    wins: { players: "Бусад нь яллаа!", impostor: "Тагнуул яллаа!" },
    scenes: {
      deal: [
        "Нэг өрөөнд цугласан найзууд, хүн бүр өөрийн утастай. Тэдний нэг нь нууцаар тагнуул.",
        "Хүн бүр нууц карт авна. Өөрийнхөө картыг зөвхөн чи харна, хүссэн үедээ шалгаж болно.",
        "Тагнуулаас бусад бүх хүний картад ижил нууц үг байна.",
        "Тагнуулын картад зөвхөн «Тагнуул» гэж бичсэн. Тэр үүнийг мэднэ, харин үгийг мэдэхгүй.",
      ],
      clues: [
        "Хэн ч эхэлж болно. Тойрч суугаад, хүн бүр нууц үгийн талаар нэг үг хэлнэ.",
        "Хэт ил тод бүү хэл: тагнуул сонсож байгаа.",
        "Тагнуул үгийг мэдэхгүй тул мэддэг дүр эсгэнэ: эхлээд сонсоод, бусадтай адилхан болно.",
        "Ярилцаарай. Хэний үг таарахгүй байна вэ?",
      ],
      vote: ["Тэгээд хүн бүр тагнуул гэж бодсон хүндээ санал өгнө.", "Хамгийн олон санал авсан хүн картаа үзүүлнэ."],
      caught: [
        "Баригдлаа! Гэхдээ тагнуул нууц үгийг нэг удаа таах эрхтэй.",
        "Буруу таавал: бусад нь ялна!",
        "Зөв таавал: тагнуул ялалтыг булааж авна!",
      ],
      missed: [
        "Буруу хүнийг хасвал тагнуул ялна.",
        "Тиймээс тагнуулыг олохоор тодорхой, гэхдээ тэр үгийг таахааргүй сэжүүр өг.",
      ],
      modes: [
        "Энгийн горим: тагнуул үг авахгүй.",
        "Далд горим: тагнуул төстэй үг авна, өөрийгөө тагнуул гэдгийг мэдэхгүй.",
        "Түүний үг арай өөр, сэжүүр нь ч гэсэн. Тагнуул нь чи байж ч магадгүй!",
        "1-3 тагнуултай тоглож болно. 2 тагнуулд 5-аас дээш, 3 тагнуулд 7-оос дээш тоглогч хэрэгтэй.",
        "Дараа нь хөтлөгч дараагийн тойргийн картыг тараана: шинэ үг, шинэ карт.",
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
    village: [
      "Нэг өрөөнд цугласан найзууд, хүн бүр өөрийн утастай. Зарим нь нууцаар хүн чоно.",
      "Хүн бүр нууц дүрийн карт авна. Өөрийнхөө картыг зөвхөн чи харна.",
      "Хоёр баг: хүн чононууд бие биеэ мэднэ, хотынхон мэдэхгүй.",
      "Шөнө бүгд нүдээ анина. Дүр бүр ээлжлэн сэрж, утсаараа сонгоно.",
      "Өдөр бүгд ярилцаад, нэг хүнийг санал хураалтаар хасна. Нэг баг ялтал үргэлжилнэ.",
    ],
    nightfall: [["Бүгд нүдээ анина. Систем дүр бүрийг ээлжлэн дуудна.", "Бүгд нүдээ анина. Хотын дарга дүр бүрийг дуудаж, «Дараах» дарна."]],
    wolves: [
      "Хүн чононууд сэрж, бие биеэ харна.",
      "Алах хүнээ сонгоно: бүгд нэг нэр дээр дарна.",
      "Санал зөрвөл хамгийн олон сонгосон нэр тооцогдоно. Тэгээд тэд унтана.",
    ],
    seer: [
      "Зөнч сэрж, нэг хүнийг шалгана.",
      "Утас нь хариулна: хүн чоно эсвэл биш. Үүнийг зөвхөн зөнч харна.",
      "Энгийн иргэн «хүн чоно биш» гэж гарна. Шөнөд нэг л шалгалт.",
    ],
    traitor: [
      "Урвагчтай тоглоомд: тэр сэрж, хүн чононуудыг харна. Тэд түүнийг мэдэхгүй.",
      "Өдөр тэдэнд тусалж, тэдэнтэй хамт ялна. Зөнчид «хүн чоно биш» гэж харагдана.",
    ],
    doctor: [
      "Эмч нэг хүнийг хамгаална, өөрийгөө ч болно. Нэг хүнийг дараалан хоёр шөнө хамгаалж болохгүй.",
      "Хүн чононууд тэр хүнийг сонгосон бол хэн ч үхэхгүй.",
    ],
    witch: [
      "Шулам хүн чононууд хэнийг сонгосныг харна.",
      "Аврах эм нь тэр хүнийг аварна.",
      "Хор нь өөр хэн нэгнийг алж чадна. Эм бүрийг тоглоомд ганц удаа хэрэглэнэ.",
    ],
    morning: ["Өглөө: бүгд хэн үхсэнийг сонсоно, дүрийг нь биш. Хэн аврагдсаныг хэн ч мэдэхгүй."],
    talk: [
      "Өдөр: бүгд ярилцана. Хэн худал хэлж байна? Хүн чононууд иргэн мэт дүр эсгэнэ.",
      ["Систем цаг барина: 1-5 минут. Тэгээд санал хураалт эхэлнэ.", "Яриа дуусахад хотын дарга санал хураалтыг эхлүүлнэ."],
    ],
    nominate: ["Нэр дэвшүүлэх: 20 секундэд сэжигтэй хүнээ дар, эсвэл алгас. Зөвхөн нэр дэвшсэн хүн хасагдаж болно."],
    vote: ["Санал хураалт: 20 секундэд амьд хүн бүр нэр дэвшигчийн нэгийг, эсвэл «хэнийг ч биш»-ийг сонгоно."],
    verdict: ["Хамгийн олон санал авсан хүн хасагдана, дүр нь нууц хэвээр. Тэгээд шөнө болно."],
    tie: ["Санал тэнцвэл, «хэнийг ч биш»-тэй тэнцсэн ч, хэн ч хасагдахгүй."],
    hunter: [
      "Анчин үхвэл түүнийг анчин байсныг бүгд сонсоно. Тэр нэг хүнийг буудна.",
      "Тэр хүн ч хасагдана. 20 секундтэй: өглөөний мэдээний дараа, эсвэл санал хураалтын дараа шууд.",
    ],
    villager: ["Иргэд шөнө унтана. Тэдний хүч бол санал: хүн чононуудыг олж, хасуул."],
    villageWins: ["Бүх хүн чоно хасагдвал хот ялна: алагдсан, хасагдсан, буудуулсан ч хамаагүй.", "Хүн чоно үлдээгүй: хот яллаа!"],
    wolvesWin: [
      "Хүн чононууд бусад амьд хүмүүстэй тоогоор тэнцмэгц ялна. Бүгдийг алах хэрэггүй.",
      "3 хүн чоно, 5 бусад: цөөн байна. Тоглоом үргэлжилнэ.",
      "Шөнө нэг хүн алагдав. 3 нь 4-ийн эсрэг: тоглоом үргэлжилнэ.",
      "Өдөр андуурч иргэнийг хасав. 3 нь 3-ын эсрэг.",
      "Тэнцүү: хүн чононууд шууд ялна. Хотынхон тэднийг санал хураалтаар давж чадахгүй болсон.",
      "3 хүн чонотой үед бусдаас ердөө 2 хүн хасагдахад л хангалттай, 5 биш. Санал бүр чухал!",
    ],
    finePrint: [
      "Хэн ялсныг үхэл бүрийн дараа шалгана: шөнө, санал хураалт, анчны сум, хэн нэгэн гарахад.",
      "Хүн чононууд анчныг алав: 1 нь 1-ийн эсрэг. Гэхдээ анчин тоолохоос өмнө буудна.",
      "Тэр сүүлчийн хүн чоныг буудлаа: хот яллаа!",
      "Энэ тоонд урвагч хотынхонтой тоологдох ч хүн чононуудтай хамт ялна.",
    ],
    mayor: [
      "Тоглоомыг хотын дарга удирдана: систем эсвэл хөтлөгч. Тоглоом үүсгэхдээ сонгоно.",
      "Систем: бүгд тоглоно. Хөтлөгчийн утас эсвэл зурагт дүрүүдийг дуудаж, цаг барьж, санал тоолно.",
      "Хөтлөгч: өөрөө тоглохгүй. Бүх дүрийг харж, дуудлагыг чангаар уншиж, «Дараах» дарна.",
    ],
  },
};

export const rulesStrings = (lang: Lang): RulesStrings => (lang === "mn" ? mn : en);

// A caption for the chosen mayor.
export const caption = (c: Caption, mayor: Mayor) => (typeof c === "string" ? c : c[mayor === "app" ? 0 : 1]);
