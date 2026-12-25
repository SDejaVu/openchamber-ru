// Перевод нативного меню OpenChamber (Electron main process в app.asar):
// главное меню и меню в трее, контекстные меню, диалоги обновления и расширений.
// OpenChamber 2.12+ хранит словари локалей main-процесса в dist-bundle/main.mjs
// и dist-bundle/early-startup.mjs внутри resources/app.asar. Скрипт добавляет
// в них русские блоки (ru) и пересобирает app.asar, обновляя смещения и SHA-256.
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

// Русские подписи для словарей, которых нет в web-словаре ru-RU.js.
const NATIVE_RU = {
  "MENU_LOCALE_DICTIONARIES": {
    "dock.markAllRead": "Отметить все как прочитанные",
    "dock.unread": "Непрочитанные",
    "dock.untitledSession": "Сессия без названия",
    "app.name": "OpenChamber",
    "splash.connectingTo": "Подключение к {host}…",
    "about": "О программе OpenChamber",
    "checkForUpdates": "Проверить обновления",
    "settings": "Настройки",
    "reloadWebview": "Перезагрузить интерфейс",
    "restart": "Перезапустить",
    "commandPalette": "Палитра команд",
    "file": "Файл",
    "edit": "Правка",
    "view": "Вид",
    "go": "Переход",
    "window": "Окно",
    "help": "Справка",
    "newWindow": "Новое окно",
    "newSession": "Новая сессия",
    "newWorktree": "Новое рабочее дерево",
    "newMiniChat": "Новое окно мини-чата",
    "addWorkspace": "Добавить рабочую область",
    "undo": "Отменить",
    "redo": "Повторить",
    "cut": "Вырезать",
    "copy": "Копировать",
    "addSelectionToChat": "Добавить выделенное в чат",
    "paste": "Вставить",
    "selectAll": "Выделить всё",
    "toggleRightSidebar": "Показать или скрыть правую панель",
    "openGitSidebar": "Открыть панель Git",
    "openFilesSidebar": "Открыть панель файлов",
    "toggleTerminalDock": "Показать или скрыть панель терминала",
    "toggleContextPanelExpanded": "Развернуть или свернуть панель",
    "lightTheme": "Светлая тема",
    "darkTheme": "Тёмная тема",
    "systemTheme": "Системная тема",
    "toggleSessionSidebar": "Показать или скрыть боковую панель сессий",
    "toggleMemoryDebug": "Показать или скрыть отладку памяти",
    "toggleDeveloperTools": "Показать или скрыть инструменты разработчика",
    "reload": "Перезагрузить",
    "forceReload": "Принудительная перезагрузка",
    "toggleFullScreen": "Полноэкранный режим",
    "back": "Назад",
    "forward": "Вперёд",
    "previousSession": "Предыдущая сессия",
    "nextSession": "Следующая сессия",
    "previousProject": "Предыдущий проект",
    "nextProject": "Следующий проект",
    "minimize": "Свернуть",
    "zoom": "Масштаб",
    "zoomIn": "Увеличить масштаб",
    "zoomOut": "Уменьшить масштаб",
    "resetZoom": "Сбросить масштаб",
    "close": "Закрыть",
    "keyboardShortcuts": "Горячие клавиши",
    "showDiagnostics": "Показать диагностику",
    "clearCache": "Очистить кеш",
    "reportABug": "Сообщить об ошибке",
    "suggestFeature": "Предложить идею",
    "joinDiscord": "Присоединиться к Discord",
    "services": "Службы",
    "hide": "Скрыть",
    "hideOthers": "Скрыть остальные",
    "quit": "Выйти"
  },
  "CONTEXT_MENU_LABEL_DICTIONARIES": {
    "copy": "&Копировать",
    "copyImage": "Копировать &изображение",
    "copyImageAddress": "&Копировать адрес изображения",
    "copyLink": "Копировать с&сылку",
    "copyVideoAddress": "Копировать адрес ви&део",
    "cut": "&Вырезать",
    "inspect": "&Просмотреть код",
    "learnSpelling": "&Запомнить написание",
    "lookUpSelection": "Найти «{selection}»",
    "paste": "&Вставить",
    "pasteAndMatchStyle": "Вставить и применить &стиль",
    "saveImage": "&Сохранить изображение",
    "saveImageAs": "Сохранить изоб&ражение как…",
    "saveLinkAs": "Сохранить ссылку как…",
    "saveVideo": "Сохранить ви&део",
    "saveVideoAs": "Сохранить видео как…",
    "searchWithGoogle": "&Поиск в Google",
    "selectAll": "Выделить &всё",
    "services": "Службы"
  },
  "TRAY_LOCALE_DICTIONARIES": {
    "needsAttention": "Требует внимания",
    "allowOnce": "Разрешить один раз",
    "allowAlways": "Всегда разрешать",
    "deny": "Запретить",
    "openInApp": "Открыть в приложении",
    "more": "Ещё {count}…",
    "sessions": "Сессии",
    "noActiveSessions": "Нет активных сессий",
    "untitledSession": "Сессия без названия",
    "usageUsed": "Использование (израсходовано)",
    "usageRemaining": "Использование (осталось)",
    "showWindow": "Показать окно",
    "hideWindow": "Скрыть окно",
    "showApp": "Показать OpenChamber",
    "quitApp": "Выйти из OpenChamber",
    "sessionFallback": "Сессия",
    "permissionRequest": "Запрос разрешения",
    "question": "Вопрос",
    "tooltipNoSessions": "OpenChamber — нет активных сессий",
    "awaitingApproval": "Ждут одобрения: {count}",
    "withErrors": "С ошибками: {count}",
    "working": "Работают: {count}",
    "unread": "Непрочитанных: {count}",
    "sessionOne": "{count} сессия",
    "sessionFew": "{count} сессии",
    "sessionMany": "{count} сессий",
    "idle": "простой"
  },
  "SERVER_SERVICE_LOCALE_DICTIONARIES": {
    "quitAndStop": "Выйти и остановить сервер"
  }
};

