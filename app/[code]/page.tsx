import { notFound } from "next/navigation";
import Game from "@/components/Game";
import { isCode } from "@/lib/address";
import { gameMeta } from "@/lib/meta";

// A game's code alone, such as /4209: typed in, or from an old QR code. Game finds which game it is
// and shows its full address (lib/address.ts). Any other single word is not a page.
export const metadata = gameMeta(null);

export default async function CodePage({ params }: { params: Promise<{ code: string }> }) {
  if (!isCode((await params).code)) notFound();
  return <Game />;
}
