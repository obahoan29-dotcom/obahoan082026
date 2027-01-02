// =========================================================
// FILE: portal-appearance-theme.js (FILE MỚI - NẠP LƯỜI CHỈ KHI ADMIN BẤM NÚT)
// CHỨC NĂNG:
// 1. Đổi ảnh nền Top Banner (gợi ý chuẩn 1200x220 px) & Avatar góc trên (256x256 px)
//    với bộ Cắt ảnh (Cropper kéo/zoom/Ctrl+V) + Overlay + Vị trí + Upload Cloudinary + Drive 5TB
// 2. Bộ chọn 5 Màu Giao Diện Siêu Đẹp đồng bộ bắt buộc cho 100% học sinh qua Supabase
// =========================================================

(function () {
    "use strict";

    const THEMES_META = [
        {
            id: "light",
            icon: "☀️",
            name: "Sáng Thanh Lịch",
            desc: "Nền sáng dịu nhẹ, chữ sắc nét, tối ưu đọc đề ban ngày.",
            previewBg: "linear-gradient(135deg, #f0f4f8 0%, #e2e8f0 100%)",
            previewBanner: "linear-gradient(135deg, #0f172a 0%, #1e293b 100%)",
            previewCard: "#ffffff",
            previewAccent: "#0284c7",
            previewText: "#0f172a"
        },
        {
            id: "dark",
            icon: "🌙",
            name: "Tối Hoàng Gia",
            desc: "Nền đêm sâu chống chói, viền cyan nổi bật khi soạn đề tối.",
            previewBg: "linear-gradient(135deg, #070b14 0%, #111827 100%)",
            previewBanner: "linear-gradient(135deg, #020617 0%, #172554 100%)",
            previewCard: "#1e293b",
            previewAccent: "#38bdf8",
            previewText: "#f8fafc"
        },
        {
            id: "vibrant",
            icon: "🌈",
            name: "Sặc Sỡ Cầu Vồng",
            desc: "Phối màu tươi vui đa sắc, tràn đầy năng lượng thi đua.",
            previewBg: "linear-gradient(135deg, #fdf2f8 0%, #eff6ff 50%, #fefce8 100%)",
            previewBanner: "linear-gradient(135deg, #ec4899 0%, #8b5cf6 50%, #06b6d4 100%)",
            previewCard: "#ffffff",
            previewAccent: "#db2777",
            previewText: "#7e22ce"
        },
        {
            id: "mint",
            icon: "🌿",
            name: "Ngọc Lục Bảo",
            desc: "Tông xanh bạc hà mát mắt, giảm mỏi khi học Toán lâu.",
            previewBg: "linear-gradient(135deg, #ecfdf5 0%, #ccfbf1 100%)",
            previewBanner: "linear-gradient(135deg, #064e3b 0%, #059669 100%)",
            previewCard: "#ffffff",
            previewAccent: "#059669",
            previewText: "#065f46"
        },
        {
            id: "sunset",
            icon: "🌅",
            name: "Hoàng Hôn Hoàng Gia",
            desc: "Tím oải hương phối cam đào & vàng hổ phách sang trọng.",
            previewBg: "linear-gradient(135deg, #faf5ff 0%, #fff1f2 50%, #fffbeb 100%)",
            previewBanner: "linear-gradient(135deg, #6b21a8 0%, #db2777 55%, #ea580c 100%)",
            previewCard: "#ffffff",
            previewAccent: "#ea580c",
            previewText: "#9a3412"
        }
    ];

    const state = {
        activeTab: "banner",        // "banner" | "theme"
        imageTarget: "banner",      // "banner" | "avatar"
        savedSnapshot: null,        // Lưu lại trạng thái ban đầu để khôi phục nếu nhấn Hủy
        draftConfig: null,          // Cấu hình đang chỉnh sửa
        cropper: {
            img: null,
            hasCustomBitmap: false,
            naturalW: 0,
            naturalH: 0,
            zoom: 1,
            offsetX: 0,
            offsetY: 0,
            dragging: false,
            lastX: 0,
            lastY: 0,
            canvasW: 600,
            canvasH: 110
        },
        isSaving: false
    };

    function getClientSafe() {
        if (typeof getSupabaseClient === "function") {
            const c = getSupabaseClient();
            if (c) return c;
        }
        return (typeof supabaseClient !== "undefined") ? supabaseClient : null;
    }

    function getSavedConfigSafe() {
        if (typeof getSavedSiteAppearanceConfig === "function") {
            return getSavedSiteAppearanceConfig();
        }
        return {
            bannerUrl: "",
            bannerDriveFallbackUrl: "",
            bannerOverlay: 38,
            bannerPosition: "center center",
            avatarUrl: "",
            avatarDriveFallbackUrl: "",
            theme: "light",
            updatedAt: 0
        };
    }

    function injectScopedStyles() {
        if (document.getElementById("pat-appearance-style")) return;
        const st = document.createElement("style");
        st.id = "pat-appearance-style";
        st.textContent = `
            .pat-overlay {
                display: none; position: fixed; inset: 0; z-index: 1000050;
                background: rgba(15, 23, 42, 0.72);
                align-items: center; justify-content: center; padding: 14px;
                font-family: 'Be Vietnam Pro', 'Segoe UI', Arial, sans-serif;
            }
            .pat-overlay.show { display: flex; }
            .pat-card {
                width: 760px; max-width: 96vw; max-height: 92vh;
                background: #ffffff; color: #0f172a;
                border-radius: 18px; border: 1.5px solid #cbd5e1;
                box-shadow: 0 24px 60px rgba(15, 23, 42, 0.42);
                display: flex; flex-direction: column; overflow: hidden;
            }
            .pat-header {
                display: flex; align-items: center; justify-content: space-between;
                padding: 13px 18px;
                background: linear-gradient(135deg, #0f172a 0%, #1e293b 100%);
                color: #ffffff; flex-shrink: 0;
            }
            .pat-header-title {
                display: flex; align-items: center; gap: 9px;
                font-size: 15px; font-weight: 900; letter-spacing: 0.2px;
            }
            .pat-close-btn {
                background: rgba(255,255,255,0.14); border: 1px solid rgba(255,255,255,0.28);
                color: #fff; width: 32px; height: 32px; border-radius: 9px;
                font-size: 17px; font-weight: 900; cursor: pointer;
                display: inline-flex; align-items: center; justify-content: center;
            }
            .pat-close-btn:hover { background: #ef4444; border-color: #ef4444; }
            .pat-main-tabs {
                display: flex; gap: 8px; padding: 10px 18px;
                background: #f1f5f9; border-bottom: 1.5px solid #e2e8f0; flex-shrink: 0;
            }
            .pat-tab-btn {
                flex: 1; padding: 9px 14px; border-radius: 11px;
                border: 1.5px solid #cbd5e1; background: #ffffff; color: #334155;
                font-size: 13px; font-weight: 800; cursor: pointer;
                display: inline-flex; align-items: center; justify-content: center; gap: 7px;
                transition: all 0.15s ease; font-family: inherit;
            }
            .pat-tab-btn:hover { border-color: #0284c7; color: #0284c7; }
            .pat-tab-btn.active {
                background: linear-gradient(135deg, #0284c7 0%, #2563eb 100%);
                color: #ffffff; border-color: #0284c7;
                box-shadow: 0 4px 12px rgba(2, 132, 199, 0.28);
            }
            .pat-body {
                padding: 16px 18px; overflow-y: auto; flex: 1; background: #ffffff;
            }
            .pat-sub-pills {
                display: flex; gap: 8px; margin-bottom: 12px; flex-wrap: wrap;
            }
            .pat-sub-pill {
                flex: 1; min-width: 190px; padding: 8px 12px; border-radius: 10px;
                border: 1.5px solid #cbd5e1; background: #f8fafc; color: #334155;
                font-size: 12.5px; font-weight: 800; cursor: pointer;
                display: flex; align-items: center; justify-content: center; gap: 6px;
                transition: all 0.15s ease; font-family: inherit;
            }
            .pat-sub-pill.active {
                background: linear-gradient(135deg, #fdf2f8 0%, #fce7f3 100%);
                border-color: #ec4899; color: #be185d;
                box-shadow: 0 2px 8px rgba(236, 72, 153, 0.18);
            }
            .pat-size-guide {
                background: linear-gradient(135deg, #eff6ff 0%, #f0f9ff 100%);
                border: 1.5px solid #7dd3fc; border-radius: 11px;
                padding: 9px 12px; font-size: 12px; color: #0369a1;
                font-weight: 700; margin-bottom: 12px; line-height: 1.45;
            }
            .pat-cropper-stage {
                background: #0f172a; border: 2px dashed #38bdf8;
                border-radius: 14px; padding: 12px;
                display: flex; flex-direction: column; align-items: center; justify-content: center;
                gap: 8px; margin-bottom: 12px; position: relative;
            }
            .pat-cropper-stage.drag-over {
                border-color: #22c55e; background: #064e3b;
            }
            .pat-crop-canvas {
                background: #1e293b; border-radius: 10px;
                border: 2px solid rgba(255,255,255,0.75);
                box-shadow: 0 8px 24px rgba(0,0,0,0.45);
                cursor: grab; touch-action: none; max-width: 100%; display: block;
            }
            .pat-crop-canvas:active { cursor: grabbing; }
            .pat-crop-hint {
                font-size: 11.5px; color: #cbd5e1; font-weight: 600; text-align: center;
            }
            .pat-controls-row {
                display: flex; flex-wrap: wrap; gap: 8px; align-items: center;
                margin-bottom: 12px;
            }
            .pat-btn {
                border: none; border-radius: 9px; padding: 8px 12px;
                font-size: 12px; font-weight: 800; cursor: pointer;
                display: inline-flex; align-items: center; gap: 5px;
                transition: filter 0.15s ease, transform 0.12s ease;
                font-family: inherit; white-space: nowrap;
            }
            .pat-btn:hover { filter: brightness(1.08); }
            .pat-btn:active { transform: scale(0.97); }
            .pat-btn:disabled { opacity: 0.6; cursor: not-allowed; }
            .pat-btn-upload { background: linear-gradient(135deg, #0284c7, #0369a1); color: #fff; }
            .pat-btn-paste { background: linear-gradient(135deg, #8b5cf6, #6d28d9); color: #fff; }
            .pat-btn-light { background: #f1f5f9; color: #334155; border: 1.2px solid #cbd5e1; }
            .pat-btn-preview { background: linear-gradient(135deg, #f59e0b, #d97706); color: #fff; }
            .pat-btn-reset { background: #fff1f2; color: #be123c; border: 1.2px solid #fecdd3; }
            .pat-btn-save {
                background: linear-gradient(135deg, #10b981 0%, #059669 100%);
                color: #ffffff; padding: 10px 18px; font-size: 13px;
                box-shadow: 0 4px 14px rgba(16, 185, 129, 0.35);
            }
            .pat-slider-card {
                background: #f8fafc; border: 1.2px solid #e2e8f0; border-radius: 12px;
                padding: 10px 12px; margin-bottom: 10px;
                display: grid; grid-template-columns: 1fr 1fr; gap: 12px;
            }
            @media (max-width: 640px) {
                .pat-slider-card { grid-template-columns: 1fr; }
            }
            .pat-field-label {
                font-size: 11.5px; font-weight: 800; color: #334155;
                display: flex; align-items: center; justify-content: space-between; margin-bottom: 5px;
            }
            .pat-range { width: 100%; accent-color: #0284c7; cursor: pointer; }
            .pat-url-row {
                display: flex; gap: 6px; margin-bottom: 10px;
            }
            .pat-url-input {
                flex: 1; padding: 7px 10px; border: 1.5px solid #cbd5e1; border-radius: 9px;
                font-size: 12px; font-family: inherit; outline: none;
            }
            .pat-url-input:focus { border-color: #0284c7; }
            .pat-pos-group { display: flex; gap: 5px; }
            .pat-pos-btn {
                flex: 1; padding: 5px 8px; border-radius: 7px; border: 1.2px solid #cbd5e1;
                background: #ffffff; color: #334155; font-size: 11.5px; font-weight: 800; cursor: pointer;
            }
            .pat-pos-btn.active { background: #0284c7; color: #fff; border-color: #0284c7; }
            .pat-status-msg {
                display: none; margin-top: 8px; padding: 9px 12px; border-radius: 10px;
                font-size: 12px; font-weight: 700; line-height: 1.4;
            }
            .pat-status-msg.show { display: block; }
            .pat-status-info { background: #f0f9ff; color: #0369a1; border: 1px solid #bae6fd; }
            .pat-status-ok { background: #ecfdf5; color: #065f46; border: 1px solid #a7f3d0; }
            .pat-status-err { background: #fef2f2; color: #991b1b; border: 1px solid #fecaca; }

            /* 5 THEME CARDS */
            .pat-themes-grid {
                display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
                gap: 12px; margin-bottom: 14px;
            }
            .pat-theme-card {
                border: 2px solid #cbd5e1; border-radius: 14px; overflow: hidden;
                cursor: pointer; transition: transform 0.16s ease, box-shadow 0.16s ease, border-color 0.16s ease;
                background: #ffffff; display: flex; flex-direction: column;
            }
            .pat-theme-card:hover {
                transform: translateY(-2px);
                box-shadow: 0 10px 22px rgba(15, 23, 42, 0.12);
            }
            .pat-theme-card.active {
                border-color: #0284c7;
                box-shadow: 0 0 0 3px rgba(2, 132, 199, 0.22), 0 10px 24px rgba(2, 132, 199, 0.2);
            }
            .pat-theme-preview {
                padding: 10px; height: 92px; display: flex; flex-direction: column; gap: 6px;
                border-bottom: 1px solid rgba(148,163,184,0.28);
            }
            .pat-pv-banner { height: 22px; border-radius: 6px; width: 100%; }
            .pat-pv-row { display: flex; gap: 5px; flex: 1; }
            .pat-pv-card { flex: 1; border-radius: 6px; border: 1px solid rgba(148,163,184,0.35); padding: 5px; display: flex; align-items: center; gap: 4px; }
            .pat-pv-dot { width: 10px; height: 10px; border-radius: 50%; flex-shrink: 0; }
            .pat-pv-line { height: 6px; border-radius: 4px; flex: 1; opacity: 0.75; }
            .pat-theme-info { padding: 10px 12px; display: flex; flex-direction: column; gap: 4px; }
            .pat-theme-head {
                display: flex; align-items: center; justify-content: space-between; gap: 6px;
                font-size: 13.5px; font-weight: 900; color: #0f172a;
            }
            .pat-theme-badge {
                font-size: 10px; font-weight: 900; padding: 2px 7px; border-radius: 999px;
                background: #0284c7; color: #ffffff;
            }
            .pat-theme-desc { font-size: 11.5px; color: #64748b; line-height: 1.35; font-weight: 600; }

            .pat-footer {
                padding: 12px 18px; background: #f8fafc; border-top: 1.5px solid #e2e8f0;
                display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;
                flex-shrink: 0;
            }
        `;
        document.head.appendChild(st);
    }

    function ensureModalDOM() {
        injectScopedStyles();
        if (document.getElementById("pat-appearance-modal")) return;

        const wrap = document.createElement("div");
        wrap.id = "pat-appearance-modal";
        wrap.className = "pat-overlay";
        wrap.onclick = function (e) {
            if (e.target === wrap) closeModal(true);
        };

        wrap.innerHTML = `
            <div class="pat-card" onclick="event.stopPropagation()">
                <div class="pat-header">
                    <div class="pat-header-title">
                        <span>✨</span>
                        <span>TRUNG TÂM GIAO DIỆN &amp; BANNER TOÀN TRƯỜNG</span>
                    </div>
                    <button type="button" class="pat-close-btn" id="pat-btn-close-x" title="Đóng (Hủy thay đổi chưa lưu)">✕</button>
                </div>

                <div class="pat-main-tabs">
                    <button type="button" class="pat-tab-btn" id="pat-tab-btn-banner">🖼️ 1. Đổi Ảnh Top Banner &amp; Avatar</button>
                    <button type="button" class="pat-tab-btn" id="pat-tab-btn-theme">🎨 2. Đổi Màu Giao Diện (5 Tùy Chọn)</button>
                </div>

                <div class="pat-body">
                    <!-- TAB 1: BANNER & AVATAR -->
                    <div id="pat-pane-banner">
                        <div class="pat-sub-pills">
                            <button type="button" class="pat-sub-pill" id="pat-sub-banner">🏞️ Ảnh nền Top Banner (1200 × 220 px)</button>
                            <button type="button" class="pat-sub-pill" id="pat-sub-avatar">👤 Avatar vuông góc trái (256 × 256 px)</button>
                        </div>

                        <div class="pat-size-guide" id="pat-size-guide-box"></div>

                        <div class="pat-cropper-stage" id="pat-cropper-stage">
                            <canvas id="pat-crop-canvas" class="pat-crop-canvas"></canvas>
                            <div class="pat-crop-hint">
                                🖱️ Kéo chuột (hoặc ngón tay) để căn vùng ảnh đẹp nhất • Lăn chuột để phóng to/thu nhỏ • Hỗ trợ kéo thả file hoặc <b>Ctrl + V</b> dán ảnh
                            </div>
                        </div>

                        <div class="pat-controls-row">
                            <input type="file" id="pat-file-input" accept="image/*" style="display:none;">
                            <button type="button" class="pat-btn pat-btn-upload" id="pat-btn-pick-file">📁 Chọn ảnh từ máy</button>
                            <button type="button" class="pat-btn pat-btn-paste" id="pat-btn-paste-clip">📋 Dán ảnh (Ctrl+V)</button>
                            <button type="button" class="pat-btn pat-btn-light" id="pat-btn-center-crop">⌖ Căn giữa</button>
                            <button type="button" class="pat-btn pat-btn-preview" id="pat-btn-live-preview">👁️ Xem trước trực tiếp</button>
                            <button type="button" class="pat-btn pat-btn-reset" id="pat-btn-reset-default">↺ Khôi phục mặc định</button>
                        </div>

                        <div class="pat-slider-card">
                            <div>
                                <div class="pat-field-label">
                                    <span>🔍 Thu phóng ảnh cắt:</span>
                                    <span id="pat-zoom-val" style="color:#0284c7;">1.00x</span>
                                </div>
                                <input type="range" id="pat-zoom-range" class="pat-range" min="1" max="3.5" step="0.02" value="1">
                            </div>
                            <div id="pat-banner-extra-controls">
                                <div class="pat-field-label">
                                    <span>🎚️ Độ tối lớp phủ chữ (Overlay):</span>
                                    <span id="pat-overlay-val" style="color:#0284c7;">38%</span>
                                </div>
                                <input type="range" id="pat-overlay-range" class="pat-range" min="0" max="80" step="2" value="38">
                            </div>
                        </div>

                        <div id="pat-banner-pos-wrap" style="margin-bottom: 10px;">
                            <div class="pat-field-label">
                                <span>📍 Vị trí căn ảnh nền trên khung Banner:</span>
                            </div>
                            <div class="pat-pos-group">
                                <button type="button" class="pat-pos-btn" data-pos="center top">⬆️ Trên</button>
                                <button type="button" class="pat-pos-btn" data-pos="center center">⏺️ Giữa (Chuẩn)</button>
                                <button type="button" class="pat-pos-btn" data-pos="center bottom">⬇️ Dưới</button>
                            </div>
                        </div>

                        <div class="pat-url-row">
                            <input type="text" id="pat-direct-url-input" class="pat-url-input" placeholder="🔗 Hoặc dán trực tiếp link ảnh có sẵn (https://...) rồi ấn Áp dụng link">
                            <button type="button" class="pat-btn pat-btn-light" id="pat-btn-apply-url">Áp dụng link</button>
                        </div>
                    </div>

                    <!-- TAB 2: 5 MÀU GIAO DIỆN -->
                    <div id="pat-pane-theme" style="display:none;">
                        <div class="pat-size-guide" style="margin-bottom:12px;">
                            ✨ Chọn 1 trong <b>5 bộ phối màu</b> dưới đây để xem trước ngay lập tức. Khi bấm <b>Lưu &amp; Áp dụng toàn trường</b>, tất cả học sinh truy cập web đều tự động đồng bộ giao diện này!
                        </div>
                        <div class="pat-themes-grid" id="pat-themes-grid"></div>
                    </div>

                    <div id="pat-status-msg" class="pat-status-msg"></div>
                </div>

                <div class="pat-footer">
                    <span style="font-size:11.5px; color:#64748b; font-weight:700;">
                        ☁️ Ảnh được tự động cắt gọn, up Cloudinary (nhanh) + Google Drive 5TB (dự phòng).
                    </span>
                    <div style="display:flex; gap:8px; margin-left:auto;">
                        <button type="button" class="pat-btn pat-btn-light" id="pat-btn-cancel">Hủy / Đóng</button>
                        <button type="button" class="pat-btn pat-btn-save" id="pat-btn-save-all">💾 Lưu &amp; Áp dụng toàn trường</button>
                    </div>
                </div>
            </div>
        `;

        document.body.appendChild(wrap);
        bindEvents();
    }

    function setStatus(msg, type = "info") {
        const box = document.getElementById("pat-status-msg");
        if (!box) return;
        if (!msg) {
            box.className = "pat-status-msg";
            box.innerHTML = "";
            return;
        }
        const cls = type === "ok" ? "pat-status-ok" : (type === "err" ? "pat-status-err" : "pat-status-info");
        box.className = `pat-status-msg show ${cls}`;
        box.innerHTML = msg;
    }

    function switchMainTab(tab) {
        state.activeTab = tab === "theme" ? "theme" : "banner";
        const btnB = document.getElementById("pat-tab-btn-banner");
        const btnT = document.getElementById("pat-tab-btn-theme");
        const paneB = document.getElementById("pat-pane-banner");
        const paneT = document.getElementById("pat-pane-theme");

        if (btnB) btnB.classList.toggle("active", state.activeTab === "banner");
        if (btnT) btnT.classList.toggle("active", state.activeTab === "theme");
        if (paneB) paneB.style.display = state.activeTab === "banner" ? "block" : "none";
        if (paneT) paneT.style.display = state.activeTab === "theme" ? "block" : "none";

        if (state.activeTab === "theme") renderThemeCards();
        else setupCropperCanvasSize();
    }

    function switchImageTarget(target) {
        state.imageTarget = target === "avatar" ? "avatar" : "banner";
        const pB = document.getElementById("pat-sub-banner");
        const pA = document.getElementById("pat-sub-avatar");
        const guide = document.getElementById("pat-size-guide-box");
        const extra = document.getElementById("pat-banner-extra-controls");
        const posWrap = document.getElementById("pat-banner-pos-wrap");
        const urlInput = document.getElementById("pat-direct-url-input");

        if (pB) pB.classList.toggle("active", state.imageTarget === "banner");
        if (pA) pA.classList.toggle("active", state.imageTarget === "avatar");
        if (extra) extra.style.display = state.imageTarget === "banner" ? "block" : "none";
        if (posWrap) posWrap.style.display = state.imageTarget === "banner" ? "block" : "none";

        if (guide) {
            if (state.imageTarget === "banner") {
                guide.innerHTML = "📐 <b>Gợi ý kích thước chuẩn cho Top Banner:</b> <b>1200 × 220 px</b> (Tỷ lệ chữ nhật ~5.45 : 1) • Dung lượng tối ưu &lt; 250KB. Khung cắt bên dưới đã khóa đúng tỷ lệ này để ảnh không bị méo!";
            } else {
                guide.innerHTML = "📐 <b>Gợi ý kích thước chuẩn cho Avatar Top (góc trên trái):</b> <b>256 × 256 px</b> (Tỷ lệ hình vuông 1 : 1) • Dung lượng tối ưu &lt; 100KB. Khung cắt bên dưới đã khóa vuông chuẩn 1:1!";
            }
        }

        const curUrl = state.imageTarget === "banner"
            ? (state.draftConfig.bannerUrl || "")
            : (state.draftConfig.avatarUrl || "");
        if (urlInput) urlInput.value = curUrl.startsWith("data:") ? "" : curUrl;

        setupCropperCanvasSize();
        loadImageIntoCropper(curUrl, false);
    }

    function setupCropperCanvasSize() {
        const canvas = document.getElementById("pat-crop-canvas");
        if (!canvas) return;
        if (state.imageTarget === "banner") {
            state.cropper.canvasW = 600;
            state.cropper.canvasH = 110; // Tỷ lệ chính xác 1200 : 220
            canvas.style.borderRadius = "12px";
        } else {
            state.cropper.canvasW = 220;
            state.cropper.canvasH = 220; // Tỷ lệ chính xác 1 : 1
            canvas.style.borderRadius = "18px";
        }
        canvas.width = state.cropper.canvasW;
        canvas.height = state.cropper.canvasH;
        drawCropper();
    }

    function loadImageIntoCropper(src, isNewCustomBitmap) {
        if (!src) {
            state.cropper.img = null;
            state.cropper.hasCustomBitmap = false;
            drawCropper();
            return;
        }
        const img = new Image();
        if (!String(src).startsWith("data:")) {
            img.crossOrigin = "anonymous";
        }
        img.onload = function () {
            state.cropper.img = img;
            state.cropper.hasCustomBitmap = Boolean(isNewCustomBitmap);
            state.cropper.naturalW = img.naturalWidth || img.width;
            state.cropper.naturalH = img.naturalHeight || img.height;
            state.cropper.zoom = 1;
            state.cropper.offsetX = 0;
            state.cropper.offsetY = 0;
            const zRange = document.getElementById("pat-zoom-range");
            const zVal = document.getElementById("pat-zoom-val");
            if (zRange) zRange.value = "1";
            if (zVal) zVal.textContent = "1.00x";
            drawCropper();
        };
        img.onerror = function () {
            if (!String(src).startsWith("data:")) {
                // Thử load lại không crossOrigin để xem trước (khi lưu giữ nguyên URL nếu không crop)
                const imgNoCors = new Image();
                imgNoCors.onload = function () {
                    state.cropper.img = imgNoCors;
                    state.cropper.hasCustomBitmap = false;
                    state.cropper.naturalW = imgNoCors.naturalWidth || imgNoCors.width;
                    state.cropper.naturalH = imgNoCors.naturalHeight || imgNoCors.height;
                    state.cropper.zoom = 1;
                    state.cropper.offsetX = 0;
                    state.cropper.offsetY = 0;
                    drawCropper();
                };
                imgNoCors.src = src;
            }
        };
        img.src = src;
    }

    function getCoverBaseScale(imgW, imgH, boxW, boxH) {
        return Math.max(boxW / Math.max(1, imgW), boxH / Math.max(1, imgH));
    }

    function clampOffsets() {
        const c = state.cropper;
        if (!c.img) return;
        const baseScale = getCoverBaseScale(c.naturalW, c.naturalH, c.canvasW, c.canvasH);
        const drawW = c.naturalW * baseScale * c.zoom;
        const drawH = c.naturalH * baseScale * c.zoom;
        const maxX = Math.max(0, (drawW - c.canvasW) / 2);
        const maxY = Math.max(0, (drawH - c.canvasH) / 2);
        c.offsetX = Math.max(-maxX, Math.min(maxX, c.offsetX));
        c.offsetY = Math.max(-maxY, Math.min(maxY, c.offsetY));
    }

    function drawCropper() {
        const canvas = document.getElementById("pat-crop-canvas");
        if (!canvas) return;
        const ctx = canvas.getContext("2d");
        const c = state.cropper;

        ctx.clearRect(0, 0, c.canvasW, c.canvasH);
        ctx.fillStyle = "#1e293b";
        ctx.fillRect(0, 0, c.canvasW, c.canvasH);

        if (!c.img) {
            ctx.fillStyle = "#94a3b8";
            ctx.font = "bold 13px sans-serif";
            ctx.textAlign = "center";
            ctx.fillText("Chưa có ảnh — Chọn ảnh từ máy hoặc Ctrl+V", c.canvasW / 2, c.canvasH / 2 + 5);
            return;
        }

        clampOffsets();
        const baseScale = getCoverBaseScale(c.naturalW, c.naturalH, c.canvasW, c.canvasH);
        const drawW = c.naturalW * baseScale * c.zoom;
        const drawH = c.naturalH * baseScale * c.zoom;
        const x = (c.canvasW - drawW) / 2 + c.offsetX;
        const y = (c.canvasH - drawH) / 2 + c.offsetY;

        ctx.drawImage(c.img, x, y, drawW, drawH);

        // Vẽ lưới căn 1/3 mờ giúp cắt ảnh chuẩn đẹp
        ctx.save();
        ctx.strokeStyle = "rgba(255, 255, 255, 0.25)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(c.canvasW / 3, 0); ctx.lineTo(c.canvasW / 3, c.canvasH);
        ctx.moveTo((c.canvasW * 2) / 3, 0); ctx.lineTo((c.canvasW * 2) / 3, c.canvasH);
        ctx.moveTo(0, c.canvasH / 3); ctx.lineTo(c.canvasW, c.canvasH / 3);
        ctx.moveTo(0, (c.canvasH * 2) / 3); ctx.lineTo(c.canvasW, (c.canvasH * 2) / 3);
        ctx.stroke();
        ctx.restore();
    }

    function exportCroppedDataUrl() {
        const c = state.cropper;
        if (!c.img) return null;
        const outW = state.imageTarget === "banner" ? 1200 : 256;
        const outH = state.imageTarget === "banner" ? 220 : 256;

        const outCanvas = document.createElement("canvas");
        outCanvas.width = outW;
        outCanvas.height = outH;
        const ctx = outCanvas.getContext("2d");

        clampOffsets();
        const ratioMultiplier = outW / c.canvasW;
        const baseScale = getCoverBaseScale(c.naturalW, c.naturalH, c.canvasW, c.canvasH);
        const drawW = c.naturalW * baseScale * c.zoom * ratioMultiplier;
        const drawH = c.naturalH * baseScale * c.zoom * ratioMultiplier;
        const x = (outW - drawW) / 2 + (c.offsetX * ratioMultiplier);
        const y = (outH - drawH) / 2 + (c.offsetY * ratioMultiplier);

        ctx.drawImage(c.img, x, y, drawW, drawH);
        return outCanvas.toDataURL("image/jpeg", 0.88);
    }

    function handleFileOrBlobInput(file) {
        if (!file || !file.type || !file.type.startsWith("image/")) {
            setStatus("⚠️ Vui lòng chọn đúng tệp hình ảnh (PNG, JPG, WEBP...)!", "err");
            return;
        }
        const reader = new FileReader();
        reader.onload = function (ev) {
            const dataUrl = ev.target.result;
            loadImageIntoCropper(dataUrl, true);
            setStatus("✅ Đã nạp ảnh vào khung cắt! Thầy hãy kéo/zoom chọn vùng đẹp nhất rồi bấm <b>Lưu &amp; Áp dụng</b>.", "ok");
        };
        reader.readAsDataURL(file);
    }

    function extractDriveFileIdFromUrl(url) {
        if (!url) return "";
        const m1 = String(url).match(/\/d\/([a-zA-Z0-9_-]{15,})/);
        if (m1) return m1[1];
        const m2 = String(url).match(/[?&]id=([a-zA-Z0-9_-]{15,})/);
        if (m2) return m2[1];
        return "";
    }

    function dataUrlToBlob(dataUrl) {
        const parts = dataUrl.split(",");
        const mime = (parts[0].match(/:(.*?);/) || [])[1] || "image/jpeg";
        const bin = atob(parts[1]);
        const arr = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
        return new Blob([arr], { type: mime });
    }

    async function uploadDataUrlDualCloudAndDrive(dataUrl, fileNameBase) {
        const cloudName = (typeof CLOUDINARY_CLOUD_NAME !== "undefined" && CLOUDINARY_CLOUD_NAME) ? CLOUDINARY_CLOUD_NAME : "e8subgsp";
        const preset = (typeof CLOUDINARY_UPLOAD_PRESET !== "undefined" && CLOUDINARY_UPLOAD_PRESET) ? CLOUDINARY_UPLOAD_PRESET : "web_thi_toan_cloudinary041226";
        const gasUrl = (typeof GOOGLE_DRIVE_UPLOAD_GAS_URL !== "undefined" && GOOGLE_DRIVE_UPLOAD_GAS_URL) ? GOOGLE_DRIVE_UPLOAD_GAS_URL : "";

        const blob = dataUrlToBlob(dataUrl);
        const filename = `${fileNameBase}_${Date.now()}.jpg`;

        // 1. Upload Cloudinary (ưu tiên tốc độ)
        let primaryUrl = "";
        try {
            const fd = new FormData();
            fd.append("file", blob, filename);
            fd.append("upload_preset", preset);
            const res = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/image/upload`, {
                method: "POST",
                body: fd
            });
            const json = await res.json();
            if (json && json.secure_url) {
                primaryUrl = json.secure_url;
            }
        } catch (e) {
            console.warn("Cloudinary upload warning:", e);
        }

        // 2. Upload dự phòng sang Google Drive 5TB qua GAS
        let driveImgUrl = "";
        if (gasUrl && !gasUrl.includes("DÁN_URL")) {
            try {
                const base64Only = dataUrl.split(",")[1];
                const payload = {
                    action: "uploadFile",
                    filename: filename,
                    mimeType: "image/jpeg",
                    base64: base64Only,
                    folderName: "Giao_dien_Banner_Avatar",
                    className: "Giao_dien_Banner_Avatar"
                };
                const resGas = await fetch(gasUrl, {
                    method: "POST",
                    headers: { "Content-Type": "text/plain;charset=utf-8" },
                    body: JSON.stringify(payload)
                });
                const jsonGas = await resGas.json();
                if (jsonGas && jsonGas.status === "success" && jsonGas.fileUrl) {
                    const fId = extractDriveFileIdFromUrl(jsonGas.fileUrl);
                    driveImgUrl = fId
                        ? `https://drive.google.com/thumbnail?id=${fId}&sz=w1600`
                        : jsonGas.fileUrl;
                }
            } catch (e) {
                console.warn("GAS Drive backup warning:", e);
            }
        }

        if (!primaryUrl && driveImgUrl) {
            primaryUrl = driveImgUrl;
        }
        if (!primaryUrl) {
            throw new Error("Không upload được ảnh lên Cloudinary hay Google Drive. Vui lòng kiểm tra kết nối mạng!");
        }

        return { primaryUrl, driveImgUrl };
    }

    function renderThemeCards() {
        const grid = document.getElementById("pat-themes-grid");
        if (!grid) return;
        const currentTheme = (state.draftConfig && state.draftConfig.theme) || "light";
        grid.innerHTML = "";

        THEMES_META.forEach(t => {
            const isActive = (t.id === currentTheme);
            const card = document.createElement("div");
            card.className = "pat-theme-card" + (isActive ? " active" : "");
            card.innerHTML = `
                <div class="pat-theme-preview" style="background:${t.previewBg};">
                    <div class="pat-pv-banner" style="background:${t.previewBanner};"></div>
                    <div class="pat-pv-row">
                        <div class="pat-pv-card" style="background:${t.previewCard};">
                            <div class="pat-pv-dot" style="background:${t.previewAccent};"></div>
                            <div class="pat-pv-line" style="background:${t.previewText};"></div>
                        </div>
                        <div class="pat-pv-card" style="background:${t.previewCard};">
                            <div class="pat-pv-dot" style="background:${t.previewText};"></div>
                            <div class="pat-pv-line" style="background:${t.previewAccent};"></div>
                        </div>
                    </div>
                </div>
                <div class="pat-theme-info">
                    <div class="pat-theme-head">
                        <span>${t.icon} ${t.name}</span>
                        ${isActive ? '<span class="pat-theme-badge">✓ Đang chọn</span>' : ''}
                    </div>
                    <div class="pat-theme-desc">${t.desc}</div>
                </div>
            `;
            card.onclick = function () {
                state.draftConfig.theme = t.id;
                if (typeof window.applySiteAppearanceConfig === "function") {
                    window.applySiteAppearanceConfig(state.draftConfig, false);
                }
                renderThemeCards();
                setStatus(`👁️ Đang xem trước giao diện <b>${t.icon} ${t.name}</b>. Nhấn <b>💾 Lưu &amp; Áp dụng toàn trường</b> để lưu đồng bộ cho tất cả học sinh!`, "info");
            };
            grid.appendChild(card);
        });
    }

    function syncBannerControlsUI() {
        const cfg = state.draftConfig;
        const ovRange = document.getElementById("pat-overlay-range");
        const ovVal = document.getElementById("pat-overlay-val");
        if (ovRange) ovRange.value = String(cfg.bannerOverlay);
        if (ovVal) ovVal.textContent = `${cfg.bannerOverlay}%`;

        document.querySelectorAll(".pat-pos-btn").forEach(btn => {
            btn.classList.toggle("active", btn.dataset.pos === cfg.bannerPosition);
        });
    }

    function applyLivePreviewOnly() {
        const cfg = Object.assign({}, state.draftConfig);
        if (state.cropper.img && (state.cropper.hasCustomBitmap || state.cropper.zoom !== 1 || state.cropper.offsetX !== 0 || state.cropper.offsetY !== 0)) {
            try {
                const cropped = exportCroppedDataUrl();
                if (cropped) {
                    if (state.imageTarget === "banner") cfg.bannerUrl = cropped;
                    else cfg.avatarUrl = cropped;
                }
            } catch (e) {}
        }
        if (typeof window.applySiteAppearanceConfig === "function") {
            window.applySiteAppearanceConfig(cfg, false);
        }
    }

    async function saveAllToSupabase() {
        if (state.isSaving) return;
        const btnSave = document.getElementById("pat-btn-save-all");
        const client = getClientSafe();
        if (!client) {
            setStatus("❌ Chưa kết nối được máy chủ Supabase!", "err");
            return;
        }

        state.isSaving = true;
        if (btnSave) { btnSave.disabled = true; btnSave.textContent = "⏳ Đang xử lý & lưu..."; }

        try {
            const finalCfg = Object.assign({}, state.draftConfig);

            // Nếu đang ở tab Ảnh & người dùng đã chọn/cắt/zoom ảnh trên Canvas
            if (state.activeTab === "banner" && state.cropper.img) {
                const needCropUpload = state.cropper.hasCustomBitmap || state.cropper.zoom !== 1 || state.cropper.offsetX !== 0 || state.cropper.offsetY !== 0;
                if (needCropUpload) {
                    let croppedDataUrl = null;
                    try {
                        croppedDataUrl = exportCroppedDataUrl();
                    } catch (secErr) {
                        if (state.cropper.hasCustomBitmap) throw secErr;
                        // Ảnh URL ngoài không hỗ trợ CORS canvas -> dùng nguyên link đã nhập nếu người dùng không tải file mới
                        croppedDataUrl = null;
                    }

                    if (croppedDataUrl) {
                        setStatus("🚀 Đang tải ảnh đã cắt lên <b>Cloudinary + sao lưu Google Drive 5TB</b>...", "info");
                        const upRes = await uploadDataUrlDualCloudAndDrive(
                            croppedDataUrl,
                            state.imageTarget === "banner" ? "top_banner_1200x220" : "web_avatar_256x256"
                        );
                        if (state.imageTarget === "banner") {
                            finalCfg.bannerUrl = upRes.primaryUrl;
                            finalCfg.bannerDriveFallbackUrl = upRes.driveImgUrl || "";
                        } else {
                            finalCfg.avatarUrl = upRes.primaryUrl;
                            finalCfg.avatarDriveFallbackUrl = upRes.driveImgUrl || "";
                        }
                    }
                }
            }

            finalCfg.updatedAt = Date.now();

            setStatus("💾 Đang đồng bộ giao diện lên máy chủ Supabase cho toàn bộ học sinh...", "info");
            const { error } = await client.from("app_key_values").upsert({
                key: "site_appearance_config",
                value: finalCfg
            });
            if (error) throw error;

            state.draftConfig = Object.assign({}, finalCfg);
            state.savedSnapshot = Object.assign({}, finalCfg);
            state.cropper.hasCustomBitmap = false;

            if (typeof window.applySiteAppearanceConfig === "function") {
                window.applySiteAppearanceConfig(finalCfg, true);
            }

            setStatus("🎉 <b>ĐÃ LƯU THÀNH CÔNG!</b> Tất cả học sinh vào trang chủ sẽ tự động thấy giao diện &amp; hình ảnh mới này.", "ok");
            if (state.activeTab === "banner") {
                const urlInput = document.getElementById("pat-direct-url-input");
                const appliedUrl = state.imageTarget === "banner" ? finalCfg.bannerUrl : finalCfg.avatarUrl;
                if (urlInput && appliedUrl && !appliedUrl.startsWith("data:")) urlInput.value = appliedUrl;
            }
        } catch (err) {
            console.error("Save appearance error:", err);
            setStatus("❌ Lỗi khi lưu: " + (err && err.message ? err.message : "Không xác định"), "err");
        } finally {
            state.isSaving = false;
            if (btnSave) { btnSave.disabled = false; btnSave.textContent = "💾 Lưu & Áp dụng toàn trường"; }
        }
    }

    function closeModal(revertPreview = true) {
        const modal = document.getElementById("pat-appearance-modal");
        if (modal) modal.classList.remove("show");
        if (revertPreview && state.savedSnapshot && typeof window.applySiteAppearanceConfig === "function") {
            window.applySiteAppearanceConfig(state.savedSnapshot, false);
        }
        setStatus("", "info");
    }

    function bindEvents() {
        const canvas = document.getElementById("pat-crop-canvas");
        const stage = document.getElementById("pat-cropper-stage");
        const fileInput = document.getElementById("pat-file-input");

        document.getElementById("pat-btn-close-x").onclick = () => closeModal(true);
        document.getElementById("pat-btn-cancel").onclick = () => closeModal(true);
        document.getElementById("pat-tab-btn-banner").onclick = () => switchMainTab("banner");
        document.getElementById("pat-tab-btn-theme").onclick = () => switchMainTab("theme");
        document.getElementById("pat-sub-banner").onclick = () => switchImageTarget("banner");
        document.getElementById("pat-sub-avatar").onclick = () => switchImageTarget("avatar");

        document.getElementById("pat-btn-pick-file").onclick = () => fileInput && fileInput.click();
        fileInput.onchange = function () {
            if (this.files && this.files[0]) {
                handleFileOrBlobInput(this.files[0]);
                this.value = "";
            }
        };

        document.getElementById("pat-btn-paste-clip").onclick = async function () {
            if (navigator.clipboard && navigator.clipboard.read) {
                try {
                    const items = await navigator.clipboard.read();
                    for (const item of items) {
                        const imgType = item.types.find(t => t.startsWith("image/"));
                        if (imgType) {
                            const blob = await item.getType(imgType);
                            handleFileOrBlobInput(blob);
                            return;
                        }
                    }
                    setStatus("⚠️ Trong Clipboard chưa có ảnh. Hãy copy ảnh rồi nhấn Ctrl+V!", "err");
                    return;
                } catch (e) {}
            }
            setStatus("💡 Thầy hãy nhấn tổ hợp phím <b>Ctrl + V</b> ngay trên bàn phím để dán ảnh vào khung cắt!", "info");
        };

        document.getElementById("pat-btn-center-crop").onclick = function () {
            state.cropper.zoom = 1;
            state.cropper.offsetX = 0;
            state.cropper.offsetY = 0;
            const zRange = document.getElementById("pat-zoom-range");
            const zVal = document.getElementById("pat-zoom-val");
            if (zRange) zRange.value = "1";
            if (zVal) zVal.textContent = "1.00x";
            drawCropper();
        };

        document.getElementById("pat-btn-live-preview").onclick = function () {
            applyLivePreviewOnly();
            setStatus("👁️ Đang xem trước trực tiếp trên trang chủ phía sau. Nếu ưng ý thầy nhớ ấn <b>💾 Lưu &amp; Áp dụng</b> nhé!", "info");
        };

        document.getElementById("pat-btn-reset-default").onclick = function () {
            const defs = (typeof getDefaultSiteAppearanceConfig === "function")
                ? getDefaultSiteAppearanceConfig()
                : state.savedSnapshot;
            if (state.imageTarget === "banner") {
                state.draftConfig.bannerUrl = defs.bannerUrl;
                state.draftConfig.bannerDriveFallbackUrl = "";
                state.draftConfig.bannerOverlay = defs.bannerOverlay;
                state.draftConfig.bannerPosition = defs.bannerPosition;
                syncBannerControlsUI();
                loadImageIntoCropper(defs.bannerUrl, false);
            } else {
                state.draftConfig.avatarUrl = defs.avatarUrl;
                state.draftConfig.avatarDriveFallbackUrl = "";
                loadImageIntoCropper(defs.avatarUrl, false);
            }
            const urlInput = document.getElementById("pat-direct-url-input");
            if (urlInput) urlInput.value = state.imageTarget === "banner" ? defs.bannerUrl : defs.avatarUrl;
            applyLivePreviewOnly();
            setStatus("↺ Đã đặt về ảnh mặc định. Nhấn <b>💾 Lưu &amp; Áp dụng</b> để lưu lên hệ thống!", "info");
        };

        document.getElementById("pat-zoom-range").oninput = function () {
            state.cropper.zoom = parseFloat(this.value) || 1;
            const zVal = document.getElementById("pat-zoom-val");
            if (zVal) zVal.textContent = state.cropper.zoom.toFixed(2) + "x";
            drawCropper();
        };

        document.getElementById("pat-overlay-range").oninput = function () {
            state.draftConfig.bannerOverlay = parseInt(this.value, 10) || 0;
            const ovVal = document.getElementById("pat-overlay-val");
            if (ovVal) ovVal.textContent = `${state.draftConfig.bannerOverlay}%`;
            applyLivePreviewOnly();
        };

        document.querySelectorAll(".pat-pos-btn").forEach(btn => {
            btn.onclick = function () {
                state.draftConfig.bannerPosition = this.dataset.pos || "center center";
                syncBannerControlsUI();
                applyLivePreviewOnly();
            };
        });

        document.getElementById("pat-btn-apply-url").onclick = function () {
            const url = (document.getElementById("pat-direct-url-input").value || "").trim();
            if (!url || (!url.startsWith("http://") && !url.startsWith("https://"))) {
                setStatus("⚠️ Vui lòng dán đường link ảnh hợp lệ bắt đầu bằng http:// hoặc https://", "err");
                return;
            }
            if (state.imageTarget === "banner") {
                state.draftConfig.bannerUrl = url;
                state.draftConfig.bannerDriveFallbackUrl = "";
            } else {
                state.draftConfig.avatarUrl = url;
                state.draftConfig.avatarDriveFallbackUrl = "";
            }
            loadImageIntoCropper(url, false);
            applyLivePreviewOnly();
            setStatus("✅ Đã nạp link ảnh! Nhấn <b>💾 Lưu &amp; Áp dụng</b> để lưu cho toàn trường.", "ok");
        };

        document.getElementById("pat-btn-save-all").onclick = saveAllToSupabase;

        // Kéo ảnh trong Canvas bằng chuột / cảm ứng
        const getClientXY = (ev) => {
            if (ev.touches && ev.touches[0]) return { x: ev.touches[0].clientX, y: ev.touches[0].clientY };
            return { x: ev.clientX, y: ev.clientY };
        };
        const onStartDrag = (ev) => {
            if (!state.cropper.img) return;
            const pt = getClientXY(ev);
            state.cropper.dragging = true;
            state.cropper.lastX = pt.x;
            state.cropper.lastY = pt.y;
        };
        const onMoveDrag = (ev) => {
            if (!state.cropper.dragging) return;
            ev.preventDefault();
            const pt = getClientXY(ev);
            const rect = canvas.getBoundingClientRect();
            const scaleCss = state.cropper.canvasW / Math.max(1, rect.width);
            state.cropper.offsetX += (pt.x - state.cropper.lastX) * scaleCss;
            state.cropper.offsetY += (pt.y - state.cropper.lastY) * scaleCss;
            state.cropper.lastX = pt.x;
            state.cropper.lastY = pt.y;
            drawCropper();
        };
        const onEndDrag = () => { state.cropper.dragging = false; };

        canvas.addEventListener("mousedown", onStartDrag);
        window.addEventListener("mousemove", onMoveDrag);
        window.addEventListener("mouseup", onEndDrag);
        canvas.addEventListener("touchstart", onStartDrag, { passive: true });
        window.addEventListener("touchmove", onMoveDrag, { passive: false });
        window.addEventListener("touchend", onEndDrag);

        canvas.addEventListener("wheel", function (ev) {
            if (!state.cropper.img) return;
            ev.preventDefault();
            const delta = ev.deltaY < 0 ? 0.1 : -0.1;
            const nextZoom = Math.max(1, Math.min(3.5, state.cropper.zoom + delta));
            state.cropper.zoom = nextZoom;
            const zRange = document.getElementById("pat-zoom-range");
            const zVal = document.getElementById("pat-zoom-val");
            if (zRange) zRange.value = String(nextZoom.toFixed(2));
            if (zVal) zVal.textContent = nextZoom.toFixed(2) + "x";
            drawCropper();
        }, { passive: false });

        // Kéo thả file vào khung cropper
        stage.addEventListener("dragover", function (ev) {
            ev.preventDefault();
            stage.classList.add("drag-over");
        });
        stage.addEventListener("dragleave", function () {
            stage.classList.remove("drag-over");
        });
        stage.addEventListener("drop", function (ev) {
            ev.preventDefault();
            stage.classList.remove("drag-over");
            if (ev.dataTransfer && ev.dataTransfer.files && ev.dataTransfer.files[0]) {
                handleFileOrBlobInput(ev.dataTransfer.files[0]);
            }
        });

        // Lắng nghe Ctrl+V toàn trang khi modal đang mở
        window.addEventListener("paste", function (ev) {
            const modal = document.getElementById("pat-appearance-modal");
            if (!modal || !modal.classList.contains("show") || state.activeTab !== "banner") return;
            const items = (ev.clipboardData || window.clipboardData || {}).items;
            if (!items) return;
            for (let i = 0; i < items.length; i++) {
                if (items[i].type && items[i].type.startsWith("image/")) {
                    const blob = items[i].getAsFile();
                    if (blob) {
                        ev.preventDefault();
                        handleFileOrBlobInput(blob);
                        return;
                    }
                }
            }
        });
    }

    window.openSiteAppearanceModal = function (initialTab = "banner") {
        ensureModalDOM();
        const saved = getSavedConfigSafe();
        state.savedSnapshot = Object.assign({}, saved);
        state.draftConfig = Object.assign({}, saved);
        state.cropper.hasCustomBitmap = false;

        syncBannerControlsUI();
        switchImageTarget("banner");
        switchMainTab(initialTab === "theme" ? "theme" : "banner");
        setStatus("", "info");

        const modal = document.getElementById("pat-appearance-modal");
        if (modal) modal.classList.add("show");
    };

    window.closeSiteAppearanceModal = closeModal;
})();