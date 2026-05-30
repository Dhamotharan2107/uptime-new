# OpenTrack Vault Browser Extension

Auto-fill passwords and TOTP codes from your OpenTrack vault directly in the browser.

## Supported Browsers

- **Chrome** (Manifest V3)
- **Firefox** (Manifest V2)
- **Edge** (Manifest V3)
- **Safari** (Manifest V3)

## Installation

### Chrome / Edge
1. Build and copy shared files: `node build.js`
2. Open `chrome://extensions` (Chrome) or `edge://extensions` (Edge)
3. Enable "Developer mode"
4. Click "Load unpacked" and select the `chrome/` or `edge/` folder

### Firefox
1. Build and copy shared files: `node build.js`
2. Open `about:debugging#/runtime/this-firefox`
3. Click "Load Temporary Add-on" and select `firefox/manifest.json`

### Safari
Requires Xcode and Safari Web Extension Converter:
1. Build: `node build.js`
2. Use `safari-web-extension-converter` to convert the `safari/` folder

## Development

```bash
node build.js   # Copies shared/ files into each browser folder
```

Edit files in `shared/`:
- `background.js` - Service worker / background script
- `content.js` - Injected into web pages for autofill
- `popup.html` / `popup.js` - Extension popup UI

## Permissions

- `storage`: Save API URL preference
- `cookies`: Read session cookie for authentication
- `activeTab` / `tabs`: Detect current URL for autofill matching
- Host permissions: Inject content scripts and make API calls

## Features

- Auto-detect login forms and suggest matching credentials
- One-click autofill of username, password, and TOTP codes
- Client-side TOTP computation using Web Crypto API
- Encrypted vault items (decrypted via API)
