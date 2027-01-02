// =========================================================
// FILE: qbank-auto-gen-ai.js
// ENGINE AI ĐỘC LẬP CHO TAB 2 (MA TRẬN PDF/WORD/PROMPT) & TAB 3 (ĐỀ MẪU TƯƠNG TỰ / AI THAY SỐ)
// - 5 API KEY MỚI TINH ĐỘC LẬP HOÀN TOÀN (KHÔNG LIÊN QUAN 5 KEY CỦA AI STUDIO CŨ)
// - 2 BỘ MẪU PROMPT ĐỘC LẬP RIÊNG CHO TAB 2 & TAB 3 + GỢI Ý CHI TIẾT + NÚT XÓA GỢI Ý
// - MẶC ĐỊNH MODEL: gemini-4-hydrogen | THINKING: HIGH | FALLBACK: Hydrogen -> Helium -> 3.8 Flash
// - THANH TRƯỢT 3 CẤP ĐỘ YÊU CẦU AI SÁNG TÁC TAB 3 (CẤP 1: 50% GIỐNG | CẤP 2: 75% GIỐNG | CẤP 3: ÉP GIỐNG DẠNG TUYỆT ĐỐI)
// - KIỂM DUYỆT ĐỦ NỘI DUNG + TỰ PHỤC HỒI BÙ NẾU TRÙNG ID KHO HOẶC CÂU RỖNG (CHỐNG TUYỆT ĐỐI THẺ AI RỖNG)
// - BỘ ĐỌC & CỨU JSON CHỐNG LỖI LATEX/CẮT CỤT 100% (KHÔNG DÙNG new Function)
// - TỰ ĐỘNG RETRY JSON + TÁCH NHỎ LÔ 1+1 + THẺ VÀNG "🔄 Thử lại câu này" + NÚT "⏹️ Dừng chạy"
// - CHỐT RÕ THỜI GIAN CHẠY PHIÊN DẠNG "⏱️ Thời gian chạy: 12 phút 37 giây"
// - TỰ ĐỘNG CẮT HÌNH GỐC TỪ ĐỀ MẪU (.PDF/.DOCX) CHO CÂU AI GIỮ HÌNH CŨ & UP SONG SONG CLOUDINARY + DRIVE GAS
// =========================================================

