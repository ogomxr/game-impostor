import { notFound } from "next/navigation";
import Game from "@/components/Game";
import { isCode } from "@/lib/address";
import { gameMeta } from "@/lib/meta";

// A Werewolf game being played, such as /werewolf/4209.
export const metadata = gameMeta("wolves");

export default async function WerewolfGamePage({ params }: { params: Promise<{ code: string }> }) {
  if (!isCode((await params).code)) notFound();
  return <Game />;
}
