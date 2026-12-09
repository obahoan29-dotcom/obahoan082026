// =========================================================
// FILE: exam-render.js (BẢN FIX ĐỒNG BỘ ẢNH 4 PHẦN VÀ HIỂN THỊ BẢNG CHUẨN ĐẸP)
// ĐÃ SỬA:
// - TỰ TIÊM CSS BẢNG THỐNG KÊ (.qb-data-table, .exam-table-scroll, .exam-center-wrap)
//   GIỐNG 100% NGÂN HÀNG ĐỀ, CHỐNG LỖI white-space: pre-line TỪ .q-content-text
// - CHỮ & SỐ TRONG BẢNG TO RÕ, ĐẬM NÉT, SÁT GỌN VÀ HIỆN 100% CẢ BẢNG TRÊN ĐIỆN THOẠI
// - ĐỒNG BỘ BỘ DỰNG & CHUẨN HÓA BẢNG THỐNG KÊ / SỐ LIỆU
//   (HTML <table>, LaTeX \begin{tabular}, LaTeX thống kê \begin{array}{|...|}, Markdown |...|, Mẫu ghép nhóm)
// - BẢO LƯU 100% CHẤM ĐIỂM, UPLOAD ẢNH ADMIN, PADLET, DRIVE, PALETTE 4 PHẦN
// =========================================================

function ensureExamTableStylesInDOM() {
    if (typeof document === "undefined") return;
    if (document.getElementById("exam-render-table-styles")) return;
    const target = document.head || document.documentElement;
    if (!target) return;

    const style = document.createElement("style");
    style.id = "exam-render-table-styles";
    style.textContent = `
        .exam-center-wrap {
            width: 100%;
            overflow-x: auto;
            -webkit-overflow-scrolling: touch;
            text-align: center;
            margin: 10px 0;
            padding-bottom: 4px;
            white-space: normal;
        }
        .exam-table-scroll,
        .qb-table-scroll {
            width: 100%;
            max-width: 100%;
            overflow-x: auto;
            -webkit-overflow-scrolling: touch;
            margin: 10px 0;
            padding-bottom: 4px;
            text-align: center;
            white-space: normal;
        }
        .qb-table-caption {
            font-size: 0.96rem;
            font-weight: 800;
            color: #0f172a;
            margin: 8px 0 4px 0;
            text-align: center;
            white-space: normal;
        }
        .qb-data-table {
            width: auto;
            min-width: min(100%, 420px);
            max-width: 100%;
            margin: 0 auto;
            border-collapse: collapse;
            background: #ffffff;
            border: 1.5px solid #94a3b8;
            font-size: 0.98rem;
            line-height: 1.38;
            color: #0f172a;
            white-space: normal;
            box-shadow: 0 1px 3px rgba(15, 23, 42, 0.05);
        }
        .qb-data-table th,
        .qb-data-table td {
            border: 1px solid #cbd5e1;
            padding: 6px 9px;
            text-align: center;
            vertical-align: middle;
            white-space: nowrap;
            letter-spacing: -0.01em;
        }
        .qb-data-table tr:first-child th,
        .qb-data-table tr:first-child td {
            background: #f1f5f9;
            color: #0f172a;
            font-weight: 800;
            border-bottom: 1.5px solid #94a3b8;
        }
        .qb-data-table th.qb-row-label,
        .qb-data-table td.qb-row-label {
            background: #f8fafc;
            color: #0f172a;
            font-weight: 800;
            text-align: left;
        }
        .qb-data-table tr:first-child th.qb-row-label {
            background: #f1f5f9;
        }
        .qb-data-table td {
            background: #ffffff;
            font-weight: 700;
        }
        .qb-data-table mjx-container {
            margin: 0 !important;
            vertical-align: middle;
            letter-spacing: normal;
            word-spacing: normal;
        }
        @media (max-width: 640px) {
            .question-card .q-header .q-content-text {
                min-width: 0;
                max-width: 100%;
            }
            .exam-table-scroll,
            .qb-table-scroll {
                margin: 8px 0;
                padding-bottom: 2px;
            }
            .qb-data-table {
                width: 100% !important;
                min-width: 0 !important;
                max-width: 100% !important;
                font-size: clamp(12.5px, 3.6vw, 14.5px);
                line-height: 1.25;
            }
            .qb-data-table th,
            .qb-data-table td {
                padding: 5px 1.5px;
                white-space: nowrap;
                letter-spacing: -0.03em;
                word-spacing: -1.5px;
                font-weight: 700;
            }
            .qb-data-table tr:first-child th,
            .qb-data-table tr:first-child td {
                font-weight: 800;
            }
            .qb-data-table th.qb-row-label,
            .qb-data-table td.qb-row-label {
                white-space: normal;
                word-break: normal;
                overflow-wrap: break-word;
                max-width: 72px;
                padding: 4px 2px;
                line-height: 1.18;
                letter-spacing: -0.02em;
                word-spacing: normal;
                font-size: clamp(11px, 3.1vw, 13px);
            }
        }
    `;
    target.appendChild(style);
}

function fitExamTablesToMobileContainer() {
    if (typeof document === "undefined" || typeof window === "undefined") return;
    const isMobileViewport = window.innerWidth <= 768;
    const wrappers = document.querySelectorAll(".exam-table-scroll, .qb-table-scroll");
    if (!wrappers || wrappers.length === 0) return;

    wrappers.forEach(wrap => {
        const tbl = wrap.querySelector("table.qb-data-table");
        if (!tbl) return;

        tbl.style.zoom = "";
        tbl.style.transform = "";
        tbl.style.transformOrigin = "";
        wrap.style.height = "";

        if (!isMobileViewport) return;

        const availW = wrap.clientWidth;
        const needW = tbl.scrollWidth;
        if (!availW || !needW || needW <= availW + 1) return;

        const scale = Math.max(0.62, (availW - 1) / needW);
        if ("zoom" in tbl.style) {
            tbl.style.zoom = scale.toFixed(3);
        } else {
            tbl.style.transformOrigin = "top left";
            tbl.style.transform = `scale(${scale.toFixed(3)})`;
            const rect = tbl.getBoundingClientRect();
            if (rect && rect.height) {
                wrap.style.height = `${Math.ceil(rect.height + 6)}px`;
            }
        }
    });
}

if (typeof document !== "undefined") {
    ensureExamTableStylesInDOM();
    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", () => {
            ensureExamTableStylesInDOM();
            fitExamTablesToMobileContainer();
        });
    }
}

if (typeof window !== "undefined" && !window.__examTableResizeHooked) {
    window.__examTableResizeHooked = true;
    let _examTableResizeTimer = null;
    const scheduleFitExamTables = () => {
        if (_examTableResizeTimer) clearTimeout(_examTableResizeTimer);
        _examTableResizeTimer = setTimeout(fitExamTablesToMobileContainer, 150);
    };
    window.addEventListener("resize", scheduleFitExamTables, { passive: true });
    window.addEventListener("orientationchange", scheduleFitExamTables, { passive: true });
}

function isPart4Question(q) {
    if (!q) return false;
    const explicitPart = parseInt(q.part, 10);
    if (explicitPart >= 1 && explicitPart <= 4) return explicitPart === 4;
    if (q.isPart4 === true) return true;
    if (q.isPart4 === false) return false;
    if (q.type === "essay" || q.type === "essay_answer" || q.type === "part4") return true;
    if (q.type === "multiple_choice" || q.type === "true_false") return false;
    const txt = String(q.question || "").toUpperCase();
    if (txt.includes("PHẦN IV") || txt.includes("PHAN IV") || txt.includes("PHẦN 4") || txt.includes("PHAN 4")) {
        return true;
    }
    return false;
}

