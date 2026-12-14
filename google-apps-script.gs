/**
 * 欠款記帳本 — Google 試算表雲端同步腳本（Google Apps Script）
 *
 * 使用步驟：
 * 1. 新建一個 Google 試算表（https://sheets.new）
 * 2. 上方選單點「擴充功能」→「Apps Script」
 * 3. 把編輯器原本的程式碼全部刪掉，貼上這整份程式碼並按儲存（Ctrl+S）
 * 4. （選填）修改下方的 SYNC_PASSCODE，設一組你們兩個人知道的同步密碼
 * 5. 點右上角「部署」→「新增部署作業」→ 類型選「網頁應用程式」
 *    - 執行身分：我
 *    - 誰可以存取：所有人
 * 6. 按「部署」並完成授權後，複製「網頁應用程式網址」（結尾是 /exec）
 * 7. 貼到欠款記帳本網頁的「☁️ 雲端同步」設定中即可！
 */

// 選填：設一組同步密碼（例如 "1234" 或 "my-secret"）；留空 "" 代表不設密碼
const SYNC_PASSCODE = "";

const SHEET_RECORDS = "紀錄";
const SHEET_SETTINGS = "設定";
const RECORD_HEADERS = [
  "id",
  "日期",
  "方向代碼",
  "方向顯示",
  "項目",
  "分類",
  "金額",
  "已歸還",
  "歸還日期",
  "備註",
  "建立時間",
];

function jsonResponse(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(
    ContentService.MimeType.JSON
  );
}

function verifyPasscode(token) {
  if (!SYNC_PASSCODE) return true;
  return String(token || "") === String(SYNC_PASSCODE);
}

function getOrCreateSheets() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();

  let recSheet = ss.getSheetByName(SHEET_RECORDS);
  if (!recSheet) {
    recSheet = ss.insertSheet(SHEET_RECORDS);
    recSheet.getRange(1, 1, 1, RECORD_HEADERS.length).setValues([RECORD_HEADERS]);
    recSheet.setFrozenRows(1);
  } else if (recSheet.getLastRow() === 0) {
    recSheet.getRange(1, 1, 1, RECORD_HEADERS.length).setValues([RECORD_HEADERS]);
    recSheet.setFrozenRows(1);
  }

  let setSheet = ss.getSheetByName(SHEET_SETTINGS);
  if (!setSheet) {
    setSheet = ss.insertSheet(SHEET_SETTINGS);
    setSheet.getRange(1, 1, 1, 2).setValues([["設定項目", "值"]]);
    setSheet.setFrozenRows(1);
  } else if (setSheet.getLastRow() === 0) {
    setSheet.getRange(1, 1, 1, 2).setValues([["設定項目", "值"]]);
    setSheet.setFrozenRows(1);
  }

  return { recSheet, setSheet };
}

