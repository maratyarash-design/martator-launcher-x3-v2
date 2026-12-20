import { authenticate, dbRequest, json } from "../_shared/admin.js";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const query = values => new URLSearchParams(values).toString();

const isRecent = value => {
  if (!value) return false;
  const timestamp = Date.parse(value);
  const age = Date.now() - timestamp;
  return Number.isFinite(timestamp) && age >= 0 && age <= 120000;
};
const isOnline = profile => isRecent(profile?.last_seen_at);
const isPlaying = profile => isRecent(profile?.last_game_seen_at);

async function profilesFor(env, ids) {
  const unique = [...new Set(ids.filter(Boolean))];
  if (!unique.length) return {};
  const rows = await dbRequest(env, "profiles?select=id,display_name,avatar_url,last_seen_at,last_game_seen_at&id=in.(" + unique.join(",") + ")");
  return Object.fromEntries((rows || []).map(p => [p.id, { ...p, is_online: isOnline(p), is_playing: isPlaying(p) }]));
}

export async function onRequestGet(context) {
  const auth = await authenticate(context);
  if (auth.response) return auth.response;
  if (!context.env.SUPABASE_SERVICE_ROLE_KEY) return json({ error: "Сервер друзей не настроен." }, 503);
  try {
    const userId = auth.user.id;
    const url = new URL(context.request.url);
    const profileId = url.searchParams.get("profile") || "";
    if (profileId) {
      if (!UUID.test(profileId)) return json({ error: "Профиль не найден." }, 400);
      const rows = await dbRequest(context.env,
        "profiles?select=id,display_name,avatar_url,banner_url,last_seen_at,playtime_seconds&id=eq." + profileId + "&limit=1");
      if (!rows?.length) return json({ error: "Профиль не найден." }, 404);
      const profile = rows[0];
      return json({ profile: {
        id: profile.id,
        display_name: profile.display_name || "Игрок MARTATOR",
        avatar_url: profile.avatar_url || null,
        banner_url: profile.banner_url || null,
        playtime_seconds: Number(profile.playtime_seconds || 0),
        is_online: isOnline(profile)
      }});
    }
    const code = (url.searchParams.get("code") || "").trim().toUpperCase().replace(/[^A-Z0-9-]/g, "").slice(0, 20);
    const term = (url.searchParams.get("q") || "").trim().slice(0, 60);
    const edges = await dbRequest(context.env,
      "martator_friendships?select=id,requester_id,addressee_id,status,created_at&or=(requester_id.eq." +
      userId + ",addressee_id.eq." + userId + ")&order=created_at.desc");
    const relatedIds = (edges || []).flatMap(e => [e.requester_id, e.addressee_id]);
    const searchRows = code
      ? await dbRequest(context.env, "profiles?" + query({ select: "id,display_name,avatar_url,friend_code,last_seen_at", friend_code: "eq." + code, id: "neq." + userId, limit: "1" }))
      : term.length >= 2
        ? await dbRequest(context.env, "profiles?" + query({ select: "id,display_name,avatar_url,friend_code,last_seen_at", display_name: "ilike.*" + term.replace(/[,*()]/g, " ") + "*", id: "neq." + userId, order: "display_name.asc", limit: "12" }))
        : [];
    const searchIds = (searchRows || []).map(p => p.id);
    const profiles = await profilesFor(context.env, [...relatedIds, ...searchIds]);
    const mapped = (edges || []).map(e => ({
      id: e.id, status: e.status, createdAt: e.created_at,
      user: profiles[e.requester_id === userId ? e.addressee_id : e.requester_id] || null,
      direction: e.requester_id === userId ? "outgoing" : "incoming"
    })).filter(e => e.user);
    const friends = mapped.filter(e => e.status === "accepted");
    const friendIds = friends.map(e => e.user?.id).filter(Boolean);
    if (friendIds.length) {
      try {
        const sessions = await dbRequest(context.env,
          "martator_game_sessions?select=host_id&host_id=in.(" + friendIds.join(",") +
          ")&status=eq.active&expires_at=gt." + encodeURIComponent(new Date().toISOString()));
        for (const session of sessions || []) {
          if (profiles[session.host_id]) profiles[session.host_id].is_playing_world = true;
        }
      } catch {
        // Keep the existing friends list available until the game-invitation SQL migration is applied.
      }
    }
    const incoming = mapped.filter(e => e.status === "pending" && e.direction === "incoming");
    const outgoing = mapped.filter(e => e.status === "pending" && e.direction === "outgoing");
    const linked = new Set((edges || []).flatMap(e => [e.requester_id, e.addressee_id]));
    const search = (searchRows || []).map(p => ({
      ...p, is_online: isOnline(p), relation: linked.has(p.id)
        ? (mapped.find(e => e.user?.id === p.id)?.status === "accepted" ? "friend" : "pending")
        : "none"
    }));
    const ownRows = await dbRequest(context.env, "profiles?select=friend_code&id=eq." + userId + "&limit=1");
    return json({ friends, incoming, outgoing, search, friendCode: ownRows?.[0]?.friend_code || null });
  } catch (error) {
    return json({ error: error.message || "Не удалось загрузить друзей." }, 500);
  }
}

