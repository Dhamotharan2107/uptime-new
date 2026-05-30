const API_BASE = (() => {
  const stored = localStorage.getItem("opentrack_api_base");
  return stored || "http://localhost:7860";
})();

let sessionToken = "";
let vaultCache = [];
let lastFetch = 0;

async function apiCall(path, method = "GET", body = null) {
  const opts = { method, headers: {} };
  if (sessionToken) {
    opts.headers["Cookie"] = `token=${sessionToken}`;
  }
  if (body) {
    opts.headers["Content-Type"] = "application/json";
    opts.body = JSON.stringify(body);
  }
  const url = API_BASE.replace(/\/+$/, "") + path;
  const res = await fetch(url, opts);
  if (res.status === 401) {
    sessionToken = "";
    vaultCache = [];
    await sendMessageToPopup({ type: "auth_required" });
    return null;
  }
  return res.json();
}

async function sendMessageToPopup(msg) {
  try {
    const views = chrome.extension.getViews({ type: "popup" });
    for (const v of views) {
      v.postMessage(msg, "*");
    }
  } catch (e) {}
}

async function sendMessageToContent(tabId, msg) {
  try {
    await chrome.tabs.sendMessage(tabId, msg);
  } catch (e) {}
}

async function refreshVault() {
  const data = await apiCall("/api/vault");
  if (data && Array.isArray(data)) {
    vaultCache = data;
    lastFetch = Date.now();
  }
  return vaultCache;
}

function getVaultForUrl(url) {
  try {
    const u = new URL(url);
    const host = u.hostname.replace(/^www\./, "");
    return vaultCache.filter((v) => {
      if (!v.url) return false;
      try {
        const vu = new URL(v.url);
        const vh = vu.hostname.replace(/^www\./, "");
        return vh === host || vh.endsWith("." + host) || host.endsWith("." + vh);
      } catch {
        return v.url.includes(host);
      }
    });
  } catch {
    return [];
  }
}

async function autofillCredentials(tabId, url) {
  const matched = getVaultForUrl(url);
  if (!matched.length) return;
  await sendMessageToContent(tabId, {
    type: "autofill_available",
    credentials: matched.map((v) => ({
      id: v.id,
      username: v.username || "",
      password: v.password || "",
      name: v.name || v.url || "",
      totp_secret: v.totp_secret || "",
    })),
  });
}

async function handleLogin(formData) {
  const res = await apiCall("/api/login", "POST", formData);
  if (res && res.ok) {
    await chrome.cookies.set({
      url: API_BASE,
      name: "token",
      value: res.token || "",
    });
    sessionToken = res.token || "";
    await refreshVault();
    return true;
  }
  return false;
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.type === "login") {
    handleLogin(msg.credentials).then((ok) => sendResponse({ ok }));
    return true;
  }
  if (msg.type === "get_vault") {
    refreshVault().then((v) => sendResponse({ vault: v }));
    return true;
  }
  if (msg.type === "get_vault_for_url") {
    sendResponse({ credentials: getVaultForUrl(msg.url) });
  }
  if (msg.type === "refresh") {
    refreshVault().then((v) => sendResponse({ vault: v }));
    return true;
  }
  if (msg.type === "set_token") {
    sessionToken = msg.token;
    refreshVault();
    sendResponse({ ok: true });
    return true;
  }
  if (msg.type === "set_api_url") {
    localStorage.setItem("opentrack_api_base", msg.url);
    sendResponse({ ok: true });
  }
  if (msg.type === "get_api_url") {
    sendResponse({ url: API_BASE });
  }
  if (msg.type === "autofill_page") {
    const { tabId, url } = msg;
    autofillCredentials(tabId, url);
    sendResponse({ ok: true });
  }
  return true;
});

chrome.runtime.onInstalled.addListener(() => {
  refreshVault();
});

chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.status === "complete" && tab.url) {
    autofillCredentials(tabId, tab.url);
  }
});
