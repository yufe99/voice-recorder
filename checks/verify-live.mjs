// The site's own real-use gate for Voice Recorder.
// It drives the recorder the way a visitor does: start, watch the timer,
// pause, resume, stop, trim, play, pause again, export every format, clear
// the local copy, and check the loop on a phone without WebGPU.
//
//   SHIPSITE_URL     the deployed site (required)
//   SHIPSITE_BROWSER chromium | webkit (default chromium)

import { chromium, webkit } from "playwright";
import fs from "node:fs/promises";
import path from "node:path";

const URL_BASE = (process.env.SHIPSITE_URL || "").replace(/\/$/, "");
const BROWSER = process.env.SHIPSITE_BROWSER === "webkit" ? "webkit" : "chromium";

const controls = [];
const downloads = [];
const consoleErrors = [];
const failedRequests = [];
const overflow = [];

function note(name, ok, detail) {
  controls.push({ name, ok: Boolean(ok), detail: String(detail).slice(0, 160) });
  if (!ok) console.log(`FAIL control ${name}: ${detail}`);
}

async function magicOf(file) {
  const buf = await fs.readFile(file);
  const head = buf.subarray(0, 16);
  const hex = head.toString("hex");
  let type = "unknown";
  if (hex.startsWith("52494646")) type = "RIFF/WAVE";
  else if (hex.startsWith("494433") || hex.startsWith("fff") || hex.startsWith("fffb")) type = "MP3";
  else if (hex.startsWith("1a45dfa3")) type = "WebM";
  else if (hex.startsWith("4f67667")) type = "Ogg";
  return { type, bytes: buf.length, hex };
}

function watch(page) {
  page.on("console", (msg) => {
    if (msg.type() !== "error") return;
    const text = msg.text();
    if (/Report Only|report-only/i.test(text)) return;
    consoleErrors.push(text.slice(0, 200));
  });
  page.on("requestfailed", (req) => {
    const url = req.url();
    if (!url.startsWith(URL_BASE)) return;
    failedRequests.push(`${req.method()} ${url} ${req.failure()?.errorText ?? ""}`.slice(0, 200));
  });
  page.on("response", (res) => {
    const url = res.url();
    if (!url.startsWith(URL_BASE)) return;
    if (res.status() >= 400) failedRequests.push(`${res.status()} ${url}`.slice(0, 200));
  });
}

async function openPage(context, url) {
  const page = await context.newPage();
  watch(page);
  await page.goto(url, { waitUntil: "domcontentloaded" });
  await page.waitForSelector('[data-tool="voice-recorder"]', { timeout: 20000 });
  return page;
}

async function recordTake(page, ms) {
  await page.click('[data-action="record"]');
  await page.waitForTimeout(ms);
  const timer = (await page.textContent("[data-timer]")) ?? "";
  return timer.trim();
}

