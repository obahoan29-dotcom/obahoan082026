// =============================================================================
// FILE: bo-loc-va-cat-anh-de-thi.js
// LÕI HIỂN THỊ FILE GỐC (PDF / WORD) + CẮT ẢNH TỰ ĐỘNG (PDF & WORD XML)
// + LAZY RENDER PDF CHO FILE DÀI 100–300 TRANG (MỞ NHANH 1–2s, KHÔNG TRÀN RAM)
// + TỰ CO VỪA BỀ NGANG CỘT PHẢI & THU PHÓNG ĐỘC LẬP KHÔNG LỆCH TỌA ĐỘ CẮT
// + ĐỐI CHIẾU SỐ CÂU PDF CỤC BỘ (PHÁT HIỆN THIẾU CÂU / CHẠY BÙ CHÍNH XÁC)
// + GHÉP TRÙNG THÔNG MINH (KHÔNG BỎ SÓT LỜI GIẢI GỐC TỪ CÁC TRANG GIẢI)
// + UP CLOUDINARY + GOOGLE DRIVE + XUẤT JSON/.JS + NẠP KHO / LỚP
// =============================================================================

(function (global) {
    "use strict";

    const DEFAULT_CLOUDINARY_CLOUD_NAME = (typeof CLOUDINARY_CLOUD_NAME !== "undefined" && CLOUDINARY_CLOUD_NAME) ? CLOUDINARY_CLOUD_NAME : "e8subgsp";
    const DEFAULT_CLOUDINARY_UPLOAD_PRESET = (typeof CLOUDINARY_UPLOAD_PRESET !== "undefined" && CLOUDINARY_UPLOAD_PRESET) ? CLOUDINARY_UPLOAD_PRESET : "web_thi_toan_cloudinary041226";
    const CFG_GAS = (typeof GOOGLE_DRIVE_UPLOAD_GAS_URL !== "undefined" && GOOGLE_DRIVE_UPLOAD_GAS_URL) ? GOOGLE_DRIVE_UPLOAD_GAS_URL : "https://script.google.com/macros/s/AKfycbw7FcB-bU6IsHquCwbNeBsJ_ysoPDm-220dnQirzyHYwHwRmHcuxU-5WHogLpExHJMm/exec";
    const CFG_SUPA_URL = (typeof SUPABASE_URL !== "undefined" && SUPABASE_URL) ? SUPABASE_URL : "https://vvjstcftecorvmepdkbi.supabase.co";
    const CFG_SUPA_KEY = (typeof SUPABASE_ANON_KEY !== "undefined" && SUPABASE_ANON_KEY) ? SUPABASE_ANON_KEY : "sb_publishable_pLAoa3B4c6Z0N19kbLA9NA_3_npZyaC";
    const RENDER_SCALE = 2.0;

    function escHtml(s) { return String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }
    function escAttr(s) { return escHtml(s).replace(/"/g, "&quot;").replace(/'/g, "&#39;"); }
    function escJsArg(s) { return String(s ?? "").replace(/\\/g, "\\\\").replace(/'/g, "\\'"); }

    function getSupa() {
        if (typeof getSupabaseClient === "function" && getSupabaseClient()) return getSupabaseClient();
        return window.supabase.createClient(CFG_SUPA_URL, CFG_SUPA_KEY);
    }

    function getCloudinaryConfig() {
        try {
            const raw = localStorage.getItem("autopdf_custom_cloudinary_cfg");
            if (raw) {
                const parsed = JSON.parse(raw);
                if (parsed && parsed.cloudName && parsed.uploadPreset) {
                    return { cloudName: String(parsed.cloudName).trim(), uploadPreset: String(parsed.uploadPreset).trim() };
                }
            }
        } catch (e) {}
        return { cloudName: DEFAULT_CLOUDINARY_CLOUD_NAME, uploadPreset: DEFAULT_CLOUDINARY_UPLOAD_PRESET };
    }

    function configureCloudinarySettings(onStatus) {
        const cur = getCloudinaryConfig();
        const newCloud = prompt("☁️ Nhập Cloud Name Cloudinary (Cancel để giữ nguyên):", cur.cloudName);
        if (newCloud === null) return;
        const newPreset = prompt("⚙️ Nhập Upload Preset (chế độ Unsigned):", cur.uploadPreset);
        if (newPreset === null) return;
        const cName = newCloud.trim();
        const uPreset = newPreset.trim();
        try {
            if (!cName || !uPreset || (cName === DEFAULT_CLOUDINARY_CLOUD_NAME && uPreset === DEFAULT_CLOUDINARY_UPLOAD_PRESET)) {
                localStorage.removeItem("autopdf_custom_cloudinary_cfg");
                if (onStatus) onStatus(`☁️ Đang dùng Cloudinary mặc định: ${DEFAULT_CLOUDINARY_CLOUD_NAME}`);
            } else {
                localStorage.setItem("autopdf_custom_cloudinary_cfg", JSON.stringify({ cloudName: cName, uploadPreset: uPreset }));
                if (onStatus) onStatus(`☁️ Đã lưu cấu hình Cloudinary mới: ${cName} / ${uPreset}`);
            }
        } catch (e) {}
    }

    // =========================================================================
    // KIỂM TRA LỜI GIẢI CHI TIẾT THẬT VS LỜI GIẢI CỤT ("Đáp án D.")
    // =========================================================================
    function isDetailedExplanationText(raw) {
        const s = String(raw || "").trim();
        if (!s) return false;
        const stripped = s
            .replace(/\([^)]*(?:ĐA\s*GỐC|Tự\s*giải|Lời\s*giải\s*gốc|TRANG|Mã\s*đề)[^)]*\)/gi, " ")
            .replace(/Nguồn\s+TRANG\s*\d+[^\n.:;]*/gi, " ")
            .replace(/(?:MÃ\s*ĐỀ|PHẦN|CÂU)\s*[A-Z0-9IVX]+/gi, " ")
            .replace(/(?:Đáp\s*án(?:\s*đúng)?|Đáp\s*số|Chọn)\s*(?:là|:)?\s*(?:[A-D]|[0-9.,\-]+|(?:Đúng|Sai)[\s–\-,;]*){1,4}\.?/gi, " ")
            .replace(/[\s\-–:;.,()]+/g, " ")
            .trim();
        return stripped.length >= 28;
    }

    function isSelfSolvedPrefix(raw) {
        return /^\s*\(\s*Tự\s*giải/i.test(String(raw || ""));
    }

    function isOriginalSolutionPrefix(raw) {
        return /^\s*\(\s*(?:Lời\s*giải\s*gốc|ĐA\s*gốc)/i.test(String(raw || ""));
    }

    // =========================================================================
    // CHUẨN HÓA BẢNG BIỂU & CÂU ĐÚNG/SAI (ĐỒNG BỘ statement & text)
    // =========================================================================
    function convertMarkdownTablesToHtml(text) {
        if (!text || !text.includes("|")) return text;
        const lines = String(text).split(/\r?\n/);
        const out = [];
        let i = 0;
        const parseRow = (ln) => {
            let t = ln.trim();
            if (t.startsWith("|")) t = t.slice(1);
            if (t.endsWith("|")) t = t.slice(0, -1);
            return t.split("|").map(c => c.trim());
        };
        const isSep = (ln) => {
            const t = ln.trim();
            return t.includes("|") && t.includes("-") && /^[\|\s:\-]+$/.test(t) && parseRow(t).every(c => /^:?-{2,}:?$/.test(c) || c === "");
        };
        while (i < lines.length) {
            if (i + 1 < lines.length && lines[i].includes("|") && isSep(lines[i + 1])) {
                const headers = parseRow(lines[i]);
                const body = [];
                let j = i + 2;
                while (j < lines.length && lines[j].includes("|") && !isSep(lines[j])) { body.push(parseRow(lines[j])); j++; }
                let html = `<div class="qb-table-scroll"><table class="qb-data-table"><tr>`;
                headers.forEach((h, cIdx) => { html += `<th${cIdx === 0 ? ' class="qb-row-label"' : ""}>${h}</th>`; });
                html += `</tr>`;
                body.forEach(r => {
                    html += `<tr>`;
                    for (let cIdx = 0; cIdx < headers.length; cIdx++) {
                        const v = r[cIdx] !== undefined ? r[cIdx] : "";
                        html += cIdx === 0 ? `<th class="qb-row-label">${v}</th>` : `<td>${v}</td>`;
                    }
                    html += `</tr>`;
                });
                html += `</table></div>`;
                out.push(html);
                i = j;
                continue;
            }
            out.push(lines[i]);
            i++;
        }
        return out.join("\n");
    }

    function extractStatementText(st) {
        if (!st) return "";
        if (typeof st === "string") return st.trim();
        return String(st.statement ?? st.text ?? st.content ?? st.desc ?? st.label ?? st.noiDung ?? "").trim();
    }

    function normalizeQuestionStatements(q) {
        if (!q || !Array.isArray(q.statements)) return;
        q.statements = q.statements.map((st, sIdx) => {
            const defaultId = ["a", "b", "c", "d"][sIdx] || String(sIdx + 1);
            if (!st || typeof st !== "object") {
                const s = String(st ?? "").trim();
                return { id: defaultId, statement: s, text: s, correct: false };
            }
            const txt = extractStatementText(st);
            return {
                ...st,
                id: st.id || defaultId,
                statement: txt,
                text: txt
            };
        });
    }

    function mergeStatementsPreserveText(existingStatements, incomingStatements) {
        const oldList = Array.isArray(existingStatements) ? existingStatements : [];
        const newList = Array.isArray(incomingStatements) ? incomingStatements : [];
        if (!newList.length) return oldList;
        if (!oldList.length) return newList;

        return oldList.map((oldSt, idx) => {
            const defaultId = ["a", "b", "c", "d"][idx] || String(idx + 1);
            const oldObj = (oldSt && typeof oldSt === "object")
                ? { ...oldSt }
                : { id: defaultId, statement: String(oldSt ?? "").trim(), text: String(oldSt ?? "").trim(), correct: false };
            const oldId = String(oldObj.id || defaultId).trim().toLowerCase();

            const updSt = newList.find((u, uIdx) => {
                if (u && typeof u === "object" && u.id && oldId) {
                    return String(u.id).trim().toLowerCase() === oldId;
                }
                return uIdx === idx;
            }) || newList[idx];

            if (updSt === undefined || updSt === null) return oldObj;
            if (typeof updSt === "boolean" || typeof updSt === "string") {
                const isT = updSt === true || /^(?:true|đúng|d|1)$/i.test(String(updSt).trim());
                const keepTxt = extractStatementText(oldObj);
                return { ...oldObj, id: oldObj.id || defaultId, statement: keepTxt, text: keepTxt, correct: isT };
            }

            const oldTxt = extractStatementText(oldObj);
            const newTxt = extractStatementText(updSt);
            const finalTxt = oldTxt || newTxt;

            let nextCorrect = oldObj.correct;
            if (updSt.correct !== undefined) nextCorrect = updSt.correct;
            else if (updSt.answer !== undefined) nextCorrect = updSt.answer;
            else if (updSt.dapan !== undefined) nextCorrect = updSt.dapan;

            return {
                ...oldObj,
                id: oldObj.id || updSt.id || defaultId,
                statement: finalTxt,
                text: finalTxt,
                correct: nextCorrect
            };
        });
    }

    function normalizeExamQuestionTables(q) {
        if (!q || typeof q !== "object") return false;
        normalizeQuestionStatements(q);
        if (typeof q.question === "string" && q.question.trim()) {
            const tokens = [];
            let s = q.question.replace(/<div[^>]*class=["'][^"']*qb-table-scroll[^"']*["'][^>]*>\s*<table[\s\S]*?<\/table>\s*<\/div>|<table[\s\S]*?<\/table>/gi, (m) => {
                let tbl = m;
                if (!/qb-data-table/i.test(tbl)) tbl = tbl.replace(/<table\b/i, '<table class="qb-data-table"');
                if (!/qb-table-scroll/i.test(tbl)) tbl = `<div class="qb-table-scroll">${tbl}</div>`;
                const tok = `__EX_TBL_${tokens.length}__`;
                tokens.push(tbl);
                return tok;
            });
            s = convertMarkdownTablesToHtml(s);
            q.question = s.replace(/__EX_TBL_(\d+)__/g, (_, i) => tokens[Number(i)] || "");
            const hasTable = /<table\b/i.test(q.question);
            q._hasAutoTable = hasTable;
            return hasTable;
        }
        return false;
    }

    // =========================================================================
    // PHÂN TÍCH ĐỊA CHỈ CÂU HỎI ĐỂ KHỚP CHUẨN VỚI AutoPdfSmartEngine & WORD XML
    // =========================================================================
    function stripEditorTags(text) {
        return String(text || "")
            .replace(/<[^>]+>/g, " ")
            .replace(/\[\s*CÂU NÀY[^\]]*\]/gi, " ")
            .replace(/\[\s*HÌNH[^\]]*\]/gi, " ")
            .replace(/\[\s*ẢNH_\d+[^\]]*\]/gi, " ")
            .replace(/\*\*([^*]+)\*\*/g, "$1")
            .replace(/\s+/g, " ")
            .trim();
    }

    function parseQuestionAddressInfo(q, imgKey) {
        const rawQ = String((q && q.question) || "");
        const lines = rawQ.split(/\r?\n/);
        const firstLine = lines[0] || "";
        const hasCommentHeader = /^\s*\/\//.test(firstLine);
        const commentText = hasCommentHeader ? firstLine.replace(/^\s*\/\/\s*/, "").trim() : "";

        const noM = commentText.match(/\b(No\s*\d+)\b/i) || String(imgKey || "").match(/^no(\d+)_/i);
        let noLabel = noM ? (noM[1].toLowerCase().startsWith("no") ? noM[1].replace(/\s+/g, "") : `No${noM[1]}`) : "";
        if (!noLabel && q && q._sourceNo) noLabel = `No${q._sourceNo}`;

        const deM = commentText.match(/\b(Đề\s*\d+)\b/i);
        const deLabel = deM ? deM[1].replace(/\s+/g, " ") : "";

        const phanM = commentText.match(/\b(PHẦN\s*[IVX0-9]+)\b/i) || String(imgKey || "").match(/_p(\d+)_/i);
        let phanLabel = "";
        if (phanM) {
            phanLabel = (/^p/i.test(phanM[0]) && !/phần/i.test(phanM[0])) ? `Phần ${phanM[1]}` : phanM[1].replace(/PHẦN/i, "Phần").replace(/\s+/g, " ");
        } else if (q && q.part) {
            phanLabel = `Phần ${q.part}`;
        }

        const trangM = commentText.match(/\bTRANG\s*(\d+)\b/i) || rawQ.match(/\bTrang\s*(\d+)\b/i);
        const trangNum = trangM ? parseInt(trangM[1], 10) : null;
        const cauM = commentText.match(/\bCÂU\s*(\d+)\b/i) || String(imgKey || "").match(/_c(\d+)/i) || rawQ.match(/\bCâu\s*(\d+)\b/i);
        const cauNum = cauM ? parseInt(cauM[1], 10) : null;

        const parts = [];
        if (noLabel && deLabel) parts.push(`${noLabel} - ${deLabel}`);
        else if (noLabel) parts.push(noLabel);
        else if (deLabel) parts.push(deLabel);
        if (phanLabel) parts.push(phanLabel);
        if (trangNum !== null) parts.push(`Trang ${trangNum}`);
        if (cauNum !== null) parts.push(`Câu ${cauNum}`);

        const bodyText = hasCommentHeader ? lines.slice(1).join("\n").trim() : rawQ.trim();
        return {
            addressText: parts.join(" • "),
            noLabel,
            trangNum,
            cauNum,
            bodyText: bodyText || rawQ.trim(),
            cleanMatchText: stripEditorTags(bodyText || rawQ),
            commentText
        };
    }

    function getQuestionPartNum(q) {
        if (!q) return 1;
        if (q.part === 4 || q.isPart4 === true || q.type === "essay" || q.type === "part4") return 4;
        if (q.part === 2 || q.type === "true_false" || Array.isArray(q.statements)) return 2;
        if (q.part === 3 || q.type === "short_answer") return 3;
        return parseInt(q.part, 10) || 1;
    }

    // =========================================================================
    // BỘ QUÉT PDF CỤC BỘ (0ms, ZERO TOKEN): LẬP DANH MỤC CÂU & ĐỐI CHIẾU THIẾU CÂU
    // =========================================================================
    function buildPdfTextLinesSimple(textItems) {
        if (!Array.isArray(textItems) || !textItems.length) return [];
        const items = textItems
            .filter(it => it && String(it.str || "").trim() !== "" && Array.isArray(it.transform) && it.transform.length >= 6)
            .map(it => ({
                str: String(it.str),
                x: Number(it.transform[4]) || 0,
                y: Number(it.transform[5]) || 0
            }));
        items.sort((a, b) => {
            if (Math.abs(b.y - a.y) > 4.5) return b.y - a.y;
            return a.x - b.x;
        });

        const lines = [];
        let curY = null;
        let curArr = [];
        items.forEach(it => {
            if (curY === null || Math.abs(it.y - curY) <= 4.5) {
                if (curY === null) curY = it.y;
                curArr.push(it);
            } else {
                curArr.sort((a, b) => a.x - b.x);
                const txt = curArr.map(t => t.str).join(" ").replace(/\s+/g, " ").trim();
                if (txt) lines.push(txt);
                curY = it.y;
                curArr = [it];
            }
        });
        if (curArr.length) {
            curArr.sort((a, b) => a.x - b.x);
            const txt = curArr.map(t => t.str).join(" ").replace(/\s+/g, " ").trim();
            if (txt) lines.push(txt);
        }
        return lines;
    }

    function scanPdfQuestionInventory(pdfDoc, options = {}) {
        const convertEssayToPart3 = options.convertEssayToPart3 !== false;
        if (!pdfDoc || !Array.isArray(pdfDoc.pages) || !pdfDoc.pages.length) {
            return { primaryItems: [], solutionRepeatPages: new Set(), pageMeta: {} };
        }

        const rawBlocks = [];
        let sectionTypeHint = "essay"; // 'essay' | 'mc' | 'tf' | 'short'
        let activeBlock = null;
        const pageMeta = {};

        for (let pIdx = 0; pIdx < pdfDoc.pages.length; pIdx++) {
            const rec = pdfDoc.pages[pIdx];
            if (!rec) continue;
            const pNum = rec.pageNum;
            const lines = (Array.isArray(rec.lines) && rec.lines.length)
                ? rec.lines.map(l => String(l.text || "").trim()).filter(Boolean)
                : buildPdfTextLinesSimple(rec.textItems);

            const pageTxt = lines.join("\n");
            const hasSolHeading = /(?:^|\n)\s*(?:@?\s*Lời\s*giải|Hướng\s*dẫn\s*giải)\b/i.test(pageTxt) || Boolean(rec.isSolutionPage);

            pageMeta[pNum] = {
                pageNum: pNum,
                hasSolHeading,
                cauStarts: [],
                blockRefs: []
            };

            for (let lIdx = 0; lIdx < lines.length; lIdx++) {
                const ln = lines[lIdx];
                if (/(?:TRẮC NGHIỆM|PHẦN\s*I\b)/i.test(ln) && !/ĐÚNG\s*\/\s*SAI|ĐÚNG\s+SAI|MỆNH ĐỀ/i.test(ln)) {
                    sectionTypeHint = "mc";
                } else if (/(?:ĐÚNG\s*\/\s*SAI|MỆNH ĐỀ.*ĐÚNG|PHẦN\s*II\b|TRẮC NGHIỆM ĐÚNG SAI)/i.test(ln)) {
                    sectionTypeHint = "tf";
                } else if (/(?:PHẦN\s*III\b|TRẢ LỜI NGẮN)/i.test(ln)) {
                    sectionTypeHint = "short";
                } else if (/(?:DẠNG\s*\d+|TỰ LUẬN|PHẦN\s*IV\b)/i.test(ln)) {
                    sectionTypeHint = "essay";
                }

                const qM = ln.match(/^\s*(?:Câu|Bài)\s*(\d+)\s*[:.)]/i);
                if (qM) {
                    const cauNum = parseInt(qM[1], 10);
                    if (isFinite(cauNum) && cauNum > 0 && cauNum < 1000) {
                        activeBlock = {
                            pageNum: pNum,
                            cauNum,
                            sectionHint: sectionTypeHint,
                            hasAbcdOpts: false,
                            tfLetters: new Set(),
                            hasSol: false,
                            lines: [ln]
                        };
                        rawBlocks.push(activeBlock);
                        pageMeta[pNum].cauStarts.push(cauNum);
                        pageMeta[pNum].blockRefs.push(activeBlock);
                    }
                    continue;
                }

                if (activeBlock) {
                    activeBlock.lines.push(ln);
                    if (/^\s*Lời\s*giải\s*:?\s*$/i.test(ln) || /\bLời\s*giải\b/i.test(ln)) {
                        activeBlock.hasSol = true;
                    }
                }
            }
        }

        // Phân loại part cho từng block
        rawBlocks.forEach(b => {
            const joined = b.lines.join("\n");
            const hasA = /(?:^|\s)A\./.test(joined);
            const hasB = /(?:^|\s)B\./.test(joined);
            const hasC = /(?:^|\s)C\./.test(joined);
            const hasD = /(?:^|\s)D\./.test(joined);
            const hasTfA = /(?:^|\s)a\)/.test(joined);
            const hasTfB = /(?:^|\s)b\)/.test(joined);
            const hasTfC = /(?:^|\s)c\)/.test(joined);
            const hasTfD = /(?:^|\s)d\)/.test(joined);
            const hasTfBox = /a\)\s*(?:Đúng|Sai)[\s\S]{0,60}b\)\s*(?:Đúng|Sai)/i.test(joined);

            if ((hasTfA && hasTfB && hasTfC && hasTfD) || hasTfBox || b.sectionHint === "tf") {
                b.part = 2;
            } else if ((hasA && hasB && (hasC || hasD)) || b.sectionHint === "mc") {
                b.part = 1;
            } else if (b.sectionHint === "short") {
                b.part = 3;
            } else {
                b.part = convertEssayToPart3 ? 3 : 4;
            }
        });

        // Phân biệt Primary Question vs Solution-Repeat (bản giải lặp lại của cùng phần)
        const seenWithoutSol = new Set();
        const primaryKeySet = new Set();
        const primaryItems = [];
        const solutionRepeatPages = new Set();

        rawBlocks.forEach(b => {
            const key = `p${b.part}|c${b.cauNum}`;
            if (!b.hasSol) {
                seenWithoutSol.add(key);
            }
        });

        rawBlocks.forEach(b => {
            const key = `p${b.part}|c${b.cauNum}`;
            // Nếu block có "Lời giải" VÀ cùng (part, cauNum) đã xuất hiện ở dạng đề trắng không lời giải trước đó -> đây là trang giải lặp lại
            if (b.hasSol && seenWithoutSol.has(key) && primaryKeySet.has(key)) {
                b.isSolutionRepeat = true;
                solutionRepeatPages.add(b.pageNum);
                return;
            }
            if (!primaryKeySet.has(key)) {
                primaryKeySet.add(key);
                b.isSolutionRepeat = false;
                primaryItems.push({
                    part: b.part,
                    cauNum: b.cauNum,
                    pageNum: b.pageNum,
                    hasSol: b.hasSol
                });
            }
        });

        return { primaryItems, solutionRepeatPages, pageMeta, rawBlocks };
    }

    function detectMissingQuestionsInState(state, options = {}) {
        const convertEssayToPart3 = options.convertEssayToPart3 !== false;
        const pdfDocs = Array.isArray(state && state.pdfDocs) ? state.pdfDocs : [];
        const examObj = state && state.examObj;
        if (!pdfDocs.length || !examObj || !Array.isArray(examObj.questions)) {
            return { totalExpected: 0, foundCount: 0, missingItems: [], missingRanges: [], isComplete: true };
        }

        const extractedByDoc = new Map();
        const extractedGlobalKeys = new Set();

        examObj.questions.forEach(q => {
            const addr = parseQuestionAddressInfo(q, q.imageKey);
            let p = getQuestionPartNum(q);
            if (convertEssayToPart3 && p === 4) p = 3;
            const cau = addr.cauNum !== null ? addr.cauNum : (q._cauNum !== undefined ? Number(q._cauNum) : null);
            if (cau === null || !isFinite(cau)) return;

            const noM = String(addr.noLabel || "").match(/(\d+)/);
            const docIdx = noM ? (parseInt(noM[1], 10) - 1) : 0;
            const k = `p${p}|c${cau}`;
            extractedGlobalKeys.add(k);
            if (!extractedByDoc.has(docIdx)) extractedByDoc.set(docIdx, new Set());
            extractedByDoc.get(docIdx).add(k);
        });

        let totalExpected = 0;
        let foundCount = 0;
        const missingItems = [];

        pdfDocs.forEach((doc, dIdx) => {
            const inv = scanPdfQuestionInventory(doc, { convertEssayToPart3 });
            const docSet = extractedByDoc.get(dIdx) || (pdfDocs.length === 1 ? extractedGlobalKeys : new Set());

            inv.primaryItems.forEach(it => {
                totalExpected++;
                const k = `p${it.part}|c${it.cauNum}`;
                if (docSet.has(k) || (pdfDocs.length === 1 && extractedGlobalKeys.has(k))) {
                    foundCount++;
                } else {
                    missingItems.push({
                        pdfId: doc.pdfId,
                        pdfIndex: dIdx,
                        sourceNo: dIdx + 1,
                        fileName: doc.fileName,
                        part: it.part,
                        cauNum: it.cauNum,
                        pageNum: it.pageNum
                    });
                }
            });
        });

        // Gom các trang thiếu liền kề thành từng khoảng gọn (mỗi lô tối đa 2 trang)
        const pagesByDoc = new Map();
        missingItems.forEach(m => {
            if (!pagesByDoc.has(m.pdfIndex)) pagesByDoc.set(m.pdfIndex, { doc: pdfDocs[m.pdfIndex], pages: new Set(), items: [] });
            const bucket = pagesByDoc.get(m.pdfIndex);
            bucket.pages.add(m.pageNum);
            bucket.items.push(m);
        });

        const missingRanges = [];
        pagesByDoc.forEach((bucket, dIdx) => {
            const sortedPages = Array.from(bucket.pages).sort((a, b) => a - b);
            let i = 0;
            while (i < sortedPages.length) {
                const startP = sortedPages[i];
                let endP = startP;
                // Gom tối đa 2 trang liên tiếp (hoặc cách nhau 1 trang) để AI xử lý cực chắc
                while (i + 1 < sortedPages.length && sortedPages[i + 1] - startP <= 1) {
                    i++;
                    endP = sortedPages[i];
                }
                const causHere = bucket.items.filter(x => x.pageNum >= startP && x.pageNum <= endP).map(x => x.cauNum);
                missingRanges.push({
                    pdfId: bucket.doc.pdfId,
                    pdfIndex: dIdx,
                    sourceNo: dIdx + 1,
                    fileName: bucket.doc.fileName,
                    numPages: bucket.doc.numPages,
                    coreStart: startP,
                    coreEnd: endP,
                    caus: causHere
                });
                i++;
            }
        });

        return {
            totalExpected,
            foundCount,
            missingItems,
            missingRanges,
            isComplete: totalExpected > 0 ? missingItems.length === 0 : true
        };
    }

    // =========================================================================
    // GHÉP NHIỀU LÔ JSON SONG SONG & BẢO TOÀN LỜI GIẢI CHI TIẾT KHI CẬP NHẬT ĐÁP ÁN
    // =========================================================================
    function stripExamCodeTagsForFingerprint(text) {
        return String(text || "")
            .replace(/\(\s*(?:MĐ|Mã(?:\s*đề)?|Đề)?\s*\d{2,4}(?:\s*[-–]\s*\d{4})?(?:\s*[-–]\s*Lần\s*\d+)?(?:\s*[-–]\s*Đợt\s*\d+)?\s*\)/gi, " ")
            .replace(/^\s*(?:Câu|Bài)\s*\d+\s*[:.)]\s*/i, " ")
            .trim();
    }

    function buildQuestionFingerprint(q) {
        const addr = parseQuestionAddressInfo(q, q.imageKey);
        const p = getQuestionPartNum(q);
        const cleanedBody = stripExamCodeTagsForFingerprint(stripEditorTags(addr.bodyText || ""));
        const normBody = cleanedBody.toLowerCase().replace(/[^a-z0-9\u00c0-\u1ef9]/g, "").slice(0, 95);
        const srcKey = (addr.noLabel && addr.cauNum !== null)
            ? `${addr.noLabel.toLowerCase()}|p${p}|c${addr.cauNum}|${normBody.slice(0, 32)}`
            : "";
        return { srcKey, bodyKey: `p${p}|${normBody}`, partCauKey: (addr.cauNum !== null) ? `${(addr.noLabel || "no1").toLowerCase()}|p${p}|c${addr.cauNum}` : "" };
    }

    function mergeDuplicateQuestionData(existingQ, incomingQ) {
        if (!existingQ || !incomingQ) return false;
        let changed = false;

        // 1. Nâng cấp lời giải (ưu tiên lời giải gốc / lời giải chi tiết hơn tự giải hoặc rỗng)
        const oldExp = String(existingQ.explanation || "").trim();
        const newExp = String(incomingQ.explanation || "").trim();
        if (newExp) {
            const oldDet = isDetailedExplanationText(oldExp);
            const newDet = isDetailedExplanationText(newExp);
            const oldSelf = isSelfSolvedPrefix(oldExp);
            const newOrig = isOriginalSolutionPrefix(newExp) || !isSelfSolvedPrefix(newExp);
            if ((!oldExp) || (!oldDet && newDet) || (oldSelf && newDet && newOrig)) {
                existingQ.explanation = newExp;
                changed = true;
            }
        }

        // 2. Bổ sung đáp án chuẩn từ bản giải (ưu tiên giữ nguyên văn câu từ bản đề)
        const p = getQuestionPartNum(existingQ);
        if (p === 1 && incomingQ.correct !== undefined && (existingQ.correct === undefined || existingQ.correct === null || isOriginalSolutionPrefix(newExp))) {
            existingQ.correct = incomingQ.correct;
            changed = true;
        } else if (p === 2 && Array.isArray(incomingQ.statements) && incomingQ.statements.length > 0) {
            const shouldUpgradeTf = !Array.isArray(existingQ.statements) || existingQ.statements.length === 0
                || isOriginalSolutionPrefix(newExp) || (isDetailedExplanationText(newExp) && !isDetailedExplanationText(oldExp));
            if (shouldUpgradeTf) {
                existingQ.statements = mergeStatementsPreserveText(existingQ.statements, incomingQ.statements);
                normalizeQuestionStatements(existingQ);
                changed = true;
            }
        } else if ((p === 3 || p === 4) && incomingQ.correctAnswer !== undefined && String(incomingQ.correctAnswer).trim() !== "") {
            if (!existingQ.correctAnswer || String(existingQ.correctAnswer).trim() === "" || isOriginalSolutionPrefix(newExp)) {
                existingQ.correctAnswer = incomingQ.correctAnswer;
                changed = true;
            }
        }

        // 3. Nếu existingQ được lấy từ trang Lời giải trước, mà incomingQ đến từ trang Đề gốc (có needsImage / imageKey đẹp hơn), cập nhật metadata ảnh
        if (!existingQ.needsImage && incomingQ.needsImage) {
            existingQ.needsImage = true;
            if (incomingQ.imageKey && !existingQ.imageKey) existingQ.imageKey = incomingQ.imageKey;
            changed = true;
        }

        return changed;
    }

    function applyAnswerUpdatesToMaster(master, updates) {
        if (!master || !Array.isArray(master.questions) || !Array.isArray(updates) || updates.length === 0) return 0;
        let updated = 0;

        updates.forEach(upd => {
            if (!upd || typeof upd !== "object") return;

            const targetId = upd.id !== undefined ? parseInt(upd.id, 10) : null;
            const targetCau = upd.cau !== undefined ? parseInt(upd.cau, 10) : null;
            const targetPart = upd.part !== undefined ? parseInt(upd.part, 10) : null;
            const targetNo = upd.no ? String(upd.no).toLowerCase().replace(/\s+/g, "") : "";

            const candidates = master.questions.filter(q => {
                const addr = parseQuestionAddressInfo(q, q.imageKey);
                const p = getQuestionPartNum(q);
                if (targetPart !== null && p !== targetPart) return false;
                if (targetNo && addr.noLabel && addr.noLabel.toLowerCase() !== targetNo) return false;
                return true;
            });

            let matchQ = null;
            if (targetCau !== null) {
                matchQ = candidates.find(q => parseQuestionAddressInfo(q, q.imageKey).cauNum === targetCau) || null;
            }
            if (!matchQ && targetId !== null) {
                matchQ = candidates.find(q => parseInt(q.id, 10) === targetId) || null;
            }
            if (!matchQ && targetCau !== null && targetPart === null) {
                matchQ = candidates.find(q => parseInt(q.id, 10) === targetCau) || null;
            }

            if (matchQ) {
                if (upd.correct !== undefined) matchQ.correct = upd.correct;
                if (Array.isArray(upd.statements)) {
                    matchQ.statements = mergeStatementsPreserveText(matchQ.statements, upd.statements);
                    normalizeQuestionStatements(matchQ);
                }
                if (upd.correctAnswer !== undefined) matchQ.correctAnswer = upd.correctAnswer;

                const newExp = String(upd.explanation || "").trim();
                const oldExp = String(matchQ.explanation || "").trim();
                if (newExp) {
                    const newIsDetailed = isDetailedExplanationText(newExp);
                    const oldIsDetailed = isDetailedExplanationText(oldExp);
                    const oldIsSelf = isSelfSolvedPrefix(oldExp);
                    if (newIsDetailed && (!oldIsDetailed || oldIsSelf || isOriginalSolutionPrefix(newExp))) {
                        matchQ.explanation = newExp;
                    } else if (!oldExp && !oldIsDetailed) {
                        matchQ.explanation = newExp;
                    }
                }
                updated++;
            }
        });
        return updated;
    }

    function mergeBatchResultIntoMaster(master, chunkObj, extraAnswerUpdates = [], batchMeta = null) {
        if (!master || !chunkObj) return { addedCount: 0, updatedAnswers: 0 };
        if (!master.images) master.images = {};
        if (!Array.isArray(master.questions)) master.questions = [];

        if (!master.maDe || master.maDe === "101") {
            if (chunkObj.maDe) master.maDe = chunkObj.maDe;
        }
        if (!master.title || master.title === "ĐỀ THI TỔNG HỢP") {
            if (chunkObj.title) master.title = chunkObj.title;
        }

        const existingSrcMap = new Map();
        const existingBodyMap = new Map();
        master.questions.forEach(eq => {
            const fp = buildQuestionFingerprint(eq);
            if (fp.srcKey) existingSrcMap.set(fp.srcKey, eq);
            if (fp.bodyKey.length >= 10) existingBodyMap.set(fp.bodyKey, eq);
        });

        let addedCount = 0;
        let mergedDupCount = 0;
        const incomingQuestions = Array.isArray(chunkObj.questions) ? chunkObj.questions : [];
        const chunkImages = chunkObj.images && typeof chunkObj.images === "object" ? chunkObj.images : {};

        incomingQuestions.forEach((q, qIdx) => {
            if (!q || typeof q !== "object") return;
            const copy = JSON.parse(JSON.stringify(q));
            if (batchMeta) {
                if (batchMeta.batchIndex !== undefined) copy._batchOrder = batchMeta.batchIndex;
                copy._inBatchOrder = qIdx;
                if (batchMeta.sourceNo !== undefined) copy._sourceNo = batchMeta.sourceNo;
                if (batchMeta.fileId) copy._sourceFileId = batchMeta.fileId;
            }
            if (batchMeta && batchMeta.convertEssayToPart3 && getQuestionPartNum(copy) === 4) {
                copy.part = 3;
                copy.type = "short_answer";
            }
            normalizeExamQuestionTables(copy);

            const fp = buildQuestionFingerprint(copy);
            const dupTarget = (fp.srcKey && existingSrcMap.get(fp.srcKey))
                || (fp.bodyKey.length >= 10 && existingBodyMap.get(fp.bodyKey))
                || null;

            if (dupTarget) {
                if (mergeDuplicateQuestionData(dupTarget, copy)) {
                    mergedDupCount++;
                }
                return;
            }

            if (copy.imageKey) {
                let key = String(copy.imageKey).trim();
                const origKey = key;
                const keyUsedByAnother = master.questions.some(mq => mq.imageKey === key);
                if (keyUsedByAnother) {
                    let n = 2;
                    while (master.questions.some(mq => mq.imageKey === `${origKey}_${n}`) || Object.prototype.hasOwnProperty.call(master.images, `${origKey}_${n}`)) {
                        n++;
                    }
                    key = `${origKey}_${n}`;
                    copy.imageKey = key;
                }
                if (chunkImages[origKey] && !master.images[key]) {
                    master.images[key] = chunkImages[origKey];
                } else if (!master.images[key]) {
                    master.images[key] = `https://i.ibb.co/placeholder/${key}.png`;
                }
            }

            copy.id = master.questions.length + 1;
            master.questions.push(copy);
            if (fp.srcKey) existingSrcMap.set(fp.srcKey, copy);
            if (fp.bodyKey.length >= 10) existingBodyMap.set(fp.bodyKey, copy);
            addedCount++;
        });

        for (const k of Object.keys(chunkImages)) {
            if (!master.images[k] && chunkImages[k]) {
                master.images[k] = chunkImages[k];
            }
        }

        const combinedUpdates = [
            ...(Array.isArray(chunkObj.answerUpdates) ? chunkObj.answerUpdates : []),
            ...(Array.isArray(extraAnswerUpdates) ? extraAnswerUpdates : [])
        ];
        const updatedAnswers = applyAnswerUpdatesToMaster(master, combinedUpdates) + mergedDupCount;

        return { addedCount, updatedAnswers };
    }

    function sortAndRenumberMergedQuestions(examObj, options = {}) {
        if (!examObj || !Array.isArray(examObj.questions)) return examObj;
        const convertEssayToPart3 = options.convertEssayToPart3 !== false;

        const indexed = examObj.questions.map((q, origIdx) => {
            let p = getQuestionPartNum(q);
            if (convertEssayToPart3 && p === 4) {
                p = 3;
                q.part = 3;
                q.type = "short_answer";
            }
            const addr = parseQuestionAddressInfo(q, q.imageKey);
            return {
                q,
                origIdx,
                part: p,
                sourceNo: (q._sourceNo !== undefined) ? Number(q._sourceNo) : 1,
                cauNum: addr.cauNum !== null ? addr.cauNum : Number.MAX_SAFE_INTEGER,
                batchOrder: (q._batchOrder !== undefined) ? Number(q._batchOrder) : origIdx,
                inBatchOrder: (q._inBatchOrder !== undefined) ? Number(q._inBatchOrder) : origIdx
            };
        });

        indexed.sort((a, b) => {
            if (a.part !== b.part) return a.part - b.part;
            if (a.sourceNo !== b.sourceNo) return a.sourceNo - b.sourceNo;
            if (a.cauNum !== b.cauNum) return a.cauNum - b.cauNum;
            if (a.batchOrder !== b.batchOrder) return a.batchOrder - b.batchOrder;
            if (a.inBatchOrder !== b.inBatchOrder) return a.inBatchOrder - b.inBatchOrder;
            return a.origIdx - b.origIdx;
        });

        examObj.questions = indexed.map((item, idx) => {
            item.q.id = idx + 1;
            return item.q;
        });
        return examObj;
    }

    // =========================================================================
    // CO VỪA BỀ NGANG CỘT PHẢI & LAZY RENDER CHO FILE PDF DÀI (100+ TRANG)
    // =========================================================================
    function getViewerAvailablePdfWidth(viewerEl) {
        if (!viewerEl) return 720;
        const avail = (viewerEl.clientWidth || 760) - 48;
        return Math.max(240, avail);
    }

    function applyPdfDisplaySizeToPage(wrap, canvas, docViewerEl, rightZoom, fitWidth) {
        if (!wrap) return;
        const rawW = parseFloat(wrap.dataset.rawW) || (canvas ? canvas.width : 0);
        const rawH = parseFloat(wrap.dataset.rawH) || (canvas ? canvas.height : 0);
        if (!rawW || !rawH) return;

        const availW = getViewerAvailablePdfWidth(docViewerEl);
        const factor = Math.max(0.4, Math.min(2.5, Number(rightZoom) || 1));
        const targetW = Math.max(220, Math.round(fitWidth ? availW : availW * factor));
        const targetH = Math.max(100, Math.round(targetW * (rawH / rawW)));
        wrap.style.width = targetW + "px";
        wrap.style.height = targetH + "px";
        if (canvas) {
            canvas.style.width = "100%";
            canvas.style.height = "100%";
        }
    }

    function applyAllPdfPagesDisplayScale(state, docViewerEl) {
        if (!state || !Array.isArray(state.pdfDocs) || !state.pdfDocs.length) return;
        const viewer = docViewerEl || document.getElementById("doc-viewer");
        const rightZoom = state.rightZoom || 1;
        const fitWidth = state.rightFitWidth !== false;
        state.pdfDocs.forEach((doc) => {
            if (!doc || !Array.isArray(doc.pages)) return;
            doc.pages.forEach((pg) => {
                if (pg && pg.wrap) {
                    applyPdfDisplaySizeToPage(pg.wrap, pg.canvas, viewer, rightZoom, fitWidth);
                }
            });
        });
    }

    async function ensurePdfPageRendered(pageRec) {
        if (!pageRec || !pageRec._pdfPage || !pageRec.canvas || !pageRec.viewport) return;
        if (pageRec._rendered && pageRec.canvas.width > 1 && pageRec.canvas.height > 1) return;
        if (pageRec._renderPromise) return pageRec._renderPromise;

        pageRec._renderPromise = (async () => {
            try {
                const canvas = pageRec.canvas;
                const vp = pageRec.viewport;
                if (canvas.width !== vp.width || canvas.height !== vp.height) {
                    canvas.width = vp.width;
                    canvas.height = vp.height;
                }
                await pageRec._pdfPage.render({
                    canvasContext: canvas.getContext("2d", { willReadFrequently: true }),
                    viewport: vp
                }).promise;
                pageRec._rendered = true;
                if (pageRec.wrap) {
                    const hint = pageRec.wrap.querySelector(".page-lazy-hint");
                    if (hint) hint.remove();
                }
            } catch (err) {
                console.warn(`Lỗi render PDF trang ${pageRec.pageNum}:`, err);
            } finally {
                pageRec._renderPromise = null;
            }
        })();
        return pageRec._renderPromise;
    }

    async function preparePdfPagesForAutoCrop(state) {
        if (!state || !Array.isArray(state.pdfDocs) || !state.pdfDocs.length) return;
        const examObj = state.examObj;
        const questions = (examObj && Array.isArray(examObj.questions)) ? examObj.questions : [];
        const smart = global.AutoPdfSmartEngine;

        for (let dIdx = 0; dIdx < state.pdfDocs.length; dIdx++) {
            const doc = state.pdfDocs[dIdx];
            if (!doc || !Array.isArray(doc.pages) || !doc.pages.length) continue;

            const pagesToRender = new Set();
            if (doc.numPages <= 18) {
                doc.pages.forEach(pg => pagesToRender.add(pg.pageNum));
            } else {
                [1, 2, 3].forEach(p => { if (p <= doc.numPages) pagesToRender.add(p); });
                doc.pages.forEach(pg => {
                    if (Array.isArray(pg.visualBoxes) && pg.visualBoxes.length > 0) {
                        pagesToRender.add(pg.pageNum);
                    }
                });

                questions.forEach((q, qIdx) => {
                    const slotKey = getQuestionSlotKey(q, qIdx);
                    const addr = parseQuestionAddressInfo(q, slotKey);
                    const needsImg = (smart && smart.detectQuestionNeedsImage)
                        ? smart.detectQuestionNeedsImage(q, addr)
                        : Boolean(q.needsImage || (q.imageKey && !q._wasAutoGeneratedKey));
                    if (!needsImg) return;

                    if (addr.trangNum) {
                        const matched = doc.pages.find(pg => pg.printedPage === addr.trangNum) || doc.pages.find(pg => pg.pageNum === addr.trangNum);
                        if (matched) {
                            pagesToRender.add(matched.pageNum);
                            if (matched.pageNum > 1) pagesToRender.add(matched.pageNum - 1);
                            if (matched.pageNum < doc.numPages) pagesToRender.add(matched.pageNum + 1);
                        }
                    }

                    if (doc.anchors && Array.isArray(doc.anchors) && addr.cauNum !== null) {
                        doc.anchors.forEach(a => {
                            if (a && a.qNum === addr.cauNum && a.pageNum) {
                                pagesToRender.add(a.pageNum);
                                if (a.pageNum < doc.numPages) pagesToRender.add(a.pageNum + 1);
                            }
                        });
                    }
                });
            }

            const sortedNums = Array.from(pagesToRender).sort((a, b) => a - b);
            for (let i = 0; i < sortedNums.length; i++) {
                const pg = doc.pages.find(x => x.pageNum === sortedNums[i]);
                if (pg && !pg._rendered) {
                    await ensurePdfPageRendered(pg);
                }
            }
        }
    }

    // =========================================================================
    // RENDER & QUẢN LÝ FILE GỐC (PDF / WORD) BÊN CỘT PHẢI
    // =========================================================================
    async function renderPdfFilesToViewer(files, state, callbacks) {
        const { viewerEl, onAttachManualCrop, onStatus } = callbacks;
        const pdfFiles = Array.from(files || []).filter(f => f && /\.pdf$/i.test(f.name));
        if (!pdfFiles.length) return;

        for (let fIdx = 0; fIdx < pdfFiles.length; fIdx++) {
            const file = pdfFiles[fIdx];
            if (state.pdfDocs.some(d => d.fileName === file.name && d.fileSize === file.size)) continue;

            const pdfId = `pdf_${state.nextPdfUid++}`;
            const pdfIndex = state.pdfDocs.length;
            if (onStatus) onStatus(`⏳ Đang nạp PDF #${pdfIndex + 1} (${file.name})...`);

            const buf = await file.arrayBuffer();
            const pdfDocRef = await pdfjsLib.getDocument({ data: buf }).promise;

            const cardEl = document.createElement("div");
            cardEl.className = "pdf-doc-card";
            cardEl.id = `pdf-doc-card-${pdfId}`;
            cardEl.innerHTML = `
                <div class="pdf-doc-card-header">
                    <div class="pdf-doc-card-title">
                        <span class="pdf-doc-badge">PDF #${pdfIndex + 1}</span>
                        <span class="pdf-doc-name" title="${escAttr(file.name)}">${escHtml(file.name)}</span>
                        <span class="pdf-doc-attr-pill">📄 ${pdfDocRef.numPages} trang</span>
                        <span class="pdf-doc-attr-pill pdf-doc-cuts-pill">✂️ Đã cắt: 0 ảnh</span>
                    </div>
                    <div class="pdf-doc-card-actions">
                        <button type="button" class="pdf-nav-btn btn-pdf-collapse" onclick="togglePdfDocCollapse('${escJsArg(pdfId)}')">🔼 Thu gọn</button>
                    </div>
                </div>
                <div class="pdf-doc-pages-wrap" id="pdf-pages-wrap-${pdfId}"></div>`;
            viewerEl.appendChild(cardEl);

            const pagesWrap = document.getElementById(`pdf-pages-wrap-${pdfId}`);
            const pages = [];
            const docEntry = {
                pdfId, pdfIndex, fileName: file.name, fileSize: file.size,
                numPages: pdfDocRef.numPages, collapsed: false,
                cardEl, pages, anchors: null, pdfDocRef, _observer: null
            };
            state.pdfDocs.push(docEntry);
            if (!state.currentVisiblePdfId) { state.currentVisiblePdfId = pdfId; state.currentVisiblePdfPage = 1; }

            const isShortPdf = pdfDocRef.numPages <= 15;
            let preRenderedCount = 0;

            for (let p = 1; p <= pdfDocRef.numPages; p++) {
                if (onStatus && (p === 1 || p % 5 === 0 || p === pdfDocRef.numPages)) {
                    onStatus(`⏳ Đang đọc cấu trúc PDF #${pdfIndex + 1}: Trang ${p}/${pdfDocRef.numPages}...`);
                }
                try {
                    const page = await pdfDocRef.getPage(p);
                    const viewport = page.getViewport({ scale: RENDER_SCALE });
                    const wrap = document.createElement("div");
                    wrap.className = "page-wrap";
                    wrap.id = `pdf-page-${pdfId}-${p}`;
                    wrap.dataset.pageNum = String(p);
                    wrap.dataset.rawW = String(viewport.width);
                    wrap.dataset.rawH = String(viewport.height);

                    const pTag = document.createElement("div");
                    pTag.className = "page-num-tag";
                    pTag.textContent = `Trang ${p}/${pdfDocRef.numPages} • PDF #${pdfIndex + 1}`;

                    const canvas = document.createElement("canvas");
                    canvas.width = 1;
                    canvas.height = 1;
                    applyPdfDisplaySizeToPage(wrap, canvas, viewerEl, state.rightZoom || 1, state.rightFitWidth !== false);

                    const box = document.createElement("div");
                    box.className = "crop-box";

                    wrap.appendChild(canvas);
                    wrap.appendChild(pTag);
                    wrap.appendChild(box);
                    pagesWrap.appendChild(wrap);

                    const textContent = await page.getTextContent().catch(() => ({ items: [] }));
                    const opList = await page.getOperatorList().catch(() => ({ fnArray: [], argsArray: [] }));
                    const visualBoxes = (global.AutoPdfSmartEngine && global.AutoPdfSmartEngine.extractVisualBoxesFromPage)
                        ? global.AutoPdfSmartEngine.extractVisualBoxesFromPage(opList, viewport, viewport.width, viewport.height)
                        : [];

                    const pageRec = {
                        pdfId, pdfIndex, pdfName: file.name, pageNum: p,
                        wrap, canvas, viewport, textItems: textContent.items || [],
                        visualBoxes, lines: null, segments: null, textRects: null, printedPage: null,
                        _pdfPage: page, _rendered: false, _renderPromise: null
                    };
                    pages.push(pageRec);
                    if (onAttachManualCrop) onAttachManualCrop(wrap, canvas, box, docEntry, p);

                    const shouldRenderNow = isShortPdf || p <= 3 || (visualBoxes.length > 0 && preRenderedCount < 28);
                    if (shouldRenderNow) {
                        await ensurePdfPageRendered(pageRec);
                        preRenderedCount++;
                    } else {
                        const hint = document.createElement("div");
                        hint.className = "page-lazy-hint";
                        hint.textContent = `📄 Trang ${p}/${pdfDocRef.numPages} — Tự hiển thị khi cuộn tới`;
                        wrap.appendChild(hint);
                    }
                } catch (pageErr) {
                    console.warn(`Lỗi đọc trang ${p} của ${file.name}:`, pageErr);
                }
                if (p % 6 === 0) await new Promise(r => setTimeout(r, 0));
            }

            if (typeof IntersectionObserver !== "undefined" && viewerEl) {
                const observer = new IntersectionObserver((entries) => {
                    entries.forEach((entry) => {
                        if (!entry.isIntersecting) return;
                        const pNum = parseInt(entry.target.dataset.pageNum, 10);
                        if (!pNum) return;
                        [pNum, pNum + 1, pNum - 1].forEach((pn) => {
                            const rec = docEntry.pages.find(x => x.pageNum === pn);
                            if (rec && !rec._rendered) ensurePdfPageRendered(rec);
                        });
                    });
                }, { root: viewerEl, rootMargin: "700px 0px" });
                docEntry.pages.forEach(pg => { if (pg && pg.wrap) observer.observe(pg.wrap); });
                docEntry._observer = observer;
            }

            if (global.AutoPdfSmartEngine && global.AutoPdfSmartEngine.analyzePdfDocument) {
                try {
                    global.AutoPdfSmartEngine.analyzePdfDocument(docEntry, RENDER_SCALE);
                } catch (anErr) {
                    console.warn("Lỗi analyzePdfDocument:", anErr);
                }
            }
            applyAllPdfPagesDisplayScale(state, viewerEl);
        }
    }

    // =========================================================================
    // CẮT/LẤY ẢNH TỰ ĐỘNG CHO CẢ PDF VÀ WORD (.DOCX)
    // =========================================================================
    function getQuestionSlotKey(q, idx) {
        if (q && q.imageKey && String(q.imageKey).trim()) return String(q.imageKey).trim();
        if (q && q._autoSlotKey) return q._autoSlotKey;
        const k = `slot_q_${idx + 1}_${(q && q.id !== undefined) ? String(q.id).replace(/[^a-zA-Z0-9_]/g, "") : idx + 1}`;
        if (q) q._autoSlotKey = k;
        return k;
    }

    function ensureQuestionRealImageKey(examObj, q, idx, state) {
        if (q && q.imageKey && String(q.imageKey).trim()) return String(q.imageKey).trim();
        let candidate = `img_q_auto_${idx + 1}`, n = 1;
        while (examObj && examObj.images && Object.prototype.hasOwnProperty.call(examObj.images, candidate)) {
            candidate = `img_q_auto_${idx + 1}_${n++}`;
        }
        const oldKey = getQuestionSlotKey(q, idx);
        if (q) { q.imageKey = candidate; q._wasAutoGeneratedKey = true; }
        if (oldKey !== candidate && state) {
            if (state.croppedBase64Map[oldKey]) { state.croppedBase64Map[candidate] = state.croppedBase64Map[oldKey]; delete state.croppedBase64Map[oldKey]; }
            if (state.matchedPageMap[oldKey]) { state.matchedPageMap[candidate] = state.matchedPageMap[oldKey]; delete state.matchedPageMap[oldKey]; }
            if (state.autoStatusNoteMap[oldKey]) { state.autoStatusNoteMap[candidate] = state.autoStatusNoteMap[oldKey]; delete state.autoStatusNoteMap[oldKey]; }
            if (state.dismissedWarnKeys.has(oldKey)) { state.dismissedWarnKeys.delete(oldKey); state.dismissedWarnKeys.add(candidate); }
            if (state.dismissedMismatchKeys && state.dismissedMismatchKeys.has(oldKey)) { state.dismissedMismatchKeys.delete(oldKey); state.dismissedMismatchKeys.add(candidate); }
            if (state.activeKey === oldKey) state.activeKey = candidate;
        }
        return candidate;
    }

    function cropAndSaveSlot(state, slotKey, sourceCanvas, x, y, w, h, meta = {}, isManual = false) {
        const cw = Math.max(1, Math.round(w)), ch = Math.max(1, Math.round(h));
        const c = document.createElement("canvas");
        c.width = cw; c.height = ch;
        c.getContext("2d").drawImage(sourceCanvas, x, y, w, h, 0, 0, cw, ch);
        const dataUrl = c.toDataURL("image/png");
        state.croppedBase64Map[slotKey] = {
            base64: dataUrl.split(",")[1], dataUrl,
            pdfId: meta.pdfId || "", pdfIndex: meta.pdfIndex ?? 0, pdfName: meta.pdfName || "",
            pageNum: meta.pageNum || 1, anchorPageNum: meta.anchorPageNum || meta.pageNum || 1,
            isCrossPage: Boolean(meta.isCrossPage), yTop: meta.yTop ?? y,
            width: cw, height: ch, uploaded: false, errMsg: "", cloudErr: "", isManual
        };
        delete state.autoStatusNoteMap[slotKey];
        state.dismissedWarnKeys.delete(slotKey);
    }

    function stitchMultipleWordMediaItems(mediaItems) {
        if (!mediaItems || !mediaItems.length) return null;
        if (mediaItems.length === 1) return mediaItems[0];
        try {
            const imgs = [];
            for (const m of mediaItems) {
                const el = new Image();
                el.src = m.dataUrl;
                if (!el.complete || !el.naturalWidth) return mediaItems[0];
                imgs.push(el);
            }
            const gap = 8;
            const maxW = Math.max(...imgs.map(im => im.naturalWidth || 400));
            const totalH = imgs.reduce((s, im) => s + (im.naturalHeight || 200), 0) + gap * (imgs.length - 1);
            const canvas = document.createElement("canvas");
            canvas.width = maxW;
            canvas.height = totalH;
            const ctx = canvas.getContext("2d");
            ctx.fillStyle = "#ffffff";
            ctx.fillRect(0, 0, maxW, totalH);
            let y = 0;
            imgs.forEach((im) => {
                const dx = Math.round((maxW - im.naturalWidth) / 2);
                ctx.drawImage(im, dx, y);
                y += im.naturalHeight + gap;
            });
            const dataUrl = canvas.toDataURL("image/png");
            return {
                ...mediaItems[0],
                dataUrl,
                base64: dataUrl.split(",")[1],
                width: maxW,
                height: totalH,
                filename: `${mediaItems[0].filename} (+${mediaItems.length - 1})`
            };
        } catch (e) {
            return mediaItems[0];
        }
    }

    function findTargetWordPayloadForQuestion(q, addr, state) {
        const wordPayloads = state.wordPayloads || [];
        if (!wordPayloads.length) return null;
        if (wordPayloads.length === 1) return wordPayloads[0];

        if (q._sourceFileId) {
            const byId = wordPayloads.find(w => w.inputId === q._sourceFileId);
            if (byId) return byId;
        }
        const noM = String(addr.noLabel || "").match(/(\d+)/);
        if (noM && Array.isArray(state.inputItems)) {
            const item = state.inputItems[parseInt(noM[1], 10) - 1];
            if (item && item.docxPayload && wordPayloads.includes(item.docxPayload)) {
                return item.docxPayload;
            }
        }
        return null;
    }

    function runAutoExtractImagesOnState(state) {
        const { examObj, pdfDocs, wordPayloads } = state;
        if (!examObj || !Array.isArray(examObj.questions)) return { matchedCount: 0, warningCount: 0 };

        let matchedCount = 0;
        let warningCount = 0;
        state.autoStatusNoteMap = {};

        if (pdfDocs && pdfDocs.length > 0 && global.AutoPdfSmartEngine) {
            document.querySelectorAll('.auto-rect:not([data-manual="1"])').forEach(el => el.remove());

            examObj.questions.forEach((q, idx) => {
                const k = getQuestionSlotKey(q, idx);
                const c = state.croppedBase64Map[k];
                if (c && !c.isManual && !c.uploaded) delete state.croppedBase64Map[k];
            });

            const effectivePdfDocs = pdfDocs.length === 1
                ? [{ ...pdfDocs[0], pdfIndex: 0 }]
                : pdfDocs;

            const res = global.AutoPdfSmartEngine.runSmartMultiPdfAutoExtract({
                pdfDocs: effectivePdfDocs,
                examObj,
                parseQuestionAddressInfo,
                renderScale: RENDER_SCALE
            });

            examObj.questions.forEach((q, idx) => {
                const slotKey = getQuestionSlotKey(q, idx);
                if (state.croppedBase64Map[slotKey] && (state.croppedBase64Map[slotKey].isManual || state.croppedBase64Map[slotKey].uploaded)) return;

                const r = res.resultsByQIdx[idx];
                const warnMsg = res.warningsByQIdx[idx];

                if (r && r.matched) {
                    state.matchedPageMap[slotKey] = {
                        pdfId: r.pdfId, pdfIndex: r.pdfIndex, pdfName: r.pdfName,
                        pageNum: r.pageNum, yTop: r.anchorYTop || r.yTop || 0, qNum: r.qNum
                    };
                }
                if (r && r.cropped && r.rect && r.rec && r.rec.canvas && r.rec.canvas.width > 1) {
                    const realKey = ensureQuestionRealImageKey(examObj, q, idx, state);
                    cropAndSaveSlot(state, realKey, r.rec.canvas, r.rect.x, r.rect.y, r.rect.w, r.rect.h, {
                        pdfId: r.pdfId, pdfIndex: r.pdfIndex, pdfName: r.pdfName,
                        pageNum: r.pageNum, anchorPageNum: r.anchorPageNum, isCrossPage: r.isCrossPage, yTop: r.rect.y
                    }, false);

                    const cW = r.rec.canvas.width || 1;
                    const cH = r.rec.canvas.height || 1;
                    const rectDiv = document.createElement("div");
                    rectDiv.className = "auto-rect" + (realKey === state.activeKey ? " is-highlighted" : "");
                    rectDiv.dataset.key = realKey;
                    rectDiv.style.left = ((r.rect.x / cW) * 100).toFixed(4) + "%";
                    rectDiv.style.top = ((r.rect.y / cH) * 100).toFixed(4) + "%";
                    rectDiv.style.width = ((r.rect.w / cW) * 100).toFixed(4) + "%";
                    rectDiv.style.height = ((r.rect.h / cH) * 100).toFixed(4) + "%";
                    rectDiv.innerHTML = `<span class="auto-rect-lbl">${escHtml(realKey)}${r.isCrossPage ? " (vắt trang)" : ""}</span>`;
                    r.rec.wrap.appendChild(rectDiv);
                    matchedCount++;
                } else if (warnMsg) {
                    state.autoStatusNoteMap[slotKey] = warnMsg;
                    if (!state.dismissedWarnKeys.has(slotKey)) warningCount++;
                }
            });
        }

        if (wordPayloads && wordPayloads.length > 0) {
            const wordCursorByDoc = new Map();
            const usedMediaByDoc = new Map();

            examObj.questions.forEach((q, idx) => {
                const slotKey = getQuestionSlotKey(q, idx);
                if (state.croppedBase64Map[slotKey]) return;

                const addr = parseQuestionAddressInfo(q, slotKey);
                const needsImg = (global.AutoPdfSmartEngine && global.AutoPdfSmartEngine.detectQuestionNeedsImage)
                    ? global.AutoPdfSmartEngine.detectQuestionNeedsImage(q, addr)
                    : Boolean(q.needsImage || (q.imageKey && !q._wasAutoGeneratedKey));

                const targetWord = findTargetWordPayloadForQuestion(q, addr, state);
                if (!targetWord) return;

                const docMedia = targetWord.mediaList || [];
                const docBuckets = targetWord.questionMediaBuckets || [];
                if (!usedMediaByDoc.has(targetWord)) usedMediaByDoc.set(targetWord, new Set());
                const usedSet = usedMediaByDoc.get(targetWord);

                let pickedMediaList = [];
                let matchedBucket = null;

                if (Array.isArray(q.wordMediaRefs) && q.wordMediaRefs.length > 0) {
                    q.wordMediaRefs.forEach(refNum => {
                        const m = docMedia[parseInt(refNum, 10) - 1];
                        if (m) pickedMediaList.push(m);
                    });
                }
                if (!pickedMediaList.length) {
                    const mTag = String(q.question || "").match(/\[ẢNH_(\d+)/i);
                    if (mTag) {
                        const m = docMedia[parseInt(mTag[1], 10) - 1];
                        if (m) pickedMediaList.push(m);
                    }
                }

                const qPart = getQuestionPartNum(q);
                if (addr.cauNum !== null && docBuckets.length > 0) {
                    matchedBucket = docBuckets.find(b => b.part === qPart && b.cau === addr.cauNum)
                        || docBuckets.find(b => b.cau === addr.cauNum);
                    if (!pickedMediaList.length && matchedBucket && matchedBucket.mediaIndices.length > 0) {
                        matchedBucket.mediaIndices.forEach(mIdx => {
                            const m = docMedia[mIdx - 1];
                            if (m) pickedMediaList.push(m);
                        });
                    }
                }

                if (!needsImg && !pickedMediaList.length) return;

                if (!pickedMediaList.length && needsImg && docMedia.length > 0 && !(matchedBucket && matchedBucket.hasUnsupportedShape)) {
                    let cur = wordCursorByDoc.get(targetWord) || 0;
                    while (cur < docMedia.length && usedSet.has(docMedia[cur].index)) cur++;
                    if (cur < docMedia.length) {
                        pickedMediaList.push(docMedia[cur]);
                        wordCursorByDoc.set(targetWord, cur + 1);
                    }
                }

                if (pickedMediaList.length > 0) {
                    pickedMediaList.forEach(m => usedSet.add(m.index));
                    const finalMedia = stitchMultipleWordMediaItems(pickedMediaList);
                    const realKey = ensureQuestionRealImageKey(examObj, q, idx, state);
                    state.croppedBase64Map[realKey] = {
                        base64: finalMedia.base64,
                        dataUrl: finalMedia.dataUrl,
                        pdfId: "",
                        pdfIndex: 0,
                        pdfName: `Word: ${targetWord.fileName} (${finalMedia.filename})`,
                        pageNum: 1,
                        anchorPageNum: 1,
                        width: finalMedia.width || 480,
                        height: finalMedia.height || 300,
                        uploaded: false,
                        errMsg: "",
                        cloudErr: "",
                        isManual: false
                    };
                    delete state.autoStatusNoteMap[slotKey];
                    matchedCount++;
                } else if (needsImg) {
                    state.autoStatusNoteMap[slotKey] = (matchedBucket && matchedBucket.hasUnsupportedShape)
                        ? "Câu này trong Word vẽ bằng Shapes/WMF không phải ảnh bitmap — Thầy hãy bật [✂️ Khoanh chụp vùng Word] ở cột phải hoặc nhấn Ctrl+V dán ảnh vào."
                        : "Câu cần ảnh nhưng chưa tìm thấy ảnh nhúng tương ứng trong Word — Hãy bấm vào ảnh ở cột phải để lấy hoặc nhấn Ctrl+V.";
                    if (!state.dismissedWarnKeys.has(slotKey)) warningCount++;
                }
            });
        }

        return { matchedCount, warningCount };
    }

    // =========================================================================
    // UPLOAD CLOUDINARY + GOOGLE DRIVE
    // =========================================================================
    function base64ToPngBlob(base64Data) {
        const bin = atob(base64Data);
        const arr = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
        return new Blob([arr], { type: "image/png" });
    }

    async function uploadToCloudinaryWithRetry(imgKey, base64Data) {
        const { cloudName, uploadPreset } = getCloudinaryConfig();
        let lastErr = "";
        const pngBlob = base64ToPngBlob(base64Data);
        const fullDataUri = "data:image/png;base64," + base64Data;
        const endpoint = `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/upload`;

        for (let attempt = 1; attempt <= 2; attempt++) {
            const controller = new AbortController();
            const timer = setTimeout(() => { try { controller.abort(); } catch (e) {} }, 20000);
            try {
                const fd = new FormData();
                fd.append("upload_preset", uploadPreset);
                if (attempt === 1) fd.append("file", pngBlob, `${imgKey}.png`);
                else fd.append("file", fullDataUri);
                const res = await fetch(endpoint, { method: "POST", body: fd, signal: controller.signal });
                clearTimeout(timer);
                const rawText = await res.text();
                let json = null;
                try { json = JSON.parse(rawText); } catch (e) {}
                if (res.ok && json && (json.secure_url || json.url)) return { url: json.secure_url || json.url, error: "" };
                lastErr = (json && json.error && json.error.message) ? `HTTP ${res.status}: ${json.error.message}` : `HTTP ${res.status}`;
            } catch (e) {
                clearTimeout(timer);
                lastErr = e && e.name === "AbortError" ? "Quá thời gian kết nối Cloudinary" : (e && e.message) || "Lỗi Cloudinary";
            }
            if (attempt < 2) await new Promise(r => setTimeout(r, 600));
        }
        return { url: "", error: lastErr || "Cloudinary từ chối" };
    }

    async function uploadSingleToCloudAndDrive(state, slotKey, base64Data, skipDriveIfExists = false) {
        const { examObj, backupMeta } = state;
        let realKey = slotKey;
        const qIdx = examObj.questions.findIndex((q, i) => getQuestionSlotKey(q, i) === slotKey || q.imageKey === slotKey);
        if (qIdx !== -1) realKey = ensureQuestionRealImageKey(examObj, examObj.questions[qIdx], qIdx, state);

        const cloudRes = await uploadToCloudinaryWithRetry(realKey, base64Data);
        let driveRes = null, driveErr = "";
        const oldBk = backupMeta[realKey];

        if (skipDriveIfExists && oldBk && oldBk.driveDirectUrl) {
            driveRes = { fileId: oldBk.driveFileId || "", directUrl: oldBk.driveDirectUrl, fileUrl: oldBk.driveFileUrl || "", folderPath: oldBk.drivePath || "", filename: `${realKey}.png` };
        } else {
            const folderSlug = (examObj.maDe || examObj.title || "De_Thi").replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 60);
            for (let attempt = 1; attempt <= 3; attempt++) {
                try {
                    const res = await fetch(CFG_GAS, {
                        method: "POST",
                        headers: { "Content-Type": "text/plain;charset=utf-8" },
                        body: JSON.stringify({
                            action: "uploadQuestionImageBackup",
                            path: `KHO_TAI_LIEU_PDF_WORD_ANH_VIDEO/Kho_anh_de_thi/${folderSlug}`,
                            filename: `${realKey}.png`,
                            mimeType: "image/png",
                            base64: base64Data,
                            description: `GAIS ${realKey} - ${examObj.title || ""}`
                        })
                    });
                    const json = await res.json();
                    if (json && json.status === "success") { driveRes = json; break; }
                    driveErr = (json && json.message) || "GAS busy";
                } catch (e) { driveErr = e.message; }
                await new Promise(r => setTimeout(r, 900 * attempt));
            }
        }

        const primaryUrl = cloudRes.url || (driveRes && driveRes.directUrl) || "";
        if (!primaryUrl) {
            return { ok: false, finalKey: realKey, cloudUrl: "", cloudErr: cloudRes.error, error: `Cloudinary(${cloudRes.error}) | Drive(${driveErr})` };
        }

        examObj.images[realKey] = primaryUrl;
        backupMeta[realKey] = {
            cloudinaryUrl: cloudRes.url, cloudErr: cloudRes.url ? "" : cloudRes.error,
            driveFileId: driveRes ? driveRes.fileId : "", driveDirectUrl: driveRes ? driveRes.directUrl : "",
            driveFileUrl: driveRes ? driveRes.fileUrl : "", drivePath: driveRes ? driveRes.folderPath : ""
        };
        examObj.imagesBackup = backupMeta;

        examObj.questions.forEach(q => {
            if (q.imageKey === realKey) {
                q.imageUrl = primaryUrl;
                if (cloudRes.url) q.imageCloudinaryUrl = cloudRes.url;
                else delete q.imageCloudinaryUrl;
                if (driveRes) {
                    q.imageBackupUrl = driveRes.directUrl;
                    q.imageDriveFileId = driveRes.fileId;
                    q.imageDriveUrl = driveRes.fileUrl;
                    q.imageDrivePath = driveRes.folderPath;
                    q.imageDriveFilename = driveRes.filename;
                }
            }
        });
        return { ok: true, finalKey: realKey, cloudUrl: cloudRes.url, cloudErr: cloudRes.error };
    }

    function sanitizeExamForOutput(state) {
        const { examObj } = state;
        const cleanImages = {};
        for (const k in (examObj.images || {})) {
            const u = String(examObj.images[k] || "").trim();
            if (u && !u.includes("placeholder")) cleanImages[k] = u;
        }
        const cleanQuestions = (examObj.questions || []).map(q => {
            const copy = JSON.parse(JSON.stringify(q));
            delete copy._hasAutoTable;
            delete copy._autoSlotKey;
            delete copy._wasAutoGeneratedKey;
            delete copy._batchOrder;
            delete copy._inBatchOrder;
            delete copy._sourceNo;
            delete copy._sourceFileId;
            delete copy._cauNum;
            delete copy._sourcePage;
            delete copy.wordMediaRefs;
            normalizeExamQuestionTables(copy);
            delete copy._hasAutoTable;
            if (copy.imageUrl && copy.imageUrl.includes("placeholder")) copy.imageUrl = "";
            if (!copy.imageUrl && copy.imageKey && cleanImages[copy.imageKey]) copy.imageUrl = cleanImages[copy.imageKey];
            return copy;
        });
        return { cleanImages, cleanQuestions };
    }

    function buildOutputExamObj(state) {
        const { examObj, backupMeta } = state;
        const { cleanImages, cleanQuestions } = sanitizeExamForOutput(state);
        return {
            ...examObj,
            maDe: examObj.maDe || examObj.made || "101",
            title: examObj.title || "ĐỀ THI",
            password: examObj.password || "",
            timeLimitMinutes: parseInt(examObj.timeLimitMinutes, 10) || 90,
            examStartTimeStr: examObj.examStartTimeStr || null,
            examEndTimeStr: examObj.examEndTimeStr || null,
            images: cleanImages,
            imagesBackup: backupMeta,
            questions: cleanQuestions
        };
    }

    async function publishExamToClassSupabase(state, cat) {
        const { examObj } = state;
        const { cleanImages, cleanQuestions } = sanitizeExamForOutput(state);
        const client = getSupa();
        const quizId = "quiz_" + Date.now();
        const mins = parseInt(examObj.timeLimitMinutes, 10) || 90;

        const { error: qErr } = await client.from("quizzes").insert([{
            id: quizId,
            title: examObj.title,
            made: examObj.maDe || examObj.made || "101",
            time_limit_minutes: mins,
            exam_start_time: examObj.examStartTimeStr || null,
            exam_end_time: examObj.examEndTimeStr || null,
            images: cleanImages,
            questions: cleanQuestions,
            scoring_config: { mode: "option1" }
        }]);
        if (qErr) throw qErr;

        const { error: lErr } = await client.from("custom_links").insert([{
            id: quizId,
            category_id: cat,
            title: examObj.title,
            date: new Date().toLocaleDateString("vi-VN"),
            url: `./thi.html?id=${quizId}&cat=${encodeURIComponent(cat)}`,
            badge_text: "HOT", is_hot: true, is_doc: false,
            avatar: "https://cdn-icons-png.flaticon.com/512/3771/3771417.png",
            timestamp: Date.now(),
            is_shuffled: true, allow_free: true,
            time_limit_minutes: mins,
            exam_start_time_str: examObj.examStartTimeStr || null,
            exam_end_time_str: examObj.examEndTimeStr || null,
            scoring_config: { mode: "option1" }
        }]);
        if (lErr) throw lErr;

        return { quizId, count: cleanQuestions.length, imgCount: Object.keys(cleanImages).length };
    }

    global.ExamMediaCropModule = {
        RENDER_SCALE,
        escHtml,
        escAttr,
        escJsArg,
        getCloudinaryConfig,
        configureCloudinarySettings,
        isDetailedExplanationText,
        normalizeQuestionStatements,
        mergeStatementsPreserveText,
        normalizeExamQuestionTables,
        parseQuestionAddressInfo,
        getQuestionPartNum,
        scanPdfQuestionInventory,
        detectMissingQuestionsInState,
        applyAnswerUpdatesToMaster,
        mergeBatchResultIntoMaster,
        sortAndRenumberMergedQuestions,
        renderPdfFilesToViewer,
        applyPdfDisplaySizeToPage,
        applyAllPdfPagesDisplayScale,
        ensurePdfPageRendered,
        preparePdfPagesForAutoCrop,
        getQuestionSlotKey,
        ensureQuestionRealImageKey,
        cropAndSaveSlot,
        runAutoExtractImagesOnState,
        uploadSingleToCloudAndDrive,
        buildOutputExamObj,
        publishExamToClassSupabase
    };
})(window);
