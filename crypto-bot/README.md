# MARTATOR Crypto Bot — testnet prototype

This is an isolated Telegram bot prototype for **TON Testnet only**. Mainnet and real-money payments are intentionally disabled. It is not a production custodial wallet or payment processor.

## Features
- Admin-only Telegram commands.
- Creates TON Testnet wallet addresses.
- Encrypts wallet secret material at rest with AES-256-GCM.
- Creates random test API keys and stores only SHA-256 hashes.
- SQLite local storage.

## Requirements
- Node.js 20+
- A Telegram bot token from [@BotFather](https://t.me/BotFather)
- Your Telegram numeric user ID
- A 32-byte encryption key

## Setup
1. Copy `.env.example` to `.env`.
2. Fill `BOT_TOKEN` and `ADMIN_IDS`.
3. Generate an encryption key: `openssl rand -base64 32`.
4. Put the result in `WALLET_ENCRYPTION_KEY`.
5. Keep `TON_NETWORK=testnet`.
6. Run `npm install`, then `npm start`.

## Commands
- `/start` — show commands
- `/newwallet` — create a testnet wallet
- `/wallets` — list your testnet addresses
- `/apikey` — issue a test API key (shown once)
- `/help` — safety information

## Security boundaries
- Never commit `.env`, the SQLite database, seed phrases, private keys, or API keys.
- Do not send secrets to Telegram or support chats.
- The encryption key must be stored separately from the database, ideally in a managed secret store.
- Backups must be encrypted and access-controlled.
- This prototype does not implement deposits, withdrawals, balances, USDT jetton handling, payment confirmations, or production API endpoints.
- Do not switch to mainnet or accept customer funds. A real custodial service requires a professionally reviewed threat model, operational controls, and appropriate legal/regulatory approval by an eligible adult operator.

## Next engineering steps
1. Add automated tests and dependency/security scanning.
2. Add a read-only testnet balance and transaction indexer.
3. Add a separately authenticated test API with rate limits and audit logs.
4. Only after independent security and legal review, assess whether any production custody model is appropriate.