const NATIVE_DICTS = {
  "dist-bundle/main.mjs": {
    native: [
      "MENU_LOCALE_DICTIONARIES",
      "CONTEXT_MENU_LABEL_DICTIONARIES",
      "TRAY_LOCALE_DICTIONARIES",
      "SERVER_SERVICE_LOCALE_DICTIONARIES",
    ],
    i18n: ["updateIdleI18n", "pluginPanelI18n", "connectLinkHeadersI18n"],
  },
  "dist-bundle/early-startup.mjs": {
    native: ["MENU_LOCALE_DICTIONARIES", "CONTEXT_MENU_LABEL_DICTIONARIES", "TRAY_LOCALE_DICTIONARIES"],
    i18n: [],
  },
};

function sha256Hex(buf) {
  return crypto.createHash("sha256").update(buf).digest("hex");
}

function readAsar(asarPath) {
  const fd = fs.openSync(asarPath, "r");
  try {
    const head = Buffer.alloc(16);
    fs.readSync(fd, head, 0, 16, 0);
    const headerPickleSize = head.readUInt32LE(4);
    const jsonSize = head.readUInt32LE(12);
    const jsonBuf = Buffer.alloc(jsonSize);
    fs.readSync(fd, jsonBuf, 0, jsonSize, 16);
    const header = JSON.parse(jsonBuf.toString("utf8"));
    const baseOffset = 8 + headerPickleSize;
    const stat = fs.fstatSync(fd);
    const data = Buffer.alloc(Math.max(0, stat.size - baseOffset));
    if (data.length > 0) fs.readSync(fd, data, 0, data.length, baseOffset);
    return { header, baseOffset, data };
  } finally {
    fs.closeSync(fd);
  }
}

