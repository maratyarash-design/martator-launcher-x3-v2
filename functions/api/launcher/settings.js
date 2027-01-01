import { authenticate, dbRequest, json } from "../../_shared/admin.js";

const ENUMS = {
  performance: ["fps", "ultra", "balanced", "latency", "clean", "cinematic", "custom", "competitive"],
  graphics: ["fast", "fancy"],
  particles: ["all", "decreased", "minimal"],
  animations: ["all", "reduced"],
  chunkLoading: ["low", "balanced", "fast"],
  clouds: ["off", "fast", "fancy"]
};

function validateSettings(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const allowed = new Set([
    "performance", "renderDistance", "graphics", "simulationDistance",
    "fpsLimit", "vsync", "particles", "animations", "chunkLoading", "clouds"
  ]);
  if (Object.keys(input).some(key => !allowed.has(key))) return null;
  const output = {};
  for (const [key, values] of Object.entries(ENUMS)) {
    if (input[key] !== undefined) {
      if (!values.includes(input[key])) return null;
      output[key] = input[key];
    }
  }
  for (const key of ["renderDistance", "simulationDistance"]) {
    if (input[key] !== undefined) {
      if (!Number.isInteger(input[key]) || input[key] < 2 || input[key] > 32) return null;
      output[key] = input[key];
    }
  }
  if (input.fpsLimit !== undefined) {
    if (!Number.isInteger(input.fpsLimit) || input.fpsLimit < 30 || input.fpsLimit > 260) return null;
    output.fpsLimit = input.fpsLimit;
  }
  if (input.vsync !== undefined) {
    if (typeof input.vsync !== "boolean") return null;
    output.vsync = input.vsync;
  }
  if (Object.keys(output).length === 0) return null;
  return output;
}

export async function onRequestGet(context) {
  const auth = await authenticate(context);
  if (auth.response) return auth.response;
  if (!context.env.SUPABASE_SERVICE_ROLE_KEY) return json({ error: "Облачная синхронизация не настроена." }, 503);
  try {
    const rows = await dbRequest(context.env,
      "martator_launcher_settings?select=settings,updated_at&user_id=eq." + encodeURIComponent(auth.user.id) + "&limit=1");
    return json({ settings: rows?.[0]?.settings || null, updatedAt: rows?.[0]?.updated_at || null });
  } catch (error) {
    return json({ error: error.message || "Не удалось получить настройки из MARTATOR Cloud." }, 500);
  }
}

export async function onRequestPut(context) {
  const auth = await authenticate(context);
  if (auth.response) return auth.response;
  if (!context.env.SUPABASE_SERVICE_ROLE_KEY) return json({ error: "Облачная синхронизация не настроена." }, 503);
  let input;
  try { input = await context.request.json(); } catch { return json({ error: "Некорректный JSON." }, 400); }
  const settings = validateSettings(input?.settings);
  if (!settings) return json({ error: "Настройки содержат недопустимые или некорректные значения." }, 400);
  try {
    const rows = await dbRequest(context.env,
      "martator_launcher_settings?on_conflict=user_id",
      {
        method: "POST",
        headers: { Prefer: "resolution=merge-duplicates,return=representation" },
        body: JSON.stringify({ user_id: auth.user.id, settings, updated_at: new Date().toISOString() })
      });
    const row = rows?.[0];
    return json({ success: true, settings: row?.settings || settings, updatedAt: row?.updated_at || new Date().toISOString() });
  } catch (error) {
    return json({ error: error.message || "Не удалось сохранить настройки в MARTATOR Cloud." }, 500);
  }
}
