let autofillCredentials = [];
let autofillShown = false;

function findUsernameField() {
  const selectors = [
    'input[type="email"]',
    'input[type="text"][name*="user"]',
    'input[type="text"][name*="email"]',
    'input[type="text"][name*="login"]',
    'input[type="text"][autocomplete="username"]',
    'input[type="text"][autocomplete="email"]',
    'input:not([type])[name*="user"]',
    'input:not([type])[name*="email"]',
    'input:not([type])[name*="login"]',
  ];
  for (const sel of selectors) {
    const el = document.querySelector(sel);
    if (el) return el;
  }
  const allInputs = document.querySelectorAll(
    'input[type="text"], input:not([type]), input[type="email"]'
  );
  for (const el of allInputs) {
    const ph = (el.placeholder || "").toLowerCase();
    const id = (el.id || "").toLowerCase();
    const name = (el.name || "").toLowerCase();
    if (
      ph.includes("user") ||
      ph.includes("email") ||
      ph.includes("login") ||
      id.includes("user") ||
      id.includes("email") ||
      name.includes("user") ||
      name.includes("email") ||
      name.includes("login")
    ) {
      return el;
    }
  }
  return allInputs[0] || null;
}

function findPasswordField() {
  const selectors = [
    'input[type="password"]',
    'input[autocomplete="current-password"]',
    'input[autocomplete="new-password"]',
  ];
  for (const sel of selectors) {
    const el = document.querySelector(sel);
    if (el) return el;
  }
  return null;
}

function findTotpField() {
  const selectors = [
    'input[autocomplete="one-time-code"]',
    'input[inputmode="numeric"][maxlength="6"]',
    'input[inputmode="numeric"][maxlength="7"]',
    'input[placeholder*="code"]',
    'input[placeholder*="2FA"]',
    'input[placeholder*="OTP"]',
    'input[placeholder*="totp"]',
    'input[placeholder*="authenticator"]',
    'input[name*="code"]',
    'input[name*="totp"]',
    'input[name*="otp"]',
    'input[name*="2fa"]',
    'input[name*="mfa"]',
    'input[name*="token"]',
  ];
  for (const sel of selectors) {
    const el = document.querySelector(sel);
    if (el) return el;
  }
  const allInputs = document.querySelectorAll('input[type="text"], input:not([type])');
  for (const el of allInputs) {
    const ph = (el.placeholder || "").toLowerCase();
    const name = (el.name || "").toLowerCase();
    if (
      ph.includes("code") ||
      ph.includes("2fa") ||
      ph.includes("otp") ||
      name.includes("code") ||
      name.includes("totp") ||
      name.includes("otp") ||
      name.includes("token")
    ) {
      return el;
    }
  }
  return null;
}

