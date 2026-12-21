/* MARTATOR TON Connect: wallet connection only. No payments or transaction requests. */
(() => {
  const onReady = () => {
    const buttonRoot = document.getElementById("tonConnectButton");
    if (!buttonRoot) return;
    const status = document.getElementById("tonWalletStatus");
    const address = document.getElementById("tonWalletAddress");
    const disconnect = document.getElementById("tonDisconnect");
    const setStatus = (message, kind = "") => {
      status.textContent = message;
      status.classList.toggle("is-connected", kind === "connected");
      status.classList.toggle("is-error", kind === "error");
    };
    if (!window.TON_CONNECT_UI?.TonConnectUI) {
      setStatus("Не удалось загрузить TON Connect. Обнови страницу или попробуй позже.", "error");
      return;
    }
    try {
      const tonConnect = new window.TON_CONNECT_UI.TonConnectUI({
        manifestUrl: "https://martator-launcher-x3-v2.pages.dev/tonconnect-manifest.json",
        buttonRootId: "tonConnectButton"
      });
      tonConnect.uiOptions = {
        language: "ru",
        uiPreferences: { theme: "DARK" }
      };
      tonConnect.onStatusChange(wallet => {
        if (!wallet?.account?.address) {
          address.hidden = true;
          address.textContent = "";
          disconnect.hidden = true;
          setStatus("Кошелёк не подключён.");
          return;
        }
        const rawAddress = wallet.account.address;
        let friendlyAddress = rawAddress;
        try {
          if (window.TON_CONNECT_UI.toUserFriendlyAddress) {
            friendlyAddress = window.TON_CONNECT_UI.toUserFriendlyAddress(rawAddress);
          }
        } catch (_) {}
        const network = wallet.account.chain === "-239" ? "Основная сеть TON" :
          wallet.account.chain === "-3" ? "Тестовая сеть TON" : "Сеть TON";
        address.textContent = "Адрес: " + friendlyAddress;
        address.hidden = false;
        disconnect.hidden = false;
        setStatus("Кошелёк подключён · " + network + ". Никаких платежей не выполняется.", "connected");
      });
      disconnect.addEventListener("click", async () => {
        disconnect.disabled = true;
        try {
          await tonConnect.disconnect();
          setStatus("Кошелёк отключён.");
        } catch (error) {
          setStatus("Не удалось отключить кошелёк. Попробуй ещё раз.", "error");
        } finally {
          disconnect.disabled = false;
        }
      });
      setStatus("Нажми кнопку TON Connect, чтобы подключить кошелёк.");
    } catch (error) {
      console.error("MARTATOR TON Connect init failed:", error);
      setStatus("Не удалось инициализировать TON Connect.", "error");
    }
  };
  if (document.readyState === "complete") onReady();
  else window.addEventListener("load", onReady, { once: true });
})();
