import { authenticate, dbRequest, json } from "../../_shared/admin.js";

const PLANS = {
  START: { amount: 99, durationDays: 30 },
  PRO: { amount: 320, durationDays: 150 },
  LIFETIME: { amount: 950, durationDays: null }
};

export async function onRequestPost(context) {
  const auth = await authenticate(context);
  if (auth.response) return auth.response;
  const { env } = context;
  if (!env.SUPABASE_SERVICE_ROLE_KEY) {
    return json({ error: "Платёжный сервер ещё не настроен." }, 503);
  }
  let input;
  try { input = await context.request.json(); }
  catch { return json({ error: "Некорректный JSON." }, 400); }

  const plan = String(input.plan || "").toUpperCase();
  const paymentMethod = String(input.payment_method || "yoomoney").toLowerCase();
  const pricing = PLANS[plan];
  if (!pricing) return json({ error: "Доступны тарифы START, PRO и LIFETIME." }, 400);
  if (paymentMethod !== "yoomoney") return json({ error: "Доступны только ЮMoney и банковская карта." }, 400);
  if (!env.YOOMONEY_WALLET_NUMBER) return json({ error: "Оплата ЮMoney пока не настроена." }, 503);

  try {
    const label = "MARTATOR-" + crypto.randomUUID().replace(/-/g, "");
    const rows = await dbRequest(env, "martator_payment_orders", {
      method: "POST",
      headers: { Prefer: "return=representation" },
      body: JSON.stringify([{
        user_id: auth.user.id,
        label,
        plan,
        amount_rub: pricing.amount,
        status: "pending"
      }])
    });
    if (!rows?.[0]) throw new Error("Не удалось создать заказ.");
    return json({
      order: { id: rows[0].id, label, plan, amount: pricing.amount },
      payment: {
        action: "https://yoomoney.ru/quickpay/confirm",
        receiver: env.YOOMONEY_WALLET_NUMBER,
        "quickpay-form": "button",
        paymentType: "AC",
        sum: String(pricing.amount),
        label,
        successURL: "https://martator-launcher-x3-v2.pages.dev/account.html?payment=" + encodeURIComponent(label)
      }
    }, 201);
  } catch (error) {
    return json({ error: error.message || "Не удалось создать заказ." }, 500);
  }
}