async function computeTotpCode(secret) {
  if (!secret) return "";
  try {
    const key = base32ToBytes(secret);
    const epoch = Math.floor(Date.now() / 1000);
    const counter = Math.floor(epoch / 30);
    const counterBuf = new ArrayBuffer(8);
    const counterView = new DataView(counterBuf);
    counterView.setBigUint64(0, BigInt(counter), false);
    const hmacKey = await crypto.subtle.importKey(
      "raw",
      key,
      { name: "HMAC", hash: "SHA-1" },
      false,
      ["sign"]
    );
    const hmacResult = await crypto.subtle.sign("HMAC", hmacKey, counterBuf);
    const hmac = new Uint8Array(hmacResult);
    const offset = hmac[hmac.length - 1] & 0x0f;
    const code =
      ((hmac[offset] & 0x7f) << 24) |
      ((hmac[offset + 1] & 0xff) << 16) |
      ((hmac[offset + 2] & 0xff) << 8) |
      (hmac[offset + 3] & 0xff);
    const otp = code % 1000000;
    return String(otp).padStart(6, "0");
  } catch {
    return "";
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

function showAutofillDropdown(usernameField, credentials) {
  if (autofillShown) return;
  autofillShown = true;
  const existing = document.getElementById("opentrack-autofill-dropdown");
  if (existing) existing.remove();
  const dropdown = document.createElement("div");
  dropdown.id = "opentrack-autofill-dropdown";
  dropdown.style.cssText = `
    position: absolute; z-index: 999999; background: #1a1a2e; border: 1px solid #16213e;
    border-radius: 8px; box-shadow: 0 4px 20px rgba(0,0,0,0.5); min-width: 250px;
    max-height: 300px; overflow-y: auto; font-family: -apple-system, sans-serif;
    color: #e0e0e0;
  `;
  const header = document.createElement("div");
  header.textContent = "OpenTrack Vault";
  header.style.cssText = "padding: 10px 14px; font-weight: 600; font-size: 13px; border-bottom: 1px solid #16213e; color: #34d399;";
  dropdown.appendChild(header);
  credentials.forEach((cred) => {
    const item = document.createElement("div");
    item.style.cssText =
      "padding: 10px 14px; cursor: pointer; border-bottom: 1px solid #0f3460; transition: background 0.15s;";
    item.onmouseenter = () => (item.style.background = "#16213e");
    item.onmouseleave = () => (item.style.background = "transparent");
    const nameDiv = document.createElement("div");
    nameDiv.textContent = cred.name;
    nameDiv.style.cssText = "font-size: 13px; font-weight: 500;";
    const userDiv = document.createElement("div");
    userDiv.textContent = cred.username || "(no username)";
    userDiv.style.cssText = "font-size: 11px; color: #888; margin-top: 2px;";
    item.appendChild(nameDiv);
    item.appendChild(userDiv);
    item.onclick = async () => {
      const pwField = findPasswordField();
      if (cred.username && usernameField) {
        usernameField.value = cred.username;
        usernameField.dispatchEvent(new Event("input", { bubbles: true }));
        usernameField.dispatchEvent(new Event("change", { bubbles: true }));
      }
      if (cred.password && pwField) {
        pwField.value = cred.password;
        pwField.dispatchEvent(new Event("input", { bubbles: true }));
        pwField.dispatchEvent(new Event("change", { bubbles: true }));
      }
      if (cred.totp_secret) {
        const totpCode = await computeTotpCode(cred.totp_secret);
        if (totpCode) {
          const totpField = findTotpField();
          if (totpField) {
            totpField.value = totpCode;
            totpField.dispatchEvent(new Event("input", { bubbles: true }));
            totpField.dispatchEvent(new Event("change", { bubbles: true }));
          }
        }
      }
      dropdown.remove();
      autofillShown = false;
    };
    dropdown.appendChild(item);
  });
  const rect = usernameField.getBoundingClientRect();
  dropdown.style.top = `${rect.bottom + window.scrollY + 4}px`;
  dropdown.style.left = `${rect.left + window.scrollX}px`;
  document.body.appendChild(dropdown);
  const closeDropdown = (e) => {
    if (!dropdown.contains(e.target) && e.target !== usernameField) {
      dropdown.remove();
      autofillShown = false;
      document.removeEventListener("click", closeDropdown);
    }
  };
  setTimeout(() => document.addEventListener("click", closeDropdown), 100);
}

chrome.runtime.onMessage.addListener((msg) => {
  if (msg.type === "autofill_credentials") {
    const creds = msg.credentials || [];
    if (creds.length) {
      const cred = creds[0];
      const usernameField = findUsernameField();
      const pwField = findPasswordField();
      if (cred.username && usernameField) {
        usernameField.value = cred.username;
        usernameField.dispatchEvent(new Event("input", { bubbles: true }));
        usernameField.dispatchEvent(new Event("change", { bubbles: true }));
      }
      if (cred.password && pwField) {
        pwField.value = cred.password;
        pwField.dispatchEvent(new Event("input", { bubbles: true }));
        pwField.dispatchEvent(new Event("change", { bubbles: true }));
      }
      if (cred.totp_secret) {
        const totpField = findTotpField();
        if (totpField) {
          computeTotpCode(cred.totp_secret).then((code) => {
            if (code) {
              totpField.value = code;
              totpField.dispatchEvent(new Event("input", { bubbles: true }));
              totpField.dispatchEvent(new Event("change", { bubbles: true }));
            }
          });
        }
      }
    }
  }
  if (msg.type === "autofill_available") {
    autofillCredentials = msg.credentials || [];
    const usernameField = findUsernameField();
    const pwField = findPasswordField();
    if (usernameField && pwField && autofillCredentials.length) {
      usernameField.addEventListener("focus", () => {
        showAutofillDropdown(usernameField, autofillCredentials);
      });
      if (autofillCredentials.length === 1) {
        const cred = autofillCredentials[0];
        setTimeout(() => {
          if (cred.username && usernameField && !usernameField.value) {
            usernameField.value = cred.username;
            usernameField.dispatchEvent(new Event("input", { bubbles: true }));
          }
          if (cred.password && pwField && !pwField.value) {
            pwField.value = cred.password;
            pwField.dispatchEvent(new Event("input", { bubbles: true }));
          }
        }, 500);
      }
    }
  }
});
