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
const gallery = existsSync(join(root, "content/gallery.json")) ? JSON.parse(read("content/gallery.json")) : { items: [] };
const booksData = existsSync(join(root, "content/books.json")) ? JSON.parse(read("content/books.json")) : { items: [] };
const resourcesData = existsSync(join(root, "content/resources.json")) ? JSON.parse(read("content/resources.json")) : { groups: [] };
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

/* Each page gets the headlines in its own language, with a safe fallback. */
const newsFor = (lang) => {
  const all = news.items ?? [];
  const own = all.filter((item) => (item.lang ?? "en") === lang);
  return own.length >= 6 ? own : all;
};
const itemsHtml = (lang, duplicate) => newsFor(lang).map((item) => itemHtml(item, duplicate)).join("");

/* ---------- hero ---------- */
const terminalHtml = () => {
  const term = site.terminal;
  const lines = term.lines
    .map((line) => `<div class="tline"><span class="tkey">"${esc(line.key)}"</span><span class="tsep">:</span><span class="tval">${esc(line.value)}</span></div>`)
    .join("\n      ");
  return `<div class="term" dir="ltr">
      <div class="term-bar">
        <span class="lights" aria-hidden="true"><i></i><i></i><i></i></span>
        <span class="term-title">${esc(term.title)}</span>
      </div>
      <div class="term-body">
        <div class="tline"><span class="tprompt">${esc(term.prompt)}:~$</span><span class="tcmd">${esc(term.command)}</span></div>
        <div class="tjson">{</div>
        ${lines}
        <div class="tjson">}</div>
        <div class="tline tstatus"><span class="tval">${esc(term.status)}</span><span class="pulse-dot" aria-hidden="true"></span></div>
        <div class="thint">${esc(term.hint)}</div>
        <div class="tline"><span class="tprompt">${esc(term.prompt)}</span><span class="cursor" aria-hidden="true"></span></div>
      </div>
    </div>`;
};

const stripHtml = (lang) => {
  const phrase = pick(site.marquee, lang);
  if (!phrase) return "";
  return `<div class="strip"><p class="strip-line">${esc(phrase)}</p></div>`;
};

const tickerHtml = (lang, s) => {
  const list = newsFor(lang);
  const items = itemsHtml(lang, false);
  if (!items) return "";
  const seconds = Math.max(140, list.length * 8);
  return `<div class="ticker-bar" aria-label="${esc(s("pulse"))}">
  <div class="ticker"><div class="ticker-track" style="animation-duration:${seconds}s"><div class="ticker-half">${items}</div><div class="ticker-half" aria-hidden="true">${itemsHtml(lang, true)}</div></div></div>
  <button class="ticker-btn" id="ticker-toggle" type="button" aria-pressed="false" aria-label="${esc(s("pause"))}" data-pause="${esc(s("pause"))}" data-play="${esc(s("play"))}">
    <svg class="pause-i" viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="6" width="3" height="12" rx="1.2" fill="currentColor" stroke="none"/><rect x="13" y="6" width="3" height="12" rx="1.2" fill="currentColor" stroke="none"/></svg>
    <svg class="play-i" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6.4v11.2L18 12z" fill="currentColor" stroke="none"/></svg>
  </button>
</div>`;
};

const supportHtml = (lang, s) => `<div class="support" id="donate" aria-labelledby="h-donate">
  <h2 id="h-donate">${esc(s("support"))}</h2>
  <div class="actions">
    <a class="btn" href="${esc(site.donate.bmc)}" target="_blank" rel="noopener noreferrer">☕ Buy me a coffee</a>
    <a class="btn ghost" href="${esc(site.donate.paypal)}" target="_blank" rel="noopener noreferrer">PayPal</a>
  </div>
  <p class="support-note">${esc(s("supportNote"))}</p>
</div>`;

const heroHtml = (lang, s) => {
  const display = site.display;
  const stat = (value, label) => `<div class="stat"><span class="n">${value}</span><span class="l">${esc(label)}</span></div>`;
  return `<section class="hero" id="top">
  <div class="wrap hero-grid">
    <div class="hero-main">
      <p class="prompt"><span class="user">${esc(display.prompt)}</span><span>::</span><span class="path">${esc(display.path)}</span></p>
      <h1 class="display">${esc(display.name)}</h1>
      <p class="hero-bio">${esc(pick(site.hero, lang))}</p>
      <div class="actions">
        <a class="btn" href="#projects">${esc(s("viewProjects"))}</a>
        <a class="btn ghost" href="mailto:${esc(site.email)}">${esc(s("emailMe"))}</a>
      </div>
    </div>
    <div class="hero-side">${terminalHtml()}${supportHtml(lang, s)}</div>
  </div>
  <div class="wrap stats">
    ${stat(String(projectsData.length).padStart(2, "0"), s("statProjects"))}
    ${stat(String(notesOf(lang).length).padStart(2, "0"), s("statNotes"))}
    ${stat(String(LANGS.length).padStart(2, "0"), s("statLangs"))}
  </div>
</section>`;
};

