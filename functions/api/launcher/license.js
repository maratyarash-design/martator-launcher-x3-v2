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
    const blocked = await dbRequest(
      context.env,
      "martator_account_blocks?select=user_id,email,reason,blocked_at&user_id=eq." + encodeURIComponent(auth.user.id) + "&limit=1"
    );
    if (blocked?.length) {
      return json({ error: "Аккаунт заблокирован администратором MARTATOR.", code: "ACCOUNT_BLOCKED", reason: blocked[0].reason || "Причина не указана.", supportUrl: "https://t.me/Pastamatia" }, 403);
    }

    const rows = await dbRequest(
      context.env,
      "martator_licenses?select=id,plan,status,expires_at,created_at&user_id=eq." +
        encodeURIComponent(auth.user.id) +
        "&order=created_at.desc"
    );
    const now = Date.now();
    const licenses = (rows || []).map((row) => {
      // Keep older ULTRA purchases working as PRO without exposing ULTRA as a current plan.
      const plan = row.plan === "ULTRA" ? "PRO" : row.plan;
      return {
        id: row.id,
        plan,
        status: row.status,
        expiresAt: row.expires_at,
        createdAt: row.created_at,
        valid:
          row.status === "active" &&
          Object.prototype.hasOwnProperty.call(PLAN_RANK, plan) &&
          (!row.expires_at || Date.parse(row.expires_at) > now)
      };
    });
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