// =========================================================
// BỘ CHUẨN HÓA BẢNG THỐNG KÊ / SỐ LIỆU ĐỒNG BỘ VỚI NGÂN HÀNG ĐỀ
// =========================================================
function cleanExamCellLatexTextOutsideMath(rawCell) {
    if (!rawCell) return "";
    let s = String(rawCell).trim();
    const mathTokens = [];
    s = s.replace(/\$\$[\s\S]*?\$\$|\$[^$\r\n]*?\$/g, (m) => {
        const tok = `__EXM_${mathTokens.length}__`;
        mathTokens.push(m);
        return tok;
    });
    for (let pass = 0; pass < 2; pass++) {
        s = s.replace(/\\text\{([^{}]*)\}/g, "$1");
        s = s.replace(/\\mathrm\{([^{}]*)\}/g, "$1");
        s = s.replace(/\\textbf\{([^{}]*)\}/g, "<b>$1</b>");
        s = s.replace(/\\textit\{([^{}]*)\}/g, "<i>$1</i>");
    }
    s = s.replace(/\\centering\b/g, "");
    s = s.replace(/\s+/g, " ").trim();
    return s.replace(/__EXM_(\d+)__/g, (_, i) => mathTokens[Number(i)] || "");
}

function splitExamLatexRowCellsSafe(rowStr) {
    const cells = [];
    let cur = "";
    let braceDepth = 0;
    let inDollar = false;
    for (let i = 0; i < rowStr.length; i++) {
        const ch = rowStr[i];
        const prev = i > 0 ? rowStr[i - 1] : "";
        if (ch === "\\" && i + 1 < rowStr.length) {
            cur += ch + rowStr[i + 1];
            i++;
            continue;
        }
        if (ch === "$" && prev !== "\\") {
            inDollar = !inDollar;
            cur += ch;
            continue;
        }
        if (!inDollar) {
            if (ch === "{") braceDepth++;
            else if (ch === "}" && braceDepth > 0) braceDepth--;
            else if (ch === "&" && braceDepth === 0) {
                cells.push(cur.trim());
                cur = "";
                continue;
            }
        }
        cur += ch;
    }
    cells.push(cur.trim());
    return cells;
}

function splitExamLatexTableRowsSafe(bodyStr) {
    const rows = [];
    let cur = "";
    let braceDepth = 0;
    let envDepth = 0;
    for (let i = 0; i < bodyStr.length; i++) {
        if (bodyStr.startsWith("\\begin{", i)) envDepth++;
        else if (bodyStr.startsWith("\\end{", i) && envDepth > 0) envDepth--;

        const ch = bodyStr[i];
        if (ch === "{") braceDepth++;
        else if (ch === "}" && braceDepth > 0) braceDepth--;

        if (ch === "\\" && bodyStr[i + 1] === "\\" && braceDepth === 0 && envDepth === 0) {
            rows.push(cur.trim());
            cur = "";
            i++;
            if (bodyStr[i + 1] === "[") {
                const closeBr = bodyStr.indexOf("]", i + 1);
                if (closeBr !== -1 && closeBr - i < 16) i = closeBr;
            }
            continue;
        }
        cur += ch;
    }
    if (cur.trim()) rows.push(cur.trim());
    return rows;
}

function parseExamLatexTabularColAligns(colSpec) {
    const aligns = [];
    const s = String(colSpec || "");
    for (let i = 0; i < s.length; i++) {
        const ch = s[i];
        if (ch === "{") {
            let depth = 1;
            while (i + 1 < s.length && depth > 0) {
                i++;
                if (s[i] === "{") depth++;
                else if (s[i] === "}") depth--;
            }
            continue;
        }
        if (ch === "l") aligns.push("left");
        else if (ch === "r") aligns.push("right");
        else if (ch === "c" || ch === "p" || ch === "m" || ch === "b" || ch === "X") aligns.push("center");
    }
    return aligns;
}

function buildExamHtmlTableFromLatexRows(parsedRows, aligns) {
    let html = `<div class="exam-table-scroll qb-table-scroll"><table class="qb-data-table">`;
    parsedRows.forEach((cells, rIdx) => {
        html += "<tr>";
        cells.forEach((rawCell, cIdx) => {
            let cellContent = rawCell;
            let colspanAttr = "";
            const mcMatch = cellContent.match(/^\\multicolumn\{(\d+)\}\{[^{}]*\}\{([\s\S]*)\}$/);
            if (mcMatch) {
                colspanAttr = ` colspan="${parseInt(mcMatch[1], 10) || 1}"`;
                cellContent = mcMatch[2];
            }
            const renderedCell = cleanExamCellLatexTextOutsideMath(cellContent);
            const tag = (rIdx === 0 || cIdx === 0) ? "th" : "td";
            const align = aligns[cIdx] || (cIdx === 0 ? "left" : "center");
            const clsAttr = (cIdx === 0) ? ` class="qb-row-label"` : "";
            const styleAlign = (align && align !== "center" && cIdx > 0) ? ` style="text-align:${align};"` : "";
            html += `<${tag}${colspanAttr}${clsAttr}${styleAlign}>${renderedCell}</${tag}>`;
        });
        html += "</tr>";
    });
    html += `</table></div>`;
    return html;
}

function convertExamLatexTabularToHtmlTable(text) {
    if (!text || !/\\begin\{tabular\}/i.test(text)) return text;
    let out = String(text);

    out = out.replace(/\$\$\s*(\\begin\{tabular\}[\s\S]*?\\end\{tabular\})\s*\$\$/gi, "$1");
    out = out.replace(/\\\[\s*(\\begin\{tabular\}[\s\S]*?\\end\{tabular\})\s*\\\]/gi, "$1");

    let idx = 0;
    let result = "";
    while (idx < out.length) {
        const startPos = out.slice(idx).search(/\\begin\{tabular\}/i);
        if (startPos === -1) {
            result += out.slice(idx);
            break;
        }
        const absStart = idx + startPos;
        result += out.slice(idx, absStart);

        let cursor = absStart + "\\begin{tabular}".length;
        while (cursor < out.length && /\s/.test(out[cursor])) cursor++;
        if (out[cursor] === "[") {
            const endOpt = out.indexOf("]", cursor);
            if (endOpt !== -1) cursor = endOpt + 1;
        }
        while (cursor < out.length && /\s/.test(out[cursor])) cursor++;

        let colSpec = "";
        if (out[cursor] === "{") {
            let depth = 1;
            const specStart = cursor + 1;
            while (cursor + 1 < out.length && depth > 0) {
                cursor++;
                if (out[cursor] === "{") depth++;
                else if (out[cursor] === "}") depth--;
            }
            colSpec = out.slice(specStart, cursor);
            cursor++;
        }

        const endTagRel = out.slice(cursor).search(/\\end\{tabular\}/i);
        if (endTagRel === -1) {
            result += out.slice(absStart);
            break;
        }
        const bodyRaw = out.slice(cursor, cursor + endTagRel);
        idx = cursor + endTagRel + "\\end{tabular}".length;

        const aligns = parseExamLatexTabularColAligns(colSpec);
        const rawRows = splitExamLatexTableRowsSafe(bodyRaw);
        const parsedRows = [];

        rawRows.forEach(r => {
            let rowClean = r
                .replace(/\\(?:hline|toprule|midrule|bottomrule)\b/gi, "")
                .replace(/\\cline\{[^{}]*\}/gi, "")
                .replace(/\\noalign\{[^{}]*\}/gi, "")
                .trim();
            if (!rowClean) return;
            const cells = splitExamLatexRowCellsSafe(rowClean);
            if (cells.length > 0 && cells.some(c => c !== "")) {
                parsedRows.push(cells);
            }
        });

        if (parsedRows.length === 0) {
            result += out.slice(absStart, idx);
            continue;
        }

        result += buildExamHtmlTableFromLatexRows(parsedRows, aligns);
    }
    return result;
}

