// Google sign-in: start, callback, current session, sign-out.
// The recorder itself needs no account; this exists so a page may offer it.

const SESSION_COOKIE = "vr_session";
const SESSION_SECONDS = 60 * 60 * 24 * 30;
const STATE_SECONDS = 600;

function json(body, status) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
    },
  });
}

function googleReady(env) {
  return Boolean(env && env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
}

async function sha256Hex(value) {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function randomToken() {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function readCookie(request, name) {
  const header = request.headers.get("cookie") || "";
  for (const part of header.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return decodeURIComponent(rest.join("="));
  }
  return null;
}

function callbackUrl(request) {
  return new URL("/api/auth/google/callback", request.url).toString();
}

export async function handleGoogleStart(request, env) {
  if (!googleReady(env)) return json({ error: "google_not_connected" }, 503);

  const state = randomToken();
  const now = Math.floor(Date.now() / 1000);

  try {
    await env.DB.prepare("DELETE FROM oauth_states WHERE expires_at < ?").bind(now).run();
    await env.DB.prepare(
      "INSERT INTO oauth_states (state_hash, created_at, expires_at) VALUES (?, ?, ?)",
    )
      .bind(await sha256Hex(state), now, now + STATE_SECONDS)
      .run();
  } catch {
    return json({ error: "sign_in_unavailable" }, 500);
  }

  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.searchParams.set("client_id", env.GOOGLE_CLIENT_ID);
  url.searchParams.set("redirect_uri", callbackUrl(request));
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", "openid email profile");
  url.searchParams.set("state", state);
  url.searchParams.set("access_type", "online");
  url.searchParams.set("prompt", "select_account");

  return new Response(null, { status: 302, headers: { location: url.toString() } });
}

export async function handleGoogleCallback(request, env) {
  if (!googleReady(env)) return json({ error: "google_not_connected" }, 503);

  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  if (!code || !state) return json({ error: "invalid_oauth_callback" }, 400);

  const now = Math.floor(Date.now() / 1000);
  let stateHash;
  try {
    stateHash = await sha256Hex(state);
  } catch {
    return json({ error: "invalid_oauth_callback" }, 400);
  }

  const stored = await env.DB.prepare(
    "SELECT state_hash FROM oauth_states WHERE state_hash = ? AND expires_at >= ?",
  )
    .bind(stateHash, now)
    .first();
  if (!stored) return json({ error: "invalid_oauth_state" }, 400);

  await env.DB.prepare("DELETE FROM oauth_states WHERE state_hash = ?").bind(stateHash).run();

  let profile;
  try {
    const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: env.GOOGLE_CLIENT_ID,
        client_secret: env.GOOGLE_CLIENT_SECRET,
        redirect_uri: callbackUrl(request),
        grant_type: "authorization_code",
      }).toString(),
    });
    if (!tokenResponse.ok) return json({ error: "invalid_oauth_callback" }, 400);
    const token = await tokenResponse.json();

    const infoResponse = await fetch(
      "https://openidconnect.googleapis.com/v1/userinfo",
      { headers: { authorization: `Bearer ${token.access_token}` } },
    );
    if (!infoResponse.ok) return json({ error: "invalid_oauth_callback" }, 400);
    profile = await infoResponse.json();
  } catch {
    return json({ error: "invalid_oauth_callback" }, 400);
  }

  const email = typeof profile.email === "string" ? profile.email : "";
  const userSub = typeof profile.sub === "string" ? profile.sub : "";
  if (!email || !userSub) return json({ error: "invalid_oauth_callback" }, 400);

  const sessionToken = randomToken();
  const expiresAt = now + SESSION_SECONDS;
  try {
    await env.DB.prepare("DELETE FROM auth_sessions WHERE expires_at < ?").bind(now).run();
    await env.DB.prepare(
      "INSERT INTO auth_sessions (token_hash, user_sub, email, name, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?)",
    )
      .bind(
        await sha256Hex(sessionToken),
        userSub,
        email,
        typeof profile.name === "string" ? profile.name : null,
        now,
        expiresAt,
      )
      .run();
  } catch {
    return json({ error: "sign_in_unavailable" }, 500);
  }

  const cookie = `${SESSION_COOKIE}=${encodeURIComponent(sessionToken)}; Path=/; Max-Age=${SESSION_SECONDS}; HttpOnly; Secure; SameSite=Lax`;
  return new Response(null, {
    status: 302,
    headers: { location: "/", "set-cookie": cookie },
  });
}

export async function handleMe(request, env) {
  const token = readCookie(request, SESSION_COOKIE);
  if (!token) {
    return json({ authenticated: false, email: null, name: null }, 200);
  }

  const now = Math.floor(Date.now() / 1000);
  try {
    const row = await env.DB.prepare(
      "SELECT email, name, expires_at FROM auth_sessions WHERE token_hash = ? AND expires_at >= ?",
    )
      .bind(await sha256Hex(token), now)
      .first();
    if (!row) {
      return json({ authenticated: false, email: null, name: null }, 200);
    }
    return json(
      { authenticated: true, email: row.email, name: row.name ?? null },
      200,
    );
  } catch {
    return json({ authenticated: false, email: null, name: null }, 200);
  }
}

export async function handleLogout(request, env) {
  const token = readCookie(request, SESSION_COOKIE);
  if (token && env && env.DB) {
    try {
      await env.DB.prepare("DELETE FROM auth_sessions WHERE token_hash = ?")
        .bind(await sha256Hex(token))
        .run();
    } catch {
      // Signing out still clears the cookie below.
    }
  }
  const cookie = `${SESSION_COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`;
  return new Response(JSON.stringify({ ok: true }), {
    status: 200,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "set-cookie": cookie,
    },
  });
}
