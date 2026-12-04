import type { Metadata } from "next";
import Game from "@/components/Game";

// Joining a game with its code.
export const metadata: Metadata = { title: "Join a game", alternates: { canonical: "/join" } };

export default function JoinPage() {
  return <Game />;
}
