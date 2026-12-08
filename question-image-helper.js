// =========================================================
// FILE: question-image-helper.js
// MODULE ĐỘC LẬP QUẢN LÝ ẢNH THÔNG MINH CHO CẢ PHÒNG THI & NGÂN HÀNG ĐỀ:
// 1. KHÓA CỨNG ẢNH THEO TỪNG CÂU HỎI (imageLockId + imageBoundQId + imageBoundMatrixId + _imgLocked)
// 2. TỰ ĐỘNG CHUYỂN NGUỒN (ƯU TIÊN IMGBB / CLOUDINARY -> LỖI/CHẬM TỰ SANG GOOGLE DRIVE)
// 3. NÚT CHỌN NGUỒN ẢNH CỐ ĐỊNH HOẶC TỰ ĐỘNG + HIỂN THỊ NGUỒN ĐANG LẤY + NÚT LÀM MỚI ẢNH
// 4. NÚT ZOOM HÌNH TỪNG CÂU (30% - 200%) TỰ ĐỘNG LƯU KHÔNG CẦN BẤM LƯU
// 5. NÚT ZOOM TỔNG Ở THANH CHỨC NĂNG CỘT GIỮA QBANK (CHỈNH 100% TẤT CẢ CÂU CÓ ẢNH)
// 6. BẢO LƯU ZOOM + KHÓA CỨNG ẢNH XUYÊN SUỐT TỪ 4 KHO -> THƯ MỤC -> CỘT 3 -> PDF -> CÁC LỚP
// =========================================================

