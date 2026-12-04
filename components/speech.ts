"use client";

// Speaking with the device's own voices (the Web Speech API): the app as mayor (useVoice.ts) and the
// animated rules (Explainer.tsx).
//
// Browsers speak with the voices the device has. Mongolian voices are rare, so without one Mongolian
// is read by a Russian voice, which reads Cyrillic closely enough (ө and ү as о and у). With neither,
// nothing is said, and the screen still shows the words.

import type { Lang } from "@/lib/i18n";

export type Voice = { voice: SpeechSynthesisVoice | null; lang: string; read: (s: string) => string };

const asRussian = (s: string) => s.replace(/ө/g, "о").replace(/Ө/g, "О").replace(/ү/g, "у").replace(/Ү/g, "У");

export const canSpeak = () => typeof speechSynthesis !== "undefined";

export function voiceFor(lang: Lang): Voice | null {
  if (!canSpeak()) return null;
  const voices = speechSynthesis.getVoices();
  const find = (code: string) => voices.find((v) => v.lang.toLowerCase().startsWith(code)) ?? null;
  if (lang === "en") return { voice: find("en"), lang: "en-US", read: (s) => s };
  const mn = find("mn");
  if (mn) return { voice: mn, lang: "mn-MN", read: (s) => s };
  const ru = find("ru");
  // Voices still loading: ask for Russian by its language, which the browser picks when it has one.
  if (ru || voices.length === 0) return { voice: ru, lang: "ru-RU", read: asRussian };
  return null;
}

// Some browsers (Safari on iPhone) speak only once speech has been started from a tap: call this in
// the tap that opens something that will speak.
let primed = false;
export function primeSpeech() {
  if (primed || !canSpeak()) return;
  primed = true;
  speechSynthesis.getVoices(); // starts loading them
  speechSynthesis.speak(new SpeechSynthesisUtterance(""));
}

export type Line = { text: string; pitch?: number };

// Says the lines one after the other, then calls onEnd, also when nothing can be said (no voice, an
// error, or a browser that never says it has finished). Returns a function that stops it all.
export function sayLines(lang: Lang, lines: readonly Line[], onEnd: () => void): () => void {
  let over = false;
  const timers: ReturnType<typeof setTimeout>[] = [];
  const finish = (pause = 0) => {
    if (over) return;
    over = true;
    timers.push(setTimeout(onEnd, pause));
  };
  const voice = voiceFor(lang);
  const said = lines.filter((l) => l.text);
  if (!voice || said.length === 0) finish();
  else {
    speechSynthesis.cancel();
    // A browser that drops the end of speech: give up a while after it should have ended.
    const chars = said.reduce((n, l) => n + l.text.length, 0);
    timers.push(setTimeout(() => finish(), 4000 + chars * 140));
    timers.push(
      setTimeout(() => {
        said.forEach((line, i) => {
          const u = new SpeechSynthesisUtterance(voice.read(line.text));
          if (voice.voice) u.voice = voice.voice;
          u.lang = voice.voice?.lang ?? voice.lang;
          u.rate = lang === "en" ? 1 : 0.95;
          u.pitch = line.pitch ?? 1;
          if (i === said.length - 1) u.onend = () => finish(450); // a breath before what comes next
          u.onerror = () => finish();
          speechSynthesis.speak(u);
        });
      }, 120), // straight after cancel(), some browsers drop what is asked
    );
  }
  return () => {
    over = true;
    timers.forEach(clearTimeout);
    if (voice) speechSynthesis.cancel();
  };
}
