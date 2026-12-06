import { authenticate, dbRequest, json } from "../../_shared/admin.js";

export async function onRequestGet(context) {
  const auth = await authenticate(context);
  if (auth.response) return auth.response;
  if (!context.env.SUPABASE_SERVICE_ROLE_KEY) return json({ error: "Сервер платежей не настроен." }, 503);
  const label = new URL(context.request.url).searchParams.get("label") || "";
  if (!/^MARTATOR-[A-F0-9]{32}$/.test(label)) return json({ error: "Некорректный номер заказа." }, 400);
  try {
    const rows = await dbRequest(context.env,
      "martator_payment_orders?select=label,plan,amount_rub,status,license_key,paid_at&user_id=eq." +
      encodeURIComponent(auth.user.id) + "&label=eq." + encodeURIComponent(label) + "&limit=1"
    );
    const order = rows?.[0];
    if (!order) return json({ error: "Заказ не найден." }, 404);
    return json({
      order: {
        label: order.label,
        plan: order.plan,
        amount: Number(order.amount_rub),
        status: order.status,
        licenseKey: order.status === "paid" ? order.license_key : null,
        paidAt: order.paid_at
      }
    });
  } catch (error) {
    return json({ error: error.message || "Не удалось получить заказ." }, 500);
  }
}
