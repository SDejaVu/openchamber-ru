// Русская локаль OpenChamber — установщик/обновлятор.
//
//   node reapply.js                 найти OpenChamber автоматически
//   node reapply.js "D:\Apps\OpenChamber"
//   node reapply.js --dir="D:\Apps\OpenChamber"
//   node reapply.js --restore       вернуть бандлы из backup-auto
//
// Скрипт не зависит от версии: находит katex.min-*.js сам, поэтому работает
// после обновлений OpenChamber, когда меняются хэши в именах файлов.
const fs = require("fs");
const path = require("path");
const os = require("os");

const kit = __dirname;
const args = process.argv.slice(2);
const restore = args.includes("--restore");
const dirArg = (() => {
  const plain = args.find((a) => !a.startsWith("--"));
  if (plain) return plain;
  const named = args.find((a) => a.startsWith("--dir="));
  return named ? named.slice("--dir=".length).replace(/^"|"$/g, "") : null;
})();

function hasKatex(dir) {
  try {
    return fs.readdirSync(dir).some((f) => /^katex\.min-.*\.js$/.test(f));
  } catch {
    return false;
  }
}

function resolveAssets() {
  const candidates = [];
  if (dirArg) candidates.push(dirArg);
  if (process.env.OPENCHAMBER_APP_DIR) candidates.push(process.env.OPENCHAMBER_APP_DIR);

  if (process.platform === "win32") {
    const local = process.env.LOCALAPPDATA || path.join(os.homedir(), "AppData", "Local");
    candidates.push(path.join(local, "Programs", "@openchamberelectron"));
    candidates.push(path.join(local, "Programs", "OpenChamber"));
    candidates.push("C:\\Program Files\\OpenChamber");
  } else if (process.platform === "darwin") {
    candidates.push("/Applications/OpenChamber.app/Contents/Resources");
    candidates.push(path.join(os.homedir(), "Applications", "OpenChamber.app", "Contents", "Resources"));
  } else {
    candidates.push("/opt/OpenChamber/resources");
    candidates.push("/usr/lib/openchamber/resources");
    candidates.push(path.join(os.homedir(), ".local", "share", "openchamber", "resources"));
  }

  for (const base of candidates) {
    for (const rel of [
      ["resources", "web-dist", "assets"],
      ["web-dist", "assets"],
      ["assets"],
    ]) {
      const dir = path.join(base, ...rel);
      if (hasKatex(dir)) return dir;
    }
  }
  return null;
}

const assets = resolveAssets();
if (!assets) {
  console.error("OpenChamber не найден. Укажите папку приложения:");
  console.error('  node reapply.js "C:\\Users\\Вы\\AppData\\Local\\Programs\\@openchamberelectron"');
  process.exit(1);
}

const backupDir = path.join(kit, "backup-auto");
fs.mkdirSync(backupDir, { recursive: true });

const backup = (file) => {
  const dest = path.join(backupDir, file);
  if (!fs.existsSync(dest)) fs.copyFileSync(path.join(assets, file), dest);
};

if (restore) {
  const saved = fs.readdirSync(backupDir).filter((f) => f.endsWith(".js"));
  if (saved.length === 0) {
    console.log("Нет резервных копий в " + backupDir);
    process.exit(0);
  }
  for (const file of saved) fs.copyFileSync(path.join(backupDir, file), path.join(assets, file));
  console.log("[OK]  восстановлено файлов: " + saved.length + " — перезапустите OpenChamber");
  process.exit(0);
}

const files = fs.readdirSync(assets);
const katex = files.find((f) => /^katex\.min-.*\.js$/.test(f));
if (!katex) {
  console.error("Бандл katex.min-*.js не найден: " + assets);
  process.exit(1);
}

console.log("OpenChamber: " + assets);

// 1. словари
for (const name of ["ru-RU.js", "ru-flavor.js"]) {
  fs.copyFileSync(path.join(kit, name), path.join(assets, name));
}
console.log("[OK]  словари ru-RU.js и ru-flavor.js записаны");

// 2. ветка e==="ru" в динамическом import словарей
{
  const full = path.join(assets, katex);
  const text = fs.readFileSync(full, "utf8");
  if (text.includes('import("./ru-RU.js")')) {
    console.log("[OK]  словарь ru-RU.js уже подключён: " + katex);
  } else {
    const probe = text.match(/await (\w+)\(\(\)=>import\("\.\/(?:de|he|fr|gl)-[^"]+"\),\[\]\)/);
    if (!probe) {
      console.error("[X]   не найден динамический import словарей в " + katex);
      process.exit(2);
    }
    const helper = probe[1];
    const end = text.indexOf(":{dict:", probe.index);
    if (end === -1) {
      console.error("[X]   не найден конец цепочки словарей в " + katex);
      process.exit(2);
    }
    backup(katex);
    const patched =
      text.slice(0, end) + ':e==="ru"?await ' + helper + '(()=>import("./ru-RU.js"),[])' + text.slice(end);
    fs.writeFileSync(full, patched, "utf8");
    console.log("[OK]  подключён словарь ru-RU.js: " + katex);
  }
}

// 3. карта локалей ru -> ru-RU
{
  const owners = files.filter(
    (f) => f.endsWith(".js") && fs.readFileSync(path.join(assets, f), "utf8").includes('ru:"ru-RU"'),
  );
  if (owners.length > 0) {
    console.log('[OK]  карта локалей уже содержит ru:"ru-RU"');
  } else {
    let done = false;
    for (const f of files) {
      if (!f.endsWith(".js")) continue;
      const full = path.join(assets, f);
      const text = fs.readFileSync(full, "utf8");
      if (!text.includes('en:"en-US"') || !text.includes('"zh-CN":"zh-CN"')) continue;
      backup(f);
      fs.writeFileSync(full, text.replace('"zh-CN":"zh-CN"', '"zh-CN":"zh-CN",ru:"ru-RU"'), "utf8");
      console.log('[OK]  карта локалей: ru:"ru-RU" — ' + f);
      done = true;
      break;
    }
    if (!done) console.log("[!]   файл с картой локалей не найден (необязательно)");
  }
}

// 4. ru-flavor (необязательно): только проверяем
{
  const owners = files.filter(
    (f) => f.endsWith(".js") && fs.readFileSync(path.join(assets, f), "utf8").includes("ru-flavor"),
  );
  if (owners.length > 0) console.log("[OK]  ru-flavor.js подключён: " + owners[0]);
  else console.log("[!]   ru-flavor.js не подключён (необязательно) — словарь работает и без него");
}

console.log("\nГОТОВО. Перезапустите OpenChamber и выберите «Русский» в Настройках → Общие → Язык.");
