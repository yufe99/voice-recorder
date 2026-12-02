// Replays the site's five tool acceptance samples in a real browser, the way
// the platform's build check plays them: one fresh page per sample, the
// surface's primary action first, then that sample's own steps.
//
// It runs twice: once in a plain browser (no microphone device, the way a
// headless build machine has one) and once with a fake microphone (a visitor's
// machine). Both must pass.
//
// Usage: node checks/measure-tool-samples.mjs   (SHIPSITE_URL to test a deployed copy)
import { chromium } from "playwright";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const PORT = 4187;

function serveDist() {
  const dist = path.join(ROOT, "dist");
  if (!fs.existsSync(dist)) return null;
  const types = {
    ".html": "text/html; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".json": "application/json",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".webp": "image/webp",
    ".svg": "image/svg+xml",
    ".txt": "text/plain; charset=utf-8",
    ".wasm": "application/wasm",
  };
  const server = http.createServer((req, res) => {
    const url = decodeURIComponent((req.url || "/").split("?")[0]);
    let file = path.join(dist, url);
    if (!file.startsWith(dist)) {
      res.writeHead(403).end();
      return;
    }
    if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      file = path.join(dist, url.replace(/\/$/, ""), "index.html");
      if (!fs.existsSync(file)) file = path.join(dist, "index.html");
    }
    if (!fs.existsSync(file)) {
      res.writeHead(404).end("not found");
      return;
    }
    res.writeHead(200, { "content-type": types[path.extname(file)] || "application/octet-stream" });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((resolve) => server.listen(PORT, "127.0.0.1", () => resolve(server)));
}

const results = [];
function measure(name, ok, detail) {
  results.push({ name, ok, detail });
  console.log(`MEASURE ${JSON.stringify({ name, ok, value: ok ? 1 : 0, unit: "pass", detail })}`);
}

async function sample(page, steps) {
  for (const step of steps) {
    if (typeof step === "function") {
      await step(page);
      continue;
    }
    if (step.click) await page.click(step.click);
    if (step.select) await page.selectOption(step.select, step.value);
    if (step.key) await page.keyboard.press(step.key);
    if (step.wait) await page.waitForTimeout(step.wait);
    if (step.expectText) {
      const selector = step.expectText.selector;
      const text = ((await page.textContent(selector)) || "").trim();
      const needle = step.expectText.contains.toLowerCase();
      if (!text.toLowerCase().includes(needle)) {
        throw new Error(`${selector} does not contain "${needle}" (saw "${text.slice(0, 120)}")`);
      }
    }
    if (step.expectAttr) {
      const value = await page.getAttribute(step.expectAttr.selector, step.expectAttr.name);
      if (value !== step.expectAttr.value) {
        throw new Error(`${step.expectAttr.selector}[${step.expectAttr.name}] is "${value}", wanted "${step.expectAttr.value}"`);
      }
    }
    if (step.download) {
      const wait = page.waitForEvent("download");
      await page.click(step.download);
      const download = await wait;
      const file = await download.path();
      const bytes = fs.readFileSync(file);
      if (bytes.length < 10000) throw new Error(`download is ${bytes.length} bytes`);
      const head = bytes.subarray(0, 4).toString("latin1");
      if (!head.startsWith("RIFF")) throw new Error(`download is not a RIFF file (${head})`);
      return `downloaded ${bytes.length} bytes (${head}WAVE)`;
    }
  }
  return "ok";
}

const FLOWS = [
  {
    name: "record-a-take",
    steps: [
      { click: '[data-jtbd-action="record"]' },
      { wait: 1400 },
      { expectText: { selector: "[data-timer]", contains: "0:0" } },
      { click: '[data-action="stop"]' },
      { wait: 600 },
      { expectText: { selector: "[data-tool-output]", contains: "0:" } },
      { expectText: { selector: "[data-tool-output]", contains: "KB" } },
    ],
  },
  {
    name: "pause-and-resume",
    steps: [
      { click: '[data-jtbd-action="record"]' },
      { wait: 900 },
      { click: '[data-action="pause"]' },
      { expectText: { selector: '[data-action="pause"]', contains: "Resume" } },
      { expectAttr: { selector: '[data-action="pause"]', name: "aria-pressed", value: "true" } },
      { click: '[data-action="pause"]' },
      { expectText: { selector: '[data-action="pause"]', contains: "Pause" } },
      { expectAttr: { selector: '[data-action="pause"]', name: "aria-pressed", value: "false" } },
      { click: '[data-action="stop"]' },
    ],
  },
  {
    name: "trim-the-ends",
    steps: [
      { click: '[data-jtbd-action="record"]' },
      { wait: 1400 },
      { click: '[data-action="stop"]' },
      { wait: 500 },
      { click: '[data-handle="start"]' },
      { key: "ArrowRight" },
      { key: "ArrowRight" },
      { click: '[data-action="confirm-trim"]' },
      { expectText: { selector: "[data-trim-status]", contains: "Trimmed" } },
    ],
  },
  {
    name: "export-a-wav",
    steps: [
      { click: '[data-jtbd-action="record"]' },
      { wait: 1400 },
      { click: '[data-action="stop"]' },
      { wait: 500 },
      { select: "[data-format]", value: "wav" },
      { download: '[data-action="export"]' },
      { expectText: { selector: "[data-export-status]", contains: "downloads" } },
    ],
  },
  {
    name: "transcribe-on-device",
    steps: [
      { click: '[data-jtbd-action="record"]' },
      { wait: 1400 },
      { click: '[data-action="stop"]' },
      { wait: 500 },
      { click: '[data-action="transcribe"]' },
      { wait: 600 },
      { expectText: { selector: "[data-transcribe-status]", contains: "model" } },
    ],
  },
];

async function runPass(label, base, launchArgs) {
  const browser = await chromium.launch({ args: launchArgs });
  const context = await browser.newContext({ permissions: launchArgs.length ? ["microphone"] : [] });
  for (const flow of FLOWS) {
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (error) => errors.push(String(error)));
    try {
      await page.goto(base + "/", { waitUntil: "domcontentloaded" });
      await page.waitForSelector('[data-jtbd-action="record"]', { timeout: 15000 });
      const detail = await sample(page, flow.steps);
      measure(`${label}: ${flow.name}`, true, detail);
    } catch (error) {
      measure(`${label}: ${flow.name}`, false, String(error && error.message ? error.message : error).slice(0, 300));
    }
    if (errors.length) measure(`${label}: ${flow.name} page errors`, false, errors[0].slice(0, 200));
    await page.close();
  }
  await browser.close();
}

let server = null;
let base = process.env.SHIPSITE_URL;
if (!base) {
  server = await serveDist();
  if (!server) {
    console.error("no dist/ to test and no SHIPSITE_URL given");
    process.exit(1);
  }
  base = `http://127.0.0.1:${PORT}`;
}

await runPass("no microphone", base, []);
await runPass("with microphone", base, ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"]);
if (server) server.close();

const failed = results.filter((r) => !r.ok);
console.log(`MEASURE ${JSON.stringify({ name: "tool samples overall", ok: failed.length === 0, value: results.length - failed.length, unit: "pass", detail: `${results.length - failed.length}/${results.length} passed` })}`);
process.exit(failed.length ? 1 : 0);
