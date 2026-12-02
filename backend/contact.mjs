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

export async function handleContact(request, env) {
  if (request.method !== "POST") {
    return json({ error: "method_not_allowed" }, 405, { allow: "POST" });
  }

  let payload = {};
  try {
    const raw = await request.text();
    payload = raw ? JSON.parse(raw) : {};
  } catch {
    return json({ error: "invalid_contact_message" }, 400);
  }

  const email = typeof payload.email === "string" ? payload.email.trim() : "";
  const message = typeof payload.message === "string" ? payload.message.trim() : "";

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