/* ---------- blocks ---------- */
const blocks = {
  projects(page, lang, s) {
    if (!projectsData.length) return "";
    const tags = [...new Set(projectsData.flatMap((project) => project.tags ?? []))];
    const withFilters = projectsData.length >= 2 && tags.length >= 2;
    const filters = withFilters
      ? `<div class="filters" role="group" aria-label="${esc(s("filterLabel"))}" data-filters data-status="${esc(s("statusTpl"))}">
      <button class="filter" type="button" aria-pressed="true" data-filter="*">${esc(s("all"))} <span>${projectsData.length}</span></button>
      ${tags.map((tag) => `<button class="filter" type="button" aria-pressed="false" data-filter="${esc(tag.toLowerCase())}">${esc(tag)}</button>`).join("")}
    </div>
    <p class="sr-only" role="status" id="filter-status"></p>`
      : "";
    const cards = projectsData.map((project) => `<article class="card reveal" data-tags="${esc((project.tags ?? []).map((tag) => tag.toLowerCase()).join(" "))}">
        <div class="card-top"><h3><a href="${esc(project.url)}">${esc(pick(project.name, lang))}</a></h3>${project.status ? `<span class="badge">${esc(project.status)}</span>` : ""}</div>
        <p>${esc(pick(project.tagline, lang))}</p>
        <div class="tags">${(project.tags ?? []).map((tag) => `<span>${esc(tag)}</span>`).join("")}</div>
        <div class="actions"><a class="btn" href="${esc(project.url)}">${esc(s("live"))} ↗</a>${project.repo ? `<a class="btn ghost" href="${esc(project.repo)}" target="_blank" rel="noopener noreferrer">${esc(s("source"))}</a>` : ""}</div>
      </article>`).join("\n      ");
    return `<section class="wrap" id="projects" aria-labelledby="h-projects">
    <h2 id="h-projects">${esc(s("projects"))}</h2>
    ${filters}
    <div class="grid">${cards}</div>
  </section>`;
  },

  about(page, lang, s) {
    return `<section class="wrap" id="about" aria-labelledby="h-about">
    <h2 id="h-about">${esc(s("about"))}</h2>
    <p class="about-text">${esc(pick(site.about, lang))}</p>
    <ul class="principles">${site.principles.map((item) => `<li class="reveal">${esc(pick(item, lang))}</li>`).join("")}</ul>
  </section>`;
  },

  gallery(page, lang, s) {
    const items = gallery.items ?? [];
    const body = items.length
      ? `<div class="gallery-grid">${items.map((item) => `<figure>
          <a class="shot" href="${esc(item.src)}" data-caption="${esc(item.caption ? pick(item.caption, lang) : pick(item.alt, lang))}" aria-label="${esc(s("openImage"))}: ${esc(pick(item.alt, lang))}">
            <img src="${esc(item.src)}" alt="${esc(pick(item.alt, lang))}" loading="lazy" decoding="async">
          </a>
          <figcaption>
            ${item.caption ? `<span>${esc(pick(item.caption, lang))}</span>` : ""}
            <a href="${esc(item.src)}" download>${esc(s("downloadImage"))}</a>
          </figcaption>
        </figure>`).join("\n        ")}</div>`
      : `<p class="gallery-note">${esc(s("galleryEmpty"))}</p>
    <div class="gallery-empty" aria-hidden="true"><div>[ empty ]</div><div>[ empty ]</div><div>[ empty ]</div></div>`;
    return `<section class="wrap" id="gallery" aria-labelledby="h-gallery">
    <h2 id="h-gallery">${esc(s("gallery"))}</h2>
    ${body}
  </section>`;
  },

  resources(page, lang, s) {
    const groups = resourcesData.groups ?? [];
    if (!groups.length) {
      return `<section class="wrap prose">
    <p>${esc(s("resourcesEmpty"))}</p>
  </section>`;
    }
    return `<section class="wrap" aria-label="${esc(s("resources"))}">
    ${groups.map((group) => `<div class="ref-group">
      <h2>${esc(pick(group.title, lang))}</h2>
      <ul class="ref-grid">
        ${group.items.map((item) => `<li class="ref reveal">
          <a href="${esc(item.url)}" target="_blank" rel="noopener noreferrer">
            <span class="ref-name">${esc(item.name)} ↗</span>
            ${item.note ? `<span class="ref-note">${esc(pick(item.note, lang))}</span>` : ""}
          </a>
        </li>`).join("\n        ")}
      </ul>
    </div>`).join("\n    ")}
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

  books(page, lang, s) {
    const items = booksData.items ?? [];
    if (!items.length) {
      return `<section class="wrap prose">
    <p>${esc(s("booksEmpty"))}</p>
  </section>`;
    }
    return `<section class="wrap">
    <ul class="book-list">
      ${items.map((book) => `<li class="book-item reveal">
        ${book.cover
          ? `<img src="${esc(book.cover)}" alt="${esc(pick(book.title, lang))}" loading="lazy" decoding="async">`
          : `<div class="book-cover" aria-hidden="true">[ ]</div>`}
        <div class="book-body">
          <h2>${esc(pick(book.title, lang))}</h2>
          ${book.year ? `<p class="book-meta">${esc(book.year)}</p>` : ""}
          ${book.summary ? `<p>${esc(pick(book.summary, lang))}</p>` : ""}
          <div class="actions">
            ${book.read ? `<a class="btn" href="${esc(book.read)}" target="_blank" rel="noopener noreferrer">${esc(s("readBook"))} ↗</a>` : ""}
            ${book.pdf ? `<a class="btn ghost" href="${esc(book.pdf)}">${esc(s("downloadBook"))}</a>` : ""}
          </div>
        </div>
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
};

const navFor = (lang, currentId) => {
  const isHome = currentId === "home";
  const items = site.sections.map((section) => {
    const href = isHome ? `#${section.id}` : `${HOME[lang]}#${section.id}`;
    return `<a href="${href}">${esc(pick(section.label, lang))}</a>`;
  });
  for (const page of pages) {
    if (!page.nav || !page.path?.[lang] || page.id === "home") continue;
    if (page.requires === "notes" && notesOf(lang).length === 0) continue;
    const current = page.id === currentId ? ' aria-current="page"' : "";
    items.push(`<a href="${esc(page.path[lang])}"${current}>${esc(pick(page.nav, lang))}</a>`);
  }
  return `<nav class="nav" aria-label="${lang === "ar" ? "أقسام الموقع" : "Sections"}">${items.join("")}</nav>`;
};

const render = ({ page, lang, path, alternate, feed, noindex = false }) => {
  const s = strings(lang);

  const pageHead = page.id === "home" ? "" : `<div class="wrap page-head">
    <h1>${esc(pick(page.heading ?? page.title, lang))}</h1>
    ${pick(page.description, lang) ? `<p>${esc(pick(page.description, lang))}</p>` : ""}
  </div>`;

  const map = {
    lang,
    dir: lang === "ar" ? "rtl" : "ltr",
    title: page.id === "home" ? `${site.display.name} — ${pick(site.tagline, lang)}` : pick(page.title, lang),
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
    accent: s("accent"),
    nav: navFor(lang, page.id),
    strip: stripHtml(lang),
    ticker: tickerHtml(lang, s),
    pageHead,
    hero: page.hero ? heroHtml(lang, s) : "",
    main: (page.blocks ?? []).map((name) => blocks[name]?.(page, lang, s) ?? "").filter(Boolean).join("\n  "),
    year: new Date().getFullYear(),
    footer: s("footer"),
    updated: s("updated"),
    updated_at: new Date(news.generated_at || Date.now()).toISOString().slice(0, 10),
    css: cssHref,
    js: jsSrc,
    lightboxLabel: s("openImage"),
    lightboxClose: lang === "ar" ? "إغلاق" : "Close",
    lightboxDownload: s("downloadImage"),
  };

  return tpl.replace(/\{\{(\w+)\}\}/g, (match, key) => (key in map ? map[key] : match));
};

/* ---------- build ---------- */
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
    const empty = (page.requires === "notes" && notesOf(lang).length === 0)
      || (page.requires === "books" && (booksData.items ?? []).length === 0);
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
