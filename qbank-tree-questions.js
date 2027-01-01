// =========================================================
// FILE: qbank-tree-questions.js
// MODULE 2/4 CỦA HỆ THỐNG NGÂN HÀNG ĐỀ:
// - CỘT 1: CÂY THƯ MỤC KIẾN THỨC (TỐC ĐỘ O(1) TỪ CHỈ MỤC), NÚT ẨN/HIỆN & MA TRẬN 16 Ô
// - CỘT 2:
//   + MỞ THƯ MỤC SIÊU NHANH NHỜ CHỈ MỤC MAP & MATHJAX CHIA LÔ KHÔNG ĐƠ MÀN HÌNH
//   + HIỂN THỊ THỜI GIAN LOAD NGÂN HÀNG & THỜI GIAN MỞ THƯ MỤC + NÚT THỬ LẠI KHI MẤT MẠNG
//   + ĐƯỜNG DẪN THƯ MỤC ĐẦY ĐỦ + Ô TÌM + LỌC CÂU ĐÃ CHỌN (☑️) + BỘ ĐẾM + HIỆN TẤT CẢ GỌN 1 HÀNG
//   + THANH MA TRẬN PHẦN 1..4 Ở DÒNG CUỐI CÙNG + NÚT "👁️ Ẩn hàng"
// =========================================================

let _qbankLeafHoverTimer = null;
let _qbankLeafHoverFolderId = null;
let _qbankSearchDebounceTimer = null;
let _qbMidRenderToken = 0;
let _scopeFrameCache = null;

let _autoBackupRunning = false;
let _autoBackupStopRequested = false;
let _autoBackupProgress = { done: 0, total: 0 };
const _autoBackupFailedIdsThisSession = new Set();
let _driveSyncBannerHideTimer = null;

const QBANK_TREE_VIS_STORAGE_KEY = "qbank_tree_vis_prefs_v1";
let _qbankTreeVisPrefs = null;

const QBANK_MID_ROWS_VIS_STORAGE_KEY = "qbank_mid_rows_vis_prefs_v1";
let _qbankMidRowsVisPrefs = null;

