/**
 * Builds src/data/food-images.json: one freely licensed photo per dish, from the lead image of
 * the dish's Wikipedia article (Wikimedia Commons), with artist and licence for the credits page.
 *
 *   npx tsx scripts/fetch-food-images.ts
 *
 * Run once; the JSON is committed, so the app never calls Wikipedia at runtime (images are
 * served from upload.wikimedia.org thumbnails).
 */
import fs from "node:fs";
import path from "node:path";

/** Dataset dish name (without size/variant suffix) → Wikipedia article(s) to try, in order. */
const ARTICLES: Record<string, string[]> = {
  "Aloo Paratha": ["Aloo paratha", "Paratha"],
  "Bhel Puri": ["Bhelpuri"],
  "Butter Chicken": ["Butter chicken"],
  "Chettinad Chicken": ["Chicken Chettinad", "Chettinad cuisine"],
  "Chicken Kathi Roll": ["Kati roll"],
  "Chilli Paneer": ["Chilli paneer", "Chilli chicken"],
  "Chocolate Brownie": ["Chocolate brownie"],
  "Chole Bhature": ["Chole bhature"],
  "Crab Masala": ["Crab curry", "Chilli crab"],
  Dabeli: ["Dabeli"],
  "Dal Makhani": ["Dal makhani"],
  "Egg Biryani": ["Egg biryani", "Biryani"],
  "Egg Fried Rice": ["Egg fried rice", "Fried rice"],
  "Fish Fry": ["Fish fry", "Fried fish"],
  "Fruit Custard": ["Fruit salad", "Custard"],
  "Grilled Chicken Bowl": ["Grilled chicken", "Chicken as food"],
  "Gulab Jamun": ["Gulab jamun"],
  "Hyderabadi Chicken Biryani": ["Hyderabadi biryani"],
  "Idli Sambar": ["Idli"],
  "Jeera Rice": ["Jeera rice"],
  "Kadai Paneer": ["Kadai paneer", "Paneer"],
  "Kung Pao Chicken": ["Kung Pao chicken"],
  "Lemon Rice": ["Lemon rice"],
  "Masala Dosa": ["Masala dosa"],
  "Medu Vada": ["Medu vada"],
  "Millet Khichdi": ["Khichdi"],
  "Mutton Biryani": ["Biryani"],
  "Mysore Masala Dosa": ["Dosa (food)", "Dosa"],
  "Paneer Biryani": ["Paneer biryani", "Pulao", "Biryani"],
  "Paneer Butter Masala": ["Paneer makhani", "Shahi paneer"],
  "Paneer Tikka Salad": ["Paneer tikka"],
  "Pani Puri": ["Panipuri"],
  "Pav Bhaji": ["Pav bhaji"],
  "Peanut Chikki": ["Chikki"],
  "Prawn Curry": ["Prawn curry", "Shrimp curry", "Curry"],
  "Quinoa Salad": ["Quinoa salad", "Quinoa"],
  Rasmalai: ["Ras malai"],
  "Rava Upma": ["Upma"],
  "Rogan Josh": ["Rogan josh"],
  "Schezwan Fried Rice": ["Fried rice"],
  "Sprouts Chaat": ["Chaat"],
  "Vada Pav": ["Vada pav"],
  "Veg Dum Biryani": ["Biryani"],
  "Veg Hakka Noodles": ["Hakka noodles", "Chow mein"],
  "Veg Manchurian": ["Gobi manchurian", "Manchurian (dish)"],
  "Veg Thali (Coastal)": ["Thali"],
};

/**
 * Where an article's lead image isn't the dish (a logo, raw ingredients, live chickens…),
 * use a specific Commons file instead. Chosen by hand after reviewing the photos.
 */
