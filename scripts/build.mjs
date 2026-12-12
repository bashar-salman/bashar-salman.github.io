import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { renderMarkdown } from "./markdown.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const BASE = "https://bashar-salman.github.io";
const LANGS = ["en", "ar"];
const HOME = { en: "/", ar: "/ar/" };
const NOTES_INDEX = { en: "/notes/", ar: "/ar/notes/" };
const SKIP = { en: "Skip to content", ar: "تخطَّ إلى المحتوى" };

const read = (path) => readFileSync(join(root, path), "utf8");
const esc = (value) => String(value ?? "").replace(/[&<>"]/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[char]));
const escXml = (value) => esc(value).replace(/'/g, "&apos;");

const site = JSON.parse(read("content/site.json"));
const projectsData = JSON.parse(read("content/projects.json"));
const news = JSON.parse(read("data/news.json"));
const tpl = read("template/index.html");

const strings = (lang) => {
  const table = site.strings[lang] ?? {};
  return (key) => table[key] ?? site.strings.en[key] ?? "";
};
const pick = (value, lang) => value?.[lang] ?? value?.en ?? "";
const first = (list, lang) => (Array.isArray(list) ? list : list?.[lang] ?? list?.en ?? []);

const pages = readdirSync(join(root, "content/pages"))
  .filter((file) => file.endsWith(".json"))
  .map((file) => JSON.parse(read(`content/pages/${file}`)))
  .map((page) => ({ ...page, path: page.path ?? { en: `/${page.id}/`, ar: `/ar/${page.id}/` } }))
  .sort((a, b) => (a.order ?? 100) - (b.order ?? 100));

const parseNote = (file) => {
  const raw = read(`content/notes/${file}`).replace(/\r\n/g, "\n");
  const match = file.match(/^(.+)\.(en|ar)\.md$/);
  if (!match) return null;

  const front = raw.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  const meta = {};
  if (front) {
    for (const line of front[1].split("\n")) {
      const split = line.indexOf(":");
      if (split > 0) meta[line.slice(0, split).trim()] = line.slice(split + 1).trim();
    }
  }

  const body = front ? front[2] : raw;
  return {
    slug: match[1],
    lang: match[2],
    title: meta.title ?? match[1],
    date: meta.date ?? "",
    summary: meta.summary ?? "",
    tags: (meta.tags ?? "").split(",").map((tag) => tag.trim()).filter(Boolean),
    html: renderMarkdown(body),
  };
};

const noteFiles = existsSync(join(root, "content/notes"))
  ? readdirSync(join(root, "content/notes")).filter((file) => file.endsWith(".md"))
  : [];

const notes = noteFiles
  .map(parseNote)
  .filter(Boolean)
  .sort((a, b) => String(b.date).localeCompare(String(a.date)));

const notesOf = (lang) => notes.filter((note) => note.lang === lang);
const noteUrl = (note) => (note.lang === "ar" ? `/ar/notes/${note.slug}/` : `/notes/${note.slug}/`);
const findNote = (slug, lang) => notes.find((note) => note.slug === slug && note.lang === lang);

const itemHtml = (item, duplicate) => `<span class="ticker-item"><span class="src">${esc(item.source)}</span><a href="${esc(item.url)}"${duplicate ? ' tabindex="-1"' : ""} target="_blank" rel="noopener noreferrer">${esc(item.title)}</a></span>`;
const itemsHtml = (duplicate) => (news.items ?? []).map((item) => itemHtml(item, duplicate)).join("");

const blocks = {
  ticker(page, lang, s) {
    const items = itemsHtml(false);
    if (!items) return "";
    return `<div class="ticker-bar" aria-label="${esc(s("pulse"))}">
  <div class="ticker"><div class="ticker-track"><div class="ticker-half">${items}</div><div class="ticker-half" aria-hidden="true">${itemsHtml(true)}</div></div></div>
  <button class="ticker-btn" id="ticker-toggle" type="button" aria-pressed="false" aria-label="${esc(s("pause"))}" data-pause="${esc(s("pause"))}" data-play="${esc(s("play"))}">
    <svg class="pause-i" viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="6" width="3" height="12" rx="1.2" fill="currentColor" stroke="none"/><rect x="13" y="6" width="3" height="12" rx="1.2" fill="currentColor" stroke="none"/></svg>
    <svg class="play-i" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6.4v11.2L18 12z" fill="currentColor" stroke="none"/></svg>
  </button>
</div>`;
  },

  projects(page, lang, s) {
    if (!projectsData.length) return "";
    const tags = [...new Set(projectsData.flatMap((project) => project.tags ?? []))];
    const withFilters = projectsData.length >= 2 && tags.length >= 2;
    const filters = withFilters
      ? `<div class="filters" role="group" aria-label="${esc(s("filterLabel"))}" data-filters data-status="${esc(s("statusTpl"))}">
      <button class="filter" type="button" aria-pressed="true" data-filter="*">${esc(s("all"))} <span>${projectsData.length}</span></button>
      ${tags.map((tag) => `<button class="filter" type="button" aria-pressed="false" data-filter="${esc(tag.toLowerCase())}">${esc(tag)} <span>${projectsData.filter((project) => (project.tags ?? []).includes(tag)).length}</span></button>`).join("")}
    </div>
    <p class="sr-only" role="status" id="filter-status"></p>`
      : "";
    const cards = projectsData.map((project) => `<article class="card reveal" data-tags="${esc((project.tags ?? []).map((tag) => tag.toLowerCase()).join(" "))}">
        <div class="card-top"><h3><a href="${esc(project.url)}">${esc(pick(project.name, lang))}</a></h3>${project.status ? `<span class="badge">${esc(project.status)}</span>` : ""}</div>
        <p>${esc(pick(project.tagline, lang))}</p>
        <div class="tags">${(project.tags ?? []).map((tag) => `<span>${esc(tag)}</span>`).join("")}</div>
        <div class="actions"><a class="btn" href="${esc(project.url)}">${esc(s("live"))} ↗</a>${project.repo ? `<a class="btn ghost" href="${esc(project.repo)}" target="_blank" rel="noopener noreferrer">${esc(s("source"))}</a>` : ""}</div>
      </article>`).join("\n      ");
    return `<section class="wrap" aria-labelledby="h-projects">
    <h2 id="h-projects">${esc(s("projects"))}</h2>
    ${filters}
    <div class="grid">${cards}</div>
  </section>`;
  },

  principles(page, lang, s) {
    if (!site.principles.length) return "";
    return `<section class="wrap" aria-labelledby="h-principles">
    <h2 id="h-principles">${esc(s("about"))}</h2>
    <ul class="principles">${site.principles.map((item) => `<li class="reveal">${esc(pick(item, lang))}</li>`).join("")}</ul>
  </section>`;
  },

  prose(page, lang, s) {
    if (!page.prose) return "";
    const body = first(page.prose.body, lang);
    const back = page.back ? `\n    <div class="actions"><a class="btn" href="${HOME[lang]}">${esc(s("home"))} ↗</a></div>` : "";
    return `<section class="wrap prose" aria-labelledby="h-page">
    <h2 id="h-page">${esc(pick(page.prose.heading, lang))}</h2>
    ${body.map((line) => `<p>${esc(line)}</p>`).join("\n    ")}${back}
  </section>`;
  },

  notes(page, lang, s) {
    const list = notesOf(lang);
    if (!list.length) {
      return `<section class="wrap prose">
    <p>${esc(s("notesEmpty"))}</p>
  </section>`;
    }
    return `<section class="wrap" aria-label="${esc(s("notes"))}">
    <ul class="note-list">
      ${list.map((note) => `<li class="reveal">
        <time datetime="${esc(note.date)}">${esc(note.date)}</time>
        <h2><a href="${noteUrl(note)}">${esc(note.title)}</a></h2>
        ${note.summary ? `<p>${esc(note.summary)}</p>` : ""}
      </li>`).join("\n      ")}
    </ul>
  </section>`;
  },

  article(page, lang, s) {
    return `<article class="wrap note">
    <div class="note-meta">
      ${page.date ? `<time datetime="${esc(page.date)}">${esc(page.date)}</time>` : ""}
      ${page.tags.length ? `<div class="tags">${page.tags.map((tag) => `<span>${esc(tag)}</span>`).join("")}</div>` : ""}
    </div>
    <div class="note-body">${page.article}</div>
    <div class="actions"><a class="btn ghost" href="${NOTES_INDEX[lang]}">${esc(s("backToNotes"))} ↗</a></div>
  </article>`;
  },

  support(page, lang, s) {
    return `<section class="wrap support reveal" aria-labelledby="h-support">
    <h2 id="h-support">${esc(s("support"))}</h2>
    <div class="actions">
      <a class="btn" href="${esc(site.donate.bmc)}" target="_blank" rel="noopener noreferrer">☕ Buy me a coffee</a>
      <a class="btn ghost" href="${esc(site.donate.paypal)}" target="_blank" rel="noopener noreferrer">PayPal</a>
    </div>
    <p class="note">${esc(s("supportNote"))}</p>
  </section>`;
  },
};

const navFor = (lang, currentId) => {
  const entries = pages.filter((page) => {
    if (!page.nav || !page.path?.[lang]) return false;
    if (page.requires === "notes") return notesOf(lang).length > 0;
    return true;
  });
  if (entries.length < 2) return "";
  const links = entries.map((page) => {
    const current = page.id === currentId ? ' aria-current="page"' : "";
    return `<a href="${esc(page.path[lang])}"${current}>${esc(pick(page.nav, lang))}</a>`;
  });
  return `<nav class="nav" aria-label="${lang === "ar" ? "أقسام الموقع" : "Sections"}">${links.join("")}</nav>`;
};

const render = ({ page, lang, path, alternate, feed, noindex = false }) => {
  const s = strings(lang);
  const heroHtml = page.hero
    ? `<div class="wrap hero-block reveal">
    <p class="hero">${esc(pick(site.hero, lang))}</p>
    <div class="actions">
      <a class="btn" href="${esc(site.github)}">GitHub ↗</a>
      <a class="btn ghost" href="mailto:${esc(site.email)}">${esc(site.email)}</a>
      <button class="btn ghost icon" id="copy-email" type="button" data-email="${esc(site.email)}" data-copied="${esc(s("copied"))}" aria-label="${esc(s("copyEmail"))}">
        <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="9" width="11.5" height="11.5" rx="2.5"/><path d="M15 5.5A2.5 2.5 0 0 0 12.5 3h-7A2.5 2.5 0 0 0 3 5.5v7A2.5 2.5 0 0 0 5.5 15"/></svg>
      </button>
    </div>
  </div>`
    : "";

  const map = {
    lang,
    dir: lang === "ar" ? "rtl" : "ltr",
    title: page.id === "home" ? `${site.name} — ${pick(site.tagline, lang)}` : pick(page.title, lang),
    description: esc(pick(page.description, lang)),
    canonical: BASE + path,
    base: BASE,
    hreflang_en: BASE + (page.path?.en ?? HOME.en),
    hreflang_ar: BASE + (page.path?.ar ?? HOME.ar),
    robots: page.noindex || noindex ? '<meta name="robots" content="noindex">\n' : "",
    feed: feed ? `<link rel="alternate" type="application/rss+xml" title="${escXml(s("notes"))}" href="${feed}">\n` : "",
    lang_href: alternate,
    lang_other: lang === "en" ? "ar" : "en",
    lang_text: s("langSwitch"),
    skip: SKIP[lang],
    name: esc(site.name),
    home: HOME[lang],
    homeLabel: s("home"),
    h1: page.id === "home" ? esc(site.name) : esc(pick(page.heading ?? page.title, lang)),
    tagline: esc(pick(site.tagline, lang)),
    nav: navFor(lang, page.id),
    hero: heroHtml,
    main: (page.blocks ?? []).map((name) => blocks[name]?.(page, lang, s) ?? "").filter(Boolean).join("\n  "),
    themeDark: s("themeDark"),
    themeLight: s("themeLight"),
    year: new Date().getFullYear(),
    footer: s("footer"),
    updated: s("updated"),
    updated_at: new Date(news.generated_at || Date.now()).toISOString().slice(0, 10),
    css: cssHref,
    js: jsSrc,
  };

  return tpl.replace(/\{\{(\w+)\}\}/g, (match, key) => (key in map ? map[key] : match));
};

// ---------- build ----------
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

const sitemap = [];
const write = (path, html) => {
  const out = join(root, "dist", path.endsWith("/") ? `${path}index.html` : path);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, html);
  console.log(`built ${out.replace(join(root, "dist"), "")}`);
};

for (const page of pages) {
  for (const lang of LANGS) {
    const path = page.path?.[lang];
    if (!path) continue;
    const other = lang === "en" ? "ar" : "en";
    const isNotes = page.id === "notes";
    const empty = page.requires === "notes" && notesOf(lang).length === 0;
    write(path, render({
      page,
      lang,
      path,
      alternate: page.path?.[other] ?? HOME[other],
      feed: isNotes ? `/feeds/${lang === "ar" ? "ar/" : ""}notes.xml` : "",
      noindex: empty,
    }));
    if (!page.noindex && !empty) sitemap.push(path);
  }
}

for (const note of notes) {
  const path = noteUrl(note);
  const otherLang = note.lang === "en" ? "ar" : "en";
  const twin = findNote(note.slug, otherLang);
  const page = {
    id: `note-${note.slug}-${note.lang}`,
    title: { [note.lang]: `${note.title} — ${site.name}` },
    heading: { [note.lang]: note.title },
    description: { [note.lang]: note.summary || note.title },
    article: note.html,
    date: note.date,
    tags: note.tags,
    blocks: ["article"],
    hero: false,
  };
  write(path, render({
    page,
    lang: note.lang,
    path,
    alternate: twin ? noteUrl(twin) : NOTES_INDEX[otherLang],
    feed: `/feeds/${note.lang === "ar" ? "ar/" : ""}notes.xml`,
  }));
  sitemap.push(path);
}

// feeds
for (const lang of LANGS) {
  const s = strings(lang);
  const posts = notesOf(lang).map((note) => `    <item>
      <title>${escXml(note.title)}</title>
      <link>${BASE}${noteUrl(note)}</link>
      <guid isPermaLink="true">${BASE}${noteUrl(note)}</guid>
      <pubDate>${new Date(note.date || Date.now()).toUTCString()}</pubDate>
      <description>${escXml(note.summary)}</description>
    </item>`).join("\n");
  const feedPath = `feeds/${lang === "ar" ? "ar/" : ""}notes.xml`;
  const out = join(root, "dist", feedPath);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>${escXml(site.name)} — ${escXml(s("notes"))}</title>
    <link>${BASE}${NOTES_INDEX[lang]}</link>
    <description>${escXml(pick(pages.find((page) => page.id === "notes")?.description, lang))}</description>
    <language>${lang}</language>
    <lastBuildDate>${new Date(updatedAt).toUTCString()}</lastBuildDate>
${posts}
  </channel>
</rss>
`);
  console.log(`built /${feedPath} (${notesOf(lang).length} items)`);
}

writeFileSync(
  join(root, "dist/sitemap.xml"),
  `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${[...new Set(sitemap)].map((path) => `  <url><loc>${BASE}${path}</loc><lastmod>${updatedAt}</lastmod></url>`).join("\n")}
</urlset>
`,
);

writeFileSync(join(root, "dist/robots.txt"), `User-agent: *\nAllow: /\nSitemap: ${BASE}/sitemap.xml\n`);
console.log(`pages: ${sitemap.length} · notes: ${notes.length} · ticker items: ${(news.items ?? []).length}`);