function formatPendingExamDateTime(ts) {
    const n = Number(ts) || 0;
    if (!n || n <= 0) return "";
    try {
        const d = new Date(n);
        if (Number.isNaN(d.getTime())) return "";
        const pad = (v) => String(v).padStart(2, "0");
        return `${pad(d.getHours())}:${pad(d.getMinutes())} • ${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
    } catch (e) {
        return "";
    }
}

function ensureWaitingImageBoxStyleInDOM() {
    if (typeof document === "undefined" || !document.head) return;
    if (document.getElementById("qb-waiting-img-box-styles")) return;
    const style = document.createElement("style");
    style.id = "qb-waiting-img-box-styles";
    style.textContent = `
        .qb-img-waiting-box {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 10px;
            margin: 5px 0 4px 0;
            padding: 11px 13px;
            border-radius: 8px;
            border: 2px dashed #f59e0b;
            background: linear-gradient(135deg, #fef3c7 0%, #fde68a 100%);
            color: #92400e;
            cursor: pointer;
            transition: border-color 0.12s ease;
        }
        .qb-img-waiting-box:hover {
            background: linear-gradient(135deg, #fde68a 0%, #fcd34d 100%);
            border-color: #d97706;
        }
        .qb-img-waiting-left {
            display: flex;
            align-items: center;
            gap: 10px;
            min-width: 0;
        }
        .qb-img-waiting-icon {
            font-size: 24px;
            line-height: 1;
            flex-shrink: 0;
        }
        .qb-img-waiting-title {
            font-size: 12px;
            font-weight: 900;
            color: #9a3412;
        }
        .qb-img-waiting-sub {
            font-size: 10.5px;
            font-weight: 700;
            color: #b45309;
            margin-top: 2px;
        }
        .qb-img-waiting-dismiss {
            flex-shrink: 0;
            background: rgba(255, 255, 255, 0.9);
            color: #9a3412;
            border: 1px solid #f59e0b;
            border-radius: 6px;
            padding: 3px 8px;
            font-size: 10px;
            font-weight: 800;
            cursor: pointer;
        }
        .qb-img-waiting-dismiss:hover {
            background: #ffffff;
            color: #dc2626;
            border-color: #fca5a5;
        }
        .qbank-load-time-pill {
            display: inline-flex;
            align-items: center;
            gap: 4px;
            padding: 2px 8px;
            border-radius: 999px;
            font-size: 10.5px;
            font-weight: 800;
            white-space: nowrap;
            flex-shrink: 0;
            border: 1px solid #bae6fd;
            background: #f0f9ff;
            color: #0369a1;
            line-height: 1.3;
            user-select: none;
        }
        .qbank-load-time-pill.is-synced {
            background: #ecfdf5;
            border-color: #6ee7b7;
            color: #047857;
        }
        .qbank-load-time-pill.is-syncing {
            background: #eff6ff;
            border-color: #93c5fd;
            color: #1d4ed8;
        }
        .qbank-load-time-pill.is-offline {
            background: #fffbeb;
            border-color: #fcd34d;
            color: #b45309;
            cursor: pointer;
        }
        .qbank-load-time-pill.is-offline:hover {
            background: #fef3c7;
        }
        .qbank-load-time-pill.is-error {
            background: #fef2f2;
            border-color: #fca5a5;
            color: #b91c1c;
            cursor: pointer;
        }
        .qbank-load-time-pill.is-error:hover {
            background: #fee2e2;
        }
        .btn-qbank-only-selected {
            display: inline-flex;
            align-items: center;
            gap: 4px;
            padding: 2px 8px;
            border-radius: 999px;
            font-size: 10.5px;
            font-weight: 800;
            cursor: pointer;
            border: 1.2px solid #cbd5e1;
            background: #f8fafc;
            color: #475569;
            white-space: nowrap;
            flex-shrink: 0;
            transition: all 0.14s ease;
            font-family: inherit;
        }
        .btn-qbank-only-selected:hover {
            background: #e0f2fe;
            border-color: #38bdf8;
            color: #0369a1;
        }
        .btn-qbank-only-selected.is-active {
            background: linear-gradient(135deg, #059669 0%, #10b981 100%) !important;
            color: #ffffff !important;
            border-color: #047857 !important;
            box-shadow: 0 2px 6px rgba(16, 185, 129, 0.3);
        }
    `;
    document.head.appendChild(style);
}

function cancelLeafAutoExpandTimer() {
    if (_qbankLeafHoverTimer) {
        clearTimeout(_qbankLeafHoverTimer);
        _qbankLeafHoverTimer = null;
    }
    _qbankLeafHoverFolderId = null;
}

// Tự động kiểm tra & nạp dự phòng qbank-image-backup.js nếu trình duyệt bị cache cũ
let _ensureBackupModulePromise = null;
function ensureQbankImageBackupModuleLoaded() {
    if (typeof window.backupExistingImageToDrive === "function" && typeof window.uploadDualQuestionImage === "function") {
        return Promise.resolve(true);
    }
    if (_ensureBackupModulePromise) return _ensureBackupModulePromise;
    _ensureBackupModulePromise = new Promise((resolve) => {
        const script = document.createElement("script");
        script.src = `qbank-image-backup.js?v=${Date.now()}`;
        script.onload = () => { _ensureBackupModulePromise = null; resolve(true); };
        script.onerror = () => { _ensureBackupModulePromise = null; resolve(false); };
        (document.head || document.documentElement).appendChild(script);
    });
    return _ensureBackupModulePromise;
}

function resolveQuestionTargetFolderNameForDrive(q) {
    if (!q) return (typeof qbankState !== "undefined" && qbankState.currentExamTitle) || "NganHangCauHoi";
    if (q.folderId && typeof findNodeInTree === "function" && typeof qbankState !== "undefined" && qbankState.currentTree) {
        const node = findNodeInTree(qbankState.currentTree, q.folderId);
        if (node && node.name) {
            q.folderName = node.name;
            return node.name;
        }
    }
    if (q.folderName && String(q.folderName).trim()) return String(q.folderName).trim();
    if (q.pendingExamId && typeof qbankState !== "undefined" && Array.isArray(qbankState.pendingExams)) {
        const ex = qbankState.pendingExams.find(e => e && String(e.id) === String(q.pendingExamId));
        if (ex && ex.title) return ex.title;
    }
    return q.sourceExam || (typeof qbankState !== "undefined" && qbankState.currentExamTitle) || "NganHangCauHoi";
}

// ============================================================================
// 0. TÙY CHỌN ẨN/HIỆN CÁC NÚT CHỨC NĂNG CUỐI MỖI THƯ MỤC (CỘT TRÁI)
// ============================================================================
function getQbankTreeVisPrefs() {
    if (_qbankTreeVisPrefs) return _qbankTreeVisPrefs;
    const prefs = { hideEditTools: false, hideMatrixBtn: false };
    try {
        const raw = localStorage.getItem(QBANK_TREE_VIS_STORAGE_KEY);
        if (raw) {
            const parsed = JSON.parse(raw);
            if (parsed && typeof parsed === "object") {
                prefs.hideEditTools = Boolean(parsed.hideEditTools);
                prefs.hideMatrixBtn = Boolean(parsed.hideMatrixBtn);
            }
        }
    } catch (e) {}
    _qbankTreeVisPrefs = prefs;
    return _qbankTreeVisPrefs;
}

function saveQbankTreeVisPrefs(prefs) {
    _qbankTreeVisPrefs = {
        hideEditTools: Boolean(prefs && prefs.hideEditTools),
        hideMatrixBtn: Boolean(prefs && prefs.hideMatrixBtn)
    };
    try {
        localStorage.setItem(QBANK_TREE_VIS_STORAGE_KEY, JSON.stringify(_qbankTreeVisPrefs));
    } catch (e) {}
}

function ensureQbankTreeVisMenuInDOM() {
    let menu = document.getElementById("qbank-tree-vis-menu");
    if (menu) return menu;

    const host = document.getElementById("modal-qbank-creator") || document.body;
    if (!host) return null;

    menu = document.createElement("div");
    menu.id = "qbank-tree-vis-menu";
    menu.className = "qbank-tree-vis-menu";
    menu.onclick = function(e) { e.stopPropagation(); };
    menu.innerHTML = `
        <div class="qbank-tree-vis-header">
            <span>👁️ ẨN NÚT CUỐI THƯ MỤC</span>
            <button type="button" class="qbank-tree-vis-close" onclick="closeQbankTreeVisMenu()" title="Đóng">✕</button>
        </div>
        <label class="qbank-tree-vis-opt">
            <input type="checkbox" id="chk-tree-hide-edit-tools" onchange="setQbankTreeVisOption('hideEditTools', this.checked)">
            <div>
                <b>Ẩn Đổi màu, Sửa (✏️), +, Xóa (✕)</b>
                <small>Giúp tên chương / bài hiển thị rộng tối đa</small>
            </div>
        </label>
        <label class="qbank-tree-vis-opt">
            <input type="checkbox" id="chk-tree-hide-matrix-btn" onchange="setQbankTreeVisOption('hideMatrixBtn', this.checked)">
            <div>
                <b>Ẩn nút Ma trận 16 ô (⊞)</b>
                <small>Bấm vào tên bài hoặc kéo câu qua vẫn tự mở</small>
            </div>
        </label>
        <div class="qbank-tree-vis-footer">
            <button type="button" class="qbank-tree-vis-quick" onclick="setAllQbankTreeVisOptions(true)">🙈 Ẩn tất cả</button>
            <button type="button" class="qbank-tree-vis-quick is-show" onclick="setAllQbankTreeVisOptions(false)">👁️ Hiện tất cả</button>
        </div>
    `;
    host.appendChild(menu);
    return menu;
}

function syncQbankTreeVisMenuCheckboxes() {
    const prefs = getQbankTreeVisPrefs();
    const chkEdit = document.getElementById("chk-tree-hide-edit-tools");
    const chkMatrix = document.getElementById("chk-tree-hide-matrix-btn");
    if (chkEdit) chkEdit.checked = Boolean(prefs.hideEditTools);
    if (chkMatrix) chkMatrix.checked = Boolean(prefs.hideMatrixBtn);
}

function closeQbankTreeVisMenu() {
    const menu = document.getElementById("qbank-tree-vis-menu");
    const btn = document.getElementById("btn-qbank-tree-vis-toggle");
    if (menu) menu.classList.remove("show");
    if (btn) btn.classList.remove("is-open");
}

function toggleQbankTreeVisMenu(event) {
    const ev = event || window.event;
    if (ev) {
        if (ev.preventDefault) ev.preventDefault();
        if (ev.stopPropagation) ev.stopPropagation();
    }
    const menu = ensureQbankTreeVisMenuInDOM();
    const btn = document.getElementById("btn-qbank-tree-vis-toggle");
    if (!menu || !btn) return;

    if (menu.classList.contains("show")) {
        closeQbankTreeVisMenu();
        return;
    }

    closeQbankDeleteMultiMenu();
    closeQbankUploadMenu();
    closeQbankMidRowsVisMenu();
    if (typeof closeQbankExportPopover === "function") closeQbankExportPopover();

    syncQbankTreeVisMenuCheckboxes();
    menu.classList.add("show");
    btn.classList.add("is-open");

    const rect = btn.getBoundingClientRect();
    const menuW = Math.min(268, window.innerWidth - 20);
    const approxH = menu.offsetHeight || 160;
    let left = Math.max(10, Math.min(rect.left, window.innerWidth - menuW - 10));
    let top = rect.bottom + 5;
    if (top + approxH > window.innerHeight - 10 && rect.top > approxH + 10) {
        top = rect.top - approxH - 5;
    }
    menu.style.left = `${Math.round(left)}px`;
    menu.style.top = `${Math.round(top)}px`;
}

function setQbankTreeVisOption(key, isChecked) {
    const prefs = { ...getQbankTreeVisPrefs() };
    prefs[key] = Boolean(isChecked);
    saveQbankTreeVisPrefs(prefs);
    syncQbankTreeVisMenuCheckboxes();
    renderQbankTree();
    const btn = document.getElementById("btn-qbank-tree-vis-toggle");
    const menu = document.getElementById("qbank-tree-vis-menu");
    if (btn && menu && menu.classList.contains("show")) btn.classList.add("is-open");
}

function setAllQbankTreeVisOptions(hideAll) {
    saveQbankTreeVisPrefs({ hideEditTools: Boolean(hideAll), hideMatrixBtn: Boolean(hideAll) });
    syncQbankTreeVisMenuCheckboxes();
    renderQbankTree();
    const btn = document.getElementById("btn-qbank-tree-vis-toggle");
    const menu = document.getElementById("qbank-tree-vis-menu");
    if (btn && menu && menu.classList.contains("show")) btn.classList.add("is-open");
}

// ============================================================================
// 0.2. NÚT & POPOVER ẨN/HIỆN CÁC HÀNG Ở CỘT GIỮA
// ============================================================================
function getQbankMidRowsVisPrefs() {
    if (_qbankMidRowsVisPrefs) return _qbankMidRowsVisPrefs;
    const prefs = { hideRowTools: false, hideRowPath: false, hideRowMatrix: false };
    try {
        const raw = localStorage.getItem(QBANK_MID_ROWS_VIS_STORAGE_KEY);
        if (raw) {
            const parsed = JSON.parse(raw);
            if (parsed && typeof parsed === "object") {
                prefs.hideRowTools = Boolean(parsed.hideRowTools);
                prefs.hideRowPath = Boolean(parsed.hideRowPath);
                prefs.hideRowMatrix = Boolean(parsed.hideRowMatrix);
            }
        }
    } catch (e) {}
    _qbankMidRowsVisPrefs = prefs;
    return _qbankMidRowsVisPrefs;
}

function saveQbankMidRowsVisPrefs(prefs) {
    _qbankMidRowsVisPrefs = {
        hideRowTools: Boolean(prefs && prefs.hideRowTools),
        hideRowPath: Boolean(prefs && prefs.hideRowPath),
        hideRowMatrix: Boolean(prefs && prefs.hideRowMatrix)
    };
    try {
        localStorage.setItem(QBANK_MID_ROWS_VIS_STORAGE_KEY, JSON.stringify(_qbankMidRowsVisPrefs));
    } catch (e) {}
}

function ensureQbankMidRowsVisMenuInDOM() {
    let menu = document.getElementById("qbank-mid-vis-menu");
    if (menu) return menu;

    const host = document.getElementById("modal-qbank-creator") || document.body;
    if (!host) return null;

    menu = document.createElement("div");
    menu.id = "qbank-mid-vis-menu";
    menu.className = "qbank-mid-vis-menu";
    menu.onclick = function(e) { e.stopPropagation(); };
    menu.innerHTML = `
        <div class="qbank-tree-vis-header">
            <span>👁️ ẨN / HIỆN CÁC HÀNG CỘT GIỮA</span>
            <button type="button" class="qbank-tree-vis-close" onclick="closeQbankMidRowsVisMenu()" title="Đóng">✕</button>
        </div>
        <label class="qbank-tree-vis-opt">
            <input type="checkbox" id="chk-mid-hide-row-tools" onchange="setQbankMidRowVisibility('hideRowTools', this.checked)">
            <div>
                <b>Ẩn Hàng 1: Thanh nút chức năng</b>
                <small>Lùi, Up ảnh, Upload JSON, Lưu, Xếp câu, Zoom, Sửa trang...</small>
            </div>
        </label>
        <label class="qbank-tree-vis-opt">
            <input type="checkbox" id="chk-mid-hide-row-path" onchange="setQbankMidRowVisibility('hideRowPath', this.checked)">
            <div>
                <b>Ẩn Hàng 2: Đường dẫn, Tìm câu &amp; Đếm</b>
                <small>Đang xem thư mục, Tìm câu / ID, Chờ xếp • Ngân hàng...</small>
            </div>
        </label>
        <label class="qbank-tree-vis-opt">
            <input type="checkbox" id="chk-mid-hide-row-matrix" onchange="setQbankMidRowVisibility('hideRowMatrix', this.checked)">
            <div>
                <b>Ẩn Hàng 3: Thống kê Ma trận Phần 1..4</b>
                <small>Thanh Phần 1, Phần 2, Phần 3, Phần 4 (NB / TH / VD / VDC)</small>
            </div>
        </label>
        <div class="qbank-tree-vis-footer">
            <button type="button" class="qbank-tree-vis-quick" onclick="setAllQbankMidRowsVisibility(true)">🙈 Ẩn tất cả</button>
            <button type="button" class="qbank-tree-vis-quick is-show" onclick="setAllQbankMidRowsVisibility(false)">👁️ Hiện tất cả</button>
        </div>
    `;
    host.appendChild(menu);
    return menu;
}

function syncQbankMidRowsVisCheckboxes() {
    const prefs = getQbankMidRowsVisPrefs();
    const chk1 = document.getElementById("chk-mid-hide-row-tools");
    const chk2 = document.getElementById("chk-mid-hide-row-path");
    const chk3 = document.getElementById("chk-mid-hide-row-matrix");
    if (chk1) chk1.checked = Boolean(prefs.hideRowTools);
    if (chk2) chk2.checked = Boolean(prefs.hideRowPath);
    if (chk3) chk3.checked = Boolean(prefs.hideRowMatrix);
}

function applyQbankMidRowsVisibility() {
    const prefs = getQbankMidRowsVisPrefs();
    const rowTools = document.getElementById("qbank-row-tools") || document.querySelector("#qbank-col-mid .qbank-tools-row");
    const rowPath = document.getElementById("qbank-mid-exam-bar");
    const rowMatrix = document.getElementById("qbank-matrix-bar");
    const statsBar = document.getElementById("qbank-stats-bar") || document.querySelector("#qbank-col-mid .qbank-stats-bar");
    const restoreBar = document.getElementById("qbank-mid-restore-bar");
    const restoreInfo = document.getElementById("qbank-mid-restore-info");

    if (rowTools) rowTools.classList.toggle("is-row-hidden", Boolean(prefs.hideRowTools));
    if (rowPath) rowPath.classList.toggle("is-row-hidden", Boolean(prefs.hideRowPath));
    if (rowMatrix) rowMatrix.classList.toggle("is-row-hidden", Boolean(prefs.hideRowMatrix));

    const hiddenCount = (prefs.hideRowTools ? 1 : 0) + (prefs.hideRowPath ? 1 : 0) + (prefs.hideRowMatrix ? 1 : 0);
    const allHidden = Boolean(prefs.hideRowTools && prefs.hideRowPath && prefs.hideRowMatrix);
    if (statsBar) {
        statsBar.style.display = allHidden ? "none" : "flex";
    }

    if (restoreBar) {
        restoreBar.style.display = prefs.hideRowTools ? "flex" : "none";
        if (restoreInfo && prefs.hideRowTools) {
            restoreInfo.textContent = `👁️ Đang ẩn ${hiddenCount}/3 hàng công cụ cột giữa`;
        }
    }

    const visBtn = document.getElementById("btn-qbank-mid-vis-toggle");
    const visText = document.getElementById("btn-qbank-mid-vis-text");
    if (visBtn) visBtn.classList.toggle("has-hidden-active", hiddenCount > 0);
    if (visText) visText.textContent = hiddenCount > 0 ? `Ẩn hàng (${hiddenCount})` : "Ẩn hàng";

    syncQbankMidRowsVisCheckboxes();
}

function closeQbankMidRowsVisMenu() {
    const menu = document.getElementById("qbank-mid-vis-menu");
    const btn = document.getElementById("btn-qbank-mid-vis-toggle");
    const btnRestore = document.getElementById("btn-qbank-mid-vis-restore");
    if (menu) menu.classList.remove("show");
    if (btn) btn.classList.remove("is-open");
    if (btnRestore) btnRestore.classList.remove("is-open");
}

function toggleQbankMidRowsVisMenu(event) {
    const ev = event || window.event;
    if (ev) {
        if (ev.preventDefault) ev.preventDefault();
        if (ev.stopPropagation) ev.stopPropagation();
    }
    const menu = ensureQbankMidRowsVisMenuInDOM();
    const prefs = getQbankMidRowsVisPrefs();
    const anchorBtn = prefs.hideRowTools
        ? (document.getElementById("btn-qbank-mid-vis-restore") || document.getElementById("btn-qbank-mid-vis-toggle"))
        : (document.getElementById("btn-qbank-mid-vis-toggle") || document.getElementById("btn-qbank-mid-vis-restore"));
    if (!menu || !anchorBtn) return;

    if (menu.classList.contains("show")) {
        closeQbankMidRowsVisMenu();
        return;
    }

    closeQbankDeleteMultiMenu();
    closeQbankUploadMenu();
    closeQbankTreeVisMenu();
    if (typeof closeQbankExportPopover === "function") closeQbankExportPopover();

    syncQbankMidRowsVisCheckboxes();
    menu.classList.add("show");
    anchorBtn.classList.add("is-open");

    const rect = anchorBtn.getBoundingClientRect();
    const menuW = Math.min(300, window.innerWidth - 20);
    const approxH = menu.offsetHeight || 220;
    let left = Math.max(10, Math.min(rect.right - menuW, window.innerWidth - menuW - 10));
    let top = rect.bottom + 5;
    if (top + approxH > window.innerHeight - 10 && rect.top > approxH + 10) {
        top = rect.top - approxH - 5;
    }
    menu.style.left = `${Math.round(left)}px`;
    menu.style.top = `${Math.round(top)}px`;
}

function setQbankMidRowVisibility(key, isHidden) {
    const prefs = { ...getQbankMidRowsVisPrefs() };
    prefs[key] = Boolean(isHidden);
    saveQbankMidRowsVisPrefs(prefs);
    applyQbankMidRowsVisibility();
}

function setAllQbankMidRowsVisibility(hideAll) {
    saveQbankMidRowsVisPrefs({
        hideRowTools: Boolean(hideAll),
        hideRowPath: Boolean(hideAll),
        hideRowMatrix: Boolean(hideAll)
    });
    applyQbankMidRowsVisibility();
    if (!hideAll) closeQbankMidRowsVisMenu();
}

// ============================================================================
// 0.5. THANH TÌM KIẾM NHANH, LỌC ĐÃ CHỌN, HUY HIỆU THỜI GIAN LOAD & BANNER LƯU NGẦM DRIVE
// ============================================================================
function ensureQbankLoadTimePillInDOM() {
    ensureWaitingImageBoxStyleInDOM();
    const bar = document.getElementById("qbank-mid-exam-bar");
    if (!bar) return null;

    let pill = document.getElementById("qbank-load-time-pill");
    if (!pill) {
        pill = document.createElement("span");
        pill.id = "qbank-load-time-pill";
        pill.className = "qbank-load-time-pill";
        const rightTools = document.getElementById("qbank-mid-right-tools");
        const counter = document.getElementById("qbank-mid-exam-counter");
        if (rightTools) {
            if (counter && counter.parentNode === rightTools) {
                rightTools.insertBefore(pill, counter.nextSibling);
            } else {
                rightTools.appendChild(pill);
            }
        } else {
            bar.appendChild(pill);
        }
    }
    return pill;
}

function renderQbankLoadTimePillUI(status) {
    const pill = ensureQbankLoadTimePillInDOM();
    if (!pill || !status) return;

    pill.classList.remove("is-synced", "is-syncing", "is-offline", "is-error");
    pill.onclick = null;

    const openPart = status.openSec ? `Mở: ${status.openSec}s` : "";
    const cloudPart = status.cloudSec ? `Cloud: ${status.cloudSec}s` : "";
    const folderPart = status.folderSec ? `Thư mục: ${status.folderSec}s` : "";
    const timeParts = [openPart, cloudPart, folderPart].filter(Boolean).join(" • ");

    if (status.state === "syncing") {
        pill.classList.add("is-syncing");
        pill.innerHTML = `⚡ ${openPart || "Đang mở..."} • ⏳ Kiểm tra Cloud...`;
        pill.title = "Đang hiển thị bản lưu máy tức thì và kiểm tra đồng bộ ngầm với Supabase";
    } else if (status.state === "offline_cache") {
        pill.classList.add("is-offline");
        pill.innerHTML = `🟡 Bản máy (${status.openSec || "0.10"}s)${folderPart ? ` • ${folderPart}` : ""} • 🔄 Thử lại`;
        pill.title = `${status.errorMsg || "Mạng chập chờn"} — Bấm để thử kết nối lại Supabase ngay`;
        pill.onclick = function(e) {
            if (typeof retryQbankCloudSync === "function") retryQbankCloudSync(e);
        };
    } else if (status.state === "error") {
        pill.classList.add("is-error");
        pill.innerHTML = `🔴 Đứt đường truyền • 🔄 Tải lại`;
        pill.title = `${status.errorMsg || "Mất kết nối Supabase"} — Bấm để tải lại ngay`;
        pill.onclick = function(e) {
            if (typeof retryQbankCloudSync === "function") retryQbankCloudSync(e);
        };
    } else if (status.state === "synced") {
        pill.classList.add("is-synced");
        pill.innerHTML = `⚡ ${timeParts || "0.05s"} 🟢`;
        pill.title = `Đã đồng bộ Supabase (${Number(status.totalCount || 0).toLocaleString("vi-VN")} câu). Thời gian: ${timeParts}`;
    } else {
        pill.innerHTML = timeParts ? `⚡ ${timeParts}` : `⚡ Sẵn sàng`;
        pill.title = "Thời gian nạp Ngân hàng câu hỏi & mở thư mục";
    }
}

window.renderQbankLoadTimePillUI = renderQbankLoadTimePillUI;

function syncQbankOnlySelectedButtonUI() {
    const onlySelBtn = document.getElementById("btn-qbank-only-selected");
    if (!onlySelBtn) return;
    const selCountNow = (typeof qbankState !== "undefined" && qbankState.selectedQuestionIds) ? qbankState.selectedQuestionIds.size : 0;
    const isOnlySel = Boolean(typeof qbankState !== "undefined" && qbankState.onlyShowSelected);
    onlySelBtn.classList.toggle("is-active", isOnlySel);
    onlySelBtn.innerHTML = isOnlySel ? `☑️ Đang lọc đã chọn (${selCountNow})` : `☑️ Đã chọn (${selCountNow})`;
}

function ensureQbankMidSearchBarInDOM() {
    ensureWaitingImageBoxStyleInDOM();
    const bar = document.getElementById("qbank-mid-exam-bar");
    if (!bar) return null;

    let wrap = document.getElementById("qbank-mid-search-wrap");
    if (!wrap) {
        wrap = document.createElement("div");
        wrap.id = "qbank-mid-search-wrap";
        wrap.style.cssText = "display:inline-flex; align-items:center; gap:3px; flex-shrink:0;";
        wrap.innerHTML = `
            <input type="text" id="qbank-mid-search-input"
                   placeholder="🔍 Tìm câu / ID..."
                   title="Tìm nhanh theo nội dung câu hỏi, đáp án, mã ID hoặc tên đề gốc"
                   oninput="onQbankMidSearchInput(this.value)">
            <button type="button" id="btn-qbank-mid-search-clear"
                    onclick="clearQbankMidSearch()"
                    title="Xóa từ khóa tìm kiếm"
                    style="display:none;">✕</button>
        `;
        const rightTools = document.getElementById("qbank-mid-right-tools");
        if (rightTools) {
            rightTools.insertBefore(wrap, rightTools.firstChild);
        } else {
            const counter = document.getElementById("qbank-mid-exam-counter");
            if (counter && counter.parentNode === bar) bar.insertBefore(wrap, counter);
            else bar.appendChild(wrap);
        }
    }

    const inp = document.getElementById("qbank-mid-search-input");
    const clr = document.getElementById("btn-qbank-mid-search-clear");
    const qStr = (typeof qbankState !== "undefined" && qbankState.searchQuery) ? String(qbankState.searchQuery) : "";
    if (inp && document.activeElement !== inp && inp.value !== qStr) {
        inp.value = qStr;
    }
    if (clr) {
        clr.style.display = qStr.trim() ? "inline-flex" : "none";
    }

    let onlySelBtn = document.getElementById("btn-qbank-only-selected");
    if (!onlySelBtn) {
        onlySelBtn = document.createElement("button");
        onlySelBtn.type = "button";
        onlySelBtn.id = "btn-qbank-only-selected";
        onlySelBtn.className = "btn-qbank-only-selected";
        onlySelBtn.onclick = toggleQbankOnlySelectedFilter;
        onlySelBtn.title = "Chỉ hiển thị các câu đã tích chọn (☑️) để xem và rút/chỉnh sửa đầy đủ nút như trong Ngân hàng";
        const rightTools = document.getElementById("qbank-mid-right-tools");
        const viewingPill = document.getElementById("qbank-mid-viewing-count");
        if (rightTools) {
            if (viewingPill && viewingPill.parentNode === rightTools) {
                rightTools.insertBefore(onlySelBtn, viewingPill);
            } else {
                rightTools.appendChild(onlySelBtn);
            }
        }
    }
    syncQbankOnlySelectedButtonUI();

    ensureQbankLoadTimePillInDOM();
    if (typeof window.getQbankLoadStatusSnapshot === "function") {
        renderQbankLoadTimePillUI(window.getQbankLoadStatusSnapshot());
    }
    return wrap;
}

function ensureQbankDriveSyncBannerInDOM() {
    const statsBar = document.querySelector("#qbank-col-mid .qbank-stats-bar");
    if (!statsBar) return null;

    let banner = document.getElementById("qbank-drive-sync-banner");
    if (!banner) {
        banner = document.createElement("div");
        banner.id = "qbank-drive-sync-banner";
        banner.className = "qbank-drive-sync-banner";
        banner.innerHTML = `
            <span id="qbank-drive-sync-banner-text" style="flex:1; min-width:0;">☁️ Đang chuẩn bị đồng bộ ảnh lên Google Drive...</span>
            <button type="button" class="qbank-drive-sync-close" onclick="hideQbankDriveSyncBanner()" title="Ẩn thông báo">✕</button>
        `;
        statsBar.appendChild(banner);
    }
    return banner;
}

function updateQbankDriveSyncBanner(message, mode = "running", autoHideMs = 0) {
    const banner = ensureQbankDriveSyncBannerInDOM();
    if (!banner) return;
    if (_driveSyncBannerHideTimer) {
        clearTimeout(_driveSyncBannerHideTimer);
        _driveSyncBannerHideTimer = null;
    }
    const textEl = document.getElementById("qbank-drive-sync-banner-text");
    if (textEl) textEl.innerHTML = message;

    banner.classList.remove("is-done", "is-warn");
    if (mode === "done") banner.classList.add("is-done");
    else if (mode === "warn") banner.classList.add("is-warn");
    banner.classList.add("show");

    if (autoHideMs > 0) {
        _driveSyncBannerHideTimer = setTimeout(() => {
            banner.classList.remove("show");
        }, autoHideMs);
    }
}

function hideQbankDriveSyncBanner() {
    if (_driveSyncBannerHideTimer) {
        clearTimeout(_driveSyncBannerHideTimer);
        _driveSyncBannerHideTimer = null;
    }
    const banner = document.getElementById("qbank-drive-sync-banner");
    if (banner) banner.classList.remove("show");
}

function onQbankMidSearchInput(val) {
    const clr = document.getElementById("btn-qbank-mid-search-clear");
    if (clr) clr.style.display = String(val || "").trim() ? "inline-flex" : "none";
    if (_qbankSearchDebounceTimer) clearTimeout(_qbankSearchDebounceTimer);
    _qbankSearchDebounceTimer = setTimeout(() => {
        qbankState.searchQuery = String(val || "");
        qbankState.currentMidPage = 1;
        (window.renderQbankQuestions || renderQbankQuestions)({ folderNavOnly: true });
        updateQbankMatrixStats();
    }, 160);
}

function clearQbankMidSearch() {
    qbankState.searchQuery = "";
    const inp = document.getElementById("qbank-mid-search-input");
    if (inp) inp.value = "";
    const clr = document.getElementById("btn-qbank-mid-search-clear");
    if (clr) clr.style.display = "none";
    qbankState.currentMidPage = 1;
    (window.renderQbankQuestions || renderQbankQuestions)({ folderNavOnly: true });
    updateQbankMatrixStats();
}

function toggleQbankOnlySelectedFilter(event) {
    if (event) { event.preventDefault(); event.stopPropagation(); }
    if (qbankMidEditState.isActive && typeof closeQbankMidEditMode === "function") closeQbankMidEditMode(false);
    qbankState.onlyShowSelected = !qbankState.onlyShowSelected;
    qbankState.currentMidPage = 1;
    if (qbankState.onlyShowSelected) {
        qbankState.pendingNav = { mode: "none", khoId: null, examId: null };
    }
    syncAssignModeButtonsUI();
    (window.renderQbankQuestions || renderQbankQuestions)({ folderNavOnly: true });
    updateQbankMatrixStats();
    if (qbankState.onlyShowSelected && qbankState.selectedQuestionIds.size === 0) {
        showQbankToast("ℹ️ Hiện chưa có câu nào được tích chọn!", "info");
    }
}

// ============================================================================
// 1. CHUYỂN ĐỀ TỪ 8 LỚP NGOÀI TRANG CHỦ SANG 1 TRONG 4 KHO CHỜ XẾP
// ============================================================================
function findClassItemFallback(categoryId, itemId, quizId) {
    const allCats = [
        ...(typeof DAY_THEM_CATEGORIES !== "undefined" ? DAY_THEM_CATEGORIES : []),
        ...(typeof CHINH_KHOA_CATEGORIES !== "undefined" ? CHINH_KHOA_CATEGORIES : []),
        ...(typeof KHO_TAI_LIEU_FOLDER !== "undefined" ? [KHO_TAI_LIEU_FOLDER] : [])
    ];
    for (const c of allCats) {
        if (!c || !Array.isArray(c.links)) continue;
        if (categoryId && c.id !== categoryId) continue;
        const found = c.links.find(l => l && (l.id === itemId || l.firebaseId === itemId || l.id === quizId || l.firebaseId === quizId));
        if (found) return found;
    }
    return null;
}

function sanitizeIncomingQuestionPartForKho(q) {
    if (!q || typeof q !== "object") return;
    const hasTf = (typeof hasValidTrueFalseStatements === "function")
        ? hasValidTrueFalseStatements(q)
        : (Array.isArray(q.statements) && q.statements.some(st => st && String(st.statement ?? st.text ?? "").trim() !== ""));
    const hasMcq = (typeof hasValidMcqOptions === "function")
        ? hasValidMcqOptions(q)
        : (Array.isArray(q.options) && q.options.filter(o => String(o ?? "").trim() !== "").length >= 2);

    const parsedExplicit = (typeof parseExplicitQbankPartValue === "function")
        ? parseExplicitQbankPartValue(q.part !== undefined ? q.part : (q.section !== undefined ? q.section : q.phan))
        : (parseInt(q.part, 10) || 0);

    if (hasTf) {
        q.part = 2;
        q.type = "true_false";
        q.isPart4 = false;
    } else if (hasMcq && parsedExplicit !== 4 && q.isPart4 !== true) {
        const txt = String(q.question || "").toUpperCase();
        if (!(q.isPart4 !== false && (txt.includes("PHẦN IV") || txt.includes("PHAN IV") || txt.includes("PHẦN 4")))) {
            q.part = 1;
            q.type = "multiple_choice";
            q.isPart4 = false;
        }
    } else if (parsedExplicit >= 1 && parsedExplicit <= 4) {
        q.part = parsedExplicit;
    }
}

function normalizeQuestionAnswerOnTransfer(q) {
    if (!q) return;
    const letters = ["A", "B", "C", "D"];
    const part = getQbankQuestionPart(q);
    q.level = (typeof normalizeQbankLevel === "function") ? normalizeQbankLevel(q.level) : (q.level || "nb");

    if (part === 1) {
        q.type = "multiple_choice";
        q.part = 1;
        q.isPart4 = false;
        let rawCorrect = q.correct !== undefined ? q.correct : (q.answer !== undefined ? q.answer : (q.dapan !== undefined ? q.dapan : q.correctAnswer));
        if (typeof rawCorrect === "string") {
            const u = rawCorrect.trim().toUpperCase();
            const idx = letters.indexOf(u);
            q.correct = idx !== -1 ? idx : (parseInt(u, 10) >= 0 && parseInt(u, 10) <= 3 ? parseInt(u, 10) : 0);
        } else if (typeof rawCorrect === "number" && rawCorrect >= 0 && rawCorrect <= 3) {
            q.correct = rawCorrect;
        } else if (q.correct === undefined) {
            q.correct = 0;
        }
    } else if (part === 2) {
        q.type = "true_false";
        q.part = 2;
        q.isPart4 = false;
        if (Array.isArray(q.statements)) {
            q.statements.forEach((st, sIdx) => {
                if (!st.id) st.id = ["a", "b", "c", "d"][sIdx] || String(sIdx + 1);
                let val = st.correct !== undefined ? st.correct : (st.answer !== undefined ? st.answer : st.dapan);
                st.correct = val !== undefined ? (val === true || String(val).toLowerCase() === "đúng" || String(val).toLowerCase() === "true") : true;
            });
        }
    } else {
        if (part === 4) {
            q.part = 4;
            q.isPart4 = true;
            if (q.type !== "essay" && q.type !== "essay_answer" && q.type !== "part4") {
                q.type = "short_answer";
            }
        } else {
            q.type = "short_answer";
            q.part = 3;
            q.isPart4 = false;
        }
        let ans = q.correctAnswer !== undefined ? q.correctAnswer : (q.correct_answer !== undefined ? q.correct_answer : (q.correct !== undefined ? q.correct : (q.answer !== undefined ? q.answer : q.dapan)));
        q.correctAnswer = (ans !== undefined && ans !== null) ? String(ans).trim() : "0";
    }
}

function closeClassTransferKhoPopover() {
    const overlay = document.getElementById("qbank-transfer-kho-overlay");
    if (overlay) overlay.remove();
}

function getAllKhoPendingStatsMap() {
    if (typeof getQbankIndexCache === "function") {
        const idxCache = getQbankIndexCache();
        if (idxCache && idxCache.khoStats) return idxCache.khoStats;
    }

    const stats = {};
    QBANK_PENDING_KHOS.forEach(k => {
        stats[k.id] = { examCount: 0, unassigned: 0, assigned: 0, total: 0 };
    });

    const examToKho = new Map();
    (qbankState.pendingExams || []).forEach(ex => {
        if (!ex) return;
        if (stats[ex.khoId]) stats[ex.khoId].examCount++;
        examToKho.set(String(ex.id), ex.khoId);
    });

    const list = qbankState.rawQuestions || [];
    for (let i = 0; i < list.length; i++) {
        const q = list[i];
        if (!q) continue;
        const khoId = (q.pendingKhoId && stats[q.pendingKhoId])
            ? q.pendingKhoId
            : (q.pendingExamId ? examToKho.get(String(q.pendingExamId)) : null);
        if (!khoId || !stats[khoId]) continue;
        if (q.folderId) stats[khoId].assigned++;
        else stats[khoId].unassigned++;
        stats[khoId].total++;
    }
    return stats;
}

function getKhoPendingStats(khoId) {
    const map = getAllKhoPendingStatsMap();
    return map[khoId] || { examCount: 0, unassigned: 0, assigned: 0, total: 0 };
}

function transferClassExamToQBank(quizId, categoryId, itemId, event) {
    const ev = event || window.event;
    if (ev) {
        if (ev.preventDefault) ev.preventDefault();
        if (ev.stopPropagation) ev.stopPropagation();
    }
    if (!requireQbankAdminOrPrompt()) return;

    closeClassTransferKhoPopover();

    const fallbackItem = findClassItemFallback(categoryId, itemId, quizId);
    const examTitle = (fallbackItem && fallbackItem.title && String(fallbackItem.title).trim()) || `Đề thi ${quizId}`;
    const suggestedKhoId = guessPendingKhoId(categoryId, examTitle);
    const catDisplayName = (typeof getCategoryDisplayName === "function") ? getCategoryDisplayName(categoryId) : (categoryId || "");
    const allStatsMap = getAllKhoPendingStatsMap();

    const overlay = document.createElement("div");
    overlay.id = "qbank-transfer-kho-overlay";
    overlay.className = "qbank-transfer-kho-overlay";
    overlay.onclick = function(e) { if (e.target === overlay) closeClassTransferKhoPopover(); };

    const safeQ = safeQbankJsArg(quizId);
    const safeC = safeQbankJsArg(categoryId);
    const safeI = safeQbankJsArg(itemId);

    const khoCardsHtml = QBANK_PENDING_KHOS.map(kho => {
        const isSuggested = (kho.id === suggestedKhoId);
        const st = allStatsMap[kho.id] || { examCount: 0, unassigned: 0 };
        return `
            <button type="button" class="qbank-transfer-kho-item ${isSuggested ? "is-suggested" : ""}" style="--kho-color:${kho.color}; --kho-bg:${kho.bg}; --kho-border:${kho.border};" onclick="executeTransferClassExamToKho('${safeQ}', '${safeC}', '${safeI}', '${safeQbankJsArg(kho.id)}', this)">
                <div class="qbank-tk-left">
                    <span class="qbank-tk-icon">${kho.icon}</span>
                    <div class="qbank-tk-text">
                        <b>${escapeQbankHtml(kho.name)}</b>
                        <small>${st.examCount} đề • ${st.unassigned} câu đang chờ xếp</small>
                    </div>
                </div>
                <div class="qbank-tk-right">
                    ${isSuggested ? `<span class="qbank-suggest-pill">✨ Gợi ý</span>` : ""}
                    <span class="qbank-tk-arrow">➔</span>
                </div>
            </button>
        `;
    }).join("");

    overlay.innerHTML = `
        <div class="qbank-transfer-kho-modal" onclick="event.stopPropagation()">
            <div class="qbank-tk-header">
                <div style="display:flex; align-items:center; gap:8px;">
                    <span style="font-size:20px;">🏦</span>
                    <div>
                        <b>CHUYỂN ĐỀ VÀO KHO CHỜ XẾP</b>
                        <small>Nguồn: ${escapeQbankHtml(catDisplayName || "Lớp học")}</small>
                    </div>
                </div>
                <button type="button" class="qbank-tk-close" onclick="closeClassTransferKhoPopover()" title="Đóng">✕</button>
            </div>
            <div class="qbank-tk-exam-preview">
                <span>📄</span>
                <b title="${escapeQbankAttr(examTitle)}">${escapeQbankHtml(examTitle)}</b>
            </div>
            <div class="qbank-tk-subtitle">Chọn 1 trong 4 thư mục kho chờ xếp để chuyển thẳng đề vào đó:</div>
            <div class="qbank-tk-grid" id="qbank-tk-grid">
                ${khoCardsHtml}
            </div>
            <div class="qbank-tk-status" id="qbank-tk-status" style="display:none;"></div>
        </div>
    `;
    document.body.appendChild(overlay);
}

async function executeTransferClassExamToKho(quizId, categoryId, itemId, targetKhoId, clickedBtn = null) {
    if (!requireQbankAdminOrPrompt()) return;
    const statusEl = document.getElementById("qbank-tk-status");
    const gridEl = document.getElementById("qbank-tk-grid");
    const khoMeta = getPendingKhoMeta(targetKhoId);

    if (gridEl) gridEl.querySelectorAll("button").forEach(b => { b.disabled = true; });
    if (clickedBtn) clickedBtn.classList.add("is-loading");
    if (statusEl) {
        statusEl.style.display = "block";
        statusEl.innerHTML = `⏳ Đang tải đề thi và chuyển vào <b>${escapeQbankHtml(khoMeta.name)}</b>...`;
    }

    try {
        const client = getQbankSupabaseClient();
        if (!client) throw new Error("Chưa kết nối được cơ sở dữ liệu Supabase!");

        let quizRecord = null;
        const candidateIds = Array.from(new Set([quizId, itemId].filter(v => v && String(v).trim() !== "")));
        for (const idVal of candidateIds) {
            const { data, error } = await client.from("quizzes").select("*").eq("id", idVal).maybeSingle();
            if (!error && data && Array.isArray(data.questions) && data.questions.length > 0) { quizRecord = data; break; }
        }
        if (!quizRecord) throw new Error("Không tìm thấy dữ liệu câu hỏi của đề thi này trên Supabase!");

        const fallbackItem = findClassItemFallback(categoryId, itemId, quizId);
        const examTitle = (quizRecord.title && String(quizRecord.title).trim()) || (fallbackItem && fallbackItem.title && String(fallbackItem.title).trim()) || `Đề thi ${quizId}`;
        const rawQuestions = Array.isArray(quizRecord.questions) ? quizRecord.questions : [];
        const rawImages = (quizRecord.images && typeof quizRecord.images === "object") ? quizRecord.images : {};

        await loadQbankDraftState(null, { forceAwaitCloud: true });

        pushQbankUndoState(`Chuyển đề "${examTitle}" vào ${khoMeta.name}`);
        if (!qbankState.imagesMap || typeof qbankState.imagesMap !== "object") qbankState.imagesMap = {};
        if (!Array.isArray(qbankState.pendingExams)) qbankState.pendingExams = [];

        const nowTs = Date.now();
        const newPendingExam = {
            id: `pexam_${nowTs}_${Math.floor(Math.random() * 10000)}`,
            title: examTitle,
            khoId: targetKhoId,
            createdAt: nowTs,
            sourceQuizId: quizRecord.id || quizId || "",
            sourceCategoryId: categoryId || ""
        };
        qbankState.pendingExams.unshift(newPendingExam);

        let transferredImageCount = 0;
        const importedQuestions = rawQuestions.map((item, idx) => {
            const q = JSON.parse(JSON.stringify(item));
            const origImgKey = String(q.imageKey || "").trim();
            const rawOrigUrl = (q.imageUrl || (origImgKey && rawImages[origImgKey]) || "").trim();
            const resolvedImgUrl = resolveQbankImageUrl(q, rawImages);
            const isValidImg = Boolean(
                resolvedImgUrl &&
                !isBase64DataUrl(resolvedImgUrl) &&
                !(typeof isPlaceholderImageUrl === "function" && isPlaceholderImageUrl(resolvedImgUrl))
            );
            const hadImageSlot = Boolean(
                q.needsImage === true ||
                (origImgKey !== "" && !/^img_q_qb_/i.test(origImgKey)) ||
                (rawOrigUrl && typeof isPlaceholderImageUrl === "function" && isPlaceholderImageUrl(rawOrigUrl)) ||
                /\[CÂU NÀY CÓ ẢNH/i.test(q.question || "")
            );

            q.id = `qb_${nowTs}_${idx + 1}_${Math.floor(Math.random() * 1000)}`;
            q.origIndex = idx + 1;
            q.sourceExam = examTitle;
            q.sourceQuizId = quizRecord.id || quizId;
            q.sourceCategoryId = categoryId || "";
            q.pendingExamId = newPendingExam.id;
            q.pendingKhoId = targetKhoId;
            q.folderId = null; q.folderName = ""; q.matrixId = ""; q.matrixSeq = 0; q.matrixPathSlug = ""; q.rootClassId = "";
            delete q.assignedAt;
            q.level = (typeof normalizeQbankLevel === "function") ? normalizeQbankLevel(q.level) : (q.level || "nb");

            sanitizeIncomingQuestionPartForKho(q);
            normalizeQuestionAnswerOnTransfer(q);
            if (typeof normalizeQbankQuestionTables === "function") normalizeQbankQuestionTables(q);

            if (isValidImg) {
                const uniqueImgKey = `img_q_${q.id}`;
                q.imageUrl = resolvedImgUrl; q.imageKey = uniqueImgKey;
                q.needsImage = true;
                if (typeof window.isCloudinaryUrl === "function" && window.isCloudinaryUrl(resolvedImgUrl) && !q.imageCloudinaryUrl) {
                    q.imageCloudinaryUrl = resolvedImgUrl;
                } else if (typeof window.isImgbbUrl === "function" && window.isImgbbUrl(resolvedImgUrl) && !q.imageImgbbUrl) {
                    q.imageImgbbUrl = resolvedImgUrl;
                }
                qbankState.imagesMap[uniqueImgKey] = resolvedImgUrl;
                transferredImageCount++;
            } else {
                q.imageUrl = ""; q.imageKey = `img_q_${q.id}`;
                if (hadImageSlot && !q.needsImageDismissed) q.needsImage = true;
            }
            return q;
        });

        qbankState.rawQuestions = [...(qbankState.rawQuestions || []), ...importedQuestions];
        qbankState.currentExamTitle = examTitle;
        qbankState.activeFilter = { folderId: null, folderName: null, part: null, level: null };
        qbankState.activeFolderId = null; qbankState.activeFolderObj = null;
        qbankState.assignMode = true; qbankState.hideAssigned = false; qbankState.onlyShowSelected = false;
        qbankState.searchQuery = "";
        qbankState.currentMidPage = 1;
        qbankState.pendingNav = { mode: "kho", khoId: targetKhoId, examId: null };

        ensureQbankPendingExamsIntegrity();
        recomputeAllMatrixIds();
        await saveQbankDraftState(false);

        closeClassTransferKhoPopover();
        await openQbankCreatorModal({ skipDraftReload: true });

        const listEl = document.getElementById("qbank-questions-list");
        if (listEl) listEl.scrollTop = 0;
        showQbankToast(`✅ Đã chuyển "${examTitle}" (${importedQuestions.length} câu${transferredImageCount > 0 ? `, ${transferredImageCount} ảnh` : ""}) vào ${khoMeta.name}!`, "success");
    } catch (err) {
        if (gridEl) gridEl.querySelectorAll("button").forEach(b => { b.disabled = false; b.classList.remove("is-loading"); });
        if (statusEl) {
            statusEl.style.display = "block";
            statusEl.style.color = "#dc2626";
            statusEl.textContent = "❌ Lỗi: " + (err.message || err);
        }
        alert("❌ Lỗi chuyển đề sang Ngân hàng đề: " + (err.message || err));
    }
}

// ============================================================================
// 2. MENU XÒE 4 KHO Ở NÚT "📥 Upload file JSON đề" & ĐIỀU HƯỚNG 3 CẤP
// ============================================================================
function ensureQbankUploadDropdownInDOM() {
    const toolsRow = document.querySelector("#qbank-col-mid .qbank-tools-row");
    if (!toolsRow) return null;

    let btn = document.getElementById("btn-qbank-upload-json") ||
        Array.from(toolsRow.querySelectorAll("button")).find(b =>
            (b.getAttribute("onclick") || "").includes("triggerQbankUpload") ||
            (b.textContent || "").includes("Upload file JSON")
        );
    if (!btn) return null;
    btn.id = "btn-qbank-upload-json";
    if (!btn.dataset.caretAdded) {
        btn.dataset.caretAdded = "true";
        btn.innerHTML = `📥 Upload file JSON đề ▾`;
        btn.title = "Mở 4 Kho chờ xếp (Lớp 10, 11, 12, HSG 11) để chọn nơi upload và quản lý đề chờ xếp";
    }

    let wrapper = btn.closest(".qbank-upload-dropdown-wrapper");
    if (!wrapper && btn.parentNode) {
        wrapper = document.createElement("div");
        wrapper.className = "qbank-upload-dropdown-wrapper";
        wrapper.id = "qbank-upload-dropdown-wrapper";
        btn.parentNode.insertBefore(wrapper, btn);
        wrapper.appendChild(btn);
    }

    let menu = document.getElementById("qbank-upload-menu");
    if (!menu && wrapper) {
        menu = document.createElement("div");
        menu.id = "qbank-upload-menu";
        menu.className = "qbank-upload-menu";
        menu.onclick = function(e) { e.stopPropagation(); };

        const itemsHtml = QBANK_PENDING_KHOS.map(kho => `
            <div class="qbank-upload-menu-item" onclick="openPendingKhoFolder('${safeQbankJsArg(kho.id)}', event)">
                <div class="qbank-upload-item-left">
                    <span class="qbank-upload-item-icon">${kho.icon}</span>
                    <div class="qbank-upload-item-text">
                        <b>${escapeQbankHtml(kho.name)}</b>
                        <small>Mở thư mục &amp; tải file đề vào ${escapeQbankHtml(kho.shortName)}</small>
                    </div>
                </div>
                <span class="qbank-upload-kho-badge" id="qbank-upload-badge-${escapeQbankAttr(kho.id)}">0 đề</span>
            </div>
        `).join("");

        menu.innerHTML = `
            <div class="qbank-upload-menu-header">
                <span>📥 CHỌN KHO CHỜ XẾP</span>
                <button type="button" class="qbank-upload-root-btn" onclick="openPendingRootFolder(event)" title="Mở thư mục gốc chứa cả 4 kho">📂 Thư mục gốc</button>
            </div>
            ${itemsHtml}
        `;
        wrapper.appendChild(menu);
    }

    return menu;
}

function updateQbankUploadMenuCounts() {
    ensureQbankUploadDropdownInDOM();
    const statsMap = getAllKhoPendingStatsMap();
    QBANK_PENDING_KHOS.forEach(kho => {
        const badge = document.getElementById(`qbank-upload-badge-${kho.id}`);
        if (!badge) return;
        const st = statsMap[kho.id] || { examCount: 0, unassigned: 0 };
        badge.textContent = st.unassigned > 0 ? `${st.examCount} đề • ${st.unassigned} câu` : `${st.examCount} đề`;
        badge.classList.toggle("has-items", st.examCount > 0);
    });
}

function closeQbankUploadMenu() {
    const menu = document.getElementById("qbank-upload-menu");
    const btn = document.getElementById("btn-qbank-upload-json");
    if (menu) menu.classList.remove("show");
    if (btn) btn.classList.remove("is-open");
}

function toggleQbankUploadMenu(e) {
    const ev = e || window.event;
    if (ev) {
        if (ev.preventDefault) ev.preventDefault();
        if (ev.stopPropagation) ev.stopPropagation();
    }
    const menu = ensureQbankUploadDropdownInDOM();
    const btn = document.getElementById("btn-qbank-upload-json");
    if (!menu || !btn) return;

    if (menu.classList.contains("show")) {
        closeQbankUploadMenu();
        return;
    }

    closeQbankDeleteMultiMenu();
    closeQbankTreeVisMenu();
    closeQbankMidRowsVisMenu();
    if (typeof closeQbankExportPopover === "function") closeQbankExportPopover();
    updateQbankUploadMenuCounts();

    menu.classList.add("show");
    btn.classList.add("is-open");

    const rect = btn.getBoundingClientRect();
    const menuWidth = Math.min(315, window.innerWidth * 0.92);
    let left = Math.max(10, Math.min(rect.left, window.innerWidth - menuWidth - 10));
    const approxHeight = menu.offsetHeight || 255;
    let top = rect.bottom + 6;
    if (top + approxHeight > window.innerHeight - 10 && rect.top > approxHeight + 10) {
        top = rect.top - approxHeight - 6;
    }
    menu.style.left = `${Math.round(left)}px`;
    menu.style.top = `${Math.round(top)}px`;
}

function triggerQbankUpload(e) {
    toggleQbankUploadMenu(e);
}

function openPendingRootFolder(event) {
    if (event) { event.preventDefault(); event.stopPropagation(); }
    closeQbankUploadMenu();
    if (qbankMidEditState.isActive && typeof closeQbankMidEditMode === "function") closeQbankMidEditMode(false);
    qbankState.activeFilter = { folderId: null, folderName: null, part: null, level: null };
    qbankState.activeFolderId = null;
    qbankState.activeFolderObj = null;
    qbankState.onlyShowSelected = false;
    qbankState.currentMidPage = 1;
    qbankState.pendingNav = { mode: "root", khoId: null, examId: null };
    syncAssignModeButtonsUI();
    renderQbankTree();
    (window.renderQbankQuestions || renderQbankQuestions)({ folderNavOnly: true });
    updateQbankMatrixStats();
}

function openPendingKhoFolder(khoId, event) {
    if (event) { event.preventDefault(); event.stopPropagation(); }
    closeQbankUploadMenu();
    if (qbankMidEditState.isActive && typeof closeQbankMidEditMode === "function") closeQbankMidEditMode(false);
    qbankState.activeFilter = { folderId: null, folderName: null, part: null, level: null };
    qbankState.activeFolderId = null;
    qbankState.activeFolderObj = null;
    qbankState.onlyShowSelected = false;
    qbankState.currentMidPage = 1;
    qbankState.pendingNav = { mode: "kho", khoId: khoId, examId: null };
    syncAssignModeButtonsUI();
    renderQbankTree();
    (window.renderQbankQuestions || renderQbankQuestions)({ folderNavOnly: true });
    updateQbankMatrixStats();
}

function openPendingExamDetail(examId, event) {
    if (event) { event.preventDefault(); event.stopPropagation(); }
    const ex = (qbankState.pendingExams || []).find(e => e.id === examId);
    if (!ex) return;
    if (qbankMidEditState.isActive && typeof closeQbankMidEditMode === "function") closeQbankMidEditMode(false);
    qbankState.activeFilter = { folderId: null, folderName: null, part: null, level: null };
    qbankState.activeFolderId = null;
    qbankState.activeFolderObj = null;
    qbankState.onlyShowSelected = false;
    qbankState.currentExamTitle = ex.title;
    qbankState.currentMidPage = 1;
    qbankState.pendingNav = { mode: "exam", khoId: ex.khoId, examId: ex.id };
    syncAssignModeButtonsUI();
    renderQbankTree();
    (window.renderQbankQuestions || renderQbankQuestions)({ folderNavOnly: true });
    updateQbankMatrixStats();
    const listEl = document.getElementById("qbank-questions-list");
    if (listEl) listEl.scrollTop = 0;
}

function navigatePendingBack(event) {
    if (event) { event.preventDefault(); event.stopPropagation(); }
    if (qbankMidEditState.isActive && typeof closeQbankMidEditMode === "function") closeQbankMidEditMode(false);
    const nav = qbankState.pendingNav || { mode: "none", khoId: null, examId: null };
    const hasPartOrLevelFilter = Boolean(qbankState.activeFilter.part || qbankState.activeFilter.level);
    qbankState.onlyShowSelected = false;
    qbankState.currentMidPage = 1;
    if ((nav.mode === "root" || nav.mode === "kho") && hasPartOrLevelFilter) {
        qbankState.activeFilter.part = null;
        qbankState.activeFilter.level = null;
    } else if (nav.mode === "exam") {
        qbankState.pendingNav = { mode: "kho", khoId: nav.khoId, examId: null };
    } else if (nav.mode === "kho") {
        qbankState.pendingNav = { mode: "root", khoId: null, examId: null };
    } else {
        qbankState.pendingNav = { mode: "none", khoId: null, examId: null };
    }
    syncAssignModeButtonsUI();
    renderQbankTree();
    (window.renderQbankQuestions || renderQbankQuestions)({ folderNavOnly: true });
    updateQbankMatrixStats();
}

function exitPendingBrowserToAll(event) {
    if (event) { event.preventDefault(); event.stopPropagation(); }
    if (qbankMidEditState.isActive && typeof closeQbankMidEditMode === "function") closeQbankMidEditMode(false);
    qbankState.onlyShowSelected = false;
    qbankState.currentMidPage = 1;
    qbankState.pendingNav = { mode: "none", khoId: null, examId: null };
    syncAssignModeButtonsUI();
    renderQbankTree();
    (window.renderQbankQuestions || renderQbankQuestions)({ folderNavOnly: true });
    updateQbankMatrixStats();
}

function triggerDirectKhoFileUpload(khoId, event) {
    if (event) { event.preventDefault(); event.stopPropagation(); }
    let input = document.getElementById("qbank-kho-file-upload-input");
    if (!input) {
        input = document.createElement("input");
        input.type = "file";
        input.id = "qbank-kho-file-upload-input";
        input.accept = ".json,.js,.txt";
        input.multiple = true;
        input.style.display = "none";
        document.body.appendChild(input);
    }
    input.onchange = function() {
        if (this.files && this.files.length > 0) {
            importFilesIntoPendingKho(this.files, input.dataset.targetKhoId || khoId);
        }
        this.value = "";
    };
    input.dataset.targetKhoId = khoId;
    input.value = "";
    input.click();
}

function handleKhoDropZoneDragOver(e) {
    e.preventDefault();
    e.stopPropagation();
    if (e.currentTarget) e.currentTarget.classList.add("dragover");
}

function handleKhoDropZoneDragLeave(e) {
    if (e.currentTarget && e.relatedTarget && e.currentTarget.contains(e.relatedTarget)) return;
    if (e.currentTarget) e.currentTarget.classList.remove("dragover");
}

function handleKhoDropZoneDrop(e, khoId) {
    e.preventDefault();
    e.stopPropagation();
    if (e.currentTarget) e.currentTarget.classList.remove("dragover");
    if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length > 0) {
        importFilesIntoPendingKho(e.dataTransfer.files, khoId);
    }
}

async function importFilesIntoPendingKho(fileList, khoId) {
    const files = Array.from(fileList || []).filter(Boolean);
    if (files.length === 0) return;

    const khoMeta = getPendingKhoMeta(khoId);
    const readOneFile = (file) => new Promise((resolve) => {
        const reader = new FileReader();
        reader.onload = (e) => resolve({ file, text: e.target.result, error: null });
        reader.onerror = () => resolve({ file, text: null, error: "Không thể đọc file" });
        reader.readAsText(file);
    });

    const results = await Promise.all(files.map(readOneFile));
    const parsedBatch = [];
    const failedFiles = [];

    results.forEach(({ file, text, error }) => {
        if (error || !text) { failedFiles.push(file.name); return; }
        try {
            const parsed = parseUniversalExamText(text);
            if (!parsed) throw new Error("Cấu trúc không hợp lệ");
            let rawQ = [], parsedImages = {}, parsedImagesBackup = {}, examTitle = file.name.replace(/\.[^/.]+$/, "");
            if (Array.isArray(parsed)) rawQ = parsed;
            else if (parsed.questions && Array.isArray(parsed.questions)) {
                rawQ = parsed.questions;
                if (parsed.title && String(parsed.title).trim()) examTitle = String(parsed.title).trim();
                if (parsed.images && typeof parsed.images === "object") parsedImages = parsed.images;
                if (parsed.imagesBackup && typeof parsed.imagesBackup === "object") parsedImagesBackup = parsed.imagesBackup;
            }
            if (rawQ.length === 0) throw new Error("Không có câu hỏi");
            parsedBatch.push({ examTitle, rawQ, parsedImages, parsedImagesBackup });
        } catch (err) {
            failedFiles.push(`${file.name} (${err.message})`);
        }
    });

    if (parsedBatch.length === 0) {
        const msg = failedFiles.length > 0 ? failedFiles.join("\n") : "Không đọc được file hợp lệ!";
        showQbankToast("❌ Lỗi nạp file!", "error");
        alert("❌ Không thể nạp file đề:\n" + msg);
        return;
    }

    pushQbankUndoState(`Upload ${parsedBatch.length} đề vào ${khoMeta.name}`);
    if (!qbankState.imagesMap || typeof qbankState.imagesMap !== "object") qbankState.imagesMap = {};
    if (!Array.isArray(qbankState.pendingExams)) qbankState.pendingExams = [];

    let totalImportedQ = 0;
    const baseNow = Date.now();
    parsedBatch.forEach((itemBatch, bIdx) => {
        const ts = baseNow + bIdx * 10;
        const pExam = {
            id: `pexam_${ts}_${Math.floor(Math.random() * 10000)}`,
            title: itemBatch.examTitle,
            khoId: khoId,
            createdAt: ts,
            sourceQuizId: "",
            sourceCategoryId: ""
        };
        qbankState.pendingExams.unshift(pExam);

        const importedQ = itemBatch.rawQ.map((item, idx) => {
            const q = JSON.parse(JSON.stringify(item));
            const origImgKey = String(q.imageKey || "").trim();
            const rawOrigUrl = (q.imageUrl || (origImgKey && itemBatch.parsedImages && itemBatch.parsedImages[origImgKey]) || "").trim();
            const origBk = (origImgKey && itemBatch.parsedImagesBackup && itemBatch.parsedImagesBackup[origImgKey]) ? itemBatch.parsedImagesBackup[origImgKey] : null;
            const resolvedImgUrl = resolveQbankImageUrl(q, itemBatch.parsedImages);
            const isValidImg = Boolean(
                resolvedImgUrl &&
                !isBase64DataUrl(resolvedImgUrl) &&
                !(typeof isPlaceholderImageUrl === "function" && isPlaceholderImageUrl(resolvedImgUrl))
            );
            const hadImageSlot = Boolean(
                q.needsImage === true ||
                (origImgKey !== "" && !/^img_q_qb_/i.test(origImgKey)) ||
                (rawOrigUrl && typeof isPlaceholderImageUrl === "function" && isPlaceholderImageUrl(rawOrigUrl)) ||
                /\[CÂU NÀY CÓ ẢNH/i.test(q.question || "")
            );

            q.id = `qb_${ts}_${idx + 1}_${Math.floor(Math.random() * 1000)}`;
            q.origIndex = idx + 1;
            q.sourceExam = itemBatch.examTitle;
            q.pendingExamId = pExam.id;
            q.pendingKhoId = khoId;
            q.folderId = null; q.folderName = ""; q.matrixId = ""; q.matrixSeq = 0; q.matrixPathSlug = ""; q.rootClassId = "";
            delete q.assignedAt;
            q.level = (typeof normalizeQbankLevel === "function") ? normalizeQbankLevel(q.level) : (q.level || "nb");

            sanitizeIncomingQuestionPartForKho(q);
            normalizeQuestionAnswerOnTransfer(q);
            if (typeof normalizeQbankQuestionTables === "function") normalizeQbankQuestionTables(q);
            if (origBk && origBk.cloudinaryUrl && !q.imageCloudinaryUrl) q.imageCloudinaryUrl = origBk.cloudinaryUrl;
            if (origBk && origBk.imgbbUrl && !q.imageImgbbUrl && !(typeof isPlaceholderImageUrl === "function" && isPlaceholderImageUrl(origBk.imgbbUrl))) {
                q.imageImgbbUrl = origBk.imgbbUrl;
            }
            if (isValidImg) {
                const uniqueImgKey = `img_q_${q.id}`;
                q.imageUrl = resolvedImgUrl; q.imageKey = uniqueImgKey;
                q.needsImage = true;
                if (typeof window.isCloudinaryUrl === "function" && window.isCloudinaryUrl(resolvedImgUrl) && !q.imageCloudinaryUrl) {
                    q.imageCloudinaryUrl = resolvedImgUrl;
                } else if (typeof window.isImgbbUrl === "function" && window.isImgbbUrl(resolvedImgUrl) && !q.imageImgbbUrl) {
                    q.imageImgbbUrl = resolvedImgUrl;
                }
                qbankState.imagesMap[uniqueImgKey] = resolvedImgUrl;
            } else {
                q.imageUrl = ""; q.imageKey = `img_q_${q.id}`;
                if (hadImageSlot && !q.needsImageDismissed) q.needsImage = true;
            }
            return q;
        });

        qbankState.rawQuestions.push(...importedQ);
        totalImportedQ += importedQ.length;
        qbankState.currentExamTitle = itemBatch.examTitle;
    });

    qbankState.activeFilter = { folderId: null, folderName: null, part: null, level: null };
    qbankState.activeFolderId = null; qbankState.activeFolderObj = null;
    qbankState.assignMode = true; qbankState.hideAssigned = false; qbankState.onlyShowSelected = false;
    qbankState.searchQuery = "";
    qbankState.currentMidPage = 1;
    qbankState.pendingNav = { mode: "kho", khoId: khoId, examId: null };

    ensureQbankPendingExamsIntegrity();
    recomputeAllMatrixIds();
    syncAssignModeButtonsUI();
    updateQbankDeleteSelectedButtonUI();
    updateQbankUploadMenuCounts();
    saveQbankDraftState(false);

    renderQbankHeaderAndMidExamTitle();
    renderQbankTree();
    (window.renderQbankQuestions || renderQbankQuestions)({ skipRecompute: true });
    updateQbankMatrixStats();
    if (typeof updateQbankBuilderStats === "function") updateQbankBuilderStats();
    if (typeof refreshQbankExportPopoverIfOpen === "function") refreshQbankExportPopoverIfOpen();

    if (failedFiles.length > 0) {
        alert(`⚠️ Một số file bị lỗi không nạp được:\n- ${failedFiles.join("\n- ")}`);
    }
    showQbankToast(`✅ Đã nạp ${parsedBatch.length} đề (${totalImportedQ} câu) vào ${khoMeta.name}!`, "success");

    setTimeout(() => {
        if (!_autoBackupRunning && getQbankQuestionsNeedingDriveBackup(false).length > 0) {
            runAutoBackupAllQbankImagesToDrive({ autoTriggered: true });
        }
    }, 1200);
}

function movePendingExamOrder(examId, direction, event) {
    if (event) { event.preventDefault(); event.stopPropagation(); }
    const allExams = qbankState.pendingExams || [];
    const curIdx = allExams.findIndex(e => e.id === examId);
    if (curIdx === -1) return;
    const targetKhoId = allExams[curIdx].khoId;

    let swapIdx = -1;
    if (direction < 0) {
        for (let i = curIdx - 1; i >= 0; i--) {
            if (allExams[i].khoId === targetKhoId) { swapIdx = i; break; }
        }
    } else {
        for (let i = curIdx + 1; i < allExams.length; i++) {
            if (allExams[i].khoId === targetKhoId) { swapIdx = i; break; }
        }
    }
    if (swapIdx === -1) return;

    pushQbankUndoState(`Đổi vị trí đề "${allExams[curIdx].title}"`);
    const tmp = allExams[curIdx];
    allExams[curIdx] = allExams[swapIdx];
    allExams[swapIdx] = tmp;

    if (typeof invalidateQbankIndexes === "function") invalidateQbankIndexes();
    saveQbankDraftState(false);
    (window.renderQbankQuestions || renderQbankQuestions)({ folderNavOnly: true });
    showQbankToast(direction < 0 ? "▲ Đã đưa đề lên trên!" : "▼ Đã đưa đề xuống dưới!", "info");
}

function renamePendingExam(examId, event) {
    if (event) { event.preventDefault(); event.stopPropagation(); }
    const ex = (qbankState.pendingExams || []).find(e => e.id === examId);
    if (!ex) return;
    const newName = prompt("✏️ Nhập tên mới cho đề chờ xếp:", ex.title);
    if (!newName || !newName.trim() || newName.trim() === ex.title) return;

    pushQbankUndoState(`Đổi tên đề "${ex.title}"`);
    const trimmed = newName.trim();
    const oldName = ex.title;
    ex.title = trimmed;
    (qbankState.rawQuestions || []).forEach(q => {
        if (q && String(q.pendingExamId) === String(examId)) q.sourceExam = trimmed;
    });
    if (qbankState.currentExamTitle === oldName) qbankState.currentExamTitle = trimmed;

    if (typeof invalidateQbankIndexes === "function") invalidateQbankIndexes();
    saveQbankDraftState(false);
    renderQbankHeaderAndMidExamTitle();
    (window.renderQbankQuestions || renderQbankQuestions)({ folderNavOnly: true });
    showQbankToast(`✏️ Đã đổi tên thành "${trimmed}"!`, "success");
}

function deletePendingExam(examId, event) {
    if (event) { event.preventDefault(); event.stopPropagation(); }
    const ex = (qbankState.pendingExams || []).find(e => e.id === examId);
    if (!ex) return;

    const allInExam = (qbankState.rawQuestions || []).filter(q => q && String(q.pendingExamId) === String(examId));
    const unassignedInExam = allInExam.filter(q => !q.folderId);
    const assignedInExam = allInExam.filter(q => Boolean(q.folderId));

    const msg = assignedInExam.length > 0
        ? `⚠️ XÁC NHẬN XÓA ĐỀ CHỜ XẾP:\n\nĐề: "${ex.title}"\n• Sẽ XÓA ${unassignedInExam.length} câu chưa xếp của đề này.\n• Sẽ GIỮ NGUYÊN 100% ${assignedInExam.length} câu đã xếp vào cây thư mục bên trái!\n\n(Có thể bấm ↩️ Lùi nếu lỡ tay).`
        : `⚠️ XÁC NHẬN XÓA ĐỀ CHỜ XẾP:\n\nBạn có chắc chắn muốn xóa đề "${ex.title}" (${unassignedInExam.length} câu chưa xếp)?\n\n(Có thể bấm ↩️ Lùi nếu lỡ tay).`;

    if (!confirm(msg)) return;

    pushQbankUndoState(`Xóa đề chờ xếp "${ex.title}"`);

    const removeSet = new Set(unassignedInExam.map(q => String(q.id)));
    const deletedQuestions = (qbankState.rawQuestions || []).filter(q => q && removeSet.has(String(q.id)));
    qbankState.rawQuestions = (qbankState.rawQuestions || []).filter(q => {
        if (!q) return false;
        if (removeSet.has(String(q.id))) return false;
        if (String(q.pendingExamId) === String(examId)) {
            q.pendingExamId = "";
            q.pendingKhoId = "";
        }
        return true;
    });
    removeSet.forEach(id => qbankState.selectedQuestionIds.delete(id));
    cleanupOrphanedImagesInQbank(deletedQuestions);

    qbankState.pendingExams = (qbankState.pendingExams || []).filter(e => e.id !== examId);
    if (qbankState.pendingNav && qbankState.pendingNav.examId === examId) {
        qbankState.pendingNav = { mode: "kho", khoId: ex.khoId, examId: null };
    }

    recomputeAllMatrixIds();
    saveQbankDraftState(false);
    updateQbankDeleteSelectedButtonUI();
    updateQbankUploadMenuCounts();
    renderQbankHeaderAndMidExamTitle();
    renderQbankTree();
    (window.renderQbankQuestions || renderQbankQuestions)({ skipRecompute: true });
    updateQbankMatrixStats();
    if (typeof updateQbankBuilderStats === "function") updateQbankBuilderStats();
    if (typeof refreshQbankExportPopoverIfOpen === "function") refreshQbankExportPopoverIfOpen();
    if (typeof refreshQbankExamPreviewModalIfOpen === "function") refreshQbankExamPreviewModalIfOpen();
    showQbankToast(`🗑️ Đã xóa đề "${ex.title}" (bảo toàn ${assignedInExam.length} câu đã xếp)!`, "warning");
}

function openMovePendingExamKhoModal(examId, event) {
    if (event) { event.preventDefault(); event.stopPropagation(); }
    const ex = (qbankState.pendingExams || []).find(e => e.id === examId);
    if (!ex) return;

    const oldModal = document.getElementById("move-pending-exam-kho-modal");
    if (oldModal) oldModal.remove();

    const safeExamId = safeQbankJsArg(examId);
    const optionsHtml = QBANK_PENDING_KHOS.map(k => `
        <option value="${escapeQbankAttr(k.id)}" ${k.id === ex.khoId ? "selected" : ""}>${k.icon} ${escapeQbankHtml(k.name)}</option>
    `).join("");

    const div = document.createElement("div");
    div.className = "qbank-modal-overlay";
    div.id = "move-pending-exam-kho-modal";
    div.style.display = "flex";
    div.onclick = function(e) { if (e.target === div) div.remove(); };
    div.innerHTML = `
        <div class="qbank-modal-container" style="width:440px; max-width:92vw; height:auto; padding:20px; background:#fff;" onclick="event.stopPropagation()">
            <h3 style="margin:0 0 10px 0; color:#0284c7; font-weight:900; font-size:15.5px; border-bottom:1.5px solid #e2e8f0; padding-bottom:8px;">🔄 CHUYỂN LỚP KHO CHỜ XẾP</h3>
            <div style="font-size:12px; font-weight:700; color:#334155; background:#f8fafc; padding:8px 10px; border-radius:8px; border:1px solid #e2e8f0; margin-bottom:12px;">
                📄 Đề: <b style="color:#0f172a;">${escapeQbankHtml(ex.title)}</b>
            </div>
            <label style="font-size:12px; font-weight:800; color:#475569; display:block; margin-bottom:5px;">Chọn kho chờ xếp đích:</label>
            <select id="move-pending-exam-target-kho" style="width:100%; padding:9px 10px; border-radius:8px; border:1.5px solid #cbd5e1; font-weight:800; font-size:13px;">
                ${optionsHtml}
            </select>
            <div style="display:flex; gap:8px; margin-top:16px;">
                <button type="button" onclick="document.getElementById('move-pending-exam-kho-modal').remove()" style="flex:1; padding:9px; border-radius:8px; border:1.5px solid #cbd5e1; background:#f8fafc; cursor:pointer; font-weight:800;">✕ Hủy</button>
                <button type="button" onclick="executeMovePendingExamToKho('${safeExamId}')" style="flex:1.5; padding:9px; border-radius:8px; border:none; background:linear-gradient(135deg, #0284c7, #0369a1); color:#fff; cursor:pointer; font-weight:900;">🚀 Xác nhận chuyển</button>
            </div>
        </div>
    `;
    document.body.appendChild(div);
}

function executeMovePendingExamToKho(examId) {
    const sel = document.getElementById("move-pending-exam-target-kho");
    if (!sel) return;
    const newKhoId = sel.value;
    const exIdx = (qbankState.pendingExams || []).findIndex(e => e.id === examId);
    if (exIdx === -1) return;
    const ex = qbankState.pendingExams[exIdx];
    const modal = document.getElementById("move-pending-exam-kho-modal");

    if (ex.khoId === newKhoId) {
        if (modal) modal.remove();
        showQbankToast("ℹ️ Đề đã nằm sẵn trong kho này!", "info");
        return;
    }

    const newKhoMeta = getPendingKhoMeta(newKhoId);
    pushQbankUndoState(`Chuyển đề "${ex.title}" sang ${newKhoMeta.name}`);

    ex.khoId = newKhoId;
    qbankState.pendingExams.splice(exIdx, 1);
    qbankState.pendingExams.unshift(ex);

    (qbankState.rawQuestions || []).forEach(q => {
        if (q && String(q.pendingExamId) === String(examId)) q.pendingKhoId = newKhoId;
    });

    if (modal) modal.remove();
    if (typeof invalidateQbankIndexes === "function") invalidateQbankIndexes();
    saveQbankDraftState(false);
    updateQbankUploadMenuCounts();
    renderQbankHeaderAndMidExamTitle();
    (window.renderQbankQuestions || renderQbankQuestions)({ folderNavOnly: true });
    updateQbankMatrixStats();
    showQbankToast(`✅ Đã chuyển "${ex.title}" sang ${newKhoMeta.name}!`, "success");
}

function selectAllQuestionsInActivePendingExam(selectAll) {
    const nav = qbankState.pendingNav || {};
    if (nav.mode !== "exam" || !nav.examId) return;
    const list = getFilteredAndSortedQuestions();
    list.forEach(q => {
        if (selectAll) qbankState.selectedQuestionIds.add(String(q.id));
        else qbankState.selectedQuestionIds.delete(String(q.id));
    });
    updateQbankDeleteSelectedButtonUI();
    (window.renderQbankQuestions || renderQbankQuestions)({ folderNavOnly: true });
    if (typeof updateQbankBuilderStats === "function") updateQbankBuilderStats();
    showQbankToast(selectAll ? `☑️ Đã chọn ${list.length} câu trong đề!` : "⬜ Đã bỏ chọn các câu trong đề!", "info");
}

// ============================================================================
// 3. CỘT 1: CÂY THƯ MỤC & MA TRẬN 16 Ô (CHỈ MỤC MAP O(1))
// ============================================================================
function toggleLeafMatrixDisplay(folderId, event) {
    if (event) { event.stopPropagation(); event.preventDefault(); }
    if (qbankState.expandedLeafMatrixIds.has(folderId)) qbankState.expandedLeafMatrixIds.delete(folderId);
    else qbankState.expandedLeafMatrixIds.add(folderId);
    renderQbankTree();
}

function handleLeafTreeDragOver(e, folderId, isLeaf) {
    if (!qbankState.draggedQId) return;
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = "move";
    if (!isLeaf || qbankState.expandedLeafMatrixIds.has(folderId)) return;

    if (_qbankLeafHoverFolderId !== folderId) {
        cancelLeafAutoExpandTimer();
        _qbankLeafHoverFolderId = folderId;
        _qbankLeafHoverTimer = setTimeout(() => {
            if (qbankState.draggedQId && _qbankLeafHoverFolderId === folderId && !qbankState.expandedLeafMatrixIds.has(folderId)) {
                qbankState.expandedLeafMatrixIds.add(folderId);
                renderQbankTree();
            }
            cancelLeafAutoExpandTimer();
        }, 280);
    }
}

function handleLeafTreeDragLeave(e, folderId) {
    if (e.currentTarget && e.relatedTarget && e.currentTarget.contains(e.relatedTarget)) return;
    if (_qbankLeafHoverFolderId === folderId) cancelLeafAutoExpandTimer();
}

function renderQbankTree() {
    const rootEl = document.getElementById("qbank-tree-root");
    if (!rootEl) return;

    const visPrefs = getQbankTreeVisPrefs();
    const hasAnyHidden = Boolean(visPrefs.hideEditTools || visPrefs.hideMatrixBtn);
    const expandedSet = qbankState.expandedLeafMatrixIds;

    const idxCache = (typeof getQbankIndexCache === "function") ? getQbankIndexCache() : null;
    const directFolderCountsMap = idxCache ? idxCache.folderCounts : null;
    const leafMatrixCounts = {};

    if (idxCache && idxCache.byFolderId) {
        if (expandedSet && expandedSet.size > 0) {
            expandedSet.forEach((fid) => {
                const fList = idxCache.byFolderId.get(String(fid));
                if (!fList || fList.length === 0) return;
                const mat = { 1: { nb: 0, th: 0, vdt: 0, vdc: 0 }, 2: { nb: 0, th: 0, vdt: 0, vdc: 0 }, 3: { nb: 0, th: 0, vdt: 0, vdc: 0 }, 4: { nb: 0, th: 0, vdt: 0, vdc: 0 } };
                for (let i = 0; i < fList.length; i++) {
                    const q = fList[i];
                    const p = getQbankQuestionPart(q);
                    const lvl = (typeof normalizeQbankLevel === "function") ? normalizeQbankLevel(q.level) : (q.level || "nb");
                    if (mat[p] && mat[p][lvl] !== undefined) mat[p][lvl]++;
                }
                leafMatrixCounts[fid] = mat;
            });
        }
    } else {
        const rawQ = qbankState.rawQuestions || [];
        for (let i = 0; i < rawQ.length; i++) {
            const q = rawQ[i];
            if (!q || !q.folderId) continue;
            const fid = q.folderId;
            if (expandedSet && expandedSet.has(fid)) {
                if (!leafMatrixCounts[fid]) {
                    leafMatrixCounts[fid] = { 1: { nb: 0, th: 0, vdt: 0, vdc: 0 }, 2: { nb: 0, th: 0, vdt: 0, vdc: 0 }, 3: { nb: 0, th: 0, vdt: 0, vdc: 0 }, 4: { nb: 0, th: 0, vdt: 0, vdc: 0 } };
                }
                const p = getQbankQuestionPart(q);
                const lvl = (typeof normalizeQbankLevel === "function") ? normalizeQbankLevel(q.level) : (q.level || "nb");
                if (leafMatrixCounts[fid][p] && leafMatrixCounts[fid][p][lvl] !== undefined) {
                    leafMatrixCounts[fid][p][lvl]++;
                }
            }
        }
    }

    function getSubtreeQuestionCount(node) {
        let sum = directFolderCountsMap ? (directFolderCountsMap.get(String(node.id)) || 0) : 0;
        if (node.children && node.children.length > 0) {
            for (let i = 0; i < node.children.length; i++) {
                sum += getSubtreeQuestionCount(node.children[i]);
            }
        }
        return sum;
    }

    let html = `
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:5px; padding-bottom:4px; border-bottom:1.5px solid #e2e8f0; gap:4px;">
            <b style="font-size:11.5px; color:#334155; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">🌳 THƯ MỤC KIẾN THỨC:</b>
            <div style="display:flex; align-items:center; gap:3px; flex-shrink:0;">
                <button type="button" id="btn-qbank-tree-vis-toggle" class="btn-qbank-tree-vis-mini ${hasAnyHidden ? "has-hidden-active" : ""}" onclick="toggleQbankTreeVisMenu(event)" title="${hasAnyHidden ? "Đang ẩn bớt nút ở cuối thư mục — Nhấp để bật/tắt" : "Tùy chọn ẩn các nút cuối mỗi thư mục"}">${hasAnyHidden ? "🙈" : "⚙️"}</button>
                <button class="btn-qbank btn-qbank-primary" style="padding:2px 7px; font-size:10.5px;" onclick="promptAddRootFolder()">+ Thư mục gốc</button>
            </div>
        </div>
    `;

    function buildNodeHtml(node, depth = 0) {
        const isActive = (qbankState.activeFolderId === node.id && !qbankState.activeFilter.part);
        const nodeColor = node.color || "#0284c7";
        const isLeaf = (!node.children || node.children.length === 0);
        const subtreeCount = getSubtreeQuestionCount(node);
        const subHtml = !isLeaf ? `<div class="tree-children">${node.children.map(c => buildNodeHtml(c, depth + 1)).join("")}</div>` : "";
        const safeNodeId = safeQbankJsArg(node.id);

        const showMatrixBtn = isLeaf && !visPrefs.hideMatrixBtn;
        const showEditBtns = !visPrefs.hideEditTools;
        const rightActionsHtml = (showMatrixBtn || showEditBtns) ? `
            <div style="display:flex; align-items:center; gap:2px; flex-shrink:0;" onclick="event.stopPropagation()">
                ${showMatrixBtn ? `<button class="btn-matrix-toggle ${expandedSet.has(node.id) ? "is-open" : ""}" onclick="toggleLeafMatrixDisplay('${safeNodeId}', event)" title="Mở/Đóng ma trận 16 ô">⊞</button>` : ""}
                ${showEditBtns ? `
                    <div class="tree-color-picker-dot" style="background:${nodeColor};" onclick="promptChangeFolderColor('${safeNodeId}')" title="Đổi màu"></div>
                    <button class="btn-rename-tree" onclick="promptRenameFolder('${safeNodeId}')" title="Đổi tên">✏️</button>
                    ${!isLeaf || depth < 2 ? `<button class="btn-add-tree" onclick="promptAddChildFolder('${safeNodeId}')" title="Thêm mục con">+</button>` : ""}
                    <button class="btn-add-tree" style="color:#ef4444;" onclick="promptDeleteFolder('${safeNodeId}')" title="Xóa">✕</button>
                ` : ""}
            </div>
        ` : "";

        let matrixDropHtml = "";
        const isMatrixOpen = isLeaf && expandedSet.has(node.id);
        if (isLeaf && isMatrixOpen) {
            const counts = leafMatrixCounts[node.id] || { 1: { nb: 0, th: 0, vdt: 0, vdc: 0 }, 2: { nb: 0, th: 0, vdt: 0, vdc: 0 }, 3: { nb: 0, th: 0, vdt: 0, vdc: 0 }, 4: { nb: 0, th: 0, vdt: 0, vdc: 0 } };

            matrixDropHtml = `
                <div class="leaf-matrix-container" onclick="event.stopPropagation()">
                    <div class="leaf-matrix-header-bar">
                        <span>📥 Ma trận 16 ô (${escapeQbankHtml(node.name)}):</span>
                        <button type="button" class="btn-clear-filter" onclick="toggleLeafMatrixDisplay('${safeNodeId}', event)">▲ Thu lại</button>
                    </div>
                    ${[1, 2, 3, 4].map(p => {
                        const isPartFiltered = (qbankState.activeFilter.folderId === node.id && qbankState.activeFilter.part === p && !qbankState.activeFilter.level);
                        return `
                        <div class="leaf-matrix-row">
                            <div class="leaf-matrix-lbl ${isPartFiltered ? "active-filter" : ""}" onclick="setFilterByNodePart('${safeNodeId}', ${p})" title="Xem câu Phần ${p}">P${p}</div>
                            ${["nb", "th", "vdt", "vdc"].map(lvl => {
                                const lblMap = { nb: "NB", th: "TH", vdt: "VD", vdc: "VDC" };
                                const isCellFiltered = (qbankState.activeFilter.folderId === node.id && qbankState.activeFilter.part === p && qbankState.activeFilter.level === lvl);
                                return `<div class="leaf-drop-zone ${isCellFiltered ? "active-filter" : ""}" ondragover="handleDropZoneOver(event)" ondragleave="handleDropZoneLeave(event)" ondrop="handleDropZoneDrop(event, '${safeNodeId}', ${p}, '${lvl}')" onclick="handleMatrixCellClick('${safeNodeId}', ${p}, '${lvl}')" title="Kéo thả hoặc Click lọc P${p}-${lblMap[lvl]}"><span style="pointer-events:none;">${lblMap[lvl]}</span><b style="pointer-events:none;">(${counts[p][lvl]})</b></div>`;
                            }).join("")}
                        </div>`;
                    }).join("")}
                </div>
            `;
        }

        return `
            <div class="tree-item-wrapper" style="margin-left:${depth > 0 ? 3 : 0}px;">
                <div class="tree-item ${isActive ? "active" : ""}" id="tree-node-${escapeQbankAttr(node.id)}" onclick="handleFolderNodeClick('${safeNodeId}')" ondragover="handleLeafTreeDragOver(event, '${safeNodeId}', ${isLeaf})" ondragleave="handleLeafTreeDragLeave(event, '${safeNodeId}')" style="border-left:3.5px solid transparent;">
                    <div style="display:flex; align-items:center; gap:5px; min-width:0; flex:1;">
                        <span style="color:${nodeColor}; font-size:13px;">${isLeaf ? "📄" : "📁"}</span>
                        <span style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap; font-size:12.5px; color:${nodeColor}; font-weight:800;" title="${escapeQbankHtml(node.name)}">${escapeQbankHtml(node.name)}</span>
                        ${subtreeCount > 0 ? `<span class="tree-q-count">${subtreeCount}</span>` : ""}
                    </div>
                    ${rightActionsHtml}
                </div>
                ${matrixDropHtml}
                ${subHtml}
            </div>
        `;
    }

    html += qbankState.currentTree.map(r => buildNodeHtml(r, 0)).join("");
    rootEl.innerHTML = html;
}

function handleFolderNodeClick(folderId) {
    if (qbankMidEditState.isActive && typeof closeQbankMidEditMode === "function") closeQbankMidEditMode(false);
    qbankState.pendingNav = { mode: "none", khoId: null, examId: null };
    qbankState.onlyShowSelected = false;
    qbankState.activeFolderId = folderId;
    qbankState.activeFolderObj = findNodeInTree(qbankState.currentTree, folderId);
    qbankState.activeFilter = { folderId: folderId, folderName: qbankState.activeFolderObj ? qbankState.activeFolderObj.name : "", part: null, level: null };
    qbankState.currentMidPage = 1;
    const node = qbankState.activeFolderObj;
    if (node && (!node.children || node.children.length === 0)) qbankState.expandedLeafMatrixIds.add(folderId);
    const listEl = document.getElementById("qbank-questions-list");
    if (listEl) listEl.scrollTop = 0;
    syncAssignModeButtonsUI();
    renderQbankTree();
    (window.renderQbankQuestions || renderQbankQuestions)({ folderNavOnly: true });
    updateQbankMatrixStats();
}

function setFilterByNodePart(folderId, part) {
    if (qbankMidEditState.isActive && typeof closeQbankMidEditMode === "function") closeQbankMidEditMode(false);
    qbankState.pendingNav = { mode: "none", khoId: null, examId: null };
    qbankState.onlyShowSelected = false;
    const node = findNodeInTree(qbankState.currentTree, folderId);
    qbankState.activeFolderId = folderId; qbankState.activeFolderObj = node;
    qbankState.activeFilter = { folderId: folderId, folderName: node ? node.name : "", part: part, level: null };
    qbankState.currentMidPage = 1;
    const listEl = document.getElementById("qbank-questions-list");
    if (listEl) listEl.scrollTop = 0;
    syncAssignModeButtonsUI();
    renderQbankTree();
    (window.renderQbankQuestions || renderQbankQuestions)({ folderNavOnly: true });
    updateQbankMatrixStats();
}

function handleMatrixCellClick(folderId, part, level) {
    const selectedUnassigned = Array.from(qbankState.selectedQuestionIds).filter(qId => {
        const q = qbankState.rawQuestions.find(x => String(x.id) === String(qId));
        return q && !q.folderId;
    });
    if (selectedUnassigned.length > 0 && selectedUnassigned.length === qbankState.selectedQuestionIds.size) {
        assignSelectedQuestionsToMatrix(folderId, part, level);
    } else {
        if (qbankMidEditState.isActive && typeof closeQbankMidEditMode === "function") closeQbankMidEditMode(false);
        qbankState.pendingNav = { mode: "none", khoId: null, examId: null };
        qbankState.onlyShowSelected = false;
        const node = findNodeInTree(qbankState.currentTree, folderId);
        qbankState.activeFolderId = folderId; qbankState.activeFolderObj = node;
        qbankState.activeFilter = { folderId: folderId, folderName: node ? node.name : "", part: part, level: level };
        qbankState.currentMidPage = 1;
        const listEl = document.getElementById("qbank-questions-list");
        if (listEl) listEl.scrollTop = 0;
        syncAssignModeButtonsUI();
        renderQbankTree();
        (window.renderQbankQuestions || renderQbankQuestions)({ folderNavOnly: true });
        updateQbankMatrixStats();
    }
}

function syncAssignModeButtonsUI() {
    const assignBtn = document.getElementById("btn-toggle-assigned");
    if (assignBtn) {
        const navMode = (qbankState.pendingNav && qbankState.pendingNav.mode) || "none";
        const isAssignActive = qbankState.assignMode && !qbankState.activeFilter.folderId && !qbankState.hideAssigned && !qbankState.onlyShowSelected && navMode === "none";
        assignBtn.classList.toggle("is-active", isAssignActive);
        assignBtn.innerHTML = isAssignActive ? `<span>📦</span> <b>Xếp câu (Đang bật)</b>` : `<span>📦</span> <b>Xếp câu (Trên cùng)</b>`;
    }
    const hideBtn = document.getElementById("btn-qbank-hide-assigned");
    if (hideBtn) {
        hideBtn.classList.toggle("is-active", Boolean(qbankState.hideAssigned && !qbankState.onlyShowSelected));
        hideBtn.innerHTML = (qbankState.hideAssigned && !qbankState.onlyShowSelected) ? `<span>👁️</span> <b>Đang ẩn đã xếp</b>` : `<span>🙈</span> <b>Ẩn đã xếp</b>`;
    }
    syncQbankOnlySelectedButtonUI();
}

function clearQbankFilter() {
    if (qbankMidEditState.isActive && typeof closeQbankMidEditMode === "function") closeQbankMidEditMode(false);
    qbankState.activeFilter = { folderId: null, folderName: null, part: null, level: null };
    qbankState.activeFolderId = null; qbankState.activeFolderObj = null;
    qbankState.pendingNav = { mode: "none", khoId: null, examId: null };
    qbankState.assignMode = false; qbankState.hideAssigned = false; qbankState.onlyShowSelected = false;
    qbankState.searchQuery = "";
    const sInp = document.getElementById("qbank-mid-search-input");
    if (sInp) sInp.value = "";
    const sClr = document.getElementById("btn-qbank-mid-search-clear");
    if (sClr) sClr.style.display = "none";
    qbankState.currentMidPage = 1;
    const listEl = document.getElementById("qbank-questions-list");
    if (listEl) listEl.scrollTop = 0;
    syncAssignModeButtonsUI();
    renderQbankTree();
    (window.renderQbankQuestions || renderQbankQuestions)({ folderNavOnly: true });
    updateQbankMatrixStats();
}

function toggleQbankAssignMode() {
    if (qbankMidEditState.isActive && typeof closeQbankMidEditMode === "function") closeQbankMidEditMode(false);
    qbankState.onlyShowSelected = false;
    const navMode = (qbankState.pendingNav && qbankState.pendingNav.mode) || "none";
    if (navMode === "root" || navMode === "kho") {
        qbankState.pendingNav = { mode: "none", khoId: null, examId: null };
    }
    if (qbankState.activeFilter.folderId || qbankState.hideAssigned || !qbankState.assignMode) {
        qbankState.activeFilter = { folderId: null, folderName: null, part: null, level: null };
        qbankState.activeFolderId = null; qbankState.activeFolderObj = null;
        qbankState.hideAssigned = false; qbankState.assignMode = true;
    } else {
        qbankState.assignMode = false;
    }
    qbankState.currentMidPage = 1;
    syncAssignModeButtonsUI();
    renderQbankTree();
    (window.renderQbankQuestions || renderQbankQuestions)({ folderNavOnly: true });
    updateQbankMatrixStats();
}

function toggleHideAssignedQuestions() {
    if (qbankMidEditState.isActive && typeof closeQbankMidEditMode === "function") closeQbankMidEditMode(false);
    qbankState.onlyShowSelected = false;
    if (qbankState.activeFilter.folderId) {
        qbankState.activeFilter = { folderId: null, folderName: null, part: null, level: null };
        qbankState.activeFolderId = null; qbankState.activeFolderObj = null; qbankState.hideAssigned = true;
    } else {
        qbankState.hideAssigned = !qbankState.hideAssigned;
    }
    qbankState.currentMidPage = 1;
    syncAssignModeButtonsUI();
    renderQbankTree();
    (window.renderQbankQuestions || renderQbankQuestions)({ folderNavOnly: true });
    updateQbankMatrixStats();
}

function promptRenameFolder(folderId) {
    const node = findNodeInTree(qbankState.currentTree, folderId);
    if (!node) return;
    const newName = prompt("✏️ Đổi tên thư mục:", node.name);
    if (newName && newName.trim() && newName.trim() !== node.name) {
        pushQbankUndoState(`Đổi tên thư mục "${node.name}"`);
        node.name = newName.trim();
        if (qbankState.activeFilter.folderId === folderId) qbankState.activeFilter.folderName = node.name;
        recomputeAllMatrixIds(); saveQbankTreeData(); saveQbankDraftState(false);
        renderQbankTree(); (window.renderQbankQuestions || renderQbankQuestions)({ skipRecompute: true }); updateQbankMatrixStats();
        if (typeof refreshQbankExportPopoverIfOpen === "function") refreshQbankExportPopoverIfOpen();
        if (typeof refreshQbankExamPreviewModalIfOpen === "function") refreshQbankExamPreviewModalIfOpen();
        showQbankToast(`✏️ Đã đổi tên thành "${node.name}" & cập nhật ID!`, "success");
    }
}

function promptAddRootFolder() {
    const name = prompt("📁 Nhập tên thư mục gốc mới (VD: Lớp 10):");
    if (name && name.trim()) {
        pushQbankUndoState(`Thêm thư mục gốc "${name.trim()}"`);
        qbankState.currentTree.push({ id: "node_" + Date.now(), name: name.trim(), color: QBANK_COLOR_PALETTE[Math.floor(Math.random() * QBANK_COLOR_PALETTE.length)], children: [] });
        saveQbankTreeData(); saveQbankDraftState(false); renderQbankTree();
        if (typeof refreshQbankExportPopoverIfOpen === "function") refreshQbankExportPopoverIfOpen();
        showQbankToast(`📁 Đã tạo thư mục gốc "${name.trim()}" & đồng bộ Cloud!`, "success");
    }
}

function promptAddChildFolder(parentId) {
    const parent = findNodeInTree(qbankState.currentTree, parentId);
    if (!parent) return;
    const name = prompt(`📁 Thêm mục con vào [${parent.name}]:`);
    if (name && name.trim()) {
        pushQbankUndoState(`Thêm mục con "${name.trim()}"`);
        if (!parent.children) parent.children = [];
        parent.children.push({ id: "node_" + Date.now(), name: name.trim(), color: parent.color, children: [] });
        saveQbankTreeData(); saveQbankDraftState(false); renderQbankTree();
        if (typeof refreshQbankExportPopoverIfOpen === "function") refreshQbankExportPopoverIfOpen();
        showQbankToast(`📁 Đã tạo mục "${name.trim()}" & đồng bộ Cloud!`, "success");
    }
}

function promptChangeFolderColor(folderId) {
    const oldModal = document.getElementById("color-picker-modal");
    if (oldModal) oldModal.remove();
    const safeFId = safeQbankJsArg(folderId);
    let colorHtml = `<div style="display:flex; gap:8px; justify-content:center; margin:10px 0;">`;
    QBANK_COLOR_PALETTE.forEach(c => { colorHtml += `<div onclick="applyFolderColorChange('${safeFId}', '${c}')" style="width:24px; height:24px; border-radius:50%; background:${c}; cursor:pointer; box-shadow:0 2px 4px rgba(0,0,0,0.2);"></div>`; });
    colorHtml += `</div>`;
    let div = document.createElement("div");
    div.className = "qbank-modal-overlay"; div.id = "color-picker-modal"; div.style.display = "flex";
    div.onclick = function(e) { if (e.target === div) div.remove(); };
    div.innerHTML = `<div class="qbank-modal-container" style="width:320px; height:auto; padding:22px; background:#fff; box-shadow:0 25px 60px rgba(0,0,0,0.5);" onclick="event.stopPropagation()"><h3 style="margin-top:0; color:#0f172a; font-weight:900; font-size:15px; text-align:center;">🎨 Chọn màu thư mục</h3>${colorHtml}<button onclick="document.getElementById('color-picker-modal').remove()" style="width:100%; padding:8px; border-radius:8px; border:1px solid #cbd5e1; background:#f1f5f9; cursor:pointer; font-weight:800; color:#475569; margin-top:10px;">Đóng</button></div>`;
    document.body.appendChild(div);
}

window.applyFolderColorChange = function(folderId, newColor) {
    const node = findNodeInTree(qbankState.currentTree, folderId);
    if (node) {
        node.color = newColor;
        saveQbankTreeData();
        renderQbankTree();
        if (typeof refreshQbankExportPopoverIfOpen === "function") refreshQbankExportPopoverIfOpen();
    }
    const modal = document.getElementById("color-picker-modal");
    if (modal) modal.remove();
};

function promptDeleteFolder(folderId) {
    const targetNode = findNodeInTree(qbankState.currentTree, folderId);
    if (!targetNode) return;
    if (!confirm(`⚠️ Xóa thư mục "${targetNode.name}" và tất cả mục con?\n(Câu hỏi bên trong sẽ trở về mục Chưa xếp).`)) return;
    pushQbankUndoState(`Xóa thư mục "${targetNode.name}"`);

    const deletedIds = new Set(getAllDescendantFolderIds(targetNode));
    (qbankState.rawQuestions || []).forEach(q => {
        if (q && q.folderId && deletedIds.has(q.folderId)) {
            q.folderId = null; q.folderName = ""; q.matrixId = ""; q.matrixSeq = 0; q.matrixPathSlug = ""; q.rootClassId = ""; delete q.assignedAt;
        }
    });

    const parent = findParentNodeInTree(qbankState.currentTree, folderId);
    if (parent) parent.children = parent.children.filter(c => c.id !== folderId);
    else qbankState.currentTree = qbankState.currentTree.filter(c => c.id !== folderId);

    if (qbankState.activeFolderId && deletedIds.has(qbankState.activeFolderId)) {
        qbankState.activeFolderId = null; qbankState.activeFolderObj = null;
        qbankState.activeFilter = { folderId: null, folderName: null, part: null, level: null };
        qbankState.currentMidPage = 1;
    }
    deletedIds.forEach(id => qbankState.exportSelectedFolderIds.delete(id));

    ensureQbankPendingExamsIntegrity();
    recomputeAllMatrixIds(); saveQbankTreeData(); saveQbankDraftState(false);
    syncAssignModeButtonsUI(); updateQbankUploadMenuCounts();
    renderQbankHeaderAndMidExamTitle(); renderQbankTree(); (window.renderQbankQuestions || renderQbankQuestions)({ skipRecompute: true }); updateQbankMatrixStats();
    if (typeof refreshQbankExportPopoverIfOpen === "function") refreshQbankExportPopoverIfOpen();
    if (typeof refreshQbankExamPreviewModalIfOpen === "function") refreshQbankExamPreviewModalIfOpen();
    showQbankToast(`🗑️ Đã xóa thư mục "${targetNode.name}".`, "warning");
}

function selectQbankFolder(folderId) { handleFolderNodeClick(folderId); }

// ============================================================================
// 4. KÉO THẢ & GÁN VÀO MA TRẬN 16 Ô
// ============================================================================
function handleDropZoneOver(e) {
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = "move";
    cancelLeafAutoExpandTimer();
    if (e.currentTarget) e.currentTarget.classList.add("drag-over");
}

function handleDropZoneLeave(e) {
    if (e.currentTarget && e.relatedTarget && e.currentTarget.contains(e.relatedTarget)) return;
    if (e.currentTarget) e.currentTarget.classList.remove("drag-over");
}

function mutateQuestionMatrix(qId, folderId, part, level, assignedTimestamp = null) {
    const q = qbankState.rawQuestions.find(x => String(x.id) === String(qId));
    if (!q) return null;

    const targetPart = parseInt(part, 10) || 1;
    const targetLevel = (typeof normalizeQbankLevel === "function") ? normalizeQbankLevel(level) : (level || "nb");

    if (targetPart === 1) {
        q.type = "multiple_choice"; q.part = 1; q.isPart4 = false;
        if (!Array.isArray(q.options) || q.options.length === 0) q.options = ["Phương án A", "Phương án B", "Phương án C", "Phương án D"];
        if (q.correct === undefined || q.correct === null) q.correct = 0;
    } else if (targetPart === 2) {
        q.type = "true_false"; q.part = 2; q.isPart4 = false;
        if (!Array.isArray(q.statements) || q.statements.length === 0) {
            q.statements = [
                { id: "a", statement: "", correct: true },
                { id: "b", statement: "", correct: false },
                { id: "c", statement: "", correct: true },
                { id: "d", statement: "", correct: false }
            ];
        }
    } else if (targetPart === 3) {
        q.type = "short_answer"; q.part = 3; q.isPart4 = false;
        if (q.correctAnswer === undefined || q.correctAnswer === null) {
            q.correctAnswer = q.correct !== undefined ? String(q.correct) : "0";
        }
    } else if (targetPart === 4) {
        q.type = "short_answer"; q.part = 4; q.isPart4 = true;
        if (q.correctAnswer === undefined || q.correctAnswer === null) {
            q.correctAnswer = q.correct !== undefined ? String(q.correct) : "0";
        }
    }

    q.level = targetLevel;
    q.folderId = folderId;
    q.assignedAt = assignedTimestamp || Date.now();
    const cur = findNodeInTree(qbankState.currentTree, folderId);
    q.folderName = cur ? cur.name : "";
    return q;
}

function handleDropZoneDrop(e, folderId, part, level) {
    e.preventDefault();
    e.stopPropagation();
    cancelLeafAutoExpandTimer();
    if (e.currentTarget) e.currentTarget.classList.remove("drag-over");

    const qId = (e.dataTransfer ? e.dataTransfer.getData("text/plain") : "") || qbankState.draggedQId;
    qbankState.draggedQId = null;
    if (!qId) return;

    const targetPart = parseInt(part, 10) || 1;
    const targetLevel = (typeof normalizeQbankLevel === "function") ? normalizeQbankLevel(level) : (level || "nb");
    const targetFolder = findNodeInTree(qbankState.currentTree, folderId);
    const folderLabel = targetFolder ? targetFolder.name : "Thư mục";
    const isMultiDrag = qbankState.selectedQuestionIds.has(String(qId)) && qbankState.selectedQuestionIds.size > 1;
    const idsToMove = isMultiDrag ? Array.from(qbankState.selectedQuestionIds) : [String(qId)];

    pushQbankUndoState(`Xếp ${idsToMove.length} câu vào ${folderLabel} (P${targetPart} - ${getQbankLevelLabel(targetLevel)})`);
    const baseTs = Date.now();
    let lastMovedQ = null;
    idsToMove.forEach((id, idx) => { const m = mutateQuestionMatrix(id, folderId, targetPart, targetLevel, baseTs + idx); if (m) lastMovedQ = m; });
    if (isMultiDrag) { qbankState.selectedQuestionIds.clear(); updateQbankDeleteSelectedButtonUI(); }
    if (!lastMovedQ) return;

    recomputeAllMatrixIds(); saveQbankDraftState(false);
    updateQbankUploadMenuCounts();
    renderQbankHeaderAndMidExamTitle(); renderQbankTree(); (window.renderQbankQuestions || renderQbankQuestions)({ skipRecompute: true }); updateQbankMatrixStats();
    if (typeof updateQbankBuilderStats === "function") updateQbankBuilderStats();
    if (typeof refreshQbankExportPopoverIfOpen === "function") refreshQbankExportPopoverIfOpen();
    if (typeof refreshQbankExamPreviewModalIfOpen === "function") refreshQbankExamPreviewModalIfOpen();
    showQbankToast(idsToMove.length > 1 ? `✅ Đã xếp ${idsToMove.length} câu vào ${folderLabel} (${lastMovedQ.matrixId})` : `✅ Đã đánh số & xếp: ${lastMovedQ.matrixId}`, "success");
}

function assignSelectedQuestionsToMatrix(folderId, part, level) {
    if (qbankState.selectedQuestionIds.size === 0) return;
    const targetPart = parseInt(part, 10) || 1;
    const targetLevel = (typeof normalizeQbankLevel === "function") ? normalizeQbankLevel(level) : (level || "nb");
    const targetFolder = findNodeInTree(qbankState.currentTree, folderId);
    const folderLabel = targetFolder ? targetFolder.name : "Thư mục";
    const count = qbankState.selectedQuestionIds.size;

    pushQbankUndoState(`Xếp ${count} câu vào ${folderLabel} (P${targetPart} - ${getQbankLevelLabel(targetLevel)})`);
    const baseTs = Date.now();
    let idx = 0;
    qbankState.selectedQuestionIds.forEach(qId => { mutateQuestionMatrix(qId, folderId, targetPart, targetLevel, baseTs + idx); idx++; });
    qbankState.selectedQuestionIds.clear();

    recomputeAllMatrixIds(); saveQbankDraftState(false);
    updateQbankDeleteSelectedButtonUI(); updateQbankUploadMenuCounts();
    renderQbankHeaderAndMidExamTitle(); renderQbankTree(); (window.renderQbankQuestions || renderQbankQuestions)({ skipRecompute: true }); updateQbankMatrixStats();
    if (typeof updateQbankBuilderStats === "function") updateQbankBuilderStats();
    if (typeof refreshQbankExportPopoverIfOpen === "function") refreshQbankExportPopoverIfOpen();
    if (typeof refreshQbankExamPreviewModalIfOpen === "function") refreshQbankExamPreviewModalIfOpen();
    showQbankToast(`✅ Đã đánh số & xếp ${count} câu vào ${folderLabel}`, "success");
}

function applyMatrixToQuestion(qId, folderId, part, level) {
    const targetPart = parseInt(part, 10) || 1;
    const targetLevel = (typeof normalizeQbankLevel === "function") ? normalizeQbankLevel(level) : (level || "nb");
    const targetFolder = findNodeInTree(qbankState.currentTree, folderId);
    pushQbankUndoState(`Chuyển câu vào ${targetFolder ? targetFolder.name : "Thư mục"} (P${targetPart} - ${getQbankLevelLabel(targetLevel)})`);
    const q = mutateQuestionMatrix(qId, folderId, targetPart, targetLevel, Date.now());
    if (!q) return;
    recomputeAllMatrixIds(); saveQbankDraftState(false);
    updateQbankUploadMenuCounts();
    renderQbankHeaderAndMidExamTitle(); renderQbankTree(); (window.renderQbankQuestions || renderQbankQuestions)({ skipRecompute: true }); updateQbankMatrixStats();
    if (typeof updateQbankBuilderStats === "function") updateQbankBuilderStats();
    if (typeof refreshQbankExportPopoverIfOpen === "function") refreshQbankExportPopoverIfOpen();
    if (typeof refreshQbankExamPreviewModalIfOpen === "function") refreshQbankExamPreviewModalIfOpen();
    showQbankToast(`✅ Đã chuyển câu: ${q.matrixId}`, "success");
}

function unassignQbankQuestion(qId) {
    const q = qbankState.rawQuestions.find(x => String(x.id) === String(qId));
    if (!q || !q.folderId) return;
    pushQbankUndoState(`Bỏ xếp ${q.matrixId || "câu hỏi"}`);
    q.folderId = null; q.folderName = ""; q.matrixId = ""; q.matrixSeq = 0; q.matrixPathSlug = ""; q.rootClassId = ""; delete q.assignedAt;
    ensureQbankPendingExamsIntegrity();
    recomputeAllMatrixIds(); saveQbankDraftState(false);
    updateQbankUploadMenuCounts();
    renderQbankHeaderAndMidExamTitle(); renderQbankTree(); (window.renderQbankQuestions || renderQbankQuestions)({ skipRecompute: true }); updateQbankMatrixStats();
    if (typeof updateQbankBuilderStats === "function") updateQbankBuilderStats();
    if (typeof refreshQbankExportPopoverIfOpen === "function") refreshQbankExportPopoverIfOpen();
    if (typeof refreshQbankExamPreviewModalIfOpen === "function") refreshQbankExamPreviewModalIfOpen();
    showQbankToast("↩️ Đã trả câu về mục Chưa xếp!", "info");
}

// ============================================================================
// 5. CHUYỂN, XÓA LẺ & MENU XÓA NHIỀU CÂU (3 TÙY CHỌN)
// ============================================================================
function pruneStaleSelectedQuestionIds() {
    if (!qbankState.selectedQuestionIds || qbankState.selectedQuestionIds.size === 0) return 0;

    if (typeof getQbankIndexCache === "function") {
        const idxCache = getQbankIndexCache();
        if (idxCache && idxCache.idSet) {
            const existingIds = idxCache.idSet;
            let hasStale = false;
            qbankState.selectedQuestionIds.forEach(id => {
                if (!existingIds.has(String(id))) hasStale = true;
            });
            if (!hasStale) return qbankState.selectedQuestionIds.size;
            const cleaned = new Set();
            qbankState.selectedQuestionIds.forEach(id => {
                if (existingIds.has(String(id))) cleaned.add(String(id));
            });
            qbankState.selectedQuestionIds = cleaned;
            return cleaned.size;
        }
    }

    const rawQ = qbankState.rawQuestions || [];
    const existingIds = new Set();
    for (let i = 0; i < rawQ.length; i++) {
        if (rawQ[i]) existingIds.add(String(rawQ[i].id));
    }
    const cleaned = new Set();
    qbankState.selectedQuestionIds.forEach(id => { if (existingIds.has(String(id))) cleaned.add(String(id)); });
    qbankState.selectedQuestionIds = cleaned;
    return cleaned.size;
}

function cleanupOrphanedImagesInQbank(deletedQuestions) {
    if (!Array.isArray(deletedQuestions) || deletedQuestions.length === 0) return;
    if (!qbankState.imagesMap || typeof qbankState.imagesMap !== "object") return;

    const activeImageKeys = new Set();
    (qbankState.rawQuestions || []).forEach(q => {
        if (!q) return;
        if (q.imageKey) activeImageKeys.add(String(q.imageKey));
        activeImageKeys.add(`img_q_${q.id}`);
    });

    deletedQuestions.forEach(dq => {
        if (!dq) return;
        const k1 = dq.imageKey ? String(dq.imageKey) : "";
        const k2 = `img_q_${dq.id}`;
        if (k1 && !activeImageKeys.has(k1)) {
            delete qbankState.imagesMap[k1];
            if (qbankState.imagesBackupMap) delete qbankState.imagesBackupMap[k1];
        }
        if (k2 && !activeImageKeys.has(k2)) {
            delete qbankState.imagesMap[k2];
            if (qbankState.imagesBackupMap) delete qbankState.imagesBackupMap[k2];
        }
    });
}

function ensureQbankDeleteMultiDropdownInDOM() {
    const btn = document.getElementById("btn-qbank-delete-selected");
    if (!btn) return null;

    let wrapper = btn.closest(".qbank-delete-dropdown-wrapper");
    if (!wrapper && btn.parentNode) {
        wrapper = document.createElement("div");
        wrapper.className = "qbank-delete-dropdown-wrapper";
        wrapper.id = "qbank-delete-dropdown-wrapper";
        btn.parentNode.insertBefore(wrapper, btn);
        wrapper.appendChild(btn);
    }

    let menu = document.getElementById("qbank-delete-multi-menu");
    if (!menu && wrapper) {
        menu = document.createElement("div");
        menu.id = "qbank-delete-multi-menu";
        menu.className = "qbank-delete-menu";
        menu.onclick = function(e) { e.stopPropagation(); };
        menu.innerHTML = `
            <div class="qbank-delete-menu-header">
                <span>🗑️ TÙY CHỌN XÓA CÂU HỎI</span>
                <span style="font-size:10px; color:#64748b; font-weight:700; text-transform:none;">Có thể ↩️ Lùi</span>
            </div>
            <div class="qbank-delete-menu-item" id="qbank-del-opt-unassigned" onclick="executeQbankMultiDelete('unassigned', event)">
                <div class="qbank-delete-item-left">
                    <span class="qbank-delete-item-icon">📥</span>
                    <div class="qbank-delete-item-text">
                        <b>1. Xóa câu Chờ xếp</b>
                        <small>Xóa các câu chưa kéo vào thư mục</small>
                    </div>
                </div>
                <span class="del-count-badge" id="qbank-del-count-unassigned">0 câu</span>
            </div>
            <div class="qbank-delete-menu-item" id="qbank-del-opt-displayed" onclick="executeQbankMultiDelete('displayed', event)">
                <div class="qbank-delete-item-left">
                    <span class="qbank-delete-item-icon">👁️</span>
                    <div class="qbank-delete-item-text">
                        <b>2. Xóa các câu đang hiển thị</b>
                        <small id="qbank-del-sub-displayed">Xóa danh sách đang hiện ở cột giữa</small>
                    </div>
                </div>
                <span class="del-count-badge" id="qbank-del-count-displayed">0 câu</span>
            </div>
            <div class="qbank-delete-menu-item" id="qbank-del-opt-selected" onclick="executeQbankMultiDelete('selected', event)">
                <div class="qbank-delete-item-left">
                    <span class="qbank-delete-item-icon">☑️</span>
                    <div class="qbank-delete-item-text">
                        <b>3. Xóa câu tích chọn</b>
                        <small>Chỉ xóa các câu đã đánh dấu ☑️ Chọn</small>
                    </div>
                </div>
                <span class="del-count-badge" id="qbank-del-count-selected">0 câu</span>
            </div>
        `;
        wrapper.appendChild(menu);
    }

    return menu;
}

function updateQbankDeleteMenuCounts(forceFullRecount = false) {
    const selectedCount = pruneStaleSelectedQuestionIds();
    const elSelected = document.getElementById("qbank-del-count-selected");
    const optSelected = document.getElementById("qbank-del-opt-selected");
    if (elSelected) elSelected.textContent = `${selectedCount} câu`;
    if (optSelected) optSelected.classList.toggle("is-disabled", selectedCount === 0);

    const menu = document.getElementById("qbank-delete-multi-menu");
    if (!forceFullRecount && (!menu || !menu.classList.contains("show"))) {
        return;
    }

    const navMode = (qbankState.pendingNav && qbankState.pendingNav.mode) || "none";
    const hasPartOrLevelFilter = Boolean(qbankState.activeFilter.part || qbankState.activeFilter.level || (qbankState.searchQuery || "").trim());
    const isFolderBrowserLevel = !qbankState.onlyShowSelected && (navMode === "root" || navMode === "kho") && !qbankState.activeFilter.folderId && !hasPartOrLevelFilter;

    const idxCache = (typeof getQbankIndexCache === "function") ? getQbankIndexCache() : null;
    let unassignedCount = 0;
    if (idxCache) {
        unassignedCount = idxCache.unassignedCount;
    } else {
        const allQ = qbankState.rawQuestions || [];
        for (let i = 0; i < allQ.length; i++) {
            if (allQ[i] && !allQ[i].folderId) unassignedCount++;
        }
    }

    const displayedList = isFolderBrowserLevel ? [] : getFilteredAndSortedQuestions();
    const displayedCount = displayedList.length;

    const elUnassigned = document.getElementById("qbank-del-count-unassigned");
    const elDisplayed = document.getElementById("qbank-del-count-displayed");
    const subDisplayed = document.getElementById("qbank-del-sub-displayed");

    if (elUnassigned) elUnassigned.textContent = `${unassignedCount} câu`;
    if (elDisplayed) elDisplayed.textContent = isFolderBrowserLevel ? "Mở 1 đề" : `${displayedCount} câu`;
    if (subDisplayed) {
        subDisplayed.textContent = isFolderBrowserLevel
            ? "Mở vào chi tiết 1 Đề để xóa câu đang hiển thị"
            : "Xóa danh sách đang hiện ở cột giữa";
    }

    const optUnassigned = document.getElementById("qbank-del-opt-unassigned");
    const optDisplayed = document.getElementById("qbank-del-opt-displayed");

    if (optUnassigned) optUnassigned.classList.toggle("is-disabled", unassignedCount === 0);
    if (optDisplayed) optDisplayed.classList.toggle("is-disabled", isFolderBrowserLevel || displayedCount === 0);
}

function updateQbankDeleteSelectedButtonUI() {
    ensureQbankDeleteMultiDropdownInDOM();
    const btn = document.getElementById("btn-qbank-delete-selected");
    const count = pruneStaleSelectedQuestionIds();
    if (btn) {
        btn.classList.toggle("has-selection", count > 0);
        btn.innerHTML = count > 0
            ? `<span>🗑️</span> <span>Xóa nhiều câu (${count}) ▾</span>`
            : `<span>🗑️</span> <span>Xóa nhiều câu ▾</span>`;
    }
    syncQbankOnlySelectedButtonUI();
    updateQbankDeleteMenuCounts(false);
}

function closeQbankDeleteMultiMenu() {
    const menu = document.getElementById("qbank-delete-multi-menu");
    const btn = document.getElementById("btn-qbank-delete-selected");
    if (menu) menu.classList.remove("show");
    if (btn) btn.classList.remove("is-open");
}

function toggleQbankDeleteMultiMenu(event) {
    const ev = event || window.event;
    if (ev) {
        if (ev.preventDefault) ev.preventDefault();
        if (ev.stopPropagation) ev.stopPropagation();
    }
    const menu = ensureQbankDeleteMultiDropdownInDOM();
    const btn = document.getElementById("btn-qbank-delete-selected");
    if (!menu || !btn) return;

    if (menu.classList.contains("show")) {
        closeQbankDeleteMultiMenu();
        return;
    }

    closeQbankUploadMenu();
    closeQbankTreeVisMenu();
    closeQbankMidRowsVisMenu();
    if (typeof closeQbankExportPopover === "function") closeQbankExportPopover();
    updateQbankDeleteMenuCounts(true);

    menu.classList.add("show");
    btn.classList.add("is-open");

    const rect = btn.getBoundingClientRect();
    const menuWidth = Math.min(288, window.innerWidth * 0.92);
    let left = Math.max(10, Math.min(rect.left, window.innerWidth - menuWidth - 10));
    const approxHeight = menu.offsetHeight || 195;
    let top = rect.bottom + 6;
    if (top + approxHeight > window.innerHeight - 10 && rect.top > approxHeight + 10) {
        top = rect.top - approxHeight - 6;
    }
    menu.style.left = `${Math.round(left)}px`;
    menu.style.top = `${Math.round(top)}px`;
}

function deleteSelectedQbankQuestions(event) {
    toggleQbankDeleteMultiMenu(event);
}

function executeQbankMultiDelete(mode, event) {
    if (event) { event.preventDefault(); event.stopPropagation(); }

    const allQ = qbankState.rawQuestions || [];
    const navMode = (qbankState.pendingNav && qbankState.pendingNav.mode) || "none";
    const hasPartOrLevelFilter = Boolean(qbankState.activeFilter.part || qbankState.activeFilter.level || (qbankState.searchQuery || "").trim());
    const isFolderBrowserLevel = !qbankState.onlyShowSelected && (navMode === "root" || navMode === "kho") && !qbankState.activeFilter.folderId && !hasPartOrLevelFilter;
    let targets = [];
    let confirmMsg = "";
    let undoLabel = "";
    let toastMsg = "";

    if (mode === "unassigned") {
        targets = allQ.filter(q => Boolean(q && !q.folderId));
        if (targets.length === 0) {
            closeQbankDeleteMultiMenu();
            showQbankToast("ℹ️ Hiện không có câu Chờ xếp nào để xóa!", "info");
            return;
        }
        const assignedKeepCount = allQ.length - targets.length;
        confirmMsg = `⚠️ XÁC NHẬN XÓA CÂU CHỜ XẾP:\n\nBạn có chắc chắn muốn xóa toàn bộ ${targets.length} câu Chờ xếp (chưa gán vào thư mục)?\n\n(${assignedKeepCount} câu đã xếp trong thư mục vẫn được giữ nguyên 100% • Có thể bấm ↩️ Lùi nếu lỡ tay).`;
        undoLabel = `Xóa ${targets.length} câu Chờ xếp`;
        toastMsg = `🗑️ Đã xóa ${targets.length} câu Chờ xếp!`;
    } else if (mode === "displayed") {
        if (isFolderBrowserLevel) {
            closeQbankDeleteMultiMenu();
            showQbankToast("ℹ️ Hãy mở vào chi tiết 1 Đề trước khi xóa các câu đang hiển thị!", "info");
            return;
        }
        targets = getFilteredAndSortedQuestions();
        if (targets.length === 0) {
            closeQbankDeleteMultiMenu();
            showQbankToast("ℹ️ Hiện không có câu hỏi nào đang hiển thị ở cột giữa để xóa!", "info");
            return;
        }
        let scopeDesc = "danh sách đang hiển thị ở cột giữa";
        if (qbankState.onlyShowSelected) {
            scopeDesc = "danh sách câu đã chọn đang lọc";
        } else if (qbankState.activeFilter && qbankState.activeFilter.folderName) {
            scopeDesc = `thư mục "${qbankState.activeFilter.folderName}" đang hiển thị`;
        } else if (navMode === "exam" && qbankState.pendingNav.examId) {
            const ex = (qbankState.pendingExams || []).find(e => e.id === qbankState.pendingNav.examId);
            if (ex) scopeDesc = `đề "${ex.title}"`;
        }
        confirmMsg = `⚠️ XÁC NHẬN XÓA CÁC CÂU ĐANG HIỂN THỊ:\n\nBạn có chắc chắn muốn xóa toàn bộ ${targets.length} câu trong ${scopeDesc}?\n\n(Có thể bấm ↩️ Lùi hoặc Ctrl+Z để khôi phục ngay nếu cần).`;
        undoLabel = `Xóa ${targets.length} câu đang hiển thị`;
        toastMsg = `🗑️ Đã xóa ${targets.length} câu đang hiển thị!`;
    } else if (mode === "selected") {
        pruneStaleSelectedQuestionIds();
        const selSet = qbankState.selectedQuestionIds;
        targets = allQ.filter(q => q && selSet.has(String(q.id)));
        if (targets.length === 0) {
            closeQbankDeleteMultiMenu();
            showQbankToast("⚠️ Vui lòng tích chọn (☑️ Chọn) ít nhất 1 câu hỏi bên dưới!", "warning");
            return;
        }
        confirmMsg = `⚠️ XÁC NHẬN XÓA CÂU TÍCH CHỌN:\n\nBạn có chắc chắn muốn xóa ${targets.length} câu hỏi đã đánh dấu ☑️ Chọn?\n\n(Có thể bấm ↩️ Lùi hoặc Ctrl+Z nếu lỡ tay).`;
        undoLabel = `Xóa ${targets.length} câu tích chọn`;
        toastMsg = `🗑️ Đã xóa ${targets.length} câu tích chọn!`;
    } else {
        return;
    }

    closeQbankDeleteMultiMenu();
    if (!confirm(confirmMsg)) return;

    if (typeof qbankMidEditState !== "undefined" && qbankMidEditState.isActive && typeof closeQbankMidEditMode === "function") {
        closeQbankMidEditMode(true);
    }

    pushQbankUndoState(undoLabel);

    const idsToDelete = new Set(targets.map(q => String(q.id)));
    const deletedQuestions = allQ.filter(q => q && idsToDelete.has(String(q.id)));
    qbankState.rawQuestions = allQ.filter(q => q && !idsToDelete.has(String(q.id)));

    idsToDelete.forEach(id => qbankState.selectedQuestionIds.delete(id));
    cleanupOrphanedImagesInQbank(deletedQuestions);

    if (mode === "unassigned") {
        const remainingExamIds = new Set((qbankState.rawQuestions || []).map(q => q && q.pendingExamId).filter(Boolean));
        qbankState.pendingExams = (qbankState.pendingExams || []).filter(ex => remainingExamIds.has(ex.id));
        if ((qbankState.rawQuestions || []).filter(q => Boolean(q && !q.folderId)).length === 0) {
            qbankState.currentExamTitle = "";
        }
    }

    ensureQbankPendingExamsIntegrity();
    recomputeAllMatrixIds();
    saveQbankDraftState(false);
    updateQbankDeleteSelectedButtonUI();
    updateQbankUploadMenuCounts();
    renderQbankHeaderAndMidExamTitle();
    renderQbankTree();
    (window.renderQbankQuestions || renderQbankQuestions)({ skipRecompute: true });
    updateQbankMatrixStats();
    if (typeof updateQbankBuilderStats === "function") updateQbankBuilderStats();
    if (typeof refreshQbankExportPopoverIfOpen === "function") refreshQbankExportPopoverIfOpen();
    if (typeof refreshQbankExamPreviewModalIfOpen === "function") refreshQbankExamPreviewModalIfOpen();
    showQbankToast(toastMsg, "warning");
}

document.addEventListener("click", function(e) {
    const delMenu = document.getElementById("qbank-delete-multi-menu");
    if (delMenu && delMenu.classList.contains("show")) {
        const wrapper = document.getElementById("qbank-delete-dropdown-wrapper");
        const btn = document.getElementById("btn-qbank-delete-selected");
        if (!(wrapper && wrapper.contains(e.target)) && !(btn && btn.contains(e.target)) && !delMenu.contains(e.target)) {
            closeQbankDeleteMultiMenu();
        }
    }

    const upMenu = document.getElementById("qbank-upload-menu");
    if (upMenu && upMenu.classList.contains("show")) {
        const upWrapper = document.getElementById("qbank-upload-dropdown-wrapper");
        const upBtn = document.getElementById("btn-qbank-upload-json");
        if (!(upWrapper && upWrapper.contains(e.target)) && !(upBtn && upBtn.contains(e.target)) && !upMenu.contains(e.target)) {
            closeQbankUploadMenu();
        }
    }

    const visMenu = document.getElementById("qbank-tree-vis-menu");
    if (visMenu && visMenu.classList.contains("show")) {
        const visBtn = document.getElementById("btn-qbank-tree-vis-toggle");
        if (!(visBtn && visBtn.contains(e.target)) && !visMenu.contains(e.target)) {
            closeQbankTreeVisMenu();
        }
    }

    const midVisMenu = document.getElementById("qbank-mid-vis-menu");
    if (midVisMenu && midVisMenu.classList.contains("show")) {
        const midVisBtn = document.getElementById("btn-qbank-mid-vis-toggle");
        const midRestoreBtn = document.getElementById("btn-qbank-mid-vis-restore");
        if (!(midVisBtn && midVisBtn.contains(e.target)) && !(midRestoreBtn && midRestoreBtn.contains(e.target)) && !midVisMenu.contains(e.target)) {
            closeQbankMidRowsVisMenu();
        }
    }
});

document.addEventListener("keydown", function(e) {
    if (e.key === "Escape") {
        const delMenu = document.getElementById("qbank-delete-multi-menu");
        if (delMenu && delMenu.classList.contains("show")) closeQbankDeleteMultiMenu();
        const upMenu = document.getElementById("qbank-upload-menu");
        if (upMenu && upMenu.classList.contains("show")) closeQbankUploadMenu();
        const visMenu = document.getElementById("qbank-tree-vis-menu");
        if (visMenu && visMenu.classList.contains("show")) closeQbankTreeVisMenu();
        const midVisMenu = document.getElementById("qbank-mid-vis-menu");
        if (midVisMenu && midVisMenu.classList.contains("show")) closeQbankMidRowsVisMenu();
        closeClassTransferKhoPopover();
    }
});

function deleteQbankQuestion(qId) {
    if (!confirm("⚠️ Bạn có chắc chắn muốn xóa câu hỏi này?")) return;
    const target = qbankState.rawQuestions.find(q => String(q.id) === String(qId));
    pushQbankUndoState(`Xóa ${target && target.matrixId ? target.matrixId : "1 câu hỏi"}`);
    qbankState.rawQuestions = qbankState.rawQuestions.filter(q => String(q.id) !== String(qId));
    qbankState.selectedQuestionIds.delete(String(qId));
    if (target) cleanupOrphanedImagesInQbank([target]);
    ensureQbankPendingExamsIntegrity();
    recomputeAllMatrixIds(); saveQbankDraftState(false);
    updateQbankDeleteSelectedButtonUI(); updateQbankUploadMenuCounts();
    renderQbankHeaderAndMidExamTitle(); renderQbankTree(); (window.renderQbankQuestions || renderQbankQuestions)({ skipRecompute: true }); updateQbankMatrixStats();
    if (typeof updateQbankBuilderStats === "function") updateQbankBuilderStats();
    if (typeof refreshQbankExportPopoverIfOpen === "function") refreshQbankExportPopoverIfOpen();
    if (typeof refreshQbankExamPreviewModalIfOpen === "function") refreshQbankExamPreviewModalIfOpen();
    showQbankToast("🗑️ Đã xóa câu hỏi.", "warning");
}

function promptMoveQuestion(qId) {
    const q = qbankState.rawQuestions.find(x => String(x.id) === String(qId));
    if (!q) return;

    const existingModal = document.getElementById("move-qbank-modal");
    if (existingModal) existingModal.remove();

    let options = [];
    function traverse(nodes, path) {
        (nodes || []).forEach(n => {
            let p = path ? path + " > " + n.name : n.name;
            if (!n.children || n.children.length === 0) options.push({ id: n.id, name: p });
            else traverse(n.children, p);
        });
    }
    traverse(qbankState.currentTree, "");
    if (options.length === 0) return alert("Chưa có thư mục lá nào để chuyển!");

    const currentPart = getQbankQuestionPart(q);
    const currentLevel = (typeof normalizeQbankLevel === "function") ? normalizeQbankLevel(q.level) : (q.level || "nb");
    let selectHtml = `<div style="margin-bottom:12px;"><label style="font-size:12px; font-weight:800; color:#475569; display:block; margin-bottom:4px;">1. Chọn thư mục lưu trữ:</label><select id="move-qbank-folder" style="width:100%; padding:8px 10px; border-radius:8px; border:1.5px solid #cbd5e1; font-weight:700;">${options.map(o => `<option value="${escapeQbankAttr(o.id)}" ${o.id === q.folderId ? "selected" : ""}>${escapeQbankHtml(o.name)}</option>`).join("")}</select></div>`;
    selectHtml += `<div style="margin-bottom:12px;"><label style="font-size:12px; font-weight:800; color:#475569; display:block; margin-bottom:4px;">2. Chọn Phần thi:</label><select id="move-qbank-part" style="width:100%; padding:8px 10px; border-radius:8px; border:1.5px solid #cbd5e1; font-weight:700;"><option value="1" ${currentPart === 1 ? "selected" : ""}>Phần I: Trắc nghiệm 4 lựa chọn</option><option value="2" ${currentPart === 2 ? "selected" : ""}>Phần II: Trắc nghiệm Đúng/Sai</option><option value="3" ${currentPart === 3 ? "selected" : ""}>Phần III: Trả lời ngắn</option><option value="4" ${currentPart === 4 ? "selected" : ""}>Phần IV: Tự luận ngắn</option></select></div>`;
    selectHtml += `<div style="margin-bottom:12px;"><label style="font-size:12px; font-weight:800; color:#475569; display:block; margin-bottom:4px;">3. Chọn Mức độ:</label><select id="move-qbank-level" style="width:100%; padding:8px 10px; border-radius:8px; border:1.5px solid #cbd5e1; font-weight:700;"><option value="nb" ${currentLevel === "nb" ? "selected" : ""}>Nhận biết (NB)</option><option value="th" ${currentLevel === "th" ? "selected" : ""}>Thông hiểu (TH)</option><option value="vdt" ${currentLevel === "vdt" ? "selected" : ""}>Vận dụng (VD)</option><option value="vdc" ${currentLevel === "vdc" ? "selected" : ""}>Vận dụng cao (VDC)</option></select></div>`;

    let div = document.createElement("div");
    div.className = "qbank-modal-overlay"; div.id = "move-qbank-modal"; div.style.display = "flex";
    div.onclick = function(e) { if (e.target === div) div.remove(); };
    div.innerHTML = `<div class="qbank-modal-container" style="width:50vw; min-width:320px; max-width:520px; height:auto; padding:22px; overflow:visible; background:#fff;" onclick="event.stopPropagation()"><h3 style="margin-top:0; color:#0284c7; font-weight:900; font-size:17px; border-bottom:1.5px solid #e2e8f0; padding-bottom:8px; margin-bottom:14px;">🔄 CHUYỂN CÂU HỎI SANG MỤC KHÁC</h3>${selectHtml}<div style="display:flex; gap:10px; margin-top:16px;"><button onclick="document.getElementById('move-qbank-modal').remove()" style="flex:1; padding:10px; border-radius:8px; border:1.5px solid #cbd5e1; background:#f8fafc; cursor:pointer; font-weight:800;">✕ Hủy</button><button onclick="executeMoveQbankQuestion('${safeQbankJsArg(qId)}')" style="flex:1.5; padding:10px; border-radius:8px; border:none; background:linear-gradient(135deg, #0284c7, #0369a1); color:#fff; cursor:pointer; font-weight:900;">🚀 Xác nhận chuyển</button></div></div>`;
    document.body.appendChild(div);
}

function executeMoveQbankQuestion(qId) {
    let f = document.getElementById("move-qbank-folder"), p = document.getElementById("move-qbank-part"), l = document.getElementById("move-qbank-level");
    if (!f || !p || !l) return;
    if (findNodeInTree(qbankState.currentTree, f.value) && qbankState.rawQuestions.find(x => String(x.id) === String(qId))) {
        applyMatrixToQuestion(qId, f.value, parseInt(p.value, 10), l.value);
        const modal = document.getElementById("move-qbank-modal");
        if (modal) modal.remove();
    }
}

// ============================================================================
// 6. LỌC O(1) TỪ CHỈ MỤC, SẮP XẾP & RENDER CỘT GIỮA (MATHJAX CHIA LÔ MƯỢT MÀ)
// ============================================================================
function getScopeQuestionsForMatrix() {
    let list = qbankState.rawQuestions || [];
    const nav = qbankState.pendingNav || { mode: "none", khoId: null, examId: null };
    const cacheKey = `${list.length}|${qbankState.activeFilter.folderId || ""}|${nav.mode}|${nav.khoId || ""}|${nav.examId || ""}|${qbankState.hideAssigned ? 1 : 0}|${qbankState.assignMode ? 1 : 0}|${qbankState.currentExamTitle || ""}|${qbankState.draftUpdatedAt || 0}|${qbankState.treeUpdatedAt || 0}`;

    if (_scopeFrameCache && _scopeFrameCache.key === cacheKey && _scopeFrameCache.rawRef === list) {
        return _scopeFrameCache.result;
    }

    const idxCache = (typeof getQbankIndexCache === "function") ? getQbankIndexCache() : null;
    let result;

    if (qbankState.activeFilter.folderId) {
        const rootNode = findNodeInTree(qbankState.currentTree, qbankState.activeFilter.folderId);
        if (rootNode) {
            const allowedFolderIds = getAllDescendantFolderIds(rootNode);
            if (idxCache && idxCache.byFolderId) {
                if (allowedFolderIds.length === 1) {
                    const direct = idxCache.byFolderId.get(String(allowedFolderIds[0]));
                    result = direct ? [...direct] : [];
                } else {
                    result = [];
                    for (let i = 0; i < allowedFolderIds.length; i++) {
                        const bucket = idxCache.byFolderId.get(String(allowedFolderIds[i]));
                        if (bucket && bucket.length > 0) result.push(...bucket);
                    }
                }
            } else {
                const allowedSet = new Set(allowedFolderIds);
                result = list.filter(q => q && q.folderId && allowedSet.has(q.folderId));
            }
        } else {
            result = [...list];
        }
    } else if (nav.mode === "exam" && nav.examId) {
        const targetId = String(nav.examId);
        const bucket = (idxCache && idxCache.byPendingExamId) ? (idxCache.byPendingExamId.get(targetId) || []) : list.filter(q => q && String(q.pendingExamId) === targetId);
        result = qbankState.hideAssigned ? bucket.filter(q => q && !q.folderId) : [...bucket];
    } else if (nav.mode === "kho" && nav.khoId) {
        const bucket = (idxCache && idxCache.byPendingKhoId) ? (idxCache.byPendingKhoId.get(nav.khoId) || []) : (() => {
            const examIdsInKho = new Set((qbankState.pendingExams || []).filter(e => e.khoId === nav.khoId).map(e => String(e.id)));
            return list.filter(q => q && (q.pendingKhoId === nav.khoId || (q.pendingExamId && examIdsInKho.has(String(q.pendingExamId)))));
        })();
        result = qbankState.hideAssigned ? bucket.filter(q => q && !q.folderId) : [...bucket];
    } else if (nav.mode === "root") {
        result = list.filter(q => q && (!q.folderId || q.pendingExamId) && (!qbankState.hideAssigned || !q.folderId));
    } else if (qbankState.hideAssigned) {
        result = (idxCache && idxCache.unassigned) ? [...idxCache.unassigned] : list.filter(q => q && !q.folderId);
    } else if (qbankState.assignMode) {
        const curTitle = (qbankState.currentExamTitle || "").trim();
        result = list.filter(q => !q ? false : (!q.folderId || !curTitle || !q.sourceExam || q.sourceExam === curTitle));
    } else {
        result = [...list];
    }

    _scopeFrameCache = { key: cacheKey, rawRef: list, result };
    Promise.resolve().then(() => { _scopeFrameCache = null; });
    return result;
}

function sortAssignedQuestionsArray(arr) {
    if (!arr || arr.length <= 1) return arr ? [...arr] : [];
    const levelOrder = { nb: 1, th: 2, vdt: 3, vdc: 4 };
    const idxCache = (typeof getQbankIndexCache === "function") ? getQbankIndexCache() : null;
    const { orderMap } = (idxCache && idxCache.treeOrderMap) ? idxCache.treeOrderMap : buildTreeOrderMap();
    const mapped = new Array(arr.length);
    for (let i = 0; i < arr.length; i++) {
        const q = arr[i];
        mapped[i] = {
            q,
            order: orderMap[q.folderId] ?? 999999,
            part: getQbankQuestionPart(q),
            lvl: levelOrder[normalizeQbankLevel(q.level)] || 1,
            seq: Number(q.matrixSeq) || 0,
            orig: Number(q.origIndex) || 0
        };
    }
    mapped.sort((a, b) => {
        if (a.order !== b.order) return a.order - b.order;
        if (a.part !== b.part) return a.part - b.part;
        if (a.lvl !== b.lvl) return a.lvl - b.lvl;
        if (a.seq !== b.seq) return a.seq - b.seq;
        return a.orig - b.orig;
    });
    const out = new Array(mapped.length);
    for (let i = 0; i < mapped.length; i++) out[i] = mapped[i].q;
    return out;
}

function questionMatchesSearchQuery(q, queryLower) {
    if (!q || !queryLower) return true;
    const haystacks = [
        q.question,
        q.matrixId,
        q.sourceExam,
        q.folderName,
        q.explanation,
        q.correctAnswer,
        q.id,
        q.imageLockId,
        q.origIndex ? `câu ${q.origIndex}` : ""
    ];
    if (Array.isArray(q.options)) haystacks.push(...q.options);
    if (Array.isArray(q.statements)) haystacks.push(...q.statements.map(s => s && s.statement));

    for (let i = 0; i < haystacks.length; i++) {
        const val = haystacks[i];
        if (val && String(val).toLowerCase().includes(queryLower)) return true;
    }
    return false;
}

function getFilteredAndSortedQuestions() {
    if (qbankState.onlyShowSelected) {
        const selSet = qbankState.selectedQuestionIds || new Set();
        let picked = (qbankState.rawQuestions || []).filter(q => q && selSet.has(String(q.id)));
        if (qbankState.activeFilter.part) picked = picked.filter(q => getQbankQuestionPart(q) === qbankState.activeFilter.part);
        if (qbankState.activeFilter.level) {
            const fLvl = normalizeQbankLevel(qbankState.activeFilter.level);
            picked = picked.filter(q => normalizeQbankLevel(q.level) === fLvl);
        }
        const qStrSel = (qbankState.searchQuery || "").trim().toLowerCase();
        if (qStrSel) picked = picked.filter(q => questionMatchesSearchQuery(q, qStrSel));

        const idxCache = (typeof getQbankIndexCache === "function") ? getQbankIndexCache() : null;
        const { orderMap } = (idxCache && idxCache.treeOrderMap) ? idxCache.treeOrderMap : buildTreeOrderMap();
        const levelOrder = { nb: 1, th: 2, vdt: 3, vdc: 4 };
        return [...picked].sort((a, b) => {
            const pA = getQbankQuestionPart(a), pB = getQbankQuestionPart(b);
            if (pA !== pB) return pA - pB;
            const oA = a.folderId ? (orderMap[a.folderId] ?? 999999) : 999999;
            const oB = b.folderId ? (orderMap[b.folderId] ?? 999999) : 999999;
            if (oA !== oB) return oA - oB;
            const lA = levelOrder[normalizeQbankLevel(a.level)] || 1;
            const lB = levelOrder[normalizeQbankLevel(b.level)] || 1;
            if (lA !== lB) return lA - lB;
            return (Number(a.matrixSeq || a.origIndex) || 0) - (Number(b.matrixSeq || b.origIndex) || 0);
        });
    }

    let list = getScopeQuestionsForMatrix();
    if (qbankState.activeFilter.part) list = list.filter(q => getQbankQuestionPart(q) === qbankState.activeFilter.part);
    if (qbankState.activeFilter.level) {
        const filterLvl = normalizeQbankLevel(qbankState.activeFilter.level);
        list = list.filter(q => normalizeQbankLevel(q.level) === filterLvl);
    }
    const qStr = (qbankState.searchQuery || "").trim().toLowerCase();
    if (qStr) {
        list = list.filter(q => questionMatchesSearchQuery(q, qStr));
    }
    const assigned = [];
    const unassigned = [];
    for (let i = 0; i < list.length; i++) {
        const q = list[i];
        if (!q) continue;
        if (q.folderId && q.matrixId) assigned.push(q);
        else unassigned.push(q);
    }
    if (unassigned.length > 1) {
        unassigned.sort((a, b) => (Number(a.origIndex) || 0) - (Number(b.origIndex) || 0));
    }
    return [...sortAssignedQuestionsArray(assigned), ...unassigned];
}

function buildFullFolderPathString(folderId, fallbackName) {
    if (folderId && typeof getFolderPathNodes === "function") {
        const nodes = getFolderPathNodes(folderId);
        if (Array.isArray(nodes) && nodes.length > 0) {
            return nodes.map(n => String(n.name || "").trim()).filter(Boolean).join("\\");
        }
    }
    return String(fallbackName || "").trim();
}

function updateQbankMatrixStats() {
    const bar = document.getElementById("qbank-matrix-bar");
    const pathTextEl = document.getElementById("qbank-mid-path-text");
    const viewingCountEl = document.getElementById("qbank-mid-viewing-count");
    const showAllInlineBtn = document.getElementById("btn-qbank-show-all-inline");

    const nav = qbankState.pendingNav || { mode: "none", khoId: null, examId: null };
    let scopedQuestions = qbankState.onlyShowSelected
        ? (qbankState.rawQuestions || []).filter(q => q && qbankState.selectedQuestionIds && qbankState.selectedQuestionIds.has(String(q.id)))
        : getScopeQuestionsForMatrix();

    const qStr = (qbankState.searchQuery || "").trim().toLowerCase();
    if (qStr) {
        scopedQuestions = scopedQuestions.filter(q => questionMatchesSearchQuery(q, qStr));
    }

    const stats = { 1: { nb: 0, th: 0, vdt: 0, vdc: 0 }, 2: { nb: 0, th: 0, vdt: 0, vdc: 0 }, 3: { nb: 0, th: 0, vdt: 0, vdc: 0 }, 4: { nb: 0, th: 0, vdt: 0, vdc: 0 } };
    let total = 0;
    let filteredTotal = 0;
    const filterPart = qbankState.activeFilter.part;
    const filterLvl = qbankState.activeFilter.level ? normalizeQbankLevel(qbankState.activeFilter.level) : null;

    for (let i = 0; i < scopedQuestions.length; i++) {
        const q = scopedQuestions[i];
        const p = getQbankQuestionPart(q);
        const lvl = normalizeQbankLevel(q.level);
        if (stats[p] && stats[p][lvl] !== undefined) {
            stats[p][lvl]++;
            total++;
            if ((!filterPart || p === filterPart) && (!filterLvl || lvl === filterLvl)) {
                filteredTotal++;
            }
        }
    }

    const filterLabels = [];
    if (qbankState.onlyShowSelected) {
        filterLabels.push(`Chỉ xem câu đã chọn (${qbankState.selectedQuestionIds ? qbankState.selectedQuestionIds.size : 0})`);
    } else if (qbankState.activeFilter.folderId || qbankState.activeFilter.folderName) {
        const fullPath = buildFullFolderPathString(qbankState.activeFilter.folderId, qbankState.activeFilter.folderName);
        filterLabels.push(`Thư mục: ${fullPath}`);
    } else if (nav.mode === "root") {
        filterLabels.push("Kho chờ xếp (4 kho)");
    } else if (nav.mode === "kho" && nav.khoId) {
        filterLabels.push(getPendingKhoMeta(nav.khoId).name);
    } else if (nav.mode === "exam" && nav.examId) {
        const ex = (qbankState.pendingExams || []).find(e => e.id === nav.examId);
        filterLabels.push(`Đề: ${ex ? ex.title : "Đang chọn"}`);
    } else if (qbankState.hideAssigned) {
        filterLabels.push("Đang ẩn câu đã xếp");
    } else if (qbankState.assignMode) {
        filterLabels.push("Chế độ Xếp câu (Đã đánh ID ở trên • Chưa xếp ở dưới)");
    }

    if (!qbankState.onlyShowSelected && qbankState.hideAssigned && (nav.mode !== "none" || qbankState.activeFilter.folderName)) {
        filterLabels.push("Đang ẩn đã xếp");
    }
    if (qbankState.activeFilter.part) filterLabels.push(`Phần ${qbankState.activeFilter.part}`);
    if (qbankState.activeFilter.level) filterLabels.push(`Mức: ${getQbankLevelLabel(qbankState.activeFilter.level)}`);
    if (qStr) filterLabels.push(`Từ khóa: "${qbankState.searchQuery.trim()}"`);

    if (pathTextEl) {
        if (filterLabels.length > 0) {
            pathTextEl.innerHTML = `Đang xem: <b>${escapeQbankHtml(filterLabels.join(" • "))}</b>`;
        } else {
            pathTextEl.innerHTML = `Đang xem: <b>Tất cả ngân hàng</b>`;
        }
    }
    if (viewingCountEl) {
        viewingCountEl.textContent = `Đang xem: ${filteredTotal} câu`;
    }
    if (showAllInlineBtn) {
        showAllInlineBtn.style.display = (filterLabels.length > 0) ? "inline-flex" : "none";
    }

    if (!bar) return;
    if ((qbankState.rawQuestions || []).length === 0 && nav.mode === "none") {
        bar.innerHTML = `<span style="color:#64748b; font-style:italic;">Bấm "Upload file JSON đề" (chọn 1 trong 4 kho) hoặc bấm "🏦 Chuyển ngân hàng đề" trên lớp để xem ma trận thống kê 4 mức độ</span>`;
        return;
    }

    let html = "";
    [1, 2, 3, 4].forEach(p => {
        const s = stats[p], sumP = s.nb + s.th + s.vdt + s.vdc;
        if (sumP > 0 || total === 0) {
            const isPartAct = (qbankState.activeFilter.part === p && !qbankState.activeFilter.level);
            html += `<div class="matrix-group ${isPartAct ? "active-filter" : ""}" onclick="filterByGlobalPart(${p})"><span class="matrix-title">Phần ${p} (${sumP})</span><div class="matrix-row"><span class="stat-pill nb ${qbankState.activeFilter.part === p && qbankState.activeFilter.level === "nb" ? "active-filter" : ""}" onclick="event.stopPropagation(); filterByGlobalCell(${p}, 'nb')">NB: ${s.nb}</span><span class="stat-pill th ${qbankState.activeFilter.part === p && qbankState.activeFilter.level === "th" ? "active-filter" : ""}" onclick="event.stopPropagation(); filterByGlobalCell(${p}, 'th')">TH: ${s.th}</span><span class="stat-pill vdt ${qbankState.activeFilter.part === p && qbankState.activeFilter.level === "vdt" ? "active-filter" : ""}" onclick="event.stopPropagation(); filterByGlobalCell(${p}, 'vdt')">VD: ${s.vdt}</span><span class="stat-pill vdc ${qbankState.activeFilter.part === p && qbankState.activeFilter.level === "vdc" ? "active-filter" : ""}" onclick="event.stopPropagation(); filterByGlobalCell(${p}, 'vdc')">VDC: ${s.vdc}</span></div></div>`;
        }
    });

    bar.innerHTML = html || `<span style="color:#64748b; font-style:italic;">Không có dữ liệu phân bố Phần 1..4 trong phạm vi này</span>`;
}

function filterByGlobalPart(p) {
    if (qbankState.activeFilter.part === p && !qbankState.activeFilter.level) qbankState.activeFilter.part = null;
    else { qbankState.activeFilter.part = p; qbankState.activeFilter.level = null; }
    qbankState.currentMidPage = 1;
    (window.renderQbankQuestions || renderQbankQuestions)({ folderNavOnly: true });
    updateQbankMatrixStats();
}

function filterByGlobalCell(p, lvl) {
    if (qbankState.activeFilter.part === p && qbankState.activeFilter.level === lvl) { qbankState.activeFilter.part = null; qbankState.activeFilter.level = null; }
    else { qbankState.activeFilter.part = p; qbankState.activeFilter.level = lvl; }
    qbankState.currentMidPage = 1;
    (window.renderQbankQuestions || renderQbankQuestions)({ folderNavOnly: true });
    updateQbankMatrixStats();
}

function buildPendingNavBarHtml(mode, khoId, examId) {
    const khoMeta = khoId ? getPendingKhoMeta(khoId) : null;
    const ex = examId ? (qbankState.pendingExams || []).find(e => e.id === examId) : null;
    const safeKhoId = safeQbankJsArg(khoId || "");

    let crumbsHtml = "";
    let rightActionsHtml = "";

    if (mode === "root") {
        crumbsHtml = `<span class="qbank-pending-crumb-current">🏠 Thư mục gốc (4 Kho chờ xếp)</span>`;
        rightActionsHtml = `
            <button type="button" class="btn-qbank-nav-mini" onclick="exitPendingBrowserToAll(event)" title="Quay về xem toàn bộ câu hỏi trong ngân hàng">📋 Xem tất cả ngân hàng</button>
        `;
    } else if (mode === "kho" && khoMeta) {
        crumbsHtml = `
            <button type="button" class="qbank-pending-crumb-link" onclick="openPendingRootFolder(event)">🏠 Thư mục gốc</button>
            <span class="qbank-pending-crumb-sep">›</span>
            <span class="qbank-pending-crumb-current" style="color:${khoMeta.color};">${khoMeta.icon} ${escapeQbankHtml(khoMeta.name)}</span>
        `;
        rightActionsHtml = `
            <button type="button" class="btn-qbank-nav-mini is-primary" onclick="triggerDirectKhoFileUpload('${safeKhoId}', event)">📥 Chọn file tải lên kho này</button>
        `;
    } else if (mode === "exam" && ex) {
        const km = getPendingKhoMeta(ex.khoId);
        const visibleCount = getFilteredAndSortedQuestions().length;
        const exTimeStr = formatPendingExamDateTime(ex.createdAt || (typeof extractTimestampFromExamId === "function" ? extractTimestampFromExamId(ex.id) : 0));
        crumbsHtml = `
            <button type="button" class="qbank-pending-crumb-link" onclick="openPendingRootFolder(event)">🏠 Gốc</button>
            <span class="qbank-pending-crumb-sep">›</span>
            <button type="button" class="qbank-pending-crumb-link" style="color:${km.color};" onclick="openPendingKhoFolder('${safeQbankJsArg(km.id)}', event)">${km.icon} ${escapeQbankHtml(km.shortName)}</button>
            <span class="qbank-pending-crumb-sep">›</span>
            <span class="qbank-pending-crumb-current" title="${escapeQbankAttr(ex.title + (exTimeStr ? ` (Upload: ${exTimeStr})` : ""))}">📄 ${escapeQbankHtml(ex.title)}${exTimeStr ? ` <small style="font-weight:700; color:#1d4ed8;">(${escapeQbankHtml(exTimeStr)})</small>` : ""}</span>
        `;
        rightActionsHtml = `
            <button type="button" class="btn-qbank-nav-mini is-select" onclick="selectAllQuestionsInActivePendingExam(true)">☑️ Chọn hết (${visibleCount})</button>
            <button type="button" class="btn-qbank-nav-mini" onclick="selectAllQuestionsInActivePendingExam(false)">⬜ Bỏ chọn</button>
        `;
    }

    return `
        <div class="qbank-pending-nav-bar">
            <div class="qbank-pending-nav-left">
                <button type="button" class="btn-qbank-back" onclick="navigatePendingBack(event)" title="Quay lại thư mục trước đó">← Back</button>
                <div class="qbank-pending-breadcrumb">${crumbsHtml}</div>
            </div>
            <div class="qbank-pending-nav-actions">${rightActionsHtml}</div>
        </div>
    `;
}

function renderPendingRootView(container) {
    const statsMap = getAllKhoPendingStatsMap();
    const cardsHtml = QBANK_PENDING_KHOS.map(kho => {
        const st = statsMap[kho.id] || { examCount: 0, unassigned: 0, assigned: 0 };
        return `
            <div class="qbank-kho-folder-card" style="--kho-color:${kho.color}; --kho-bg:${kho.bg}; --kho-border:${kho.border};" onclick="openPendingKhoFolder('${safeQbankJsArg(kho.id)}', event)">
                <div class="qbank-kho-card-top">
                    <span class="qbank-kho-card-icon">${kho.icon}</span>
                    <div class="qbank-kho-card-title">
                        <b>${escapeQbankHtml(kho.name)}</b>
                        <small>Nhấp để mở thư mục &amp; tải đề JSON</small>
                    </div>
                </div>
                <div class="qbank-kho-card-stats">
                    <span class="kho-stat-pill is-exams">📑 ${st.examCount} đề</span>
                    <span class="kho-stat-pill ${st.unassigned > 0 ? "is-pending" : "is-done"}">📥 Chờ xếp: ${st.unassigned}</span>
                    <span class="kho-stat-pill is-assigned">✅ Đã xếp: ${st.assigned}</span>
                </div>
            </div>
        `;
    }).join("");

    container.innerHTML = `
        ${buildPendingNavBarHtml("root", null, null)}
        <div class="qbank-kho-root-grid">${cardsHtml}</div>
    `;
}

function renderPendingKhoView(container, khoId) {
    const khoMeta = getPendingKhoMeta(khoId);
    const safeKhoId = safeQbankJsArg(khoId);
    const examsInKho = (qbankState.pendingExams || []).filter(e => e.khoId === khoId);

    const idxCache = (typeof getQbankIndexCache === "function") ? getQbankIndexCache() : null;
    const examStatsMap = (idxCache && idxCache.examStats) ? idxCache.examStats : (() => {
        const m = new Map();
        examsInKho.forEach(ex => m.set(String(ex.id), { total: 0, assigned: 0 }));
        const rawQ = qbankState.rawQuestions || [];
        for (let i = 0; i < rawQ.length; i++) {
            const q = rawQ[i];
            if (!q || !q.pendingExamId) continue;
            const st = m.get(String(q.pendingExamId));
            if (st) { st.total++; if (q.folderId) st.assigned++; }
        }
        return m;
    })();

    let listHtml = "";
    if (examsInKho.length === 0) {
        listHtml = `
            <div class="qbank-kho-empty-box">
                <div style="font-size:32px; margin-bottom:6px;">${khoMeta.icon}</div>
                <b>${escapeQbankHtml(khoMeta.name)} hiện chưa có đề nào</b>
                <p>Hãy kéo thả file <b>.json / .js / .txt</b> vào khung phía trên hoặc bấm <b>📥 Chọn file tải lên kho này</b> (hoặc dùng nút <b>🏦 Chuyển ngân hàng đề</b> ở ngoài các lớp).</p>
            </div>
        `;
    } else {
        listHtml = `<div class="qbank-pending-exam-list">` + examsInKho.map((ex, idx) => {
            const st = examStatsMap.get(String(ex.id)) || { total: 0, assigned: 0 };
            const total = st.total;
            const assigned = st.assigned;
            const unassigned = total - assigned;
            const isDone = (total > 0 && unassigned === 0);
            const safeExamId = safeQbankJsArg(ex.id);
            const isFirst = (idx === 0);
            const isLast = (idx === examsInKho.length - 1);

            const tsVal = ex.createdAt || (typeof extractTimestampFromExamId === "function" ? extractTimestampFromExamId(ex.id) : 0);
            const timeStr = formatPendingExamDateTime(tsVal);
            const timeBadgeHtml = timeStr
                ? `<span class="qbank-pending-time-pill" style="display:inline-flex; align-items:center; gap:3px; padding:1px 7px; border-radius:999px; background:#eff6ff; color:#1d4ed8; border:1px solid #bfdbfe; font-size:10.5px; font-weight:800;" title="Giờ, ngày tháng đã đưa đề lên kho">🕒 ${escapeQbankHtml(timeStr)}</span>`
                : `<span class="qbank-pending-time-pill" style="display:inline-flex; align-items:center; gap:3px; padding:1px 7px; border-radius:999px; background:#f8fafc; color:#64748b; border:1px solid #cbd5e1; font-size:10px; font-weight:700;">🕒 Chưa ghi ngày</span>`;

            const statusPill = isDone
                ? `<span class="qbank-pending-progress-pill is-done">✅ Xếp xong 100%</span>`
                : `<span class="qbank-pending-progress-pill is-pending">📥 Chờ xếp: ${unassigned} câu</span>`;

            return `
                <div class="qbank-pending-exam-card ${isDone ? "is-completed" : ""}" id="pending-exam-card-${escapeQbankAttr(ex.id)}">
                    <div class="qbank-pending-exam-main" onclick="openPendingExamDetail('${safeExamId}', event)" title="Nhấp vào tên đề để xòe ra toàn bộ câu hỏi của đề này">
                        <span class="qbank-pending-exam-icon">${isDone ? "✅" : "📄"}</span>
                        <div class="qbank-pending-exam-info">
                            <div class="qbank-pending-exam-title">${escapeQbankHtml(ex.title)}</div>
                            <div class="qbank-pending-exam-meta">
                                ${statusPill}
                                ${timeBadgeHtml}
                                <span class="qbank-pending-count-text">Chờ xếp: <b>${unassigned}</b> • Đã xếp: <b style="color:#16a34a;">${assigned}</b> / Tổng: <b>${total}</b> câu</span>
                            </div>
                        </div>
                    </div>
                    <div class="qbank-pending-exam-actions" onclick="event.stopPropagation()">
                        <button type="button" class="btn-pending-exam-act btn-act-move-up" ${isFirst ? "disabled" : ""} onclick="movePendingExamOrder('${safeExamId}', -1, event)" title="Đưa đề lên trên">▲</button>
                        <button type="button" class="btn-pending-exam-act btn-act-move-down" ${isLast ? "disabled" : ""} onclick="movePendingExamOrder('${safeExamId}', 1, event)" title="Đưa đề xuống dưới">▼</button>
                        <button type="button" class="btn-pending-exam-act btn-act-transfer" onclick="openMovePendingExamKhoModal('${safeExamId}', event)" title="Chuyển đề này sang kho lớp khác">🔄 Chuyển lớp</button>
                        <button type="button" class="btn-pending-exam-act btn-act-rename" onclick="renamePendingExam('${safeExamId}', event)" title="Đổi tên đề">✏️ Đổi tên</button>
                        <button type="button" class="btn-pending-exam-act btn-act-delete" onclick="deletePendingExam('${safeExamId}', event)" title="Xóa vỏ đề & các câu chưa xếp (giữ 100% câu đã xếp)">🗑️ Xóa</button>
                    </div>
                </div>
            `;
        }).join("") + `</div>`;
    }

    container.innerHTML = `
        ${buildPendingNavBarHtml("kho", khoId, null)}
        <div class="qbank-kho-dropzone" style="--kho-color:${khoMeta.color}; --kho-bg:${khoMeta.bg}; --kho-border:${khoMeta.border};"
             ondragover="handleKhoDropZoneDragOver(event)"
             ondragleave="handleKhoDropZoneDragLeave(event)"
             ondrop="handleKhoDropZoneDrop(event, '${safeKhoId}')"
             onclick="triggerDirectKhoFileUpload('${safeKhoId}', event)">
            <div class="qbank-kho-dropzone-left">
                <span style="font-size:22px;">${khoMeta.icon}</span>
                <div>
                    <b>Tải đề thi vào ${escapeQbankHtml(khoMeta.name)}</b>
                    <small>Kéo thả nhiều file <b>.json / .js / .txt</b> vào đây hoặc bấm chọn file (đề mới tự xếp lên trên cùng)</small>
                </div>
            </div>
            <button type="button" class="btn-qbank btn-qbank-primary" style="flex-shrink:0;" onclick="event.stopPropagation(); triggerDirectKhoFileUpload('${safeKhoId}', event)">📥 Chọn file tải lên</button>
        </div>
        ${listHtml}
    `;
}

// ============================================================================
// 6.5. NHÃN ID MÃ HÓA Ở TIÊU ĐỀ CÂU HỎI & NÚT "🖼️ Chi tiết ảnh" Ở KHUNG ẢNH
// ============================================================================
function copyEncodedQuestionIdFallback(qId) {
    const q = (qbankState.rawQuestions || []).find(x => x && String(x.id) === String(qId));
    const val = (q && q.id) ? String(q.id) : String(qId || "");
    if (!val) return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(val).then(() => {
            showQbankToast(`📋 Đã copy ID mã hóa: ${val}`, "success");
        }).catch(() => {});
    }
}

function buildHeaderDriveStatusBadgeHtml(q, imgUrl, safeQId, badgePrefix = "qbank") {
    if (!q) return "";
    const attrQId = escapeQbankAttr(q.id);
    const hdrBadgeId = `hdr-drive-badge-${badgePrefix}-${attrQId}`;

    if (q._driveBackingUp) {
        return `<span id="${hdrBadgeId}" class="qb-hdr-drive-badge is-saving" title="Đang tự động sao lưu ngầm ảnh câu này lên Google Drive 5TB...">⏳ Đang lưu lên Drive...</span>`;
    }

    if (q._driveSaveFailed) {
        return `<button type="button" id="${hdrBadgeId}" class="qb-hdr-drive-badge is-failed" onclick="event.stopPropagation(); backupSingleQbankImageToDrive('${safeQId}')" title="Sao lưu ngầm tự động gặp lỗi mạng. Bấm để thử lưu lại ngay lên Google Drive!">⚠️ Lỗi lưu Drive (Bấm thử lại)</button>`;
    }

    const encodedId = String(q.id || "");
    const pNum = getQbankQuestionPart(q);
    const lvlText = getQbankLevelLabel(q.level || "nb");
    const idParts = [`ID ${encodedId}`];
    if (q.folderName) idParts.push(q.folderName);
    idParts.push(`Phần ${pNum}`);
    idParts.push(lvlText);
    const displayEncodedLabel = idParts.join("\\");

    const lockPart = q.imageLockId ? ` • Khóa ảnh: ${q.imageLockId}` : "";
    const matrixPart = q.matrixId ? ` • Ma trận: ${q.matrixId}` : "";
    const tip = `${displayEncodedLabel}${lockPart}${matrixPart}\n(Bấm để sao chép ID)`;
    const copyFn = (typeof window.copyEncodedQuestionId === "function") ? "copyEncodedQuestionId" : "copyEncodedQuestionIdFallback";
    return `<span id="${hdrBadgeId}" class="qb-hdr-encoded-id-badge" style="display:inline-flex; align-items:center; gap:4px; padding:1.5px 7px; border-radius:6px; font-size:10.5px; font-weight:800; font-family:Consolas,monospace; background:#f1f5f9; color:#334155; border:1px solid #cbd5e1; cursor:pointer;" onclick="event.stopPropagation(); ${copyFn}('${safeQId}')" title="${escapeQbankAttr(tip)}">${escapeQbankHtml(displayEncodedLabel)}</span>`;
}

function buildDriveBackupBadgeHtml(q, imgUrl, safeQId, badgePrefix = "qbank") {
    const badgeId = `drive-badge-${badgePrefix}-${escapeQbankAttr(q.id)}`;
    if (q._driveBackingUp) {
        return `<span id="${badgeId}" class="btn-qbank-img btn-drive-saving-status" title="Đang tự động lưu ảnh lên Google Drive 5TB...">⏳ Đang lưu Drive...</span>`;
    }

    const isBackedUp = (typeof window.isQuestionImageBackedUpOnDrive === "function")
        ? window.isQuestionImageBackedUpOnDrive(q)
        : Boolean(q.imageDriveFileId || q.imageBackupUrl || (q.imageDrivePath && q.imageDriveFilename));

    if (isBackedUp) {
        return `<span id="${badgeId}" class="btn-qbank-img btn-drive-saved-status js-drive-path-trigger"
            onmouseenter="if(typeof showQuestionDrivePathPopover==='function') showQuestionDrivePathPopover(this, '${safeQId}', false, event)"
            onmouseleave="if(typeof scheduleHideDrivePathPopover==='function') scheduleHideDrivePathPopover(260)"
            onclick="if(typeof showQuestionDrivePathPopover==='function'){ showQuestionDrivePathPopover(this, '${safeQId}', true, event); } else { showDriveSavedInfoToast('${safeQId}'); }"
            title="Di chuột hoặc bấm để xem chi tiết link Cloudinary, link Drive và mở thư mục chứa ảnh">🖼️ Chi tiết ảnh</span>`;
    }

    if (imgUrl) {
        return `<button type="button" id="${badgeId}" class="btn-qbank-img" style="background:#fef3c7; color:#b45309; border:1px solid #fcd34d;" onclick="backupSingleQbankImageToDrive('${safeQId}')" title="Câu này mới có link ngoài (Cloudinary/ImgBB/Web). Bấm để lưu dự phòng lên Google Drive 5TB!">☁️ Lưu Drive</button>`;
    }
    return "";
}

function showDriveSavedInfoToast(qId) {
    const q = (qbankState.rawQuestions || []).find(x => x && String(x.id) === String(qId));
    if (!q) return;
    showQbankToast(`✅ Ảnh đã được sao lưu trên Drive: ${q.imageDriveFilename || q.imageDriveFileId || "An toàn"}`, "success");
}

function updateCardDriveBadgeInDOM(qId, qObj) {
    if (!qObj) return;
    const safeQId = safeQbankJsArg(qId);
    const imgUrl = resolveQbankImageUrl(qObj, qbankState.imagesMap);
    const buildDriveBadge = (typeof window.buildDriveBackupBadgeHtml === "function") ? window.buildDriveBackupBadgeHtml : buildDriveBackupBadgeHtml;
    const buildHdrBadge = (typeof window.buildHeaderDriveStatusBadgeHtml === "function") ? window.buildHeaderDriveStatusBadgeHtml : buildHeaderDriveStatusBadgeHtml;

    const targets = [
        { prefix: "qbank", zoneId: `zone-qbank-${qId}` },
        { prefix: "qbpreview", zoneId: `zone-qbpreview-${qId}` }
    ];

    targets.forEach(({ prefix, zoneId }) => {
        const newBadgeHtml = buildDriveBadge(qObj, imgUrl, safeQId, prefix);
        const existingBadge = document.getElementById(`drive-badge-${prefix}-${qId}`);
        if (newBadgeHtml) {
            if (existingBadge) {
                const temp = document.createElement("div");
                temp.innerHTML = newBadgeHtml;
                if (temp.firstElementChild) existingBadge.replaceWith(temp.firstElementChild);
            } else {
                const zone = document.getElementById(zoneId);
                if (zone) {
                    const temp = document.createElement("div");
                    temp.innerHTML = newBadgeHtml;
                    const statusSpan = document.getElementById(`status-${prefix}-${qId}`);
                    if (temp.firstElementChild) {
                        if (statusSpan && statusSpan.parentNode === zone) zone.insertBefore(temp.firstElementChild, statusSpan);
                        else zone.appendChild(temp.firstElementChild);
                    }
                }
            }
        } else if (existingBadge) {
            existingBadge.remove();
        }

        const newHdrHtml = buildHdrBadge(qObj, imgUrl, safeQId, prefix);
        const existingHdrBadge = document.getElementById(`hdr-drive-badge-${prefix}-${qId}`);
        if (existingHdrBadge && newHdrHtml) {
            const tempHdr = document.createElement("div");
            tempHdr.innerHTML = newHdrHtml;
            if (tempHdr.firstElementChild) existingHdrBadge.replaceWith(tempHdr.firstElementChild);
        }

        if (typeof window.updateQuestionImageSourceBadgeInDOM === "function") {
            window.updateQuestionImageSourceBadgeInDOM(qId, qObj, prefix, imgUrl);
        }
    });
}

function syncDriveMetadataToAllActiveStores(qId, sourceQ) {
    if (!sourceQ) return;
    const idStr = String(qId);
    const fields = [
        "imageUrl",
        "imageCloudinaryUrl",
        "imageImgbbUrl",
        "imageKey",
        "imageBackupUrl",
        "imageDriveFileId",
        "imageDriveUrl",
        "imageDriveFolderUrl",
        "imageDrivePath",
        "imageDriveFilename",
        "imageBackedUpAt",
        "imageLockId",
        "_imgLocked",
        "preferredImageSource",
        "imageZoom"
    ];

    const copyFieldsInto = (targetQ) => {
        if (!targetQ || targetQ === sourceQ) return;
        fields.forEach(f => {
            if (sourceQ[f] !== undefined) targetQ[f] = sourceQ[f];
            else delete targetQ[f];
        });
        if (sourceQ.imageSources && typeof sourceQ.imageSources === "object") {
            targetQ.imageSources = { ...sourceQ.imageSources };
        } else {
            delete targetQ.imageSources;
        }
        if (sourceQ._isReplacingImage) targetQ._isReplacingImage = true;
        else delete targetQ._isReplacingImage;
    };

    const qInBank = (qbankState.rawQuestions || []).find(x => x && String(x.id) === idStr);
    if (qInBank && qInBank !== sourceQ) {
        copyFieldsInto(qInBank);
    }
    if (typeof qbankMidEditState !== "undefined" && Array.isArray(qbankMidEditState.questions)) {
        const qInMid = qbankMidEditState.questions.find(x => x && String(x.id) === idStr);
        if (qInMid && qInMid !== sourceQ) {
            copyFieldsInto(qInMid);
        }
    }
    if (typeof rebuildQbankImagesBackupMap === "function") {
        rebuildQbankImagesBackupMap();
    }
    const idxCache = (typeof getQbankIndexCache === "function") ? getQbankIndexCache() : null;
    if (idxCache) idxCache.imageStatsCache = null;
}

function dismissQBankWaitingBox(qId, event) {
    if (event) { event.preventDefault(); event.stopPropagation(); }
    const q = (qbankState.rawQuestions || []).find(x => x && String(x.id) === String(qId));
    if (!q) return;
    q.needsImage = false;
    q.needsImageDismissed = true;
    saveQbankDraftState(false);
    (window.renderQbankQuestions || renderQbankQuestions)({ folderNavOnly: true });
    showQbankToast("👌 Đã ẩn khung chờ ảnh cho câu này.", "info");
}

function renderQbankCardHtml(q, idx) {
    ensureWaitingImageBoxStyleInDOM();
    const letters = ["A", "B", "C", "D"];
    const isChecked = qbankState.selectedQuestionIds.has(String(q.id));
    const p = getQbankQuestionPart(q), levelText = getQbankLevelLabel(q.level || "nb");
    const isAssigned = Boolean(q.folderId && q.matrixId);
    const displayIdText = isAssigned ? q.matrixId : `Câu ${q.origIndex || (idx + 1)} • Chưa xếp`;
    const imgKey = String(q.imageKey || `img_q_${q.id}`).replace(/'/g, "");
    const imgUrl = resolveQbankImageUrl(q, qbankState.imagesMap);
    const safeQId = safeQbankJsArg(q.id);
    const hasAnyImgOrDrive = Boolean(imgUrl || q.imageDriveFileId || q.imageBackupUrl || (q.imageDrivePath && q.imageDriveFilename));
    const needsImageWaitingBox = Boolean(
        !imgUrl &&
        !q.needsImageDismissed &&
        (q.needsImage === true || /\[CÂU NÀY CÓ ẢNH/i.test(q.question || ""))
    );

    const buildDriveBadge = (typeof window.buildDriveBackupBadgeHtml === "function") ? window.buildDriveBackupBadgeHtml : buildDriveBackupBadgeHtml;
    const buildHdrBadge = (typeof window.buildHeaderDriveStatusBadgeHtml === "function") ? window.buildHeaderDriveStatusBadgeHtml : buildHeaderDriveStatusBadgeHtml;

    const driveBadgeHtml = buildDriveBadge(q, imgUrl, safeQId, "qbank");
    const headerDriveBadgeHtml = buildHdrBadge(q, imgUrl, safeQId, "qbank");
    const sourceBadgeHtml = (typeof window.buildQbankImageSourceBadgeHtml === "function")
        ? window.buildQbankImageSourceBadgeHtml(q, imgUrl, "qbank")
        : "";

    const imageDisplayHtml = imgUrl
        ? `<div style="text-align:center; margin:4px 0;"><div class="qb-img-outer-wrap"><img id="qbank-img-el-${escapeQbankAttr(q.id)}" src="${escapeQbankAttr(imgUrl)}" loading="lazy" onerror="handleQbankImgError(this, '${safeQId}')" style="max-height:140px; border-radius:6px; border:1px solid #cbd5e1;" alt="Hình minh họa">${sourceBadgeHtml}</div></div>`
        : (needsImageWaitingBox
            ? `<div class="qb-img-waiting-box" id="qb-waiting-box-${escapeQbankAttr(q.id)}" onclick="triggerQBankPaste('${safeQId}', '${safeQbankJsArg(imgKey)}')" title="Câu này cần ảnh minh họa — Bấm vào khung màu này rồi nhấn Ctrl+V để dán ảnh (hoặc bấm 📁 Tệp ở trên)">
                   <div class="qb-img-waiting-left">
                       <span class="qb-img-waiting-icon">🖼️</span>
                       <div>
                           <div class="qb-img-waiting-title">KHUNG CHỜ ẢNH — CÂU NÀY CÓ HÌNH MINH HỌA</div>
                           <div class="qb-img-waiting-sub">Bấm vào đây rồi nhấn <b>Ctrl + V</b> (hoặc bấm <b>📁 Tệp</b>) — Khung này sẽ tự mất khi có ảnh</div>
                       </div>
                   </div>
                   <button type="button" class="qb-img-waiting-dismiss" onclick="dismissQBankWaitingBox('${safeQId}', event)" title="Ẩn khung chờ nếu câu này không cần ảnh">✕ Bỏ khung</button>
               </div>`
            : "");

    const uploaderHtml = `
        <div class="qbank-img-tool-zone" id="zone-qbank-${escapeQbankAttr(q.id)}" tabindex="0" title="Bấm vào đây rồi ấn Ctrl+V để dán ảnh" style="display:flex; align-items:center; flex-wrap:wrap; gap:5px; background:#f8fafc; padding:3px 6px; border-radius:5px; border:1px dashed #cbd5e1; margin-top:4px;">
            <span style="font-size:10.5px; font-weight:800; color:#475569;">🖼️ Ảnh:</span>
            <button type="button" class="btn-qbank-img" onclick="triggerQBankPaste('${safeQId}', '${safeQbankJsArg(imgKey)}')">📋 Dán (Ctrl+V)</button>
            <input type="file" id="file-qbank-${escapeQbankAttr(q.id)}" accept="image/*" style="display:none;" onchange="handleQBankImgSelect(this, '${safeQId}', '${safeQbankJsArg(imgKey)}')">
            <button type="button" class="btn-qbank-img" style="background:#f1f5f9; color:#475569; border:1px solid #cbd5e1;" onclick="triggerQBankFileSelect('${safeQId}')" title="Chọn tệp ảnh mới để chèn hoặc ghi đè ảnh hiện có (cập nhật ngay lên Cloudinary & Google Drive)">📁 Tệp</button>
            ${driveBadgeHtml}
            ${hasAnyImgOrDrive ? `<button type="button" class="btn-qbank-img" style="background:#fee2e2; color:#dc2626;" onclick="deleteQBankImg('${safeQId}', '${safeQbankJsArg(imgKey)}')">🗑 Xóa</button>` : ""}
            <span id="status-qbank-${escapeQbankAttr(q.id)}" style="font-size:10px; font-weight:800; margin-left:auto;"></span>
        </div>
        ${imageDisplayHtml}
    `;

    let contentDetailsHtml = "";
    if (p === 1 && Array.isArray(q.options)) {
        let correctIdx = typeof q.correct === "number" ? q.correct : letters.indexOf(String(q.correct || "A").trim().toUpperCase());
        contentDetailsHtml = `<div class="qbank-options-preview">${q.options.map((opt, oIdx) => `<div class="qbank-opt-item ${oIdx === correctIdx ? "is-correct" : ""}"><span class="qbank-opt-circle">${letters[oIdx] || ""}</span><span>${opt} ${oIdx === correctIdx ? "<b>✓</b>" : ""}</span></div>`).join("")}</div>`;
    } else if (p === 2 && Array.isArray(q.statements)) {
        contentDetailsHtml = `<div style="margin:4px 0; background:#f8fafc; border:1px solid #e2e8f0; border-radius:5px; padding:4px 6px;">${q.statements.map(st => { const isTrue = (st.correct === true || String(st.correct).toLowerCase() === "đúng" || String(st.correct).toLowerCase() === "true"); return `<div style="font-size:11.5px; margin-bottom:2px; display:flex; justify-content:space-between;"><span><b>${st.id})</b> ${st.statement}</span><b style="color:${isTrue ? "#16a34a" : "#dc2626"};">${isTrue ? "🟢 Đúng" : "🔴 Sai"}</b></div>`; }).join("")}</div>`;
    } else {
        contentDetailsHtml = `<div style="margin:4px 0; font-size:11.5px; font-weight:800; color:#0d9488; background:#f0fdfa; padding:3px 6px; border-radius:5px; border:1px solid #99f6e4;">🎯 Đáp số: <span style="color:#0f172a;">${q.correctAnswer !== undefined ? q.correctAnswer : (q.correct || "0")}</span></div>`;
    }

    const explainHtml = q.explanation ? `<div style="font-size:11px; color:#78350f; background:#fffbeb; padding:4px 6px; border-radius:5px; border-left:3px solid #f59e0b; margin-top:4px;">💡 <b>Lời giải:</b> ${q.explanation}</div>` : "";
    const folderTag = q.folderName ? `<span style="font-size:10px; color:#16a34a; background:#dcfce7; padding:1px 5px; border-radius:5px; border:1px solid #bbf7d0;">📁 ${escapeQbankHtml(q.folderName)}</span>` : "";
    const unassignBtnHtml = isAssigned ? `<button type="button" class="btn-soide-mini" style="background:#fff7ed; color:#c2410c; border:1px solid #fdba74;" onclick="unassignQbankQuestion('${safeQId}')">↩️ Bỏ xếp</button>` : "";

    return `
        <div class="qbank-q-card ${isAssigned ? "is-assigned-card" : ""} ${isChecked ? "selected" : ""}" id="qbank-card-${escapeQbankAttr(q.id)}" draggable="true" ondragstart="handleQuestionDragStart(event, '${safeQId}')" ondragend="handleQuestionDragEnd()">
            <div class="qbank-q-header">
                <div style="display:flex; align-items:center; gap:5px; flex-wrap:wrap;">
                    <span class="qbank-q-id-badge ${isAssigned ? "is-assigned" : "is-unassigned"}">${escapeQbankHtml(displayIdText)}</span>
                    ${headerDriveBadgeHtml}
                    <span style="font-size:10.5px; font-weight:800; color:#059669; border:1px solid #10b981; padding:1px 5px; border-radius:5px; background:#ecfdf5;">Phần ${p} • ${levelText}</span>
                    ${folderTag}
                </div>
                <div style="display:flex; align-items:center; gap:5px; flex-wrap:wrap;">
                    <button type="button" class="btn-soide-mini" style="background:#eff6ff; color:#1d4ed8; border:1px solid #93c5fd;" onclick="openQbankMidEditMode('${safeQId}')" title="Mở giao diện Sửa đề chia đôi màn hình ngay tại câu hỏi này (đầy đủ Form, Mã thô, Paste đè/thêm, Upload ảnh, Update)">✏️ Sửa</button>
                    ${unassignBtnHtml}
                    <button type="button" class="btn-soide-mini" style="background:#f1f5f9; color:#0f172a; border:1px solid #cbd5e1;" onclick="promptMoveQuestion('${safeQId}')">🔄 Chuyển</button>
                    <button type="button" class="btn-soide-mini" style="background:#fee2e2; color:#dc2626; border:1px solid #fca5a5;" onclick="deleteQbankQuestion('${safeQId}')">🗑️ Xóa</button>
                    <label style="cursor:pointer; display:flex; align-items:center; gap:4px; font-weight:900; font-size:11.5px; color:#0f172a;"><input type="checkbox" style="width:16px; height:16px; accent-color:#10b981; cursor:pointer;" ${isChecked ? "checked" : ""} onchange="toggleSelectQuestion('${safeQId}', this.checked)"> Chọn</label>
                </div>
            </div>
            <div style="font-size:12.5px; font-weight:600; color:#1e293b; margin-bottom:3px; line-height:1.4;">${qbFormatQuestionText(q.question || "")}</div>
            ${uploaderHtml}${contentDetailsHtml}${explainHtml}
        </div>
    `;
}

function typesetQbankContainerInBatches(container, renderToken) {
    if (!window.MathJax || !MathJax.typesetPromise || !container) return;
    const cards = Array.from(container.querySelectorAll(".qbank-q-card"));
    const BATCH_SIZE = 6;

    if (cards.length <= BATCH_SIZE) {
        requestAnimationFrame(() => {
            if (renderToken !== _qbMidRenderToken) return;
            try { MathJax.typesetPromise([container]).catch(() => {}); } catch (e) {}
        });
        return;
    }

    let cursor = 0;
    const runNextBatch = () => {
        if (renderToken !== _qbMidRenderToken) return;
        const batch = cards.slice(cursor, cursor + BATCH_SIZE);
        if (batch.length === 0) return;
        cursor += BATCH_SIZE;

        try {
            Promise.resolve(MathJax.typesetPromise(batch))
                .catch(() => {})
                .finally(() => {
                    if (renderToken !== _qbMidRenderToken || cursor >= cards.length) return;
                    setTimeout(() => {
                        if (renderToken === _qbMidRenderToken) {
                            requestAnimationFrame(runNextBatch);
                        }
                    }, 0);
                });
        } catch (e) {}
    };

    requestAnimationFrame(runNextBatch);
}

function renderQbankQuestions(options = {}) {
    const renderStart = performance.now();
    ensureWaitingImageBoxStyleInDOM();
    if (options && options.forceRecompute === true) {
        ensureQbankPendingExamsIntegrity();
        recomputeAllMatrixIds();
    } else if (!options || options.folderNavOnly !== true) {
        if (typeof invalidateQbankIndexes === "function") invalidateQbankIndexes();
    }
    renderQbankHeaderAndMidExamTitle();
    ensureQbankMidSearchBarInDOM();
    ensureQbankDriveSyncBannerInDOM();
    applyQbankMidRowsVisibility();
    updateQbankDeleteSelectedButtonUI();
    updateQbankUploadMenuCounts();
    updateAutoBackupButtonUI();

    const container = document.getElementById("qbank-questions-list");
    if (!container) return;

    const currentPageSizeFallback = (typeof getQbankMidPageSize === "function")
        ? getQbankMidPageSize()
        : (qbankState.pageSize || 20);

    const nav = qbankState.pendingNav || { mode: "none", khoId: null, examId: null };
    const hasPartOrLevelFilter = Boolean(qbankState.activeFilter.part || qbankState.activeFilter.level || (qbankState.searchQuery || "").trim());
    if (!qbankState.onlyShowSelected && !qbankState.activeFilter.folderId && !hasPartOrLevelFilter) {
        if (nav.mode === "root") {
            ++_qbMidRenderToken;
            if (window.MathJax && MathJax.typesetClear) { try { MathJax.typesetClear([container]); } catch (e) {} }
            if (typeof renderQbankPaginationFooter === "function") renderQbankPaginationFooter(0, 1, currentPageSizeFallback);
            renderPendingRootView(container);
            const fSec = ((performance.now() - renderStart) / 1000).toFixed(2);
            if (typeof updateQbankLoadStatusBadge === "function") updateQbankLoadStatusBadge({ folderSec: fSec });
            return;
        }
        if (nav.mode === "kho" && nav.khoId) {
            ++_qbMidRenderToken;
            if (window.MathJax && MathJax.typesetClear) { try { MathJax.typesetClear([container]); } catch (e) {} }
            if (typeof renderQbankPaginationFooter === "function") renderQbankPaginationFooter(0, 1, currentPageSizeFallback);
            renderPendingKhoView(container, nav.khoId);
            const fSec = ((performance.now() - renderStart) / 1000).toFixed(2);
            if (typeof updateQbankLoadStatusBadge === "function") updateQbankLoadStatusBadge({ folderSec: fSec });
            return;
        }
    }

    const questions = getFilteredAndSortedQuestions();
    const topPendingNavHtml = (!qbankState.onlyShowSelected && !qbankState.activeFilter.folderId && (nav.mode === "exam" || (hasPartOrLevelFilter && (nav.mode === "root" || nav.mode === "kho"))))
        ? buildPendingNavBarHtml(nav.mode, nav.khoId, nav.examId)
        : "";

    if (window.MathJax && MathJax.typesetClear) {
        try { MathJax.typesetClear([container]); } catch (e) {}
    }

    if (questions.length === 0) {
        ++_qbMidRenderToken;
        if (typeof renderQbankPaginationFooter === "function") renderQbankPaginationFooter(0, 1, currentPageSizeFallback);

        const isCloudFailedCold = Boolean(
            typeof window.isQbankInitialCloudLoadFailed === "function" &&
            window.isQbankInitialCloudLoadFailed() &&
            (qbankState.rawQuestions || []).length === 0
        );

        if (isCloudFailedCold) {
            container.innerHTML = `${topPendingNavHtml}
                <div style="text-align:center; padding:36px 18px; margin:14px auto; max-width:520px; background:#fef2f2; border:1.8px dashed #f87171; border-radius:14px; color:#991b1b;">
                    <div style="font-size:38px; margin-bottom:8px;">📡</div>
                    <b style="font-size:14.5px; display:block; color:#b91c1c;">Đứt đường truyền khi tải Ngân hàng câu hỏi từ Supabase!</b>
                    <p style="font-size:12px; margin:8px 0 14px 0; color:#7f1d1d; line-height:1.45;">
                        Mạng vừa bị gián đoạn nên chưa tải được danh sách đề &amp; câu hỏi. Dữ liệu trên máy chủ vẫn an toàn 100% — thầy hãy bấm nút bên dưới để tải lại ngay:
                    </p>
                    <button type="button" onclick="retryQbankCloudSync(event)" style="background:linear-gradient(135deg, #0284c7, #1d4ed8); color:#fff; border:none; padding:9px 18px; border-radius:10px; font-weight:900; font-size:12.5px; cursor:pointer; box-shadow:0 4px 12px rgba(2,132,199,0.3);">
                        🔄 Thử tải lại Ngân hàng ngay
                    </button>
                </div>`;
            const fSec = ((performance.now() - renderStart) / 1000).toFixed(2);
            if (typeof updateQbankLoadStatusBadge === "function") updateQbankLoadStatusBadge({ folderSec: fSec });
            return;
        }

        const isFilterActive = qbankState.onlyShowSelected || qbankState.activeFilter.folderId || qbankState.activeFilter.part || qbankState.activeFilter.level || qbankState.hideAssigned || (qbankState.searchQuery || "").trim();
        const unassignedLeft = (qbankState.rawQuestions || []).filter(q => !q.folderId).length;
        const assignedTotal = (qbankState.rawQuestions || []).length - unassignedLeft;
        let emptyHeadline = "Chưa có câu hỏi nào trong danh sách.";
        let emptyHint = 'Bấm "Upload file JSON đề" (chọn 1 trong 4 kho chờ xếp) hoặc bấm "🏦 Chuyển ngân hàng đề" trên lớp để nạp đề thi!';
        if (qbankState.onlyShowSelected) {
            emptyHeadline = "Chưa có câu hỏi nào được tích chọn (☑️ Chọn).";
            emptyHint = 'Bấm <a href="javascript:void(0)" onclick="clearQbankFilter()" style="color:#0284c7; font-weight:800; text-decoration:underline;">Hiện tất cả</a> hoặc dùng nút <b>🎲 Sinh đề tự động</b> ở Cột 3!';
        } else if (nav.mode === "exam" && nav.examId) {
            const ex = (qbankState.pendingExams || []).find(e => e.id === nav.examId);
            const allInEx = (qbankState.rawQuestions || []).filter(q => q && String(q.pendingExamId) === String(nav.examId));
            if (qbankState.hideAssigned && allInEx.length > 0 && allInEx.every(q => Boolean(q.folderId))) {
                emptyHeadline = `🎉 Đã xếp xong 100% câu hỏi của đề "${ex ? ex.title : ""}"!`;
                emptyHint = `Đề này có <b>${allInEx.length} câu</b> và toàn bộ đã nằm trong cây thư mục bên trái. Bấm <b>← Back</b> để quay về kho hoặc tắt <b>Đang ẩn đã xếp</b> để xem lại.`;
            } else if (allInEx.length === 0) {
                emptyHeadline = "Đề này hiện không còn câu hỏi nào.";
                emptyHint = 'Bấm <b>← Back</b> để quay về kho hoặc thêm câu mới.';
            }
        } else if (qbankState.hideAssigned && !qbankState.activeFilter.folderId && !(qbankState.searchQuery || "").trim() && assignedTotal > 0 && unassignedLeft === 0) {
            emptyHeadline = "🎉 Đã xếp xong 100% câu hỏi của đề gốc vào ngân hàng!";
            emptyHint = `Hiện có <b>${assignedTotal} câu</b> trong các thư mục bên trái.`;
        } else if (isFilterActive) {
            emptyHeadline = "Không tìm thấy câu hỏi nào phù hợp với bộ lọc / từ khóa này.";
            emptyHint = '<a href="javascript:void(0)" onclick="clearQbankFilter()" style="color:#0284c7; font-weight:800; text-decoration:underline;">Nhấn vào đây để hủy lọc và xem tất cả</a>';
        }
        container.innerHTML = `${topPendingNavHtml}<div style="text-align:center; padding:40px 16px; color:#64748b;"><div style="font-size:36px; margin-bottom:8px;">${isFilterActive ? "🔍" : "📥"}</div><b>${emptyHeadline}</b><p style="font-size:11.5px; margin-top:6px;">${emptyHint}</p></div>`;
        const fSec = ((performance.now() - renderStart) / 1000).toFixed(2);
        if (typeof updateQbankLoadStatusBadge === "function") updateQbankLoadStatusBadge({ folderSec: fSec });
        return;
    }

    const paged = (typeof paginateQbankQuestionsList === "function")
        ? paginateQbankQuestionsList(questions)
        : { items: questions, page: 1, pageSize: questions.length, total: questions.length, totalPages: 1, startIdx: 0, endIdx: questions.length };

    let totalAssignedAll = 0;
    for (let i = 0; i < questions.length; i++) {
        const q = questions[i];
        if (q && q.folderId && q.matrixId) totalAssignedAll++;
    }
    const totalUnassignedAll = questions.length - totalAssignedAll;

    const pageAssigned = [];
    const pageUnassigned = [];
    for (let i = 0; i < paged.items.length; i++) {
        const q = paged.items[i];
        if (q && q.folderId && q.matrixId) pageAssigned.push(q);
        else pageUnassigned.push(q);
    }

    const chunks = [topPendingNavHtml];
    if (qbankState.onlyShowSelected) {
        chunks.push(`<div class="qbank-section-banner assigned-banner"><span>☑️ ĐANG XEM DANH SÁCH CÂU ĐÃ CHỌN (${questions.length} câu • Xếp Phần I → IV theo thứ tự bài học)</span><span style="font-size:10px; font-weight:700;">Bỏ tích ☑️ để loại khỏi đề</span></div>`);
        for (let i = 0; i < paged.items.length; i++) {
            chunks.push(renderQbankCardHtml(paged.items[i], paged.startIdx + i));
        }
    } else {
        const showGroupHeaders = !qbankState.activeFilter.folderId && pageAssigned.length > 0;
        if (showGroupHeaders) {
            chunks.push(`<div class="qbank-section-banner assigned-banner"><span>📌 CÂU ĐÃ XẾP VÀO THƯ MỤC &amp; ĐÁNH SỐ ID TỰ ĐỘNG (${totalAssignedAll} câu)</span><span style="font-size:10px; font-weight:700;">Trang ${paged.page}/${paged.totalPages} • Xếp trên cùng</span></div>`);
        }
        for (let i = 0; i < pageAssigned.length; i++) {
            chunks.push(renderQbankCardHtml(pageAssigned[i], paged.startIdx + i));
        }

        if (showGroupHeaders && pageUnassigned.length > 0) {
            chunks.push(`<div class="qbank-section-banner unassigned-banner"><span>📥 CÂU CHƯA KÉO THẢ / CHƯA CÓ ID (${totalUnassignedAll} câu)</span><span style="font-size:10px; font-weight:700;">Giữ nguyên thứ tự đề gốc</span></div>`);
        }
        for (let i = 0; i < pageUnassigned.length; i++) {
            chunks.push(renderQbankCardHtml(pageUnassigned[i], paged.startIdx + pageAssigned.length + i));
        }
    }

    const renderToken = ++_qbMidRenderToken;
    container.innerHTML = chunks.join("");

    if (typeof renderQbankPaginationFooter === "function") {
        renderQbankPaginationFooter(paged.total, paged.page, paged.pageSize);
    }

    const folderElapsedSec = ((performance.now() - renderStart) / 1000).toFixed(2);
    if (typeof updateQbankLoadStatusBadge === "function") {
        updateQbankLoadStatusBadge({ folderSec: folderElapsedSec });
    }

    typesetQbankContainerInBatches(container, renderToken);
}

function handleQuestionDragStart(e, qId) {
    cancelLeafAutoExpandTimer();
    qbankState.draggedQId = qId;
    if (e.dataTransfer) {
        e.dataTransfer.effectAllowed = "move";
        e.dataTransfer.setData("text/plain", qId);
    }
}
function handleQuestionDragEnd() {
    cancelLeafAutoExpandTimer();
    qbankState.draggedQId = null;
    document.querySelectorAll(".leaf-drop-zone.drag-over").forEach(el => el.classList.remove("drag-over"));
}
function toggleSelectQuestion(qId, isChecked) {
    if (isChecked) qbankState.selectedQuestionIds.add(String(qId));
    else qbankState.selectedQuestionIds.delete(String(qId));
    const card = document.getElementById(`qbank-card-${qId}`);
    if (card) card.classList.toggle("selected", isChecked);
    updateQbankDeleteSelectedButtonUI();
    if (typeof updateQbankBuilderStats === "function") updateQbankBuilderStats();
    if (qbankState.onlyShowSelected && !isChecked) {
        (window.renderQbankQuestions || renderQbankQuestions)({ folderNavOnly: true });
        updateQbankMatrixStats();
    }
}
function clearSelectedQuestions() {
    qbankState.selectedQuestionIds.clear();
    updateQbankDeleteSelectedButtonUI();
    (window.renderQbankQuestions || renderQbankQuestions)({ folderNavOnly: true });
    updateQbankMatrixStats();
    if (typeof updateQbankBuilderStats === "function") updateQbankBuilderStats();
    if (typeof refreshQbankExamPreviewModalIfOpen === "function") refreshQbankExamPreviewModalIfOpen();
}

// ============================================================================
// 7. UPLOAD 2 TẦNG (CLOUDINARY + BẮT BUỘC LƯU NGẦM DRIVE) & LƯU TỰ ĐỘNG TOÀN NGÂN HÀNG
// ============================================================================
function getQbankImageStats(includeFailedInSession = false) {
    const idxCache = (typeof getQbankIndexCache === "function") ? getQbankIndexCache() : null;
    if (idxCache && idxCache.imageStatsCache) {
        const cached = idxCache.imageStatsCache;
        if (includeFailedInSession || _autoBackupFailedIdsThisSession.size === 0) {
            return cached;
        }
        return {
            totalImgs: cached.totalImgs,
            unbacked: cached.unbacked.filter(q => q && !_autoBackupFailedIdsThisSession.has(String(q.id)))
        };
    }

    const list = qbankState.rawQuestions || [];
    const imgMap = qbankState.imagesMap || {};
    let totalImgs = 0;
    const unbackedAll = [];
    const hasBackupCheck = typeof window.isQuestionImageBackedUpOnDrive === "function";

    for (let i = 0; i < list.length; i++) {
        const q = list[i];
        if (!q) continue;

        const quickKey = q.imageKey || `img_q_${q.id}`;
        const lockKey = q.imageLockId ? `img_lock_${q.imageLockId}` : "";
        const hasAnyHint = Boolean(
            q.imageUrl || q.imageCloudinaryUrl || q.imageImgbbUrl || q.imageBackupUrl ||
            q.imageDriveFileId || q.imageSources || imgMap[quickKey] || (lockKey && imgMap[lockKey])
        );
        const imgUrl = hasAnyHint ? resolveQbankImageUrl(q, imgMap) : "";
        if (!imgUrl || isBase64DataUrl(imgUrl) || (typeof isPlaceholderImageUrl === "function" && isPlaceholderImageUrl(imgUrl))) continue;
        totalImgs++;

        const isBacked = hasBackupCheck
            ? window.isQuestionImageBackedUpOnDrive(q)
            : Boolean(q.imageDriveFileId || q.imageBackupUrl || (q.imageDrivePath && q.imageDriveFilename));

        if (!isBacked) {
            unbackedAll.push(q);
        }
    }

    if (idxCache) {
        idxCache.imageStatsCache = { totalImgs, unbacked: unbackedAll };
    }

    if (includeFailedInSession || _autoBackupFailedIdsThisSession.size === 0) {
        return { totalImgs, unbacked: unbackedAll };
    }
    return {
        totalImgs,
        unbacked: unbackedAll.filter(q => !_autoBackupFailedIdsThisSession.has(String(q.id)))
    };
}

function getQbankQuestionsNeedingDriveBackup(includeFailedInSession = false) {
    return getQbankImageStats(includeFailedInSession).unbacked;
}

function updateAutoBackupButtonUI() {
    const btn = document.getElementById("btn-qbank-auto-save-drive");
    const txtEl = document.getElementById("btn-qbank-autosave-drive-text");
    if (!btn || !txtEl) return;

    btn.classList.remove("is-running", "is-all-saved");
    if (_autoBackupRunning) {
        btn.classList.add("is-running");
        txtEl.textContent = `Đang lưu ngầm (${_autoBackupProgress.done}/${_autoBackupProgress.total})...`;
        btn.title = "Đang tự động lưu ngầm toàn bộ ảnh ngân hàng lên Google Drive qua GAS — Nhấn để tạm dừng";
        return;
    }

    const { totalImgs, unbacked } = getQbankImageStats(true);

    if (totalImgs === 0) {
        txtEl.textContent = "Lưu tự động";
        btn.title = "Lưu tự động ngầm tất cả các ảnh hiện có trong Ngân hàng đề lên Google Drive 5TB qua GAS";
        return;
    }

    if (unbacked.length === 0) {
        btn.classList.add("is-all-saved");
        txtEl.textContent = `Đã lưu Drive (${totalImgs}/${totalImgs})`;
        btn.title = `Tất cả ${totalImgs} ảnh trong ngân hàng đã được sao lưu an toàn trên Google Drive 5TB!`;
    } else {
        txtEl.textContent = `Lưu tự động (${unbacked.length} ảnh)`;
        btn.title = `Còn ${unbacked.length}/${totalImgs} ảnh chưa sao lưu lên Google Drive 5TB. Bấm để lưu ngầm toàn bộ ngay!`;
    }
}

function stopAutoBackupQbankImages() {
    if (_autoBackupRunning) {
        _autoBackupStopRequested = true;
    }
}

async function runAutoBackupAllQbankImagesToDrive(eventOrOpts = null) {
    const isDomEvent = Boolean(eventOrOpts && (typeof eventOrOpts.preventDefault === "function" || eventOrOpts.target));
    const autoTriggered = Boolean(!isDomEvent && eventOrOpts && eventOrOpts.autoTriggered);

    if (isDomEvent && eventOrOpts.preventDefault) {
        eventOrOpts.preventDefault();
        eventOrOpts.stopPropagation();
    }

    if (typeof requireQbankAdminOrPrompt === "function" && !requireQbankAdminOrPrompt()) return;

    await ensureQbankImageBackupModuleLoaded();

    if (_autoBackupRunning) {
        if (!autoTriggered) {
            _autoBackupStopRequested = true;
            showQbankToast("⏸️ Đang tạm dừng Lưu tự động (vẫn giữ toàn bộ ảnh đã lưu)...", "info");
        }
        return;
    }

    const gasUrl = (typeof window.getBackupGasUrl === "function")
        ? window.getBackupGasUrl()
        : (typeof GOOGLE_DRIVE_UPLOAD_GAS_URL !== "undefined" ? GOOGLE_DRIVE_UPLOAD_GAS_URL : "");

    if (!gasUrl || gasUrl.includes("DÁN_URL")) {
        if (!autoTriggered) alert("⚠️ Chưa cấu hình GOOGLE_DRIVE_UPLOAD_GAS_URL trong app-config.js!");
        return;
    }

    if (!autoTriggered) {
        _autoBackupFailedIdsThisSession.clear();
    }

    const idxCache = (typeof getQbankIndexCache === "function") ? getQbankIndexCache() : null;
    if (idxCache) idxCache.imageStatsCache = null;

    const queue = getQbankQuestionsNeedingDriveBackup(!autoTriggered);
    if (queue.length === 0) {
        updateAutoBackupButtonUI();
        if (!autoTriggered) {
            const { totalImgs } = getQbankImageStats(true);
            showQbankToast(
                totalImgs > 0
                    ? `✅ Tất cả ${totalImgs} ảnh trong Ngân hàng đề đều đã lưu trên Google Drive!`
                    : "ℹ️ Hiện chưa có câu hỏi nào gắn ảnh trong Ngân hàng đề.",
                "success"
            );
        }
        return;
    }

    _autoBackupRunning = true;
    _autoBackupStopRequested = false;
    _autoBackupProgress = { done: 0, total: queue.length };
    updateAutoBackupButtonUI();

    updateQbankDriveSyncBanner(
        `⏳ Đang tự động lưu ngầm <b>0/${queue.length}</b> ảnh trong Ngân hàng lên Google Drive 5TB...`,
        "running",
        0
    );

    if (!autoTriggered) {
        showQbankToast(`☁️ Bắt đầu lưu tự động ngầm ${queue.length} ảnh lên Google Drive 5TB...`, "info");
    }

    let successCount = 0;
    let failCount = 0;

    for (let i = 0; i < queue.length; i++) {
        const modal = document.getElementById("modal-qbank-creator");
        if (_autoBackupStopRequested || !modal || modal.style.display !== "flex") {
            break;
        }

        const q = queue[i];
        if (!q || (typeof window.isQuestionImageBackedUpOnDrive === "function" && window.isQuestionImageBackedUpOnDrive(q))) {
            _autoBackupProgress.done = i + 1;
            updateAutoBackupButtonUI();
            continue;
        }

        const folderContextName = resolveQuestionTargetFolderNameForDrive(q);
        const qLabel = q.matrixId || `Câu ${q.origIndex || (i + 1)}`;

        q._driveBackingUp = true;
        q._driveJustSaved = false;
        q._driveSaveFailed = false;
        updateCardDriveBadgeInDOM(q.id, q);

        updateQbankDriveSyncBanner(
            `⏳ Đang lưu ngầm ảnh (<b>${i + 1}/${queue.length}</b>): <b>${escapeQbankHtml(qLabel)}</b> ➔ Thư mục Drive: <b>${escapeQbankHtml(folderContextName)}</b>`,
            "running",
            0
        );

        try {
            const driveRes = await window.backupExistingImageToDrive(q, folderContextName);
            q._driveBackingUp = false;
            q._driveJustSaved = true;
            q._driveSaveFailed = false;
            syncDriveMetadataToAllActiveStores(q.id, q);
            updateCardDriveBadgeInDOM(q.id, q);
            successCount++;

            setTimeout(() => {
                if (q) {
                    q._driveJustSaved = false;
                    updateCardDriveBadgeInDOM(q.id, q);
                }
            }, 6000);

            if (successCount % 4 === 0) {
                saveQbankDraftState(false);
            }
            if (!autoTriggered || queue.length <= 8) {
                showQbankToast(`✅ Đã lưu ngầm lên Drive (${successCount}/${queue.length}): ${driveRes.filename}`, "success");
            }
        } catch (err) {
            q._driveBackingUp = false;
            q._driveJustSaved = false;
            q._driveSaveFailed = true;
            _autoBackupFailedIdsThisSession.add(String(q.id));
            updateCardDriveBadgeInDOM(q.id, q);
            failCount++;
            console.warn(`Lỗi sao lưu tự động ảnh câu ${q.id}:`, err);
        }

        _autoBackupProgress.done = i + 1;
        updateAutoBackupButtonUI();

        if (i < queue.length - 1 && !_autoBackupStopRequested) {
            await new Promise(r => setTimeout(r, 350));
        }
    }

    const wasStopped = _autoBackupStopRequested;
    _autoBackupRunning = false;
    _autoBackupStopRequested = false;
    const idxCacheAfter = (typeof getQbankIndexCache === "function") ? getQbankIndexCache() : null;
    if (idxCacheAfter) idxCacheAfter.imageStatsCache = null;
    updateAutoBackupButtonUI();

    if (successCount > 0) {
        await saveQbankDraftState(false);
        if (typeof syncQbankDraftToCloud === "function") {
            try { await syncQbankDraftToCloud(); } catch (e) {}
        }
        if (typeof refreshQbankExamPreviewModalIfOpen === "function") refreshQbankExamPreviewModalIfOpen();
    }

    const { totalImgs, unbacked } = getQbankImageStats(true);
    if (wasStopped) {
        updateQbankDriveSyncBanner(
            `⏸️ Đã tạm dừng lưu tự động! Đã lưu thêm <b>${successCount}</b> ảnh (Còn ${unbacked.length}/${totalImgs} ảnh chưa lưu).`,
            "warn",
            8000
        );
        showQbankToast(`⏸️ Đã tạm dừng! Vừa lưu thêm ${successCount} ảnh lên Google Drive.`, "warning");
    } else if (failCount === 0 && successCount > 0) {
        updateQbankDriveSyncBanner(
            `🎉 HOÀN TẤT: Đã tự động lưu ngầm thành công <b>${successCount}/${queue.length}</b> ảnh vào đúng các thư mục trên Google Drive 5TB &amp; đồng bộ Supabase!`,
            "done",
            10000
        );
        showQbankToast(`🎉 Đã lưu tự động xong ${successCount} ảnh lên Google Drive 5TB!`, "success");
    } else if (successCount > 0 || failCount > 0) {
        updateQbankDriveSyncBanner(
            `☁️ Kết quả lưu tự động: <b>${successCount}</b> ảnh thành công • <b>${failCount}</b> ảnh nguồn cũ bị lỗi (Có thể bấm vào nút trên tiêu đề câu lỗi để thử lại).`,
            failCount > 0 ? "warn" : "done",
            12000
        );
        showQbankToast(`☁️ Lưu tự động xong: ${successCount} thành công${failCount > 0 ? `, ${failCount} ảnh lỗi nguồn` : ""}.`, failCount > 0 ? "warning" : "success");
    } else {
        hideQbankDriveSyncBanner();
    }
}

function triggerQBankPaste(qId, imgKey) {
    const zone = document.getElementById(`zone-qbank-${qId}`);
    if (zone) zone.focus();
    showQbankToast("📋 Hãy bấm phím Ctrl + V để dán ảnh chụp vào câu này!", "info");
}

function triggerQBankFileSelect(qId) {
    const input = document.getElementById(`file-qbank-${qId}`);
    if (!input) return;
    input.value = "";
    input.click();
}

function compressQbankImageToBase64(file, maxDimension = 1600, quality = 0.86) {
    if (typeof window.compressImageSmartForBackup === "function") {
        return window.compressImageSmartForBackup(file, maxDimension, quality);
    }
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
            const raw = String(reader.result || "");
            resolve({ base64: raw.includes("base64,") ? raw.split("base64,")[1] : raw, mimeType: file.type || "image/png", ext: "png" });
        };
        reader.onerror = reject;
        reader.readAsDataURL(file);
    });
}

async function uploadImageToHostOrDrive(file, filenamePrefix = "qbank_img", qObj = null) {
    await ensureQbankImageBackupModuleLoaded();
    if (typeof window.uploadDualQuestionImage === "function" && qObj) {
        const res = await window.uploadDualQuestionImage(file, qObj, {
            contextTitle: resolveQuestionTargetFolderNameForDrive(qObj),
            imgKey: qObj.imageKey || `img_q_${qObj.id}`
        });
        return res.primaryUrl;
    }

    const compressed = await compressQbankImageToBase64(file, 1600, 0.86);
    const b64 = compressed.base64;
    if (!b64) throw new Error("Không đọc được dữ liệu hình ảnh!");

    let directUrl = "";
    const cloudName = (typeof CLOUDINARY_CLOUD_NAME !== "undefined" && CLOUDINARY_CLOUD_NAME) ? CLOUDINARY_CLOUD_NAME : "e8subgsp";
    const uploadPreset = (typeof CLOUDINARY_UPLOAD_PRESET !== "undefined" && CLOUDINARY_UPLOAD_PRESET) ? CLOUDINARY_UPLOAD_PRESET : "web_thi_toan_cloudinary041226";

    if (cloudName && uploadPreset) {
        const fd = new FormData();
        fd.append("upload_preset", uploadPreset);
        fd.append("file", `data:${compressed.mimeType || "image/png"};base64,${b64}`);
        const controller = new AbortController();
        const timer = setTimeout(() => { try { controller.abort(); } catch (e) {} }, 12000);
        try {
            const res = await fetch(`https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/upload`, {
                method: "POST",
                body: fd,
                signal: controller.signal
            });
            clearTimeout(timer);
            if (res && res.ok) {
                const r = await res.json().catch(() => null);
                if (r && (r.secure_url || r.url)) directUrl = r.secure_url || r.url;
            }
        } catch (e) { clearTimeout(timer); }
    }

    if (!directUrl && typeof GOOGLE_DRIVE_UPLOAD_GAS_URL !== "undefined" && GOOGLE_DRIVE_UPLOAD_GAS_URL && !GOOGLE_DRIVE_UPLOAD_GAS_URL.includes("DÁN_URL")) {
        const res = await fetch(GOOGLE_DRIVE_UPLOAD_GAS_URL, {
            method: "POST",
            headers: { "Content-Type": "text/plain;charset=utf-8" },
            body: JSON.stringify({
                action: "uploadQuestionImageBackup",
                path: "KHO_TAI_LIEU_PDF_WORD_ANH_VIDEO/Kho_anh_ngan_hang_cau_hoi/Chung",
                filename: `${filenamePrefix}_${Date.now()}.${compressed.ext}`,
                mimeType: compressed.mimeType,
                base64: b64
            })
        }).then(r => r.json()).catch(() => null);
        if (res && (res.directUrl || res.fileUrl)) {
            directUrl = normalizeDriveImageLinkIfNeeded(res.directUrl || res.fileUrl);
        }
    }

    if (!directUrl || isBase64DataUrl(directUrl)) {
        throw new Error("Không thể tải ảnh lên Cloudinary và Google Drive. Đã chặn lưu Base64 để bảo vệ Database!");
    }
    return normalizeDriveImageLinkIfNeeded(directUrl);
}

document.addEventListener("paste", function(e) {
    const activeEl = document.activeElement;
    if (!activeEl || !activeEl.id) return;
    const items = (e.clipboardData || window.clipboardData)?.items;
    if (!items) return;

    if (activeEl.id.startsWith("zone-qbank-")) {
        const qId = activeEl.id.replace("zone-qbank-", "");
        const q = qbankState.rawQuestions.find(x => String(x.id) === String(qId));
        const imgKey = q ? (q.imageKey || `img_q_${q.id}`) : `img_q_${qId}`;
        for (let i = 0; i < items.length; i++) {
            if (items[i].type.indexOf("image") !== -1) { e.preventDefault(); uploadQBankImage(items[i].getAsFile(), qId, imgKey); break; }
        }
    } else if (activeEl.id.startsWith("zone-qbpreview-")) {
        const qId = activeEl.id.replace("zone-qbpreview-", "");
        const q = qbankState.rawQuestions.find(x => String(x.id) === String(qId));
        const imgKey = q ? (q.imageKey || `img_q_${q.id}`) : `img_q_${qId}`;
        for (let i = 0; i < items.length; i++) {
            if (items[i].type.indexOf("image") !== -1) { e.preventDefault(); uploadQBankImage(items[i].getAsFile(), qId, imgKey); break; }
        }
    } else if (activeEl.id.startsWith("qb-edit-zone-")) {
        const qId = activeEl.id.replace("qb-edit-zone-", "");
        const q = (qbankMidEditState.questions || []).find(x => String(x.id) === String(qId));
        const imgKey = q ? (q.imageKey || `img_q_${q.id}`) : `img_q_${qId}`;
        for (let i = 0; i < items.length; i++) {
            if (items[i].type.indexOf("image") !== -1) {
                e.preventDefault();
                if (typeof qbEditUploadImage === "function") qbEditUploadImage(items[i].getAsFile(), qId, imgKey);
                break;
            }
        }
    }
});

function handleQBankImgSelect(input, qId, imgKey) {
    if (input && input.files && input.files[0]) {
        const file = input.files[0];
        input.value = "";
        uploadQBankImage(file, qId, imgKey);
    }
}

async function uploadQBankImage(file, qId, imgKey) {
    const stEl = document.getElementById(`status-qbank-${qId}`);
    const stPreviewEl = document.getElementById(`status-qbpreview-${qId}`);
    const setStatus = (msg, color = "#0284c7") => {
        const el1 = document.getElementById(`status-qbank-${qId}`);
        const el2 = document.getElementById(`status-qbpreview-${qId}`);
        if (el1) { el1.style.color = color; el1.innerText = msg; }
        if (el2) { el2.style.color = color; el2.innerText = msg; }
    };

    const q = qbankState.rawQuestions.find(x => String(x.id) === String(qId));
    if (!q) return;

    await ensureQbankImageBackupModuleLoaded();
    _autoBackupFailedIdsThisSession.delete(String(qId));
    setStatus("⏳ Đang ghi đè ảnh...", "#0284c7");

    const oldImgEl = document.getElementById(`qbank-img-el-${qId}`);
    if (oldImgEl) {
        delete oldImgEl.dataset.qimgTriedUrls;
        delete oldImgEl.dataset.gasTried;
        delete oldImgEl.dataset.imgSourceOverride;
    }

    const effectiveKey = imgKey || q.imageKey || `img_q_${q.id}`;
    const oldKey = q.imageKey ? String(q.imageKey) : "";

    if (typeof window.resetOldImageFieldsBeforeReplace === "function") {
        window.resetOldImageFieldsBeforeReplace(q, effectiveKey);
    } else {
        q._isReplacingImage = true;
        q.imageUrl = "";
        q.imageCloudinaryUrl = "";
        q.imageImgbbUrl = "";
        q.imageBackupUrl = "";
        q.imageDriveFileId = "";
        q.imageDriveUrl = "";
        q.imageDriveFolderUrl = "";
        q.imageDrivePath = "";
        q.imageDriveFilename = "";
        q.preferredImageSource = "auto";
        delete q.imageSources;
        delete q.imageBackedUpAt;
    }
    if (qbankState.imagesMap && oldKey && oldKey !== effectiveKey) {
        delete qbankState.imagesMap[oldKey];
    }

    try {
        if (typeof window.uploadDualQuestionImage === "function") {
            const folderContextName = resolveQuestionTargetFolderNameForDrive(q);
            const res = await window.uploadDualQuestionImage(file, q, {
                contextTitle: folderContextName,
                imgKey: effectiveKey,
                onStatus: (msg) => setStatus(msg, "#0284c7"),
                onBackupComplete: (updatedQ, driveRes) => {
                    const liveQ = (qbankState.rawQuestions || []).find(x => x && String(x.id) === String(qId)) || updatedQ;
                    if (liveQ && updatedQ && liveQ !== updatedQ) {
                        liveQ.imageBackupUrl = updatedQ.imageBackupUrl || "";
                        liveQ.imageDriveFileId = updatedQ.imageDriveFileId || "";
                        liveQ.imageDriveUrl = updatedQ.imageDriveUrl || "";
                        liveQ.imageDriveFolderUrl = updatedQ.imageDriveFolderUrl || "";
                        liveQ.imageDrivePath = updatedQ.imageDrivePath || "";
                        liveQ.imageDriveFilename = updatedQ.imageDriveFilename || "";
                        liveQ.imageBackedUpAt = updatedQ.imageBackedUpAt || Date.now();
                        liveQ.imageCloudinaryUrl = updatedQ.imageCloudinaryUrl || liveQ.imageCloudinaryUrl || "";
                        liveQ.imageUrl = updatedQ.imageUrl || liveQ.imageUrl || "";
                    }
                    if (liveQ) {
                        delete liveQ._isReplacingImage;
                        liveQ._driveBackingUp = false;
                        liveQ._driveJustSaved = true;
                        liveQ._driveSaveFailed = false;
                        if (window.QImgHelper && typeof window.QImgHelper.syncQuestionSourcesFields === "function") {
                            window.QImgHelper.syncQuestionSourcesFields(liveQ, qbankState.imagesMap);
                        }
                    }

                    if (!qbankState.imagesMap || typeof qbankState.imagesMap !== "object") qbankState.imagesMap = {};
                    if (liveQ && liveQ.imageUrl) qbankState.imagesMap[effectiveKey] = liveQ.imageUrl;

                    syncDriveMetadataToAllActiveStores(qId, liveQ);
                    saveQbankDraftState(false);

                    updateCardDriveBadgeInDOM(qId, liveQ);
                    updateAutoBackupButtonUI();
                    if (typeof window.refreshOpenDrivePathPopoverIfMatches === "function") {
                        window.refreshOpenDrivePathPopoverIfMatches(qId);
                    }
                    if (window.QImgHelper && typeof window.QImgHelper.refreshOpenSourcePickerIfMatches === "function") {
                        window.QImgHelper.refreshOpenSourcePickerIfMatches(qId);
                    }

                    setStatus("✅ Đã ghi đè lên Drive!", "#16a34a");
                    setTimeout(() => setStatus("", "#16a34a"), 3500);
                    setTimeout(() => {
                        if (liveQ) {
                            liveQ._driveJustSaved = false;
                            updateCardDriveBadgeInDOM(qId, liveQ);
                        }
                    }, 6000);
                    if (typeof refreshQbankExamPreviewModalIfOpen === "function") refreshQbankExamPreviewModalIfOpen();
                    showQbankToast(`✅ Đã ghi đè ảnh trên Google Drive (${folderContextName}): ${driveRes.filename}`, "success");
                },
                onBackupFailed: (updatedQ) => {
                    const liveQ = (qbankState.rawQuestions || []).find(x => x && String(x.id) === String(qId)) || updatedQ;
                    if (liveQ) {
                        delete liveQ._isReplacingImage;
                        liveQ._driveBackingUp = false;
                        liveQ._driveSaveFailed = true;
                    }
                    syncDriveMetadataToAllActiveStores(qId, liveQ);
                    updateCardDriveBadgeInDOM(qId, liveQ);
                    updateAutoBackupButtonUI();
                    setStatus("⚠️ Chưa lưu Drive (bấm Lưu tự động để thử lại)", "#d97706");
                    showQbankToast("⚠️ Ảnh mới đã lên Cloudinary, nhưng sao lưu Drive tạm lỗi. Bấm [☁️ Lưu tự động] để đồng bộ lại!", "warning");
                }
            });

            if (!qbankState.imagesMap || typeof qbankState.imagesMap !== "object") qbankState.imagesMap = {};
            qbankState.imagesMap[effectiveKey] = res.primaryUrl;
            q.imageUrl = res.primaryUrl;
            q.imageKey = effectiveKey;
            q.preferredImageSource = "auto";
            delete q.needsImageDismissed;

            if (typeof window.isCloudinaryUrl === "function" && window.isCloudinaryUrl(res.primaryUrl)) {
                q.imageCloudinaryUrl = res.primaryUrl;
                q.imageImgbbUrl = "";
            }
            if (window.QImgHelper && typeof window.QImgHelper.syncQuestionSourcesFields === "function") {
                window.QImgHelper.syncQuestionSourcesFields(q, qbankState.imagesMap);
            }

            syncDriveMetadataToAllActiveStores(qId, q);
            saveQbankDraftState(false);
            (window.renderQbankQuestions || renderQbankQuestions)({ folderNavOnly: true });
            if (typeof window.refreshOpenDrivePathPopoverIfMatches === "function") {
                window.refreshOpenDrivePathPopoverIfMatches(qId);
            }
            if (window.QImgHelper && typeof window.QImgHelper.refreshOpenSourcePickerIfMatches === "function") {
                window.QImgHelper.refreshOpenSourcePickerIfMatches(qId);
            }
            if (typeof refreshQbankExamPreviewModalIfOpen === "function") refreshQbankExamPreviewModalIfOpen();
            showQbankToast(
                res.source === "Cloudinary"
                    ? "🖼️ Đã ghi đè ảnh mới lên Cloudinary & đang tự động cập nhật Google Drive!"
                    : "☁️ Đã ghi đè ảnh trực tiếp lên Google Drive 5TB!",
                "success"
            );
        } else {
            const directUrl = await uploadImageToHostOrDrive(file, `qbank_img_${qId}`, q);
            delete q._isReplacingImage;
            if (!qbankState.imagesMap || typeof qbankState.imagesMap !== "object") qbankState.imagesMap = {};
            qbankState.imagesMap[effectiveKey] = directUrl;
            q.imageUrl = directUrl;
            q.imageKey = effectiveKey;
            q.preferredImageSource = "auto";
            delete q.needsImageDismissed;
            if (typeof window.isCloudinaryUrl === "function" && window.isCloudinaryUrl(directUrl)) q.imageCloudinaryUrl = directUrl;
            if (window.QImgHelper && typeof window.QImgHelper.syncQuestionSourcesFields === "function") {
                window.QImgHelper.syncQuestionSourcesFields(q, qbankState.imagesMap);
            }
            syncDriveMetadataToAllActiveStores(qId, q);
            saveQbankDraftState(false);
            (window.renderQbankQuestions || renderQbankQuestions)({ folderNavOnly: true });
            if (typeof refreshQbankExamPreviewModalIfOpen === "function") refreshQbankExamPreviewModalIfOpen();
            showQbankToast("🖼️ Đã ghi đè ảnh cho câu hỏi thành công!", "success");
        }
    } catch (e) {
        delete q._isReplacingImage;
        if (stEl) { stEl.style.color = "#dc2626"; stEl.innerText = "❌ Lỗi"; }
        if (stPreviewEl) { stPreviewEl.style.color = "#dc2626"; stPreviewEl.innerText = "❌ Lỗi"; }
        showQbankToast("❌ Lỗi tải ảnh: " + e.message, "error");
        alert("❌ Lỗi tải ảnh:\n" + e.message);
    }
}

async function reloadQBankImg(qId) {
    const q = qbankState.rawQuestions.find(x => String(x.id) === String(qId));
    if (!q) return;

    await ensureQbankImageBackupModuleLoaded();

    const setStatus = (msg, color = "#0284c7") => {
        const el1 = document.getElementById(`status-qbank-${qId}`);
        const el2 = document.getElementById(`status-qbpreview-${qId}`);
        if (el1) { el1.style.color = color; el1.innerText = msg; }
        if (el2) { el2.style.color = color; el2.innerText = msg; }
    };

    if (typeof window.reloadQuestionImageAction === "function") {
        const res = await window.reloadQuestionImageAction(q, {
            replacePrimaryWithDrive: false,
            onStatus: setStatus,
            onSuccess: (info) => {
                if (info.directUrl) {
                    const imgKey = q.imageKey || `img_q_${q.id}`;
                    if (!qbankState.imagesMap) qbankState.imagesMap = {};
                    if (!q.imageUrl) {
                        q.imageUrl = info.directUrl;
                        qbankState.imagesMap[imgKey] = info.directUrl;
                    }
                    syncDriveMetadataToAllActiveStores(qId, q);
                    saveQbankDraftState(false);
                }

                const imgEl = document.getElementById(`qbank-img-el-${q.id}`);
                if (imgEl) {
                    const box = imgEl.parentElement && imgEl.parentElement.querySelector(".img-recovery-box");
                    if (box) box.remove();
                    delete imgEl.dataset.qimgTriedUrls;
                    delete imgEl.dataset.gasTried;
                    if (info.fromDrive) imgEl.dataset.imgSourceOverride = "D";
                    else delete imgEl.dataset.imgSourceOverride;
                    imgEl.style.display = "inline-block";
                    imgEl.src = info.displaySrc;
                } else {
                    (window.renderQbankQuestions || renderQbankQuestions)({ folderNavOnly: true });
                }

                updateCardDriveBadgeInDOM(q.id, q);
                updateAutoBackupButtonUI();

                const previewCard = document.getElementById(`qb-preview-qcard-${q.id}`);
                if (previewCard) {
                    const pImg = previewCard.querySelector("img");
                    if (pImg) {
                        const pBox = pImg.parentElement && pImg.parentElement.querySelector(".img-recovery-box");
                        if (pBox) pBox.remove();
                        delete pImg.dataset.qimgTriedUrls;
                        delete pImg.dataset.gasTried;
                        if (info.fromDrive) pImg.dataset.imgSourceOverride = "D";
                        else delete pImg.dataset.imgSourceOverride;
                        pImg.style.display = "inline-block";
                        pImg.src = info.displaySrc;
                    }
                }

                if (window.QImgHelper && typeof window.QImgHelper.refreshOpenSourcePickerIfMatches === "function") {
                    window.QImgHelper.refreshOpenSourcePickerIfMatches(qId);
                }
                if (typeof window.refreshOpenDrivePathPopoverIfMatches === "function") {
                    window.refreshOpenDrivePathPopoverIfMatches(qId);
                }
            }
        });

        if (res && res.ok) {
            showQbankToast(res.fromDrive ? "☁️ Đã làm mới ảnh trực tiếp từ Google Drive!" : "🔄 Đã làm mới hình ảnh thành công!", "success");
        } else if (res && res.message) {
            showQbankToast("⚠️ Chưa khôi phục được ảnh cũ!", "warning");
            alert(res.message);
        }
    }
}

async function backupSingleQbankImageToDrive(qId) {
    const q = qbankState.rawQuestions.find(x => String(x.id) === String(qId));
    if (!q) return;

    await ensureQbankImageBackupModuleLoaded();
    if (typeof window.backupExistingImageToDrive !== "function") {
        return alert("⚠️ Chưa nạp module sao lưu ảnh (qbank-image-backup.js)!");
    }

    const stEl = document.getElementById(`status-qbank-${qId}`);
    if (stEl) { stEl.style.color = "#0284c7"; stEl.innerText = "⏳ Đang lưu ngầm lên Drive..."; }
    q._driveBackingUp = true;
    q._driveJustSaved = false;
    q._driveSaveFailed = false;
    updateCardDriveBadgeInDOM(qId, q);

    try {
        const folderContextName = resolveQuestionTargetFolderNameForDrive(q);
        const driveRes = await window.backupExistingImageToDrive(q, folderContextName);
        q._driveBackingUp = false;
        q._driveJustSaved = true;
        q._driveSaveFailed = false;
        _autoBackupFailedIdsThisSession.delete(String(qId));
        syncDriveMetadataToAllActiveStores(qId, q);
        await saveQbankDraftState(false);
        if (typeof syncQbankDraftToCloud === "function") {
            try { await syncQbankDraftToCloud(); } catch (e) {}
        }
        updateCardDriveBadgeInDOM(qId, q);
        updateAutoBackupButtonUI();
        if (typeof window.refreshOpenDrivePathPopoverIfMatches === "function") {
            window.refreshOpenDrivePathPopoverIfMatches(qId);
        }
        if (window.QImgHelper && typeof window.QImgHelper.refreshOpenSourcePickerIfMatches === "function") {
            window.QImgHelper.refreshOpenSourcePickerIfMatches(qId);
        }
        if (stEl) { stEl.style.color = "#16a34a"; stEl.innerText = "✅ Đã lưu Drive!"; setTimeout(() => { stEl.innerText = ""; }, 3000); }
        setTimeout(() => {
            if (q) {
                q._driveJustSaved = false;
                updateCardDriveBadgeInDOM(q.id, q);
            }
        }, 6000);
        if (typeof refreshQbankExamPreviewModalIfOpen === "function") refreshQbankExamPreviewModalIfOpen();
        showQbankToast(`✅ Đã lưu vào Google Drive (${folderContextName}): ${driveRes.filename}`, "success");
    } catch (err) {
        q._driveBackingUp = false;
        q._driveJustSaved = false;
        q._driveSaveFailed = true;
        updateCardDriveBadgeInDOM(qId, q);
        if (stEl) { stEl.style.color = "#dc2626"; stEl.innerText = "❌ Lỗi lưu Drive"; }
        alert("❌ Không thể sao lưu tự động: " + err.message);
    }
}

function deleteQBankImg(qId, imgKey) {
    if (!confirm("⚠️ Xóa ảnh minh họa của câu này?")) return;
    if (qbankState.imagesMap) { delete qbankState.imagesMap[imgKey]; delete qbankState.imagesMap[`img_q_${qId}`]; }
    if (qbankState.imagesBackupMap) { delete qbankState.imagesBackupMap[imgKey]; delete qbankState.imagesBackupMap[`img_q_${qId}`]; }
    const q = qbankState.rawQuestions.find(x => String(x.id) === String(qId));
    if (q) {
        q.imageUrl = "";
        q.imageCloudinaryUrl = "";
        q.imageImgbbUrl = "";
        q.imageBackupUrl = "";
        q.imageDriveFileId = "";
        q.imageDriveUrl = "";
        q.imageDriveFolderUrl = "";
        q.imageDrivePath = "";
        q.imageDriveFilename = "";
        q._driveBackingUp = false;
        q._driveJustSaved = false;
        q._driveSaveFailed = false;
        delete q._isReplacingImage;
        delete q.imageSources;
        delete q.preferredImageSource;
    }
    _autoBackupFailedIdsThisSession.delete(String(qId));
    const idxCache = (typeof getQbankIndexCache === "function") ? getQbankIndexCache() : null;
    if (idxCache) idxCache.imageStatsCache = null;
    saveQbankDraftState(false);
    (window.renderQbankQuestions || renderQbankQuestions)({ folderNavOnly: true });
    if (typeof refreshQbankExamPreviewModalIfOpen === "function") refreshQbankExamPreviewModalIfOpen();
    showQbankToast("🗑️ Đã xóa ảnh của câu hỏi.", "info");
}

// Xuất ra window scope
window.formatPendingExamDateTime = formatPendingExamDateTime;
window.ensureQbankImageBackupModuleLoaded = ensureQbankImageBackupModuleLoaded;
window.resolveQuestionTargetFolderNameForDrive = resolveQuestionTargetFolderNameForDrive;
window.toggleQbankTreeVisMenu = toggleQbankTreeVisMenu;
window.closeQbankTreeVisMenu = closeQbankTreeVisMenu;
window.setQbankTreeVisOption = setQbankTreeVisOption;
window.setAllQbankTreeVisOptions = setAllQbankTreeVisOptions;
window.toggleQbankMidRowsVisMenu = toggleQbankMidRowsVisMenu;
window.closeQbankMidRowsVisMenu = closeQbankMidRowsVisMenu;
window.setQbankMidRowVisibility = setQbankMidRowVisibility;
window.setAllQbankMidRowsVisibility = setAllQbankMidRowsVisibility;
window.applyQbankMidRowsVisibility = applyQbankMidRowsVisibility;
window.ensureQbankLoadTimePillInDOM = ensureQbankLoadTimePillInDOM;
window.renderQbankLoadTimePillUI = renderQbankLoadTimePillUI;
window.syncQbankOnlySelectedButtonUI = syncQbankOnlySelectedButtonUI;
window.ensureQbankMidSearchBarInDOM = ensureQbankMidSearchBarInDOM;
window.ensureQbankDriveSyncBannerInDOM = ensureQbankDriveSyncBannerInDOM;
window.updateQbankDriveSyncBanner = updateQbankDriveSyncBanner;
window.hideQbankDriveSyncBanner = hideQbankDriveSyncBanner;
window.onQbankMidSearchInput = onQbankMidSearchInput;
window.clearQbankMidSearch = clearQbankMidSearch;
window.toggleQbankOnlySelectedFilter = toggleQbankOnlySelectedFilter;
window.sanitizeIncomingQuestionPartForKho = sanitizeIncomingQuestionPartForKho;
window.normalizeQuestionAnswerOnTransfer = normalizeQuestionAnswerOnTransfer;
window.closeClassTransferKhoPopover = closeClassTransferKhoPopover;
window.transferClassExamToQBank = transferClassExamToQBank;
window.executeTransferClassExamToKho = executeTransferClassExamToKho;
window.ensureQbankUploadDropdownInDOM = ensureQbankUploadDropdownInDOM;
window.updateQbankUploadMenuCounts = updateQbankUploadMenuCounts;
window.closeQbankUploadMenu = closeQbankUploadMenu;
window.toggleQbankUploadMenu = toggleQbankUploadMenu;
window.triggerQbankUpload = triggerQbankUpload;
window.openPendingRootFolder = openPendingRootFolder;
window.openPendingKhoFolder = openPendingKhoFolder;
window.openPendingExamDetail = openPendingExamDetail;
window.navigatePendingBack = navigatePendingBack;
window.exitPendingBrowserToAll = exitPendingBrowserToAll;
window.triggerDirectKhoFileUpload = triggerDirectKhoFileUpload;
window.handleKhoDropZoneDragOver = handleKhoDropZoneDragOver;
window.handleKhoDropZoneDragLeave = handleKhoDropZoneDragLeave;
window.handleKhoDropZoneDrop = handleKhoDropZoneDrop;
window.importFilesIntoPendingKho = importFilesIntoPendingKho;
window.movePendingExamOrder = movePendingExamOrder;
window.renamePendingExam = renamePendingExam;
window.deletePendingExam = deletePendingExam;
window.openMovePendingExamKhoModal = openMovePendingExamKhoModal;
window.executeMovePendingExamToKho = executeMovePendingExamToKho;
window.selectAllQuestionsInActivePendingExam = selectAllQuestionsInActivePendingExam;
window.toggleLeafMatrixDisplay = toggleLeafMatrixDisplay;
window.handleLeafTreeDragOver = handleLeafTreeDragOver;
window.handleLeafTreeDragLeave = handleLeafTreeDragLeave;
window.renderQbankTree = renderQbankTree;
window.handleFolderNodeClick = handleFolderNodeClick;
window.setFilterByNodePart = setFilterByNodePart;
window.handleMatrixCellClick = handleMatrixCellClick;
window.syncAssignModeButtonsUI = syncAssignModeButtonsUI;
window.clearQbankFilter = clearQbankFilter;
window.toggleQbankAssignMode = toggleQbankAssignMode;
window.toggleHideAssignedQuestions = toggleHideAssignedQuestions;
window.promptRenameFolder = promptRenameFolder;
window.promptAddRootFolder = promptAddRootFolder;
window.promptAddChildFolder = promptAddChildFolder;
window.promptChangeFolderColor = promptChangeFolderColor;
window.promptDeleteFolder = promptDeleteFolder;
window.selectQbankFolder = selectQbankFolder;
window.handleDropZoneOver = handleDropZoneOver;
window.handleDropZoneLeave = handleDropZoneLeave;
window.handleDropZoneDrop = handleDropZoneDrop;
window.assignSelectedQuestionsToMatrix = assignSelectedQuestionsToMatrix;
window.applyMatrixToQuestion = applyMatrixToQuestion;
window.unassignQbankQuestion = unassignQbankQuestion;
window.pruneStaleSelectedQuestionIds = pruneStaleSelectedQuestionIds;
window.updateQbankDeleteSelectedButtonUI = updateQbankDeleteSelectedButtonUI;
window.toggleQbankDeleteMultiMenu = toggleQbankDeleteMultiMenu;
window.closeQbankDeleteMultiMenu = closeQbankDeleteMultiMenu;
window.executeQbankMultiDelete = executeQbankMultiDelete;
window.deleteSelectedQbankQuestions = deleteSelectedQbankQuestions;
window.deleteQbankQuestion = deleteQbankQuestion;
window.promptMoveQuestion = promptMoveQuestion;
window.executeMoveQbankQuestion = executeMoveQbankQuestion;
window.getFilteredAndSortedQuestions = getFilteredAndSortedQuestions;
window.updateQbankMatrixStats = updateQbankMatrixStats;
window.filterByGlobalPart = filterByGlobalPart;
window.filterByGlobalCell = filterByGlobalCell;
window.renderQbankQuestions = renderQbankQuestions;
window.handleQuestionDragStart = handleQuestionDragStart;
window.handleQuestionDragEnd = handleQuestionDragEnd;
window.toggleSelectQuestion = toggleSelectQuestion;
window.clearSelectedQuestions = clearSelectedQuestions;
window.triggerQBankPaste = triggerQBankPaste;
window.triggerQBankFileSelect = triggerQBankFileSelect;
window.uploadImageToHostOrDrive = uploadImageToHostOrDrive;
window.handleQBankImgSelect = handleQBankImgSelect;
window.reloadQBankImg = reloadQBankImg;
window.backupSingleQbankImageToDrive = backupSingleQbankImageToDrive;
window.deleteQBankImg = deleteQBankImg;
window.dismissQBankWaitingBox = dismissQBankWaitingBox;
window.copyEncodedQuestionIdFallback = copyEncodedQuestionIdFallback;
window.buildHeaderDriveStatusBadgeHtml = buildHeaderDriveStatusBadgeHtml;
window.buildDriveBackupBadgeHtml = buildDriveBackupBadgeHtml;
window.showDriveSavedInfoToast = showDriveSavedInfoToast;
window.updateCardDriveBadgeInDOM = updateCardDriveBadgeInDOM;
window.syncDriveMetadataToAllActiveStores = syncDriveMetadataToAllActiveStores;
window.getQbankImageStats = getQbankImageStats;
window.getQbankQuestionsNeedingDriveBackup = getQbankQuestionsNeedingDriveBackup;
window.updateAutoBackupButtonUI = updateAutoBackupButtonUI;
window.stopAutoBackupQbankImages = stopAutoBackupQbankImages;
window.runAutoBackupAllQbankImagesToDrive = runAutoBackupAllQbankImagesToDrive;