(function initQbankAutoGenAiModule() {
    if (typeof window === "undefined") return;

    const LS_KEYS = "qb_autogen_5keys_v1";
    const LS_MODEL = "qb_autogen_model_v1";
    const LS_THINKING = "qb_autogen_thinking_v1";
    const LS_PROMPTS_T2 = "qb_autogen_prompts_tab2_v1";
    const LS_ACTIVE_P_T2 = "qb_autogen_active_prompt_tab2_v1";
    const LS_PROMPTS_T3 = "qb_autogen_prompts_tab3_v1";
    const LS_ACTIVE_P_T3 = "qb_autogen_active_prompt_tab3_v1";
    const LS_T3_STRICTNESS = "qb_autogen_t3_strictness_v1";
    const SS_TAB3_DRAFT = "qb_autogen_tab3_draft_v1";

    const DEFAULT_MODEL_ID = "gemini-4-hydrogen";
    const MODEL_FALLBACK_CHAIN = ["gemini-4-hydrogen", "gemini-helium", "gemini-3.8-flash"];

    const DEFAULT_MODELS = [
        { id: "gemini-4-hydrogen", label: "Gemini 4 Hydrogen (gemini-4-hydrogen — Nhanh, Chuẩn mới)" },
        { id: "gemini-helium", label: "Gemini Helium (gemini-helium — Dự phòng ổn định)" },
        { id: "gemini-3.8-flash", label: "Gemini 3.8 Flash (gemini-3.8-flash — Siêu nhanh)" },
        { id: "gemini-4-neon", label: "Gemini 4 Neon (gemini-4-neon — Giải Toán khó mạnh)" },
        { id: "gemini-4-carbon", label: "Gemini 4 Carbon (gemini-4-carbon — Suy luận sâu)" }
    ];

    const THINKING_OPTIONS = [
        { id: "HIGH", label: "HIGH — Suy luận sâu (Khuyên dùng giải Toán chính xác)" },
        { id: "XHIGH", label: "XHIGH — Suy luận tối đa (Hydrogen / Neon / Helium)" },
        { id: "MEDIUM", label: "MEDIUM — Cân bằng tốc độ & độ chính xác" },
        { id: "LOW", label: "LOW — Phản hồi nhanh" },
        { id: "AUTO", label: "AUTO — Mặc định theo từng Model" }
    ];

    const STRICTNESS_LEVEL_META = {
        1: {
            level: 1,
            shortLabel: "Cấp 1: ~50% giống",
            badge: "50% giống • Linh hoạt",
            color: "#0284c7",
            bg: "#e0f2fe",
            desc: "Khoảng 50% câu giữ đúng khuôn mẫu, 50% còn lại cho phép biến đổi gần giống trong cùng chủ đề & mức độ."
        },
        2: {
            level: 2,
            shortLabel: "Cấp 2: ~75% giống",
            badge: "75% giống y hệt • Cân bằng",
            color: "#7c3aed",
            bg: "#ede9fe",
            desc: "Khoảng 75% câu giữ giống y hệt cấu trúc & cách hỏi câu mẫu (chỉ đổi số), 25% câu còn lại gần giống."
        },
        3: {
            level: 3,
            shortLabel: "Cấp 3: Giống tuyệt đối 100%",
            badge: "100% Tuyệt đối • Ép đúng khuôn",
            color: "#c2410c",
            bg: "#ffedd5",
            desc: "ÉP BUỘC 100% mọi câu giống dạng tuyệt đối: giữ nguyên loại hình, đại lượng cần tính và cấu trúc câu mẫu (chỉ đổi số liệu)."
        }
    };

    const TAB_HINTS = {
        matrix: [
            {
                label: "📋 Gợi ý 1: Không cần file — Mô tả đề GK1/HK1 chi tiết",
                text: "Tạo ma trận đề kiểm tra Toán 11 (tổng 22 câu, thời gian 90 phút) gồm:\n- Phần I (12 câu Trắc nghiệm 4 lựa chọn): Chương 1 (6 câu: 4 NB, 2 TH), Chương 2 (6 câu: 3 NB, 2 TH, 1 VD).\n- Phần II (4 câu Đúng/Sai): Mỗi chương 2 câu (mức Thông hiểu & Vận dụng).\n- Phần III (6 câu Trả lời ngắn): Trải đều các bài trọng tâm của Chương 1 và Chương 2 (mức Vận dụng & Vận dụng cao).\nƯu tiên lấy câu mới chưa xuất hiện trong các đề đã lưu."
            },
            {
                label: "📎 Gợi ý 2: Đọc file Ma trận đính kèm (.docx/.pdf)",
                text: "Hãy đọc chính xác toàn bộ bảng ma trận đặc tả trong file đính kèm, ánh xạ từng dòng kiến thức sang đúng thư mục bài học hiện có trong Ngân hàng câu hỏi, giữ đúng số lượng câu theo từng Phần (I, II, III, IV) và mức độ (NB, TH, VD, VDC)."
            }
        ],
        sample: [
            {
                label: "🧬 Gợi ý 1: Có file Đề mẫu — Giữ cấu trúc & đúng dạng toán, kho thiếu AI tự ra đề",
                text: "Phân tích toàn bộ đề mẫu đính kèm (giữ đúng số câu, thứ tự từng câu, Phần I/II/III/IV và đúng dạng toán mô tả). Tuyển chọn chặt chẽ từ Ngân hàng câu hỏi: phương trình phải ra phương trình, bất phương trình phải ra bất phương trình, đúng loại hàm và đúng mức độ; câu nào kho chưa có đúng dạng thì AI tự sáng tác câu mới kèm lời giải chi tiết từng bước bằng LaTeX và tự kiểm chứng kết quả."
            },
            {
                label: "✍️ Gợi ý 2: Không cần file — Mô tả chi tiết các dạng toán cần sinh",
                text: "Sinh bộ 15 câu Toán 11 theo đúng thứ tự cấu trúc:\n- Câu 1–4 (Phần I, NB): Tính chất lũy thừa, quy tắc tính logarit, tìm tập xác định hàm số logarit, phương trình logarit cơ bản.\n- Câu 5–8 (Phần I, NB/TH): Nhận dạng đồ thị hàm số mũ hoặc logarit, bất phương trình mũ cơ bản, góc giữa hai đường thẳng, đường thẳng vuông góc với mặt phẳng.\n- Câu 9–12 (Phần II Đúng/Sai): Phương trình và bất phương trình mũ/logarit, bài toán thực tế lãi kép và góc trong hình học không gian.\n- Câu 13–15 (Phần III Trả lời ngắn): Tính góc giữa đường thẳng và mặt phẳng, khoảng cách, bài toán thực tế tăng trưởng.\nTuyển trong Ngân hàng đúng 100% dạng mô tả trước, dạng nào kho không có thì AI tự sáng tác câu mới kèm lời giải chi tiết."
            }
        ]
    };

    const DEFAULT_PROMPTS_TAB2 = [
        {
            id: "t2_p1",
            name: "1. Đọc ma trận Word/PDF hoặc Mô tả -> Ánh xạ Ngân hàng",
            isDefault: true,
            content: "Hãy phân tích bảng ma trận (hoặc yêu cầu mô tả của giáo viên) và ánh xạ chính xác từng dòng sang ID thư mục (folderId) tương ứng trong cây thư mục Ngân hàng câu hỏi. Trả về đúng cấu trúc JSON để hệ thống kiểm duyệt đủ/thiếu trước khi bốc đề."
        },
        {
            id: "t2_p2",
            name: "2. Ưu tiên chia đều câu qua các bài trong cùng chương",
            isDefault: true,
            content: "Phân tích yêu cầu đề thi và chia đều số lượng câu qua tất cả các bài học trong chương được chỉ định. Nếu ma trận ghi gộp cả chương thì ưu tiên chọn những bài trọng tâm có nhiều câu trong kho."
        }
    ];

    const DEFAULT_PROMPTS_TAB3 = [
        {
            id: "t3_p1",
            name: "1. Tuyển chọn chặt đúng dạng toán (Kho trước, thiếu AI tự ra đề + giải chi tiết)",
            isDefault: true,
            content: "Với mỗi câu hỏi trong đề mẫu hoặc mô tả, chỉ tuyển chọn câu từ Ngân hàng khi ĐÚNG TUYỆT ĐỐI loại đối tượng toán học (phương trình đúng phương trình, bất phương trình đúng bất phương trình, mũ đúng mũ, lôgarit đúng lôgarit, đúng loại góc/hình học và phù hợp mức độ). Nếu kho không có câu đúng dạng, hãy tự sáng tác câu mới nghiệm đẹp, giải chi tiết từng bước bằng LaTeX và tự kiểm chứng kết quả."
        },
        {
            id: "t3_p2",
            name: "2. Sáng tác mới toàn bộ theo hướng thay số (Nghiệm đẹp)",
            isDefault: true,
            content: "Dựa vào đề mẫu / mô tả, hãy sáng tác phiên bản mới hoàn toàn bằng cách thay đổi số liệu, hàm số hoặc bối cảnh thực tế nhưng giữ nguyên đúng dạng toán, độ khó và chuẩn kiến thức. Mọi câu đều phải tự giải kiểm tra lại đáp án chính xác 100%."
        }
    ];

    function getSavedTab3Strictness() {
        try {
            const v = parseInt(localStorage.getItem(LS_T3_STRICTNESS) || "2", 10);
            return (v === 1 || v === 2 || v === 3) ? v : 2;
        } catch (e) { return 2; }
    }

    function saveTab3Strictness(v) {
        const clean = (Number(v) === 1 || Number(v) === 3) ? Number(v) : 2;
        try { localStorage.setItem(LS_T3_STRICTNESS, String(clean)); } catch (e) {}
        return clean;
    }

    const aiGenState = {
        keysVisible: false,
        availableModels: [...DEFAULT_MODELS],
        isBusy: false,
        // Tab 2 state
        tab2File: null,
        tab2FileText: "",
        tab2PromptEdit: false,
        tab2ShowHint: false,
        tab2PlanMeta: null,
        tab2Rows: [],
        // Tab 3 state
        tab3File: null,
        tab3FileText: "",
        tab3DocxMediaList: [],
        tab3PromptEdit: false,
        tab3ShowHint: false,
        tab3ForceAiMode: false,
        tab3ImageStrategy: "keep_original", // "keep_original" | "new_image_desc"
        tab3Strictness: getSavedTab3Strictness(), // 1 | 2 | 3
        tab3Running: false,
        tab3AbortController: null,
        tab3Meta: null,
        tab3Results: []
    };

    try {
        const rawDraft = sessionStorage.getItem(SS_TAB3_DRAFT);
        if (rawDraft) {
            const parsedDraft = JSON.parse(rawDraft);
            if (parsedDraft && Array.isArray(parsedDraft.results) && parsedDraft.results.length > 0) {
                aiGenState.tab3Results = parsedDraft.results;
                aiGenState.tab3Meta = parsedDraft.meta || null;
            }
        }
    } catch (e) {}

    let _libLoadingPromises = { jszip: null, pdfjs: null, smartEngine: null };

    function formatElapsedDurationVi(ms) {
        const totalSec = Math.max(0, Math.round((Number(ms) || 0) / 1000));
        const mins = Math.floor(totalSec / 60);
        const secs = totalSec % 60;
        if (mins <= 0) return `${secs} giây`;
        return `${mins} phút ${String(secs).padStart(2, "0")} giây`;
    }

    function ensureExtraAiGenStyles() {
        if (typeof document === "undefined" || !document.head) return;
        if (document.getElementById("qb-ai-extra-styles")) return;
        const style = document.createElement("style");
        style.id = "qb-ai-extra-styles";
        style.textContent = `
            .qb-ai-res-card.is-error-card {
                background: linear-gradient(135deg, #fefce8 0%, #fef9c3 100%) !important;
                border: 1.5px dashed #f59e0b !important;
                border-left: 5px solid #d97706 !important;
            }
            .qb-ai-pill-err {
                display: inline-flex;
                align-items: center;
                gap: 4px;
                background: #fef3c7;
                color: #b45309;
                border: 1px solid #f59e0b;
                font-size: 10.5px;
                font-weight: 900;
                padding: 1.5px 8px;
                border-radius: 999px;
            }
            .qb-ai-time-pill {
                display: inline-flex;
                align-items: center;
                gap: 4px;
                background: #ecfeff;
                color: #0e7490;
                border: 1.2px solid #67e8f9;
                font-size: 11px;
                font-weight: 900;
                padding: 2px 9px;
                border-radius: 999px;
                white-space: nowrap;
            }
            .btn-qb-autogen-stop {
                display: inline-flex;
                align-items: center;
                gap: 5px;
                padding: 8px 13px;
                border-radius: 10px;
                border: 1.5px solid #fca5a5;
                background: linear-gradient(135deg, #fee2e2 0%, #fecaca 100%);
                color: #b91c1c;
                font-size: 12px;
                font-weight: 900;
                cursor: pointer;
                font-family: inherit;
            }
            .btn-qb-autogen-stop:hover {
                background: #fecaca;
                border-color: #ef4444;
            }
            .qb-ai-strictness-box {
                margin-top: 8px;
                padding: 9px 11px;
                border-radius: 10px;
                border: 1.5px solid #c4b5fd;
                background: linear-gradient(135deg, #f5f3ff 0%, #eff6ff 100%);
                display: flex;
                flex-direction: column;
                gap: 7px;
            }
            .qb-ai-strictness-head {
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 8px;
                flex-wrap: wrap;
                font-size: 11.5px;
                font-weight: 900;
                color: #4c1d95;
            }
            .qb-ai-strictness-badge {
                padding: 2px 9px;
                border-radius: 999px;
                font-size: 10.5px;
                font-weight: 900;
                border: 1px solid currentColor;
            }
            .qb-ai-strictness-slider-row {
                display: flex;
                align-items: center;
                gap: 10px;
            }
            .qb-ai-strictness-range {
                flex: 1;
                accent-color: #7c3aed;
                height: 7px;
                cursor: pointer;
            }
            .qb-ai-strictness-steps {
                display: grid;
                grid-template-columns: repeat(3, 1fr);
                gap: 6px;
            }
            @media (max-width: 720px) {
                .qb-ai-strictness-steps { grid-template-columns: 1fr; }
            }
            .qb-ai-strictness-step-btn {
                padding: 5px 8px;
                border-radius: 8px;
                border: 1.3px solid #cbd5e1;
                background: #ffffff;
                color: #334155;
                font-size: 10.5px;
                font-weight: 800;
                cursor: pointer;
                text-align: left;
                font-family: inherit;
                transition: all 0.14s ease;
            }
            .qb-ai-strictness-step-btn:hover {
                border-color: #8b5cf6;
                background: #faf5ff;
            }
            .qb-ai-strictness-step-btn.active {
                border-color: #7c3aed;
                background: #ede9fe;
                color: #4c1d95;
                box-shadow: 0 2px 6px rgba(124, 58, 237, 0.18);
            }
            .qb-ai-strictness-step-btn.active.lvl-3 {
                border-color: #ea580c;
                background: #ffedd5;
                color: #9a3412;
                box-shadow: 0 2px 6px rgba(234, 88, 12, 0.2);
            }
        `;
        document.head.appendChild(style);
    }

    function persistTab3DraftSession() {
        try {
            if (!Array.isArray(aiGenState.tab3Results) || aiGenState.tab3Results.length === 0) {
                sessionStorage.removeItem(SS_TAB3_DRAFT);
                return;
            }
            const cleanResults = aiGenState.tab3Results.map(r => {
                if (!r) return null;
                const copy = { ...r };
                if (copy.aiQuestion) {
                    const aqCopy = { ...copy.aiQuestion };
                    if (aqCopy._tempDataUrl && aqCopy._tempDataUrl.length > 50000) delete aqCopy._tempDataUrl;
                    copy.aiQuestion = aqCopy;
                }
                return copy;
            }).filter(Boolean);
            sessionStorage.setItem(SS_TAB3_DRAFT, JSON.stringify({
                meta: aiGenState.tab3Meta || null,
                results: cleanResults
            }));
        } catch (e) {}
    }

    function escH(s) {
        return (typeof escapeQbankHtml === "function")
            ? escapeQbankHtml(s)
            : String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
    }
    function escA(s) {
        return (typeof escapeQbankAttr === "function")
            ? escapeQbankAttr(s)
            : String(s ?? "").replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/'/g, "&#39;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    }
    function safeJs(s) {
        return (typeof safeQbankJsArg === "function")
            ? safeQbankJsArg(s)
            : String(s ?? "").replace(/\\/g, "\\\\").replace(/'/g, "\\'");
    }

    // =========================================================================
    // 1. QUẢN LÝ 5 API KEY ĐỘC LẬP MỚI TINH + MODEL + THINKING + PROMPT RIÊNG
    // =========================================================================
    function getSaved5Keys() {
        try {
            const raw = localStorage.getItem(LS_KEYS);
            if (raw) {
                const arr = JSON.parse(raw);
                if (Array.isArray(arr)) return [0, 1, 2, 3, 4].map(i => String(arr[i] || "").trim());
            }
        } catch (e) {}
        return ["", "", "", "", ""];
    }

    function save5Keys(arr) {
        const clean = [0, 1, 2, 3, 4].map(i => String((arr && arr[i]) || "").trim());
        try { localStorage.setItem(LS_KEYS, JSON.stringify(clean)); } catch (e) {}
        return clean;
    }

    function getActive5Keys() {
        const keys = getSaved5Keys();
        const out = [];
        const seen = new Set();
        keys.forEach((k, idx) => {
            if (k && !seen.has(k)) {
                seen.add(k);
                out.push({ slotIdx: idx, label: `Key ${idx + 1}`, key: k });
            }
        });
        return out;
    }

    function getSavedModelId() {
        try { return localStorage.getItem(LS_MODEL) || DEFAULT_MODEL_ID; } catch (e) { return DEFAULT_MODEL_ID; }
    }
    function saveModelId(m) {
        try { localStorage.setItem(LS_MODEL, String(m || DEFAULT_MODEL_ID).trim()); } catch (e) {}
    }

    function getSavedThinking() {
        try { return localStorage.getItem(LS_THINKING) || "HIGH"; } catch (e) { return "HIGH"; }
    }
    function saveThinking(lvl) {
        try { localStorage.setItem(LS_THINKING, String(lvl || "HIGH").toUpperCase()); } catch (e) {}
    }

    function resolveStep1FastThinking(userThink) {
        const t = String(userThink || "HIGH").toUpperCase();
        if (t === "LOW" || t === "AUTO" || t === "MEDIUM") return t;
        return "MEDIUM";
    }

    function normalizeThinkingForModel(modelId, rawLevel) {
        const m = String(modelId || "").toLowerCase();
        const lvl = String(rawLevel || "HIGH").trim().toUpperCase();
        if (!lvl || lvl === "AUTO") return null;
        if (/gemini-2\.|gemini-1\.|gemma/i.test(m)) return null;
        if (/carbon|argon/i.test(m)) return ["LOW", "MEDIUM", "HIGH"].includes(lvl) ? lvl : "HIGH";
        if (/hydrogen|neon/i.test(m)) return ["LOW", "MEDIUM", "HIGH", "XHIGH"].includes(lvl) ? lvl : "HIGH";
        if (/helium/i.test(m)) return ["MINIMAL", "LOW", "MEDIUM", "HIGH", "XHIGH"].includes(lvl) ? lvl : "HIGH";
        return ["LOW", "MEDIUM", "HIGH"].includes(lvl) ? lvl : "HIGH";
    }

    function getPromptStorageKeys(tabKey) {
        return tabKey === "matrix"
            ? { libKey: LS_PROMPTS_T2, actKey: LS_ACTIVE_P_T2, defaults: DEFAULT_PROMPTS_TAB2 }
            : { libKey: LS_PROMPTS_T3, actKey: LS_ACTIVE_P_T3, defaults: DEFAULT_PROMPTS_TAB3 };
    }

    function getPromptLibForTab(tabKey) {
        const cfg = getPromptStorageKeys(tabKey);
        try {
            const raw = localStorage.getItem(cfg.libKey);
            if (raw) {
                const parsed = JSON.parse(raw);
                if (Array.isArray(parsed) && parsed.length > 0) return parsed;
            }
        } catch (e) {}
        return cfg.defaults.map(x => ({ ...x }));
    }

    function savePromptLibForTab(tabKey, list) {
        const cfg = getPromptStorageKeys(tabKey);
        try { localStorage.setItem(cfg.libKey, JSON.stringify(list || [])); } catch (e) {}
    }

    function getActivePromptIdForTab(tabKey) {
        const cfg = getPromptStorageKeys(tabKey);
        try { return localStorage.getItem(cfg.actKey) || cfg.defaults[0].id; } catch (e) { return cfg.defaults[0].id; }
    }

    function setActivePromptIdForTab(tabKey, id) {
        const cfg = getPromptStorageKeys(tabKey);
        try { localStorage.setItem(cfg.actKey, String(id || "")); } catch (e) {}
    }

    // =========================================================================
    // 2. NẠP LƯỜI THƯ VIỆN ĐỌC .DOCX (JSZIP), .PDF (PDF.JS) & AUTO-PDF-SMART-ENGINE
    // =========================================================================
    function loadScriptOnce(url) {
        return new Promise((resolve, reject) => {
            const s = document.createElement("script");
            s.src = url;
            s.onload = resolve;
            s.onerror = () => reject(new Error(`Không tải được thư viện: ${url}`));
            document.head.appendChild(s);
        });
    }

    async function ensureDocLibrariesLoaded({ needZip = false, needPdf = false, needSmartEngine = false } = {}) {
        if (needZip && typeof window.JSZip === "undefined") {
            if (!_libLoadingPromises.jszip) {
                _libLoadingPromises.jszip = loadScriptOnce("https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js")
                    .catch(err => { _libLoadingPromises.jszip = null; throw err; });
            }
            await _libLoadingPromises.jszip;
        }
        if (needPdf && typeof window.pdfjsLib === "undefined") {
            if (!_libLoadingPromises.pdfjs) {
                _libLoadingPromises.pdfjs = loadScriptOnce("https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js")
                    .then(() => {
                        if (window.pdfjsLib && window.pdfjsLib.GlobalWorkerOptions) {
                            window.pdfjsLib.GlobalWorkerOptions.workerSrc = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
                        }
                    })
                    .catch(err => { _libLoadingPromises.pdfjs = null; throw err; });
            }
            await _libLoadingPromises.pdfjs;
        }
        if (needSmartEngine && typeof window.AutoPdfSmartEngine === "undefined") {
            if (!_libLoadingPromises.smartEngine) {
                _libLoadingPromises.smartEngine = loadScriptOnce("auto-pdf-smart-engine.js")
                    .catch(err => { _libLoadingPromises.smartEngine = null; throw err; });
            }
            await _libLoadingPromises.smartEngine;
        }
    }

    function arrayBufferToBase64(buffer) {
        const bytes = new Uint8Array(buffer);
        const chunk = 0x8000;
        let binary = "";
        for (let i = 0; i < bytes.length; i += chunk) {
            binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
        }
        return btoa(binary);
    }

    function base64ToFileObj(base64Str, mimeType = "image/png", filename = "sample_img.png") {
        const cleanB64 = String(base64Str || "").replace(/^data:[^;]+;base64,/, "");
        const binStr = atob(cleanB64);
        const len = binStr.length;
        const arr = new Uint8Array(len);
        for (let i = 0; i < len; i++) arr[i] = binStr.charCodeAt(i);
        const blob = new Blob([arr], { type: mimeType || "image/png" });
        return new File([blob], filename, { type: mimeType || "image/png" });
    }

    function getDirectChild(el, localName) {
        if (!el || !el.childNodes) return null;
        for (let i = 0; i < el.childNodes.length; i++) {
            const c = el.childNodes[i];
            if (c.nodeType === 1 && c.localName === localName) return c;
        }
        return null;
    }

    function getDirectChildren(el, localName) {
        const res = [];
        if (!el || !el.childNodes) return res;
        for (let i = 0; i < el.childNodes.length; i++) {
            const c = el.childNodes[i];
            if (c.nodeType === 1 && c.localName === localName) res.push(c);
        }
        return res;
    }

    function getOmmlAttr(pr, name) {
        const ch = getDirectChild(pr, name);
        return ch ? (ch.getAttribute("m:val") || ch.getAttribute("w:val") || ch.getAttribute("val") || "") : "";
    }

    function ommlToLatex(node) {
        if (!node) return "";
        if (node.nodeType === 3) return node.nodeValue || "";
        if (node.nodeType !== 1) return "";
        const ln = node.localName;
        if (["oMathPara", "oMath", "e", "num", "den", "sup", "sub", "deg", "lim", "fName"].includes(ln)) {
            let s = ""; for (let i = 0; i < node.childNodes.length; i++) s += ommlToLatex(node.childNodes[i]); return s;
        }
        if (ln === "r") {
            const ts = node.getElementsByTagNameNS("*", "t");
            let s = ""; for (let i = 0; i < ts.length; i++) s += ts[i].textContent || ""; return s;
        }
        if (ln === "f") return `\\frac{${ommlToLatex(getDirectChild(node, "num")).trim()}}{${ommlToLatex(getDirectChild(node, "den")).trim()}}`;
        if (ln === "rad") {
            const d = ommlToLatex(getDirectChild(node, "deg")).trim(), e = ommlToLatex(getDirectChild(node, "e")).trim();
            return d ? `\\sqrt[${d}]{${e}}` : `\\sqrt{${e}}`;
        }
        if (ln === "sSup") return `${ommlToLatex(getDirectChild(node, "e")).trim()}^{${ommlToLatex(getDirectChild(node, "sup")).trim()}}`;
        if (ln === "sSub") return `${ommlToLatex(getDirectChild(node, "e")).trim()}_{${ommlToLatex(getDirectChild(node, "sub")).trim()}}`;
        if (ln === "sSubSup") return `${ommlToLatex(getDirectChild(node, "e")).trim()}_{${ommlToLatex(getDirectChild(node, "sub")).trim()}}^{${ommlToLatex(getDirectChild(node, "sup")).trim()}}`;
        if (ln === "d") {
            const pr = getDirectChild(node, "dPr"), beg = getOmmlAttr(pr, "begChr") || "(", end = getOmmlAttr(pr, "endChr") || ")";
            const eNodes = getDirectChildren(node, "e");
            if (eNodes.length === 1 && getDirectChild(eNodes[0], "eqArr") && beg === "{") {
                const rows = getDirectChildren(getDirectChild(eNodes[0], "eqArr"), "e").map(r => ommlToLatex(r).trim());
                return `\\begin{cases} ${rows.join(" \\\\ ")} \\end{cases}`;
            }
            return `\\left${beg === "{" ? "\\{" : beg}${eNodes.map(e => ommlToLatex(e).trim()).join(", ")}\\right${end === "}" ? "\\}" : (end || ".")}`;
        }
        let s = ""; for (let i = 0; i < node.childNodes.length; i++) s += ommlToLatex(node.childNodes[i]); return s;
    }

    async function extractDocxTextAndMedia(file, includeImages = false) {
        await ensureDocLibrariesLoaded({ needZip: true });
        const zip = await window.JSZip.loadAsync(await file.arrayBuffer());
        const xmlFile = zip.file("word/document.xml");
        if (!xmlFile) throw new Error(`File "${file.name}" không phải .docx hợp lệ.`);

        const docXml = new DOMParser().parseFromString(await xmlFile.async("string"), "application/xml");
        const relsStr = zip.file("word/_rels/document.xml.rels") ? await zip.file("word/_rels/document.xml.rels").async("string") : "";
        const relsMap = {};
        if (relsStr) {
            const relsXml = new DOMParser().parseFromString(relsStr, "application/xml");
            const relNodes = relsXml.getElementsByTagName("Relationship");
            for (let i = 0; i < relNodes.length; i++) {
                const id = relNodes[i].getAttribute("Id"), target = relNodes[i].getAttribute("Target");
                if (id && target) relsMap[id] = target.replace(/^\/+/, "");
            }
        }

        const mediaMap = {};
        const mediaList = [];
        if (includeImages) {
            const sortedPaths = Object.keys(zip.files).sort();
            for (const path of sortedPaths) {
                if (/^word\/media\//i.test(path)) {
                    const ext = (path.split(".").pop() || "").toLowerCase();
                    if (["png", "jpg", "jpeg", "gif", "webp", "bmp"].includes(ext)) {
                        const b64 = await zip.file(path).async("base64");
                        const mime = (ext === "jpg" || ext === "jpeg") ? "image/jpeg" : `image/${ext}`;
                        const idx = mediaList.length + 1;
                        const item = {
                            index: idx,
                            path,
                            filename: path.split("/").pop(),
                            mime,
                            base64: b64,
                            dataUrl: `data:${mime};base64,${b64}`
                        };
                        mediaMap[path] = item;
                        mediaList.push(item);
                    }
                }
            }
        }

        const body = docXml.getElementsByTagNameNS("*", "body")[0];
        const lines = [];
        const walkP = (p) => {
            let txt = "";
            const rec = (n) => {
                if (!n || n.nodeType !== 1) return;
                const ln = n.localName;
                if (ln === "oMathPara" || ln === "oMath") { txt += `$${ommlToLatex(n).trim()}$`; return; }
                if (includeImages && (ln === "drawing" || ln === "pict")) {
                    const blips = n.getElementsByTagNameNS("*", "blip");
                    const imgDatas = n.getElementsByTagNameNS("*", "imagedata");
                    const ids = [];
                    for (let i = 0; i < blips.length; i++) ids.push(blips[i].getAttribute("r:embed") || blips[i].getAttribute("embed"));
                    for (let i = 0; i < imgDatas.length; i++) ids.push(imgDatas[i].getAttribute("r:id") || imgDatas[i].getAttribute("id"));
                    ids.filter(Boolean).forEach(rId => {
                        const target = relsMap[rId];
                        if (!target) return;
                        const fullPath = target.startsWith("word/") ? target : `word/${target}`;
                        const m = mediaMap[fullPath];
                        if (m) txt += ` [ẢNH_WORD_${m.index}] `;
                    });
                    return;
                }
                if (ln === "t") { txt += n.textContent || ""; return; }
                if (ln === "tab") { txt += " "; return; }
                if (ln === "br") { txt += "\n"; return; }
                for (let i = 0; i < n.childNodes.length; i++) rec(n.childNodes[i]);
            };
            rec(p);
            return txt.trim();
        };

        if (body) {
            for (let i = 0; i < body.childNodes.length; i++) {
                const ch = body.childNodes[i];
                if (ch.nodeType !== 1) continue;
                if (ch.localName === "p") {
                    const l = walkP(ch);
                    if (l) lines.push(l);
                } else if (ch.localName === "tbl") {
                    getDirectChildren(ch, "tr").forEach(tr => {
                        const row = getDirectChildren(tr, "tc").map(tc => getDirectChildren(tc, "p").map(walkP).filter(Boolean).join(" ")).join(" | ");
                        if (row.trim()) lines.push("| " + row + " |");
                    });
                }
            }
        }

        return { text: lines.join("\n").trim(), mediaList };
    }

    async function extractPdfTextPreview(file, maxPages = 35) {
        try {
            await ensureDocLibrariesLoaded({ needPdf: true });
            const doc = await window.pdfjsLib.getDocument({ data: await file.arrayBuffer() }).promise;
            const total = Math.min(doc.numPages || 0, maxPages);
            const pagesText = [];
            for (let p = 1; p <= total; p++) {
                const page = await doc.getPage(p);
                const tc = await page.getTextContent();
                const items = (tc && Array.isArray(tc.items)) ? tc.items : [];
                let line = "";
                let prevY = null;
                items.forEach(it => {
                    const y = it.transform ? it.transform[5] : 0;
                    if (prevY !== null && Math.abs(y - prevY) > 6) line += "\n";
                    line += (it.str || "") + " ";
                    prevY = y;
                });
                if (line.trim()) pagesText.push(`--- TRANG ${p} ---\n${line.trim()}`);
            }
            return { text: pagesText.join("\n\n"), numPages: doc.numPages || total };
        } catch (e) {
            return { text: "", numPages: 0 };
        }
    }

    // =========================================================================
    // 2.5. TỰ ĐỘNG CẮT ẢNH TỪ PDF/DOCX CHO CÂU GIỮ HÌNH GỐC & UP SONG SONG CLOUDINARY + DRIVE GAS
    // =========================================================================
    async function uploadSampleImageFileDualToCloudAndDrive(file, qObj, contextTitle = "AI_Sang_Tac_Tuong_Tu") {
        if (!file || !qObj) return null;
        if (typeof ensureQbankImageBackupModuleLoaded === "function") {
            await ensureQbankImageBackupModuleLoaded();
        }
        const effectiveKey = qObj.imageKey || `img_q_${qObj.id}`;
        const safeContext = String(contextTitle || qObj.suggestedFolderName || "AI_Sang_Tac_Tuong_Tu").trim();

        if (typeof window.uploadDualQuestionImage === "function") {
            const res = await window.uploadDualQuestionImage(file, qObj, {
                contextTitle: safeContext,
                imgKey: effectiveKey,
                onBackupComplete: (updatedQ) => {
                    const liveQ = (typeof findQbankOrAiQuestionById === "function" ? findQbankOrAiQuestionById(qObj.id) : null) || updatedQ || qObj;
                    const syncTarget = (target) => {
                        if (!target) return;
                        delete target._isReplacingImage;
                        target._driveBackingUp = false;
                        target._driveJustSaved = true;
                        target._driveSaveFailed = false;
                        if (updatedQ) {
                            ["imageDriveFileId", "imageBackupUrl", "imageDriveUrl", "imageDriveFolderUrl", "imageDrivePath", "imageDriveFilename", "imageBackedUpAt"].forEach(k => {
                                if (updatedQ[k] !== undefined) target[k] = updatedQ[k];
                            });
                            if (updatedQ.imageSources && typeof updatedQ.imageSources === "object") {
                                target.imageSources = { ...updatedQ.imageSources };
                            }
                        }
                        if (window.QImgHelper && typeof window.QImgHelper.syncQuestionSourcesFields === "function") {
                            window.QImgHelper.syncQuestionSourcesFields(target, typeof qbankState !== "undefined" ? qbankState.imagesMap : {});
                        }
                    };
                    syncTarget(qObj);
                    if (liveQ && liveQ !== qObj) syncTarget(liveQ);

                    if (typeof qbankState !== "undefined") {
                        if (!qbankState.imagesMap) qbankState.imagesMap = {};
                        if (qObj.imageUrl) qbankState.imagesMap[effectiveKey] = qObj.imageUrl;
                    }
                    if (typeof updateCardDriveBadgeInDOM === "function") updateCardDriveBadgeInDOM(qObj.id, liveQ || qObj);
                    if (typeof updateAutoBackupButtonUI === "function") updateAutoBackupButtonUI();
                    if (typeof refreshQbankExamPreviewModalIfOpen === "function") refreshQbankExamPreviewModalIfOpen();
                },
                onBackupFailed: (updatedQ) => {
                    const liveQ = (typeof findQbankOrAiQuestionById === "function" ? findQbankOrAiQuestionById(qObj.id) : null) || updatedQ || qObj;
                    [qObj, liveQ].forEach(t => {
                        if (!t) return;
                        delete t._isReplacingImage;
                        t._driveBackingUp = false;
                        t._driveSaveFailed = true;
                    });
                    if (typeof updateCardDriveBadgeInDOM === "function") updateCardDriveBadgeInDOM(qObj.id, liveQ || qObj);
                }
            });

            qObj.imageUrl = res.primaryUrl;
            qObj.imageKey = effectiveKey;
            qObj.imageLockId = qObj.imageLockId || `qlock_ai_${Date.now().toString(36)}_${Math.floor(Math.random() * 9999)}`;
            qObj._imgLocked = true;
            qObj.preferredImageSource = "auto";
            delete qObj._tempDataUrl;
            delete qObj.needsImageDismissed;

            if (typeof window.isCloudinaryUrl === "function" && window.isCloudinaryUrl(res.primaryUrl)) {
                qObj.imageCloudinaryUrl = res.primaryUrl;
            }
            if (typeof qbankState !== "undefined") {
                if (!qbankState.imagesMap) qbankState.imagesMap = {};
                qbankState.imagesMap[effectiveKey] = res.primaryUrl;
            }
            if (window.QImgHelper && typeof window.QImgHelper.syncQuestionSourcesFields === "function") {
                window.QImgHelper.syncQuestionSourcesFields(qObj, typeof qbankState !== "undefined" ? qbankState.imagesMap : {});
            }
            return res.primaryUrl;
        }

        if (typeof window.uploadImageToHostOrDrive === "function") {
            const url = await window.uploadImageToHostOrDrive(file, `ai_crop_${qObj.id}`, qObj);
            qObj.imageUrl = url;
            qObj.imageKey = effectiveKey;
            qObj.imageLockId = qObj.imageLockId || `qlock_ai_${Date.now().toString(36)}_${Math.floor(Math.random() * 9999)}`;
            qObj._imgLocked = true;
            delete qObj._tempDataUrl;
            if (typeof qbankState !== "undefined") {
                if (!qbankState.imagesMap) qbankState.imagesMap = {};
                qbankState.imagesMap[effectiveKey] = url;
            }
            return url;
        }
        return null;
    }

    async function extractPdfCropsForTab3Items(pdfFile, targetEntries, onStatus = null, signal = null) {
        const cropFileByGlobalIdx = new Map();
        if (!pdfFile || !Array.isArray(targetEntries) || targetEntries.length === 0) return cropFileByGlobalIdx;

        try {
            if (typeof onStatus === "function") onStatus(`✂️ Đang nạp bộ cắt ảnh thông minh cho ${targetEntries.length} câu có hình từ PDF...`);
            await ensureDocLibrariesLoaded({ needPdf: true, needSmartEngine: true });
            if (!window.AutoPdfSmartEngine) return cropFileByGlobalIdx;

            const pdf = await window.pdfjsLib.getDocument({ data: await pdfFile.arrayBuffer() }).promise;
            const numPages = pdf.numPages || 0;
            if (numPages <= 0) return cropFileByGlobalIdx;

            const pagesToRenderSet = new Set();
            if (numPages <= 16) {
                for (let p = 1; p <= numPages; p++) pagesToRenderSet.add(p);
            } else {
                pagesToRenderSet.add(1);
                pagesToRenderSet.add(2);
                let hasAnyPageNum = false;
                targetEntries.forEach(te => {
                    const pn = parseInt(te.item.pageNum, 10);
                    if (pn >= 1 && pn <= numPages) {
                        hasAnyPageNum = true;
                        for (let d = -1; d <= 1; d++) {
                            const np = pn + d;
                            if (np >= 1 && np <= numPages) pagesToRenderSet.add(np);
                        }
                    }
                });
                if (!hasAnyPageNum) {
                    const lim = Math.min(numPages, 20);
                    for (let p = 1; p <= lim; p++) pagesToRenderSet.add(p);
                }
            }

            const orderedPages = Array.from(pagesToRenderSet).sort((a, b) => a - b);
            const pages = [];
            const RENDER_SCALE = 2.0;

            for (let i = 0; i < orderedPages.length; i++) {
                if (signal && signal.aborted) return cropFileByGlobalIdx;
                const pNum = orderedPages[i];
                if (typeof onStatus === "function") onStatus(`✂️ Đang phân tích hình trang PDF ${pNum} (${i + 1}/${orderedPages.length})...`);
                const page = await pdf.getPage(pNum);
                const viewport = page.getViewport({ scale: RENDER_SCALE });
                const canvas = document.createElement("canvas");
                canvas.width = Math.ceil(viewport.width);
                canvas.height = Math.ceil(viewport.height);
                const ctx = canvas.getContext("2d", { willReadFrequently: true });
                ctx.fillStyle = "#ffffff";
                ctx.fillRect(0, 0, canvas.width, canvas.height);
                await page.render({ canvasContext: ctx, viewport }).promise;
                const tc = await page.getTextContent();
                const opList = await page.getOperatorList();
                const visualBoxes = window.AutoPdfSmartEngine.extractVisualBoxesFromPage(opList, viewport, canvas.width, canvas.height);
                pages.push({
                    pageNum: pNum,
                    canvas,
                    viewport,
                    textItems: (tc && Array.isArray(tc.items)) ? tc.items : [],
                    visualBoxes
                });
            }

            const pdfDocEntry = { pdfId: "tab3_sample_pdf", pdfIndex: 0, fileName: pdfFile.name, pages };
            window.AutoPdfSmartEngine.analyzePdfDocument(pdfDocEntry, RENDER_SCALE);

            const runCropPass = (entriesList, useAnchorRawText = false) => {
                const examQuestions = entriesList.map((te, idx) => ({
                    id: idx + 1,
                    question: useAnchorRawText ? (te._anchorRawText || te.item.sampleText || "") : (te.item.sampleText || ""),
                    needsImage: true
                }));
                return window.AutoPdfSmartEngine.runSmartMultiPdfAutoExtract({
                    pdfDocs: [pdfDocEntry],
                    examObj: { questions: examQuestions },
                    parseQuestionAddressInfo: (q) => {
                        const te = entriesList[q.id - 1];
                        return {
                            cauNum: te ? (parseInt(te.item.stt, 10) || (te.globalIdx + 1)) : q.id,
                            trangNum: (te && te.item.pageNum) ? parseInt(te.item.pageNum, 10) : null,
                            cleanMatchText: q.question,
                            commentText: pdfFile.name
                        };
                    },
                    renderScale: RENDER_SCALE
                });
            };

            const pass1 = runCropPass(targetEntries, false);
            const fallbackEntries = [];

            const cropResultToFile = (res, cauNo) => new Promise((resolve) => {
                if (!res || !res.cropped || !res.rect || !res.rec || !res.rec.canvas) return resolve(null);
                const { x, y, w, h } = res.rect;
                const c = document.createElement("canvas");
                c.width = Math.max(10, Math.round(w));
                c.height = Math.max(10, Math.round(h));
                const cCtx = c.getContext("2d");
                cCtx.fillStyle = "#ffffff";
                cCtx.fillRect(0, 0, c.width, c.height);
                cCtx.drawImage(res.rec.canvas, x, y, w, h, 0, 0, c.width, c.height);
                c.toBlob((blob) => {
                    if (!blob) return resolve(null);
                    resolve(new File([blob], `sample_crop_cau${cauNo}.png`, { type: "image/png" }));
                }, "image/png");
            });

            for (let i = 0; i < targetEntries.length; i++) {
                const te = targetEntries[i];
                const res = pass1.resultsByQIdx ? pass1.resultsByQIdx[i] : null;
                if (res && res.cropped) {
                    const fObj = await cropResultToFile(res, parseInt(te.item.stt, 10) || (te.globalIdx + 1));
                    if (fObj) cropFileByGlobalIdx.set(te.globalIdx, fObj);
                } else {
                    const targetCau = parseInt(te.item.stt, 10) || (te.globalIdx + 1);
                    const targetPg = parseInt(te.item.pageNum, 10) || null;
                    const anchors = pdfDocEntry.anchors || [];
                    const directAnchor = anchors.find(a => !a.isSolutionLike && a.qNum === targetCau && (!targetPg || a.pageNum === targetPg))
                        || anchors.find(a => !a.isSolutionLike && a.qNum === targetCau);
                    if (directAnchor && directAnchor.rawText) {
                        fallbackEntries.push({ ...te, _anchorRawText: directAnchor.rawText });
                    }
                }
            }

            if (fallbackEntries.length > 0) {
                const pass2 = runCropPass(fallbackEntries, true);
                for (let i = 0; i < fallbackEntries.length; i++) {
                    const te = fallbackEntries[i];
                    const res = pass2.resultsByQIdx ? pass2.resultsByQIdx[i] : null;
                    if (res && res.cropped) {
                        const fObj = await cropResultToFile(res, parseInt(te.item.stt, 10) || (te.globalIdx + 1));
                        if (fObj) cropFileByGlobalIdx.set(te.globalIdx, fObj);
                    }
                }
            }
        } catch (err) {
            console.warn("Auto-crop PDF sample warning:", err);
        }

        return cropFileByGlobalIdx;
    }

    // =========================================================================
    // 3. BỘ ĐỌC & CỨU JSON CHỐNG LỖI LATEX / CẮT CỤT (KHÔNG DÙNG new Function)
    // =========================================================================
    function stripTrailingCommasOutsideStrings(str) {
        const s = String(str || "");
        let out = "";
        let inString = false;
        let escaped = false;
        for (let i = 0; i < s.length; i++) {
            const ch = s[i];
            if (inString) {
                out += ch;
                if (escaped) escaped = false;
                else if (ch === "\\") escaped = true;
                else if (ch === '"') inString = false;
                continue;
            }
            if (ch === '"') {
                inString = true;
                out += ch;
                continue;
            }
            if (ch === ",") {
                let j = i + 1;
                while (j < s.length && /\s/.test(s[j])) j++;
                if (s[j] === "}" || s[j] === "]") continue;
            }
            out += ch;
        }
        return out;
    }

    function repairJsonBackslashesAndNewlines(str) {
        const s = String(str || "");
        let out = "";
        let inString = false;
        const latexCmdRe = /^(?:frac|forall|fbox|flat|frown|text|textcolor|textstyle|textbf|textit|textrm|therefore|thickapprox|times|tan|tanh|theta|tau|tfrac|tilde|triangle|triangleq|to(?![a-z])|top(?![a-z])|right|rightarrow|Rightarrow|rho|rfloor|rceil|rangle|rm(?![a-z])|root|beta|begin|binom|boxed|bmatrix|bmod|bold|boldsymbol|bullet|big|bigcap|bigcup|bar(?![a-z])|bot(?![a-z])|because|backslash|bowtie|backsim|neq|notin|nabla|newline|ne(?![a-z])|ni(?![a-z])|not(?![a-z])|nu(?![a-z])|neg(?![a-z])|natural|nless|ngtr|nparallel|nrightarrow)/;

        for (let i = 0; i < s.length; i++) {
            const ch = s[i];
            if (!inString) {
                if (ch === '"') inString = true;
                out += ch;
                continue;
            }
            if (ch === '"') {
                inString = false;
                out += '"';
                continue;
            }
            if (ch === "\\") {
                const next = s[i + 1];
                if (next === undefined) { out += "\\\\"; continue; }
                if (next === '"' || next === "\\" || next === "/") { out += "\\" + next; i++; continue; }
                if (next === "u" && /^[0-9a-fA-F]{4}$/.test(s.slice(i + 2, i + 6))) {
                    out += s.slice(i, i + 6); i += 5; continue;
                }
                if (next === "f" || next === "t" || next === "r" || next === "b" || next === "n") {
                    if (latexCmdRe.test(s.slice(i + 1, i + 24))) out += "\\\\";
                    else { out += "\\" + next; i++; }
                    continue;
                }
                out += "\\\\";
                continue;
            }
            const code = ch.charCodeAt(0);
            if (code < 0x20) {
                out += (ch === "\n" ? "\\n" : (ch === "\r" ? "\\r" : (ch === "\t" ? "\\t" : " ")));
                continue;
            }
            out += ch;
        }
        return out;
    }

    function extractBalancedJsonFrom(txt, startIdx) {
        const openCh = txt[startIdx];
        const closeCh = openCh === "[" ? "]" : "}";
        let depth = 0;
        let inString = false;
        let escaped = false;
        for (let i = startIdx; i < txt.length; i++) {
            const ch = txt[i];
            if (inString) {
                if (escaped) escaped = false;
                else if (ch === "\\") escaped = true;
                else if (ch === '"') inString = false;
                continue;
            }
            if (ch === '"') { inString = true; continue; }
            if (ch === openCh) depth++;
            else if (ch === closeCh) {
                depth--;
                if (depth === 0) return { slice: txt.slice(startIdx, i + 1), closed: true };
            }
        }
        return { slice: txt.slice(startIdx), closed: false };
    }

    function closeTruncatedJson(str) {
        const s = String(str || "");
        const stack = [];
        let inString = false;
        let escaped = false;
        for (let i = 0; i < s.length; i++) {
            const ch = s[i];
            if (inString) {
                if (escaped) escaped = false;
                else if (ch === "\\") escaped = true;
                else if (ch === '"') inString = false;
                continue;
            }
            if (ch === '"') inString = true;
            else if (ch === "{" || ch === "[") stack.push(ch);
            else if (ch === "}" && stack[stack.length - 1] === "{") stack.pop();
            else if (ch === "]" && stack[stack.length - 1] === "[") stack.pop();
        }
        let out = s;
        if (inString) {
            if (escaped) out = out.slice(0, -1);
            out += '"';
        }
        out = out.replace(/,\s*$/, "");
        if (/:\s*$/.test(out)) out += "null";
        while (stack.length > 0) {
            const open = stack.pop();
            out += (open === "{" ? "}" : "]");
        }
        return stripTrailingCommasOutsideStrings(out);
    }

    function salvagePartialArrayResponse(rawBody, expectedKeys = ["results", "items", "rows", "questions"]) {
        const s = String(rawBody || "");
        for (let k = 0; k < expectedKeys.length; k++) {
            const keyName = expectedKeys[k];
            const keyRe = new RegExp(`"${keyName}"\\s*:\\s*\\[`, "i");
            const m = s.match(keyRe);
            if (!m) continue;

            const arrStart = m.index + m[0].length;
            const salvaged = [];
            let i = arrStart;
            let inString = false;
            let escaped = false;

            while (i < s.length) {
                const ch = s[i];
                if (inString) {
                    if (escaped) escaped = false;
                    else if (ch === "\\") escaped = true;
                    else if (ch === '"') inString = false;
                    i++;
                    continue;
                }
                if (ch === '"') { inString = true; i++; continue; }
                if (ch === "]") break;
                if (ch === "{") {
                    const ext = extractBalancedJsonFrom(s, i);
                    if (!ext.closed) break;
                    const itemSlice = ext.slice;
                    let parsedItem = null;
                    const candidates = [
                        itemSlice,
                        stripTrailingCommasOutsideStrings(itemSlice),
                        repairJsonBackslashesAndNewlines(stripTrailingCommasOutsideStrings(itemSlice))
                    ];
                    for (let c = 0; c < candidates.length; c++) {
                        try { parsedItem = JSON.parse(candidates[c]); break; } catch (e) {}
                    }
                    if (parsedItem && typeof parsedItem === "object") {
                        salvaged.push(parsedItem);
                    }
                    i += itemSlice.length;
                    continue;
                }
                i++;
            }

            if (salvaged.length > 0) {
                return { [keyName]: salvaged, _partialSalvaged: true };
            }
        }
        return null;
    }

    function extractCandidateJsonTexts(rawText, expectedKeys = ["results", "items", "rows", "questions"]) {
        const txt = String(rawText || "").replace(/^\uFEFF/, "").trim();
        const candidates = [];

        const fenceRe = /```(?:json|javascript|js)?\s*([\s\S]*?)```/gi;
        const fencedBlocks = [];
        let m;
        while ((m = fenceRe.exec(txt)) !== null) {
            if (m[1] && m[1].trim()) fencedBlocks.push(m[1].trim());
        }
        fencedBlocks.sort((a, b) => {
            const aHasKey = expectedKeys.some(k => a.includes(`"${k}"`)) ? 1 : 0;
            const bHasKey = expectedKeys.some(k => b.includes(`"${k}"`)) ? 1 : 0;
            if (aHasKey !== bHasKey) return bHasKey - aHasKey;
            return b.length - a.length;
        });
        fencedBlocks.forEach(b => candidates.push(b));

        const strippedFence = txt.replace(/^```(?:json|javascript|js)?\s*/i, "").replace(/```\s*$/, "").trim();
        if (strippedFence && !candidates.includes(strippedFence)) candidates.push(strippedFence);

        return candidates;
    }

    function parseAiJsonRobust(rawText, expectedKeys = ["results", "items", "rows", "questions"]) {
        const candidates = extractCandidateJsonTexts(rawText, expectedKeys);
        let bestBodyForSalvage = "";

        for (let cIdx = 0; cIdx < candidates.length; cIdx++) {
            const cand = candidates[cIdx];
            const firstBrace = cand.indexOf("{");
            const firstArr = cand.indexOf("[");
            let startIdx = firstBrace;
            if (startIdx === -1) startIdx = firstArr;
            if (startIdx === -1) continue;

            const ext = extractBalancedJsonFrom(cand, startIdx);
            const body = ext.slice;
            if (body.length > bestBodyForSalvage.length) bestBodyForSalvage = body;

            const tryVariants = [body];
            const noTrailing = stripTrailingCommasOutsideStrings(body);
            if (noTrailing !== body) tryVariants.push(noTrailing);
            const repaired = repairJsonBackslashesAndNewlines(noTrailing);
            if (repaired !== noTrailing) tryVariants.push(repaired);

            if (!ext.closed) {
                const closedRaw = closeTruncatedJson(repaired);
                if (closedRaw) tryVariants.push(closedRaw);
            }

            for (let v = 0; v < tryVariants.length; v++) {
                try {
                    const parsed = JSON.parse(tryVariants[v]);
                    if (parsed && typeof parsed === "object") return parsed;
                } catch (e) {}
            }

            const salvaged = salvagePartialArrayResponse(repaired, expectedKeys) || salvagePartialArrayResponse(body, expectedKeys);
            if (salvaged) return salvaged;
        }

        if (bestBodyForSalvage) {
            const salvagedLast = salvagePartialArrayResponse(repairJsonBackslashesAndNewlines(bestBodyForSalvage), expectedKeys);
            if (salvagedLast) return salvagedLast;
        }

        throw new Error("AI trả về JSON chưa đúng định dạng hoặc bị ngắt giữa chừng (đã tự động kích hoạt cứu dữ liệu nhưng chưa đủ cấu trúc).");
    }

    // =========================================================================
    // 4. GỌI GEMINI API (SSE STREAM + ABORT SIGNAL + JSON VALIDATION RETRY + FALLBACK)
    // =========================================================================
    async function callGeminiSingleRequest(apiKey, modelId, thinkingLevel, parts, maxTokens = 32768, signal = null) {
        const cleanModel = String(modelId || DEFAULT_MODEL_ID).replace(/^models\//, "");
        const resolvedThink = normalizeThinkingForModel(cleanModel, thinkingLevel);
        const generationConfig = { temperature: 0.2, maxOutputTokens: maxTokens };
        if (resolvedThink) generationConfig.thinkingConfig = { thinkingLevel: resolvedThink };

        const payload = JSON.stringify({ contents: [{ role: "user", parts }], generationConfig });
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(cleanModel)}:streamGenerateContent?alt=sse`;
        const res = await fetch(url, {
            method: "POST",
            headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
            body: payload,
            signal: signal || undefined
        });

        if (!res.ok) {
            const errTxt = await res.text().catch(() => "");
            let data = null; try { data = JSON.parse(errTxt); } catch (e) {}
            const err = new Error((data && data.error && data.error.message) || `Lỗi Gemini HTTP ${res.status}`);
            err.httpStatus = res.status;
            throw err;
        }

        if (!res.body || typeof res.body.getReader !== "function") {
            const fbUrl = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(cleanModel)}:generateContent`;
            const fbRes = await fetch(fbUrl, {
                method: "POST",
                headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
                body: payload,
                signal: signal || undefined
            });
            const fbData = await fbRes.json().catch(() => null);
            if (!fbRes.ok) throw new Error((fbData && fbData.error && fbData.error.message) || `HTTP ${fbRes.status}`);
            const cand = fbData && fbData.candidates && fbData.candidates[0];
            const out = cand && cand.content && Array.isArray(cand.content.parts)
                ? cand.content.parts.filter(p => !p.thought).map(p => p.text || "").join("\n") : "";
            if (!out) throw new Error("AI trả về rỗng.");
            return out;
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder("utf-8");
        let buf = "";
        let outText = "";

        try {
            while (true) {
                if (signal && signal.aborted) {
                    try { await reader.cancel(); } catch (e) {}
                    const abortErr = new Error("Đã dừng theo yêu cầu giáo viên.");
                    abortErr.name = "AbortError";
                    throw abortErr;
                }
                const { value, done } = await reader.read();
                if (done) break;
                buf += decoder.decode(value, { stream: true });
                const lines = buf.split(/\r?\n/);
                buf = lines.pop() || "";
                for (let i = 0; i < lines.length; i++) {
                    const line = lines[i].trim();
                    if (!line.startsWith("data:")) continue;
                    const js = line.slice(5).trim();
                    if (!js || js === "[DONE]") continue;
                    let chunk = null;
                    try { chunk = JSON.parse(js); } catch (e) { continue; }
                    if (chunk && chunk.error && chunk.error.message) {
                        const err = new Error(chunk.error.message);
                        err.httpStatus = chunk.error.code || 503;
                        throw err;
                    }
                    const cand = chunk && chunk.candidates && chunk.candidates[0];
                    const cParts = cand && cand.content && Array.isArray(cand.content.parts) ? cand.content.parts : [];
                    for (let j = 0; j < cParts.length; j++) {
                        if (cParts[j] && cParts[j].text && cParts[j].thought !== true) outText += cParts[j].text;
                    }
                }
            }
        } catch (streamErr) {
            if (streamErr && streamErr.name === "AbortError") throw streamErr;
            if (!outText) throw streamErr;
        }

        if (!outText) throw new Error("AI không trả về dữ liệu văn bản.");
        return outText;
    }

    function sleepWithAbort(ms, signal = null) {
        return new Promise((resolve, reject) => {
            if (signal && signal.aborted) {
                const abortErr = new Error("Đã dừng theo yêu cầu giáo viên.");
                abortErr.name = "AbortError";
                return reject(abortErr);
            }
            const timer = setTimeout(() => {
                if (signal) signal.removeEventListener("abort", onAbort);
                resolve();
            }, ms);
            const onAbort = () => {
                clearTimeout(timer);
                const abortErr = new Error("Đã dừng theo yêu cầu giáo viên.");
                abortErr.name = "AbortError";
                reject(abortErr);
            };
            if (signal) signal.addEventListener("abort", onAbort, { once: true });
        });
    }

    async function callGeminiJsonWithRetry({
        keys,
        primaryModel,
        thinkingLevel,
        parts,
        maxTokens = 32768,
        preferredKeyIdx = 0,
        signal = null,
        expectedKeys = ["results", "items", "rows", "questions"],
        onStatus = null
    }) {
        const activeKeys = (keys && keys.length) ? keys : getActive5Keys();
        if (!activeKeys.length) throw new Error("Vui lòng nhập ít nhất 1 API Key mới ở khung Cấu hình API Key!");

        const modelsToTry = Array.from(new Set([primaryModel || getSavedModelId(), ...MODEL_FALLBACK_CHAIN].filter(Boolean)));
        let lastErr = null;
        let bestSalvagedFallback = null;

        for (let mIdx = 0; mIdx < modelsToTry.length; mIdx++) {
            const model = modelsToTry[mIdx];
            for (let kOffset = 0; kOffset < activeKeys.length; kOffset++) {
                const keyObj = activeKeys[(preferredKeyIdx + kOffset) % activeKeys.length];
                for (let attempt = 0; attempt < 2; attempt++) {
                    if (signal && signal.aborted) {
                        const abortErr = new Error("Đã dừng theo yêu cầu giáo viên.");
                        abortErr.name = "AbortError";
                        throw abortErr;
                    }
                    try {
                        if (typeof onStatus === "function") {
                            onStatus(`🤖 Đang gọi ${model} (${keyObj.label})...`);
                        }
                        const rawText = await callGeminiSingleRequest(keyObj.key, model, thinkingLevel, parts, maxTokens, signal);
                        const parsed = parseAiJsonRobust(rawText, expectedKeys);
                        if (parsed && parsed._partialSalvaged) {
                            bestSalvagedFallback = parsed;
                            if (attempt === 0) {
                                await sleepWithAbort(1200, signal);
                                continue;
                            }
                        }
                        return parsed;
                    } catch (err) {
                        if (err && err.name === "AbortError") throw err;
                        lastErr = err;
                        const msg = String(err.message || "").toLowerCase();
                        const isFatalKey = (err.httpStatus === 401 || err.httpStatus === 403 || /api key not valid|api_key_invalid/i.test(msg));
                        if (isFatalKey) break;
                        if (attempt === 0) {
                            await sleepWithAbort(2000, signal);
                        }
                    }
                }
            }
        }

        if (bestSalvagedFallback) return bestSalvagedFallback;
        throw lastErr || new Error("Tất cả API Key hoặc Model đều đang quá tải!");
    }

    async function buildPartsWithOptionalFile(promptText, fileObj, extractedText, mediaList = []) {
        const parts = [{ text: promptText }];
        if (fileObj) {
            if (/\.pdf$/i.test(fileObj.name) && fileObj.size <= 14 * 1024 * 1024) {
                const b64 = arrayBufferToBase64(await fileObj.arrayBuffer());
                parts.push({ text: `\n--- FILE PDF ĐÍNH KÈM: ${fileObj.name} ---` });
                parts.push({ inline_data: { mime_type: "application/pdf", data: b64 } });
                if (extractedText) {
                    parts.push({ text: `\n--- VĂN BẢN TRÍCH XUẤT BỔ TRỢ TỪ PDF ---\n${extractedText.slice(0, 28000)}` });
                }
            } else if (extractedText) {
                parts.push({ text: `\n--- NỘI DUNG FILE ĐÍNH KÈM (${fileObj.name}) ---\n${extractedText.slice(0, 48000)}` });
                if (Array.isArray(mediaList) && mediaList.length > 0) {
                    const maxImgAttach = Math.min(mediaList.length, 25);
                    for (let i = 0; i < maxImgAttach; i++) {
                        const m = mediaList[i];
                        if (!m || !m.base64 || m.base64.length < 400) continue;
                        parts.push({ text: `Hình đính kèm [ẢNH_WORD_${m.index}]:` });
                        parts.push({ inline_data: { mime_type: m.mime, data: m.base64 } });
                    }
                }
            }
        }
        return parts;
    }

    // =========================================================================
    // 5. GIAO DIỆN CHUNG CHO 5 API KEY ĐỘC LẬP & PROMPT ĐỘC LẬP (TAB 2 & TAB 3)
    // =========================================================================
    function build5KeysSectionHtml() {
        const keys = getSaved5Keys();
        const activeCnt = keys.filter(Boolean).length;
        const curModel = getSavedModelId();
        const curThink = getSavedThinking();

        const modelsList = [...aiGenState.availableModels];
        if (curModel && !modelsList.some(m => m.id === curModel)) {
            modelsList.unshift({ id: curModel, label: `${curModel} (Đang lưu)` });
        }

        const keyRowsHtml = [0, 1, 2, 3, 4].map(i => {
            const val = keys[i] || "";
            return `
                <div class="qb-ai-key-row ${val ? "is-filled" : ""}" id="qb-ai-key-row-${i}">
                    <span class="qb-ai-key-tag">Key ${i + 1}</span>
                    <input type="${aiGenState.keysVisible ? "text" : "password"}" id="qb-ai-key-inp-${i}" class="qb-ai-key-input"
                        value="${escA(val)}"
                        placeholder="${i === 0 ? "Dán Gemini API Key #1 mới tinh (độc lập với AI Studio cũ)..." : `API Key #${i + 1} (có thể để trống)...`}"
                        oninput="onAgAiKeyInput(${i})">
                    <span class="qb-ai-key-pill ${val ? "ok" : ""}" id="qb-ai-key-pill-${i}">${val ? "Đã nhập" : "Trống"}</span>
                    <button type="button" class="qb-ai-mini-icon-btn" id="qb-ai-key-vis-${i}" onclick="toggleAgSingleKeyVis(${i})" title="Hiện / Ẩn Key #${i + 1}">${aiGenState.keysVisible ? "🙈" : "👁️"}</button>
                    <button type="button" class="qb-ai-mini-icon-btn" onclick="testAgSingleKey(${i})" title="Test riêng Key #${i + 1}">🧪</button>
                </div>
            `;
        }).join("");

        return `
            <div class="qb-ai-card">
                <div class="qb-ai-card-head" onclick="toggleAgKeysDrawer()" style="cursor:pointer;">
                    <div style="display:flex; align-items:center; gap:7px; flex-wrap:wrap;">
                        <span>🔑</span>
                        <b>Cấu hình 5 API Key riêng biệt (Độc lập hoàn toàn với AI Studio cũ)</b>
                        <span class="qb-ai-count-pill" id="qb-ai-key-count-pill">${activeCnt}/5 Key sẵn sàng • ${escH(curModel)} • ${escH(curThink)}</span>
                    </div>
                    <span id="qb-ai-keys-caret" style="font-size:11px; color:#5b21b6; font-weight:900;">▲ Thu gọn</span>
                </div>
                <div id="qb-ai-keys-body" style="display:flex; flex-direction:column; gap:7px; margin-top:8px;">
                    <div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center;">
                        <button type="button" class="qb-autogen-mini-btn" id="qb-ai-btn-vis-all" onclick="toggleAgAllKeysVis()">${aiGenState.keysVisible ? "🙈 Ẩn tất cả" : "👁️ Hiện tất cả"}</button>
                        <button type="button" class="qb-autogen-mini-btn" style="background:#dcfce7; color:#15803d; border-color:#86efac;" onclick="saveAgAll5Keys()">💾 Lưu 5 Key</button>
                        <button type="button" class="qb-autogen-mini-btn is-active" onclick="scanModelsAndTestAllAgKeys()">🔄 Quét Model &amp; Test tất cả</button>
                        <span id="qb-ai-keys-status" style="font-size:11px; font-weight:700; color:#475569; margin-left:4px;"></span>
                    </div>
                    <div class="qb-ai-keys-grid">${keyRowsHtml}</div>
                    <div class="qb-autogen-row" style="margin-top:2px;">
                        <div class="qb-autogen-field" style="flex:1.3;">
                            <label>🤖 Model mặc định (Ưu tiên Hydrogen → Helium → 3.8 Flash):</label>
                            <select id="qb-ai-model-sel" onchange="onAgModelSelectChange(this.value)">
                                ${modelsList.map(m => `<option value="${escA(m.id)}" ${m.id === curModel ? "selected" : ""}>${escH(m.label || m.id)}</option>`).join("")}
                            </select>
                        </div>
                        <div class="qb-autogen-field" style="flex:0.8; min-width:150px;">
                            <label>Hoặc gõ ID Model:</label>
                            <input type="text" id="qb-ai-model-custom" placeholder="VD: gemini-4-hydrogen" onchange="onAgCustomModelChange(this.value)">
                        </div>
                        <div class="qb-autogen-field" style="flex:1;">
                            <label>🧠 Thinking level (Bước 1 tự tối ưu nhanh, Bước 2 giữ nguyên):</label>
                            <select id="qb-ai-thinking-sel" onchange="onAgThinkingChange(this.value)">
                                ${THINKING_OPTIONS.map(t => `<option value="${escA(t.id)}" ${t.id === curThink ? "selected" : ""}>${escH(t.label)}</option>`).join("")}
                            </select>
                        </div>
                    </div>
                </div>
            </div>
        `;
    }

    function buildPromptSectionHtml(tabKey) {
        const prefix = tabKey === "matrix" ? "t2" : "t3";
        const lib = getPromptLibForTab(tabKey);
        const activeId = getActivePromptIdForTab(tabKey);
        const picked = lib.find(p => p.id === activeId) || lib[0];
        const isEditable = tabKey === "matrix" ? aiGenState.tab2PromptEdit : aiGenState.tab3PromptEdit;
        const hints = TAB_HINTS[tabKey] || [];
        const showHints = tabKey === "matrix" ? aiGenState.tab2ShowHint : aiGenState.tab3ShowHint;

        const hintItemsHtml = hints.map((h, i) => `
            <div class="qb-ai-hint-item" onclick="applyAgPromptHint('${tabKey}', ${i})" title="Nhấp để điền gợi ý chi tiết này vào ô Prompt">
                <div class="qb-ai-hint-title">${escH(h.label)} <span style="color:#0284c7;">(👆 Bấm để điền rõ lên ô)</span></div>
                <div class="qb-ai-hint-preview">${escH(h.text)}</div>
            </div>
        `).join("");

        return `
            <div class="qb-ai-card">
                <div class="qb-ai-card-head">
                    <span>📜 <b>Lệnh Prompt &amp; Mô tả riêng cho ${tabKey === "matrix" ? "Tab 2 (Ma trận)" : "Tab 3 (Đề mẫu)"}</b> <small style="color:#64748b;">(Độc lập hoàn toàn với AI Studio cũ)</small></span>
                    <div style="display:flex; gap:4px; flex-wrap:wrap;">
                        <label class="qb-autogen-mini-btn is-purple" title="Upload file Word (.docx) chứa nội dung Prompt">
                            📘 Upload Word <input type="file" accept=".docx" hidden onchange="handleAgUploadPromptDocx('${tabKey}', this)">
                        </label>
                        <button type="button" class="qb-autogen-mini-btn" id="qb-ai-${prefix}-edit-btn" onclick="toggleAgPromptEdit('${tabKey}')">${isEditable ? "🔓 Đang sửa" : "✏️ Sửa"}</button>
                        <button type="button" class="qb-autogen-mini-btn" style="background:#dcfce7; color:#15803d; border-color:#86efac;" onclick="saveAgPrompt('${tabKey}', false)">💾 Lưu</button>
                        <button type="button" class="qb-autogen-mini-btn" onclick="saveAgPrompt('${tabKey}', true)">➕ Lưu mới</button>
                        <button type="button" class="qb-autogen-mini-btn is-danger" onclick="deleteAgPrompt('${tabKey}')" title="Xóa mẫu đang chọn">🗑️</button>
                    </div>
                </div>

                <div class="qb-autogen-row" style="margin-top:6px;">
                    <select id="qb-ai-${prefix}-prompt-sel" class="qb-ai-sel" style="flex:1.2;" onchange="onAgPromptSelected('${tabKey}', this.value)">
                        ${lib.map(p => `<option value="${escA(p.id)}" ${p.id === picked.id ? "selected" : ""}>${escH(p.name)}</option>`).join("")}
                    </select>
                    <input type="text" id="qb-ai-${prefix}-prompt-name" class="qb-ai-inp" style="flex:0.8; max-width:240px;" value="${escA(picked ? picked.name : "")}" placeholder="Tên mẫu Prompt...">
                </div>

                <div class="qb-ai-hint-bar">
                    <button type="button" class="qb-autogen-mini-btn is-purple" onclick="toggleAgHintBox('${tabKey}')">
                        ${showHints ? "▲ Ẩn gợi ý mẫu Prompt chi tiết" : "💡 Xem gợi ý mẫu Prompt chi tiết (Bấm để chèn)"}
                    </button>
                    <button type="button" class="qb-autogen-mini-btn is-danger" onclick="clearAgPromptAndHints('${tabKey}')" title="Xóa sạch nội dung đang viết / gợi ý trong ô Prompt và Ghi chú">
                        🧹 Xóa gợi ý / Xóa trắng
                    </button>
                    <span style="font-size:10.5px; color:#64748b; font-weight:700;">✨ Nếu KHÔNG upload file, thầy hãy nhập chi tiết số câu, bài học, dạng toán vào ô mô tả dưới đây!</span>
                </div>

                <div class="qb-ai-hints-box ${showHints ? "show" : ""}" id="qb-ai-${prefix}-hints-box">
                    ${hintItemsHtml}
                </div>

                <textarea id="qb-ai-${prefix}-prompt-ta" class="qb-ai-textarea" ${isEditable ? "" : "readonly"}
                    placeholder="${escA(hints[0] ? hints[0].text : "Nhập nội dung Prompt hoặc mô tả chi tiết yêu cầu đề thi tại đây...")}">${escH(picked ? picked.content : "")}</textarea>

                <div>
                    <label style="display:block; font-size:11px; font-weight:800; color:#475569; margin-bottom:3px;">
                        ➕ Yêu cầu thêm / Mô tả cụ thể cho đợt đề này (Nếu không có file upload, nhập chi tiết số câu, bài học, dạng toán tại đây):
                    </label>
                    <textarea id="qb-ai-${prefix}-extra-ta" class="qb-ai-textarea is-short"
                        placeholder="${escA(hints[0] ? ("Gợi ý nhanh: " + hints[0].text.replace(/\n/g, " | ")) : "VD: Sinh 15 câu Chương 1 và Chương 2...")}"></textarea>
                </div>
            </div>
        `;
    }

    function buildTab3StrictnessSliderHtml() {
        const curLvl = Number(aiGenState.tab3Strictness) || 2;
        const meta = STRICTNESS_LEVEL_META[curLvl] || STRICTNESS_LEVEL_META[2];
        return `
            <div class="qb-ai-strictness-box">
                <div class="qb-ai-strictness-head">
                    <span>🎚️ Mức độ yêu cầu AI sáng tác giống dạng đề mẫu:</span>
                    <span class="qb-ai-strictness-badge" id="qb-ai-t3-strict-badge" style="color:${meta.color}; background:${meta.bg};">${escH(meta.badge)}</span>
                </div>
                <div class="qb-ai-strictness-slider-row">
                    <span style="font-size:10.5px; font-weight:800; color:#0284c7; white-space:nowrap;">50%</span>
                    <input type="range" min="1" max="3" step="1" value="${curLvl}" id="qb-ai-t3-strict-range" class="qb-ai-strictness-range"
                        oninput="onAgTab3StrictnessChange(this.value, false)" onchange="onAgTab3StrictnessChange(this.value, true)">
                    <span style="font-size:10.5px; font-weight:900; color:#c2410c; white-space:nowrap;">100% Tuyệt đối</span>
                </div>
                <div class="qb-ai-strictness-steps">
                    <button type="button" class="qb-ai-strictness-step-btn ${curLvl === 1 ? "active" : ""}" onclick="onAgTab3StrictnessChange(1, true)">
                        <b>Cấp độ 1 (~50% giống)</b><br><span style="font-weight:600; color:#64748b;">50% giống y hệt + 50% gần giống</span>
                    </button>
                    <button type="button" class="qb-ai-strictness-step-btn ${curLvl === 2 ? "active" : ""}" onclick="onAgTab3StrictnessChange(2, true)">
                        <b>Cấp độ 2 (~75% giống)</b><br><span style="font-weight:600; color:#64748b;">75% giống y hệt + 25% gần giống</span>
                    </button>
                    <button type="button" class="qb-ai-strictness-step-btn lvl-3 ${curLvl === 3 ? "active" : ""}" onclick="onAgTab3StrictnessChange(3, true)">
                        <b>Cấp độ 3 (100% Tuyệt đối)</b><br><span style="font-weight:600; color:#64748b;">Ép AI sáng tác giống dạng tuyệt đối</span>
                    </button>
                </div>
                <div id="qb-ai-t3-strict-desc" style="font-size:10.5px; font-weight:700; color:#475569;">💡 ${escH(meta.desc)}</div>
            </div>
        `;
    }

    function renderTab2Pane() {
        ensureExtraAiGenStyles();
        const host = document.getElementById("qb-ag-pane-matrix");
        if (!host) return;
        const f = aiGenState.tab2File;
        const filePill = f
            ? `<div class="qb-ai-file-pill"><span>${/\.pdf$/i.test(f.name) ? "📕" : "📘"} <b>${escH(f.name)}</b> <small>(${Math.max(1, Math.round(f.size / 1024))} KB)</small></span><button type="button" class="qb-autogen-mini-btn is-danger" onclick="clearAgTabFile('matrix')">✕ Bỏ file</button></div>`
            : `<span style="font-size:11.5px; color:#64748b; font-style:italic;">Chưa chọn file ma trận (Có thể bỏ trống để sinh theo Prompt mô tả bên dưới).</span>`;

        host.innerHTML = `
            ${build5KeysSectionHtml()}
            <div class="qb-ai-card">
                <div class="qb-ai-card-head">
                    <span>📋 <b>Bước 1: Nạp file Ma trận (PDF / Word .docx) hoặc bỏ trống để dùng Prompt mô tả</b></span>
                    <label class="qb-autogen-mini-btn is-active" style="cursor:pointer;">
                        📄 Chọn Ma trận (.pdf / .docx) <input type="file" accept=".pdf,.docx" hidden onchange="handleAgTabFileSelected('matrix', this)">
                    </label>
                </div>
                <div style="margin-top:6px;">${filePill}</div>
            </div>
            ${buildPromptSectionHtml("matrix")}
            <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap;">
                <span id="qb-ai-t2-status" style="font-size:12px; font-weight:800; color:#4c1d95;"></span>
                <button type="button" class="btn-qb-autogen-run" id="btn-qb-ai-t2-analyze" onclick="runTab2AiAnalyzeMatrix()">
                    🤖 Phân tích Ma trận &amp; Lập bảng kiểm duyệt Đủ/Thiếu
                </button>
            </div>
            <div id="qb-ai-t2-review-box"></div>
        `;
        renderTab2ReviewTable();
    }

    function renderTab3Pane() {
        ensureExtraAiGenStyles();
        const host = document.getElementById("qb-ag-pane-sample");
        if (!host) return;
        const f = aiGenState.tab3File;
        const filePill = f
            ? `<div class="qb-ai-file-pill"><span>${/\.pdf$/i.test(f.name) ? "📕" : "📘"} <b>${escH(f.name)}</b> <small>(${Math.max(1, Math.round(f.size / 1024))} KB${aiGenState.tab3DocxMediaList.length ? ` • ${aiGenState.tab3DocxMediaList.length} ảnh Word` : ""})</small></span><button type="button" class="qb-autogen-mini-btn is-danger" onclick="clearAgTabFile('sample')">✕ Bỏ file</button></div>`
            : `<span style="font-size:11.5px; color:#64748b; font-style:italic;">Chưa chọn file đề mẫu (Có thể bỏ trống để sinh theo Prompt mô tả dạng bên dưới).</span>`;

        host.innerHTML = `
            ${build5KeysSectionHtml()}
            <div class="qb-ai-card">
                <div class="qb-ai-card-head">
                    <span>🧬 <b>Bước 1: Nạp Đề mẫu (PDF / Word .docx) &amp; Chọn cách xử lý câu có hình vẽ</b></span>
                    <label class="qb-autogen-mini-btn is-active" style="cursor:pointer;">
                        📄 Chọn Đề mẫu (.pdf / .docx) <input type="file" accept=".pdf,.docx" hidden onchange="handleAgTabFileSelected('sample', this)">
                    </label>
                </div>
                <div style="margin-top:6px;">${filePill}</div>
                <div class="qb-ai-img-strategy-box">
                    <div style="font-size:11.5px; font-weight:900; color:#9a3412; margin-bottom:5px;">🖼️ Khi AI sáng tác câu thay số cho câu CÓ HÌNH VẼ (nếu kho không có câu giống):</div>
                    <div class="qb-ai-strategy-grid">
                        <label class="qb-ai-strategy-opt ${aiGenState.tab3ImageStrategy === "keep_original" ? "active" : ""}">
                            <input type="radio" name="qb_ag_t3_img_strat" value="keep_original" ${aiGenState.tab3ImageStrategy === "keep_original" ? "checked" : ""} onchange="onAgTab3ImgStrategyChange('keep_original')">
                            <div>
                                <b>🖼️ Giữ hình gốc — Tự động cắt dán hình cũ + Lưu Cloudinary &amp; Drive</b>
                                <small>AI giữ nguyên bản chất hình vẽ cũ, chỉ đổi số liệu phù hợp; hệ thống tự cắt hình từ PDF/Word và up luôn lên Cloudinary + Drive.</small>
                            </div>
                        </label>
                        <label class="qb-ai-strategy-opt ${aiGenState.tab3ImageStrategy === "new_image_desc" ? "active" : ""}">
                            <input type="radio" name="qb_ag_t3_img_strat" value="new_image_desc" ${aiGenState.tab3ImageStrategy === "new_image_desc" ? "checked" : ""} onchange="onAgTab3ImgStrategyChange('new_image_desc')">
                            <div>
                                <b>🎨 Ra đề hình khác + Kèm mô tả vẽ hình</b>
                                <small>AI tạo đề tự do với hình mới và xuất sẵn đoạn mô tả để thầy qua Gemini tạo ảnh rồi Ctrl+V vào (tự ẩn khi lưu/xuất đề).</small>
                            </div>
                        </label>
                    </div>
                    <label class="qb-autogen-chk" style="margin-top:6px;">
                        <input type="checkbox" ${aiGenState.tab3ForceAiMode ? "checked" : ""} onchange="aiGenState.tab3ForceAiMode = this.checked;">
                        <span>✨ Bỏ qua kho gốc — Bắt buộc AI sáng tác thay số mới 100% tất cả các câu</span>
                    </label>
                </div>
                ${buildTab3StrictnessSliderHtml()}
            </div>
            ${buildPromptSectionHtml("sample")}
            <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap;">
                <span id="qb-ai-t3-status" style="font-size:12px; font-weight:800; color:#4c1d95;"></span>
                <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
                    <button type="button" class="btn-qb-autogen-stop" id="btn-qb-ai-t3-stop" style="display:none;" onclick="stopTab3AiRun()">⏹️ Dừng chạy</button>
                    <button type="button" class="btn-qb-autogen-run" id="btn-qb-ai-t3-run" onclick="runTab3AiSimilarExam()">
                        🚀 Tạo đề tương tự (Kho + AI Sáng tác tương tự)
                    </button>
                </div>
            </div>
            <div id="qb-ai-t3-results-box"></div>
        `;
        renderTab3ResultsList();
        if (Array.isArray(aiGenState.tab3Results) && aiGenState.tab3Results.length > 0 && !aiGenState.tab3Running) {
            updateTab3FinalStatusBanner();
        }
    }

    function mountTabs2And3IfActive(tabKey) {
        if (tabKey === "matrix") renderTab2Pane();
        else if (tabKey === "sample") renderTab3Pane();
    }

    // =========================================================================
    // 6. HÀM TƯƠNG TÁC KEY, MODEL, MỨC ĐỘ GIỐNG & PROMPT
    // =========================================================================
    function onAgTab3StrictnessChange(val, reRenderFull = true) {
        const clean = saveTab3Strictness(val);
        aiGenState.tab3Strictness = clean;
        const meta = STRICTNESS_LEVEL_META[clean] || STRICTNESS_LEVEL_META[2];
        const rangeEl = document.getElementById("qb-ai-t3-strict-range");
        const badgeEl = document.getElementById("qb-ai-t3-strict-badge");
        const descEl = document.getElementById("qb-ai-t3-strict-desc");
        if (rangeEl) rangeEl.value = String(clean);
        if (badgeEl) {
            badgeEl.textContent = meta.badge;
            badgeEl.style.color = meta.color;
            badgeEl.style.background = meta.bg;
        }
        if (descEl) descEl.textContent = `💡 ${meta.desc}`;
        if (reRenderFull) {
            const stepBtns = document.querySelectorAll(".qb-ai-strictness-step-btn");
            stepBtns.forEach((b, idx) => b.classList.toggle("active", idx + 1 === clean));
        }
    }

    function toggleAgKeysDrawer() {
        const body = document.getElementById("qb-ai-keys-body");
        const caret = document.getElementById("qb-ai-keys-caret");
        if (!body) return;
        const willShow = body.style.display === "none";
        body.style.display = willShow ? "flex" : "none";
        if (caret) caret.textContent = willShow ? "▲ Thu gọn" : "▼ Mở rộng";
    }

    function read5KeysFromDom() {
        const arr = [];
        for (let i = 0; i < 5; i++) {
            const el = document.getElementById(`qb-ai-key-inp-${i}`);
            arr.push(el ? el.value.trim() : "");
        }
        return arr;
    }

    function updateAgKeyStatusRow(idx, kind, text) {
        const row = document.getElementById(`qb-ai-key-row-${idx}`);
        const pill = document.getElementById(`qb-ai-key-pill-${idx}`);
        if (!row || !pill) return;
        row.classList.remove("is-filled", "is-err");
        pill.className = "qb-ai-key-pill";
        if (kind === "empty") { pill.textContent = "Trống"; return; }
        if (kind === "err") { row.classList.add("is-err"); pill.classList.add("err"); pill.textContent = text || "Lỗi"; return; }
        row.classList.add("is-filled");
        pill.classList.add(kind === "warn" ? "warn" : "ok");
        pill.textContent = text || "Đã nhập";
    }

    function onAgAiKeyInput(idx) {
        const arr = save5Keys(read5KeysFromDom());
        updateAgKeyStatusRow(idx, arr[idx] ? "ok" : "empty", arr[idx] ? "Đã nhập" : "Trống");
        const pill = document.getElementById("qb-ai-key-count-pill");
        if (pill) pill.textContent = `${arr.filter(Boolean).length}/5 Key sẵn sàng • ${getSavedModelId()} • ${getSavedThinking()}`;
    }

    function saveAgAll5Keys() {
        const arr = save5Keys(read5KeysFromDom());
        const cnt = arr.filter(Boolean).length;
        const st = document.getElementById("qb-ai-keys-status");
        if (st) st.innerHTML = cnt > 0 ? `<span style="color:#15803d;">✅ Đã lưu ${cnt}/5 API Key độc lập!</span>` : `<span style="color:#dc2626;">⚠️ Chưa nhập Key nào.</span>`;
        const pill = document.getElementById("qb-ai-key-count-pill");
        if (pill) pill.textContent = `${cnt}/5 Key sẵn sàng • ${getSavedModelId()} • ${getSavedThinking()}`;
    }

    function toggleAgSingleKeyVis(idx) {
        const inp = document.getElementById(`qb-ai-key-inp-${idx}`);
        const btn = document.getElementById(`qb-ai-key-vis-${idx}`);
        if (!inp) return;
        const show = inp.type === "password";
        inp.type = show ? "text" : "password";
        if (btn) btn.textContent = show ? "🙈" : "👁️";
    }

    function toggleAgAllKeysVis() {
        aiGenState.keysVisible = !aiGenState.keysVisible;
        for (let i = 0; i < 5; i++) {
            const inp = document.getElementById(`qb-ai-key-inp-${i}`);
            const btn = document.getElementById(`qb-ai-key-vis-${i}`);
            if (inp) inp.type = aiGenState.keysVisible ? "text" : "password";
            if (btn) btn.textContent = aiGenState.keysVisible ? "🙈" : "👁️";
        }
        const topBtn = document.getElementById("qb-ai-btn-vis-all");
        if (topBtn) topBtn.textContent = aiGenState.keysVisible ? "🙈 Ẩn tất cả" : "👁️ Hiện tất cả";
    }

    async function fetchAndTestOneKey(key, modelId) {
        let res;
        try {
            res = await fetch("https://generativelanguage.googleapis.com/v1beta/models?pageSize=100", {
                method: "GET",
                headers: { "x-goog-api-key": key }
            });
        } catch (e) {
            res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?pageSize=100&key=${encodeURIComponent(key)}`);
        }
        const data = await res.json().catch(() => null);
        if (!res.ok) throw new Error((data && data.error && data.error.message) || `HTTP ${res.status}`);
        const models = ((data && data.models) || [])
            .filter(m => Array.isArray(m.supportedGenerationMethods) && m.supportedGenerationMethods.includes("generateContent"))
            .map(m => ({ id: String(m.name || "").replace(/^models\//, ""), label: `${m.displayName || m.name} (${String(m.name || "").replace(/^models\//, "")})` }))
            .filter(m => !/embedding|imagen|veo|tts|audio/i.test(m.id));
        await callGeminiSingleRequest(key, modelId, "LOW", [{ text: "Trả lời đúng 1 chữ: OK" }], 64);
        return models;
    }

    async function testAgSingleKey(idx) {
        const arr = save5Keys(read5KeysFromDom());
        const key = arr[idx];
        if (!key) return alert(`⚠️ Key ${idx + 1} đang để trống!`);
        updateAgKeyStatusRow(idx, "warn", "⏳ Testing...");
        try {
            const models = await fetchAndTestOneKey(key, getSavedModelId());
            if (models.length) aiGenState.availableModels = models;
            updateAgKeyStatusRow(idx, "ok", `🟢 OK (${models.length} md)`);
        } catch (err) {
            updateAgKeyStatusRow(idx, "err", "🔴 Lỗi");
            alert(`❌ Key ${idx + 1} lỗi: ${err.message}`);
        }
    }

    async function scanModelsAndTestAllAgKeys() {
        const arr = save5Keys(read5KeysFromDom());
        const active = arr.map((k, idx) => ({ idx, key: k })).filter(x => Boolean(x.key));
        const st = document.getElementById("qb-ai-keys-status");
        if (!active.length) {
            if (st) st.innerHTML = `<span style="color:#dc2626;">❌ Vui lòng nhập ít nhất 1 API Key mới!</span>`;
            return;
        }
        if (st) st.innerHTML = `⏳ Đang quét Model &amp; Test song song ${active.length} Key...`;
        active.forEach(s => updateAgKeyStatusRow(s.idx, "warn", "⏳ Testing..."));

        let fetched = null;
        let okCnt = 0;
        const results = await Promise.allSettled(active.map(async s => {
            const mList = await fetchAndTestOneKey(s.key, getSavedModelId());
            if (!fetched && mList.length) fetched = mList;
            return mList.length;
        }));

        if (fetched && fetched.length) {
            aiGenState.availableModels = fetched;
            const sel = document.getElementById("qb-ai-model-sel");
            const cur = getSavedModelId();
            if (sel) {
                const merged = fetched.some(m => m.id === cur) ? fetched : [{ id: cur, label: cur }, ...fetched];
                sel.innerHTML = merged.map(m => `<option value="${escA(m.id)}" ${m.id === cur ? "selected" : ""}>${escH(m.label || m.id)}</option>`).join("");
            }
        }

        results.forEach((r, i) => {
            const slotIdx = active[i].idx;
            if (r.status === "fulfilled") {
                okCnt++;
                updateAgKeyStatusRow(slotIdx, "ok", "🟢 Sẵn sàng");
            } else {
                updateAgKeyStatusRow(slotIdx, "err", "🔴 Lỗi Key");
            }
        });

        if (st) {
            st.innerHTML = okCnt > 0
                ? `<span style="color:#15803d;">✅ ${okCnt}/${active.length} Key hoạt động tốt!</span>`
                : `<span style="color:#dc2626;">❌ Không có Key nào kết nối thành công.</span>`;
        }
    }

    function onAgModelSelectChange(val) {
        saveModelId(val);
        const cus = document.getElementById("qb-ai-model-custom");
        if (cus) cus.value = "";
    }
    function onAgCustomModelChange(val) {
        if (String(val || "").trim()) saveModelId(val.trim());
    }
    function onAgThinkingChange(val) {
        saveThinking(val);
    }

    function onAgPromptSelected(tabKey, id) {
        setActivePromptIdForTab(tabKey, id);
        const prefix = tabKey === "matrix" ? "t2" : "t3";
        const lib = getPromptLibForTab(tabKey);
        const found = lib.find(p => p.id === id) || lib[0];
        if (!found) return;
        const nameEl = document.getElementById(`qb-ai-${prefix}-prompt-name`);
        const taEl = document.getElementById(`qb-ai-${prefix}-prompt-ta`);
        if (nameEl) nameEl.value = found.name;
        if (taEl) taEl.value = found.content;
    }

    function toggleAgPromptEdit(tabKey) {
        const prefix = tabKey === "matrix" ? "t2" : "t3";
        const ta = document.getElementById(`qb-ai-${prefix}-prompt-ta`);
        const btn = document.getElementById(`qb-ai-${prefix}-edit-btn`);
        const nextEdit = !(tabKey === "matrix" ? aiGenState.tab2PromptEdit : aiGenState.tab3PromptEdit);
        if (tabKey === "matrix") aiGenState.tab2PromptEdit = nextEdit;
        else aiGenState.tab3PromptEdit = nextEdit;
        if (ta) { ta.readOnly = !nextEdit; if (nextEdit) ta.focus(); }
        if (btn) btn.textContent = nextEdit ? "🔓 Đang sửa" : "✏️ Sửa";
    }

    function saveAgPrompt(tabKey, saveAsNew) {
        const prefix = tabKey === "matrix" ? "t2" : "t3";
        const sel = document.getElementById(`qb-ai-${prefix}-prompt-sel`);
        const nameEl = document.getElementById(`qb-ai-${prefix}-prompt-name`);
        const taEl = document.getElementById(`qb-ai-${prefix}-prompt-ta`);
        if (!taEl) return;

        const lib = getPromptLibForTab(tabKey);
        let name = nameEl ? nameEl.value.trim() : "Mẫu Prompt";
        const content = taEl.value;

        if (saveAsNew) {
            const ask = prompt("📝 Nhập tên mẫu Prompt mới:", (name || "Mẫu Prompt") + " (Mới)");
            if (ask === null) return;
            name = ask.trim() || "Mẫu Prompt mới";
            const entry = { id: `${prefix}_p_${Date.now()}`, name, content, updatedAt: Date.now() };
            lib.unshift(entry);
            savePromptLibForTab(tabKey, lib);
            setActivePromptIdForTab(tabKey, entry.id);
        } else {
            const curId = sel ? sel.value : "";
            const idx = lib.findIndex(p => p.id === curId);
            if (idx !== -1) {
                lib[idx] = { ...lib[idx], name: name || lib[idx].name, content, updatedAt: Date.now() };
                savePromptLibForTab(tabKey, lib);
                setActivePromptIdForTab(tabKey, lib[idx].id);
            } else {
                const entry = { id: `${prefix}_p_${Date.now()}`, name, content, updatedAt: Date.now() };
                lib.unshift(entry);
                savePromptLibForTab(tabKey, lib);
                setActivePromptIdForTab(tabKey, entry.id);
            }
        }
        if (tabKey === "matrix") aiGenState.tab2PromptEdit = false;
        else aiGenState.tab3PromptEdit = false;
        mountTabs2And3IfActive(tabKey);
        if (typeof showQbankToast === "function") showQbankToast(`💾 Đã lưu mẫu Prompt "${name}"!`, "success");
    }

    function deleteAgPrompt(tabKey) {
        const prefix = tabKey === "matrix" ? "t2" : "t3";
        const sel = document.getElementById(`qb-ai-${prefix}-prompt-sel`);
        if (!sel || !confirm("🗑️ Xóa mẫu Prompt đang chọn?")) return;
        const cfg = getPromptStorageKeys(tabKey);
        let lib = getPromptLibForTab(tabKey).filter(p => p.id !== sel.value);
        if (!lib.length) lib = cfg.defaults.map(x => ({ ...x }));
        savePromptLibForTab(tabKey, lib);
        setActivePromptIdForTab(tabKey, lib[0].id);
        mountTabs2And3IfActive(tabKey);
    }

    async function handleAgUploadPromptDocx(tabKey, input) {
        const file = input && input.files && input.files[0];
        if (!file) return;
        input.value = "";
        try {
            const parsed = await extractDocxTextAndMedia(file, false);
            if (!parsed.text) throw new Error("Không đọc được nội dung chữ trong file Word.");
            const prefix = tabKey === "matrix" ? "t2" : "t3";
            const lib = getPromptLibForTab(tabKey);
            const entry = {
                id: `${prefix}_docx_${Date.now()}`,
                name: `📘 ${file.name.replace(/\.docx$/i, "")}`,
                content: parsed.text
            };
            lib.unshift(entry);
            savePromptLibForTab(tabKey, lib);
            setActivePromptIdForTab(tabKey, entry.id);
            if (tabKey === "matrix") aiGenState.tab2PromptEdit = true;
            else aiGenState.tab3PromptEdit = true;
            mountTabs2And3IfActive(tabKey);
            if (typeof showQbankToast === "function") showQbankToast(`📘 Đã nạp Prompt từ "${file.name}"!`, "success");
        } catch (err) {
            alert("❌ Lỗi đọc file Word Prompt: " + err.message);
        }
    }

    function toggleAgHintBox(tabKey) {
        if (tabKey === "matrix") aiGenState.tab2ShowHint = !aiGenState.tab2ShowHint;
        else aiGenState.tab3ShowHint = !aiGenState.tab3ShowHint;
        const prefix = tabKey === "matrix" ? "t2" : "t3";
        const box = document.getElementById(`qb-ai-${prefix}-hints-box`);
        if (box) box.classList.toggle("show", tabKey === "matrix" ? aiGenState.tab2ShowHint : aiGenState.tab3ShowHint);
    }

    function applyAgPromptHint(tabKey, hintIdx) {
        const hints = TAB_HINTS[tabKey] || [];
        const hint = hints[hintIdx];
        if (!hint) return;
        const prefix = tabKey === "matrix" ? "t2" : "t3";
        const extraTa = document.getElementById(`qb-ai-${prefix}-extra-ta`);
        if (extraTa) {
            extraTa.value = hint.text;
            extraTa.focus();
        }
        if (tabKey === "matrix") aiGenState.tab2ShowHint = false;
        else aiGenState.tab3ShowHint = false;
        const box = document.getElementById(`qb-ai-${prefix}-hints-box`);
        if (box) box.classList.remove("show");
    }

    function clearAgPromptAndHints(tabKey) {
        const prefix = tabKey === "matrix" ? "t2" : "t3";
        const extraTa = document.getElementById(`qb-ai-${prefix}-extra-ta`);
        const promptTa = document.getElementById(`qb-ai-${prefix}-prompt-ta`);
        if (extraTa) extraTa.value = "";
        if (promptTa && !promptTa.readOnly) promptTa.value = "";
        if (tabKey === "matrix") aiGenState.tab2ShowHint = false;
        else aiGenState.tab3ShowHint = false;
        const box = document.getElementById(`qb-ai-${prefix}-hints-box`);
        if (box) box.classList.remove("show");
    }

    // =========================================================================
    // 7. UPLOAD FILE MA TRẬN / ĐỀ MẪU (TAB 2 & TAB 3)
    // =========================================================================
    async function handleAgTabFileSelected(tabKey, input) {
        const file = input && input.files && input.files[0];
        if (!file) return;
        input.value = "";
        const isPdf = /\.pdf$/i.test(file.name);
        const isDocx = /\.docx$/i.test(file.name);
        if (!isPdf && !isDocx) return alert("⚠️ Chỉ hỗ trợ file .pdf hoặc .docx!");

        try {
            if (tabKey === "matrix") {
                aiGenState.tab2File = file;
                if (isDocx) {
                    const parsed = await extractDocxTextAndMedia(file, false);
                    aiGenState.tab2FileText = parsed.text;
                } else {
                    const pdfRes = await extractPdfTextPreview(file, 25);
                    aiGenState.tab2FileText = pdfRes.text;
                }
                renderTab2Pane();
            } else {
                aiGenState.tab3File = file;
                if (isDocx) {
                    const parsed = await extractDocxTextAndMedia(file, true);
                    aiGenState.tab3FileText = parsed.text;
                    aiGenState.tab3DocxMediaList = parsed.mediaList || [];
                } else {
                    const pdfRes = await extractPdfTextPreview(file, 35);
                    aiGenState.tab3FileText = pdfRes.text;
                    aiGenState.tab3DocxMediaList = [];
                }
                renderTab3Pane();
            }
        } catch (err) {
            alert("❌ Lỗi đọc file: " + err.message);
        }
    }

    function clearAgTabFile(tabKey) {
        if (tabKey === "matrix") {
            aiGenState.tab2File = null;
            aiGenState.tab2FileText = "";
            renderTab2Pane();
        } else {
            aiGenState.tab3File = null;
            aiGenState.tab3FileText = "";
            aiGenState.tab3DocxMediaList = [];
            renderTab3Pane();
        }
    }

    function onAgTab3ImgStrategyChange(strat) {
        aiGenState.tab3ImageStrategy = strat === "new_image_desc" ? "new_image_desc" : "keep_original";
        renderTab3Pane();
    }

    // =========================================================================
    // 8. TAB 2: PHÂN TÍCH MA TRẬN -> BẢNG KIỂM DUYỆT ĐỦ / THIẾU -> BỐC / AI BÙ
    // =========================================================================
    function buildCompactTreeInventoryText() {
        if (typeof qbankState === "undefined" || !Array.isArray(qbankState.currentTree)) return "[]";
        const statsMap = (typeof window.getAutoGenStatsMapSnapshot === "function") ? window.getAutoGenStatsMapSnapshot() : null;
        const lines = [];

        function walk(nodes, pathNames) {
            (nodes || []).forEach(n => {
                const nextPath = [...pathNames, n.name];
                const isLeaf = !n.children || n.children.length === 0;
                const st = statsMap ? statsMap.get(String(n.id)) : null;
                if (isLeaf || (st && st.total > 0)) {
                    const pSummary = st
                        ? `Tổng=${st.total} [P1(NB:${st[1].nb},TH:${st[1].th},VD:${st[1].vdt},VDC:${st[1].vdc})|P2(NB:${st[2].nb},TH:${st[2].th},VD:${st[2].vdt},VDC:${st[2].vdc})|P3(NB:${st[3].nb},TH:${st[3].th},VD:${st[3].vdt},VDC:${st[3].vdc})|P4(NB:${st[4].nb},TH:${st[4].th},VD:${st[4].vdt},VDC:${st[4].vdc})]`
                        : "";
                    lines.push(`- id="${n.id}" | "${nextPath.join(" > ")}" ${pSummary}`);
                }
                if (n.children && n.children.length > 0) walk(n.children, nextPath);
            });
        }
        walk(qbankState.currentTree, []);
        return lines.join("\n");
    }

    function getFolderQuestionsFiltered(folderId, expandChapter = false) {
        if (typeof qbankState === "undefined") return [];
        let targetNode = (typeof findNodeInTree === "function") ? findNodeInTree(qbankState.currentTree, folderId) : null;
        if (expandChapter && targetNode && typeof findParentNodeInTree === "function") {
            const parent = findParentNodeInTree(qbankState.currentTree, folderId);
            if (parent) targetNode = parent;
        }
        if (!targetNode) return [];
        const allowedIds = new Set((typeof getAllDescendantFolderIds === "function" ? getAllDescendantFolderIds(targetNode) : [folderId]).map(String));
        return (qbankState.rawQuestions || []).filter(q => q && q.folderId && allowedIds.has(String(q.folderId)));
    }

    function computeRowSupplyPool(row) {
        const pool = getFolderQuestionsFiltered(row.folderId, Boolean(row.expandChapter));
        const targetPart = parseInt(row.part, 10) || 1;
        const targetLvl = String(row.level || "any").toLowerCase();

        return pool.filter(q => {
            const qp = (typeof getQbankQuestionPart === "function") ? getQbankQuestionPart(q) : (parseInt(q.part, 10) || 1);
            if (qp !== targetPart) return false;
            if (row.relaxLevel || targetLvl === "any") return true;
            const ql = (typeof normalizeQbankLevel === "function") ? normalizeQbankLevel(q.level) : "nb";
            return ql === targetLvl;
        });
    }

    async function runTab2AiAnalyzeMatrix() {
        const activeKeys = getActive5Keys();
        if (!activeKeys.length) return alert("⚠️ Vui lòng nhập ít nhất 1 API Key ở khung phía trên!");

        const promptBase = (document.getElementById("qb-ai-t2-prompt-ta")?.value || "").trim();
        const extraReq = (document.getElementById("qb-ai-t2-extra-ta")?.value || "").trim();
        if (!aiGenState.tab2File && !extraReq) {
            const okProceed = confirm(
                "⚠️ Thầy chưa chọn file Ma trận và chưa nhập mô tả cụ thể vào ô Yêu cầu thêm.\n\n" +
                "• Bấm [Cancel] để quay lại chọn file hoặc nhập mô tả số câu / chương bài.\n" +
                "• Bấm [OK] nếu thầy vẫn muốn chạy theo Prompt chung phía trên."
            );
            if (!okProceed) {
                const extraEl = document.getElementById("qb-ai-t2-extra-ta");
                if (extraEl) extraEl.focus();
                return;
            }
        }
        if (!aiGenState.tab2File && !extraReq && !promptBase) {
            return alert("⚠️ Thầy hãy upload file Ma trận (.pdf/.docx) HOẶC nhập mô tả đề thi vào ô Yêu cầu thêm!");
        }

        const stEl = document.getElementById("qb-ai-t2-status");
        const btn = document.getElementById("btn-qb-ai-t2-analyze");
        if (btn) { btn.disabled = true; btn.textContent = "⏳ AI đang đọc ma trận..."; }
        const startedAt = Date.now();
        const t2Ticker = setInterval(() => {
            if (stEl) stEl.textContent = `⏳ AI đang phân tích ma trận (${formatElapsedDurationVi(Date.now() - startedAt)})...`;
        }, 1000);

        try {
            const treeTxt = buildCompactTreeInventoryText();
            const fullPrompt = [
                "NHIỆM VỤ: Phân tích ma trận đề thi (từ file đính kèm hoặc từ mô tả của giáo viên) và ánh xạ từng yêu cầu sang đúng folderId trong cây thư mục Ngân hàng câu hỏi.",
                `YÊU CẦU GIÁO VIÊN:\n${promptBase}\n${extraReq ? "MÔ TẢ CHI TIẾT ĐỢT NÀY:\n" + extraReq : ""}`,
                `DANH SÁCH CÂY THƯ MỤC HIỆN CÓ (CHỌN ĐÚNG "id"):\n${treeTxt}`,
                "QUY ĐỊNH JSON ĐẦU RA BẮT BUỘC (chỉ trả về đúng 1 JSON, không giải thích):",
                `{
  "examTitle": "Tên đề gợi ý",
  "grade": "Lop_10 | Lop_11 | Lop_12 | Lop_HSG_11",
  "rows": [
    { "folderId": "node_...", "folderName": "Tên bài", "part": 1, "level": "nb | th | vdt | vdc | any", "needCount": 4, "topicHint": "Mô tả ngắn dạng toán của dòng này" }
  ]
}`,
                "Lưu ý: level phải là 1 trong: 'nb' (Nhận biết), 'th' (Thông hiểu), 'vdt' (Vận dụng), 'vdc' (Vận dụng cao), hoặc 'any' (nếu ma trận không chia mức độ). Nếu ma trận là 1 dòng gộp nhiều mức độ thì tách thành các object riêng tương ứng."
            ].join("\n\n");

            const parts = await buildPartsWithOptionalFile(fullPrompt, aiGenState.tab2File, aiGenState.tab2FileText, []);
            const parsed = await callGeminiJsonWithRetry({
                keys: activeKeys,
                primaryModel: getSavedModelId(),
                thinkingLevel: resolveStep1FastThinking(getSavedThinking()),
                parts,
                maxTokens: 16384,
                expectedKeys: ["rows"],
                onStatus: (s) => { if (stEl) stEl.textContent = `${s} (${formatElapsedDurationVi(Date.now() - startedAt)})`; }
            });

            const rows = Array.isArray(parsed && parsed.rows) ? parsed.rows : [];
            if (!rows.length) throw new Error("AI không bóc được dòng yêu cầu nào từ ma trận.");

            const elapsedMs = Date.now() - startedAt;
            aiGenState.tab2PlanMeta = {
                examTitle: parsed.examTitle || "Đề thi theo ma trận",
                grade: parsed.grade || "Lop_11",
                elapsedMs
            };
            aiGenState.tab2Rows = rows.map((r, i) => {
                const node = (typeof findNodeInTree === "function") ? findNodeInTree(qbankState.currentTree, r.folderId) : null;
                return {
                    rowId: `t2r_${Date.now()}_${i}`,
                    folderId: node ? node.id : (r.folderId || ""),
                    folderName: node ? node.name : (r.folderName || "Chưa khớp thư mục"),
                    part: Math.max(1, Math.min(4, parseInt(r.part, 10) || 1)),
                    level: ["nb", "th", "vdt", "vdc", "any"].includes(String(r.level || "").toLowerCase()) ? String(r.level).toLowerCase() : "any",
                    needCount: Math.max(1, parseInt(r.needCount, 10) || 1),
                    topicHint: r.topicHint || "",
                    relaxLevel: false,
                    expandChapter: false,
                    aiFilledQuestions: []
                };
            });

            clearInterval(t2Ticker);
            if (stEl) stEl.innerHTML = `<span style="color:#15803d;">✅ Đã lập xong Bảng kiểm duyệt (${aiGenState.tab2Rows.length} dòng ma trận) • ⏱️ Thời gian chạy: <b>${escH(formatElapsedDurationVi(elapsedMs))}</b></span>`;
            renderTab2ReviewTable();
        } catch (err) {
            clearInterval(t2Ticker);
            const elapsedStr = formatElapsedDurationVi(Date.now() - startedAt);
            if (stEl) stEl.innerHTML = `<span style="color:#dc2626;">❌ Lỗi (⏱️ Thời gian chạy: ${escH(elapsedStr)}): ${escH(err.message)}</span>`;
            alert("❌ Lỗi phân tích ma trận: " + err.message);
        } finally {
            clearInterval(t2Ticker);
            if (btn) { btn.disabled = false; btn.textContent = "🤖 Phân tích Ma trận & Lập bảng kiểm duyệt Đủ/Thiếu"; }
        }
    }

    function renderTab2ReviewTable() {
        const box = document.getElementById("qb-ai-t2-review-box");
        if (!box) return;
        const rows = aiGenState.tab2Rows || [];
        if (!rows.length) { box.innerHTML = ""; return; }

        const lvlNames = { nb: "Nhận biết", th: "Thông hiểu", vdt: "Vận dụng", vdc: "VDC", any: "Bất kỳ" };
        let totalNeed = 0;
        let totalReady = 0;
        let shortageRowCount = 0;

        const trsHtml = rows.map((r, idx) => {
            const supply = computeRowSupplyPool(r);
            const aiCnt = (r.aiFilledQuestions || []).length;
            const availFromBank = supply.length;
            const totalAvail = availFromBank + aiCnt;
            const isEnough = totalAvail >= r.needCount;
            const shortage = Math.max(0, r.needCount - totalAvail);
            totalNeed += r.needCount;
            totalReady += Math.min(r.needCount, totalAvail);
            if (!isEnough) shortageRowCount++;

            const statusBadge = isEnough
                ? `<span class="qb-ai-badge-ok">✅ Đủ (${availFromBank} kho${aiCnt ? ` + ${aiCnt} AI` : ""})</span>`
                : `<span class="qb-ai-badge-short">❌ Thiếu ${shortage} (có ${totalAvail}/${r.needCount})</span>`;

            const actionsHtml = !isEnough ? `
                <div style="display:flex; gap:4px; flex-wrap:wrap;">
                    <button type="button" class="qb-autogen-mini-btn ${r.relaxLevel ? "is-active" : ""}" onclick="toggleTab2RowRelax('${safeJs(r.rowId)}')" title="Nới lỏng mức độ: lấy các mức NB/TH/VD/VDC khác cùng bài">🔀 Nới mức</button>
                    <button type="button" class="qb-autogen-mini-btn ${r.expandChapter ? "is-active" : ""}" onclick="toggleTab2RowExpandChapter('${safeJs(r.rowId)}')" title="Mở rộng lấy từ các bài khác trong cùng Chương">📁 Cả chương</button>
                    <button type="button" class="qb-autogen-mini-btn is-purple" onclick="aiGenerateMissingForTab2Row('${safeJs(r.rowId)}', this)" title="Gọi AI tự sáng tác bù ${shortage} câu thiếu (gắn nhãn AI Sáng tác tương tự)">🤖 AI tạo bù (${shortage})</button>
                </div>
            ` : (aiCnt > 0
                ? `<span style="font-size:10.5px; font-weight:800; color:#c2410c; background:#ffedd5; padding:2px 6px; border-radius:6px; border:1px solid #fdba74;">🟠 Có ${aiCnt} câu AI Sáng tác tương tự</span>`
                : `<span style="font-size:10.5px; color:#15803d; font-weight:700;">Sẵn sàng bốc từ kho</span>`
            );

            return `
                <tr class="${isEnough ? "" : "is-shortage-row"}">
                    <td style="text-align:center; font-weight:800;">${idx + 1}</td>
                    <td>
                        <b style="color:#0f172a;">${escH(r.folderName)}</b>
                        ${r.topicHint ? `<div style="font-size:10px; color:#64748b;">${escH(r.topicHint)}</div>` : ""}
                        ${r.relaxLevel ? `<span class="qb-ai-mini-tag">Đã nới mức</span>` : ""}
                        ${r.expandChapter ? `<span class="qb-ai-mini-tag">Cả chương</span>` : ""}
                    </td>
                    <td style="text-align:center; font-weight:800;">P${r.part}</td>
                    <td style="text-align:center;">${escH(lvlNames[r.level] || r.level)}</td>
                    <td style="text-align:center; font-weight:900;">${r.needCount}</td>
                    <td style="text-align:center;">${statusBadge}</td>
                    <td>${actionsHtml}</td>
                </tr>
            `;
        }).join("");

        const elapsedMs = aiGenState.tab2PlanMeta && aiGenState.tab2PlanMeta.elapsedMs;
        const timePillHtml = (elapsedMs !== undefined && elapsedMs !== null)
            ? `<span class="qb-ai-time-pill">⏱️ Thời gian chạy: ${escH(formatElapsedDurationVi(elapsedMs))}</span>`
            : "";

        box.innerHTML = `
            <div class="qb-ai-card" style="border-color:#8b5cf6; background:#faf5ff;">
                <div class="qb-ai-card-head">
                    <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
                        <span>📊 <b>Bảng Kiểm Duyệt Ma Trận (${totalReady}/${totalNeed} câu sẵn sàng${shortageRowCount ? ` • Còn ${shortageRowCount} dòng thiếu` : ""})</b></span>
                        ${timePillHtml}
                    </div>
                    <div style="display:flex; gap:6px; flex-wrap:wrap;">
                        ${shortageRowCount > 0 ? `<button type="button" class="qb-autogen-mini-btn is-active" onclick="autoRelaxAllTab2Shortages()">⚡ Tự nới thông minh tất cả ô thiếu</button>` : ""}
                        <button type="button" class="btn-qb-autogen-run" style="padding:6px 14px; font-size:12px;" onclick="applyTab2MatrixToExam()">🎲 Bốc &amp; Xuất đề (${totalReady} câu)</button>
                    </div>
                </div>
                <div style="overflow-x:auto; margin-top:8px;">
                    <table class="qb-ai-review-table">
                        <thead>
                            <tr>
                                <th>#</th><th>Bài / Chương</th><th>Phần</th><th>Mức độ</th><th>Cần</th><th>Tình trạng kho</th><th>Xử lý thiếu</th>
                            </tr>
                        </thead>
                        <tbody>${trsHtml}</tbody>
                    </table>
                </div>
            </div>
        `;
    }

    function toggleTab2RowRelax(rowId) {
        const r = aiGenState.tab2Rows.find(x => x.rowId === rowId);
        if (r) { r.relaxLevel = !r.relaxLevel; renderTab2ReviewTable(); }
    }

    function toggleTab2RowExpandChapter(rowId) {
        const r = aiGenState.tab2Rows.find(x => x.rowId === rowId);
        if (r) { r.expandChapter = !r.expandChapter; renderTab2ReviewTable(); }
    }

    function autoRelaxAllTab2Shortages() {
        aiGenState.tab2Rows.forEach(r => {
            const curPool = computeRowSupplyPool(r);
            if (curPool.length + (r.aiFilledQuestions || []).length < r.needCount) {
                r.relaxLevel = true;
                const afterRelax = computeRowSupplyPool(r);
                if (afterRelax.length + (r.aiFilledQuestions || []).length < r.needCount) {
                    r.expandChapter = true;
                }
            }
        });
        renderTab2ReviewTable();
        if (typeof showQbankToast === "function") showQbankToast("⚡ Đã tự động nới mức độ / mở rộng chương cho các dòng thiếu!", "info");
    }

    function buildSingleAiQuestionSchemaPrompt(count, part, level, topicDesc, extraNote = "") {
        return [
            `Hãy sáng tác ĐÚNG ${count} câu hỏi Toán THPT mới (nghiệm đẹp, lời giải chi tiết từng bước bằng LaTeX $...$).`,
            `- Phần thi bắt buộc: Phần ${part} (${part === 1 ? "Trắc nghiệm 4 lựa chọn A,B,C,D" : (part === 2 ? "Đúng/Sai 4 ý a,b,c,d" : "Trả lời ngắn chỉ ghi số/biểu thức kết quả gọn")}).`,
            `- Mức độ: ${level === "any" ? "Thông hiểu / Vận dụng" : level.toUpperCase()}.`,
            `- Chủ đề / Dạng toán bắt buộc (phải đúng tuyệt đối thể loại): ${topicDesc}.`,
            extraNote ? `- Yêu cầu thêm: ${extraNote}` : "",
            "LƯU Ý JSON: Tất cả dấu \\ trong LaTeX bắt buộc viết thành \\\\ (hai dấu gạch chéo ngược) để JSON hợp lệ 100%, không dùng dấu ngoặc kép \" bên trong nội dung câu hỏi/lời giải.",
            "BẮT BUỘC điền đầy đủ nội dung câu hỏi, các phương án A/B/C/D (hoặc 4 ý a/b/c/d hoặc đáp số) và lời giải chi tiết — TUYỆT ĐỐI không để trống.",
            "Trả về ĐÚNG 1 đối tượng JSON:",
            `{ "questions": [ { "part": ${part}, "level": "${level === "any" ? "th" : level}", "question": "Nội dung câu hỏi đầy đủ...", "options": ["Phương án A","Phương án B","Phương án C","Phương án D"], "correct": 0, "statements": [{"id":"a","statement":"Nội dung ý a","correct":true},{"id":"b","statement":"Nội dung ý b","correct":false},{"id":"c","statement":"Nội dung ý c","correct":true},{"id":"d","statement":"Nội dung ý d","correct":false}], "correctAnswer": "5", "explanation": "(AI tự giải kiểm chứng) Lời giải chi tiết từng bước...", "changeSummary": "Tóm tắt điểm thay số/sáng tác" } ] }`
        ].filter(Boolean).join("\n");
    }

    function normalizeAiGeneratedQuestion(rawQ, fallbackPart, fallbackLevel, meta = {}) {
        const letters = ["A", "B", "C", "D"];
        const p = parseInt(rawQ.part, 10) || fallbackPart || 1;
        const lvl = (typeof normalizeQbankLevel === "function")
            ? normalizeQbankLevel(rawQ.level || fallbackLevel)
            : (rawQ.level || "th");
        const qId = `ai_gen_${Date.now()}_${Math.floor(Math.random() * 100000)}`;
        const q = {
            id: qId,
            part: p,
            isPart4: (p === 4),
            level: lvl,
            question: String(rawQ.question || "").trim(),
            explanation: String(rawQ.explanation || "").trim(),
            isAiGenerated: true,
            aiModeLabel: "AI Sáng tác tương tự",
            aiVariantOf: meta.variantOf || "",
            changeSummary: String(rawQ.changeSummary || meta.changeSummary || "Sáng tác mới / thay số liệu").trim(),
            suggestedFolderId: meta.folderId || "",
            suggestedFolderName: meta.folderName || "",
            aiImagePrompt: String(rawQ.aiImagePrompt || "").trim(),
            needsImage: Boolean(rawQ.needsImage || rawQ.aiImagePrompt || meta.hasImage),
            imageUrl: meta.keepOriginalImgUrl || "",
            imageCloudinaryUrl: meta.keepOriginalImgUrl || "",
            imageKey: `img_q_${qId}`
        };
        if (q.imageUrl) {
            q.imageLockId = `qlock_ai_${Date.now().toString(36)}_${Math.floor(Math.random() * 9999)}`;
            q.imageKey = `img_lock_${q.imageLockId}`;
            q._imgLocked = true;
        }
        if (p === 1) {
            q.type = "multiple_choice";
            q.options = Array.isArray(rawQ.options) ? rawQ.options.slice(0, 4).map(o => String(o ?? "").trim()) : [];
            while (q.options.length < 4) q.options.push("");
            if (typeof rawQ.correct === "string") {
                const idx = letters.indexOf(rawQ.correct.trim().toUpperCase());
                q.correct = idx !== -1 ? idx : (parseInt(rawQ.correct, 10) || 0);
            } else {
                q.correct = (typeof rawQ.correct === "number" && rawQ.correct >= 0 && rawQ.correct <= 3) ? rawQ.correct : 0;
            }
        } else if (p === 2) {
            q.type = "true_false";
            q.statements = Array.isArray(rawQ.statements) ? rawQ.statements.slice(0, 4).map((st, idx) => ({
                id: (st && st.id) || ["a", "b", "c", "d"][idx],
                statement: String((st && (st.statement ?? st.text)) || "").trim(),
                correct: Boolean(st && (st.correct === true || String(st.correct).toLowerCase() === "true" || String(st.correct).toLowerCase() === "đúng"))
            })) : [];
        } else {
            q.type = p === 4 ? "essay" : "short_answer";
            const rawAns = rawQ.correctAnswer !== undefined ? rawQ.correctAnswer : rawQ.answer;
            q.correctAnswer = rawAns !== undefined && rawAns !== null ? String(rawAns).trim() : "";
        }
        if (typeof normalizeQbankQuestionTables === "function") normalizeQbankQuestionTables(q);
        return q;
    }

    function isValidAiQuestionPayload(q) {
        if (!q || typeof q !== "object") return false;
        const cleanStem = stripLeadingCommentTag(q.question || "");
        if (cleanStem.length < 6) return false;
        const p = parseInt(q.part, 10) || 1;
        if (p === 1) {
            if (!Array.isArray(q.options) || q.options.length < 4) return false;
            const nonEmpty = q.options.filter(o => String(o || "").trim() !== "");
            if (nonEmpty.length < 4) return false;
            const allPlaceholders = q.options.every((o, i) => String(o || "").trim().toUpperCase() === ["A", "B", "C", "D"][i]);
            if (allPlaceholders) return false;
        } else if (p === 2) {
            if (!Array.isArray(q.statements) || q.statements.length < 4) return false;
            const nonEmptySt = q.statements.filter(st => st && String(st.statement || "").trim().length >= 2);
            if (nonEmptySt.length < 4) return false;
        } else {
            if (q.correctAnswer === undefined || q.correctAnswer === null || String(q.correctAnswer).trim() === "") return false;
        }
        return true;
    }

    async function aiGenerateMissingForTab2Row(rowId, btnEl) {
        const r = aiGenState.tab2Rows.find(x => x.rowId === rowId);
        if (!r) return;
        const supply = computeRowSupplyPool(r);
        const shortage = Math.max(0, r.needCount - (supply.length + (r.aiFilledQuestions || []).length));
        if (shortage <= 0) return;

        const oldTxt = btnEl ? btnEl.textContent : "";
        if (btnEl) { btnEl.disabled = true; btnEl.textContent = "⏳ AI đang giải..."; }
        try {
            const pText = buildSingleAiQuestionSchemaPrompt(
                shortage, r.part, r.level,
                `${r.folderName}${r.topicHint ? ` (${r.topicHint})` : ""}`
            );
            const parsed = await callGeminiJsonWithRetry({
                keys: getActive5Keys(),
                primaryModel: getSavedModelId(),
                thinkingLevel: getSavedThinking(),
                parts: [{ text: pText }],
                expectedKeys: ["questions"]
            });
            const arr = Array.isArray(parsed && parsed.questions) ? parsed.questions : [];
            const validList = arr
                .map(rq => normalizeAiGeneratedQuestion(rq, r.part, r.level, {
                    folderId: r.folderId,
                    folderName: r.folderName,
                    variantOf: `Ma trận: ${r.folderName}`
                }))
                .filter(isValidAiQuestionPayload);
            if (!validList.length) throw new Error("AI không trả về câu hỏi đầy đủ hợp lệ.");
            validList.slice(0, shortage).forEach(vq => r.aiFilledQuestions.push(vq));
            renderTab2ReviewTable();
            if (typeof showQbankToast === "function") showQbankToast(`🤖 AI đã sáng tác bù ${Math.min(validList.length, shortage)} câu cho "${r.folderName}"!`, "success");
        } catch (err) {
            alert("❌ Lỗi AI tạo bù: " + err.message);
        } finally {
            if (btnEl && btnEl.isConnected) { btnEl.disabled = false; btnEl.textContent = oldTxt; }
        }
    }

    function applyTab2MatrixToExam() {
        const rows = aiGenState.tab2Rows || [];
        if (!rows.length) return;

        const pickedBankIds = new Set();
        const pickedAiQuestions = [];

        rows.forEach(r => {
            const pool = computeRowSupplyPool(r).filter(q => !pickedBankIds.has(String(q.id)));
            const shuffled = [...pool].sort(() => Math.random() - 0.5);
            const takeFromBank = Math.min(r.needCount, shuffled.length);
            for (let i = 0; i < takeFromBank; i++) {
                pickedBankIds.add(String(shuffled[i].id));
            }
            const rem = r.needCount - takeFromBank;
            if (rem > 0 && Array.isArray(r.aiFilledQuestions)) {
                r.aiFilledQuestions.slice(0, rem).forEach(aq => pickedAiQuestions.push(aq));
            }
        });

        pushGeneratedResultToQbankWorkspace({
            bankIds: Array.from(pickedBankIds),
            aiQuestions: pickedAiQuestions,
            orderedIds: null,
            examTitle: (aiGenState.tab2PlanMeta && aiGenState.tab2PlanMeta.examTitle) || "Đề thi theo ma trận",
            grade: (aiGenState.tab2PlanMeta && aiGenState.tab2PlanMeta.grade) || "Lop_11"
        });
    }

    // =========================================================================
    // 9. TAB 3: ĐỀ TƯƠNG TỰ ĐỀ MẪU (LỌC CHẶT THEO 3 CẤP ĐỘ + CHỐNG RỖNG + CẮT ẢNH)
    // =========================================================================
    function stripHtmlAndCommentForClassify(raw) {
        return String(raw || "")
            .replace(/<[^>]+>/g, " ")
            .replace(/&nbsp;/gi, " ")
            .replace(/\s+/g, " ")
            .trim();
    }

    function stripLeadingCommentTag(raw) {
        return String(raw || "")
            .replace(/^\s*\/\/[^\r\n]*[\r\n]*/gm, " ")
            .replace(/<[^>]+>/g, " ")
            .replace(/&nbsp;/gi, " ")
            .replace(/\s+/g, " ")
            .trim();
    }

    function classifyMathTraits(fullText, stemText = "") {
        const fullNoHtml = stripHtmlAndCommentForClassify(fullText);
        const fullLow = fullNoHtml.toLowerCase();
        const stemNoHtml = stripLeadingCommentTag(stemText || fullText);
        const stemLow = stemNoHtml.toLowerCase();

        const hasBptWord = /bất\s*phương\s*trình|\bbpt\b|tập\s*nghiệm\s*của\s*bất/i.test(fullLow);
        const hasIneqOpWithVar = /(?:tập\s*nghiệm|nghiệm\s*nguyên|bất\s*phương\s*trình)[^.?!]*(?:<|>|\\le\b|\\ge\b|\\leq\b|\\geq\b|≤|≥)/i.test(stemLow)
            || /\([^)]*x[^)]*\)\s*(?:<|>|\\le\b|\\ge\b|\\leq\b|\\geq\b|≤|≥)|[0-9a-z]\^\{?[^}]*x[^}]*\}?\s*(?:<|>|\\le\b|\\ge\b|\\leq\b|\\geq\b|≤|≥)/i.test(stemNoHtml);
        const isInequality = Boolean(hasBptWord || hasIneqOpWithVar);

        const fullWithoutBpt = fullLow.replace(/bất\s*phương\s*trình/g, " ");
        const stemWithoutBpt = stemLow.replace(/bất\s*phương\s*trình/g, " ");
        const isEquation = !isInequality && (
            /\bphương\s*trình\b|\bpt\b|nghiệm\s*của\s*phương\s*trình|tổng\s*(?:các\s*)?nghiệm|tích\s*(?:các\s*)?nghiệm|số\s*nghiệm\s*của/i.test(fullWithoutBpt)
            || (/(?:=|\\eq)/.test(stemNoHtml) && /nghiệm/i.test(stemWithoutBpt))
        );

        const isDomain = /tập\s*xác\s*định|\btxđ\b|điều\s*kiện\s*xác\s*định/i.test(fullLow);
        const isGraph = /đồ\s*thị|nhận\s*dạng\s*đồ\s*thị|bảng\s*biến\s*thiên|đường\s*cong\s*trong\s*hình|hình\s*vẽ\s*bên|như\s*hình\s*bên/i.test(fullLow);
        const isDerivative = /đạo\s*hàm|f'\(x\)|y'|tiếp\s*tuyến/i.test(fullLow);
        const isValueExpr = /tính\s*chất\s*(?:của\s*)?(?:lũy|luỹ)\s*thừa|quy\s*tắc\s*tính\s*(?:lôgarit|logarit)|rút\s*gọn\s*biểu\s*thức|biểu\s*thức.*bằng/i.test(fullLow) && !isEquation && !isInequality && !isDomain;

        const hasLog = /lôgarit|logarit|\\log|\\ln\b|\\lg\b/i.test(fullLow);
        const hasExp = /\bhàm\s*số\s*mũ\b|\bphương\s*trình\s*mũ\b|\bbất\s*phương\s*trình\s*mũ\b|\bmũ\b|\blũy\s*thừa\b|\bluỹ\s*thừa\b|[0-9a-z]\^\{?[^}]*x|\\mathrm\{e\}\^|e\^\{?[^}]*x/i.test(fullLow);

        const isLineLineAngle = /góc\s*giữa\s*(?:hai|2)\s*đường\s*thẳng/i.test(fullLow);
        const isLinePlaneAngle = /góc\s*giữa\s*đường\s*thẳng\s*(?:và|với)\s*mặt\s*phẳng/i.test(fullLow);
        const isDihedralAngle = /góc\s*nhị\s*diện|góc\s*giữa\s*(?:hai|2)\s*mặt\s*phẳng/i.test(fullLow);
        const isPerpLinePlane = /đường\s*thẳng\s*vuông\s*góc\s*(?:với\s*)?mặt\s*phẳng|vuông\s*góc\s*với\s*mặt\s*phẳng/i.test(fullLow);
        const isDistance = /khoảng\s*cách/i.test(fullLow);
        const isVolume = /thể\s*tích/i.test(fullLow);
        const hasParamM = /tham\s*số\s*m\b|chứa\s*(?:tham\s*số\s*)?m\b|\bm\s*để\b/i.test(fullLow);

        const isSquare = /hình\s*vuông/i.test(fullLow);
        const isRectangle = /hình\s*chữ\s*nhật/i.test(fullLow);
        const isParallelogram = /hình\s*bình\s*hành/i.test(fullLow);
        const isEquilateralTri = /tam\s*giác\s*đều/i.test(fullLow);
        const isTriangle = /tam\s*giác|\\Delta\s*[A-Z]{3}/i.test(fullNoHtml);
        const isAltitude = /đường\s*cao/i.test(fullLow);
        const isDotProduct = /tích\s*vô\s*hướng|\\cdot/i.test(fullLow);
        const isRounding = /làm\s*tròn|số\s*gần\s*đúng|hàng\s*phần\s*(?:mười|trăm|nghìn)/i.test(fullLow);
        const isSetOps = /tập\s*hợp|\\cap|\\cup|\\setminus/i.test(fullLow);
        const isSysBpt = /hệ\s*bất\s*phương\s*trình/i.test(fullLow);
        const isSineRule = /định\s*l[íý]\s*sin|tỉ\s*số\s*[A-Z]{2}\s*\/\s*[A-Z]{2}|\\frac\{[A-Z]{2}\}\{[A-Z]{2}\}/i.test(fullNoHtml);

        return {
            isInequality, isEquation, isDomain, isGraph, isDerivative, isValueExpr,
            hasLog, hasExp, isLineLineAngle, isLinePlaneAngle, isDihedralAngle,
            isPerpLinePlane, isDistance, isVolume, hasParamM,
            isSquare, isRectangle, isParallelogram, isEquilateralTri, isTriangle,
            isAltitude, isDotProduct, isRounding, isSetOps, isSysBpt, isSineRule
        };
    }

    function checkBankCandidateHasImage(q) {
        if (!q) return false;
        if (typeof qHasImage === "function" && qHasImage(q)) return true;
        if (Boolean(q.imageUrl || q.imageCloudinaryUrl || q.imageImgbbUrl || q.imageBackupUrl || q.imageDriveFileId)) return true;
        return /\[CÂU NÀY CÓ ẢNH/i.test(q.question || "");
    }

    function findTopCandidatesInBankForSample(sampleItem, limit = 15, strictness = 2) {
        if (typeof qbankState === "undefined") return [];
        const allAssigned = (qbankState.rawQuestions || []).filter(q => q && q.folderId);
        const targetPart = parseInt(sampleItem.part, 10) || 1;
        const sampleFullText = `${sampleItem.mathForm || ""} ${sampleItem.topicKeywords || ""} ${sampleItem.sampleText || ""}`;
        const sTraits = classifyMathTraits(sampleFullText, sampleItem.sampleText || "");
        const sLevel = (typeof normalizeQbankLevel === "function") ? normalizeQbankLevel(sampleItem.level || "nb") : "nb";
        const sampleWantsOrAllowedBothExpLog = /mũ\s*(?:hoặc|và|\/)\s*(?:lôgarit|logarit)|(?:lôgarit|logarit)\s*(?:hoặc|và|\/)\s*mũ/i.test(sampleFullText.toLowerCase());

        const stopWords = new Set(["câu", "hỏi", "của", "cho", "tìm", "tính", "biết", "với", "hàm", "số", "bằng", "sau", "đây", "trong", "nào", "giá", "trị", "là", "và", "có", "các", "một", "theo", "phần", "mức"]);
        const kwTokens = sampleFullText
            .toLowerCase()
            .replace(/[^a-z0-9àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ\s]/g, " ")
            .split(/\s+/)
            .filter(w => w.length >= 2 && !stopWords.has(w));

        let pool = allAssigned.filter(q => {
            const qp = (typeof getQbankQuestionPart === "function") ? getQbankQuestionPart(q) : 1;
            return qp === targetPart;
        });

        if (sampleItem.matchedFolderId) {
            const node = (typeof findNodeInTree === "function") ? findNodeInTree(qbankState.currentTree, sampleItem.matchedFolderId) : null;
            if (node) {
                const subIds = new Set((typeof getAllDescendantFolderIds === "function" ? getAllDescendantFolderIds(node) : [node.id]).map(String));
                const inFolder = pool.filter(q => subIds.has(String(q.folderId)));
                if (inFolder.length >= 1) pool = inFolder;
            }
        }

        const strictPool = pool.filter(q => {
            const cTraits = classifyMathTraits(`${q.folderName || ""} ${q.question || ""}`, q.question || "");
            const cHasImg = checkBankCandidateHasImage(q);

            if (sTraits.isInequality && !sTraits.isEquation) {
                if (cTraits.isEquation || !cTraits.isInequality) return false;
            }
            if (sTraits.isEquation && !sTraits.isInequality) {
                if (cTraits.isInequality || cTraits.isDomain || cTraits.isGraph || cTraits.isDerivative) return false;
                if (!cTraits.isEquation) return false;
            }
            if (sTraits.isDomain && !cTraits.isDomain) return false;
            if (sTraits.isGraph && !cTraits.isGraph && !cHasImg) return false;
            if (sTraits.isDerivative && !cTraits.isDerivative) return false;
            if (sTraits.isValueExpr && (cTraits.isEquation || cTraits.isInequality || cTraits.isDomain || cTraits.isGraph)) return false;

            if (!sampleWantsOrAllowedBothExpLog) {
                if (sTraits.hasLog && !sTraits.hasExp && !cTraits.hasLog) return false;
                if (sTraits.hasExp && !sTraits.hasLog && (!cTraits.hasExp || (cTraits.hasLog && !/lũy\s*thừa|mũ/i.test(`${q.folderName || ""} ${q.question || ""}`)))) {
                    return false;
                }
            }

            if (sTraits.isLineLineAngle && (cTraits.isLinePlaneAngle || cTraits.isDihedralAngle)) return false;
            if (sTraits.isLinePlaneAngle && (cTraits.isLineLineAngle || cTraits.isDihedralAngle)) return false;
            if (sTraits.isDihedralAngle && (cTraits.isLineLineAngle || cTraits.isLinePlaneAngle)) return false;
            if (sTraits.isPerpLinePlane && (cTraits.isLineLineAngle || cTraits.isLinePlaneAngle || cTraits.isDistance || cTraits.isVolume)) return false;

            if (strictness >= 3) {
                if (sTraits.isSquare && !cTraits.isSquare) return false;
                if (sTraits.isRectangle && !cTraits.isRectangle) return false;
                if (sTraits.isParallelogram && !cTraits.isParallelogram) return false;
                if (sTraits.isAltitude && !cTraits.isAltitude) return false;
                if (sTraits.isDotProduct && !cTraits.isDotProduct) return false;
                if (sTraits.isRounding && !cTraits.isRounding) return false;
                if (sTraits.isSetOps && !cTraits.isSetOps) return false;
                if (sTraits.isSysBpt && !cTraits.isSysBpt) return false;
                if (sTraits.isSineRule && !cTraits.isSineRule) return false;
            }

            const isPureAlgebraNoImg = !sampleItem.hasImage && !sTraits.isGraph && !sTraits.isLineLineAngle && !sTraits.isLinePlaneAngle && !sTraits.isDihedralAngle && !sTraits.isPerpLinePlane && !sTraits.isDistance && !sTraits.isVolume;
            if (isPureAlgebraNoImg && cHasImg) return false;

            return true;
        });

        if (strictPool.length === 0) return [];

        const scored = strictPool.map(q => {
            const hay = `${q.folderName || ""} ${q.question || ""}`.toLowerCase();
            const cTraits = classifyMathTraits(hay, q.question || "");
            const cLvl = (typeof normalizeQbankLevel === "function") ? normalizeQbankLevel(q.level || "nb") : "nb";
            const cHasImg = checkBankCandidateHasImage(q);
            let score = 0;

            kwTokens.forEach(t => { if (hay.includes(t)) score += 2; });
            if (cLvl === sLevel) score += 6;
            else if (sLevel === "nb" && (cLvl === "vdt" || cLvl === "vdc")) score -= 6;
            else if (sLevel === "th" && cLvl === "vdc") score -= 4;

            if (!sTraits.hasParamM && cTraits.hasParamM) score -= 5;
            if (sampleItem.hasImage && cHasImg) score += 5;
            if (!sampleItem.hasImage && !cHasImg) score += 2;
            if (sTraits.isLineLineAngle && cTraits.isLineLineAngle) score += 8;
            if (sTraits.isLinePlaneAngle && cTraits.isLinePlaneAngle) score += 8;
            if (sTraits.isPerpLinePlane && cTraits.isPerpLinePlane) score += 8;
            if (sTraits.isSquare && cTraits.isSquare) score += 8;
            if (sTraits.isAltitude && cTraits.isAltitude) score += 8;
            if (sTraits.isDotProduct && cTraits.isDotProduct) score += 8;
            if (sTraits.isRounding && cTraits.isRounding) score += 8;
            if (sTraits.isSetOps && cTraits.isSetOps) score += 8;

            return { q, score };
        });

        scored.sort((a, b) => b.score - a.score);
        const minAcceptScore = strictness >= 3 ? 8 : (strictness === 2 ? 4 : 0);
        return scored.filter(x => x.score >= minAcceptScore).slice(0, limit).map(x => x.q);
    }

    function resolveBankCandidateById(rawMatchId, usedBankIds) {
        if (!rawMatchId || typeof qbankState === "undefined") return null;
        let cleanId = String(rawMatchId).trim().replace(/^id\s*=\s*/i, "").replace(/^["']+|["']+$/g, "").trim();
        if (!cleanId || /^(null|none|undefined)$/i.test(cleanId)) return null;

        const list = qbankState.rawQuestions || [];
        let found = list.find(q => q && String(q.id) === cleanId);
        if (!found) {
            found = list.find(q => q && q.matrixId && String(q.matrixId).trim() === cleanId);
        }
        if (!found) return null;
        if (usedBankIds && usedBankIds.has(String(found.id))) return null;
        return found;
    }

    function getStrictnessInstructionBlock(strictness) {
        if (strictness === 1) {
            return [
                "🎚️ MỨC ĐỘ YÊU CẦU (CẤP ĐỘ 1 — ~50% GIỐNG Y HỆT, 50% GẦN GIỐNG):",
                "   - Khoảng 50% số câu giữ giống sát cấu trúc đề mẫu; 50% câu còn lại cho phép lấy câu trong kho hoặc sáng tác câu biến đổi linh hoạt gần giống cùng chuyên đề và mức độ."
            ].join("\n");
        }
        if (strictness === 3) {
            return [
                "🎚️ MỨC ĐỘ YÊU CẦU (CẤP ĐỘ 3 — ÉP GIỐNG DẠNG TUYỆT ĐỐI 100%):",
                "   - BẮT BUỘC TUYỆT ĐỐI 100% mọi câu phải khớp khít cấu trúc, đối tượng toán học và câu hỏi cần tìm của đề mẫu!",
                "   - Ví dụ bắt buộc: đề mẫu cho 'hình vuông ABCD tính tích vô hướng' thì KHÔNG ĐƯỢC chọn 'tam giác đều'; đề mẫu hỏi 'độ dài đường cao tam giác' thì PHẢI ra đúng câu hỏi 'độ dài đường cao tam giác'; đề mẫu hỏi 'tỉ số AB/AC theo định lí sin' thì PHẢI giữ đúng dạng tỉ số cạnh theo 2 góc; đề mẫu hỏi 'làm tròn số gần đúng đến hàng phần trăm' thì PHẢI giữ đúng dạng làm tròn số gần đúng!",
                "   - Nếu ứng viên trong kho chỉ gần giống (khác hình khối hoặc khác đại lượng cần tính) -> CẤM chọn matchBankId, BẮT BUỘC đặt matchBankId: null và AI tự sáng tác câu mới GIỐNG HỆT 100% cấu trúc đề mẫu, chỉ đổi số liệu/tên gọi cho nghiệm đẹp!"
            ].join("\n");
        }
        return [
            "🎚️ MỨC ĐỘ YÊU CẦU (CẤP ĐỘ 2 — ~75% GIỐNG Y HỆT, 25% GẦN GIỐNG):",
            "   - Khoảng 75% số câu (đặc biệt các câu Nhận biết, Thông hiểu và câu trọng tâm) phải giữ giống y hệt cấu trúc & cách hỏi của đề mẫu (nếu kho không có câu giống y hệt -> AI tự sáng tác thay số giống hệt); tối đa 25% câu có thể lấy/biến tấu gần giống cùng phương pháp & mức độ."
        ].join("\n");
    }

    function buildStep2PromptForSlice(jobSlice, { promptBase, extraReq, imgStrat, forceAi, usedBankIds, strictness = 2 }) {
        const payloadDesc = jobSlice.map(({ item, globalIdx }) => {
            const cands = forceAi ? [] : findTopCandidatesInBankForSample(item, 15, strictness).filter(q => !usedBankIds.has(String(q.id)));
            const candText = cands.length > 0
                ? cands.map(c => {
                    const lvlLabel = (typeof getQbankLevelLabel === "function") ? getQbankLevelLabel(c.level || "nb") : (c.level || "nb");
                    const cHasImg = checkBankCandidateHasImage(c);
                    const cleanStem = stripLeadingCommentTag(c.question || "").slice(0, 240);
                    return `  * id="${c.id}" | [Mức: ${lvlLabel}] [${cHasImg ? "CÓ ẢNH" : "KHÔNG ẢNH"}] [Mục: ${c.folderName || ""}] | ${cleanStem}`;
                }).join("\n")
                : "  (Không có ứng viên phù hợp đúng dạng trong kho -> BẮT BUỘC đặt matchBankId: null và AI tự sáng tác đầy đủ)";

            let imgInstruction = "";
            if (item.hasImage) {
                imgInstruction = (imgStrat === "keep_original")
                    ? `CÂU NÀY CÓ HÌNH VẼ GỐC: Nếu tự sáng tác, hãy GIỮ NGUYÊN ý nghĩa/cấu trúc/tên đỉnh/số đo gắn trên hình vẽ gốc (chỉ thay đổi câu hỏi hoặc thông số không làm mâu thuẫn hình vẽ cũ), để hệ thống tự động cắt dán hình gốc vào.`
                    : `CÂU NÀY CẦN HÌNH VẼ MỚI: Nếu tự sáng tác, hãy ra đề tương tự VÀ bắt buộc viết trường "aiImagePrompt" mô tả thật chi tiết hình vẽ/đồ thị/hệ tọa độ/bảng biến thiên để giáo viên copy sang Gemini vẽ ảnh rồi dán vào.`;
            }

            return [
                `--- CÂU MẪU #${globalIdx + 1} (globalIdx=${globalIdx}, Phần ${item.part || 1}, Mức yêu cầu: ${(item.level || "th").toUpperCase()}, Dạng toán bắt buộc: "${item.mathForm || item.topicKeywords || ""}") ---`,
                `Nội dung/Mô tả mẫu: ${item.sampleText}`,
                imgInstruction,
                forceAi ? "CHẾ ĐỘ BẮT BUỘC: Phải tự sáng tác câu mới hoàn toàn (matchBankId: null), KHÔNG được bỏ trống nội dung câu hỏi!" : `Danh sách ứng viên đã lọc sơ bộ từ Ngân hàng:\n${candText}`
            ].filter(Boolean).join("\n");
        }).join("\n\n");

        return [
            "BƯỚC 2 — LUẬT TUYỂN CHỌN & SÁNG TÁC SIÊU CHẶT (BẮT BUỘC TUÂN THỦ 100%):",
            getStrictnessInstructionBlock(strictness),
            "1. ĐÚNG TUYỆT ĐỐI THỂ LOẠI & ĐỐI TƯỢNG TOÁN HỌC:",
            "   - Yêu cầu PHƯƠNG TRÌNH (=) -> CHỈ chọn PHƯƠNG TRÌNH; BẤT PHƯƠNG TRÌNH -> CHỈ chọn BẤT PHƯƠNG TRÌNH; TẬP XÁC ĐỊNH -> CHỈ chọn TẬP XÁC ĐỊNH; ĐỒ THỊ -> CHỈ chọn ĐỒ THỊ (CÓ ẢNH).",
            "   - Yêu cầu MŨ -> CHỈ Mũ; LÔGARIT -> CHỈ Lôgarit; GÓC 2 ĐƯỜNG THẲNG / ĐƯỜNG-MẶT / NHỊ DIỆN phải tách bạch tuyệt đối.",
            "2. CHỐNG TRÙNG & CHỐNG RỖNG (QUAN TRỌNG NHẤT):",
            "   - Nếu có nhiều câu trong cùng 1 lượt, TUYỆT ĐỐI KHÔNG chọn cùng 1 matchBankId cho 2 câu khác nhau!",
            "   - KHI matchBankId LÀ null (tự sáng tác): BẮT BUỘC phải viết ĐẦY ĐỦ 100% trường \"question\", đủ 4 chuỗi trong \"options\" (nếu Phần 1), đủ 4 ý trong \"statements\" (nếu Phần 2), đủ \"correctAnswer\" (nếu Phần 3/4) và \"explanation\" chi tiết từng bước. TUYỆT ĐỐI KHÔNG BAO GIỜ ĐỂ RỖNG \"question\"!",
            "3. QUY TẮC JSON:",
            "   - Tất cả dấu \\ trong LaTeX phải escape thành \\\\ để JSON chuẩn 100%; không dùng dấu ngoặc kép \" bên trong nội dung câu hỏi/lời giải.",
            `Yêu cầu bổ sung của giáo viên: ${promptBase} ${extraReq}`,
            payloadDesc,
            "Trả về ĐÚNG 1 JSON:",
            `{
  "results": [
    {
      "globalIdx": 0,
      "matchBankId": "qb_... hoặc null",
      "question": "Nội dung câu AI sáng tác ĐẦY ĐỦ (bắt buộc không được rỗng nếu matchBankId là null)",
      "part": 1,
      "level": "nb",
      "options": ["Phương án A","Phương án B","Phương án C","Phương án D"],
      "correct": 0,
      "statements": [{"id":"a","statement":"Nội dung ý a","correct":true},{"id":"b","statement":"Nội dung ý b","correct":false},{"id":"c","statement":"Nội dung ý c","correct":true},{"id":"d","statement":"Nội dung ý d","correct":false}],
      "correctAnswer": "5",
      "explanation": "(AI tự giải kiểm chứng) Lời giải chi tiết từng bước...",
      "changeSummary": "Ghi ngắn gọn điểm thay số / lý do sáng tác",
      "aiImagePrompt": "Mô tả chi tiết hình vẽ/đồ thị để vẽ ảnh (nếu chọn ra đề hình mới, ngược lại để chuỗi rỗng)"
    }
  ]
}`
        ].join("\n\n");
    }

    function mapMatchedResToSlot({ item, globalIdx }, matchedRes, { forceAi, usedBankIds, imgStrat }) {
        const bankQ = forceAi ? null : resolveBankCandidateById(matchedRes && matchedRes.matchBankId, usedBankIds);

        if (bankQ) {
            usedBankIds.add(String(bankQ.id));
            return {
                ok: true,
                slot: {
                    idx: globalIdx,
                    sampleTitle: `Câu ${globalIdx + 1} (P${item.part || 1})`,
                    sampleText: item.sampleText,
                    mathForm: item.mathForm || item.topicKeywords || "",
                    part: item.part || 1,
                    level: item.level || "th",
                    matchedFolderId: item.matchedFolderId || bankQ.folderId || "",
                    sourceType: "bank",
                    bankQId: String(bankQ.id),
                    aiQuestion: null,
                    _origItem: item
                }
            };
        }

        const matchedFolderNode = (item.matchedFolderId && typeof findNodeInTree === "function" && typeof qbankState !== "undefined")
            ? findNodeInTree(qbankState.currentTree, item.matchedFolderId)
            : null;
        const normAi = normalizeAiGeneratedQuestion(matchedRes || {}, item.part || 1, item.level || "th", {
            folderId: item.matchedFolderId || "",
            folderName: (matchedFolderNode && matchedFolderNode.name) || "",
            hasImage: Boolean(item.hasImage),
            variantOf: `Câu ${globalIdx + 1} đề mẫu`,
            changeSummary: (matchedRes && matchedRes.changeSummary) || (item.hasImage && imgStrat === "keep_original" ? "Thay số giữ hình gốc đề mẫu" : `AI Sáng tác đúng dạng: ${item.mathForm || "đề mẫu"}`)
        });

        if (!isValidAiQuestionPayload(normAi)) {
            return {
                ok: false,
                reason: (matchedRes && matchedRes.matchBankId)
                    ? "Trùng ID kho hoặc ID không tồn tại mà AI chưa viết đề thay thế"
                    : "AI trả về câu hỏi bị rỗng hoặc thiếu phương án/đáp số"
            };
        }

        if (item.hasImage && imgStrat === "new_image_desc" && !normAi.aiImagePrompt) {
            normAi.aiImagePrompt = `Vẽ hình minh họa cho bài toán: ${normAi.question}`;
        }
        if (item.hasImage && imgStrat === "keep_original") {
            normAi.aiImagePrompt = "";
            normAi.aiKeepOriginalWarning = true;
        }
        return {
            ok: true,
            slot: {
                idx: globalIdx,
                sampleTitle: `Câu ${globalIdx + 1} (P${item.part || 1})`,
                sampleText: item.sampleText,
                mathForm: item.mathForm || item.topicKeywords || "",
                part: normAi.part,
                level: normAi.level,
                matchedFolderId: item.matchedFolderId || "",
                sourceType: "ai",
                bankQId: "",
                aiQuestion: normAi,
                _origItem: item
            }
        };
    }

    function stopTab3AiRun() {
        if (aiGenState.tab3AbortController) {
            try { aiGenState.tab3AbortController.abort(); } catch (e) {}
        }
        const stopBtn = document.getElementById("btn-qb-ai-t3-stop");
        if (stopBtn) { stopBtn.disabled = true; stopBtn.textContent = "⏳ Đang dừng..."; }
    }

    function clearTab3ResultsList() {
        aiGenState.tab3Results = [];
        aiGenState.tab3Meta = null;
        persistTab3DraftSession();
        const stEl = document.getElementById("qb-ai-t3-status");
        if (stEl) stEl.textContent = "";
        renderTab3ResultsList();
    }

    async function runTab3AiSimilarExam() {
        const activeKeys = getActive5Keys();
        if (!activeKeys.length) return alert("⚠️ Vui lòng nhập ít nhất 1 API Key ở khung phía trên!");

        const promptBase = (document.getElementById("qb-ai-t3-prompt-ta")?.value || "").trim();
        const extraReq = (document.getElementById("qb-ai-t3-extra-ta")?.value || "").trim();

        if (!aiGenState.tab3File && !extraReq && !promptBase) {
            return alert("⚠️ Thầy hãy upload Đề mẫu (.pdf/.docx) HOẶC nhập mô tả dạng toán vào ô Yêu cầu thêm!");
        }

        if (!aiGenState.tab3File && !extraReq) {
            const okProceed = confirm(
                "⚠️ Thầy chưa chọn file đề mẫu và chưa nhập mô tả cụ thể dạng bài/số câu ở ô Yêu cầu thêm.\n\n" +
                "Nếu chạy tiếp ngay, AI sẽ chỉ đọc Prompt chung phía trên và tự suy đoán đề (có thể mất nhiều thời gian).\n\n" +
                "• Bấm [Cancel] để quay lại chọn file đề mẫu hoặc nhập rõ số câu / dạng toán.\n" +
                "• Bấm [OK] nếu thầy vẫn muốn chạy theo Prompt chung phía trên."
            );
            if (!okProceed) {
                const extraEl = document.getElementById("qb-ai-t3-extra-ta");
                if (extraEl) extraEl.focus();
                return;
            }
        }

        const stEl = document.getElementById("qb-ai-t3-status");
        const btn = document.getElementById("btn-qb-ai-t3-run");
        const stopBtn = document.getElementById("btn-qb-ai-t3-stop");
        const resBox = document.getElementById("qb-ai-t3-results-box");

        const abortCtrl = new AbortController();
        aiGenState.tab3AbortController = abortCtrl;
        aiGenState.tab3Running = true;

        if (btn) { btn.disabled = true; btn.textContent = "⏳ AI đang phân tích đề mẫu..."; }
        if (stopBtn) { stopBtn.style.display = "inline-flex"; stopBtn.disabled = false; stopBtn.textContent = "⏹️ Dừng chạy"; }

        aiGenState.tab3Results = [];
        aiGenState.tab3Meta = null;
        persistTab3DraftSession();
        if (resBox) {
            resBox.innerHTML = `<div class="qb-ai-card" id="qb-ai-t3-live-box" style="text-align:center; padding:22px; color:#5b21b6; font-weight:800;">⏳ Bước 1/2: Đang đọc cấu trúc đề mẫu...</div>`;
        }

        const startedAt = Date.now();
        let phaseLabel = "Bước 1/2: AI đang tách danh sách câu hỏi...";
        const updateStatusTimer = () => {
            if (!aiGenState.tab3Running) return;
            const elapsedStr = formatElapsedDurationVi(Date.now() - startedAt);
            const fullLine = `⏳ ${phaseLabel} (${elapsedStr})`;
            if (stEl) stEl.textContent = fullLine;
            const liveBox = document.getElementById("qb-ai-t3-live-box");
            if (liveBox) liveBox.textContent = fullLine;
        };
        updateStatusTimer();
        const ticker = setInterval(updateStatusTimer, 1000);

        try {
            const treeTxt = buildCompactTreeInventoryText();
            const step1Prompt = [
                "BƯỚC 1: Phân tích đề mẫu đính kèm (HOẶC mô tả chi tiết nếu không có file đính kèm) thành danh sách từng câu hỏi theo ĐÚNG THỨ TỰ từ Câu 1 đến hết.",
                "CHÚ Ý QUAN TRỌNG:",
                "- Đọc thật kỹ cả dòng tiêu đề dạng toán lẫn đề bài cụ thể (kể cả đủ 4 ý a,b,c,d nếu là Đúng/Sai).",
                "- Ghi rõ 'mathForm' chuẩn xác (VD: 'Bất phương trình mũ', 'Phương trình lôgarit', 'Làm tròn số gần đúng đến hàng phần trăm', 'Mệnh đề chứa biến', 'Định lí sin tính tỉ số cạnh tam giác', 'Rút gọn biểu thức vectơ', 'Tích vô hướng hình vuông', 'Tính độ dài đường cao tam giác biết 2 cạnh và góc xen giữa', 'Hệ bất phương trình bậc nhất hai ẩn'...).",
                "- Nhận diện mức độ chuẩn từ ký hiệu: (NB)/(NB-T) -> 'nb', (TH)/(TH-T) -> 'th', (VD)/(VD-T) -> 'vdt', (VDC) -> 'vdc'.",
                "- Đặt 'hasImage': true nếu câu mẫu có hình vẽ/ảnh đính kèm, có [ẢNH_WORD_X], hoặc mô tả yêu cầu nhận dạng đồ thị, bảng biến thiên, tham khảo hình vẽ. Ghi rõ 'pageNum' (số trang 1, 2, 3...) nếu là file PDF và 'wordMediaIndex' (số nguyên X từ [ẢNH_WORD_X]) nếu là file Word.",
                "- Trường 'sampleText' phải trích NGUYÊN VĂN nội dung câu mẫu từ file/mô tả để hệ thống tự đối chiếu chuẩn dạng & cắt đúng hình vẽ từ PDF nếu cần.",
                `YÊU CẦU GIÁO VIÊN:\n${promptBase}\n${extraReq ? "MÔ TẢ / YÊU CẦU THÊM:\n" + extraReq : ""}`,
                `DANH SÁCH THƯ MỤC NGÂN HÀNG:\n${treeTxt}`,
                "Trả về ĐÚNG 1 JSON:",
                `{
  "examTitle": "Đề tương tự đề mẫu",
  "grade": "Lop_11",
  "items": [
    {
      "stt": 1,
      "part": 1,
      "level": "nb | th | vdt | vdc",
      "pageNum": 1,
      "matchedFolderId": "node_...",
      "mathForm": "Tên chính xác dạng toán cốt lõi",
      "topicKeywords": "Từ khóa dạng toán ngắn gọn",
      "hasImage": false,
      "wordMediaIndex": null,
      "sampleText": "Nguyên văn đề bài câu mẫu và/hoặc dòng mô tả chi tiết dạng câu cần sinh",
      "sampleAnswer": "Đáp án câu mẫu nếu có"
    }
  ]
}`
            ].join("\n\n");

            const step1Parts = await buildPartsWithOptionalFile(step1Prompt, aiGenState.tab3File, aiGenState.tab3FileText, aiGenState.tab3DocxMediaList);
            const parsed1 = await callGeminiJsonWithRetry({
                keys: activeKeys,
                primaryModel: getSavedModelId(),
                thinkingLevel: resolveStep1FastThinking(getSavedThinking()),
                parts: step1Parts,
                maxTokens: 24576,
                signal: abortCtrl.signal,
                expectedKeys: ["items"],
                onStatus: (s) => { phaseLabel = `Bước 1/2: ${s}`; updateStatusTimer(); }
            });

            const items = Array.isArray(parsed1 && parsed1.items) ? parsed1.items : [];
            if (!items.length) throw new Error("AI không tách được câu hỏi nào từ đề mẫu / mô tả.");

            const imgStrat = aiGenState.tab3ImageStrategy;
            const forceAiGlobal = Boolean(aiGenState.tab3ForceAiMode);
            const strictness = Number(aiGenState.tab3Strictness) || 2;
            const usedBankIds = new Set();
            const results = new Array(items.length);

            const CHUNK_SIZE = 2;
            const jobs = [];
            for (let i = 0; i < items.length; i += CHUNK_SIZE) {
                jobs.push(items.slice(i, i + CHUNK_SIZE).map((it, offset) => ({ item: it, globalIdx: i + offset })));
            }

            let doneItems = 0;
            let cursor = 0;
            const workerCount = Math.min(activeKeys.length, jobs.length);
            phaseLabel = `Bước 2/2: Đã xong 0/${items.length} câu`;
            updateStatusTimer();

            const runSliceRecursive = async (jobSlice, workerIdx, forceAiOverride = false) => {
                if (abortCtrl.signal.aborted) return;
                const effectiveForceAi = forceAiGlobal || forceAiOverride;
                const step2Prompt = buildStep2PromptForSlice(jobSlice, {
                    promptBase, extraReq, imgStrat,
                    forceAi: effectiveForceAi,
                    usedBankIds,
                    strictness
                });

                try {
                    const parsed2 = await callGeminiJsonWithRetry({
                        keys: activeKeys,
                        primaryModel: getSavedModelId(),
                        thinkingLevel: getSavedThinking(),
                        parts: [{ text: step2Prompt }],
                        preferredKeyIdx: workerIdx,
                        signal: abortCtrl.signal,
                        expectedKeys: ["results"],
                        onStatus: (s) => {
                            if (btn) btn.textContent = `⏳ ${doneItems}/${items.length} câu • ${s.slice(0, 26)}`;
                        }
                    });

                    const resArr = Array.isArray(parsed2 && parsed2.results) ? parsed2.results : [];
                    const needRecoveryEntries = [];

                    jobSlice.forEach((entry, sIdx) => {
                        let matchedRes = resArr.find(r => r && Number(r.globalIdx) === entry.globalIdx);
                        if (!matchedRes && !parsed2._partialSalvaged && resArr.length === jobSlice.length) {
                            matchedRes = resArr[sIdx];
                        }
                        if (!matchedRes) {
                            needRecoveryEntries.push({ entry, reason: "AI bỏ sót câu này trong lô" });
                            return;
                        }
                        const mapped = mapMatchedResToSlot(entry, matchedRes, { forceAi: effectiveForceAi, usedBankIds, imgStrat });
                        if (mapped.ok) {
                            results[entry.globalIdx] = mapped.slot;
                            doneItems++;
                        } else {
                            needRecoveryEntries.push({ entry, reason: mapped.reason });
                        }
                    });

                    phaseLabel = `Bước 2/2: Đã xong ${doneItems}/${items.length} câu`;
                    updateStatusTimer();

                    for (let m = 0; m < needRecoveryEntries.length; m++) {
                        if (abortCtrl.signal.aborted) break;
                        const rec = needRecoveryEntries[m];
                        if (!forceAiOverride) {
                            await runSliceRecursive([rec.entry], (workerIdx + m + 1) % activeKeys.length, true);
                        } else {
                            results[rec.entry.globalIdx] = {
                                idx: rec.entry.globalIdx,
                                sampleTitle: `Câu ${rec.entry.globalIdx + 1} (P${rec.entry.item.part || 1})`,
                                sampleText: rec.entry.item.sampleText,
                                mathForm: rec.entry.item.mathForm || rec.entry.item.topicKeywords || "",
                                part: rec.entry.item.part || 1,
                                level: rec.entry.item.level || "th",
                                matchedFolderId: rec.entry.item.matchedFolderId || "",
                                sourceType: "error",
                                bankQId: "",
                                aiQuestion: null,
                                errorMessage: rec.reason || "AI trả về câu rỗng/thiếu đáp án",
                                _origItem: rec.entry.item
                            };
                            doneItems++;
                            phaseLabel = `Bước 2/2: Đã xong ${doneItems}/${items.length} câu`;
                            updateStatusTimer();
                        }
                    }
                } catch (err) {
                    if (err && err.name === "AbortError") throw err;
                    if (jobSlice.length > 1) {
                        for (let s = 0; s < jobSlice.length; s++) {
                            if (abortCtrl.signal.aborted) break;
                            await runSliceRecursive([jobSlice[s]], (workerIdx + s) % activeKeys.length, forceAiOverride);
                        }
                    } else {
                        const entry = jobSlice[0];
                        results[entry.globalIdx] = {
                            idx: entry.globalIdx,
                            sampleTitle: `Câu ${entry.globalIdx + 1} (P${entry.item.part || 1})`,
                            sampleText: entry.item.sampleText,
                            mathForm: entry.item.mathForm || entry.item.topicKeywords || "",
                            part: entry.item.part || 1,
                            level: entry.item.level || "th",
                            matchedFolderId: entry.item.matchedFolderId || "",
                            sourceType: "error",
                            bankQId: "",
                            aiQuestion: null,
                            errorMessage: (err && err.message) || "AI quá tải hoặc JSON lỗi",
                            _origItem: entry.item
                        };
                        doneItems++;
                        phaseLabel = `Bước 2/2: Đã xong ${doneItems}/${items.length} câu`;
                        updateStatusTimer();
                    }
                }
            };

            await Promise.all(Array.from({ length: workerCount }, async (_, wIdx) => {
                while (cursor < jobs.length && !abortCtrl.signal.aborted) {
                    const jIdx = cursor++;
                    await runSliceRecursive(jobs[jIdx], wIdx, false);
                }
            }));

            if (!abortCtrl.signal.aborted && imgStrat === "keep_original" && aiGenState.tab3File) {
                const keepOrigImgItems = results
                    .map((r, gIdx) => ({ r, gIdx }))
                    .filter(x => x.r && x.r.sourceType === "ai" && x.r.aiQuestion && x.r._origItem && x.r._origItem.hasImage);

                if (keepOrigImgItems.length > 0) {
                    const sampleFile = aiGenState.tab3File;
                    const fileMapByGlobalIdx = new Map();

                    if (/\.pdf$/i.test(sampleFile.name)) {
                        const pdfCropTargets = keepOrigImgItems.map(x => ({ globalIdx: x.gIdx, item: x.r._origItem }));
                        const croppedMap = await extractPdfCropsForTab3Items(sampleFile, pdfCropTargets, (s) => {
                            phaseLabel = s;
                            updateStatusTimer();
                        }, abortCtrl.signal);
                        croppedMap.forEach((fObj, gIdx) => fileMapByGlobalIdx.set(gIdx, fObj));
                    } else if (/\.docx$/i.test(sampleFile.name) && aiGenState.tab3DocxMediaList.length > 0) {
                        keepOrigImgItems.forEach(({ r, gIdx }) => {
                            const it = r._origItem;
                            let wIdx = Number(it.wordMediaIndex) || 0;
                            if (!wIdx) {
                                const m1 = String(it.sampleText || "").match(/\[ẢNH_WORD_(\d+)\]/i);
                                if (m1) wIdx = Number(m1[1]);
                            }
                            const mediaObj = wIdx
                                ? aiGenState.tab3DocxMediaList.find(m => m.index === wIdx)
                                : null;
                            if (mediaObj && mediaObj.base64) {
                                fileMapByGlobalIdx.set(gIdx, base64ToFileObj(mediaObj.base64, mediaObj.mime, mediaObj.filename || `word_img_q${gIdx + 1}.png`));
                            }
                        });
                    }

                    if (fileMapByGlobalIdx.size > 0) {
                        const uploadTargets = keepOrigImgItems.filter(x => fileMapByGlobalIdx.has(x.gIdx));
                        for (let uIdx = 0; uIdx < uploadTargets.length; uIdx++) {
                            if (abortCtrl.signal.aborted) break;
                            const { r, gIdx } = uploadTargets[uIdx];
                            const fObj = fileMapByGlobalIdx.get(gIdx);
                            const aq = r.aiQuestion;
                            const ctxName = aq.suggestedFolderName || (parsed1 && parsed1.examTitle) || "AI_Sang_Tac_Tuong_Tu";
                            phaseLabel = `☁️ Đang lưu ảnh gốc câu #${gIdx + 1} lên Cloudinary & Drive (${uIdx + 1}/${uploadTargets.length})`;
                            updateStatusTimer();
                            try {
                                await uploadSampleImageFileDualToCloudAndDrive(fObj, aq, ctxName);
                            } catch (upErr) {
                                console.warn("Upload auto-cropped image failed:", upErr);
                            }
                        }
                    }
                }
            }

            const elapsedMs = Date.now() - startedAt;
            aiGenState.tab3Results = results.filter(Boolean);
            aiGenState.tab3Meta = {
                examTitle: parsed1.examTitle || "Đề tương tự đề mẫu",
                grade: parsed1.grade || "Lop_11",
                elapsedMs
            };
            persistTab3DraftSession();
            renderTab3ResultsList();
            updateTab3FinalStatusBanner(elapsedMs);
        } catch (err) {
            const elapsedMs = Date.now() - startedAt;
            const elapsedStr = formatElapsedDurationVi(elapsedMs);
            aiGenState.tab3Meta = { ...(aiGenState.tab3Meta || {}), elapsedMs };
            const partialList = (aiGenState.tab3Results || []).filter(Boolean);
            if (err && err.name === "AbortError") {
                if (stEl) stEl.innerHTML = `<span style="color:#d97706;">⏹️ Đã dừng chạy theo yêu cầu${partialList.length ? ` (đang giữ ${partialList.length} câu đã xong)` : ""} • ⏱️ Thời gian chạy: <b>${escH(elapsedStr)}</b></span>`;
            } else {
                if (stEl) stEl.innerHTML = `<span style="color:#dc2626;">❌ Lỗi (⏱️ Thời gian chạy: ${escH(elapsedStr)}): ${escH(err.message)}</span>`;
                alert(`❌ Lỗi tạo đề tương tự (Thời gian chạy: ${elapsedStr}): ` + err.message);
            }
            renderTab3ResultsList();
        } finally {
            clearInterval(ticker);
            aiGenState.tab3Running = false;
            aiGenState.tab3AbortController = null;
            if (btn) { btn.disabled = false; btn.textContent = "🚀 Tạo đề tương tự (Kho + AI Sáng tác tương tự)"; }
            if (stopBtn) { stopBtn.style.display = "none"; stopBtn.disabled = false; stopBtn.textContent = "⏹️ Dừng chạy"; }
        }
    }

    function updateTab3FinalStatusBanner(elapsedMsOverride = null) {
        const stEl = document.getElementById("qb-ai-t3-status");
        if (!stEl) return;
        const list = aiGenState.tab3Results || [];
        const bankCnt = list.filter(x => x.sourceType === "bank").length;
        const aiCnt = list.filter(x => x.sourceType === "ai").length;
        const errCnt = list.filter(x => x.sourceType === "error").length;
        const autoImgCnt = list.filter(x => x.sourceType === "ai" && x.aiQuestion && x.aiQuestion.imageUrl).length;
        const ms = (elapsedMsOverride !== null && elapsedMsOverride !== undefined)
            ? elapsedMsOverride
            : (aiGenState.tab3Meta && aiGenState.tab3Meta.elapsedMs);
        const timeStr = (ms !== undefined && ms !== null)
            ? ` • ⏱️ Thời gian chạy: <b>${escH(formatElapsedDurationVi(ms))}</b>`
            : "";

        if (errCnt > 0) {
            stEl.innerHTML = `<span style="color:#b45309;">⚠️ Xong ${list.length - errCnt}/${list.length} câu: 🟢 <b>${bankCnt}</b> Kho • 🟠 <b>${aiCnt}</b> AI • 🟨 <b>${errCnt}</b> câu lỗi (bấm <b>🔄 Thử lại câu này</b> ở thẻ vàng bên dưới)${timeStr}</span>`;
        } else {
            stEl.innerHTML = `<span style="color:#15803d;">✅ Hoàn tất ${list.length} câu (giữ thứ tự 1→${list.length}): 🟢 <b>${bankCnt}</b> Ngân hàng • 🟠 <b>${aiCnt}</b> AI${autoImgCnt > 0 ? ` • 🖼️ Đã tự cắt &amp; lưu Cloud/Drive <b>${autoImgCnt}</b> ảnh gốc` : ""}${timeStr}</span>`;
        }
    }

    async function retryTab3ErrorItem(idx, btnEl) {
        const curItem = aiGenState.tab3Results[idx];
        if (!curItem) return;
        const activeKeys = getActive5Keys();
        if (!activeKeys.length) return alert("⚠️ Vui lòng nhập ít nhất 1 API Key!");

        const oldTxt = btnEl ? btnEl.textContent : "";
        if (btnEl) { btnEl.disabled = true; btnEl.textContent = "⏳ Đang thử lại..."; }

        try {
            const promptBase = (document.getElementById("qb-ai-t3-prompt-ta")?.value || "").trim();
            const extraReq = (document.getElementById("qb-ai-t3-extra-ta")?.value || "").trim();
            const imgStrat = aiGenState.tab3ImageStrategy;
            const strictness = Number(aiGenState.tab3Strictness) || 2;

            const usedBankIds = new Set();
            (aiGenState.tab3Results || []).forEach((r, i) => {
                if (i !== idx && r && r.sourceType === "bank" && r.bankQId) usedBankIds.add(String(r.bankQId));
            });

            const origItem = curItem._origItem || {
                stt: idx + 1,
                part: curItem.part || 1,
                level: curItem.level || "th",
                matchedFolderId: curItem.matchedFolderId || "",
                mathForm: curItem.mathForm || "",
                sampleText: curItem.sampleText || "",
                hasImage: false
            };

            const entry = { item: origItem, globalIdx: idx };
            const step2Prompt = buildStep2PromptForSlice([entry], {
                promptBase, extraReq, imgStrat,
                forceAi: true,
                usedBankIds,
                strictness
            });

            const parsed2 = await callGeminiJsonWithRetry({
                keys: activeKeys,
                primaryModel: getSavedModelId(),
                thinkingLevel: getSavedThinking(),
                parts: [{ text: step2Prompt }],
                expectedKeys: ["results"]
            });

            const resArr = Array.isArray(parsed2 && parsed2.results) ? parsed2.results : [];
            const matchedRes = resArr.find(r => r && Number(r.globalIdx) === idx) || resArr[0];
            if (!matchedRes) throw new Error("AI chưa trả về dữ liệu cho câu này.");

            const mapped = mapMatchedResToSlot(entry, matchedRes, { forceAi: true, usedBankIds, imgStrat });
            if (!mapped.ok) throw new Error(mapped.reason || "AI vẫn trả về nội dung thiếu.");

            const updatedSlot = mapped.slot;

            if (updatedSlot.sourceType === "ai" && updatedSlot.aiQuestion && imgStrat === "keep_original" && origItem.hasImage && aiGenState.tab3File) {
                const sampleFile = aiGenState.tab3File;
                let fObj = null;
                if (/\.pdf$/i.test(sampleFile.name)) {
                    const croppedMap = await extractPdfCropsForTab3Items(sampleFile, [{ globalIdx: idx, item: origItem }]);
                    fObj = croppedMap.get(idx) || null;
                } else if (/\.docx$/i.test(sampleFile.name) && aiGenState.tab3DocxMediaList.length > 0) {
                    let wIdx = Number(origItem.wordMediaIndex) || 0;
                    if (!wIdx) {
                        const m1 = String(origItem.sampleText || "").match(/\[ẢNH_WORD_(\d+)\]/i);
                        if (m1) wIdx = Number(m1[1]);
                    }
                    const mediaObj = wIdx ? aiGenState.tab3DocxMediaList.find(m => m.index === wIdx) : null;
                    if (mediaObj && mediaObj.base64) {
                        fObj = base64ToFileObj(mediaObj.base64, mediaObj.mime, mediaObj.filename || `word_img_q${idx + 1}.png`);
                    }
                }
                if (fObj) {
                    const ctxName = updatedSlot.aiQuestion.suggestedFolderName || (aiGenState.tab3Meta && aiGenState.tab3Meta.examTitle) || "AI_Sang_Tac_Tuong_Tu";
                    try { await uploadSampleImageFileDualToCloudAndDrive(fObj, updatedSlot.aiQuestion, ctxName); } catch (e) {}
                }
            }

            aiGenState.tab3Results[idx] = updatedSlot;
            persistTab3DraftSession();
            renderTab3ResultsList();
            updateTab3FinalStatusBanner();
            if (typeof showQbankToast === "function") showQbankToast(`✅ Đã khôi phục xong Câu ${idx + 1}!`, "success");
        } catch (err) {
            alert(`❌ Thử lại Câu ${idx + 1} chưa thành công: ${err.message}`);
        } finally {
            if (btnEl && btnEl.isConnected) { btnEl.disabled = false; btnEl.textContent = oldTxt; }
        }
    }

    function renderTab3ResultsList() {
        const box = document.getElementById("qb-ai-t3-results-box");
        if (!box) return;
        const list = aiGenState.tab3Results || [];
        if (!list.length) { box.innerHTML = ""; return; }

        const bankCnt = list.filter(x => x.sourceType === "bank").length;
        const aiCnt = list.filter(x => x.sourceType === "ai").length;
        const errCnt = list.filter(x => x.sourceType === "error").length;
        const okCnt = bankCnt + aiCnt;
        const elapsedMs = aiGenState.tab3Meta && aiGenState.tab3Meta.elapsedMs;
        const timePillHtml = (elapsedMs !== undefined && elapsedMs !== null)
            ? `<span class="qb-ai-time-pill">⏱️ Thời gian chạy: ${escH(formatElapsedDurationVi(elapsedMs))}</span>`
            : "";

        const cardsHtml = list.map((item, idx) => {
            if (item.sourceType === "error") {
                return `
                    <div class="qb-ai-res-card is-error-card">
                        <div class="qb-ai-res-head">
                            <div>
                                <span class="qb-ai-res-num" style="background:#d97706;">Câu ${idx + 1}</span>
                                <span class="qb-ai-pill-err">🟨 Chưa tạo được (${escH(item.errorMessage || "Lỗi AI")})</span>
                                <span style="font-size:10.5px; color:#78350f;">P${item.part}${item.mathForm ? ` • ${escH(item.mathForm)}` : ""}</span>
                            </div>
                            <button type="button" class="qb-autogen-mini-btn is-active" onclick="retryTab3ErrorItem(${idx}, this)" title="Gọi lại AI riêng cho đúng Câu ${idx + 1} này (giữ nguyên toàn bộ câu khác)">🔄 Thử lại câu này</button>
                        </div>
                        <div class="qb-ai-res-body" style="color:#78350f;">${escH(String(item.sampleText || "").slice(0, 240))}${String(item.sampleText || "").length > 240 ? "..." : ""}</div>
                    </div>
                `;
            }

            if (item.sourceType === "bank") {
                const bq = (qbankState.rawQuestions || []).find(q => q && String(q.id) === String(item.bankQId));
                const txt = bq ? String(bq.question || "").slice(0, 260) : "(Đã xóa khỏi kho)";
                return `
                    <div class="qb-ai-res-card is-bank">
                        <div class="qb-ai-res-head">
                            <div>
                                <span class="qb-ai-res-num">Câu ${idx + 1}</span>
                                <span class="qb-ai-pill-bank">🟢 Ngân hàng (${escH((bq && bq.matrixId) || item.bankQId)})</span>
                                <span style="font-size:10.5px; color:#64748b;">P${item.part}${item.mathForm ? ` • ${escH(item.mathForm)}` : ""}</span>
                            </div>
                            <button type="button" class="qb-autogen-mini-btn is-purple" onclick="regenerateTab3ItemWithAi(${idx}, this)" title="Đổi câu này sang AI sáng tác thay số">✨ Đổi sang AI thay số</button>
                        </div>
                        <div class="qb-ai-res-body">${escH(txt)}...</div>
                    </div>
                `;
            }

            const aq = item.aiQuestion;
            if (!aq) return "";
            const thumbHtml = aq.imageUrl
                ? `<div style="margin-top:6px; display:flex; align-items:center; gap:8px; flex-wrap:wrap;"><img src="${escA(aq.imageUrl)}" style="max-height:95px; border-radius:6px; border:1px solid #fdba74; background:#fff;" alt="Ảnh tự cắt"><span style="font-size:10.5px; font-weight:800; color:#15803d;">✅ Đã tự cắt hình gốc &amp; lưu Cloudinary/Drive</span></div>`
                : "";
            return `
                <div class="qb-ai-res-card is-ai">
                    <div class="qb-ai-res-head">
                        <div>
                            <span class="qb-ai-res-num is-ai">Câu ${idx + 1}</span>
                            <span class="qb-ai-pill-ai">🟠 (AI Sáng tác tương tự)</span>
                            ${aq.changeSummary ? `<span style="font-size:10.5px; color:#9a3412; font-weight:700;">• ${escH(aq.changeSummary)}</span>` : ""}
                        </div>
                        <button type="button" class="qb-autogen-mini-btn is-purple" onclick="regenerateTab3ItemWithAi(${idx}, this)" title="Nhờ AI sáng tác lại bộ số khác">✨ Sinh lại số khác</button>
                    </div>
                    <div class="qb-ai-res-body">${escH(aq.question)}</div>
                    ${thumbHtml}
                    ${(aq.aiImagePrompt && !aq.imageUrl) ? `
                        <div class="qb-ai-img-prompt-box">
                            <div><b>🎨 Mô tả vẽ hình (Copy sang Gemini tạo ảnh rồi Ctrl+V):</b> ${escH(aq.aiImagePrompt)}</div>
                            <button type="button" class="qb-autogen-mini-btn" onclick="copyAiImagePromptText('${safeJs(aq.aiImagePrompt)}')">📋 Copy mô tả</button>
                        </div>
                    ` : ""}
                </div>
            `;
        }).join("");

        box.innerHTML = `
            <div class="qb-ai-card" style="border-color:#f59e0b; background:#fffbeb;">
                <div class="qb-ai-card-head">
                    <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
                        <span>📑 <b>Kết quả: ${okCnt}/${list.length} câu (🟢 ${bankCnt} Ngân hàng • 🟠 ${aiCnt} AI${errCnt ? ` • 🟨 ${errCnt} lỗi` : ""} • Giữ đúng thứ tự Câu 1→${list.length})</b></span>
                        ${timePillHtml}
                    </div>
                    <div style="display:flex; gap:6px; flex-wrap:wrap;">
                        <button type="button" class="qb-autogen-mini-btn is-danger" onclick="clearTab3ResultsList()" title="Xóa danh sách kết quả hiện tại">🗑️ Xóa kết quả</button>
                        <button type="button" class="btn-qb-autogen-run" onclick="applyTab3ResultsToExam()">✅ Đưa ${okCnt} câu vào Đề thi</button>
                    </div>
                </div>
                <div style="display:flex; flex-direction:column; gap:7px; margin-top:8px;">
                    ${cardsHtml}
                </div>
            </div>
        `;
    }

    async function regenerateTab3ItemWithAi(idx, btnEl) {
        const item = aiGenState.tab3Results[idx];
        if (!item) return;
        const oldTxt = btnEl ? btnEl.textContent : "";
        if (btnEl) { btnEl.disabled = true; btnEl.textContent = "⏳..."; }
        try {
            const prevImgUrl = item.aiQuestion && item.aiQuestion.imageUrl ? item.aiQuestion.imageUrl : "";
            const topicInfo = [item.mathForm, item.sampleText, (item.aiQuestion && item.aiQuestion.question)].filter(Boolean).join(" | ");
            const strictNote = Number(aiGenState.tab3Strictness) >= 3
                ? "ÉP GIỐNG DẠNG TUYỆT ĐỐI 100% với bài mẫu, chỉ thay bộ số liệu khác hẳn câu cũ, nghiệm đẹp & trình bày lời giải chi tiết."
                : "Giữ đúng 100% dạng toán và mức độ đã mô tả, chọn bộ số liệu KHÁC HOÀN TOÀN so với câu cũ, nghiệm đẹp.";
            const pText = buildSingleAiQuestionSchemaPrompt(
                1, item.part, item.level,
                topicInfo || "Bài toán tương tự",
                strictNote
            );
            const parsed = await callGeminiJsonWithRetry({
                keys: getActive5Keys(),
                primaryModel: getSavedModelId(),
                thinkingLevel: getSavedThinking(),
                parts: [{ text: pText }],
                expectedKeys: ["questions"]
            });
            const arr = Array.isArray(parsed && parsed.questions) ? parsed.questions : [];
            if (!arr.length) throw new Error("AI không trả về câu mới.");
            const candidateAi = normalizeAiGeneratedQuestion(arr[0], item.part, item.level, {
                folderId: item.matchedFolderId || "",
                variantOf: item.sampleTitle,
                keepOriginalImgUrl: prevImgUrl
            });
            if (!isValidAiQuestionPayload(candidateAi)) {
                throw new Error("AI trả về câu hỏi chưa đầy đủ nội dung/đáp án. Vui lòng thử lại!");
            }
            item.sourceType = "ai";
            item.bankQId = "";
            delete item.errorMessage;
            item.aiQuestion = candidateAi;
            persistTab3DraftSession();
            renderTab3ResultsList();
        } catch (err) {
            alert("❌ Lỗi sinh lại câu: " + err.message);
        } finally {
            if (btnEl && btnEl.isConnected) { btnEl.disabled = false; btnEl.textContent = oldTxt; }
        }
    }

    function applyTab3ResultsToExam() {
        const list = aiGenState.tab3Results || [];
        if (!list.length) return;

        const errCnt = list.filter(x => x.sourceType === "error").length;
        const okList = list.filter(x => x.sourceType === "bank" || (x.sourceType === "ai" && x.aiQuestion && isValidAiQuestionPayload(x.aiQuestion)));
        if (okList.length === 0) {
            return alert("⚠️ Chưa có câu nào hợp lệ! Thầy hãy bấm nút 🔄 Thử lại câu này ở các thẻ màu vàng.");
        }
        if (errCnt > 0) {
            const go = confirm(`⚠️ Hiện còn ${errCnt} câu đang báo lỗi chưa tạo lại.\n\n• Bấm [OK] để bỏ qua ${errCnt} câu lỗi và đưa ${okList.length} câu đã xong vào Đề thi.\n• Bấm [Cancel] để ở lại bấm 🔄 Thử lại câu lỗi.`);
            if (!go) return;
        }

        const bankIds = [];
        const aiQuestions = [];
        const orderedIds = [];
        okList.forEach(item => {
            if (item.sourceType === "bank" && item.bankQId) {
                const bid = String(item.bankQId);
                bankIds.push(bid);
                orderedIds.push(bid);
            } else if (item.aiQuestion) {
                aiQuestions.push(item.aiQuestion);
                orderedIds.push(String(item.aiQuestion.id));
            }
        });
        pushGeneratedResultToQbankWorkspace({
            bankIds,
            aiQuestions,
            orderedIds,
            examTitle: (aiGenState.tab3Meta && aiGenState.tab3Meta.examTitle) || "Đề tương tự đề mẫu",
            grade: (aiGenState.tab3Meta && aiGenState.tab3Meta.grade) || "Lop_11"
        });
    }

    // =========================================================================
    // 10. ĐẨY KẾT QUẢ SANG WORKSPACE & MODAL "➕ LƯU VÀO KHO GỐC" ĐẦY ĐỦ CÂY THƯ MỤC
    // =========================================================================
    function pushGeneratedResultToQbankWorkspace({ bankIds = [], aiQuestions = [], orderedIds = null, examTitle = "", grade = "Lop_11" }) {
        if (typeof qbankState === "undefined") return;
        if (!qbankState.imagesMap || typeof qbankState.imagesMap !== "object") qbankState.imagesMap = {};

        const cleanAi = (aiQuestions || []).map(aq => {
            if (aq && aq.imageUrl && /^data:/i.test(aq.imageUrl)) {
                aq._tempDataUrl = aq.imageUrl;
            } else if (aq && aq.imageUrl && aq.imageKey) {
                qbankState.imagesMap[aq.imageKey] = aq.imageUrl;
            }
            return aq;
        });

        qbankState.aiDraftQuestions = cleanAi;
        qbankState.selectedQuestionIds = new Set([
            ...bankIds.map(String),
            ...cleanAi.map(q => String(q.id))
        ]);
        qbankState.customOrderIds = (Array.isArray(orderedIds) && orderedIds.length > 0)
            ? Array.from(new Set(orderedIds.map(String)))
            : null;

        const col3TitleInp = document.getElementById("qbank-exam-name");
        if (col3TitleInp && examTitle) col3TitleInp.value = examTitle;
        const col3GradeSel = document.getElementById("qbank-exam-grade");
        if (col3GradeSel && grade) col3GradeSel.value = grade;

        const afterSel = document.getElementById("qb-ag-after-action");
        const afterAction = afterSel ? afterSel.value : "both";

        qbankState.onlyShowSelected = (afterAction !== "modal_preview");
        qbankState.activeFilter = { folderId: null, folderName: null, part: null, level: null };
        qbankState.activeFolderId = null;
        qbankState.activeFolderObj = null;
        qbankState.pendingNav = { mode: "none", khoId: null, examId: null };
        qbankState.currentMidPage = 1;

        if (typeof closeQbankAutoGeneratorModal === "function") closeQbankAutoGeneratorModal();

        if (typeof syncAssignModeButtonsUI === "function") syncAssignModeButtonsUI();
        if (typeof updateQbankDeleteSelectedButtonUI === "function") updateQbankDeleteSelectedButtonUI();
        if (typeof updateQbankBuilderStats === "function") updateQbankBuilderStats();
        if (typeof renderQbankTree === "function") renderQbankTree();
        if (typeof renderQbankQuestions === "function") (window.renderQbankQuestions || renderQbankQuestions)({ folderNavOnly: true });
        if (typeof updateQbankMatrixStats === "function") updateQbankMatrixStats();

        if (afterAction === "both" && typeof openQbankCol3InlinePreview === "function") openQbankCol3InlinePreview();
        else if (afterAction === "modal_preview" && typeof openQbankExamPreviewModal === "function") openQbankExamPreviewModal();

        if (typeof showQbankToast === "function") {
            showQbankToast(`🎉 Đã xuất ${bankIds.length + cleanAi.length} câu (${bankIds.length} Kho + ${cleanAi.length} AI Sáng tác tương tự) đúng nguyên thứ tự!`, "success");
        }
    }

    function copyAiImagePromptText(text) {
        if (!text) return;
        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(text).then(() => {
                if (typeof showQbankToast === "function") showQbankToast("📋 Đã copy mô tả vẽ hình — Mở Gemini tạo ảnh rồi quay lại nhấn Ctrl+V vào câu!", "success");
            }).catch(() => {});
        }
    }

    async function regenerateSingleAiDraftQuestion(qId, event) {
        if (event) { event.preventDefault(); event.stopPropagation(); }
        if (typeof qbankState === "undefined") return;
        const aiList = Array.isArray(qbankState.aiDraftQuestions) ? qbankState.aiDraftQuestions : [];
        const orphanList = (qbankState.editingSavedExam && Array.isArray(qbankState.editingSavedExam.orphanQuestions))
            ? qbankState.editingSavedExam.orphanQuestions : [];

        const target = aiList.find(x => x && String(x.id) === String(qId)) || orphanList.find(x => x && String(x.id) === String(qId));
        if (!target) return alert("ℹ️ Không tìm thấy câu AI này!");

        const activeKeys = getActive5Keys();
        if (!activeKeys.length) {
            return alert("⚠️ Vui lòng vào [🎲 Sinh đề tự động -> Tab 2 hoặc Tab 3] nhập ít nhất 1 API Key mới trước khi sinh lại số khác!");
        }

        if (typeof showQbankToast === "function") showQbankToast("⏳ AI đang sáng tác lại bộ số khác...", "info");
        try {
            const prevImgUrl = target.imageUrl || "";
            const pText = buildSingleAiQuestionSchemaPrompt(
                1, target.part || 1, target.level || "th",
                target.question || target.changeSummary || "Bài toán tương tự",
                "Giữ đúng 100% dạng toán và mức độ, thay bộ số liệu khác hẳn câu cũ & trình bày lời giải chi tiết."
            );
            const parsed = await callGeminiJsonWithRetry({
                keys: activeKeys,
                primaryModel: getSavedModelId(),
                thinkingLevel: getSavedThinking(),
                parts: [{ text: pText }],
                expectedKeys: ["questions"]
            });
            const arr = Array.isArray(parsed && parsed.questions) ? parsed.questions : [];
            if (!arr.length) throw new Error("AI không trả về câu hỏi mới.");

            const fresh = normalizeAiGeneratedQuestion(arr[0], target.part || 1, target.level || "th", {
                folderId: target.suggestedFolderId || "",
                folderName: target.suggestedFolderName || "",
                variantOf: target.aiVariantOf || "",
                keepOriginalImgUrl: prevImgUrl
            });
            if (!isValidAiQuestionPayload(fresh)) {
                throw new Error("AI trả về câu mới bị thiếu nội dung hoặc đáp án. Vui lòng thử lại!");
            }
            if (prevImgUrl) {
                fresh.imageKey = target.imageKey || fresh.imageKey;
                fresh.imageLockId = target.imageLockId || fresh.imageLockId;
                ["imageCloudinaryUrl", "imageImgbbUrl", "imageBackupUrl", "imageDriveFileId", "imageDriveUrl", "imageDriveFolderUrl", "imageDrivePath", "imageDriveFilename", "imageSources"].forEach(k => {
                    if (target[k] !== undefined) fresh[k] = target[k];
                });
            }
            Object.assign(target, fresh, { id: target.id });

            if (typeof renderQbankQuestions === "function") renderQbankQuestions({ folderNavOnly: true });
            if (typeof refreshQbankExamPreviewModalIfOpen === "function") refreshQbankExamPreviewModalIfOpen();
            if (typeof showQbankToast === "function") showQbankToast("✨ Đã sinh lại bộ số mới cho câu AI!", "success");
        } catch (err) {
            alert("❌ Lỗi sinh lại số khác: " + err.message);
        }
    }

    function saveAiDraftQuestionToOriginalBank(qId, event) {
        if (event) { event.preventDefault(); event.stopPropagation(); }
        if (typeof qbankState === "undefined") return;
        const aiList = Array.isArray(qbankState.aiDraftQuestions) ? qbankState.aiDraftQuestions : [];
        const target = aiList.find(x => x && String(x.id) === String(qId));
        if (!target) return;

        const existingModal = document.getElementById("ai-save-to-bank-modal");
        if (existingModal) existingModal.remove();

        const options = [];
        function traverse(nodes, path) {
            (nodes || []).forEach(n => {
                const p = path ? `${path} > ${n.name}` : n.name;
                if (!n.children || n.children.length === 0) options.push({ id: n.id, name: n.name, path: p });
                else traverse(n.children, p);
            });
        }
        traverse(qbankState.currentTree, "");
        if (options.length === 0) return alert("⚠️ Chưa có thư mục bài học nào trong cây thư mục để lưu!");

        const defFolderId = (target.suggestedFolderId && options.some(o => String(o.id) === String(target.suggestedFolderId)))
            ? String(target.suggestedFolderId)
            : String(options[0].id);
        const currentPart = (typeof getQbankQuestionPart === "function") ? getQbankQuestionPart(target) : (parseInt(target.part, 10) || 1);
        const currentLevel = (typeof normalizeQbankLevel === "function") ? normalizeQbankLevel(target.level) : (target.level || "th");

        const selectHtml = `
            <div style="margin-bottom:12px;">
                <label style="font-size:12px; font-weight:800; color:#475569; display:block; margin-bottom:4px;">1. Chọn thư mục lưu trữ:</label>
                <select id="ai-save-bank-folder" style="width:100%; padding:8px 10px; border-radius:8px; border:1.5px solid #cbd5e1; font-weight:700;">
                    ${options.map(o => `<option value="${escA(o.id)}" ${String(o.id) === defFolderId ? "selected" : ""}>${escH(o.path)}</option>`).join("")}
                </select>
            </div>
            <div style="margin-bottom:12px;">
                <label style="font-size:12px; font-weight:800; color:#475569; display:block; margin-bottom:4px;">2. Chọn Phần thi:</label>
                <select id="ai-save-bank-part" style="width:100%; padding:8px 10px; border-radius:8px; border:1.5px solid #cbd5e1; font-weight:700;">
                    <option value="1" ${currentPart === 1 ? "selected" : ""}>Phần I: Trắc nghiệm 4 lựa chọn</option>
                    <option value="2" ${currentPart === 2 ? "selected" : ""}>Phần II: Trắc nghiệm Đúng/Sai</option>
                    <option value="3" ${currentPart === 3 ? "selected" : ""}>Phần III: Trả lời ngắn</option>
                    <option value="4" ${currentPart === 4 ? "selected" : ""}>Phần IV: Tự luận ngắn</option>
                </select>
            </div>
            <div style="margin-bottom:12px;">
                <label style="font-size:12px; font-weight:800; color:#475569; display:block; margin-bottom:4px;">3. Chọn Mức độ:</label>
                <select id="ai-save-bank-level" style="width:100%; padding:8px 10px; border-radius:8px; border:1.5px solid #cbd5e1; font-weight:700;">
                    <option value="nb" ${currentLevel === "nb" ? "selected" : ""}>Nhận biết (NB)</option>
                    <option value="th" ${currentLevel === "th" ? "selected" : ""}>Thông hiểu (TH)</option>
                    <option value="vdt" ${currentLevel === "vdt" ? "selected" : ""}>Vận dụng (VD)</option>
                    <option value="vdc" ${currentLevel === "vdc" ? "selected" : ""}>Vận dụng cao (VDC)</option>
                </select>
            </div>
        `;

        const div = document.createElement("div");
        div.className = "qbank-modal-overlay";
        div.id = "ai-save-to-bank-modal";
        div.style.cssText = "display:flex; z-index:10000080;";
        div.onclick = function(e) { if (e.target === div) div.remove(); };
        div.innerHTML = `
            <div class="qbank-modal-container" style="width:50vw; min-width:320px; max-width:540px; height:auto; padding:22px; overflow:visible; background:#fff;" onclick="event.stopPropagation()">
                <h3 style="margin-top:0; color:#15803d; font-weight:900; font-size:16.5px; border-bottom:1.5px solid #e2e8f0; padding-bottom:8px; margin-bottom:14px;">
                    ➕ LƯU CÂU AI SÁNG TÁC VÀO NGÂN HÀNG GỐC
                </h3>
                ${selectHtml}
                <div style="display:flex; gap:10px; margin-top:16px;">
                    <button type="button" onclick="document.getElementById('ai-save-to-bank-modal').remove()" style="flex:1; padding:10px; border-radius:8px; border:1.5px solid #cbd5e1; background:#f8fafc; cursor:pointer; font-weight:800;">✕ Hủy</button>
                    <button type="button" onclick="executeSaveAiDraftToOriginalBank('${safeJs(qId)}')" style="flex:1.6; padding:10px; border-radius:8px; border:none; background:linear-gradient(135deg, #16a34a, #059669); color:#fff; cursor:pointer; font-weight:900;">🚀 Xác nhận lưu vào Kho gốc</button>
                </div>
            </div>
        `;
        document.body.appendChild(div);
    }

    function executeSaveAiDraftToOriginalBank(qId) {
        if (typeof qbankState === "undefined") return;
        const aiList = Array.isArray(qbankState.aiDraftQuestions) ? qbankState.aiDraftQuestions : [];
        const idx = aiList.findIndex(x => x && String(x.id) === String(qId));
        if (idx === -1) return;

        const fSel = document.getElementById("ai-save-bank-folder");
        const pSel = document.getElementById("ai-save-bank-part");
        const lSel = document.getElementById("ai-save-bank-level");
        if (!fSel || !pSel || !lSel) return;

        const chosenFolderId = fSel.value;
        const chosenNode = (typeof findNodeInTree === "function") ? findNodeInTree(qbankState.currentTree, chosenFolderId) : null;
        if (!chosenNode) return alert("⚠️ Thư mục không hợp lệ!");

        const chosenPart = parseInt(pSel.value, 10) || 1;
        const chosenLevel = (typeof normalizeQbankLevel === "function") ? normalizeQbankLevel(lSel.value) : (lSel.value || "th");

        const target = aiList[idx];
        if (typeof pushQbankUndoState === "function") pushQbankUndoState("Lưu câu AI vào Kho gốc");

        const newId = `qb_${Date.now()}_${Math.floor(Math.random() * 10000)}`;
        const promoted = JSON.parse(JSON.stringify(target));
        promoted.id = newId;
        promoted.folderId = chosenNode.id;
        promoted.folderName = chosenNode.name;
        promoted.part = chosenPart;
        promoted.isPart4 = (chosenPart === 4);
        promoted.level = chosenLevel;
        promoted.assignedAt = Date.now();
        promoted.origIndex = (qbankState.rawQuestions || []).length + 1;

        if (chosenPart === 1) {
            promoted.type = "multiple_choice";
            if (!Array.isArray(promoted.options) || promoted.options.length === 0) promoted.options = ["A", "B", "C", "D"];
            if (promoted.correct === undefined || promoted.correct === null) promoted.correct = 0;
        } else if (chosenPart === 2) {
            promoted.type = "true_false";
            if (!Array.isArray(promoted.statements) || promoted.statements.length === 0) {
                promoted.statements = [{ id: "a", statement: "", correct: true }, { id: "b", statement: "", correct: false }, { id: "c", statement: "", correct: true }, { id: "d", statement: "", correct: false }];
            }
        } else {
            promoted.type = chosenPart === 4 ? "essay" : "short_answer";
            if (promoted.correctAnswer === undefined || promoted.correctAnswer === null) promoted.correctAnswer = "0";
        }

        // Xóa toàn bộ nhãn AI & gợi ý vẽ hình khi đưa vào Ngân hàng câu hỏi gốc
        delete promoted.isAiGenerated;
        delete promoted.aiModeLabel;
        delete promoted.aiVariantOf;
        delete promoted.changeSummary;
        delete promoted.suggestedFolderId;
        delete promoted.suggestedFolderName;
        delete promoted.aiImagePrompt;
        delete promoted.aiKeepOriginalWarning;
        delete promoted._tempDataUrl;
        delete promoted.needsImageDismissed;

        if (promoted.imageUrl && !/^data:/i.test(promoted.imageUrl)) {
            const newImgKey = `img_q_${newId}`;
            promoted.imageKey = newImgKey;
            promoted.needsImage = true;
            if (!qbankState.imagesMap) qbankState.imagesMap = {};
            qbankState.imagesMap[newImgKey] = promoted.imageUrl;
            if (window.QImgHelper && typeof window.QImgHelper.syncQuestionSourcesFields === "function") {
                window.QImgHelper.syncQuestionSourcesFields(promoted, qbankState.imagesMap);
            }
            const isBackedUp = (typeof window.isQuestionImageBackedUpOnDrive === "function")
                ? window.isQuestionImageBackedUpOnDrive(promoted)
                : Boolean(promoted.imageDriveFileId || promoted.imageBackupUrl);
            if (!isBackedUp && typeof backupSingleQbankImageToDrive === "function") {
                setTimeout(() => backupSingleQbankImageToDrive(newId), 200);
            }
        } else {
            promoted.imageUrl = "";
            promoted.imageKey = `img_q_${newId}`;
            promoted.needsImage = false;
        }

        aiList.splice(idx, 1);
        qbankState.selectedQuestionIds.delete(String(qId));
        qbankState.rawQuestions.push(promoted);
        qbankState.selectedQuestionIds.add(newId);

        if (Array.isArray(qbankState.customOrderIds)) {
            const ordIdx = qbankState.customOrderIds.indexOf(String(qId));
            if (ordIdx !== -1) qbankState.customOrderIds[ordIdx] = newId;
        }

        const modal = document.getElementById("ai-save-to-bank-modal");
        if (modal) modal.remove();

        if (typeof recomputeAllMatrixIds === "function") recomputeAllMatrixIds();
        if (typeof saveQbankDraftState === "function") saveQbankDraftState(false);
        if (typeof updateQbankBuilderStats === "function") updateQbankBuilderStats();
        if (typeof renderQbankTree === "function") renderQbankTree();
        if (typeof renderQbankQuestions === "function") renderQbankQuestions({ skipRecompute: true });
        if (typeof updateQbankMatrixStats === "function") updateQbankMatrixStats();
        if (typeof refreshQbankExamPreviewModalIfOpen === "function") refreshQbankExamPreviewModalIfOpen();
        if (typeof showQbankToast === "function") showQbankToast(`✅ Đã lưu câu hỏi vào thư mục "${chosenNode.name}" (${promoted.matrixId || "Kho gốc"})!`, "success");
    }

    window.QbankAutoGenAi = {
        mountTabs2And3IfActive
    };

    window.onAgTab3StrictnessChange = onAgTab3StrictnessChange;
    window.toggleAgKeysDrawer = toggleAgKeysDrawer;
    window.onAgAiKeyInput = onAgAiKeyInput;
    window.saveAgAll5Keys = saveAgAll5Keys;
    window.toggleAgSingleKeyVis = toggleAgSingleKeyVis;
    window.toggleAgAllKeysVis = toggleAgAllKeysVis;
    window.testAgSingleKey = testAgSingleKey;
    window.scanModelsAndTestAllAgKeys = scanModelsAndTestAllAgKeys;
    window.onAgModelSelectChange = onAgModelSelectChange;
    window.onAgCustomModelChange = onAgCustomModelChange;
    window.onAgThinkingChange = onAgThinkingChange;
    window.onAgPromptSelected = onAgPromptSelected;
    window.toggleAgPromptEdit = toggleAgPromptEdit;
    window.saveAgPrompt = saveAgPrompt;
    window.deleteAgPrompt = deleteAgPrompt;
    window.handleAgUploadPromptDocx = handleAgUploadPromptDocx;
    window.toggleAgHintBox = toggleAgHintBox;
    window.applyAgPromptHint = applyAgPromptHint;
    window.clearAgPromptAndHints = clearAgPromptAndHints;
    window.handleAgTabFileSelected = handleAgTabFileSelected;
    window.clearAgTabFile = clearAgTabFile;
    window.onAgTab3ImgStrategyChange = onAgTab3ImgStrategyChange;
    window.runTab2AiAnalyzeMatrix = runTab2AiAnalyzeMatrix;
    window.toggleTab2RowRelax = toggleTab2RowRelax;
    window.toggleTab2RowExpandChapter = toggleTab2RowExpandChapter;
    window.autoRelaxAllTab2Shortages = autoRelaxAllTab2Shortages;
    window.aiGenerateMissingForTab2Row = aiGenerateMissingForTab2Row;
    window.applyTab2MatrixToExam = applyTab2MatrixToExam;
    window.runTab3AiSimilarExam = runTab3AiSimilarExam;
    window.stopTab3AiRun = stopTab3AiRun;
    window.retryTab3ErrorItem = retryTab3ErrorItem;
    window.clearTab3ResultsList = clearTab3ResultsList;
    window.regenerateTab3ItemWithAi = regenerateTab3ItemWithAi;
    window.applyTab3ResultsToExam = applyTab3ResultsToExam;
    window.copyAiImagePromptText = copyAiImagePromptText;
    window.regenerateSingleAiDraftQuestion = regenerateSingleAiDraftQuestion;
    window.saveAiDraftQuestionToOriginalBank = saveAiDraftQuestionToOriginalBank;
    window.executeSaveAiDraftToOriginalBank = executeSaveAiDraftToOriginalBank;
})();