(function initQuestionImageHelperModule() {
    if (typeof window === "undefined") return;

    const FAILOVER_TIMEOUT_MS = 4500;
    const ZOOM_MIN = 30;
    const ZOOM_MAX = 200;
    const _zoomSaveTimers = new Map();
    const _sourceSaveTimers = new Map();
    let _globalZoomSaveTimer = null;
    let _globalZoomPendingSave = false;
    let _activePopoverCtx = null;

    function injectHelperStyles() {
        if (typeof document === "undefined" || !document.head) return;
        if (document.getElementById("qimg-helper-styles")) return;
        const style = document.createElement("style");
        style.id = "qimg-helper-styles";
        style.textContent = `
            /* Chống nhấp nháy 1 phát khi cuộn hoặc MathJax đổi chiều cao thẻ */
            .qbank-q-card,
            .qb-preview-qcard,
            .saved-exam-item,
            .qbank-pending-exam-card,
            .soide-editor-qcard,
            .soide-preview-card {
                content-visibility: visible !important;
                contain: style !important;
            }

            .qimg-tools-inline-bar {
                display: inline-flex;
                align-items: center;
                justify-content: center;
                gap: 6px;
                flex-wrap: wrap;
                margin-top: 6px;
                padding: 4px 8px;
                background: #f8fafc;
                border: 1px solid #cbd5e1;
                border-radius: 9px;
            }
            .qimg-action-btn {
                display: inline-flex;
                align-items: center;
                gap: 4px;
                padding: 4px 9px;
                border-radius: 7px;
                font-size: 11.5px;
                font-weight: 800;
                cursor: pointer;
                border: 1.2px solid #93c5fd;
                background: #eff6ff;
                color: #1d4ed8;
                font-family: inherit;
                line-height: 1.2;
                user-select: none;
                transition: background-color 0.12s ease, border-color 0.12s ease;
            }
            .qimg-action-btn:hover {
                background: #dbeafe;
                border-color: #3b82f6;
            }
            .qimg-action-btn.is-zoom {
                background: #f0fdf4;
                color: #15803d;
                border-color: #86efac;
            }
            .qimg-action-btn.is-zoom:hover {
                background: #dcfce7;
                border-color: #22c55e;
            }
            .qimg-action-btn.is-fixed-source {
                background: #fef3c7;
                color: #92400e;
                border-color: #f59e0b;
            }

            .qimg-floating-popover {
                display: none;
                position: fixed !important;
                width: 390px;
                max-width: 94vw;
                background: #ffffff;
                border: 1.8px solid #0284c7;
                border-radius: 13px;
                box-shadow: 0 18px 46px rgba(15, 23, 42, 0.36);
                padding: 10px 12px;
                z-index: 10000250 !important;
                font-family: 'Be Vietnam Pro', 'Inter', sans-serif;
                color: #0f172a;
                box-sizing: border-box;
            }
            .qimg-floating-popover.show {
                display: block !important;
            }
            .qimg-pop-head {
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 8px;
                padding-bottom: 6px;
                margin-bottom: 7px;
                border-bottom: 1.5px solid #e2e8f0;
                font-size: 12.5px;
                font-weight: 900;
                color: #0369a1;
            }
            .qimg-pop-close {
                border: none;
                background: #f1f5f9;
                color: #64748b;
                width: 24px;
                height: 24px;
                border-radius: 50%;
                font-size: 12px;
                font-weight: 900;
                cursor: pointer;
                display: inline-flex;
                align-items: center;
                justify-content: center;
            }
            .qimg-pop-close:hover {
                background: #ef4444;
                color: #ffffff;
            }

            .qimg-current-source-info {
                font-size: 11px;
                font-weight: 700;
                color: #334155;
                background: #f0f9ff;
                border: 1px solid #bae6fd;
                border-radius: 8px;
                padding: 5px 8px;
                margin-bottom: 8px;
                display: flex;
                align-items: center;
                gap: 5px;
                flex-wrap: wrap;
                line-height: 1.35;
            }
            .qimg-current-source-info b {
                color: #0369a1;
                font-weight: 900;
            }
            .qimg-current-source-info small {
                color: #64748b;
                font-size: 10.5px;
                font-weight: 600;
            }

            .qimg-src-list {
                display: flex;
                flex-direction: column;
                gap: 6px;
            }
            .qimg-src-option {
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 8px;
                padding: 7px 9px;
                border-radius: 9px;
                border: 1.4px solid #cbd5e1;
                background: #f8fafc;
                cursor: pointer;
                text-align: left;
                transition: border-color 0.12s ease, background-color 0.12s ease;
            }
            .qimg-src-option:hover:not(.is-disabled) {
                border-color: #0284c7;
                background: #f0f9ff;
            }
            .qimg-src-option.is-active {
                border-color: #16a34a;
                background: #f0fdf4;
                box-shadow: 0 0 0 1px rgba(22, 163, 74, 0.25);
            }
            .qimg-src-option.is-disabled {
                opacity: 0.5;
                cursor: not-allowed;
            }
            .qimg-src-main {
                min-width: 0;
                flex: 1;
            }
            .qimg-src-title {
                font-size: 12px;
                font-weight: 900;
                color: #0f172a;
                display: flex;
                align-items: center;
                gap: 5px;
            }
            .qimg-src-url {
                font-size: 10.5px;
                font-weight: 600;
                color: #475569;
                font-family: 'Consolas', monospace;
                overflow: hidden;
                text-overflow: ellipsis;
                white-space: nowrap;
                margin-top: 2px;
            }
            .qimg-src-ext {
                padding: 3px 7px;
                border-radius: 6px;
                background: #ffffff;
                border: 1px solid #cbd5e1;
                color: #0284c7;
                font-size: 11px;
                font-weight: 800;
                text-decoration: none;
                flex-shrink: 0;
            }
            .qimg-src-ext:hover {
                background: #0284c7;
                color: #ffffff;
            }

            .qimg-pop-actions-row {
                display: flex;
                align-items: center;
                gap: 6px;
                margin-top: 8px;
            }
            .qimg-refresh-btn {
                width: 100%;
                padding: 6px 10px;
                border-radius: 8px;
                border: 1.4px solid #38bdf8;
                background: linear-gradient(135deg, #e0f2fe 0%, #bae6fd 100%);
                color: #0369a1;
                font-size: 12px;
                font-weight: 900;
                font-family: inherit;
                cursor: pointer;
                display: inline-flex;
                align-items: center;
                justify-content: center;
                gap: 6px;
                transition: filter 0.12s ease, transform 0.1s ease;
            }
            .qimg-refresh-btn:hover:not(:disabled) {
                filter: brightness(0.97);
                border-color: #0284c7;
            }
            .qimg-refresh-btn:disabled {
                opacity: 0.72;
                cursor: wait;
            }
            .qimg-refresh-btn.is-done {
                background: linear-gradient(135deg, #dcfce7 0%, #bbf7d0 100%);
                border-color: #22c55e;
                color: #15803d;
            }

            .qimg-zoom-row {
                display: flex;
                align-items: center;
                gap: 8px;
                margin: 8px 0;
            }
            .qimg-zoom-step {
                width: 30px;
                height: 30px;
                border-radius: 8px;
                border: 1.4px solid #cbd5e1;
                background: #f8fafc;
                font-size: 16px;
                font-weight: 900;
                color: #0f172a;
                cursor: pointer;
                display: inline-flex;
                align-items: center;
                justify-content: center;
            }
            .qimg-zoom-step:hover {
                background: #e0f2fe;
                border-color: #38bdf8;
                color: #0369a1;
            }
            .qimg-zoom-slider {
                flex: 1;
                accent-color: #0284c7;
                cursor: pointer;
            }
            .qimg-zoom-presets {
                display: flex;
                gap: 5px;
                flex-wrap: wrap;
                margin-top: 6px;
            }
            .qimg-zoom-preset {
                flex: 1;
                min-width: 48px;
                padding: 5px 6px;
                border-radius: 7px;
                border: 1.2px solid #cbd5e1;
                background: #f8fafc;
                font-size: 11px;
                font-weight: 800;
                color: #334155;
                cursor: pointer;
            }
            .qimg-zoom-preset.is-active {
                background: #0284c7;
                color: #ffffff;
                border-color: #0369a1;
            }
            .qimg-autosave-note {
                margin-top: 8px;
                font-size: 11px;
                font-weight: 800;
                color: #15803d;
                background: #f0fdf4;
                border: 1px solid #bbf7d0;
                border-radius: 7px;
                padding: 4px 8px;
                text-align: center;
            }
        `;
        document.head.appendChild(style);
    }

    function escHtml(str) {
        return String(str ?? "")
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;");
    }

    function escJs(str) {
        return String(str ?? "").replace(/\\/g, "\\\\").replace(/'/g, "\\'");
    }

    function isValidImageUrl(url) {
        if (!url || typeof url !== "string") return false;
        const s = url.trim();
        if (!s || /^data:/i.test(s)) return false;
        if (typeof window.isPlaceholderImageUrl === "function" && window.isPlaceholderImageUrl(s)) return false;
        if (/^(?:\.?\/)?(?:placeholder|no[-_]?image|empty)/i.test(s)) return false;
        return /^https?:\/\/|^blob:/i.test(s);
    }

    function isGenericShortImageKey(key) {
        if (!key || typeof key !== "string") return false;
        return /^(?:img_q_|q|cau_?)?\d{1,4}$/i.test(key.trim());
    }

    function isMultiExamQbankQuestion(q) {
        if (!q || typeof q !== "object") return false;
        return Boolean(
            /^qb_/i.test(String(q.id || "")) ||
            q.pendingExamId ||
            q.folderId ||
            q.imageLockId ||
            q.sourceBankQId
        );
    }

    function hasDirectImageFieldsOnQ(q) {
        if (!q || typeof q !== "object") return false;
        if (
            isValidImageUrl(q.imageUrl) ||
            isValidImageUrl(q.imageCloudinaryUrl) ||
            isValidImageUrl(q.imageImgbbUrl) ||
            isValidImageUrl(q.imageBackupUrl) ||
            isValidImageUrl(q.imageDriveUrl) ||
            (q.imageDriveFileId && String(q.imageDriveFileId).trim() !== "") ||
            (q.imageDrivePath && q.imageDriveFilename)
        ) {
            return true;
        }
        const s = q.imageSources;
        if (s && typeof s === "object") {
            if (isValidImageUrl(s.imgbb) || isValidImageUrl(s.cloudinary) || isValidImageUrl(s.drive) || isValidImageUrl(s.other) || (s.driveFileId && String(s.driveFileId).trim() !== "")) {
                return true;
            }
        }
        return false;
    }

    function fastCheckQuestionHasImage(q, map) {
        if (!q || typeof q !== "object") return false;
        if (hasDirectImageFieldsOnQ(q)) return true;
        if (q._imgLocked === true) {
            if (q.imageLockId && map && isValidImageUrl(map[`img_lock_${q.imageLockId}`])) return true;
            return false;
        }
        if (q.imageKey && map && isValidImageUrl(map[q.imageKey])) {
            if (isMultiExamQbankQuestion(q) && isGenericShortImageKey(q.imageKey)) return false;
            return true;
        }
        return false;
    }

    function toDirectDrive(url) {
        if (!url || typeof url !== "string") return "";
        const clean = url.trim();
        if (typeof window.toDirectGoogleDriveImageUrl === "function") {
            return window.toDirectGoogleDriveImageUrl(clean);
        }
        const m = clean.match(/(?:file\/d\/|id=|open\?id=|\/d\/)([a-zA-Z0-9_-]{25,})/);
        if (m && m[1] && /(?:drive\.google\.com|googleusercontent\.com)/i.test(clean)) {
            return `https://lh3.googleusercontent.com/d/${m[1]}`;
        }
        return clean;
    }

    function extractDriveId(url) {
        if (!url || typeof url !== "string") return "";
        const m = url.match(/(?:file\/d\/|id=|open\?id=|\/d\/)([a-zA-Z0-9_-]{25,})/);
        return (m && m[1]) ? m[1] : "";
    }

    function classifyUrl(url) {
        if (!url || typeof url !== "string") return "other";
        const u = url.toLowerCase();
        if (u.includes("ibb.co") || u.includes("imgbb")) return "imgbb";
        if (u.includes("cloudinary.com") || u.includes("res.cloudinary")) return "cloudinary";
        if (u.includes("drive.google") || u.includes("googleusercontent") || u.includes("script.google")) return "drive";
        return "other";
    }

    function buildDriveMirrorUrls(driveId, rawDriveUrl = "") {
        const list = [];
        const add = (u) => {
            if (u && isValidImageUrl(u) && !list.includes(u)) list.push(u);
        };
        if (rawDriveUrl) add(toDirectDrive(rawDriveUrl));
        if (driveId) {
            add(`https://lh3.googleusercontent.com/d/${driveId}`);
            add(`https://drive.google.com/thumbnail?id=${driveId}&sz=w1400`);
            add(`https://lh3.googleusercontent.com/u/0/d/${driveId}`);
            add(`https://drive.google.com/uc?export=view&id=${driveId}`);
        }
        if (rawDriveUrl) add(rawDriveUrl);
        return list;
    }

    function collectSources(q, imageMap = null) {
        const out = {
            imgbb: "",
            cloudinary: "",
            drive: "",
            driveMirrors: [],
            other: "",
            hasDriveRef: false
        };
        if (!q || typeof q !== "object") return out;

        const mapObj = (imageMap && typeof imageMap === "object") ? imageMap : {};
        const backupMap = (typeof qbankState !== "undefined" && qbankState && qbankState.imagesBackupMap)
            ? qbankState.imagesBackupMap : {};

        const hasDirect = hasDirectImageFieldsOnQ(q);
        const lockKey = q.imageLockId ? `img_lock_${String(q.imageLockId).trim()}` : "";
        const mappedByLock = (lockKey && isValidImageUrl(mapObj[lockKey])) ? String(mapObj[lockKey]).trim() : "";

        // Nếu câu đã khóa cứng là KHÔNG CÓ ẢNH -> tuyệt đối không đi mò từ key khác
        if (q._imgLocked === true && !hasDirect && !mappedByLock) {
            return out;
        }

        const explicitKey = (q.imageKey && String(q.imageKey).trim()) ? String(q.imageKey).trim() : "";
        const multiExamQ = isMultiExamQbankQuestion(q);
        const allowExplicitKeyLookup = Boolean(
            explicitKey && (
                explicitKey.startsWith("img_lock_") ||
                !multiExamQ ||
                !isGenericShortImageKey(explicitKey)
            )
        );

        let bm = {};
        if (explicitKey && backupMap[explicitKey]) {
            const rawBm = backupMap[explicitKey];
            const canonicalQId = String(q.sourceBankQId || q.id || "");
            const bmOwnerMatches = !rawBm.questionId || !canonicalQId || String(rawBm.questionId) === canonicalQId;
            if (bmOwnerMatches && (allowExplicitKeyLookup || String(rawBm.questionId) === canonicalQId)) {
                bm = rawBm;
            }
        }

        const srcObj = (q.imageSources && typeof q.imageSources === "object") ? q.imageSources : {};
        const mappedByOwnKey = mappedByLock || ((allowExplicitKeyLookup && mapObj[explicitKey]) ? String(mapObj[explicitKey]).trim() : "");

        const candidates = q._isReplacingImage
            ? [
                q.imageCloudinaryUrl,
                q.imageUrl,
                q.imageBackupUrl,
                q.imageDriveUrl
            ]
            : [
                srcObj.imgbb,
                q.imageImgbbUrl,
                bm.imgbbUrl,
                srcObj.cloudinary,
                q.imageCloudinaryUrl,
                bm.cloudinaryUrl,
                q.imageUrl,
                mappedByOwnKey,
                bm.primaryUrl,
                srcObj.drive,
                q.imageBackupUrl,
                bm.backupUrl,
                q.imageDriveUrl,
                srcObj.other
            ];

        const driveId = q._isReplacingImage
            ? String(q.imageDriveFileId || extractDriveId(q.imageBackupUrl || q.imageDriveUrl || "")).trim()
            : (String(q.imageDriveFileId || srcObj.driveFileId || bm.driveFileId || "").trim() ||
                extractDriveId(q.imageBackupUrl || q.imageDriveUrl || srcObj.drive || q.imageUrl || mappedByOwnKey || ""));

        candidates.forEach(raw => {
            if (!isValidImageUrl(raw)) return;
            const clean = String(raw).trim();
            const kind = classifyUrl(clean);
            if (kind === "imgbb") {
                if (!out.imgbb) out.imgbb = clean;
            } else if (kind === "cloudinary") {
                if (!out.cloudinary) out.cloudinary = clean;
            } else if (kind === "drive") {
                const direct = toDirectDrive(clean);
                if (!out.drive) out.drive = direct;
                if (!out.driveMirrors.includes(direct)) out.driveMirrors.push(direct);
            } else {
                if (!out.other) out.other = clean;
            }
        });

        if (driveId) {
            buildDriveMirrorUrls(driveId, out.drive).forEach(u => {
                if (!out.driveMirrors.includes(u)) out.driveMirrors.push(u);
            });
            if (!out.drive && out.driveMirrors.length > 0) out.drive = out.driveMirrors[0];
        }

        out.hasDriveRef = Boolean(
            driveId ||
            out.driveMirrors.length > 0 ||
            (q.imageDrivePath && q.imageDriveFilename)
        );

        return out;
    }

    function generateLockId(q, fallbackIdx = 0) {
        if (q && q.imageLockId && String(q.imageLockId).trim() !== "") {
            return String(q.imageLockId).trim();
        }
        const base = (q && (q.sourceBankQId || q.id)) ? String(q.sourceBankQId || q.id).replace(/[^a-zA-Z0-9_-]/g, "") : String(fallbackIdx);
        return `qlock_${base}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    }

    function clampZoom(val) {
        const n = parseInt(val, 10);
        if (!Number.isFinite(n) || n <= 0) return 100;
        return Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, n));
    }

    function syncQuestionSourcesFields(q, imageMap = null) {
        if (!q || typeof q !== "object") return null;
        const sources = collectSources(q, imageMap);
        const hasAny = Boolean(sources.imgbb || sources.cloudinary || sources.drive || sources.other || sources.hasDriveRef);
        if (!hasAny) return null;

        if (!q.imageLockId) q.imageLockId = generateLockId(q);
        q._imgLocked = true;

        const canonicalQId = String(q.sourceBankQId || q.id || "");
        if (canonicalQId && !q.imageBoundQId) q.imageBoundQId = canonicalQId;
        if (q.matrixId) q.imageBoundMatrixId = String(q.matrixId);

        if (!q._isReplacingImage) {
            if (sources.imgbb && !q.imageImgbbUrl) q.imageImgbbUrl = sources.imgbb;
            if (sources.cloudinary && !q.imageCloudinaryUrl) q.imageCloudinaryUrl = sources.cloudinary;
            if (sources.drive && !q.imageBackupUrl) q.imageBackupUrl = sources.drive;
        }

        q.imageSources = {
            imgbb: sources.imgbb || "",
            cloudinary: sources.cloudinary || "",
            drive: sources.drive || "",
            driveFileId: String(q.imageDriveFileId || extractDriveId(sources.drive) || "").trim(),
            other: sources.other || ""
        };

        if (!q.preferredImageSource) q.preferredImageSource = "auto";
        q.imageZoom = clampZoom(q.imageZoom);

        if (!isValidImageUrl(q.imageUrl)) {
            q.imageUrl = sources.cloudinary || sources.imgbb || sources.other || sources.drive || "";
        }

        const lockKey = `img_lock_${q.imageLockId}`;
        q.imageKey = lockKey;
        if (imageMap && typeof imageMap === "object" && q.imageUrl) {
            imageMap[lockKey] = q.imageUrl;
        }
        return sources;
    }

    // Khóa cứng O(1) ngay trên từng câu trong Ngân hàng / 4 Kho chờ xếp (không làm chậm load)
    function lockQuestionImageIdentity(q, imageMap = null, options = {}) {
        if (!q || typeof q !== "object") return "";
        const canonicalQId = String(q.sourceBankQId || q.id || "");
        const expectedLockKey = q.imageLockId ? `img_lock_${q.imageLockId}` : "";

        // Fast-path O(1): câu đã khóa đúng chuẩn thì thoát ngay không tính toán lại
        if (
            !options.force &&
            q._imgLocked === true &&
            (!q.imageBoundQId || !canonicalQId || q.imageBoundQId === canonicalQId)
        ) {
            if (!hasDirectImageFieldsOnQ(q)) {
                if (expectedLockKey && imageMap && isValidImageUrl(imageMap[expectedLockKey])) {
                    q.imageUrl = imageMap[expectedLockKey];
                } else {
                    if (q.imageKey) q.imageKey = "";
                    if (q.imageLockId) q.imageLockId = "";
                    if (canonicalQId) q.imageBoundQId = canonicalQId;
                    q.imageBoundMatrixId = q.matrixId ? String(q.matrixId) : "";
                    return "";
                }
            }
            if (q.imageLockId && q.imageKey === expectedLockKey && isValidImageUrl(q.imageUrl)) {
                if (canonicalQId && !q.imageBoundQId) q.imageBoundQId = canonicalQId;
                q.imageBoundMatrixId = q.matrixId ? String(q.matrixId) : "";
                if (imageMap && typeof imageMap === "object" && !imageMap[expectedLockKey]) {
                    imageMap[expectedLockKey] = q.imageUrl;
                }
                return q.imageUrl;
            }
        }

        const sources = collectSources(q, imageMap);
        const hasAny = Boolean(sources.imgbb || sources.cloudinary || sources.drive || sources.other || sources.hasDriveRef);

        if (!hasAny) {
            q.imageUrl = "";
            q.imageKey = "";
            q.imageLockId = "";
            q._imgLocked = true;
            if (canonicalQId) q.imageBoundQId = canonicalQId;
            q.imageBoundMatrixId = q.matrixId ? String(q.matrixId) : "";
            return "";
        }

        // Nếu câu được nhân bản thành ID mới khác imageBoundQId cũ, cấp mã khóa ảnh mới riêng cho câu mới
        if (q.imageBoundQId && canonicalQId && q.imageBoundQId !== canonicalQId) {
            q.imageLockId = "";
        }

        const lockId = generateLockId(q);
        const lockKey = `img_lock_${lockId}`;
        const primaryUrl = (isValidImageUrl(q.imageUrl) ? String(q.imageUrl).trim() : "") ||
            sources.cloudinary || sources.imgbb || sources.other || sources.drive || "";

        q.imageLockId = lockId;
        q._imgLocked = true;
        q.imageKey = lockKey;
        q.imageUrl = primaryUrl;
        if (canonicalQId) q.imageBoundQId = canonicalQId;
        q.imageBoundMatrixId = q.matrixId ? String(q.matrixId) : "";

        if (!q._isReplacingImage) {
            if (sources.imgbb && !q.imageImgbbUrl) q.imageImgbbUrl = sources.imgbb;
            if (sources.cloudinary && !q.imageCloudinaryUrl) q.imageCloudinaryUrl = sources.cloudinary;
            if (sources.drive && !q.imageBackupUrl) q.imageBackupUrl = sources.drive;
        }
        q.imageDriveFileId = String(q.imageDriveFileId || extractDriveId(sources.drive) || "").trim();
        q.imageSources = {
            imgbb: q.imageImgbbUrl || sources.imgbb || "",
            cloudinary: q.imageCloudinaryUrl || sources.cloudinary || "",
            drive: q.imageBackupUrl || sources.drive || "",
            driveFileId: q.imageDriveFileId,
            other: sources.other || ""
        };
        if (!q.preferredImageSource) q.preferredImageSource = "auto";
        q.imageZoom = clampZoom(q.imageZoom);

        if (imageMap && typeof imageMap === "object" && primaryUrl) {
            imageMap[lockKey] = primaryUrl;
        }
        return primaryUrl;
    }

    function ensureQuestionImageLock(rawQ, targetQ, idx, sourceImagesMap = null, outputImagesMap = null, usedLockIds = null) {
        const sources = collectSources(rawQ, sourceImagesMap);
        const hasAny = Boolean(sources.imgbb || sources.cloudinary || sources.drive || sources.other || sources.hasDriveRef);
        const canonicalQId = String((rawQ && (rawQ.sourceBankQId || rawQ.id)) || (targetQ && (targetQ.sourceBankQId || targetQ.id)) || "");
        const matrixTag = String((rawQ && rawQ.matrixId) || (targetQ && targetQ.matrixId) || "");

        if (!hasAny) {
            targetQ.imageUrl = "";
            targetQ.imageKey = "";
            targetQ.imageLockId = "";
            targetQ._imgLocked = true;
            if (canonicalQId) targetQ.imageBoundQId = canonicalQId;
            if (matrixTag) targetQ.imageBoundMatrixId = matrixTag;
            else delete targetQ.imageBoundMatrixId;
            delete targetQ.imageImgbbUrl;
            delete targetQ.imageCloudinaryUrl;
            delete targetQ.imageBackupUrl;
            delete targetQ.imageDriveFileId;
            delete targetQ.imageDriveUrl;
            delete targetQ.imageDriveFolderUrl;
            delete targetQ.imageDrivePath;
            delete targetQ.imageDriveFilename;
            delete targetQ.imageSources;
            delete targetQ.preferredImageSource;
            delete targetQ.imageZoom;
            return "";
        }

        let lockId = (rawQ && rawQ.imageLockId) ? String(rawQ.imageLockId).trim() : generateLockId(rawQ, idx + 1);
        if (usedLockIds instanceof Set) {
            if (!lockId || usedLockIds.has(lockId)) {
                lockId = `qlock_${idx + 1}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
            }
            usedLockIds.add(lockId);
        }

        const lockedKey = `img_lock_${lockId}`;
        const primaryUrl = (isValidImageUrl(rawQ.imageUrl) ? String(rawQ.imageUrl).trim() : "") ||
            sources.cloudinary || sources.imgbb || sources.other || sources.drive || "";

        targetQ.imageLockId = lockId;
        targetQ._imgLocked = true;
        targetQ.imageKey = lockedKey;
        targetQ.imageUrl = primaryUrl;
        if (canonicalQId) targetQ.imageBoundQId = canonicalQId;
        targetQ.imageBoundMatrixId = matrixTag;
        targetQ.imageImgbbUrl = sources.imgbb || "";
        targetQ.imageCloudinaryUrl = sources.cloudinary || "";
        targetQ.imageBackupUrl = sources.drive || rawQ.imageBackupUrl || "";
        targetQ.imageDriveFileId = String(rawQ.imageDriveFileId || extractDriveId(sources.drive) || "").trim();
        if (rawQ.imageDriveUrl) targetQ.imageDriveUrl = rawQ.imageDriveUrl;
        if (rawQ.imageDriveFolderUrl) targetQ.imageDriveFolderUrl = rawQ.imageDriveFolderUrl;
        if (rawQ.imageDrivePath) targetQ.imageDrivePath = rawQ.imageDrivePath;
        if (rawQ.imageDriveFilename) targetQ.imageDriveFilename = rawQ.imageDriveFilename;

        targetQ.imageSources = {
            imgbb: targetQ.imageImgbbUrl,
            cloudinary: targetQ.imageCloudinaryUrl,
            drive: targetQ.imageBackupUrl,
            driveFileId: targetQ.imageDriveFileId,
            other: sources.other || ""
        };
        targetQ.preferredImageSource = rawQ.preferredImageSource || "auto";
        targetQ.imageZoom = clampZoom(rawQ.imageZoom);

        if (outputImagesMap && typeof outputImagesMap === "object" && primaryUrl) {
            outputImagesMap[lockedKey] = primaryUrl;
        }
        return primaryUrl;
    }

    // Dựng từ điển images sạch hoàn toàn cho 1 đề xuất ra (PDF / Word / Soi đề / Chuyển lớp)
    function cleanExamImagesPayload(questions, sourceImagesMap = null, cloneQuestions = true) {
        const cleanImagesMap = {};
        const usedLockIds = new Set();
        const srcMap = (sourceImagesMap && typeof sourceImagesMap === "object") ? sourceImagesMap : {};
        const list = Array.isArray(questions) ? questions : [];

        const cleanQuestions = list.map((rawQ, idx) => {
            if (!rawQ || typeof rawQ !== "object") return rawQ;
            const targetQ = cloneQuestions ? JSON.parse(JSON.stringify(rawQ)) : rawQ;
            if (!targetQ.sourceBankQId && rawQ.id && /^qb_/i.test(String(rawQ.id))) {
                targetQ.sourceBankQId = String(rawQ.id);
            }
            ensureQuestionImageLock(rawQ, targetQ, idx, srcMap, cleanImagesMap, usedLockIds);
            return targetQ;
        });

        return { questions: cleanQuestions, images: cleanImagesMap };
    }

    function clearQuestionImageLock(q, imagesMap = null, preserveZoom = false) {
        if (!q || typeof q !== "object") return;
        const oldKey = q.imageKey;
        const prevZoom = preserveZoom ? q.imageZoom : undefined;
        if (imagesMap && typeof imagesMap === "object") {
            if (oldKey) delete imagesMap[oldKey];
            if (q.imageLockId) delete imagesMap[`img_lock_${q.imageLockId}`];
        }
        q.imageUrl = "";
        if (!preserveZoom) q.imageKey = "";
        if (!preserveZoom) q.imageLockId = "";
        q._imgLocked = true;
        q.imageImgbbUrl = "";
        q.imageCloudinaryUrl = "";
        q.imageBackupUrl = "";
        q.imageDriveFileId = "";
        q.imageDriveUrl = "";
        q.imageDriveFolderUrl = "";
        q.imageDrivePath = "";
        q.imageDriveFilename = "";
        delete q.imageSources;
        delete q.preferredImageSource;
        if (preserveZoom && prevZoom) q.imageZoom = clampZoom(prevZoom);
        else delete q.imageZoom;
    }

    function resolveDisplayPlan(q, imageMap = null) {
        const sources = collectSources(q, imageMap);
        const pref = (q && q.preferredImageSource) ? String(q.preferredImageSource).trim() : "auto";
        const chain = [];
        const addEntry = (url, sourceType) => {
            if (!isValidImageUrl(url)) return;
            const clean = String(url).trim();
            if (!chain.some(x => x.url === clean)) {
                chain.push({ url: clean, sourceType });
            }
        };

        if (pref === "imgbb" && sources.imgbb) {
            addEntry(sources.imgbb, "imgbb");
        } else if (pref === "cloudinary" && sources.cloudinary) {
            addEntry(sources.cloudinary, "cloudinary");
        } else if (pref === "drive" && (sources.driveMirrors.length > 0 || sources.hasDriveRef)) {
            sources.driveMirrors.forEach(u => addEntry(u, "drive"));
        } else if (/^https?:\/\//i.test(pref)) {
            addEntry(pref, classifyUrl(pref));
        } else {
            const curKind = classifyUrl(q && q.imageUrl);
            if (curKind === "imgbb" && sources.imgbb) {
                addEntry(sources.imgbb, "imgbb");
                addEntry(sources.cloudinary, "cloudinary");
            } else if (curKind === "cloudinary" && sources.cloudinary) {
                addEntry(sources.cloudinary, "cloudinary");
                addEntry(sources.imgbb, "imgbb");
            } else {
                addEntry(sources.imgbb, "imgbb");
                addEntry(sources.cloudinary, "cloudinary");
            }
            addEntry(sources.other, "other");
            sources.driveMirrors.forEach(u => addEntry(u, "drive"));
        }

        const primary = chain[0] || { url: "", sourceType: "" };
        return {
            primaryUrl: primary.url,
            primarySource: primary.sourceType,
            chain,
            sources,
            preferredSource: pref,
            isFixed: (pref !== "auto" && pref !== "")
        };
    }

    function applyZoomToImg(imgEl, zoomPct) {
        if (!imgEl) return;
        const z = clampZoom(zoomPct);
        imgEl.dataset.imgZoom = String(z);

        if (z === 100) {
            imgEl.style.width = "";
            imgEl.style.maxHeight = "";
            imgEl.style.height = "";
            return;
        }

        let baseW = parseFloat(imgEl.dataset.baseZoomWidth || "0");
        if ((!baseW || baseW <= 0) || (imgEl.naturalWidth > 0 && imgEl.dataset.baseZoomNaturalReady !== "1")) {
            if (imgEl.naturalWidth > 0) {
                const parentW = (imgEl.closest(".question-card, .qbank-q-card, .qb-preview-qcard, .saved-exam-item, #qbank-preview-body, #qb-col3-preview-body")?.clientWidth || 620) - 48;
                baseW = Math.min(imgEl.naturalWidth, Math.max(220, Math.min(parentW, 560)));
                imgEl.dataset.baseZoomWidth = String(Math.round(baseW));
                imgEl.dataset.baseZoomNaturalReady = "1";
            } else if (!baseW || baseW <= 0) {
                baseW = 420;
                imgEl.dataset.baseZoomWidth = "420";
            }
        }
        const targetW = Math.round((baseW * z) / 100);
        imgEl.style.width = `${targetW}px`;
        imgEl.style.maxWidth = "100%";
        imgEl.style.height = "auto";
        imgEl.style.maxHeight = "none";
    }

    function clearImgTimer(imgEl) {
        if (imgEl && imgEl._qimgFailoverTimer) {
            clearTimeout(imgEl._qimgFailoverTimer);
            imgEl._qimgFailoverTimer = null;
        }
    }

    function syncBadgeAfterSrcChange(imgEl, qId, ctx) {
        if (ctx === "exam" && typeof window.syncQuizImgSourceBadge === "function") {
            window.syncQuizImgSourceBadge(imgEl, qId);
        }
    }

    function getActualDisplayedSourceInfo(rawQId, ctx = "exam", qObj = null) {
        const imgEl = getImgElementByContext(rawQId, ctx);
        const q = qObj || findQuestionByContext(rawQId, ctx);
        const plan = resolveDisplayPlan(q, getContextImageMap(ctx));
        const modeText = plan.isFixed
            ? (plan.preferredSource === "drive"
                ? "Cố định Drive"
                : (plan.preferredSource === "cloudinary"
                    ? "Cố định Cloudinary"
                    : (plan.preferredSource === "imgbb" ? "Cố định ImgBB" : "Cố định link gốc")))
            : "Tự động";

        if (!imgEl || imgEl.style.display === "none") {
            return {
                sourceKey: "none",
                label: "⚠️ Ảnh hiện tại chưa tải được",
                modeText,
                actualSrc: ""
            };
        }

        const actualSrc = String(imgEl.currentSrc || imgEl.getAttribute("src") || imgEl.src || "").trim();
        if (!actualSrc) {
            return {
                sourceKey: "none",
                label: "⚠️ Chưa có đường dẫn ảnh",
                modeText,
                actualSrc: ""
            };
        }

        if (/^data:/i.test(actualSrc)) {
            return {
                sourceKey: "drive",
                label: "🟢 Google Drive (Khôi phục Base64 từ GAS)",
                modeText,
                actualSrc
            };
        }

        const kind = classifyUrl(actualSrc);
        if (kind === "cloudinary") {
            return {
                sourceKey: "cloudinary",
                label: "☁️ Cloudinary",
                modeText,
                actualSrc
            };
        }
        if (kind === "imgbb") {
            return {
                sourceKey: "imgbb",
                label: "🟠 ImgBB cũ",
                modeText,
                actualSrc
            };
        }
        if (kind === "drive") {
            const extra = (!plan.isFixed && (plan.sources.cloudinary || plan.sources.imgbb))
                ? " (Đã tự chuyển dự phòng)"
                : "";
            return {
                sourceKey: "drive",
                label: `🟢 Google Drive vĩnh cửu${extra}`,
                modeText,
                actualSrc
            };
        }
        return {
            sourceKey: "other",
            label: "🔗 Link gốc khác",
            modeText,
            actualSrc
        };
    }

    function updateSourcePickerCurrentInfoInDOM(rawQId, ctx) {
        const infoEl = document.getElementById("qimg-current-source-info");
        if (!infoEl) return;
        const info = getActualDisplayedSourceInfo(rawQId, ctx);
        infoEl.innerHTML = `<span>📡 Ảnh hiện tại đang lấy từ:</span> <b>${escHtml(info.label)}</b> <small>(Chế độ: ${escHtml(info.modeText)})</small>`;
    }

    function showFixedOrFinalErrorBox(imgEl, qObj, opts = {}) {
        clearImgTimer(imgEl);
        imgEl.style.display = "none";
        const ctx = opts.ctx || "exam";
        const qId = opts.qId || (qObj && qObj.id) || "";
        const badgeEl = ctx === "exam" ? document.getElementById(`img-source-${qId}`) : null;
        if (badgeEl) badgeEl.style.display = "none";

        const parent = imgEl.parentElement;
        if (!parent || parent.querySelector(".img-recovery-box")) return;

        const plan = resolveDisplayPlan(qObj, opts.imageMap);
        const box = document.createElement("div");
        box.className = "img-recovery-box";
        box.style.cssText = "padding:8px 10px; background:#fff1f2; border:1.5px dashed #fda4af; border-radius:8px; color:#be123c; font-size:11.5px; font-weight:700; text-align:center; margin:4px 0; display:flex; align-items:center; justify-content:center; gap:7px; flex-wrap:wrap;";

        const safeQId = escJs(qId);
        const safeCtx = escJs(ctx);
        const canSwitchDrive = Boolean(plan.sources.hasDriveRef && plan.isFixed && plan.preferredSource !== "drive");

        box.innerHTML = `
            <span>⚠️ Link ảnh ${plan.isFixed ? "đã chọn cố định " : ""}hiện không tải được.</span>
            <button type="button" onclick="window.QImgHelper.retryCurrentSource('${safeQId}', '${safeCtx}')" style="background:#0284c7; color:#fff; border:none; border-radius:6px; padding:4px 9px; font-size:11px; font-weight:800; cursor:pointer;">🔄 Làm mới ảnh</button>
            ${canSwitchDrive ? `<button type="button" onclick="window.QImgHelper.selectQuestionImageSource('${safeQId}', 'drive', '${safeCtx}')" style="background:#16a34a; color:#fff; border:none; border-radius:6px; padding:4px 9px; font-size:11px; font-weight:800; cursor:pointer;">☁️ Chuyển sang Google Drive</button>` : ""}
        `;
        parent.appendChild(box);
        if (_activePopoverCtx && _activePopoverCtx.type === "source" && _activePopoverCtx.qId === String(qId) && _activePopoverCtx.ctx === ctx) {
            updateSourcePickerCurrentInfoInDOM(qId, ctx);
        }
    }

    async function advanceToNextSource(imgEl, qObj, opts = {}) {
        if (!imgEl || !qObj) return;
        clearImgTimer(imgEl);
        const plan = resolveDisplayPlan(qObj, opts.imageMap);
        const chain = plan.chain || [];
        const currentUrl = imgEl.getAttribute("src") || "";

        if (!imgEl.dataset.qimgTriedUrls) {
            imgEl.dataset.qimgTriedUrls = JSON.stringify(currentUrl ? [currentUrl] : []);
        }
        let tried = [];
        try { tried = JSON.parse(imgEl.dataset.qimgTriedUrls || "[]"); } catch (e) { tried = []; }

        if (plan.isFixed && plan.preferredSource !== "drive") {
            showFixedOrFinalErrorBox(imgEl, qObj, opts);
            return;
        }

        const nextCandidate = chain.find(item => item && item.url && !tried.includes(item.url));
        if (nextCandidate) {
            tried.push(nextCandidate.url);
            imgEl.dataset.qimgTriedUrls = JSON.stringify(tried);
            if (nextCandidate.sourceType === "drive") {
                imgEl.dataset.imgSourceOverride = "D";
            }
            imgEl.src = nextCandidate.url;
            syncBadgeAfterSrcChange(imgEl, opts.qId || qObj.id, opts.ctx || "exam");
            armFailoverWatchdog(imgEl, qObj, opts);
            return;
        }

        if (plan.sources.hasDriveRef && imgEl.dataset.gasTried !== "1" && typeof window.fetchDriveImageViaGAS === "function") {
            imgEl.dataset.gasTried = "1";
            try {
                const gasData = await window.fetchDriveImageViaGAS(qObj);
                if (gasData && gasData.dataUrl) {
                    imgEl.dataset.imgSourceOverride = "D";
                    imgEl.style.display = "inline-block";
                    imgEl.src = gasData.dataUrl;
                    syncBadgeAfterSrcChange(imgEl, opts.qId || qObj.id, opts.ctx || "exam");
                    return;
                }
            } catch (e) {}
        }

        showFixedOrFinalErrorBox(imgEl, qObj, opts);
    }

    function armFailoverWatchdog(imgEl, qObj, opts = {}) {
        if (!imgEl || !qObj) return;
        clearImgTimer(imgEl);
        const plan = resolveDisplayPlan(qObj, opts.imageMap);
        if (plan.isFixed && plan.preferredSource !== "drive") return;

        const curSrc = imgEl.getAttribute("src") || "";
        if (!curSrc || /^data:/i.test(curSrc)) return;
        const kind = classifyUrl(curSrc);
        const hasFallback = plan.chain.length > 1 || plan.sources.hasDriveRef;
        if (!hasFallback || kind === "drive") return;

        imgEl._qimgFailoverTimer = setTimeout(() => {
            if (!imgEl.isConnected) return;
            if (!imgEl.complete || imgEl.naturalWidth === 0) {
                advanceToNextSource(imgEl, qObj, opts);
            }
        }, FAILOVER_TIMEOUT_MS);
    }

    function onImgLoaded(imgEl, rawQId, ctx = "exam") {
        if (!imgEl) return;
        clearImgTimer(imgEl);
        const qObj = findQuestionByContext(rawQId, ctx);
        if (qObj && qObj.imageZoom && clampZoom(qObj.imageZoom) !== 100) {
            applyZoomToImg(imgEl, qObj.imageZoom);
        }
        if (ctx === "exam" && typeof window.syncQuizImgSourceBadge === "function") {
            window.syncQuizImgSourceBadge(imgEl, rawQId);
        }
        if (_activePopoverCtx && _activePopoverCtx.type === "source" && _activePopoverCtx.qId === String(rawQId) && _activePopoverCtx.ctx === ctx) {
            updateSourcePickerCurrentInfoInDOM(rawQId, ctx);
        }
    }

    function handleImgError(imgEl, qObj, opts = {}) {
        if (!imgEl) return;
        if (!qObj) {
            qObj = findQuestionByContext(opts.qId || imgEl.dataset.qid || "", opts.ctx || "exam");
        }
        if (!qObj) return;
        advanceToNextSource(imgEl, qObj, opts);
    }

    function getActiveSavedExamForPreview() {
        if (typeof qbankState === "undefined" || !Array.isArray(qbankState.savedExams)) return null;
        const activeId = window._qimgActiveSavedExamId;
        if (!activeId) return null;
        return qbankState.savedExams.find(e => e && String(e.id) === String(activeId)) || null;
    }

    function findQuestionByContext(rawQId, ctx = "exam") {
        if (ctx === "savedpreview") {
            const ex = getActiveSavedExamForPreview();
            const idx = parseInt(rawQId, 10);
            if (ex && Array.isArray(ex.questions) && Number.isFinite(idx) && ex.questions[idx]) {
                return ex.questions[idx];
            }
            return null;
        }

        const cleanId = String(rawQId || "").replace(/^(?:rev_|orig_|img-display-)/, "");
        if (!cleanId) return null;

        if (ctx === "exam") {
            if (typeof examData !== "undefined" && examData && Array.isArray(examData.questions)) {
                return examData.questions.find(q => q && String(q.id) === cleanId) || null;
            }
            return null;
        }
        if (typeof qbankState !== "undefined" && Array.isArray(qbankState.rawQuestions)) {
            const found = qbankState.rawQuestions.find(q => q && String(q.id) === cleanId);
            if (found) return found;
            if (qbankState.editingSavedExam && Array.isArray(qbankState.editingSavedExam.orphanQuestions)) {
                return qbankState.editingSavedExam.orphanQuestions.find(q => q && String(q.id) === cleanId) || null;
            }
        }
        return null;
    }

    function getContextImageMap(ctx) {
        if (ctx === "exam") {
            return (typeof examData !== "undefined" && examData && examData.images) ? examData.images : {};
        }
        if (ctx === "savedpreview") {
            const ex = getActiveSavedExamForPreview();
            return (ex && ex.images) ? ex.images : {};
        }
        return (typeof qbankState !== "undefined" && qbankState && qbankState.imagesMap) ? qbankState.imagesMap : {};
    }

    function isReviewOnlyId(rawQId) {
        return /^(?:rev_|orig_)/.test(String(rawQId || ""));
    }

    function isAdminInCurrentContext(ctx) {
        if (ctx === "exam") {
            return typeof window.checkIsAdminPreviewMode === "function" && window.checkIsAdminPreviewMode();
        }
        return true;
    }

    function getSourceButtonLabel(q, imageMap) {
        const plan = resolveDisplayPlan(q, imageMap);
        if (plan.preferredSource === "imgbb") return "🌐 Nguồn: ImgBB";
        if (plan.preferredSource === "cloudinary") return "🌐 Nguồn: Cloud";
        if (plan.preferredSource === "drive") return "🌐 Nguồn: Drive";
        if (plan.isFixed) return "🌐 Nguồn: Cố định";
        return "🌐 Nguồn: Tự động";
    }

    function buildToolButtonsHtml(q, rawQId, ctx = "exam", imageMap = null) {
        if (!q || isReviewOnlyId(rawQId) || !isAdminInCurrentContext(ctx)) return "";
        const mapObj = imageMap || getContextImageMap(ctx);
        const plan = resolveDisplayPlan(q, mapObj);
        if (!plan.primaryUrl && !plan.sources.hasDriveRef) return "";

        const zoomPct = clampZoom(q.imageZoom);
        const srcLabel = getSourceButtonLabel(q, mapObj);
        const safeQId = escJs(rawQId);
        const safeCtx = escJs(ctx);
        const attrQId = escHtml(rawQId);

        return `
            <div class="qimg-tools-inline-bar" id="qimg-tools-${safeCtx}-${attrQId}" onclick="event.stopPropagation()">
                <button type="button" class="qimg-action-btn ${plan.isFixed ? "is-fixed-source" : ""}"
                        id="btn-qimg-source-${safeCtx}-${attrQId}"
                        onclick="window.QImgHelper.toggleSourcePicker(this, '${safeQId}', '${safeCtx}', event)"
                        title="Chọn cố định link ảnh (ImgBB / Cloudinary / Google Drive) hoặc bật Tự động chuyển sang Drive khi lỗi">
                    ${escHtml(srcLabel)} ▾
                </button>
                <button type="button" class="qimg-action-btn is-zoom"
                        id="btn-qimg-zoom-${safeCtx}-${attrQId}"
                        onclick="window.QImgHelper.toggleZoomPopover(this, '${safeQId}', '${safeCtx}', event)"
                        title="Điều chỉnh độ to nhỏ của hình cho riêng câu này (tự động lưu)">
                    🔍 Zoom: <span id="lbl-qimg-zoom-${safeCtx}-${attrQId}">${zoomPct}%</span>
                </button>
            </div>
        `;
    }

    function ensureFloatingPopover() {
        injectHelperStyles();
        let pop = document.getElementById("qimg-floating-popover");
        if (!pop) {
            pop = document.createElement("div");
            pop.id = "qimg-floating-popover";
            pop.className = "qimg-floating-popover";
            pop.onclick = (e) => e.stopPropagation();
            document.body.appendChild(pop);
        }
        return pop;
    }

    function closePopover() {
        const pop = document.getElementById("qimg-floating-popover");
        if (pop) pop.classList.remove("show");
        _activePopoverCtx = null;
    }

    function positionPopoverNearAnchor(pop, anchorEl) {
        if (!pop || !anchorEl || !anchorEl.getBoundingClientRect) return;
        const rect = anchorEl.getBoundingClientRect();
        const popW = Math.min(390, window.innerWidth - 16);
        const popH = pop.offsetHeight || 280;
        let left = Math.max(8, Math.min(rect.left, window.innerWidth - popW - 8));
        let top = rect.bottom + 6;
        if (top + popH > window.innerHeight - 8 && rect.top > popH + 10) {
            top = rect.top - popH - 6;
        }
        pop.style.left = `${Math.round(left)}px`;
        pop.style.top = `${Math.round(top)}px`;
    }

    function renderSourcePickerInnerHtml(q, rawQId, ctx) {
        const mapObj = getContextImageMap(ctx);
        const plan = resolveDisplayPlan(q, mapObj);
        const s = plan.sources;
        const pref = plan.preferredSource || "auto";
        const safeQId = escJs(rawQId);
        const safeCtx = escJs(ctx);
        const curInfo = getActualDisplayedSourceInfo(rawQId, ctx, q);

        const rows = [
            {
                key: "auto",
                icon: "⚡",
                title: "Tự động (Ưu tiên nhanh ➔ Google Drive)",
                urlText: "Mặc định lấy ImgBB / Cloudinary, nếu hỏng tự chuyển ngay qua Drive",
                url: "",
                available: true
            },
            {
                key: "imgbb",
                icon: "🟠",
                title: "ImgBB cũ (Cố định link này)",
                urlText: s.imgbb || "Câu này chưa có link ImgBB",
                url: s.imgbb,
                available: Boolean(s.imgbb)
            },
            {
                key: "cloudinary",
                icon: "☁️",
                title: "Cloudinary (Cố định link này)",
                urlText: s.cloudinary || "Câu này chưa có link Cloudinary",
                url: s.cloudinary,
                available: Boolean(s.cloudinary)
            },
            {
                key: "drive",
                icon: "🟢",
                title: "Google Drive vĩnh cửu (Cố định link này)",
                urlText: s.drive || (s.hasDriveRef ? "Đã lưu trên Google Drive 5TB" : "Câu này chưa lưu bản sao Google Drive"),
                url: s.drive || q.imageDriveUrl || "",
                available: Boolean(s.drive || s.hasDriveRef)
            }
        ];

        if (s.other) {
            rows.push({
                key: s.other,
                icon: "🔗",
                title: "Link gốc khác (Cố định link này)",
                urlText: s.other,
                url: s.other,
                available: true
            });
        }

        const rowsHtml = rows.map(r => {
            const isAct = (pref === r.key);
            const disCls = r.available ? "" : " is-disabled";
            const actCls = isAct ? " is-active" : "";
            const clickAttr = r.available
                ? `onclick="window.QImgHelper.selectQuestionImageSource('${safeQId}', '${escJs(r.key)}', '${safeCtx}')"`
                : "";
            const extHtml = (r.available && r.url)
                ? `<a href="${escHtml(r.url)}" target="_blank" rel="noopener noreferrer" class="qimg-src-ext" onclick="event.stopPropagation()" title="Mở ảnh ở tab mới">↗</a>`
                : "";
            return `
                <div class="qimg-src-option${actCls}${disCls}" ${clickAttr}>
                    <div class="qimg-src-main">
                        <div class="qimg-src-title">${r.icon} <span>${escHtml(r.title)}</span> ${isAct ? '<b style="color:#16a34a;">✓</b>' : ""}</div>
                        <div class="qimg-src-url" title="${escHtml(r.urlText)}">${escHtml(r.urlText)}</div>
                    </div>
                    ${extHtml}
                </div>
            `;
        }).join("");

        return `
            <div class="qimg-pop-head">
                <span>🌐 CHỌN NGUỒN LẤY ẢNH CHO CÂU HỎI</span>
                <button type="button" class="qimg-pop-close" onclick="window.QImgHelper.closePopover()">✕</button>
            </div>
            <div class="qimg-current-source-info" id="qimg-current-source-info">
                <span>📡 Ảnh hiện tại đang lấy từ:</span> <b>${escHtml(curInfo.label)}</b> <small>(Chế độ: ${escHtml(curInfo.modeText)})</small>
            </div>
            <div class="qimg-src-list">${rowsHtml}</div>
            <div class="qimg-pop-actions-row">
                <button type="button" class="qimg-refresh-btn" id="btn-qimg-refresh-inside"
                        onclick="window.QImgHelper.refreshQuestionImage('${safeQId}', '${safeCtx}', this)"
                        title="Tải lại / làm mới hình ảnh của câu hỏi này">
                    🔄 Làm mới ảnh
                </button>
            </div>
            <div class="qimg-autosave-note">💡 Chọn xong tự động lưu ngay vào đề thi!</div>
        `;
    }

    function toggleSourcePicker(anchorEl, rawQId, ctx = "exam", event = null) {
        if (event) { event.preventDefault(); event.stopPropagation(); }
        const q = findQuestionByContext(rawQId, ctx);
        if (!q) return;

        const pop = ensureFloatingPopover();
        if (pop.classList.contains("show") && _activePopoverCtx &&
            _activePopoverCtx.type === "source" && _activePopoverCtx.qId === String(rawQId) && _activePopoverCtx.ctx === ctx) {
            closePopover();
            return;
        }

        pop.innerHTML = renderSourcePickerInnerHtml(q, rawQId, ctx);
        pop.classList.add("show");
        _activePopoverCtx = { type: "source", qId: String(rawQId), ctx, anchorEl };
        positionPopoverNearAnchor(pop, anchorEl);
    }

    function refreshOpenSourcePickerIfMatches(rawQId, ctx = "qbank") {
        const pop = document.getElementById("qimg-floating-popover");
        if (!pop || !pop.classList.contains("show") || !_activePopoverCtx || _activePopoverCtx.type !== "source") return;
        const cleanTarget = String(rawQId || "").replace(/^(?:rev_|orig_|img-display-)/, "");
        const cleanActive = String(_activePopoverCtx.qId || "").replace(/^(?:rev_|orig_|img-display-)/, "");
        if (cleanTarget !== cleanActive) return;

        const activeCtx = _activePopoverCtx.ctx || ctx;
        const q = findQuestionByContext(_activePopoverCtx.qId, activeCtx);
        if (!q) return;
        pop.innerHTML = renderSourcePickerInnerHtml(q, _activePopoverCtx.qId, activeCtx);
        if (_activePopoverCtx.anchorEl && _activePopoverCtx.anchorEl.isConnected) {
            positionPopoverNearAnchor(pop, _activePopoverCtx.anchorEl);
        }
    }

    function getImgElementByContext(rawQId, ctx) {
        if (ctx === "exam") return document.getElementById(`img-display-${rawQId}`);
        if (ctx === "savedpreview") return document.getElementById(`qimg-savedpreview-el-${rawQId}`);
        if (ctx === "qbpreview") {
            const col3Pane = document.getElementById("qb-col3-preview-body");
            if (col3Pane && typeof window.isQbankCol3InlinePreviewActive === "function" && window.isQbankCol3InlinePreviewActive()) {
                const c3 = col3Pane.querySelector(`#qb-preview-qcard-${CSS.escape(String(rawQId))}`);
                if (c3) return c3.querySelector("img");
            }
            const card = document.getElementById(`qb-preview-qcard-${rawQId}`);
            return card ? card.querySelector("img") : null;
        }
        return document.getElementById(`qbank-img-el-${rawQId}`);
    }

    function selectQuestionImageSource(rawQId, sourceKey, ctx = "exam") {
        const q = findQuestionByContext(rawQId, ctx);
        if (!q) return;

        syncQuestionSourcesFields(q, getContextImageMap(ctx));
        q.preferredImageSource = sourceKey || "auto";

        const mapObj = getContextImageMap(ctx);
        const plan = resolveDisplayPlan(q, mapObj);
        const newUrl = plan.primaryUrl;

        if (newUrl) {
            q.imageUrl = newUrl;
            if (q.imageKey && mapObj) mapObj[q.imageKey] = newUrl;
        }

        const imgEl = getImgElementByContext(rawQId, ctx);
        if (imgEl && newUrl) {
            const box = imgEl.parentElement && imgEl.parentElement.querySelector(".img-recovery-box");
            if (box) box.remove();
            delete imgEl.dataset.qimgTriedUrls;
            delete imgEl.dataset.gasTried;
            if (sourceKey === "drive") imgEl.dataset.imgSourceOverride = "D";
            else delete imgEl.dataset.imgSourceOverride;

            imgEl.style.display = "inline-block";
            imgEl.src = newUrl;
            syncBadgeAfterSrcChange(imgEl, rawQId, ctx);
            armFailoverWatchdog(imgEl, q, { ctx, qId: rawQId, imageMap: mapObj });
        }

        const btnEl = document.getElementById(`btn-qimg-source-${ctx}-${rawQId}`);
        if (btnEl) {
            btnEl.classList.toggle("is-fixed-source", plan.isFixed);
            btnEl.innerHTML = `${escHtml(getSourceButtonLabel(q, mapObj))} ▾`;
        }

        closePopover();
        scheduleAutoPersistQuestionSettings(q, ctx, "source");
    }

    async function refreshQuestionImage(rawQId, ctx = "exam", btnEl = null) {
        const q = findQuestionByContext(rawQId, ctx);
        const imgEl = getImgElementByContext(rawQId, ctx);
        if (!q) return;

        const btn = btnEl || document.getElementById("btn-qimg-refresh-inside");
        if (btn) {
            btn.disabled = true;
            btn.classList.remove("is-done");
            btn.textContent = "⏳ Đang làm mới ảnh...";
        }

        if (imgEl) {
            const box = imgEl.parentElement && imgEl.parentElement.querySelector(".img-recovery-box");
            if (box) box.remove();
            delete imgEl.dataset.qimgTriedUrls;
            delete imgEl.dataset.gasTried;
            delete imgEl.dataset.imgSourceOverride;
        }

        const mapObj = getContextImageMap(ctx);
        const plan = resolveDisplayPlan(q, mapObj);

        try {
            if ((ctx === "qbank" || ctx === "qbpreview") && (!plan.isFixed || plan.preferredSource === "drive") && typeof window.reloadQBankImg === "function") {
                await window.reloadQBankImg(rawQId);
            } else if (plan.isFixed && plan.preferredSource !== "drive") {
                if (imgEl && plan.primaryUrl) {
                    imgEl.style.display = "inline-block";
                    const sep = plan.primaryUrl.includes("?") ? "&" : "?";
                    imgEl.src = `${plan.primaryUrl}${sep}_r=${Date.now()}`;
                }
            } else if ((!plan.isFixed || plan.preferredSource === "drive") && plan.sources.hasDriveRef && typeof window.reloadQuestionImageAction === "function") {
                const res = await window.reloadQuestionImageAction(q, {
                    replacePrimaryWithDrive: false,
                    onSuccess: (info) => {
                        if (imgEl && info && info.displaySrc) {
                            imgEl.style.display = "inline-block";
                            imgEl.src = info.displaySrc;
                            if (info.fromDrive) imgEl.dataset.imgSourceOverride = "D";
                            syncBadgeAfterSrcChange(imgEl, rawQId, ctx);
                        }
                    }
                });
                if (!res || !res.ok) {
                    retryCurrentSource(rawQId, ctx);
                }
            } else {
                retryCurrentSource(rawQId, ctx);
            }
        } catch (e) {
            retryCurrentSource(rawQId, ctx);
        }

        updateSourcePickerCurrentInfoInDOM(rawQId, ctx);
        if (btn && btn.isConnected) {
            btn.disabled = false;
            btn.classList.add("is-done");
            btn.textContent = "✅ Đã làm mới ảnh!";
            setTimeout(() => {
                if (btn && btn.isConnected) {
                    btn.classList.remove("is-done");
                    btn.textContent = "🔄 Làm mới ảnh";
                }
            }, 2200);
        }
    }

    function toggleZoomPopover(anchorEl, rawQId, ctx = "exam", event = null) {
        if (event) { event.preventDefault(); event.stopPropagation(); }
        const q = findQuestionByContext(rawQId, ctx);
        if (!q) return;

        const pop = ensureFloatingPopover();
        if (pop.classList.contains("show") && _activePopoverCtx &&
            _activePopoverCtx.type === "zoom" && _activePopoverCtx.qId === String(rawQId) && _activePopoverCtx.ctx === ctx) {
            closePopover();
            return;
        }

        const curZoom = clampZoom(q.imageZoom);
        const safeQId = escJs(rawQId);
        const safeCtx = escJs(ctx);
        const presets = [50, 75, 100, 125, 150];

        pop.innerHTML = `
            <div class="qimg-pop-head">
                <span>🔍 CHỈNH KÍCH THƯỚC HÌNH (${curZoom}%)</span>
                <button type="button" class="qimg-pop-close" onclick="window.QImgHelper.closePopover()">✕</button>
            </div>
            <div class="qimg-zoom-row">
                <button type="button" class="qimg-zoom-step" onclick="window.QImgHelper.adjustZoom('${safeQId}', -10, '${safeCtx}')">−</button>
                <input type="range" class="qimg-zoom-slider" id="qimg-zoom-slider-active" min="${ZOOM_MIN}" max="${ZOOM_MAX}" step="5" value="${curZoom}"
                       oninput="window.QImgHelper.setQuestionZoom('${safeQId}', this.value, '${safeCtx}')">
                <button type="button" class="qimg-zoom-step" onclick="window.QImgHelper.adjustZoom('${safeQId}', 10, '${safeCtx}')">+</button>
            </div>
            <div class="qimg-zoom-presets">
                ${presets.map(p => `<button type="button" class="qimg-zoom-preset ${curZoom === p ? "is-active" : ""}" data-preset="${p}" onclick="window.QImgHelper.setQuestionZoom('${safeQId}', ${p}, '${safeCtx}')">${p}%</button>`).join("")}
            </div>
            <div class="qimg-autosave-note" id="qimg-zoom-save-status">✅ Đã tự động lưu ở mức ${curZoom}%</div>
        `;
        pop.classList.add("show");
        _activePopoverCtx = { type: "zoom", qId: String(rawQId), ctx };
        positionPopoverNearAnchor(pop, anchorEl);
    }

    function adjustZoom(rawQId, delta, ctx = "exam") {
        const q = findQuestionByContext(rawQId, ctx);
        if (!q) return;
        const next = clampZoom(clampZoom(q.imageZoom) + delta);
        setQuestionZoom(rawQId, next, ctx);
    }

    function syncSingleQuestionZoomToMidEdit(q) {
        if (!q) return;
        if (typeof qbankMidEditState !== "undefined" && Array.isArray(qbankMidEditState.questions)) {
            const qInMid = qbankMidEditState.questions.find(x => x && String(x.id) === String(q.id));
            if (qInMid && qInMid !== q) {
                qInMid.imageZoom = clampZoom(q.imageZoom);
                if (q.preferredImageSource) qInMid.preferredImageSource = q.preferredImageSource;
                if (q.imageSources) qInMid.imageSources = { ...q.imageSources };
                if (q.imageLockId) qInMid.imageLockId = q.imageLockId;
                if (q.imageBoundQId) qInMid.imageBoundQId = q.imageBoundQId;
                if (q.imageBoundMatrixId) qInMid.imageBoundMatrixId = q.imageBoundMatrixId;
                qInMid._imgLocked = true;
            }
        }
    }

    function setQuestionZoom(rawQId, rawVal, ctx = "exam") {
        const q = findQuestionByContext(rawQId, ctx);
        if (!q) return;
        const z = clampZoom(rawVal);
        q.imageZoom = z;
        syncSingleQuestionZoomToMidEdit(q);

        const imgEl = getImgElementByContext(rawQId, ctx);
        if (imgEl) applyZoomToImg(imgEl, z);

        const lbl = document.getElementById(`lbl-qimg-zoom-${ctx}-${rawQId}`);
        if (lbl) lbl.textContent = `${z}%`;

        if (ctx === "qbank" || ctx === "qbpreview") {
            const otherCtx = ctx === "qbank" ? "qbpreview" : "qbank";
            const otherImg = getImgElementByContext(rawQId, otherCtx);
            if (otherImg) applyZoomToImg(otherImg, z);
            const otherLbl = document.getElementById(`lbl-qimg-zoom-${otherCtx}-${rawQId}`);
            if (otherLbl) otherLbl.textContent = `${z}%`;
            updateGlobalQbankZoomButtonLabel();
        }

        const slider = document.getElementById("qimg-zoom-slider-active");
        if (slider && String(slider.value) !== String(z)) slider.value = String(z);

        const pop = document.getElementById("qimg-floating-popover");
        if (pop && pop.classList.contains("show")) {
            const headSpan = pop.querySelector(".qimg-pop-head span");
            if (headSpan) headSpan.textContent = `🔍 CHỈNH KÍCH THƯỚC HÌNH (${z}%)`;
            pop.querySelectorAll(".qimg-zoom-preset").forEach(b => {
                b.classList.toggle("is-active", parseInt(b.dataset.preset, 10) === z);
            });
            const statusNote = document.getElementById("qimg-zoom-save-status");
            if (statusNote) statusNote.textContent = `⏳ Đang tự động lưu mức ${z}%...`;
        }

        scheduleAutoPersistQuestionSettings(q, ctx, "zoom");
    }

    function scheduleAutoPersistQuestionSettings(q, ctx, kind) {
        const key = `${ctx}_${q.id}_${kind}`;
        const timerMap = kind === "zoom" ? _zoomSaveTimers : _sourceSaveTimers;
        if (timerMap.has(key)) clearTimeout(timerMap.get(key));

        const delayMs = kind === "zoom" ? 380 : 60;
        const t = setTimeout(async () => {
            timerMap.delete(key);
            await persistQuestionSettingsNow(q, ctx);
            const statusNote = document.getElementById("qimg-zoom-save-status");
            if (statusNote && _activePopoverCtx && _activePopoverCtx.type !== "global_zoom") {
                statusNote.textContent = `✅ Đã tự động lưu mức ${clampZoom(q.imageZoom)}%`;
            }
        }, delayMs);
        timerMap.set(key, t);
    }

    async function persistQuestionSettingsNow(q, ctx) {
        if (!q) return;
        if (ctx === "exam") {
            const urlParams = new URLSearchParams(window.location.search);
            const quizId = urlParams.get("id") || (typeof examData !== "undefined" && examData && examData.id);

            if (window.ORIGINAL_EXAM_DATA && Array.isArray(window.ORIGINAL_EXAM_DATA.questions)) {
                const origQ = window.ORIGINAL_EXAM_DATA.questions.find(x => x && String(x.id) === String(q.id));
                if (origQ) {
                    origQ.preferredImageSource = q.preferredImageSource;
                    origQ.imageZoom = q.imageZoom;
                    origQ.imageUrl = q.imageUrl;
                    if (q.imageSources) origQ.imageSources = { ...q.imageSources };
                }
            }
            if (quizId && typeof safeLocal !== "undefined") {
                safeLocal.removeItem(`exam_quiz_cache_${quizId}`);
            }

            if (quizId && isAdminInCurrentContext("exam")) {
                const client = (typeof getSupabaseClient === "function") ? getSupabaseClient() : (window.supabaseClient || null);
                if (client) {
                    try {
                        const { data: cur } = await client.from("quizzes").select("questions, images").eq("id", quizId).single();
                        if (cur && Array.isArray(cur.questions)) {
                            const updatedQ = [...cur.questions];
                            const updatedImgs = { ...(cur.images || {}) };
                            const idx = updatedQ.findIndex(x => x && String(x.id) === String(q.id));
                            if (idx !== -1) {
                                updatedQ[idx].preferredImageSource = q.preferredImageSource || "auto";
                                updatedQ[idx].imageZoom = clampZoom(q.imageZoom);
                                if (q.imageUrl) updatedQ[idx].imageUrl = q.imageUrl;
                                if (q.imageSources) updatedQ[idx].imageSources = { ...q.imageSources };
                                if (q.imageLockId) updatedQ[idx].imageLockId = q.imageLockId;
                                updatedQ[idx]._imgLocked = true;
                                if (updatedQ[idx].imageKey && q.imageUrl) {
                                    updatedImgs[updatedQ[idx].imageKey] = q.imageUrl;
                                }
                                await client.from("quizzes").update({ questions: updatedQ, images: updatedImgs }).eq("id", quizId);
                            }
                        }
                    } catch (e) {
                        console.warn("Lỗi tự lưu cài đặt ảnh câu hỏi:", e);
                    }
                }
            }
            return;
        }

        if (ctx === "savedpreview") {
            if (typeof qbankState !== "undefined" && Array.isArray(qbankState.savedExams)) {
                try {
                    localStorage.setItem("qbank_saved_exams", JSON.stringify(qbankState.savedExams));
                } catch (e) {}
                const client = (typeof getSupabaseClient === "function") ? getSupabaseClient() : (window.supabaseClient || null);
                if (client) {
                    try {
                        await client.from("app_key_values").upsert({
                            key: "qbank_saved_exams",
                            value: qbankState.savedExams
                        }, { onConflict: "key" });
                    } catch (e) {}
                }
            }
            return;
        }

        if (typeof qbankState !== "undefined") {
            syncSingleQuestionZoomToMidEdit(q);
            if (typeof syncDriveMetadataToAllActiveStores === "function") {
                syncDriveMetadataToAllActiveStores(q.id, q);
            }
            if (typeof saveQbankDraftState === "function") {
                saveQbankDraftState(false);
            }
        }
    }

    function retryCurrentSource(rawQId, ctx = "exam") {
        const q = findQuestionByContext(rawQId, ctx);
        const imgEl = getImgElementByContext(rawQId, ctx);
        if (!q || !imgEl) return;
        const box = imgEl.parentElement && imgEl.parentElement.querySelector(".img-recovery-box");
        if (box) box.remove();
        delete imgEl.dataset.qimgTriedUrls;
        delete imgEl.dataset.gasTried;
        delete imgEl.dataset.imgSourceOverride;
        const plan = resolveDisplayPlan(q, getContextImageMap(ctx));
        if (plan.primaryUrl) {
            imgEl.style.display = "inline-block";
            const sep = plan.primaryUrl.includes("?") ? "&" : "?";
            imgEl.src = `${plan.primaryUrl}${sep}_r=${Date.now()}`;
            armFailoverWatchdog(imgEl, q, { ctx, qId: rawQId, imageMap: getContextImageMap(ctx) });
        }
    }

    // =========================================================
    // NÚT ZOOM ẢNH TỔNG Ở THANH CHỨC NĂNG TRÊN CÙNG CỘT GIỮA QBANK
    // =========================================================
    function getAllQbankImageQuestions() {
        const list = [];
        const seenIds = new Set();
        if (typeof qbankState === "undefined") return list;
        const map = qbankState.imagesMap || {};

        const checkAndPush = (q) => {
            if (!q || !q.id) return;
            const idKey = String(q.id);
            if (seenIds.has(idKey)) return;

            let hasImg = fastCheckQuestionHasImage(q, map);
            if (!hasImg && typeof window.resolveQbankImageUrl === "function") {
                const resolved = window.resolveQbankImageUrl(q, map);
                if (resolved && isValidImageUrl(resolved)) hasImg = true;
            }
            if (hasImg) {
                seenIds.add(idKey);
                list.push(q);
            }
        };

        const rawQ = qbankState.rawQuestions || [];
        for (let i = 0; i < rawQ.length; i++) checkAndPush(rawQ[i]);
        if (qbankState.editingSavedExam && Array.isArray(qbankState.editingSavedExam.orphanQuestions)) {
            qbankState.editingSavedExam.orphanQuestions.forEach(checkAndPush);
        }
        return list;
    }

    function ensureGlobalQbankZoomButtonInDOM() {
        const toolsRow = document.querySelector("#qbank-col-mid .qbank-tools-row");
        if (!toolsRow) return null;

        let btn = document.getElementById("btn-qbank-global-zoom");
        if (!btn) {
            btn = document.createElement("button");
            btn.type = "button";
            btn.id = "btn-qbank-global-zoom";
            btn.className = "btn-qbank";
            btn.style.cssText = "background:#f0fdf4; color:#15803d; border:1.2px solid #86efac;";
            btn.title = "Điều chỉnh kích thước Zoom đồng loạt cho 100% tất cả các câu có ảnh trong Ngân hàng câu hỏi";
            btn.innerHTML = `<span>🔍</span> <span id="lbl-qbank-global-zoom">Zoom ảnh</span>`;
            btn.onclick = (ev) => toggleGlobalQbankZoomPopover(btn, ev);

            const editPageBtn = document.getElementById("btn-qbank-edit-page");
            if (editPageBtn && editPageBtn.parentNode === toolsRow) {
                toolsRow.insertBefore(btn, editPageBtn);
            } else {
                toolsRow.appendChild(btn);
            }
        }
        return btn;
    }

    function getGlobalZoomSummary() {
        if (typeof qbankState === "undefined") {
            return { count: 0, uniformZoom: 100, isMixed: false, currentVal: 100 };
        }
        const map = qbankState.imagesMap || {};
        const rawQ = qbankState.rawQuestions || [];
        let count = 0;
        let firstZoom = null;
        let isMixed = false;

        const inspect = (q) => {
            if (!q || !q.id) return;
            if (!fastCheckQuestionHasImage(q, map)) return;
            count++;
            const z = clampZoom(q.imageZoom);
            if (firstZoom === null) firstZoom = z;
            else if (z !== firstZoom) isMixed = true;
        };

        for (let i = 0; i < rawQ.length; i++) inspect(rawQ[i]);
        if (qbankState.editingSavedExam && Array.isArray(qbankState.editingSavedExam.orphanQuestions)) {
            qbankState.editingSavedExam.orphanQuestions.forEach(inspect);
        }

        if (count === 0) {
            return { count: 0, uniformZoom: 100, isMixed: false, currentVal: 100 };
        }
        return {
            count,
            uniformZoom: isMixed ? null : firstZoom,
            isMixed,
            currentVal: isMixed ? 100 : firstZoom
        };
    }

    function updateGlobalQbankZoomButtonLabel() {
        const lbl = document.getElementById("lbl-qbank-global-zoom");
        if (!lbl) return;
        const info = getGlobalZoomSummary();
        if (info.count === 0) {
            lbl.textContent = "Zoom ảnh";
        } else if (info.isMixed) {
            lbl.textContent = "Zoom ảnh (Nhiều cỡ)";
        } else {
            lbl.textContent = `Zoom ảnh: ${info.uniformZoom}%`;
        }
    }

    function toggleGlobalQbankZoomPopover(anchorEl, event = null) {
        if (event) { event.preventDefault(); event.stopPropagation(); }

        const imgQuestions = getAllQbankImageQuestions();
        if (imgQuestions.length === 0) {
            if (typeof showQbankToast === "function") {
                showQbankToast("ℹ️ Hiện chưa có câu hỏi nào có ảnh trong Ngân hàng câu hỏi!", "info");
            } else {
                alert("ℹ️ Hiện chưa có câu hỏi nào có ảnh trong Ngân hàng câu hỏi!");
            }
            return;
        }

        const pop = ensureFloatingPopover();
        if (pop.classList.contains("show") && _activePopoverCtx && _activePopoverCtx.type === "global_zoom") {
            closePopover();
            return;
        }

        const summary = getGlobalZoomSummary();
        const curZoom = summary.currentVal;
        const presets = [50, 75, 100, 125, 150];
        const statusHeadline = summary.isMixed
            ? `🔍 ZOOM TOÀN BỘ ẢNH (${imgQuestions.length} câu • Đang nhiều cỡ)`
            : `🔍 ZOOM TOÀN BỘ ẢNH (${imgQuestions.length} câu: ${curZoom}%)`;

        pop.innerHTML = `
            <div class="qimg-pop-head">
                <span id="qimg-global-zoom-head-title">${escHtml(statusHeadline)}</span>
                <button type="button" class="qimg-pop-close" onclick="window.QImgHelper.closePopover()">✕</button>
            </div>
            <div class="qimg-zoom-row">
                <button type="button" class="qimg-zoom-step" onclick="window.QImgHelper.adjustGlobalQbankZoom(-10)">−</button>
                <input type="range" class="qimg-zoom-slider" id="qimg-zoom-slider-active" min="${ZOOM_MIN}" max="${ZOOM_MAX}" step="5" value="${curZoom}"
                       oninput="window.QImgHelper.setGlobalQbankZoom(this.value)">
                <button type="button" class="qimg-zoom-step" onclick="window.QImgHelper.adjustGlobalQbankZoom(10)">+</button>
            </div>
            <div class="qimg-zoom-presets">
                ${presets.map(p => `<button type="button" class="qimg-zoom-preset ${(!summary.isMixed && curZoom === p) ? "is-active" : ""}" data-preset="${p}" onclick="window.QImgHelper.setGlobalQbankZoom(${p})">${p}%</button>`).join("")}
            </div>
            <div class="qimg-autosave-note" id="qimg-zoom-save-status">✅ Điều chỉnh 100% (${imgQuestions.length}) câu có ảnh trong ngân hàng &amp; tự động lưu</div>
        `;
        pop.classList.add("show");
        _activePopoverCtx = { type: "global_zoom" };
        positionPopoverNearAnchor(pop, anchorEl);
    }

    function adjustGlobalQbankZoom(delta) {
        const slider = document.getElementById("qimg-zoom-slider-active");
        const base = slider ? clampZoom(slider.value) : getGlobalZoomSummary().currentVal;
        setGlobalQbankZoom(clampZoom(base + delta));
    }

    async function flushGlobalZoomSave() {
        if (_globalZoomSaveTimer) {
            clearTimeout(_globalZoomSaveTimer);
            _globalZoomSaveTimer = null;
        }
        if (!_globalZoomPendingSave) return;
        _globalZoomPendingSave = false;
        if (typeof saveQbankDraftState === "function") {
            await saveQbankDraftState(false);
        }
        if (typeof syncQbankDraftToCloud === "function") {
            try { await syncQbankDraftToCloud(); } catch (e) {}
        }
    }

    function setGlobalQbankZoom(rawVal) {
        const z = clampZoom(rawVal);
        const imgQuestions = getAllQbankImageQuestions();
        if (imgQuestions.length === 0) return;

        const map = (typeof qbankState !== "undefined" && qbankState.imagesMap) ? qbankState.imagesMap : {};
        const updatedIdSet = new Set();

        imgQuestions.forEach(q => {
            if (!q.imageUrl && typeof window.resolveQbankImageUrl === "function") {
                const resolved = window.resolveQbankImageUrl(q, map);
                if (resolved && isValidImageUrl(resolved)) {
                    q.imageUrl = resolved;
                }
            }
            q.imageZoom = z;
            syncQuestionSourcesFields(q, map);
            updatedIdSet.add(String(q.id));
        });

        if (typeof qbankMidEditState !== "undefined" && Array.isArray(qbankMidEditState.questions)) {
            qbankMidEditState.questions.forEach(mq => {
                if (!mq) return;
                if (updatedIdSet.has(String(mq.id)) || mq.imageUrl || (mq.imageKey && map[mq.imageKey])) {
                    mq.imageZoom = z;
                    syncQuestionSourcesFields(mq, qbankMidEditState.images || map);
                }
            });
        }

        updatedIdSet.forEach(idStr => {
            ["qbank", "qbpreview"].forEach(ctxName => {
                const imgEl = getImgElementByContext(idStr, ctxName);
                if (imgEl) applyZoomToImg(imgEl, z);
                const lbl = document.getElementById(`lbl-qimg-zoom-${ctxName}-${idStr}`);
                if (lbl) lbl.textContent = `${z}%`;
            });
        });

        const midList = document.getElementById("qbank-questions-list");
        if (midList && typeof qbankMidEditState !== "undefined" && qbankMidEditState.isActive) {
            midList.querySelectorAll("img").forEach(imgEl => {
                if (imgEl.id && !imgEl.id.startsWith("qbank-img-el-")) {
                    applyZoomToImg(imgEl, z);
                }
            });
        }

        updateGlobalQbankZoomButtonLabel();

        const slider = document.getElementById("qimg-zoom-slider-active");
        if (slider && String(slider.value) !== String(z)) slider.value = String(z);

        const pop = document.getElementById("qimg-floating-popover");
        if (pop && pop.classList.contains("show")) {
            const headSpan = document.getElementById("qimg-global-zoom-head-title") || pop.querySelector(".qimg-pop-head span");
            if (headSpan) headSpan.textContent = `🔍 ZOOM TOÀN BỘ ẢNH (${imgQuestions.length} câu: ${z}%)`;
            pop.querySelectorAll(".qimg-zoom-preset").forEach(b => {
                b.classList.toggle("is-active", parseInt(b.dataset.preset, 10) === z);
            });
            const statusNote = document.getElementById("qimg-zoom-save-status");
            if (statusNote) statusNote.textContent = `⏳ Đang tự động lưu mức ${z}% cho ${imgQuestions.length} câu...`;
        }

        _globalZoomPendingSave = true;
        if (_globalZoomSaveTimer) clearTimeout(_globalZoomSaveTimer);
        _globalZoomSaveTimer = setTimeout(async () => {
            _globalZoomSaveTimer = null;
            _globalZoomPendingSave = false;
            if (typeof saveQbankDraftState === "function") {
                await saveQbankDraftState(false);
            }
            const statusNote = document.getElementById("qimg-zoom-save-status");
            if (statusNote && _activePopoverCtx && _activePopoverCtx.type === "global_zoom") {
                statusNote.textContent = `✅ Đã tự động lưu mức ${z}% cho toàn bộ ${imgQuestions.length} câu có ảnh!`;
            }
        }, 420);
    }

    function enhanceQbankRenderedContainer(container, ctx = "qbank") {
        if (!container || typeof qbankState === "undefined") return;
        const prefix = ctx === "qbpreview" ? "qb-preview-qcard-" : "qbank-card-";
        const cards = container.querySelectorAll(`[id^="${prefix}"]`);

        cards.forEach(card => {
            const rawQId = card.id.slice(prefix.length);
            const q = findQuestionByContext(rawQId, ctx);
            if (!q) return;

            if (!fastCheckQuestionHasImage(q, qbankState.imagesMap)) return;

            const sources = syncQuestionSourcesFields(q, qbankState.imagesMap);
            const imgEl = card.querySelector(ctx === "qbpreview" ? "img" : `#qbank-img-el-${CSS.escape(rawQId)}`);
            if (!imgEl || !sources) return;

            const plan = resolveDisplayPlan(q, qbankState.imagesMap);
            if (plan.primaryUrl && imgEl.getAttribute("src") !== plan.primaryUrl && !/^data:/i.test(imgEl.getAttribute("src") || "")) {
                delete imgEl.dataset.qimgTriedUrls;
                delete imgEl.dataset.gasTried;
                delete imgEl.dataset.imgSourceOverride;
                imgEl.src = plan.primaryUrl;
            }
            applyZoomToImg(imgEl, q.imageZoom || 100);
            imgEl.onload = () => onImgLoaded(imgEl, rawQId, ctx);
            imgEl.onerror = () => handleImgError(imgEl, q, { ctx, qId: rawQId, imageMap: qbankState.imagesMap });
            armFailoverWatchdog(imgEl, q, { ctx, qId: rawQId, imageMap: qbankState.imagesMap });

            const zoneId = `${ctx === "qbpreview" ? "zone-qbpreview-" : "zone-qbank-"}${rawQId}`;
            const zone = container.querySelector(`#${CSS.escape(zoneId)}`) || document.getElementById(zoneId);
            if (zone && !zone.querySelector(`#btn-qimg-source-${CSS.escape(ctx)}-${CSS.escape(rawQId)}`)) {
                const zoomPct = clampZoom(q.imageZoom);
                const safeCtx = escJs(ctx);

                const srcBtn = document.createElement("button");
                srcBtn.type = "button";
                srcBtn.id = `btn-qimg-source-${ctx}-${rawQId}`;
                srcBtn.className = `btn-qbank-img ${plan.isFixed ? "is-fixed-source" : ""}`;
                srcBtn.style.cssText = plan.isFixed
                    ? "background:#fef3c7; color:#92400e; border:1px solid #f59e0b;"
                    : "background:#eff6ff; color:#1d4ed8; border:1px solid #93c5fd;";
                srcBtn.innerHTML = `${escHtml(getSourceButtonLabel(q, qbankState.imagesMap))} ▾`;
                srcBtn.onclick = (ev) => toggleSourcePicker(srcBtn, rawQId, ctx, ev);

                const zoomBtn = document.createElement("button");
                zoomBtn.type = "button";
                zoomBtn.id = `btn-qimg-zoom-${ctx}-${rawQId}`;
                zoomBtn.className = "btn-qbank-img";
                zoomBtn.style.cssText = "background:#f0fdf4; color:#15803d; border:1px solid #86efac;";
                zoomBtn.innerHTML = `🔍 Zoom: <span id="lbl-qimg-zoom-${safeCtx}-${escHtml(rawQId)}">${zoomPct}%</span>`;
                zoomBtn.onclick = (ev) => toggleZoomPopover(zoomBtn, rawQId, ctx, ev);

                const statusSpan = zone.querySelector(`#status-${CSS.escape(ctx)}-${CSS.escape(rawQId)}`) || document.getElementById(`status-${ctx}-${rawQId}`);
                if (statusSpan && statusSpan.parentNode === zone) {
                    zone.insertBefore(srcBtn, statusSpan);
                    zone.insertBefore(zoomBtn, statusSpan);
                } else {
                    zone.appendChild(srcBtn);
                    zone.appendChild(zoomBtn);
                }
            } else if (zone) {
                const lbl = zone.querySelector(`#lbl-qimg-zoom-${CSS.escape(ctx)}-${CSS.escape(rawQId)}`) || document.getElementById(`lbl-qimg-zoom-${ctx}-${rawQId}`);
                if (lbl) lbl.textContent = `${clampZoom(q.imageZoom)}%`;
                const srcBtn = zone.querySelector(`#btn-qimg-source-${CSS.escape(ctx)}-${CSS.escape(rawQId)}`) || document.getElementById(`btn-qimg-source-${ctx}-${rawQId}`);
                if (srcBtn) {
                    srcBtn.classList.toggle("is-fixed-source", plan.isFixed);
                    srcBtn.innerHTML = `${escHtml(getSourceButtonLabel(q, qbankState.imagesMap))} ▾`;
                }
            }
        });
    }

    function enhanceSavedExamPreviewModal(examId) {
        if (typeof qbankState === "undefined" || !Array.isArray(qbankState.savedExams)) return;
        const exam = qbankState.savedExams.find(e => e && String(e.id) === String(examId));
        const body = document.getElementById("qbank-preview-body");
        if (!exam || !body || !Array.isArray(exam.questions)) return;

        window._qimgActiveSavedExamId = String(exam.id);
        const cards = Array.from(body.children);
        const examImages = exam.images || {};

        cards.forEach((card, idx) => {
            const q = exam.questions[idx];
            if (!q) return;
            const imgEl = card.querySelector("img");
            if (!imgEl) return;

            const sources = syncQuestionSourcesFields(q, examImages);
            if (!sources) return;

            imgEl.id = `qimg-savedpreview-el-${idx}`;
            imgEl.removeAttribute("style");
            imgEl.style.borderRadius = "8px";
            imgEl.style.border = "1px solid #cbd5e1";

            const plan = resolveDisplayPlan(q, examImages);
            if (plan.primaryUrl && imgEl.getAttribute("src") !== plan.primaryUrl && !/^data:/i.test(imgEl.getAttribute("src") || "")) {
                imgEl.src = plan.primaryUrl;
            }
            applyZoomToImg(imgEl, q.imageZoom || 100);
            imgEl.onload = () => onImgLoaded(imgEl, String(idx), "savedpreview");
            imgEl.onerror = () => handleImgError(imgEl, q, { ctx: "savedpreview", qId: String(idx), imageMap: examImages });
            armFailoverWatchdog(imgEl, q, { ctx: "savedpreview", qId: String(idx), imageMap: examImages });

            const imgParent = imgEl.parentElement;
            if (imgParent && !document.getElementById(`qimg-tools-savedpreview-${idx}`)) {
                const toolsHtml = buildToolButtonsHtml(q, String(idx), "savedpreview", examImages);
                if (toolsHtml) {
                    const wrap = document.createElement("div");
                    wrap.style.cssText = "text-align:center; width:100%;";
                    wrap.innerHTML = toolsHtml;
                    imgParent.insertAdjacentElement("afterend", wrap);
                }
            }
        });
    }

    function installQbankSafetyHooks() {
        injectHelperStyles();

        if (typeof window.openQbankCreatorModal === "function" && !window.openQbankCreatorModal._hasQImgHelperHook) {
            const origOpenCreator = window.openQbankCreatorModal;
            const wrapped = async function(...args) {
                const res = await origOpenCreator.apply(this, args);
                ensureGlobalQbankZoomButtonInDOM();
                updateGlobalQbankZoomButtonLabel();
                return res;
            };
            wrapped._hasQImgHelperHook = true;
            window.openQbankCreatorModal = wrapped;
        }

        if (typeof window.closeQbankCreatorModal === "function" && !window.closeQbankCreatorModal._hasQImgHelperHook) {
            const origCloseCreator = window.closeQbankCreatorModal;
            const wrapped = function(...args) {
                closePopover();
                flushGlobalZoomSave();
                return origCloseCreator.apply(this, args);
            };
            wrapped._hasQImgHelperHook = true;
            window.closeQbankCreatorModal = wrapped;
        }

        if (typeof window.renderQbankQuestions === "function" && !window.renderQbankQuestions._hasQImgHelperHook) {
            const origRender = window.renderQbankQuestions;
            const wrapped = function(...args) {
                const res = origRender.apply(this, args);
                ensureGlobalQbankZoomButtonInDOM();
                updateGlobalQbankZoomButtonLabel();
                const listEl = document.getElementById("qbank-questions-list");
                if (listEl) enhanceQbankRenderedContainer(listEl, "qbank");
                return res;
            };
            wrapped._hasQImgHelperHook = true;
            window.renderQbankQuestions = wrapped;
        }

        if (typeof window.openQbankExamPreviewModal === "function" && !window.openQbankExamPreviewModal._hasQImgHelperHook) {
            const origOpen = window.openQbankExamPreviewModal;
            const wrapped = function(...args) {
                const res = origOpen.apply(this, args);
                const body = document.getElementById("qb-preview-modal-body");
                if (body) enhanceQbankRenderedContainer(body, "qbpreview");
                return res;
            };
            wrapped._hasQImgHelperHook = true;
            window.openQbankExamPreviewModal = wrapped;
        }

        if (typeof window.refreshQbankExamPreviewModalIfOpen === "function" && !window.refreshQbankExamPreviewModalIfOpen._hasQImgHelperHook) {
            const origRef = window.refreshQbankExamPreviewModalIfOpen;
            const wrapped = function(...args) {
                const res = origRef.apply(this, args);
                const body = document.getElementById("qb-preview-modal-body");
                if (body && body.children.length > 0) enhanceQbankRenderedContainer(body, "qbpreview");
                const col3Body = document.getElementById("qb-col3-preview-body");
                if (col3Body && col3Body.children.length > 0) enhanceQbankRenderedContainer(col3Body, "qbpreview");
                return res;
            };
            wrapped._hasQImgHelperHook = true;
            window.refreshQbankExamPreviewModalIfOpen = wrapped;
        }

        if (typeof window.previewSavedExam === "function" && !window.previewSavedExam._hasQImgHelperHook) {
            const origPreviewSaved = window.previewSavedExam;
            const wrapped = function(examId, ...rest) {
                const res = origPreviewSaved.apply(this, [examId, ...rest]);
                enhanceSavedExamPreviewModal(examId);
                return res;
            };
            wrapped._hasQImgHelperHook = true;
            window.previewSavedExam = wrapped;
        }

        if (typeof window.deleteQBankImg === "function" && !window.deleteQBankImg._hasQImgHelperHook) {
            const origDel = window.deleteQBankImg;
            const wrapped = function(qId, imgKey) {
                const q = (typeof qbankState !== "undefined" && Array.isArray(qbankState.rawQuestions))
                    ? qbankState.rawQuestions.find(x => x && String(x.id) === String(qId))
                    : null;
                const res = origDel.apply(this, arguments);
                if (q && !q.imageUrl) {
                    clearQuestionImageLock(q, typeof qbankState !== "undefined" ? qbankState.imagesMap : null);
                    if (typeof saveQbankDraftState === "function") saveQbankDraftState(false);
                }
                updateGlobalQbankZoomButtonLabel();
                return res;
            };
            wrapped._hasQImgHelperHook = true;
            window.deleteQBankImg = wrapped;
        }

        if (typeof window.applyBackupMetadataToQuestion === "function" && !window.applyBackupMetadataToQuestion._hasQImgHelperHook) {
            const origApplyBk = window.applyBackupMetadataToQuestion;
            const wrapped = function(q, imgKey, primaryUrl, driveRes, driveMeta) {
                const isReplacing = Boolean(q && q._isReplacingImage);
                const prevImgbb = (!isReplacing && q) ? (q.imageImgbbUrl || q.imageSources?.imgbb || "") : "";
                const prevCloud = (!isReplacing && q) ? (q.imageCloudinaryUrl || q.imageSources?.cloudinary || "") : "";
                const res = origApplyBk.apply(this, arguments);
                if (q) {
                    if (!isReplacing) {
                        if (prevImgbb && !q.imageImgbbUrl && (!primaryUrl || isValidImageUrl(primaryUrl))) q.imageImgbbUrl = prevImgbb;
                        if (prevCloud && !q.imageCloudinaryUrl) q.imageCloudinaryUrl = prevCloud;
                    }
                    lockQuestionImageIdentity(q, typeof qbankState !== "undefined" ? qbankState.imagesMap : null, { force: true });
                }
                return res;
            };
            wrapped._hasQImgHelperHook = true;
            window.applyBackupMetadataToQuestion = wrapped;
        }

        if (typeof window.normalizeQuestionForExamOutput === "function" && !window.normalizeQuestionForExamOutput._hasQImgHelperHook) {
            const origNorm = window.normalizeQuestionForExamOutput;
            const wrapped = function(rawQ, idx, imagesMap, ...rest) {
                const normQ = origNorm.apply(this, [rawQ, idx, imagesMap, ...rest]);
                if (normQ && typeof normQ === "object") {
                    const srcMap = (typeof qbankState !== "undefined" && qbankState && qbankState.imagesMap) ? qbankState.imagesMap : imagesMap;
                    ensureQuestionImageLock(rawQ || normQ, normQ, idx, srcMap, imagesMap);
                }
                return normQ;
            };
            wrapped._hasQImgHelperHook = true;
            window.normalizeQuestionForExamOutput = wrapped;
        }

        if (typeof window.applyRealtimeImageUpdate === "function" && !window.applyRealtimeImageUpdate._hasQImgHelperHook) {
            const origRtApply = window.applyRealtimeImageUpdate;
            const wrapped = function(syncData) {
                const res = origRtApply.apply(this, arguments);
                if (syncData && syncData.qId) {
                    const qId = syncData.qId;
                    const qObj = findQuestionByContext(qId, "exam");
                    if (qObj) {
                        const lbl = document.getElementById(`lbl-qimg-zoom-exam-${qId}`);
                        if (lbl) lbl.textContent = `${clampZoom(qObj.imageZoom)}%`;
                        const srcBtn = document.getElementById(`btn-qimg-source-exam-${qId}`);
                        if (srcBtn) {
                            const mapObj = getContextImageMap("exam");
                            const plan = resolveDisplayPlan(qObj, mapObj);
                            srcBtn.classList.toggle("is-fixed-source", plan.isFixed);
                            srcBtn.innerHTML = `${escHtml(getSourceButtonLabel(qObj, mapObj))} ▾`;
                        }
                    }
                }
                return res;
            };
            wrapped._hasQImgHelperHook = true;
            window.applyRealtimeImageUpdate = wrapped;
        }
    }

    document.addEventListener("click", (e) => {
        const pop = document.getElementById("qimg-floating-popover");
        if (pop && pop.classList.contains("show")) {
            if (
                !pop.contains(e.target) &&
                !e.target.closest(".qimg-action-btn") &&
                !e.target.closest('[id^="btn-qimg-"]') &&
                !e.target.closest("#btn-qbank-global-zoom")
            ) {
                closePopover();
            }
        }
    });

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", installQbankSafetyHooks);
    } else {
        installQbankSafetyHooks();
    }
    window.addEventListener("load", installQbankSafetyHooks);

    window.QImgHelper = {
        isValidImageUrl,
        isGenericShortImageKey,
        isMultiExamQbankQuestion,
        fastCheckQuestionHasImage,
        classifyUrl,
        extractDriveId,
        collectSources,
        syncQuestionSourcesFields,
        lockQuestionImageIdentity,
        ensureQuestionImageLock,
        cleanExamImagesPayload,
        clearQuestionImageLock,
        resolveDisplayPlan,
        getActualDisplayedSourceInfo,
        applyZoomToImg,
        armFailoverWatchdog,
        onImgLoaded,
        handleImgError,
        buildToolButtonsHtml,
        toggleSourcePicker,
        refreshOpenSourcePickerIfMatches,
        selectQuestionImageSource,
        refreshQuestionImage,
        toggleZoomPopover,
        adjustZoom,
        setQuestionZoom,
        retryCurrentSource,
        closePopover,
        enhanceQbankRenderedContainer,
        enhanceSavedExamPreviewModal,
        ensureGlobalQbankZoomButtonInDOM,
        updateGlobalQbankZoomButtonLabel,
        toggleGlobalQbankZoomPopover,
        adjustGlobalQbankZoom,
        setGlobalQbankZoom,
        getAllQbankImageQuestions,
        flushGlobalZoomSave,
        clampZoom
    };
})();
