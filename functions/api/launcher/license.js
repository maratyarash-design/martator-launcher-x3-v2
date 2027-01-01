import { authenticate, dbRequest, json } from "../../_shared/admin.js";


// Entitlements are short-lived Ed25519-signed claims bound to the account and device.
function base64UrlEncode(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/g, "");
}

function pemToBytes(pem) {
  const base64 = pem.replace("-----BEGIN PRIVATE KEY-----", "").replace("-----END PRIVATE KEY-----", "").replaceAll("\\n", "").replaceAll("\\r", "").replaceAll(" ", "");
  const binary = atob(base64);
  return Uint8Array.from(binary, character => character.charCodeAt(0));
}

async function signEntitlement(env, claims) {
  const result = await dbRequest(env, "rpc/martator_get_entitlement_signing_key", {
    method: "POST",
    body: "{}"
  });
  const privateKeyPem = typeof result === "string"
    ? result
    : result?.martator_get_entitlement_signing_key || result?.[0]?.martator_get_entitlement_signing_key;
  if (typeof privateKeyPem !== "string" || !privateKeyPem.includes("BEGIN PRIVATE KEY")) {
    throw new Error("Ключ подписи MARTATOR не настроен.");
  }
  const key = await crypto.subtle.importKey("pkcs8", pemToBytes(privateKeyPem), { name: "Ed25519" }, false, ["sign"]);
  const payload = base64UrlEncode(new TextEncoder().encode(JSON.stringify(claims)));
  const signature = await crypto.subtle.sign("Ed25519", key, new TextEncoder().encode(payload));
  return payload + "." + base64UrlEncode(new Uint8Array(signature));
}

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
      const limit = DEVICE_LIMITS[active.plan] ?? null;
      const binding = await dbRequest(context.env, "rpc/martator_bind_license_device", {
        method: "POST",
        body: JSON.stringify({
          p_license_id: active.id,
          p_user_id: auth.user.id,
          p_device_id: deviceId,
          p_device_name: deviceName,
          p_device_limit: limit
        })
      });
      if (!binding?.ok) {
        return json({
          valid: false, plan: active.plan, reason: "DEVICE_LIMIT",
          deviceLimit: limit, activeDevices: binding?.activeDevices ?? limit,
          error: "Достигнут лимит устройств для тарифа " + active.plan + "."
        }, 403);
      }
      device = { id: deviceId, name: deviceName, limit, activeDevices: binding.activeDevices };
    }

    let entitlement = null;
    if (active) {
      const issuedAt = Math.floor(now / 1000);
      const licenseExpiry = active.expiresAt ? Math.floor(Date.parse(active.expiresAt) / 1000) : null;
      const tokenExpiry = Math.min(issuedAt + 300, licenseExpiry ?? Number.MAX_SAFE_INTEGER);
      entitlement = await signEntitlement(context.env, {
        v: 1,
        sub: auth.user.id,
        licenseId: active.id,
        plan: active.plan,
        iat: issuedAt,
        exp: tokenExpiry,
        licenseExp: licenseExpiry,
        deviceId: deviceId || null,
        deviceLimit: DEVICE_LIMITS[active.plan] ?? null
      });
    }

    return json({
      valid: Boolean(active),
      plan: active?.plan || null,
      expiresAt: active?.expiresAt || null,
      device,
      entitlement,
      licenses: licenses.map(({ id, plan, status, expiresAt, createdAt, valid }) => ({
        id, plan, status, expiresAt, createdAt, valid
      }))
    });
  } catch (error) {
    return json({ error: error.message || "Не удалось проверить доступ MARTATOR." }, 500);
  }
}
