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
  if (paymentMethod === "ton" || paymentMethod === "usdt") {
    if (!env.CRYPTO_PAY_API_TOKEN) return json({ error: "Криптооплата пока не настроена: отсутствует токен Crypto Pay." }, 503);
    try {
      let label = String(input.order_label || "");
      let order;
      if (label) {
        const existing = await dbRequest(env, "martator_payment_orders?select=id,user_id,plan,amount_rub,status&label=eq." + encodeURIComponent(label) + "&user_id=eq." + encodeURIComponent(auth.user.id) + "&limit=1");
        order = existing?.[0];
        if (!order || order.status !== "pending" || order.plan !== plan || Number(order.amount_rub) !== pricing.amount) throw new Error("Заказ не найден или уже обработан.");
      } else {
        label = "MARTATOR-" + crypto.randomUUID().replace(/-/g, "");
        const rows = await dbRequest(env, "martator_payment_orders", {
          method: "POST", headers: { Prefer: "return=representation" },
          body: JSON.stringify([{ user_id: auth.user.id, label, plan, amount_rub: pricing.amount, status: "pending" }])
        });
        order = rows?.[0];
      }
      if (!order) throw new Error("Не удалось создать заказ.");
      const asset = paymentMethod === "ton" ? "TON" : "USDT";
      const response = await fetch("https://pay.crypt.bot/api/createInvoice", {
        method: "POST",
        headers: { "Crypto-Pay-API-Token": env.CRYPTO_PAY_API_TOKEN, "Content-Type": "application/json" },
        body: JSON.stringify({
          currency_type: "fiat", fiat: "RUB", amount: String(pricing.amount),
          accepted_assets: asset, description: "MARTATOR LAUNCHER X3 — " + plan,
          payload: label, expires_in: 3600, allow_comments: false, allow_anonymous: false
        })
      });
      const invoice = await response.json();
      if (!response.ok || !invoice.ok || !invoice.result?.bot_invoice_url) {
        throw new Error(invoice.error?.name || "Crypto Pay не смог создать счёт.");
      }
      await dbRequest(env, "martator_payment_orders?label=eq." + encodeURIComponent(label), {
        method: "PATCH", body: JSON.stringify({ crypto_invoice_id: String(invoice.result.invoice_id), payment_method: asset })
      });
      return json({ order: { id: order.id, label, plan, amount: pricing.amount }, payment: { provider: "crypto", asset, url: invoice.result.bot_invoice_url } }, 201);
    } catch (error) {
      return json({ error: error.message || "Не удалось создать криптосчёт." }, 502);
    }
  }
  if (paymentMethod !== "yoomoney") return json({ error: "Неизвестный способ оплаты." }, 400);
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
