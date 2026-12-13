import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const OUT = join(root, "data/news.json");
const TOKEN = process.env.GITHUB_TOKEN ?? "";
const UA = "bashar-salman.github.io news bot";
const MAX_EN = 18;
const MAX_AR = 12;
const MAX_PER_SOURCE = 2;
const MAX_PER_SOURCE_AR = 3;
const PER_FEED = 4;

/* Every source below is free to read, no account and no API key. */
const REPOS = [
  ["ggml-org/llama.cpp", "llama.cpp", "tools"],
  ["ollama/ollama", "Ollama", "tools"],
  ["vllm-project/vllm", "vLLM", "tools"],
];

const FEEDS = [
  // distributions
  ["https://fedoramagazine.org/feed/", "Fedora", "distro", "en"],
  ["https://ubuntu.com/blog/feed", "Ubuntu", "distro", "en"],
  ["https://blog.linuxmint.com/?feed=rss2", "Linux Mint", "distro", "en"],
  ["https://archlinux.org/feeds/news/", "Arch", "distro", "en"],
  ["https://distrowatch.com/news/dw.xml", "DistroWatch", "distro", "en"],
  // desktops and tools
  ["https://planet.kde.org/rss20.xml", "KDE", "desktop", "en"],
  ["https://planet.gnome.org/atom.xml", "GNOME", "desktop", "en"],
  ["https://www.phoronix.com/rss.php", "Phoronix", "tools", "en"],
  ["https://lwn.net/headlines/rss", "LWN", "tools", "en"],
  ["https://9to5linux.com/feed", "9to5Linux", "tools", "en"],
  ["https://itsfoss.com/feed/", "It's FOSS", "tools", "en"],
  ["https://github.blog/feed/", "GitHub", "tools", "en"],
  // artificial intelligence
  ["https://huggingface.co/blog/feed.xml", "Hugging Face", "ai", "en"],
  ["https://blog.google/technology/ai/rss/", "Google AI", "ai", "en"],
  ["https://simonwillison.net/atom/everything/", "Simon Willison", "ai", "en"],
  // cybersecurity
  ["https://krebsonsecurity.com/feed/", "Krebs", "security", "en"],
  ["https://www.bleepingcomputer.com/feed/", "BleepingComputer", "security", "en"],
  ["https://feeds.feedburner.com/TheHackersNews", "The Hacker News", "security", "en"],
  ["https://www.cisa.gov/cybersecurity-advisories/all.xml", "CISA", "security", "en"],
  // arabic tech
  ["https://arabhardware.net/feed", "عرب هاردوير", "tools", "ar"],
  ["https://www.tech-wd.com/wd/feed/", "عالم التقنية", "community", "ar"],
  ["https://aitnews.com/feed/", "البوابة التقنية", "tools", "ar"],
  ["https://www.arageek.com/feed", "أراجيك", "community", "ar"],
];

const CATEGORIES = ["distro", "tools", "ai", "security", "desktop", "community"];

