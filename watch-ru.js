// Фоновый сторож русской локали OpenChamber.
// Следит за папкой ресурсов приложения и автоматически заново применяет
// перевод, когда OpenChamber обновился (или переустановился) и файлы
// интерфейса заменились. Запускается autostart.js при входе в Windows;
// можно запустить вручную: node watch-ru.js
const fs = require("fs");
const path = require("path");
const { run, resolveAssets, findKatex, findStore } = require("./reapply.js");

const KIT = __dirname;
const LOG = path.join(KIT, "auto-apply.log");
const PID_FILE = path.join(KIT, "watch-ru.pid");
const CONFIG_FILE = path.join(KIT, "watch-config.json");
const POLL_MS = 1000;

function log(line) {
  try {
    const prefix = "[" + new Date().toLocaleString("ru-RU") + "] ";
    if (fs.existsSync(LOG) && fs.statSync(LOG).size > 200 * 1024) {
      fs.renameSync(LOG, LOG + ".old");
    }
    fs.appendFileSync(LOG, prefix + line + "\r\n");
  } catch {}
}

function alive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return e && e.code === "EPERM";
  }
}

// Один экземпляр на установщик.
try {
  const old = parseInt(fs.readFileSync(PID_FILE, "utf8"), 10);
  if (old && old !== process.pid && alive(old)) {
    log("сторож уже запущен (pid " + old + "), выхожу");
    process.exit(0);
  }
} catch {}
fs.writeFileSync(PID_FILE, String(process.pid));
process.on("exit", () => {
  try {
    if (parseInt(fs.readFileSync(PID_FILE, "utf8"), 10) === process.pid) fs.unlinkSync(PID_FILE);
  } catch {}
});
process.on("uncaughtException", (e) => log("необработанная ошибка: " + (e && e.stack ? e.stack : e)));

function readConfig() {
  try {
    const cfg = JSON.parse(fs.readFileSync(CONFIG_FILE, "utf8"));
    return cfg && typeof cfg.appDir === "string" && cfg.appDir ? cfg.appDir : null;
  } catch {
    return null;
  }
}

function statSig(file) {
  try {
    const s = fs.statSync(file);
    return s.size + ":" + Math.round(s.mtimeMs);
  } catch {
    return "-";
  }
}

function calcSignature(appDir) {
  const assets = resolveAssets(appDir);
  if (!assets) return "no-assets";
  const katex = findKatex(assets);
  const store = katex ? null : findStore(assets);
  if (!katex && !store) return assets + "|no-bundle";
  const marker = katex || store;
  let sig = assets + "|" + marker + "|" + statSig(path.join(assets, marker));
  for (const name of ["ru-RU.js", "ru-flavor.js"]) {
    sig += "|" + name + ":" + statSig(path.join(assets, name));
  }
  try {
    for (const f of fs.readdirSync(assets)) {
      if (/^(index|penDragRelay|store)-.*\.js$/.test(f)) sig += "|" + f + ":" + statSig(path.join(assets, f));
    }
  } catch {}
  try {
    const asar = path.resolve(assets, "..", "..", "app.asar");
    sig += "|app.asar:" + statSig(asar);
  } catch {}
  return sig;
}

let lastOk = null;
let lastError = "";
let lastAttempt = 0;
let lastFailed = false;

function applyNow(reason, appDir) {
  lastAttempt = Date.now();
  let res;
  try {
    res = run({ dirArg: appDir || undefined });
  } catch (e) {
    const msg = String((e && e.message) || e);
    if (msg !== lastError) log("ошибка применения (" + reason + "): " + msg);
    lastError = msg;
    lastOk = false;
    lastFailed = true;
    return false;
  }
  if (!res.ok) {
    const msg = res.messages.filter((m) => /Ошибка|\[X\]|не найден/i.test(m)).join(" | ") || res.messages.join(" | ");
    if (msg !== lastError) log("не удалось применить (" + reason + "): " + msg);
    lastError = msg;
    lastOk = false;
    lastFailed = true;
    return false;
  }
  if (res.changed) {
    log("русская локаль применена (" + reason + "): " + res.assets);
    lastOk = true;
  } else if (lastOk !== true) {
    log("русская локаль на месте: " + res.assets);
    lastOk = true;
  }
  lastError = "";
  lastFailed = false;
  return true;
}

log("сторож запущен, pid " + process.pid);
let lastSig = "";
let timer = null;

function tick() {
  try {
    const appDir = readConfig();
    const sig = calcSignature(appDir);
    const sigChanged = sig !== lastSig;
    const retryDue = lastFailed && Date.now() - lastAttempt > 2000;
    if (!sigChanged && !retryDue) return;
    if (sigChanged) lastSig = sig;
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
    const delay = sigChanged ? 300 : 0;
    timer = setTimeout(() => {
      timer = null;
      applyNow(sigChanged ? "обновление файлов" : "повтор после ошибки", readConfig());
      // После патча mtime файлов изменился — запоминаем новую подпись,
      // чтобы не запускать применение по кругу.
      lastSig = calcSignature(readConfig());
    }, delay);
  } catch (e) {
    log("ошибка опроса: " + ((e && e.stack) || e));
  }
}

// Первичное применение сразу после запуска, даже если файлы не менялись.
(function init() {
  const appDir = readConfig();
  applyNow("старт", appDir);
  lastSig = calcSignature(appDir);
  setInterval(tick, POLL_MS);
})();
