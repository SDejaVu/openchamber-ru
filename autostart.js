// Автозапуск сторожа русской локали вместе с Windows.
//
//   node autostart.js            установить автозагрузку и запустить сторожа сейчас
//   node autostart.js --remove   остановить сторожа и убрать автозагрузку
//
// Сторож watch-ru.js сам переприменяет перевод после каждого обновления
// OpenChamber. Автозагрузка — скрытый VBS-скрипт в папке «Автозагрузка»
// текущего пользователя (права администратора не нужны).
const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawn, spawnSync } = require("child_process");

const KIT = __dirname;
const PID_FILE = path.join(KIT, "watch-ru.pid");
const CONFIG_FILE = path.join(KIT, "watch-config.json");
const args = process.argv.slice(2);
const remove = args.includes("--remove");
const dirArg = (() => {
  const plain = args.find((a) => !a.startsWith("--"));
  if (plain) return plain;
  const named = args.find((a) => a.startsWith("--dir="));
  return named ? named.slice("--dir=".length).replace(/^"|"$/g, "") : null;
})();

function sleep(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

function alive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return !!(e && e.code === "EPERM");
  }
}

function stopExisting() {
  try {
    const pid = parseInt(fs.readFileSync(PID_FILE, "utf8"), 10);
    if (pid && alive(pid)) {
      if (process.platform === "win32") {
        spawnSync("taskkill", ["/PID", String(pid), "/F", "/T"], { stdio: "ignore", windowsHide: true });
      } else {
        try {
          process.kill(pid, "SIGTERM");
        } catch {}
      }
      sleep(300);
    }
  } catch {}
  try {
    fs.unlinkSync(PID_FILE);
  } catch {}
}

if (process.platform !== "win32") {
  console.log("Автозагрузка настроена только для Windows; следите за патчем через watch-ru.js вручную.");
  process.exit(0);
}

const appdata = process.env.APPDATA || path.join(os.homedir(), "AppData", "Roaming");
const startupDir = path.join(appdata, "Microsoft", "Windows", "Start Menu", "Programs", "Startup");
const vbsPath = path.join(startupDir, "OpenChamber RU AutoPatch.vbs");

if (remove) {
  stopExisting();
  try {
    fs.unlinkSync(vbsPath);
    console.log("[OK]  автозагрузка русской локали удалена");
  } catch {
    console.log("[OK]  автозагрузка уже отсутствует");
  }
  try {
    fs.unlinkSync(CONFIG_FILE);
  } catch {}
  process.exit(0);
}

stopExisting();
fs.mkdirSync(startupDir, { recursive: true });
if (dirArg) {
  fs.writeFileSync(CONFIG_FILE, JSON.stringify({ appDir: dirArg }, null, 2), "utf8");
} else {
  try {
    fs.unlinkSync(CONFIG_FILE);
  } catch {}
}

const watcher = path.join(KIT, "watch-ru.js");
const command = '"' + process.execPath + '" "' + watcher + '"';
const vbs =
  'Set sh = CreateObject("WScript.Shell")\r\n' + 'sh.Run "' + command.replace(/"/g, '""') + '", 0, False\r\n';
// UTF-16LE с BOM, чтобы WScript правильно понял путь с кириллицей.
fs.writeFileSync(vbsPath, Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(vbs, "utf16le")]));

const wscript = path.join(process.env.SystemRoot || "C:\\Windows", "System32", "wscript.exe");
const child = spawn(wscript, ["//B", "//Nologo", vbsPath], { detached: true, stdio: "ignore", windowsHide: true });
child.unref();

console.log("[OK]  автозагрузка установлена: сторож будет сам применять русский язык после обновлений OpenChamber");
console.log("      (watch-ru.js запущен в фоне; журнал — auto-apply.log)");
process.exit(0);
