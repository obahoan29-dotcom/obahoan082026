// =========================================================
// FILE: qbank-preview-pagination.js
// BỔ SUNG NÂNG CẤP CHO MODAL NGÂN HÀNG CÂU HỎI & ĐỀ THI:
// 1. THANH CHẠY NGANG LOAD TRANG THÔNG MINH (TỰ KHỚP TỐC ĐỘ NHANH / CHẬM THỰC TẾ)
// 2. PHÂN TRANG TÙY CHỈNH SỐ CÂU / TRANG Ở DÒNG CUỐI CỘT GIỮA (MẶC ĐỊNH 20, TỰ GÕ 5..100)
//    + CHÂN TRANG STICKY BÁM ĐÁY MÀN HÌNH ĐIỆN THOẠI MƯỢT MÀ KHI LƯỚT CỘT GIỮA (KHÔNG NHẢY LUNG TUNG)
//    + TỰ CUỘN VỀ ĐẦU CỘT GIỮA KHI BẤM ĐỔI TRANG TRÊN MOBILE + NÚT ⬆️ LÊN ĐẦU
// 3. NÚT "👁️ Xem thử đề" Ở CỘT 3 XÒE RA 2 TÙY CHỌN:
//    - TÙY CHỌN 1: HIỆN XEM THỬ NGAY TẠI CỘT 3 (BẢNG TRÍCH XUẤT CO RÚT SIÊU GỌN XUỐNG ĐÁY CỘT 3)
//      + MÔ TẢ CHI TIẾT (X câu (P1..P4)) HIỆN CỐ ĐỊNH, NHỎ GỌN CÙNG DÒNG PDF/WORD/LƯU
//    - TÙY CHỌN 2: XEM THỬ TRONG MODAL RIÊNG (ĐẦY ĐỦ CHỨC NĂNG NHƯ TRƯỚC)
//    + MỖI CÂU XUẤT RA ĐỀU CÓ ĐẦY ĐỦ NÚT NHƯ 1 CÂU TRONG NGÂN HÀNG (✏️ Sửa, 🆔 ID mã hóa, 🖼️ Chi tiết ảnh, QImgHelper, ↩️ Bỏ xếp, 🔄 Chuyển, 🗑️ Xóa, ☑️ Chọn tích sẵn)
// =========================================================

