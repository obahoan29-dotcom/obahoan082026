// =============================================================================
// FILE: xu-ly-word-sang-json.js
// BỘ CHUYỂN ĐỔI WORD (.DOCX) SANG JSON CHUẨN OBAHOAN
// HỖ TRỢ: WORD EQUATION (OMML), MATHTYPE OLE (MTEF), COPY ẢNH GỐC WORD/MEDIA,
// BẢNG BIỂU HTML, TỰ NHẬN DIỆN ĐÁP ÁN ĐỎ / GẠCH CHÂN / HIGHLIGHT / BẢNG ĐÁP ÁN
// =============================================================================

(function () {
    function escH(s) { return String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }
    function escA(s) { return escH(s).replace(/"/g, "&quot;").replace(/'/g, "&#39;"); }

    // =========================================================================
    // 1. BỘ DỊCH WORD EQUATION (OMML -> LATEX)
    // =========================================================================
    const UNICODE_MATH_MAP = {
        "≠": "\\ne ", "≤": "\\le ", "≥": "\\ge ", "∈": "\\in ", "∉": "\\notin ",
        "∞": "\\infty ", "×": "\\times ", "÷": "\\div ", "±": "\\pm ", "∓": "\\mp ",
        "≈": "\\approx ", "⇒": "\\Rightarrow ", "⇔": "\\Leftrightarrow ", "→": "\\to ",
        "∀": "\\forall ", "∃": "\\exists ", "∆": "\\Delta ", "π": "\\pi ",
        "α": "\\alpha ", "β": "\\beta ", "γ": "\\gamma ", "θ": "\\theta ",
        "φ": "\\varphi ", "ω": "\\omega ", "⋅": "\\cdot ", "·": "\\cdot ",
        "∪": "\\cup ", "∩": "\\cap ", "⊂": "\\subset ", "∅": "\\emptyset "
    };

    function mapMathTextChars(txt) {
        let out = String(txt || "");
        for (const [k, v] of Object.entries(UNICODE_MATH_MAP)) {
            if (out.includes(k)) out = out.split(k).join(" " + v);
        }
        return out;
    }

    function getDirectChildByLocal(el, localName) {
        if (!el || !el.childNodes) return null;
        for (let i = 0; i < el.childNodes.length; i++) {
            const c = el.childNodes[i];
            if (c.nodeType === 1 && c.localName === localName) return c;
        }
        return null;
    }

    function getDirectChildrenByLocal(el, localName) {
        const res = [];
        if (!el || !el.childNodes) return res;
        for (let i = 0; i < el.childNodes.length; i++) {
            const c = el.childNodes[i];
            if (c.nodeType === 1 && c.localName === localName) res.push(c);
        }
        return res;
    }

    function getOmmlAttrVal(prNode, childName) {
        const ch = getDirectChildByLocal(prNode, childName);
        if (!ch) return "";
        return ch.getAttribute("m:val") || ch.getAttribute("w:val") || ch.getAttribute("val") || "";
    }

    function ommlNodeToLatex(node) {
        if (!node) return "";
        if (node.nodeType === 3) return mapMathTextChars(node.nodeValue || "");
        if (node.nodeType !== 1) return "";
        const name = node.localName;

        if (name === "oMathPara" || name === "oMath" || name === "e" || name === "num" || name === "den" || name === "sup" || name === "sub" || name === "deg" || name === "lim" || name === "fName") {
            let s = "";
            for (let i = 0; i < node.childNodes.length; i++) s += ommlNodeToLatex(node.childNodes[i]);
            return s;
        }
        if (name === "r") {
            const tNodes = node.getElementsByTagNameNS("*", "t");
            let s = "";
            for (let i = 0; i < tNodes.length; i++) s += tNodes[i].textContent || "";
            return mapMathTextChars(s);
        }
        if (name === "f") {
            const num = ommlNodeToLatex(getDirectChildByLocal(node, "num"));
            const den = ommlNodeToLatex(getDirectChildByLocal(node, "den"));
            return `\\frac{${num.trim()}}{${den.trim()}}`;
        }
        if (name === "rad") {
            const deg = ommlNodeToLatex(getDirectChildByLocal(node, "deg")).trim();
            const e = ommlNodeToLatex(getDirectChildByLocal(node, "e")).trim();
            return deg ? `\\sqrt[${deg}]{${e}}` : `\\sqrt{${e}}`;
        }
        if (name === "sSup") {
            const e = ommlNodeToLatex(getDirectChildByLocal(node, "e")).trim();
            const sup = ommlNodeToLatex(getDirectChildByLocal(node, "sup")).trim();
            return `${e}^{${sup}}`;
        }
        if (name === "sSub") {
            const e = ommlNodeToLatex(getDirectChildByLocal(node, "e")).trim();
            const sub = ommlNodeToLatex(getDirectChildByLocal(node, "sub")).trim();
            return `${e}_{${sub}}`;
        }
        if (name === "sSubSup") {
            const e = ommlNodeToLatex(getDirectChildByLocal(node, "e")).trim();
            const sub = ommlNodeToLatex(getDirectChildByLocal(node, "sub")).trim();
            const sup = ommlNodeToLatex(getDirectChildByLocal(node, "sup")).trim();
            return `${e}_{${sub}}^{${sup}}`;
        }
        if (name === "nary") {
            const pr = getDirectChildByLocal(node, "naryPr");
            const chr = getOmmlAttrVal(pr, "chr") || "∫";
            const sub = ommlNodeToLatex(getDirectChildByLocal(node, "sub")).trim();
            const sup = ommlNodeToLatex(getDirectChildByLocal(node, "sup")).trim();
            const e = ommlNodeToLatex(getDirectChildByLocal(node, "e")).trim();
            let op = "\\int";
            if (chr === "∑") op = "\\sum";
            else if (chr === "∏") op = "\\prod";
            return `${op}${sub ? `_{${sub}}` : ""}${sup ? `^{${sup}}` : ""} ${e}`;
        }
        if (name === "d") {
            const pr = getDirectChildByLocal(node, "dPr");
            const beg = getOmmlAttrVal(pr, "begChr") || "(";
            const end = getOmmlAttrVal(pr, "endChr") || ")";
            const eNodes = getDirectChildrenByLocal(node, "e");
            if (eNodes.length === 1 && getDirectChildByLocal(eNodes[0], "eqArr") && beg === "{") {
                const rows = getDirectChildrenByLocal(getDirectChildByLocal(eNodes[0], "eqArr"), "e").map(r => ommlNodeToLatex(r).trim());
                return `\\begin{cases} ${rows.join(" \\\\ ")} \\end{cases}`;
            }
            const inner = eNodes.map(en => ommlNodeToLatex(en).trim()).join(", ");
            const lDelim = beg === "{" ? "\\{" : beg;
            const rDelim = end === "}" ? "\\}" : (end === "" ? "." : end);
            return `\\left${lDelim}${inner}\\right${rDelim}`;
        }
        if (name === "eqArr") {
            const rows = getDirectChildrenByLocal(node, "e").map(r => ommlNodeToLatex(r).trim());
            return rows.join(" \\\\ ");
        }
        if (name === "m") {
            const rows = getDirectChildrenByLocal(node, "mr").map(mr =>
                getDirectChildrenByLocal(mr, "e").map(e => ommlNodeToLatex(e).trim()).join(" & ")
            );
            return `\\begin{pmatrix} ${rows.join(" \\\\ ")} \\end{pmatrix}`;
        }
        if (name === "acc") {
            const pr = getDirectChildByLocal(node, "accPr");
            const chr = getOmmlAttrVal(pr, "chr") || "^";
            const e = ommlNodeToLatex(getDirectChildByLocal(node, "e")).trim();
            if (chr.includes("\u20D7") || chr === "→") return e.length >= 2 ? `\\overrightarrow{${e}}` : `\\vec{${e}}`;
            if (chr === "ˆ" || chr === "^") return `\\widehat{${e}}`;
            return `\\overline{${e}}`;
        }
        if (name === "bar") {
            const e = ommlNodeToLatex(getDirectChildByLocal(node, "e")).trim();
            return `\\overline{${e}}`;
        }
        if (name === "limLow") {
            const e = ommlNodeToLatex(getDirectChildByLocal(node, "e")).trim();
            const lim = ommlNodeToLatex(getDirectChildByLocal(node, "lim")).trim();
            return `${e === "lim" ? "\\lim" : e}_{${lim}}`;
        }
        if (name === "func") {
            const fn = ommlNodeToLatex(getDirectChildByLocal(node, "fName")).trim();
            const e = ommlNodeToLatex(getDirectChildByLocal(node, "e")).trim();
            const stdFns = ["sin", "cos", "tan", "cot", "lim", "log", "ln"];
            const texFn = stdFns.includes(fn) ? `\\${fn}` : fn;
            return `${texFn} ${e}`;
        }
        let fallback = "";
        for (let i = 0; i < node.childNodes.length; i++) fallback += ommlNodeToLatex(node.childNodes[i]);
        return fallback;
    }

    // =========================================================================
    // 2. BỘ GIẢI MÃ MATHTYPE OLE (CFB + MTEF v3/v5 -> LATEX)
    // =========================================================================
    function extractEquationNativeFromOle(bytes) {
        try {
            if (!bytes || bytes.length < 512) return null;
            const sig = [0xD0, 0xCF, 0x11, 0xE0, 0xA1, 0xB1, 0x1A, 0xE1];
            for (let i = 0; i < 8; i++) if (bytes[i] !== sig[i]) return null;

            const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
            const secShift = dv.getUint16(30, true);
            const secSize = 1 << secShift;
            const miniSecSize = 1 << dv.getUint16(32, true);
            const firstDirSec = dv.getInt32(48, true);
            const miniCutoff = dv.getUint32(56, true);
            const firstMiniFatSec = dv.getInt32(60, true);

            const secOffset = (s) => (s + 1) * secSize;
            const fat = [];
            for (let i = 0; i < 109; i++) {
                const fSec = dv.getInt32(76 + i * 4, true);
                if (fSec < 0) break;
                const off = secOffset(fSec);
                for (let j = 0; j < secSize / 4 && off + j * 4 + 4 <= bytes.length; j++) {
                    fat.push(dv.getInt32(off + j * 4, true));
                }
            }

            const readChain = (startSec, maxLen) => {
                const chunks = [];
                let s = startSec, guard = 0;
                while (s >= 0 && s < fat.length && guard++ < 2000) {
                    const off = secOffset(s);
                    if (off + secSize <= bytes.length) chunks.push(bytes.subarray(off, off + secSize));
                    s = fat[s];
                }
                const out = new Uint8Array(chunks.reduce((a, c) => a + c.length, 0));
                let pos = 0;
                chunks.forEach(c => { out.set(c, pos); pos += c.length; });
                return maxLen !== undefined ? out.subarray(0, maxLen) : out;
            };

            const dirBytes = readChain(firstDirSec);
            const dirView = new DataView(dirBytes.buffer, dirBytes.byteOffset, dirBytes.byteLength);
            let rootEntry = null, eqEntry = null;

            for (let off = 0; off + 128 <= dirBytes.length; off += 128) {
                const nameLen = dirView.getUint16(off + 64, true);
                if (nameLen < 2 || nameLen > 64) continue;
                let nm = "";
                for (let k = 0; k < nameLen - 2; k += 2) nm += String.fromCharCode(dirView.getUint16(off + k, true));
                const type = dirBytes[off + 66];
                const startSec = dirView.getInt32(off + 116, true);
                const size = dirView.getUint32(off + 120, true);
                if (type === 5) rootEntry = { startSec, size };
                if (nm.toLowerCase() === "equation native") { eqEntry = { startSec, size }; break; }
            }
            if (!eqEntry || eqEntry.size <= 28) return null;

            if (eqEntry.size < miniCutoff && rootEntry && firstMiniFatSec >= 0) {
                const miniStream = readChain(rootEntry.startSec, rootEntry.size);
                const miniFatBytes = readChain(firstMiniFatSec);
                const mfView = new DataView(miniFatBytes.buffer, miniFatBytes.byteOffset, miniFatBytes.byteLength);
                const miniFat = [];
                for (let i = 0; i + 4 <= miniFatBytes.length; i += 4) miniFat.push(mfView.getInt32(i, true));
                const out = new Uint8Array(eqEntry.size);
                let s = eqEntry.startSec, written = 0, guard = 0;
                while (s >= 0 && written < eqEntry.size && guard++ < 2000) {
                    const take = Math.min(miniSecSize, eqEntry.size - written);
                    const off = s * miniSecSize;
                    if (off + take <= miniStream.length) out.set(miniStream.subarray(off, off + take), written);
                    written += take;
                    s = miniFat[s];
                }
                return out;
            }
            return readChain(eqEntry.startSec, eqEntry.size);
        } catch (e) {
            return null;
        }
    }

    function decodeMtefStreamToLatex(eqBytes) {
        if (!eqBytes || eqBytes.length < 34) return "";
        const cbHdr = eqBytes[0] | (eqBytes[1] << 8);
        const start = (cbHdr >= 20 && cbHdr < eqBytes.length - 6) ? cbHdr : 28;
        const mtefVer = eqBytes[start];
        if (mtefVer < 3 || mtefVer > 6) return "";

        let p = start + 5; // bỏ qua 5 byte header MTEF (ver, plat, prod, ver, sub)
        if (mtefVer >= 5) {
            while (p < eqBytes.length && eqBytes[p] !== 0) p++;
            p++;
        }

        const charToLatex = (code) => {
            if (code >= 0x20 && code <= 0x7E) return String.fromCharCode(code);
            if (code === 0x2260) return "\\ne ";
            if (code === 0x2264) return "\\le ";
            if (code === 0x2265) return "\\ge ";
            if (code === 0x2208) return "\\in ";
            if (code === 0x2209) return "\\notin ";
            if (code === 0x221E) return "\\infty ";
            if (code === 0x00D7) return "\\times ";
            if (code === 0x00B1) return "\\pm ";
            if (code === 0x03C0) return "\\pi ";
            if (code === 0x03B1) return "\\alpha ";
            if (code === 0x03B2) return "\\beta ";
            if (code === 0x03B3) return "\\gamma ";
            if (code === 0x0394) return "\\Delta ";
            return "";
        };

        let guard = 0;
        const readNullTerm = () => { while (p < eqBytes.length && eqBytes[p] !== 0) p++; p++; };

        const parseSlot = (stopAtEnd = true) => {
            let out = "";
            while (p < eqBytes.length && guard++ < 15000) {
                const rec = eqBytes[p++];
                if (rec === 0) { if (stopAtEnd) break; continue; } // END
                if (rec === 1) { // LINE
                    const opts = eqBytes[p++];
                    if (opts & 0x01) p += 2; // nudge
                    if (opts & 0x04) p += 2; // line spacing
                    if (opts & 0x08) { /* ruler */ }
                    if (!(opts & 0x02)) out += parseSlot(true);
                } else if (rec === 2) { // CHAR
                    const opts = eqBytes[p++];
                    if (opts & 0x01) p += 2; // nudge
                    p++; // typeface
                    const code = eqBytes[p] | (eqBytes[p + 1] << 8);
                    p += 2;
                    let ch = charToLatex(code);
                    if (opts & 0x02) parseSlot(true); // embells
                    out += ch;
                } else if (rec === 3) { // TMPL
                    const opts = eqBytes[p++];
                    if (opts & 0x01) p += 2;
                    const sel = eqBytes[p++];
                    const var1 = eqBytes[p++];
                    let var2 = 0;
                    if (var1 & 0x80) var2 = eqBytes[p++];
                    p++; // template options
                    const slots = [];
                    // đọc các slot con đến END của TMPL nếu cần
                    if (sel === 11) { // tmFRACT
                        const num = parseSlot(true), den = parseSlot(true);
                        parseSlot(true); // END tmpl
                        out += `\\frac{${num.trim()}}{${den.trim()}}`;
                    } else if (sel === 10) { // tmROOT
                        const main = parseSlot(true), deg = parseSlot(true);
                        parseSlot(true);
                        out += deg.trim() ? `\\sqrt[${deg.trim()}]{${main.trim()}}` : `\\sqrt{${main.trim()}}`;
                    } else if (sel === 27 || sel === 28 || sel === 29) { // SUB / SUP / SUBSUP
                        const sub = (sel === 27 || sel === 29) ? parseSlot(true) : "";
                        const sup = (sel === 28 || sel === 29) ? parseSlot(true) : "";
                        parseSlot(true);
                        if (sub) out += `_{${sub.trim()}}`;
                        if (sup) out += `^{${sup.trim()}}`;
                    } else {
                        const inner = parseSlot(true);
                        out += inner;
                    }
                } else if (rec === 4) { // PILE
                    const opts = eqBytes[p++];
                    if (opts & 0x01) p += 2;
                    p += 2; // halign, valign
                    const rows = [];
                    while (p < eqBytes.length && eqBytes[p] === 1 && guard++ < 15000) {
                        rows.push(parseSlot(true).trim());
                    }
                    if (eqBytes[p] === 0) p++;
                    out += rows.length > 1 ? `\\begin{cases} ${rows.join(" \\\\ ")} \\end{cases}` : (rows[0] || "");
                } else if (rec >= 10 && rec <= 14) {
                    continue; // SIZE presets
                } else if (rec === 8 || rec === 9) {
                    p += 2;
                } else if (rec === 17 || rec === 18 || rec === 19) {
                    if (rec === 17) { p += 2; readNullTerm(); }
                    else if (rec === 18) p += 12;
                    else readNullTerm();
                }
            }
            return out;
        };

        try {
            const res = parseSlot(false).replace(/\s+/g, " ").trim();
            return res && /[A-Za-z0-9\\]/.test(res) ? res : "";
        } catch (e) {
            return "";
        }
    }

    // =========================================================================
    // 3. GIẢI NÉN .DOCX & CHUYỂN SANG JSON + PREVIEW WORD GỐC
    // =========================================================================
    async function convertDocxFileToExam(file) {
        if (typeof window.JSZip === "undefined") {
            throw new Error("Thiếu thư viện JSZip để đọc file .docx");
        }
        const zip = await window.JSZip.loadAsync(await file.arrayBuffer());
        const docXmlStr = await zip.file("word/document.xml").async("string");
        const relsStr = zip.file("word/_rels/document.xml.rels")
            ? await zip.file("word/_rels/document.xml.rels").async("string")
            : "";

        const parser = new DOMParser();
        const docXml = parser.parseFromString(docXmlStr, "application/xml");
        const relsMap = {};
        if (relsStr) {
            const relsXml = parser.parseFromString(relsStr, "application/xml");
            const relNodes = relsXml.getElementsByTagName("Relationship");
            for (let i = 0; i < relNodes.length; i++) {
                const rId = relNodes[i].getAttribute("Id");
                const target = relNodes[i].getAttribute("Target");
                const type = relNodes[i].getAttribute("Type") || "";
                if (rId && target) relsMap[rId] = { target: target.replace(/^\/+/, ""), type };
            }
        }

        // Nạp toàn bộ ảnh thật trong word/media/*
        const mediaMap = {};
        const oleCache = {};
        const zipFiles = Object.keys(zip.files);
        for (const path of zipFiles) {
            if (/^word\/media\//i.test(path)) {
                const ext = (path.split(".").pop() || "png").toLowerCase();
                if (["png", "jpg", "jpeg", "gif", "webp"].includes(ext)) {
                    const b64 = await zip.file(path).async("base64");
                    const mime = ext === "jpg" ? "image/jpeg" : `image/${ext}`;
                    const filename = path.split("/").pop();
                    mediaMap[path] = { id: `m_${Object.keys(mediaMap).length + 1}`, path, filename, mime, base64: b64, dataUrl: `data:${mime};base64,${b64}` };
                }
            } else if (/^word\/embeddings\/.*\.bin$/i.test(path)) {
                const u8 = await zip.file(path).async("uint8array");
                const eqNative = extractEquationNativeFromOle(u8);
                oleCache[path] = eqNative ? decodeMtefStreamToLatex(eqNative) : "";
            }
        }

        let mathCount = 0;
        const body = docXml.getElementsByTagNameNS("*", "body")[0];
        const blocks = []; // { type: 'p' | 'table', text, htmlPreview, images: [media], highlightedOpts: Set }

        function isRunMarkedCorrect(rPr) {
            if (!rPr) return false;
            const u = getDirectChildByLocal(rPr, "u");
            if (u && (u.getAttribute("w:val") || u.getAttribute("val") || "single") !== "none") return true;
            const hl = getDirectChildByLocal(rPr, "highlight");
            if (hl && (hl.getAttribute("w:val") || hl.getAttribute("val") || "") !== "none") return true;
            const color = getDirectChildByLocal(rPr, "color");
            if (color) {
                const val = (color.getAttribute("w:val") || color.getAttribute("val") || "").toUpperCase();
                if (/^(FF0000|C00000|EE0000|DC2626|EF4444|E11D48)$/.test(val)) return true;
            }
            return false;
        }

        function processParagraphNode(pNode) {
            let textOut = "";
            let previewOut = "";
            const pImages = [];
            let hasMarkedHighlight = false;

            const walk = (node) => {
                if (!node || node.nodeType !== 1) return;
                const ln = node.localName;
                if (ln === "oMathPara" || ln === "oMath") {
                    const tex = ommlNodeToLatex(node).trim();
                    if (tex) {
                        mathCount++;
                        const wrapped = `$${tex}$`;
                        textOut += wrapped;
                        previewOut += escH(wrapped);
                    }
                    return;
                }
                if (ln === "object") {
                    // MathType OLE Object
                    const oleEls = node.getElementsByTagNameNS("*", "OLEObject");
                    let decodedTex = "";
                    for (let i = 0; i < oleEls.length; i++) {
                        const rId = oleEls[i].getAttribute("r:id") || oleEls[i].getAttribute("id");
                        const rel = rId && relsMap[rId];
                        if (rel) {
                            const fullPath = rel.target.startsWith("word/") ? rel.target : `word/${rel.target}`;
                            if (oleCache[fullPath]) decodedTex = oleCache[fullPath];
                        }
                    }
                    if (decodedTex) {
                        mathCount++;
                        const wrapped = `$${decodedTex}$`;
                        textOut += wrapped;
                        previewOut += escH(wrapped);
                        return;
                    }
                    // Nếu là ảnh xem trước kèm theo (png/jpg)
                    const imgDataEls = node.getElementsByTagNameNS("*", "imagedata");
                    for (let i = 0; i < imgDataEls.length; i++) {
                        const rId = imgDataEls[i].getAttribute("r:id") || imgDataEls[i].getAttribute("id");
                        const rel = rId && relsMap[rId];
                        if (rel) {
                            const fullPath = rel.target.startsWith("word/") ? rel.target : `word/${rel.target}`;
                            if (mediaMap[fullPath]) {
                                pImages.push(mediaMap[fullPath]);
                                previewOut += `<span class="word-ole-fallback">[Ảnh MathType: ${escH(mediaMap[fullPath].filename)}]</span>`;
                                return;
                            }
                        }
                    }
                    previewOut += `<span class="word-ole-fallback">[Công thức MathType OLE]</span>`;
                    return;
                }
                if (ln === "drawing" || ln === "pict") {
                    const blips = node.getElementsByTagNameNS("*", "blip");
                    for (let i = 0; i < blips.length; i++) {
                        const rId = blips[i].getAttribute("r:embed") || blips[i].getAttribute("embed");
                        const rel = rId && relsMap[rId];
                        if (rel) {
                            const fullPath = rel.target.startsWith("word/") ? rel.target : `word/${rel.target}`;
                            const m = mediaMap[fullPath];
                            if (m) {
                                pImages.push(m);
                                previewOut += `
                                    <div class="word-media-figure">
                                        <img src="${escA(m.dataUrl)}" alt="${escA(m.filename)}">
                                        <button type="button" class="word-copy-img-btn" onclick="copyWordImageToSelectedQuestion('${escA(m.id)}')">
                                            📥 Lấy ảnh này vào Câu đang chọn
                                        </button>
                                    </div>`;
                            }
                        }
                    }
                    return;
                }
                if (ln === "r") {
                    const rPr = getDirectChildByLocal(node, "rPr");
                    const marked = isRunMarkedCorrect(rPr);
                    let rTxt = "";
                    for (let i = 0; i < node.childNodes.length; i++) {
                        const ch = node.childNodes[i];
                        if (ch.nodeType !== 1) continue;
                        if (ch.localName === "t") rTxt += ch.textContent || "";
                        else if (ch.localName === "tab") rTxt += " ";
                        else if (ch.localName === "br") rTxt += "\n";
                        else walk(ch);
                    }
                    if (rTxt) {
                        if (marked && /^[ABCD][\.\)]?/i.test(rTxt.trim())) hasMarkedHighlight = rTxt.trim()[0].toUpperCase();
                        textOut += rTxt;
                        previewOut += marked ? `<span style="color:#dc2626;font-weight:800;text-decoration:underline;">${escH(rTxt)}</span>` : escH(rTxt);
                    }
                    return;
                }
                for (let i = 0; i < node.childNodes.length; i++) walk(node.childNodes[i]);
            };

            walk(pNode);
            return { type: "p", text: textOut.trim(), htmlPreview: `<div class="word-p">${previewOut}</div>`, images: pImages, markedOpt: hasMarkedHighlight };
        }

        function processTableNode(tblNode) {
            const rows = getDirectChildrenByLocal(tblNode, "tr");
            const matrix = [];
            let html = `<div class="qb-table-scroll"><table class="qb-data-table">`;
            rows.forEach((tr, rIdx) => {
                const cells = getDirectChildrenByLocal(tr, "tc");
                const rowVals = [];
                html += "<tr>";
                cells.forEach((tc, cIdx) => {
                    const ps = getDirectChildrenByLocal(tc, "p").map(p => processParagraphNode(p).text).filter(Boolean);
                    const val = ps.join(" ").trim();
                    rowVals.push(val);
                    const tag = (rIdx === 0 || cIdx === 0) ? "th" : "td";
                    html += `<${tag}${cIdx === 0 ? ' class="qb-row-label"' : ""}>${escH(val)}</${tag}>`;
                });
                html += "</tr>";
                matrix.push(rowVals);
            });
            html += `</table></div>`;
            return { type: "table", text: html, htmlPreview: html, matrix, images: [] };
        }

        if (body) {
            for (let i = 0; i < body.childNodes.length; i++) {
                const ch = body.childNodes[i];
                if (ch.nodeType !== 1) continue;
                if (ch.localName === "p") blocks.push(processParagraphNode(ch));
                else if (ch.localName === "tbl") blocks.push(processTableNode(ch));
            }
        }

        // Xây dựng câu hỏi JSON từ blocks
        const questions = [];
        const croppedMap = {};
        const imagesDict = {};
        let curPart = 1;
        let curQ = null;
        let inAnswerOrSolutionZone = false;
        const solutionLines = [];

        const flushCurQ = () => {
            if (!curQ) return;
            const rawJoined = curQ.lines.join("\n").trim();
            const qObj = { id: questions.length + 1, part: curQ.part, level: "nb", question: "", explanation: "" };

            if (curQ.part === 1) {
                const norm = rawJoined.replace(/\s+(?=[ABCD]\.\s)/g, "\n");
                const mA = norm.search(/(?:^|\n)\s*A\.\s*/);
                if (mA !== -1) {
                    qObj.question = norm.slice(0, mA).trim();
                    const opts = ["", "", "", ""];
                    const re = /(?:^|\n)\s*([ABCD])\.\s*([\s\S]*?)(?=(?:\n\s*[ABCD]\.\s*)|$)/g;
                    let m;
                    while ((m = re.exec(norm.slice(mA))) !== null) {
                        const oIdx = ["A", "B", "C", "D"].indexOf(m[1]);
                        if (oIdx !== -1) opts[oIdx] = m[2].trim();
                    }
                    qObj.options = opts;
                } else {
                    qObj.question = rawJoined;
                    qObj.options = ["A", "B", "C", "D"];
                }
                qObj.correct = curQ.markedOpt ? ["A", "B", "C", "D"].indexOf(curQ.markedOpt) : 0;
            } else if (curQ.part === 2) {
                qObj.type = "true_false";
                const norm = rawJoined.replace(/\s+(?=[abcd]\)\s)/g, "\n");
                const mA = norm.search(/(?:^|\n)\s*a\)\s*/);
                qObj.question = mA !== -1 ? norm.slice(0, mA).trim() : rawJoined;
                const sts = [];
                if (mA !== -1) {
                    const re = /(?:^|\n)\s*([abcd])\)\s*([\s\S]*?)(?=(?:\n\s*[abcd]\)\s*)|$)/g;
                    let m;
                    while ((m = re.exec(norm.slice(mA))) !== null) sts.push({ id: m[1].toLowerCase(), statement: m[2].trim(), correct: true });
                }
                qObj.statements = sts.length ? sts : [{ id: "a", statement: "", correct: true }, { id: "b", statement: "", correct: false }, { id: "c", statement: "", correct: true }, { id: "d", statement: "", correct: false }];
            } else if (curQ.part === 3) {
                qObj.type = "short_answer";
                qObj.question = rawJoined;
                qObj.correctAnswer = "";
            } else {
                qObj.type = "essay";
                qObj.question = rawJoined;
                qObj.correctAnswer = "";
            }

            if (curQ.images.length > 0) {
                const m = curQ.images[0];
                const imgKey = `img_q_auto_${qObj.id}`;
                qObj.imageKey = imgKey;
                croppedMap[imgKey] = {
                    base64: m.base64, dataUrl: m.dataUrl,
                    pdfId: "", pdfIndex: 0, pdfName: `Word (${m.filename})`,
                    pageNum: 1, anchorPageNum: 1, width: 500, height: 320,
                    uploaded: false, errMsg: "", cloudErr: "", isManual: false
                };
            }
            questions.push(qObj);
            curQ = null;
        };

        for (let i = 0; i < blocks.length; i++) {
            const b = blocks[i];
            const t = b.text;
            if (!t && b.images.length === 0) continue;

            if (/^(BẢNG\s*ĐÁP\s*ÁN|ĐÁP\s*ÁN\s*VÀ\s*LỜI\s*GIẢI|LỜI\s*GIẢI\s*CHI\s*TIẾT)/i.test(t)) {
                flushCurQ();
                inAnswerOrSolutionZone = true;
                continue;
            }
            if (inAnswerOrSolutionZone) {
                solutionLines.push(b);
                continue;
            }

            if (/^PHẦN\s*I\b/i.test(t) && !/PHẦN\s*II/i.test(t) && !/PHẦN\s*III/i.test(t)) { flushCurQ(); curPart = 1; continue; }
            if (/^PHẦN\s*II\b/i.test(t) && !/PHẦN\s*III/i.test(t)) { flushCurQ(); curPart = 2; continue; }
            if (/^PHẦN\s*III\b/i.test(t)) { flushCurQ(); curPart = 3; continue; }
            if (/^PHẦN\s*IV\b/i.test(t)) { flushCurQ(); curPart = 4; continue; }

            const mQ = t.match(/^Câu\s+(\d+)\s*[\.:]\s*([\s\S]*)$/i);
            if (mQ) {
                flushCurQ();
                curQ = { part: curPart, num: parseInt(mQ[1], 10), lines: [], images: [...b.images], markedOpt: b.markedOpt };
                if (mQ[2]) curQ.lines.push(mQ[2]);
                continue;
            }
            if (curQ) {
                if (t) curQ.lines.push(t);
                if (b.images.length) curQ.images.push(...b.images);
                if (b.markedOpt && !curQ.markedOpt) curQ.markedOpt = b.markedOpt;
            }
        }
        flushCurQ();

        // Ghép đáp án nếu file Word có Bảng đáp án / Lời giải cuối file
        solutionLines.forEach(b => {
            if (b.type === "table" && b.matrix && b.matrix.length >= 2) {
                // Nhận diện bảng đáp án dạng Câu | 1 | 2 ... / Đáp án | A | B ...
                const r0 = b.matrix[0], r1 = b.matrix[1];
                for (let c = 1; c < r0.length; c++) {
                    const qN = parseInt(r0[c], 10);
                    const ans = String(r1[c] || "").trim().toUpperCase();
                    const qTarget = questions.find(x => x.id === qN && x.part === 1);
                    if (qTarget && ["A", "B", "C", "D"].includes(ans)) qTarget.correct = ["A", "B", "C", "D"].indexOf(ans);
                }
            }
        });

        const wordPreviewHtml = blocks.map(b => b.htmlPreview).join("");
        const examObj = {
            title: file.name.replace(/\.docx$/i, ""),
            maDe: "101",
            timeLimitMinutes: 90,
            images: imagesDict,
            questions
        };

        return { examObj, wordPreviewHtml, mediaMap, croppedMap, stats: { mathCount, totalQuestions: questions.length } };
    }

    window.WordToJsonConverter = { convertDocxFileToExam };
})();