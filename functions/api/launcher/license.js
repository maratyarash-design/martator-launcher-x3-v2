import { authenticate, dbRequest, json } from "../../_shared/admin.js";

// Higher rank wins when an account owns multiple valid licenses.
const PLAN_RANK = { FREE: 1, START: 2, PRO: 3, LIFETIME: 4 };
const DEVICE_LIMITS = { FREE: 1, START: 2, PRO: 2, LIFETIME: null };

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

    const deviceId = context.request.headers.get("X-Martator-Device-Id") || "";
    const deviceName = (context.request.headers.get("X-Martator-Device-Name") || "MARTATOR device").slice(0, 80);
    let device = null;
    if (deviceId) {
      if (!/^[a-f0-9-]{16,128}$/i.test(deviceId)) {
        return json({ error: "Некорректный идентификатор устройства.", code: "INVALID_DEVICE" }, 400);
      }
      if (!active) {
        return json({ valid: false, plan: null, reason: "NO_ACTIVE_LICENSE" }, 403);
      }
      const existing = await dbRequest(
        context.env,
        "martator_license_devices?select=id,device_id,revoked_at&license_id=eq." +
          encodeURIComponent(active.id) + "&user_id=eq." + encodeURIComponent(auth.user.id) +
          "&device_id=eq." + encodeURIComponent(deviceId) + "&limit=1"
      );
      const activeDevices = await dbRequest(
        context.env,
        "martator_license_devices?select=id,device_id&license_id=eq." +
          encodeURIComponent(active.id) + "&user_id=eq." + encodeURIComponent(auth.user.id) +
          "&revoked_at=is.null"
      );
      const limit = DEVICE_LIMITS[active.plan] ?? null;
      const deviceAlreadyActive = Boolean(existing?.[0] && !existing[0].revoked_at);
      if (!deviceAlreadyActive && limit !== null && activeDevices.length >= limit) {
        return json({
          valid: false, plan: active.plan, reason: "DEVICE_LIMIT",
          deviceLimit: limit, activeDevices: activeDevices.length,
          error: "Достигнут лимит устройств для тарифа " + active.plan + "."
        }, 403);
      }
      if (existing?.[0]) {
        await dbRequest(
          context.env,
          "martator_license_devices?id=eq." + encodeURIComponent(existing[0].id) +
            "&user_id=eq." + encodeURIComponent(auth.user.id),
          {
            method: "PATCH",
            headers: { Prefer: "return=minimal" },
            body: JSON.stringify({ device_name: deviceName, last_seen_at: new Date().toISOString(), revoked_at: null })
          }
        );
      } else {
        await dbRequest(context.env, "martator_license_devices", {
          method: "POST",
          headers: { Prefer: "return=minimal" },
          body: JSON.stringify([{
            license_id: active.id, user_id: auth.user.id, device_id: deviceId,
            device_name: deviceName, first_seen_at: new Date().toISOString(), last_seen_at: new Date().toISOString()
          }])
        });
      }
      device = { id: deviceId, name: deviceName, limit, activeDevices: activeDevices.length + (existing?.[0] ? 0 : 1) };
    }

    return json({
      valid: Boolean(active),
      plan: active?.plan || null,
      expiresAt: active?.expiresAt || null,
      device,
      licenses: licenses.map(({ id, plan, status, expiresAt, createdAt, valid }) => ({
        id, plan, status, expiresAt, createdAt, valid
      }))
    });
  } catch (error) {
    return json({ error: error.message || "Не удалось проверить доступ MARTATOR." }, 500);
  }
}
