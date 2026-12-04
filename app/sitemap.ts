import type { MetadataRoute } from "next";
import { HOME, JOIN, setupPath } from "@/lib/address";
import { SITE_URL } from "@/lib/config";
import { GAMES } from "@/lib/protocol";

// The pages for search engines: the start page and each game's own page. Games being played aren't.
export default function sitemap(): MetadataRoute.Sitemap {
  return [HOME, ...GAMES.map(setupPath), JOIN].map((path) => ({ url: SITE_URL + (path === HOME ? "" : path) }));
}
