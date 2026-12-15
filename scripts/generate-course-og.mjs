/**
 * Maakt per beoordeelde baan een deelafbeelding (1200x630 PNG) voor WhatsApp, Instagram,
 * LinkedIn, Facebook e.d.: baannaam, PAMPAS-score en de hosts die de baan speelden.
 *
 * Gebruik (vanuit de projectmap, Node 22+):
 *   node scripts/generate-course-og.mjs
 *
 * Schrijft:
 *   public/og/courses/<slug>.png      de afbeeldingen
 *   src/data/og-courses.generated.ts  slug -> versie, zodat de pagina alleen naar bestaande
 *                                     afbeeldingen verwijst en caches bijwerkt na een nieuwe score
 *
 * Opmerkingen
 *  - Gebruikt alleen publieke gegevens (de publishable key uit .env, dezelfde als de website).
 *  - Gebruikt `sharp` (komt mee via de Cloudflare-plugin; bewust niet in package.json gezet om
 *    bun.lock niet te wijzigen) en de Windows-lettertypes Bahnschrift en Consolas. Draai het script
 *    daarom op Windows, anders ziet de kaart er anders uit.
 *  - Draai het opnieuw na nieuwe ratings, nieuwe banen of nieuwe community-stemmen.
 */
import { createHash } from "node:crypto";
import { mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import sharp from "sharp";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT_DIR = join(ROOT, "public", "og", "courses");
const MANIFEST = join(ROOT, "src", "data", "og-courses.generated.ts");

try {
  process.loadEnvFile(join(ROOT, ".env"));
} catch {
  /* variabelen kunnen ook uit de omgeving komen */
}
const SUPABASE_URL = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
const KEY = process.env.VITE_SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_PUBLISHABLE_KEY;
if (!SUPABASE_URL || !KEY) throw new Error("VITE_SUPABASE_URL / VITE_SUPABASE_PUBLISHABLE_KEY ontbreekt in .env");

const { buildSlugMap } = await import(pathToFileURL(join(ROOT, "src", "lib", "courseSlug.ts")).href);

const headers = { apikey: KEY, Authorization: `Bearer ${KEY}` };
async function api(path, init) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, { ...init, headers: { ...headers, ...init?.headers } });
  if (!res.ok) throw new Error(`${path}: ${res.status} ${await res.text()}`);
  return res.json();
}

const courses = await api("courses?select=id,name,country,region,holes,ratings(host_score,host)&order=name.asc&limit=1000");
const votes = await api("rpc/get_community_vote_totals", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: "{}",
});
const voteByCourse = new Map(votes.map((v) => [v.course_id, v]));

// Zelfde formule als weightedCommunityScore() in src/lib/communityVotes.ts
const HOST_WEIGHT = 10;
const COMMUNITY_WEIGHT = 1;
function scoreOf(course) {
  const hostScores = course.ratings.map((r) => Number(r.host_score));
  const v = voteByCourse.get(course.id);
  const den = hostScores.length * HOST_WEIGHT + (v?.vote_count ?? 0) * COMMUNITY_WEIGHT;
  if (den === 0) return null;
  const num = hostScores.reduce((a, b) => a + b, 0) * HOST_WEIGHT + (v?.score_total ?? 0) * COMMUNITY_WEIGHT;
  return Math.round((num / den) * 10) / 10;
}
const fmt = (n) => (Number.isInteger(n) ? n.toFixed(0) : n.toFixed(1));
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const HOST_COLORS = { Lars: "#4a9edb", Levi: "#2dbf7e", Niels: "#ec7b5c" };
const HOST_ORDER = ["Lars", "Levi", "Niels"];

/** Breekt de naam af op woordgrenzen; verkleint het lettertype tot alles in max. 3 regels past. */
function layoutName(name, maxWidth) {
  const CHAR = 0.5; // gemiddelde tekenbreedte van Bahnschrift Bold, in em (iets ruim geschat)
  for (let size = 92; size >= 46; size -= 2) {
    const perLine = Math.floor(maxWidth / (size * CHAR));
    const lines = [];
    let line = "";
    for (const word of name.trim().split(/\s+/)) {
      if (!line) line = word;
      else if ((line + " " + word).length <= perLine) line += " " + word;
      else {
        lines.push(line);
        line = word;
      }
    }
    if (line) lines.push(line);
    if (lines.length <= 3 && lines.every((l) => l.length <= perLine)) return { size, lines };
  }
  return { size: 46, lines: [name] };
}