const get = async (url, headers = {}) => {
  const res = await fetch(url, {
    headers: { "user-agent": UA, accept: "application/json, application/xml, text/xml;q=0.9, */*;q=0.8", ...headers },
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res;
};

const decode = (s) => s
  .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
  .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
  .replace(/&quot;/g, '"')
  .replace(/&apos;|&#39;/g, "'")
  .replace(/&lt;/g, "<")
  .replace(/&gt;/g, ">")
  .replace(/&nbsp;/g, " ")
  .replace(/&amp;/g, "&");

const tagText = (xml, name) => {
  const m = xml.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`, "i"));
  if (!m) return "";
  return decode(m[1].replace(/<!\[CDATA\[|\]\]>/g, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim());
};

async function ghReleases(repo, name, cat) {
  const res = await get(`https://api.github.com/repos/${repo}/releases?per_page=1`, {
    accept: "application/vnd.github+json",
    ...(TOKEN ? { authorization: `Bearer ${TOKEN}` } : {}),
  });
  const releases = await res.json();
  return releases.map((r) => ({
    title: `${name} ${r.tag_name || r.name || ""}`.trim(),
    url: r.html_url,
    source: name,
    cat,
    lang: "en",
    kind: "release",
    published_at: r.published_at,
  }));
}

async function rss(url, name, cat, lang) {
  const xml = await (await get(url)).text();
  const chunks = xml.split(/<item[\s>]|<entry[\s>]/i).slice(1, PER_FEED + 1);
  const out = [];
  for (const chunk of chunks) {
    const title = tagText(chunk, "title");
    if (!title) continue;
    const link = tagText(chunk, "link") || (chunk.match(/<link[^>]+href=["']([^"']+)["']/i) ?? [])[1] || "";
    const date = tagText(chunk, "pubDate") || tagText(chunk, "updated") || tagText(chunk, "published");
    const published = new Date(date);
    out.push({
      title,
      url: link,
      source: name,
      cat,
      lang,
      kind: "post",
      published_at: Number.isNaN(published.getTime()) ? new Date().toISOString() : published.toISOString(),
    });
  }
  return out;
}

async function hackerNews(cat) {
  const res = await get("https://hn.algolia.com/api/v1/search_by_date?tags=story&query=open%20source&hitsPerPage=8");
  const { hits = [] } = await res.json();
  return hits
    .filter((h) => h.title && /open[- ]?source/i.test(h.title))
    .map((h) => ({
      title: h.title,
      url: h.url || `https://news.ycombinator.com/item?id=${h.objectID}`,
      source: "Hacker News",
      cat,
      lang: "en",
      kind: "story",
      published_at: h.created_at,
    }));
}

const tasks = [
  ...REPOS.map(([repo, name, cat]) => ({ id: name, run: () => ghReleases(repo, name, cat) })),
  ...FEEDS.map(([url, name, cat, lang]) => ({ id: name, run: () => rss(url, name, cat, lang) })),
  { id: "Hacker News", run: () => hackerNews("community") },
];

const settled = await Promise.allSettled(tasks.map((task) => task.run()));

const items = [];
const sources = settled.map((result, index) => {
  const id = tasks[index].id;
  if (result.status === "fulfilled") {
    items.push(...result.value);
    return { id, ok: true, count: result.value.length };
  }
  return { id, ok: false, error: String(result.reason?.message ?? result.reason).slice(0, 120) };
});

/* Round robin across topics so no subject floods the ticker.
   English and Arabic are selected separately so each page gets a full ticker. */
const select = (pool, limit) => {
  const seen = new Set();
  const perSource = new Map();
  const buckets = new Map(CATEGORIES.map((cat) => [cat, []]));

  for (const item of pool) {
    if (!item.url || !item.title || seen.has(item.url)) continue;
    const used = perSource.get(item.source) ?? 0;
    const cap = item.lang === "ar" ? MAX_PER_SOURCE_AR : MAX_PER_SOURCE;
    if (used >= cap) continue;
    perSource.set(item.source, used + 1);
    seen.add(item.url);
    (buckets.get(item.cat) ?? buckets.get("community")).push(item);
  }
  for (const bucket of buckets.values()) {
    bucket.sort((a, b) => new Date(b.published_at) - new Date(a.published_at));
  }

  const queues = CATEGORIES.map((cat) => buckets.get(cat));
  const picked = [];
  for (let round = 0; picked.length < limit; round += 1) {
    let added = 0;
    for (const queue of queues) {
      if (picked.length >= limit) break;
      const next = queue[round];
      if (!next) continue;
      picked.push(next);
      added += 1;
    }
    if (!added) break;
  }
  return picked;
};

const picked = [
  ...select(items.filter((item) => item.lang !== "ar"), MAX_EN),
  ...select(items.filter((item) => item.lang === "ar"), MAX_AR),
];

const clean = picked.map((item) => ({
  ...item,
  title: item.title.length > 110 ? `${item.title.slice(0, 107).trimEnd()}…` : item.title,
}));

let previous = "";
try {
  previous = readFileSync(OUT, "utf8");
} catch {
  /* first run */
}

const previousItems = previous ? JSON.stringify(JSON.parse(previous).items ?? []) : "";
if (previousItems !== JSON.stringify(clean)) {
  writeFileSync(OUT, `${JSON.stringify({ generated_at: new Date().toISOString(), items: clean, sources }, null, 2)}\n`);
  console.log(`news updated: ${clean.length} items from ${sources.filter((s) => s.ok).length}/${sources.length} sources`);
} else {
  console.log("news unchanged");
}

for (const source of sources.filter((s) => !s.ok)) {
  console.warn(`source failed: ${source.id} — ${source.error}`);
}