// Chuyển đổi an toàn bảng thống kê nếu dữ liệu cũ đã lỡ lưu dạng $$ \begin{array}{|...|}\hline ... \end{array} $$
// Tuyệt đối không đụng tới ma trận, hệ phương trình (\left\{) hay bảng biến thiên (\nearrow, \searrow, \infty)
function convertExamLatexArrayStatTableToHtml(text) {
    if (!text || !/\\begin\{array\}/i.test(text)) return text;

    const tryConvertArrayMatch = (fullMatch, beforePrefix, colSpec, bodyRaw) => {
        if (/\\left\s*$/i.test(beforePrefix || "")) return null;
        if (!colSpec || !colSpec.includes("|")) return null;
        if (!/\\(?:hline|toprule|midrule|bottomrule)\b/i.test(bodyRaw)) return null;
        if (/\\(?:nearrow|searrow|uparrow|downarrow|infty)\b/i.test(bodyRaw)) return null;
        const hasStatHint = /[\[\(]\s*-?\d+(?:[.,]\d+)?\s*;\s*-?\d+(?:[.,]\d+)?\s*[\]\)]|[àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ]/i.test(bodyRaw);
        if (!hasStatHint) return null;

        const aligns = parseExamLatexTabularColAligns(colSpec);
        const rawRows = splitExamLatexTableRowsSafe(bodyRaw);
        const parsedRows = [];

        rawRows.forEach(r => {
            let rowClean = r
                .replace(/\\(?:hline|toprule|midrule|bottomrule)\b/gi, "")
                .replace(/\\cline\{[^{}]*\}/gi, "")
                .replace(/\\noalign\{[^{}]*\}/gi, "")
                .trim();
            if (!rowClean) return;
            const cells = splitExamLatexRowCellsSafe(rowClean);
            if (cells.length > 0 && cells.some(c => c !== "")) {
                parsedRows.push(cells);
            }
        });

        if (parsedRows.length < 2 || !parsedRows.some(r => r.length >= 2)) return null;
        return buildExamHtmlTableFromLatexRows(parsedRows, aligns);
    };

    let out = String(text);
    out = out.replace(/(\$\$|\\\[)\s*\\begin\{array\}(?:\[[^\]]*\])?\{([^{}]*)\}([\s\S]*?)\\end\{array\}\s*(?:\$\$|\\\])/gi, (m, openTok, colSpec, bodyRaw, offset, fullStr) => {
        const beforePrefix = fullStr.slice(Math.max(0, offset - 20), offset);
        const converted = tryConvertArrayMatch(m, beforePrefix, colSpec, bodyRaw);
        return converted !== null ? converted : m;
    });
    return out;
}

function convertExamMarkdownTablesToHtml(text) {
    if (!text || !text.includes("|")) return text;
    const lines = String(text).split(/\r?\n/);
    const out = [];
    let i = 0;

    const parseMdRow = (line) => {
        let trimmed = line.trim();
        if (trimmed.startsWith("|")) trimmed = trimmed.slice(1);
        if (trimmed.endsWith("|")) trimmed = trimmed.slice(0, -1);
        return trimmed.split("|").map(c => c.trim());
    };
    const isMdSepLine = (line) => {
        const t = line.trim();
        if (!t.includes("|") || !t.includes("-")) return false;
        return /^[\|\s:\-]+$/.test(t) && parseMdRow(t).every(cell => /^:?-{2,}:?$/.test(cell) || cell === "");
    };

    while (i < lines.length) {
        if (i + 1 < lines.length && lines[i].includes("|") && isMdSepLine(lines[i + 1])) {
            const headers = parseMdRow(lines[i]);
            if (headers.length >= 2) {
                const bodyRows = [];
                let j = i + 2;
                while (j < lines.length && lines[j].trim().includes("|") && !isMdSepLine(lines[j])) {
                    bodyRows.push(parseMdRow(lines[j]));
                    j++;
                }
                let html = `<div class="exam-table-scroll qb-table-scroll"><table class="qb-data-table"><tr>`;
                headers.forEach((h, cIdx) => {
                    html += `<th${cIdx === 0 ? ' class="qb-row-label"' : ""}>${h}</th>`;
                });
                html += `</tr>`;
                bodyRows.forEach(row => {
                    html += `<tr>`;
                    for (let cIdx = 0; cIdx < headers.length; cIdx++) {
                        const val = row[cIdx] !== undefined ? row[cIdx] : "";
                        html += cIdx === 0 ? `<th class="qb-row-label">${val}</th>` : `<td>${val}</td>`;
                    }
                    html += `</tr>`;
                });
                html += `</table></div>`;
                out.push(html);
                i = j;
                continue;
            }
        }
        out.push(lines[i]);
        i++;
    }
    return out.join("\n");
}

function inferExamGroupedTableHeaders(contextBefore, commonUnit, intervals) {
    const ctx = String(contextBefore || "").slice(-260).toLowerCase();
    let row1 = "Nhóm";
    if (/chiều cao/.test(ctx)) {
        const unit = /\bcm\b/.test(ctx) ? " ($\\text{cm}$)" : (/\bm\b/.test(ctx) ? " ($\\text{m}$)" : "");
        row1 = "Chiều cao" + unit;
    } else if (/cân nặng/.test(ctx)) {
        const hasKgInIntervals = intervals.some(iv => /kg/i.test(iv));
        const unit = (!hasKgInIntervals && /\b(kg|kilôgam|kilogram)\b/i.test(ctx)) ? " ($\\text{kg}$)" : "";
        row1 = "Cân nặng" + unit;
    } else if (/tuổi/.test(ctx)) {
        row1 = /khoảng tuổi/.test(ctx) ? "Khoảng tuổi" : "Nhóm tuổi";
    } else if (/thời gian/.test(ctx)) {
        const hasUnitInIntervals = intervals.some(iv => /(phút|giờ)/i.test(iv));
        let unit = "";
        if (!hasUnitInIntervals) {
            if (/phút/.test(ctx)) unit = " (phút)";
            else if (/giờ/.test(ctx)) unit = " (giờ)";
        }
        row1 = "Thời gian" + unit;
    } else if (/chi phí|tiền/.test(ctx)) {
        const unit = /triệu đồng/.test(ctx) ? " (triệu đồng)" : (/nghìn đồng/.test(ctx) ? " (nghìn đồng)" : "");
        row1 = "Chi phí" + unit;
    } else if (/quãng đường/.test(ctx)) {
        const unit = /\bkm\b/.test(ctx) ? " ($\\text{km}$)" : "";
        row1 = "Quãng đường" + unit;
    } else if (/điểm/.test(ctx)) {
        row1 = "Điểm";
    } else if (/thu nhập|lương/.test(ctx)) {
        row1 = "Thu nhập";
    } else if (/nhiệt độ/.test(ctx)) {
        row1 = "Nhiệt độ";
    }

    let row2 = "Tần số";
    if (commonUnit) {
        const capUnit = commonUnit.trim();
        row2 = /^số\s/i.test(capUnit) ? capUnit : `Số ${capUnit}`;
    } else if (/bé trai|bé gái|trẻ/.test(ctx)) {
        row2 = /bé trai/.test(ctx) ? "Số bé trai" : "Số trẻ";
    } else if (/học sinh/.test(ctx)) {
        row2 = "Số học sinh";
    } else if (/học viên/.test(ctx)) {
        row2 = "Số học viên";
    } else if (/giáo viên/.test(ctx)) {
        row2 = "Số giáo viên";
    } else if (/người/.test(ctx)) {
        row2 = "Số người";
    }
    return { row1, row2 };
}

