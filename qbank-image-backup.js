// =========================================================
// FILE: qbank-image-backup.js (BẢN CHUẨN CLOUDINARY + GOOGLE DRIVE 5TB)
// - NHÃN PHÍA TRÊN (CẠNH TÊN BÀI): HIỆN ID MÃ HÓA CỦA CÂU HỎI (BẤM COPY NHANH)
// - NÚT PHÍA DƯỚI (THANH CÔNG CỤ ẢNH): "🖼️ Chi tiết ảnh"
//   (DI CHUỘT HOẶC CLICK HIỆN ĐỦ LINK CLOUDINARY + IMGBB CŨ + DRIVE CÓ TÍCH XANH ĐANG HIỂN THỊ,
//    ĐƯỜNG DẪN THƯ MỤC DRIVE BẤM MỞ THẲNG THƯ MỤC CHỨA FILE ẢNH, VÀ NÚT MỞ ẢNH TRÊN DRIVE)
// - HUY HIỆU NGUỒN NGOÀI GÓC TRÊN PHẢI ẢNH: C / B / D / C+D / B+D
// - THANH NGẮN TRÊN CÙNG CỘT GIỮA "☁️ Cập nhật Drive:":
//   CHẠY TIẾN TRÌNH THEO THỜI GIAN THỰC -> XONG TỰ ĐỘNG ẨN ĐI
// =========================================================

