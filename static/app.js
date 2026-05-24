(function () {
  const html = `
    <div class="lock-card">
      <div class="auth-hero" style="width:100%;margin-bottom:0;text-align:left">
        <div class="kicker">App locked</div>
        <h1>Unlock your workspace</h1>
        <p>Enter your master PIN or use a backup code to access monitors, vault entries, and authenticator codes.</p>
      </div>
      <div class="mg" style="gap:12px">
        <div class="f">
          <label>Master PIN</label>
          <input id="lock-pin" type="password" placeholder="Enter PIN">
        </div>
        <div class="f">
          <label>Backup code</label>
          <input id="lock-backup" type="text" placeholder="Optional fallback code">
        </div>
      </div>
      <div class="lock-actions">
        <button class="btn btn-p" id="lock-unlock">Unlock</button>
        <button class="btn btn-s" id="lock-setup">Set PIN</button>
      </div>
      <div class="card-note" id="lock-note" style="margin-top:14px;display:none"></div>
    </div>
  `;

  async function postJson(url, body) {
    const r = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body || {}),
    });
    const text = await r.text();
    let data = {};
    try {
      data = text ? JSON.parse(text) : {};
    } catch {
      data = { ok: false, error: text || "Request failed" };
    }
    return { ok: r.ok, status: r.status, data };
  }

  function showMessage(el, msg, err) {
    el.style.display = "block";
    el.textContent = msg;
    el.style.borderColor = err ? "rgba(248,113,113,.22)" : "rgba(52,211,153,.22)";
    el.style.color = err ? "#f87171" : "#34d399";
  }

  async function unlock(mode) {
    const pin = document.getElementById("lock-pin")?.value?.trim() || "";
    const backup = document.getElementById("lock-backup")?.value?.trim() || "";
    const note = document.getElementById("lock-note");
    const url = mode === "backup" || backup ? "/api/security/backup-codes/verify" : "/api/security/pin/verify";
    const body = url.includes("backup") ? { code: backup || pin } : { pin };
    if (!body.pin && !body.code) {
      showMessage(note, "Enter a PIN or backup code.", true);
      return;
    }
    const res = await postJson(url, body);
    if (res.ok && res.data && res.data.ok) {
      location.reload();
      return;
    }
    showMessage(note, res.data?.error || "Unlock failed", true);
  }

  async function setupPin() {
    const pin = prompt("Create a master PIN:");
    if (!pin) return;
    const confirm = prompt("Confirm the master PIN:");
    if (confirm === null) return;
    const res = await postJson("/api/security/pin/setup", { pin, confirm, timeout: 5 });
    if (res.ok && res.data && res.data.ok) {
      location.reload();
      return;
    }
    alert(res.data?.error || "Could not set PIN");
  }

  function mount() {
    if (!window.APP_LOCKED) return;
    const overlay = document.createElement("div");
    overlay.className = "lock-overlay show";
    overlay.innerHTML = html;
    document.body.appendChild(overlay);
    document.getElementById("lock-unlock")?.addEventListener("click", () => unlock("pin"));
    document.getElementById("lock-setup")?.addEventListener("click", setupPin);
    document.getElementById("lock-backup")?.addEventListener("keydown", (e) => {
      if (e.key === "Enter") unlock("backup");
    });
    document.getElementById("lock-pin")?.addEventListener("keydown", (e) => {
      if (e.key === "Enter") unlock("pin");
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", mount);
  } else {
    mount();
  }

  window.AppLock = { unlock, setupPin };
})();
