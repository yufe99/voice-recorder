// The site's contact form endpoint. Writes one row per accepted message into
// the owner's D1 database; nothing else about the visitor leaves the Worker.

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const MAX_MESSAGE = 5000;
const RATE_LIMIT = 5;
const RATE_WINDOW_SECONDS = 600;
const RETENTION_SECONDS = 60 * 60 * 24 * 365;

const memoryRate = new Map();

function clientIp(request) {
  const cf = request.headers.get("CF-Connecting-IP");
  if (cf) return cf;
  const forwarded = request.headers.get("X-Forwarded-For");
  if (forwarded) return forwarded.split(",")[0].trim();
  return "unknown";
}

function json(body, status, extraHeaders) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      ...(extraHeaders || {}),
    },
  });
}

async function pruneOld(db) {
  const cutoff = Math.floor(Date.now() / 1000) - RETENTION_SECONDS;
  await db
    .prepare("DELETE FROM shipsite_contact_messages WHERE created_at < ?")
    .bind(cutoff)
    .run();
}

async function countRecent(db, ip) {
  const since = Math.floor(Date.now() / 1000) - RATE_WINDOW_SECONDS;
  const row = await db
    .prepare(
      "SELECT COUNT(*) AS n FROM shipsite_contact_rate WHERE ip = ? AND created_at >= ?",
    )
    .bind(ip, since)
    .first();
  return row && typeof row.n === "number" ? row.n : 0;
}

// The contact form posts either JSON (the contract shape) or the
// form-encoded body a plain HTML form sends. Both are read here so one
// endpoint accepts one visitor's message however the page sent it.
function formFields(raw) {
  const out = {};
  for (const [key, value] of new URLSearchParams(raw).entries()) {
    if (typeof value === "string") out[key] = value;
  }
  return out;
}

function multipartFields(raw, contentType) {
  const match = /boundary=(?:"([^"]+)"|([^;]+))/i.exec(contentType || "");
  const boundary = match ? (match[1] || match[2] || "").trim() : "";
  if (!boundary) return null;
  const out = {};
  for (const part of raw.split(`--${boundary}`)) {
    const split = part.indexOf("\r\n\r\n");
    if (split < 0) continue;
    const head = part.slice(0, split);
    const nameMatch = /name="([^"]*)"/i.exec(head);
    if (!nameMatch) continue;
    let value = part.slice(split + 4);
    value = value.replace(/\r\n$/, "");
    out[nameMatch[1]] = value;
  }
  return out;
}

async function readPayload(request) {
  let raw = "";
  try {
    raw = await request.text();
  } catch {
    return null;
  }
  if (!raw || !raw.trim()) return null;
  const contentType = (request.headers.get("content-type") || "").toLowerCase();

  if (contentType.includes("application/json")) {
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" ? parsed : null;
    } catch {
      return null;
    }
  }
  if (contentType.includes("multipart/form-data")) {
    return multipartFields(raw, contentType);
  }
  if (contentType.includes("application/x-www-form-urlencoded")) {
    return formFields(raw);
  }
  // No usable content type: try the contract shape, then a form body.
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object") return parsed;
  } catch {
    /* not JSON */
  }
  return formFields(raw);
}

export async function handleContact(request, env) {
  if (request.method !== "POST") {
    return json({ error: "method_not_allowed" }, 405, { allow: "POST" });
  }

  let payload;
  try {
    payload = await readPayload(request);
  } catch {
    return json({ error: "invalid_contact_message" }, 400);
  }
  if (!payload) {
    return json({ error: "invalid_contact_message" }, 400);
  }

  const email = typeof payload.email === "string" ? payload.email.trim() : "";
  const message = typeof payload.message === "string" ? payload.message.trim() : "";
  const name = typeof payload.name === "string" ? payload.name.trim().slice(0, 200) : "";

  if (!EMAIL_RE.test(email) || message.length === 0) {
    return json({ error: "invalid_contact_message" }, 400);
  }
  if (message.length > MAX_MESSAGE) {
    return json({ error: "contact_message_too_large" }, 413);
  }

  const db = env && env.DB;
  if (!db) {
    return json({ error: "contact_message_failed" }, 500);
  }

  const ip = clientIp(request);
  const now = Math.floor(Date.now() / 1000);

  try {
    await pruneOld(db);

    const recent = await countRecent(db, ip);
    const memoryCount = memoryRate.get(ip) || 0;
    if (recent >= RATE_LIMIT || memoryCount >= RATE_LIMIT) {
      const retryAfter = String(RATE_WINDOW_SECONDS);
      return json({ error: "rate_limited" }, 429, { "retry-after": retryAfter });
    }

    const id = crypto.randomUUID();
    await db
      .prepare(
        "INSERT INTO shipsite_contact_messages (id, email, message, created_at) VALUES (?, ?, ?, ?)",
      )
      .bind(id, email, message, now)
      .run();
    await db
      .prepare(
        "INSERT INTO shipsite_contact_rate (ip, created_at) VALUES (?, ?)",
      )
      .bind(ip, now)
      .run();
    await db
      .prepare("DELETE FROM shipsite_contact_rate WHERE created_at < ?")
      .bind(now - RATE_WINDOW_SECONDS)
      .run();

    memoryRate.set(ip, memoryCount + 1);
    return json({ ok: true }, 200);
  } catch {
    return json({ error: "contact_message_failed" }, 500);
  }
}