(function initQbankImageBackupModule() {
    if (typeof window === "undefined") return;

    function injectQbankAutoDriveStyles() {
        const styleId = "qbank-autosave-drive-styles";
        let style = document.getElementById(styleId);
        if (!style) {
            style = document.createElement("style");
            style.id = styleId;
            if (document.head) document.head.appendChild(style);
            else document.addEventListener("DOMContentLoaded", () => {
                if (document.head && !document.getElementById(styleId)) document.head.appendChild(style);
            });
        }
        style.innerHTML = `
            .btn-qbank-autosave-drive {
                background: linear-gradient(135deg, #0ea5e9 0%, #2563eb 100%) !important;
                color: #ffffff !important;
                border: 1.2px solid #7dd3fc !important;
                box-shadow: 0 2px 6px rgba(37, 99, 235, 0.28) !important;
                transition: all 0.16s ease !important;
            }
            .btn-qbank-autosave-drive.is-running {
                background: linear-gradient(135deg, #f59e0b 0%, #d97706 100%) !important;
                border-color: #fde68a !important;
                box-shadow: 0 2px 8px rgba(245, 158, 11, 0.35) !important;
            }
            .btn-qbank-autosave-drive.is-all-saved {
                background: linear-gradient(135deg, #10b981 0%, #059669 100%) !important;
                border-color: #6ee7b7 !important;
                box-shadow: 0 2px 6px rgba(16, 185, 129, 0.28) !important;
            }

            /* NÚT "🖼️ Chi tiết ảnh" Ở THANH CÔNG CỤ ẢNH */
            .btn-drive-saved-status {
                background: #dcfce7 !important;
                color: #15803d !important;
                border: 1.2px solid #22c55e !important;
                font-weight: 800 !important;
                text-decoration: none !important;
                cursor: pointer !important;
                user-select: none !important;
            }
            .btn-drive-saved-status:hover {
                background: #bbf7d0 !important;
                color: #14532d !important;
                border-color: #16a34a !important;
                box-shadow: 0 2px 8px rgba(22, 163, 74, 0.25) !important;
            }
            .btn-drive-saving-status {
                background: #e0f2fe !important;
                color: #0369a1 !important;
                border: 1px solid #7dd3fc !important;
                font-weight: 800 !important;
                cursor: wait !important;
            }

            /* NHÃN ID MÃ HÓA CÂU HỎI Ở TIÊU ĐỀ PHÍA TRÊN */
            .qb-hdr-encoded-id-badge {
                display: inline-flex;
                align-items: center;
                gap: 4px;
                padding: 1.5px 7px;
                border-radius: 6px;
                font-size: 10.5px;
                font-weight: 800;
                font-family: 'Consolas', monospace;
                line-height: 1.3;
                background: #f1f5f9;
                color: #475569;
                border: 1px solid #cbd5e1;
                cursor: pointer;
                user-select: text;
                max-width: 260px;
                overflow: hidden;
                text-overflow: ellipsis;
                white-space: nowrap;
                transition: background-color 0.14s ease, border-color 0.14s ease, color 0.14s ease;
            }
            .qb-hdr-encoded-id-badge:hover {
                background: #e0f2fe;
                color: #0369a1;
                border-color: #7dd3fc;
            }

            /* NHÃN TRẠNG THÁI DRIVE Ở HEADER (CHỈ DÙNG KHI ĐANG LƯU HOẶC LỖI) */
            .qb-hdr-drive-badge {
                display: inline-flex;
                align-items: center;
                gap: 4px;
                padding: 2px 8px;
                border-radius: 6px;
                font-size: 11px;
                font-weight: 800;
                line-height: 1.3;
                text-decoration: none !important;
                white-space: nowrap;
                max-width: 280px;
                overflow: hidden;
                text-overflow: ellipsis;
                box-shadow: 0 1px 3px rgba(15, 23, 42, 0.08);
                transition: all 0.18s ease;
                user-select: none;
            }
            .qb-hdr-drive-badge.is-saving {
                background: linear-gradient(135deg, #0284c7, #2563eb);
                color: #ffffff;
                border: 1px solid #7dd3fc;
                animation: qbDrivePulse 1.1s ease-in-out infinite;
            }
            .qb-hdr-drive-badge.is-pending {
                background: #fef3c7;
                color: #92400e;
                border: 1.2px solid #f59e0b;
                cursor: pointer;
            }
            .qb-hdr-drive-badge.is-pending:hover {
                background: #fde68a;
                color: #78350f;
            }
            .qb-hdr-drive-badge.is-failed {
                background: #fee2e2;
                color: #b91c1c;
                border: 1.2px solid #f87171;
                cursor: pointer;
            }

            /* =========================================================
               THANH NGẮN "☁️ Cập nhật Drive:" Ở TRÊN CÙNG CỘT GIỮA
            ========================================================= */
            .qbank-drive-mini-bar-wrap {
                display: none;
                align-items: center;
                justify-content: center;
                padding: 3px 8px 1px 8px;
                background: transparent;
                flex-shrink: 0;
                z-index: 35;
            }
            .qbank-drive-mini-bar-wrap.show {
                display: flex;
                animation: qbMiniBarSlideIn 0.18s cubic-bezier(0.16, 1, 0.3, 1);
            }
            @keyframes qbMiniBarSlideIn {
                from { opacity: 0; transform: translateY(-6px) scale(0.97); }
                to { opacity: 1; transform: translateY(0) scale(1); }
            }
            .qbank-drive-mini-bar {
                display: inline-flex;
                align-items: center;
                gap: 8px;
                width: min(560px, 98%);
                background: linear-gradient(90deg, #0f172a 0%, #1e293b 100%);
                color: #ffffff;
                border: 1.4px solid #38bdf8;
                border-radius: 999px;
                padding: 3px 11px;
                box-shadow: 0 4px 14px rgba(2, 132, 199, 0.28);
                font-size: 11px;
                line-height: 1.25;
            }
            .qbank-drive-mini-bar.is-done {
                background: linear-gradient(90deg, #065f46 0%, #047857 100%);
                border-color: #6ee7b7;
                box-shadow: 0 4px 12px rgba(16, 185, 129, 0.3);
            }
            .qbank-drive-mini-bar.is-warn {
                background: linear-gradient(90deg, #92400e 0%, #b45309 100%);
                border-color: #fcd34d;
            }
            .qb-mini-title {
                font-weight: 900;
                color: #38bdf8;
                white-space: nowrap;
                display: inline-flex;
                align-items: center;
                gap: 4px;
                flex-shrink: 0;
            }
            .qbank-drive-mini-bar.is-done .qb-mini-title {
                color: #a7f3d0;
            }
            .qbank-drive-mini-bar.is-warn .qb-mini-title {
                color: #fde68a;
            }
            .qb-mini-msg {
                flex: 1;
                min-width: 0;
                font-weight: 700;
                color: #f8fafc;
                white-space: nowrap;
                overflow: hidden;
                text-overflow: ellipsis;
            }
            .qb-mini-track {
                width: 82px;
                height: 6px;
                background: rgba(255, 255, 255, 0.18);
                border-radius: 999px;
                overflow: hidden;
                flex-shrink: 0;
            }
            .qb-mini-fill {
                height: 100%;
                width: 0%;
                border-radius: 999px;
                background: linear-gradient(90deg, #38bdf8, #10b981, #facc15);
                background-size: 200% 100%;
                animation: qbMiniShimmer 1.1s linear infinite;
                transition: width 0.22s ease;
            }
            .qbank-drive-mini-bar.is-done .qb-mini-fill {
                background: #34d399;
                animation: none;
            }
            @keyframes qbMiniShimmer {
                0% { background-position: 100% 0; }
                100% { background-position: -100% 0; }
            }
            .qb-mini-pct {
                font-size: 10px;
                font-weight: 900;
                color: #fef08a;
                min-width: 28px;
                text-align: right;
                flex-shrink: 0;
            }

            /* =========================================================
               POPOVER "🖼️ Chi tiết ảnh" KHI HOVER HOẶC CLICK
            ========================================================= */
            .qb-drive-path-popover {
                display: none;
                position: fixed !important;
                width: 445px;
                max-width: 94vw;
                background: #ffffff;
                border: 1.8px solid #16a34a;
                border-radius: 13px;
                box-shadow: 0 20px 50px rgba(15, 23, 42, 0.38), 0 0 0 1px rgba(22, 163, 74, 0.15);
                padding: 10px 12px;
                z-index: 10000099 !important;
                font-family: 'Be Vietnam Pro', sans-serif;
                color: #0f172a;
                animation: qbMiniBarSlideIn 0.14s ease-out;
                box-sizing: border-box;
            }
            .qb-drive-path-popover.show {
                display: block !important;
            }
            .qb-dp-head {
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 8px;
                border-bottom: 1.5px solid #dcfce7;
                padding-bottom: 6px;
                margin-bottom: 8px;
            }
            .qb-dp-head-title {
                font-size: 12px;
                font-weight: 900;
                color: #15803d;
                display: flex;
                align-items: center;
                gap: 5px;
            }
            .qb-dp-close {
                border: none;
                background: #f1f5f9;
                color: #64748b;
                width: 22px;
                height: 22px;
                border-radius: 50%;
                font-size: 11px;
                font-weight: 900;
                cursor: pointer;
                display: inline-flex;
                align-items: center;
                justify-content: center;
            }
            .qb-dp-close:hover { background: #ef4444; color: #ffffff; }
            .qb-dp-row {
                margin-bottom: 6px;
                font-size: 11.5px;
            }
            .qb-dp-lbl {
                font-size: 10px;
                font-weight: 800;
                color: #64748b;
                text-transform: uppercase;
                margin-bottom: 2px;
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 6px;
            }
            .qb-dp-active-pill {
                display: inline-flex;
                align-items: center;
                gap: 3px;
                padding: 1px 7px;
                border-radius: 999px;
                background: #16a34a;
                color: #ffffff;
                font-size: 9.5px;
                font-weight: 900;
                text-transform: none;
                letter-spacing: 0.1px;
                box-shadow: 0 1px 4px rgba(22, 163, 74, 0.32);
                flex-shrink: 0;
            }
            .qb-dp-code {
                display: block;
                background: #f8fafc;
                border: 1px solid #cbd5e1;
                border-radius: 7px;
                padding: 5px 8px;
                font-family: 'Consolas', monospace;
                font-size: 11px;
                font-weight: 700;
                color: #0369a1;
                word-break: break-all;
                line-height: 1.35;
                user-select: text !important;
            }
            a.qb-dp-code.qb-dp-link {
                text-decoration: underline !important;
                cursor: pointer !important;
                transition: background 0.14s ease, border-color 0.14s ease, filter 0.14s ease;
            }
            a.qb-dp-code.qb-dp-link:hover {
                filter: brightness(0.97);
                border-color: #0284c7 !important;
            }
            a.qb-dp-code.qb-dp-link.is-folder-link {
                background: #f0fdf4;
                border-color: #86efac;
                color: #15803d;
            }
            a.qb-dp-code.qb-dp-link.is-cloud {
                background: #f0f9ff;
                border-color: #7dd3fc;
                color: #0284c7;
            }
            a.qb-dp-code.qb-dp-link.is-imgbb {
                background: #fffbeb;
                border-color: #fcd34d;
                color: #b45309;
            }
            a.qb-dp-code.qb-dp-link.is-drive {
                background: #f0fdf4;
                border-color: #86efac;
                color: #15803d;
            }
            a.qb-dp-code.qb-dp-link.is-other {
                background: #f8fafc;
                border-color: #94a3b8;
                color: #334155;
            }
            a.qb-dp-code.qb-dp-link.is-active-display {
                border: 2px solid #16a34a !important;
                box-shadow: 0 0 0 2px rgba(22, 163, 74, 0.16);
                background: #ecfdf5 !important;
                color: #065f46 !important;
                font-weight: 900 !important;
            }
            .qb-dp-actions {
                display: flex;
                align-items: center;
                gap: 6px;
                flex-wrap: wrap;
                margin-top: 8px;
                padding-top: 7px;
                border-top: 1px dashed #e2e8f0;
            }
            .qb-dp-btn {
                flex: 1;
                min-width: 105px;
                padding: 5px 8px;
                border-radius: 7px;
                font-size: 11px;
                font-weight: 800;
                text-align: center;
                text-decoration: none !important;
                cursor: pointer;
                border: 1px solid transparent;
                display: inline-flex;
                align-items: center;
                justify-content: center;
                gap: 4px;
                font-family: inherit;
                transition: all 0.13s ease;
            }
            .qb-dp-btn:hover { filter: brightness(1.07); transform: translateY(-1px); }
            .qb-dp-btn.is-folder {
                background: #dcfce7;
                color: #15803d;
                border-color: #86efac;
            }
            .qb-dp-btn.is-file {
                background: #e0f2fe;
                color: #0369a1;
                border-color: #7dd3fc;
            }
            .qb-dp-btn.is-copy {
                background: #f1f5f9;
                color: #334155;
                border-color: #cbd5e1;
            }

            /* HUY HIỆU NGUỒN ẢNH C / B / D / C+D / B+D NGOÀI GÓC TRÊN BÊN PHẢI ẢNH */
            .qb-img-outer-wrap {
                position: relative;
                display: inline-flex;
                align-items: flex-start;
                max-width: 100%;
            }
            .qb-img-outer-wrap img {
                display: block;
                max-width: calc(100% - 42px);
            }
            .qb-img-source-badge {
                display: inline-flex;
                align-items: center;
                justify-content: center;
                margin-left: 5px;
                margin-top: 0;
                padding: 2px 6px;
                min-width: 22px;
                height: 22px;
                border-radius: 6px;
                font-size: 11px;
                font-weight: 900;
                line-height: 1;
                letter-spacing: 0.2px;
                white-space: nowrap;
                flex-shrink: 0;
                user-select: none;
                cursor: pointer;
                box-shadow: 0 1px 4px rgba(15, 23, 42, 0.14);
                transition: transform 0.12s ease, filter 0.12s ease;
            }
            .qb-img-source-badge:hover {
                transform: scale(1.08);
                filter: brightness(0.96);
            }
            .qb-img-source-badge.is-c {
                background: #e0f2fe;
                color: #0369a1;
                border: 1.5px solid #38bdf8;
            }
            .qb-img-source-badge.is-b {
                background: #fef3c7;
                color: #b45309;
                border: 1.5px solid #f59e0b;
            }
            .qb-img-source-badge.is-d {
                background: #dcfce7;
                color: #15803d;
                border: 1.5px solid #22c55e;
            }
            .qb-img-source-badge.is-cd {
                background: linear-gradient(135deg, #e0f2fe 0%, #dcfce7 100%);
                color: #065f46;
                border: 1.5px solid #10b981;
            }
            .qb-img-source-badge.is-bd {
                background: linear-gradient(135deg, #fef3c7 0%, #dcfce7 100%);
                color: #854d0e;
                border: 1.5px solid #eab308;
            }

            #qbank-drive-sync-banner {
                display: none !important;
            }

            #qbank-toast {
                font-size: 13px !important;
                font-weight: 800 !important;
                padding: 9px 20px !important;
                border-radius: 12px !important;
                white-space: normal !important;
                line-height: 1.35 !important;
                box-shadow: 0 12px 32px rgba(15, 23, 42, 0.48) !important;
            }

            @keyframes qbDrivePulse {
                0%, 100% { opacity: 1; }
                50% { opacity: 0.72; }
            }
        `;
    }
    injectQbankAutoDriveStyles();

    // =========================================================================
    // 0. NHẬN DIỆN NGUỒN ẢNH (CLOUDINARY = C, IMGBB = B, DRIVE = D, KÉP = C+D / B+D)
    // =========================================================================
    function isCloudinaryUrl(url) {
        return typeof url === "string" && /(?:res\.cloudinary\.com|cloudinary\.com)/i.test(url);
    }

    function isImgbbUrl(url) {
        return typeof url === "string" && /(?:ibb\.co|imgbb\.com)/i.test(url);
    }

    function isDriveHostUrl(url) {
        return typeof url === "string" && /(?:googleusercontent\.com|drive\.google\.com)/i.test(url);
    }

    function pickFirstValidUrl(candidates, predicateFn = null) {
        for (let i = 0; i < candidates.length; i++) {
            const raw = candidates[i];
            if (!raw || typeof raw !== "string") continue;
            const clean = raw.trim();
            if (!clean || isDataUrl(clean)) continue;
            if (!predicateFn || predicateFn(clean)) return clean;
        }
        return "";
    }

    function getQuestionImageSourceInfo(q, fallbackImgUrl = "") {
        if (!q) {
            return {
                cloudinaryUrl: "",
                imgbbUrl: "",
                otherUrl: "",
                hasDrive: false,
                code: "",
                badgeClass: "",
                tooltip: ""
            };
        }

        const backupMap = (typeof qbankState !== "undefined" && qbankState.imagesBackupMap) ? qbankState.imagesBackupMap : {};
        const imagesMap = (typeof qbankState !== "undefined" && qbankState.imagesMap) ? qbankState.imagesMap : {};
        const imgKey = q.imageKey || `img_q_${q.id}`;
        const bm = (imgKey && backupMap[imgKey]) ? backupMap[imgKey] : {};
        const mappedUrl = (imgKey && imagesMap[imgKey]) ? imagesMap[imgKey] : "";
        const srcObj = (q.imageSources && typeof q.imageSources === "object") ? q.imageSources : {};

        const cloudinaryUrl = pickFirstValidUrl(
            q._isReplacingImage
                ? [q.imageCloudinaryUrl, q.imageUrl]
                : [q.imageCloudinaryUrl, srcObj.cloudinary, bm.cloudinaryUrl, q.imageUrl, mappedUrl, fallbackImgUrl, bm.primaryUrl],
            isCloudinaryUrl
        );

        const imgbbUrl = pickFirstValidUrl(
            q._isReplacingImage
                ? []
                : [q.imageImgbbUrl, srcObj.imgbb, bm.imgbbUrl, q.imageUrl, mappedUrl, fallbackImgUrl, bm.primaryUrl],
            isImgbbUrl
        );

        const otherUrl = pickFirstValidUrl(
            q._isReplacingImage
                ? [q.imageUrl]
                : [srcObj.other, q.imageUrl, mappedUrl, fallbackImgUrl],
            (u) => !isCloudinaryUrl(u) && !isImgbbUrl(u) && !isDriveHostUrl(u)
        );

        const hasDrive = Boolean(
            isQuestionImageBackedUpOnDrive(q) ||
            isDriveHostUrl(q.imageUrl) ||
            isDriveHostUrl(mappedUrl) ||
            isDriveHostUrl(fallbackImgUrl) ||
            (!q._isReplacingImage && (
                isDriveHostUrl(srcObj.drive) ||
                isDriveHostUrl(bm.backupUrl) ||
                isDriveHostUrl(bm.primaryUrl) ||
                (bm.driveFileId && String(bm.driveFileId).trim() !== "")
            ))
        );

        let code = "";
        let badgeClass = "";
        let tooltip = "";

        if (cloudinaryUrl && hasDrive) {
            code = "C+D";
            badgeClass = "is-cd";
            tooltip = "Ảnh đã up lên Cloudinary (C) và sao lưu dự phòng Google Drive (D) • Bấm để xem Chi tiết ảnh";
        } else if (cloudinaryUrl) {
            code = "C";
            badgeClass = "is-c";
            tooltip = "Ảnh đã up lên Cloudinary (C) • Bấm để xem Chi tiết ảnh";
        } else if (imgbbUrl && hasDrive) {
            code = "B+D";
            badgeClass = "is-bd";
            tooltip = "Ảnh ImgBB trước đây (B) và đã sao lưu dự phòng Google Drive (D) • Bấm để xem Chi tiết ảnh";
        } else if (imgbbUrl) {
            code = "B";
            badgeClass = "is-b";
            tooltip = "Ảnh ImgBB trước đây (B) • Bấm để xem Chi tiết ảnh";
        } else if (hasDrive) {
            code = "D";
            badgeClass = "is-d";
            tooltip = "Ảnh lưu trên dự phòng Google Drive (D) • Bấm để xem Chi tiết ảnh";
        }

        return {
            cloudinaryUrl,
            imgbbUrl,
            otherUrl,
            hasDrive,
            code,
            badgeClass,
            tooltip
        };
    }

    function buildQbankImageSourceBadgeHtml(q, imgUrl = "", badgePrefix = "qbank") {
        if (!q) return "";
        const info = getQuestionImageSourceInfo(q, imgUrl);
        if (!info.code) return "";
        const attrQId = escHtmlLocal(q.id);
        const safeQId = String(q.id).replace(/\\/g, "\\\\").replace(/'/g, "\\'");
        const domId = `img-source-badge-${badgePrefix}-${attrQId}`;
        return `<span id="${domId}" class="qb-img-source-badge ${info.badgeClass}" onclick="showQuestionDrivePathPopover(this, '${safeQId}', true, event)" title="${escHtmlLocal(info.tooltip)}">${escHtmlLocal(info.code)}</span>`;
    }

    function updateQuestionImageSourceBadgeInDOM(qId, qObj, badgePrefix = "qbank", imgUrl = "") {
        if (!qObj) return;
        const domId = `img-source-badge-${badgePrefix}-${qId}`;
        const existing = document.getElementById(domId);
        const newHtml = buildQbankImageSourceBadgeHtml(qObj, imgUrl, badgePrefix);
        if (existing) {
            if (newHtml) {
                const temp = document.createElement("div");
                temp.innerHTML = newHtml;
                if (temp.firstElementChild) existing.replaceWith(temp.firstElementChild);
            } else {
                existing.remove();
            }
        }
    }

    // =========================================================================
    // 1. THANH NGẮN TRÊN CÙNG CỘT GIỮA: "☁️ Cập nhật Drive:"
    // =========================================================================
    let _miniDriveHideTimer = null;
    let _miniDriveAnimTimer = null;
    let _miniDrivePct = 0;

    function ensureDriveMiniProgressBarInDOM() {
        const colMid = document.getElementById("qbank-col-mid");
        if (!colMid) return null;

        let wrap = document.getElementById("qbank-drive-mini-bar-wrap");
        if (!wrap) {
            wrap = document.createElement("div");
            wrap.id = "qbank-drive-mini-bar-wrap";
            wrap.className = "qbank-drive-mini-bar-wrap";
            wrap.innerHTML = `
                <div class="qbank-drive-mini-bar" id="qbank-drive-mini-bar">
                    <span class="qb-mini-title">☁️ Cập nhật Drive:</span>
                    <span class="qb-mini-msg" id="qbank-drive-mini-msg">Đang đồng bộ...</span>
                    <div class="qb-mini-track">
                        <div class="qb-mini-fill" id="qbank-drive-mini-fill"></div>
                    </div>
                    <span class="qb-mini-pct" id="qbank-drive-mini-pct">0%</span>
                </div>
            `;
            colMid.insertBefore(wrap, colMid.firstChild);
        }
        return wrap;
    }

    function showDriveUpdateProgress(message, pct = null, state = "running", autoHideMs = 0) {
        const wrap = ensureDriveMiniProgressBarInDOM();
        if (!wrap) return;

        if (_miniDriveHideTimer) {
            clearTimeout(_miniDriveHideTimer);
            _miniDriveHideTimer = null;
        }
        if (_miniDriveAnimTimer) {
            clearInterval(_miniDriveAnimTimer);
            _miniDriveAnimTimer = null;
        }

        const bar = document.getElementById("qbank-drive-mini-bar");
        const msgEl = document.getElementById("qbank-drive-mini-msg");
        const fillEl = document.getElementById("qbank-drive-mini-fill");
        const pctEl = document.getElementById("qbank-drive-mini-pct");

        wrap.classList.add("show");
        if (bar) {
            bar.classList.remove("is-done", "is-warn");
            if (state === "done") bar.classList.add("is-done");
            else if (state === "warn") bar.classList.add("is-warn");
        }

        const cleanText = String(message || "").replace(/<[^>]+>/g, "");
        if (msgEl) {
            msgEl.textContent = cleanText;
            msgEl.title = cleanText;
        }

        if (typeof pct === "number") {
            _miniDrivePct = Math.max(0, Math.min(100, Math.round(pct)));
        } else if (state === "done") {
            _miniDrivePct = 100;
        } else if (_miniDrivePct <= 0 || _miniDrivePct >= 95) {
            _miniDrivePct = 18;
        }

        if (fillEl) fillEl.style.width = `${_miniDrivePct}%`;
        if (pctEl) pctEl.textContent = `${_miniDrivePct}%`;

        if (state === "running" && pct === null) {
            _miniDriveAnimTimer = setInterval(() => {
                if (_miniDrivePct < 88) {
                    _miniDrivePct += 6;
                    if (fillEl) fillEl.style.width = `${_miniDrivePct}%`;
                    if (pctEl) pctEl.textContent = `${_miniDrivePct}%`;
                }
            }, 180);
        }

        if (autoHideMs > 0 || state === "done" || state === "warn") {
            const delay = autoHideMs > 0 ? autoHideMs : (state === "done" ? 950 : 2200);
            _miniDriveHideTimer = setTimeout(() => {
                wrap.classList.remove("show");
                _miniDrivePct = 0;
            }, delay);
        }
    }

    function flashQuickDriveActionBar(startMsg, doneMsg = "Đã cập nhật xong!") {
        showDriveUpdateProgress(startMsg, 35, "running", 0);
        setTimeout(() => {
            showDriveUpdateProgress(startMsg, 78, "running", 0);
        }, 160);
        setTimeout(() => {
            showDriveUpdateProgress(`✅ ${doneMsg}`, 100, "done", 900);
        }, 420);
    }

    // =========================================================================
    // 2. BẢNG NỔI (POPOVER) "🖼️ Chi tiết ảnh" KHI RÊ CHUỘT HOẶC CLICK
    // =========================================================================
    let _pathPopoverHideTimer = null;
    let _pathPopoverCurrentQId = null;
    let _pathPopoverAnchorEl = null;

    function escHtmlLocal(str) {
        return String(str ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
    }

    function findQuestionAnywhereById(qId) {
        const idStr = String(qId);
        if (typeof qbankMidEditState !== "undefined" && qbankMidEditState.isActive && Array.isArray(qbankMidEditState.questions)) {
            const qMid = qbankMidEditState.questions.find(x => x && String(x.id) === idStr);
            if (qMid) return qMid;
        }
        if (typeof qbankState !== "undefined" && Array.isArray(qbankState.rawQuestions)) {
            const qMain = qbankState.rawQuestions.find(x => x && String(x.id) === idStr);
            if (qMain) return qMain;
        }
        return null;
    }

    function ensureDrivePathPopoverInDOM() {
        let pop = document.getElementById("qb-drive-path-popover");
        if (pop) return pop;

        pop = document.createElement("div");
        pop.id = "qb-drive-path-popover";
        pop.className = "qb-drive-path-popover";
        pop.onmouseenter = () => {
            if (_pathPopoverHideTimer) {
                clearTimeout(_pathPopoverHideTimer);
                _pathPopoverHideTimer = null;
            }
        };
        pop.onmouseleave = () => {
            scheduleHideDrivePathPopover(260);
        };
        pop.onclick = (e) => e.stopPropagation();
        document.body.appendChild(pop);
        return pop;
    }

    function hideDrivePathPopover() {
        if (_pathPopoverHideTimer) {
            clearTimeout(_pathPopoverHideTimer);
            _pathPopoverHideTimer = null;
        }
        _pathPopoverCurrentQId = null;
        _pathPopoverAnchorEl = null;
        const pop = document.getElementById("qb-drive-path-popover");
        if (pop) pop.classList.remove("show");
    }

    function scheduleHideDrivePathPopover(delayMs = 280) {
        if (_pathPopoverHideTimer) clearTimeout(_pathPopoverHideTimer);
        _pathPopoverHideTimer = setTimeout(() => {
            hideDrivePathPopover();
        }, delayMs);
    }

    function stripCacheBustForCompare(url) {
        if (!url || typeof url !== "string") return "";
        return url.trim().replace(/([?&])_r=\d+(&|$)/, (m, p1, p2) => (p1 === "?" && p2 === "&") ? "?" : (p2 === "&" ? p1 : "")).replace(/[?&]$/, "");
    }

    function getCurrentlyDisplayedImgInfo(qId, qObj) {
        const candidates = [
            document.getElementById(`qbank-img-el-${qId}`),
            document.getElementById(`qb-edit-img-el-${qId}`)
        ];
        const previewCard = document.getElementById(`qb-preview-qcard-${qId}`);
        if (previewCard) {
            const pImg = previewCard.querySelector("img");
            if (pImg) candidates.push(pImg);
        }

        const activeImg = candidates.find(el => el && el.isConnected && el.style.display !== "none");
        const rawSrc = activeImg ? String(activeImg.currentSrc || activeImg.getAttribute("src") || activeImg.src || "").trim() : "";
        const fallbackSrc = (!rawSrc && qObj && qObj.imageUrl) ? String(qObj.imageUrl).trim() : rawSrc;
        const cleanSrc = stripCacheBustForCompare(fallbackSrc);

        if (!cleanSrc) {
            return { displayedSrc: "", kind: "none", driveFileId: "" };
        }
        if (isDataUrl(cleanSrc)) {
            return { displayedSrc: cleanSrc, kind: "drive", driveFileId: "", isBase64Gas: true };
        }
        if (isCloudinaryUrl(cleanSrc)) {
            return { displayedSrc: cleanSrc, kind: "cloudinary", driveFileId: "" };
        }
        if (isImgbbUrl(cleanSrc)) {
            return { displayedSrc: cleanSrc, kind: "imgbb", driveFileId: "" };
        }
        if (isDriveHostUrl(cleanSrc)) {
            const fid = (typeof extractGoogleDriveFileId === "function") ? extractGoogleDriveFileId(cleanSrc) : "";
            return { displayedSrc: cleanSrc, kind: "drive", driveFileId: fid || "" };
        }
        return { displayedSrc: cleanSrc, kind: "other", driveFileId: "" };
    }

    function getQuestionDrivePathDetails(q) {
        if (!q) return null;
        const currentExtMatch = String(q.imageDriveFilename || "").match(/\.([a-z0-9]{3,4})$/i);
        const ext = currentExtMatch ? currentExtMatch[1].toLowerCase() : "png";
        const folderCtx = (typeof resolveQuestionTargetFolderNameForDrive === "function")
            ? resolveQuestionTargetFolderNameForDrive(q)
            : (q.folderName || q.sourceExam || "NganHangCauHoi");

        const computedMeta = buildQuestionImageDriveMeta(q, folderCtx, ext);
        const folderPath = q.imageDrivePath || computedMeta.folderPath;
        const filename = q.imageDriveFilename || computedMeta.filename;
        const fullLogicalPath = `${folderPath}/${filename}`;
        const folderUrl = q.imageDriveFolderUrl || "";
        const fileId = q.imageDriveFileId || (typeof extractGoogleDriveFileId === "function" ? extractGoogleDriveFileId(q.imageBackupUrl || q.imageDriveUrl || q.imageUrl || "") : "");
        const fileUrl = q.imageDriveUrl || (fileId ? `https://drive.google.com/file/d/${fileId}/view` : (isDriveHostUrl(q.imageBackupUrl) ? q.imageBackupUrl : (isDriveHostUrl(q.imageUrl) ? q.imageUrl : "")));
        const directUrl = q.imageBackupUrl || (fileId ? `https://lh3.googleusercontent.com/d/${fileId}` : (isDriveHostUrl(q.imageUrl) ? q.imageUrl : ""));

        const srcInfo = getQuestionImageSourceInfo(q, q.imageUrl || "");

        return {
            qLabel: q.matrixId || `Câu ${q.origIndex || q.id}`,
            folderPath,
            filename,
            fullLogicalPath,
            folderUrl,
            fileUrl,
            directUrl,
            fileId,
            cloudinaryUrl: srcInfo.cloudinaryUrl,
            imgbbUrl: srcInfo.imgbbUrl,
            otherUrl: srcInfo.otherUrl,
            sourceCode: srcInfo.code
        };
    }

    function buildDrivePathPopoverHtml(q, qId) {
        const info = getQuestionDrivePathDetails(q);
        if (!info) return "";

        const safeQId = String(qId).replace(/\\/g, "\\\\").replace(/'/g, "\\'");
        const disp = getCurrentlyDisplayedImgInfo(qId, q);

        const isCloudActive = Boolean(
            info.cloudinaryUrl &&
            disp.kind === "cloudinary" &&
            (stripCacheBustForCompare(info.cloudinaryUrl) === disp.displayedSrc || disp.displayedSrc.includes(stripCacheBustForCompare(info.cloudinaryUrl).split("?")[0]))
        );
        const isImgbbActive = Boolean(
            info.imgbbUrl &&
            disp.kind === "imgbb" &&
            stripCacheBustForCompare(info.imgbbUrl) === disp.displayedSrc
        );
        const isDriveActive = Boolean(
            (info.directUrl || info.fileUrl) &&
            disp.kind === "drive" &&
            (
                disp.isBase64Gas ||
                (info.fileId && disp.driveFileId && info.fileId === disp.driveFileId) ||
                (info.directUrl && stripCacheBustForCompare(info.directUrl) === disp.displayedSrc) ||
                isDriveHostUrl(disp.displayedSrc)
            )
        );
        const isOtherActive = Boolean(
            info.otherUrl &&
            disp.kind === "other" &&
            stripCacheBustForCompare(info.otherUrl) === disp.displayedSrc
        );

        const activeBadgeHtml = `<span class="qb-dp-active-pill">✓ Đang hiển thị</span>`;
        const activeDriveGasBadgeHtml = `<span class="qb-dp-active-pill">✓ Đang hiển thị${disp.isBase64Gas ? " (GAS Base64)" : ""}</span>`;

        const folderPathRowHtml = info.folderUrl
            ? `<a href="${escHtmlLocal(info.folderUrl)}" target="_blank" rel="noopener noreferrer" class="qb-dp-code qb-dp-link is-folder-link" title="Bấm để mở thẳng thư mục chứa file ảnh này trên Google Drive">${escHtmlLocal(info.folderPath)}</a>`
            : `<code class="qb-dp-code">${escHtmlLocal(info.folderPath)}</code>`;

        const folderBtnHtml = info.folderUrl
            ? `<a href="${escHtmlLocal(info.folderUrl)}" target="_blank" rel="noopener noreferrer" class="qb-dp-btn is-folder">📁 Mở thư mục Drive</a>`
            : "";
        const fileBtnHtml = info.fileUrl
            ? `<a href="${escHtmlLocal(info.fileUrl)}" target="_blank" rel="noopener noreferrer" class="qb-dp-btn is-file">🖼️ Mở ảnh trên Drive</a>`
            : "";

        const cloudinaryRowHtml = info.cloudinaryUrl
            ? `
            <div class="qb-dp-row">
                <span class="qb-dp-lbl">
                    <span>☁️ Link ảnh Cloudinary (bấm để mở ngay):</span>
                    ${isCloudActive ? activeBadgeHtml : ""}
                </span>
                <a href="${escHtmlLocal(info.cloudinaryUrl)}" target="_blank" rel="noopener noreferrer" class="qb-dp-code qb-dp-link is-cloud${isCloudActive ? " is-active-display" : ""}" title="${isCloudActive ? "Ảnh trên màn hình đang lấy trực tiếp từ đường dẫn này" : "Bấm để mở ảnh Cloudinary trong tab mới"}">${escHtmlLocal(info.cloudinaryUrl)}</a>
            </div>`
            : `
            <div class="qb-dp-row">
                <span class="qb-dp-lbl"><span>☁️ Link ảnh Cloudinary:</span></span>
                <code class="qb-dp-code" style="color:#94a3b8; font-style:italic;">Chưa có link Cloudinary${info.imgbbUrl ? " (ảnh đang lưu trên ImgBB cũ)" : ""}</code>
            </div>`;

        const imgbbRowHtml = info.imgbbUrl
            ? `
            <div class="qb-dp-row">
                <span class="qb-dp-lbl">
                    <span>🟠 Link ảnh ImgBB cũ (bấm để mở ngay):</span>
                    ${isImgbbActive ? activeBadgeHtml : ""}
                </span>
                <a href="${escHtmlLocal(info.imgbbUrl)}" target="_blank" rel="noopener noreferrer" class="qb-dp-code qb-dp-link is-imgbb${isImgbbActive ? " is-active-display" : ""}" title="${isImgbbActive ? "Ảnh trên màn hình đang lấy trực tiếp từ đường dẫn này" : "Bấm để mở ảnh ImgBB trong tab mới"}">${escHtmlLocal(info.imgbbUrl)}</a>
            </div>`
            : "";

        const driveLinkTarget = info.directUrl || info.fileUrl;
        const driveDirectRowHtml = driveLinkTarget
            ? `
            <div class="qb-dp-row">
                <span class="qb-dp-lbl">
                    <span>🌐 Link ảnh Google Drive (bấm để mở ngay):</span>
                    ${isDriveActive ? activeDriveGasBadgeHtml : ""}
                </span>
                <a href="${escHtmlLocal(driveLinkTarget)}" target="_blank" rel="noopener noreferrer" class="qb-dp-code qb-dp-link is-drive${isDriveActive ? " is-active-display" : ""}" style="font-size:10.5px;" title="${isDriveActive ? "Ảnh trên màn hình đang lấy trực tiếp từ đường dẫn này" : "Bấm để mở ảnh trực tiếp từ Google Drive trong tab mới"}">${escHtmlLocal(driveLinkTarget)}</a>
            </div>`
            : "";

        const otherRowHtml = info.otherUrl
            ? `
            <div class="qb-dp-row">
                <span class="qb-dp-lbl">
                    <span>🔗 Link gốc khác (bấm để mở ngay):</span>
                    ${isOtherActive ? activeBadgeHtml : ""}
                </span>
                <a href="${escHtmlLocal(info.otherUrl)}" target="_blank" rel="noopener noreferrer" class="qb-dp-code qb-dp-link is-other${isOtherActive ? " is-active-display" : ""}" style="font-size:10.5px;" title="Bấm để mở ảnh trong tab mới">${escHtmlLocal(info.otherUrl)}</a>
            </div>`
            : "";

        return `
            <div class="qb-dp-head">
                <span class="qb-dp-head-title">🖼️ Chi tiết ảnh • ${escHtmlLocal(info.qLabel)}</span>
                <button type="button" class="qb-dp-close" onclick="hideDrivePathPopover()" title="Đóng">✕</button>
            </div>
            <div class="qb-dp-row">
                <span class="qb-dp-lbl"><span>📁 Đường dẫn thư mục trên Drive (bấm để mở thư mục):</span></span>
                ${folderPathRowHtml}
            </div>
            <div class="qb-dp-row">
                <span class="qb-dp-lbl"><span>📄 Tên file ảnh dự phòng:</span></span>
                <code class="qb-dp-code" style="color:#15803d;">${escHtmlLocal(info.filename)}</code>
            </div>
            ${cloudinaryRowHtml}
            ${imgbbRowHtml}
            ${driveDirectRowHtml}
            ${otherRowHtml}
            <div class="qb-dp-actions">
                <button type="button" class="qb-dp-btn is-copy" onclick="copyQuestionDrivePath('${safeQId}')">📋 Copy đường dẫn</button>
                ${folderBtnHtml}
                ${fileBtnHtml}
            </div>
        `;
    }

    function showQuestionDrivePathPopover(anchorEl, qId, isClick = false, event = null) {
        if (event) {
            event.preventDefault();
            event.stopPropagation();
        }
        if (_pathPopoverHideTimer) {
            clearTimeout(_pathPopoverHideTimer);
            _pathPopoverHideTimer = null;
        }

        const q = findQuestionAnywhereById(qId);
        if (!q) return;

        const pop = ensureDrivePathPopoverInDOM();
        _pathPopoverCurrentQId = String(qId);
        _pathPopoverAnchorEl = anchorEl || _pathPopoverAnchorEl;
        pop.innerHTML = buildDrivePathPopoverHtml(q, qId);
        pop.classList.add("show");

        const targetAnchor = anchorEl || _pathPopoverAnchorEl;
        if (targetAnchor && targetAnchor.getBoundingClientRect) {
            const rect = targetAnchor.getBoundingClientRect();
            const popW = Math.min(445, window.innerWidth - 16);
            const popH = pop.offsetHeight || 270;
            let left = Math.max(8, Math.min(rect.left, window.innerWidth - popW - 8));
            let top = rect.bottom + 6;
            if (top + popH > window.innerHeight - 8 && rect.top > popH + 10) {
                top = rect.top - popH - 6;
            }
            pop.style.left = `${Math.round(left)}px`;
            pop.style.top = `${Math.round(top)}px`;
        }
    }

    function refreshOpenDrivePathPopoverIfMatches(qId) {
        const pop = document.getElementById("qb-drive-path-popover");
        if (!pop || !pop.classList.contains("show")) return;
        if (String(_pathPopoverCurrentQId || "") !== String(qId || "")) return;
        const q = findQuestionAnywhereById(qId);
        if (!q) return;
        pop.innerHTML = buildDrivePathPopoverHtml(q, qId);
    }

    function copyQuestionDrivePath(qId) {
        const q = findQuestionAnywhereById(qId);
        if (!q) return;
        const info = getQuestionDrivePathDetails(q);
        if (!info) return;
        const lines = [info.fullLogicalPath];
        if (info.cloudinaryUrl) lines.push("Link Cloudinary: " + info.cloudinaryUrl);
        if (info.imgbbUrl) lines.push("Link ImgBB: " + info.imgbbUrl);
        if (info.directUrl) lines.push("Link trực tiếp Drive: " + info.directUrl);
        if (info.fileUrl && info.fileUrl !== info.directUrl) lines.push("Link Drive: " + info.fileUrl);
        if (info.otherUrl) lines.push("Link gốc khác: " + info.otherUrl);
        const textToCopy = lines.join("\n");
        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(textToCopy).then(() => {
                if (typeof showQbankToast === "function") {
                    showQbankToast("📋 Đã sao chép đầy đủ đường dẫn ảnh!", "success");
                }
            }).catch(() => {});
        }
    }

    function copyEncodedQuestionId(qId) {
        const q = findQuestionAnywhereById(qId);
        const val = (q && q.id) ? String(q.id) : String(qId || "");
        if (!val) return;
        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(val).then(() => {
                if (typeof showQbankToast === "function") {
                    showQbankToast(`📋 Đã copy ID mã hóa: ${val}`, "success");
                }
            }).catch(() => {});
        }
    }

    document.addEventListener("click", (e) => {
        const pop = document.getElementById("qb-drive-path-popover");
        if (pop && pop.classList.contains("show")) {
            if (!pop.contains(e.target) && !e.target.closest(".js-drive-path-trigger") && !e.target.closest(".qb-img-source-badge")) {
                hideDrivePathPopover();
            }
        }
    });

    // =========================================================================
    // 3. CÁC HÀM CỐT LÕI UPLOAD 2 TẦNG (CLOUDINARY + GOOGLE DRIVE QUA GAS)
    // =========================================================================
    function getBackupGasUrl() {
        if (typeof GOOGLE_DRIVE_UPLOAD_GAS_URL !== "undefined" && GOOGLE_DRIVE_UPLOAD_GAS_URL && !GOOGLE_DRIVE_UPLOAD_GAS_URL.includes("DÁN_URL")) {
            return GOOGLE_DRIVE_UPLOAD_GAS_URL;
        }
        if (typeof GOOGLE_DRIVE_TULUAN_GAS_URL !== "undefined" && GOOGLE_DRIVE_TULUAN_GAS_URL && !GOOGLE_DRIVE_TULUAN_GAS_URL.includes("DÁN_URL")) {
            return GOOGLE_DRIVE_TULUAN_GAS_URL;
        }
        return "";
    }

    function getCloudinaryUploadConfig() {
        const cloudName = (typeof CLOUDINARY_CLOUD_NAME !== "undefined" && CLOUDINARY_CLOUD_NAME) ? String(CLOUDINARY_CLOUD_NAME).trim() : "e8subgsp";
        const uploadPreset = (typeof CLOUDINARY_UPLOAD_PRESET !== "undefined" && CLOUDINARY_UPLOAD_PRESET) ? String(CLOUDINARY_UPLOAD_PRESET).trim() : "web_thi_toan_cloudinary041226";
        return { cloudName, uploadPreset };
    }

    function isDataUrl(val) {
        return typeof val === "string" && /^\s*data:/i.test(val);
    }

    function normalizeDriveDirect(url) {
        if (!url) return "";
        const clean = String(url).trim();
        if (!clean || isDataUrl(clean)) return "";
        if (typeof toDirectGoogleDriveImageUrl === "function") {
            return toDirectGoogleDriveImageUrl(clean);
        }
        return clean;
    }

    function isQuestionImageBackedUpOnDrive(q) {
        if (!q) return false;
        return Boolean(
            (q.imageDriveFileId && String(q.imageDriveFileId).trim() !== "") ||
            (q.imageBackupUrl && !isDataUrl(q.imageBackupUrl) && String(q.imageBackupUrl).trim() !== "") ||
            (q.imageDrivePath && q.imageDriveFilename)
        );
    }

    function sanitizeDriveSegment(str, maxLen = 85) {
        if (!str) return "";
        return String(str)
            .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
            .replace(/[đĐ]/g, "d")
            .replace(/[^a-zA-Z0-9_\-. ]+/g, "_")
            .replace(/\s+/g, "_")
            .replace(/_+/g, "_")
            .replace(/^_+|_+$/g, "")
            .slice(0, maxLen) || "Chung";
    }

    function buildQuestionDescSlug(text, maxLen = 40) {
        if (!text) return "";
        const plain = String(text)
            .replace(/<[^>]+>/g, " ")
            .replace(/\$\$[\s\S]*?\$\$|\$[^$]*\$/g, " ")
            .replace(/\\[a-zA-Z]+/g, " ")
            .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
            .replace(/[đĐ]/g, "d")
            .replace(/[^a-zA-Z0-9\s]+/g, " ")
            .trim()
            .replace(/\s+/g, "_");
        return plain.slice(0, maxLen).replace(/^_+|_+$/g, "");
    }

    function resolveQBankFolderLabel(q, contextTitle = "") {
        if (!q) return contextTitle || "NganHangCauHoi";
        if (q.folderId && typeof findNodeInTree === "function" && typeof qbankState !== "undefined" && qbankState.currentTree) {
            const node = findNodeInTree(qbankState.currentTree, q.folderId);
            if (node && node.name) return node.name;
        }
        return q.folderName || q.sourceExam || contextTitle || "NganHangCauHoi";
    }

    function buildQuestionImageDriveMeta(q, contextTitle = "", ext = "png") {
        const safeQ = q || {};
        const qNum = safeQ.matrixSeq || safeQ.origIndex || safeQ.id || "0";
        const qIdStr = String(safeQ.id || Date.now());
        const stableIdToken = sanitizeDriveSegment(qIdStr.slice(-12), 20) || "0";
        const descSlug = buildQuestionDescSlug(safeQ.question || "", 38);

        let categoryPrefix = "";
        if (safeQ.matrixId) {
            const withoutRunningSeq = String(safeQ.matrixId).replace(/^ID\./i, "").replace(/-C\d+$/i, "");
            categoryPrefix = sanitizeDriveSegment(withoutRunningSeq, 46);
        } else if (safeQ.matrixPathSlug) {
            const p = (typeof getQbankQuestionPart === "function") ? getQbankQuestionPart(safeQ) : (safeQ.part || 1);
            const lvl = (typeof getQbankLevelLabel === "function") ? getQbankLevelLabel(safeQ.level) : (safeQ.level || "NB");
            categoryPrefix = sanitizeDriveSegment(`${safeQ.matrixPathSlug}-P${p}-${lvl}`, 46);
        } else {
            const p = (typeof getQbankQuestionPart === "function") ? getQbankQuestionPart(safeQ) : (safeQ.part || 1);
            categoryPrefix = `P${p}`;
        }

        const isQBankQuestion = Boolean(
            safeQ.matrixId || safeQ.folderId || safeQ.pendingExamId || safeQ.pendingKhoId ||
            String(qIdStr).startsWith("qb_")
        );

        const folderLabel = resolveQBankFolderLabel(safeQ, contextTitle) || (isQBankQuestion ? "NganHangCauHoi" : "DeThi");
        const folderSlug = sanitizeDriveSegment(folderLabel, 85);
        const rootBase = isQBankQuestion
            ? "KHO_TAI_LIEU_PDF_WORD_ANH_VIDEO/Kho_anh_ngan_hang_cau_hoi"
            : "KHO_TAI_LIEU_PDF_WORD_ANH_VIDEO/Kho_anh_de_thi";

        const folderPath = `${rootBase}/${folderSlug}`;
        const safeExt = String(ext || "png").replace(/[^a-z0-9]/gi, "").toLowerCase() || "png";
        const filename = `${categoryPrefix}__ID_${stableIdToken}${descSlug ? "__" + descSlug : ""}.${safeExt}`;

        const plainSnippet = String(safeQ.question || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 180);
        const description = `Câu hiện tại: ${qNum} | Mã: ${safeQ.matrixId || qIdStr} | Thư mục/Đề: ${folderLabel} | Nội dung: ${plainSnippet}`;

        return {
            folderPath,
            filename,
            description,
            questionRef: `Câu ${qNum} (${safeQ.matrixId || qIdStr})`
        };
    }

    function compressImageSmartForBackup(file, maxDimension = 1600, quality = 0.86) {
        return new Promise((resolve, reject) => {
            if (!file) return reject(new Error("Không tìm thấy tệp ảnh!"));

            const readRaw = () => {
                const reader = new FileReader();
                reader.onload = () => {
                    const raw = String(reader.result || "");
                    const b64 = raw.includes("base64,") ? raw.split("base64,")[1] : raw;
                    const mime = file.type || "image/png";
                    const ext = mime.includes("png") ? "png" : (mime.includes("webp") ? "webp" : "jpg");
                    resolve({ base64: b64, mimeType: mime, ext });
                };
                reader.onerror = reject;
                reader.readAsDataURL(file);
            };

            if (file.size && file.size <= 750 * 1024) {
                readRaw();
                return;
            }

            const objUrl = (window.URL && window.URL.createObjectURL) ? window.URL.createObjectURL(file) : null;
            const img = new Image();
            img.onload = () => {
                try {
                    let w = img.naturalWidth || img.width || 1200;
                    let h = img.naturalHeight || img.height || 900;
                    if (w > maxDimension || h > maxDimension) {
                        if (w > h) { h = Math.round((h * maxDimension) / w); w = maxDimension; }
                        else { w = Math.round((w * maxDimension) / h); h = maxDimension; }
                    }
                    const canvas = document.createElement("canvas");
                    canvas.width = w;
                    canvas.height = h;
                    const ctx = canvas.getContext("2d");
                    ctx.fillStyle = "#ffffff";
                    ctx.fillRect(0, 0, w, h);
                    ctx.drawImage(img, 0, 0, w, h);
                    const dataUrl = canvas.toDataURL("image/jpeg", quality);
                    const b64 = dataUrl.split(",")[1];
                    if (objUrl) try { window.URL.revokeObjectURL(objUrl); } catch (e) {}
                    resolve({ base64: b64, mimeType: "image/jpeg", ext: "jpg" });
                } catch (err) {
                    if (objUrl) try { window.URL.revokeObjectURL(objUrl); } catch (e) {}
                    readRaw();
                }
            };
            img.onerror = () => {
                if (objUrl) try { window.URL.revokeObjectURL(objUrl); } catch (e) {}
                readRaw();
            };
            if (objUrl) img.src = objUrl;
            else readRaw();
        });
    }

    function base64ToBlobForCloudinary(base64Data, mimeType = "image/png") {
        const cleanB64 = String(base64Data || "").replace(/^data:[^;]+;base64,/i, "");
        const bin = atob(cleanB64);
        const len = bin.length;
        const arr = new Uint8Array(len);
        for (let i = 0; i < len; i++) arr[i] = bin.charCodeAt(i);
        return new Blob([arr], { type: mimeType || "image/png" });
    }

    async function uploadToCloudinaryFast(compOrData, timeoutMs = 12000) {
        const { cloudName, uploadPreset } = getCloudinaryUploadConfig();
        if (!cloudName || !uploadPreset) return "";

        const endpoint = `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/upload`;
        const controller = new AbortController();
        const timer = setTimeout(() => { try { controller.abort(); } catch (e) {} }, timeoutMs);

        try {
            const fd = new FormData();
            fd.append("upload_preset", uploadPreset);

            if (compOrData instanceof Blob) {
                fd.append("file", compOrData);
            } else {
                const isObj = compOrData && typeof compOrData === "object" && compOrData.base64;
                const rawB64 = isObj ? compOrData.base64 : String(compOrData || "");
                const cleanB64 = rawB64.replace(/^data:[^;]+;base64,/i, "");
                const mimeType = (isObj && compOrData.mimeType) ? compOrData.mimeType : "image/png";
                const ext = (isObj && compOrData.ext) ? compOrData.ext : "png";
                if (!cleanB64) {
                    clearTimeout(timer);
                    return "";
                }
                try {
                    const blob = base64ToBlobForCloudinary(cleanB64, mimeType);
                    fd.append("file", blob, `qimg_${Date.now()}.${ext}`);
                } catch (blobErr) {
                    fd.append("file", `data:${mimeType};base64,${cleanB64}`);
                }
            }

            const res = await fetch(endpoint, {
                method: "POST",
                body: fd,
                signal: controller.signal
            });
            clearTimeout(timer);
            const json = await res.json().catch(() => null);
            if (res && res.ok && json && (json.secure_url || json.url)) {
                return json.secure_url || json.url;
            }
            if (json && json.error && json.error.message) {
                console.warn("Cloudinary phản hồi lỗi:", json.error.message);
            }
        } catch (e) {
            clearTimeout(timer);
        }
        return "";
    }

    async function postBackupPayloadToGAS(gasUrl, requestBody, maxRetries = 4, timeoutMs = 45000) {
        let lastErr = null;
        for (let attempt = 1; attempt <= maxRetries; attempt++) {
            const controller = new AbortController();
            const timer = setTimeout(() => { try { controller.abort(); } catch (e) {} }, timeoutMs);
            try {
                const res = await fetch(gasUrl, {
                    method: "POST",
                    headers: { "Content-Type": "text/plain;charset=utf-8" },
                    body: JSON.stringify(requestBody),
                    signal: controller.signal
                });
                clearTimeout(timer);
                const json = await res.json().catch(() => null);
                if (json && json.status === "success" && (json.directUrl || json.fileUrl || json.fileId)) {
                    const directUrl = normalizeDriveDirect(json.directUrl || json.fileUrl || `https://lh3.googleusercontent.com/d/${json.fileId}`);
                    return {
                        fileId: json.fileId || "",
                        fileUrl: json.fileUrl || "",
                        directUrl: directUrl,
                        folderUrl: json.folderUrl || "",
                        folderPath: json.folderPath || requestBody.path || "",
                        filename: json.filename || requestBody.filename || ""
                    };
                }
                if (json && json.status === "busy") {
                    throw new Error("GAS đang xử lý lượt khác (busy)");
                }
                if (json && json.status === "ignored") {
                    const errIgn = new Error(json.message || "Máy chủ GAS chưa hỗ trợ tác vụ này (cần cập nhật Code.gs).");
                    errIgn.isUnsupportedAction = true;
                    throw errIgn;
                }
                throw new Error((json && json.message) || "Google Drive GAS không phản hồi thành công.");
            } catch (err) {
                clearTimeout(timer);
                lastErr = err;
                if (err && err.isUnsupportedAction) throw err;
                if (attempt < maxRetries) {
                    const backoffMs = 1200 + attempt * 900 + Math.floor(Math.random() * 800);
                    await new Promise(r => setTimeout(r, backoffMs));
                }
            }
        }
        throw lastErr || new Error("Không thể tải ảnh lên Google Drive.");
    }

    async function uploadImageToDriveBackupGAS(comp, driveMeta, maxRetries = 4, timeoutMs = 45000) {
        const gasUrl = getBackupGasUrl();
        if (!gasUrl) throw new Error("Chưa cấu hình GOOGLE_DRIVE_UPLOAD_GAS_URL trong app-config.js!");

        return postBackupPayloadToGAS(gasUrl, {
            action: "uploadQuestionImageBackup",
            path: driveMeta.folderPath,
            folderName: driveMeta.folderPath,
            filename: driveMeta.filename,
            mimeType: comp.mimeType || "image/png",
            base64: comp.base64,
            description: driveMeta.description || ""
        }, maxRetries, timeoutMs);
    }

    async function backupImageUrlViaGAS(imageUrl, driveMeta, maxRetries = 3, timeoutMs = 45000) {
        const gasUrl = getBackupGasUrl();
        if (!gasUrl) throw new Error("Chưa cấu hình GOOGLE_DRIVE_UPLOAD_GAS_URL trong app-config.js!");

        return postBackupPayloadToGAS(gasUrl, {
            action: "backupImageUrlToDrive",
            imageUrl: imageUrl,
            path: driveMeta.folderPath,
            folderName: driveMeta.folderPath,
            filename: driveMeta.filename,
            description: driveMeta.description || ""
        }, maxRetries, timeoutMs);
    }

    function applyBackupMetadataToQuestion(q, imgKey, primaryUrl, driveRes, driveMeta) {
        if (!q) return;
        if (primaryUrl && !isDataUrl(primaryUrl)) {
            q.imageUrl = primaryUrl;
            if (isCloudinaryUrl(primaryUrl)) q.imageCloudinaryUrl = primaryUrl;
            else if (isImgbbUrl(primaryUrl)) q.imageImgbbUrl = primaryUrl;
        }
        if (imgKey) q.imageKey = imgKey;
        if (driveRes) {
            q.imageBackupUrl = driveRes.directUrl || q.imageBackupUrl || "";
            q.imageDriveFileId = driveRes.fileId || q.imageDriveFileId || "";
            q.imageDriveUrl = driveRes.fileUrl || q.imageDriveUrl || "";
            q.imageDriveFolderUrl = driveRes.folderUrl || q.imageDriveFolderUrl || "";
            q.imageDrivePath = driveRes.folderPath || (driveMeta && driveMeta.folderPath) || q.imageDrivePath || "";
            q.imageDriveFilename = driveRes.filename || (driveMeta && driveMeta.filename) || q.imageDriveFilename || "";
            q.imageBackedUpAt = Date.now();
        }
    }

    function resetOldImageFieldsBeforeReplace(q, imgKey) {
        if (!q || typeof q !== "object") return;
        const oldKey = q.imageKey ? String(q.imageKey) : "";
        if (typeof qbankState !== "undefined" && qbankState && qbankState.imagesBackupMap) {
            if (imgKey) delete qbankState.imagesBackupMap[imgKey];
            if (oldKey) delete qbankState.imagesBackupMap[oldKey];
            if (q.id) delete qbankState.imagesBackupMap[`img_q_${q.id}`];
        }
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
        q._driveJustSaved = false;
        q._driveSaveFailed = false;
    }

    async function uploadDualQuestionImage(file, q, options = {}) {
        if (!file) throw new Error("Không tìm thấy file ảnh!");
        const onStatus = typeof options.onStatus === "function" ? options.onStatus : () => {};
        const onBackupComplete = typeof options.onBackupComplete === "function" ? options.onBackupComplete : null;
        const onBackupFailed = typeof options.onBackupFailed === "function" ? options.onBackupFailed : null;
        const contextTitle = options.contextTitle || "";
        const imgKey = options.imgKey || (q && q.imageKey) || `img_q_${(q && q.id) || Date.now()}`;
        const qLabel = (q && (q.matrixId || `Câu ${q.origIndex || q.id}`)) || "Câu hỏi";

        onStatus("⏳ Đang nén và chuẩn bị ảnh...");
        showDriveUpdateProgress(`Đang nén & chuẩn bị ảnh cho ${qLabel}...`, 15, "running", 0);

        const comp = await compressImageSmartForBackup(file, 1600, 0.86);
        const driveMeta = buildQuestionImageDriveMeta(q, contextTitle, comp.ext);

        if (q) {
            resetOldImageFieldsBeforeReplace(q, imgKey);
        }

        onStatus("⏳ Đang tải nhanh lên Cloudinary...");
        showDriveUpdateProgress(`Đang tải ảnh ${qLabel} lên Cloudinary...`, 40, "running", 0);
        const cloudinaryUrl = await uploadToCloudinaryFast(comp, 12000);

        if (cloudinaryUrl && !isDataUrl(cloudinaryUrl)) {
            if (q) {
                q.imageUrl = cloudinaryUrl;
                q.imageCloudinaryUrl = cloudinaryUrl;
                q.imageSources = {
                    imgbb: "",
                    cloudinary: cloudinaryUrl,
                    drive: "",
                    driveFileId: "",
                    other: ""
                };
                q.preferredImageSource = "auto";
            }
            applyBackupMetadataToQuestion(q, imgKey, cloudinaryUrl, null, driveMeta);

            const gasUrl = getBackupGasUrl();
            if (gasUrl) {
                if (q) q._driveBackingUp = true;
                showDriveUpdateProgress(`Đang sao lưu ảnh ${qLabel} lên Google Drive (GAS)...`, 68, "running", 0);
                uploadImageToDriveBackupGAS(comp, driveMeta, 4, 45000).then(driveRes => {
                    if (q) {
                        q._driveBackingUp = false;
                        q._driveJustSaved = true;
                        q._driveSaveFailed = false;
                    }
                    applyBackupMetadataToQuestion(q, imgKey, cloudinaryUrl, driveRes, driveMeta);
                    if (q) delete q._isReplacingImage;
                    if (q && window.QImgHelper && typeof window.QImgHelper.syncQuestionSourcesFields === "function") {
                        window.QImgHelper.syncQuestionSourcesFields(q, typeof qbankState !== "undefined" ? qbankState.imagesMap : null);
                    }
                    if (onBackupComplete) onBackupComplete(q, driveRes, driveMeta);
                    if (q) {
                        refreshOpenDrivePathPopoverIfMatches(q.id);
                        if (window.QImgHelper && typeof window.QImgHelper.refreshOpenSourcePickerIfMatches === "function") {
                            window.QImgHelper.refreshOpenSourcePickerIfMatches(q.id);
                        }
                    }
                    showDriveUpdateProgress(`✅ Đã lưu ảnh ${qLabel} vào Drive: ${driveRes.filename}`, 100, "done", 1200);
                }).catch(err => {
                    if (q) {
                        q._driveBackingUp = false;
                        q._driveSaveFailed = true;
                        delete q._isReplacingImage;
                    }
                    showDriveUpdateProgress(`⚠️ Tạm lỗi lưu Drive cho ${qLabel}`, 100, "warn", 2200);
                    if (onBackupFailed) onBackupFailed(q, err, driveMeta);
                });
            } else {
                if (q) delete q._isReplacingImage;
                showDriveUpdateProgress(`✅ Đã tải ảnh ${qLabel} thành công!`, 100, "done", 900);
            }

            return {
                primaryUrl: cloudinaryUrl,
                backupUrl: "",
                driveRes: null,
                driveMeta,
                source: "Cloudinary"
            };
        }

        onStatus("⚡ Cloudinary bận, đang lưu thẳng lên Google Drive 5TB...");
        showDriveUpdateProgress(`Đang lưu trực tiếp ảnh ${qLabel} lên Google Drive (GAS)...`, 60, "running", 0);
        if (q) q._driveBackingUp = true;
        try {
            const driveRes = await uploadImageToDriveBackupGAS(comp, driveMeta, 4, 45000);
            if (q) {
                q._driveBackingUp = false;
                q._driveJustSaved = true;
                q._driveSaveFailed = false;
                q.imageSources = {
                    imgbb: "",
                    cloudinary: "",
                    drive: driveRes.directUrl,
                    driveFileId: driveRes.fileId || "",
                    other: ""
                };
                q.preferredImageSource = "auto";
            }
            applyBackupMetadataToQuestion(q, imgKey, driveRes.directUrl, driveRes, driveMeta);
            if (q) delete q._isReplacingImage;
            if (q && window.QImgHelper && typeof window.QImgHelper.syncQuestionSourcesFields === "function") {
                window.QImgHelper.syncQuestionSourcesFields(q, typeof qbankState !== "undefined" ? qbankState.imagesMap : null);
            }
            showDriveUpdateProgress(`✅ Đã lưu ảnh ${qLabel} lên Google Drive!`, 100, "done", 1200);
            if (onBackupComplete) onBackupComplete(q, driveRes, driveMeta);
            if (q) {
                refreshOpenDrivePathPopoverIfMatches(q.id);
                if (window.QImgHelper && typeof window.QImgHelper.refreshOpenSourcePickerIfMatches === "function") {
                    window.QImgHelper.refreshOpenSourcePickerIfMatches(q.id);
                }
            }

            return {
                primaryUrl: driveRes.directUrl,
                backupUrl: driveRes.directUrl,
                driveRes,
                driveMeta,
                source: "Google Drive"
            };
        } catch (err) {
            if (q) {
                q._driveBackingUp = false;
                q._driveSaveFailed = true;
                delete q._isReplacingImage;
            }
            showDriveUpdateProgress(`❌ Lỗi tải ảnh ${qLabel}: ${err.message}`, 100, "warn", 2400);
            throw err;
        }
    }

    async function readUrlAsBase64ClientSide(currentUrl) {
        try {
            const controller = new AbortController();
            const timer = setTimeout(() => { try { controller.abort(); } catch (e) {} }, 12000);
            const res = await fetch(currentUrl, { mode: "cors", signal: controller.signal });
            clearTimeout(timer);
            if (res && res.ok) {
                const blob = await res.blob();
                if (blob && blob.size > 100 && (!blob.type || !blob.type.includes("text/html"))) {
                    const base64 = await new Promise((resolve, reject) => {
                        const reader = new FileReader();
                        reader.onload = () => {
                            const raw = String(reader.result || "");
                            resolve(raw.includes("base64,") ? raw.split("base64,")[1] : raw);
                        };
                        reader.onerror = reject;
                        reader.readAsDataURL(blob);
                    });
                    const mime = blob.type && blob.type.startsWith("image/") ? blob.type : "image/png";
                    const ext = mime.includes("png") ? "png" : (mime.includes("webp") ? "webp" : "jpg");
                    return { base64, mimeType: mime, ext };
                }
            }
        } catch (e) {}

        return new Promise((resolve, reject) => {
            const img = new Image();
            img.crossOrigin = "anonymous";
            const timer = setTimeout(() => reject(new Error("Quá thời gian đọc ảnh CORS")), 12000);
            img.onload = () => {
                clearTimeout(timer);
                try {
                    const w = img.naturalWidth || img.width || 800;
                    const h = img.naturalHeight || img.height || 600;
                    const canvas = document.createElement("canvas");
                    canvas.width = w;
                    canvas.height = h;
                    const ctx = canvas.getContext("2d");
                    ctx.fillStyle = "#ffffff";
                    ctx.fillRect(0, 0, w, h);
                    ctx.drawImage(img, 0, 0, w, h);
                    const dataUrl = canvas.toDataURL("image/jpeg", 0.9);
                    resolve({ base64: dataUrl.split(",")[1], mimeType: "image/jpeg", ext: "jpg" });
                } catch (err) {
                    reject(err);
                }
            };
            img.onerror = () => {
                clearTimeout(timer);
                reject(new Error("Trình duyệt bị chặn CORS khi đọc ảnh nguồn."));
            };
            img.src = currentUrl;
        });
    }

    async function backupExistingImageToDrive(q, contextTitle = "") {
        if (!q) throw new Error("Không tìm thấy dữ liệu câu hỏi!");
        const currentUrl = (typeof resolveQbankImageUrl === "function" && typeof qbankState !== "undefined")
            ? resolveQbankImageUrl(q, qbankState.imagesMap)
            : (q.imageUrl || "");

        if (!currentUrl || isDataUrl(currentUrl)) {
            throw new Error("Câu này chưa có link ảnh hợp lệ để sao lưu!");
        }

        const qLabel = q.matrixId || `Câu ${q.origIndex || q.id}`;
        showDriveUpdateProgress(`Đang sao lưu ảnh ${qLabel} lên Google Drive (GAS)...`, 45, "running", 0);

        const driveMeta = buildQuestionImageDriveMeta(q, contextTitle, "png");
        let driveRes = null;

        try {
            const comp = await readUrlAsBase64ClientSide(currentUrl);
            const metaWithExt = buildQuestionImageDriveMeta(q, contextTitle, comp.ext);
            driveRes = await uploadImageToDriveBackupGAS(comp, metaWithExt, 3, 45000);
            applyBackupMetadataToQuestion(q, q.imageKey || `img_q_${q.id}`, currentUrl, driveRes, metaWithExt);
            showDriveUpdateProgress(`✅ Đã lưu ảnh ${qLabel} vào Drive!`, 100, "done", 1100);
            return driveRes;
        } catch (clientErr) {
            try {
                driveRes = await backupImageUrlViaGAS(currentUrl, driveMeta, 3, 45000);
                applyBackupMetadataToQuestion(q, q.imageKey || `img_q_${q.id}`, currentUrl, driveRes, driveMeta);
                showDriveUpdateProgress(`✅ Đã lưu ảnh ${qLabel} vào Drive!`, 100, "done", 1100);
                return driveRes;
            } catch (gasErr) {
                showDriveUpdateProgress(`⚠️ Lỗi sao lưu ảnh ${qLabel} lên Drive`, 100, "warn", 2200);
                if (gasErr && gasErr.isUnsupportedAction) {
                    throw new Error("Ảnh bị chặn CORS từ trình duyệt và Code.gs trên Google Apps Script chưa cập nhật hàm 'backupImageUrlToDrive'. Vui lòng deploy lại bản Code.gs mới!");
                }
                throw gasErr;
            }
        }
    }

    async function fetchDriveImageViaGAS(q) {
        const gasUrl = getBackupGasUrl();
        if (!gasUrl) throw new Error("Chưa cấu hình GOOGLE_DRIVE_UPLOAD_GAS_URL!");

        const fileId = (q && q.imageDriveFileId) ||
            (typeof extractGoogleDriveFileId === "function" ? extractGoogleDriveFileId((q && (q.imageBackupUrl || q.imageDriveUrl || q.imageUrl)) || "") : "");
        const folderPath = (q && q.imageDrivePath) || "";
        const filename = (q && q.imageDriveFilename) || "";

        if (!fileId && !(folderPath && filename)) {
            return null;
        }

        const controller = new AbortController();
        const timer = setTimeout(() => { try { controller.abort(); } catch (e) {} }, 25000);
        try {
            const res = await fetch(gasUrl, {
                method: "POST",
                headers: { "Content-Type": "text/plain;charset=utf-8" },
                body: JSON.stringify({
                    action: "fetchDriveImageBase64",
                    fileId: fileId,
                    path: folderPath,
                    filename: filename
                }),
                signal: controller.signal
            });
            clearTimeout(timer);
            const json = await res.json().catch(() => null);
            if (json && json.status === "success") {
                return json;
            }
            return null;
        } catch (e) {
            clearTimeout(timer);
            return null;
        }
    }

    function buildSmartImageFallbackList(q, currentSrc = "") {
        const urls = [];
        const addUrl = (u) => {
            if (!u || isDataUrl(u)) return;
            const clean = String(u).trim();
            if (clean && clean !== currentSrc && !urls.includes(clean)) urls.push(clean);
        };

        if (q) {
            addUrl(q.imageBackupUrl);
            if (q.imageDriveFileId) {
                addUrl(`https://lh3.googleusercontent.com/d/${q.imageDriveFileId}`);
                addUrl(`https://drive.google.com/thumbnail?id=${q.imageDriveFileId}&sz=w1400`);
                addUrl(`https://lh3.googleusercontent.com/u/0/d/${q.imageDriveFileId}`);
                addUrl(`https://drive.google.com/uc?export=view&id=${q.imageDriveFileId}`);
            }
            if (typeof getGoogleDriveFallbackUrls === "function") {
                getGoogleDriveFallbackUrls(q.imageBackupUrl || q.imageDriveUrl || q.imageUrl || "").forEach(addUrl);
            }
            addUrl(q.imageUrl);
        } else if (typeof getGoogleDriveFallbackUrls === "function") {
            getGoogleDriveFallbackUrls(currentSrc).forEach(addUrl);
        }
        return urls;
    }

    async function handleSmartQuestionImgError(imgEl, qObj, opts = {}) {
        if (!imgEl) return;
        const currentSrc = imgEl.src || "";
        if (isDataUrl(currentSrc)) return;

        const candidates = buildSmartImageFallbackList(qObj, currentSrc);
        const triedIdx = parseInt(imgEl.dataset.smartTryIdx || "0", 10);

        if (triedIdx < candidates.length) {
            imgEl.dataset.smartTryIdx = String(triedIdx + 1);
            imgEl.src = candidates[triedIdx];
            return;
        }

        const hasDriveRef = Boolean(qObj && (qObj.imageDriveFileId || (qObj.imageDrivePath && qObj.imageDriveFilename) ||
            (typeof extractGoogleDriveFileId === "function" && extractGoogleDriveFileId(qObj.imageBackupUrl || qObj.imageUrl || ""))));

        if (hasDriveRef && imgEl.dataset.gasTried !== "1") {
            imgEl.dataset.gasTried = "1";
            try {
                const gasData = await fetchDriveImageViaGAS(qObj);
                if (gasData && gasData.dataUrl) {
                    imgEl.src = gasData.dataUrl;
                    imgEl.style.display = "inline-block";
                    return;
                }
            } catch (e) {}
        }

        imgEl.style.display = "none";
        const parent = imgEl.parentElement;
        if (parent && !parent.querySelector(".img-recovery-box")) {
            const box = document.createElement("div");
            box.className = "img-recovery-box";
            box.style.cssText = "padding:8px 10px; background:#fff1f2; border:1.5px dashed #fda4af; border-radius:8px; color:#be123c; font-size:11.5px; font-weight:700; text-align:center; margin:4px 0; display:flex; align-items:center; justify-content:center; gap:8px; flex-wrap:wrap;";
            const qIdArg = String((qObj && qObj.id) || opts.qId || "").replace(/'/g, "\\'");
            const reloadFn = opts.reloadFnName || "reloadQBankImg";
            const driveLink = (qObj && (qObj.imageDriveUrl || qObj.imageDriveFolderUrl)) || "";
            box.innerHTML = `
                <span>⚠️ Ảnh chưa tải được từ link hiện tại.</span>
                <button type="button" onclick="${reloadFn}('${qIdArg}')" style="background:#0284c7; color:#fff; border:none; border-radius:6px; padding:4px 9px; font-size:11px; font-weight:800; cursor:pointer;">🔄 Làm mới ảnh</button>
                ${driveLink ? `<a href="${String(driveLink).replace(/"/g, "&quot;")}" target="_blank" style="background:#16a34a; color:#fff; text-decoration:none; border-radius:6px; padding:4px 9px; font-size:11px; font-weight:800;">🖼️ Chi tiết ảnh</a>` : ""}
            `;
            parent.appendChild(box);
        }
    }

    async function reloadQuestionImageAction(qObj, opts = {}) {
        if (!qObj) return { ok: false, message: "Không tìm thấy câu hỏi!" };
        const onStatus = typeof opts.onStatus === "function" ? opts.onStatus : () => {};
        const onSuccess = typeof opts.onSuccess === "function" ? opts.onSuccess : () => {};
        const qLabel = qObj.matrixId || `Câu ${qObj.origIndex || qObj.id}`;

        onStatus("⏳ Đang kết nối Google Drive lấy lại ảnh...", "#0284c7");
        showDriveUpdateProgress(`Đang làm mới ảnh ${qLabel}...`, 45, "running", 0);

        const gasRes = await fetchDriveImageViaGAS(qObj);
        if (gasRes && (gasRes.dataUrl || gasRes.directUrl)) {
            const freshDirect = normalizeDriveDirect(gasRes.directUrl || gasRes.fileUrl || "");
            if (freshDirect) {
                if (isCloudinaryUrl(qObj.imageUrl) && !qObj.imageCloudinaryUrl) qObj.imageCloudinaryUrl = qObj.imageUrl;
                else if (isImgbbUrl(qObj.imageUrl) && !qObj.imageImgbbUrl) qObj.imageImgbbUrl = qObj.imageUrl;
                qObj.imageBackupUrl = freshDirect;
                if (!qObj.imageUrl || opts.replacePrimaryWithDrive) {
                    qObj.imageUrl = freshDirect;
                }
            }
            if (gasRes.fileId) qObj.imageDriveFileId = gasRes.fileId;
            if (gasRes.fileUrl) qObj.imageDriveUrl = gasRes.fileUrl;
            if (gasRes.folderUrl) qObj.imageDriveFolderUrl = gasRes.folderUrl;

            onSuccess({
                displaySrc: gasRes.dataUrl || freshDirect,
                directUrl: freshDirect,
                fromDrive: true,
                gasRes
            });
            onStatus("✅ Đã tải lại từ Google Drive!", "#16a34a");
            showDriveUpdateProgress(`✅ Đã làm mới ảnh ${qLabel} từ Google Drive!`, 100, "done", 950);
            return { ok: true, fromDrive: true, displaySrc: gasRes.dataUrl || freshDirect, directUrl: freshDirect };
        }

        const curUrl = qObj.imageUrl || qObj.imageBackupUrl || "";
        if (!curUrl) {
            onStatus("⚠️ Câu này chưa có link ảnh!", "#d97706");
            showDriveUpdateProgress(`⚠️ ${qLabel} chưa có link ảnh`, 100, "warn", 1500);
            return { ok: false, message: "Câu hỏi chưa có ảnh hoặc bản sao lưu Drive!" };
        }

        const sep = curUrl.includes("?") ? "&" : "?";
        const bustUrl = `${curUrl}${sep}_r=${Date.now()}`;
        const loadedOk = await new Promise(resolve => {
            const testImg = new Image();
            testImg.onload = () => resolve(true);
            testImg.onerror = () => resolve(false);
            testImg.src = bustUrl;
        });

        if (loadedOk) {
            onSuccess({ displaySrc: bustUrl, directUrl: curUrl, fromDrive: false });
            onStatus("✅ Đã làm mới ảnh!", "#16a34a");
            showDriveUpdateProgress(`✅ Đã làm mới ảnh ${qLabel}!`, 100, "done", 950);
            return { ok: true, fromDrive: false, displaySrc: bustUrl, directUrl: curUrl };
        }

        onStatus("❌ Link ảnh cũ đã hỏng & chưa có bản Drive!", "#dc2626");
        showDriveUpdateProgress(`❌ Link ảnh cũ của ${qLabel} đã hỏng`, 100, "warn", 2000);
        return {
            ok: false,
            message: "Link ảnh ngoài cũ đã bị xóa trên máy chủ nguồn và câu này trước đó chưa được sao lưu sang Google Drive.\n\n👉 Vui lòng bấm Ctrl+V dán lại ảnh vào câu này — từ giờ ảnh sẽ tự động tải lên Cloudinary & sao lưu vĩnh viễn vào Google Drive 5TB!"
        };
    }

    // =========================================================================
    // 4. TỰ ĐỘNG DI CHUYỂN FILE TRÊN DRIVE KHI ĐỔI TÊN THƯ MỤC / CHUYỂN CÂU
    // =========================================================================
    let _driveFolderMoveTimer = null;
    let _isMovingDriveFolders = false;
    const _pendingDriveFolderMoves = new Map();

    function detectAndQueueDriveFolderMoves() {
        if (typeof qbankState === "undefined" || !Array.isArray(qbankState.rawQuestions)) return 0;
        let queuedCount = 0;

        qbankState.rawQuestions.forEach(q => {
            if (!q || !q.imageDriveFileId || !q.imageDrivePath) return;

            const currentExtMatch = String(q.imageDriveFilename || "").match(/\.([a-z0-9]{3,4})$/i);
            const ext = currentExtMatch ? currentExtMatch[1].toLowerCase() : "png";
            const folderCtx = (typeof resolveQuestionTargetFolderNameForDrive === "function")
                ? resolveQuestionTargetFolderNameForDrive(q)
                : (q.folderName || q.sourceExam || "NganHangCauHoi");

            const freshMeta = buildQuestionImageDriveMeta(q, folderCtx, ext);

            if (q.imageDrivePath !== freshMeta.folderPath) {
                q.imageDrivePath = freshMeta.folderPath;
                q.imageDriveFilename = freshMeta.filename;

                _pendingDriveFolderMoves.set(String(q.id), {
                    qId: String(q.id),
                    fileId: String(q.imageDriveFileId).trim(),
                    newPath: freshMeta.folderPath,
                    newFilename: freshMeta.filename,
                    folderLabel: folderCtx
                });
                queuedCount++;
            }
        });

        if (queuedCount > 0 && typeof rebuildQbankImagesBackupMap === "function") {
            rebuildQbankImagesBackupMap();
        }

        if (_pendingDriveFolderMoves.size > 0) {
            showDriveUpdateProgress(`Chuẩn bị cập nhật thư mục cho ${_pendingDriveFolderMoves.size} ảnh trên GAS...`, 22, "running", 0);
            if (_driveFolderMoveTimer) clearTimeout(_driveFolderMoveTimer);
            _driveFolderMoveTimer = setTimeout(flushPendingDriveFolderMoves, 1400);
        }

        return queuedCount;
    }

    async function flushPendingDriveFolderMoves() {
        if (_isMovingDriveFolders || _pendingDriveFolderMoves.size === 0) return;
        const gasUrl = getBackupGasUrl();
        if (!gasUrl) return;

        _isMovingDriveFolders = true;
        const allItems = Array.from(_pendingDriveFolderMoves.values());
        _pendingDriveFolderMoves.clear();

        try {
            const total = allItems.length;
            let done = 0;

            for (let i = 0; i < total; i += 15) {
                const batch = allItems.slice(i, i + 15);
                const sampleFolder = batch[0] ? batch[0].folderLabel : "Thư mục mới";
                const pct = Math.min(92, Math.round(((i + batch.length) / total) * 85) + 10);
                showDriveUpdateProgress(`Đang chuyển ${ i + 1 }–${ i + batch.length }/${total} ảnh sang "${sampleFolder}" trên GAS...`, pct, "running", 0);

                const res = await fetch(gasUrl, {
                    method: "POST",
                    headers: { "Content-Type": "text/plain;charset=utf-8" },
                    body: JSON.stringify({
                        action: "syncDriveImagesFolderMove",
                        items: batch
                    })
                });
                const json = await res.json().catch(() => null);
                if (json && json.status === "success" && Array.isArray(json.moved)) {
                    json.moved.forEach(mv => {
                        const q = (qbankState.rawQuestions || []).find(x => x && String(x.id) === String(mv.qId));
                        if (q) {
                            if (mv.folderUrl) q.imageDriveFolderUrl = mv.folderUrl;
                            if (mv.fileUrl) q.imageDriveUrl = mv.fileUrl;
                            if (mv.folderPath) q.imageDrivePath = mv.folderPath;
                            if (mv.filename) q.imageDriveFilename = mv.filename;
                            if (typeof updateCardDriveBadgeInDOM === "function") {
                                updateCardDriveBadgeInDOM(q.id, q);
                            }
                        }
                    });
                }
                done += batch.length;
            }

            if (typeof rebuildQbankImagesBackupMap === "function") rebuildQbankImagesBackupMap();
            if (typeof writeQbankDraftLocalStorages === "function") {
                writeQbankDraftLocalStorages(qbankState.draftUpdatedAt || Date.now());
            }
            showDriveUpdateProgress(`✅ Đã cập nhật thư mục cho ${done} ảnh trên Google Drive!`, 100, "done", 1200);
        } catch (err) {
            showDriveUpdateProgress(`⚠️ Lỗi cập nhật thư mục trên GAS: ${err.message}`, 100, "warn", 2200);
            console.warn("Lỗi di chuyển thư mục ảnh trên Drive:", err);
        } finally {
            _isMovingDriveFolders = false;
            if (_pendingDriveFolderMoves.size > 0) {
                _driveFolderMoveTimer = setTimeout(flushPendingDriveFolderMoves, 1400);
            }
        }
    }

    // =========================================================================
    // 5. GHI ĐÈ (OVERRIDE):
    //    - NHÃN PHÍA TRÊN (isHeader = true): HIỆN ID MÃ HÓA CỦA CÂU HỎI (BỎ NÚT ĐÃ LƯU NGẦM)
    //    - NÚT PHÍA DƯỚI (isHeader = false): "🖼️ Chi tiết ảnh" (HOVER / CLICK HIỆN BẢNG ĐẦY ĐỦ)
    // =========================================================================
    function buildViewPathBadgeHtml(q, imgUrl, safeQId, badgePrefix = "qbank", isHeader = false) {
        if (!q) return "";
        const attrQId = escHtmlLocal(q.id);
        const domId = isHeader
            ? (badgePrefix === "qbedit" ? `qb-edit-hdr-drive-badge-${attrQId}` : `hdr-drive-badge-${badgePrefix}-${attrQId}`)
            : (badgePrefix === "qbedit" ? `qb-edit-drive-badge-${attrQId}` : `drive-badge-${badgePrefix}-${attrQId}`);

        const isBackedUp = isQuestionImageBackedUpOnDrive(q);

        // 1. NHÃN PHÍA TRÊN (CẠNH TÊN BÀI): BỎ "Đã lưu ngầm lên Drive", HIỆN ID MÃ HÓA CỦA CÂU HỎI
        if (isHeader) {
            if (q._driveBackingUp) {
                return `<span id="${domId}" class="qb-hdr-drive-badge is-saving">⏳ Đang lưu lên Drive...</span>`;
            }
            if (q._driveSaveFailed) {
                const backupFn = badgePrefix === "qbedit" ? "qbEditBackupSingleImageToDrive" : "backupSingleQbankImageToDrive";
                return `<button type="button" id="${domId}" class="qb-hdr-drive-badge is-failed" onclick="event.stopPropagation(); ${backupFn}('${safeQId}')">⚠️ Lỗi lưu Drive (Thử lại)</button>`;
            }
            const encodedId = String(q.id || "");
            const lockPart = q.imageLockId ? ` • Khóa ảnh: ${q.imageLockId}` : "";
            const matrixPart = q.matrixId ? ` • Ma trận: ${q.matrixId}` : "";
            const tip = `ID mã hóa của câu hỏi: ${encodedId}${lockPart}${matrixPart}\n(Bấm để sao chép ID)`;
            return `<span id="${domId}" class="qb-hdr-encoded-id-badge" onclick="event.stopPropagation(); copyEncodedQuestionId('${safeQId}')" title="${escHtmlLocal(tip)}">🆔 ${escHtmlLocal(encodedId)}</span>`;
        }

        // 2. NÚT PHÍA DƯỚI (THANH CÔNG CỤ ẢNH): "🖼️ Chi tiết ảnh"
        if (!imgUrl && !isBackedUp && !q._driveBackingUp && !q._driveSaveFailed) {
            return "";
        }

        if (q._driveBackingUp) {
            return `<span id="${domId}" class="btn-qbank-img btn-drive-saving-status">⏳ Đang lưu Drive...</span>`;
        }

        if (isBackedUp) {
            return `<span id="${domId}" class="btn-qbank-img btn-drive-saved-status js-drive-path-trigger"
                onmouseenter="showQuestionDrivePathPopover(this, '${safeQId}', false, event)"
                onmouseleave="scheduleHideDrivePathPopover(260)"
                onclick="showQuestionDrivePathPopover(this, '${safeQId}', true, event)">🖼️ Chi tiết ảnh</span>`;
        }

        if (q._driveSaveFailed) {
            const backupFn = badgePrefix === "qbedit" ? "qbEditBackupSingleImageToDrive" : "backupSingleQbankImageToDrive";
            return `<button type="button" id="${domId}" class="btn-qbank-img" style="background:#fee2e2; color:#b91c1c; border:1px solid #f87171;" onclick="${backupFn}('${safeQId}')">⚠️ Thử lưu lại</button>`;
        }

        if (imgUrl) {
            const backupFn = badgePrefix === "qbedit" ? "qbEditBackupSingleImageToDrive" : "backupSingleQbankImageToDrive";
            return `<button type="button" id="${domId}" class="btn-qbank-img" style="background:#fef3c7; color:#b45309; border:1px solid #fcd34d;" onclick="${backupFn}('${safeQId}')">☁️ Lưu Drive</button>`;
        }

        return "";
    }

    function installOverridesAndHooks() {
        ensureDriveMiniProgressBarInDOM();

        window.buildHeaderDriveStatusBadgeHtml = function(q, imgUrl, safeQId, badgePrefix = "qbank") {
            return buildViewPathBadgeHtml(q, imgUrl, safeQId, badgePrefix, true);
        };
        window.buildDriveBackupBadgeHtml = function(q, imgUrl, safeQId, badgePrefix = "qbank") {
            return buildViewPathBadgeHtml(q, imgUrl, safeQId, badgePrefix, false);
        };
        window.buildQbEditHeaderDriveBadgeHtml = function(q, imgUrl, safeQId) {
            return buildViewPathBadgeHtml(q, imgUrl, safeQId, "qbedit", true);
        };
        window.buildQbEditDriveBadgeHtml = function(q, imgUrl, safeQId) {
            return buildViewPathBadgeHtml(q, imgUrl, safeQId, "qbedit", false);
        };

        window.updateQbankDriveSyncBanner = function(message, mode = "running", autoHideMs = 0) {
            const plain = String(message || "").replace(/<[^>]+>/g, "");
            let pct = null;
            const m = plain.match(/(\d+)\s*\/\s*(\d+)/);
            if (m) {
                const cur = parseInt(m[1], 10) || 0;
                const tot = Math.max(1, parseInt(m[2], 10) || 1);
                pct = Math.round((cur / tot) * 100);
            }
            const state = mode === "done" ? "done" : (mode === "warn" ? "warn" : "running");
            showDriveUpdateProgress(plain, pct, state, autoHideMs || (state === "done" ? 1300 : 0));
        };
        window.hideQbankDriveSyncBanner = function() {
            const wrap = document.getElementById("qbank-drive-mini-bar-wrap");
            if (wrap) wrap.classList.remove("show");
        };

        if (typeof window.recomputeAllMatrixIds === "function" && !window.recomputeAllMatrixIds._hasDriveFolderMoveHook) {
            const origRecompute = window.recomputeAllMatrixIds;
            const wrapped = function(...args) {
                const result = origRecompute.apply(this, args);
                try { detectAndQueueDriveFolderMoves(); } catch (e) {}
                return result;
            };
            wrapped._hasDriveFolderMoveHook = true;
            window.recomputeAllMatrixIds = wrapped;
        }

        const actionHooks = [
            { fn: "promptRenameFolder",        msg: "Đang đổi tên thư mục & cập nhật đường dẫn..." },
            { fn: "promptAddRootFolder",       msg: "Đang tạo thư mục gốc mới..." },
            { fn: "promptAddChildFolder",      msg: "Đang thêm thư mục con mới..." },
            { fn: "promptDeleteFolder",        msg: "Đang xóa thư mục & cập nhật lại câu hỏi..." },
            { fn: "qbEditAddNewQuestion",      msg: "Đang thêm câu hỏi mới vào đề..." },
            { fn: "qbEditInsertQuestionAfter", msg: "Đang chèn câu hỏi mới liền kề..." },
            { fn: "handleDropZoneDrop",        msg: "Đang xếp câu hỏi vào ma trận thư mục..." },
            { fn: "applyMatrixToQuestion",     msg: "Đang chuyển thư mục cho câu hỏi..." }
        ];

        actionHooks.forEach(({ fn, msg }) => {
            if (typeof window[fn] === "function" && !window[fn]._hasMiniBarHook) {
                const origFn = window[fn];
                const wrappedFn = function(...args) {
                    const res = origFn.apply(this, args);
                    if (_pendingDriveFolderMoves.size === 0 && !_isMovingDriveFolders) {
                        flashQuickDriveActionBar(msg, "Đã cập nhật xong!");
                    }
                    return res;
                };
                wrappedFn._hasMiniBarHook = true;
                window[fn] = wrappedFn;
            }
        });
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", () => setTimeout(installOverridesAndHooks, 60));
    } else {
        setTimeout(installOverridesAndHooks, 60);
    }

    // Xuất các hàm ra window
    window.isCloudinaryUrl = isCloudinaryUrl;
    window.isImgbbUrl = isImgbbUrl;
    window.isDriveHostUrl = isDriveHostUrl;
    window.getQuestionImageSourceInfo = getQuestionImageSourceInfo;
    window.buildQbankImageSourceBadgeHtml = buildQbankImageSourceBadgeHtml;
    window.updateQuestionImageSourceBadgeInDOM = updateQuestionImageSourceBadgeInDOM;
    window.getBackupGasUrl = getBackupGasUrl;
    window.isQuestionImageBackedUpOnDrive = isQuestionImageBackedUpOnDrive;
    window.applyBackupMetadataToQuestion = applyBackupMetadataToQuestion;
    window.resetOldImageFieldsBeforeReplace = resetOldImageFieldsBeforeReplace;
    window.buildQuestionImageDriveMeta = buildQuestionImageDriveMeta;
    window.compressImageSmartForBackup = compressImageSmartForBackup;
    window.uploadDualQuestionImage = uploadDualQuestionImage;
    window.backupExistingImageToDrive = backupExistingImageToDrive;
    window.fetchDriveImageViaGAS = fetchDriveImageViaGAS;
    window.handleSmartQuestionImgError = handleSmartQuestionImgError;
    window.reloadQuestionImageAction = reloadQuestionImageAction;
    window.detectAndQueueDriveFolderMoves = detectAndQueueDriveFolderMoves;
    window.flushPendingDriveFolderMoves = flushPendingDriveFolderMoves;
    window.showDriveUpdateProgress = showDriveUpdateProgress;
    window.showQuestionDrivePathPopover = showQuestionDrivePathPopover;
    window.refreshOpenDrivePathPopoverIfMatches = refreshOpenDrivePathPopoverIfMatches;
    window.scheduleHideDrivePathPopover = scheduleHideDrivePathPopover;
    window.hideDrivePathPopover = hideDrivePathPopover;
    window.copyQuestionDrivePath = copyQuestionDrivePath;
    window.copyEncodedQuestionId = copyEncodedQuestionId;
})();