function extractExamCommonValueUnit(rawValues) {
    if (!rawValues || rawValues.length < 2) return { cleanValues: rawValues, unit: "" };
    const splitItems = rawValues.map(v => {
        const s = String(v || "").trim().replace(/[.,;]+$/, "");
        const m = s.match(/^(\$?[^$\s]+\$?)\s+([a-zA-ZÀ-ỹ][a-zA-ZÀ-ỹ\s]{0,24})$/);
        if (m) return { val: m[1].trim(), unit: m[2].trim() };
        return { val: s, unit: "" };
    });
    const units = splitItems.map(x => x.unit).filter(Boolean);
    if (units.length >= Math.max(2, Math.ceil(rawValues.length * 0.7))) {
        const firstU = units[0].toLowerCase();
        if (units.every(u => u.toLowerCase() === firstU)) {
            return { cleanValues: splitItems.map(x => x.val), unit: units[0] };
        }
    }
    return { cleanValues: rawValues.map(v => String(v || "").trim().replace(/[.,;]+$/, "")), unit: "" };
}

function convertExamGroupedBulletsToHtmlTables(text) {
    if (!text || !/[\[\(][^\]\)\r\n]+;[^\]\)\r\n]+[\]\)]/.test(text)) return text;
    const lines = String(text).split(/\r?\n/);
    const out = [];
    let i = 0;

    const parseMultiPairLine = (line) => {
        const mLine = line.match(/^\s*[-•*]\s*([^:\r\n]+?)\s*:\s*(.+)$/);
        if (!mLine) return null;
        const label = mLine[1].trim();
        const rest = mLine[2].trim();
        if (/^\$?\s*[\[\(]/.test(label)) return null;
        const pairs = [];
        const pairRe = /(\$?\s*[\[\(][^\]\)\r\n;]+;[^\]\)\r\n]+[\]\)]\s*(?:\\text\{[^{}]*\}\s*\$?|\$)?[^:\r\n;]{0,20}?)\s*:\s*([^;\r\n]+)/g;
        let pm;
        while ((pm = pairRe.exec(rest)) !== null) {
            pairs.push({
                interval: pm[1].trim(),
                val: pm[2].trim().replace(/[.,;]+$/, "")
            });
        }
        if (pairs.length < 2) return null;
        return { label, pairs };
    };

    const parseSinglePairLine = (line) => {
        const m = line.match(/^\s*[-•*]\s*(?:Nhóm\s*)?(\$?\s*[\[\(][^\]\)\r\n;]+;[^\]\)\r\n]+[\]\)]\s*(?:\\text\{[^{}]*\}\s*\$?|\$)?[^\r\n:]{0,25}?)\s*:\s*(.+?)\s*$/);
        if (!m) return null;
        return { interval: m[1].trim(), rawVal: m[2].trim() };
    };

    while (i < lines.length) {
        const firstMulti = parseMultiPairLine(lines[i]);
        if (firstMulti) {
            const multiRows = [firstMulti];
            let j = i + 1;
            while (j < lines.length) {
                const nextM = parseMultiPairLine(lines[j]);
                if (!nextM) break;
                multiRows.push(nextM);
                j++;
            }
            const firstCols = multiRows[0].pairs.map(p => p.interval);
            const sameCols = multiRows.every(r =>
                r.pairs.length === firstCols.length &&
                r.pairs.every((p, idx) => p.interval.replace(/\s+/g, "") === firstCols[idx].replace(/\s+/g, ""))
            );

            if (sameCols) {
                const { row1 } = inferExamGroupedTableHeaders(out.join("\n"), "", firstCols);
                let html = `<div class="exam-table-scroll qb-table-scroll"><table class="qb-data-table"><tr><th class="qb-row-label">${row1 === "Nhóm" ? "Nhóm / Điểm" : row1}</th>`;
                firstCols.forEach(c => { html += `<th>${c}</th>`; });
                html += `</tr>`;
                multiRows.forEach(r => {
                    html += `<tr><th class="qb-row-label">${r.label}</th>`;
                    r.pairs.forEach(p => { html += `<td>${p.val}</td>`; });
                    html += `</tr>`;
                });
                html += `</table></div>`;
                out.push(html);
            } else {
                multiRows.forEach(r => {
                    let html = `<div class="qb-table-caption">${r.label}</div><div class="exam-table-scroll qb-table-scroll"><table class="qb-data-table"><tr><th class="qb-row-label">Nhóm</th>`;
                    r.pairs.forEach(p => { html += `<th>${p.interval}</th>`; });
                    html += `</tr><tr><th class="qb-row-label">Tần số</th>`;
                    r.pairs.forEach(p => { html += `<td>${p.val}</td>`; });
                    html += `</tr></table></div>`;
                    out.push(html);
                });
            }
            i = j;
            continue;
        }

        const firstSingle = parseSinglePairLine(lines[i]);
        if (firstSingle) {
            const items = [firstSingle];
            let j = i + 1;
            while (j < lines.length) {
                const nextS = parseSinglePairLine(lines[j]);
                if (!nextS) break;
                items.push(nextS);
                j++;
            }
            if (items.length >= 2) {
                const intervals = items.map(x => x.interval);
                const { cleanValues, unit } = extractExamCommonValueUnit(items.map(x => x.rawVal));
                const { row1, row2 } = inferExamGroupedTableHeaders(out.join("\n"), unit, intervals);

                let html = `<div class="exam-table-scroll qb-table-scroll"><table class="qb-data-table"><tr><th class="qb-row-label">${row1}</th>`;
                intervals.forEach(iv => { html += `<th>${iv}</th>`; });
                html += `</tr><tr><th class="qb-row-label">${row2}</th>`;
                cleanValues.forEach(v => { html += `<td>${v}</td>`; });
                html += `</tr></table></div>`;
                out.push(html);
                i = j;
                continue;
            }
        }

        out.push(lines[i]);
        i++;
    }
    return out.join("\n");
}