function cardSvg(course, score) {
  const W = 1200;
  const H = 630;
  const { size, lines } = layoutName(course.name, 640);
  const lineH = Math.round(size * 1.06);
  const location = [course.region, course.country].filter(Boolean).join(" · ");
  const hosts = HOST_ORDER.filter((h) => course.ratings.some((r) => r.host === h));

  // Naam: laatste regel in lime, zoals in de hero van de baanpagina.
  const blockH = lines.length * lineH;
  const top = 330 - blockH / 2 - 10;
  const nameSvg = lines
    .map((l, i) => {
      const y = Math.round(top + size * 0.86 + i * lineH);
      const fill = i === lines.length - 1 && lines.length > 1 ? "#b6f04a" : "#f2efe6";
      return `<text x="72" y="${y}" font-family="Bahnschrift, Arial" font-weight="700" font-size="${size}" fill="${fill}">${esc(l)}</text>`;
    })
    .join("");
  const infoY = Math.round(top + blockH + 52);

  // Score-ring rechts
  const cx = 940;
  const cy = 282;
  const r = 152;
  const circ = 2 * Math.PI * r;
  const arc = (Math.max(0, Math.min(100, score)) / 100) * circ;
  const scoreSize = fmt(score).length > 2 ? 118 : 150;

  const hostSvg = hosts
    .map((h, i) => {
      const x = cx - ((hosts.length - 1) * 96) / 2 + i * 96;
      return `<circle cx="${x - 22}" cy="540" r="7" fill="${HOST_COLORS[h]}"/><text x="${x - 10}" y="547" font-family="Consolas, monospace" font-size="21" fill="#d8ded3">${h}</text>`;
    })
    .join("");

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <defs>
    <radialGradient id="g1" cx="0%" cy="100%" r="70%"><stop offset="0%" stop-color="#b6f04a" stop-opacity="0.30"/><stop offset="100%" stop-color="#b6f04a" stop-opacity="0"/></radialGradient>
    <radialGradient id="g2" cx="100%" cy="0%" r="60%"><stop offset="0%" stop-color="#4a9edb" stop-opacity="0.26"/><stop offset="100%" stop-color="#4a9edb" stop-opacity="0"/></radialGradient>
  </defs>
  <rect width="${W}" height="${H}" fill="#0c1a12"/>
  <rect width="${W}" height="${H}" fill="url(#g1)"/>
  <rect width="${W}" height="${H}" fill="url(#g2)"/>
  <rect x="0" y="0" width="${W}" height="8" fill="#b6f04a"/>

  <text x="72" y="92" font-family="Consolas, monospace" font-size="24" letter-spacing="4" fill="#b6f04a">PAMPAS · GOLF REVIEW</text>
  ${nameSvg}
  <text x="72" y="${infoY}" font-family="Consolas, monospace" font-size="28" fill="#b9c4bc">${esc(location)}${location ? "  ·  " : ""}${course.holes} holes</text>

  <circle cx="${cx}" cy="${cy}" r="${r}" fill="rgba(18,38,26,0.85)" stroke="rgba(242,239,230,0.15)" stroke-width="16"/>
  <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="#b6f04a" stroke-width="16" stroke-linecap="round" stroke-dasharray="${arc.toFixed(1)} ${circ.toFixed(1)}" transform="rotate(-90 ${cx} ${cy})"/>
  <text x="${cx}" y="${cy + scoreSize * 0.2}" text-anchor="middle" font-family="Bahnschrift, Arial" font-weight="700" font-size="${scoreSize}" fill="#f2efe6">${fmt(score)}</text>
  <text x="${cx}" y="${cy + scoreSize * 0.2 + 46}" text-anchor="middle" font-family="Consolas, monospace" font-size="22" letter-spacing="3" fill="#b6f04a">PAMPAS-SCORE</text>
  <text x="${cx}" y="506" text-anchor="middle" font-family="Consolas, monospace" font-size="19" letter-spacing="2" fill="#8fa297">BEOORDEELD DOOR</text>
  ${hostSvg}

  <line x1="72" y1="566" x2="700" y2="566" stroke="rgba(242,239,230,0.15)" stroke-width="2"/>
  <text x="72" y="600" font-family="Consolas, monospace" font-size="22" letter-spacing="2" fill="#8fa297">DE BELGISCHE GOLFPODCAST</text>
  <text x="1128" y="600" text-anchor="end" font-family="Bahnschrift, Arial" font-weight="700" font-size="30" fill="#f2efe6">indepampas.be</text>
</svg>`;
}

const slugs = buildSlugMap(courses);
mkdirSync(OUT_DIR, { recursive: true });
const manifest = {};
for (const course of courses) {
  const score = scoreOf(course);
  // Alleen banen die minstens één host beoordeelde; de rest houdt de standaardafbeelding.
  if (score === null || course.ratings.length === 0) continue;
  const slug = slugs.get(course.id);
  const png = await sharp(Buffer.from(cardSvg(course, score))).png({ palette: true, compressionLevel: 9 }).toBuffer();
  writeFileSync(join(OUT_DIR, `${slug}.png`), png);
  manifest[slug] = createHash("sha1").update(png).digest("hex").slice(0, 8);
}

// Afbeeldingen van banen die niet meer (beoordeeld) bestaan opruimen
for (const f of readdirSync(OUT_DIR)) {
  if (f.endsWith(".png") && !(f.slice(0, -4) in manifest)) rmSync(join(OUT_DIR, f));
}

const body = Object.keys(manifest)
  .sort()
  .map((s) => `  "${s}": "${manifest[s]}",`)
  .join("\n");
writeFileSync(
  MANIFEST,
  `// Automatisch gemaakt door scripts/generate-course-og.mjs. Niet met de hand aanpassen.\n` +
    `/** baan-slug -> versie van de deelafbeelding in public/og/courses/ */\n` +
    `export const COURSE_OG: Record<string, string> = {\n${body}\n};\n`,
);
console.log(`${Object.keys(manifest).length} deelafbeeldingen gemaakt in public/og/courses/`);
