import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const BASE = "https://bashar-salman.github.io";
const read = (p) => readFileSync(join(root, p), "utf8");

const site = JSON.parse(read("content/site.json"));
const projectsData = JSON.parse(read("content/projects.json"));
const news = JSON.parse(read("data/news.json"));
const tpl = read("template/index.html");

const esc = (v) => String(v ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const pick = (v, lang) => v?.[lang] ?? v?.en ?? "";
const SKIP = { en: "Skip to content", ar: "تخطَّ إلى المحتوى" };

const itemHtml = (it, duplicate) => `<span class="ticker-item"><span class="src">${esc(it.source)}</span><a href="${esc(it.url)}"${duplicate ? ' tabindex="-1"' : ""} target="_blank" rel="noopener noreferrer">${esc(it.title)}</a></span>`;
const itemsHtml = (duplicate) => (news.items ?? []).map((it) => itemHtml(it, duplicate)).join("");

const ticker = (label, s) => {
  const items = itemsHtml(false);
  if (!items) return "";
  return `<div class="ticker-bar" aria-label="${esc(label)}">
  <div class="ticker"><div class="ticker-track"><div class="ticker-half">${items}</div><div class="ticker-half" aria-hidden="true">${itemsHtml(true)}</div></div></div>
  <button class="ticker-btn" id="ticker-toggle" type="button" aria-pressed="false" aria-label="${esc(s("pause"))}" data-pause="${esc(s("pause"))}" data-play="${esc(s("play"))}">
    <svg class="pause-i" viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="6" width="3" height="12" rx="1.2" fill="currentColor" stroke="none"/><rect x="13" y="6" width="3" height="12" rx="1.2" fill="currentColor" stroke="none"/></svg>
    <svg class="play-i" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6.4v11.2L18 12z" fill="currentColor" stroke="none"/></svg>
  </button>
</div>`;
};

const card = (p, lang, s) => `<article class="card reveal">
        <div class="card-top"><h3><a href="${esc(p.url)}">${esc(pick(p.name, lang))}</a></h3>${p.status ? `<span class="badge">${esc(p.status)}</span>` : ""}</div>
        <p>${esc(pick(p.tagline, lang))}</p>
        <div class="tags">${(p.tags ?? []).map((t) => `<span>${esc(t)}</span>`).join("")}</div>
        <div class="actions"><a class="btn" href="${esc(p.url)}">${esc(s("live"))} ↗</a>${p.repo ? `<a class="btn ghost" href="${esc(p.repo)}" target="_blank" rel="noopener noreferrer">${esc(s("source"))}</a>` : ""}</div>
      </article>`;

const pages = [
  { lang: "en", dir: "ltr", other: "ar", out: "index.html", path: "/" },
  { lang: "ar", dir: "rtl", other: "en", out: "ar/index.html", path: "/ar/" },
];

const updatedAt = new Date(news.generated_at || Date.now()).toISOString().slice(0, 10);

rmSync(join(root, "dist"), { recursive: true, force: true });
mkdirSync(join(root, "dist"), { recursive: true });
cpSync(join(root, "assets"), join(root, "dist/assets"), { recursive: true });

const fingerprint = (file, ext) => {
  const bytes = readFileSync(join(root, "assets", file));
  const name = `${file.replace(`.${ext}`, "")}.${createHash("sha1").update(bytes).digest("hex").slice(0, 10)}.${ext}`;
  writeFileSync(join(root, "dist/assets", name), bytes);
  rmSync(join(root, "dist/assets", file));
  return `/assets/${name}`;
};
const cssHref = fingerprint("styles.css", "css");
const jsSrc = fingerprint("app.js", "js");

for (const page of pages) {
  const s = (k) => site.strings[page.lang]?.[k] ?? site.strings.en[k] ?? "";
  const other = pages.find((p) => p.lang === page.other);
  const map = {
    lang: page.lang,
    dir: page.dir,
    title: `${site.name} — ${pick(site.tagline, page.lang)}`,
    description: s("description"),
    canonical: BASE + page.path,
    base: BASE,
    lang_href: other.path,
    lang_other: other.lang,
    lang_text: s("langSwitch"),
    pause: s("pause"),
    play: s("play"),
    copyEmail: s("copyEmail"),
    copied: s("copied"),
    themeDark: s("themeDark"),
    themeLight: s("themeLight"),
    css: cssHref,
    js: jsSrc,
    skip: SKIP[page.lang],
    name: site.name,
    tagline: pick(site.tagline, page.lang),
    ticker: ticker(s("pulse"), s),
    projects: s("projects"),
    cards: projectsData.map((p) => card(p, page.lang, s)).join("\n      "),
    about: s("about"),
    hero: pick(site.hero, page.lang),
    principles: site.principles.map((p) => `<li class="reveal">${esc(pick(p, page.lang))}</li>`).join(""),
    github: site.github,
    email: site.email,
    bmc: site.donate.bmc,
    paypal: site.donate.paypal,
    support: s("support"),
    support_note: s("supportNote"),
    year: new Date().getFullYear(),
    footer: s("footer"),
    updated: s("updated"),
    updated_at: updatedAt,
  };
  const html = tpl.replace(/\{\{(\w+)\}\}/g, (m, k) => (k in map ? map[k] : m));
  const out = join(root, "dist", page.out);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, html);
  console.log(`built ${page.out}`);
}

writeFileSync(
  join(root, "dist/sitemap.xml"),
  `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>${BASE}/</loc><lastmod>${updatedAt}</lastmod></url>
  <url><loc>${BASE}/ar/</loc><lastmod>${updatedAt}</lastmod></url>
</urlset>
`,
);

writeFileSync(join(root, "dist/robots.txt"), `User-agent: *\nAllow: /\nSitemap: ${BASE}/sitemap.xml\n`);
console.log(`ticker items: ${(news.items ?? []).length}`);
