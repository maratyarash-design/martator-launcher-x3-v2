import { authenticate, dbRequest, json } from "../_shared/admin.js";

export async function onRequestGet(context) {
  const auth = await authenticate(context);
  if (auth.response) return auth.response;
  if (!context.env.SUPABASE_SERVICE_ROLE_KEY) {
    return json({ error: "Сервер истории покупок не настроен." }, 503);
  }
  try {
    const rows = await dbRequest(context.env,
      "martator_payment_orders?select=plan,amount_rub,paid_amount,status,created_at,paid_at,currency,payment_method&user_id=eq." +
      encodeURIComponent(auth.user.id) + "&status=eq.paid&order=paid_at.desc"
    );
    const deviceRows = await dbRequest(context.env,
      "martator_license_devices?select=id,license_id,device_id,device_name,first_seen_at,last_seen_at&user_id=eq." +
      encodeURIComponent(auth.user.id) + "&revoked_at=is.null&order=last_seen_at.desc"
    );
    const purchases = (rows || []).map(order => ({
      plan: order.plan,
      amount_minor: Math.round(Number(order.paid_amount ?? order.amount_rub) * 100),
      currency: order.currency === "643" ? "RUB" : (order.currency || "RUB"),
      created_at: order.paid_at || order.created_at,
      status: "Оплачено"
    }));
    const payments = (rows || []).map(order => ({
      plan: order.plan,
      amount_minor: Math.round(Number(order.paid_amount ?? order.amount_rub) * 100),
      currency: order.currency === "643" ? "RUB" : (order.currency || "RUB"),
      created_at: order.paid_at || order.created_at,
      provider: order.payment_method || "ЮMoney (способ оплаты не сохранён)",
      status: "Оплачено"
    }));
    return json({ purchases, payments, devices: deviceRows || [] });
  } catch (error) {
    return json({ error: error.message || "Не удалось загрузить историю." }, 500);
  }
}


export async function onRequestPost(context) {
  const auth = await authenticate(context);
  if (auth.response) return auth.response;
  if (!context.env.SUPABASE_SERVICE_ROLE_KEY) return json({ error: "Сервер устройств не настроен." }, 503);
  let input;
  try { input = await context.request.json(); } catch { return json({ error: "Некорректный JSON." }, 400); }
  if (input?.action !== "revoke_device" || typeof input.deviceId !== "string" ||
      !/^[a-f0-9-]{36}$/i.test(input.deviceId)) {
    return json({ error: "Некорректный запрос отключения устройства." }, 400);
  }
  try {
    const rows = await dbRequest(context.env,
      "martator_license_devices?id=eq." + encodeURIComponent(input.deviceId) +
      "&user_id=eq." + encodeURIComponent(auth.user.id) + "&revoked_at=is.null",
      {
        method: "PATCH",
        headers: { Prefer: "return=representation" },
        body: JSON.stringify({ revoked_at: new Date().toISOString() })
      }
    );
    if (!rows?.length) return json({ error: "Устройство не найдено или уже отключено." }, 404);
    return json({ success: true });
  } catch (error) {
    return json({ error: error.message || "Не удалось отключить устройство." }, 500);
  }
}
