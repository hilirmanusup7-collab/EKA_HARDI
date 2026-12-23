import { execFileSync } from "node:child_process";
import { copyFile, cp, mkdir, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const android = path.join(root, "android");
const pwa = path.join(root, "dist", "pwa");
const assets = path.join(android, "app", "src", "main", "assets");
const androidApk = path.join(android, "app", "build", "outputs", "apk", "debug", "app-debug.apk");
const distApk = path.join(root, "dist", "EKA_HARDI-debug.apk");

execFileSync("npm", ["run", "build"], { cwd: root, stdio: "inherit" });
await mkdir(path.join(assets, "public"), { recursive: true });
await cp(pwa, path.join(assets, "public"), { recursive: true, force: true });
await copyFile(path.join(root, "capacitor.config.json"), path.join(assets, "capacitor.config.json"));
await writeFile(path.join(assets, "capacitor.plugins.json"), "[]\n");
await mkdir(path.join(android, "app", "src", "main", "res", "drawable"), { recursive: true });
await copyFile(
  path.join(root, "icons", "app-icon-192.png"),
  path.join(android, "app", "src", "main", "res", "drawable", "app_icon.png")
);

if (!(process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT)) {
  throw new Error("Android SDK belum tersedia. Gunakan runner Android yang menyiapkan SDK.");
}

try {
  execFileSync("gradle", ["--version"], { cwd: root, stdio: "ignore" });
} catch {
  throw new Error("Gradle 9.4.1 belum tersedia. Instal Gradle atau jalankan workflow android-debug.");
}

execFileSync("gradle", ["--no-daemon", "--project-dir", android, "assembleDebug"], {
  cwd: root,
  stdio: "inherit"
});

const apkEntries = execFileSync("unzip", ["-Z1", androidApk], { encoding: "utf8" }).split(/\r?\n/);
if (!apkEntries.includes("AndroidManifest.xml") || !apkEntries.includes("classes.dex")) {
  throw new Error("Hasil build bukan APK Android yang valid.");
}
if ((await stat(androidApk)).size < 100_000) {
  throw new Error("APK hasil build terlalu kecil untuk aplikasi ini.");
}

await mkdir(path.dirname(distApk), { recursive: true });
await copyFile(androidApk, distApk);
console.log("APK debug tervalidasi: dist/EKA_HARDI-debug.apk");
