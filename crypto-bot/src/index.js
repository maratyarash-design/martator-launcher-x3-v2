import "dotenv/config";
import { Bot } from "grammy";
import Database from "better-sqlite3";
import { randomBytes, createHash, createHmac, timingSafeEqual, createCipheriv, createDecipheriv } from "node:crypto";
import { mnemonicNew, mnemonicToPrivateKey } from "@ton/crypto";
import { WalletContractV4 } from "@ton/ton";
import { mkdirSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import { dirname } from "node:path";

const token = process.env.BOT_TOKEN;
const admins = new Set((process.env.ADMIN_IDS || "").split(",").map(x => x.trim()).filter(Boolean));
const encodedKey = process.env.WALLET_ENCRYPTION_KEY;
if (!token || admins.size === 0 || !encodedKey) {
  throw new Error("Set BOT_TOKEN, ADMIN_IDS and WALLET_ENCRYPTION_KEY in .env");
}
if (process.env.TON_NETWORK !== "testnet") {
  throw new Error("Safety lock: this prototype supports TON testnet only.");
}
const encryptionKey = Buffer.from(encodedKey, "base64");
if (encryptionKey.length !== 32) throw new Error("WALLET_ENCRYPTION_KEY must decode to exactly 32 bytes.");

const dbPath = process.env.DATABASE_PATH || "./data/martator-wallet.sqlite";
mkdirSync(dirname(dbPath), { recursive: true });
const db = new Database(dbPath);
db.pragma("journal_mode = WAL");
db.exec(`
  CREATE TABLE IF NOT EXISTS wallets (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    telegram_user_id TEXT NOT NULL,
    address TEXT NOT NULL UNIQUE,
    encrypted_secret TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS api_keys (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    telegram_user_id TEXT NOT NULL,
    label TEXT NOT NULL,
    key_hash TEXT NOT NULL UNIQUE,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
`);

function encryptSecret(secret) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey, iv);
  const ciphertext = Buffer.concat([cipher.update(secret), cipher.final()]);
  return [iv, cipher.getAuthTag(), ciphertext].map(b => b.toString("base64")).join(".");
}
function decryptSecret(value) {
  const [iv, tag, ciphertext] = value.split(".").map(x => Buffer.from(x, "base64"));
  const decipher = createDecipheriv("aes-256-gcm", encryptionKey, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
}
function isAdmin(ctx) {
  return admins.has(String(ctx.from?.id ?? ""));
}
function requireAdmin(ctx) {
  if (!isAdmin(ctx)) {
    ctx.reply("Доступ закрыт: тестовый кошелёк MARTATOR доступен только администратору.");
    return false;
  }
  return true;
}

const bot = new Bot(token);
bot.command("start", async ctx => {
  if (!requireAdmin(ctx)) return;
  await ctx.reply(
    "MARTATOR Wallet — тестовый режим TON Testnet.\n\n" +
    "/newwallet — создать тестовый кошелёк\n" +
    "/wallets — показать адреса\n" +
    "/apikey — создать API-ключ (показывается один раз)\n" +
    "/help — помощь\n\n" +
    "Реальные деньги и mainnet отключены."
  );
});
bot.command("help", async ctx => {
  if (!requireAdmin(ctx)) return;
  await ctx.reply("Это прототип для TON Testnet. Не отправляйте сюда seed-фразы, пароли или реальные средства.");
});
bot.command("newwallet", async ctx => {
  if (!requireAdmin(ctx)) return;
  try {
    const mnemonic = await mnemonicNew(24);
    const keyPair = await mnemonicToPrivateKey(mnemonic);
    const wallet = WalletContractV4.create({ publicKey: keyPair.publicKey, workchain: 0 });
    const address = wallet.address.toString({ testOnly: true, bounceable: false });
    const secret = Buffer.concat([keyPair.secretKey, keyPair.publicKey]);
    db.prepare("INSERT INTO wallets (telegram_user_id, address, encrypted_secret) VALUES (?, ?, ?)")
      .run(String(ctx.from.id), address, encryptSecret(secret));
    await ctx.reply(
      "Создан тестовый TON-кошелёк:\n" + address +
      "\n\nСекретный материал зашифрован на сервере и не отправляется в Telegram. " +
      "Это тестовая сеть; не переводите сюда реальные средства."
    );
  } catch (error) {
    console.error("wallet creation failed", error);
    await ctx.reply("Не удалось создать тестовый кошелёк. Проверьте конфигурацию сервера.");
  }
});
bot.command("wallets", async ctx => {
  if (!requireAdmin(ctx)) return;
  const rows = db.prepare("SELECT id, address, created_at FROM wallets WHERE telegram_user_id = ? ORDER BY id DESC")
    .all(String(ctx.from.id));
  if (!rows.length) return ctx.reply("Кошельков пока нет. Используйте /newwallet.");
  await ctx.reply(rows.map(w => `#${w.id} — ${w.address}\nСоздан: ${w.created_at}`).join("\n\n"));
});
bot.command("apikey", async ctx => {
  if (!requireAdmin(ctx)) return;
  const raw = "martator_test_" + randomBytes(32).toString("hex");
  const hash = createHash("sha256").update(raw).digest("hex");
  db.prepare("INSERT INTO api_keys (telegram_user_id, label, key_hash) VALUES (?, ?, ?)")
    .run(String(ctx.from.id), "testnet prototype", hash);
  await ctx.reply(
    "Ваш тестовый API-ключ (показывается только один раз):\n\n" + raw +
    "\n\nСохраните его в менеджере секретов. Не отправляйте ключ в чаты и не добавляйте в Git."
  );
});


function verifyTelegramInitData(initData) {
  if (!initData || initData.length > 8192) return null;
  const params = new URLSearchParams(initData);
  const hash = params.get("hash");
  const authDate = Number(params.get("auth_date"));
  if (!hash || !Number.isFinite(authDate) || Math.abs(Date.now() / 1000 - authDate) > 86400) return null;
  params.delete("hash");
  const data = [...params.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => k + "=" + v).join("\\n");
  const secret = createHmac("sha256", "WebAppData").update(token).digest();
  const expected = createHmac("sha256", secret).update(data).digest("hex");
  const a = Buffer.from(hash, "hex"), b = Buffer.from(expected, "hex");
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try { return JSON.parse(params.get("user") || "null"); } catch { return null; }
}
const miniApp = readFileSync(new URL("../web/index.html", import.meta.url));
const server = createServer(async (req, res) => {
  const send = (status, body, type = "application/json; charset=utf-8") => {
    res.writeHead(status, { "Content-Type": type, "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" });
    res.end(type.startsWith("application/json") ? JSON.stringify(body) : body);
  };
  if (req.method === "GET" && (req.url === "/" || req.url === "/index.html")) return send(200, miniApp, "text/html; charset=utf-8");
  if (req.url === "/health" && req.method === "GET") return send(200, { ok: true, network: "testnet" });
  if (req.url !== "/api/wallets") return send(404, { error: "Not found" });
  const user = verifyTelegramInitData(req.headers["x-telegram-init-data"]);
  if (!user || !admins.has(String(user.id))) return send(401, { error: "Откройте приложение через Telegram под разрешённым аккаунтом." });
  if (req.method === "GET") {
    const rows = db.prepare("SELECT id, address, created_at FROM wallets WHERE telegram_user_id = ? ORDER BY id DESC").all(String(user.id));
    return send(200, { wallets: rows });
  }
  if (req.method === "POST") {
    try {
      const mnemonic = await mnemonicNew(24);
      const keyPair = await mnemonicToPrivateKey(mnemonic);
      const wallet = WalletContractV4.create({ publicKey: keyPair.publicKey, workchain: 0 });
      const address = wallet.address.toString({ testOnly: true, bounceable: false });
      const secret = Buffer.concat([keyPair.secretKey, keyPair.publicKey]);
      db.prepare("INSERT INTO wallets (telegram_user_id, address, encrypted_secret) VALUES (?, ?, ?)").run(String(user.id), address, encryptSecret(secret));
      return send(201, { address });
    } catch (error) {
      console.error("mini app wallet creation failed", error);
      return send(500, { error: "Не удалось создать тестовый кошелёк." });
    }
  }
  return send(405, { error: "Method not allowed" });
});
server.listen(Number(process.env.PORT || 3000), "0.0.0.0");

bot.catch(error => console.error("Telegram bot error", error));
await bot.api.setChatMenuButton({ menu_button: { type: "web_app", text: "Открыть кошелёк", web_app: { url: "https://martator-wallet-bot-production.up.railway.app/" } } });
await bot.start();
