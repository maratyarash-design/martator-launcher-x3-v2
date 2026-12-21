import { requireOwner, dbRequest, json } from "../../_shared/admin.js";

const normalizeEmail = value => String(value || "").trim().toLowerCase();
const validEmail = value => value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);

async function findAuthUser(env, email) {
  const url = String(env.SUPABASE_URL || "").replace(/\/+$/, "");
  const endpoint = url + "/auth/v1/admin/users?filter=" + encodeURIComponent(email) + "&page=1&per_page=50";
  const response = await fetch(endpoint, {
    headers: {
      apikey: env.SUPABASE_SERVICE_ROLE_KEY,
      Authorization: "Bearer " + env.SUPABASE_SERVICE_ROLE_KEY
    },
    signal: AbortSignal.timeout(10000)
  });
  if (!response.ok) throw new Error("Не удалось найти пользователя в Supabase Auth.");
  const data = await response.json();
  const users = Array.isArray(data?.users) ? data.users : [];
  return users.find(user => normalizeEmail(user.email) === email) || null;
}

export async function onRequestGet(context) {
  const auth = await requireOwner(context);
  if (auth.response) return auth.response;
  try {
    const rows = await dbRequest(auth.env, "martator_account_blocks?select=user_id,email,reason,blocked_at&order=blocked_at.desc");
    return json({ accounts: Array.isArray(rows) ? rows : [] });
  } catch (error) {
    return json({ error: error.message || "Не удалось загрузить блокировки." }, 500);
  }
}

export async function onRequestPost(context) {
  const auth = await requireOwner(context);
  if (auth.response) return auth.response;
  let input;
  try { input = await context.request.json(); } catch { return json({ error: "Некорректный JSON." }, 400); }

  const email = normalizeEmail(input.email);
  if (!validEmail(email)) return json({ error: "Укажи корректный email аккаунта." }, 400);
  if (input.action !== "block" && input.action !== "unblock") return json({ error: "Неизвестное действие." }, 400);

  try {
    if (input.action === "block") {
      const user = await findAuthUser(auth.env, email);
      if (!user?.id) return json({ error: "Аккаунт с таким email не найден в Supabase Auth." }, 404);
      if (user.id === auth.user.id) return json({ error: "Нельзя заблокировать собственный аккаунт владельца." }, 400);
      const rows = await dbRequest(auth.env, "martator_account_blocks?on_conflict=user_id", {
        method: "POST",
        headers: { Prefer: "resolution=merge-duplicates,return=representation" },
        body: JSON.stringify([{ user_id: user.id, email, reason: String(input.reason || "").trim().slice(0, 300) || null, blocked_by: auth.user.id }])
      });
      return json({ success: true, action: "blocked", account: rows?.[0] || { user_id: user.id, email } });
    }

    const existing = await dbRequest(auth.env, "martator_account_blocks?select=user_id,email&email=ilike." + encodeURIComponent(email));
    if (!existing?.length) return json({ success: true, action: "already_unblocked" });
    await dbRequest(auth.env, "martator_account_blocks?user_id=eq." + encodeURIComponent(existing[0].user_id), {
      method: "DELETE",
      headers: { Prefer: "return=minimal" }
    });
    return json({ success: true, action: "unblocked", email });
  } catch (error) {
    return json({ error: error.message || "Не удалось изменить блокировку." }, 500);
  }
}
