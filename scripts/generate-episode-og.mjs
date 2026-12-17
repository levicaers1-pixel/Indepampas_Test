/**
 * Maakt per aflevering een deelafbeelding (1200x630 PNG) voor WhatsApp, LinkedIn, Facebook e.d.
 * Video-afleveringen gebruiken op de site hun eigen 16:9-thumbnail van Spotify; deze kaart is
 * voor alle andere (en de terugvaller).
 *
 * Gebruik (vanuit de projectmap, Node 22+):
 *   node scripts/generate-episode-og.mjs                 maakt de kaarten + manifest
 *   node scripts/generate-episode-og.mjs --mock <map>    schrijft een paar voorbeelden naar <map>
 *
 * Schrijft:
 *   public/og/episodes/<slug>.png       de afbeeldingen
 *   src/data/og-episodes.generated.ts   slug -> versie (cache-buster; wijst alleen naar bestaande kaarten)
 *
 * Draai het opnieuw na een nieuwe aflevering, een nieuwe gast of een aangepaste titel.
 *
 * Gebruikt `sharp` (komt mee via de Cloudflare-plugin) en de Windows-lettertypes Bahnschrift en
 * Consolas; draai het script daarom op Windows.
 */
import { createHash } from "node:crypto";
import { mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { register } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import sharp from "sharp";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
try {
  process.loadEnvFile(join(ROOT, ".env"));
} catch {
  /* variabelen kunnen ook uit de omgeving komen */
}
const SUPABASE_URL = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
const KEY = process.env.VITE_SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_PUBLISHABLE_KEY;
if (!SUPABASE_URL || !KEY) throw new Error("VITE_SUPABASE_URL / VITE_SUPABASE_PUBLISHABLE_KEY ontbreekt in .env");

const SEASONS = { S01: { n: 1, course: "Augusta National" } };

async function api(path) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, { headers: { apikey: KEY, Authorization: `Bearer ${KEY}` } });
  if (!res.ok) throw new Error(`${path}: ${res.status} ${await res.text()}`);
  return res.json();
}

