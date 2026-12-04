"use client";

// The app's voice, for Thieves & Police when the app is the mayor. On the host's device (a phone, or
// a TV) it calls each role at night and reads out what happened, after a soft chime, so players with
// their eyes closed know when to open them. Only that one device speaks: the calls are the same
// whatever anyone's role, so they give nothing away. A sound from a player's own phone would.
//
// Browsers speak with the voices the device has. Mongolian voices are rare, so without one Mongolian
// is read by a Russian voice, which reads Cyrillic closely enough (ө and ү as о and у). With neither,
// the chime still sounds and the screen shows the words.

import { useEffect, useRef, useState } from "react";
import type { Lang } from "@/lib/i18n";

const KEY = "ominigames-voice"; // localStorage: "off" when muted

export function useVoice(lang: Lang, active: boolean) {
  const [on, setOn] = useState(true);
  const audio = useRef<AudioContext | null>(null);
  const primed = useRef(false); // speech has been started from a tap, which some browsers need once
  const spoken = useRef<number | null>(null);

  useEffect(() => {
    try {
      setOn(localStorage.getItem(KEY) !== "off");
    } catch {}
  }, []);

  // Browsers play sound only after the page has been tapped: every tap makes sure it can.
  useEffect(() => {
    if (!active) return;
    window.addEventListener("pointerup", unlock);
    window.addEventListener("keydown", unlock);
    return () => {
      window.removeEventListener("pointerup", unlock);
      window.removeEventListener("keydown", unlock);
      if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
    };
  }, [active]);

  function unlock() {
    try {
      audio.current ??= new AudioContext();
      if (audio.current.state === "suspended") void audio.current.resume();
    } catch {}
    if (!primed.current && typeof speechSynthesis !== "undefined") {
      primed.current = true;
      speechSynthesis.getVoices(); // starts loading them
      speechSynthesis.speak(new SpeechSynthesisUtterance(""));
    }
  }

  // Says `text` once for the stage or turn `id`.
  function say(text: string, id: number) {
    if (!active || !on || !text || spoken.current === id) return;
    spoken.current = id;
    chime(audio.current);
    if (typeof speechSynthesis === "undefined") return;
    const voice = voiceFor(lang);
    if (!voice) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(voice.read(text));
    if (voice.voice) u.voice = voice.voice;
    u.lang = voice.voice?.lang ?? voice.lang;
    u.rate = 0.95;
    setTimeout(() => speechSynthesis.speak(u), 450); // after the chime
  }

  function toggle() {
    const next = !on;
    setOn(next);
    try {
      localStorage.setItem(KEY, next ? "on" : "off");
    } catch {}
    if (next) unlock();
    else if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
  }

  return { on, toggle, say, unlock };
}

type Voice = { voice: SpeechSynthesisVoice | null; lang: string; read: (s: string) => string };

const asRussian = (s: string) => s.replace(/ө/g, "о").replace(/Ө/g, "О").replace(/ү/g, "у").replace(/Ү/g, "У");

function voiceFor(lang: Lang): Voice | null {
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

// Two soft notes.
function chime(ctx: AudioContext | null) {
  if (!ctx || ctx.state !== "running") return;
  const t = ctx.currentTime;
  [660, 880].forEach((freq, i) => {
    const start = t + i * 0.18;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(0.25, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.5);
    osc.connect(gain).connect(ctx.destination);
    osc.start(start);
    osc.stop(start + 0.55);
  });
}