function readState() {
  const { recSheet, setSheet } = getOrCreateSheets();

  // Read settings
  const settingsMap = {};
  const setLastRow = setSheet.getLastRow();
  if (setLastRow >= 2) {
    const rows = setSheet.getRange(2, 1, setLastRow - 1, 2).getValues();
    rows.forEach(function (row) {
      const key = String(row[0] || "").trim();
      if (key) {
        settingsMap[key] = row[1];
      }
    });
  }

  const hasSettings = Boolean(settingsMap.myName || settingsMap.sisterName || settingsMap.currency);
  const settings = hasSettings
    ? {
        myName: String(settingsMap.myName || "A"),
        sisterName: String(settingsMap.sisterName || "B"),
        currency: String(settingsMap.currency || "NT$"),
      }
    : null;

  // Read records
  const records = [];
  const recLastRow = recSheet.getLastRow();
  if (recLastRow >= 2) {
    const rows = recSheet.getRange(2, 1, recLastRow - 1, RECORD_HEADERS.length).getValues();
    rows.forEach(function (row) {
      const id = String(row[0] || "").trim();
      const amount = Number(row[6]);
      if (!id || !(amount > 0)) return;

      let dateStr = "";
      if (row[1] instanceof Date) {
        dateStr = Utilities.formatDate(row[1], Session.getScriptTimeZone(), "yyyy-MM-dd");
      } else {
        dateStr = String(row[1] || "");
      }

      let paidAtStr = null;
      if (row[8] instanceof Date) {
        paidAtStr = Utilities.formatDate(row[8], Session.getScriptTimeZone(), "yyyy-MM-dd");
      } else if (String(row[8] || "").trim()) {
        paidAtStr = String(row[8]).trim();
      }

      const paidRaw = row[7];
      const paid =
        paidRaw === true ||
        String(paidRaw).toLowerCase() === "true" ||
        String(paidRaw) === "已歸還";

      records.push({
        id: id,
        date: dateStr,
        direction: String(row[2] || "sister_owes_me"),
        item: String(row[4] || ""),
        category: String(row[5] || "其他"),
        amount: amount,
        paid: paid,
        paidAt: paid ? paidAtStr : null,
        note: String(row[9] || ""),
        createdAt: Number(row[10]) || 0,
      });
    });
  }

  return {
    ok: true,
    hasData: hasSettings || records.length > 0,
    settings: settings,
    records: records,
    updatedAt: settingsMap.updatedAt || null,
  };
}

function writeState(payload) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const { recSheet, setSheet } = getOrCreateSheets();
    const nowIso = new Date().toISOString();

    const s = payload.settings || {};
    const myName = String(s.myName || "A").trim() || "A";
    const sisterName = String(s.sisterName || "B").trim() || "B";
    const currency = String(s.currency || "NT$").trim() || "NT$";

    // Write settings
    const setRows = [
      ["設定項目", "值"],
      ["myName", myName],
      ["sisterName", sisterName],
      ["currency", currency],
      ["updatedAt", nowIso],
    ];
    setSheet.clearContents();
    setSheet.getRange(1, 1, setRows.length, 2).setValues(setRows);

    // Write records
    const list = Array.isArray(payload.records) ? payload.records : [];
    const recRows = [RECORD_HEADERS];
    list.forEach(function (r) {
      if (!r || !r.id || !(Number(r.amount) > 0)) return;
      const dir = r.direction === "me_owes_sister" ? "me_owes_sister" : "sister_owes_me";
      const dirDisplay =
        dir === "sister_owes_me" ? sisterName + " 欠 " + myName : myName + " 欠 " + sisterName;
      recRows.push([
        String(r.id),
        String(r.date || ""),
        dir,
        dirDisplay,
        String(r.item || ""),
        String(r.category || "其他"),
        Number(r.amount),
        r.paid ? "已歸還" : "未歸還",
        r.paid && r.paidAt ? String(r.paidAt) : "",
        String(r.note || ""),
        Number(r.createdAt) || Date.now(),
      ]);
    });

    recSheet.clearContents();
    recSheet.getRange(1, 1, recRows.length, RECORD_HEADERS.length).setValues(recRows);

    return {
      ok: true,
      updatedAt: nowIso,
      count: recRows.length - 1,
    };
  } finally {
    lock.releaseLock();
  }
}

function doGet(e) {
  try {
    const token = e && e.parameter ? e.parameter.token : "";
    if (!verifyPasscode(token)) {
      return jsonResponse({ ok: false, error: "INVALID_PASSCODE" });
    }
    return jsonResponse(readState());
  } catch (err) {
    return jsonResponse({ ok: false, error: String(err) });
  }
}

function doPost(e) {
  try {
    const raw = e && e.postData ? e.postData.contents : "{}";
    const payload = JSON.parse(raw);
    if (!verifyPasscode(payload.token)) {
      return jsonResponse({ ok: false, error: "INVALID_PASSCODE" });
    }
    return jsonResponse(writeState(payload));
  } catch (err) {
    return jsonResponse({ ok: false, error: String(err) });
  }
}