export async function onRequestPost(context) {
  const auth = await authenticate(context);
  if (auth.response) return auth.response;
  if (!context.env.SUPABASE_SERVICE_ROLE_KEY) return json({ error: "Сервер друзей не настроен." }, 503);
  let input;
  try { input = await context.request.json(); } catch { return json({ error: "Некорректный JSON." }, 400); }
  const userId = auth.user.id;
  try {
    if (input.action === "heartbeat") {
      await dbRequest(context.env, "profiles?id=eq." + userId, {
        method: "PATCH",
        headers: { Prefer: "return=minimal" },
        body: JSON.stringify({ last_seen_at: new Date().toISOString() })
      });
      return json({ success: true });
    }
    // Called by the desktop launcher only while a Minecraft process is running.
    if (input.action === "game-heartbeat" || input.action === "game-stop") {
      const now = new Date();
      const rows = await dbRequest(context.env,
        "profiles?select=playtime_seconds,last_game_seen_at&id=eq." + userId + "&limit=1");
      const previous = rows?.[0]?.last_game_seen_at ? Date.parse(rows[0].last_game_seen_at) : NaN;
      const elapsed = Number.isFinite(previous) ? Math.floor((now.getTime() - previous) / 1000) : 0;
      const credited = elapsed > 0 && elapsed <= 180 ? Math.min(elapsed, 90) : 0;
      const total = Math.max(0, Number(rows?.[0]?.playtime_seconds || 0)) + credited;
      await dbRequest(context.env, "profiles?id=eq." + userId, {
        method: "PATCH",
        headers: { Prefer: "return=minimal" },
        body: JSON.stringify({
          playtime_seconds: total,
          last_game_seen_at: input.action === "game-stop" ? null : now.toISOString()
        })
      });
      return json({ success: true, added_seconds: credited, playtime_seconds: total, playing: input.action !== "game-stop" });
    }
    if (input.action === "send") {
      const targetId = String(input.targetId || "");
      if (!UUID.test(targetId) || targetId === userId) return json({ error: "Выбери корректный аккаунт." }, 400);
      const target = await dbRequest(context.env, "profiles?select=id&id=eq." + targetId + "&limit=1");
      if (!target?.length) return json({ error: "Пользователь не найден." }, 404);
      const existing = await dbRequest(context.env,
        "martator_friendships?select=id,status,requester_id,addressee_id&or=(and(requester_id.eq." +
        userId + ",addressee_id.eq." + targetId + "),and(requester_id.eq." + targetId + ",addressee_id.eq." + userId + "))&limit=1");
      if (existing?.length) {
        if (existing[0].status === "accepted") return json({ error: "Вы уже друзья." }, 409);
        if (existing[0].requester_id === userId) return json({ error: "Заявка уже отправлена." }, 409);
        return json({ error: "Этот пользователь уже отправил тебе заявку. Прими её во входящих." }, 409);
      }
      const created = await dbRequest(context.env, "martator_friendships", {
        method: "POST",
        headers: { Prefer: "return=representation" },
        body: JSON.stringify({ requester_id: userId, addressee_id: targetId, status: "pending" })
      });
      return json({ success: true, request: created?.[0] || null });
    }
    const edgeId = String(input.id || "");
    if (!UUID.test(edgeId)) return json({ error: "Заявка не найдена." }, 400);
    if (input.action === "accept") {
      const updated = await dbRequest(context.env,
        "martator_friendships?id=eq." + edgeId + "&addressee_id=eq." + userId + "&status=eq.pending",
        { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ status: "accepted" }) });
      if (!updated?.length) return json({ error: "Заявка не найдена или уже обработана." }, 404);
      return json({ success: true });
    }
    if (input.action === "decline" || input.action === "remove") {
      const filter = input.action === "decline"
        ? "id=eq." + edgeId + "&addressee_id=eq." + userId + "&status=eq.pending"
        : "id=eq." + edgeId + "&or=(requester_id.eq." + userId + ",addressee_id.eq." + userId + ")";
      const removed = await dbRequest(context.env, "martator_friendships?" + filter, {
        method: "DELETE", headers: { Prefer: "return=representation" }
      });
      if (!removed?.length) return json({ error: "Запись не найдена." }, 404);
      return json({ success: true });
    }
    return json({ error: "Неизвестное действие." }, 400);
  } catch (error) {
    return json({ error: error.message || "Не удалось выполнить действие." }, 500);
  }
}
