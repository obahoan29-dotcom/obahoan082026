/* =========================================================================
   FILE: quan-ly-tai-khoan-hoc-sinh.js
   QUẢN LÝ TÀI KHOẢN & MẬT KHẨU HỌC SINH TẤT CẢ CÁC LỚP (DẠNG SHEET EXCEL)
   - KÉO CHỈNH ĐỘ RỘNG CÁC CỘT (CHUỘT + CẢM ỨNG, LƯU KÍCH THƯỚC)
   - TỰ ĐỘNG XẾP TĂNG DẦN THEO SBD + TỰ NHẢY HÀNG KHI NHẬP XONG SBD MỚI
   - NÚT LÙI (UNDO) Ở ĐẦU THANH CÔNG CỤ (PHỤC HỒI XÓA / SỬA / RESET / UPLOAD)
   - ĐỒNG BỘ SUPABASE + TỐI ƯU CACHE 15 PHÚT CHO HỌC SINH (TRÁNH TẢI LẶP 3 LẦN/LƯỢT THI)
   - TƯƠNG THÍCH 100% VỚI student-exam-flow.js, portal-results-core.js, portal-tuluan-core.js VÀ thi.html
   ========================================================================= */

(function () {
    "use strict";

    const QLHS_SUPA_KEY = "student_accounts_db_v1";
    const QLHS_LEGACY_PASS_KEY = "student_custom_passwords";
    const QLHS_LOCAL_CACHE_KEY = "qlhs_student_accounts_cache_v1";
    const QLHS_COL_WIDTHS_KEY = "qlhs_col_widths_v1";
    const QLHS_CACHE_TTL_MS = 15 * 60 * 1000; // 15 phút cache cho HS -> giảm ~90% Egress
    const QLHS_MAX_UNDO = 30;

    // Lưu bản snapshot accounts-data.js gốc để chuyển đổi lần đầu
    const QLHS_LEGACY_ACCOUNTS_SNAPSHOT = (function () {
        try {
            if (typeof window.STUDENT_ACCOUNTS === "object" && window.STUDENT_ACCOUNTS) {
                return JSON.parse(JSON.stringify(window.STUDENT_ACCOUNTS));
            }
        } catch (e) {}
        return null;
    })();

    const QLHS_STANDARD_CLASSES = [
        { id: "lop-11a", label: "Lớp 11A", icon: "🏫" },
        { id: "lop-11c", label: "Lớp 11C", icon: "🏫" },
        { id: "lop-10p", label: "Lớp 10P", icon: "🏫" },
        { id: "lop-11e", label: "Lớp 11E", icon: "🏫" },
        { id: "them-10", label: "Thêm 10", icon: "📐" },
        { id: "them-11", label: "Thêm 11", icon: "✍️" },
        { id: "them-12", label: "Thêm 12", icon: "🎓" },
        { id: "hsg-toan-11", label: "HSG Toán 11", icon: "🏆" }
    ];

    const QLHS_DEFAULT_COL_WIDTHS = {
        stt: 48,
        fullName: 205,
        className: 105,
        sbd: 115,
        username: 185,
        password: 175,
        reset: 92,
        del: 62
    };

    let qlhsStudents = [];
    let qlhsInitialized = false;
    let qlhsActiveSheetId = "lop-11a";
    let qlhsSearchTerm = "";
    let qlhsIsLoaded = false;
    let qlhsLastCloudSyncAt = 0;
    let qlhsLoadPromise = null;
    let qlhsSaveDebounceTimer = null;

    // Lịch sử Undo (Nút Lùi)
    let qlhsUndoStack = [];
    let qlhsFocusSnapshot = null;
    let qlhsFocusRowId = null;
    let qlhsLastHighlightedRowId = null;
    let qlhsColWidths = loadSavedColumnWidths();

    // =========================================================================
    // 1. TIỆN ÍCH CHUẨN HÓA LỚP, TÊN, SẮP XẾP SBD & KẾT NỐI SUPABASE
    // =========================================================================
    function getSupaClientSafe() {
        try {
            if (typeof getSupabaseClient === "function") {
                const c = getSupabaseClient();
                if (c) return c;
            }
            if (typeof supabaseClient !== "undefined" && supabaseClient) return supabaseClient;
            if (typeof window.supabaseClient !== "undefined" && window.supabaseClient) return window.supabaseClient;
        } catch (e) {}
        return null;
    }

    function escHtml(s) {
        return String(s ?? "")
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;");
    }

    function escAttr(s) {
        return escHtml(s).replace(/"/g, "&quot;").replace(/'/g, "&#39;");
    }

    function foldText(str) {
        return String(str || "")
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .replace(/đ/g, "d")
            .replace(/Đ/g, "D")
            .toLowerCase()
            .replace(/\s+/g, " ")
            .trim();
    }

    function normText(str) {
        return String(str || "")
            .normalize("NFC")
            .toLowerCase()
            .replace(/\s+/g, " ")
            .trim();
    }

    function getSheetOrderIndex(sheetId) {
        const idx = QLHS_STANDARD_CLASSES.findIndex(c => c.id === sheetId);
        return idx === -1 ? 999 : idx;
    }

    function compareSbdAsc(a, b) {
        const sbdA = String(a?.sbd || "").trim();
        const sbdB = String(b?.sbd || "").trim();
        if (!sbdA && !sbdB) return 0;
        if (!sbdA) return 1;  // Hàng mới chưa có SBD nằm ở cuối để nhập thuận tiện
        if (!sbdB) return -1;

        const cmp = sbdA.localeCompare(sbdB, "vi", { numeric: true, sensitivity: "base" });
        if (cmp !== 0) return cmp;
        return String(a?.fullName || "").localeCompare(String(b?.fullName || ""), "vi");
    }

    function sortStudentsInPlace() {
        qlhsStudents.sort((a, b) => {
            const ordA = getSheetOrderIndex(a.sheetId);
            const ordB = getSheetOrderIndex(b.sheetId);
            if (ordA !== ordB) return ordA - ordB;
            if (a.sheetId !== b.sheetId) return String(a.sheetId || "").localeCompare(String(b.sheetId || ""));
            return compareSbdAsc(a, b);
        });
    }

    function resolveSheetIdFromClassOrSbd(rawClass, rawSbd, fallbackSheetId) {
        const clsFold = foldText(rawClass);
        const sbdLow = String(rawSbd || "").trim().toLowerCase();
        const isThemOrHsgFallback = ["them-10", "them-11", "them-12", "hsg-toan-11"].includes(fallbackSheetId);

        // 1. Khớp tên sheet tường minh trước
        if (clsFold === "lop-11a" || clsFold === "lop 11a") return "lop-11a";
        if (clsFold === "lop-11c" || clsFold === "lop 11c") return "lop-11c";
        if (clsFold === "lop-10p" || clsFold === "lop 10p") return "lop-10p";
        if (clsFold === "lop-11e" || clsFold === "lop 11e") return "lop-11e";
        if (clsFold === "them-10" || clsFold === "them 10" || clsFold === "t10") return "them-10";
        if (clsFold === "them-11" || clsFold === "them 11" || clsFold === "t11") return "them-11";
        if (clsFold === "them-12" || clsFold === "them 12" || clsFold === "t12") return "them-12";
        if (clsFold.includes("hsg")) return "hsg-toan-11";

        // 2. Nếu không phải đang đứng ở sheet Thêm/HSG thì mới suy ra lớp chính khóa từ chữ tắt 11a/11c/10p/11e
        if (!isThemOrHsgFallback) {
            if (clsFold === "11a") return "lop-11a";
            if (clsFold === "11c") return "lop-11c";
            if (clsFold === "10p") return "lop-10p";
            if (clsFold === "11e") return "lop-11e";
        }

        // 3. Suy luận theo tiền tố SBD
        if (/^11a\d*$/i.test(sbdLow) || sbdLow.startsWith("11a")) return "lop-11a";
        if (/^11c\d*$/i.test(sbdLow) || sbdLow.startsWith("11c")) return "lop-11c";
        if (/^10p\d*$/i.test(sbdLow) || sbdLow.startsWith("10p")) return "lop-10p";
        if (/^11e\d*$/i.test(sbdLow) || sbdLow.startsWith("11e")) return "lop-11e";
        if (/^hsg/i.test(sbdLow)) return "hsg-toan-11";
        if (/^10\d{2}$/.test(sbdLow)) return "them-10";
        if (/^11\d{2}$/.test(sbdLow)) return "them-11";
        if (/^12\d{2}$/.test(sbdLow)) return "them-12";

        if (fallbackSheetId && fallbackSheetId !== "__ALL__") return fallbackSheetId;
        if (clsFold === "11a") return "lop-11a";
        if (clsFold === "11c") return "lop-11c";
        if (clsFold === "10p") return "lop-10p";
        if (clsFold === "11e") return "lop-11e";
        if (rawClass) return "custom_" + clsFold.replace(/[^a-z0-9]/g, "_");
        return "lop-11a";
    }

    function getSheetLabelById(sheetId) {
        const found = QLHS_STANDARD_CLASSES.find(c => c.id === sheetId);
        if (found) return found.label;
        const st = qlhsStudents.find(x => x.sheetId === sheetId && x.className);
        return st ? st.className : sheetId;
    }

    function genRowId() {
        return "stu_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 7);
    }

    function sanitizeStudentRecord(raw, fallbackSheetId = "") {
        const fullName = String(raw.fullName || raw.name || raw.username || "").trim();
        const sbd = String(raw.sbd || "").trim();
        const sheetId = raw.sheetId
            ? resolveSheetIdFromClassOrSbd(raw.sheetId, sbd, raw.sheetId)
            : resolveSheetIdFromClassOrSbd(raw.className || raw.class, sbd, fallbackSheetId);
        const className = String(raw.className || raw.class || getSheetLabelById(sheetId)).trim();
        const username = String(raw.username || fullName).trim();
        const rawPass = String(raw.password ?? "").trim();
        const isCustomPass = Boolean(raw.isCustomPass) && rawPass !== "" && rawPass.toLowerCase() !== sbd.toLowerCase();
        const password = isCustomPass ? rawPass : sbd;

        return {
            id: String(raw.id || genRowId()),
            sheetId,
            fullName,
            className,
            sbd,
            username,
            password,
            isCustomPass,
            updatedAt: raw.updatedAt || Date.now()
        };
    }

    function isAdminAuthenticated() {
        try {
            if (typeof isAdminLoggedIn !== "undefined" && isAdminLoggedIn) return true;
            if (typeof safeLocal !== "undefined") {
                const logged = safeLocal.getItem("adminLoggedInSession");
                const exp = parseInt(safeLocal.getItem("admin_expires_at") || "0", 10);
                if (logged === "true" && (!exp || Date.now() < exp)) return true;
            }
            const rawLogged = localStorage.getItem("adminLoggedInSession");
            const rawExp = parseInt(localStorage.getItem("admin_expires_at") || "0", 10);
            if (rawLogged === "true" && (!rawExp || Date.now() < rawExp)) return true;
        } catch (e) {}
        return false;
    }

    // =========================================================================
    // 1B. LỊCH SỬ LÙI (UNDO) & ĐỘ RỘNG CỘT
    // =========================================================================
    function cloneStudentsList(arr) {
        try {
            return JSON.parse(JSON.stringify(arr || []));
        } catch (e) {
            return (arr || []).map(x => ({ ...x }));
        }
    }

    function pushUndoSnapshot(label = "Thao tác", customStudentsSnapshot = null) {
        const snapList = customStudentsSnapshot
            ? cloneStudentsList(customStudentsSnapshot)
            : cloneStudentsList(qlhsStudents);
        qlhsUndoStack.push({
            students: snapList,
            activeSheetId: qlhsActiveSheetId,
            label: String(label || "Thao tác")
        });
        if (qlhsUndoStack.length > QLHS_MAX_UNDO) {
            qlhsUndoStack.shift();
        }
        updateUndoButtonState();
    }

    function updateUndoButtonState() {
        const btn = document.getElementById("btn-qlhs-undo");
        if (!btn) return;
        const count = qlhsUndoStack.length;
        btn.disabled = (count === 0);
        if (count > 0) {
            const last = qlhsUndoStack[count - 1];
            btn.innerHTML = `<span>↩️</span> <span>Lùi (${count})</span>`;
            btn.title = `Lùi lại bước trước: ${last.label} (Ctrl+Z)`;
        } else {
            btn.innerHTML = `<span>↩️</span> <span>Lùi</span>`;
            btn.title = "Chưa có thao tác để lùi lại";
        }
    }

    window.qlhsUndoLastAction = async function (e) {
        if (e) { e.preventDefault(); e.stopPropagation(); }
        if (qlhsUndoStack.length === 0) return;

        const prev = qlhsUndoStack.pop();
        qlhsStudents = cloneStudentsList(prev.students).map(s => sanitizeStudentRecord(s));
        sortStudentsInPlace();
        if (prev.activeSheetId) qlhsActiveSheetId = prev.activeSheetId;

        qlhsFocusSnapshot = null;
        qlhsFocusRowId = null;

        updateUndoButtonState();
        renderSheetsTabs();
        renderStudentTable();
        setSyncStatus(`↩️ Đã lùi lại: ${prev.label}`, "ok");
        await saveAccountsToCloud(true);
    };

    window.qlhsCaptureFocusSnapshot = function (rowId) {
        qlhsFocusRowId = rowId;
        qlhsFocusSnapshot = cloneStudentsList(qlhsStudents);
    };

    function loadSavedColumnWidths() {
        try {
            const raw = localStorage.getItem(QLHS_COL_WIDTHS_KEY);
            if (raw) {
                const parsed = JSON.parse(raw);
                if (parsed && typeof parsed === "object") {
                    return { ...QLHS_DEFAULT_COL_WIDTHS, ...parsed };
                }
            }
        } catch (e) {}
        return { ...QLHS_DEFAULT_COL_WIDTHS };
    }

    function saveColumnWidthsToStorage() {
        try {
            localStorage.setItem(QLHS_COL_WIDTHS_KEY, JSON.stringify(qlhsColWidths));
        } catch (e) {}
    }

    function applyColumnWidthsToTable() {
        const table = document.getElementById("qlhs-excel-table");
        if (!table) return;
        let totalW = 0;
        Object.keys(QLHS_DEFAULT_COL_WIDTHS).forEach(key => {
            const w = Math.max(40, parseInt(qlhsColWidths[key] || QLHS_DEFAULT_COL_WIDTHS[key], 10));
            qlhsColWidths[key] = w;
            totalW += w;
            const col = table.querySelector(`col[data-col-key="${key}"]`);
            const th = table.querySelector(`th[data-col-key="${key}"]`);
            if (col) col.style.width = w + "px";
            if (th) th.style.width = w + "px";
        });
        table.style.width = Math.max(totalW, 680) + "px";
    }

    function initColumnResizers() {
        const table = document.getElementById("qlhs-excel-table");
        if (!table) return;
        applyColumnWidthsToTable();

        const resizers = table.querySelectorAll(".qlhs-col-resizer");
        resizers.forEach(handle => {
            if (handle.dataset.bound === "1") return;
            handle.dataset.bound = "1";

            const colKey = handle.getAttribute("data-col-key");

            const startDrag = (clientX, ev) => {
                if (ev) { ev.preventDefault(); ev.stopPropagation(); }
                const th = handle.closest("th");
                const col = table.querySelector(`col[data-col-key="${colKey}"]`);
                const startWidth = th ? th.getBoundingClientRect().width : (qlhsColWidths[colKey] || 120);
                handle.classList.add("is-resizing");
                document.body.style.cursor = "col-resize";

                const onMove = (moveX) => {
                    const delta = moveX - clientX;
                    const newW = Math.min(600, Math.max(40, Math.round(startWidth + delta)));
                    qlhsColWidths[colKey] = newW;
                    if (col) col.style.width = newW + "px";
                    if (th) th.style.width = newW + "px";
                    let sum = 0;
                    Object.keys(QLHS_DEFAULT_COL_WIDTHS).forEach(k => {
                        sum += (qlhsColWidths[k] || QLHS_DEFAULT_COL_WIDTHS[k]);
                    });
                    table.style.width = Math.max(sum, 680) + "px";
                };

                const onMouseMove = (mEv) => onMove(mEv.clientX);
                const onTouchMove = (tEv) => {
                    if (tEv.touches && tEv.touches[0]) {
                        tEv.preventDefault();
                        onMove(tEv.touches[0].clientX);
                    }
                };

                const endDrag = () => {
                    handle.classList.remove("is-resizing");
                    document.body.style.cursor = "";
                    saveColumnWidthsToStorage();
                    window.removeEventListener("mousemove", onMouseMove);
                    window.removeEventListener("mouseup", endDrag);
                    window.removeEventListener("touchmove", onTouchMove);
                    window.removeEventListener("touchend", endDrag);
                    window.removeEventListener("touchcancel", endDrag);
                };

                window.addEventListener("mousemove", onMouseMove);
                window.addEventListener("mouseup", endDrag);
                window.addEventListener("touchmove", onTouchMove, { passive: false });
                window.addEventListener("touchend", endDrag);
                window.addEventListener("touchcancel", endDrag);
            };

            handle.addEventListener("mousedown", (ev) => startDrag(ev.clientX, ev));
            handle.addEventListener("touchstart", (ev) => {
                if (ev.touches && ev.touches[0]) startDrag(ev.touches[0].clientX, ev);
            }, { passive: false });

            handle.addEventListener("dblclick", (ev) => {
                ev.preventDefault();
                ev.stopPropagation();
                qlhsColWidths[colKey] = QLHS_DEFAULT_COL_WIDTHS[colKey] || 120;
                applyColumnWidthsToTable();
                saveColumnWidthsToStorage();
            });
        });
    }

    // =========================================================================
    // 2. ĐỒNG BỘ VÀO window.STUDENT_ACCOUNTS & getAccountsForCategory()
    //    (GIỮ TƯƠNG THÍCH 100% VỚI thi.html, portal-results-core.js, portal-tuluan-core.js)
    // =========================================================================
    function buildListForCategoryFromQlhs(catId) {
        const list = qlhsStudents
            .filter(st => st.sheetId === catId)
            .slice()
            .sort(compareSbdAsc);
        return list.map((st, idx) => ({
            stt: idx + 1,
            pass: getEffectivePassword(st),
            sbd: st.sbd,
            username: st.username || st.fullName,
            name: st.fullName || st.username,
            className: st.className || getSheetLabelById(catId)
        }));
    }

    function syncStudentsIntoGlobalAccounts() {
        if (!qlhsInitialized && qlhsStudents.length === 0) return;

        const map = {};
        const allSheetIds = new Set(QLHS_STANDARD_CLASSES.map(c => c.id));
        qlhsStudents.forEach(s => { if (s.sheetId) allSheetIds.add(s.sheetId); });

        allSheetIds.forEach(sid => {
            map[sid] = buildListForCategoryFromQlhs(sid);
        });
        map["HSG Toán 11"] = map["hsg-toan-11"] || [];

        window.STUDENT_ACCOUNTS = map;

        // Ghi đè hàm getAccountsForCategory chuẩn từ Supabase (tương thích mọi nơi)
        window.getAccountsForCategory = function (categoryId) {
            const cat = String(categoryId || "").toLowerCase().trim();
            if (cat === "lop-11e" || cat.includes("11e")) return window.STUDENT_ACCOUNTS["lop-11e"] || [];
            if (cat === "lop-11c" || cat.includes("11c")) return window.STUDENT_ACCOUNTS["lop-11c"] || [];
            if (cat === "lop-11a" || cat.includes("11a")) return window.STUDENT_ACCOUNTS["lop-11a"] || [];
            if (cat === "lop-10p" || cat.includes("10p")) return window.STUDENT_ACCOUNTS["lop-10p"] || [];
            if (cat.includes("hsg")) return window.STUDENT_ACCOUNTS["hsg-toan-11"] || [];
            if (cat === "them-11" || cat.includes("them 11")) return window.STUDENT_ACCOUNTS["them-11"] || [];
            if (cat === "them-10" || cat.includes("them 10")) return window.STUDENT_ACCOUNTS["them-10"] || [];
            if (cat === "them-12" || cat.includes("them 12")) return window.STUDENT_ACCOUNTS["them-12"] || [];
            return window.STUDENT_ACCOUNTS[cat] || window.STUDENT_ACCOUNTS[categoryId] || [];
        };
    }

    function convertLegacySnapshotToStudents() {
        if (!QLHS_LEGACY_ACCOUNTS_SNAPSHOT) return [];
        const converted = [];
        const seenKeys = new Set();

        const order = ["lop-11a", "lop-11c", "lop-10p", "lop-11e", "them-10", "them-11", "them-12", "hsg-toan-11"];
        order.forEach(catKey => {
            const arr = QLHS_LEGACY_ACCOUNTS_SNAPSHOT[catKey];
            if (!Array.isArray(arr)) return;
            arr.forEach(acc => {
                const sbd = String(acc.sbd || "").trim();
                const fullName = String(acc.name || acc.username || "").trim();
                const rawUsername = String(acc.username || fullName || "").trim();
                const dedupKey = `${catKey}_${normText(sbd)}`;
                if (sbd && seenKeys.has(dedupKey)) return;
                if (sbd) seenKeys.add(dedupKey);

                // Khởi tạo mật khẩu mặc định = SBD, giữ nguyên username gốc để học sinh quen nhập vẫn vào được
                converted.push(sanitizeStudentRecord({
                    id: genRowId(),
                    sheetId: catKey,
                    fullName: fullName || rawUsername,
                    className: acc.className || getSheetLabelById(catKey),
                    sbd: sbd,
                    username: rawUsername || fullName,
                    password: sbd,
                    isCustomPass: false
                }, catKey));
            });
        });
        return converted;
    }

    async function loadAccountsFromCloud(force = false) {
        if (qlhsIsLoaded && !force && qlhsStudents.length > 0) {
            if (!qlhsLastCloudSyncAt || (Date.now() - qlhsLastCloudSyncAt) < QLHS_CACHE_TTL_MS) {
                return qlhsStudents;
            }
        }
        if (qlhsLoadPromise && !force) return qlhsLoadPromise;

        const task = (async () => {
            let cacheSyncedAt = 0;
            // 1. Đọc cache cục bộ trước để giao diện phản hồi tức thì
            try {
                const cached = localStorage.getItem(QLHS_LOCAL_CACHE_KEY);
                if (cached) {
                    const parsed = JSON.parse(cached);
                    if (parsed && Array.isArray(parsed.students)) {
                        qlhsStudents = parsed.students.map(s => sanitizeStudentRecord(s));
                        sortStudentsInPlace();
                        qlhsInitialized = true;
                        cacheSyncedAt = Number(parsed.updatedAt) || 0;
                        if (cacheSyncedAt > qlhsLastCloudSyncAt) qlhsLastCloudSyncAt = cacheSyncedAt;
                        syncStudentsIntoGlobalAccounts();
                    }
                }
            } catch (e) {}

            // Tối ưu Egress: Nếu không ép tải (force=false) và không phải Admin và cache mới đồng bộ < 15 phút -> dùng cache luôn!
            const isCacheFresh = cacheSyncedAt > 0 && (Date.now() - cacheSyncedAt) < QLHS_CACHE_TTL_MS;
            if (!force && !isAdminAuthenticated() && qlhsStudents.length > 0 && isCacheFresh) {
                qlhsIsLoaded = true;
                qlhsLoadPromise = null;
                return qlhsStudents;
            }

            // 2. Nạp từ Supabase (có timeout 4500ms chống treo khi mạng chậm)
            const client = getSupaClientSafe();
            let cloudSucceeded = false;
            if (client) {
                try {
                    const queryPromise = client
                        .from("app_key_values")
                        .select("value")
                        .eq("key", QLHS_SUPA_KEY)
                        .maybeSingle();

                    const timeoutPromise = new Promise(resolve =>
                        setTimeout(() => resolve({ data: null, error: new Error("timeout") }), 4500)
                    );

                    const { data, error } = await Promise.race([queryPromise, timeoutPromise]);

                    if (!error && data && data.value && Array.isArray(data.value.students)) {
                        qlhsStudents = data.value.students.map(s => sanitizeStudentRecord(s));
                        sortStudentsInPlace();
                        qlhsInitialized = true;
                        cloudSucceeded = true;
                        const nowMs = Date.now();
                        qlhsLastCloudSyncAt = nowMs;
                        try {
                            localStorage.setItem(QLHS_LOCAL_CACHE_KEY, JSON.stringify({
                                updatedAt: nowMs,
                                initialized: true,
                                students: qlhsStudents
                            }));
                        } catch (eCache) {}
                        syncStudentsIntoGlobalAccounts();
                    } else if (!error && (!data || !data.value)) {
                        const migrated = convertLegacySnapshotToStudents();
                        if (migrated.length > 0) {
                            qlhsStudents = migrated;
                            sortStudentsInPlace();
                            qlhsInitialized = true;
                            cloudSucceeded = true;
                            qlhsLastCloudSyncAt = Date.now();
                            syncStudentsIntoGlobalAccounts();
                            if (isAdminAuthenticated()) {
                                await saveAccountsToCloud(true);
                            }
                        }
                    }
                } catch (err) {
                    console.warn("Không đọc được bảng tài khoản từ Supabase:", err);
                }
            }

            // 3. Fallback an toàn nếu offline hoặc lần đầu lỗi mạng chưa có cache
            if (qlhsStudents.length === 0 && !qlhsInitialized) {
                const migrated = convertLegacySnapshotToStudents();
                if (migrated.length > 0) {
                    qlhsStudents = migrated;
                    sortStudentsInPlace();
                    qlhsInitialized = true;
                    syncStudentsIntoGlobalAccounts();
                }
            }

            if (cloudSucceeded) {
                qlhsIsLoaded = true;
            }
            qlhsLoadPromise = null;
            return qlhsStudents;
        })();

        qlhsLoadPromise = task;
        return task;
    }

    function setSyncStatus(text, type = "ok") {
        const el = document.getElementById("qlhs-sync-status");
        if (!el) return;
        el.textContent = text;
        el.className = "qlhs-sync-pill " + (type === "saving" ? "is-saving" : (type === "err" ? "is-err" : "is-ok"));
    }

    async function saveAccountsToCloud(immediate = false) {
        qlhsInitialized = true;
        sortStudentsInPlace();
        syncStudentsIntoGlobalAccounts();

        const nowMs = Date.now();
        qlhsLastCloudSyncAt = nowMs;
        try {
            localStorage.setItem(QLHS_LOCAL_CACHE_KEY, JSON.stringify({
                updatedAt: nowMs,
                initialized: true,
                students: qlhsStudents
            }));
        } catch (e) {}

        if (!immediate) {
            setSyncStatus("⏳ Đang lưu...", "saving");
            clearTimeout(qlhsSaveDebounceTimer);
            qlhsSaveDebounceTimer = setTimeout(() => saveAccountsToCloud(true), 450);
            return true;
        }

        const client = getSupaClientSafe();
        if (!client) {
            setSyncStatus("⚠️ Đã lưu tạm trên máy (chưa kết nối Supabase)", "err");
            return false;
        }

        setSyncStatus("⏳ Đang đồng bộ Supabase...", "saving");
        try {
            const payload = {
                version: 1,
                initialized: true,
                updatedAt: nowMs,
                students: qlhsStudents
            };
            const { error } = await client
                .from("app_key_values")
                .upsert({ key: QLHS_SUPA_KEY, value: payload });
            if (error) throw error;
            setSyncStatus(`🟢 Đã đồng bộ (${qlhsStudents.length} tài khoản)`, "ok");
            return true;
        } catch (err) {
            setSyncStatus("❌ Lỗi lưu Supabase: " + (err.message || err), "err");
            return false;
        }
    }

    async function clearLegacyStudentCustomPasswords(targetSbdOrAll = null) {
        const client = getSupaClientSafe();
        if (!client) return;
        try {
            if (targetSbdOrAll === "__ALL__") {
                await client.from("app_key_values").upsert({ key: QLHS_LEGACY_PASS_KEY, value: {} });
                return;
            }
            if (targetSbdOrAll) {
                const { data } = await client
                    .from("app_key_values")
                    .select("value")
                    .eq("key", QLHS_LEGACY_PASS_KEY)
                    .maybeSingle();
                if (data && data.value && typeof data.value === "object") {
                    const copy = { ...data.value };
                    delete copy[targetSbdOrAll];
                    delete copy[String(targetSbdOrAll).toLowerCase()];
                    await client.from("app_key_values").upsert({ key: QLHS_LEGACY_PASS_KEY, value: copy });
                }
            }
        } catch (e) {}
    }

    // =========================================================================
    // 3. GIAO DIỆN MODAL QUẢN LÝ TÀI KHOẢN HỌC SINH (ADMIN)
    // =========================================================================
    function ensureAdminModalDom() {
        if (document.getElementById("modal-qlhs-manager")) return;

        let root = document.getElementById("qlhs-modals-root");
        if (!root) {
            root = document.createElement("div");
            root.id = "qlhs-modals-root";
            document.body.appendChild(root);
        }

        root.innerHTML = `
            <div class="qlhs-modal-overlay" id="modal-qlhs-manager" onclick="if(event.target===this) closeStudentAccountsManagerModal();">
                <div class="qlhs-modal-card" onclick="event.stopPropagation()">
                    <div class="qlhs-modal-header">
                        <div class="qlhs-title-wrap">
                            <span class="qlhs-header-icon">👥</span>
                            <div style="min-width:0;">
                                <h3>QUẢN LÝ TÀI KHOẢN &amp; MẬT KHẨU HỌC SINH</h3>
                                <small>Mỗi lớp 1 sheet • Tự xếp tăng dần theo SBD • Kéo mép tiêu đề cột để chỉnh độ rộng</small>
                            </div>
                        </div>
                        <div class="qlhs-header-right">
                            <span id="qlhs-sync-status" class="qlhs-sync-pill is-ok">🟢 Sẵn sàng</span>
                            <button type="button" class="qlhs-close-btn" onclick="closeStudentAccountsManagerModal()" title="Đóng">✕</button>
                        </div>
                    </div>

                    <div class="qlhs-toolbar">
                        <div class="qlhs-toolbar-left">
                            <button type="button" class="qlhs-btn qlhs-btn-undo" id="btn-qlhs-undo" onclick="qlhsUndoLastAction(event)" disabled title="Lùi lại thao tác vừa làm (Ctrl+Z)">
                                <span>↩️</span> <span>Lùi</span>
                            </button>
                            <button type="button" class="qlhs-btn qlhs-btn-add" onclick="qlhsAddNewStudentRow()">
                                ➕ Thêm mới
                            </button>
                            <button type="button" class="qlhs-btn qlhs-btn-sample" onclick="qlhsDownloadSampleExcel()" title="Tải file Excel mẫu gồm 3 cột trống: Họ và tên, Lớp, Số báo danh">
                                📥 Mẫu Excel
                            </button>
                            <button type="button" class="qlhs-btn qlhs-btn-upload" onclick="document.getElementById('qlhs-excel-upload-input').click()" title="Chọn file Excel đã dán tên, lớp, SBD để tải lên ngay">
                                📤 Upload Excel
                            </button>
                            <button type="button" class="qlhs-btn qlhs-btn-export" onclick="qlhsExportCurrentExcel()" title="Xuất danh sách tài khoản lớp đang xem ra file Excel">
                                📊 Xuất Excel
                            </button>
                            <input type="file" id="qlhs-excel-upload-input" accept=".xlsx,.xls,.csv" style="display:none" onchange="qlhsHandleExcelUpload(this)">
                            <button type="button" class="qlhs-btn qlhs-btn-reset-all" onclick="qlhsResetAllPasswords()" title="Xóa hết toàn bộ mật khẩu đã đặt của tất cả học sinh, đưa về mặc định = Số báo danh">
                                🔄 Reset tổng MK
                            </button>
                            <button type="button" class="qlhs-btn qlhs-btn-save" onclick="qlhsManualSaveNow()">
                                💾 Lưu ngay
                            </button>
                        </div>
                        <div class="qlhs-toolbar-right">
                            <input type="text" id="qlhs-search-input" class="qlhs-search-input" placeholder="🔍 Tìm tên, SBD..." oninput="qlhsOnSearchInput(this.value)">
                        </div>
                    </div>

                    <div class="qlhs-sheets-bar" id="qlhs-sheets-bar"></div>

                    <div class="qlhs-table-wrap" id="qlhs-table-wrap">
                        <table class="qlhs-excel-table" id="qlhs-excel-table">
                            <colgroup>
                                <col data-col-key="stt">
                                <col data-col-key="fullName">
                                <col data-col-key="className">
                                <col data-col-key="sbd">
                                <col data-col-key="username">
                                <col data-col-key="password">
                                <col data-col-key="reset">
                                <col data-col-key="del">
                            </colgroup>
                            <thead>
                                <tr>
                                    <th data-col-key="stt" style="text-align:center;">
                                        <span>STT</span>
                                        <span class="qlhs-col-resizer" data-col-key="stt" title="Kéo để chỉnh độ rộng cột (Nhấp đúp đặt lại)"></span>
                                    </th>
                                    <th data-col-key="fullName">
                                        <span>Họ và tên <small>(vào thi)</small></span>
                                        <span class="qlhs-col-resizer" data-col-key="fullName" title="Kéo để chỉnh độ rộng cột (Nhấp đúp đặt lại)"></span>
                                    </th>
                                    <th data-col-key="className">
                                        <span>Lớp</span>
                                        <span class="qlhs-col-resizer" data-col-key="className" title="Kéo để chỉnh độ rộng cột (Nhấp đúp đặt lại)"></span>
                                    </th>
                                    <th data-col-key="sbd">
                                        <span>SBD ▲</span>
                                        <span class="qlhs-col-resizer" data-col-key="sbd" title="Kéo để chỉnh độ rộng cột (Nhấp đúp đặt lại)"></span>
                                    </th>
                                    <th data-col-key="username">
                                        <span>Tên đăng nhập</span>
                                        <span class="qlhs-col-resizer" data-col-key="username" title="Kéo để chỉnh độ rộng cột (Nhấp đúp đặt lại)"></span>
                                    </th>
                                    <th data-col-key="password">
                                        <span>Mật khẩu <small>(= SBD)</small></span>
                                        <span class="qlhs-col-resizer" data-col-key="password" title="Kéo để chỉnh độ rộng cột (Nhấp đúp đặt lại)"></span>
                                    </th>
                                    <th data-col-key="reset" style="text-align:center;">
                                        <span>Reset MK</span>
                                        <span class="qlhs-col-resizer" data-col-key="reset" title="Kéo để chỉnh độ rộng cột (Nhấp đúp đặt lại)"></span>
                                    </th>
                                    <th data-col-key="del" style="text-align:center;">
                                        <span>Xóa</span>
                                        <span class="qlhs-col-resizer" data-col-key="del" title="Kéo để chỉnh độ rộng cột (Nhấp đúp đặt lại)"></span>
                                    </th>
                                </tr>
                            </thead>
                            <tbody id="qlhs-table-tbody"></tbody>
                        </table>
                        <datalist id="qlhs-class-datalist"></datalist>
                    </div>

                    <div class="qlhs-modal-footer">
                        <span id="qlhs-footer-stats">Tổng cộng: 0 học sinh</span>
                        <span class="qlhs-footer-tip">💡 Nhập xong ô SBD tự động xếp tăng dần • Kéo mép cột chỉnh độ rộng • Lỡ xóa bấm <b>↩️ Lùi</b></span>
                    </div>
                </div>
            </div>
        `;

        initColumnResizers();
        updateUndoButtonState();

        // Hỗ trợ Ctrl+Z để lùi nhanh khi đang mở modal
        const modalEl = document.getElementById("modal-qlhs-manager");
        if (modalEl && !modalEl.dataset.undoKeyBound) {
            modalEl.dataset.undoKeyBound = "1";
            modalEl.addEventListener("keydown", function (ev) {
                if ((ev.ctrlKey || ev.metaKey) && String(ev.key || "").toLowerCase() === "z") {
                    const active = document.activeElement;
                    const isEditingText = active && active.classList && active.classList.contains("qlhs-cell-input");
                    if (!isEditingText && qlhsUndoStack.length > 0) {
                        ev.preventDefault();
                        window.qlhsUndoLastAction();
                    }
                }
            });
        }
    }

    function getAllSheetDefs() {
        const list = QLHS_STANDARD_CLASSES.map(c => ({ ...c }));
        const known = new Set(list.map(c => c.id));
        qlhsStudents.forEach(s => {
            if (s.sheetId && !known.has(s.sheetId)) {
                known.add(s.sheetId);
                list.push({ id: s.sheetId, label: s.className || s.sheetId, icon: "📘" });
            }
        });
        return list;
    }

    function renderSheetsTabs() {
        const bar = document.getElementById("qlhs-sheets-bar");
        const datalist = document.getElementById("qlhs-class-datalist");
        if (!bar) return;

        const sheets = getAllSheetDefs();
        if (datalist) {
            datalist.innerHTML = sheets.map(c => `<option value="${escAttr(c.label)}"></option>`).join("");
        }

        const counts = {};
        qlhsStudents.forEach(s => {
            counts[s.sheetId] = (counts[s.sheetId] || 0) + 1;
        });

        let html = sheets.map(s => {
            const cnt = counts[s.id] || 0;
            const active = qlhsActiveSheetId === s.id ? "active" : "";
            return `
                <button type="button" class="qlhs-sheet-tab ${active}" onclick="qlhsSelectSheet('${escAttr(s.id)}')">
                    <span>${s.icon}</span>
                    <span>${escHtml(s.label)}</span>
                    <span class="qlhs-sheet-count">${cnt}</span>
                </button>
            `;
        }).join("");

        html += `
            <button type="button" class="qlhs-sheet-tab qlhs-sheet-all ${qlhsActiveSheetId === "__ALL__" ? "active" : ""}" onclick="qlhsSelectSheet('__ALL__')">
                <span>🌐</span>
                <span>Tất cả</span>
                <span class="qlhs-sheet-count">${qlhsStudents.length}</span>
            </button>
        `;
        bar.innerHTML = html;
    }

    function renderStudentTable() {
        const tbody = document.getElementById("qlhs-table-tbody");
        const footerStats = document.getElementById("qlhs-footer-stats");
        if (!tbody) return;

        applyColumnWidthsToTable();

        const q = foldText(qlhsSearchTerm);
        const rows = qlhsStudents
            .filter(st => {
                if (qlhsActiveSheetId !== "__ALL__" && st.sheetId !== qlhsActiveSheetId) return false;
                if (!q) return true;
                return (
                    foldText(st.fullName).includes(q) ||
                    foldText(st.sbd).includes(q) ||
                    foldText(st.username).includes(q) ||
                    foldText(st.className).includes(q)
                );
            })
            .slice()
            .sort((a, b) => {
                if (qlhsActiveSheetId === "__ALL__") {
                    const ordA = getSheetOrderIndex(a.sheetId);
                    const ordB = getSheetOrderIndex(b.sheetId);
                    if (ordA !== ordB) return ordA - ordB;
                }
                return compareSbdAsc(a, b);
            });

        // Đếm trùng SBD trong cùng sheet để cảnh báo nhẹ
        const sbdCountInSheet = {};
        qlhsStudents.forEach(s => {
            const k = `${s.sheetId}__${normText(s.sbd)}`;
            if (normText(s.sbd)) sbdCountInSheet[k] = (sbdCountInSheet[k] || 0) + 1;
        });

        if (footerStats) {
            const scopeLabel = qlhsActiveSheetId === "__ALL__" ? "Tất cả các lớp" : getSheetLabelById(qlhsActiveSheetId);
            footerStats.innerHTML = `Đang xem: <b>${escHtml(scopeLabel)}</b> (${rows.length} HS) • Toàn trường: <b>${qlhsStudents.length}</b>`;
        }

        if (rows.length === 0) {
            tbody.innerHTML = `
                <tr>
                    <td colspan="8" style="text-align:center; padding: 30px 12px; color:#64748b; font-weight:700; white-space: normal;">
                        ${q ? "Không tìm thấy học sinh khớp từ khóa." : `Chưa có tài khoản nào trong <b>${escHtml(qlhsActiveSheetId === "__ALL__" ? "hệ thống" : getSheetLabelById(qlhsActiveSheetId))}</b>.<br>Hãy bấm <b>[➕ Thêm mới]</b> hoặc <b>[📤 Upload Excel]</b>!`}
                    </td>
                </tr>
            `;
            return;
        }

        tbody.innerHTML = rows.map((st, idx) => {
            const effectivePass = getEffectivePassword(st);
            const isDefault = !st.isCustomPass || effectivePass.toLowerCase() === String(st.sbd || "").toLowerCase();
            const dupKey = `${st.sheetId}__${normText(st.sbd)}`;
            const isDupSbd = normText(st.sbd) !== "" && (sbdCountInSheet[dupKey] || 0) > 1;
            const highlightClass = (qlhsLastHighlightedRowId === st.id) ? "qlhs-row-just-sorted" : "";

            return `
                <tr data-row-id="${escAttr(st.id)}" class="${highlightClass}">
                    <td class="qlhs-td-stt">${idx + 1}</td>
                    <td>
                        <input type="text" class="qlhs-cell-input qlhs-cell-name" value="${escAttr(st.fullName)}"
                               placeholder="Nhập họ và tên..."
                               onfocus="qlhsCaptureFocusSnapshot('${escAttr(st.id)}')"
                               oninput="qlhsLiveCellEdit('${escAttr(st.id)}', 'fullName', this.value, this)"
                               onchange="qlhsCommitCellEdit('${escAttr(st.id)}', 'fullName', this.value)"
                               onkeydown="if(event.key==='Enter'){event.preventDefault(); this.blur();}">
                    </td>
                    <td>
                        <input type="text" class="qlhs-cell-input" list="qlhs-class-datalist" value="${escAttr(st.className)}"
                               placeholder="Lớp..."
                               onfocus="qlhsCaptureFocusSnapshot('${escAttr(st.id)}')"
                               onchange="qlhsCommitCellEdit('${escAttr(st.id)}', 'className', this.value)"
                               onkeydown="if(event.key==='Enter'){event.preventDefault(); this.blur();}">
                    </td>
                    <td>
                        <input type="text" class="qlhs-cell-input qlhs-cell-sbd ${isDupSbd ? "qlhs-sbd-dup" : ""}" value="${escAttr(st.sbd)}"
                               placeholder="SBD..."
                               title="${isDupSbd ? "⚠️ SBD này đang bị trùng trong lớp!" : "Nhập xong tự xếp tăng dần theo SBD"}"
                               onfocus="qlhsCaptureFocusSnapshot('${escAttr(st.id)}')"
                               oninput="qlhsLiveCellEdit('${escAttr(st.id)}', 'sbd', this.value, this)"
                               onchange="qlhsCommitCellEdit('${escAttr(st.id)}', 'sbd', this.value)"
                               onkeydown="if(event.key==='Enter'){event.preventDefault(); this.blur();}">
                    </td>
                    <td>
                        <input type="text" class="qlhs-cell-input qlhs-cell-username" value="${escAttr(st.username)}"
                               placeholder="Tên đăng nhập..."
                               onfocus="qlhsCaptureFocusSnapshot('${escAttr(st.id)}')"
                               onchange="qlhsCommitCellEdit('${escAttr(st.id)}', 'username', this.value)"
                               onkeydown="if(event.key==='Enter'){event.preventDefault(); this.blur();}">
                    </td>
                    <td>
                        <div class="qlhs-pass-cell-wrap">
                            <input type="text" class="qlhs-cell-input qlhs-cell-pass" value="${escAttr(effectivePass)}"
                                   placeholder="Mật khẩu..."
                                   onfocus="qlhsCaptureFocusSnapshot('${escAttr(st.id)}')"
                                   onchange="qlhsCommitCellEdit('${escAttr(st.id)}', 'password', this.value)"
                                   onkeydown="if(event.key==='Enter'){event.preventDefault(); this.blur();}">
                            <span class="qlhs-pass-tag ${isDefault ? "is-def" : "is-custom"}" title="${isDefault ? "Mật khẩu mặc định trùng SBD" : "Mật khẩu đã thay đổi"}">
                                ${isDefault ? "MĐ" : "Đã đổi"}
                            </span>
                        </div>
                    </td>
                    <td style="text-align:center;">
                        <button type="button" class="qlhs-row-btn qlhs-row-reset" onclick="qlhsResetSinglePassword('${escAttr(st.id)}')" title="Reset mật khẩu về trùng Số báo danh">
                            🔄 Reset
                        </button>
                    </td>
                    <td style="text-align:center;">
                        <button type="button" class="qlhs-row-btn qlhs-row-del" onclick="qlhsDeleteStudentRow('${escAttr(st.id)}')" title="Xóa hàng này">
                            🗑️
                        </button>
                    </td>
                </tr>
            `;
        }).join("");

        if (qlhsLastHighlightedRowId) {
            const targetTr = tbody.querySelector(`tr[data-row-id="${CSS.escape(qlhsLastHighlightedRowId)}"]`);
            if (targetTr) {
                targetTr.scrollIntoView({ behavior: "smooth", block: "nearest" });
            }
            const clearId = qlhsLastHighlightedRowId;
            setTimeout(() => {
                if (qlhsLastHighlightedRowId === clearId) qlhsLastHighlightedRowId = null;
                const el = document.querySelector(`tr[data-row-id="${CSS.escape(clearId)}"]`);
                if (el) el.classList.remove("qlhs-row-just-sorted");
            }, 1600);
        }
    }

    // =========================================================================
    // 4. THAO TÁC ADMIN TRONG MODAL QUẢN LÝ TÀI KHOẢN
    // =========================================================================
    window.openStudentAccountsManagerModal = async function (e) {
        if (e) { e.preventDefault(); e.stopPropagation(); }
        if (!isAdminAuthenticated()) {
            alert("⚠️ Vui lòng đăng nhập quyền Quản trị viên (Admin) trước!");
            return;
        }

        ensureAdminModalDom();
        document.getElementById("modal-qlhs-manager").style.display = "flex";
        setSyncStatus("⏳ Đang tải danh sách...", "saving");
        await loadAccountsFromCloud(true);
        sortStudentsInPlace();
        setSyncStatus(`🟢 Đã đồng bộ (${qlhsStudents.length} tài khoản)`, "ok");
        renderSheetsTabs();
        renderStudentTable();
    };

    window.closeStudentAccountsManagerModal = function () {
        const modal = document.getElementById("modal-qlhs-manager");
        if (modal) modal.style.display = "none";
    };

    window.qlhsSelectSheet = function (sheetId) {
        qlhsActiveSheetId = sheetId;
        renderSheetsTabs();
        renderStudentTable();
    };

    window.qlhsOnSearchInput = function (val) {
        qlhsSearchTerm = val || "";
        renderStudentTable();
    };

    window.qlhsAddNewStudentRow = function () {
        pushUndoSnapshot("Thêm hàng mới");

        const targetSheetId = qlhsActiveSheetId === "__ALL__" ? "lop-11a" : qlhsActiveSheetId;
        const targetLabel = getSheetLabelById(targetSheetId);
        const newRow = sanitizeStudentRecord({
            id: genRowId(),
            sheetId: targetSheetId,
            fullName: "",
            className: targetLabel,
            sbd: "",
            username: "",
            password: "",
            isCustomPass: false
        }, targetSheetId);

        qlhsStudents.push(newRow);
        renderSheetsTabs();
        renderStudentTable();

        const wrap = document.getElementById("qlhs-table-wrap");
        if (wrap) wrap.scrollTop = wrap.scrollHeight;

        const tr = document.querySelector(`tr[data-row-id="${CSS.escape(newRow.id)}"]`);
        if (tr) {
            const nameInput = tr.querySelector(".qlhs-cell-name");
            if (nameInput) nameInput.focus();
        }
        saveAccountsToCloud(false);
    };

    window.qlhsLiveCellEdit = function (id, field, val, inputEl) {
        const st = qlhsStudents.find(x => x.id === id);
        if (!st) return;
        const tr = inputEl ? inputEl.closest("tr") : null;

        if (field === "fullName") {
            const prevName = st.fullName;
            st.fullName = val;
            if (!st.username || normText(st.username) === normText(prevName)) {
                st.username = val;
                if (tr) {
                    const uInp = tr.querySelector(".qlhs-cell-username");
                    if (uInp) uInp.value = val;
                }
            }
        } else if (field === "sbd") {
            const prevSbd = st.sbd;
            st.sbd = val;
            if (!st.isCustomPass || st.password === prevSbd) {
                st.password = val;
                st.isCustomPass = false;
                if (tr) {
                    const pInp = tr.querySelector(".qlhs-cell-pass");
                    if (pInp) pInp.value = val;
                }
            }
        }
    };

    window.qlhsCommitCellEdit = function (id, field, rawVal) {
        const st = qlhsStudents.find(x => x.id === id);
        if (!st) return;

        // Lưu Undo snapshot nếu giá trị thực sự thay đổi so với lúc focus
        if (qlhsFocusSnapshot && qlhsFocusRowId === id) {
            const beforeRow = qlhsFocusSnapshot.find(x => x.id === id);
            const afterPreview = String(rawVal ?? "").trim();
            const beforeFieldVal = beforeRow ? String(beforeRow[field] ?? "").trim() : "";
            if (beforeFieldVal !== afterPreview) {
                pushUndoSnapshot("Sửa " + (st.fullName || st.sbd || "ô dữ liệu"), qlhsFocusSnapshot);
            }
        }
        qlhsFocusSnapshot = null;
        qlhsFocusRowId = null;

        const val = String(rawVal ?? "").trim();

        if (field === "fullName") {
            const prevName = st.fullName;
            st.fullName = val;
            if (!st.username || normText(st.username) === normText(prevName)) {
                st.username = val;
            }
        } else if (field === "className") {
            st.className = val || getSheetLabelById(st.sheetId);
            const clsFold = foldText(st.className);
            const explicitSheetMap = {
                "lop-11a": "lop-11a", "lop 11a": "lop-11a",
                "lop-11c": "lop-11c", "lop 11c": "lop-11c",
                "lop-10p": "lop-10p", "lop 10p": "lop-10p",
                "lop-11e": "lop-11e", "lop 11e": "lop-11e",
                "them-10": "them-10", "them 10": "them-10",
                "them-11": "them-11", "them 11": "them-11",
                "them-12": "them-12", "them 12": "them-12",
                "hsg toan 11": "hsg-toan-11", "hsg-toan-11": "hsg-toan-11"
            };
            if (explicitSheetMap[clsFold]) {
                st.sheetId = explicitSheetMap[clsFold];
            } else if (qlhsActiveSheetId === "__ALL__") {
                const resolved = resolveSheetIdFromClassOrSbd(st.className, st.sbd, st.sheetId);
                if (QLHS_STANDARD_CLASSES.some(c => c.id === resolved)) {
                    st.sheetId = resolved;
                }
            }
        } else if (field === "sbd") {
            const prevSbd = st.sbd;
            st.sbd = val;
            if (!st.isCustomPass || st.password === prevSbd) {
                st.password = val;
                st.isCustomPass = false;
            }
            qlhsLastHighlightedRowId = st.id;
        } else if (field === "username") {
            st.username = val || st.fullName;
        } else if (field === "password") {
            if (!val || val === st.sbd) {
                st.password = st.sbd;
                st.isCustomPass = false;
            } else {
                st.password = val;
                st.isCustomPass = true;
            }
        }

        st.updatedAt = Date.now();
        sortStudentsInPlace();
        renderSheetsTabs();
        renderStudentTable();
        saveAccountsToCloud(false);
    };

    window.qlhsResetSinglePassword = async function (id) {
        const st = qlhsStudents.find(x => x.id === id);
        if (!st) return;
        pushUndoSnapshot("Reset MK " + (st.fullName || st.sbd));
        st.password = st.sbd;
        st.isCustomPass = false;
        st.updatedAt = Date.now();
        renderStudentTable();
        await saveAccountsToCloud(true);
        await clearLegacyStudentCustomPasswords(st.sbd);
    };

    window.qlhsResetAllPasswords = async function () {
        if (qlhsStudents.length === 0) {
            alert("Danh sách học sinh hiện đang trống!");
            return;
        }
        if (!confirm(`⚠️ XÁC NHẬN RESET TỔNG:\n\nThầy có chắc muốn xóa hết toàn bộ mật khẩu đã đặt của tất cả ${qlhsStudents.length} học sinh và đưa toàn bộ mật khẩu quay về mặc định trùng với Số báo danh không?`)) {
            return;
        }

        pushUndoSnapshot("Reset tổng tất cả MK");

        qlhsStudents.forEach(st => {
            st.password = st.sbd;
            st.isCustomPass = false;
            st.updatedAt = Date.now();
        });

        renderStudentTable();
        await saveAccountsToCloud(true);
        await clearLegacyStudentCustomPasswords("__ALL__");
        alert(`✅ Đã Reset tổng toàn bộ ${qlhsStudents.length} mật khẩu về mặc định (= Số báo danh)!`);
    };

    window.qlhsDeleteStudentRow = function (id) {
        const st = qlhsStudents.find(x => x.id === id);
        if (!st) return;
        const label = st.fullName || st.sbd || "dòng trống này";
        if (!confirm(`🗑️ Xóa tài khoản "${label}" khỏi ${st.className}?\n\n(Nếu xóa nhầm, thầy có thể bấm nút [↩️ Lùi] ở đầu thanh công cụ để khôi phục lại ngay!)`)) return;

        pushUndoSnapshot("Xóa " + label);
        qlhsStudents = qlhsStudents.filter(x => x.id !== id);
        renderSheetsTabs();
        renderStudentTable();
        saveAccountsToCloud(false);
    };

    window.qlhsManualSaveNow = async function () {
        const ok = await saveAccountsToCloud(true);
        if (ok) {
            alert(`💾 Đã lưu đồng bộ ${qlhsStudents.length} tài khoản học sinh lên Supabase thành công!`);
        }
    };

    window.qlhsDownloadSampleExcel = function () {
        const headers = ["Họ và tên", "Lớp", "Số báo danh"];
        if (typeof XLSX !== "undefined") {
            const ws = XLSX.utils.aoa_to_sheet([headers]);
            ws["!cols"] = [{ wch: 28 }, { wch: 16 }, { wch: 18 }];
            const wb = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(wb, ws, "Mau_Tai_Khoan");
            XLSX.writeFile(wb, "Mau_Tai_Khoan_Hoc_Sinh.xlsx");
            return;
        }

        const csvContent = "\uFEFF" + headers.join(",") + "\n";
        const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = "Mau_Tai_Khoan_Hoc_Sinh.csv";
        a.click();
    };

    window.qlhsExportCurrentExcel = function () {
        if (typeof XLSX === "undefined") {
            alert("❌ Đang tải thư viện Excel, vui lòng thử lại sau vài giây!");
            return;
        }

        const wb = XLSX.utils.book_new();
        const sheetsToExport = qlhsActiveSheetId === "__ALL__"
            ? getAllSheetDefs()
            : getAllSheetDefs().filter(s => s.id === qlhsActiveSheetId);

        let totalExported = 0;
        sheetsToExport.forEach(sh => {
            const list = qlhsStudents
                .filter(st => st.sheetId === sh.id)
                .slice()
                .sort(compareSbdAsc);

            if (list.length === 0 && qlhsActiveSheetId === "__ALL__") return;

            const rows = [["STT", "Họ và tên", "Lớp", "Số báo danh", "Tên đăng nhập", "Mật khẩu"]];
            list.forEach((st, i) => {
                rows.push([
                    i + 1,
                    st.fullName,
                    st.className,
                    st.sbd,
                    st.username,
                    getEffectivePassword(st)
                ]);
                totalExported++;
            });

            const ws = XLSX.utils.aoa_to_sheet(rows);
            ws["!cols"] = [{ wch: 6 }, { wch: 26 }, { wch: 12 }, { wch: 14 }, { wch: 24 }, { wch: 18 }];
            const safeSheetName = String(sh.label || sh.id).replace(/[\\/?*[\]:]/g, "_").slice(0, 31);
            XLSX.utils.book_append_sheet(wb, ws, safeSheetName);
        });

        const fileLabel = qlhsActiveSheetId === "__ALL__"
            ? "Tat_Ca_Lop"
            : getSheetLabelById(qlhsActiveSheetId).replace(/\s+/g, "_");
        XLSX.writeFile(wb, `Tai_Khoan_${fileLabel}.xlsx`);
        if (totalExported === 0) {
            setSyncStatus("⚠️ Sheet hiện tại chưa có học sinh để xuất", "err");
        }
    };

    window.qlhsHandleExcelUpload = async function (inputEl) {
        const file = inputEl && inputEl.files && inputEl.files[0];
        if (!file) return;

        try {
            if (typeof XLSX === "undefined") {
                alert("❌ Đang tải thư viện Excel, vui lòng thử lại sau vài giây!");
                return;
            }

            const buf = await file.arrayBuffer();
            const wb = XLSX.read(buf, { type: "array" });
            const imported = [];
            const fallbackSheet = qlhsActiveSheetId === "__ALL__" ? "lop-11a" : qlhsActiveSheetId;

            wb.SheetNames.forEach(sheetName => {
                const ws = wb.Sheets[sheetName];
                const aoa = XLSX.utils.sheet_to_json(ws, { header: 1, defval: "" });
                if (!aoa || aoa.length === 0) return;

                let startRow = 0;
                let colName = 0, colClass = 1, colSbd = 2;

                const firstRow = aoa[0].map(c => foldText(c));
                const looksLikeHeader = firstRow.some(c =>
                    c.includes("ho va ten") || c.includes("ho ten") || c === "ten" || c.includes("lop") || c.includes("so bao danh") || c === "sbd"
                );

                if (looksLikeHeader) {
                    startRow = 1;
                    const idxName = firstRow.findIndex(c => c.includes("ho va ten") || c.includes("ho ten") || c === "ten");
                    const idxClass = firstRow.findIndex(c => c.includes("lop"));
                    const idxSbd = firstRow.findIndex(c => c.includes("so bao danh") || c === "sbd");
                    if (idxName !== -1) colName = idxName;
                    if (idxClass !== -1) colClass = idxClass;
                    if (idxSbd !== -1) colSbd = idxSbd;
                }

                const sheetHint = (sheetName && !foldText(sheetName).includes("mau_tai_khoan") && !foldText(sheetName).includes("sheet1"))
                    ? resolveSheetIdFromClassOrSbd(sheetName, "", fallbackSheet)
                    : fallbackSheet;

                for (let r = startRow; r < aoa.length; r++) {
                    const row = aoa[r];
                    if (!row || row.length === 0) continue;
                    const fullName = String(row[colName] ?? "").trim();
                    const rawCls = String(row[colClass] ?? "").trim();
                    const sbd = String(row[colSbd] ?? "").trim();

                    if (!fullName && !sbd) continue;

                    const targetSheetId = resolveSheetIdFromClassOrSbd(rawCls, sbd, sheetHint);
                    imported.push(sanitizeStudentRecord({
                        id: genRowId(),
                        sheetId: targetSheetId,
                        fullName: fullName || sbd,
                        className: rawCls || getSheetLabelById(targetSheetId),
                        sbd: sbd || fullName,
                        username: fullName || sbd,
                        password: sbd || fullName,
                        isCustomPass: false
                    }, targetSheetId));
                }
            });

            if (imported.length === 0) {
                alert("⚠️ Không đọc được dòng dữ liệu hợp lệ nào trong file Excel!");
                return;
            }

            pushUndoSnapshot("Upload Excel (" + imported.length + " HS)");

            let addedCount = 0;
            let updatedCount = 0;
            imported.forEach(item => {
                const existing = qlhsStudents.find(old =>
                    old.sheetId === item.sheetId &&
                    normText(old.sbd) === normText(item.sbd)
                );
                if (existing) {
                    existing.fullName = item.fullName;
                    existing.className = item.className;
                    existing.username = item.fullName;
                    if (!existing.isCustomPass) {
                        existing.password = item.sbd;
                    }
                    existing.updatedAt = Date.now();
                    updatedCount++;
                } else {
                    qlhsStudents.push(item);
                    addedCount++;
                }
            });

            sortStudentsInPlace();
            qlhsActiveSheetId = imported[0].sheetId || qlhsActiveSheetId;
            renderSheetsTabs();
            renderStudentTable();
            await saveAccountsToCloud(true);

            alert(`🎉 UPLOAD EXCEL THÀNH CÔNG!\n\n• Thêm mới: ${addedCount} học sinh\n• Cập nhật trùng SBD: ${updatedCount} học sinh\n• Tự động xếp tăng dần theo SBD & đồng bộ Supabase!`);
        } catch (err) {
            alert("❌ Lỗi đọc file Excel: " + (err.message || err));
        } finally {
            if (inputEl) inputEl.value = "";
        }
    };

    // =========================================================================
    // 5. ĐĂNG NHẬP & TỰ ĐỔI MẬT KHẨU PHÍA HỌC SINH
    // =========================================================================
    function getEffectivePassword(student) {
        if (!student) return "";
        const p = String(student.password ?? "").trim();
        return p !== "" ? p : String(student.sbd ?? "").trim();
    }

    function isPasswordMatched(student, typedPass) {
        if (!student) return false;
        const effective = getEffectivePassword(student);
        const input = String(typedPass ?? "").trim();
        if (!input) return false;

        // Nếu chưa đổi mật khẩu (mật khẩu mặc định = SBD): cho phép không phân biệt HOA/thường (tránh lỗi bàn phím điện thoại)
        if (!student.isCustomPass) {
            return effective.toLowerCase() === input.toLowerCase();
        }
        return effective === input;
    }

    function findMatchingStudents(identifier, restrictSheetId = null) {
        const raw = String(identifier || "").trim();
        if (!raw) return [];

        const qNorm = normText(raw);
        const qFold = foldText(raw);
        const pool = restrictSheetId
            ? qlhsStudents.filter(s => s.sheetId === restrictSheetId)
            : qlhsStudents;

        // 1. Khớp chính xác SBD
        const bySbd = pool.filter(s => normText(s.sbd) === qNorm);
        if (bySbd.length > 0) return bySbd;

        // 2. Khớp chính xác Tên đăng nhập hoặc Họ và tên
        const byExactName = pool.filter(s =>
            normText(s.username) === qNorm || normText(s.fullName) === qNorm
        );
        if (byExactName.length > 0) return byExactName;

        // 3. Khớp không dấu (nếu học sinh gõ không dấu)
        return pool.filter(s =>
            foldText(s.username) === qFold || foldText(s.fullName) === qFold
        );
    }

    function showStudentLoginError(msg) {
        const errBox = document.getElementById("st-login-error");
        if (!errBox) return;
        if (!msg) {
            errBox.style.display = "none";
            errBox.innerText = "";
        } else {
            errBox.style.display = "block";
            errBox.innerText = msg;
        }
    }

    window.openStudentSelfChangePassBox = function (e) {
        if (e) { e.preventDefault(); e.stopPropagation(); }
        showStudentLoginError("");

        const loginModeWrap = document.getElementById("st-login-mode-class");
        const changeBox = document.getElementById("st-change-pass-panel");
        const btnRow = document.querySelector("#student-login-modal .st-btn-row");
        if (!changeBox) return;

        const typedId = (document.getElementById("st-username-input")?.value || "").trim();
        const cpIdInput = document.getElementById("st-cp-identifier");
        if (cpIdInput && typedId) cpIdInput.value = typedId;

        ["st-cp-old", "st-cp-new", "st-cp-confirm"].forEach(id => {
            const el = document.getElementById(id);
            if (el) el.value = "";
        });

        const msgBox = document.getElementById("st-cp-msg");
        if (msgBox) { msgBox.style.display = "none"; msgBox.textContent = ""; }

        if (loginModeWrap) loginModeWrap.style.display = "none";
        if (btnRow) btnRow.style.display = "none";
        changeBox.style.display = "block";

        setTimeout(() => {
            const target = (!cpIdInput || cpIdInput.value)
                ? document.getElementById("st-cp-old")
                : cpIdInput;
            if (target) target.focus();
        }, 60);
    };

    window.closeStudentSelfChangePassBox = function (e) {
        if (e) { e.preventDefault(); e.stopPropagation(); }
        const loginModeWrap = document.getElementById("st-login-mode-class");
        const changeBox = document.getElementById("st-change-pass-panel");
        const btnRow = document.querySelector("#student-login-modal .st-btn-row");

        if (changeBox) changeBox.style.display = "none";
        if (loginModeWrap) loginModeWrap.style.display = "block";
        if (btnRow) btnRow.style.display = "flex";
    };

    window.submitStudentSelfChangePass = async function () {
        const idVal = (document.getElementById("st-cp-identifier")?.value || "").trim();
        const oldVal = (document.getElementById("st-cp-old")?.value || "").trim();
        const newVal = (document.getElementById("st-cp-new")?.value || "").trim();
        const confirmVal = (document.getElementById("st-cp-confirm")?.value || "").trim();
        const msgBox = document.getElementById("st-cp-msg");

        const showCpMsg = (text, isOk = false) => {
            if (!msgBox) return;
            msgBox.style.display = "block";
            msgBox.className = "st-cp-msg " + (isOk ? "is-ok" : "is-err");
            msgBox.textContent = text;
        };

        if (!idVal) return showCpMsg("⚠️ Vui lòng nhập Tên đăng nhập hoặc Số báo danh!");
        if (!oldVal) return showCpMsg("⚠️ Vui lòng nhập mật khẩu cũ (lần đầu là Số báo danh)!");
        if (!newVal) return showCpMsg("⚠️ Vui lòng nhập mật khẩu mới!");
        if (newVal.length < 3) return showCpMsg("⚠️ Mật khẩu mới phải có ít nhất 3 ký tự!");
        if (newVal !== confirmVal) return showCpMsg("⚠️ Nhập lại mật khẩu mới không khớp!");

        const btnSave = document.getElementById("btn-st-cp-save");
        if (btnSave) { btnSave.disabled = true; btnSave.textContent = "⏳ Đang lưu..."; }

        try {
            await loadAccountsFromCloud(true);

            const activeCat = (typeof activeStudentLogin !== "undefined" && activeStudentLogin && activeStudentLogin.categoryId)
                ? resolveSheetIdFromClassOrSbd(activeStudentLogin.categoryId, "", "")
                : null;

            let candidates = activeCat ? findMatchingStudents(idVal, activeCat) : [];
            if (candidates.length === 0) candidates = findMatchingStudents(idVal, null);

            if (candidates.length === 0) {
                return showCpMsg("⚠️ Không tìm thấy Tên đăng nhập hoặc Số báo danh này trong hệ thống!");
            }

            const matched = candidates.find(st => isPasswordMatched(st, oldVal));
            if (!matched) {
                return showCpMsg("⚠️ Mật khẩu cũ không đúng! (Nếu chưa từng đổi, mật khẩu mặc định là Số báo danh)");
            }

            matched.password = newVal;
            matched.isCustomPass = (newVal.toLowerCase() !== String(matched.sbd || "").toLowerCase());
            matched.updatedAt = Date.now();

            const saved = await saveAccountsToCloud(true);
            if (!saved) {
                return showCpMsg("❌ Không thể kết nối Supabase để lưu mật khẩu mới. Vui lòng thử lại!");
            }

            showCpMsg("✅ Đổi mật khẩu thành công! Đang quay lại đăng nhập...", true);

            const uInput = document.getElementById("st-username-input");
            const pInput = document.getElementById("st-password-input");
            if (uInput) uInput.value = matched.sbd || matched.username;
            if (pInput) pInput.value = newVal;

            setTimeout(() => {
                window.closeStudentSelfChangePassBox();
            }, 850);
        } finally {
            if (btnSave) { btnSave.disabled = false; btnSave.textContent = "💾 Lưu mật khẩu mới"; }
        }
    };

    async function qlhsSubmitStudentLoginHandler() {
        showStudentLoginError("");
        const idInput = (document.getElementById("st-username-input")?.value || "").trim();
        const passInput = (document.getElementById("st-password-input")?.value || "").trim();

        if (!idInput || !passInput) {
            return showStudentLoginError("⚠️ Vui lòng nhập đầy đủ Tên đăng nhập (hoặc SBD) và Mật khẩu!");
        }

        const targetUrl = (typeof activeStudentLogin !== "undefined" && activeStudentLogin) ? activeStudentLogin.targetUrl : "";
        const targetCat = (typeof activeStudentLogin !== "undefined" && activeStudentLogin && activeStudentLogin.categoryId)
            ? activeStudentLogin.categoryId
            : "them-11";
        const targetSheetId = resolveSheetIdFromClassOrSbd(targetCat, "", targetCat);
        const targetCatDisplayName = (typeof getCategoryDisplayName === 'function')
            ? getCategoryDisplayName(targetCat)
            : getSheetLabelById(targetSheetId);

        if (!targetUrl) {
            return showStudentLoginError("❌ Không tìm thấy đường dẫn đề thi!");
        }

        const btn = document.getElementById("st-submit-btn");
        const prevHtml = btn ? btn.innerHTML : "Vào thi 🚀";
        if (btn) { btn.disabled = true; btn.innerHTML = "⏳ Đang kiểm tra..."; }

        try {
            // 1. Dùng cache 15 phút trước (0 KB nếu mới đồng bộ)
            await loadAccountsFromCloud(false);

            let inClassCandidates = findMatchingStudents(idInput, targetSheetId);
            let matched = inClassCandidates.find(st => isPasswordMatched(st, passInput));

            // 2. Chỉ ép đồng bộ lại từ Supabase nếu tài khoản chưa khớp cache (VD thầy mới reset MK hoặc vừa thêm HS)
            if (!matched) {
                await loadAccountsFromCloud(true);
                inClassCandidates = findMatchingStudents(idInput, targetSheetId);
                matched = inClassCandidates.find(st => isPasswordMatched(st, passInput));
            }

            if (!matched) {
                const anyClassCandidates = findMatchingStudents(idInput, null);
                const otherMatch = anyClassCandidates.find(st => st.sheetId !== targetSheetId);

                if (inClassCandidates.length === 0 && otherMatch) {
                    const otherName = getSheetLabelById(otherMatch.sheetId);
                    return showStudentLoginError(`⛔ Tài khoản "${idInput}" thuộc danh sách ${otherName}!\nĐề thi này chỉ dành riêng cho ${targetCatDisplayName}. Vui lòng chọn đúng đề thi của lớp bạn!`);
                }

                return showStudentLoginError(`❌ Sai Tên đăng nhập (hoặc SBD) hay Mật khẩu trong danh sách ${targetCatDisplayName}! (Mật khẩu mặc định lần đầu là Số báo danh)`);
            }

            const finalSbd = matched.sbd || matched.username;
            const finalName = matched.fullName || matched.username || finalSbd;
            const finalClass = matched.className || targetCatDisplayName;

            if (typeof safeLocal !== "undefined") {
                safeLocal.removeItem("last_submission_cleared");
                safeLocal.removeItem("saved_student_sbd");
                safeLocal.removeItem("saved_student_name");
                safeLocal.removeItem("saved_student_class");
                safeLocal.setItem("current_exam_student", JSON.stringify({
                    sbd: finalSbd,
                    name: finalName,
                    className: finalClass,
                    categoryId: targetCat
                }));
                safeLocal.setItem("saved_student_sbd", finalSbd);
                safeLocal.setItem("saved_student_name", finalName);
                safeLocal.setItem("saved_student_class", finalClass);
            }

            try {
                const u = new URL(targetUrl, window.location.href);
                u.searchParams.set("cat", targetCat);
                u.searchParams.set("sbd", finalSbd);
                u.searchParams.set("name", finalName);
                u.searchParams.set("class", finalClass);
                u.searchParams.set("autostart", "1");
                window.location.href = u.toString();
            } catch (e) {
                const sep = targetUrl.includes("?") ? "&" : "?";
                window.location.href = `${targetUrl}${sep}cat=${encodeURIComponent(targetCat)}&sbd=${encodeURIComponent(finalSbd)}&name=${encodeURIComponent(finalName)}&class=${encodeURIComponent(finalClass)}&autostart=1`;
            }
        } finally {
            if (btn) { btn.disabled = false; btn.innerHTML = prevHtml; }
        }
    }

    // =========================================================================
    // 6. GẮN HOOK AN TOÀN CHO CẢ index.html VÀ thi.html
    // =========================================================================
    function installGlobalHooks() {
        // 1. Bảo đảm đóng modal khi Admin khóa lại
        if (typeof window.logoutAdmin === "function" && !window.logoutAdmin._qlhsWrapped) {
            const origLogout = window.logoutAdmin;
            const wrappedLogout = function (...args) {
                if (typeof window.closeStudentAccountsManagerModal === "function") {
                    window.closeStudentAccountsManagerModal();
                }
                return origLogout.apply(this, args);
            };
            wrappedLogout._qlhsWrapped = true;
            window.logoutAdmin = wrappedLogout;
        }

        // 2. Hook openStudentLoginModal (index.html)
        if (typeof window.openStudentLoginModal === "function" && !window.openStudentLoginModal._qlhsWrapped) {
            const origOpen = window.openStudentLoginModal;
            const wrappedOpen = function (...args) {
                window.closeStudentSelfChangePassBox();
                loadAccountsFromCloud(false).catch(() => {});
                const res = origOpen.apply(this, args);
                const tabs = document.querySelector("#student-login-modal .student-type-tabs");
                const freeBox = document.getElementById("st-login-mode-free");
                const hintBox = document.querySelector("#student-login-modal .switch-mode-hint");
                const classBox = document.getElementById("st-login-mode-class");
                const userIn = document.getElementById("st-username-input");
                if (tabs) tabs.style.setProperty("display", "none", "important");
                if (freeBox) freeBox.style.setProperty("display", "none", "important");
                if (hintBox) hintBox.style.setProperty("display", "none", "important");
                if (classBox) classBox.style.display = "block";
                if (userIn) userIn.placeholder = "Nhập tên đăng nhập (Họ tên) hoặc SBD...";
                return res;
            };
            wrappedOpen._qlhsWrapped = true;
            window.openStudentLoginModal = wrappedOpen;
        }

        // 3. Thay thế submitStudentLogin & khóa switchStudentLoginMode
        window.submitStudentLogin = qlhsSubmitStudentLoginHandler;
        window.qlhsSubmitStudentLogin = qlhsSubmitStudentLoginHandler;
        window.switchStudentLoginMode = function () {
            const classBox = document.getElementById("st-login-mode-class");
            const freeBox = document.getElementById("st-login-mode-free");
            if (freeBox) freeBox.style.setProperty("display", "none", "important");
            if (classBox) classBox.style.display = "block";
        };

        // 4. Hook startExamAction trên thi.html để chắc chắn đã tải xong DS từ Supabase trước khi vào thi
        if (typeof window.startExamAction === "function" && !window.startExamAction._qlhsWrapped) {
            const origStart = window.startExamAction;
            const wrappedStart = async function (...args) {
                await Promise.race([
                    loadAccountsFromCloud(false),
                    new Promise(r => setTimeout(r, 2500))
                ]);
                syncStudentsIntoGlobalAccounts();
                return origStart.apply(this, args);
            };
            wrappedStart._qlhsWrapped = true;
            window.startExamAction = wrappedStart;
        }

        // 5. Hook openExamResultModal & openTuLuanModal
        if (typeof window.openExamResultModal === "function" && !window.openExamResultModal._qlhsWrapped) {
            const origResult = window.openExamResultModal;
            const wrappedResult = async function (...args) {
                await Promise.race([
                    loadAccountsFromCloud(false),
                    new Promise(r => setTimeout(r, 2000))
                ]);
                syncStudentsIntoGlobalAccounts();
                return origResult.apply(this, args);
            };
            wrappedResult._qlhsWrapped = true;
            window.openExamResultModal = wrappedResult;
        }

        if (typeof window.openTuLuanModal === "function" && !window.openTuLuanModal._qlhsWrapped) {
            const origTL = window.openTuLuanModal;
            const wrappedTL = async function (...args) {
                await Promise.race([
                    loadAccountsFromCloud(false),
                    new Promise(r => setTimeout(r, 2000))
                ]);
                syncStudentsIntoGlobalAccounts();
                return origTL.apply(this, args);
            };
            wrappedTL._qlhsWrapped = true;
            window.openTuLuanModal = wrappedTL;
        }

        // 6. Hỗ trợ nhấn Enter ở ô Đăng nhập và Đổi mật khẩu
        const uInp = document.getElementById("st-username-input");
        const pInp = document.getElementById("st-password-input");
        [uInp, pInp].forEach(el => {
            if (el && !el.dataset.qlhsEnterBound) {
                el.dataset.qlhsEnterBound = "1";
                el.addEventListener("keydown", function (ev) {
                    if (ev.key === "Enter") {
                        ev.preventDefault();
                        qlhsSubmitStudentLoginHandler();
                    }
                });
            }
        });

        ["st-cp-identifier", "st-cp-old", "st-cp-new", "st-cp-confirm"].forEach(id => {
            const el = document.getElementById(id);
            if (el && !el.dataset.qlhsEnterBound) {
                el.dataset.qlhsEnterBound = "1";
                el.addEventListener("keydown", function (ev) {
                    if (ev.key === "Enter") {
                        ev.preventDefault();
                        window.submitStudentSelfChangePass();
                    }
                });
            }
        });
    }

    // Đọc cache đồng bộ tức thì nếu đã có trên máy
    try {
        const cached = localStorage.getItem(QLHS_LOCAL_CACHE_KEY);
        if (cached) {
            const parsed = JSON.parse(cached);
            if (parsed && Array.isArray(parsed.students)) {
                qlhsStudents = parsed.students.map(s => sanitizeStudentRecord(s));
                sortStudentsInPlace();
                qlhsInitialized = true;
                qlhsLastCloudSyncAt = Number(parsed.updatedAt) || 0;
                syncStudentsIntoGlobalAccounts();
            }
        }
    } catch (e) {}

    window.qlhsEnsureLoaded = async function () {
        await loadAccountsFromCloud(false);
        syncStudentsIntoGlobalAccounts();
        return qlhsStudents;
    };

    installGlobalHooks();
    window.addEventListener("DOMContentLoaded", function () {
        installGlobalHooks();
        loadAccountsFromCloud(false);
    });
    window.addEventListener("load", function () {
        installGlobalHooks();
    });
})();
