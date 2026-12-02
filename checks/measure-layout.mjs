// Measures the home page's own layout: where the container's content edge is
// on the desktop, and where the recorder's first action sits on a phone.
import { chromium } from "playwright";
import http from "node:http";
import { readFile } from "node:fs/promises";
import { existsSync, statSync } from "node:fs";
import path from "node:path";

const ROOT = path.resolve("dist");
const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".wasm": "application/wasm",
  ".json": "application/json",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
};

function serve() {
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, "http://localhost");
    let file = path.join(ROOT, decodeURIComponent(url.pathname));
    if (existsSync(file) && statSync(file).isDirectory()) file = path.join(file, "index.html");
    if (!existsSync(file) && existsSync(`${file}.html`)) file = `${file}.html`;
    if (!existsSync(file) || !statSync(file).isFile()) {
      res.writeHead(404, { "content-type": "text/html" });
      res.end("<html><body>404</body></html>");
      return;
    }
    const body = await readFile(file);
    res.writeHead(200, { "content-type": TYPES[path.extname(file)] ?? "application/octet-stream" });
    res.end(body);
  });
  return new Promise((resolve) => server.listen(0, () => resolve(server)));
}

const server = await serve();
const port = server.address().port;
const base = `http://localhost:${port}`;
const browser = await chromium.launch();

async function pageAt(width, height) {
  const page = await browser.newPage({ viewport: { width, height } });
  await page.goto(`${base}/`, { waitUntil: "load" });
  await page.waitForTimeout(400);
  return page;
}

const desk = await pageAt(1440, 900);
const deskInfo = await desk.evaluate(() => {
  const pick = (sel) => {
    const el = document.querySelector(sel);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    return {
      sel,
      x: Math.round(r.x),
      w: Math.round(r.width),
      maxWidth: cs.maxWidth,
      marginLeft: cs.marginLeft,
      paddingLeft: cs.paddingLeft,
      display: cs.display,
    };
  };
  return {
    containers: Array.from(document.querySelectorAll(".container")).map((el) => {
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      return {
        cls: el.className,
        x: Math.round(r.x),
        w: Math.round(r.width),
        maxWidth: cs.maxWidth,
        marginLeft: cs.marginLeft,
        paddingLeft: cs.paddingLeft,
      };
    }),
    picks: [pick(".hero-in"), pick(".deck"), pick(".vr-card")],
  };
});
console.log("1440", JSON.stringify(deskInfo, null, 1));

const phone = await pageAt(390, 844);
const phoneInfo = await phone.evaluate(() => {
  const btn = document.querySelector('[data-action="record"]');
  const b = btn ? btn.getBoundingClientRect() : null;
  const above = Array.from(document.querySelectorAll("body *"))
    .filter((el) => {
      const r = el.getBoundingClientRect();
      return r.height > 0 && r.top < (b ? b.top : 0) && r.bottom > 0;
    })
    .map((el) => {
      const r = el.getBoundingClientRect();
      return { tag: el.tagName + "." + String(el.className).split(" ")[0], top: Math.round(r.top), h: Math.round(r.height) };
    })
    .slice(-14);
  return {
    btnTop: b ? Math.round(b.top) : null,
    scrollW: document.documentElement.scrollWidth,
    inner: window.innerWidth,
    above,
  };
});
console.log("390", JSON.stringify(phoneInfo));

await browser.close();
server.close();
