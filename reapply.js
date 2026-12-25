// Русская локаль OpenChamber — установщик/обновлятор.
//
//   node reapply.js                 найти OpenChamber автоматически
//   node reapply.js "D:\Apps\OpenChamber"
//   node reapply.js --dir="D:\Apps\OpenChamber"
//   node reapply.js --restore       вернуть исходные бандлы из backup-auto
//
// Скрипт не зависит от версии: поддерживает и старую схему с katex.min-*.js,
// и новую схему OpenChamber 2.12+ (store-*.js + penDragRelay-*.js). Файлы
// находятся по содержимому, поэтому работает после обновлений с новыми хэшами.
const fs = require("fs");
const path = require("path");
const os = require("os");
const { patchAsar } = require("./native-ru.js");

const KIT = __dirname;

function findAsarPath(assets) {
  try {
    const p = path.resolve(assets, "..", "..", "app.asar");
    return fs.existsSync(p) && fs.statSync(p).isFile() ? p : null;
  } catch {
    return null;
  }
}

function hasKatex(dir) {
  try {
    return fs.readdirSync(dir).some((f) => /^katex\.min-.*\.js$/.test(f));
  } catch {
    return false;
  }
}

function findStore(dir) {
  try {
    const files = fs.readdirSync(dir).filter((f) => /^store-[A-Za-z0-9_-]+\.js$/.test(f));
    for (const f of files) {
      try {
        const t = fs.readFileSync(path.join(dir, f), "utf8");
        if (t.includes("openchamber.i18n.v1") && t.includes("common.language.english")) return f;
      } catch {}
    }
  } catch {}
  return null;
}

function hasAnyLayout(dir) {
  return hasKatex(dir) || !!findStore(dir);
}

function resolveAssets(dirArg) {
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
      if (hasAnyLayout(dir)) return dir;
    }
  }
  return null;
}

function findKatex(assets) {
  try {
    return fs.readdirSync(assets).find((f) => /^katex\.min-.*\.js$/.test(f)) || null;
  } catch {
    return null;
  }
}

function backupDirFor(bundleName) {
  return path.join(KIT, "backup-auto", bundleName.replace(/\.js$/, ""));
}

// Старые версии установщика (до 2.10.1) оставляли в бэкапе уже частично
// пропатченный файл. Убираем их правки, чтобы --restore возвращал оригинал.
function sanitizeLegacyBackup(file, buf) {
  if (/^katex\.min-.*\.js$/.test(file)) {
    const text = buf.toString("utf8");
    if (text.includes('import("./ru-RU.js")')) {
      const list = text.match(/\["en","de","fr",[^\]]*\]/);
      if (!list || !list[0].includes('"ru"')) {
        return Buffer.from(
          text.replace(/:e==="ru"\?await [\w$]+\(\(\)=>import\("\.\/ru-RU\.js"\),\[\]\)/, ""),
          "utf8",
        );
      }
    }
  } else if (/^index-.*\.js$/.test(file)) {
    const text = buf.toString("utf8");
    if (text.includes('"zh-CN":"zh-CN",ru:"ru-RU"')) {
      return Buffer.from(text.replace('"zh-CN":"zh-CN",ru:"ru-RU"', '"zh-CN":"zh-CN"'), "utf8");
    }
  }
  return buf;
}

