import Game from "@/components/Game";
import { setupMeta } from "@/lib/meta";

// Werewolf's own page: its settings, and Create game.
export const metadata = setupMeta("wolves");

export default function WerewolfPage() {
  return <Game />;
}
