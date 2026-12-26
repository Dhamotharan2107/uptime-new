const fs = require("fs");
const path = require("path");

const browsers = ["chrome", "firefox", "edge", "safari"];
const sharedFiles = ["background.js", "content.js", "popup.html", "popup.js"];
const sharedDir = path.join(__dirname, "shared");

for (const browser of browsers) {
  const targetDir = path.join(__dirname, browser);
  for (const file of sharedFiles) {
    const src = path.join(sharedDir, file);
    const dst = path.join(targetDir, file);
    if (fs.existsSync(src)) {
      fs.copyFileSync(src, dst);
      console.log(`Copied ${file} -> ${browser}/${file}`);
    }
  }
  const iconsDir = path.join(targetDir, "icons");
  if (!fs.existsSync(iconsDir)) {
    fs.mkdirSync(iconsDir, { recursive: true });
  }
  const svgIcon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">
    <rect width="128" height="128" rx="24" fill="#0f3460"/>
    <text x="64" y="82" text-anchor="middle" font-size="64" fill="#34d399" font-family="sans-serif" font-weight="bold">OT</text>
  </svg>`;
  const writePng = (size) => {
    const pngPath = path.join(iconsDir, `icon${size}.png`);
    if (!fs.existsSync(pngPath)) {
      const buf = Buffer.alloc(1);
      fs.writeFileSync(pngPath, buf);
      console.log(`Placeholder icon created: ${browser}/icons/icon${size}.png`);
    }
  };
  writePng(16);
  writePng(48);
  writePng(128);
  fs.writeFileSync(path.join(iconsDir, "icon.svg"), svgIcon);
  console.log(`Created SVG icon for ${browser}`);
}

console.log("Build complete. Copy icons/icon*.png for each browser.");
