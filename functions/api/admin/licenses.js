import { requireOwner, dbRequest, json, sha256 } from "../../_shared/admin.js";

const PLANS = new Set(["FREE", "START", "PRO", "LIFETIME"]);
const DURATION_DAYS = { FREE: null, START: 30, PRO: 150, LIFETIME: null };

function createKey() {
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  const hex = [...bytes].map(value => value.toString(16).padStart(2, "0")).join("").toUpperCase();
  return "MART-" + hex.slice(0, 8) + "-" + hex.slice(8, 16) + "-" + hex.slice(16, 24);
}

export async function onRequestGet(context) {
  const auth = await requireOwner(context);
  if (auth.response) return auth.response;
  try {
    const rows = await dbRequest(auth.env, "martator_licenses?select=id,key_hash,user_id,plan,status,created_at,expires_at&order=created_at.desc");
    const licenses = Array.isArray(rows) ? rows : [];
    return json({
      licenses,
      totalCount: licenses.length,
      activeCount: licenses.filter(row => row.status === "active" && (!row.expires_at || Date.parse(row.expires_at) > Date.now())).length
    });
  } catch (error) {
    return json({ error: error.message || "Не удалось загрузить лицензии." }, 500);
  }
}

export async function onRequestPost(context) {
  const auth = await requireOwner(context);
  if (auth.response) return auth.response;
  let input;
  try { input = await context.request.json(); } catch { return json({ error: "Некорректный JSON." }, 400); }

  try {
    if (input.action === "create") {
      const plan = String(input.plan || "").toUpperCase();
      if (!PLANS.has(plan)) return json({ error: "Неизвестный тариф." }, 400);
      const userId = input.userId || null;
      if (userId && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(userId)) {
        return json({ error: "Укажи корректный UUID пользователя Supabase." }, 400);
      }
      const key = createKey();
      const keyHash = await sha256(key);
      const days = DURATION_DAYS[plan];
      const expiresAt = days === null ? null : new Date(Date.now() + days * 86400000).toISOString();
      const rows = await dbRequest(auth.env, "martator_licenses", {
        method: "POST",
        headers: { Prefer: "return=representation" },
        body: JSON.stringify([{ key_hash: keyHash, license_key: key, user_id: userId, plan, status: "active", expires_at: expiresAt }])
      });
      return json({ license: { ...(rows?.[0] || {}), key } }, 201);
    }

    if (input.action === "revoke") {
      const keyHash = String(input.keyHash || "");
      if (!/^[a-f0-9]{64}$/i.test(keyHash)) return json({ error: "Некорректный идентификатор лицензии." }, 400);
      const rows = await dbRequest(auth.env, "martator_licenses?key_hash=eq." + keyHash, {
        method: "PATCH",
        headers: { Prefer: "return=representation" },
        body: JSON.stringify({ status: "revoked" })
      });
      if (!rows?.length) return json({ error: "Лицензия не найдена." }, 404);
      return json({ success: true });
    }

    return json({ error: "Неизвестное действие." }, 400);
  } catch (error) {
    return json({ error: error.message || "Операция с лицензией не выполнена." }, 500);
  }
}
