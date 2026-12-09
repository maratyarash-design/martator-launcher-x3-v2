import { dbRequest, json, sha256 } from "../../_shared/admin.js";

function encodeRFC3986(value) {
  return encodeURIComponent(String(value)).replace(/[!'()*]/g, c => "%" + c.charCodeAt(0).toString(16).toUpperCase());
}

async function verifySignature(params, secret) {
  const supplied = params.get("sign") || "";
  if (!supplied || !secret) return false;
  const pairs = [...params.entries()]
    .filter(([key]) => key !== "sign")
    .sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0);
  const payload = pairs.map(([key, value]) => key + "=" + encodeRFC3986(value)).join("&");
  const cryptoKey = await crypto.subtle.importKey(
    "raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]
  );
  const signature = new Uint8Array(await crypto.subtle.sign("HMAC", cryptoKey, new TextEncoder().encode(payload)));
  const expected = [...signature].map(b => b.toString(16).padStart(2, "0")).join("");
  if (expected.length !== supplied.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ supplied.toLowerCase().charCodeAt(i);
  return diff === 0;
}

function createKey() {
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  const hex = [...bytes].map(value => value.toString(16).padStart(2, "0")).join("").toUpperCase();
  return "MART-" + hex.slice(0, 8) + "-" + hex.slice(8, 16) + "-" + hex.slice(16, 24);
}

export async function onRequestPost(context) {
  const { request, env } = context;
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY || !env.YOOMONEY_NOTIFICATION_SECRET) {
    return json({ error: "Платёжный сервер не настроен." }, 503);
  }
  if (request.method !== "POST") return json({ error: "Method not allowed." }, 405);
  const type = request.headers.get("content-type") || "";
  if (!type.toLowerCase().includes("application/x-www-form-urlencoded")) {
    return json({ error: "Unsupported content type." }, 415);
  }

  try {
    const contentLength = Number(request.headers.get("content-length") || 0);
    if (contentLength > 16384) return json({ error: "Notification is too large." }, 413);
    const raw = await request.text();
    if (raw.length > 16384) return json({ error: "Notification is too large." }, 413);
    const params = new URLSearchParams(raw);
    // ЮMoney's "Протестировать" ping may be completely empty; acknowledge it without processing.
    if (!params.get("operation_id") && !params.get("label") && !params.get("sign")) {
      return new Response("OK", { status: 200 });
    }
    if (!await verifySignature(params, env.YOOMONEY_NOTIFICATION_SECRET)) {
      return json({ error: "Invalid notification signature." }, 401);
    }

    // ЮMoney's test ping is intentionally acknowledged without issuing a license.
    if (params.get("test_notification") === "true" || !params.get("operation_id") || !params.get("label")) {
      return new Response("OK", { status: 200 });
    }
    if (!["p2p-incoming", "card-incoming"].includes(params.get("notification_type")) || params.get("currency") !== "643" || params.get("unaccepted") === "true") {
      return json({ error: "Payment type, currency or acceptance state is invalid." }, 400);
    }

    const orderLabel = params.get("label");
    const credited = Number(params.get("amount"));
    if (!Number.isFinite(credited) || credited <= 0) return json({ error: "Invalid credited amount." }, 400);

    const orders = await dbRequest(env,
      "martator_payment_orders?select=id,user_id,plan,amount_rub,status&label=eq." + encodeURIComponent(orderLabel) + "&limit=1"
    );
    const order = orders?.[0];
    if (!order) return json({ error: "Unknown payment label." }, 404);

    const key = createKey();
    const keyHash = await sha256(key);
    const result = await dbRequest(env, "rpc/complete_yoomoney_order", {
      method: "POST",
      body: JSON.stringify({
        p_label: orderLabel,
        p_operation_id: params.get("operation_id"),
        p_amount: credited.toFixed(2),
        p_currency: "643",
        p_key_hash: keyHash,
        p_key_plaintext: key
      })
    });
    if (result?.status === "paid" || result?.status === "already_paid") {
      const paymentMethod = params.get("notification_type") === "card-incoming" ? "Банковская карта" : "ЮMoney";
      await dbRequest(env,
        "martator_payment_orders?label=eq." + encodeURIComponent(orderLabel),
        {
          method: "PATCH",
          body: JSON.stringify({ payment_method: paymentMethod })
        }
      );
      return new Response("OK", { status: 200 });
    }
    return json({ error: "Order was not completed." }, 409);
  } catch (error) {
    return json({ error: error.message || "Notification processing failed." }, 500);
  }
}
