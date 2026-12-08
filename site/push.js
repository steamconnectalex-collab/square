/* Shiqi — browser Push API client. Device credentials stay in the protected server table. */
(() => {
  let registrationPromise = null;
  let configuredPromise = null;
  let enabledPromise = null;
  let subscribed = false;

  const api = () => window.SQ_API || {};
  const supported = () => !!(window.isSecureContext && "serviceWorker" in navigator &&
    "PushManager" in window && "Notification" in window);

  const authFetch = async (body) => {
    if (typeof api().authFetch !== "function") throw new Error("not_authenticated");
    const response = await api().authFetch("/functions/v1/web-push", { method: "POST", body });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || "web_push_request_failed");
    return data;
  };

  const getRegistration = () => {
    if (!supported()) return Promise.reject(new Error("push_unsupported"));
    if (!registrationPromise) {
      registrationPromise = navigator.serviceWorker.register("/sw.js", { scope: "/" })
        .then(() => navigator.serviceWorker.ready)
        .catch((error) => { registrationPromise = null; throw error; });
    }
    return registrationPromise;
  };

  const getConfig = async () => {
    if (!configuredPromise) {
      configuredPromise = authFetch({ action: "config" })
        .then((config) => {
          if (!config.configured || !config.publicKey) throw new Error("web_push_not_configured");
          return config;
        })
        .catch((error) => { configuredPromise = null; throw error; });
    }
    return configuredPromise;
  };

  function applicationKey(value) {
    const base64 = String(value).replace(/-/g, "+").replace(/_/g, "/");
    const raw = atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, "="));
    return Uint8Array.from(raw, (character) => character.charCodeAt(0));
  }

  async function subscribe() {
    const [registration, config] = await Promise.all([getRegistration(), getConfig()]);
    let subscription = await registration.pushManager.getSubscription();
    if (!subscription) {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: applicationKey(config.publicKey),
      });
    }
    await authFetch({ action: "subscribe", subscription: subscription.toJSON() });
    subscribed = true;
    return { enabled: true, endpoint: subscription.endpoint };
  }

  async function enable() {
    if (!supported()) throw new Error("push_unsupported");
    if (Notification.permission !== "granted") throw new Error("notification_permission_required");
    if (!enabledPromise) {
      enabledPromise = subscribe().catch((error) => { enabledPromise = null; throw error; });
    }
    return enabledPromise;
  }

  async function disable() {
    enabledPromise = null;
    subscribed = false;
    if (!supported()) return { disabled: true };
    const registration = await navigator.serviceWorker.getRegistration("/");
    const subscription = registration ? await registration.pushManager.getSubscription() : null;
    if (subscription) {
      try { await authFetch({ action: "unsubscribe", endpoint: subscription.endpoint }); }
      finally { await subscription.unsubscribe().catch(() => false); }
    }
    return { disabled: true };
  }

  async function start() {
    if (!supported() || Notification.permission !== "granted") return { enabled: false };
    try {
      const registration = await getRegistration();
      const subscription = await registration.pushManager.getSubscription();
      if (subscription) {
        await authFetch({ action: "subscribe", subscription: subscription.toJSON() });
        subscribed = true;
        return { enabled: true };
      }
      // Permission was already granted earlier; finish registration after VAPID is configured.
      return await subscribe();
    } catch (error) {
      console.warn("Shiqi background notifications are unavailable:", error?.message || error);
    }
    return { enabled: false };
  }

  async function dispatch(messageId) {
    if (!messageId) return { sent: 0 };
    return authFetch({ action: "dispatch", message_id: messageId });
  }

  async function test() {
    const registration = await getRegistration();
    await registration.showNotification("Shiqi — teste de notificação", {
      body: "As notificações deste dispositivo estão funcionando.",
      icon: "/favicon.svg",
      tag: "shiqi-notification-test",
      renotify: false,
    });
    return true;
  }

  function isSubscribed() { return subscribed; }
  function status() {
    if (!supported()) return "unsupported";
    if (Notification.permission === "denied") return "blocked";
    return "available";
  }

  window.SQ_PUSH = { supported, enable, disable, start, dispatch, test, isSubscribed, status };
  function startForCurrentAccount() {
    const prefs = window.SQ_SET;
    if (prefs && prefs.P && prefs.P("n_desktop")) void start();
  }
  window.addEventListener("load", startForCurrentAccount, { once: true });
  window.addEventListener("sq:settings-ready", startForCurrentAccount);
})();
