import { authenticate, dbRequest, json } from "../../_shared/admin.js";

// Higher rank wins when an account owns multiple valid licenses.
const PLAN_RANK = { FREE: 1, START: 2, PRO: 3, LIFETIME: 4 };

export async function onRequestGet(context) {
  const auth = await authenticate(context);
  if (auth.response) return auth.response;
  if (!context.env.SUPABASE_SERVICE_ROLE_KEY) {
    return json({ error: "Сервер лицензий не настроен." }, 503);
  }

  try {
    const rows = await dbRequest(
      context.env,
      "martator_licenses?select=id,plan,status,expires_at,created_at&user_id=eq." +
        encodeURIComponent(auth.user.id) +
        "&order=created_at.desc"
    );
    const now = Date.now();
    const licenses = (rows || []).map((row) => ({
      id: row.id,
      plan: row.plan,
      status: row.status,
      expiresAt: row.expires_at,
      createdAt: row.created_at,
      valid:
        row.status === "active" &&
        Object.prototype.hasOwnProperty.call(PLAN_RANK, row.plan) &&
        (!row.expires_at || Date.parse(row.expires_at) > now)
    }));
    const active = licenses
      .filter((item) => item.valid)
      .sort((a, b) => PLAN_RANK[b.plan] - PLAN_RANK[a.plan])[0] || null;

    return json({
      valid: Boolean(active),
      plan: active?.plan || null,
      expiresAt: active?.expiresAt || null,
      licenses: licenses.map(({ id, plan, status, expiresAt, createdAt, valid }) => ({
        id, plan, status, expiresAt, createdAt, valid
      }))
    });
  } catch (error) {
    return json({ error: error.message || "Не удалось проверить доступ MARTATOR." }, 500);
  }
}