function buildAsar(header, data) {
  const jsonBuf = Buffer.from(JSON.stringify(header), "utf8");
  const pad = (4 - (jsonBuf.length % 4)) % 4;
  const jsonPaddedLen = jsonBuf.length + pad;
  const innerSize = 4 + jsonPaddedLen;
  const headerPickleSize = 4 + innerSize;
  const head = Buffer.alloc(8 + headerPickleSize);
  head.writeUInt32LE(4, 0);
  head.writeUInt32LE(headerPickleSize, 4);
  head.writeUInt32LE(innerSize, 8);
  head.writeUInt32LE(jsonBuf.length, 12);
  jsonBuf.copy(head, 16);
  return Buffer.concat([head, data]);
}

function walkEntry(header, relPath) {
  const parts = relPath.split("/");
  let node = header;
  for (const part of parts) {
    if (!node || !node.files || !Object.prototype.hasOwnProperty.call(node.files, part)) return null;
    node = node.files[part];
  }
  return node;
}

function readEntry(archive, entry) {
  const offset = Number(entry.offset);
  return archive.data.subarray(offset, offset + Number(entry.size));
}

function findDictRange(text, name) {
  const re = new RegExp("(^|\\n)(?:var|const|let)\\s+" + name + "\\s*=\\s*\\{");
  const m = re.exec(text);
  if (!m) return null;
  const start = m.index + m[1].length;
  const close = text.indexOf("\n};", start);
  if (close < 0) return null;
  return { start, close, body: text.slice(start, close) };
}

function collectEnKeys(body) {
  const lines = body.split("\n");
  let i = lines.findIndex((l) => l === "  en: {");
  if (i < 0) return [];
  const keys = [];
  for (i += 1; i < lines.length; i++) {
    const l = lines[i];
    if (/^  \}(,?)$/.test(l)) break;
    const m = /^    (?:"((?:[^"\\]|\\.)+)"|([A-Za-z0-9_$]+))\s*:/.exec(l);
    if (m) {
      let key = m[2];
      if (key === undefined) {
        try {
          key = JSON.parse('"' + m[1] + '"');
        } catch {
          key = m[1];
        }
      }
      keys.push(key);
    }
  }
  return keys;
}

function patchDict(text, name, ruEntries) {
  const range = findDictRange(text, name);
  if (!range) return { found: false, text, changed: false };
  const entries = Object.entries(ruEntries)
    .filter(([, v]) => typeof v === "string")
    .map(([k, v]) => "    " + JSON.stringify(k) + ": " + JSON.stringify(v))
    .join(",\n");
  const body = range.body;
  const ruStart = body.lastIndexOf("\n  ru: {");
  let newBody;
  if (ruStart >= 0) {
    newBody = body.slice(0, ruStart) + "\n  ru: {\n" + entries + "\n  }";
  } else {
    newBody = body + ",\n  ru: {\n" + entries + "\n  }";
  }
  const newText = text.slice(0, range.start) + newBody + text.slice(range.close);
  return { found: true, text: newText, changed: newText !== text };
}

function ruEntriesFromWebDict(dictBody, ruDict) {
  const keys = collectEnKeys(dictBody);
  if (keys.length === 0) return { error: "не найден английский блок" };
  const entries = {};
  const missing = [];
  for (const k of keys) {
    if (typeof ruDict[k] === "string") entries[k] = ruDict[k];
    else missing.push(k);
  }
  if (missing.length > 0) return { error: "в ru-RU.js нет ключей: " + missing.slice(0, 5).join(", ") + (missing.length > 5 ? "…" : "") };
  return { entries };
}

function patchBundle(text, relPath, ruDict) {
  const spec = NATIVE_DICTS[relPath];
  const result = { changed: false, updated: [], missing: [], i18nMissing: [] };
  // Уже пропатченный и сжатый бандл (однострочный) не разбираем построчно.
  const minified = text.split("\n").length < 200 || !text.includes("\n};");
  if (minified && text.includes("О программе OpenChamber")) {
    result.text = text;
    return result;
  }
  let current = text;
  for (const name of spec.native) {
    const ruEntries = NATIVE_RU[name];
    if (!ruEntries) continue;
    const r = patchDict(current, name, ruEntries);
    if (!r.found) {
      result.missing.push(name);
      continue;
    }
    current = r.text;
    if (r.changed) result.updated.push(name);
  }
  for (const name of spec.i18n) {
    const range = findDictRange(current, name);
    if (!range) {
      result.missing.push(name);
      continue;
    }
    const built = ruEntriesFromWebDict(range.body, ruDict);
    if (built.error) {
      result.i18nMissing.push(name + ": " + built.error);
      continue;
    }
    const r = patchDict(current, name, built.entries);
    if (r.found) {
      current = r.text;
      if (r.changed) result.updated.push(name);
    }
  }
  result.text = current;
  result.changed = current !== text;
  return result;
}

