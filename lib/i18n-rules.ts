// Werewolf's rules: what each role does (the sheet behind "What does my role do?") and the animated
// rules' captions (lib/explainer.ts has what each beat shows), in English and Mongolian. Edit freely,
// but keep one caption per beat.

import type { Chapter, SceneId } from "./explainer";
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

  team: { village: "Team: the village", wolves: "Team: the werewolves", traitor: "Team: the werewolves, in secret" },
  heads: { night: "At night", day: "By day", win: "You win when" },
  winVillage: "every werewolf is out: killed, voted out or shot.",
  winWolves: "the werewolves alive are as many as everyone else alive.",
  rules: {
    wolf: {
      night: [
        "You wake up with the other werewolves and see who they are.",
        "Together, choose one person to kill: each of you taps the same name. If you don't agree, the name most of you chose counts.",
        "You can't choose a werewolf.",
      ],
      day: [
        "Act like a villager: talk, suspect and vote like everyone else.",
        "Get villagers voted out, but don't always vote together: it gives you away.",
      ],
    },
    seer: {
      night: [
        "When called, choose one person to check. Your phone answers: werewolf, or not.",
        "One check a night, and it can't be undone. Your answers stay on your phone: tap your role to see them.",
        "The traitor shows as not a werewolf.",
      ],
      day: [
        "Steer the vote toward the werewolves you found.",
        "Careful: if the werewolves work out that you're the seer, you'll be their next victim.",
      ],
    },
    doctor: {
      night: [
        "When called, choose one person to protect, yourself included.",
        "If the werewolves chose that person, they live.",
        "Never the same person two nights running.",
      ],
      day: ["Nobody tells you whether it worked. If nobody died in the night, you may have saved someone."],
    },
    witch: {
      night: [
        "When called, you see who the werewolves chose.",
        "Your saving potion saves that person. Your poison kills anyone else. Each works once a game, and both can go on one night.",
        "Tap Done when you've finished. Until then you can change your mind.",
      ],
      day: ["The potions you have left are on your phone: tap your role.", "The poison is strong: use it when you're sure."],
    },
    hunter: {
      night: ["Nothing to do: you sleep."],
      day: [
        "If you die, at night or by vote, you shoot one person at once, and they're out too. You have 20 seconds to choose, and may shoot no one.",
        "Killed at night: you shoot after the morning news. Voted out: right after the vote.",
      ],
    },
    traitor: {
      night: ["When called, you wake up and see the werewolves. They don't know you.", "You choose no one: you only look."],
      day: [
        "Help the werewolves: lie, defend them, take the blame, push the vote toward villagers.",
        "If the seer checks you, you show as not a werewolf.",
        "In the count that decides the werewolves' win, you count with the village.",
      ],
    },
    villager: {
      night: ["No power at night: keep your eyes closed."],
      day: [
        "Talk, listen, and watch who defends whom and who votes for whom. Then vote the werewolves out.",
        "Your vote counts as much as anyone's.",
      ],
    },
  } as Record<Role, RoleRules>,

  scenes: {
    village: [
      "Werewolf: a village of friends in one room, each with their own phone. Hidden among them are werewolves.",
      "Everyone gets a secret card with a role. Only you see yours.",
      "Two teams. The werewolves know each other. The village doesn't know who is who.",
      "At night everyone closes their eyes. Each role is called in turn, wakes up and chooses on their phone.",
      "By day everyone talks, then votes someone out. Night and day take turns until one team wins.",
    ],
    nightfall: [
      [
        "Everyone closes their eyes until their role is called. The app calls each role in turn, and moves on by itself.",
        "Everyone closes their eyes until their role is called. The mayor calls each role in turn, and taps Next when it's done.",
      ],
    ],
    wolves: [
      "The werewolves open their eyes and see each other.",
      [
        "They agree on one person to kill: each taps the same name on their phone. The app moves on once they agree.",
        "They agree on one person to kill: each taps the same name on their phone. The mayor sees it and taps Next.",
      ],
      "If they don't agree, the name most of them chose counts. Then they close their eyes.",
    ],
    seer: [
      "The seer wakes up and checks one person.",
      "Their phone answers: werewolf, or not. Only the seer sees it, and it stays on their phone.",
      "One check a night. A villager shows as not a werewolf, and so does the traitor. Then the seer sleeps.",
    ],
    traitor: [
      "Only in games with a traitor: he wakes up and sees the werewolves. They don't know him.",
      "By day he helps them: lies, defends them, takes the blame. He wins when the werewolves win.",
    ],
    doctor: [
      "The doctor protects one person, themselves included. Never the same person two nights running.",
      "If the werewolves chose that person, they live: nobody dies.",
    ],
    witch: [
      "The witch sees who the werewolves chose.",
      "Her saving potion saves that person.",
      "Her poison kills anyone else. Each potion works once a game, and both can go on one night. Then she taps Done.",
    ],
    morning: [
      "Morning. Everyone wakes up and hears who died, but not their role. Whoever was saved lives, and nobody hears about it.",
    ],
    talk: [
      "Day. Everyone talks: who acts strange? Who's lying? The werewolves pretend to be villagers.",
      [
        "The app keeps the time: 1 to 5 minutes, as set for the game. Then the vote begins.",
        "When the talk is over, the mayor starts the vote.",
      ],
    ],
    nominate: ["Nominations: within 20 seconds, everyone taps who they suspect, or passes. Only the nominated can be voted out."],
    vote: ["The vote: within 20 seconds, everyone alive votes for one of the nominated, or for no one."],
    verdict: ["Most votes is out of the game, and their role stays secret. Then night falls again."],
    tie: ["A tie, even with “no one”, means nobody is out. Night falls again."],
    hunter: [
      "If the hunter dies, at night or by vote, everyone hears he was the hunter, and he takes one person with him.",
      "He has 20 seconds to shoot. Killed at night, he shoots after the morning news; voted out, right after the vote.",
    ],
    villager: ["Villagers have no power at night: they sleep. Their power is the vote: listen, find the werewolves, vote them out."],
    villageWins: [
      "Two ways to win. The village wins once every werewolf is out: killed, voted out or shot.",
      "No werewolves left: the village wins!",
    ],
    wolvesWin: [
      "The werewolves win once they're as many as everyone else alive. They don't need to kill everyone.",
      "Say 3 werewolves and 5 others are alive. 3 is fewer than 5: the game goes on.",
      "Night: the werewolves kill one. 3 against 4: still fewer. The game goes on.",
      "Day: the village votes out a villager by mistake. Now it's 3 against 3.",
      "As many as everyone else: the werewolves win at once. From here the village could never out-vote them.",
      "So with 3 werewolves alive, 2 more of the others gone is enough for them, not 5. Every vote counts!",
    ],
    finePrint: [
      "Who has won is checked after every death: at dawn, after a vote, after the hunter's shot, and when someone leaves.",
      "The werewolves kill the hunter: 1 against 1. But his shot comes first, then the count.",
      "His shot took the last werewolf: the village wins!",
      "The traitor counts with the village here, but wins with the werewolves.",
    ],
    mayor: [
      "Every game has a mayor who runs it: the app, or a host. You choose when you create the game.",
      "The app as mayor: everyone plays, the host too. The host's phone, or a TV, calls each role aloud, keeps time and counts votes.",
      "A host as mayor: the host doesn't play. Their phone shows every role and every choice. They read the calls aloud and tap Next.",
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

  team: { village: "Баг: хот", wolves: "Баг: хүн чононууд", traitor: "Баг: хүн чононууд, нууцаар" },
  heads: { night: "Шөнө", day: "Өдөр", win: "Ялах нөхцөл:" },
  winVillage: "бүх хүн чоно хасагдах:  алагдсан, санал хураалтаар хасагдсан эсвэл буудуулсан ч хамаагүй.",
  winWolves: "амьд хүн чононуудын тоо бусад амьд хүмүүсийн тоотой тэнцэх.",
  rules: {
    wolf: {
      night: [
        "Бусад хүн чонотойгоо хамт сэрж, тэд хэн болохыг харна.",
        "Хамтдаа алах нэг хүнээ сонго: бүгд нэг нэр дээр дарна. Санал нийлэхгүй бол олонх сонгосон нэр тооцогдоно.",
        "Хүн чоныг сонгож болохгүй.",
      ],
      day: [
        "Энгийн иргэн мэт бай: бусадтай адил ярилцаж, сэжиглэж, санал өг.",
        "Иргэдийг хасуулахыг хичээ, гэхдээ үргэлж хамт санал бүү өг: энэ чамайг илчилнэ.",
      ],
    },
    seer: {
      night: [
        "Дуудахад шалгах нэг хүнээ сонго. Утас чинь хариулна: хүн чоно эсвэл биш.",
        "Шөнөд ганц шалгалт, буцаах боломжгүй. Хариунууд утсанд чинь үлдэнэ: дүрээ дарж хар.",
        "Урвагч «хүн чоно биш» гэж гарна.",
      ],
      day: [
        "Олсон хүн чононууд руугаа санал хураалтыг чиглүүл.",
        "Болгоомжтой: чамайг зөнч гэдгийг хүн чононууд мэдвэл дараагийн золиос нь чи болно.",
      ],
    },
    doctor: {
      night: [
        "Дуудахад хамгаалах нэг хүнээ сонго, өөрийгөө ч болно.",
        "Хүн чононууд тэр хүнийг сонгосон бол тэр амьд үлдэнэ.",
        "Нэг хүнийг дараалсан хоёр шөнө хамгаалж болохгүй.",
      ],
      day: ["Хамгаалалт чинь ажилласан эсэхийг хэн ч хэлэхгүй. Шөнө хэн ч үхээгүй бол чи хэн нэгнийг аварсан байж магадгүй."],
    },
    witch: {
      night: [
        "Дуудахад хүн чононууд хэнийг сонгосныг харна.",
        "Аврах эм тэр хүнийг аварна. Хор өөр хэн нэгнийг алана. Тус бүр тоглоомд нэг удаа, хоёуланг нь нэг шөнө хэрэглэж болно.",
        "Дууссан бол «Болсон» дар. Тэр хүртэл бодлоо өөрчилж болно.",
      ],
      day: ["Үлдсэн эм чинь утсанд чинь харагдана: дүрээ дар.", "Хор хүчтэй: итгэлтэй үедээ хэрэглэ."],
    },
    hunter: {
      night: ["Шөнө хийх зүйлгүй: унтана."],
      day: [
        "Шөнө эсвэл санал хураалтаар үхвэл тэр дороо нэг хүнийг буудна, тэр ч бас хасагдана. Сонгоход 20 секунд байна, хэнийг ч буудахгүй байж болно.",
        "Шөнө алагдвал өглөөний мэдээний дараа, санал хураалтаар хасагдвал шууд буудна.",
      ],
    },
    traitor: {
      night: ["Дуудахад сэрж, хүн чононуудыг харна. Тэд чамайг мэдэхгүй.", "Хэнийг ч сонгохгүй: зөвхөн харна."],
      day: [
        "Хүн чононуудад тусал: худал хэл, тэднийг хамгаал, буруугаа үүр, саналыг иргэд рүү чиглүүл.",
        "Зөнч шалгавал чи «хүн чоно биш» гэж гарна.",
        "Хүн чононуудын ялалтыг шийдэх тооцоонд чи хотынхонтой хамт тоологдоно.",
      ],
    },
    villager: {
      night: ["Шөнө ид шид байхгүй: нүдээ аниастай бай."],
      day: [
        "Ярилц, сонс, хэн хэнийг хамгаалж, хэн хэнд санал өгч байгааг ажигла. Тэгээд хүн чононуудыг хасуул.",
        "Чиний санал бусдынхтай адил үнэтэй.",
      ],
    },
  },

  scenes: {
    village: [
      "Хүн чоно: нэг өрөөнд цугласан найзууд, хүн бүр өөрийн утастай. Тэдний дунд хүн чононууд нуугдаж байна.",
      "Хүн бүр дүртэй нууц карт авна. Өөрийнхөө картыг зөвхөн чи харна.",
      "Хоёр баг. Хүн чононууд бие биеэ мэднэ. Хотынхон хэн хэн болохыг мэдэхгүй.",
      "Шөнө бүгд нүдээ анина. Дүр бүрийг ээлжлэн дуудахад тэр сэрж, утсаараа сонгоно.",
      "Өдөр бүгд ярилцаад, нэг хүнийг санал хураалтаар хасна. Нэг баг ялтал шөнө, өдөр ээлжилнэ.",
    ],
    nightfall: [
      [
        "Дүрээ дуудтал бүгд нүдээ анина. Систем дүр бүрийг ээлжлэн дуудаж, өөрөө үргэлжлүүлнэ.",
        "Дүрээ дуудтал бүгд нүдээ анина. Хотын дарга дүр бүрийг ээлжлэн дуудаж, дуусахад «Дараах» дарна.",
      ],
    ],
    wolves: [
      "Хүн чононууд нүдээ нээж, бие биеэ харна.",
      [
        "Тэд алах нэг хүн дээр тохирно: бүгд утсандаа нэг нэр дарна. Санал нэгдмэгц систем үргэлжлүүлнэ.",
        "Тэд алах нэг хүн дээр тохирно: бүгд утсандаа нэг нэр дарна. Хотын дарга үүнийг хараад «Дараах» дарна.",
      ],
      "Санал нийлэхгүй бол олонх сонгосон нэр тооцогдоно. Тэгээд тэд нүдээ анина.",
    ],
    seer: [
      "Зөнч сэрж, нэг хүнийг шалгана.",
      "Утас нь хариулна: хүн чоно эсвэл биш. Үүнийг зөвхөн зөнч харж, утсанд нь хадгалагдана.",
      "Шөнөд ганц шалгалт. Энгийн иргэн «хүн чоно биш» гэж гарна, урвагч ч мөн адил. Тэгээд зөнч унтана.",
    ],
    traitor: [
      "Зөвхөн урвагчтай тоглоомд: тэр сэрж, хүн чононуудыг харна. Тэд түүнийг мэдэхгүй.",
      "Өдөр тэр тэдэнд тусална: худал хэлж, хамгаалж, буруугаа үүрнэ. Хүн чононууд ялахад тэр ялна.",
    ],
    doctor: [
      "Эмч нэг хүнийг хамгаална, өөрийгөө ч болно. Нэг хүнийг дараалсан хоёр шөнө хамгаалж болохгүй.",
      "Хүн чононууд тэр хүнийг сонгосон бол тэр амьд үлдэнэ: хэн ч үхэхгүй.",
    ],
    witch: [
      "Шулам хүн чононууд хэнийг сонгосныг харна.",
      "Аврах эм нь тэр хүнийг аварна.",
      "Хор нь өөр хэн нэгнийг алана. Эм тус бүр тоглоомд нэг удаа, хоёуланг нь нэг шөнө хэрэглэж болно. Тэгээд «Болсон» дарна.",
    ],
    morning: ["Өглөө. Бүгд сэрж, хэн үхсэнийг сонсоно, харин дүрийг нь биш. Аврагдсан хүн амьд үлдэх ба энэ тухай хэн ч сонсохгүй."],
    talk: [
      "Өдөр. Бүгд ярилцана: хэн хачин аашилж байна? Хэн худал хэлж байна? Хүн чононууд энгийн иргэний дүр үзүүлнэ.",
      [
        "Систем цагийг барина: тоглоомд тохируулсны дагуу 1-5 минут. Тэгээд санал хураалт эхэлнэ.",
        "Яриа дуусахад хотын дарга санал хураалтыг эхлүүлнэ.",
      ],
    ],
    nominate: ["Нэр дэвшүүлэх: 20 секундэд хүн бүр сэжиглэж буй хүнээ дарна, эсвэл алгасна. Зөвхөн нэр дэвшсэн хүн хасагдаж болно."],
    vote: ["Санал хураалт: 20 секундэд амьд хүн бүр нэр дэвшсэн хүмүүсийн нэгд, эсвэл «хэнийг ч биш»-д санал өгнө."],
    verdict: ["Хамгийн олон санал авсан хүн тоглоомоос хасагдах ба дүр нь нууц хэвээр үлдэнэ. Тэгээд дахин шөнө болно."],
    tie: ["Санал тэнцвэл, «хэнийг ч биш»-тэй тэнцсэн ч, хэн ч хасагдахгүй. Дахин шөнө болно."],
    hunter: [
      "Анчин шөнө эсвэл санал хураалтаар үхвэл түүнийг анчин байсныг бүгд сонсоно. Тэр нэг хүнийг өөртэйгөө хамт авч явна.",
      "Буудахад 20 секунд байна. Шөнө алагдвал өглөөний мэдээний дараа, санал хураалтаар хасагдвал шууд буудна.",
    ],
    villager: ["Энгийн иргэдэд шөнө ид шид байхгүй: тэд унтана. Тэдний хүч бол санал: сонсож, хүн чононуудыг олж, хасуул."],
    villageWins: [
      "Ялах хоёр зам бий. Бүх хүн чоно хасагдвал хот ялна: алагдсан, санал хураалтаар хасагдсан эсвэл буудуулсан ч хамаагүй.",
      "Хүн чоно үлдээгүй: хот яллаа!",
    ],
    wolvesWin: [
      "Амьд хүн чононуудын тоо бусад амьд хүмүүстэй тэнцмэгц хүн чононууд ялна. Бүгдийг алах шаардлагагүй.",
      "Жишээ нь 3 хүн чоно, 5 бусад хүн амьд байна. 3 нь 5-аас цөөн: тоглоом үргэлжилнэ.",
      "Шөнө: хүн чононууд нэг хүнийг алав. 3 нь 4-ийн эсрэг: цөөн хэвээр. Тоглоом үргэлжилнэ.",
      "Өдөр: хотынхон андуурч энгийн иргэнийг хасав. Одоо 3 нь 3-ын эсрэг.",
      "Бусадтай тэнцүү: хүн чононууд шууд ялна. Үүнээс хойш хотынхон тэднийг санал хураалтаар хэзээ ч давж чадахгүй.",
      "Тэгэхээр 3 хүн чоно амьд байхад бусдаас 5 биш, ердөө 2 хүн хасагдахад л тэдэнд хангалттай. Санал бүр чухал!",
    ],
    finePrint: [
      "Хэн ялсныг үхэл бүрийн дараа шалгана: үүрээр, санал хураалтын дараа, анчин буудсаны дараа, хэн нэгэн гарч явахад.",
      "Хүн чононууд анчныг алав: 1 нь 1-ийн эсрэг. Гэхдээ эхлээд анчин буудна, дараа нь тоолно.",
      "Түүний сум сүүлчийн хүн чоныг авч одлоо: хот яллаа!",
      "Энэ тооцоонд урвагч хотынхонтой хамт тоологдох боловч хүн чононуудтай хамт ялна.",
    ],
    mayor: [
      "Тоглоом бүрийг хотын дарга удирдана: систем эсвэл хөтлөгч. Тоглоом үүсгэхдээ сонгоно.",
      "Систем хотын дарга бол хүн бүр тоглоно, хөтлөгч ч мөн. Хөтлөгчийн утас эсвэл зурагт дүр бүрийг чангаар дуудаж, цаг барьж, саналыг тоолно.",
      "Хөтлөгч хотын дарга бол өөрөө тоглохгүй. Утсандаа бүх дүр, бүх сонголтыг харна. Дуудлагыг чангаар уншиж, «Дараах» дарна.",
    ],
  },
};

export const rulesStrings = (lang: Lang): RulesStrings => (lang === "mn" ? mn : en);

// A caption for the chosen mayor.
export const caption = (c: Caption, mayor: Mayor) => (typeof c === "string" ? c : c[mayor === "app" ? 0 : 1]);