function normalizeExistingExamTableBlock(rawBlock) {
    if (!rawBlock || /class\s*=\s*["'][^"']*tf-table/i.test(rawBlock)) return rawBlock;
    // Loại bỏ xuống dòng giữa các thẻ HTML của bảng để white-space: pre-line không tạo khoảng trắng/ngắt dòng ảo
    let tbl = String(rawBlock).replace(/>\s*[\r\n]+\s*</g, "><").trim();
    if (!/class\s*=\s*["'][^"']*qb-data-table/i.test(tbl)) {
        if (/<table[^>]*\bclass\s*=\s*["']/i.test(tbl)) {
            tbl = tbl.replace(/(<table[^>]*\bclass\s*=\s*["'])([^"']*)/i, "$1qb-data-table $2");
        } else {
            tbl = tbl.replace(/<table\b/i, '<table class="qb-data-table"');
        }
    }
    if (!/class\s*=\s*["'][^"']*(?:qb-table-scroll|exam-table-scroll)/i.test(tbl)) {
        tbl = `<div class="exam-table-scroll qb-table-scroll">${tbl}</div>`;
    } else if (!/class\s*=\s*["'][^"']*exam-table-scroll/i.test(tbl)) {
        tbl = tbl.replace(/(class\s*=\s*["'][^"']*)qb-table-scroll/i, "$1exam-table-scroll qb-table-scroll");
    }
    return tbl;
}

function convertExamTablesToHtml(text) {
    if (!text) return "";
    let s = String(text);

    const existingTables = [];
    s = s.replace(/<div[^>]*class=["'][^"']*(?:qb-table-scroll|exam-table-scroll)[^"']*["'][^>]*>\s*<table[\s\S]*?<\/table>\s*<\/div>|<table[\s\S]*?<\/table>/gi, (m) => {
        const tok = `__EXM_EXISTING_TBL_${existingTables.length}__`;
        existingTables.push(normalizeExistingExamTableBlock(m));
        return tok;
    });

    s = convertExamLatexTabularToHtmlTable(s);
    s = convertExamLatexArrayStatTableToHtml(s);
    s = convertExamMarkdownTablesToHtml(s);
    s = convertExamGroupedBulletsToHtmlTables(s);

    return s.replace(/__EXM_EXISTING_TBL_(\d+)__/g, (_, i) => existingTables[Number(i)] || "");
}

function formatExamBoldMarkdownOutsideMath(str) {
    if (!str || !str.includes("**")) return str;
    const tokens = [];
    let s = String(str).replace(/\$\$[\s\S]*?\$\$|\$[^$\r\n]*?\$/g, (m) => {
        const tok = `__EXM_BOLDMATH_${tokens.length}__`;
        tokens.push(m);
        return tok;
    });
    s = s.replace(/\*\*([^*\r\n]+)\*\*/g, "<b>$1</b>");
    return s.replace(/__EXM_BOLDMATH_(\d+)__/g, (_, i) => tokens[Number(i)] || "");
}

function formatExamInlineHtml(text) {
    if (!text) return "";
    ensureExamTableStylesInDOM();
    const str = String(text);
    const mayHaveTable = str.includes("<table") || str.includes("|") || /\\begin\{(?:tabular|array|center)\}/i.test(str) || /[\[\(][^\]\)\r\n]+;[^\]\)\r\n]+[\]\)]/.test(str);
    if (!mayHaveTable && !str.includes("**")) return str;

    let out = convertExamTablesToHtml(str);
    out = formatExamBoldMarkdownOutsideMath(out);
    out = out.replace(/\\begin\{center\}/gi, '<div class="exam-center-wrap">');
    out = out.replace(/\\end\{center\}/gi, "</div>");
    return out;
}

function formatQuestionText(text) {
    if (!text) return "";
    ensureExamTableStylesInDOM();

    // 1. Dựng và chuẩn hóa mọi dạng bảng (HTML <table>, \begin{tabular}, \begin{array} thống kê, Markdown |...|, Mẫu ghép nhóm)
    let prepared = convertExamTablesToHtml(String(text));

    // 2. Bảo vệ toàn bộ khối bảng để xử lý center, **bold** và comment // không làm hỏng HTML bảng
    const tableBlocks = [];
    prepared = prepared.replace(/<div[^>]*class=["'][^"']*(?:qb-table-scroll|exam-table-scroll)[^"']*["'][^>]*>\s*<table[\s\S]*?<\/table>\s*<\/div>|<table[\s\S]*?<\/table>|<div[^>]*class=["'][^"']*qb-table-caption[^"']*["'][^>]*>[\s\S]*?<\/div>/gi, (m) => {
        const tok = `__EXAM_PROTECTED_TBL_${tableBlocks.length}__`;
        tableBlocks.push(m);
        return tok;
    });

    // 3. Chuyển **in đậm** ngoài công thức toán và chuẩn hóa \begin{center}
    prepared = formatExamBoldMarkdownOutsideMath(prepared);
    let formatted = prepared.replace(/\\begin\{center\}/gi, '<div class="exam-center-wrap">');
    formatted = formatted.replace(/\\end\{center\}/gi, "</div>");

    // 4. Làm nổi bật comment // (không đụng tới bảng đã được bảo vệ)
    formatted = formatted.replace(/(^|[^:])\/\/\s*([^\r\n<]+)/g, function(match, prefix, content) {
        return prefix + '<span style="color: #78350f; font-weight: 800;">// ' + content.trim() + "</span>";
    });

    // 5. Loại bỏ 1 dấu xuống dòng sát mép trên/dưới khối bảng để white-space: pre-line không tạo khoảng trắng thừa
    formatted = formatted
        .replace(/\r?\n\s*(?=(?:__EXAM_PROTECTED_TBL_\d+__|<div class="exam-center-wrap">))/g, "")
        .replace(/(?:__EXAM_PROTECTED_TBL_\d+__|<\/div>)\s*\r?\n/g, (m) => m.replace(/\r?\n/g, ""));

    // 6. Trả lại các khối bảng hoàn chỉnh
    return formatted.replace(/__EXAM_PROTECTED_TBL_(\d+)__/g, (_, i) => tableBlocks[Number(i)] || "");
}

function escapeRenderJsArg(val) {
    return String(val ?? "").replace(/\\/g, "\\\\").replace(/'/g, "\\'");
}

function scrollToSection(partId) {
    const target = document.getElementById(partId);
    if (target) {
        const headerOffset = window.innerWidth <= 640 ? 72 : 82;
        const elementPosition = target.getBoundingClientRect().top;
        const offsetPosition = elementPosition + window.pageYOffset - headerOffset;
        window.scrollTo({ top: offsetPosition, behavior: "smooth" });
    }
}

function renderQuizLayout(questions, imageMap) { 
    ensureExamTableStylesInDOM();
    const container = document.getElementById('dynamic-questions-container'); 
    if (!container) return;
    container.innerHTML = ''; 
    
    if (typeof synchronizeExamQuestionsAndImages === 'function') {
        questions = synchronizeExamQuestionsAndImages(questions, imageMap);
    }

    const p1List = questions.filter(q => q.type === "multiple_choice" && !isPart4Question(q)); 
    const p2List = questions.filter(q => q.type === "true_false" && !isPart4Question(q)); 
    const p3List = questions.filter(q => (q.type === "short_answer") && !isPart4Question(q)); 
    const p4List = questions.filter(q => isPart4Question(q)); 
    
    totalQuestionsCount = questions.length; 
    let displayIndex = 1; 
    let html = ""; 
    const isAdminMode = typeof checkIsAdminPreviewMode === 'function' && checkIsAdminPreviewMode();
    const letters = ["A", "B", "C", "D"];

    window.SECURE_VAULT = window.SECURE_VAULT || {};
    window.SECURE_VAULT.answers = window.SECURE_VAULT.answers || {};
    window.SECURE_VAULT.explanations = window.SECURE_VAULT.explanations || {};
    window.SECURE_VAULT.questionData = window.SECURE_VAULT.questionData || {};

    function buildAdminImageUploader(q, qIdx) {
        if (!isAdminMode) return "";
        const imgKey = q.imageKey || `img_q_${q.id}`;
        const safeQId = escapeRenderJsArg(q.id);
        const safeImgKey = escapeRenderJsArg(imgKey);
        const currentImg = (typeof getEffectiveImageUrl === 'function') ? getEffectiveImageUrl(q, imageMap) : (q.imageUrl || "");

        const hasOriginalImg = Boolean(
            (currentImg && currentImg.trim() !== "") ||
            (q.imageKey && String(q.imageKey).trim() !== "") ||
            (q.imageUrl && String(q.imageUrl).trim() !== "")
        );
        const hasActiveImg = Boolean(currentImg && currentImg.trim() !== "");

        return `
        <div class="admin-img-uploader-zone" id="zone-q-${q.id}" tabindex="0" title="Click vào đây và bấm Ctrl+V để dán ảnh chụp màn hình từ Snipping Tool">
            <div class="admin-uploader-btn-group">
                <button type="button" class="btn-admin-paste-img" onclick="triggerPastePrompt('${safeQId}', '${safeImgKey}')">
                    📋 Dán ảnh (Ctrl+V)
                </button>
                <button type="button" class="btn-admin-file-img" onclick="document.getElementById('input-file-q-${safeQId}').click()">
                    📁 Chọn tệp
                </button>
                <button type="button" class="btn-admin-del-img" id="btn-del-img-${q.id}" onclick="deleteQuestionImage('${safeQId}', '${safeImgKey}', ${qIdx})" style="${hasActiveImg ? 'display:inline-flex;' : 'display:none;'}">
                    🗑️ Xóa ảnh
                </button>
                <input type="file" id="input-file-q-${q.id}" accept="image/*" style="display:none;" onchange="handleAdminFileSelected(this, '${safeQId}', '${safeImgKey}', ${qIdx})">
                
                ${hasOriginalImg ? `
                <span class="admin-badge-has-img" id="badge-has-img-${q.id}">
                    🔴 [CÂU NÀY CÓ ẢNH / HÌNH VẼ MINH HỌA]
                </span>` : `
                <span class="admin-badge-has-img" id="badge-has-img-${q.id}" style="display:none;">
                    🔴 [CÂU NÀY CÓ ẢNH / HÌNH VẼ MINH HỌA]
                </span>`}
                
                <span class="admin-uploader-hint">💡 Cắt bằng Snipping Tool rồi bấm chuột vào đây ấn <b>Ctrl + V</b></span>
            </div>
            <span class="admin-uploader-status" id="img-status-${q.id}"></span>
        </div>`;
    }

    function buildPart4RowHtml(qId) {
        const safeQId = escapeRenderJsArg(qId);
        return `
        <div class="part4-row-container"> 
            <div class="part4-left-col"> 
                <input type="text" class="short-input-box" id="q${qId}-input" placeholder="Nhập đáp số của bạn..." oninput="onShortInputChange('${safeQId}')"> 
            </div> 
            <div class="part4-right-col"> 
                <div style="display:flex; gap:6px; flex-wrap:wrap; width:100%;">
                    <button type="button" class="btn-photo-trigger" style="background:linear-gradient(135deg, #0284c7 0%, #0369a1 100%); flex:1;" onclick="triggerExamRoomDriveUpload('${safeQId}')" title="Chụp hoặc chọn ảnh bài làm tự luận để lưu thẳng vào Google Drive 5TB"> 
                        📷 Chụp ảnh nộp Drive
                    </button> 
                    <button type="button" class="btn-photo-trigger" style="background:#f1f5f9; color:#475569; border:1px solid #cbd5e1; width:auto; padding:9px 10px;" onclick="toggleSubPadlet('${safeQId}')" title="Hoặc nộp qua Padlet dự phòng"> 
                        ▾
                    </button>
                </div>
                <span id="drive-upload-status-${qId}" class="drive-up-status" style="display:none; font-size:11.5px; font-weight:800; margin-top:4px;"></span>
                <div id="sub-padlet-dropdown-${qId}" class="sub-padlet-dropdown"> 
                    <div style="font-size:11px; font-weight:800; color:#64748b; padding-bottom:4px; border-bottom:1px solid #f1f5f9;">PADLET DỰ PHÒNG:</div>
                    <a href="https://padlet.com/obahoan29/11a-nop-tu-luan-padlet-160926-s023me0a6si1mqhqpnb4" target="_blank" rel="noopener noreferrer" class="btn-padlet-opt" onclick="trackPadletClick('${safeQId}')"> 
                        📌 11A nộp padlet 
                    </a> 
                    <a href="https://padlet.com/obahoan29/11c-nop-tu-luan-padlet-160926-s023me1v17byc9z8qj13" target="_blank" rel="noopener noreferrer" class="btn-padlet-opt" onclick="trackPadletClick('${safeQId}')"> 
                        📌 11C nộp Padlet 
                    </a> 
                    <a href="https://padlet.com/obahoan29/10p-nop-tu-luan-tu-05-09-2026-s023mdx0qopg0az79ix0" target="_blank" rel="noopener noreferrer" class="btn-padlet-opt" onclick="trackPadletClick('${safeQId}')"> 
                        📌 10P nộp Padlet 
                    </a> 
                    <a href="https://padlet.com/obahoan42/nop-tu-luan-11e-padlet-s024j7r2sdb80rqmahq7" target="_blank" rel="noopener noreferrer" class="btn-padlet-opt" onclick="trackPadletClick('${safeQId}')"> 
                        📌 11E chụp tự luận Padlet 
                    </a> 
                </div> 
            </div> 
        </div>`;
    }

    const globalDriveUploadBanner = `
        <div style="margin-bottom: 15px; background: linear-gradient(135deg, #f0fdf4 0%, #dcfce7 100%); border: 1.5px solid #86efac; border-radius: 14px; padding: 11px 15px; display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 10px; box-shadow: 0 2px 8px rgba(22, 163, 74, 0.1);">
            <div style="display: flex; align-items: center; gap: 10px;">
                <span style="font-size: 24px;">📁</span>
                <div>
                    <b style="color: #166534; font-size: 13.5px; display: block;">Nộp bài làm tự luận / Giấy nháp vào Google Drive 5TB</b>
                    <span style="font-size: 11.5px; color: #475569; font-weight: 600;">Toàn bộ ảnh chụp sẽ được lưu thẳng vào thư mục của đề này trên Google Drive của Thầy</span>
                </div>
            </div>
            <button type="button" class="btn-tuluan-modal-trigger" style="padding: 7px 15px; font-size: 12px; background: linear-gradient(135deg, #16a34a, #15803d); border-color: #22c55e;" onclick="triggerExamRoomDriveUpload('chung')">
                📷 Chụp ảnh nộp Drive
            </button>
        </div>
    `;

    // PHẦN 1: TRẮC NGHIỆM ABCD
    if (p1List.length > 0) { 
        html += `<div class="exam-section-banner" id="exam-section-p1"><div class="section-icon">📑</div><div class="section-text"><h3>PHẦN 1. TRẮC NGHIỆM NHIỀU PHƯƠNG ÁN LỰA CHỌN</h3><p>Chọn duy nhất 01 phương án đúng trong các phương án A, B, C, D</p></div></div>`; 
        p1List.forEach((q, qIdx) => { 
            window.SECURE_VAULT.questionData[q.id] = q; 
            const safeQId = escapeRenderJsArg(q.id);
            
            if (typeof resolveMcqCorrectLetter === 'function') {
                window.SECURE_VAULT.answers[`q${q.id}`] = resolveMcqCorrectLetter(q);
            } else {
                let resolvedCorrect = undefined;
                if (q.correct !== undefined) resolvedCorrect = q.correct;
                else if (q.answer !== undefined) resolvedCorrect = q.answer;
                else if (q.dapan !== undefined) resolvedCorrect = q.dapan;

                if (typeof resolvedCorrect === 'number') {
                    window.SECURE_VAULT.answers[`q${q.id}`] = letters[resolvedCorrect] || "A";
                } else if (typeof resolvedCorrect === 'string') {
                    const tr = resolvedCorrect.trim().toUpperCase();
                    if (/^[0-3]$/.test(tr)) window.SECURE_VAULT.answers[`q${q.id}`] = letters[parseInt(tr, 10)] || "A";
                    else window.SECURE_VAULT.answers[`q${q.id}`] = tr.charAt(0) || "A";
                } else if (!window.SECURE_VAULT.answers[`q${q.id}`]) {
                    window.SECURE_VAULT.answers[`q${q.id}`] = "A";
                }
            }

            if (q.explanation) window.SECURE_VAULT.explanations[`q${q.id}`] = q.explanation;

            const imgUrl = (typeof getEffectiveImageUrl === 'function') ? getEffectiveImageUrl(q, imageMap) : (q.imageUrl || "");
            const imgHTML = (typeof buildImgHtml === 'function') ? buildImgHtml(imgUrl, q.id) : ""; 
            const uploaderHTML = buildAdminImageUploader(q, qIdx);

            html += `<div class="question-card" id="q-card-${q.id}" data-qid="${q.id}" data-imgkey="${q.imageKey || ''}" data-qidx="${qIdx}"> 
                <div class="q-header"><div class="q-num-badge">${displayIndex}</div><div class="q-content-text">${formatQuestionText(q.question)}</div></div> 
                ${uploaderHTML}
                ${imgHTML} 
                <div class="options-list grid-2"> ${(q.options || []).map((opt, oIdx) => { const L = letters[oIdx] || String.fromCharCode(65 + oIdx); return `<label class="opt-label" id="opt-box-${q.id}-${L}" onclick="selectOption('${safeQId}', '${L}')"> <input type="radio" name="q${q.id}" value="${L}" onchange="selectOption('${safeQId}', '${L}')"> <span class="opt-circle">${L}</span> <span class="opt-text">${formatExamInlineHtml(opt)}</span> </label>`; }).join('')} </div> 
            </div>`; 
            displayIndex++; 
        }); 
    } 

    // PHẦN 2: TRẮC NGHIỆM ĐÚNG SAI
    if (p2List.length > 0) { 
        html += `<div class="exam-section-banner" id="exam-section-p2" style="background: linear-gradient(135deg, #7c3aed, #4f46e5);"><div class="section-icon">⚖️</div><div class="section-text"><h3>PHẦN 2. TRẮC NGHIỆM ĐÚNG SAI</h3><p>Thí sinh chọn Đúng hoặc Sai cho từng mệnh đề a), b), c), d)</p></div></div>`; 
        p2List.forEach((q, qIdx) => { 
            window.SECURE_VAULT.questionData[q.id] = q; 
            const imgUrl = (typeof getEffectiveImageUrl === 'function') ? getEffectiveImageUrl(q, imageMap) : (q.imageUrl || "");
            const imgHTML = (typeof buildImgHtml === 'function') ? buildImgHtml(imgUrl, q.id) : ""; 
            const uploaderHTML = buildAdminImageUploader(q, p1List.length + qIdx);

            let rows = ""; 
            (q.statements || []).forEach((st) => { 
                const subKey = `q${q.id}_${st.id}`; 
                const safeSubKey = escapeRenderJsArg(subKey);
                
                if (typeof resolveTfStatementCorrect === 'function') {
                    window.SECURE_VAULT.answers[subKey] = resolveTfStatementCorrect(st);
                } else {
                    let stVal = undefined;
                    if (st.correct !== undefined) stVal = st.correct;
                    else if (st.answer !== undefined) stVal = st.answer;
                    else if (st.dapan !== undefined) stVal = st.dapan;

                    if (stVal !== undefined) {
                        const sv = String(stVal).trim().toLowerCase();
                        window.SECURE_VAULT.answers[subKey] = (stVal === true || stVal === 1 || sv === 'đúng' || sv === 'dung' || sv === 'true' || sv === '1' || sv === 'd') ? "Đúng" : "Sai";
                    } else if (!window.SECURE_VAULT.answers[subKey]) {
                        window.SECURE_VAULT.answers[subKey] = "Đúng";
                    }
                }
                
                rows += `<tr><td><b>${st.id})</b> ${formatExamInlineHtml(st.statement)}</td> <td width="70" align="center"><input type="radio" name="${subKey}" value="Đúng" onchange="onStatementChange('${safeSubKey}')"></td> <td width="70" align="center"><input type="radio" name="${subKey}" value="Sai" onchange="onStatementChange('${safeSubKey}')"></td></tr>`; 
            }); 
            if (q.explanation) {
                window.SECURE_VAULT.explanations[`q${q.id}`] = q.explanation;
            }
            html += `<div class="question-card" id="q-card-${q.id}" data-qid="${q.id}" data-imgkey="${q.imageKey || ''}" data-qidx="${p1List.length + qIdx}"> 
                <div class="q-header"><div class="q-num-badge" style="background: linear-gradient(135deg, #7c3aed, #6d28d9);">${displayIndex}</div><div class="q-content-text">${formatQuestionText(q.question)}</div></div> 
                ${uploaderHTML}
                ${imgHTML} 
                <div class="tf-table-box"> <table class="tf-table"><thead><tr><th>Mệnh đề</th><th>Đúng</th><th>Sai</th></tr></thead><tbody>${rows}</tbody></table> </div> 
            </div>`; 
            displayIndex++; 
        }); 
    } 

    // PHẦN 3: TRẢ LỜI NGẮN
    if (p3List.length > 0) { 
        html += `<div class="exam-section-banner" id="exam-section-p3" style="background: linear-gradient(135deg, #0d9488, #059669);"><div class="section-icon">✍️</div><div class="section-text"><h3>PHẦN 3. TRẢ LỜI NGẮN</h3><p>Nhập đáp số chính xác vào ô trống</p></div></div>`; 
        p3List.forEach((q, qIdx) => { 
            window.SECURE_VAULT.questionData[q.id] = q; 
            const safeQId = escapeRenderJsArg(q.id);
            
            let resolvedAns = undefined;
            if (q.correctAnswer !== undefined) resolvedAns = q.correctAnswer;
            else if (q.correct !== undefined) resolvedAns = q.correct;
            else if (q.answer !== undefined) resolvedAns = q.answer;
            else if (q.dapan !== undefined) resolvedAns = q.dapan;

            if (resolvedAns !== undefined && resolvedAns !== null) {
                window.SECURE_VAULT.answers[`q${q.id}`] = String(resolvedAns).trim();
            } else if (!window.SECURE_VAULT.answers[`q${q.id}`]) {
                window.SECURE_VAULT.answers[`q${q.id}`] = "0";
            }

            if (q.explanation) {
                window.SECURE_VAULT.explanations[`q${q.id}`] = q.explanation;
            }
            const imgUrl = (typeof getEffectiveImageUrl === 'function') ? getEffectiveImageUrl(q, imageMap) : (q.imageUrl || "");
            const imgHTML = (typeof buildImgHtml === 'function') ? buildImgHtml(imgUrl, q.id) : ""; 
            const uploaderHTML = buildAdminImageUploader(q, p1List.length + p2List.length + qIdx);

            html += `
            <div class="question-card" id="q-card-${q.id}" data-qid="${q.id}" data-imgkey="${q.imageKey || ''}" data-qidx="${p1List.length + p2List.length + qIdx}"> 
                <div class="q-header"><div class="q-num-badge" style="background: linear-gradient(135deg, #0d9488, #059669);">${displayIndex}</div><div class="q-content-text">${formatQuestionText(q.question)}</div></div> 
                ${uploaderHTML}
                ${imgHTML} 
                <div class="part4-row-container">
                    <div class="part4-left-col" style="flex:1;">
                        <input type="text" class="short-input-box" id="q${q.id}-input" placeholder="Nhập đáp số của bạn..." oninput="onShortInputChange('${safeQId}')">
                    </div>
                </div>
            </div>`; 
            displayIndex++; 
        }); 
    } 

    // PHẦN 4: TỰ LUẬN ĐIỀN ĐÁP ÁN NGẮN & NỘP DRIVE
    if (p4List.length > 0) { 
        html += `<div class="exam-section-banner" id="exam-section-p4" style="background: linear-gradient(135deg, #ea580c, #c2410c); margin-top: 20px;"> 
            <div class="section-icon">📝</div> 
            <div class="section-text"> 
                <h3>PHẦN IV. CÂU TỰ LUẬN ĐIỀN ĐÁP ÁN NGẮN</h3> 
                <p>Điền đáp số VÀ chụp ảnh bài làm tự luận nộp trực tiếp vào Google Drive 5TB của Thầy</p> 
            </div> 
        </div>`; 
        p4List.forEach((q, qIdx) => { 
            window.SECURE_VAULT.questionData[q.id] = q; 
            
            let resolvedAns = undefined;
            if (q.correctAnswer !== undefined) resolvedAns = q.correctAnswer;
            else if (q.correct !== undefined) resolvedAns = q.correct;
            else if (q.answer !== undefined) resolvedAns = q.answer;
            else if (q.dapan !== undefined) resolvedAns = q.dapan;

            if (resolvedAns !== undefined && resolvedAns !== null) {
                window.SECURE_VAULT.answers[`q${q.id}`] = String(resolvedAns).trim();
            } else if (!window.SECURE_VAULT.answers[`q${q.id}`]) {
                window.SECURE_VAULT.answers[`q${q.id}`] = "0";
            }

            if (q.explanation) {
                window.SECURE_VAULT.explanations[`q${q.id}`] = q.explanation;
            }
            const imgUrl = (typeof getEffectiveImageUrl === 'function') ? getEffectiveImageUrl(q, imageMap) : (q.imageUrl || "");
            const imgHTML = (typeof buildImgHtml === 'function') ? buildImgHtml(imgUrl, q.id) : ""; 
            const uploaderHTML = buildAdminImageUploader(q, p1List.length + p2List.length + p3List.length + qIdx);

            html += `
            <div class="question-card" id="q-card-${q.id}" data-qid="${q.id}" data-imgkey="${q.imageKey || ''}" data-qidx="${p1List.length + p2List.length + p3List.length + qIdx}"> 
                <div class="q-header"> 
                    <div class="q-num-badge" style="background: linear-gradient(135deg, #ea580c, #c2410c);">${displayIndex}</div> 
                    <div class="q-content-text">${formatQuestionText(q.question)}</div> 
                </div> 
                ${uploaderHTML}
                ${imgHTML} 
                ${buildPart4RowHtml(q.id)}
            </div>`; 
            displayIndex++; 
        }); 
    } 

    container.innerHTML = globalDriveUploadBanner + html; 
    
    renderQuestionPalette(questions); 
    setupScrollObserver(); 
    if (typeof updateProgress === 'function') updateProgress(); 

    if (typeof window !== "undefined" && window.innerWidth <= 768) {
        if (typeof requestAnimationFrame === "function") {
            requestAnimationFrame(fitExamTablesToMobileContainer);
        } else {
            fitExamTablesToMobileContainer();
        }
        setTimeout(fitExamTablesToMobileContainer, 300);
        setTimeout(fitExamTablesToMobileContainer, 1200);
    }

    if (isAdminMode && typeof setupAdminClipboardPasteListener === 'function') {
        setupAdminClipboardPasteListener();
    }
}

function renderQuestionPalette(questions) { 
    const container = document.getElementById('q-nav-scroll-container'); 
    if (!container) return; 
    
    const p1List = questions.filter(q => q.type === "multiple_choice" && !isPart4Question(q)); 
    const p2List = questions.filter(q => q.type === "true_false" && !isPart4Question(q)); 
    const p3List = questions.filter(q => (q.type === "short_answer") && !isPart4Question(q)); 
    const p4List = questions.filter(q => isPart4Question(q)); 

    let html = ""; 
    let globalIdx = 1;

    // PHẦN 1
    if (p1List.length > 0) {
        html += `<div class="q-part-badge" onclick="scrollToSection('exam-section-p1')" title="Cuộn tới Phần I">Phần I</div>`;
        p1List.forEach(q => {
            const safeQId = escapeRenderJsArg(q.id);
            html += `<div class="q-circle part-1" id="q-nav-btn-${q.id}" onclick="scrollToQuestion('${safeQId}')" title="Câu ${globalIdx}">${globalIdx}</div>`;
            globalIdx++;
        });
    }

    // PHẦN 2
    if (p2List.length > 0) {
        html += `<div class="q-part-badge" onclick="scrollToSection('exam-section-p2')" title="Cuộn tới Phần II">Phần II</div>`;
        p2List.forEach(q => {
            const safeQId = escapeRenderJsArg(q.id);
            html += `<div class="q-circle part-2" id="q-nav-btn-${q.id}" onclick="scrollToQuestion('${safeQId}')" title="Câu ${globalIdx}">${globalIdx}</div>`;
            globalIdx++;
        });
    }

    // PHẦN 3
    if (p3List.length > 0) {
        html += `<div class="q-part-badge" onclick="scrollToSection('exam-section-p3')" title="Cuộn tới Phần III">Phần III</div>`;
        p3List.forEach(q => {
            const safeQId = escapeRenderJsArg(q.id);
            html += `<div class="q-circle part-3" id="q-nav-btn-${q.id}" onclick="scrollToQuestion('${safeQId}')" title="Câu ${globalIdx}">${globalIdx}</div>`;
            globalIdx++;
        });
    }

    // PHẦN 4
    if (p4List.length > 0) {
        html += `<div class="q-part-badge" onclick="scrollToSection('exam-section-p4')" title="Cuộn tới Phần IV">Phần IV</div>`;
        p4List.forEach(q => {
            const safeQId = escapeRenderJsArg(q.id);
            html += `<div class="q-circle part-4" id="q-nav-btn-${q.id}" onclick="scrollToQuestion('${safeQId}')" title="Câu ${globalIdx}">${globalIdx}</div>`;
            globalIdx++;
        });
    }

    container.innerHTML = html; 
}

function scrollQPalette(offset) { 
    const container = document.getElementById("q-nav-scroll-container"); 
    if (container) container.scrollBy({ left: offset, behavior: 'smooth' }); 
}

function scrollToQuestion(qId) { 
    const target = document.getElementById(`q-card-${qId}`); 
    if (target) { 
        const headerOffset = window.innerWidth <= 640 ? 72 : 82; 
        const elementPosition = target.getBoundingClientRect().top; 
        const offsetPosition = elementPosition + window.pageYOffset - headerOffset; 
        window.scrollTo({ top: offsetPosition, behavior: "smooth" }); 
        highlightActiveCircle(qId); 
    } 
}

function highlightActiveCircle(qId) { 
    const idStr = String(qId);
    if (String(currentActiveQId) === idStr) return; 
    if (currentActiveQId) { 
        const prev = document.getElementById(`q-nav-btn-${currentActiveQId}`); 
        if (prev) prev.classList.remove('active'); 
    } 
    currentActiveQId = idStr; 
    const curr = document.getElementById(`q-nav-btn-${idStr}`); 
    if (curr) { 
        curr.classList.add('active'); 
        const scrollContainer = document.getElementById("q-nav-scroll-container");
        if (scrollContainer) {
            const containerWidth = scrollContainer.offsetWidth;
            const btnLeft = curr.offsetLeft;
            const btnWidth = curr.offsetWidth;
            scrollContainer.scrollTo({
                left: btnLeft - (containerWidth / 2) + (btnWidth / 2),
                behavior: 'smooth'
            });
        }
    } 
}

function setupScrollObserver() { 
    if (window._qCardObserver) window._qCardObserver.disconnect();
    const options = { root: null, rootMargin: '-85px 0px -50% 0px', threshold: 0.1 }; 
    window._qCardObserver = new IntersectionObserver((entries) => { 
        let bestEntry = null;
        entries.forEach(entry => {
            if (entry.isIntersecting) { 
                if (!bestEntry || entry.intersectionRatio > bestEntry.intersectionRatio) {
                    bestEntry = entry;
                }
            } 
        }); 
        if (bestEntry && bestEntry.target) {
            const id = bestEntry.target.id.replace('q-card-', ''); 
            highlightActiveCircle(id); 
        }
    }, options); 
    document.querySelectorAll('.question-card').forEach(card => window._qCardObserver.observe(card)); 
}

window.__EXAM_RENDER_VERSION = "20261209_v6";
window.ensureExamTableStylesInDOM = ensureExamTableStylesInDOM;
window.fitExamTablesToMobileContainer = fitExamTablesToMobileContainer;
window.isPart4Question = isPart4Question;
window.scrollToSection = scrollToSection;
window.renderQuestionPalette = renderQuestionPalette;
window.renderQuizLayout = renderQuizLayout;
window.formatQuestionText = formatQuestionText;
window.formatExamInlineHtml = formatExamInlineHtml;
window.convertExamTablesToHtml = convertExamTablesToHtml;
