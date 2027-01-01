// =============================================================================
// FILE: xu-ly-google-ai-studio.js
// LÕI KẾT NỐI GOOGLE AI STUDIO (GEMINI API - SSE STREAMING) + 5 API KEYS
// + THINKING LEVEL + PROMPT WORD (.DOCX) + BÓC ẢNH GỐC TRONG WORD XML
// + PARSE & VÁ LỖI DẤU "\" LATEX TRONG JSON + CỨU JSON CẮT CỤT
// =============================================================================

(function (global) {
    "use strict";

    const LS_API_KEY = "gais_api_key_v1";
    const LS_API_KEYS_MULTI = "gais_api_keys_v2";
    const LS_MODEL_KEY = "gais_model_v1";
    const LS_THINKING_LEVEL_KEY = "gais_thinking_level_v1";
    const LS_PROMPT_LIB_KEY = "gais_prompt_library_v1";
    const LS_ACTIVE_PROMPT_ID = "gais_active_prompt_id_v1";

    const DEFAULT_MODELS = [
        { id: "gemini-4-hydrogen", label: "Gemini 4 Hydrogen (gemini-4-hydrogen — Nhanh, Chuẩn mới)" },
        { id: "gemini-helium", label: "Gemini Helium (gemini-helium — Đa năng Free/Paid)" },
        { id: "gemini-3.8-flash", label: "Gemini 3.8 Flash (gemini-3.8-flash — Nhanh)" },
        { id: "gemini-4-neon", label: "Gemini 4 Neon (gemini-4-neon — Giải Toán khó mạnh)" },
        { id: "gemini-4-carbon", label: "Gemini 4 Carbon (gemini-4-carbon — Suy luận sâu)" },
        { id: "gemini-3.5-flash", label: "Gemini 3.5 Flash (gemini-3.5-flash — Đọc đề ổn định)" },
        { id: "gemini-3.5-flash-lite", label: "Gemini 3.5 Flash-Lite (gemini-3.5-flash-lite — Tiết kiệm)" }
    ];

    const THINKING_LEVEL_OPTIONS = [
        { id: "HIGH", label: "HIGH — Suy luận sâu (Khuyên dùng giải Toán, khớp Playground)" },
        { id: "XHIGH", label: "XHIGH — Suy luận tối đa (Hydrogen / Neon / Helium)" },
        { id: "MEDIUM", label: "MEDIUM — Cân bằng tốc độ & độ chính xác" },
        { id: "LOW", label: "LOW — Phản hồi nhanh, tiết kiệm token" },
        { id: "MINIMAL", label: "MINIMAL — Gần như tắt suy nghĩ (Chỉ Helium / 3.5 Flash)" },
        { id: "AUTO", label: "AUTO — Mặc định theo từng Model của Google" }
    ];

    const SYSTEM_JSON_CONTRACT = [
        "QUY CHUẨN ĐẦU RA JSON BẮT BUỘC CHO HỆ THỐNG OBAHOAN:",
        "1. Chỉ trả về đúng 1 đối tượng JSON hợp lệ (hoặc bọc trong ```json ... ```), KHÔNG chèn bình luận ngoài JSON.",
        "2. Cấu trúc bắt buộc của đối tượng JSON:",
        "{",
        '  "maDe": "Mã đề (VD: 123)",',
        '  "title": "TIÊU ĐỀ ĐỀ THI VIẾT HOA",',
        '  "password": "",',
        '  "timeLimitMinutes": 90,',
        '  "examStartTimeStr": null,',
        '  "examEndTimeStr": null,',
        '  "images": { "no1_p1_c1": "https://i.ibb.co/placeholder/no1_p1_c1.png" },',
        '  "questions": [',
        "    {",
        '      "id": 1,',
        '      "part": 1,',
        '      "type": "multiple_choice",',
        '      "question": "// No1 - TÊN ĐỀ (MĐ ...)/TRANG 1(tr1) - PHẦN I - CÂU 1\\n[CÂU NÀY CÓ ẢNH/ HÌNH VẼ MINH HỌA] Nội dung câu hỏi...",',
        '      "imageKey": "no1_p1_c1",',
        '      "needsImage": true,',
        '      "wordMediaRefs": [1],',
        '      "options": ["Phương án A", "Phương án B", "Phương án C", "Phương án D"],',
        '      "correct": 0,',
        '      "explanation": "(Lời giải gốc hoặc Tự giải) Trình bày lời giải chi tiết từng bước bằng LaTeX..."',
        "    }",
        "  ]",
        "}",
        "3. Quy ước các loại câu hỏi (LUÔN GHI RÕ \"part\": 1 | 2 | 3):",
        '- Phần I (Trắc nghiệm 4 lựa chọn A, B, C, D): "part": 1, "type": "multiple_choice", "options": [4 chuỗi], "correct": số nguyên 0..3 (A=0, B=1, C=2, D=3).',
        '- Phần II (Đúng/Sai 4 mệnh đề a, b, c, d): "part": 2, "type": "true_false", "statements": [{"id":"a","statement":"...","correct":true},{"id":"b","statement":"...","correct":false},{"id":"c","statement":"...","correct":true},{"id":"d","statement":"...","correct":false}].',
        '- Phần III (Trả lời ngắn / Tự luận chuyển chuẩn Phần III): "part": 3, "type": "short_answer", "correctAnswer": "16" (hoặc "86,41", "-6"; chỉ ghi kết quả ngắn gọn nhất quán, không kèm đơn vị dài dòng).',
        '- Nếu gặp câu Tự luận / Dạng bài có đánh số "Câu X:" (không có A/B/C/D và không phải Đúng/Sai 4 ý a,b,c,d): chuyển thành Phần III ("part": 3, "type": "short_answer"); giữ đúng 1 Câu gốc = 1 phần tử (KHÔNG tách ý a, b, c của 1 câu tự luận thành nhiều câu).',
        "4. Quy ước ĐẶC BIỆT cho CẮT/LẤY ẢNH TỰ ĐỘNG và BẢNG ĐẸP:",
        '- BẮT BUỘC giữ nguyên dòng địa chỉ nguồn ở dòng đầu mỗi câu: "// No1 - .../TRANG X(trX) - PHẦN I|II|III - CÂU Y\\n" (Y là đúng số thứ tự gốc của câu đó trong tài liệu).',
        '- Câu nào có hình vẽ, đồ thị, bảng biến thiên, bảng xét dấu hoặc hình không gian: BẮT BUỘC thêm "[CÂU NÀY CÓ ẢNH/ HÌNH VẼ MINH HỌA]" ngay trước thân câu, đặt "needsImage": true, gán "imageKey": "no{k}_p{trang}_c{cau}" duy nhất và liệt kê vào "images".',
        '- Nếu nguồn là file Word có đánh dấu [ẢNH_n: ...], hãy điền thêm "wordMediaRefs": [n] vào đúng câu đó để hệ thống lấy chính xác 100% ảnh gốc trong Word.',
        '- Bảng số liệu ghép nhóm / bảng thống kê dạng chữ: xuất trực tiếp bằng HTML <div class=\\"qb-table-scroll\\"><table class=\\"qb-data-table\\"><tr><th class=\\"qb-row-label\\">...</th>...</tr></table></div> (NHỚ ESCAPE DẤU NHÁY KÉP \\" TRONG CHUỖI JSON).',
        '- Toàn bộ công thức toán BẮT BUỘC viết bằng LaTeX chuẩn bọc trong $...$ hoặc $$...$$ (trong JSON escape dấu gạch chéo ngược thành \\\\, ví dụ "\\\\frac{x^2+1}{x-1}").',
        "5. QUY TẮC BẮT BUỘC VỀ LỜI GIẢI CHI TIẾT (ÁP DỤNG CHO 100% CÂU HỎI):",
        '- MỌI câu hỏi ĐỀU PHẢI có trường "explanation" là LỜI GIẢI CHI TIẾT TỪNG BƯỚC bằng LaTeX (giải thích rõ công thức, phép biến đổi; với câu Đúng/Sai phải giải thích từng ý a), b), c), d)).',
        '- Nếu trong file đề ĐÃ CÓ SẴN lời giải chi tiết cho câu đó: trích xuất đầy đủ lời giải chi tiết đó và ghi tiền tố "(Lời giải gốc) ...".',
        '- Nếu câu đó CHỈ CÓ chữ đáp án A/B/C/D ở bảng đáp án cuối file hoặc CHƯA CÓ lời giải chi tiết: BẮT BUỘC AI TỰ GIẢI CHI TIẾT TỪNG BƯỚC dẫn tới đáp án đúng, ghi tiền tố "(Tự giải) ..." (hoặc "(ĐA gốc - AI giải chi tiết) ...").',
        '- TUYỆT ĐỐI CẤM xuất lời giải cụt lủn kiểu "Đáp án D.", "Chọn A.", "Nguồn TRANG 7... Đáp án B." vào trường "explanation"!'
    ].join("\n");

    const DEFAULT_PROMPT_LIBRARY = [
        {
            id: "prompt_default_tonghop",
            name: "1. Chuẩn tổng hợp đề & Tự giải chi tiết (Khớp mẫu 66 câu)",
            isDefault: true,
            content: [
                "Hãy chuyển toàn bộ đề thi trong các tài liệu đính kèm thành 1 file JSON chuẩn của hệ thống thi trực tuyến Obahoan.",
                "Yêu cầu chi tiết:",
                "- Lấy đầy đủ không bỏ sót câu nào theo thứ tự: Phần I (Trắc nghiệm 4 phương án) -> Phần II (Trắc nghiệm Đúng/Sai) -> Phần III (Trả lời ngắn / Tự luận quy đổi chuẩn Phần III).",
                "- Nếu nạp nhiều file đề thì đặt tên nguồn lần lượt là No1, No2, No3... và ghi rõ ở dòng đầu mỗi câu: // No1 - TÊN ĐỀ/TRANG X(trX) - PHẦN ... - CÂU Y.",
                "- Với các câu có đồ thị, hình vẽ không gian, bảng biến thiên, bảng xét dấu: BẮT BUỘC ghi thêm [CÂU NÀY CÓ ẢNH/ HÌNH VẼ MINH HỌA], đặt needsImage: true và tạo imageKey riêng trong mục images để hệ thống tự cắt ảnh từ trang PDF/Word.",
                "- Với các bảng số liệu thống kê ghép nhóm: dựng thành bảng HTML class=\"qb-table-scroll\" / \"qb-data-table\".",
                "- BẮT BUỘC 100% CÂU HỎI PHẢI CÓ LỜI GIẢI CHI TIẾT TỪNG BƯỚC: Câu nào trong đề đã có sẵn lời giải chi tiết thì trích xuất đầy đủ và ghi (Lời giải gốc); câu nào chưa có lời giải chi tiết (kể cả khi chỉ có bảng đáp án A/B/C/D cuối file) thì AI BẮT BUỘC tự giải chi tiết từng bước bằng LaTeX và ghi (Tự giải) hoặc (ĐA gốc - AI giải chi tiết). Tuyệt đối không chỉ ghi cụt 'Đáp án A/B/C/D'."
            ].join("\n")
        },
        {
            id: "prompt_default_nhanh",
            name: "2. Chuyển nhanh giữ nguyên đề & giải chi tiết câu thiếu giải",
            isDefault: true,
            content: "Hãy trích xuất chính xác toàn bộ câu hỏi, phương án, bảng số liệu và đáp án từ tài liệu đính kèm sang đúng cấu trúc JSON chuẩn của hệ thống (không làm thay đổi nội dung đề gốc, chuyển toàn bộ công thức toán sang LaTeX $...$, gắn imageKey & needsImage: true cho các câu có hình vẽ/đồ thị/bảng biến thiên; câu nào có lời giải chi tiết sẵn thì giữ nguyên, câu nào chưa có lời giải chi tiết thì tự giải chi tiết từng bước)."
        }
    ];

    function getSavedApiKeys() {
        try {
            const raw = localStorage.getItem(LS_API_KEYS_MULTI);
            if (raw) {
                const arr = JSON.parse(raw);
                if (Array.isArray(arr)) {
                    const out = [];
                    for (let i = 0; i < 5; i++) out.push(String(arr[i] || "").trim());
                    return out;
                }
            }
            const legacy = (localStorage.getItem(LS_API_KEY) || "").trim();
            return [legacy, "", "", "", ""];
        } catch (e) {
            return ["", "", "", "", ""];
        }
    }

    function saveApiKeys(arr) {
        const clean = [];
        for (let i = 0; i < 5; i++) {
            clean.push(String((arr && arr[i]) || "").trim());
        }
        try {
            localStorage.setItem(LS_API_KEYS_MULTI, JSON.stringify(clean));
            const firstNonEmpty = clean.find(Boolean) || "";
            localStorage.setItem(LS_API_KEY, firstNonEmpty);
        } catch (e) {}
        return clean;
    }

    function getActiveApiKeys() {
        const keys = getSavedApiKeys();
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

    function getSavedApiKey() {
        const active = getActiveApiKeys();
        return active.length ? active[0].key : "";
    }
    function saveApiKey(key) {
        const cur = getSavedApiKeys();
        cur[0] = String(key || "").trim();
        saveApiKeys(cur);
    }

    function getSavedModel() {
        try { return localStorage.getItem(LS_MODEL_KEY) || DEFAULT_MODELS[0].id; } catch (e) { return DEFAULT_MODELS[0].id; }
    }
    function saveModel(modelId) {
        try { localStorage.setItem(LS_MODEL_KEY, String(modelId || "").trim()); } catch (e) {}
    }

    function getSavedThinkingLevel() {
        try { return localStorage.getItem(LS_THINKING_LEVEL_KEY) || "HIGH"; } catch (e) { return "HIGH"; }
    }
    function saveThinkingLevel(lvl) {
        try { localStorage.setItem(LS_THINKING_LEVEL_KEY, String(lvl || "HIGH").toUpperCase()); } catch (e) {}
    }

    function normalizeThinkingLevelForModel(modelId, rawLevel) {
        const m = String(modelId || "").toLowerCase();
        const lvl = String(rawLevel || "HIGH").trim().toUpperCase();
        if (!lvl || lvl === "AUTO" || lvl === "DEFAULT") return null;
        if (/gemini-2\.|gemini-1\.|gemma/i.test(m)) return null;
        if (/carbon|argon/i.test(m)) {
            if (lvl === "XHIGH") return "HIGH";
            if (lvl === "MINIMAL") return "LOW";
            return ["LOW", "MEDIUM", "HIGH"].includes(lvl) ? lvl : "HIGH";
        }
        if (/hydrogen|neon/i.test(m)) {
            if (lvl === "MINIMAL") return "LOW";
            return ["LOW", "MEDIUM", "HIGH", "XHIGH"].includes(lvl) ? lvl : "HIGH";
        }
        if (/helium/i.test(m)) {
            return ["MINIMAL", "LOW", "MEDIUM", "HIGH", "XHIGH"].includes(lvl) ? lvl : "HIGH";
        }
        if (lvl === "XHIGH") return "HIGH";
        return ["MINIMAL", "LOW", "MEDIUM", "HIGH"].includes(lvl) ? lvl : "HIGH";
    }

    function getPromptLibrary() {
        try {
            const raw = localStorage.getItem(LS_PROMPT_LIB_KEY);
            if (raw) {
                const arr = JSON.parse(raw);
                if (Array.isArray(arr) && arr.length > 0) return arr;
            }
        } catch (e) {}
        return DEFAULT_PROMPT_LIBRARY.map(x => ({ ...x }));
    }
    function savePromptLibrary(list) {
        try { localStorage.setItem(LS_PROMPT_LIB_KEY, JSON.stringify(list || [])); } catch (e) {}
    }
    function getActivePromptId() {
        try { return localStorage.getItem(LS_ACTIVE_PROMPT_ID) || DEFAULT_PROMPT_LIBRARY[0].id; }
        catch (e) { return DEFAULT_PROMPT_LIBRARY[0].id; }
    }
    function setActivePromptId(id) {
        try { localStorage.setItem(LS_ACTIVE_PROMPT_ID, String(id || "")); } catch (e) {}
    }
    function savePromptEntry(id, name, content) {
        const lib = getPromptLibrary();
        const idx = lib.findIndex(x => x.id === id);
        if (idx !== -1) {
            lib[idx] = { ...lib[idx], name: name || lib[idx].name, content: String(content || ""), updatedAt: Date.now() };
            savePromptLibrary(lib);
            setActivePromptId(lib[idx].id);
            return lib[idx];
        }
        const newEntry = { id: "prompt_" + Date.now(), name: name || "Mẫu Prompt mới", content: String(content || ""), isDefault: false, updatedAt: Date.now() };
        lib.push(newEntry);
        savePromptLibrary(lib);
        setActivePromptId(newEntry.id);
        return newEntry;
    }
    function deletePromptEntry(id) {
        let lib = getPromptLibrary().filter(x => x.id !== id);
        if (lib.length === 0) lib = DEFAULT_PROMPT_LIBRARY.map(x => ({ ...x }));
        savePromptLibrary(lib);
        setActivePromptId(lib[0].id);
        return lib;
    }

    const UNICODE_MATH_MAP = {
        "≠": "\\ne ", "≤": "\\le ", "≥": "\\ge ", "∈": "\\in ", "∉": "\\notin ",
        "∞": "\\infty ", "×": "\\times ", "÷": "\\div ", "±": "\\pm ", "≈": "\\approx ",
        "⇒": "\\Rightarrow ", "⇔": "\\Leftrightarrow ", "→": "\\to ", "∀": "\\forall ",
        "∃": "\\exists ", "∆": "\\Delta ", "π": "\\pi ", "α": "\\alpha ", "β": "\\beta ",
        "γ": "\\gamma ", "θ": "\\theta ", "φ": "\\varphi ", "ω": "\\omega ", "⋅": "\\cdot "
    };

    function mapMathChars(s) {
        let out = String(s || "");
        for (const [k, v] of Object.entries(UNICODE_MATH_MAP)) {
            if (out.includes(k)) out = out.split(k).join(" " + v);
        }
        return out;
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
        if (node.nodeType === 3) return mapMathChars(node.nodeValue || "");
        if (node.nodeType !== 1) return "";
        const ln = node.localName;
        if (["oMathPara", "oMath", "e", "num", "den", "sup", "sub", "deg", "lim", "fName"].includes(ln)) {
            let s = ""; for (let i = 0; i < node.childNodes.length; i++) s += ommlToLatex(node.childNodes[i]); return s;
        }
        if (ln === "r") {
            const ts = node.getElementsByTagNameNS("*", "t");
            let s = ""; for (let i = 0; i < ts.length; i++) s += ts[i].textContent || ""; return mapMathChars(s);
        }
        if (ln === "f") return `\\frac{${ommlToLatex(getDirectChild(node, "num")).trim()}}{${ommlToLatex(getDirectChild(node, "den")).trim()}}`;
        if (ln === "rad") {
            const d = ommlToLatex(getDirectChild(node, "deg")).trim(), e = ommlToLatex(getDirectChild(node, "e")).trim();
            return d ? `\\sqrt[${d}]{${e}}` : `\\sqrt{${e}}`;
        }
        if (ln === "sSup") return `${ommlToLatex(getDirectChild(node, "e")).trim()}^{${ommlToLatex(getDirectChild(node, "sup")).trim()}}`;
        if (ln === "sSub") return `${ommlToLatex(getDirectChild(node, "e")).trim()}_{${ommlToLatex(getDirectChild(node, "sub")).trim()}}`;
        if (ln === "sSubSup") return `${ommlToLatex(getDirectChild(node, "e")).trim()}_{${ommlToLatex(getDirectChild(node, "sub")).trim()}}^{${ommlToLatex(getDirectChild(node, "sup")).trim()}}`;
        if (ln === "nary") {
            const pr = getDirectChild(node, "naryPr"), chr = getOmmlAttr(pr, "chr") || "∫";
            const op = chr === "∑" ? "\\sum" : (chr === "∏" ? "\\prod" : "\\int");
            const sub = ommlToLatex(getDirectChild(node, "sub")).trim(), sup = ommlToLatex(getDirectChild(node, "sup")).trim();
            return `${op}${sub ? `_{${sub}}` : ""}${sup ? `^{${sup}}` : ""} ${ommlToLatex(getDirectChild(node, "e")).trim()}`;
        }
        if (ln === "d") {
            const pr = getDirectChild(node, "dPr"), beg = getOmmlAttr(pr, "begChr") || "(", end = getOmmlAttr(pr, "endChr") || ")";
            const eNodes = getDirectChildren(node, "e");
            if (eNodes.length === 1 && getDirectChild(eNodes[0], "eqArr") && beg === "{") {
                const rows = getDirectChildren(getDirectChild(eNodes[0], "eqArr"), "e").map(r => ommlToLatex(r).trim());
                return `\\begin{cases} ${rows.join(" \\\\ ")} \\end{cases}`;
            }
            return `\\left${beg === "{" ? "\\{" : beg}${eNodes.map(e => ommlToLatex(e).trim()).join(", ")}\\right${end === "}" ? "\\}" : (end || ".")}`;
        }
        if (ln === "eqArr") return getDirectChildren(node, "e").map(r => ommlToLatex(r).trim()).join(" \\\\ ");
        if (ln === "m") return `\\begin{pmatrix} ${getDirectChildren(node, "mr").map(mr => getDirectChildren(mr, "e").map(e => ommlToLatex(e).trim()).join(" & ")).join(" \\\\ ")} \\end{pmatrix}`;
        if (ln === "acc") {
            const chr = getOmmlAttr(getDirectChild(node, "accPr"), "chr") || "^", e = ommlToLatex(getDirectChild(node, "e")).trim();
            if (chr.includes("\u20D7") || chr === "→") return e.length >= 2 ? `\\overrightarrow{${e}}` : `\\vec{${e}}`;
            return chr === "^" || chr === "ˆ" ? `\\widehat{${e}}` : `\\overline{${e}}`;
        }
        if (ln === "bar") return `\\overline{${ommlToLatex(getDirectChild(node, "e")).trim()}}`;
        if (ln === "limLow") {
            const e = ommlToLatex(getDirectChild(node, "e")).trim(), l = ommlToLatex(getDirectChild(node, "lim")).trim();
            return `${e === "lim" ? "\\lim" : e}_{${l}}`;
        }
        if (ln === "func") {
            const fn = ommlToLatex(getDirectChild(node, "fName")).trim(), e = ommlToLatex(getDirectChild(node, "e")).trim();
            return `${["sin", "cos", "tan", "cot", "lim", "log", "ln"].includes(fn) ? "\\" + fn : fn} ${e}`;
        }
        let s = ""; for (let i = 0; i < node.childNodes.length; i++) s += ommlToLatex(node.childNodes[i]); return s;
    }

    function escH(s) { return String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }
    function escA(s) { return escH(s).replace(/"/g, "&quot;").replace(/'/g, "&#39;"); }

    function measureImageDimensions(dataUrl) {
        return new Promise((resolve) => {
            if (!dataUrl || typeof Image === "undefined") { resolve({ width: 480, height: 300 }); return; }
            let done = false;
            const timer = setTimeout(() => { if (!done) { done = true; resolve({ width: 480, height: 300 }); } }, 1500);
            const img = new Image();
            img.onload = () => {
                if (done) return;
                done = true; clearTimeout(timer);
                resolve({ width: img.naturalWidth || img.width || 480, height: img.naturalHeight || img.height || 300 });
            };
            img.onerror = () => {
                if (done) return;
                done = true; clearTimeout(timer);
                resolve({ width: 480, height: 300 });
            };
            img.src = dataUrl;
        });
    }

    async function extractPromptTextFromDocx(file) {
        if (typeof window.JSZip === "undefined") throw new Error("Thiếu thư viện JSZip để đọc file .docx");
        const zip = await window.JSZip.loadAsync(await file.arrayBuffer());
        const xmlFile = zip.file("word/document.xml");
        if (!xmlFile) throw new Error("File .docx không hợp lệ (không có word/document.xml)");
        const docXml = new DOMParser().parseFromString(await xmlFile.async("string"), "application/xml");
        const body = docXml.getElementsByTagNameNS("*", "body")[0];
        if (!body) return "";
        const lines = [];
        const walkP = (p) => {
            let txt = "";
            const rec = (n) => {
                if (!n || n.nodeType !== 1) return;
                if (n.localName === "oMathPara" || n.localName === "oMath") { txt += `$${ommlToLatex(n).trim()}$`; return; }
                if (n.localName === "t") { txt += n.textContent || ""; return; }
                if (n.localName === "tab") { txt += " "; return; }
                if (n.localName === "br") { txt += "\n"; return; }
                for (let i = 0; i < n.childNodes.length; i++) rec(n.childNodes[i]);
            };
            rec(p);
            return txt.trim();
        };
        for (let i = 0; i < body.childNodes.length; i++) {
            const ch = body.childNodes[i];
            if (ch.nodeType !== 1) continue;
            if (ch.localName === "p") {
                const l = walkP(ch);
                if (l) lines.push(l);
            } else if (ch.localName === "tbl") {
                getDirectChildren(ch, "tr").forEach(tr => {
                    const row = getDirectChildren(tr, "tc").map(tc => getDirectChildren(tc, "p").map(walkP).filter(Boolean).join(" ")).join(" | ");
                    if (row.trim()) lines.push(row);
                });
            }
        }
        return lines.join("\n").trim();
    }

    function parsePartNumberFromHeader(line) {
        const m = String(line || "").match(/^\s*(?:PHẦN|PART)\s*([IVX1-4]+)/i);
        if (!m) return null;
        const tok = m[1].toUpperCase();
        if (tok === "I" || tok === "1") return 1;
        if (tok === "II" || tok === "2") return 2;
        if (tok === "III" || tok === "3") return 3;
        if (tok === "IV" || tok === "4") return 4;
        return null;
    }

    async function extractDocxExamPayloadForAi(file) {
        if (typeof window.JSZip === "undefined") throw new Error("Thiếu thư viện JSZip để đọc file .docx");
        const zip = await window.JSZip.loadAsync(await file.arrayBuffer());
        const docXmlFile = zip.file("word/document.xml");
        if (!docXmlFile) throw new Error(`File "${file.name}" không phải .docx chuẩn (không có word/document.xml).`);
        const docXmlStr = await docXmlFile.async("string");
        const relsStr = zip.file("word/_rels/document.xml.rels") ? await zip.file("word/_rels/document.xml.rels").async("string") : "";

        const parser = new DOMParser();
        const docXml = parser.parseFromString(docXmlStr, "application/xml");
        const relsMap = {};
        if (relsStr) {
            const relsXml = parser.parseFromString(relsStr, "application/xml");
            const relNodes = relsXml.getElementsByTagName("Relationship");
            for (let i = 0; i < relNodes.length; i++) {
                const id = relNodes[i].getAttribute("Id"), target = relNodes[i].getAttribute("Target");
                if (id && target) relsMap[id] = target.replace(/^\/+/, "");
            }
        }

        const mediaMap = {};
        const mediaList = [];
        const unsupportedMediaPaths = new Set();
        const sortedPaths = Object.keys(zip.files).sort();

        for (const path of sortedPaths) {
            if (/^word\/media\//i.test(path)) {
                const ext = (path.split(".").pop() || "").toLowerCase();
                if (["png", "jpg", "jpeg", "gif", "webp", "bmp"].includes(ext)) {
                    const b64 = await zip.file(path).async("base64");
                    const mime = (ext === "jpg" || ext === "jpeg") ? "image/jpeg" : `image/${ext}`;
                    const filename = path.split("/").pop();
                    const idx = mediaList.length + 1;
                    const dataUrl = `data:${mime};base64,${b64}`;
                    const dims = await measureImageDimensions(dataUrl);
                    const item = {
                        id: `m_${idx}`,
                        index: idx,
                        tag: `[ẢNH_${idx}: ${filename}]`,
                        path,
                        filename,
                        mime,
                        base64: b64,
                        dataUrl,
                        width: dims.width,
                        height: dims.height
                    };
                    mediaMap[path] = item;
                    mediaMap[item.id] = item;
                    mediaList.push(item);
                } else if (["wmf", "emf"].includes(ext)) {
                    unsupportedMediaPaths.add(path);
                }
            }
        }

        const body = docXml.getElementsByTagNameNS("*", "body")[0];
        const aiTextLines = [];
        const previewBlocks = [];
        const questionMediaBuckets = [];

        let currentPart = 1;
        let currentCau = null;
        let currentBucket = null;

        const ensureBucket = (part, cau) => {
            let found = questionMediaBuckets.find(b => b.part === part && b.cau === cau);
            if (!found) {
                found = { part, cau, mediaIndices: [], hasUnsupportedShape: false, previewSnippet: "" };
                questionMediaBuckets.push(found);
            }
            return found;
        };

        const updateCurrentQuestionContext = (plainLine) => {
            const line = String(plainLine || "").trim();
            if (!line) return;
            const pNum = parsePartNumberFromHeader(line);
            if (pNum !== null) {
                currentPart = pNum;
                currentCau = null;
                currentBucket = null;
                return;
            }
            const cM = line.match(/^(?:Câu|Bài)\s*(\d+)\s*[.:)]/i);
            if (cM) {
                currentCau = parseInt(cM[1], 10);
                currentBucket = ensureBucket(currentPart, currentCau);
                if (!currentBucket.previewSnippet) {
                    currentBucket.previewSnippet = line.slice(0, 120);
                }
            }
        };

        const readP = (pNode) => {
            let txt = "", html = "";
            const foundMediaHere = [];
            let unsupportedHere = false;

            const walk = (n) => {
                if (!n || n.nodeType !== 1) return;
                const ln = n.localName;
                if (ln === "oMathPara" || ln === "oMath") {
                    const tex = `$${ommlToLatex(n).trim()}$`;
                    txt += tex; html += escH(tex); return;
                }
                if (ln === "drawing" || ln === "pict") {
                    const blips = n.getElementsByTagNameNS("*", "blip");
                    const imgDatas = n.getElementsByTagNameNS("*", "imagedata");
                    const ids = [];
                    for (let i = 0; i < blips.length; i++) ids.push(blips[i].getAttribute("r:embed") || blips[i].getAttribute("embed"));
                    for (let i = 0; i < imgDatas.length; i++) ids.push(imgDatas[i].getAttribute("r:id") || imgDatas[i].getAttribute("id"));

                    let matchedAnyRaster = false;
                    ids.filter(Boolean).forEach(rId => {
                        const target = relsMap[rId];
                        if (!target) return;
                        const fullPath = target.startsWith("word/") ? target : `word/${target}`;
                        if (unsupportedMediaPaths.has(fullPath)) {
                            unsupportedHere = true;
                            return;
                        }
                        const m = mediaMap[fullPath];
                        if (m) {
                            matchedAnyRaster = true;
                            foundMediaHere.push(m);
                            txt += ` ${m.tag} `;
                            html += `<div class="word-media-figure"><img src="${escA(m.dataUrl)}" alt="${escA(m.filename)}"><button type="button" class="word-copy-img-btn" onclick="copyWordImageToSelectedQuestion('${escA(m.id)}', '${escA(file.name)}')">📥 Lấy ảnh #${m.index} vào Câu đang chọn</button></div>`;
                        }
                    });
                    if (!matchedAnyRaster) {
                        const hasShape = n.getElementsByTagNameNS("*", "wsp").length > 0
                            || n.getElementsByTagNameNS("*", "shape").length > 0
                            || n.getElementsByTagNameNS("*", "group").length > 0;
                        if (hasShape) unsupportedHere = true;
                    }
                    return;
                }
                if (ln === "r") {
                    const rPr = getDirectChild(n, "rPr");
                    let marked = false;
                    if (rPr) {
                        const u = getDirectChild(rPr, "u"), hl = getDirectChild(rPr, "highlight"), col = getDirectChild(rPr, "color");
                        const cVal = col ? (col.getAttribute("w:val") || col.getAttribute("val") || "").toUpperCase() : "";
                        if ((u && (u.getAttribute("w:val") || u.getAttribute("val") || "single") !== "none") ||
                            (hl && (hl.getAttribute("w:val") || hl.getAttribute("val") || "") !== "none") ||
                            /^(FF0000|C00000|EE0000|DC2626|EF4444)$/.test(cVal)) {
                            marked = true;
                        }
                    }
                    let rTxt = "";
                    for (let i = 0; i < n.childNodes.length; i++) {
                        const ch = n.childNodes[i];
                        if (ch.nodeType !== 1) continue;
                        if (ch.localName === "t") rTxt += ch.textContent || "";
                        else if (ch.localName === "tab") rTxt += " ";
                        else if (ch.localName === "br") rTxt += "\n";
                        else walk(ch);
                    }
                    if (rTxt) {
                        txt += marked ? `[ĐÁP ÁN ĐÁNH DẤU: ${rTxt}]` : rTxt;
                        html += marked ? `<span style="color:#dc2626;font-weight:800;text-decoration:underline;">${escH(rTxt)}</span>` : escH(rTxt);
                    }
                    return;
                }
                for (let i = 0; i < n.childNodes.length; i++) walk(n.childNodes[i]);
            };
            walk(pNode);

            const cleanTxt = txt.replace(/\[ĐÁP ÁN ĐÁNH DẤU:\s*([^\]]+)\]/g, "$1").trim();
            updateCurrentQuestionContext(cleanTxt);

            if (currentBucket) {
                foundMediaHere.forEach(m => {
                    if (!currentBucket.mediaIndices.includes(m.index)) currentBucket.mediaIndices.push(m.index);
                });
                if (unsupportedHere) currentBucket.hasUnsupportedShape = true;
            }
            return { txt: txt.trim(), html: `<div class="word-p">${html}</div>` };
        };

        if (body) {
            for (let i = 0; i < body.childNodes.length; i++) {
                const ch = body.childNodes[i];
                if (ch.nodeType !== 1) continue;
                if (ch.localName === "p") {
                    const p = readP(ch);
                    if (p.txt || p.html.includes("<img")) {
                        if (p.txt) aiTextLines.push(p.txt);
                        previewBlocks.push(p.html);
                    }
                } else if (ch.localName === "tbl") {
                    const rows = getDirectChildren(ch, "tr");
                    let tHtml = `<div class="qb-table-scroll"><table class="qb-data-table">`;
                    const mdRows = [];
                    rows.forEach((tr, rIdx) => {
                        tHtml += "<tr>";
                        const cells = getDirectChildren(tr, "tc").map((tc, cIdx) => {
                            const val = getDirectChildren(tc, "p").map(p => readP(p).txt).filter(Boolean).join(" ").trim();
                            const tag = (rIdx === 0 || cIdx === 0) ? "th" : "td";
                            tHtml += `<${tag}${cIdx === 0 ? ' class="qb-row-label"' : ""}>${escH(val)}</${tag}>`;
                            return val;
                        });
                        tHtml += "</tr>";
                        mdRows.push("| " + cells.join(" | ") + " |");
                    });
                    tHtml += "</table></div>";
                    aiTextLines.push(mdRows.join("\n"));
                    previewBlocks.push(tHtml);
                }
            }
        }

        return {
            fileName: file.name,
            aiText: aiTextLines.join("\n"),
            mediaList,
            mediaMap,
            questionMediaBuckets,
            wordPreviewHtml: previewBlocks.join("")
        };
    }

    async function fetchModelsFromApiKey(apiKey) {
        const key = String(apiKey || "").trim();
        if (!key) throw new Error("Vui lòng nhập Google AI Studio API Key!");

        let res;
        try {
            res = await fetch("https://generativelanguage.googleapis.com/v1beta/models?pageSize=100", {
                method: "GET",
                headers: { "x-goog-api-key": key }
            });
        } catch (netErr) {
            res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?pageSize=100&key=${encodeURIComponent(key)}`);
        }

        const data = await res.json().catch(() => null);
        if (!res.ok) {
            throw new Error((data && data.error && data.error.message) || `Lỗi HTTP ${res.status}`);
        }
        const rawModels = (data && Array.isArray(data.models)) ? data.models : [];
        const usable = rawModels
            .filter(m => Array.isArray(m.supportedGenerationMethods) && m.supportedGenerationMethods.includes("generateContent"))
            .map(m => ({
                id: String(m.name || "").replace(/^models\//, ""),
                label: `${m.displayName || m.name} (${String(m.name || "").replace(/^models\//, "")})`,
                inputLimit: m.inputTokenLimit || 0,
                outputLimit: m.outputTokenLimit || 0
            }))
            .filter(m => !/embedding|imagen|veo|tts|audio/i.test(m.id));

        usable.sort((a, b) => {
            const score = (id) => {
                if (/gemini-4-hydrogen/i.test(id)) return 120;
                if (/gemini-helium/i.test(id)) return 115;
                if (/gemini-3\.8-flash/i.test(id)) return 110;
                if (/gemini-4-neon/i.test(id)) return 105;
                if (/gemini-4-carbon/i.test(id)) return 100;
                if (/flash/i.test(id) && !/lite/i.test(id)) return 95;
                return 50;
            };
            return score(b.id) - score(a.id);
        });
        return usable;
    }

    async function testApiKey(apiKey, modelId, thinkingLevel = "HIGH") {
        const key = String(apiKey || "").trim();
        const model = String(modelId || getSavedModel()).trim();
        if (!key) throw new Error("Chưa nhập API Key!");

        const cleanModel = model.replace(/^models\//, "");
        const resolvedLevel = normalizeThinkingLevelForModel(cleanModel, thinkingLevel);
        const generationConfig = { maxOutputTokens: 128 };
        if (resolvedLevel) {
            generationConfig.thinkingConfig = {
                thinkingLevel: resolvedLevel === "MINIMAL" ? "MINIMAL" : "LOW"
            };
        }

        const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(cleanModel)}:generateContent`;
        const res = await fetch(url, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "x-goog-api-key": key
            },
            body: JSON.stringify({
                contents: [{ role: "user", parts: [{ text: "Trả lời ngắn gọn: OK" }] }],
                generationConfig
            })
        });
        const data = await res.json().catch(() => null);
        if (!res.ok) {
            throw new Error((data && data.error && data.error.message) || `Lỗi HTTP ${res.status}`);
        }
        return { ok: true, model: cleanModel, thinkingLevel: resolvedLevel || "Mặc định" };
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

    async function uploadFileToGeminiFilesApi(apiKey, file, mimeType) {
        const startRes = await fetch("https://generativelanguage.googleapis.com/upload/v1beta/files", {
            method: "POST",
            headers: {
                "x-goog-api-key": apiKey,
                "X-Goog-Upload-Protocol": "resumable",
                "X-Goog-Upload-Command": "start",
                "X-Goog-Upload-Header-Content-Length": String(file.size),
                "X-Goog-Upload-Header-Content-Type": mimeType,
                "Content-Type": "application/json"
            },
            body: JSON.stringify({ file: { display_name: file.name } })
        });
        if (!startRes.ok) throw new Error(`Không khởi tạo được File API (${startRes.status})`);
        const uploadUrl = startRes.headers.get("X-Goog-Upload-URL");
        if (!uploadUrl) throw new Error("Không nhận được uploadUrl từ Gemini File API");

        const upRes = await fetch(uploadUrl, {
            method: "POST",
            headers: {
                "X-Goog-Upload-Offset": "0",
                "X-Goog-Upload-Command": "upload, finalize"
            },
            body: file
        });
        const upJson = await upRes.json().catch(() => null);
        if (!upRes.ok || !upJson || !upJson.file || !upJson.file.uri) {
            throw new Error((upJson && upJson.error && upJson.error.message) || "Upload File API thất bại");
        }
        return upJson.file.uri;
    }

    function isTransientOverloadError(err) {
        if (!err) return false;
        if (err.name === "AbortError") return false;
        const msg = String(err.message || err || "").toLowerCase();
        const status = Number(err.httpStatus || 0);
        if ([429, 500, 502, 503, 504].includes(status)) return true;
        return /(high demand|spikes in demand|overloaded|temporarily unavailable|try again later|rate limit|resource_exhausted|resource exhausted|quota|too many requests|http 429|http 503|http 500|http 502|http 504|failed to fetch|networkerror|timeout)/i.test(msg);
    }

    function isFatalKeyError(err) {
        if (!err) return false;
        const msg = String(err.message || err || "").toLowerCase();
        const status = Number(err.httpStatus || 0);
        if (status === 400 || status === 401 || status === 403) {
            if (/api key|permission|unauthenticated|invalid|suspended|blocked/i.test(msg)) return true;
        }
        return /(api key not valid|api_key_invalid|permission_denied|billing|expired)/i.test(msg);
    }

    async function callGeminiGenerateContent(params) {
        const { apiKey, model, thinkingLevel, parts, maxOutputTokens = 65536, signal, onStreamChunk } = params;
        const cleanKey = String(apiKey || "").trim();
        const cleanModel = String(model || getSavedModel()).trim().replace(/^models\//, "");
        if (!cleanKey) throw new Error("Vui lòng nhập Google AI Studio API Key!");

        const resolvedThinkingLevel = normalizeThinkingLevelForModel(cleanModel, thinkingLevel);
        const generationConfig = {
            temperature: 0.15,
            maxOutputTokens
        };
        if (resolvedThinkingLevel) {
            generationConfig.thinkingConfig = {
                thinkingLevel: resolvedThinkingLevel
            };
        }

        const payloadBody = JSON.stringify({
            contents: [{ role: "user", parts }],
            generationConfig
        });

        const streamEndpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(cleanModel)}:streamGenerateContent?alt=sse`;
        const res = await fetch(streamEndpoint, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "x-goog-api-key": cleanKey
            },
            signal,
            body: payloadBody
        });

        if (!res.ok) {
            const errTxt = await res.text().catch(() => "");
            let data = null;
            try { data = JSON.parse(errTxt); } catch (e) {}
            const msg = (data && data.error && data.error.message) || `Lỗi Google AI Studio HTTP ${res.status}`;
            const err = new Error(msg);
            err.httpStatus = res.status;
            throw err;
        }

        if (!res.body || typeof res.body.getReader !== "function") {
            const fallbackUrl = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(cleanModel)}:generateContent`;
            const fbRes = await fetch(fallbackUrl, {
                method: "POST",
                headers: { "Content-Type": "application/json", "x-goog-api-key": cleanKey },
                signal,
                body: payloadBody
            });
            const fbData = await fbRes.json().catch(() => null);
            if (!fbRes.ok) {
                const err = new Error((fbData && fbData.error && fbData.error.message) || `Lỗi HTTP ${fbRes.status}`);
                err.httpStatus = fbRes.status;
                throw err;
            }
            const fbCand = fbData && fbData.candidates && fbData.candidates[0];
            const fbFinish = (fbCand && fbCand.finishReason) || "";
            const fbOut = fbCand && fbCand.content && Array.isArray(fbCand.content.parts)
                ? fbCand.content.parts.filter(p => !p.thought).map(p => p.text || "").join("\n")
                : "";
            if (!fbOut) throw new Error(`AI không trả về dữ liệu (finishReason: ${fbFinish || "unknown"})`);
            return { outText: fbOut, finishReason: fbFinish, rawResponse: fbData, model: cleanModel, thinkingLevel: resolvedThinkingLevel };
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder("utf-8");
        let sseBuffer = "";
        let outText = "";
        let thoughtChars = 0;
        let finishReason = "";
        let lastChunkData = null;
        let lastEmitAt = 0;

        const emitProgress = (force = false) => {
            if (typeof onStreamChunk !== "function") return;
            const now = Date.now();
            if (!force && now - lastEmitAt < 650) return;
            lastEmitAt = now;
            const estQ = outText ? Math.max(0, outText.split('"question":').length - 1) : 0;
            onStreamChunk({
                outTextLength: outText.length,
                thoughtLength: thoughtChars,
                estQuestions: estQ,
                phase: outText.length > 0 ? "writing" : "thinking"
            });
        };

        const processSseLine = (rawLine) => {
            const line = rawLine.trim();
            if (!line || !line.startsWith("data:")) return;
            const jsonStr = line.slice(5).trim();
            if (!jsonStr || jsonStr === "[DONE]") return;

            let chunk = null;
            try { chunk = JSON.parse(jsonStr); } catch (e) { return; }
            if (!chunk) return;
            lastChunkData = chunk;

            if (chunk.error && chunk.error.message) {
                const err = new Error(chunk.error.message);
                err.httpStatus = chunk.error.code || 503;
                throw err;
            }

            const cand = chunk.candidates && chunk.candidates[0];
            if (!cand) return;
            if (cand.finishReason) finishReason = cand.finishReason;

            const cParts = cand.content && Array.isArray(cand.content.parts) ? cand.content.parts : [];
            for (let i = 0; i < cParts.length; i++) {
                const p = cParts[i];
                if (!p || !p.text) continue;
                if (p.thought === true) thoughtChars += p.text.length;
                else outText += p.text;
            }
            emitProgress(false);
        };

        try {
            while (true) {
                const { value, done } = await reader.read();
                if (done) break;
                sseBuffer += decoder.decode(value, { stream: true });
                const lines = sseBuffer.split(/\r?\n/);
                sseBuffer = lines.pop() || "";
                for (let i = 0; i < lines.length; i++) {
                    processSseLine(lines[i]);
                }
            }
            sseBuffer += decoder.decode();
            if (sseBuffer.trim()) {
                sseBuffer.split(/\r?\n/).forEach(processSseLine);
            }
            emitProgress(true);
        } catch (streamErr) {
            if (streamErr && streamErr.name === "AbortError") throw streamErr;
            if (outText && (outText.includes('"questions"') || outText.includes('"answerUpdates"'))) {
                const salvaged = parseAiResponseWithSalvage(outText, "MAX_TOKENS");
                if (salvaged && salvaged.examObj && (salvaged.examObj.questions.length > 0 || salvaged.answerUpdates.length > 0)) {
                    return {
                        outText,
                        finishReason: "MAX_TOKENS",
                        rawResponse: lastChunkData,
                        model: cleanModel,
                        thinkingLevel: resolvedThinkingLevel,
                        streamInterrupted: true
                    };
                }
            }
            throw streamErr;
        }

        if (!outText) {
            const err = new Error(`AI không trả về dữ liệu văn bản (finishReason: ${finishReason || "unknown"})`);
            err.finishReason = finishReason;
            throw err;
        }

        return { outText, finishReason, rawResponse: lastChunkData, model: cleanModel, thinkingLevel: resolvedThinkingLevel };
    }

    function repairInvalidJsonBackslashes(str) {
        const s = String(str || "");
        let out = "";
        let inString = false;

        const latexCmdRe = /^(?:frac|forall|fbox|flat|frown|text|textcolor|textstyle|textbf|textit|textrm|therefore|thickapprox|times|tan|theta|tau|tfrac|tilde|triangle|triangleq|to(?![a-z])|top(?![a-z])|right|rightarrow|Rightarrow|rightarrowtail|rightharpoonup|rightleftharpoons|rhd|rho|rfloor|rceil|rangle|rm(?![a-z])|beta|begin|binom|boxed|bmatrix|bmod|bold|boldsymbol|bullet|big|bigcap|bigcup|bar(?![a-z])|bot(?![a-z])|backsim|because|backslash|neq|notin|nabla|natural|newline|nless|ngtr|nleq|ngeq|nparallel|nmid|nsubseteq|nsupseteq|nwarrow|nearrow|ne(?![a-z])|ni(?![a-z])|not(?![a-z])|nu(?![a-z]))/;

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
                if (next === undefined) {
                    out += "\\\\";
                    continue;
                }
                if (next === '"' || next === "\\" || next === "/") {
                    out += "\\" + next;
                    i++;
                    continue;
                }
                if (next === "u") {
                    const hex = s.slice(i + 2, i + 6);
                    if (/^[0-9a-fA-F]{4}$/.test(hex)) {
                        out += s.slice(i, i + 6);
                        i += 5;
                    } else {
                        out += "\\\\";
                    }
                    continue;
                }
                if (next === "f" || next === "t" || next === "r" || next === "b" || next === "n") {
                    const lookahead = s.slice(i + 1, i + 22);
                    if (latexCmdRe.test(lookahead)) {
                        out += "\\\\";
                    } else {
                        out += "\\" + next;
                        i++;
                    }
                    continue;
                }
                out += "\\\\";
                continue;
            }

            const code = ch.charCodeAt(0);
            if (code < 0x20) {
                if (ch === "\n") out += "\\n";
                else if (ch === "\r") out += "\\r";
                else if (ch === "\t") out += "\\t";
                else out += " ";
                continue;
            }

            out += ch;
        }
        return out;
    }

    function unwrapFenceAndFooter(rawText) {
        let txt = String(rawText || "").replace(/^\uFEFF/, "").trim();
        const fenceMatch = txt.match(/```(?:json|javascript|js)?\s*([\s\S]*?)```/i);
        if (fenceMatch) {
            txt = fenceMatch[1].trim();
        } else {
            txt = txt.replace(/^```(?:json|javascript|js)?\s*/i, "").replace(/```\s*$/, "").trim();
        }

        let footerComment = "";
        const cMatch = txt.match(/(\/\*[\s\S]*\*\/)\s*$/);
        if (cMatch) {
            footerComment = cMatch[1].trim();
            txt = txt.slice(0, cMatch.index).trim();
        }
        return { txt, footerComment };
    }

    function safeJsonParseWithRepair(jsonCandidate) {
        try {
            return JSON.parse(jsonCandidate);
        } catch (e1) {
            const cleanedTrailing = jsonCandidate.replace(/,\s*([}\]])/g, "$1");
            try {
                return JSON.parse(cleanedTrailing);
            } catch (e2) {
                const latexFixed = repairInvalidJsonBackslashes(cleanedTrailing);
                try {
                    return JSON.parse(latexFixed);
                } catch (e3) {
                    try {
                        return new Function("return (\n" + latexFixed + "\n);")();
                    } catch (e4) {
                        throw e1;
                    }
                }
            }
        }
    }

    function parseAiResponseToExamObject(rawText) {
        const { txt, footerComment } = unwrapFenceAndFooter(rawText);
        if (!txt) throw new Error("AI trả về nội dung rỗng.");

        const firstBrace = txt.indexOf("{");
        const lastBrace = txt.lastIndexOf("}");
        if (firstBrace === -1 || lastBrace <= firstBrace) {
            throw new Error("Không tìm thấy cấu trúc đối tượng JSON { ... } trong phản hồi của AI.");
        }
        const bodyPart = txt.slice(firstBrace, lastBrace + 1);

        let parsed = null;
        try {
            parsed = safeJsonParseWithRepair(bodyPart);
        } catch (err) {
            throw new Error("AI xuất JSON bị lỗi cú pháp (có thể do đề quá dài bị cắt cụt giữa chừng).");
        }

        if (!parsed || (!Array.isArray(parsed.questions) && !Array.isArray(parsed.answerUpdates))) {
            throw new Error("JSON thiếu mảng questions[]!");
        }
        if (!Array.isArray(parsed.questions)) parsed.questions = [];
        if (!parsed.images) parsed.images = {};
        return { examObj: parsed, footerComment, rawText };
    }

    function salvageCompleteObjectsFromArray(txt, keyName) {
        const re = new RegExp(`"${keyName}"\\s*:\\s*\\[`, "i");
        const m = re.exec(txt);
        if (!m) return { items: [], foundArray: false, closedCleanly: false };

        const arrStart = m.index + m[0].length;
        const items = [];
        let inString = false;
        let escaped = false;
        let depth = 0;
        let objStart = -1;
        let closedCleanly = false;

        for (let i = arrStart; i < txt.length; i++) {
            const ch = txt[i];
            if (inString) {
                if (escaped) { escaped = false; continue; }
                if (ch === "\\") { escaped = true; continue; }
                if (ch === '"') {
                    // Tránh ngắt chuỗi sớm nếu AI viết nhầm class="qb-..." không escape trong chuỗi JSON
                    const prevCh = txt[i - 1] || "";
                    const afterSlice = txt.slice(i + 1, i + 24);
                    const looksLikeJsonStringClose = /^\s*(?:,|}|\]|:)/.test(afterSlice);
                    const looksLikeHtmlAttrStart = prevCh === "=" && /^\s*[a-zA-Z0-9_-]/.test(afterSlice);
                    if (looksLikeHtmlAttrStart && !looksLikeJsonStringClose) {
                        continue;
                    }
                    inString = false;
                }
                continue;
            }
            if (ch === '"') { inString = true; continue; }
            if (ch === "{") {
                if (depth === 0) objStart = i;
                depth++;
            } else if (ch === "}") {
                depth--;
                if (depth === 0 && objStart !== -1) {
                    const rawObj = txt.slice(objStart, i + 1);
                    try {
                        items.push(safeJsonParseWithRepair(rawObj));
                    } catch (e2) {}
                    objStart = -1;
                } else if (depth < 0) {
                    depth = 0;
                    objStart = -1;
                }
            } else if (ch === "]" && depth === 0) {
                closedCleanly = true;
                break;
            }
        }
        return { items, foundArray: true, closedCleanly };
    }

    function parseAiResponseWithSalvage(rawText, finishReason = "") {
        try {
            const full = parseAiResponseToExamObject(rawText);
            const isMaxTok = String(finishReason || "").toUpperCase() === "MAX_TOKENS";
            return {
                examObj: full.examObj,
                footerComment: full.footerComment,
                answerUpdates: Array.isArray(full.examObj.answerUpdates) ? full.examObj.answerUpdates : [],
                truncated: isMaxTok,
                salvagedCount: full.examObj.questions.length,
                parseError: ""
            };
        } catch (fullErr) {
            const { txt, footerComment } = unwrapFenceAndFooter(rawText);
            const qRes = salvageCompleteObjectsFromArray(txt, "questions");
            const ansRes = salvageCompleteObjectsFromArray(txt, "answerUpdates");

            if ((!qRes.foundArray || qRes.items.length === 0) && ansRes.items.length === 0) {
                return {
                    examObj: null,
                    footerComment,
                    answerUpdates: [],
                    truncated: true,
                    salvagedCount: 0,
                    parseError: fullErr.message
                };
            }

            const maDeM = txt.match(/"maDe"\s*:\s*"([^"]*)"/i);
            const titleM = txt.match(/"title"\s*:\s*"([^"]*)"/i);
            const images = {};
            const imgBlockM = txt.match(/"images"\s*:\s*\{([\s\S]*?)\}/i);
            if (imgBlockM) {
                const kvRe = /"([^"]+)"\s*:\s*"([^"]*)"/g;
                let km;
                while ((km = kvRe.exec(imgBlockM[1])) !== null) {
                    images[km[1]] = km[2];
                }
            }

            return {
                examObj: {
                    maDe: maDeM ? maDeM[1] : "101",
                    title: titleM ? titleM[1] : "ĐỀ THI TỔNG HỢP",
                    password: "",
                    timeLimitMinutes: 90,
                    examStartTimeStr: null,
                    examEndTimeStr: null,
                    images,
                    questions: qRes.items
                },
                footerComment,
                answerUpdates: ansRes.items,
                truncated: true,
                salvagedCount: qRes.items.length,
                parseError: ""
            };
        }
    }

    async function runGeminiOnExamFiles(params) {
        const { apiKey, model, thinkingLevel, promptText, extraNote, inputItems, signal, onLog } = params;
        const log = typeof onLog === "function" ? onLog : () => {};

        const cleanKey = String(apiKey || "").trim();
        const cleanModel = String(model || getSavedModel()).trim().replace(/^models\//, "");

        if (!cleanKey) throw new Error("Vui lòng nhập Google AI Studio API Key!");
        if (!inputItems || inputItems.length === 0) throw new Error("Vui lòng chọn ít nhất 1 file đề PDF hoặc Word (.docx)!");

        const parts = [];
        const fullPrompt = [
            "=== YÊU CẦU TỪ GIÁO VIÊN ===",
            String(promptText || "").trim(),
            extraNote ? `\n=== GHI CHÚ BỔ SUNG CHO ĐỢT ĐỀ NÀY ===\n${extraNote.trim()}` : "",
            "\n=== QUY CHUẨN JSON HỆ THỐNG ===",
            SYSTEM_JSON_CONTRACT
        ].filter(Boolean).join("\n\n");

        parts.push({ text: fullPrompt });

        for (let i = 0; i < inputItems.length; i++) {
            const item = inputItems[i];
            if (item.kind === "pdf") {
                const f = item.file;
                log(`📎 Đang đóng gói PDF #${i + 1}: ${f.name} (${(f.size / 1024 / 1024).toFixed(2)} MB)...`);
                parts.push({ text: `\n--- TÀI LIỆU PDF #${i + 1} (Đặt nguồn là No${i + 1}): ${f.name} ---` });
                if (f.size <= 14 * 1024 * 1024) {
                    const b64 = arrayBufferToBase64(await f.arrayBuffer());
                    parts.push({ inline_data: { mime_type: "application/pdf", data: b64 } });
                } else {
                    log(`☁️ File PDF lớn >14MB, đang tải lên Gemini File API...`);
                    const fileUri = await uploadFileToGeminiFilesApi(cleanKey, f, "application/pdf");
                    parts.push({ file_data: { mime_type: "application/pdf", file_uri: fileUri } });
                }
            } else if (item.kind === "docx") {
                const d = item.docxPayload;
                log(`📘 Đang đóng gói Word #${i + 1}: ${d.fileName} (${d.mediaList.length} ảnh gốc)...`);
                parts.push({ text: `\n--- TÀI LIỆU WORD #${i + 1} (Đặt nguồn là No${i + 1}): ${d.fileName} ---\n${d.aiText}` });
                for (let mIdx = 0; mIdx < d.mediaList.length; mIdx++) {
                    const m = d.mediaList[mIdx];
                    parts.push({ text: `Hình đính kèm ${m.tag}:` });
                    parts.push({ inline_data: { mime_type: m.mime, data: m.base64 } });
                }
            }
        }

        const resolvedThinkingLevel = normalizeThinkingLevelForModel(cleanModel, thinkingLevel);
        log(`🚀 Đang gọi ${cleanModel} (Streaming SSE • Thinking: ${resolvedThinkingLevel || "Mặc định"})...`);

        const genRes = await callGeminiGenerateContent({
            apiKey: cleanKey,
            model: cleanModel,
            thinkingLevel,
            parts,
            maxOutputTokens: 65536,
            signal
        });

        if (genRes.finishReason === "MAX_TOKENS") {
            log("⚠️ Cảnh báo: AI đạt giới hạn maxOutputTokens. Đang thử cứu các câu hỏi hoàn chỉnh...");
        }

        log("📦 Đang phân tích & chuẩn hóa JSON từ phản hồi AI...");
        const salvaged = parseAiResponseWithSalvage(genRes.outText, genRes.finishReason);
        if (!salvaged.examObj) {
            throw new Error(salvaged.parseError || "AI xuất JSON bị lỗi cú pháp.");
        }
        return { examObj: salvaged.examObj, footerComment: salvaged.footerComment, rawText: genRes.outText, truncated: salvaged.truncated };
    }

    global.GoogleAiStudioEngine = {
        DEFAULT_MODELS,
        THINKING_LEVEL_OPTIONS,
        SYSTEM_JSON_CONTRACT,
        getSavedApiKeys,
        saveApiKeys,
        getActiveApiKeys,
        getSavedApiKey,
        saveApiKey,
        getSavedModel,
        saveModel,
        getSavedThinkingLevel,
        saveThinkingLevel,
        normalizeThinkingLevelForModel,
        getPromptLibrary,
        savePromptLibrary,
        getActivePromptId,
        setActivePromptId,
        savePromptEntry,
        deletePromptEntry,
        extractPromptTextFromDocx,
        extractDocxExamPayloadForAi,
        fetchModelsFromApiKey,
        testApiKey,
        uploadFileToGeminiFilesApi,
        isTransientOverloadError,
        isFatalKeyError,
        callGeminiGenerateContent,
        repairInvalidJsonBackslashes,
        parseAiResponseToExamObject,
        parseAiResponseWithSalvage,
        runGeminiOnExamFiles
    };
})(window);
