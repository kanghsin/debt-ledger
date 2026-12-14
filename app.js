(() => {
  const STORAGE_KEY = "sibling_ledger_records_v1";
  const SETTINGS_KEY = "sibling_ledger_settings_v2";
  const CLOUD_CONFIG_KEY = "sibling_ledger_cloud_v1";
  const DEFAULT_CLOUD_URL =
    "https://script.google.com/macros/s/AKfycbyeI2O5WoOVt5WyywpoqsLQtFOGgeLeUSmod-lnchbkajwrxAk3je4nj8D7q-G6dBs6/exec";

  const DEFAULT_SETTINGS = {
    myName: "A",
    sisterName: "B",
    currency: "NT$",
  };

  let records = [];
  let settings = { ...DEFAULT_SETTINGS };
  let cloudConfig = null; // { url: string, token: string }
  let cloudState = "disconnected"; // 'disconnected' | 'syncing' | 'connected' | 'error'
  let lastCloudSyncAt = 0;
  let isPushingCloud = false;
  let pendingCloudPush = false;
  let localRevision = 0;
  let autoRefreshIntervalId = null;

  let filterStatus = "unpaid"; // 'unpaid' | 'all' | 'paid'
  let filterDirection = "all"; // 'all' | 'sister_owes_me' | 'me_owes_sister'
  let searchQuery = "";
  let pendingSharedPayload = null;
  let lastDeletedRecord = null;

  // DOM References
  const els = {
    netCard: document.getElementById("netCard"),
    netBadge: document.getElementById("netBadge"),
    netHeadline: document.getElementById("netHeadline"),
    netSubtext: document.getElementById("netSubtext"),
    netAmount: document.getElementById("netAmount"),
    btnNetLineRemind: document.getElementById("btnNetLineRemind"),
    btnSettleAll: document.getElementById("btnSettleAll"),

    labelSisterOwesMe: document.getElementById("labelSisterOwesMe"),
    labelMeOwesSister: document.getElementById("labelMeOwesSister"),
    statSisterOwes: document.getElementById("statSisterOwes"),
    statSisterCount: document.getElementById("statSisterCount"),
    statMeOwes: document.getElementById("statMeOwes"),
    statMeCount: document.getElementById("statMeCount"),
    statSettled: document.getElementById("statSettled"),
    statSettledCount: document.getElementById("statSettledCount"),

    formTitle: document.getElementById("formTitle"),
    debtForm: document.getElementById("debtForm"),
    editingId: document.getElementById("editingId"),
    optSisterOwesMe: document.getElementById("optSisterOwesMe"),
    optMeOwesSister: document.getElementById("optMeOwesSister"),
    hintSisterOwesMe: document.getElementById("hintSisterOwesMe"),
    hintMeOwesSister: document.getElementById("hintMeOwesSister"),
    labelAmountCurrency: document.getElementById("labelAmountCurrency"),
    inputAmount: document.getElementById("inputAmount"),
    inputDate: document.getElementById("inputDate"),
    inputItem: document.getElementById("inputItem"),
    inputCategory: document.getElementById("inputCategory"),
    inputNote: document.getElementById("inputNote"),
    categoryChips: document.getElementById("categoryChips"),
    btnSubmit: document.getElementById("btnSubmit"),
    btnCancelEdit: document.getElementById("btnCancelEdit"),

    listCountText: document.getElementById("listCountText"),
    filterTabs: document.querySelectorAll(".filter-tab"),
    filterDirection: document.getElementById("filterDirection"),
    filterOptSisterOwes: document.getElementById("filterOptSisterOwes"),
    filterOptMeOwes: document.getElementById("filterOptMeOwes"),
    searchInput: document.getElementById("searchInput"),
    filteredSummary: document.getElementById("filteredSummary"),
    recordsList: document.getElementById("recordsList"),
    emptyState: document.getElementById("emptyState"),
    emptyTitle: document.getElementById("emptyTitle"),
    emptyDesc: document.getElementById("emptyDesc"),

    btnLineRemind: document.getElementById("btnLineRemind"),
    btnCopySummary: document.getElementById("btnCopySummary"),
    btnShareLink: document.getElementById("btnShareLink"),
    btnExportCsv: document.getElementById("btnExportCsv"),
    btnExportJson: document.getElementById("btnExportJson"),
    inputImportJson: document.getElementById("inputImportJson"),

    shareBanner: document.getElementById("shareBanner"),
    shareBannerInfo: document.getElementById("shareBannerInfo"),
    btnImportShared: document.getElementById("btnImportShared"),
    btnMergeShared: document.getElementById("btnMergeShared"),
    btnDismissShared: document.getElementById("btnDismissShared"),

    btnSettings: document.getElementById("btnSettings"),
    settingsModal: document.getElementById("settingsModal"),
    btnCloseSettings: document.getElementById("btnCloseSettings"),
    btnCancelSettings: document.getElementById("btnCancelSettings"),
    settingsForm: document.getElementById("settingsForm"),
    inputMyName: document.getElementById("inputMyName"),
    inputSisterName: document.getElementById("inputSisterName"),
    inputCurrency: document.getElementById("inputCurrency"),
    btnClearPaid: document.getElementById("btnClearPaid"),

    btnCloudSync: document.getElementById("btnCloudSync"),
    cloudStatusText: document.getElementById("cloudStatusText"),
    btnSyncNow: document.getElementById("btnSyncNow"),
    footerSyncHint: document.getElementById("footerSyncHint"),
    cloudModal: document.getElementById("cloudModal"),
    btnCloseCloud: document.getElementById("btnCloseCloud"),
    cloudForm: document.getElementById("cloudForm"),
    inputCloudUrl: document.getElementById("inputCloudUrl"),
    inputCloudToken: document.getElementById("inputCloudToken"),
    cloudLastSyncBox: document.getElementById("cloudLastSyncBox"),
    cloudLastSyncText: document.getElementById("cloudLastSyncText"),
    btnSaveCloud: document.getElementById("btnSaveCloud"),
    btnForcePushCloud: document.getElementById("btnForcePushCloud"),
    btnCopySyncShortcut: document.getElementById("btnCopySyncShortcut"),
    btnDisconnectCloud: document.getElementById("btnDisconnectCloud"),
    btnCopyGasCode: document.getElementById("btnCopyGasCode"),

    passcodeModal: document.getElementById("passcodeModal"),
    btnClosePasscode: document.getElementById("btnClosePasscode"),
    btnSkipPasscode: document.getElementById("btnSkipPasscode"),
    passcodeForm: document.getElementById("passcodeForm"),
    inputUnlockPasscode: document.getElementById("inputUnlockPasscode"),
    passcodeError: document.getElementById("passcodeError"),
    btnUnlockSubmit: document.getElementById("btnUnlockSubmit"),

    lineRemindModal: document.getElementById("lineRemindModal"),
    lineRemindTitle: document.getElementById("lineRemindTitle"),
    btnCloseLineRemind: document.getElementById("btnCloseLineRemind"),
    btnCancelLineRemind: document.getElementById("btnCancelLineRemind"),
    lineToneChips: document.getElementById("lineToneChips"),
    chkIncludeLedgerUrl: document.getElementById("chkIncludeLedgerUrl"),
    lineMessagePreview: document.getElementById("lineMessagePreview"),
    btnCopyLineMsg: document.getElementById("btnCopyLineMsg"),
    btnSendToLine: document.getElementById("btnSendToLine"),

    bOwesMascot: document.getElementById("bOwesMascot"),
    aOwesMascot: document.getElementById("aOwesMascot"),

    toastContainer: document.getElementById("toastContainer"),
  };

  // Utilities
  function getTodayString() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, "0");
    const d = String(now.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  function generateId() {
    if (window.crypto && typeof window.crypto.randomUUID === "function") {
      return window.crypto.randomUUID();
    }
    return `rec_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  }

  function formatMoney(amount) {
    const num = Number(amount) || 0;
    const formatted = Number.isInteger(num)
      ? num.toLocaleString("zh-TW")
      : num.toLocaleString("zh-TW", { minimumFractionDigits: 0, maximumFractionDigits: 2 });
    return `${settings.currency} ${formatted}`;
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function directionLabel(dir) {
    if (dir === "sister_owes_me") {
      return `${settings.sisterName} 欠 ${settings.myName}`;
    }
    return `${settings.myName} 欠 ${settings.sisterName}`;
  }

  // Persistence
  function loadState() {
    try {
      const savedRecords = localStorage.getItem(STORAGE_KEY);
      if (savedRecords) {
        const parsed = JSON.parse(savedRecords);
        if (Array.isArray(parsed)) {
          records = parsed.filter((r) => r && typeof r.id === "string" && Number(r.amount) > 0);
        }
      }
    } catch {
      records = [];
    }

    try {
      const savedSettings = localStorage.getItem(SETTINGS_KEY);
      if (savedSettings) {
        const parsed = JSON.parse(savedSettings);
        settings = {
          myName: (parsed.myName || DEFAULT_SETTINGS.myName).trim() || DEFAULT_SETTINGS.myName,
          sisterName: (parsed.sisterName || DEFAULT_SETTINGS.sisterName).trim() || DEFAULT_SETTINGS.sisterName,
          currency: (parsed.currency || DEFAULT_SETTINGS.currency).trim() || DEFAULT_SETTINGS.currency,
        };
      }
    } catch {
      settings = { ...DEFAULT_SETTINGS };
    }

    try {
      const savedCloud = localStorage.getItem(CLOUD_CONFIG_KEY);
      if (savedCloud) {
        const parsed = JSON.parse(savedCloud);
        if (parsed && parsed.disabled) {
          cloudConfig = null;
        } else if (parsed && typeof parsed.url === "string" && parsed.url.trim()) {
          cloudConfig = {
            url: parsed.url.trim(),
            token: typeof parsed.token === "string" ? parsed.token : "",
          };
        }
      } else if (DEFAULT_CLOUD_URL) {
        // Fresh device: automatically bind the default Google Apps Script URL
        cloudConfig = { url: DEFAULT_CLOUD_URL, token: "" };
      }
    } catch {
      cloudConfig = DEFAULT_CLOUD_URL ? { url: DEFAULT_CLOUD_URL, token: "" } : null;
    }
  }

  function saveRecords({ skipCloud = false, actionLabel = "" } = {}) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
    if (!skipCloud) {
      localRevision += 1;
      triggerImmediateCloudPush(actionLabel);
    }
  }

  function saveSettings({ skipCloud = false, actionLabel = "更新設定" } = {}) {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    if (!skipCloud) {
      localRevision += 1;
      triggerImmediateCloudPush(actionLabel);
    }
  }

  function saveCloudConfig({ explicitlyDisabled = false } = {}) {
    if (cloudConfig && cloudConfig.url) {
      localStorage.setItem(CLOUD_CONFIG_KEY, JSON.stringify(cloudConfig));
    } else if (explicitlyDisabled) {
      localStorage.setItem(CLOUD_CONFIG_KEY, JSON.stringify({ disabled: true }));
    } else {
      localStorage.removeItem(CLOUD_CONFIG_KEY);
    }
  }

  // Toast
  function showToast(message, options = {}) {
    const toast = document.createElement("div");
    toast.className = "toast";

    const span = document.createElement("span");
    span.textContent = message;
    toast.appendChild(span);

    if (options.undoCallback) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "toast-undo";
      btn.textContent = "復原";
      btn.addEventListener("click", () => {
        options.undoCallback();
        toast.remove();
      });
      toast.appendChild(btn);
    }

    els.toastContainer.appendChild(toast);
    const duration = options.duration || (options.undoCallback ? 5000 : 2800);
    setTimeout(() => {
      toast.remove();
    }, duration);
  }

  // Calculations
  function computeStats() {
    let sisterOwes = 0;
    let sisterCount = 0;
    let meOwes = 0;
    let meCount = 0;
    let settledTotal = 0;
    let settledCount = 0;

    for (const r of records) {
      const amt = Number(r.amount) || 0;
      if (r.paid) {
        settledTotal += amt;
        settledCount += 1;
      } else if (r.direction === "sister_owes_me") {
        sisterOwes += amt;
        sisterCount += 1;
      } else {
        meOwes += amt;
        meCount += 1;
      }
    }

    const round2 = (n) => Math.round(n * 100) / 100;
    sisterOwes = round2(sisterOwes);
    meOwes = round2(meOwes);
    settledTotal = round2(settledTotal);
    const net = round2(sisterOwes - meOwes); // > 0 means sister owes me net; < 0 means I owe sister net
    return {
      sisterOwes,
      sisterCount,
      meOwes,
      meCount,
      settledTotal,
      settledCount,
      net,
      unpaidCount: sisterCount + meCount,
    };
  }

  // Render Labels from Settings
  function renderDynamicLabels() {
    const sOwesM = `${settings.sisterName} 欠 ${settings.myName}`;
    const mOwesS = `${settings.myName} 欠 ${settings.sisterName}`;

    els.labelSisterOwesMe.textContent = `${sOwesM}（未歸還）`;
    els.labelMeOwesSister.textContent = `${mOwesS}（未歸還）`;
    els.optSisterOwesMe.textContent = sOwesM;
    els.optMeOwesSister.textContent = mOwesS;
    if (els.hintSisterOwesMe) {
      els.hintSisterOwesMe.textContent = `${settings.myName} 先代墊／借給 ${settings.sisterName}`;
    }
    if (els.hintMeOwesSister) {
      els.hintMeOwesSister.textContent = `${settings.sisterName} 先代墊／借給 ${settings.myName}`;
    }
    els.filterOptSisterOwes.textContent = `只看 ${sOwesM}`;
    els.filterOptMeOwes.textContent = `只看 ${mOwesS}`;
    if (els.labelAmountCurrency) {
      els.labelAmountCurrency.textContent = settings.currency;
    }
  }

  // Render Dashboard
  function renderSummary() {
    const stats = computeStats();

    els.statSisterOwes.textContent = formatMoney(stats.sisterOwes);
    els.statSisterCount.textContent = `${stats.sisterCount} 筆未歸還`;

    els.statMeOwes.textContent = formatMoney(stats.meOwes);
    els.statMeCount.textContent = `${stats.meCount} 筆未歸還`;

    els.statSettled.textContent = formatMoney(stats.settledTotal);
    els.statSettledCount.textContent = `${stats.settledCount} 筆已歸還`;

    els.netCard.classList.remove("state-incoming", "state-outgoing", "state-even");

    if (stats.net > 0) {
      els.netCard.classList.add("state-incoming");
      els.netBadge.textContent = "互相抵銷後結算";
      els.netHeadline.textContent = `${settings.sisterName} 淨欠 ${settings.myName}`;
      els.netAmount.textContent = formatMoney(stats.net);
      els.netSubtext.textContent = `${settings.sisterName} 總共還給 ${settings.myName} ${formatMoney(stats.net)} 就兩清了`;
    } else if (stats.net < 0) {
      els.netCard.classList.add("state-outgoing");
      els.netBadge.textContent = "互相抵銷後結算";
      els.netHeadline.textContent = `${settings.myName} 淨欠 ${settings.sisterName}`;
      els.netAmount.textContent = formatMoney(Math.abs(stats.net));
      els.netSubtext.textContent = `${settings.myName} 總共還給 ${settings.sisterName} ${formatMoney(Math.abs(stats.net))} 就兩清了`;
    } else {
      els.netCard.classList.add("state-even");
      els.netBadge.textContent = "目前結算";
      els.netHeadline.textContent = "目前兩清！互不相欠 ✨";
      els.netAmount.textContent = formatMoney(0);
      els.netSubtext.textContent =
        stats.unpaidCount > 0
          ? "雙方未歸還金額剛好互相抵銷，可以一鍵結清！"
          : "所有未歸還項目會自動互相抵銷計算";
    }

    if (stats.unpaidCount > 0) {
      els.btnSettleAll.classList.remove("hidden");
      if (els.btnNetLineRemind) els.btnNetLineRemind.classList.remove("hidden");
    } else {
      els.btnSettleAll.classList.add("hidden");
      if (els.btnNetLineRemind) els.btnNetLineRemind.classList.add("hidden");
    }
  }

  // Render Records List
  function getFilteredRecords() {
    const q = searchQuery.trim().toLowerCase();
    return records
      .filter((r) => {
        if (filterStatus === "unpaid" && r.paid) return false;
        if (filterStatus === "paid" && !r.paid) return false;
        if (filterDirection !== "all" && r.direction !== filterDirection) return false;
        if (q) {
          const hay = `${r.item} ${r.category || ""} ${r.note || ""}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        // Unpaid first when viewing 'all', then by date descending, then createdAt descending
        if (filterStatus === "all" && a.paid !== b.paid) {
          return a.paid ? 1 : -1;
        }
        if (a.date !== b.date) {
          return a.date < b.date ? 1 : -1;
        }
        return (b.createdAt || 0) - (a.createdAt || 0);
      });
  }

  function renderRecords() {
    const list = getFilteredRecords();
    const totalCount = records.length;
    els.listCountText.textContent = `顯示 ${list.length} 筆（共 ${totalCount} 筆紀錄）`;

    if (list.length > 0 && (searchQuery.trim() || filterDirection !== "all")) {
      const sum = list.reduce((acc, r) => acc + (Number(r.amount) || 0), 0);
      els.filteredSummary.classList.remove("hidden");
      els.filteredSummary.innerHTML = `
        <span>目前篩選條件共 <strong>${list.length}</strong> 筆</span>
        <span>合計金額：<strong>${escapeHtml(formatMoney(sum))}</strong></span>
      `;
    } else {
      els.filteredSummary.classList.add("hidden");
    }

    els.recordsList.innerHTML = "";

    if (list.length === 0) {
      els.emptyState.classList.remove("hidden");
      if (records.length === 0) {
        els.emptyTitle.textContent = "還沒有任何記帳紀錄";
        els.emptyDesc.textContent = "在左側填寫金額與項目，就能開始記錄你們互相代墊的帳目！";
      } else if (filterStatus === "unpaid" && !searchQuery.trim() && filterDirection === "all") {
        els.emptyTitle.textContent = "太棒了！目前沒有未歸還的項目";
        els.emptyDesc.textContent = "可以切換到「已歸還」或「全部」查看歷史紀錄。";
      } else {
        els.emptyTitle.textContent = "找不到符合條件的紀錄";
        els.emptyDesc.textContent = "試著調整篩選條件或搜尋關鍵字。";
      }
      return;
    }

    els.emptyState.classList.add("hidden");

    const fragment = document.createDocumentFragment();
    for (const r of list) {
      const li = document.createElement("li");
      li.className = `record-item${r.paid ? " is-paid" : ""}`;
      li.dataset.id = r.id;

      const isIncoming = r.direction === "sister_owes_me";
      const dirClass = isIncoming ? "incoming" : "outgoing";
      const paidInfo = r.paid
        ? `<span class="paid-badge">✓ 已於 ${escapeHtml(r.paidAt || r.date)} 歸還</span>`
        : "";
      const noteInfo = r.note ? `<span class="record-note">備註：${escapeHtml(r.note)}</span>` : "";

      li.innerHTML = `
        <label class="check-wrapper" title="${r.paid ? "取消已歸還" : "勾選已歸還"}">
          <input type="checkbox" class="toggle-paid" ${r.paid ? "checked" : ""} aria-label="標記 ${escapeHtml(r.item)} 為已歸還" />
          <span class="checkmark" aria-hidden="true">✓</span>
        </label>
        <div class="record-main">
          <div class="record-top">
            <span class="dir-pill ${dirClass}">${escapeHtml(directionLabel(r.direction))}</span>
            ${r.category ? `<span class="cat-pill">${escapeHtml(r.category)}</span>` : ""}
            <span class="record-title">${escapeHtml(r.item)}</span>
          </div>
          <div class="record-meta">
            <span>📅 ${escapeHtml(r.date)}</span>
            ${paidInfo}
            ${noteInfo}
          </div>
        </div>
        <div class="record-right">
          <div class="record-amount ${dirClass}">${escapeHtml(formatMoney(r.amount))}</div>
          <div class="record-actions">
            ${!r.paid ? `<button type="button" class="icon-btn btn-line-item" title="傳送這筆的 LINE 提醒">💬</button>` : ""}
            <button type="button" class="icon-btn btn-edit" title="編輯">✏️</button>
            <button type="button" class="icon-btn danger btn-delete" title="刪除">🗑️</button>
          </div>
        </div>
      `;

      fragment.appendChild(li);
    }

    els.recordsList.appendChild(fragment);
  }

  function renderAll() {
    renderDynamicLabels();
    renderSummary();
    renderRecords();
  }

  // Form Helpers
  function setCategoryChip(category) {
    els.inputCategory.value = category;
    els.categoryChips.querySelectorAll(".chip").forEach((chip) => {
      chip.classList.toggle("active", chip.dataset.category === category);
    });
  }

  function resetForm() {
    els.editingId.value = "";
    els.formTitle.textContent = "新增一筆紀錄";
    els.btnSubmit.textContent = "＋ 新增欠款紀錄";
    els.btnCancelEdit.classList.add("hidden");
    els.inputAmount.value = "";
    els.inputItem.value = "";
    els.inputNote.value = "";
    els.inputDate.value = getTodayString();
    setCategoryChip("餐飲");
  }

  function startEdit(id) {
    const rec = records.find((r) => r.id === id);
    if (!rec) return;

    els.editingId.value = rec.id;
    els.formTitle.textContent = "編輯欠款紀錄";
    els.btnSubmit.textContent = "✓ 儲存變更";
    els.btnCancelEdit.classList.remove("hidden");

    const dirRadio = els.debtForm.querySelector(`input[name="direction"][value="${rec.direction}"]`);
    if (dirRadio) dirRadio.checked = true;

    els.inputAmount.value = rec.amount;
    els.inputDate.value = rec.date || getTodayString();
    els.inputItem.value = rec.item;
    els.inputNote.value = rec.note || "";
    setCategoryChip(rec.category || "其他");

    els.inputItem.focus();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // Event Handlers
  els.categoryChips.addEventListener("click", (e) => {
    const chip = e.target.closest(".chip");
    if (!chip) return;
    setCategoryChip(chip.dataset.category);
  });

  els.btnCancelEdit.addEventListener("click", () => {
    resetForm();
  });

  els.debtForm.addEventListener("submit", (e) => {
    e.preventDefault();

    const direction = els.debtForm.querySelector('input[name="direction"]:checked')?.value || "sister_owes_me";
    const amount = parseFloat(els.inputAmount.value);
    const date = els.inputDate.value || getTodayString();
    const item = els.inputItem.value.trim();
    const category = els.inputCategory.value || "其他";
    const note = els.inputNote.value.trim();

    if (!amount || amount <= 0) {
      showToast("請輸入大於 0 的金額");
      els.inputAmount.focus();
      return;
    }

    if (!item) {
      showToast("請輸入欠款項目名稱");
      els.inputItem.focus();
      return;
    }

    const editId = els.editingId.value;
    if (editId) {
      const idx = records.findIndex((r) => r.id === editId);
      if (idx !== -1) {
        records[idx] = {
          ...records[idx],
          direction,
          amount,
          date,
          item,
          category,
          note,
        };
        saveRecords({ actionLabel: "更新紀錄" });
        renderAll();
        resetForm();
        showToast("已更新紀錄");
        return;
      }
    }

    const newRecord = {
      id: generateId(),
      direction,
      amount,
      date,
      item,
      category,
      note,
      paid: false,
      paidAt: null,
      createdAt: Date.now(),
    };

    records.unshift(newRecord);
    saveRecords({ actionLabel: `新增「${item}」` });
    renderAll();

    // Keep direction & date convenient for rapid entry, clear amount/item/note
    els.inputAmount.value = "";
    els.inputItem.value = "";
    els.inputNote.value = "";
    els.inputAmount.focus();
    showToast(`已新增：${item}（${formatMoney(amount)}）`);
  });

  // Record List Delegation (Check / Edit / Delete)
  els.recordsList.addEventListener("change", (e) => {
    if (!e.target.classList.contains("toggle-paid")) return;
    const li = e.target.closest(".record-item");
    if (!li) return;

    const rec = records.find((r) => r.id === li.dataset.id);
    if (!rec) return;

    rec.paid = e.target.checked;
    rec.paidAt = rec.paid ? getTodayString() : null;
    saveRecords({ actionLabel: rec.paid ? `已歸還「${rec.item}」` : `取消歸還「${rec.item}」` });
    renderAll();
    showToast(rec.paid ? `已勾選歸還：${rec.item}` : `已恢復為未歸還：${rec.item}`);
  });

  els.recordsList.addEventListener("click", (e) => {
    const li = e.target.closest(".record-item");
    if (!li) return;
    const id = li.dataset.id;

    if (e.target.closest(".btn-line-item")) {
      openLineRemindModal(id);
      return;
    }

    if (e.target.closest(".btn-edit")) {
      startEdit(id);
      return;
    }

    if (e.target.closest(".btn-delete")) {
      const idx = records.findIndex((r) => r.id === id);
      if (idx === -1) return;

      lastDeletedRecord = { record: records[idx], index: idx };
      records.splice(idx, 1);
      if (els.editingId.value === id) resetForm();
      saveRecords({ actionLabel: `刪除「${lastDeletedRecord.record.item}」` });
      renderAll();

      showToast(`已刪除「${lastDeletedRecord.record.item}」`, {
        undoCallback: () => {
          if (!lastDeletedRecord) return;
          const restoredItem = lastDeletedRecord.record.item;
          records.splice(lastDeletedRecord.index, 0, lastDeletedRecord.record);
          lastDeletedRecord = null;
          saveRecords({ actionLabel: `復原「${restoredItem}」` });
          renderAll();
          showToast("已復原刪除的紀錄");
        },
      });
    }
  });

  // Filters
  els.filterTabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      filterStatus = tab.dataset.status;
      els.filterTabs.forEach((t) => t.classList.toggle("active", t === tab));
      renderRecords();
    });
  });

  els.filterDirection.addEventListener("change", () => {
    filterDirection = els.filterDirection.value;
    renderRecords();
  });

  els.searchInput.addEventListener("input", () => {
    searchQuery = els.searchInput.value;
    renderRecords();
  });

  // Settle All Unpaid
  els.btnSettleAll.addEventListener("click", () => {
    const unpaid = records.filter((r) => !r.paid);
    if (unpaid.length === 0) return;

    const stats = computeStats();
    let msg = `確定要將目前 ${unpaid.length} 筆未歸還項目全部標記為「已歸還」嗎？`;
    if (stats.net > 0) {
      msg = `確認 ${settings.sisterName} 已還清淨額 ${formatMoney(stats.net)}，並將所有 ${unpaid.length} 筆未歸還項目全部標記為「已歸還」嗎？`;
    } else if (stats.net < 0) {
      msg = `確認 ${settings.myName} 已還清淨額 ${formatMoney(Math.abs(stats.net))}，並將所有 ${unpaid.length} 筆未歸還項目全部標記為「已歸還」嗎？`;
    }

    if (!confirm(msg)) return;

    const today = getTodayString();
    unpaid.forEach((r) => {
      r.paid = true;
      r.paidAt = today;
    });
    saveRecords({ actionLabel: "全部結清" });
    renderAll();
    showToast(`已將 ${unpaid.length} 筆項目全部結清！`);
  });

  // Copy Summary (LINE friendly)
  els.btnCopySummary.addEventListener("click", async () => {
    const stats = computeStats();
    const unpaid = records
      .filter((r) => !r.paid)
      .sort((a, b) => (a.date < b.date ? 1 : -1));

    let headline = "目前兩清，互不相欠 ✨";
    if (stats.net > 0) {
      headline = `${settings.sisterName} 淨欠 ${settings.myName} ${formatMoney(stats.net)}`;
    } else if (stats.net < 0) {
      headline = `${settings.myName} 淨欠 ${settings.sisterName} ${formatMoney(Math.abs(stats.net))}`;
    }

    const lines = [
      `📒 ${settings.myName} 與 ${settings.sisterName} 欠款對帳單（${getTodayString()}）`,
      `【結算結果】${headline}`,
      `・${settings.sisterName} 欠 ${settings.myName}（未還）：${formatMoney(stats.sisterOwes)}（${stats.sisterCount} 筆）`,
      `・${settings.myName} 欠 ${settings.sisterName}（未還）：${formatMoney(stats.meOwes)}（${stats.meCount} 筆）`,
    ];

    if (unpaid.length > 0) {
      lines.push("", "— 未歸還明細 —");
      unpaid.forEach((r, i) => {
        const note = r.note ? `（${r.note}）` : "";
        lines.push(`${i + 1}. [${directionLabel(r.direction)}] ${r.date} ${r.item} ${formatMoney(r.amount)}${note}`);
      });
    }

    const text = lines.join("\n");
    try {
      await navigator.clipboard.writeText(text);
      showToast("已複製對帳單，可直接貼到 LINE 給對方！");
    } catch {
      prompt("請複製以下對帳單內容：", text);
    }
  });

  // Share Link via URL Hash (UTF-8 safe Base64)
  function encodePayload(obj) {
    const json = JSON.stringify(obj);
    const bytes = new TextEncoder().encode(json);
    let binary = "";
    bytes.forEach((b) => {
      binary += String.fromCharCode(b);
    });
    return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }

  function decodePayload(str) {
    const padded = str.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((str.length + 3) % 4);
    const binary = atob(padded);
    const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
    const json = new TextDecoder().decode(bytes);
    return JSON.parse(json);
  }

  els.btnShareLink.addEventListener("click", async () => {
    const payload = { s: settings, r: records };
    try {
      const encoded = encodePayload(payload);
      const baseUrl = window.location.href.split("#")[0];
      const shareUrl = `${baseUrl}#data=${encoded}`;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(shareUrl);
        showToast("已複製分享連結！傳給對方打開就能看到最新帳目");
      } else {
        prompt("請複製以下分享連結：", shareUrl);
      }
    } catch {
      showToast("產生分享連結失敗");
    }
  });

  function checkUrlHashForSharedData() {
    const hash = window.location.hash;
    if (!hash.startsWith("#data=")) return;
    try {
      const raw = hash.slice("#data=".length);
      const decoded = decodePayload(raw);
      if (decoded && Array.isArray(decoded.r)) {
        pendingSharedPayload = decoded;
        const unpaidCount = decoded.r.filter((item) => !item.paid).length;
        els.shareBannerInfo.textContent = `包含 ${decoded.r.length} 筆紀錄（其中 ${unpaidCount} 筆未歸還）。`;
        els.shareBanner.classList.remove("hidden");
      }
    } catch {
      // Ignore malformed hash
    }
  }

  function clearShareBanner() {
    pendingSharedPayload = null;
    els.shareBanner.classList.add("hidden");
    history.replaceState(null, "", window.location.pathname + window.location.search);
  }

  els.btnImportShared.addEventListener("click", () => {
    if (!pendingSharedPayload) return;
    records = pendingSharedPayload.r;
    if (pendingSharedPayload.s) {
      settings = { ...DEFAULT_SETTINGS, ...pendingSharedPayload.s };
      saveSettings();
    }
    saveRecords();
    renderAll();
    clearShareBanner();
    showToast("已匯入分享的帳本資料！");
  });

  els.btnMergeShared.addEventListener("click", () => {
    if (!pendingSharedPayload) return;
    const existingIds = new Set(records.map((r) => r.id));
    let added = 0;
    for (const item of pendingSharedPayload.r) {
      if (item && item.id && !existingIds.has(item.id)) {
        records.push(item);
        added += 1;
      }
    }
    saveRecords();
    renderAll();
    clearShareBanner();
    showToast(`已合併新增 ${added} 筆紀錄！`);
  });

  els.btnDismissShared.addEventListener("click", () => {
    clearShareBanner();
  });

  // Export CSV / JSON & Import JSON
  function downloadFile(content, filename, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  els.btnExportCsv.addEventListener("click", () => {
    if (records.length === 0) {
      showToast("目前沒有紀錄可匯出");
      return;
    }
    const headers = ["日期", "方向", "項目", "分類", "金額", "狀態", "歸還日期", "備註"];
    const rows = records.map((r) => [
      r.date,
      directionLabel(r.direction),
      r.item,
      r.category || "",
      r.amount,
      r.paid ? "已歸還" : "未歸還",
      r.paidAt || "",
      r.note || "",
    ]);

    const csvEscape = (val) => `"${String(val).replace(/"/g, '""')}"`;
    const csvContent =
      "\uFEFF" +
      [headers.map(csvEscape).join(","), ...rows.map((row) => row.map(csvEscape).join(","))].join("\r\n");

    downloadFile(csvContent, `欠款紀錄_${getTodayString()}.csv`, "text/csv;charset=utf-8");
    showToast("已匯出 CSV 檔案");
  });

  els.btnExportJson.addEventListener("click", () => {
    const data = JSON.stringify({ version: 1, exportedAt: new Date().toISOString(), settings, records }, null, 2);
    downloadFile(data, `欠款備份_${getTodayString()}.json`, "application/json");
    showToast("已下載 JSON 備份檔");
  });

  els.inputImportJson.addEventListener("change", (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        const incomingRecords = Array.isArray(parsed) ? parsed : parsed.records;
        if (!Array.isArray(incomingRecords)) {
          throw new Error("Invalid format");
        }
        if (!confirm(`確定要從備份檔還原 ${incomingRecords.length} 筆紀錄嗎？這會覆蓋目前的帳本。`)) {
          return;
        }
        records = incomingRecords;
        if (parsed.settings) {
          settings = { ...DEFAULT_SETTINGS, ...parsed.settings };
          saveSettings();
        }
        saveRecords();
        renderAll();
        showToast(`成功還原 ${records.length} 筆紀錄！`);
      } catch {
        showToast("備份檔格式不正確，無法匯入");
      } finally {
        els.inputImportJson.value = "";
      }
    };
    reader.readAsText(file);
  });

  // Settings Modal
  function openSettingsModal() {
    els.inputMyName.value = settings.myName;
    els.inputSisterName.value = settings.sisterName;
    els.inputCurrency.value = settings.currency;
    els.settingsModal.classList.remove("hidden");
  }

  function closeSettingsModal() {
    els.settingsModal.classList.add("hidden");
  }

  els.btnSettings.addEventListener("click", openSettingsModal);
  els.btnCloseSettings.addEventListener("click", closeSettingsModal);
  els.btnCancelSettings.addEventListener("click", closeSettingsModal);
  els.settingsModal.addEventListener("click", (e) => {
    if (e.target === els.settingsModal) closeSettingsModal();
  });

  els.settingsForm.addEventListener("submit", (e) => {
    e.preventDefault();
    settings = {
      myName: els.inputMyName.value.trim() || DEFAULT_SETTINGS.myName,
      sisterName: els.inputSisterName.value.trim() || DEFAULT_SETTINGS.sisterName,
      currency: els.inputCurrency.value.trim() || DEFAULT_SETTINGS.currency,
    };
    saveSettings();
    renderAll();
    closeSettingsModal();
    showToast("設定已儲存");
  });

  els.btnClearPaid.addEventListener("click", () => {
    const paidCount = records.filter((r) => r.paid).length;
    if (paidCount === 0) {
      showToast("目前沒有已歸還紀錄可清除");
      return;
    }
    if (!confirm(`確定要永久清除 ${paidCount} 筆已歸還的歷史紀錄嗎？`)) return;
    records = records.filter((r) => !r.paid);
    saveRecords({ actionLabel: "清除已歸還紀錄" });
    renderAll();
    closeSettingsModal();
    showToast(`已清除 ${paidCount} 筆已歸還紀錄`);
  });

  // Cloud Sync (Google Apps Script / Google Sheets)
  function formatTimeShort(ts) {
    if (!ts) return "";
    const d = new Date(ts);
    const hh = String(d.getHours()).padStart(2, "0");
    const mm = String(d.getMinutes()).padStart(2, "0");
    const ss = String(d.getSeconds()).padStart(2, "0");
    return `${hh}:${mm}:${ss}`;
  }

  function updateCloudUI(status, detailMsg = "") {
    cloudState = status;
    els.btnCloudSync.classList.remove("is-connected", "is-syncing", "is-error");

    const hasConfig = Boolean(cloudConfig && cloudConfig.url);
    els.btnSyncNow.classList.toggle("hidden", !hasConfig);
    els.btnForcePushCloud.classList.toggle("hidden", !hasConfig);
    els.btnCopySyncShortcut.classList.toggle("hidden", !hasConfig);
    els.btnDisconnectCloud.classList.toggle("hidden", !hasConfig);

    if (!hasConfig) {
      els.cloudStatusText.textContent = "☁️ 雲端同步";
      els.cloudLastSyncBox.classList.add("hidden");
      if (els.footerSyncHint) {
        els.footerSyncHint.textContent =
          "未連結雲端時資料僅保存在本機瀏覽器；連結「☁️ 雲端同步」後，暱稱與所有欠款明細將自動同步至你的私人 Google 試算表。";
      }
      return;
    }

    if (status === "syncing") {
      els.btnCloudSync.classList.add("is-syncing");
      els.cloudStatusText.textContent = "☁️ 同步中...";
    } else if (status === "connected") {
      els.btnCloudSync.classList.add("is-connected");
      els.cloudStatusText.textContent = "☁️ 雲端已同步";
      if (els.footerSyncHint) {
        els.footerSyncHint.textContent = `已連結私人 Google 試算表，暱稱與所有紀錄會自動跨裝置同步（最後同步：${formatTimeShort(lastCloudSyncAt)}）。`;
      }
    } else if (status === "error") {
      els.btnCloudSync.classList.add("is-error");
      els.cloudStatusText.textContent = "⚠️ 同步失敗";
    } else {
      els.cloudStatusText.textContent = "☁️ 雲端同步";
    }

    if (detailMsg || lastCloudSyncAt) {
      els.cloudLastSyncBox.classList.remove("hidden");
      els.cloudLastSyncText.textContent =
        detailMsg || `上次同步成功時間：${formatTimeShort(lastCloudSyncAt)}`;
    }
  }

  function validateCloudUrl(url) {
    const trimmed = String(url || "").trim();
    if (!trimmed) return "請輸入 Google Apps Script 網頁應用程式網址";
    if (!trimmed.startsWith("https://script.google.com/")) {
      return "網址格式不正確，應以 https://script.google.com/ 開頭";
    }
    return null;
  }

  async function cloudFetchState(config) {
    const sep = config.url.includes("?") ? "&" : "?";
    const reqUrl = `${config.url}${sep}token=${encodeURIComponent(config.token || "")}&_t=${Date.now()}`;
    const res = await fetch(reqUrl, { method: "GET", redirect: "follow" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (!data || data.ok !== true) {
      if (data && data.error === "INVALID_PASSCODE") {
        const err = new Error("同步密碼不正確，請輸入正確的同步密碼");
        err.code = "INVALID_PASSCODE";
        throw err;
      }
      throw new Error((data && data.error) || "雲端回應格式異常");
    }
    return data;
  }

  // Floating live sync indicator (visible even when scrolled on mobile)
  let syncPillEl = null;
  let syncPillHideTimer = null;

  function showSyncPill(state, text) {
    if (!syncPillEl) {
      syncPillEl = document.createElement("div");
      syncPillEl.className = "sync-floating-pill hidden";
      syncPillEl.setAttribute("aria-live", "polite");
      document.body.appendChild(syncPillEl);
    }
    if (syncPillHideTimer) {
      clearTimeout(syncPillHideTimer);
      syncPillHideTimer = null;
    }
    syncPillEl.className = `sync-floating-pill state-${state}`;
    syncPillEl.textContent = text;
    if (state === "done") {
      syncPillHideTimer = setTimeout(() => {
        if (syncPillEl) syncPillEl.classList.add("hidden");
      }, 2200);
    } else if (state === "error") {
      syncPillHideTimer = setTimeout(() => {
        if (syncPillEl) syncPillEl.classList.add("hidden");
      }, 4500);
    }
  }

  let latestPushLabel = "";

  async function cloudPushNow(actionLabel = "") {
    if (!cloudConfig || !cloudConfig.url) return;
    if (actionLabel) latestPushLabel = actionLabel;

    if (isPushingCloud) {
      pendingCloudPush = true;
      return;
    }

    isPushingCloud = true;
    pendingCloudPush = false;
    const labelForRun = latestPushLabel;
    updateCloudUI("syncing");
    showSyncPill("syncing", labelForRun ? `☁️ 正在同步（${labelForRun}）...` : "☁️ 正在自動同步至雲端...");

    try {
      const payloadStr = JSON.stringify({
        token: cloudConfig.token || "",
        settings,
        records,
      });
      const res = await fetch(cloudConfig.url, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        redirect: "follow",
        keepalive: payloadStr.length < 60000,
        body: payloadStr,
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (!data || data.ok !== true) {
        if (data && data.error === "INVALID_PASSCODE") {
          const err = new Error("同步密碼不正確");
          err.code = "INVALID_PASSCODE";
          throw err;
        }
        throw new Error((data && data.error) || "上傳雲端失敗");
      }
      lastCloudSyncAt = Date.now();
      updateCloudUI("connected", `已自動同步至 Google 試算表（${formatTimeShort(lastCloudSyncAt)}）`);
      if (!pendingCloudPush) {
        showSyncPill("done", "☁️ 已自動同步至雲端 ✓");
      }
    } catch (err) {
      updateCloudUI("error", `同步失敗：${err.message || err}`);
      showSyncPill("error", `⚠️ 雲端同步失敗：${err.message || "請重試"}`);
      if (err && err.code === "INVALID_PASSCODE") {
        openPasscodeModal("同步密碼不正確，請重新輸入後即可同步");
      } else {
        showToast(`雲端同步失敗：${err.message || "請檢查網路或網址"}`);
      }
    } finally {
      isPushingCloud = false;
      if (pendingCloudPush) {
        pendingCloudPush = false;
        cloudPushNow();
      } else {
        latestPushLabel = "";
      }
    }
  }

  function triggerImmediateCloudPush(actionLabel = "") {
    if (!cloudConfig || !cloudConfig.url) return;
    cloudPushNow(actionLabel);
  }

  async function pullFromCloud({
    silent = false,
    interactiveMerge = false,
    allowInitUpload = true,
    promptPasscodeOnAuthError = false,
  } = {}) {
    if (!cloudConfig || !cloudConfig.url) return false;
    if (isPushingCloud || pendingCloudPush) return false;
    const revBeforeFetch = localRevision;
    updateCloudUI("syncing");
    try {
      const data = await cloudFetchState(cloudConfig);
      // If user made a local change while this pull was in flight, do not overwrite their newer edit
      if (localRevision !== revBeforeFetch) {
        return false;
      }
      const cloudRecords = Array.isArray(data.records) ? data.records : [];
      const hasLocalCustomSettings =
        settings.myName !== DEFAULT_SETTINGS.myName ||
        settings.sisterName !== DEFAULT_SETTINGS.sisterName ||
        settings.currency !== DEFAULT_SETTINGS.currency;

      if (!data.hasData && allowInitUpload && (records.length > 0 || hasLocalCustomSettings)) {
        // Cloud sheet is fresh; initialize it with current local data
        await cloudPushNow("初始化上傳");
        if (!silent) showToast("已將本機帳本與稱呼初始化上傳到雲端試算表！");
        return true;
      }

      if (data.settings) {
        settings = {
          myName: String(data.settings.myName || DEFAULT_SETTINGS.myName).trim() || DEFAULT_SETTINGS.myName,
          sisterName:
            String(data.settings.sisterName || DEFAULT_SETTINGS.sisterName).trim() || DEFAULT_SETTINGS.sisterName,
          currency: String(data.settings.currency || DEFAULT_SETTINGS.currency).trim() || DEFAULT_SETTINGS.currency,
        };
        saveSettings({ skipCloud: true });
      }

      if (interactiveMerge && records.length > 0 && cloudRecords.length > 0) {
        const cloudIds = new Set(cloudRecords.map((r) => r.id));
        const localOnly = records.filter((r) => !cloudIds.has(r.id));
        if (localOnly.length > 0) {
          const shouldMerge = confirm(
            `雲端已有 ${cloudRecords.length} 筆紀錄，本機另有 ${localOnly.length} 筆尚未在雲端的紀錄。\n按「確定」合併上傳到雲端；按「取消」改以雲端資料為主。`
          );
          if (shouldMerge) {
            records = [...localOnly, ...cloudRecords];
            saveRecords({ skipCloud: true });
            renderAll();
            await cloudPushNow("合併本機紀錄");
            if (!silent) showToast(`已合併本機 ${localOnly.length} 筆紀錄並同步至雲端！`);
            return true;
          }
        }
      }

      records = cloudRecords;
      saveRecords({ skipCloud: true });
      renderAll();
      lastCloudSyncAt = Date.now();
      updateCloudUI("connected", `已從 Google 試算表同步完成（${formatTimeShort(lastCloudSyncAt)}）`);
      if (!silent) showToast("已從雲端試算表載入最新暱稱與紀錄！");
      return true;
    } catch (err) {
      updateCloudUI("error", `連線失敗：${err.message || err}`);
      if (err && err.code === "INVALID_PASSCODE" && promptPasscodeOnAuthError) {
        openPasscodeModal(cloudConfig.token ? "密碼不正確，請重新輸入" : "");
      } else if (!silent) {
        showToast(`雲端連線失敗：${err.message || "請確認網址與部署權限"}`);
      }
      return false;
    }
  }

  function openPasscodeModal(errorMessage = "") {
    els.inputUnlockPasscode.value = "";
    if (errorMessage) {
      els.passcodeError.textContent = errorMessage;
      els.passcodeError.classList.remove("hidden");
    } else {
      els.passcodeError.classList.add("hidden");
    }
    els.passcodeModal.classList.remove("hidden");
    setTimeout(() => els.inputUnlockPasscode.focus(), 50);
  }

  function closePasscodeModal() {
    els.passcodeModal.classList.add("hidden");
  }

  els.btnClosePasscode.addEventListener("click", closePasscodeModal);
  els.btnSkipPasscode.addEventListener("click", closePasscodeModal);
  els.passcodeModal.addEventListener("click", (e) => {
    if (e.target === els.passcodeModal) closePasscodeModal();
  });

  els.passcodeForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const token = els.inputUnlockPasscode.value;
    if (!token) {
      els.passcodeError.textContent = "請輸入同步密碼";
      els.passcodeError.classList.remove("hidden");
      return;
    }

    const url = (cloudConfig && cloudConfig.url) || DEFAULT_CLOUD_URL;
    cloudConfig = { url, token };
    els.passcodeError.classList.add("hidden");
    els.btnUnlockSubmit.disabled = true;
    els.btnUnlockSubmit.textContent = "驗證中...";

    const ok = await pullFromCloud({
      silent: false,
      interactiveMerge: true,
      allowInitUpload: true,
      promptPasscodeOnAuthError: false,
    });

    els.btnUnlockSubmit.disabled = false;
    els.btnUnlockSubmit.textContent = "解鎖並同步";

    if (ok) {
      saveCloudConfig();
      closePasscodeModal();
    } else {
      els.passcodeError.textContent = "密碼不正確或連線失敗，請再試一次";
      els.passcodeError.classList.remove("hidden");
      els.inputUnlockPasscode.select();
    }
  });

  function openCloudModal() {
    els.inputCloudUrl.value = cloudConfig?.url || DEFAULT_CLOUD_URL || "";
    els.inputCloudToken.value = cloudConfig?.token || "";
    updateCloudUI(cloudState);
    els.cloudModal.classList.remove("hidden");
  }

  function closeCloudModal() {
    els.cloudModal.classList.add("hidden");
  }

  els.btnCloudSync.addEventListener("click", openCloudModal);
  els.btnCloseCloud.addEventListener("click", closeCloudModal);
  els.cloudModal.addEventListener("click", (e) => {
    if (e.target === els.cloudModal) closeCloudModal();
  });

  els.btnSyncNow.addEventListener("click", () => {
    pullFromCloud({
      silent: false,
      interactiveMerge: false,
      allowInitUpload: false,
      promptPasscodeOnAuthError: true,
    });
  });

  els.cloudForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const url = els.inputCloudUrl.value.trim();
    const token = els.inputCloudToken.value;
    const errMsg = validateCloudUrl(url);
    if (errMsg) {
      showToast(errMsg);
      els.inputCloudUrl.focus();
      return;
    }

    const prevConfig = cloudConfig;
    cloudConfig = { url, token };
    els.btnSaveCloud.disabled = true;
    els.btnSaveCloud.textContent = "連線中...";

    const ok = await pullFromCloud({ silent: false, interactiveMerge: true, allowInitUpload: true });
    els.btnSaveCloud.disabled = false;
    els.btnSaveCloud.textContent = "連線並同步";

    if (ok) {
      saveCloudConfig();
      updateCloudUI("connected");
    } else {
      cloudConfig = prevConfig;
      updateCloudUI(prevConfig ? "error" : "disconnected", els.cloudLastSyncText.textContent);
    }
  });

  els.btnForcePushCloud.addEventListener("click", async () => {
    if (!cloudConfig) return;
    if (!confirm("確定要用目前本機的稱呼與全部紀錄覆蓋雲端試算表嗎？")) return;
    await cloudPushNow();
    showToast("已將本機帳本上傳覆蓋雲端！");
  });

  els.btnCopySyncShortcut.addEventListener("click", async () => {
    if (!cloudConfig || !cloudConfig.url) return;
    try {
      const encoded = encodePayload({ u: cloudConfig.url, t: cloudConfig.token || "" });
      const baseUrl = window.location.href.split("#")[0];
      const syncUrl = `${baseUrl}#sync=${encoded}`;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(syncUrl);
        showToast("已複製跨裝置連線連結！傳到新手機或存成書籤，打開即自動同步");
      } else {
        prompt("請複製以下跨裝置連線連結：", syncUrl);
      }
    } catch {
      showToast("產生連線連結失敗");
    }
  });

  els.btnDisconnectCloud.addEventListener("click", () => {
    if (!confirm("確定要中斷這台裝置與 Google 試算表的雲端連線嗎？（不會刪除雲端或本機資料）")) return;
    cloudConfig = null;
    lastCloudSyncAt = 0;
    saveCloudConfig({ explicitlyDisabled: true });
    els.inputCloudUrl.value = DEFAULT_CLOUD_URL || "";
    els.inputCloudToken.value = "";
    updateCloudUI("disconnected");
    showToast("已中斷雲端連線");
  });

  els.btnCopyGasCode.addEventListener("click", async () => {
    try {
      const res = await fetch("./google-apps-script.gs");
      if (!res.ok) throw new Error("fetch failed");
      const code = await res.text();
      await navigator.clipboard.writeText(code);
      showToast("已複製 Google Apps Script 程式碼！");
    } catch {
      window.open("./google-apps-script.gs", "_blank", "noopener,noreferrer");
      showToast("已為你開啟腳本檔案，請全選複製即可");
    }
  });

  // LINE Reminder Modal & Direct Share
  let lineRemindTone = "gentle"; // 'gentle' | 'formal' | 'playful'
  let lineRemindTargetId = null; // null = full summary, string = specific record id

  function getCleanLedgerUrl() {
    return window.location.href.split("#")[0].split("?")[0];
  }

  function buildLineReminderText() {
    const includeUrl = els.chkIncludeLedgerUrl.checked;
    const ledgerUrl = getCleanLedgerUrl();
    const lines = [];

    if (lineRemindTargetId) {
      const rec = records.find((r) => r.id === lineRemindTargetId);
      if (rec) {
        const whoOwes = rec.direction === "sister_owes_me" ? settings.sisterName : settings.myName;
        const whoOwed = rec.direction === "sister_owes_me" ? settings.myName : settings.sisterName;
        const amtText = formatMoney(rec.amount);
        const notePart = rec.note ? `\n📝 備註：${rec.note}` : "";

        if (lineRemindTone === "formal") {
          lines.push(
            `📒 單筆欠款明細提醒`,
            `・方向：${whoOwes} 欠 ${whoOwed}`,
            `・日期：${rec.date}`,
            `・項目：${rec.item}`,
            `・金額：${amtText}${notePart}`
          );
        } else if (lineRemindTone === "playful") {
          lines.push(
            `📣 叮咚～小帳本溫馨播報！`,
            `${rec.date} 的「${rec.item}」（${amtText}，${whoOwes} 欠 ${whoOwed}）還在等歸還喔～有空再轉帳就好 💸✨${notePart}`
          );
        } else {
          lines.push(
            `哈囉～小提醒一下 😊`,
            `${rec.date} 有一筆「${rec.item}」${amtText}（${whoOwes} 欠 ${whoOwed}）尚未歸還，有空再方便處理就好喔！${notePart}`
          );
        }

        if (includeUrl) {
          lines.push("", `🔗 欠款記帳本：${ledgerUrl}`);
        }
        return lines.join("\n");
      }
    }

    const stats = computeStats();
    const unpaid = records
      .filter((r) => !r.paid)
      .sort((a, b) => (a.date < b.date ? 1 : -1));

    let netText = "目前兩清，互不相欠 ✨";
    let debtor = "";
    let creditor = "";
    let netAbs = 0;

    if (stats.net > 0) {
      debtor = settings.sisterName;
      creditor = settings.myName;
      netAbs = stats.net;
      netText = `${debtor} 淨欠 ${creditor} ${formatMoney(netAbs)}`;
    } else if (stats.net < 0) {
      debtor = settings.myName;
      creditor = settings.sisterName;
      netAbs = Math.abs(stats.net);
      netText = `${debtor} 淨欠 ${creditor} ${formatMoney(netAbs)}`;
    }

    if (lineRemindTone === "formal") {
      lines.push(
        `📒 ${settings.myName} 與 ${settings.sisterName} 欠款對帳單（${getTodayString()}）`,
        `【結算結果】${netText}`,
        `・${settings.sisterName} 欠 ${settings.myName}（未還）：${formatMoney(stats.sisterOwes)}（${stats.sisterCount} 筆）`,
        `・${settings.myName} 欠 ${settings.sisterName}（未還）：${formatMoney(stats.meOwes)}（${stats.meCount} 筆）`
      );
    } else if (lineRemindTone === "playful") {
      if (netAbs > 0) {
        lines.push(
          `📣 叮咚～欠款記帳本溫馨播報！`,
          `目前結算結果：${debtor} 還需要給 ${creditor} ${formatMoney(netAbs)} 就能兩清囉 💰✨`,
          `有空再轉帳就好，還完我幫你打勾 ✔️`
        );
      } else {
        lines.push(`🎉 叮咚～欠款記帳本播報：目前兩人已經兩清、互不相欠囉！✨`);
      }
    } else {
      if (netAbs > 0) {
        lines.push(
          `哈囉～跟你對一下最近的帳本 😊`,
          `目前互相抵銷結算後，${debtor} 淨欠 ${creditor} ${formatMoney(netAbs)}，有空方便的時候再還就好喔！`
        );
      } else {
        lines.push(`哈囉～跟你確認一下帳本，目前我們兩清、互不相欠喔 ✨`);
      }
    }

    if (unpaid.length > 0) {
      const maxItems = 15;
      lines.push("", `— 未歸還明細（共 ${unpaid.length} 筆）—`);
      unpaid.slice(0, maxItems).forEach((r, i) => {
        const note = r.note ? `（${r.note}）` : "";
        lines.push(`${i + 1}. [${directionLabel(r.direction)}] ${r.date} ${r.item} ${formatMoney(r.amount)}${note}`);
      });
      if (unpaid.length > maxItems) {
        lines.push(`…還有 ${unpaid.length - maxItems} 筆，請點下方帳本連結查看完整明細`);
      }
    }

    if (includeUrl) {
      lines.push("", `🔗 欠款記帳本：${ledgerUrl}`);
    }

    return lines.join("\n");
  }

  function refreshLinePreview() {
    els.lineMessagePreview.value = buildLineReminderText();
  }

  function openLineRemindModal(recordId = null) {
    lineRemindTargetId = recordId;
    if (recordId) {
      const rec = records.find((r) => r.id === recordId);
      els.lineRemindTitle.textContent = rec ? `💬 LINE 單筆提醒：${rec.item}` : "💬 傳送 LINE 提醒";
    } else {
      els.lineRemindTitle.textContent = "💬 傳送 LINE 提醒";
    }
    els.lineToneChips.querySelectorAll(".chip").forEach((chip) => {
      chip.classList.toggle("active", chip.dataset.tone === lineRemindTone);
    });
    refreshLinePreview();
    els.lineRemindModal.classList.remove("hidden");
  }

  function closeLineRemindModal() {
    els.lineRemindModal.classList.add("hidden");
  }

  els.btnLineRemind.addEventListener("click", () => openLineRemindModal(null));
  if (els.btnNetLineRemind) {
    els.btnNetLineRemind.addEventListener("click", () => openLineRemindModal(null));
  }
  els.btnCloseLineRemind.addEventListener("click", closeLineRemindModal);
  els.btnCancelLineRemind.addEventListener("click", closeLineRemindModal);
  els.lineRemindModal.addEventListener("click", (e) => {
    if (e.target === els.lineRemindModal) closeLineRemindModal();
  });

  els.lineToneChips.addEventListener("click", (e) => {
    const chip = e.target.closest(".chip");
    if (!chip) return;
    lineRemindTone = chip.dataset.tone;
    els.lineToneChips.querySelectorAll(".chip").forEach((c) => {
      c.classList.toggle("active", c === chip);
    });
    refreshLinePreview();
  });

  els.chkIncludeLedgerUrl.addEventListener("change", refreshLinePreview);

  els.btnCopyLineMsg.addEventListener("click", async () => {
    const text = els.lineMessagePreview.value.trim();
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      showToast("已複製 LINE 提醒訊息！");
    } catch {
      els.lineMessagePreview.select();
      showToast("請手動複製選取的訊息");
    }
  });

  els.btnSendToLine.addEventListener("click", () => {
    const text = els.lineMessagePreview.value.trim();
    if (!text) {
      showToast("請輸入要傳送的提醒訊息");
      return;
    }
    const shareUrl = `https://line.me/R/share?text=${encodeURIComponent(text)}`;
    const opened = window.open(shareUrl, "_blank", "noopener,noreferrer");
    if (!opened) {
      window.location.href = shareUrl;
    }
    closeLineRemindModal();
    showToast("已開啟 LINE，選擇對方聊天室即可傳送！");
  });

  // Mascot Easter Egg: tap 3 times -> orbit screen fast 5 laps -> vanish -> return after 5s
  (function initMascotEasterEgg() {
    const mascotBtn = els.bOwesMascot;
    if (!mascotBtn) return;

    let tapCount = 0;
    let tapResetTimer = null;
    let isAnimating = false;

    function spawnSparkle(x, y, symbol = "✨") {
      const sp = document.createElement("span");
      sp.className = "mascot-sparkle";
      sp.textContent = symbol;
      const offsetX = (Math.random() - 0.5) * 44;
      const offsetY = (Math.random() - 0.5) * 44;
      sp.style.left = `${x + offsetX}px`;
      sp.style.top = `${y + offsetY}px`;
      sp.style.setProperty("--sx", `${(Math.random() - 0.5) * 90}px`);
      sp.style.setProperty("--sy", `${-25 - Math.random() * 55}px`);
      sp.style.setProperty("--srot", `${(Math.random() - 0.5) * 28}deg`);
      sp.style.setProperty("--srot2", `${(Math.random() - 0.5) * 60}deg`);
      document.body.appendChild(sp);
      setTimeout(() => sp.remove(), 1200);
    }

    function launchOrbitEasterEgg() {
      if (isAnimating) return;
      isAnimating = true;

      const rect = mascotBtn.getBoundingClientRect();
      const startCenterX = rect.left + rect.width / 2;
      const startCenterY = rect.top + rect.height / 2;

      mascotBtn.classList.remove("tap-bump", "return-pop");
      mascotBtn.classList.add("is-gone");

      const flyer = document.createElement("img");
      flyer.src = "mascot.png";
      flyer.alt = "";
      flyer.className = "mascot-flyer";
      const baseHeight = Math.max(rect.height, 78);
      const ratio = rect.width && rect.height ? rect.width / rect.height : 0.68;
      const flyHeight = Math.min(108, baseHeight * 1.25);
      const flyWidth = flyHeight * ratio;
      flyer.style.width = `${flyWidth}px`;
      flyer.style.height = `${flyHeight}px`;
      document.body.appendChild(flyer);

      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const cx = vw / 2;
      const cy = vh / 2;
      const rx = Math.max(85, Math.min(vw * 0.39, 380));
      const ry = Math.max(85, Math.min(vh * 0.36, 250));

      const startAngle = Math.atan2((startCenterY - cy) / ry, (startCenterX - cx) / rx);
      const totalLaps = 5;
      const totalAngle = totalLaps * Math.PI * 2;
      const orbitDurationMs = 2350; // 5 fast laps (~0.47s per lap)
      const vanishDurationMs = 260;
      const returnDelayMs = 3000; // return to original spot after 3 seconds

      const startTime = performance.now();
      let lastSparkleAt = 0;
      let lastX = startCenterX;
      let lastY = startCenterY;

      function stepOrbit(now) {
        const elapsed = now - startTime;
        const p = Math.min(elapsed / orbitDurationMs, 1);

        // Smooth ramp-up into brisk orbiting speed across 5 full laps
        const angle = startAngle + totalAngle * p;
        const orbitX = cx + Math.cos(angle) * rx;
        const orbitY = cy + Math.sin(angle) * ry;

        // Smoothly blend from the card's exact position onto the orbit ring in the first 10%
        const entryBlend = Math.min(p / 0.1, 1);
        const smoothBlend = entryBlend * entryBlend * (3 - 2 * entryBlend);
        const x = startCenterX + (orbitX - startCenterX) * smoothBlend;
        const y = startCenterY + (orbitY - startCenterY) * smoothBlend;

        const scale = 0.85 + 0.2 * smoothBlend;
        const spinTilt = Math.sin(p * Math.PI * 20) * 18 + p * 360 * 2;
        flyer.style.transform = `translate3d(${x - flyWidth / 2}px, ${y - flyHeight / 2}px, 0) scale(${scale}) rotate(${spinTilt}deg)`;

        lastX = x;
        lastY = y;

        if (now - lastSparkleAt > 45) {
          lastSparkleAt = now;
          const syms = ["🐧", "✨", "🐧", "💜", "⭐", "🐧"];
          spawnSparkle(x, y, syms[Math.floor(Math.random() * syms.length)]);
          if (Math.random() < 0.65) {
            spawnSparkle(x, y, "🐧");
          }
        }

        if (p < 1) {
          requestAnimationFrame(stepOrbit);
        } else {
          // Vanish poof after 5 laps
          const vanishStart = performance.now();
          spawnSparkle(lastX - 10, lastY - 8, "💨");
          spawnSparkle(lastX + 12, lastY + 4, "🐧");

          function stepVanish(vNow) {
            const vp = Math.min((vNow - vanishStart) / vanishDurationMs, 1);
            const vScale = Math.max(0, 1.12 * (1 - vp));
            const vRot = vp * 220;
            flyer.style.opacity = String(1 - vp);
            flyer.style.transform = `translate3d(${lastX - flyWidth / 2}px, ${lastY - flyHeight / 2}px, 0) scale(${vScale}) rotate(${vRot}deg)`;

            if (vp < 1) {
              requestAnimationFrame(stepVanish);
            } else {
              flyer.remove();
              // Reappear at original position after 5 seconds
              setTimeout(() => {
                mascotBtn.classList.remove("is-gone");
                mascotBtn.classList.add("return-pop");
                const backRect = mascotBtn.getBoundingClientRect();
                spawnSparkle(backRect.left + backRect.width / 2, backRect.top + 12, "✨");
                setTimeout(() => {
                  mascotBtn.classList.remove("return-pop");
                  isAnimating = false;
                }, 540);
              }, returnDelayMs);
            }
          }

          requestAnimationFrame(stepVanish);
        }
      }

      requestAnimationFrame(stepOrbit);
    }

    mascotBtn.addEventListener("click", () => {
      if (isAnimating) return;

      tapCount += 1;
      if (tapResetTimer) clearTimeout(tapResetTimer);

      // Cute bounce on each tap
      mascotBtn.classList.remove("tap-bump");
      void mascotBtn.offsetWidth;
      mascotBtn.classList.add("tap-bump");

      if (tapCount >= 3) {
        tapCount = 0;
        launchOrbitEasterEgg();
        return;
      }

      tapResetTimer = setTimeout(() => {
        tapCount = 0;
      }, 2000);
    });
  })();

  // A-owes-B Mascot Easter Egg: tap 3 times -> bouncy hops -> leap out of screen -> return after 3s
  (function initAOwesMascotEasterEgg() {
    const mascotBtn = els.aOwesMascot;
    if (!mascotBtn) return;

    let tapCount = 0;
    let tapResetTimer = null;
    let isAnimating = false;

    const SINGLE_WRENCH_SVG =
      '<svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true" style="display:block;filter:drop-shadow(0 2px 4px rgba(0,0,0,0.22));">' +
      '<g transform="rotate(42 12 12)">' +
      '<path d="M9.8 2.5 L9.8 6.2 L14.2 6.2 L14.2 2.5 C16.2 3.3 17 5.2 16.5 7.4 C16.1 9.0 14.8 10.0 13.7 10.4 L13.7 19.8 A1.7 1.7 0 0 1 10.3 19.8 L10.3 10.4 C9.2 10.0 7.9 9.0 7.5 7.4 C7.0 5.2 7.8 3.3 9.8 2.5 Z" fill="#c6d4e6" stroke="#2c3340" stroke-width="1.5" stroke-linejoin="round"/>' +
      '<circle cx="12" cy="19.5" r="0.85" fill="#ffffff" stroke="#2c3340" stroke-width="0.9"/>' +
      "</g></svg>";

    function spawnSparkle(x, y, symbol = "☁️", spread = 55) {
      const sp = document.createElement("span");
      sp.className = "mascot-sparkle";
      if (symbol === "WRENCH") {
        sp.innerHTML = SINGLE_WRENCH_SVG;
      } else {
        sp.textContent = symbol;
      }
      const angle = Math.random() * Math.PI * 2;
      const dist = 18 + Math.random() * spread;
      const sx = Math.cos(angle) * (45 + Math.random() * 85);
      const sy = Math.sin(angle) * (35 + Math.random() * 65) - 25;
      sp.style.left = `${x + Math.cos(angle) * dist}px`;
      sp.style.top = `${y + Math.sin(angle) * dist}px`;
      sp.style.setProperty("--sx", `${sx}px`);
      sp.style.setProperty("--sy", `${sy}px`);
      sp.style.setProperty("--srot", `${(Math.random() - 0.5) * 35}deg`);
      sp.style.setProperty("--srot2", `${(Math.random() - 0.5) * 75}deg`);
      document.body.appendChild(sp);
      setTimeout(() => sp.remove(), 1200);
    }

    function spawnBurst(x, y, count = 6, spread = 60) {
      const syms = ["WRENCH", "☁️", "💤"];
      for (let i = 0; i < count; i++) {
        spawnSparkle(x, y, syms[i % syms.length], spread);
      }
    }

    function launchBounceOutEasterEgg() {
      if (isAnimating) return;
      isAnimating = true;

      const rect = mascotBtn.getBoundingClientRect();
      const startX = rect.left + rect.width / 2;
      const startY = rect.top + rect.height / 2;

      mascotBtn.classList.remove("tap-bump", "return-pop");
      mascotBtn.classList.add("is-gone");

      const flyer = document.createElement("img");
      flyer.src = "mascot-a.png?v=20261214c";
      flyer.alt = "";
      flyer.className = "mascot-flyer";
      const baseHeight = Math.max(rect.height, 78);
      const ratio = rect.width && rect.height ? rect.width / rect.height : 0.82;
      const flyHeight = Math.min(108, baseHeight * 1.2);
      const flyWidth = flyHeight * ratio;
      flyer.style.width = `${flyWidth}px`;
      flyer.style.height = `${flyHeight}px`;
      document.body.appendChild(flyer);

      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const floorY = Math.min(vh - flyHeight * 0.65, Math.max(startY + 90, vh * 0.62));
      const clampX = (x) => Math.max(flyWidth * 0.6, Math.min(vw - flyWidth * 0.6, x));

      // 3 lively parabolic hops + 1 big final leap straight out the top of the screen, growing bigger each hop!
      const hops = [
        {
          dur: 460,
          fromX: startX,
          fromY: startY,
          toX: clampX(vw * 0.35),
          toY: floorY,
          peak: 130,
          tilt: -12,
          fromSize: 1.0,
          toSize: 1.38,
          isExit: false,
        },
        {
          dur: 480,
          fromX: clampX(vw * 0.35),
          fromY: floorY,
          toX: clampX(vw * 0.66),
          toY: floorY,
          peak: 185,
          tilt: 14,
          fromSize: 1.38,
          toSize: 1.82,
          isExit: false,
        },
        {
          dur: 480,
          fromX: clampX(vw * 0.66),
          fromY: floorY,
          toX: clampX(vw * 0.48),
          toY: floorY,
          peak: 225,
          tilt: -14,
          fromSize: 1.82,
          toSize: 2.32,
          isExit: false,
        },
        {
          dur: 600,
          fromX: clampX(vw * 0.48),
          fromY: floorY,
          toX: clampX(vw * 0.56),
          toY: -flyHeight * 2.9 - 80,
          peak: 120,
          tilt: 22,
          fromSize: 2.32,
          toSize: 2.85,
          isExit: true,
        },
      ];

      const returnDelayMs = 3000;
      let hopIndex = 0;
      let hopStart = performance.now();
      let lastSparkleAt = 0;
      const trailSyms = ["WRENCH", "☁️", "💤"];

      function stepBounce(now) {
        const hop = hops[hopIndex];
        const elapsed = now - hopStart;
        const p = Math.min(elapsed / hop.dur, 1);

        let x;
        let y;
        let scaleX = 1;
        let scaleY = 1;
        let rot = 0;
        const growth = hop.fromSize + (hop.toSize - hop.fromSize) * p;

        if (!hop.isExit) {
          // Brief squash wind-up for the first 12% of the hop, then lively parabolic arc
          if (p < 0.12) {
            const sp = p / 0.12;
            x = hop.fromX;
            y = hop.fromY + 8 * Math.sin(sp * Math.PI);
            scaleX = 1 + 0.24 * Math.sin(sp * Math.PI);
            scaleY = 1 - 0.22 * Math.sin(sp * Math.PI);
            rot = 0;
          } else {
            const ap = (p - 0.12) / 0.88;
            x = hop.fromX + (hop.toX - hop.fromX) * ap;
            const linearY = hop.fromY + (hop.toY - hop.fromY) * ap;
            const arcOffset = 4 * hop.peak * ap * (1 - ap);
            y = linearY - arcOffset;

            // Stretch on takeoff & fall, round at apex
            const stretch = Math.abs(1 - 2 * ap);
            scaleX = 1 - 0.12 * stretch;
            scaleY = 1 + 0.15 * stretch;
            rot = hop.tilt * Math.sin(ap * Math.PI);
          }
        } else {
          // Final mega crouch -> rocket right out the top of the screen!
          if (p < 0.2) {
            const sp = p / 0.2;
            x = hop.fromX;
            y = hop.fromY + 12 * Math.sin(sp * Math.PI);
            scaleX = 1 + 0.3 * Math.sin(sp * Math.PI);
            scaleY = 1 - 0.28 * Math.sin(sp * Math.PI);
            rot = -6 * Math.sin(sp * Math.PI);
          } else {
            const ep = (p - 0.2) / 0.8;
            const eased = ep * ep;
            x = hop.fromX + (hop.toX - hop.fromX) * ep;
            y = hop.fromY + (hop.toY - hop.fromY) * eased;
            scaleX = 0.84;
            scaleY = 1.24;
            rot = hop.tilt * ep;
          }
        }

        flyer.style.transform = `translate3d(${x - flyWidth / 2}px, ${y - flyHeight / 2}px, 0) scale(${scaleX * growth}, ${scaleY * growth}) rotate(${rot}deg)`;

        if (now - lastSparkleAt > 50 && y > -60) {
          lastSparkleAt = now;
          const ringSpread = 36 + 26 * growth;
          spawnSparkle(x, y, trailSyms[Math.floor(Math.random() * trailSyms.length)], ringSpread);
          spawnSparkle(x, y, trailSyms[Math.floor(Math.random() * trailSyms.length)], ringSpread);
        }

        if (p < 1) {
          requestAnimationFrame(stepBounce);
        } else {
          if (!hop.isExit) {
            // Big lively burst on every landing!
            spawnBurst(hop.toX, hop.toY, 9, 45 + 25 * hop.toSize);
            hopIndex += 1;
            hopStart = performance.now();
            requestAnimationFrame(stepBounce);
          } else {
            // Exited screen! Shower of wrenches, clouds & zzz near top edge
            spawnBurst(hop.toX, 42, 12, 90);
            flyer.remove();

            setTimeout(() => {
              mascotBtn.classList.remove("is-gone");
              mascotBtn.classList.add("return-pop");
              const backRect = mascotBtn.getBoundingClientRect();
              spawnBurst(backRect.left + backRect.width / 2, backRect.top + 20, 3, 28);
              setTimeout(() => {
                mascotBtn.classList.remove("return-pop");
                isAnimating = false;
              }, 540);
            }, returnDelayMs);
          }
        }
      }

      requestAnimationFrame(stepBounce);
    }

    mascotBtn.addEventListener("click", () => {
      if (isAnimating) return;

      tapCount += 1;
      if (tapResetTimer) clearTimeout(tapResetTimer);

      mascotBtn.classList.remove("tap-bump");
      void mascotBtn.offsetWidth;
      mascotBtn.classList.add("tap-bump");

      if (tapCount >= 3) {
        tapCount = 0;
        launchBounceOutEasterEgg();
        return;
      }

      tapResetTimer = setTimeout(() => {
        tapCount = 0;
      }, 2000);
    });
  })();

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      closeSettingsModal();
      closeCloudModal();
      closePasscodeModal();
      closeLineRemindModal();
    }
  });

  function maybeAutoPullFromCloud(minAgeMs = 3000) {
    const anyModalOpen =
      !els.settingsModal.classList.contains("hidden") ||
      !els.cloudModal.classList.contains("hidden") ||
      !els.passcodeModal.classList.contains("hidden");

    if (
      document.visibilityState === "visible" &&
      cloudConfig &&
      cloudState === "connected" &&
      !isPushingCloud &&
      !pendingCloudPush &&
      !anyModalOpen &&
      Date.now() - lastCloudSyncAt > minAgeMs
    ) {
      pullFromCloud({ silent: true, interactiveMerge: false, allowInitUpload: false });
    }
  }

  document.addEventListener("visibilitychange", () => {
    maybeAutoPullFromCloud(3000);
  });

  window.addEventListener("focus", () => {
    maybeAutoPullFromCloud(3000);
  });

  window.addEventListener("beforeunload", (e) => {
    if (isPushingCloud || pendingCloudPush) {
      e.preventDefault();
      e.returnValue = "";
    }
  });

  autoRefreshIntervalId = setInterval(() => {
    maybeAutoPullFromCloud(15000);
  }, 15000);

  async function checkUrlHashForSyncConfig() {
    const hash = window.location.hash;
    if (!hash.startsWith("#sync=")) return false;
    try {
      const raw = hash.slice("#sync=".length);
      const decoded = decodePayload(raw);
      if (decoded && typeof decoded.u === "string" && !validateCloudUrl(decoded.u)) {
        cloudConfig = {
          url: decoded.u.trim(),
          token: typeof decoded.t === "string" ? decoded.t : "",
        };
        saveCloudConfig();
        history.replaceState(null, "", window.location.pathname + window.location.search);
        const ok = await pullFromCloud({ silent: true, interactiveMerge: false, allowInitUpload: true });
        if (ok) {
          showToast("已自動連結雲端試算表並同步最新暱稱與帳目！");
        }
        return true;
      }
    } catch {
      // Ignore malformed sync hash
    }
    return false;
  }

  // Initialize
  loadState();
  els.inputDate.value = getTodayString();
  renderAll();
  updateCloudUI(cloudConfig ? "syncing" : "disconnected");
  checkUrlHashForSharedData();
  (async () => {
    const connectedViaHash = await checkUrlHashForSyncConfig();
    if (!connectedViaHash && cloudConfig) {
      const ok = await pullFromCloud({
        silent: true,
        interactiveMerge: false,
        allowInitUpload: true,
        promptPasscodeOnAuthError: true,
      });
      if (ok) {
        saveCloudConfig();
      }
    }
  })();
})();