function patchAsar(asarPath, options = {}) {
  const ruDict = options.ruDict || {};
  const say = options.say || (() => {});
  const archive = readAsar(asarPath);
  const appends = [];
  const result = { changed: false, updated: [], skipped: null };
  let offset = archive.data.length;
  let mainPatchedText = null;

  for (const relPath of Object.keys(NATIVE_DICTS)) {
    const entry = walkEntry(archive.header, relPath);
    if (!entry || entry.unpacked) {
      if (relPath === "dist-bundle/main.mjs") {
        result.skipped = "в app.asar нет " + relPath + " (неизвестная версия)";
        return result;
      }
      say("[!]   нативное меню: в app.asar нет " + relPath + " — пропускаю");
      continue;
    }
    const original = readEntry(archive, entry).toString("utf8");
    const patched = patchBundle(original, relPath, ruDict);
    for (const m of patched.missing) say("[!]   нативное меню: словарь " + m + " не найден в " + path.basename(relPath));
    for (const m of patched.i18nMissing) say("[!]   нативное меню: " + m);
    if (!patched.changed) continue;

    const buf = Buffer.from(patched.text, "utf8");
    entry.size = buf.length;
    entry.offset = String(offset);
    offset += buf.length;
    if (entry.integrity) {
      const blockSize = Number(entry.integrity.blockSize) || 4 * 1024 * 1024;
      const blocks = [];
      for (let i = 0; i < buf.length; i += blockSize) blocks.push(sha256Hex(buf.subarray(i, i + blockSize)));
      entry.integrity.hash = sha256Hex(buf);
      entry.integrity.blocks = blocks;
    }
    appends.push(buf);
    result.updated.push(relPath);
    if (relPath === "dist-bundle/main.mjs") mainPatchedText = patched.text;
  }

  if (appends.length === 0) {
    result.changed = false;
    return result;
  }

  // Резервная копия оригинала: обновляем её, если текущий app.asar ещё не пропатчен нами.
  if (options.backupFile) {
    try {
      const backupExists = fs.existsSync(options.backupFile);
      const mainEntry = walkEntry(archive.header, "dist-bundle/main.mjs");
      const originalMain = mainEntry ? readEntry(archive, mainEntry).toString("utf8") : "";
      const alreadyPatched = originalMain.includes("О программе OpenChamber");
      if (!backupExists || !alreadyPatched) {
        fs.mkdirSync(path.dirname(options.backupFile), { recursive: true });
        fs.copyFileSync(asarPath, options.backupFile);
      }
    } catch (e) {
      say("[!]   нативное меню: не удалось сохранить резервную копию app.asar: " + ((e && e.message) || e));
    }
  }

  const out = buildAsar(archive.header, Buffer.concat([archive.data, ...appends]));
  const tmp = asarPath + ".ru-tmp-" + process.pid;
  try {
    fs.writeFileSync(tmp, out);
  } catch (e) {
    try { fs.unlinkSync(tmp); } catch {}
    throw new Error("не удалось записать временный app.asar: " + ((e && e.message) || e));
  }
  try {
    fs.renameSync(tmp, asarPath);
  } catch (e) {
    try { fs.unlinkSync(tmp); } catch {}
    const msg = (e && e.code) ? e.code : String(e);
    throw new Error("app.asar занят или недоступен для записи (" + msg + "); закройте OpenChamber и повторите");
  }
  result.changed = true;
  return result;
}

module.exports = { patchAsar, NATIVE_RU };