function run(options = {}) {
  const messages = [];
  const say = (line) => messages.push(line);
  const assets = resolveAssets(options.dirArg || null);

  if (!assets) {
    say("OpenChamber не найден. Укажите папку приложения:");
    say('  node reapply.js "C:\\Users\\Вы\\AppData\\Local\\Programs\\@openchamberelectron"');
    return { ok: false, code: 1, changed: false, assets: null, messages };
  }

  const files = fs.readdirSync(assets);
  const katexName = files.find((f) => /^katex\.min-.*\.js$/.test(f));
  const newStoreName = katexName ? null : findStore(assets);
  if (!katexName && !newStoreName) {
    say("Бандл локализации не найден (ни katex.min-*.js, ни store-*.js): " + assets);
    return { ok: false, code: 1, changed: false, assets, messages };
  }

  const markerName = katexName || newStoreName;
  const backupDir = backupDirFor(markerName);

  const backup = (file) => {
    const dest = path.join(backupDir, file);
    if (fs.existsSync(dest)) return;
    fs.mkdirSync(backupDir, { recursive: true });
    const src = fs.readFileSync(path.join(assets, file));
    fs.writeFileSync(dest, sanitizeLegacyBackup(file, src));
  };

  if (options.restore) {
    let restored = 0;
    const saved = fs.existsSync(backupDir) ? fs.readdirSync(backupDir).filter((f) => f.endsWith(".js")) : [];
    for (const file of saved) {
      fs.copyFileSync(path.join(backupDir, file), path.join(assets, file));
      restored++;
    }
    const asarPath = findAsarPath(assets);
    const asarBackup = path.join(KIT, "backup-auto", "app.asar", "app.asar");
    if (asarPath && fs.existsSync(asarBackup)) {
      try {
        fs.copyFileSync(asarBackup, asarPath);
        restored++;
      } catch (e) {
        say("[X]   не удалось восстановить app.asar: " + ((e && e.message) || e));
        return { ok: false, code: 2, changed: false, assets, messages };
      }
    }
    if (restored === 0) {
      say("Нет резервных копий для " + markerName + " в " + path.join(KIT, "backup-auto"));
      return { ok: true, code: 0, changed: false, assets, messages };
    }
    say("[OK]  восстановлено файлов: " + restored + " — перезапустите OpenChamber");
    return { ok: true, code: 0, changed: true, assets, messages };
  }

  say("OpenChamber: " + assets);
  let changed = false;
  const errors = [];

  // 1. Словари (копируем, только если отличаются, чтобы не дёргать watcher).
  for (const name of ["ru-RU.js", "ru-flavor.js"]) {
    const src = path.join(KIT, name);
    const dest = path.join(assets, name);
    if (!fs.existsSync(src)) {
      if (name === "ru-RU.js") {
        errors.push("В папке установщика нет " + name);
        continue;
      }
      say("[!]   " + name + " отсутствует в установщике — пропускаю");
      continue;
    }
    const srcBuf = fs.readFileSync(src);
    let same = false;
    try {
      same = fs.readFileSync(dest).equals(srcBuf);
    } catch {}
    if (!same) {
      fs.writeFileSync(dest, srcBuf);
      changed = true;
      say("[OK]  словарь " + name + " записан");
    } else {
      say("[OK]  словарь " + name + " актуален");
    }
  }

  if (newStoreName) {
    // ---- OpenChamber 2.12+: i18n-store + locale chunks + flavor loader ----
    const storePath = path.join(assets, newStoreName);
    const originalStore = fs.readFileSync(storePath, "utf8");
    let st = originalStore;

    // список языков
    {
      const list = st.match(/\[`en`,`de`,`fr`[^\]]*\]/);
      if (!list) {
        say("[!]   список языков не найден в " + newStoreName + " (возможно, изменился формат)");
      } else if (list[0].includes("`ru`")) {
        say('[OK]  "ru" уже в списке языков');
      } else {
        st = st.replace(list[0], list[0].slice(0, -1) + ",`ru`]");
        say('[OK]  язык "ru" добавлен в список языков');
      }
    }

    // карта подписей языков
    {
      const map = st.match(/\{en:`common\.language\.english`,fr:[^}]*\}/);
      if (!map) {
        say("[!]   карта подписей языков не найдена в " + newStoreName);
      } else if (map[0].includes("ru:`common.language.russian`")) {
        say("[OK]  подпись языка ru уже в карте");
      } else {
        st = st.replace(map[0], map[0].slice(0, -1) + ",ru:`common.language.russian`}");
        say("[OK]  подпись языка ru добавлена в карту");
      }
    }

    // подпись «Русский» в базовом английском словаре (чтобы её видел и английский UI)
    {
      if (st.includes('"common.language.russian"')) {
        say("[OK]  подпись common.language.russian уже в базовом словаре");
      } else {
        const anchor = '"common.language.english":`English`,';
        if (st.includes(anchor)) {
          st = st.replace(anchor, anchor + '"common.language.russian":`Русский`,');
          say("[OK]  подпись «Русский» добавлена в базовый словарь");
        } else {
          say("[!]   якорь common.language.english не найден в " + newStoreName);
        }
      }
    }

    // определение локали ru / ru-*
    {
      if (st.includes("return`ru`")) {
        say("[OK]  определение локали ru уже есть");
      } else {
        const anchor = "if(t2.startsWith(`en`))return`en`;";
        if (st.includes(anchor)) {
          st = st.replace(anchor, anchor + "if(t2===`ru`||t2.startsWith(`ru-`))return`ru`;");
          say("[OK]  определение локали ru добавлено");
        } else {
          say("[!]   функция определения локали не найдена в " + newStoreName);
        }
      }
    }

    // загрузчик словаря ru-RU.js в dl(e2)
    {
      if (st.includes('import("./ru-RU.js")')) {
        say("[OK]  ветка импорта ru-RU.js уже подключена: " + newStoreName);
      } else {
        const probe = st.match(/e2===`gl`\?await ([\w$]+)\(\(\)=>import\("\.\/gl-[^"]+"\),\[\]\):\{dict:U\}\)\.dict/);
        if (!probe) {
          errors.push("не найден динамический import словарей в " + newStoreName);
        } else {
          const anchor = probe[0];
          const fn = probe[1];
          const repl = anchor.replace(
            ":{dict:U}).dict",
            ":e2===`ru`?await " + fn + '(()=>import("./ru-RU.js"),[]):{dict:U}).dict',
          );
          st = st.replace(anchor, repl);
          say("[OK]  подключён словарь ru-RU.js: " + newStoreName);
        }
      }
    }

    if (errors.length === 0 && st !== originalStore) {
      backup(newStoreName);
      fs.writeFileSync(storePath, st, "utf8");
      changed = true;
    }

    // загрузчик шутливых фраз (flavor) в penDragRelay-*.js
    {
      const penName = files.find((f) => /^penDragRelay-.*\.js$/.test(f));
      if (!penName) {
        say("[!]   penDragRelay-*.js не найден (шутливые фразы не подключены)");
      } else {
        const penPath = path.join(assets, penName);
        const penText = fs.readFileSync(penPath, "utf8");
        const map = penText.match(/de:\(\)=>([\w$]+)\(\(\)=>import\("\.\/de-[^"]+"\),\[\]\)/);
        if (!map) {
          say("[!]   загрузчик ru-flavor.js не найден в " + penName);
        } else if (penText.includes('import("./ru-flavor.js")')) {
          say("[OK]  ru-flavor.js уже подключён: " + penName);
        } else {
          const anchor = map[0];
          const addition = ",ru:()=>" + map[1] + '(()=>import("./ru-flavor.js"),[])';
          const patched = penText.replace(anchor, anchor + addition);
          if (patched !== penText) {
            backup(penName);
            fs.writeFileSync(penPath, patched, "utf8");
            changed = true;
            say("[OK]  ru-flavor.js подключён: " + penName);
          }
        }
      }
    }
  } else {
    // ---- Старая схема (OpenChamber <= 2.11): katex.min-*.js + index-*.js ----
    const katexPath = path.join(assets, katexName);
    const original = fs.readFileSync(katexPath, "utf8");
    let text = original;

    // 2a. ветка e==="ru" в динамическом import словарей
    if (text.includes('import("./ru-RU.js")')) {
      say("[OK]  ветка импорта ru-RU.js уже подключена: " + katexName);
    } else {
      const probe = text.match(/await ([\w$]+)\(\(\)=>import\("\.\/(?:de|he|fr|gl|uk|it|nl)-[^"]+"\),\[\]\)/);
      const end = probe ? text.indexOf(":{dict:", probe.index) : -1;
      if (!probe || end === -1) {
        errors.push("не найден динамический import словарей в " + katexName);
      } else {
        text = text.slice(0, end) + ':e==="ru"?await ' + probe[1] + '(()=>import("./ru-RU.js"),[])' + text.slice(end);
        say("[OK]  подключён словарь ru-RU.js: " + katexName);
      }
    }

    // 2b. список доступных языков (LOCALES)
    {
      const list = text.match(/\["en","de","fr",[^\]]*\]/);
      if (!list) {
        say("[!]   список языков не найден в " + katexName + " (возможно, изменился формат)");
      } else if (list[0].includes('"ru"')) {
        say('[OK]  "ru" уже в списке языков');
      } else {
        text = text.replace(list[0], list[0].slice(0, -1) + ',"ru"]');
        say('[OK]  язык "ru" добавлен в список языков');
      }
    }

    // 2c. карта подписей языков
    {
      const map = text.match(/\{en:"common\.language\.english",[^}]*\}/);
      if (!map) {
        say("[!]   карта подписей языков не найдена в " + katexName);
      } else if (map[0].includes('ru:"common.language.russian"')) {
        say("[OK]  подпись языка ru уже в карте");
      } else {
        text = text.replace(map[0], map[0].slice(0, -1) + ',ru:"common.language.russian"}');
        say("[OK]  подпись языка ru добавлена в карту");
      }
    }

    // 2d. подпись для русского в базовом словаре (в списке показываем «Русский»)
    {
      const ruLabel = '"common.language.russian":"\\u0420\\u0443\\u0441\\u0441\\u043a\\u0438\\u0439"';
      if (text.includes(ruLabel)) {
        say("[OK]  подпись common.language.russian уже в базовом словаре");
      } else if (text.includes('"common.language.russian":"Russian"')) {
        text = text.replace('"common.language.russian":"Russian"', ruLabel);
        say("[OK]  подпись в списке языков исправлена на «Русский»");
      } else {
        const anchor = '"common.language.english":"English",';
        if (text.includes(anchor)) {
          text = text.replace(anchor, anchor + ruLabel + ",");
          say("[OK]  подпись «Русский» добавлена в базовый словарь");
        } else {
          say("[!]   базовый словарь с common.language.english не найден в " + katexName);
        }
      }
    }

    // 2e. определение локали из языка системы/настроек (ru, ru-RU, ru_RU)
    {
      if (/return"ru"/.test(text)) {
        say("[OK]  определение локали ru уже есть");
      } else {
        const anchor = 'if(t.startsWith("en"))return"en";';
        if (text.includes(anchor)) {
          text = text.replace(anchor, anchor + 'if(t==="ru"||t.startsWith("ru-"))return"ru";');
          say("[OK]  определение локали ru добавлено");
        } else {
          say("[!]   функция определения локали не найдена в " + katexName);
        }
      }
    }

    if (errors.length === 0 && text !== original) {
      backup(katexName);
      fs.writeFileSync(katexPath, text, "utf8");
      changed = true;
    }

    // 2f. загрузчик шутливых фраз (flavor): q_t["ru"] должен возвращать ru-flavor.js,
    //     иначе переключение на ru падает с "q_t[t] is not a function".
    {
      const candidates = fs
        .readdirSync(assets)
        .filter((f) => {
          if (!f.endsWith(".js") || f === katexName || f.startsWith("ru-") || f.startsWith("vendor-")) return false;
          if (/^(share-document|sw)\.js$/.test(f)) return false;
          if (/^(ar|de|es|fr|gl|he|it|ja|ko|nl|pl|pt-BR|tr|uk|zh-CN|zh-TW)-[A-Za-z0-9_-]+\.js$/.test(f)) return false;
          try {
            const st2 = fs.statSync(path.join(assets, f));
            return st2.size > 300 * 1024 && st2.size < 12 * 1024 * 1024;
          } catch {
            return false;
          }
        });
      let flavorFound = false;
      for (const f of candidates) {
        const full = path.join(assets, f);
        let t;
        try {
          t = fs.readFileSync(full, "utf8");
        } catch {
          continue;
        }
        const map = t.match(/de:\(\)=>([\w$]+)\(\(\)=>import\("\.\/de-[^"]+"\),\[\]\)/);
        if (!map) continue;
        flavorFound = true;
        if (t.includes('import("./ru-flavor.js")')) {
          say("[OK]  ru-flavor.js уже подключён: " + f);
        } else {
          const anchor = map[0];
          const addition = ',ru:()=>' + map[1] + '(()=>import("./ru-flavor.js"),[])';
          const patched = t.replace(anchor, anchor + addition);
          if (patched !== t) {
            backup(f);
            fs.writeFileSync(full, patched, "utf8");
            changed = true;
            say("[OK]  ru-flavor.js подключён: " + f);
          }
        }
        break;
      }
      if (!flavorFound) {
        say("[!]   загрузчик ru-flavor.js не найден (переключение может работать без шутливых фраз)");
      }
    }

    // 3. карта локалей ru -> ru-RU (обычно в index-*.js)
    {
      const readIf = (f) => {
        try {
          return fs.readFileSync(path.join(assets, f), "utf8");
        } catch {
          return "";
        }
      };
      const jsFiles = fs.readdirSync(assets).filter((f) => f.endsWith(".js") && f !== katexName && !f.startsWith("ru-"));
      const indexFiles = jsFiles.filter((f) => /^index-.*\.js$/.test(f));
      const mapOwners = indexFiles.filter((f) => readIf(f).includes('ru:"ru-RU"'));
      if (mapOwners.length > 0) {
        say('[OK]  карта локалей уже содержит ru:"ru-RU"');
      } else {
        let target = indexFiles.find((f) => {
          const t = readIf(f);
          return t.includes('en:"en-US"') && t.includes('de:"de-DE"');
        });
        if (!target) {
          target = jsFiles.find((f) => {
            if (/^(katex\.min|vendor-|share-document|sw)/.test(f)) return false;
            const t = readIf(f);
            if (t.length > 2000000) return false;
            return t.includes('en:"en-US"') && t.includes('de:"de-DE"') && t.includes('"zh-CN":"zh-CN"');
          });
        }
        if (target) {
          const t = readIf(target);
          const patched = t.replace('en:"en-US",', 'en:"en-US",ru:"ru-RU",');
          if (patched !== t) {
            backup(target);
            fs.writeFileSync(path.join(assets, target), patched, "utf8");
            changed = true;
            say('[OK]  карта локалей: ru:"ru-RU" — ' + target);
          } else {
            say("[!]   не удалось добавить ru:\"ru-RU\" в " + target);
          }
        } else {
          say("[!]   файл с картой локалей не найден (необязательно)");
        }
      }
    }
  }

  // 4. Нативное меню Electron (app.asar): главное меню, трей, контекстные меню, диалоги.
  {
    const asarPath = findAsarPath(assets);
    if (!asarPath) {
      say("[=]   app.asar не найден — нативное меню не патчится");
    } else if (errors.length === 0) {
      try {
        const ruSrc = fs.readFileSync(path.join(KIT, "ru-RU.js"), "utf8");
        const ruDict = JSON.parse(ruSrc.slice(ruSrc.indexOf("{"), ruSrc.lastIndexOf("};export") + 1));
        const backupFile = path.join(KIT, "backup-auto", "app.asar", "app.asar");
        const res = patchAsar(asarPath, { ruDict, backupFile, say });
        if (res.skipped) {
          say("[!]   нативное меню: " + res.skipped);
        } else if (res.changed) {
          changed = true;
          say("[OK]  нативное меню переведено: app.asar (" + res.updated.join(", ") + ")");
        } else {
          say("[OK]  нативное меню уже переведено: app.asar");
        }
      } catch (e) {
        errors.push("не удалось перевести нативное меню (app.asar): " + ((e && e.message) || e));
      }
    }
  }

  if (errors.length > 0) {
    for (const e of errors) say("[X]   " + e);
    return { ok: false, code: 2, changed: false, assets, messages };
  }

  if (changed) {
    say("\nГОТОВО. Перезапустите OpenChamber (или обновите страницу) и выберите «Русский» в Настройках → Внешний вид → Локализация → Язык.");
  }
  return { ok: true, code: 0, changed, assets, messages };
}

if (require.main === module) {
  const args = process.argv.slice(2);
  const restore = args.includes("--restore");
  const dirArg = (() => {
    const plain = args.find((a) => !a.startsWith("--"));
    if (plain) return plain;
    const named = args.find((a) => a.startsWith("--dir="));
    return named ? named.slice("--dir=".length).replace(/^"|"$/g, "") : null;
  })();
  const result = run({ dirArg, restore });
  for (const line of result.messages) console.log(line);
  process.exit(result.code);
}

module.exports = { run, resolveAssets, findKatex, findStore, backupDirFor, KIT };
