You are a senior full-stack developer. I have an app called UptimeWatch which already has these features built:
- Password vault
- TOTP authenticator (2FA codes)
- Passkeys support
- Secure notes
- Emergency access
- Breach check
- Security scoring

Your job is to implement ALL of the following missing features into UptimeWatch. Build each one completely — UI, logic, and data layer. Do not skip any feature. Do not build placeholders or stubs.

---

## FEATURE 1: PASSWORD HEALTH DASHBOARD

Build a dedicated dashboard screen showing the health of all saved passwords.

Requirements:
- 4 filter categories: Weak, Reused, Old (not changed in 12+ months), Breached
- Summary cards at the top showing count for each category
- Full list view below with each password entry showing: site name, username, issue badge, last changed date
- "Fix Now" button per entry that opens the password changer flow
- Overall health score (0–100) prominently displayed
- Sort by: risk level, site name, last changed
- Bulk action: "Fix all weak passwords" that opens them in sequence
- Color coding: red = breached, orange = weak, yellow = reused, gray = old

---

## FEATURE 2: DARK WEB MONITOR

Scan all saved email addresses and usernames against haveibeenpwned.com API.

Requirements:
- On-demand scan button + automatic background scan every 24 hours
- Show results grouped by: email address → list of breaches found
- Each breach shows: breach name, date, data types exposed (password, email, phone, etc.)
- "New breach" push notification when a fresh breach is detected
- Mark breach as "reviewed" to dismiss from active alerts
- Scan history log with timestamps
- API: use https://haveibeenpwned.com/api/v3/breachedaccount/{account}
- Require HIBP API key (prompt user to enter it in settings)
- Use k-anonymity model for password checks (never send full password hash)
a
---

## FEATURE 3: TRAVEL MODE

Allow users to temporarily hide specific vaults from the app UI.

Requirements:
- Toggle "Travel Mode" on/off from settings or quick action button
- Before enabling: let user select which vaults to HIDE during travel
- When Travel Mode is ON: hidden vaults are completely invisible — no entry, no label, no count
- Travel Mode PIN: separate 4–6 digit PIN to disable Travel Mode (different from master password)
- Show a subtle "Travel Mode active" indicator in the app header
- Hidden vaults are NOT deleted — they resume normally when Travel Mode is turned off
- Optional: set a Travel Mode expiry time (auto-disables after X hours)

---

## FEATURE 4: SESSION MANAGEMENT

Show and manage all active logged-in devices/sessions.

Requirements:
- Sessions list screen showing: device name, OS, browser/app version, IP address (masked: show first 2 octets only), location (city/country), last active time
- Current session highlighted with "This device" badge
- "Revoke" button per session — requires master password confirmation
- "Revoke all other sessions" bulk action
- Session activity log: last 10 actions per session (login, vault access, password copy)
- Alert user if a new session is created from an unrecognized device or new country
- Sessions stored server-side, synced in real time

---

## FEATURE 5: AUTO-LOCK TIMEOUT

Configurable vault lock timer based on inactivity.

Requirements:
- Settings screen with separate controls for:
  - Mobile: options 30s, 1 min, 2 min, 5 min, never
  - Desktop: options 1 min, 5 min, 15 min, 30 min, never
- Inactivity detection: no tap/click/scroll = inactive
- When timer fires: blur/hide vault contents immediately, show lock screen
- Require biometric or master password to unlock
- "Lock now" manual button always visible in settings and sidebar
- Remember last unlock method per device
- On app background (mobile): lock immediately regardless of timer setting

---

## FEATURE 6: SMS 2FA WARNING SYSTEM

Detect and warn users when phone/SMS is their only 2FA method on an account.

Requirements:
- Scan all vault entries that have a phone number in the 2FA field or are tagged as "SMS 2FA"
- Show a warning banner on those entries: "SMS 2FA is vulnerable to SIM swap attacks"
- Dedicated "Upgrade Your 2FA" screen listing all SMS-only accounts
- Step-by-step guide per account to switch from SMS → TOTP or passkey
- After user upgrades: mark account as resolved, remove warning
- Security score penalty: SMS-only 2FA accounts reduce overall security score
- Info tooltip explaining SIM swap attacks in plain language

---

## FEATURE 7: RECOVERY CODES VAULT

A dedicated section inside secure notes for storing backup/recovery codes.

Requirements:
- Special "Recovery Codes" note type with its own icon and category
- Fields: Account name, Recovery codes (multi-line), Date saved, Notes
- After any new 2FA setup in the TOTP section: prompt "Did you save your recovery codes? Store them here"
- Recovery codes notes are excluded from export by default (extra protection)
- Search and filter within recovery codes section
- Warning if an account has TOTP enabled but no recovery codes stored
- "Mark as used" action per individual code (cross it out, keep record)

---

## FEATURE 8: ADVANCED SECURITY FEATURES (USER-FACING)

Build these additional security enhancements:

### 8a. Biometric Enforcement
- On first launch after install: force user to set up biometric (Face ID / Touch ID / Windows Hello)
- If biometric is unavailable: fall back to PIN (minimum 6 digits)
- Option in settings to require biometric for: opening vault, copying passwords, viewing secure notes separately

### 8b. Clipboard Auto-Clear
- When user copies a password or 2FA code: auto-clear clipboard after 30 seconds
- Show a countdown toast: "Clipboard clears in 30s"
- Option to configure: 15s, 30s, 60s, or off

### 8c. Screenshot Prevention
- On mobile: block screenshots and screen recording when vault is open
- On desktop: blur vault content if window loses focus (configurable)

### 8d. Fake Decoy Vault (Duress Password)
- Let user set a secondary "duress password"
- When duress password is entered: show a limited fake vault with dummy entries
- Real vault remains hidden and untouched
- Use case: someone forces you to open your vault — show decoy instead

### 8e. Password Generator (Advanced)
- Configurable generator: length (8–64), uppercase, lowercase, numbers, symbols, exclude ambiguous chars
- Passphrase mode: generate word-based passwords (e.g. "correct-horse-battery-staple")
- History: last 10 generated passwords (not saved to vault, just in-session)
- Strength meter: real-time zxcvbn score as user types or generates

### 8f. Secure Password Sharing
- Share a password with another UptimeWatch user via encrypted link
- Link expires after: 1 view, 1 hour, 24 hours, or 7 days (user chooses)
- Recipient does not need an account to view (but link is end-to-end encrypted)
- Sender gets notified when link is viewed
- Shared item is never stored on server — encrypted in transit only

---

## GLOBAL REQUIREMENTS FOR ALL FEATURES

- All data encrypted at rest with AES-256, zero-knowledge architecture
- All features work offline (except dark web scan and session sync)
- UI must match existing UptimeWatch design system
- Every feature must have a settings toggle so users can disable it
- All sensitive actions (revoke session, disable travel mode, share password) require master password or biometric re-authentication
- Add onboarding tooltips for each new feature on first use
- Every new screen needs an empty state (illustration + description when no data)
- Mobile-first responsive design — all features must work on iOS and Android

---

## DELIVERY ORDER (build in this sequence)

1. Auto-lock timeout (fastest, foundational)
2. Clipboard auto-clear
3. Password health dashboard
4. Dark web monitor
5. SMS 2FA warning
6. Recovery codes vault
7. Session management
8. Travel mode
9. Biometric enforcement
10. Password generator (advanced)
11. Screenshot prevention
12. Secure password sharing
13. Fake decoy vault

Start with Feature 1 (Auto-lock) and complete it fully before moving to the next. Show me the code for each feature one at a time. Ask me if you need clarification on any requirement before building.