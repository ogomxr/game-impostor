import Game from "@/components/Game";
import { setupMeta } from "@/lib/meta";

// Impostor's own page: its settings, and Create game.
export const metadata = setupMeta("impostor");

export default function ImpostorPage() {
  return <Game />;
}
