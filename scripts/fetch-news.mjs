import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const OUT = join(root, "data/news.json");
const TOKEN = process.env.GITHUB_TOKEN ?? "";
const UA = "bashar-salman.github.io news bot";
const MAX_ITEMS = 12;
const PER_SOURCE = 3;
const MAX_PER_SOURCE = 3;

const REPOS = [
  ["ggml-org/llama.cpp", "llama.cpp"],
  ["ollama/ollama", "Ollama"],
  ["vllm-project/vllm", "vLLM"],
];

const FEEDS = [
  ["https://huggingface.co/blog/feed.xml", "Hugging Face"],
  ["https://github.blog/feed/", "GitHub"],
  ["https://planet.kde.org/rss20.xml", "KDE"],
];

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

async function ghReleases(repo, name) {
  const res = await get(`https://api.github.com/repos/${repo}/releases?per_page=1`, {
    accept: "application/vnd.github+json",
    ...(TOKEN ? { authorization: `Bearer ${TOKEN}` } : {}),
  });
  const releases = await res.json();
  return releases.map((r) => ({
    title: `${name} ${r.tag_name || r.name || ""}`.trim(),
    url: r.html_url,
    source: name,
    kind: "release",
    published_at: r.published_at,
  }));
}

async function rss(url, name) {
  const xml = await (await get(url)).text();
  const chunks = xml.split(/<item[\s>]|<entry[\s>]/i).slice(1, PER_SOURCE + 1);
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
      kind: "post",
      published_at: Number.isNaN(published.getTime()) ? new Date().toISOString() : published.toISOString(),
    });
  }
  return out;
}

async function hackerNews() {
  const res = await get("https://hn.algolia.com/api/v1/search_by_date?tags=story&query=open%20source&hitsPerPage=6");
  const { hits = [] } = await res.json();
  return hits
    .filter((h) => h.title && /open[- ]?source/i.test(h.title))
    .map((h) => ({
      title: h.title,
      url: h.url || `https://news.ycombinator.com/item?id=${h.objectID}`,
      source: "Hacker News",
      kind: "story",
      published_at: h.created_at,
    }));
}

const tasks = [
  ...REPOS.map(([repo, name]) => ({ id: name, run: () => ghReleases(repo, name) })),
  ...FEEDS.map(([url, name]) => ({ id: name, run: () => rss(url, name) })),
  { id: "Hacker News", run: hackerNews },
];

const items = [];
const sources = [];

for (const task of tasks) {
  try {
    const got = await task.run();
    items.push(...got);
    sources.push({ id: task.id, ok: true, count: got.length });
  } catch (error) {
    sources.push({ id: task.id, ok: false, error: String(error.message ?? error).slice(0, 120) });
  }
}

const seen = new Set();
const perSource = new Map();
const picked = [];
for (const item of items) {
  if (!item.url || !item.title || seen.has(item.url)) continue;
  const used = perSource.get(item.source) ?? 0;
  if (used >= MAX_PER_SOURCE) continue;
  perSource.set(item.source, used + 1);
  seen.add(item.url);
  picked.push(item);
}
picked.sort((a, b) => new Date(b.published_at) - new Date(a.published_at));

const clean = picked.slice(0, MAX_ITEMS).map((item) => ({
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