(function initQbankPreviewAndPaginationModule() {
    if (typeof window === "undefined") return;

    const QBANK_PAGE_SIZE_STORAGE_KEY = "qbank_mid_page_size_v1";
    const QBANK_DEFAULT_PAGE_SIZE = 20;
    const QBANK_MIN_PAGE_SIZE = 5;
    const QBANK_MAX_PAGE_SIZE = 100;

    let _qbPageSizeSyncedFromStorage = false;
    let _qbProgressHideTimer = null;
    let _qbProgressSmoothTimer = null;
    let _qbCurrentPct = 0;
    let _qbBuilderHookInstalled = false;
    let _qbMidCommitHookInstalled = false;
    let _qbPreviewRemovedUndoStack = [];
    let _qbCol3InlineActive = false;
    let _qbCol3InlineSyncTimer = null;
    let _qbSavedCol3SizeBeforeInline = null;

    function clampQbankPageSize(val) {
        const parsed = parseInt(String(val || "").replace(/[^\d]/g, ""), 10);
        if (!Number.isFinite(parsed) || parsed <= 0) return QBANK_DEFAULT_PAGE_SIZE;
        return Math.max(QBANK_MIN_PAGE_SIZE, Math.min(QBANK_MAX_PAGE_SIZE, parsed));
    }

    function getQbankMidPageSize() {
        try {
            const raw = localStorage.getItem(QBANK_PAGE_SIZE_STORAGE_KEY);
            if (raw !== null && raw !== "") {
                return clampQbankPageSize(raw);
            }
        } catch (e) {}
        if (typeof qbankState !== "undefined" && qbankState.pageSize > 0 && _qbPageSizeSyncedFromStorage) {
            return clampQbankPageSize(qbankState.pageSize);
        }
        return QBANK_DEFAULT_PAGE_SIZE;
    }

    function syncQbankPageSizeStateOnce() {
        if (typeof qbankState === "undefined") return QBANK_DEFAULT_PAGE_SIZE;
        if (!_qbPageSizeSyncedFromStorage) {
            qbankState.pageSize = getQbankMidPageSize();
            _qbPageSizeSyncedFromStorage = true;
        } else if (!qbankState.pageSize || qbankState.pageSize < QBANK_MIN_PAGE_SIZE) {
            qbankState.pageSize = getQbankMidPageSize();
        }
        return qbankState.pageSize;
    }

    function scrollQbankMidToTop(smooth = false) {
        const listEl = document.getElementById("qbank-questions-list");
        if (listEl) listEl.scrollTop = 0;

        if (window.innerWidth <= 900) {
            const body3Cols = document.getElementById("qbank-body-3cols");
            const colMid = document.getElementById("qbank-col-mid");
            if (body3Cols && colMid) {
                const targetTop = Math.max(0, colMid.offsetTop - 2);
                try {
                    body3Cols.scrollTo({ top: targetTop, behavior: smooth ? "smooth" : "auto" });
                } catch (e) {
                    body3Cols.scrollTop = targetTop;
                }
            }
        }
    }

    function setQbankMidPageSize(rawValue) {
        const inputEl = document.getElementById("qbank-mid-pagesize-input");
        const nextSize = clampQbankPageSize(rawValue);
        if (inputEl) inputEl.value = String(nextSize);

        try {
            localStorage.setItem(QBANK_PAGE_SIZE_STORAGE_KEY, String(nextSize));
        } catch (e) {}

        _qbPageSizeSyncedFromStorage = true;
        if (typeof qbankState === "undefined") return;

        const oldSize = (qbankState.pageSize > 0) ? qbankState.pageSize : QBANK_DEFAULT_PAGE_SIZE;
        if (nextSize === oldSize) return;

        const curPage = Math.max(1, parseInt(qbankState.currentMidPage, 10) || 1);
        const firstVisibleIdx = (curPage - 1) * oldSize;
        qbankState.pageSize = nextSize;
        qbankState.currentMidPage = Math.floor(firstVisibleIdx / nextSize) + 1;

        if (typeof renderQbankQuestions === "function") {
            renderQbankQuestions();
        }
        scrollQbankMidToTop(false);

        if (typeof showQbankToast === "function") {
            showQbankToast(`📄 Đã chuyển sang hiển thị ${nextSize} câu / trang!`, "info");
        }
    }

    // =========================================================================
    // 0. TIÊM CSS RIÊNG CHO THANH LOAD, PHÂN TRANG STICKY MOBILE, MENU & CỘT 3
    // =========================================================================
    function injectQbankPreviewPaginationStyles() {
        const styleId = "qbank-preview-pagination-styles";
        if (document.getElementById(styleId)) return;
        const style = document.createElement("style");
        style.id = styleId;
        style.innerHTML = `
            /* GIỮ KHUNG MODAL KHỚP MÀN HÌNH THỰC TẾ TRÊN ĐIỆN THOẠI (dvh) & KHÔNG TRÀN FLEX */
            #modal-qbank-creator .qbank-modal-container {
                height: 98vh;
                height: 98dvh;
                max-height: 100%;
            }
            #qbank-col-mid,
            #qbank-questions-list {
                min-height: 0;
            }

            /* 1. THANH CHẠY NGANG LOAD TRANG */
            .qbank-top-progress-wrap {
                background: linear-gradient(90deg, #f0f9ff 0%, #f0fdf4 100%);
                border-bottom: 1.5px solid #bae6fd;
                padding: 4px 10px 5px 10px;
                display: none;
                flex-direction: column;
                gap: 3px;
                flex-shrink: 0;
                z-index: 30;
            }
            .qbank-top-progress-wrap.show {
                display: flex;
            }
            .qbank-top-progress-wrap.is-done {
                background: linear-gradient(90deg, #f0fdf4 0%, #dcfce7 100%);
                border-bottom-color: #86efac;
            }
            .qbank-top-progress-meta {
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 8px;
                font-size: 11px;
                font-weight: 800;
                color: #0369a1;
                line-height: 1.2;
            }
            .qbank-top-progress-wrap.is-done .qbank-top-progress-meta {
                color: #15803d;
            }
            .qbank-top-progress-track {
                width: 100%;
                height: 6px;
                background: #e2e8f0;
                border-radius: 999px;
                overflow: hidden;
                position: relative;
            }
            .qbank-top-progress-fill {
                height: 100%;
                width: 0%;
                border-radius: 999px;
                background: linear-gradient(90deg, #0284c7, #10b981);
                transition: width 0.2s ease;
            }
            .qbank-top-progress-wrap.is-done .qbank-top-progress-fill {
                background: linear-gradient(90deg, #16a34a, #22c55e);
            }

            /* 2. THANH PHÂN TRANG DÒNG CUỐI CỘT GIỮA */
            .qbank-mid-pagination-bar {
                display: none;
                align-items: center;
                justify-content: space-between;
                gap: 6px;
                padding: 3px 8px;
                min-height: 26px;
                background: #ffffff;
                border-top: 1.5px solid #cbd5e1;
                box-shadow: 0 -2px 8px rgba(15, 23, 42, 0.08);
                flex-shrink: 0;
                font-size: 10.5px;
                font-weight: 700;
                color: #475569;
                z-index: 40;
                flex-wrap: wrap;
                box-sizing: border-box;
            }
            .qbank-mid-pagination-bar.show {
                display: flex;
            }
            #qbank-col-mid:has(#qbank-mid-edit-workspace.show) #qbank-mid-pagination-bar {
                display: none !important;
            }
            .qbank-page-left-meta {
                display: inline-flex;
                align-items: center;
                gap: 5px;
                flex-wrap: wrap;
            }
            .qbank-page-info-txt {
                font-size: 10px;
                font-weight: 800;
                color: #334155;
                white-space: nowrap;
            }
            .qbank-page-info-txt b {
                color: #0284c7;
            }
            .qbank-pagesize-picker {
                display: inline-flex;
                align-items: center;
                gap: 3px;
                background: #f0f9ff;
                border: 1px solid #bae6fd;
                border-radius: 6px;
                padding: 1px 5px;
                font-size: 10px;
                font-weight: 800;
                color: #0369a1;
                white-space: nowrap;
                cursor: text;
            }
            .qbank-pagesize-input {
                width: 32px;
                height: 17px;
                padding: 0 2px;
                border: 1px solid #7dd3fc;
                border-radius: 4px;
                background: #ffffff;
                color: #0f172a;
                font-size: 10.5px;
                font-weight: 900;
                text-align: center;
                outline: none;
                font-family: inherit;
            }
            .qbank-pagesize-input:focus {
                border-color: #0284c7;
                background: #ffffff;
                box-shadow: 0 0 0 1.5px rgba(2, 132, 199, 0.25);
            }
            .qbank-page-btns-row {
                display: flex;
                align-items: center;
                gap: 2.5px;
                flex-wrap: wrap;
                justify-content: flex-end;
            }
            .qbank-page-btn {
                min-width: 21px;
                height: 20px;
                padding: 0 5px;
                border-radius: 5px;
                border: 1px solid #cbd5e1;
                background: #f8fafc;
                color: #334155;
                font-size: 10px;
                font-weight: 800;
                line-height: 1;
                cursor: pointer;
                display: inline-flex;
                align-items: center;
                justify-content: center;
                transition: background-color 0.1s ease, border-color 0.1s ease, color 0.1s ease;
                font-family: inherit;
                user-select: none;
            }
            .qbank-page-btn:hover:not(:disabled):not(.is-active) {
                background: #e0f2fe;
                border-color: #38bdf8;
                color: #0369a1;
            }
            .qbank-page-btn:disabled {
                opacity: 0.4;
                cursor: not-allowed;
            }
            .qbank-page-btn.is-active {
                background: linear-gradient(135deg, #0284c7 0%, #1d4ed8 100%) !important;
                color: #ffffff !important;
                border-color: #1e40af !important;
                font-weight: 900 !important;
            }
            .qbank-page-top-btn {
                background: #ecfdf5;
                color: #047857;
                border-color: #6ee7b7;
                font-weight: 900;
            }
            .qbank-page-ellipsis {
                font-size: 10px;
                color: #94a3b8;
                font-weight: 900;
                padding: 0 2px;
                user-select: none;
            }

            /* MOBILE: CHÂN TRANG LUÔN TRƯỢT & BÁM SÁT ĐÁY MÀN HÌNH KHI LƯỚT CỘT GIỮA */
            @media (max-width: 900px) {
                .qbank-mid-pagination-bar {
                    position: -webkit-sticky !important;
                    position: sticky !important;
                    bottom: 0 !important;
                    left: 0;
                    right: 0;
                    width: 100%;
                    z-index: 60 !important;
                    background: rgba(255, 255, 255, 0.98) !important;
                    border-top: 2px solid #0284c7 !important;
                    box-shadow: 0 -4px 16px rgba(15, 23, 42, 0.18) !important;
                    padding: 5px 8px calc(5px + env(safe-area-inset-bottom, 0px)) 8px !important;
                    gap: 4px !important;
                    transform: none !important;
                }
                .qbank-mid-pagination-bar .qbank-page-left-meta {
                    width: 100%;
                    justify-content: space-between;
                }
                .qbank-mid-pagination-bar .qbank-page-btns-row {
                    width: 100%;
                    justify-content: center;
                    gap: 3px;
                }
                .qbank-mid-pagination-bar .qbank-page-btn {
                    min-width: 26px;
                    height: 24px;
                    font-size: 11px;
                }
            }

            /* 3. NÚT XEM THỬ ĐỀ Ở CỘT 3 & MENU XÒE 2 TÙY CHỌN */
            .btn-qbank-preview-extracted {
                background: linear-gradient(135deg, #0284c7 0%, #2563eb 100%) !important;
                color: #ffffff !important;
                border: 1.5px solid #7dd3fc !important;
                padding: 10px 12px !important;
                font-size: 13px !important;
                font-weight: 900 !important;
                width: 100% !important;
                justify-content: center !important;
                margin-bottom: 8px !important;
                border-radius: 8px !important;
                position: relative;
            }
            .btn-qbank-preview-extracted.is-empty {
                background: #f1f5f9 !important;
                color: #64748b !important;
                border: 1.5px dashed #cbd5e1 !important;
                box-shadow: none !important;
            }
            .btn-qbank-preview-extracted.is-menu-open {
                box-shadow: 0 0 0 2.5px rgba(2, 132, 199, 0.32) !important;
            }
            .qb-preview-mode-menu {
                display: none;
                position: fixed !important;
                width: 300px;
                max-width: 92vw;
                background: #ffffff;
                border: 1.8px solid #0284c7;
                border-radius: 12px;
                box-shadow: 0 18px 46px rgba(15, 23, 42, 0.34);
                padding: 7px;
                z-index: 10000200 !important;
                font-family: 'Be Vietnam Pro', sans-serif;
            }
            .qb-preview-mode-menu.show {
                display: block !important;
            }
            .qb-preview-mode-menu-head {
                font-size: 10.5px;
                font-weight: 900;
                color: #0369a1;
                padding: 3px 6px 6px 6px;
                margin-bottom: 5px;
                border-bottom: 1px dashed #bae6fd;
                display: flex;
                align-items: center;
                justify-content: space-between;
            }
            .qb-preview-mode-item {
                display: flex;
                align-items: flex-start;
                gap: 8px;
                width: 100%;
                padding: 8px 9px;
                border-radius: 9px;
                border: 1.3px solid #e2e8f0;
                background: #f8fafc;
                cursor: pointer;
                text-align: left;
                font-family: inherit;
                margin-bottom: 5px;
                transition: background-color 0.12s ease, border-color 0.12s ease;
                box-sizing: border-box;
            }
            .qb-preview-mode-item:last-child {
                margin-bottom: 0;
            }
            .qb-preview-mode-item:hover {
                background: #e0f2fe;
                border-color: #38bdf8;
            }
            .qb-preview-mode-item-icon {
                font-size: 18px;
                line-height: 1.1;
                flex-shrink: 0;
                margin-top: 1px;
            }
            .qb-preview-mode-item-txt b {
                display: block;
                font-size: 12px;
                font-weight: 900;
                color: #0f172a;
                line-height: 1.25;
            }
            .qb-preview-mode-item-txt small {
                display: block;
                font-size: 10.5px;
                font-weight: 600;
                color: #475569;
                margin-top: 2px;
                line-height: 1.3;
            }

            /* 4. CHẾ ĐỘ XEM THỬ TẠI CỘT 3 + CO GỌN TRÍCH XUẤT XUỐNG ĐÁY CỘT 3 */
            #qbank-col-right.is-col3-inline-preview-active {
                display: flex !important;
                flex-direction: column !important;
                padding: 0 !important;
                overflow: hidden !important;
                background: #f1f5f9 !important;
            }
            #qbank-col-right.is-col3-inline-preview-active > *:not(#qb-col3-inline-preview-pane):not(#qb-col3-collapsed-dock) {
                display: none !important;
            }
            #qb-col3-inline-preview-pane {
                display: none;
                flex: 1 1 auto;
                min-height: 0;
                flex-direction: column;
                overflow: hidden;
            }
            #qbank-col-right.is-col3-inline-preview-active #qb-col3-inline-preview-pane {
                display: flex !important;
            }
            .qb-col3-preview-head {
                background: linear-gradient(135deg, #0f172a 0%, #1e293b 100%);
                color: #ffffff;
                padding: 6px 8px;
                border-bottom: 2px solid #0284c7;
                display: flex;
                flex-direction: column;
                gap: 4px;
                flex-shrink: 0;
            }
            .qb-col3-preview-head-top {
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 6px;
            }
            .qb-col3-preview-head-title {
                font-size: 11.5px;
                font-weight: 900;
                color: #38bdf8;
                overflow: hidden;
                text-overflow: ellipsis;
                white-space: nowrap;
                flex: 1;
            }
            .qb-col3-preview-head-tools {
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 5px;
                flex-wrap: nowrap;
                min-width: 0;
            }
            .qb-col3-tools-btns {
                display: inline-flex;
                align-items: center;
                gap: 3px;
                flex-shrink: 0;
            }
            .qb-col3-mini-btn {
                padding: 3px 6px !important;
                font-size: 10px !important;
                font-weight: 800 !important;
                border-radius: 6px !important;
                line-height: 1.2 !important;
            }
            .qb-col3-preview-meta-pill {
                display: inline-flex;
                align-items: center;
                margin-left: auto;
                min-width: 0;
                flex: 0 1 auto;
                padding: 2px 6px;
                border-radius: 6px;
                background: rgba(15, 23, 42, 0.58);
                border: 1px solid rgba(56, 189, 248, 0.42);
                color: #e0f2fe;
                font-size: 9.8px;
                font-weight: 700;
                line-height: 1.25;
                letter-spacing: -0.15px;
                white-space: nowrap;
                overflow: hidden;
                text-overflow: ellipsis;
                user-select: none;
            }
            .qb-col3-preview-meta-pill b {
                color: #fde047;
                font-weight: 900;
                margin: 0 2px;
            }
            @media (max-width: 520px) {
                .qb-col3-preview-head-tools {
                    flex-wrap: wrap;
                }
                .qb-col3-preview-meta-pill {
                    margin-left: 0;
                }
            }
            #qb-col3-preview-body {
                flex: 1 1 auto;
                overflow-y: auto;
                padding: 6px 8px 14px 8px;
                display: flex;
                flex-direction: column;
                gap: 7px;
                background: #f1f5f9;
            }
            #qb-col3-preview-body .qb-preview-exam-paper-head {
                padding: 8px 10px;
                border-radius: 9px;
            }
            #qb-col3-preview-body .qb-preview-exam-paper-head h2 {
                font-size: 13px;
            }
            #qb-col3-preview-body .qb-preview-part-banner {
                font-size: 11px;
                padding: 5px 9px;
                border-radius: 8px;
                margin-top: 1px;
            }
            #qb-col3-preview-body .qb-preview-qcard {
                padding: 8px 10px;
                border-radius: 9px;
            }
            #qb-col3-collapsed-dock {
                display: none;
                flex-shrink: 0;
                background: linear-gradient(135deg, #ffffff 0%, #e0f2fe 100%);
                border-top: 2px solid #0284c7;
                padding: 5px 8px;
                align-items: center;
                justify-content: space-between;
                gap: 5px;
                flex-wrap: wrap;
                z-index: 5;
            }
            #qbank-col-right.is-col3-inline-preview-active #qb-col3-collapsed-dock {
                display: flex !important;
            }
            .qb-col3-dock-title {
                display: inline-flex;
                align-items: center;
                gap: 4px;
                font-size: 10.5px;
                font-weight: 900;
                color: #0f172a;
                white-space: nowrap;
            }
            .qb-col3-dock-count {
                background: #0284c7;
                color: #ffffff;
                padding: 1px 6px;
                border-radius: 999px;
                font-size: 10px;
                font-weight: 900;
            }
            .qb-col3-dock-actions {
                display: flex;
                align-items: center;
                gap: 4px;
                flex-wrap: wrap;
                margin-left: auto;
            }

            /* 5. MODAL XEM THỬ ĐỀ DẠNG ĐỀ ĐẦY ĐỦ */
            .qb-preview-overlay {
                position: fixed !important;
                inset: 0 !important;
                background: rgba(15, 23, 42, 0.88) !important;
                backdrop-filter: none !important;
                -webkit-backdrop-filter: none !important;
                z-index: 10000040 !important;
                display: none;
                align-items: center;
                justify-content: center;
                padding: 10px;
                font-family: 'Be Vietnam Pro', sans-serif;
            }
            .qb-preview-overlay.show {
                display: flex !important;
            }
            .qb-preview-modal-card {
                background: #f1f5f9;
                width: min(1020px, 96vw);
                height: 94vh;
                height: 94dvh;
                border-radius: 16px;
                border: 1.8px solid #38bdf8;
                box-shadow: 0 20px 55px rgba(0, 0, 0, 0.5);
                display: flex;
                flex-direction: column;
                overflow: hidden;
            }
            .qb-preview-header {
                background: linear-gradient(135deg, #0f172a 0%, #1e293b 100%);
                color: #ffffff;
                padding: 8px 14px;
                border-bottom: 2.5px solid #0284c7;
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 8px;
                flex-wrap: wrap;
                flex-shrink: 0;
            }
            .qb-preview-header-left {
                display: flex;
                align-items: center;
                gap: 8px;
                min-width: 0;
                flex: 1;
            }
            .qb-preview-title-text {
                font-size: 14px;
                font-weight: 900;
                color: #38bdf8;
                overflow: hidden;
                text-overflow: ellipsis;
                white-space: nowrap;
            }
            .qb-preview-sub-pill {
                background: rgba(16, 185, 129, 0.2);
                border: 1px solid #34d399;
                color: #a7f3d0;
                border-radius: 999px;
                padding: 2px 9px;
                font-size: 11px;
                font-weight: 800;
                white-space: nowrap;
            }
            .qb-preview-header-tools {
                display: flex;
                align-items: center;
                gap: 5px;
                flex-wrap: wrap;
            }
            .qb-preview-back-extract-btn {
                background: linear-gradient(135deg, #f59e0b 0%, #d97706 100%) !important;
                color: #ffffff !important;
                border: 1px solid #fcd34d !important;
                padding: 5px 10px !important;
                font-size: 11.5px !important;
                font-weight: 900 !important;
            }
            .qb-preview-back-extract-btn:hover {
                filter: brightness(1.08);
            }
            .qb-preview-body {
                flex: 1;
                overflow-y: auto;
                padding: 14px 18px 28px 18px;
                display: flex;
                flex-direction: column;
                gap: 10px;
            }
            .qb-preview-exam-paper-head {
                background: #ffffff;
                border: 1.5px solid #cbd5e1;
                border-top: 4px solid #0284c7;
                border-radius: 12px;
                padding: 12px 16px;
                text-align: center;
            }
            .qb-preview-exam-paper-head h2 {
                margin: 0;
                font-size: 16px;
                font-weight: 900;
                color: #0f172a;
                text-transform: uppercase;
            }
            .qb-preview-part-banner {
                background: linear-gradient(135deg, #0284c7, #2563eb);
                color: #ffffff;
                padding: 8px 14px;
                border-radius: 10px;
                font-size: 13px;
                font-weight: 900;
                display: flex;
                align-items: center;
                justify-content: space-between;
                margin-top: 4px;
            }
            .qb-preview-part-banner.part-2 { background: linear-gradient(135deg, #7c3aed, #4f46e5); }
            .qb-preview-part-banner.part-3 { background: linear-gradient(135deg, #0d9488, #059669); }
            .qb-preview-part-banner.part-4 { background: linear-gradient(135deg, #ea580c, #c2410c); }

            .qb-preview-qcard {
                background: #ffffff;
                border: 1.5px solid #cbd5e1;
                border-left: 4.5px solid #10b981;
                border-radius: 12px;
                padding: 12px 14px;
                transition: border-color 0.12s ease, opacity 0.15s ease;
            }
            .qb-preview-qcard:hover {
                border-color: #38bdf8;
            }
            .qb-preview-qcard.is-removing {
                opacity: 0;
                pointer-events: none;
            }
            .qb-preview-qcard-top {
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 6px;
                flex-wrap: wrap;
                border-bottom: 1px dashed #e2e8f0;
                padding-bottom: 6px;
                margin-bottom: 8px;
            }
            .qb-preview-qnum-pill {
                background: linear-gradient(135deg, #0284c7, #0369a1);
                color: #ffffff;
                padding: 2px 9px;
                border-radius: 999px;
                font-size: 12px;
                font-weight: 900;
            }
            .qb-preview-check-pill {
                cursor: pointer;
                display: inline-flex;
                align-items: center;
                gap: 5px;
                font-weight: 900;
                font-size: 11.5px;
                color: #065f46;
                background: #dcfce7;
                border: 1.3px solid #4ade80;
                padding: 2px 9px;
                border-radius: 999px;
                user-select: none;
                transition: background-color 0.12s ease, border-color 0.12s ease, color 0.12s ease;
            }
            .qb-preview-check-pill:hover {
                background: #fee2e2;
                border-color: #fca5a5;
                color: #b91c1c;
            }
            .qb-preview-check-pill input {
                width: 15px;
                height: 15px;
                accent-color: #10b981;
                cursor: pointer;
                margin: 0;
            }
            .qb-preview-footer {
                background: #ffffff;
                border-top: 1.5px solid #cbd5e1;
                padding: 8px 14px;
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 8px;
                flex-wrap: wrap;
                flex-shrink: 0;
            }
        `;
        document.head.appendChild(style);
    }

    // =========================================================================
    // 1. THANH CHẠY NGANG LOAD TRANG
    // =========================================================================
    function ensureQbankProgressBarDOM() {
        injectQbankPreviewPaginationStyles();
        const colMid = document.getElementById("qbank-col-mid");
        if (!colMid) return null;

        let wrap = document.getElementById("qbank-top-progress-wrap");
        if (!wrap) {
            wrap = document.createElement("div");
            wrap.id = "qbank-top-progress-wrap";
            wrap.className = "qbank-top-progress-wrap";
            wrap.innerHTML = `
                <div class="qbank-top-progress-meta">
                    <span id="qbank-top-progress-label">⏳ Đang tải ngân hàng câu hỏi...</span>
                    <span id="qbank-top-progress-pct">0%</span>
                </div>
                <div class="qbank-top-progress-track">
                    <div class="qbank-top-progress-fill" id="qbank-top-progress-fill"></div>
                </div>
            `;
            colMid.insertBefore(wrap, colMid.firstChild);
        }
        return wrap;
    }

    function setProgressVisual(pct, label) {
        const clamped = Math.max(0, Math.min(100, Math.round(pct)));
        _qbCurrentPct = clamped;
        const fill = document.getElementById("qbank-top-progress-fill");
        const pctEl = document.getElementById("qbank-top-progress-pct");
        const lblEl = document.getElementById("qbank-top-progress-label");
        if (fill) fill.style.width = `${clamped}%`;
        if (pctEl) pctEl.textContent = `${clamped}%`;
        if (lblEl && label) lblEl.textContent = label;
    }

    function startQbankProgressBar(initialLabel = "⏳ Đang nạp dữ liệu...") {
        const wrap = ensureQbankProgressBarDOM();
        if (!wrap) return;
        if (_qbProgressHideTimer) { clearTimeout(_qbProgressHideTimer); _qbProgressHideTimer = null; }
        if (_qbProgressSmoothTimer) { clearInterval(_qbProgressSmoothTimer); _qbProgressSmoothTimer = null; }

        wrap.classList.remove("is-done");
        wrap.classList.add("show");
        setProgressVisual(6, `⏳ ${initialLabel}`);

        _qbProgressSmoothTimer = setInterval(() => {
            if (_qbCurrentPct < 28) {
                setProgressVisual(_qbCurrentPct + 2, null);
            } else {
                clearInterval(_qbProgressSmoothTimer);
                _qbProgressSmoothTimer = null;
            }
        }, 120);
    }

    function updateQbankProgressBar(pct, label = "") {
        const wrap = ensureQbankProgressBarDOM();
        if (!wrap) return;
        if (!wrap.classList.contains("show")) wrap.classList.add("show");
        if (_qbProgressSmoothTimer && pct >= 28) {
            clearInterval(_qbProgressSmoothTimer);
            _qbProgressSmoothTimer = null;
        }
        const safePct = Math.max(_qbCurrentPct, Math.min(99, Number(pct) || 0));
        setProgressVisual(safePct, label ? `⏳ ${label}` : null);
    }

    function finishQbankProgressBar(totalQuestions = 0, elapsedSec = "0.20", hasError = false) {
        const wrap = ensureQbankProgressBarDOM();
        if (!wrap) return;
        if (_qbProgressSmoothTimer) { clearInterval(_qbProgressSmoothTimer); _qbProgressSmoothTimer = null; }

        wrap.classList.add("is-done");
        const qCountText = Number(totalQuestions || 0).toLocaleString("vi-VN");
        const msg = hasError
            ? `⚠️ Đã hoàn tất nạp cục bộ (${qCountText} câu)`
            : `✅ Hoàn tất tải ${qCountText} câu hỏi (${elapsedSec}s)`;

        setProgressVisual(100, msg);

        if (_qbProgressHideTimer) clearTimeout(_qbProgressHideTimer);
        _qbProgressHideTimer = setTimeout(() => {
            wrap.classList.remove("show");
            wrap.classList.remove("is-done");
        }, 900);
    }

    // =========================================================================
    // 2. PHÂN TRANG TÙY CHỈNH SỐ CÂU / TRANG Ở DÒNG CUỐI CỘT GIỮA
    // =========================================================================
    function ensureQbankPaginationFooterDOM() {
        injectQbankPreviewPaginationStyles();
        const colMid = document.getElementById("qbank-col-mid");
        if (!colMid) return null;

        let bar = document.getElementById("qbank-mid-pagination-bar");
        if (!bar) {
            bar = document.createElement("div");
            bar.id = "qbank-mid-pagination-bar";
            bar.className = "qbank-mid-pagination-bar";
            const qList = document.getElementById("qbank-questions-list");
            if (qList && qList.parentNode === colMid) {
                colMid.insertBefore(bar, qList.nextSibling);
            } else {
                colMid.appendChild(bar);
            }
        }
        bar.style.transform = "";
        return bar;
    }

    function paginateQbankQuestionsList(questions) {
        const list = Array.isArray(questions) ? questions : [];
        const pageSize = syncQbankPageSizeStateOnce();
        const total = list.length;
        const totalPages = Math.max(1, Math.ceil(total / pageSize));

        let curPage = (typeof qbankState !== "undefined" && parseInt(qbankState.currentMidPage, 10)) || 1;
        if (curPage < 1) curPage = 1;
        if (curPage > totalPages) curPage = totalPages;
        if (typeof qbankState !== "undefined") {
            qbankState.currentMidPage = curPage;
            qbankState.pageSize = pageSize;
        }

        const startIdx = (curPage - 1) * pageSize;
        const endIdx = Math.min(startIdx + pageSize, total);
        return {
            items: list.slice(startIdx, endIdx),
            page: curPage,
            pageSize: pageSize,
            total: total,
            totalPages: totalPages,
            startIdx: startIdx,
            endIdx: endIdx
        };
    }

    function buildCompactPageSequence(currentPage, totalPages) {
        if (totalPages <= 9) {
            return Array.from({ length: totalPages }, (_, i) => i + 1);
        }
        const pages = new Set([1, 2, totalPages - 1, totalPages, currentPage - 1, currentPage, currentPage + 1]);
        const sorted = Array.from(pages).filter(p => p >= 1 && p <= totalPages).sort((a, b) => a - b);
        const result = [];
        for (let i = 0; i < sorted.length; i++) {
            if (i > 0 && sorted[i] - sorted[i - 1] > 1) result.push("...");
            result.push(sorted[i]);
        }
        return result;
    }

    function renderQbankPaginationFooter(totalItems, currentPage = 1, pageSize = QBANK_DEFAULT_PAGE_SIZE) {
        const bar = ensureQbankPaginationFooterDOM();
        if (!bar) return;

        if (!totalItems || totalItems <= 0) {
            bar.classList.remove("show");
            bar.innerHTML = "";
            bar.style.transform = "";
            return;
        }

        const safeSize = clampQbankPageSize(pageSize || getQbankMidPageSize());
        const totalPages = Math.max(1, Math.ceil(totalItems / safeSize));
        const safePage = Math.max(1, Math.min(currentPage, totalPages));
        const fromItem = (safePage - 1) * safeSize + 1;
        const toItem = Math.min(safePage * safeSize, totalItems);
        const seq = buildCompactPageSequence(safePage, totalPages);

        const pagesHtml = seq.map(item => {
            if (item === "...") return `<span class="qbank-page-ellipsis">…</span>`;
            const isAct = (item === safePage);
            return `<button type="button" class="qbank-page-btn ${isAct ? "is-active" : ""}" onclick="goToQbankMidPage(${item})" title="Chuyển tới Trang ${item}">${item}</button>`;
        }).join("");

        bar.classList.add("show");
        bar.style.transform = "";
        bar.innerHTML = `
            <div class="qbank-page-left-meta">
                <span class="qbank-page-info-txt">Trang <b>${safePage}/${totalPages}</b> • <b>${fromItem}–${toItem}</b>/${totalItems.toLocaleString("vi-VN")}</span>
                <label class="qbank-pagesize-picker" title="Tự gõ số câu hiển thị trên 1 trang (5–100) rồi nhấn Enter hoặc bấm ra ngoài">
                    <input type="text" inputmode="numeric" id="qbank-mid-pagesize-input" class="qbank-pagesize-input"
                           value="${safeSize}"
                           onfocus="this.select()"
                           onchange="setQbankMidPageSize(this.value)"
                           onkeydown="if(event.key==='Enter'){ event.preventDefault(); this.blur(); }">
                    <span>câu/trang</span>
                </label>
            </div>
            <div class="qbank-page-btns-row">
                <button type="button" class="qbank-page-btn" ${safePage <= 1 ? "disabled" : ""} onclick="goToQbankMidPage(${safePage - 1})" title="Trang trước">◀</button>
                ${pagesHtml}
                <button type="button" class="qbank-page-btn" ${safePage >= totalPages ? "disabled" : ""} onclick="goToQbankMidPage(${safePage + 1})" title="Trang sau">▶</button>
                <button type="button" class="qbank-page-btn qbank-page-top-btn" onclick="scrollQbankMidToTop(true)" title="Cuộn nhanh lên đầu danh sách câu hỏi">⬆️</button>
            </div>
        `;
    }

    function goToQbankMidPage(pageNum) {
        if (typeof qbankState === "undefined") return;
        const target = parseInt(pageNum, 10) || 1;
        qbankState.currentMidPage = Math.max(1, target);
        if (typeof renderQbankQuestions === "function") {
            renderQbankQuestions();
        }
        scrollQbankMidToTop(false);
    }

    // =========================================================================
    // 3. NÚT "👁️ Xem thử đề" CỘT 3 (MENU 2 TÙY CHỌN: CỘT 3 INLINE / MODAL RIÊNG)
    // =========================================================================
    function getTotalSelectedPreviewCount() {
        if (typeof window.getTotalSelectedQuestionsCountForBuilder === "function") {
            return window.getTotalSelectedQuestionsCountForBuilder();
        }
        if (typeof qbankState === "undefined") return 0;
        const base = (typeof pruneStaleSelectedQuestionIds === "function")
            ? pruneStaleSelectedQuestionIds()
            : qbankState.selectedQuestionIds.size;
        const orphans = (qbankState.editingSavedExam && Array.isArray(qbankState.editingSavedExam.orphanQuestions))
            ? qbankState.editingSavedExam.orphanQuestions.length
            : 0;
        return base + orphans;
    }

    function ensurePreviewButtonInRightColumn() {
        injectQbankPreviewPaginationStyles();
        const rightCol = document.getElementById("qbank-col-right");
        const saveBtn = document.getElementById("btn-save-extracted-exam");
        if (!rightCol || !saveBtn) return null;

        let prevBtn = document.getElementById("btn-qbank-preview-extracted");
        if (!prevBtn) {
            prevBtn = document.createElement("button");
            prevBtn.type = "button";
            prevBtn.id = "btn-qbank-preview-extracted";
            prevBtn.className = "btn-qbank btn-qbank-preview-extracted is-empty";
            prevBtn.onclick = toggleQbankPreviewModeMenu;
            prevBtn.title = "Bấm để chọn chế độ Xem thử đề (Tại Cột 3 hoặc Modal riêng)";
            prevBtn.innerHTML = `👁️ Xem thử đề ▾`;
            saveBtn.parentNode.insertBefore(prevBtn, saveBtn);
        } else {
            prevBtn.onclick = toggleQbankPreviewModeMenu;
        }
        updatePreviewExtractedButtonUI();
        return prevBtn;
    }

    function updatePreviewExtractedButtonUI() {
        const prevBtn = document.getElementById("btn-qbank-preview-extracted");
        if (!prevBtn || typeof qbankState === "undefined") return;
        const count = getTotalSelectedPreviewCount();
        prevBtn.classList.toggle("is-empty", count === 0);
        prevBtn.innerHTML = count > 0
            ? `<span>👁️</span> <span>Xem thử đề (${count} câu) ▾</span>`
            : `<span>👁️</span> <span>Xem thử đề ▾</span>`;

        const dockCount = document.getElementById("qb-col3-dock-count");
        if (dockCount) dockCount.textContent = `${count} câu`;
    }

    function ensureQbankPreviewModeMenuDOM() {
        injectQbankPreviewPaginationStyles();
        let menu = document.getElementById("qbank-preview-mode-menu");
        if (menu) return menu;

        const host = document.getElementById("modal-qbank-creator") || document.body;
        menu = document.createElement("div");
        menu.id = "qbank-preview-mode-menu";
        menu.className = "qb-preview-mode-menu";
        menu.onclick = (e) => e.stopPropagation();
        menu.innerHTML = `
            <div class="qb-preview-mode-menu-head">
                <span>👁️ CHỌN CÁCH XEM THỬ ĐỀ</span>
                <button type="button" onclick="closeQbankPreviewModeMenu()" style="border:none; background:none; color:#64748b; font-weight:900; cursor:pointer; font-size:13px;">✕</button>
            </div>
            <button type="button" class="qb-preview-mode-item" onclick="selectPreviewModeAndOpen('col3', event)">
                <span class="qb-preview-mode-item-icon">📌</span>
                <div class="qb-preview-mode-item-txt">
                    <b>1. Hiện xem thử tại Cột 3</b>
                    <small>Co gọn phần Trích xuất xuống dưới cùng Cột 3, xem &amp; chỉnh song song ngay bên phải</small>
                </div>
            </button>
            <button type="button" class="qb-preview-mode-item" onclick="selectPreviewModeAndOpen('modal', event)">
                <span class="qb-preview-mode-item-icon">🪟</span>
                <div class="qb-preview-mode-item-txt">
                    <b>2. Xem thử trong Modal riêng</b>
                    <small>Mở cửa sổ lớn riêng biệt toàn màn hình để soi đề</small>
                </div>
            </button>
        `;
        host.appendChild(menu);
        return menu;
    }

    function closeQbankPreviewModeMenu() {
        const menu = document.getElementById("qbank-preview-mode-menu");
        const btn = document.getElementById("btn-qbank-preview-extracted");
        if (menu) menu.classList.remove("show");
        if (btn) btn.classList.remove("is-menu-open");
    }

    function toggleQbankPreviewModeMenu(event) {
        const ev = event || window.event;
        if (ev) {
            if (ev.preventDefault) ev.preventDefault();
            if (ev.stopPropagation) ev.stopPropagation();
        }
        if (typeof requireQbankAdminOrPrompt === "function" && !requireQbankAdminOrPrompt()) return;

        const btn = document.getElementById("btn-qbank-preview-extracted");
        const menu = ensureQbankPreviewModeMenuDOM();
        if (!btn || !menu) return;

        if (menu.classList.contains("show")) {
            closeQbankPreviewModeMenu();
            return;
        }

        if (typeof closeQbankDeleteMultiMenu === "function") closeQbankDeleteMultiMenu();
        if (typeof closeQbankUploadMenu === "function") closeQbankUploadMenu();
        if (typeof closeQbankTreeVisMenu === "function") closeQbankTreeVisMenu();
        if (typeof closeQbankExportPopover === "function") closeQbankExportPopover();

        menu.classList.add("show");
        btn.classList.add("is-menu-open");

        const rect = btn.getBoundingClientRect();
        const menuW = Math.min(300, window.innerWidth - 16);
        const approxH = menu.offsetHeight || 165;
        let left = Math.max(8, Math.min(rect.right - menuW, window.innerWidth - menuW - 8));
        let top = rect.bottom + 6;
        if (top + approxH > window.innerHeight - 10 && rect.top > approxH + 10) {
            top = rect.top - approxH - 6;
        }
        menu.style.left = `${Math.round(left)}px`;
        menu.style.top = `${Math.round(top)}px`;
    }

    function selectPreviewModeAndOpen(mode, event) {
        if (event) {
            event.preventDefault();
            event.stopPropagation();
        }
        closeQbankPreviewModeMenu();
        if (mode === "col3") {
            openQbankCol3InlinePreview();
        } else {
            openQbankExamPreviewModal();
        }
    }

    function syncExportPdfTriggerButtonId(activeTarget) {
        const modalPdfBtn = document.querySelector('#modal-qbank-exam-preview .btn-qb-preview-pdf-trigger');
        const col3PdfBtn = document.querySelector('#qb-col3-inline-preview-pane .btn-qb-preview-pdf-trigger');
        if (activeTarget === "col3") {
            if (modalPdfBtn) modalPdfBtn.id = "btn-qb-preview-export-pdf-modal-standby";
            if (col3PdfBtn) col3PdfBtn.id = "btn-qb-preview-export-pdf";
        } else {
            if (col3PdfBtn) col3PdfBtn.id = "btn-qb-preview-export-pdf-col3-standby";
            if (modalPdfBtn) modalPdfBtn.id = "btn-qb-preview-export-pdf";
        }
    }

    function ensureQbankCol3InlinePreviewDOM() {
        injectQbankPreviewPaginationStyles();
        const rightCol = document.getElementById("qbank-col-right");
        if (!rightCol) return null;

        let pane = document.getElementById("qb-col3-inline-preview-pane");
        if (!pane) {
            pane = document.createElement("div");
            pane.id = "qb-col3-inline-preview-pane";
            pane.innerHTML = `
                <div class="qb-col3-preview-head">
                    <div class="qb-col3-preview-head-top">
                        <span class="qb-col3-preview-head-title" id="qb-col3-preview-title">👁️ XEM THỬ ĐỀ (0 câu)</span>
                        <div style="display:flex; align-items:center; gap:4px; flex-shrink:0;">
                            <button type="button" class="btn-qbank qb-col3-mini-btn" style="background:#334155; color:#fff;" onclick="switchCol3InlinePreviewToModal()" title="Chuyển sang xem trong Modal lớn riêng">🪟 Modal</button>
                            <button type="button" class="btn-qbank qb-col3-mini-btn" style="background:#ef4444; color:#fff;" onclick="closeQbankCol3InlinePreview()" title="Đóng xem thử, mở lại bảng Trích xuất">✕</button>
                        </div>
                    </div>
                    <div class="qb-col3-preview-head-tools">
                        <div class="qb-col3-tools-btns">
                            <button type="button" class="btn-qbank btn-qbank-warning qb-col3-mini-btn" id="btn-qb-col3-undo-remove" onclick="undoRemoveInExamPreviewModal()" style="display:none;" title="Hoàn tác bỏ chọn câu vừa rút">↩️ Hoàn tác</button>
                            <button type="button" class="btn-qbank btn-qb-preview-pdf-trigger qb-col3-mini-btn" style="background:#0d9488; color:#fff;" onclick="typeof togglePreviewPdfExporterMenu==='function' ? togglePreviewPdfExporterMenu(event) : exportFromExamPreviewModal('pdf')" title="Xuất PDF (4 chế độ, cỡ chữ, lề)">📄 PDF ▾</button>
                            <button type="button" class="btn-qbank btn-qbank-primary qb-col3-mini-btn" onclick="exportFromExamPreviewModal('word')" title="Tải file Word (.doc)">📝 Word</button>
                            <button type="button" class="btn-qbank btn-qbank-success qb-col3-mini-btn" onclick="saveExamDirectlyFromPreviewModal()" title="Lưu đề vào Ngân hàng đề">💾 Lưu</button>
                        </div>
                        <span class="qb-col3-preview-meta-pill" id="qb-col3-preview-meta" title=""></span>
                    </div>
                </div>
                <div id="qb-col3-preview-body"></div>
            `;
            rightCol.appendChild(pane);
        }

        let dock = document.getElementById("qb-col3-collapsed-dock");
        if (!dock) {
            dock = document.createElement("div");
            dock.id = "qb-col3-collapsed-dock";
            dock.innerHTML = `
                <div class="qb-col3-dock-title">
                    <span>🛠️ Trích xuất</span>
                    <span class="qb-col3-dock-count" id="qb-col3-dock-count">0 câu</span>
                </div>
                <div class="qb-col3-dock-actions">
                    <button type="button" class="btn-qbank btn-qbank-primary qb-col3-mini-btn" onclick="closeQbankCol3InlinePreview()" title="Mở lại bảng Trích xuất từ ngân hàng đầy đủ">🔼 Mở lại Trích xuất</button>
                    <button type="button" class="btn-qbank btn-qbank-success qb-col3-mini-btn" onclick="saveExamDirectlyFromPreviewModal()" title="Lưu đề vào Ngân hàng">💾 Lưu</button>
                    <button type="button" class="btn-qbank qb-col3-mini-btn" style="background:#f1f5f9; color:#0f172a; border:1px solid #cbd5e1;" onclick="typeof openSavedExamsFromCreatorCol3==='function' ? openSavedExamsFromCreatorCol3(event) : openSavedExamsModal()" title="Mở Ngân hàng đề (Đã lưu)">🏦 Đã lưu</button>
                </div>
            `;
            rightCol.appendChild(dock);
        }

        return { rightCol, pane, dock };
    }

    function openQbankCol3InlinePreview() {
        if (typeof requireQbankAdminOrPrompt === "function" && !requireQbankAdminOrPrompt()) return;
        const count = getTotalSelectedPreviewCount();

        if (count === 0) {
            if (typeof showQbankToast === "function") {
                showQbankToast("⚠️ Chưa tích chọn câu hỏi nào ở cột giữa để xem thử đề!", "warning");
            } else {
                alert("⚠️ Thầy chưa tích chọn câu hỏi nào ở cột giữa!");
            }
            return;
        }

        const modal = document.getElementById("modal-qbank-exam-preview");
        if (modal && modal.classList.contains("show")) {
            modal.classList.remove("show");
            const mBody = document.getElementById("qb-preview-modal-body");
            if (mBody) mBody.innerHTML = "";
        }

        const dom = ensureQbankCol3InlinePreviewDOM();
        if (!dom) return;

        if (window.innerWidth > 900 && !_qbCol3InlineActive) {
            const curW = dom.rightCol.getBoundingClientRect().width;
            _qbSavedCol3SizeBeforeInline = {
                flex: dom.rightCol.style.flex,
                width: dom.rightCol.style.width
            };
            if (curW > 0 && curW < 470) {
                const targetW = Math.min(490, Math.round(window.innerWidth * 0.37));
                if (targetW > curW) {
                    dom.rightCol.style.flex = `0 0 ${targetW}px`;
                    dom.rightCol.style.width = `${targetW}px`;
                }
            }
        }

        _qbPreviewRemovedUndoStack = [];
        _qbCol3InlineActive = true;
        dom.rightCol.classList.add("is-col3-inline-preview-active");
        syncExportPdfTriggerButtonId("col3");
        renderQbankCol3InlinePreviewBody(false);
    }

    function closeQbankCol3InlinePreview() {
        if (typeof closePreviewPdfExporterMenu === "function") closePreviewPdfExporterMenu();
        _qbCol3InlineActive = false;
        const rightCol = document.getElementById("qbank-col-right");
        if (rightCol) {
            rightCol.classList.remove("is-col3-inline-preview-active");
            if (_qbSavedCol3SizeBeforeInline) {
                rightCol.style.flex = _qbSavedCol3SizeBeforeInline.flex || "";
                rightCol.style.width = _qbSavedCol3SizeBeforeInline.width || "";
                _qbSavedCol3SizeBeforeInline = null;
            }
        }
        const col3Body = document.getElementById("qb-col3-preview-body");
        if (col3Body) {
            if (window.MathJax && MathJax.typesetClear) { try { MathJax.typesetClear([col3Body]); } catch (e) {} }
            col3Body.innerHTML = "";
        }
        syncExportPdfTriggerButtonId("modal");
        updatePreviewExtractedButtonUI();
    }

    function switchCol3InlinePreviewToModal() {
        const savedUndo = [..._qbPreviewRemovedUndoStack];
        closeQbankCol3InlinePreview();
        openQbankExamPreviewModal();
        _qbPreviewRemovedUndoStack = savedUndo;
        const undoBtn = document.getElementById("btn-qb-preview-undo-remove");
        if (undoBtn && _qbPreviewRemovedUndoStack.length > 0) {
            undoBtn.style.display = "inline-flex";
            undoBtn.innerHTML = `↩️ Hoàn tác bỏ câu (${_qbPreviewRemovedUndoStack.length})`;
        }
    }

    function hookUpdateQbankBuilderStats() {
        if (!_qbBuilderHookInstalled && typeof window.updateQbankBuilderStats === "function") {
            _qbBuilderHookInstalled = true;
            const origFn = window.updateQbankBuilderStats;
            window.updateQbankBuilderStats = function(...args) {
                const res = origFn.apply(this, args);
                ensurePreviewButtonInRightColumn();
                updatePreviewExtractedButtonUI();
                if (typeof window.syncQbankOnlySelectedButtonUI === "function") {
                    window.syncQbankOnlySelectedButtonUI();
                }
                if (_qbCol3InlineActive) {
                    if (_qbCol3InlineSyncTimer) clearTimeout(_qbCol3InlineSyncTimer);
                    _qbCol3InlineSyncTimer = setTimeout(() => {
                        _qbCol3InlineSyncTimer = null;
                        if (_qbCol3InlineActive) renderQbankCol3InlinePreviewBody(true);
                    }, 45);
                }
                return res;
            };
        }
        if (!_qbMidCommitHookInstalled && typeof window.commitQbankMidEditChanges === "function") {
            _qbMidCommitHookInstalled = true;
            const origCommit = window.commitQbankMidEditChanges;
            window.commitQbankMidEditChanges = function(...args) {
                const ret = origCommit.apply(this, args);
                return Promise.resolve(ret).then((val) => {
                    if (_qbCol3InlineActive) {
                        renderQbankCol3InlinePreviewBody(true);
                    }
                    return val;
                });
            };
        }
    }

    function ensureQbankPreviewAndPaginationUI() {
        syncQbankPageSizeStateOnce();
        ensureQbankProgressBarDOM();
        ensureQbankPaginationFooterDOM();
        ensurePreviewButtonInRightColumn();
        hookUpdateQbankBuilderStats();
    }

    function ensureQbankExamPreviewModalDOM() {
        injectQbankPreviewPaginationStyles();
        let modal = document.getElementById("modal-qbank-exam-preview");
        if (modal) {
            const tools = modal.querySelector(".qb-preview-header-tools");
            if (tools && !document.getElementById("btn-qb-preview-back-to-extract")) {
                const backBtn = document.createElement("button");
                backBtn.type = "button";
                backBtn.id = "btn-qb-preview-back-to-extract";
                backBtn.className = "btn-qbank qb-preview-back-extract-btn";
                backBtn.onclick = returnToExtractFromPreviewModal;
                backBtn.title = "Quay lại giao diện 3 cột Trích xuất để tích chọn thêm câu hoặc bỏ bớt câu trong các thư mục";
                backBtn.innerHTML = "↩️ Quay về trích xuất";
                const saveBtn = tools.querySelector('button[onclick*="saveExamDirectlyFromPreviewModal"]');
                if (saveBtn) tools.insertBefore(backBtn, saveBtn);
                else tools.insertBefore(backBtn, tools.lastElementChild);
            }
            return modal;
        }

        modal = document.createElement("div");
        modal.id = "modal-qbank-exam-preview";
        modal.className = "qb-preview-overlay";
        modal.onclick = function(e) { if (e.target === modal) closeQbankExamPreviewModal(); };
        modal.innerHTML = `
            <div class="qb-preview-modal-card" onclick="event.stopPropagation()">
                <div class="qb-preview-header">
                    <div class="qb-preview-header-left">
                        <span style="font-size:20px;">👁️</span>
                        <span class="qb-preview-title-text" id="qb-preview-modal-title">XEM THỬ ĐỀ ĐÃ TRÍCH XUẤT</span>
                        <span class="qb-preview-sub-pill" id="qb-preview-modal-count-pill">0 câu</span>
                    </div>
                    <div class="qb-preview-header-tools">
                        <button type="button" class="btn-qbank btn-qbank-warning" id="btn-qb-preview-undo-remove" onclick="undoRemoveInExamPreviewModal()" style="display:none; padding:5px 10px; font-size:11.5px;" title="Hoàn tác bỏ chọn câu vừa rút khỏi đề">
                            ↩️ Hoàn tác bỏ câu
                        </button>
                        <button type="button" id="btn-qb-preview-export-pdf" class="btn-qbank btn-qb-preview-pdf-trigger" style="background:#0d9488; padding:5px 10px; font-size:11.5px;" onclick="typeof togglePreviewPdfExporterMenu==='function' ? togglePreviewPdfExporterMenu(event) : exportFromExamPreviewModal('pdf')" title="Mở tùy chọn Xuất PDF (4 chế độ, chọn số trang & cỡ chữ)">
                            📄 Xuất PDF ▾
                        </button>
                        <button type="button" class="btn-qbank btn-qbank-primary" style="padding:5px 10px; font-size:11.5px;" onclick="exportFromExamPreviewModal('word')" title="Tải file Word (.doc) đề đang xem">
                            📝 Xuất Word
                        </button>
                        <button type="button" id="btn-qb-preview-back-to-extract" class="btn-qbank qb-preview-back-extract-btn" onclick="returnToExtractFromPreviewModal()" title="Quay lại giao diện 3 cột Trích xuất để tích chọn thêm câu hoặc bỏ bớt câu trong các thư mục">
                            ↩️ Quay về trích xuất
                        </button>
                        <button type="button" class="btn-qbank btn-qbank-success" style="padding:5px 10px; font-size:11.5px;" onclick="saveExamDirectlyFromPreviewModal()" title="Lưu đề này vào Ngân hàng đề (Đã lưu)">
                            💾 Lưu đề vào Ngân hàng
                        </button>
                        <button type="button" onclick="closeQbankExamPreviewModal()" style="background:#334155; color:#fff; border:none; width:28px; height:28px; border-radius:50%; font-size:15px; font-weight:900; cursor:pointer;">✕</button>
                    </div>
                </div>

                <div class="qb-preview-body" id="qb-preview-modal-body"></div>

                <div class="qb-preview-footer">
                    <span style="font-size:11.5px; font-weight:700; color:#475569;">
                        💡 Bỏ dấu tích <b>☑️ Chọn</b> để rút câu khỏi đề, hoặc bấm <b>↩️ Quay về trích xuất</b> để chọn thêm câu từ thư mục ngân hàng!
                    </span>
                    <button type="button" class="btn-qbank" style="background:#64748b;" onclick="closeQbankExamPreviewModal()">Đóng</button>
                </div>
            </div>
        `;
        document.body.appendChild(modal);
        return modal;
    }

    function getOrderedSelectedPreviewQuestions() {
        if (typeof qbankState === "undefined") return [];
        const pickedBank = (qbankState.rawQuestions || []).filter(q => q && qbankState.selectedQuestionIds.has(String(q.id)));
        const orphans = (typeof window.getEditingSavedExamOrphanQuestions === "function")
            ? window.getEditingSavedExamOrphanQuestions()
            : ((qbankState.editingSavedExam && Array.isArray(qbankState.editingSavedExam.orphanQuestions)) ? qbankState.editingSavedExam.orphanQuestions : []);
        const pickedRaw = [...pickedBank, ...orphans];

        const { orderMap } = (typeof buildTreeOrderMap === "function") ? buildTreeOrderMap() : { orderMap: {} };
        const levelOrder = { nb: 1, th: 2, vdt: 3, vdc: 4 };

        return [...pickedRaw].sort((a, b) => {
            const pA = getQbankQuestionPart(a);
            const pB = getQbankQuestionPart(b);
            if (pA !== pB) return pA - pB;

            const ordA = a.folderId ? (orderMap[a.folderId] ?? 999999) : 999999;
            const ordB = b.folderId ? (orderMap[b.folderId] ?? 999999) : 999999;
            if (ordA !== ordB) return ordA - ordB;

            const lA = levelOrder[normalizeQbankLevel(a.level)] || 1;
            const lB = levelOrder[normalizeQbankLevel(b.level)] || 1;
            if (lA !== lB) return lA - lB;

            if (a.matrixSeq && b.matrixSeq) return a.matrixSeq - b.matrixSeq;
            return (Number(a.origIndex) || 0) - (Number(b.origIndex) || 0);
        });
    }

    function buildPreviewDriveBadgeHtml(q, imgUrl, safeQId) {
        const hasDriveBackup = Boolean(q.imageDriveFileId || q.imageBackupUrl || (q.imageDrivePath && q.imageDriveFilename));
        if (hasDriveBackup) {
            const openUrl = q.imageDriveFolderUrl || q.imageDriveUrl || q.imageBackupUrl || "";
            const tip = `Đã sao lưu dự phòng lên Google Drive 5TB\n📁 Đường dẫn: ${q.imageDrivePath || "Kho_anh_ngan_hang_cau_hoi"}\n📄 Tên file: ${q.imageDriveFilename || "Đã lưu"}`;
            if (openUrl) {
                return `<a href="${escapeQbankAttr(openUrl)}" target="_blank" class="btn-qbank-img" style="background:#dcfce7; color:#15803d; border:1px solid #86efac; text-decoration:none;" title="${escapeQbankAttr(tip)}">☁️ Đã lưu Drive</a>`;
            }
            return `<span class="btn-qbank-img" style="background:#dcfce7; color:#15803d; border:1px solid #86efac; cursor:default;" title="${escapeQbankAttr(tip)}">☁️ Đã lưu Drive</span>`;
        }
        if (imgUrl) {
            return `<button type="button" class="btn-qbank-img" style="background:#fef3c7; color:#b45309; border:1px solid #fcd34d;" onclick="backupSingleQbankImageToDrive('${safeQId}')" title="Câu này mới chỉ có link ngoài (ImgBB/Web). Bấm để tạo bản sao lưu vĩnh viễn lên Google Drive 5TB!">☁️ Lưu Drive</button>`;
        }
        return "";
    }

    function buildPreviewQuestionCardHtml(q, displayNum) {
        const letters = ["A", "B", "C", "D"];
        const p = getQbankQuestionPart(q);
        const levelText = getQbankLevelLabel(q.level || "nb");
        const isOrphan = Boolean(q._isSavedOrphan);
        const isAssigned = Boolean(!isOrphan && q.folderId && q.matrixId);
        const displayIdText = isOrphan
            ? (q.sourceMatrixId || q.matrixId || `Câu ${displayNum} • Câu riêng của đề`)
            : (isAssigned ? q.matrixId : `ID gốc: ${q.origIndex || displayNum} • Chưa xếp`);

        if (window.QImgHelper && typeof window.QImgHelper.lockQuestionImageIdentity === "function") {
            window.QImgHelper.lockQuestionImageIdentity(q, qbankState.imagesMap);
        }

        const imgKey = String(q.imageKey || (q.imageLockId ? `img_lock_${q.imageLockId}` : `img_q_${q.id}`)).replace(/'/g, "");
        const imgUrl = resolveQbankImageUrl(q, qbankState.imagesMap);
        const safeQId = safeQbankJsArg(q.id);
        const attrQId = escapeQbankAttr(q.id);
        const hasAnyImgOrDrive = Boolean(imgUrl || q.imageDriveFileId || q.imageBackupUrl || (q.imageDrivePath && q.imageDriveFilename));
        const driveBadgeHtml = isOrphan
            ? ""
            : ((typeof window.buildDriveBackupBadgeHtml === "function")
                ? window.buildDriveBackupBadgeHtml(q, imgUrl, safeQId, "qbpreview")
                : buildPreviewDriveBadgeHtml(q, imgUrl, safeQId));
        const headerDriveBadgeHtml = isOrphan
            ? ""
            : ((typeof window.buildHeaderDriveStatusBadgeHtml === "function")
                ? window.buildHeaderDriveStatusBadgeHtml(q, imgUrl, safeQId, "qbpreview")
                : "");
        const sourceBadgeHtml = (typeof window.buildQbankImageSourceBadgeHtml === "function")
            ? window.buildQbankImageSourceBadgeHtml(q, imgUrl, "qbpreview")
            : "";

        const imgTagHtml = imgUrl
            ? `<div style="text-align:center; margin:6px 0;"><div class="qb-img-outer-wrap"><img id="qbpreview-img-el-${attrQId}" src="${escapeQbankAttr(imgUrl)}" onerror="handleQbankImgError(this, '${safeQId}')" style="max-height:220px; max-width:100%; border-radius:8px; border:1px solid #cbd5e1;" alt="Hình câu ${displayNum}">${sourceBadgeHtml}</div></div>`
            : "";

        const uploaderHtml = isOrphan
            ? imgTagHtml
            : `
            <div class="qbank-img-tool-zone" id="zone-qbpreview-${attrQId}" tabindex="0" title="Bấm vào đây rồi ấn Ctrl+V để dán ảnh" style="display:flex; align-items:center; flex-wrap:wrap; gap:5px; background:#f8fafc; padding:3px 7px; border-radius:6px; border:1px dashed #cbd5e1; margin:5px 0;">
                <span style="font-size:10.5px; font-weight:800; color:#475569;">🖼️ Ảnh:</span>
                <button type="button" class="btn-qbank-img" onclick="triggerQbPreviewPaste('${safeQId}')">📋 Dán (Ctrl+V)</button>
                <input type="file" id="file-qbpreview-${attrQId}" accept="image/*" style="display:none;" onchange="handleQBankImgSelect(this, '${safeQId}', '${safeQbankJsArg(imgKey)}')">
                <button type="button" class="btn-qbank-img" style="background:#f1f5f9; color:#475569; border:1px solid #cbd5e1;" onclick="triggerQbPreviewFileSelect('${safeQId}')" title="Chọn tệp ảnh mới để chèn hoặc ghi đè ảnh hiện có">📁 Tệp</button>
                ${driveBadgeHtml}
                ${hasAnyImgOrDrive ? `<button type="button" class="btn-qbank-img" style="background:#fee2e2; color:#dc2626;" onclick="deleteQBankImg('${safeQId}', '${safeQbankJsArg(imgKey)}')">🗑 Xóa</button>` : ""}
                <span id="status-qbpreview-${attrQId}" style="font-size:10px; font-weight:800; margin-left:auto;"></span>
            </div>
            ${imgTagHtml}
        `;

        let contentDetailsHtml = "";
        if (p === 1 && Array.isArray(q.options)) {
            const correctIdx = typeof q.correct === "number" ? q.correct : letters.indexOf(String(q.correct || "A").trim().toUpperCase());
            contentDetailsHtml = `<div class="qbank-options-preview">${q.options.map((opt, oIdx) => `<div class="qbank-opt-item ${oIdx === correctIdx ? "is-correct" : ""}"><span class="qbank-opt-circle">${letters[oIdx] || ""}</span><span>${opt} ${oIdx === correctIdx ? "<b>✓</b>" : ""}</span></div>`).join("")}</div>`;
        } else if (p === 2 && Array.isArray(q.statements)) {
            contentDetailsHtml = `<div style="margin:6px 0; background:#f8fafc; border:1px solid #e2e8f0; border-radius:7px; padding:6px 8px;">${q.statements.map(st => { const isTrue = (st.correct === true || String(st.correct).toLowerCase() === "đúng" || String(st.correct).toLowerCase() === "true"); return `<div style="font-size:12.5px; margin-bottom:3px; display:flex; justify-content:space-between; gap:8px;"><span><b>${st.id})</b> ${st.statement}</span><b style="color:${isTrue ? "#16a34a" : "#dc2626"}; white-space:nowrap;">${isTrue ? "🟢 Đúng" : "🔴 Sai"}</b></div>`; }).join("")}</div>`;
        } else {
            contentDetailsHtml = `<div style="margin:6px 0; font-size:12.5px; font-weight:800; color:#0d9488; background:#f0fdfa; padding:5px 9px; border-radius:7px; border:1px solid #99f6e4; display:inline-block;">🎯 Đáp số: <span style="color:#0f172a;">${escapeQbankHtml(q.correctAnswer !== undefined ? q.correctAnswer : (q.correct || "0"))}</span></div>`;
        }

        const explainHtml = q.explanation ? `<div style="font-size:12px; color:#78350f; background:#fffbeb; padding:6px 9px; border-radius:7px; border-left:3.5px solid #f59e0b; margin-top:6px;">💡 <b>Lời giải:</b> ${q.explanation}</div>` : "";
        const folderTag = isOrphan
            ? `<span style="font-size:10.5px; color:#9a3412; background:#ffedd5; padding:1px 6px; border-radius:6px; border:1px solid #fdba74; font-weight:800;">📌 Câu riêng của đề</span>`
            : (q.folderName ? `<span style="font-size:10.5px; color:#16a34a; background:#dcfce7; padding:1px 6px; border-radius:6px; border:1px solid #bbf7d0; font-weight:800;">📁 ${escapeQbankHtml(q.folderName)}</span>` : "");
        const unassignBtnHtml = isAssigned ? `<button type="button" class="btn-soide-mini" style="background:#fff7ed; color:#c2410c; border:1px solid #fdba74;" onclick="unassignQbankQuestion('${safeQId}')">↩️ Bỏ xếp</button>` : "";
        const bankActionsHtml = isOrphan ? "" : `
            <button type="button" class="btn-soide-mini" style="background:#eff6ff; color:#1d4ed8; border:1px solid #93c5fd;" onclick="openEditFromPreviewCard('${safeQId}')" title="Mở Sửa chia đôi ngay tại câu hỏi này">✏️ Sửa</button>
            ${unassignBtnHtml}
            <button type="button" class="btn-soide-mini" style="background:#f1f5f9; color:#0f172a; border:1px solid #cbd5e1;" onclick="promptMoveQuestion('${safeQId}')">🔄 Chuyển</button>
            <button type="button" class="btn-soide-mini" style="background:#fee2e2; color:#dc2626; border:1px solid #fca5a5;" onclick="deleteQbankQuestion('${safeQId}')">🗑️ Xóa</button>
        `;

        return `
            <div class="qb-preview-qcard" id="qb-preview-qcard-${attrQId}" data-qid="${attrQId}">
                <div class="qb-preview-qcard-top">
                    <div style="display:flex; align-items:center; gap:5px; flex-wrap:wrap;">
                        <span class="qb-preview-qnum-pill">Câu ${displayNum}</span>
                        <span class="qbank-q-id-badge ${isAssigned ? "is-assigned" : "is-unassigned"}" style="font-size:10.5px;">${escapeQbankHtml(displayIdText)}</span>
                        ${headerDriveBadgeHtml}
                        <span style="font-size:10.5px; font-weight:800; color:#059669; border:1px solid #10b981; padding:1px 6px; border-radius:6px; background:#ecfdf5;">Phần ${p} • ${levelText}</span>
                        ${folderTag}
                    </div>
                    <div style="display:flex; align-items:center; gap:5px; flex-wrap:wrap;">
                        ${bankActionsHtml}
                        <label class="qb-preview-check-pill" title="Đang chọn trong đề — Bỏ tích để rút câu này khỏi đề">
                            <input type="checkbox" checked onchange="onPreviewCardToggleSelect('${safeQId}', this.checked, this)">
                            <span>Chọn</span>
                        </label>
                    </div>
                </div>
                <div style="font-size:13.5px; font-weight:600; color:#0f172a; line-height:1.48; margin-bottom:4px;">${qbFormatQuestionText(q.question || "")}</div>
                ${uploaderHtml}${contentDetailsHtml}${explainHtml}
            </div>
        `;
    }

    function buildPreviewPaperContentHtml(isCompactCol3 = false) {
        const examNameInput = document.getElementById("qbank-exam-name");
        const gradeSel = document.getElementById("qbank-exam-grade");
        const examTitle = (examNameInput && examNameInput.value.trim()) ? examNameInput.value.trim() : "ĐỀ THI XEM THỬ TỪ NGÂN HÀNG";
        const gradeText = (gradeSel && gradeSel.options[gradeSel.selectedIndex]) ? gradeSel.options[gradeSel.selectedIndex].text : "Khối Lớp 11";

        const ordered = getOrderedSelectedPreviewQuestions();
        const p1 = ordered.filter(q => getQbankQuestionPart(q) === 1);
        const p2 = ordered.filter(q => getQbankQuestionPart(q) === 2);
        const p3 = ordered.filter(q => getQbankQuestionPart(q) === 3);
        const p4 = ordered.filter(q => getQbankQuestionPart(q) === 4);

        if (ordered.length === 0) {
            return {
                examTitle,
                gradeText,
                ordered,
                p1, p2, p3, p4,
                html: `
                    <div style="background:#fff; border:1.5px dashed #cbd5e1; border-radius:12px; padding:${isCompactCol3 ? "24px 12px" : "42px 20px"}; text-align:center; color:#64748b;">
                        <div style="font-size:34px; margin-bottom:8px;">📭</div>
                        <b style="font-size:13.5px; color:#0f172a; display:block;">Đề xem thử hiện không còn câu hỏi nào!</b>
                        <p style="font-size:12px; margin-top:6px;">${isCompactCol3
                            ? "Hãy tích chọn thêm câu ở cột giữa, bấm <b>↩️ Hoàn tác</b> hoặc bấm <b>🔼 Mở lại Trích xuất</b>."
                            : "Bạn đã rút hết toàn bộ câu khỏi đề. Hãy bấm <b>↩️ Quay về trích xuất</b> để tích chọn thêm ở cột giữa hoặc bấm <b>↩️ Hoàn tác bỏ câu</b>."}</p>
                    </div>
                `
            };
        }

        let html = isCompactCol3 ? "" : `
            <div class="qb-preview-exam-paper-head">
                <h2>${escapeQbankHtml(examTitle)}</h2>
                <div style="font-size:11.5px; color:#475569; font-weight:700; margin-top:4px;">
                    ${escapeQbankHtml(gradeText)} &nbsp;•&nbsp; Tổng số: <b>${ordered.length} câu</b>
                    (P1: ${p1.length} • P2: ${p2.length} • P3: ${p3.length} • P4: ${p4.length})
                </div>
            </div>
        `;

        let qNum = 1;
        if (p1.length > 0) {
            html += `<div class="qb-preview-part-banner part-1"><span>📑 PHẦN I. TRẮC NGHIỆM 4 LỰA CHỌN</span><span>${p1.length} câu</span></div>`;
            p1.forEach(q => { html += buildPreviewQuestionCardHtml(q, qNum++); });
        }
        if (p2.length > 0) {
            html += `<div class="qb-preview-part-banner part-2"><span>⚖️ PHẦN II. TRẮC NGHIỆM ĐÚNG SAI</span><span>${p2.length} câu</span></div>`;
            p2.forEach(q => { html += buildPreviewQuestionCardHtml(q, qNum++); });
        }
        if (p3.length > 0) {
            html += `<div class="qb-preview-part-banner part-3"><span>✍️ PHẦN III. TRẢ LỜI NGẮN</span><span>${p3.length} câu</span></div>`;
            p3.forEach(q => { html += buildPreviewQuestionCardHtml(q, qNum++); });
        }
        if (p4.length > 0) {
            html += `<div class="qb-preview-part-banner part-4"><span>📝 PHẦN IV. TỰ LUẬN NGẮN</span><span>${p4.length} câu</span></div>`;
            p4.forEach(q => { html += buildPreviewQuestionCardHtml(q, qNum++); });
        }

        return { examTitle, gradeText, ordered, p1, p2, p3, p4, html };
    }

    function renderQbankCol3InlinePreviewBody(preserveScroll = false) {
        const body = document.getElementById("qb-col3-preview-body");
        const titleEl = document.getElementById("qb-col3-preview-title");
        const metaEl = document.getElementById("qb-col3-preview-meta");
        const undoBtn = document.getElementById("btn-qb-col3-undo-remove");
        const dockCount = document.getElementById("qb-col3-dock-count");
        if (!body) return;

        const prevScrollTop = preserveScroll ? body.scrollTop : 0;
        const built = buildPreviewPaperContentHtml(true);

        if (titleEl) {
            titleEl.textContent = `👁️ XEM THỬ (${built.ordered.length} câu): ${built.examTitle}`;
            titleEl.title = built.examTitle;
        }
        if (metaEl) {
            const fullMetaTxt = `${built.ordered.length} câu (P1: ${built.p1.length} • P2: ${built.p2.length} • P3: ${built.p3.length} • P4: ${built.p4.length})`;
            metaEl.innerHTML = `<b>${built.ordered.length} câu</b> (P1: ${built.p1.length} • P2: ${built.p2.length} • P3: ${built.p3.length} • P4: ${built.p4.length})`;
            metaEl.title = `${built.gradeText} • Tổng: ${fullMetaTxt}`;
        }
        if (dockCount) {
            dockCount.textContent = `${built.ordered.length} câu`;
        }
        if (undoBtn) {
            if (_qbPreviewRemovedUndoStack.length > 0) {
                undoBtn.style.display = "inline-flex";
                undoBtn.innerHTML = `↩️ Hoàn tác (${_qbPreviewRemovedUndoStack.length})`;
            } else {
                undoBtn.style.display = "none";
            }
        }

        if (window.MathJax && MathJax.typesetClear) {
            try { MathJax.typesetClear([body]); } catch (e) {}
        }

        body.innerHTML = built.html;
        if (preserveScroll) body.scrollTop = prevScrollTop;

        if (window.QImgHelper && typeof window.QImgHelper.enhanceQbankRenderedContainer === "function") {
            window.QImgHelper.enhanceQbankRenderedContainer(body, "qbpreview");
        }

        if (window.MathJax && MathJax.typesetPromise) {
            try { MathJax.typesetPromise([body]).catch(() => {}); } catch (e) {}
        }
    }

    function renderQbankExamPreviewModalBody(preserveScroll = false) {
        const body = document.getElementById("qb-preview-modal-body");
        const titleEl = document.getElementById("qb-preview-modal-title");
        const countPill = document.getElementById("qb-preview-modal-count-pill");
        const undoBtn = document.getElementById("btn-qb-preview-undo-remove");
        if (!body) return;

        const prevScrollTop = preserveScroll ? body.scrollTop : 0;
        const built = buildPreviewPaperContentHtml(false);

        if (titleEl) titleEl.textContent = `👁️ XEM THỬ ĐỀ: ${built.examTitle}`;
        if (countPill) {
            countPill.textContent = `${built.gradeText} • Tổng số: ${built.ordered.length} câu (P1:${built.p1.length} • P2:${built.p2.length} • P3:${built.p3.length} • P4:${built.p4.length})`;
        }
        if (undoBtn) {
            if (_qbPreviewRemovedUndoStack.length > 0) {
                undoBtn.style.display = "inline-flex";
                undoBtn.innerHTML = `↩️ Hoàn tác bỏ câu (${_qbPreviewRemovedUndoStack.length})`;
            } else {
                undoBtn.style.display = "none";
            }
        }

        if (window.MathJax && MathJax.typesetClear) {
            try { MathJax.typesetClear([body]); } catch (e) {}
        }

        body.innerHTML = built.html;
        if (preserveScroll) body.scrollTop = prevScrollTop;

        if (window.QImgHelper && typeof window.QImgHelper.enhanceQbankRenderedContainer === "function") {
            window.QImgHelper.enhanceQbankRenderedContainer(body, "qbpreview");
        }

        if (window.MathJax && MathJax.typesetPromise) {
            try { MathJax.typesetPromise([body]).catch(() => {}); } catch (e) {}
        }
    }

    function openQbankExamPreviewModal() {
        if (typeof requireQbankAdminOrPrompt === "function" && !requireQbankAdminOrPrompt()) return;
        const count = getTotalSelectedPreviewCount();

        if (count === 0) {
            if (typeof showQbankToast === "function") {
                showQbankToast("⚠️ Chưa tích chọn câu hỏi nào ở cột giữa để xem thử đề!", "warning");
            } else {
                alert("⚠️ Thầy chưa tích chọn câu hỏi nào ở cột giữa!");
            }
            return;
        }

        if (_qbCol3InlineActive) {
            closeQbankCol3InlinePreview();
        }

        _qbPreviewRemovedUndoStack = [];
        const modal = ensureQbankExamPreviewModalDOM();
        syncExportPdfTriggerButtonId("modal");
        renderQbankExamPreviewModalBody(false);
        modal.classList.add("show");
    }

    function closeQbankExamPreviewModal() {
        if (typeof closePreviewPdfExporterMenu === "function") closePreviewPdfExporterMenu();
        const modal = document.getElementById("modal-qbank-exam-preview");
        if (modal) modal.classList.remove("show");
        const body = document.getElementById("qb-preview-modal-body");
        if (body && !(_qbCol3InlineActive)) {
            if (window.MathJax && MathJax.typesetClear) { try { MathJax.typesetClear([body]); } catch (e) {} }
            body.innerHTML = "";
        }
        _qbPreviewRemovedUndoStack = [];
    }

    function syncMidCardsSelectionDomOnly() {
        if (typeof qbankState === "undefined") return;
        const listEl = document.getElementById("qbank-questions-list");
        if (!listEl) return;
        const cards = listEl.querySelectorAll('.qbank-q-card[id^="qbank-card-"]');
        for (let i = 0; i < cards.length; i++) {
            const card = cards[i];
            const idStr = card.id.slice("qbank-card-".length);
            const isSel = qbankState.selectedQuestionIds.has(idStr);
            card.classList.toggle("selected", isSel);
            const chk = card.querySelector('.qbank-q-header input[type="checkbox"]');
            if (chk && chk.checked !== isSel) chk.checked = isSel;
        }
    }

    function returnToExtractFromPreviewModal() {
        closeQbankExamPreviewModal();
        if (_qbCol3InlineActive) closeQbankCol3InlinePreview();
        if (typeof closeSavedExamsModal === "function") closeSavedExamsModal();

        const creatorModal = document.getElementById("modal-qbank-creator");
        if (creatorModal && creatorModal.style.display !== "flex") {
            creatorModal.style.display = "flex";
        }

        let switchedFromPendingBrowser = false;
        if (typeof qbankState !== "undefined") {
            const navMode = (qbankState.pendingNav && qbankState.pendingNav.mode) || "none";
            if (navMode === "root" || navMode === "kho") {
                qbankState.pendingNav = { mode: "none", khoId: null, examId: null };
                switchedFromPendingBrowser = true;
            }
        }

        if (typeof syncAssignModeButtonsUI === "function") syncAssignModeButtonsUI();
        if (typeof updateQbankDeleteSelectedButtonUI === "function") updateQbankDeleteSelectedButtonUI();
        if (typeof updateQbankBuilderStats === "function") updateQbankBuilderStats();

        const listEl = document.getElementById("qbank-questions-list");
        const hasRenderedCards = Boolean(listEl && listEl.querySelector('.qbank-q-card[id^="qbank-card-"]'));

        if (!switchedFromPendingBrowser && hasRenderedCards) {
            syncMidCardsSelectionDomOnly();
        } else {
            requestAnimationFrame(() => {
                setTimeout(() => {
                    if (typeof renderQbankTree === "function") renderQbankTree();
                    if (typeof renderQbankQuestions === "function") renderQbankQuestions();
                    if (typeof updateQbankMatrixStats === "function") updateQbankMatrixStats();
                }, 0);
            });
        }

        const total = getTotalSelectedPreviewCount();
        if (typeof showQbankToast === "function") {
            showQbankToast(`↩️ Đã quay về Trích xuất (${total} câu vẫn đang được giữ chọn trong ngân hàng)!`, "info");
        }
    }

    function refreshQbankExamPreviewModalIfOpen() {
        const modal = document.getElementById("modal-qbank-exam-preview");
        if (modal && modal.classList.contains("show")) {
            renderQbankExamPreviewModalBody(true);
        }
        if (_qbCol3InlineActive) {
            renderQbankCol3InlinePreviewBody(true);
        }
    }

    function triggerQbPreviewPaste(qId) {
        const z = document.getElementById(`zone-qbpreview-${qId}`);
        if (z) z.focus();
        if (typeof showQbankToast === "function") {
            showQbankToast("📋 Hãy nhấn Ctrl + V để dán ảnh chụp vào câu này!", "info");
        }
    }

    function triggerQbPreviewFileSelect(qId) {
        const input = document.getElementById(`file-qbpreview-${qId}`);
        if (!input) return;
        input.value = "";
        input.click();
    }

   function openEditFromPreviewCard(qId) {
        const modal = document.getElementById("modal-qbank-exam-preview");
        if (modal && modal.classList.contains("show")) {
            closeQbankExamPreviewModal();
        }
        hookUpdateQbankBuilderStats();
        if (typeof openQbankMidEditMode === "function") {
            openQbankMidEditMode(qId);
        }
    }

    function onPreviewCardToggleSelect(qId, isChecked, checkboxEl) {
        const idStr = String(qId);
        if (isChecked) return;

        const orphans = (qbankState.editingSavedExam && Array.isArray(qbankState.editingSavedExam.orphanQuestions))
            ? qbankState.editingSavedExam.orphanQuestions
            : null;
        const orphanIdx = orphans ? orphans.findIndex(x => x && String(x.id) === idStr) : -1;

        if (orphanIdx !== -1) {
            const removedOrphan = orphans.splice(orphanIdx, 1)[0];
            _qbPreviewRemovedUndoStack.push({ type: "orphan", question: removedOrphan });
        } else {
            _qbPreviewRemovedUndoStack.push({ type: "bank", id: idStr });
            qbankState.selectedQuestionIds.delete(idStr);

            const midCard = document.getElementById(`qbank-card-${idStr}`);
            if (midCard) {
                midCard.classList.remove("selected");
                const midChk = midCard.querySelector('.qbank-q-header input[type="checkbox"]');
                if (midChk) midChk.checked = false;
            }
        }

        if (typeof updateQbankDeleteSelectedButtonUI === "function") updateQbankDeleteSelectedButtonUI();
        if (typeof updateQbankBuilderStats === "function") updateQbankBuilderStats();

        if (typeof qbankState !== "undefined" && qbankState.onlyShowSelected) {
            if (typeof renderQbankQuestions === "function") renderQbankQuestions({ folderNavOnly: true });
            if (typeof updateQbankMatrixStats === "function") updateQbankMatrixStats();
        }

        const previewCard = checkboxEl ? checkboxEl.closest(".qb-preview-qcard") : document.getElementById(`qb-preview-qcard-${idStr}`);
        if (previewCard) previewCard.classList.add("is-removing");

        setTimeout(() => {
            refreshQbankExamPreviewModalIfOpen();
            if (typeof showQbankToast === "function") {
                showQbankToast("↩️ Đã rút 1 câu khỏi đề! (Có thể bấm Hoàn tác nếu cần)", "info");
            }
        }, 120);
    }

    function undoRemoveInExamPreviewModal() {
        if (_qbPreviewRemovedUndoStack.length === 0) return;
        const entry = _qbPreviewRemovedUndoStack.pop();
        if (!entry) return;

        if (typeof entry === "object" && entry.type === "orphan" && entry.question) {
            if (!qbankState.editingSavedExam) {
                qbankState.editingSavedExam = { id: "", title: "", grade: "Lop_11", orphanQuestions: [] };
            }
            if (!Array.isArray(qbankState.editingSavedExam.orphanQuestions)) {
                qbankState.editingSavedExam.orphanQuestions = [];
            }
            qbankState.editingSavedExam.orphanQuestions.push(entry.question);
            if (typeof updateQbankDeleteSelectedButtonUI === "function") updateQbankDeleteSelectedButtonUI();
            if (typeof updateQbankBuilderStats === "function") updateQbankBuilderStats();
            refreshQbankExamPreviewModalIfOpen();
            if (typeof showQbankToast === "function") showQbankToast("✅ Đã khôi phục câu vừa rút vào đề!", "success");
            return;
        }

        const idStr = typeof entry === "string" ? entry : String(entry.id || "");
        const exists = (qbankState.rawQuestions || []).some(q => q && String(q.id) === idStr);
        if (exists) {
            qbankState.selectedQuestionIds.add(idStr);
            const midCard = document.getElementById(`qbank-card-${idStr}`);
            if (midCard) {
                midCard.classList.add("selected");
                const midChk = midCard.querySelector('.qbank-q-header input[type="checkbox"]');
                if (midChk) midChk.checked = true;
            }
            if (typeof updateQbankDeleteSelectedButtonUI === "function") updateQbankDeleteSelectedButtonUI();
            if (typeof updateQbankBuilderStats === "function") updateQbankBuilderStats();
            if (typeof qbankState !== "undefined" && qbankState.onlyShowSelected) {
                if (typeof renderQbankQuestions === "function") renderQbankQuestions({ folderNavOnly: true });
                if (typeof updateQbankMatrixStats === "function") updateQbankMatrixStats();
            }
            refreshQbankExamPreviewModalIfOpen();
            if (typeof showQbankToast === "function") showQbankToast("✅ Đã khôi phục câu vừa rút vào đề!", "success");
        }
    }

    function exportFromExamPreviewModal(format) {
        const ordered = getOrderedSelectedPreviewQuestions();
        if (ordered.length === 0) return alert("⚠️ Đề không có câu nào để xuất!");
        const titleInp = document.getElementById("qbank-exam-name");
        const exportTitle = (titleInp && titleInp.value.trim()) ? titleInp.value.trim() : `ĐỀ TRÍCH XUẤT (${ordered.length} CÂU)`;
        const includeKey = confirm(`Xuất "${exportTitle}" ra ${format === "pdf" ? "PDF" : "Word"}:\n\n• Bấm [OK] để xuất KÈM ĐÁP ÁN & LỜI GIẢI\n• Bấm [Cancel] để xuất CHỈ ĐỀ THI (không đáp án)`);

        const exportImagesMap = {};
        const usedLockIds = new Set();
        const normalizedQuestions = ordered.map((rawQ, idx) => {
            const normQ = (typeof normalizeQuestionForExamOutput === "function")
                ? normalizeQuestionForExamOutput(rawQ, idx, exportImagesMap)
                : JSON.parse(JSON.stringify(rawQ));
            if (window.QImgHelper && typeof window.QImgHelper.ensureQuestionImageLock === "function") {
                window.QImgHelper.ensureQuestionImageLock(rawQ, normQ, idx, qbankState.imagesMap, exportImagesMap, usedLockIds);
            }
            return normQ;
        });

        const exportData = { title: exportTitle, maDe: "101", timeLimitMinutes: 90, questions: normalizedQuestions, images: exportImagesMap };

        if (format === "pdf") {
            if (typeof exportExamToPDF !== "function") return alert("❌ Không tìm thấy bộ xuất PDF!");
            exportExamToPDF(exportData, exportTitle, "101", 90, includeKey);
        } else {
            if (typeof exportExamToWord !== "function") return alert("❌ Không tìm thấy bộ xuất Word!");
            exportExamToWord(exportData, exportTitle, "101", 90, includeKey);
        }
    }

    async function saveExamDirectlyFromPreviewModal() {
        if (typeof saveExtractedExamToBank !== "function") return;
        const titleInp = document.getElementById("qbank-exam-name");
        if (titleInp && !titleInp.value.trim()) {
            const inputName = prompt("✏️ Nhập Tên đề thi mới trước khi lưu vào Ngân hàng:", "Đề kiểm tra trích xuất");
            if (!inputName || !inputName.trim()) return;
            titleInp.value = inputName.trim();
        }
        closeQbankExamPreviewModal();
        if (_qbCol3InlineActive) closeQbankCol3InlinePreview();
        await saveExtractedExamToBank();
    }

    document.addEventListener("click", function(e) {
        const modeMenu = document.getElementById("qbank-preview-mode-menu");
        if (modeMenu && modeMenu.classList.contains("show")) {
            const trigBtn = document.getElementById("btn-qbank-preview-extracted");
            if (!modeMenu.contains(e.target) && !(trigBtn && trigBtn.contains(e.target))) {
                closeQbankPreviewModeMenu();
            }
        }
    });

    document.addEventListener("keydown", function(e) {
        if (e.key !== "Escape") return;
        const choiceModal = document.getElementById("modal-qbank-save-edit-choice");
        if (choiceModal) {
            e.stopPropagation();
            choiceModal.remove();
            return;
        }
        const pdfPop = document.getElementById("qb-pdf-export-popover");
        if (pdfPop && pdfPop.classList.contains("show")) {
            e.stopPropagation();
            if (typeof closePreviewPdfExporterMenu === "function") closePreviewPdfExporterMenu();
            return;
        }
        const modeMenu = document.getElementById("qbank-preview-mode-menu");
        if (modeMenu && modeMenu.classList.contains("show")) {
            e.stopPropagation();
            closeQbankPreviewModeMenu();
            return;
        }
        const prevModal = document.getElementById("modal-qbank-exam-preview");
        if (prevModal && prevModal.classList.contains("show")) {
            e.stopPropagation();
            closeQbankExamPreviewModal();
        }
    }, true);

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", ensureQbankPreviewAndPaginationUI);
    } else {
        ensureQbankPreviewAndPaginationUI();
    }

    window.getQbankMidPageSize = getQbankMidPageSize;
    window.setQbankMidPageSize = setQbankMidPageSize;
    window.scrollQbankMidToTop = scrollQbankMidToTop;
    window.ensureQbankPreviewAndPaginationUI = ensureQbankPreviewAndPaginationUI;
    window.startQbankProgressBar = startQbankProgressBar;
    window.updateQbankProgressBar = updateQbankProgressBar;
    window.finishQbankProgressBar = finishQbankProgressBar;
    window.paginateQbankQuestionsList = paginateQbankQuestionsList;
    window.renderQbankPaginationFooter = renderQbankPaginationFooter;
    window.goToQbankMidPage = goToQbankMidPage;
    window.getOrderedSelectedPreviewQuestions = getOrderedSelectedPreviewQuestions;
    window.toggleQbankPreviewModeMenu = toggleQbankPreviewModeMenu;
    window.closeQbankPreviewModeMenu = closeQbankPreviewModeMenu;
    window.selectPreviewModeAndOpen = selectPreviewModeAndOpen;
    window.openQbankCol3InlinePreview = openQbankCol3InlinePreview;
    window.closeQbankCol3InlinePreview = closeQbankCol3InlinePreview;
    window.switchCol3InlinePreviewToModal = switchCol3InlinePreviewToModal;
    window.isQbankCol3InlinePreviewActive = () => _qbCol3InlineActive;
    window.openQbankExamPreviewModal = openQbankExamPreviewModal;
    window.closeQbankExamPreviewModal = closeQbankExamPreviewModal;
    window.returnToExtractFromPreviewModal = returnToExtractFromPreviewModal;
    window.refreshQbankExamPreviewModalIfOpen = refreshQbankExamPreviewModalIfOpen;
    window.triggerQbPreviewPaste = triggerQbPreviewPaste;
    window.triggerQbPreviewFileSelect = triggerQbPreviewFileSelect;
    window.openEditFromPreviewCard = openEditFromPreviewCard;
    window.onPreviewCardToggleSelect = onPreviewCardToggleSelect;
    window.undoRemoveInExamPreviewModal = undoRemoveInExamPreviewModal;
    window.exportFromExamPreviewModal = exportFromExamPreviewModal;
    window.saveExamDirectlyFromPreviewModal = saveExamDirectlyFromPreviewModal;
})();
