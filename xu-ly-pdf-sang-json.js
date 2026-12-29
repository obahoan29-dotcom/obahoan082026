// =============================================================================
// FILE: xu-ly-pdf-sang-json.js
// BỘ CHUYỂN ĐỔI PDF (XUẤT TỪ WORD) SANG JSON CHUẨN HỆ THỐNG OBAHOAN
// HỖ TRỢ: GHÉP TOÁN THEO TỌA ĐỘ, TÁCH PHẦN I-IV, TỰ ĐỘNG KHỚP BẢNG ĐÁP ÁN & LỜI GIẢI
// =============================================================================

(function () {
    const MATH_CHAR_MAP = {
        "≠": "\\ne ", "≤": "\\le ", "≥": "\\ge ", "∈": "\\in ", "∉": "\\notin ",
        "∞": "\\infty ", "×": "\\times ", "÷": "\\div ", "±": "\\pm ", "≈": "\\approx ",
        "⇒": "\\Rightarrow ", "⇔": "\\Leftrightarrow ", "→": "\\to ", "∀": "\\forall ",
        "∃": "\\exists ", "∆": "\\Delta ", "π": "\\pi ", "α": "\\alpha ", "β": "\\beta ",
        "γ": "\\gamma ", "θ": "\\theta ", "φ": "\\varphi ", "ω": "\\omega ", "°": "^\\circ "
    };

    function cleanMathSymbolsAndVectors(rawLine) {
        let s = String(rawLine || "");
        // Làm sạch ký tự mũi tên vectơ rời của font Wingdings/Symbol trong PDF xuất từ Word
        s = s.replace(/([A-Za-z][A-Za-z0-9']{0,3})\s*[]+/g, (_, sym) => {
            return sym.length >= 2 ? `\\overrightarrow{${sym}}` : `\\vec{${sym}}`;
        });
        s = s.replace(/[]+/g, "");
        for (const [ch, tex] of Object.entries(MATH_CHAR_MAP)) {
            if (s.includes(ch)) s = s.split(ch).join(" " + tex);
        }
        return s.replace(/\s+/g, " ").trim();
    }

    function wrapInlineMathSafe(text) {
        let s = cleanMathSymbolsAndVectors(text);
        if (!s || /\$/.test(s)) return s;
        // Chỉ bọc các cụm toán rõ ràng (phương trình, chỉ số mũ/dưới, phân số, vectơ, khoảng/tập hợp)
        s = s.replace(/(\\(?:vec|overrightarrow|frac|sqrt|ne|le|ge|in|notin|infty|Delta|pi|alpha|beta|gamma|Rightarrow|Leftrightarrow|to)\{?[A-Za-z0-9;.,+\-*/=^_{}() ]*\}?)/g, "$$$1$$");
        s = s.replace(/\b([a-zA-Z])\s*\(\s*([a-zA-Z0-9,;.\-+]+)\s*\)\s*=\s*([^\s,;]+)/g, "$$$1($2) = $3$$");
        s = s.replace(/\$\s*\$/g, " ");
        return s;
    }

    function extractPageLinesByCoords(pageRec) {
        const items = pageRec.textItems || [];
        if (!items.length) return [];

        const rawTokens = [];
        for (let i = 0; i < items.length; i++) {
            const it = items[i];
            const str = String(it.str || "");
            if (!str.trim()) continue;
            const tr = it.transform || [1, 0, 0, 1, 0, 0];
            const x = tr[4];
            const y = tr[5]; // PDF y tăng từ dưới lên trên
            const h = Math.max(6, Math.abs(tr[3]) || Math.abs(it.height) || 11);
            const w = Math.max(1, it.width || str.length * h * 0.45);
            rawTokens.push({ str, x, y, h, w });
        }

        // Sắp xếp từ trên xuống dưới (y giảm dần), trái sang phải (x tăng dần)
        rawTokens.sort((a, b) => (b.y - a.y) || (a.x - b.x));

        const lines = [];
        for (let i = 0; i < rawTokens.length; i++) {
            const tok = rawTokens[i];
            let targetLine = null;
            for (let j = lines.length - 1; j >= Math.max(0, lines.length - 4); j--) {
                const ln = lines[j];
                if (Math.abs(ln.baseY - tok.y) <= Math.max(4.5, ln.baseH * 0.42)) {
                    targetLine = ln;
                    break;
                }
            }
            if (!targetLine) {
                targetLine = { baseY: tok.y, baseH: tok.h, tokens: [tok] };
                lines.push(targetLine);
            } else {
                targetLine.tokens.push(tok);
            }
        }

        const outLines = [];
        for (let i = 0; i < lines.length; i++) {
            const ln = lines[i];
            ln.tokens.sort((a, b) => a.x - b.x);
            let lineStr = "";
            let prevEnd = null;
            for (let k = 0; k < ln.tokens.length; k++) {
                const t = ln.tokens[k];
                let txt = t.str;
                // Phục hồi chỉ số trên / dưới trong cùng dòng
                if (t.h < ln.baseH * 0.78) {
                    const dy = t.y - ln.baseY;
                    if (dy > ln.baseH * 0.22 && /^[A-Za-z0-9+\-]+$/.test(txt.trim())) {
                        txt = `^{${txt.trim()}}`;
                    } else if (dy < -ln.baseH * 0.16 && /^[A-Za-z0-9+\-]+$/.test(txt.trim())) {
                        txt = `_{${txt.trim()}}`;
                    }
                }
                if (prevEnd !== null && t.x - prevEnd > Math.max(2.2, ln.baseH * 0.18) && !lineStr.endsWith(" ")) {
                    lineStr += " ";
                }
                lineStr += txt;
                prevEnd = t.x + t.w;
            }
            const cleaned = lineStr.replace(/\s+/g, " ").trim();
            if (!cleaned) continue;
            // Bỏ dòng chân trang dạng "Trang 1/5"
            if (/^Trang\s+\d+\s*\/\s*\d+$/i.test(cleaned)) continue;
            outLines.push({ text: cleaned, pageNum: pageRec.pageNum, y: ln.baseY });
        }
        return outLines;
    }

    function splitInlineChoices(blockText) {
        // Hỗ trợ tách cả A. ... B. ... C. ... D. ... trên cùng 1 dòng hoặc nhiều dòng
        const normalized = String(blockText || "").replace(/\s+(?=[ABCD]\.\s)/g, "\n");
        const mA = normalized.search(/(?:^|\n)\s*A\.\s*/);
        if (mA === -1) return { stem: blockText.trim(), options: null };

        const stem = normalized.slice(0, mA).trim();
        const optZone = normalized.slice(mA);
        const options = ["", "", "", ""];
        const re = /(?:^|\n)\s*([ABCD])\.\s*([\s\S]*?)(?=(?:\n\s*[ABCD]\.\s*)|$)/g;
        let m, count = 0;
        while ((m = re.exec(optZone)) !== null) {
            const idx = ["A", "B", "C", "D"].indexOf(m[1]);
            if (idx !== -1) {
                options[idx] = wrapInlineMathSafe(m[2].trim());
                count++;
            }
        }
        if (count >= 2) return { stem: wrapInlineMathSafe(stem), options };
        return { stem: wrapInlineMathSafe(blockText.trim()), options: null };
    }

    function splitTrueFalseStatements(blockText) {
        const normalized = String(blockText || "").replace(/\s+(?=[abcd]\)\s)/g, "\n");
        const mA = normalized.search(/(?:^|\n)\s*a\)\s*/);
        if (mA === -1) return { stem: wrapInlineMathSafe(blockText.trim()), statements: null };

        const stem = normalized.slice(0, mA).trim();
        const stZone = normalized.slice(mA);
        const statements = [];
        const re = /(?:^|\n)\s*([abcd])\)\s*([\s\S]*?)(?=(?:\n\s*[abcd]\)\s*)|$)/g;
        let m;
        while ((m = re.exec(stZone)) !== null) {
            statements.push({
                id: m[1].toLowerCase(),
                statement: wrapInlineMathSafe(m[2].trim()),
                correct: true
            });
        }
        return { stem: wrapInlineMathSafe(stem), statements: statements.length ? statements : null };
    }

    function parseAnswerTableSection(lines) {
        const p1Map = {}, p2Map = {}, p3Map = {};
        let curPart = 0;
        let pendingNums = [];

        for (let i = 0; i < lines.length; i++) {
            const t = lines[i].text.trim();
            if (/PHẦN\s*I\b/i.test(t) && !/PHẦN\s*II/i.test(t) && !/PHẦN\s*III/i.test(t)) { curPart = 1; pendingNums = []; continue; }
            if (/PHẦN\s*II\b/i.test(t) && !/PHẦN\s*III/i.test(t)) { curPart = 2; pendingNums = []; continue; }
            if (/PHẦN\s*III\b/i.test(t)) { curPart = 3; pendingNums = []; continue; }

            if (curPart === 1) {
                if (/^Câu\s+[\d\s]+$/i.test(t)) {
                    pendingNums = t.match(/\d+/g).map(Number);
                } else if (/^Đáp án\s+/i.test(t) && pendingNums.length) {
                    const letters = t.replace(/^Đáp án\s*/i, "").trim().split(/\s+/);
                    pendingNums.forEach((qNum, idx) => {
                        if (letters[idx] && /^[ABCD]$/i.test(letters[idx])) {
                            p1Map[qNum] = ["A", "B", "C", "D"].indexOf(letters[idx].toUpperCase());
                        }
                    });
                    pendingNums = [];
                }
            } else if (curPart === 2) {
                const mRow = t.match(/^(\d+)\s+((?:(?:Đúng|Sai|Đ|S)\s*){2,4})$/i);
                if (mRow) {
                    const qNum = parseInt(mRow[1], 10);
                    const vals = mRow[2].trim().split(/\s+/).map(x => /^đ/i.test(x));
                    p2Map[qNum] = vals;
                }
            } else if (curPart === 3) {
                if (/^Câu\s+[\d\s]+$/i.test(t)) {
                    pendingNums = t.match(/\d+/g).map(Number);
                } else if (/^Đáp án\s+/i.test(t) && pendingNums.length) {
                    const vals = t.replace(/^Đáp án\s*/i, "").replace(/−/g, "-").trim().split(/\s+/);
                    pendingNums.forEach((qNum, idx) => {
                        if (vals[idx] !== undefined) p3Map[qNum] = vals[idx];
                    });
                    pendingNums = [];
                }
            }
        }
        return { p1Map, p2Map, p3Map };
    }

    function parseDetailedSolutionSection(lines) {
        const expMap = {}; // key = `${part}_${qNum}` -> { answer, tfAnswers, explanation }
        let curPart = 1;
        let curQ = null;
        let buf = [];

        const flush = () => {
            if (!curQ) return;
            const text = buf.join("\n").trim();
            const key = `${curQ.part}_${curQ.num}`;
            const entry = { explanation: wrapInlineMathSafe(text), correctIdx: null, tf: null, shortAns: null };

            if (curQ.part === 1) {
                const mC = text.match(/Chọn\s*([ABCD])\b/i);
                if (mC) entry.correctIdx = ["A", "B", "C", "D"].indexOf(mC[1].toUpperCase());
            } else if (curQ.part === 2) {
                const tf = {};
                const reTf = /(?:^|\n)\s*([abcd])\)\s*(Đúng|Sai)/gi;
                let mt;
                while ((mt = reTf.exec(text)) !== null) {
                    tf[mt[1].toLowerCase()] = /^đ/i.test(mt[2]);
                }
                if (Object.keys(tf).length) entry.tf = tf;
            } else if (curQ.part === 3) {
                const mS = text.match(/Đáp án\s*:\s*([^\n.]+(?:\.[0-9]+)?)/i);
                if (mS) entry.shortAns = mS[1].replace(/−/g, "-").trim().replace(/\.$/, "");
            }
            expMap[key] = entry;
            buf = [];
        };

        for (let i = 0; i < lines.length; i++) {
            const t = lines[i].text;
            if (/^PHẦN\s*I\b/i.test(t) && !/PHẦN\s*II/i.test(t) && !/PHẦN\s*III/i.test(t)) { flush(); curPart = 1; curQ = null; continue; }
            if (/^PHẦN\s*II\b/i.test(t) && !/PHẦN\s*III/i.test(t)) { flush(); curPart = 2; curQ = null; continue; }
            if (/^PHẦN\s*III\b/i.test(t)) { flush(); curPart = 3; curQ = null; continue; }
            if (/^PHẦN\s*IV\b/i.test(t)) { flush(); curPart = 4; curQ = null; continue; }

            const mQ = t.match(/^Câu\s+(\d+)\s*[\.:]?\s*(.*)$/i);
            if (mQ) {
                flush();
                curQ = { part: curPart, num: parseInt(mQ[1], 10) };
                if (mQ[2]) buf.push(mQ[2]);
                continue;
            }
            if (curQ) buf.push(t);
        }
        flush();
        return expMap;
    }

    function convertPdfDocsToExam(pdfDocs, opts = {}) {
        const allLines = [];
        (pdfDocs || []).forEach(doc => {
            (doc.pages || []).forEach(rec => {
                const pLines = extractPageLinesByCoords(rec);
                pLines.forEach(l => allLines.push(l));
            });
        });

        // Tách vùng Đề thi / Bảng đáp án / Lời giải chi tiết
        let ansTableIdx = allLines.findIndex(l => /^BẢNG\s*ĐÁP\s*ÁN/i.test(l.text));
        let solIdx = allLines.findIndex(l => /^(ĐÁP\s*ÁN\s*VÀ\s*LỜI\s*GIẢI|LỜI\s*GIẢI\s*CHI\s*TIẾT|HƯỚNG\s*DẪN\s*GIẢI)/i.test(l.text));

        let examEnd = allLines.length;
        if (ansTableIdx !== -1) examEnd = Math.min(examEnd, ansTableIdx);
        if (solIdx !== -1) examEnd = Math.min(examEnd, solIdx);

        const examLines = allLines.slice(0, examEnd);
        const ansTableLines = ansTableIdx !== -1
            ? allLines.slice(ansTableIdx + 1, solIdx > ansTableIdx ? solIdx : allLines.length)
            : [];
        const solLines = solIdx !== -1 ? allLines.slice(solIdx + 1) : [];

        // Trích xuất tiêu đề, mã đề, thời gian
        const headText = examLines.slice(0, 18).map(l => l.text).join("\n");
        const mMaDe = headText.match(/Mã\s*đề\s*[:\s]*([A-Za-z0-9]+)/i);
        const mTime = headText.match(/Thời\s*gian\s*làm\s*bài\s*[:\s]*(\d+)\s*phút/i);
        const titleLine = examLines.slice(0, 10).find(l => /(KIỂM TRA|ĐỀ THI|KHẢO SÁT|GIỮA HỌC KỲ|CUỐI HỌC KỲ|ÔN TẬP)/i.test(l.text));
        const subLine = examLines.slice(0, 10).find(l => /MÔN\s+TOÁN/i.test(l.text));

        const title = [titleLine ? titleLine.text : "", subLine ? subLine.text : ""].filter(Boolean).join(" - ")
            || (pdfDocs[0] ? pdfDocs[0].fileName.replace(/\.pdf$/i, "") : "ĐỀ THI PDF");

        // Tách từng câu hỏi từ examLines
        const questions = [];
        let curPart = 1;
        let curItem = null;

        const flushQuestion = () => {
            if (!curItem) return;
            const rawBody = curItem.lines.join("\n").trim();
            const qObj = {
                id: questions.length + 1,
                part: curItem.part,
                level: "nb",
                question: "",
                explanation: "",
                pdfPage: curItem.pageNum,
                _localNum: curItem.num
            };

            if (curItem.part === 1) {
                const { stem, options } = splitInlineChoices(rawBody);
                qObj.question = stem;
                qObj.options = options || ["A", "B", "C", "D"];
                qObj.correct = 0;
            } else if (curItem.part === 2) {
                const { stem, statements } = splitTrueFalseStatements(rawBody);
                qObj.type = "true_false";
                qObj.question = stem;
                qObj.statements = statements || [
                    { id: "a", statement: "", correct: true },
                    { id: "b", statement: "", correct: false },
                    { id: "c", statement: "", correct: true },
                    { id: "d", statement: "", correct: false }
                ];
            } else if (curItem.part === 3) {
                qObj.type = "short_answer";
                qObj.question = wrapInlineMathSafe(rawBody);
                qObj.correctAnswer = "";
            } else {
                qObj.type = "essay";
                qObj.question = wrapInlineMathSafe(rawBody);
                qObj.correctAnswer = "";
            }
            questions.push(qObj);
            curItem = null;
        };

        for (let i = 0; i < examLines.length; i++) {
            const l = examLines[i];
            const t = l.text;
            if (/^PHẦN\s*I\b/i.test(t) && !/PHẦN\s*II/i.test(t) && !/PHẦN\s*III/i.test(t)) { flushQuestion(); curPart = 1; continue; }
            if (/^PHẦN\s*II\b/i.test(t) && !/PHẦN\s*III/i.test(t)) { flushQuestion(); curPart = 2; continue; }
            if (/^PHẦN\s*III\b/i.test(t)) { flushQuestion(); curPart = 3; continue; }
            if (/^PHẦN\s*IV\b/i.test(t)) { flushQuestion(); curPart = 4; continue; }
            if (/^[-]+\s*HẾT\s*[-]+$/i.test(t) || /^-\s*(Học sinh không được|Cán bộ coi)/i.test(t)) { flushQuestion(); break; }

            const mQ = t.match(/^Câu\s+(\d+)\s*[\.:]\s*(.*)$/i);
            if (mQ) {
                flushQuestion();
                curItem = { part: curPart, num: parseInt(mQ[1], 10), pageNum: l.pageNum, lines: [] };
                if (mQ[2]) curItem.lines.push(mQ[2]);
                continue;
            }
            if (curItem) curItem.lines.push(t);
        }
        flushQuestion();

        // Ghép Bảng đáp án & Lời giải chi tiết
        const tableAns = parseAnswerTableSection(ansTableLines);
        const solMap = parseDetailedSolutionSection(solLines);
        let matchedAnswers = 0;

        questions.forEach(q => {
            const k = `${q.part}_${q._localNum}`;
            const sol = solMap[k];
            if (sol && sol.explanation) q.explanation = sol.explanation;

            if (q.part === 1) {
                if (tableAns.p1Map[q._localNum] !== undefined) { q.correct = tableAns.p1Map[q._localNum]; matchedAnswers++; }
                else if (sol && sol.correctIdx !== null && sol.correctIdx >= 0) { q.correct = sol.correctIdx; matchedAnswers++; }
            } else if (q.part === 2) {
                const arr = tableAns.p2Map[q._localNum];
                if (arr && q.statements) {
                    q.statements.forEach((st, idx) => { if (arr[idx] !== undefined) st.correct = arr[idx]; });
                    matchedAnswers++;
                } else if (sol && sol.tf && q.statements) {
                    q.statements.forEach(st => { if (sol.tf[st.id] !== undefined) st.correct = sol.tf[st.id]; });
                    matchedAnswers++;
                }
            } else if (q.part === 3) {
                if (tableAns.p3Map[q._localNum] !== undefined) { q.correctAnswer = tableAns.p3Map[q._localNum]; matchedAnswers++; }
                else if (sol && sol.shortAns !== null) { q.correctAnswer = sol.shortAns; matchedAnswers++; }
            }
            delete q._localNum;
        });

        const examObj = {
            title: title.slice(0, 140),
            maDe: mMaDe ? mMaDe[1] : "101",
            timeLimitMinutes: mTime ? parseInt(mTime[1], 10) : 90,
            images: {},
            questions
        };

        return { examObj, stats: { matchedAnswers, totalQuestions: questions.length } };
    }

    window.PdfToJsonConverter = { convertPdfDocsToExam };
})();