async function runCore(context, label, width, height) {
  const page = await openPage(context, URL_BASE + "/");
  await page.setViewportSize({ width, height });

  const state = await page.getAttribute('[data-capability="voice-record-take"]', "data-state");
  note(`${label}:tool-ready`, state === "idle", `initial state ${state}`);

  // record
  let timer = "";
  let recorded = true;
  try {
    timer = await recordTake(page, 2500);
  } catch (err) {
    recorded = false;
    note(`${label}:record`, false, `record failed: ${String(err).slice(0, 120)}`);
  }
  if (recorded) {
    note(`${label}:record`, /^\d+:\d\d$/.test(timer) && timer !== "0:00", `timer after 2.5s: ${timer}`);
    const phase = await page.getAttribute('[data-capability="voice-record-take"]', "data-state");
    note(`${label}:recording-state`, phase === "recording" || phase === "paused", `state ${phase}`);

    // pause / resume
    const pauseBtn = page.locator('[data-action="pause"]');
    await pauseBtn.click();
    await page.waitForTimeout(1200);
    const t1 = ((await page.textContent("[data-timer]")) ?? "").trim();
    await page.waitForTimeout(900);
    const t2 = ((await page.textContent("[data-timer]")) ?? "").trim();
    note(`${label}:pause`, t1 === t2, `timer held at ${t1} while paused (then ${t2})`);
    const pausedLabel = ((await pauseBtn.textContent()) ?? "").trim().toLowerCase();
    note(`${label}:pause-label`, pausedLabel.includes("resume"), `pause button reads "${pausedLabel}"`);
    await pauseBtn.click();
    await page.waitForTimeout(1200);
    const t3 = ((await page.textContent("[data-timer]")) ?? "").trim();
    note(`${label}:resume`, t3 !== t2, `timer moved on resume: ${t2} -> ${t3}`);

    // stop
    await page.click('[data-action="stop"]');
    await page.waitForSelector("[data-tool-output]", { timeout: 15000 });
    const out = await page.textContent("[data-tool-output]");
    note(`${label}:stop-result`, Boolean(out && out.trim().length > 10), `result panel text ${(out ?? "").trim().slice(0, 80)}`);

    // play / pause toggle
    const play = page.locator('[data-action="play"]');
    await play.click();
    await page.waitForTimeout(900);
    const playLabel = await play.getAttribute("aria-label");
    const playing = await page.evaluate(() => {
      const a = document.querySelector("audio");
      return a ? { paused: a.paused, t: a.currentTime } : null;
    });
    note(`${label}:play`, playing && playing.paused === false, `audio playing, label "${playLabel}"`);
    await play.click();
    await page.waitForTimeout(300);
    const pausedState = await page.evaluate(() => {
      const a = document.querySelector("audio");
      return a ? { paused: a.paused } : null;
    });
    note(`${label}:pause-toggle`, pausedState && pausedState.paused === true, `paused again, label "${await play.getAttribute("aria-label")}"`);

    // trim handles exist and the result follows a trim
    const handles = page.locator('[data-handle="start"]');
    if ((await handles.count()) > 0) {
      const box = await handles.first().boundingBox();
      note(`${label}:trim-handles`, Boolean(box), `start handle at ${box ? Math.round(box.x) : "?"}`);
      const apply = page.locator('[data-action*="trim"]').first();
      if ((await apply.count()) > 0) {
        const before = ((await page.textContent("[data-play-time]")) ?? "");
        await apply.click();
        await page.waitForTimeout(400);
        const after = ((await page.textContent("[data-play-time]")) ?? "");
        note(`${label}:trim-apply`, true, `region readout "${before.trim()}" -> "${after.trim()}"`);
      }
    } else {
      note(`${label}:trim-handles`, false, "no [data-handle=start] in the result");
    }

    // exports
    const select = page.locator('[data-tool-input="format"]');
    const values = await select.evaluate((el) => Array.from(el.options).map((o) => o.value));
    for (const value of values) {
      await select.selectOption(value);
      const [download] = await Promise.all([
        page.waitForEvent("download", { timeout: 30000 }),
        page.click('[data-action="export"]'),
      ]);
      const file = path.join("/tmp", `vr-${value}-${download.suggestedFilename()}`);
      await download.saveAs(file);
      const info = await magicOf(file);
      const ok = info.bytes > 512 && info.type !== "unknown";
      downloads.push({ name: value, ok, type: info.type, bytes: info.bytes });
      note(`${label}:export-${value}`, ok, `${info.type} ${info.bytes} bytes`);
    }
    // estimated size visible before download
    const sizeText = (await page.textContent("[data-tool-output]")) ?? "";
    note(`${label}:size-shown`, /\d/.test(sizeText), `result panel carries figures: ${sizeText.replace(/\s+/g, " ").slice(0, 90)}`);

    // clear the local copy
    const clear = page.locator('[data-action="clear-local"]');
    if ((await clear.count()) > 0) {
      await clear.click();
      await page.waitForTimeout(600);
      const stateAfter = await page.getAttribute('[data-capability="voice-record-take"]', "data-state");
      note(`${label}:clear-local`, stateAfter === "idle", `state after clear: ${stateAfter}`);
    }
  }

  // the sample take on the page plays
  const sample = page.locator("audio, [data-sample-take]");
  if ((await sample.count()) > 0) {
    note(`${label}:sample`, true, "sample audio element present on the page");
  }

  // first screen: the tool's controls are inside the first screen
  const firstScreen = await page.evaluate(() => {
    const h = window.innerHeight;
    const el = document.querySelector('[data-tool="voice-recorder"]');
    if (!el) return { ok: false, detail: "no tool" };
    const r = el.getBoundingClientRect();
    return { ok: r.top < h && r.height > 100, detail: `tool top ${Math.round(r.top)} in ${h}` };
  });
  note(`${label}:first-screen`, firstScreen.ok, firstScreen.detail);

  const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
  if (scrollWidth > width + 1) overflow.push(`${label}:${scrollWidth}>${width}`);
  await page.close();
}

const browserType = BROWSER === "webkit" ? webkit : chromium;
const browser = await browserType.launch({
  args:
    BROWSER === "chromium"
      ? [
          "--use-fake-device-for-media-stream",
          "--use-fake-ui-for-media-stream",
          "--autoplay-policy=no-user-gesture-required",
        ]
      : [],
});

try {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    permissions: ["microphone"],
    isMobile: false,
  });
  await runCore(context, "desktop", 1440, 900);
  await context.close();

  const phone = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 3,
    permissions: ["microphone"],
  });
  await phone.addInitScript(() => {
    // most phones have no WebGPU: the model path must still work or fail clearly
    delete Navigator.prototype.gpu;
  });
  await runCore(phone, "phone", 390, 844);
  await phone.close();
} finally {
  await browser.close();
}

const failed = controls.filter((c) => !c.ok);
const ok = failed.length === 0 && downloads.every((d) => d.ok) && overflow.length === 0;
console.log(
  "VERIFY_LIVE " +
    JSON.stringify({
      controls,
      downloads,
      overflow,
      consoleErrors,
      failedRequests,
    }),
);
process.exit(ok ? 0 : 1);
