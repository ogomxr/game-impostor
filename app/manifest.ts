import type { MetadataRoute } from "next";

// Lets people "Add to Home Screen" and open it like an app.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Ominigames — party games",
    short_name: "Ominigames",
    description: "Party games for friends in one room, each on their own phone: Impostor, and Thieves & Police.",
    start_url: "/",
    display: "standalone",
    background_color: "#cf3a2b",
    theme_color: "#cf3a2b",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
