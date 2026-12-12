const ESCAPES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };
const esc = (value) => String(value).replace(/[&<>"]/g, (char) => ESCAPES[char]);

const inline = (text) => text
  .replace(/`([^`]+)`/g, "<code>$1</code>")
  .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
  .replace(/(^|[^*])\*([^*\s][^*]*)\*/g, "$1<em>$2</em>")
  .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (match, label, href) => (
    /^(https?:\/\/|mailto:|\/)/i.test(href) ? `<a href="${href}">${label}</a>` : match
  ));

export function renderMarkdown(source) {
  const codes = [];
  let text = String(source).replace(/\r\n/g, "\n");

  text = text.replace(/```[^\n]*\n([\s\S]*?)```/g, (match, body) => {
    codes.push(`<pre><code>${esc(body.replace(/\n$/, ""))}</code></pre>`);
    return `\n\u0000${codes.length - 1}\u0000\n`;
  });

  const out = [];
  let paragraph = [];
  let list = null;

  const depths = [...text.matchAll(/^(#{1,4})\s+\S/gm)].map((match) => match[1].length);
  const shift = depths.length ? Math.max(0, 2 - Math.min(...depths)) : 0;

  const flushParagraph = () => {
    if (!paragraph.length) return;
    out.push(`<p>${inline(esc(paragraph.join(" ")))}</p>`);
    paragraph = [];
  };
  const flushList = () => {
    if (!list) return;
    out.push(`<${list.tag}>${list.items.map((item) => `<li>${inline(esc(item))}</li>`).join("")}</${list.tag}>`);
    list = null;
  };

  for (const raw of text.split("\n")) {
    const line = raw.trimEnd();

    const fence = line.match(/^\u0000(\d+)\u0000$/);
    if (fence) {
      flushParagraph();
      flushList();
      out.push(codes[Number(fence[1])]);
      continue;
    }

    if (!line.trim()) {
      flushParagraph();
      flushList();
      continue;
    }

    const heading = line.match(/^(#{1,4})\s+(.*)$/);
    if (heading) {
      flushParagraph();
      flushList();
      const level = Math.min(heading[1].length + shift, 6);
      out.push(`<h${level}>${inline(esc(heading[2]))}</h${level}>`);
      continue;
    }

    const unordered = line.match(/^[-*]\s+(.*)$/);
    if (unordered) {
      flushParagraph();
      if (!list || list.tag !== "ul") {
        flushList();
        list = { tag: "ul", items: [] };
      }
      list.items.push(unordered[1]);
      continue;
    }

    const ordered = line.match(/^\d+\.\s+(.*)$/);
    if (ordered) {
      flushParagraph();
      if (!list || list.tag !== "ol") {
        flushList();
        list = { tag: "ol", items: [] };
      }
      list.items.push(ordered[1]);
      continue;
    }

    const quote = line.match(/^>\s?(.*)$/);
    if (quote) {
      flushParagraph();
      flushList();
      out.push(`<blockquote><p>${inline(esc(quote[1]))}</p></blockquote>`);
      continue;
    }

    flushList();
    paragraph.push(line.trim());
  }

  flushParagraph();
  flushList();
  return out.join("\n");
}
