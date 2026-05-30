const statusDot = document.getElementById("statusDot");
const statusText = document.getElementById("statusText");
const content = document.getElementById("content");
const openApp = document.getElementById("openApp");

let vault = [];
let token = "";

function bg() {
  return chrome.runtime;
}

async function send(msg) {
  return bg().sendMessage(msg);
}

function setConnected(connected) {
  statusDot.className = "status-dot " + (connected ? "connected" : "disconnected");
  statusText.textContent = connected ? "Connected" : "Disconnected";
}

function renderLogin() {
  content.innerHTML = `
    <div class="login-form">
      <input type="text" id="loginServer" placeholder="Server URL (e.g. http://localhost:7860)" />
      <input type="text" id="loginUsername" placeholder="Username or Email" />
      <input type="password" id="loginPassword" placeholder="Password" />
      <div class="action-row">
        <button class="btn btn-primary" id="loginBtn" style="flex:1">Connect</button>
      </div>
      <div id="loginError" class="error"></div>
    </div>
  `;
  document.getElementById("loginServer").value =
    localStorage.getItem("opentrack_api_base") || "http://localhost:7860";
  document.getElementById("loginBtn").onclick = async () => {
    const server = document.getElementById("loginServer").value.trim();
    const username = document.getElementById("loginUsername").value.trim();
    const password = document.getElementById("loginPassword").value.trim();
    if (!server || !username || !password) {
      document.getElementById("loginError").textContent = "All fields required";
      return;
    }
    localStorage.setItem("opentrack_api_base", server);
    await send({ type: "set_api_url", url: server });
    const res = await fetch(server.replace(/\/+$/, "") + "/api/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password }),
    });
    const data = await res.json();
    if (data.ok) {
      const cookies = document.cookie.split(";").reduce((acc, c) => {
        const [k, v] = c.trim().split("=");
        acc[k] = v;
        return acc;
      }, {});
      token = cookies.token || "";
      await send({ type: "set_token", token });
      setConnected(true);
      await loadVault();
    } else {
      document.getElementById("loginError").textContent =
        data.error || "Login failed";
    }
  };
}

async function loadVault() {
  content.innerHTML =
    '<div class="loading"><div class="spinner"></div><div style="margin-top:8px">Loading...</div></div>';
  const res = await send({ type: "get_vault" });
  vault = res.vault || [];
  renderVault();
}

function renderVault() {
  if (!vault.length) {
    content.innerHTML = `
      <div class="empty-state">
        <div class="icon">&#128273;</div>
        <div>No vault items found</div>
        <div style="font-size:12px;margin-top:4px;">Add passwords in the OpenTrack app</div>
      </div>
    `;
    return;
  }

  const currentUrl = "";
  const matched = currentUrl
    ? vault.filter((v) => v.url && v.url.includes(new URL(currentUrl).hostname))
    : [];

  let html = `<div class="section">
    <div class="section-title">Vault Items (${vault.length})</div>
    <input type="text" class="search-box" id="searchBox" placeholder="Search vault..." />
    <div id="vaultList">`;

  vault.forEach((v) => {
    const hasTotp = v.totp_secret ? true : false;
    html += `
      <div class="vault-item" data-id="${v.id}">
        <div class="name">${escapeHtml(v.name || "Unnamed")}</div>
        <div class="url">${escapeHtml(v.url || "")}</div>
        <div class="username">${escapeHtml(v.username || "")}${hasTotp ? ' &middot; <span style="color:#d2a8ff;">TOTP</span>' : ""}</div>
      </div>
    `;
  });

  html += `</div></div>
    <div class="section">
      <div class="action-row">
        <button class="btn btn-secondary" id="refreshBtn" style="flex:1">Refresh</button>
        <button class="btn btn-secondary" id="logoutBtn">Logout</button>
      </div>
    </div>
  `;
  content.innerHTML = html;

  document.getElementById("searchBox").addEventListener("input", (e) => {
    const q = e.target.value.toLowerCase();
    document.querySelectorAll(".vault-item").forEach((el) => {
      const text = el.textContent.toLowerCase();
      el.style.display = text.includes(q) ? "block" : "none";
    });
  });

  document.querySelectorAll(".vault-item").forEach((el) => {
    el.addEventListener("click", () => {
      const id = parseInt(el.dataset.id);
      const item = vault.find((v) => v.id === id);
      if (item) showItemDetail(item);
    });
  });

  document.getElementById("refreshBtn").onclick = loadVault;
  document.getElementById("logoutBtn").onclick = () => {
    token = "";
    setConnected(false);
    renderLogin();
  };
}

