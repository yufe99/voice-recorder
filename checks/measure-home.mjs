import { chromium } from "playwright";
import http from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";

const root = path.resolve("dist");
const types = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".wasm": "application/wasm", ".txt": "text/plain" };
const server = http.createServer(async (req, res) => {
  let p = decodeURIComponent((req.url || "/").split("?")[0]);
  let file = path.join(root, p);
  try {
    let body = await readFile(file);
    res.writeHead(200, { "content-type": types[path.extname(file)] || "application/octet-stream" });
    res.end(body);
  } catch {
    try {
      let body = await readFile(path.join(file, "index.html"));
      res.writeHead(200, { "content-type": "text/html" });
      res.end(body);
    } catch {
      res.writeHead(404); res.end("no");
    }
  }
});
await new Promise((r) => server.listen(4188, r));

const browser = await chromium.launch();
for (const [w, h, tag] of [[390, 844, "390"], [1440, 900, "1440"]]) {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  await page.goto("http://localhost:4188/", { waitUntil: "networkidle" });
  await page.screenshot({ path: `checks/shot-home-${tag}.png` });
  const info = await page.evaluate(() => {
    const btn = document.querySelector('[data-action="record"]');
    const rect = btn.getBoundingClientRect();
    const above = [];
    const els = Array.from(document.querySelectorAll("body *"));
    for (const e of els) {
      const r = e.getBoundingClientRect();
      if (r.height > 0 && r.bottom <= rect.top + 1 && r.top >= 0 && r.width > 40) {
        above.push({ tag: e.tagName + "." + (e.className || "").toString().split(" ")[0], top: Math.round(r.top), h: Math.round(r.height) });
      }
    }
    above.sort((a, b) => a.top - b.top);
    return { btnTop: Math.round(rect.top), scrollW: document.documentElement.scrollWidth, inner: window.innerWidth, above };
  });
  console.log(tag, JSON.stringify(info));
  await page.close();
}
await browser.close();
server.close();