const FILES: Record<string, string> = {
  "Chilli Paneer": "Chilly Paneer 01.jpg",
  "Veg Hakka Noodles": "Hakka Noodles tossed with Veggies.jpg",
  "Veg Manchurian": "Veg manchurian Balls.jpg",
  "Egg Fried Rice": "Egg Fried Rice.jpg",
  "Schezwan Fried Rice": "Schezwan fried rice.jpg",
  "Fruit Custard": "Fruit Custard 2.jpg",
  "Fish Fry": "Anjal Fish Tawa Fry 3.jpg",
  "Quinoa Salad": "Healthy quinoa salad with dried fruit.jpg",
  "Grilled Chicken Bowl": "Liat Portal for Foodie Disorder - Roasted chicken with cauliflower broccoli potatoes rice and salad.jpg",
};

const UA = "TwiggyGenieHackathon/1.0 (food image credits builder)";
const api = (params: Record<string, string>) =>
  `https://en.wikipedia.org/w/api.php?${new URLSearchParams({ format: "json", formatversion: "2", origin: "*", ...params })}`;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Polite: one request at a time, ~1/s, backing off on 429. */
async function getJson<T>(url: string): Promise<T> {
  for (let attempt = 0; attempt < 5; attempt++) {
    await sleep(900 + attempt * 3000);
    const r = await fetch(url, { headers: { "user-agent": UA, "api-user-agent": UA } });
    if (r.status === 429 || r.status >= 500) continue;
    if (!r.ok) throw new Error(`${r.status} ${url}`);
    return (await r.json()) as T;
  }
  throw new Error(`gave up after retries: ${url}`);
}

const strip = (html = "") => html.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();

interface Found {
  article: string;
  file: string;
  src: string;
  page: string;
  artist: string;
  license: string;
  licenseUrl: string;
}

async function lookup(article: string): Promise<Found | null> {
  type Q = { query: { pages: { title: string; missing?: boolean; pageimage?: string }[] } };
  const q = await getJson<Q>(api({ action: "query", titles: article, prop: "pageimages", piprop: "name", redirects: "1" }));
  const page = q.query.pages[0];
  if (!page || page.missing || !page.pageimage) return null;
  return fileInfo(page.pageimage, page.title);
}

async function fileInfo(file: string, article: string): Promise<Found | null> {
  type I = {
    query: {
      pages: {
        imageinfo?: { thumburl: string; descriptionurl: string; mime: string; extmetadata?: Record<string, { value: string }> }[];
      }[];
    };
  };
  const info = await getJson<I>(
    api({ action: "query", titles: `File:${file}`, prop: "imageinfo", iiprop: "url|extmetadata|mime", iiurlwidth: "800" }),
  );
  const ii = info.query.pages[0]?.imageinfo?.[0];
  if (!ii || !/jpeg|png|webp/.test(ii.mime)) return null;
  const m = ii.extmetadata ?? {};
  const license = strip(m.LicenseShortName?.value);
  if (!license) return null;
  return {
    article,
    file: file.replace(/ /g, "_"),
    src: ii.thumburl,
    page: ii.descriptionurl,
    artist: strip(m.Artist?.value) || "Unknown",
    license,
    licenseUrl: m.LicenseUrl?.value ?? "",
  };
}

async function main() {
  const file = path.join(process.cwd(), "src", "data", "food-images.json");
  // Re-runs only fill in dishes that are still missing.
  const out: Record<string, Found> = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : {};
  for (const [dish, articles] of Object.entries(ARTICLES)) {
    if (out[dish] && (!FILES[dish] || out[dish].file === FILES[dish].replace(/ /g, "_"))) continue;
    let found: Found | null = null;
    if (FILES[dish]) found = await fileInfo(FILES[dish], dish).catch((e: Error) => (console.log(`   ! ${FILES[dish]}: ${e.message.slice(0, 120)}`), null));
    for (const a of found ? [] : articles) {
      found = await lookup(a).catch((e: Error) => (console.log(`   ! ${a}: ${e.message.slice(0, 120)}`), null));
      if (found) break;
    }
    if (found) out[dish] = found;
    console.log(`${found ? "✓" : "✗"} ${dish.padEnd(28)} ${found ? `${found.article} · ${found.license}` : "no image"}`);
  }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(out, null, 2) + "\n");
  console.log(`\n${Object.keys(out).length}/${Object.keys(ARTICLES).length} dishes have a photo → ${path.relative(process.cwd(), file)}`);
}

main();
