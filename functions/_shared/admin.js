const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status,
  headers: {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store, max-age=0",
    "pragma": "no-cache",
    "x-content-type-options": "nosniff",
    "x-frame-options": "DENY",
    "referrer-policy": "no-referrer"
  }
});

export { json };

function supabaseBaseUrl(value) {
  return String(value || "").replace(/\\/+$/, "").replace(/\\/rest\\/v1$/i, "");
}

export async function authenticate(context) {
  const { env, request } = context;
  const authorization = request.headers.get("Authorization") || "";
  const token = authorization.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token || token.length > 8192) {
    return { response: json({ error: "Требуется вход в аккаунт." }, 401) };
  }

  if (!env.SUPABASE_URL || !env.SUPABASE_ANON_KEY) {
    return { response: json({ error: "Сервер Supabase не настроен." }, 503) };
  }

  let response;
  try {
    response = await fetch(env.SUPABASE_URL.replace(/\/$/, "") + "/auth/v1/user", {
      headers: { apikey: env.SUPABASE_ANON_KEY, Authorization: "Bearer " + token },
      signal: AbortSignal.timeout(8000)
    });
  } catch {
    return { response: json({ error: "Сервис авторизации временно недоступен." }, 503) };
  }
  if (!response.ok) return { response: json({ error: "Сессия недействительна. Войди снова." }, 401) };

  const user = await response.json().catch(() => null);
  if (!user?.id) return { response: json({ error: "Не удалось подтвердить аккаунт." }, 401) };
  return { user, token };
}

export async function requireOwner(context) {
  const auth = await authenticate(context);
  if (auth.response) return auth;
  const ownerId = context.env.OWNER_USER_ID;
  if (!ownerId) return { response: json({ error: "На сервере не задан OWNER_USER_ID." }, 503) };
  if (auth.user.id !== ownerId) {
    return { response: json({ error: "Доступ закрыт. Только владелец MARTATOR может открыть SUPER ADMIN." }, 403) };
  }
  if (!context.env.SUPABASE_SERVICE_ROLE_KEY) {
    return { response: json({ error: "На сервере не задан секрет SUPABASE_SERVICE_ROLE_KEY." }, 503) };
  }
  return { user: auth.user, env: context.env };
}

export async function dbRequest(env, path, options = {}) {
  const base = env.SUPABASE_URL.replace(/\/$/, "");
  let response;
  try {
    response = await fetch(base + "/rest/v1/" + path, {
      ...options,
      headers: {
        apikey: env.SUPABASE_SERVICE_ROLE_KEY,
        Authorization: "Bearer " + env.SUPABASE_SERVICE_ROLE_KEY,
        "Content-Type": "application/json",
        ...(options.headers || {})
      },
      signal: options.signal || AbortSignal.timeout(10000)
    });
  } catch {
    throw new Error("База данных временно недоступна.");
  }
  const body = await response.text();
  let data = null;
  try { data = body ? JSON.parse(body) : null; } catch { data = body; }
  if (!response.ok) {
    throw new Error("Не удалось выполнить запрос к базе данных.");
  }
  return data;
}

export async function sha256(value) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(bytes)].map(byte => byte.toString(16).padStart(2, "0")).join("");
}
