import { notFound } from "next/navigation";
import Game from "@/components/Game";
import { gameAt, gamePath } from "@/lib/address";

// A game's own address, such as /4209. It is the same page as the start page: Game reads the code
// from the address. Any other single-word path is not a page.
export default async function GamePage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  if (!gameAt(gamePath(code))) notFound();
  return <Game />;
}
