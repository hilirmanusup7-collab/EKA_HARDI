import { execFileSync } from "node:child_process";
import { mkdir, copyFile, readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dist = path.join(root, "dist");
const pwa = path.join(dist, "pwa");
const pwaFiles = [
  "index.html",
  "source-baru.html",
  "android-bridge.js",
  "manifest.webmanifest",
  "service-worker.js",
  "icons/app-icon-192.png",
  "icons/app-icon-512.png",
  "icons/app-icon.svg"
];
const sourceFiles = [
  ...pwaFiles,
  "README.md",
  ".gitignore",
  "package.json",
  "package-lock.json",
  "capacitor.config.json",
  "scripts/build.mjs",
  "scripts/build-android.mjs",
  "test/project.test.mjs",
  ".github/workflows/ci.yml",
  ".github/workflows/android-debug.yml",
  ".github/workflows/release.yml"
];

const listAndroidSourceFiles = async (directory, prefix = "") => {
  const entries = await readdir(path.join(root, directory, prefix), { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const relative = path.posix.join(prefix, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "build" || entry.name === ".gradle" || relative === "app/src/main/assets/public") continue;
      files.push(...await listAndroidSourceFiles(directory, relative));
    } else if (
      relative !== "local.properties" &&
      relative !== "app/src/main/assets/capacitor.config.json" &&
      relative !== "app/src/main/assets/capacitor.plugins.json" &&
      relative !== "app/src/main/res/drawable/app_icon.png"
    ) {
      files.push(path.posix.join(directory, relative));
    }
  }
  return files;
};

sourceFiles.push(...await listAndroidSourceFiles("android"));
await mkdir(pwa, { recursive: true });
for (const file of pwaFiles) {
  const destination = path.join(pwa, file);
  await mkdir(path.dirname(destination), { recursive: true });
  await copyFile(path.join(root, file), destination);
}

execFileSync("zip", ["-q", "-r", "-FS", path.relative(pwa, path.join(dist, "PWA.zip")), "."], { cwd: pwa });
execFileSync("zip", ["-q", "-r", "-FS", path.relative(root, path.join(dist, "SourceCode.zip")), ...sourceFiles], { cwd: root });
console.log("Built dist/PWA.zip and dist/SourceCode.zip");
