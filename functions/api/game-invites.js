import { authenticate, dbRequest, json } from "../_shared/admin.js";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const iso = value => new Date(value).toISOString();
const activeFilter = "status=eq.active&expires_at=gt." + encodeURIComponent(new Date().toISOString());

async function areFriends(env, a, b) {
  const rows = await dbRequest(env,
    "martator_friendships?select=id&status=eq.accepted&or=(and(requester_id.eq." + a +
    ",addressee_id.eq." + b + "),and(requester_id.eq." + b + ",addressee_id.eq." + a + "))&limit=1");
  return !!rows?.length;
}

function safeAddress(value) {
  const address = String(value || "").trim().toLowerCase();
  // Only short-lived e4mc relay addresses are accepted; never store local/private LAN endpoints.
  const match = address.match(/^([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.e4mc\.link)(?::(\d{1,5}))?$/);
  if (!match) return null;
  const port = match[2] ? Number(match[2]) : 25565;
  if (!Number.isInteger(port) || port < 1 || port > 65535) return null;
  return match[1] + ":" + port;
}

async function isStableMinecraftRelease(version) {
  const response = await fetch("https://piston-meta.mojang.com/mc/game/version_manifest_v2.json", {
    headers: { "Accept": "application/json" }
  });
  if (!response.ok) throw new Error("Не удалось проверить стабильную версию Minecraft.");
  const manifest = await response.json();
  return Array.isArray(manifest.versions) && manifest.versions.some(item => item.id === version && item.type === "release");
}

async function currentSession(env, userId) {
  const rows = await dbRequest(env,
    "martator_game_sessions?select=id,host_id,minecraft_version,loader,status,expires_at,updated_at&host_id=eq." +
    userId + "&status=eq.active&expires_at=gt." + encodeURIComponent(new Date().toISOString()) +
    "&order=updated_at.desc&limit=1");
  return rows?.[0] || null;
}

export async function onRequestGet(context) {
  const auth = await authenticate(context);
  if (auth.response) return auth.response;
  if (!context.env.SUPABASE_SERVICE_ROLE_KEY) return json({ error: "Сервер приглашений не настроен." }, 503);
  try {
    const userId = auth.user.id;
    const [incoming, ownSession] = await Promise.all([
      dbRequest(context.env,
        "martator_game_invites?select=id,session_id,sender_id,recipient_id,status,created_at,expires_at&recipient_id=eq." +
        userId + "&status=eq.pending&expires_at=gt." + encodeURIComponent(new Date().toISOString()) +
        "&order=created_at.desc"),
      currentSession(context.env, userId)
    ]);
    const senderIds = [...new Set((incoming || []).map(x => x.sender_id))];
    let senders = {};
    if (senderIds.length) {
      const rows = await dbRequest(context.env,
        "profiles?select=id,display_name,avatar_url&id=in.(" + senderIds.join(",") + ")");
      senders = Object.fromEntries((rows || []).map(p => [p.id, p]));
    }
    const invites = [];
    for (const invite of incoming || []) {
      const sessionRows = await dbRequest(context.env,
        "martator_game_sessions?select=id,minecraft_version,loader,expires_at,status&id=eq." +
        invite.session_id + "&status=eq.active&expires_at=gt." + encodeURIComponent(new Date().toISOString()) + "&limit=1");
      if (sessionRows?.length && await areFriends(context.env, invite.sender_id, userId)) {
        invites.push({ ...invite, sender: senders[invite.sender_id] || null, session: sessionRows[0] });
      }
    }
    return json({ invites, ownSession: ownSession ? {
      id: ownSession.id, minecraft_version: ownSession.minecraft_version,
      loader: ownSession.loader, expires_at: ownSession.expires_at
    } : null });
  } catch (error) {
    return json({ error: error.message || "Не удалось загрузить приглашения." }, 500);
  }
}

export async function onRequestPost(context) {
  const auth = await authenticate(context);
  if (auth.response) return auth.response;
  if (!context.env.SUPABASE_SERVICE_ROLE_KEY) return json({ error: "Сервер приглашений не настроен." }, 503);
  let input;
  try { input = await context.request.json(); } catch { return json({ error: "Некорректный JSON." }, 400); }
  const userId = auth.user.id;
  try {
    if (input.action === "start-session") {
      const address = safeAddress(input.address);
      if (!address) return json({ error: "Укажи действующий адрес e4mc вида имя.e4mc.link:25565." }, 400);
      const version = String(input.minecraftVersion || "");
      if (!/^\d{1,2}\.\d{1,2}(?:\.\d{1,2})?$/.test(version)) return json({ error: "Укажи корректную стабильную версию Minecraft." }, 400);
      if (!await isStableMinecraftRelease(version)) return json({ error: "Эта версия Minecraft не является стабильным релизом." }, 400);
      const loader = String(input.loader || "").toLowerCase();
      if (!["fabric", "forge", "neoforge", "quilt"].includes(loader)) return json({ error: "Неподдерживаемый загрузчик Minecraft." }, 400);
      const compatibilityUrl = "https://api.modrinth.com/v2/project/qANg5Jrr/version?" + new URLSearchParams({ game_versions: JSON.stringify([version]), loaders: JSON.stringify([loader]), include_changelog: "false" });
      const compatibilityResponse = await fetch(compatibilityUrl, { headers: { "User-Agent": "MARTATOR-Launcher-X3/0.1.0", "Accept": "application/json" } });
      if (!compatibilityResponse.ok) return json({ error: "Не удалось проверить совместимость e4mc. Попробуй позже." }, 503);
      const compatibleVersions = await compatibilityResponse.json();
      if (!Array.isArray(compatibleVersions) || !compatibleVersions.some(item => (item.game_versions || []).includes(version) && (item.loaders || []).includes(loader))) {
        return json({ error: "Для Minecraft " + version + " / " + loader + " нет опубликованной совместимой версии e4mc." }, 400);
      }
      const existing = await currentSession(context.env, userId);
      if (existing) {
        await dbRequest(context.env, "martator_game_sessions?id=eq." + existing.id, {
          method: "PATCH", headers: { Prefer: "return=representation" },
          body: JSON.stringify({ join_address: address, minecraft_version: version, loader, updated_at: new Date().toISOString(), expires_at: iso(Date.now() + 120000) })
        });
        return json({ success: true, sessionId: existing.id, expiresInSeconds: 120 });
      }
      const created = await dbRequest(context.env, "martator_game_sessions", {
        method: "POST", headers: { Prefer: "return=representation" },
        body: JSON.stringify({ host_id: userId, join_address: address, minecraft_version: version, loader, status: "active", expires_at: iso(Date.now() + 120000) })
      });
      return json({ success: true, sessionId: created?.[0]?.id || null, expiresInSeconds: 120 });
    }
    if (input.action === "heartbeat") {
      const session = await currentSession(context.env, userId);
      if (!session) return json({ error: "Активный мир не найден." }, 404);
      await dbRequest(context.env, "martator_game_sessions?id=eq." + session.id, {
        method: "PATCH", headers: { Prefer: "return=minimal" },
        body: JSON.stringify({ updated_at: new Date().toISOString(), expires_at: iso(Date.now() + 120000) })
      });
      return json({ success: true, expiresInSeconds: 120 });
    }
    if (input.action === "end-session") {
      const session = await currentSession(context.env, userId);
      if (session) {
        await dbRequest(context.env, "martator_game_sessions?id=eq." + session.id, {
          method: "PATCH", headers: { Prefer: "return=minimal" },
          body: JSON.stringify({ status: "closed", join_address: null, expires_at: new Date().toISOString() })
        });
        await dbRequest(context.env, "martator_game_invites?session_id=eq." + session.id + "&status=eq.pending", {
          method: "PATCH", headers: { Prefer: "return=minimal" },
          body: JSON.stringify({ status: "expired" })
        });
      }
      return json({ success: true });
    }
    if (input.action === "invite") {
      const targetId = String(input.targetId || "");
      if (!UUID.test(targetId) || targetId === userId) return json({ error: "Некорректный получатель." }, 400);
      const session = await currentSession(context.env, userId);
      if (!session) return json({ error: "Сначала открой мир для друзей в лаунчере." }, 409);
      if (!await areFriends(context.env, userId, targetId)) return json({ error: "Приглашать можно только подтверждённых друзей." }, 403);
      const duplicate = await dbRequest(context.env,
        "martator_game_invites?select=id&session_id=eq." + session.id + "&recipient_id=eq." + targetId + "&status=eq.pending&expires_at=gt." +
        encodeURIComponent(new Date().toISOString()) + "&limit=1");
      if (duplicate?.length) return json({ error: "Приглашение уже отправлено." }, 409);
      const created = await dbRequest(context.env, "martator_game_invites", {
        method: "POST", headers: { Prefer: "return=representation" },
        body: JSON.stringify({ session_id: session.id, sender_id: userId, recipient_id: targetId, status: "pending", expires_at: iso(Date.now() + 120000) })
      });
      return json({ success: true, inviteId: created?.[0]?.id || null });
    }
    if (input.action === "decline" || input.action === "accept") {
      const inviteId = String(input.inviteId || "");
      if (!UUID.test(inviteId)) return json({ error: "Приглашение не найдено." }, 400);
      const rows = await dbRequest(context.env,
        "martator_game_invites?select=id,session_id,sender_id,recipient_id,status,expires_at&id=eq." + inviteId +
        "&recipient_id=eq." + userId + "&status=eq.pending&expires_at=gt." + encodeURIComponent(new Date().toISOString()) + "&limit=1");
      const invite = rows?.[0];
      if (!invite || !await areFriends(context.env, invite.sender_id, userId)) return json({ error: "Приглашение истекло или больше недоступно." }, 404);
      const sessions = await dbRequest(context.env,
        "martator_game_sessions?select=id,join_address,minecraft_version,loader,status,expires_at&id=eq." +
        invite.session_id + "&host_id=eq." + invite.sender_id + "&status=eq.active&expires_at=gt." +
        encodeURIComponent(new Date().toISOString()) + "&limit=1");
      const session = sessions?.[0];
      if (!session) return json({ error: "Мир уже закрыт." }, 410);
      await dbRequest(context.env, "martator_game_invites?id=eq." + inviteId + "&recipient_id=eq." + userId + "&status=eq.pending", {
        method: "PATCH", headers: { Prefer: "return=minimal" },
        body: JSON.stringify({ status: input.action === "accept" ? "accepted" : "declined" })
      });
      if (input.action === "decline") return json({ success: true });
      // The private relay address is returned only to the invited friend after an authenticated accept.
      return json({ success: true, connection: {
        address: session.join_address,
        minecraftVersion: session.minecraft_version,
        loader: session.loader
      }});
    }
    return json({ error: "Неизвестное действие." }, 400);
  } catch (error) {
    return json({ error: error.message || "Не удалось обработать приглашение." }, 500);
  }
}
