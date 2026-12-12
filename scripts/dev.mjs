import { createServer } from "node:http";
import { watch } from "node:fs";
import { readFile } from "node:fs/promises";
import { execFile } from "node:child_process";
import { extname, join, normalize, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const dist = join(root, "dist");
const port = Number(process.env.PORT ?? 5180);

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".pdf": "application/pdf",
};

const build = () => new Promise((resolve) => {
  const started = Date.now();
  execFile(process.execPath, [join(root, "scripts/build.mjs")], { cwd: root }, (error, _stdout, stderr) => {
    if (error) {
      console.error(`✗ build failed after ${Date.now() - started}ms`);
      console.error(String(stderr || error.message).trim().split("\n").slice(0, 12).join("\n"));
    } else {
      console.log(`✓ rebuilt in ${Date.now() - started}ms`);
    }
    resolve(!error);
  });
});

let building = false;
let queued = false;
let timer;

const schedule = () => {
  clearTimeout(timer);
  timer = setTimeout(async () => {
    if (building) {
      queued = true;
      return;
    }
    building = true;
    await build();
    building = false;
    if (queued) {
      queued = false;
      schedule();
    }
  }, 120);
};

const server = createServer(async (request, response) => {
  const url = new URL(request.url, "http://localhost");
  let path = decodeURIComponent(url.pathname);
  if (path.endsWith("/")) path += "index.html";
  const file = normalize(join(dist, path));

  if (!file.startsWith(dist + sep)) {
    response.writeHead(403).end("Forbidden");
    return;
  }

  try {
    const body = await readFile(file);
    response.writeHead(200, {
      "content-type": MIME[extname(file)] ?? "application/octet-stream",
      "cache-control": "no-store, must-revalidate",
    });
    response.end(body);
  } catch {
    try {
      const body = await readFile(join(dist, "404.html"));
      response.writeHead(404, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" });
      response.end(body);
    } catch {
      response.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
      response.end("Not found");
    }
  }
});

await build();

server.listen(port, "127.0.0.1", () => {
  console.log(`\n  local  http://127.0.0.1:${port}/`);
  console.log(`  arabic http://127.0.0.1:${port}/ar/`);
  console.log(`  no cache, rebuilds on change. Ctrl+C to stop.\n`);
});

for (const target of ["content", "template", "assets", "data"]) {
  try {
    watch(join(root, target), { recursive: true }, schedule);
  } catch {
    /* folder missing */
  }
}

process.on("SIGINT", () => {
  server.close();
  process.exit(0);
});
