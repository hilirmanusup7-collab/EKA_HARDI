import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import vm from "node:vm";

const read = file => readFile(new URL(`../${file}`, import.meta.url), "utf8");

test("inline application scripts parse", async () => {
  for (const file of ["index.html", "source-baru.html"]) {
    const html = await read(file);
    const scripts = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)];
    assert.ok(scripts.length > 0, `${file} has inline scripts`);
    scripts.forEach((script, index) => {
      new vm.Script(script[1], { filename: `${file}#script-${index + 1}` });
    });
  }
  new vm.Script(await read("service-worker.js"), { filename: "service-worker.js" });
  new vm.Script(await read("android-bridge.js"), { filename: "android-bridge.js" });
});

test("PDF export preserves physical page size and allows natural pagination", async () => {
  const html = await read("index.html");
  const start = html.indexOf("const printLetterOnly = () =>");
  const end = html.indexOf('document.getElementById("printDocument").addEventListener', start);
  assert.notEqual(start, -1);
  assert.notEqual(end, -1);
  const exporter = html.slice(start, end);

  assert.match(exporter, /@page \{ size: \$\{pageWidth\}mm \$\{pageHeight\}mm; margin: 0mm; \}/);
  assert.match(exporter, /height:auto!important; min-height:\$\{pageHeight\}mm!important; max-height:none!important/);
  assert.match(exporter, /overflow:visible!important/);
  assert.match(exporter, /break-inside:auto!important/);
  assert.doesNotMatch(exporter, /naturalHeight|availableHeight|scale\(/);
  assert.ok(exporter.includes('.join("\\n")'));
  assert.ok(exporter.includes(' + css + "\\n" + exportCSS'));
});

test("signature and stamp uploads have a bounded image reader", async () => {
  const html = await read("index.html");
  assert.match(html, /const readImage = file => new Promise/);
  assert.match(html, /reader\.readAsDataURL\(file\)/);
  assert.match(html, /file\.size > 12 \* 1024 \* 1024/);
  assert.match(html, /readImage\(signaturePicker\.files/);
  assert.match(html, /readImage\(stampPicker\.files/);
});

test("existing application features and PWA shell are present", async () => {
  const [html, manifest, worker] = await Promise.all([
    read("index.html"),
    read("manifest.webmanifest"),
    read("service-worker.js")
  ]);
  for (const selector of [
    'id="exportPdfButton"',
    'id="saveOfficialDetails"',
    'id="signatureFile"',
    'id="stampFile"',
    'id="documentsDialog"',
    'id="templateDialog"',
    'id="exportBackupButton"',
    'id="importBackupButton"'
  ]) assert.ok(html.includes(selector), `missing ${selector}`);
  assert.ok(html.includes('rel="manifest"'));
  assert.ok(html.includes('navigator.serviceWorker.register("./service-worker.js")'));
  assert.equal(JSON.parse(manifest).start_url, "./index.html");
  assert.deepEqual(JSON.parse(manifest).icons.map(icon => icon.sizes).slice(0, 2), ["192x192", "512x512"]);
  assert.match(worker, /caches\.open\(CACHE_NAME\)/);
  assert.match(worker, /caches\.match\("\.\/index\.html"\)/);
  assert.ok(worker.includes('"./android-bridge.js"'));
});

test("Android wrapper keeps local app assets and debug build config", async () => {
  const config = JSON.parse(await read("capacitor.config.json"));
  const build = await read("scripts/build-android.mjs");
  const androidBuild = await read("android/app/build.gradle");
  const androidRoot = await read("android/build.gradle");
  const androidSettings = await read("android/settings.gradle");
  const workflow = await read(".github/workflows/android-debug.yml");
  assert.equal(config.webDir, "dist/pwa");
  assert.equal(config.server.androidScheme, "https");
  assert.match(build, /assembleDebug/);
  assert.match(androidBuild, /applicationId "id\.go\.ekahardi\.surat"/);
  assert.match(androidBuild, /androidx\.appcompat:appcompat:1\.7\.1/);
  assert.match(androidBuild, /androidx\.activity:activity:1\.11\.0/);
  assert.match(androidRoot, /com\.android\.application" version "8\.13\.0"/);
  assert.match(androidSettings, /RepositoriesMode\.PREFER_SETTINGS/);
  assert.match(androidBuild, /targetSdk 36/);
  assert.match(workflow, /platforms;android-36/);
  assert.match(workflow, /build-tools;36\.0\.0/);
  assert.match(workflow, /gradle-version: 8\.13/);
});