function showItemDetail(item) {
  const html = `
    <div class="section">
      <div style="display:flex;align-items:center;gap:8px;margin-bottom:12px;">
        <button class="btn btn-secondary" id="backBtn">&larr; Back</button>
        <div style="font-weight:600;font-size:15px;">${escapeHtml(item.name)}</div>
      </div>
      <div style="background:#161b22;border-radius:8px;padding:12px;border:1px solid #21262d;">
        ${item.url ? `<div style="margin-bottom:8px;"><span style="color:#8b949e;font-size:11px;">URL</span><br>${escapeHtml(item.url)}</div>` : ""}
        ${item.username ? `<div style="margin-bottom:8px;"><span style="color:#8b949e;font-size:11px;">Username</span><br>${escapeHtml(item.username)}</div>` : ""}
        ${item.password ? `<div style="margin-bottom:8px;"><span style="color:#8b949e;font-size:11px;">Password</span><br><span style="font-family:monospace;">${"•".repeat(item.password.length)}</span> <button class="btn btn-secondary" style="padding:2px 8px;font-size:11px;" id="copyPwBtn">Copy</button></div>` : ""}
        ${item.totp_secret ? `<div style="margin-bottom:8px;"><span style="color:#8b949e;font-size:11px;">TOTP</span><br><span style="font-family:monospace;color:#d2a8ff;" id="totpCode">Loading...</span></div>` : ""}
      </div>
      <div class="action-row">
        <button class="btn btn-primary" id="autofillBtn" style="flex:1">Autofill</button>
      </div>
    </div>
  `;
  content.innerHTML = html;

  document.getElementById("backBtn").onclick = renderVault;
  document.getElementById("copyPwBtn")?.addEventListener("click", () => {
    navigator.clipboard.writeText(item.password);
  });

  if (item.totp_secret) {
    updateTotpCode(item.totp_secret);
    setInterval(() => updateTotpCode(item.totp_secret), 1000);
  }

  document.getElementById("autofillBtn").onclick = async () => {
    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    const tab = tabs[0];
    if (tab && tab.id) {
      await chrome.tabs.sendMessage(tab.id, {
        type: "autofill_credentials",
        credentials: [
          {
            id: item.id,
            username: item.username || "",
            password: item.password || "",
            name: item.name || "",
            totp_secret: item.totp_secret || "",
          },
        ],
      });
    }
  };
}

async function updateTotpCode(secret) {
  const el = document.getElementById("totpCode");
  if (!el) return;
  try {
    const epoch = Math.floor(Date.now() / 1000);
    const counter = Math.floor(epoch / 30);
    const remaining = 30 - (epoch % 30);
    const key = base32ToBytes(secret);
    const counterBuf = new ArrayBuffer(8);
    const counterView = new DataView(counterBuf);
    counterView.setBigUint64(0, BigInt(counter), false);
    const hmacKey = await crypto.subtle.importKey(
      "raw", key, { name: "HMAC", hash: "SHA-1" }, false, ["sign"]
    );
    const hmacResult = await crypto.subtle.sign("HMAC", hmacKey, counterBuf);
    const hmac = new Uint8Array(hmacResult);
    const offset = hmac[hmac.length - 1] & 0x0f;
    const code =
      ((hmac[offset] & 0x7f) << 24) |
      ((hmac[offset + 1] & 0xff) << 16) |
      ((hmac[offset + 2] & 0xff) << 8) |
      (hmac[offset + 3] & 0xff);
    const otp = String(code % 1000000).padStart(6, "0");
    el.textContent = `${otp} (${remaining}s)`;
  } catch {
    el.textContent = "Error";
  }
}

function base32ToBytes(b32) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  const cleaned = b32.replace(/[^A-Z2-7]/gi, "").toUpperCase();
  let bits = "";
  for (const c of cleaned) {
    const idx = alphabet.indexOf(c);
    if (idx >= 0) bits += idx.toString(2).padStart(5, "0");
  }
  const bytes = [];
  for (let i = 0; i + 7 < bits.length; i += 8) {
    bytes.push(parseInt(bits.substring(i, i + 8), 2));
  }
  return new Uint8Array(bytes);
}

function escapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = str;
  return div.innerHTML;
}

async function init() {
  const res = await send({ type: "get_api_url" });
  const serverUrl = res.url;
  openApp.href = serverUrl;

  try {
    const vaultRes = await send({ type: "get_vault" });
    if (vaultRes.vault && Array.isArray(vaultRes.vault)) {
      vault = vaultRes.vault;
      setConnected(true);
      renderVault();
    } else {
      renderLogin();
    }
  } catch {
    renderLogin();
  }
}

init();
