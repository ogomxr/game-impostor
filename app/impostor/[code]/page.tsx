import { notFound } from "next/navigation";
import Game from "@/components/Game";
import { isCode } from "@/lib/address";
import { gameMeta } from "@/lib/meta";

// A Impostor game being played, such as /impostor/4209.
export const metadata = gameMeta("impostor");

export default async function ImpostorGamePage({ params }: { params: Promise<{ code: string }> }) {
  if (!isCode((await params).code)) notFound();
  return <Game />;
}
