import type { GameRecord } from "../../../packages/sdk/src/index.ts";

const arcadeOrigin = "https://token-arcade.onrender.com";
const covers: Record<string, { alt: string; description: string }> = {
  "coindle": { alt: "Coindle’s coin-guessing board and price sparkline.", description: "Guess the mystery coin from market clues. Play Coindle free on Token Arcade." },
  "emonad-cabinet": { alt: "Mood Swings playfield with a character climbing through the sky.", description: "Keep climbing and collect Good Vibes in Mood Swings. Play free on Token Arcade." },
  "skip-to-10k": { alt: "Skip to 10K’s Ethereum-history playfield during a skip.", description: "Skip through Ethereum history and see how far you can go. Play free on Token Arcade." },
  "skrumpey-slide": { alt: "A Skrumpey gliding above a rolling green course.", description: "Dive downhill and glide across the course in Skrumpey Slide. Play free on Token Arcade." },
  "two-places": { alt: "Two Places at Once’s platforming puzzle with two characters on the board.", description: "Control two characters at once to solve the level. Play free on Token Arcade." },
};

export function shareGameId(path: string): string | undefined {
  const id = /^\/(?:play|games)\/([a-z0-9-]+)$/.exec(path)?.[1];
  return id && Object.hasOwn(covers, id) ? id : undefined;
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]!));
}

export function gameShareHtml(html: string, game: GameRecord | undefined): string {
  if (!game || game.status !== "published" || !game.manifest.supportedModes.includes("free")) return html;
  const { id, name } = game.manifest;
  if (!Object.hasOwn(covers, id)) return html;
  const { alt, description } = covers[id]!;
  const title = escapeHtml(name);
  const url = arcadeOrigin + "/play/" + id;
  const image = arcadeOrigin + "/share/" + id + ".jpg";
  const fields = {
    "og:type": "website", "og:site_name": "Token Arcade", "og:title": title,
    "og:description": escapeHtml(description), "og:url": url, "og:image": image,
    "og:image:type": "image/jpeg", "og:image:width": "1200", "og:image:height": "630",
    "og:image:alt": escapeHtml(alt)
  };
  const tags = Object.entries(fields).map(([key, value]) => `<meta property="${key}" content="${value}">`).join("\n");
  const twitter = `<meta name="twitter:card" content="summary_large_image">\n<meta name="twitter:title" content="${title}">\n<meta name="twitter:description" content="${escapeHtml(description)}">\n<meta name="twitter:image" content="${image}">\n<meta name="twitter:image:alt" content="${escapeHtml(alt)}">`;
  return html.replace(/<title>[^<]*<\/title>/i, () => `<title>${title} | Token Arcade</title>`)
    .replace(/(<meta name="description" content=")[^"]*(")/i, (_, start, end) => start + escapeHtml(description) + end)
    .replace("</head>", () => `${tags}\n${twitter}\n</head>`);
}
