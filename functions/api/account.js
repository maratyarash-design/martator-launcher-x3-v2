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
    return json({ purchases, payments, devices: [] });
  } catch (error) {
    return json({ error: error.message || "Не удалось загрузить историю." }, 500);
  }
}
