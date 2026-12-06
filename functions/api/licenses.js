import { authenticate, dbRequest, json, sha256 } from "../_shared/admin.js";

const DEVICE_LIMITS = { START: 1, PRO: 2, ULTRA: 3, LIFETIME: null };

export async function onRequestGet(context) {
  const auth = await authenticate(context);
  if (auth.response) return auth.response;
  if (!context.env.SUPABASE_SERVICE_ROLE_KEY) return json({ error: "Сервер лицензий не настроен." }, 503);
  try {
    const rows = await dbRequest(context.env, "martator_licenses?select=id,plan,status,created_at,expires_at&user_id=eq." + auth.user.id + "&order=created_at.desc");
    return json({ licenses: (rows || []).map(row => ({
      id: row.id,
      plan: row.plan,
      status: row.status,
      createdAt: row.created_at,
      expiresAt: row.expires_at,
      devices: DEVICE_LIMITS[row.plan] ?? null
    })) });
  } catch (error) {
    return json({ error: error.message || "Не удалось загрузить лицензии." }, 500);
  }
}

export async function onRequestPost(context) {
  const auth = await authenticate(context);
  if (auth.response) return auth.response;
  if (!context.env.SUPABASE_SERVICE_ROLE_KEY) return json({ error: "Сервер лицензий не настроен." }, 503);
  let input;
  try { input = await context.request.json(); } catch { return json({ error: "Некорректный JSON." }, 400); }
  if (input.action !== "activate" || typeof input.key !== "string") return json({ error: "Некорректный запрос активации." }, 400);

  try {
    const keyHash = await sha256(input.key.trim().toUpperCase());
    const rows = await dbRequest(context.env, "martator_licenses?select=id,user_id,plan,status,expires_at,activated_at&key_hash=eq." + keyHash + "&limit=1");
    const license = rows?.[0];
    if (!license) return json({ valid: false, reason: "not_found" });
    if (license.status !== "active") return json({ valid: false, reason: "revoked" });
    if (license.expires_at && Date.parse(license.expires_at) <= Date.now()) return json({ valid: false, reason: "expired" });
    if (license.user_id && license.user_id !== auth.user.id) return json({ valid: false, reason: "account_mismatch" });

    if (!license.user_id) {
      const updated = await dbRequest(context.env, "martator_licenses?id=eq." + license.id + "&user_id=is.null&status=eq.active", {
        method: "PATCH",
        headers: { Prefer: "return=representation" },
        body: JSON.stringify({ user_id: auth.user.id, activated_at: new Date().toISOString() })
      });
      if (!updated?.length) return json({ valid: false, reason: "account_mismatch" });
    }
    return json({ valid: true, plan: license.plan });
  } catch (error) {
    return json({ error: error.message || "Активация не выполнена." }, 500);
  }
}