const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** "#17 Nandina | Het leven ..." -> { number: "17", hole: "Nandina", rest: "Het leven ..." }; specials -> { special: "US Open Special", rest } */
export function parseTitle(title, number) {
  const m = title.match(/^#(\d+)\s+(.+?)\s+[|\-–]\s+(.*)$/);
  if (m) return { number: String(Number(m[1])), hole: m[2], rest: m[3] };
  const sp = title.match(/^#?(.+?)\s+[|\-–]\s+(.*)$/);
  if (sp) return { special: sp[1].replace(/^#/, ""), rest: sp[2] };
  return { special: /special/i.test(number) ? number : "Special", rest: title };
}

function wrap(text, size, maxWidth, maxLines) {
  const CHAR = 0.54; // iets ruim: brede letters mogen niet tegen het nummer rechts lopen
  const perLine = Math.floor(maxWidth / (size * CHAR));
  const lines = [];
  let line = "";
  for (const word of text.trim().split(/\s+/)) {
    if (!line) line = word;
    else if ((line + " " + word).length <= perLine) line += " " + word;
    else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  return lines.length <= maxLines && lines.every((l) => l.length <= perLine) ? lines : null;
}

function fitLines(text, perLine, maxLines) {
  const lines = [];
  let line = "";
  const words = text.trim().split(/\s+/);
  for (let i = 0; i < words.length; i++) {
    const next = line ? line + " " + words[i] : words[i];
    if (next.length <= perLine) line = next;
    else if (lines.length < maxLines - 1) {
      lines.push(line);
      line = words[i];
    } else {
      line = line + "…";
      break;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function layoutTitle(text, maxWidth, maxLines) {
  for (let size = 76; size >= 36; size -= 2) {
    const lines = wrap(text, size, maxWidth, maxLines);
    if (lines) return { size, lines };
  }
  const size = 34;
  const perLine = Math.floor(maxWidth / (size * 0.5));
  return { size, lines: [text.length > perLine * maxLines ? text.slice(0, perLine * maxLines - 1) + "…" : text] };
}

const MONO = `font-family="Consolas, monospace"`;
const DISP = `font-family="Bahnschrift, Arial" font-weight="700"`;

/** variant "number": groot nummer rechts; variant "guest": gastfoto rechts (foto wordt apart geplakt) */
export function cardSvg(ep, variant, guest) {
  const p = parseTitle(ep.title, ep.number);
  const season = SEASONS[ep.season];
  const seasonLine = season ? `SEASON ${season.n} · ${season.course.toUpperCase()}` : ep.season;
  const meta = [ep.date, ep.duration].filter(Boolean).join("  ·  ").toUpperCase();

  const { size, lines } = layoutTitle(p.rest.replace(/[\u{1F000}-\u{1FFFF}\u2600-\u27BF\uFE0F]/gu, "").replace(/\s+/g, " ").trim().replace(/^./, (c) => c.toUpperCase()), 620, 4);
  const lineH = Math.round(size * 1.08);
    const blockH = lines.length * lineH;
  const top = 330 - blockH / 2;
  const titleSvg = lines
    .map((l, i) => `<text x="72" y="${Math.round(top + size * 0.86 + i * lineH)}" ${DISP} font-size="${size}" fill="#f2efe6">${esc(l)}</text>`)
    .join("");

  const eyebrow = p.number ? `PAMPAS · AFLEVERING ${p.number} · ${p.hole.toUpperCase()}` : `PAMPAS · ${p.special.toUpperCase()}`;
  let right = "";
  if (variant === "guest" && guest) {
    const role = (guest.role || "").replace(/\s+/g, " ");
    const roleLines = fitLines(role, 40, 2);
    right =
      `<circle cx="940" cy="262" r="146" fill="none" stroke="#b6f04a" stroke-width="6"/>` +
      `<text x="940" y="450" text-anchor="middle" ${DISP} font-size="38" fill="#f2efe6">${esc(guest.name)}</text>` +
      roleLines.map((l, i) => `<text x="940" y="${484 + i * 26}" text-anchor="middle" ${MONO} font-size="20" fill="#b9c4bc">${esc(l)}</text>`).join("");
  } else if (p.number) {
    right =
      `<text x="1128" y="400" text-anchor="end" ${DISP} font-size="${p.number.length > 1 ? 330 : 400}" fill="none" stroke="#b6f04a" stroke-width="5" stroke-linejoin="round">${esc(p.number.padStart(2, "0"))}</text>`;
  } else {
    right =
      // golfvlag: stok, wimpel en hole
      `<g fill="none" stroke="#b6f04a" stroke-width="6" stroke-linejoin="round" stroke-linecap="round">` +
      `<line x1="930" y1="130" x2="930" y2="430"/>` +
      `<path d="M930 130 L1090 190 L930 250 Z" fill="rgba(182,240,74,0.18)"/>` +
      `<ellipse cx="930" cy="440" rx="90" ry="20"/></g>`;
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <defs>
    <radialGradient id="g1" cx="0%" cy="100%" r="70%"><stop offset="0%" stop-color="#b6f04a" stop-opacity="0.30"/><stop offset="100%" stop-color="#b6f04a" stop-opacity="0"/></radialGradient>
    <radialGradient id="g2" cx="100%" cy="0%" r="60%"><stop offset="0%" stop-color="#4a9edb" stop-opacity="0.26"/><stop offset="100%" stop-color="#4a9edb" stop-opacity="0"/></radialGradient>
  </defs>
  <rect width="1200" height="630" fill="#0c1a12"/>
  <rect width="1200" height="630" fill="url(#g1)"/>
  <rect width="1200" height="630" fill="url(#g2)"/>
  <rect width="1200" height="8" fill="#b6f04a"/>
  <text x="72" y="92" ${MONO} font-size="24" letter-spacing="4" fill="#b6f04a">${esc(eyebrow)}</text>
  ${titleSvg}
  ${right}
  <line x1="72" y1="540" x2="1128" y2="540" stroke="rgba(242,239,230,0.15)" stroke-width="2"/>
  <text x="72" y="584" ${MONO} font-size="22" letter-spacing="2" fill="#8fa297">${esc(seasonLine)}   ${esc(meta)}</text>
  <text x="1128" y="588" text-anchor="end" ${DISP} font-size="30" fill="#f2efe6">indepampas.be</text>
</svg>`;
}

/** Kleinere PNG (256 kleuren met dithering); ziet er voor deze kaarten hetzelfde uit */
const PNG = { palette: true, quality: 92, effort: 10, dither: 1, compressionLevel: 9 };

/** Rond uitgesneden gastfoto (300 px) */
async function roundPhoto(url, d) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`foto ${url}: ${res.status}`);
  const mask = Buffer.from(`<svg width="${d}" height="${d}"><circle cx="${d / 2}" cy="${d / 2}" r="${d / 2}"/></svg>`);
  return sharp(Buffer.from(await res.arrayBuffer()))
    .rotate() // volgt de EXIF-oriëntatie (anders staan sommige foto's gekanteld)
    .resize(d, d, { fit: "cover", position: "top" })
    .composite([{ input: mask, blend: "dest-in" }])
    .png()
    .toBuffer();
}

export async function renderCard(ep, variant, guest) {
  const base = sharp(Buffer.from(cardSvg(ep, variant, guest))).png();
  if (variant === "guest" && guest?.image_url) {
    const photo = await roundPhoto(guest.image_url, 276);
    return sharp(await base.toBuffer())
      .composite([{ input: photo, left: 940 - 138, top: 262 - 138 }])
      .png(PNG)
      .toBuffer();
  }
  return sharp(await base.toBuffer()).png(PNG).toBuffer();
}

// ---- uitvoering
const args = process.argv.slice(2);
const mock = args[0] === "--mock";
if (mock && !args[1]) throw new Error("Geef een uitvoermap op: --mock <map>");

const episodes = await api(
  "episodes?select=spotify_id,number,season,title,date,duration&order=release_date.desc&limit=1000",
);
const guests = await api("guests?select=name,role,image_url,episodes(number,spotify_id)&order=sort_order.asc");
const guestOf = (ep) => guests.find((g) => g.episodes?.spotify_id === ep.spotify_id && g.image_url);
const variantOf = (ep) => (guestOf(ep) ? "guest" : "number");

if (mock) {
  const outDir = args[1];
  mkdirSync(outDir, { recursive: true });
  const byNumber = (n) => episodes.find((e) => e.number === n);
  const picks = [
    ["1-gast-foto", byNumber("17"), "guest"],
    ["2-zelfde-met-nummer", byNumber("17"), "number"],
    ["3-zonder-gast", byNumber("10"), "number"],
    ["4-special", episodes.find((e) => /^US Open Special/.test(e.title)), "number"],
    ["5-lange-titel-gast", byNumber("14"), "guest"],
  ];
  for (const [name, ep, variant] of picks) {
    writeFileSync(join(outDir, `mock-${name}.png`), await renderCard(ep, variant, guestOf(ep)));
    console.log("mock", name, "->", ep.title.slice(0, 50));
  }
} else {
  // Dezelfde slugfunctie als de site (die de alias "@/" gebruikt, die Node niet kent).
  const rootUrl = pathToFileURL(join(ROOT, "src") + "/").href;
  register(
    "data:text/javascript," +
      encodeURIComponent(
        `export async function resolve(s, c, next) { return s.startsWith("@/") ? next(new URL(s.slice(2) + ".ts", "${rootUrl}").href, c) : next(s, c); }`,
      ),
  );
  const { buildEpisodeSlugs } = await import(pathToFileURL(join(ROOT, "src", "lib", "episodeSlug.ts")).href);
  const slugs = buildEpisodeSlugs(episodes.map((e) => ({ title: e.title, spotifyId: e.spotify_id })));

  const outDir = join(ROOT, "public", "og", "episodes");
  mkdirSync(outDir, { recursive: true });
  const manifest = {};
  for (const ep of episodes) {
    const slug = slugs.get(ep.spotify_id);
    const png = await renderCard(ep, variantOf(ep), guestOf(ep));
    writeFileSync(join(outDir, `${slug}.png`), png);
    manifest[slug] = createHash("sha1").update(png).digest("hex").slice(0, 8);
  }
  for (const f of readdirSync(outDir)) {
    if (f.endsWith(".png") && !(f.slice(0, -4) in manifest)) rmSync(join(outDir, f));
  }
  const body = Object.keys(manifest)
    .sort()
    .map((k) => `  "${k}": "${manifest[k]}",`)
    .join("\n");
  writeFileSync(
    join(ROOT, "src", "data", "og-episodes.generated.ts"),
    `// Automatisch gemaakt door scripts/generate-episode-og.mjs. Niet met de hand aanpassen.\n` +
      `/** aflevering-slug -> versie van de deelafbeelding in public/og/episodes/ */\n` +
      `export const EPISODE_OG: Record<string, string> = {\n${body}\n};\n`,
  );
  console.log(`${Object.keys(manifest).length} deelkaarten gemaakt in public/og/episodes/`);
}
