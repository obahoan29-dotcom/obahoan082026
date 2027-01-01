// =============================================================================
// FILE: auto-pdf-smart-engine.js
// LÕI THÔNG MINH ĐA PDF CHO AUTO PDF & GOOGLE AI STUDIO:
// 1. Phân tích toàn bộ từng file PDF: tự loại Header/Footer lặp lại & nhận diện trang Đáp án/Biểu điểm.
// 2. Dòng chảy liên trang (Continuous Page Flow): dừng chuẩn trước PHẦN II/III/IV và trang Lời giải.
// 3. Khớp chuỗi đa PDF (Monotonic Chain Alignment): ưu tiên đúng Trang, không cắt nhầm sang Lời giải.
// 4. Chỉ cắt ảnh cho câu thực sự cần ảnh (needsImg === true) + Gộp nhiều ảnh cạnh nhau trong cùng 1 câu.
// =============================================================================

(function (global) {
    "use strict";

    const Q_HEADER_RE = /^(?:(?:[^\wÀ-ỹ]{1,12}|[A-Za-z]{1,2})\s+)?(?:C\s*(?:[aâàáảãạ\?\^\uFFFD]|[^\w\s]{1,2}|a[\u0300-\u036f\^]?)\s*u|B\s*(?:[aàáảãạ\?\^\uFFFD]|[^\w\s]{1,2}|a[\u0300-\u036f]?)\s*i)\s*(\d{1,4})\s*(?:[:\.\)\-]|(?=\s+\S)|$)/i;
    const PART_STOP_RE = /^(?:PHẦN\s*(?:I|II|III|IV|TỰ\s*LUẬN|TRẮC\s*NGHIỆM)\b|BÀI\s*TẬP\s*TỰ\s*LUẬN|Chương\s*\d+)/i;
    const GUIDE_RE = /^(?:[^A-Za-zÀ-ỹ0-9]{0,8}\s*)?(?:Hướng\s*dẫn\s*giải|Lời\s*giải|Giải\s*chi\s*tiết|BẢNG\s*ĐÁP\s*ÁN|ĐÁP\s*ÁN\s*(?:KIỂM\s*TRA|ĐỀ|MÃ\s*ĐỀ|CHÍNH\s*THỨC)|HƯỚNG\s*DẪN\s*CHẤM|BIỂU\s*ĐIỂM)\b/i;
    const SOLUTION_PAGE_HEADER_RE = /(?:^|\s)(?:HƯỚNG\s*DẪN\s*GIẢI|LỜI\s*GIẢI\s*CHI\s*TIẾT|BẢNG\s*ĐÁP\s*ÁN|ĐÁP\s*ÁN\s*KIỂM\s*TRA|ĐÁP\s*ÁN\s*(?:VÀ|&)\s*(?:THANG|BIỂU)\s*ĐIỂM|HƯỚNG\s*DẪN\s*CHẤM|PHẦN\s*TỰ\s*LUẬN\s*MÃ\s*ĐỀ)\b/i;
    const NEW_EXAM_PAGE_RE = /(?:KIỂM\s*TRA\s*(?:GIỮA|CUỐI|ĐỊNH|THƯỜNG)|ĐỀ\s*CHÍNH\s*THỨC|ĐỀ\s*THAM\s*KHẢO|PHẦN\s*I\s*\.\s*Câu\s*trắc\s*nghiệm)/i;

    function cleanPdfLineText(str) {
        return String(str || "")
            .normalize("NFC")
            .replace(/[\u200B-\u200D\uFEFF\u00AD]/g, "")
            .replace(/\u00A0/g, " ")
            .replace(/\s+/g, " ")
            .trim();
    }

    function normalizeWords(str) {
        return String(str || "")
            .normalize("NFC")
            .replace(/<[^>]+>/g, " ")
            .replace(/\/\/[^\n]*/g, " ")
            .replace(/\\[a-zA-Z]+/g, " ")
            .toLowerCase()
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .replace(/đ/g, "d")
            .replace(/[^a-z0-9\s]/g, " ")
            .split(/\s+/)
            .filter(w => w.length >= 2);
    }

    function extractMathAndNumberTokens(str) {
        const s = String(str || "").replace(/<[^>]+>/g, " ");
        const matches = s.match(/\d+(?:[.,]\d+)?/g) || [];
        return matches.filter(x => x.length >= 1);
    }

    function wordOverlapScore(wordsA, wordsB) {
        if (!wordsA.length || !wordsB.length) return 0;
        const setB = new Set(wordsB);
        let hit = 0;
        const limit = Math.min(wordsA.length, 24);
        for (let i = 0; i < limit; i++) {
            if (setB.has(wordsA[i])) hit++;
        }
        return hit / Math.max(1, limit);
    }

    function bigramOverlapScore(wordsA, wordsB) {
        if (wordsA.length < 2 || wordsB.length < 2) return 0;
        const setB = new Set();
        for (let i = 0; i < wordsB.length - 1; i++) {
            setB.add(wordsB[i] + "_" + wordsB[i + 1]);
        }
        let hit = 0;
        const total = Math.min(wordsA.length - 1, 20);
        for (let i = 0; i < total; i++) {
            if (setB.has(wordsA[i] + "_" + wordsA[i + 1])) hit++;
        }
        return hit / Math.max(1, total);
    }

    function applyMatrixPt(m, x, y) {
        return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
    }

    function bboxFromCorners(m, x1, y1, x2, y2) {
        const pts = [
            applyMatrixPt(m, x1, y1),
            applyMatrixPt(m, x2, y1),
            applyMatrixPt(m, x1, y2),
            applyMatrixPt(m, x2, y2)
        ];
        return {
            minX: Math.min(pts[0][0], pts[1][0], pts[2][0], pts[3][0]),
            minY: Math.min(pts[0][1], pts[1][1], pts[2][1], pts[3][1]),
            maxX: Math.max(pts[0][0], pts[1][0], pts[2][0], pts[3][0]),
            maxY: Math.max(pts[0][1], pts[1][1], pts[2][1], pts[3][1])
        };
    }

    function computeConstructPathBox(OPS, args, totalM) {
        const opsArr = args[0];
        const coordsArr = args[1];

        if (opsArr && typeof opsArr.length === "number" && coordsArr && typeof coordsArr.length === "number") {
            let lx1 = Infinity, ly1 = Infinity, lx2 = -Infinity, ly2 = -Infinity;
            let cx = 0, cy = 0, ci = 0;
            const expandPt = (px, py) => {
                if (isFinite(px) && isFinite(py)) {
                    if (px < lx1) lx1 = px;
                    if (px > lx2) lx2 = px;
                    if (py < ly1) ly1 = py;
                    if (py > ly2) ly2 = py;
                }
            };
            for (let k = 0; k < opsArr.length; k++) {
                const op = opsArr[k];
                if (op === OPS.moveTo || op === OPS.lineTo) {
                    if (ci + 1 < coordsArr.length) {
                        cx = coordsArr[ci++]; cy = coordsArr[ci++];
                        expandPt(cx, cy);
                    }
                } else if (op === OPS.curveTo) {
                    if (ci + 5 < coordsArr.length) {
                        expandPt(coordsArr[ci++], coordsArr[ci++]);
                        expandPt(coordsArr[ci++], coordsArr[ci++]);
                        cx = coordsArr[ci++]; cy = coordsArr[ci++];
                        expandPt(cx, cy);
                    }
                } else if (op === OPS.curveTo2 || op === OPS.curveTo3) {
                    if (ci + 3 < coordsArr.length) {
                        expandPt(coordsArr[ci++], coordsArr[ci++]);
                        cx = coordsArr[ci++]; cy = coordsArr[ci++];
                        expandPt(cx, cy);
                    }
                } else if (op === OPS.rectangle) {
                    if (ci + 3 < coordsArr.length) {
                        const rx = coordsArr[ci++], ry = coordsArr[ci++];
                        const rw = coordsArr[ci++], rh = coordsArr[ci++];
                        expandPt(rx, ry);
                        expandPt(rx + rw, ry + rh);
                        cx = rx; cy = ry;
                    }
                }
            }
            if (isFinite(lx1) && isFinite(ly1) && isFinite(lx2) && isFinite(ly2)) {
                return bboxFromCorners(totalM, lx1, ly1, lx2, ly2);
            }
        }

        const mm = args[2];
        if (mm && mm.length >= 4 && isFinite(mm[0]) && isFinite(mm[1]) && isFinite(mm[2]) && isFinite(mm[3])) {
            return bboxFromCorners(totalM, mm[0], mm[2], mm[1], mm[3]);
        }
        return null;
    }

    function isHeaderOrFooterBox(b, pageW, pageH) {
        const bw = b.maxX - b.minX;
        const bh = b.maxY - b.minY;
        if (bw > pageW * 0.86 && bh > pageH * 0.82) return true;
        if (bw > pageW * 0.52 && bh < 14) return true;
        if (b.minY > pageH * 0.93 && bh < 105) return true;
        if (b.maxY < pageH * 0.055 && bh < 65) return true;
        return false;
    }

    function clusterBoxes(boxes, gapPx = 20) {
        const list = boxes.map(b => ({ ...b }));
        let changed = true;
        while (changed) {
            changed = false;
            for (let i = 0; i < list.length; i++) {
                for (let j = i + 1; j < list.length; j++) {
                    const a = list[i], b = list[j];
                    if ((a.minX - gapPx <= b.maxX) && (b.minX - gapPx <= a.maxX) &&
                        (a.minY - gapPx <= b.maxY) && (b.minY - gapPx <= a.maxY)) {
                        a.minX = Math.min(a.minX, b.minX);
                        a.minY = Math.min(a.minY, b.minY);
                        a.maxX = Math.max(a.maxX, b.maxX);
                        a.maxY = Math.max(a.maxY, b.maxY);
                        list.splice(j, 1);
                        changed = true;
                        break;
                    }
                }
                if (changed) break;
            }
        }
        return list;
    }

    function extractVisualBoxesFromPage(opList, viewport, pageW, pageH) {
        if (typeof pdfjsLib === "undefined") return [];
        const OPS = pdfjsLib.OPS;
        const Util = pdfjsLib.Util;
        const stack = [];
        let ctm = [1, 0, 0, 1, 0, 0];
        let pendingBox = null;
        const rawBoxes = [];

        const paintOps = new Set([OPS.stroke, OPS.closeStroke, OPS.fill, OPS.eoFill, OPS.fillStroke, OPS.eoFillStroke, OPS.closeFillStroke, OPS.closeEOFillStroke]);
        const clipOps = new Set([OPS.clip, OPS.eoClip, OPS.endPath]);
        const imgOps = new Set([OPS.paintImageXObject, OPS.paintInlineImageXObject, OPS.paintImageMaskXObject, OPS.paintJpegXObject, OPS.paintImageXObjectRepeat, OPS.paintImageMaskXObjectRepeat]);

        for (let i = 0; i < opList.fnArray.length; i++) {
            const fn = opList.fnArray[i];
            const args = opList.argsArray[i];
            if (fn === OPS.save) {
                stack.push([...ctm]);
            } else if (fn === OPS.restore) {
                if (stack.length) ctm = stack.pop();
                pendingBox = null;
            } else if (fn === OPS.transform && args && args.length >= 6) {
                ctm = Util.transform(ctm, args);
            } else if (fn === OPS.paintFormXObjectBegin) {
                stack.push([...ctm]);
                if (args && args[0] && args[0].length >= 6) ctm = Util.transform(ctm, args[0]);
                pendingBox = null;
            } else if (fn === OPS.paintFormXObjectEnd) {
                if (stack.length) ctm = stack.pop();
                pendingBox = null;
            } else if (imgOps.has(fn)) {
                const b = bboxFromCorners(Util.transform(viewport.transform, ctm), 0, 0, 1, 1);
                const bw = b.maxX - b.minX, bh = b.maxY - b.minY;
                if (bw >= 24 && bh >= 24 && !isHeaderOrFooterBox(b, pageW, pageH)) {
                    rawBoxes.push({ ...b, isRaster: true });
                }
            } else if (fn === OPS.constructPath && args) {
                const totalM = Util.transform(viewport.transform, ctm);
                pendingBox = computeConstructPathBox(OPS, args, totalM);
            } else if (clipOps.has(fn)) {
                pendingBox = null;
            } else if (paintOps.has(fn) && pendingBox) {
                const bw = pendingBox.maxX - pendingBox.minX;
                const bh = pendingBox.maxY - pendingBox.minY;
                const isTinyInlineRule = (bh < 5 && bw < 78) || (bw < 5 && bh < 42);
                if (!isHeaderOrFooterBox(pendingBox, pageW, pageH) && !isTinyInlineRule && (bw >= 4 || bh >= 4)) {
                    rawBoxes.push({ ...pendingBox, isRaster: false });
                }
                pendingBox = null;
            }
        }

        const rasters = rawBoxes.filter(b => b.isRaster);
        const vectors = clusterBoxes(rawBoxes.filter(b => !b.isRaster), 20).filter(b => {
            if (isHeaderOrFooterBox(b, pageW, pageH)) return false;
            const bw = b.maxX - b.minX;
            const bh = b.maxY - b.minY;
            return (bw >= 48 && bh >= 44) || (bw >= 120 && bh >= 34);
        });
        return [...rasters, ...vectors];
    }

    function classifySegmentAsProse(text) {
        const t = String(text || "").trim();
        if (!t) return false;
        if (Q_HEADER_RE.test(t) || PART_STOP_RE.test(t) || GUIDE_RE.test(t)) return true;
        if (/^(?:[A-D]\s*[\.\)]|[a-d]\s*\))\s*\S/.test(t)) return true;
        if (/^(?:TỔ\s+TOÁN|ĐỀ\s+THAM\s+KHẢO|ĐỀ\s+KIỂM\s+TRA|Trang\s*\d+|TRANG\s*\d+)/i.test(t)) return true;
        if (/[:\?…]$/.test(t) && t.length >= 4) return true;

        const words = t.split(/\s+/).filter(Boolean);
        const hasViAccent = /[àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ]/i.test(t);
        const hasLowerWord = /[a-zàáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ]{2,}/.test(t);

        if (words.length >= 3 && hasLowerWord) return true;
        if (words.length >= 2 && hasViAccent) return true;
        if (words.length >= 2 && t.length >= 12 && hasLowerWord) return true;
        if (t.length >= 15 && hasLowerWord) return true;
        return false;
    }

    function ensurePageLinesAndSegments(rec, renderScale = 2.0) {
        if (rec.lines && rec.segments && rec.textRects) return;

        const items = [];
        const textRects = [];
        const Util = pdfjsLib.Util;

        (rec.textItems || []).forEach(it => {
            if (!it.str || !it.str.trim()) return;
            const m = Util.transform(rec.viewport.transform, it.transform);
            const matH = Math.hypot(m[2], m[3]) || Math.hypot(m[0], m[1]) || 0;
            const fontH = Math.max(11, Math.abs((it.height || 0) * renderScale) || matH || 14);
            const boxW = Math.max(6, Math.abs((it.width || 0) * renderScale) || it.str.length * (fontH * 0.48));
            const x = m[4];
            const y = m[5];
            items.push({ str: it.str, x, y, w: boxW, h: fontH });
            textRects.push({ minX: x, minY: y - fontH * 0.9, maxX: x + boxW, maxY: y + fontH * 0.28, str: it.str });
        });
        rec.textRects = textRects;

        items.sort((a, b) => a.y - b.y);
        const lines = [];
        items.forEach(it => {
            const last = lines[lines.length - 1];
            if (last && Math.abs(last.y - it.y) <= 10) {
                last.items.push(it);
                if (it.h > last.maxFontH) last.maxFontH = it.h;
            } else {
                lines.push({ y: it.y, maxFontH: it.h, items: [it] });
            }
        });

        const segments = [];
        lines.forEach(l => {
            l.items.sort((a, b) => a.x - b.x);
            l.minX = Math.min(...l.items.map(it => it.x));
            l.maxX = Math.max(...l.items.map(it => it.x + it.w));
            l.text = cleanPdfLineText(l.items.map(it => it.str).join(" "));
            l.normWords = normalizeWords(l.text);

            let curItems = [];
            let curMaxX = -Infinity;
            let curMaxH = 12;

            const flushSeg = () => {
                if (!curItems.length) return;
                const txt = cleanPdfLineText(curItems.map(k => k.str).join(" "));
                if (!txt) { curItems = []; return; }
                const minX = Math.min(...curItems.map(k => k.x));
                const maxX = Math.max(...curItems.map(k => k.x + k.w));
                const minY = Math.min(...curItems.map(k => k.y - k.h * 0.9));
                const maxY = Math.max(...curItems.map(k => k.y + k.h * 0.28));
                segments.push({
                    minX, minY, maxX, maxY,
                    y: l.y,
                    text: txt,
                    isOptionMarker: /^[A-D]\s*[\.\)]$/.test(txt),
                    isProse: classifySegmentAsProse(txt)
                });
                curItems = [];
            };

            l.items.forEach(it => {
                const gapLimit = Math.max(24, curMaxH * 1.25);
                if (curItems.length > 0 && (it.x - curMaxX) > gapLimit) {
                    flushSeg();
                }
                curItems.push(it);
                curMaxX = Math.max(curMaxX, it.x + it.w);
                if (it.h > curMaxH) curMaxH = it.h;
            });
            flushSeg();
        });

        rec.lines = lines;
        rec.segments = segments;

        let printedPage = null;
        const edgeLines = [...lines.slice(0, 2), ...lines.slice(-2)];
        for (let i = 0; i < edgeLines.length; i++) {
            const pm = edgeLines[i].text.match(/^(?:Trang\s*)?(\d{1,4})(?:\s*\/\s*\d{1,4})?/i);
            if (pm) { printedPage = parseInt(pm[1], 10); break; }
        }
        rec.printedPage = printedPage;
    }

    function detectIsRubricOrAnswerKeyPage(rec) {
        const lines = rec.lines || [];
        const fullText = lines.map(l => l.text).join(" ");
        const topText = lines.slice(0, 5).map(l => l.text).join(" ");

        if (SOLUTION_PAGE_HEADER_RE.test(topText) || SOLUTION_PAGE_HEADER_RE.test(fullText)) return true;

        const maDeMatches = fullText.match(/\bMÃ\s*ĐỀ\s*\d+\b/gi) || [];
        if (maDeMatches.length >= 2 && /\bĐÁP\s*ÁN\b/i.test(fullText)) return true;

        const hasRubricTableHeader = /\bCâu\s+Nội\s+dung\s+Điểm\b/i.test(fullText);
        const pointMarkers = fullText.match(/\b(?:0,25|0,5|0,75|1,0|1,5)\b/g) || [];
        if (hasRubricTableHeader || (pointMarkers.length >= 3 && /\b(?:Cách\s*1|Cách\s*2|Vậy|Thử\s*lại|Suy\s*ra)\b/i.test(fullText))) {
            return true;
        }
        return false;
    }

    // Phân tích Header/Footer lặp lại toàn tài liệu & Xây dựng Anchor liên trang
    function analyzePdfDocument(pdfDocEntry, renderScale = 2.0) {
        if (!pdfDocEntry || !Array.isArray(pdfDocEntry.pages) || pdfDocEntry.pages.length === 0) return [];
        const pages = pdfDocEntry.pages;
        pages.forEach(rec => ensurePageLinesAndSegments(rec, renderScale));

        const headerFreq = {};
        const footerFreq = {};
        const normEdgeLine = (t) => cleanPdfLineText(t).replace(/\d+/g, "#").toLowerCase();

        pages.forEach(rec => {
            const h = rec.canvas.height;
            const seenH = new Set();
            const seenF = new Set();
            (rec.lines || []).forEach(l => {
                if (l.y < h * 0.085 && l.text.length >= 2) {
                    const key = normEdgeLine(l.text);
                    if (!seenH.has(key)) { headerFreq[key] = (headerFreq[key] || 0) + 1; seenH.add(key); }
                } else if (l.y > h * 0.905 && l.text.length >= 2) {
                    const key = normEdgeLine(l.text);
                    if (!seenF.has(key)) { footerFreq[key] = (footerFreq[key] || 0) + 1; seenF.add(key); }
                }
            });
        });

        const minRepeat = Math.max(2, Math.floor(pages.length * 0.35));

        pages.forEach(rec => {
            const h = rec.canvas.height;
            let safeMinTop = Math.floor(h * 0.032);
            let safeMaxBottom = Math.floor(h * 0.955);

            (rec.lines || []).forEach(l => {
                const key = normEdgeLine(l.text);
                const isExplicitHeader = /^(?:TỔ\s+TOÁN|ĐỀ\s+THAM\s+KHẢO|ĐỀ\s+KIỂM\s+TRA|SỞ\s+GD|TRƯỜNG\s+THPT|Mã\s*đề)/i.test(l.text);
                const isExplicitFooter = /^(?:Trang\s*\d+|TRANG\s*\d+|\d{1,3}\s*\/\s*\d{1,3}$)/i.test(l.text);

                if (l.y < h * 0.085 && (headerFreq[key] >= minRepeat || isExplicitHeader)) {
                    if (!Q_HEADER_RE.test(l.text)) {
                        safeMinTop = Math.max(safeMinTop, Math.ceil(l.y + 10));
                        l.isHeaderFooterNoise = true;
                    }
                }
                if (l.y > h * 0.905 && (footerFreq[key] >= minRepeat || isExplicitFooter || l.y > h * 0.945)) {
                    if (!Q_HEADER_RE.test(l.text)) {
                        safeMaxBottom = Math.min(safeMaxBottom, Math.floor(l.y - (l.maxFontH || 16) - 6));
                        l.isHeaderFooterNoise = true;
                    }
                }
            });
            rec.safeMinTop = safeMinTop;
            rec.safeMaxBottom = Math.max(safeMinTop + 120, safeMaxBottom);
            rec.isSolutionPage = detectIsRubricOrAnswerKeyPage(rec);
        });

        const rawMarkers = [];
        let seenSolutionSection = false;

        pages.forEach((rec, pArrayIdx) => {
            const pageW = rec.canvas.width;
            const lines = rec.lines || [];
            const pageText = lines.map(l => l.text).join(" ");

            if (rec.isSolutionPage) {
                seenSolutionSection = true;
                rawMarkers.push({
                    kind: "guide",
                    rec,
                    pArrayIdx,
                    yTop: rec.safeMinTop,
                    xMin: 0,
                    xMax: pageW,
                    colSide: "full"
                });
                return;
            }

            if (seenSolutionSection) {
                if (NEW_EXAM_PAGE_RE.test(pageText)) {
                    seenSolutionSection = false;
                } else {
                    rawMarkers.push({
                        kind: "guide",
                        rec,
                        pArrayIdx,
                        yTop: rec.safeMinTop,
                        xMin: 0,
                        xMax: pageW,
                        colSide: "full"
                    });
                    return;
                }
            }

            const qLinesOnPage = lines.filter(l => !l.isHeaderFooterNoise && Q_HEADER_RE.test(l.text));
            const leftCols = qLinesOnPage.filter(l => l.minX < pageW * 0.42);
            const rightCols = qLinesOnPage.filter(l => l.minX >= pageW * 0.46);
            const isTwoCol = leftCols.length >= 2 && rightCols.length >= 2;
            rec.isTwoColumn = isTwoCol;

            const orderedLines = isTwoCol
                ? [
                    ...lines.filter(l => l.minX < pageW * 0.48),
                    ...lines.filter(l => l.minX >= pageW * 0.48)
                  ]
                : lines;

            orderedLines.forEach(l => {
                if (l.isHeaderFooterNoise) return;
                const txt = l.text;
                const lineColSide = isTwoCol ? (l.minX >= pageW * 0.48 ? "right" : "left") : "full";
                const lineXMin = isTwoCol ? (lineColSide === "right" ? Math.floor(pageW * 0.48) : 0) : 0;
                const lineXMax = isTwoCol ? (lineColSide === "right" ? pageW : Math.ceil(pageW * 0.50)) : pageW;

                if (GUIDE_RE.test(txt)) {
                    rawMarkers.push({
                        kind: "guide",
                        rec,
                        pArrayIdx,
                        yTop: Math.max(rec.safeMinTop, l.y - (l.maxFontH || 18) - 6),
                        xMin: lineXMin,
                        xMax: lineXMax,
                        colSide: lineColSide
                    });
                    return;
                }
                if (PART_STOP_RE.test(txt)) {
                    rawMarkers.push({
                        kind: "part",
                        rec,
                        pArrayIdx,
                        yTop: Math.max(rec.safeMinTop, l.y - (l.maxFontH || 18) - 6),
                        xMin: 0,
                        xMax: pageW,
                        colSide: "full"
                    });
                    return;
                }

                if (!isTwoCol && l.minX > pageW * 0.36) return;

                const mQ = txt.match(Q_HEADER_RE);
                if (mQ) {
                    rawMarkers.push({
                        kind: "question",
                        qNum: parseInt(mQ[1], 10),
                        rec,
                        pArrayIdx,
                        yTop: Math.max(rec.safeMinTop, l.y - (l.maxFontH || 20) - 6),
                        xMin: lineXMin,
                        xMax: lineXMax,
                        colSide: lineColSide,
                        isSolutionLike: false
                    });
                }
            });
        });

        const anchors = [];
        for (let i = 0; i < rawMarkers.length; i++) {
            const cur = rawMarkers[i];
            if (cur.kind !== "question") continue;

            let nextMarker = null;
            let firstGuideMarker = null;

            for (let j = i + 1; j < rawMarkers.length; j++) {
                const nm = rawMarkers[j];
                if (nm.kind === "guide") {
                    if (!firstGuideMarker) firstGuideMarker = nm;
                    continue;
                }
                if (nm.kind === "question" || nm.kind === "part") {
                    nextMarker = nm;
                    break;
                }
            }

            const stopBeforeGuide = firstGuideMarker || nextMarker;
            const segments = buildContinuousSegments(pages, cur, stopBeforeGuide);
            const fallbackSegments = (firstGuideMarker && nextMarker)
                ? buildContinuousSegments(pages, cur, nextMarker)
                : segments;

            const stemTexts = [];
            segments.forEach(seg => {
                (seg.rec.lines || []).forEach(l => {
                    if (l.isHeaderFooterNoise) return;
                    if (l.y >= seg.yTop - 6 && l.y <= seg.yBottom + 6 && l.maxX >= seg.xMin && l.minX <= seg.xMax) {
                        stemTexts.push(l.text);
                    }
                });
            });
            const stemJoined = stemTexts.join(" ");
            const stemWords = normalizeWords(stemJoined);
            const mathTokens = extractMathAndNumberTokens(stemJoined);

            anchors.push({
                anchorIndex: anchors.length,
                pdfId: pdfDocEntry.pdfId,
                pdfIndex: pdfDocEntry.pdfIndex,
                pdfName: pdfDocEntry.fileName,
                pageNum: cur.rec.pageNum,
                printedPage: cur.rec.printedPage,
                qNum: cur.qNum,
                yTop: cur.yTop,
                isSolutionLike: Boolean(cur.isSolutionLike || cur.rec.isSolutionPage || /^\s*(?:Hướng\s*dẫn\s*giải|Lời\s*giải|Trả\s*lời\s*:)/i.test(stemJoined)),
                segments,
                fallbackSegments,
                textNorm: stemWords,
                mathTokens,
                rawText: stemJoined
            });
        }

        pdfDocEntry.anchors = anchors;
        return anchors;
    }

    function buildContinuousSegments(pages, startMarker, endMarker) {
        const segs = [];
        const startIdx = startMarker.pArrayIdx;
        const endIdx = endMarker ? endMarker.pArrayIdx : Math.min(pages.length - 1, startIdx + 1);
        const firstRec = pages[startIdx];

        if (endMarker && startIdx === endIdx) {
            const stopsSameColumn = (
                endMarker.kind === "part" ||
                endMarker.colSide === "full" ||
                startMarker.colSide === endMarker.colSide
            );
            if (stopsSameColumn) {
                if (endMarker.yTop > startMarker.yTop + 8) {
                    segs.push({
                        rec: firstRec,
                        pageNum: firstRec.pageNum,
                        yTop: startMarker.yTop,
                        yBottom: Math.min(firstRec.safeMaxBottom, Math.max(startMarker.yTop + 20, endMarker.yTop)),
                        xMin: startMarker.xMin,
                        xMax: startMarker.xMax,
                        isContinuation: false
                    });
                }
                return segs;
            }

            // Vắt từ cột trái sang cột phải trên cùng 1 trang
            segs.push({
                rec: firstRec,
                pageNum: firstRec.pageNum,
                yTop: startMarker.yTop,
                yBottom: firstRec.safeMaxBottom,
                xMin: startMarker.xMin,
                xMax: startMarker.xMax,
                isContinuation: false
            });
            if (startMarker.colSide === "left" && endMarker.colSide === "right" && endMarker.yTop > firstRec.safeMinTop + 18) {
                segs.push({
                    rec: firstRec,
                    pageNum: firstRec.pageNum,
                    yTop: firstRec.safeMinTop,
                    yBottom: Math.min(firstRec.safeMaxBottom, endMarker.yTop),
                    xMin: Math.floor(firstRec.canvas.width * 0.48),
                    xMax: firstRec.canvas.width,
                    isContinuation: true
                });
            }
            return segs;
        }

        // Đoạn trên trang bắt đầu
        segs.push({
            rec: firstRec,
            pageNum: firstRec.pageNum,
            yTop: startMarker.yTop,
            yBottom: firstRec.safeMaxBottom,
            xMin: startMarker.xMin,
            xMax: startMarker.xMax,
            isContinuation: false
        });

        const maxJumpIdx = Math.min(pages.length - 1, startIdx + 1);
        for (let pIdx = startIdx + 1; pIdx <= maxJumpIdx; pIdx++) {
            const nextRec = pages[pIdx];
            // Tuyệt đối không tràn từ trang đề sang trang Đáp án / Lời giải
            if (nextRec.isSolutionPage) break;

            const isEndOnThisPage = Boolean(endMarker && endMarker.pArrayIdx === pIdx);
            const yBot = isEndOnThisPage
                ? Math.min(nextRec.safeMaxBottom, endMarker.yTop)
                : nextRec.safeMaxBottom;

            if (yBot - nextRec.safeMinTop >= 18) {
                segs.push({
                    rec: nextRec,
                    pageNum: nextRec.pageNum,
                    yTop: nextRec.safeMinTop,
                    yBottom: yBot,
                    xMin: 0,
                    xMax: nextRec.canvas.width,
                    isContinuation: true
                });
            }
            if (isEndOnThisPage) break;
        }

        return segs;
    }

    // =========================================================================
    // PHÁT HIỆN CÂU HỎI CÓ CẦN HÌNH VẼ HAY KHÔNG
    // =========================================================================
    function getStatementDisplayText(st) {
        if (!st) return "";
        if (typeof st === "string") return st;
        return String(st.statement ?? st.text ?? st.content ?? st.desc ?? st.label ?? "");
    }

    function detectQuestionNeedsImage(q, addr) {
        if (!q) return false;
        const url = String(q.imageUrl || "").trim();
        const hasKey = Boolean(q.imageKey && String(q.imageKey).trim() !== "" && !q._wasAutoGeneratedKey);
        const rawQ = String(q.question || "");
        const opts = Array.isArray(q.options) ? q.options.join(" ") : "";
        const stmts = Array.isArray(q.statements) ? q.statements.map(getStatementDisplayText).join(" ") : "";
        const combined = `${rawQ} ${opts} ${stmts}`.toLowerCase();

        if (/\[câu này có ảnh|\[hình\s*vẽ\s*minh\s*họa\]/i.test(rawQ) || q.needsImage === true) return true;

        if (q._hasAutoTable) {
            return /(hình bên|hình vẽ|tham khảo hình|đồ thị\s*(?:hàm số\s*)?(?:dưới đây|nào dưới đây|như hình|bên|sau)|bảng biến thiên|bảng xét dấu|biểu đồ|như hình|quan sát hình)/i.test(combined);
        }

        if (hasKey && (!url || url.includes("placeholder"))) return true;

        if (/(hình bên|như hình bên|hình vẽ bên|cho hình vẽ|như hình vẽ|tham khảo hình vẽ|tham khảo hình|biểu diễn như hình|trong hình vẽ|ở hình bên|hình vẽ dưới đây|hình vẽ sau|hình dưới đây|đồ thị hàm số dưới đây|đồ thị nào dưới đây|đồ thị như hình|đồ thị bên|đồ thị sau|từ đồ thị|bảng biến thiên như sau|bảng biến thiên sau|bảng biến thiên dưới đây|cho bảng biến thiên|bảng xét dấu dưới đây|bảng xét dấu như sau|quan sát hình|mô tả như hình|được cho ở hình|hình minh họa|bảng giá cước.*như hình|biểu đồ)/i.test(combined)) {
            return true;
        }
        return false;
    }

    // =========================================================================
    // KHỚP CHUỖI ĐA PDF + ƯU TIÊN ĐÚNG TRANG ĐỀ + RÀNG BUỘC ĐƠN ĐIỆU
    // =========================================================================
    function scoreAnchorForQuestion(anchor, qMeta) {
        const { qStemWords, qAllWords, qMathTokens, cauHint, pageHint, pdfNameHint } = qMeta;

        const simWords = qStemWords.length ? wordOverlapScore(qStemWords, anchor.textNorm) : 0;
        const simFull = qAllWords.length ? wordOverlapScore(qAllWords, anchor.textNorm) : 0;
        const simBigram = qStemWords.length >= 3 ? bigramOverlapScore(qStemWords, anchor.textNorm) : 0;
        const textSim = Math.max(simWords, simFull * 0.92) + simBigram * 0.45;

        let mathBonus = 0;
        if (qMathTokens.length > 0 && anchor.mathTokens.length > 0) {
            const anchorSet = new Set(anchor.mathTokens);
            let hitM = 0;
            qMathTokens.forEach(t => { if (anchorSet.has(t)) hitM++; });
            mathBonus = (hitM / Math.max(1, Math.min(qMathTokens.length, 6))) * 0.25;
        }

        const sameCau = Boolean(cauHint && anchor.qNum === cauHint);
        const exactPhysicalPage = Boolean(pageHint && anchor.pageNum === pageHint);
        const exactPrintedPage = Boolean(pageHint && anchor.printedPage === pageHint);

        let score = textSim + mathBonus;
        if (sameCau) score += 0.52;
        if (exactPhysicalPage) score += 0.85;
        else if (exactPrintedPage) score += 0.42;
        else if (pageHint && Math.abs(anchor.pageNum - pageHint) > 2) score -= 0.28;

        if (pdfNameHint && anchor.pdfName) {
            const pNorm = normalizeWords(anchor.pdfName).join(" ");
            const hNorm = normalizeWords(pdfNameHint).join(" ");
            if (hNorm && pNorm && (pNorm.includes(hNorm) || hNorm.includes(pNorm))) {
                score += 0.22;
            }
        }

        if (anchor.isSolutionLike) score -= 1.5;
        return { score, textSim, sameCau };
    }

    function alignQuestionsAcrossPdfs(questions, pdfDocs, parseQuestionAddressInfo) {
        const allAnchors = pdfDocs.flatMap(d => d.anchors || []);
        if (!allAnchors.length || !questions.length) return [];

        const candidatesPerQ = questions.map((q, idx) => {
            const addr = parseQuestionAddressInfo(q, q.imageKey || `q_${idx + 1}`);
            const stemText = addr.cleanMatchText || "";
            const optText = Array.isArray(q.options) ? q.options.join(" ") : "";
            const stmtsText = Array.isArray(q.statements) ? q.statements.map(getStatementDisplayText).join(" ") : "";
            const qStemWords = normalizeWords(stemText);
            const qAllWords = normalizeWords(`${stemText} ${optText} ${stmtsText}`);
            const qMathTokens = extractMathAndNumberTokens(`${stemText} ${optText}`);
            const qMeta = {
                qStemWords,
                qAllWords,
                qMathTokens,
                cauHint: addr.cauNum || (idx + 1),
                pageHint: addr.trangNum,
                pdfNameHint: q.sourceExam || addr.commentText || ""
            };

            const scored = [];
            for (let i = 0; i < allAnchors.length; i++) {
                const a = allAnchors[i];
                if (a.isSolutionLike) continue;
                const { score, textSim, sameCau } = scoreAnchorForQuestion(a, qMeta);
                if (qStemWords.length >= 4 && textSim < 0.22 && !(sameCau && textSim >= 0.12)) continue;
                if (score >= 0.42) {
                    scored.push({ anchor: a, baseScore: score, textSim, sameCau });
                }
            }
            scored.sort((a, b) => b.baseScore - a.baseScore);
            return { q, idx, addr, qMeta, candidates: scored.slice(0, 8) };
        });

        const initialChoice = candidatesPerQ.map(item => {
            const top = item.candidates[0];
            if (!top || top.baseScore < 0.72) return null;
            return top.anchor;
        });

        const finalMatches = candidatesPerQ.map((item, idx) => {
            if (item.candidates.length === 0) return null;

            let prevAnchor = null;
            for (let k = idx - 1; k >= Math.max(0, idx - 4); k--) {
                if (initialChoice[k]) { prevAnchor = initialChoice[k]; break; }
            }
            let nextAnchor = null;
            for (let k = idx + 1; k <= Math.min(candidatesPerQ.length - 1, idx + 4); k++) {
                if (initialChoice[k]) { nextAnchor = initialChoice[k]; break; }
            }

            let bestCand = null;
            let bestTotalScore = -Infinity;

            item.candidates.forEach(c => {
                let s = c.baseScore;
                const a = c.anchor;

                if (prevAnchor && a.pdfIndex === prevAnchor.pdfIndex) {
                    if (a.anchorIndex > prevAnchor.anchorIndex && a.anchorIndex - prevAnchor.anchorIndex <= 8) {
                        s += 0.65;
                    } else if (a.anchorIndex < prevAnchor.anchorIndex) {
                        s -= 0.45;
                    }
                }
                if (nextAnchor && a.pdfIndex === nextAnchor.pdfIndex) {
                    if (a.anchorIndex < nextAnchor.anchorIndex && nextAnchor.anchorIndex - a.anchorIndex <= 8) {
                        s += 0.65;
                    } else if (a.anchorIndex > nextAnchor.anchorIndex) {
                        s -= 0.45;
                    }
                }
                if (prevAnchor && nextAnchor && prevAnchor.pdfIndex === nextAnchor.pdfIndex && a.pdfIndex === prevAnchor.pdfIndex) {
                    if (a.anchorIndex > prevAnchor.anchorIndex && a.anchorIndex < nextAnchor.anchorIndex) {
                        s += 0.55;
                    }
                }

                if (s > bestTotalScore) {
                    bestTotalScore = s;
                    bestCand = c;
                }
            });

            if (!bestCand || bestTotalScore < 0.48) return null;
            return { anchor: bestCand.anchor, score: bestTotalScore, textSim: bestCand.textSim };
        });

        return finalMatches;
    }

    // =========================================================================
    // KIỂM TRA CHỒNG LẤN VÙNG ĐÃ CẮT
    // =========================================================================
    function boxOverlapWithClaimed(box, claimedBoxes) {
        if (!box || !claimedBoxes || !claimedBoxes.length) return false;
        const bw = Math.max(1, box.maxX - box.minX);
        const bh = Math.max(1, box.maxY - box.minY);
        const area = bw * bh;
        const cx = (box.minX + box.maxX) / 2;
        const cy = (box.minY + box.maxY) / 2;

        for (let i = 0; i < claimedBoxes.length; i++) {
            const c = claimedBoxes[i];
            if (cx >= c.minX - 10 && cx <= c.maxX + 10 && cy >= c.minY - 10 && cy <= c.maxY + 10) {
                return true;
            }
            const ix1 = Math.max(box.minX, c.minX - 6);
            const iy1 = Math.max(box.minY, c.minY - 6);
            const ix2 = Math.min(box.maxX, c.maxX + 6);
            const iy2 = Math.min(box.maxY, c.maxY + 6);
            if (ix2 > ix1 && iy2 > iy1) {
                const interArea = (ix2 - ix1) * (iy2 - iy1);
                if (interArea / area >= 0.25) return true;
            }
        }
        return false;
    }

    // =========================================================================
    // NHẬN DIỆN KHUÔN BAO HÌNH VẼ THÔNG MINH (CONNECTED COMPONENTS + PROSE GUARD)
    // =========================================================================
    function isTextContainerBox(box, rec) {
        if (!box || box.isRaster) return false;
        const bw = box.maxX - box.minX;
        const bh = box.maxY - box.minY;
        if (bw > rec.canvas.width * 0.92 && bh > rec.canvas.height * 0.72) return true;

        const segsInside = (rec.segments || []).filter(s => {
            const cx = (s.minX + s.maxX) / 2;
            const cy = (s.minY + s.maxY) / 2;
            return cx >= box.minX - 2 && cx <= box.maxX + 2 && cy >= box.minY - 2 && cy <= box.maxY + 2;
        });

        const longProseLines = segsInside.filter(s => s.isProse && s.text.length >= 22);
        const shortLabels = segsInside.filter(s => !s.isProse && s.text.length <= 12);
        if (longProseLines.length >= 3 && shortLabels.length <= 1 && bh > 80) {
            return true;
        }
        return false;
    }

    function detectPixelConnectedComponentsInSegment(seg, claimedBoxes = []) {
        const rec = seg.rec;
        const canvas = rec.canvas;
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        const w = canvas.width;
        const h = canvas.height;

        const sx1 = Math.max(6, Math.floor(seg.xMin));
        const sx2 = Math.min(w - 7, Math.ceil(seg.xMax));
        const sy1 = Math.max(rec.safeMinTop || Math.floor(h * 0.03), Math.floor(seg.yTop));
        const sy2 = Math.min(rec.safeMaxBottom || Math.floor(h * 0.95), Math.ceil(seg.yBottom));

        const bandW = sx2 - sx1 + 1;
        const bandH = sy2 - sy1 + 1;
        if (bandW < 30 || bandH < 28) return [];

        const imgData = ctx.getImageData(sx1, sy1, bandW, bandH).data;

        const proseMasks = [];
        (rec.segments || []).forEach(s => {
            if (s.maxY < sy1 - 8 || s.minY > sy2 + 8 || s.maxX < sx1 - 8 || s.minX > sx2 + 8) return;
            if (s.isProse || s.text.length >= 11 || /^[A-D]\s*[\.\)]$/.test(s.text) || /^[a-d]\s*\)$/.test(s.text)) {
                proseMasks.push(s);
            }
        });

        const isMaskedByProseOrClaimed = (px, py) => {
            for (let i = 0; i < claimedBoxes.length; i++) {
                const c = claimedBoxes[i];
                if (px >= c.minX - 10 && px <= c.maxX + 10 && py >= c.minY - 10 && py <= c.maxY + 10) {
                    return true;
                }
            }
            for (let i = 0; i < proseMasks.length; i++) {
                const m = proseMasks[i];
                if (px >= m.minX - 4 && px <= m.maxX + 4 && py >= m.minY - 4 && py <= m.maxY + 4) {
                    return true;
                }
            }
            return false;
        };

        const cellSize = 8;
        const step = 2;
        const cols = Math.ceil(bandW / cellSize);
        const rows = Math.ceil(bandH / cellSize);
        const grid = new Uint8Array(cols * rows);

        for (let dy = 0; dy < bandH; dy += step) {
            const absY = sy1 + dy;
            const rowBase = dy * bandW * 4;
            for (let dx = 0; dx < bandW; dx += step) {
                const absX = sx1 + dx;
                const idx = rowBase + dx * 4;
                const r = imgData[idx], g = imgData[idx + 1], b = imgData[idx + 2], a = imgData[idx + 3];
                if (a > 38 && (r < 236 || g < 236 || b < 236)) {
                    if (!isMaskedByProseOrClaimed(absX, absY)) {
                        const gx = Math.floor(dx / cellSize);
                        const gy = Math.floor(dy / cellSize);
                        grid[gy * cols + gx] = 1;
                    }
                }
            }
        }

        const visited = new Uint8Array(cols * rows);
        const components = [];
        const queue = [];

        for (let gy = 0; gy < rows; gy++) {
            for (let gx = 0; gx < cols; gx++) {
                const startIdx = gy * cols + gx;
                if (!grid[startIdx] || visited[startIdx]) continue;

                visited[startIdx] = 1;
                queue.length = 0;
                queue.push(gx, gy);

                let minGx = gx, maxGx = gx, minGy = gy, maxGy = gy;
                let hitCells = 0;

                while (queue.length > 0) {
                    const cy = queue.pop();
                    const cx = queue.pop();
                    hitCells++;
                    if (cx < minGx) minGx = cx;
                    if (cx > maxGx) maxGx = cx;
                    if (cy < minGy) minGy = cy;
                    if (cy > maxGy) maxGy = cy;

                    for (let ny = Math.max(0, cy - 2); ny <= Math.min(rows - 1, cy + 2); ny++) {
                        for (let nx = Math.max(0, cx - 2); nx <= Math.min(cols - 1, cx + 2); nx++) {
                            const nIdx = ny * cols + nx;
                            if (grid[nIdx] && !visited[nIdx]) {
                                visited[nIdx] = 1;
                                queue.push(nx, ny);
                            }
                        }
                    }
                }

                const minX = sx1 + minGx * cellSize;
                const minY = sy1 + minGy * cellSize;
                const maxX = Math.min(sx2, sx1 + (maxGx + 1) * cellSize);
                const maxY = Math.min(sy2, sy1 + (maxGy + 1) * cellSize);
                const bw = maxX - minX;
                const bh = maxY - minY;

                if (!isHeaderOrFooterBox({ minX, minY, maxX, maxY }, w, h) &&
                    hitCells >= 8 &&
                    ((bw >= 54 && bh >= 52) || (bw >= 115 && bh >= 32))) {
                    const box = { minX, minY, maxX, maxY, isRaster: false, hitCells };
                    if (!isTextContainerBox(box, rec) && !boxOverlapWithClaimed(box, claimedBoxes)) {
                        components.push(box);
                    }
                }
            }
        }

        return components;
    }

    function isSegmentExternalToBox(seg, box) {
        const segW = Math.max(1, seg.maxX - seg.minX);
        const segH = Math.max(1, seg.maxY - seg.minY);
        const ix1 = Math.max(seg.minX, box.minX);
        const iy1 = Math.max(seg.minY, box.minY);
        const ix2 = Math.min(seg.maxX, box.maxX);
        const iy2 = Math.min(seg.maxY, box.maxY);
        if (ix2 <= ix1 || iy2 <= iy1) return true;
        const interArea = (ix2 - ix1) * (iy2 - iy1);
        return interArea < (segW * segH * 0.32);
    }

    function computeProseGuards(seg, box, isMultiOption) {
        const rec = seg.rec;
        const pageW = rec.canvas.width;
        const pageH = rec.canvas.height;
        const safeTop = rec.safeMinTop || Math.floor(pageH * 0.032);
        const safeBottom = rec.safeMaxBottom || Math.floor(pageH * 0.95);

        let guardMinX = Math.max(0, seg.xMin);
        let guardMaxX = Math.min(pageW, seg.xMax);
        let guardMinY = Math.max(safeTop, Math.min(seg.yTop - 12, Math.max(seg.yTop - 120, Math.floor(box.minY - 12))));
        let guardMaxY = Math.min(safeBottom, Math.max(seg.yBottom + 10, Math.min(seg.yBottom + 160, Math.ceil(box.maxY + 14))));

        (rec.segments || []).forEach(s => {
            if (!s.isProse && !s.isOptionMarker) return;
            if (isMultiOption && s.isOptionMarker) return;
            if (!isSegmentExternalToBox(s, box)) return;

            const hOverlap = (s.maxX > box.minX - 8) && (s.minX < box.maxX + 8);
            const vOverlap = (s.maxY > box.minY - 8) && (s.minY < box.maxY + 8);

            if (hOverlap) {
                if (s.maxY <= box.minY + 8) {
                    guardMinY = Math.max(guardMinY, Math.ceil(s.maxY + 3));
                } else if (s.minY >= box.maxY - 8) {
                    guardMaxY = Math.min(guardMaxY, Math.floor(s.minY - 3));
                }
            }
            if (vOverlap) {
                if (s.maxX <= box.minX + 8) {
                    guardMinX = Math.max(guardMinX, Math.ceil(s.maxX + 4));
                } else if (s.minX >= box.maxX - 8) {
                    guardMaxX = Math.min(guardMaxX, Math.floor(s.minX - 4));
                }
            }
        });

        if (guardMinX >= guardMaxX - 18) {
            guardMinX = Math.max(0, Math.floor(box.minX - 8));
            guardMaxX = Math.min(pageW, Math.ceil(box.maxX + 8));
        }
        if (guardMinY >= guardMaxY - 18) {
            guardMinY = Math.max(safeTop, Math.floor(box.minY - 8));
            guardMaxY = Math.min(safeBottom, Math.ceil(box.maxY + 8));
        }

        return { guardMinX, guardMinY, guardMaxX, guardMaxY };
    }

    function tightenBoxToCanvasInk(canvas, sx1, sy1, sx2, sy2) {
        const x1 = Math.max(0, Math.floor(sx1));
        const y1 = Math.max(0, Math.floor(sy1));
        const x2 = Math.min(canvas.width - 1, Math.ceil(sx2));
        const y2 = Math.min(canvas.height - 1, Math.ceil(sy2));
        const w = x2 - x1 + 1;
        const h = y2 - y1 + 1;
        if (w <= 4 || h <= 4) return null;

        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        const data = ctx.getImageData(x1, y1, w, h).data;

        let minX = w, minY = h, maxX = -1, maxY = -1;
        for (let dy = 0; dy < h; dy++) {
            const rowBase = dy * w * 4;
            for (let dx = 0; dx < w; dx++) {
                const idx = rowBase + dx * 4;
                const a = data[idx + 3];
                if (a > 30 && (data[idx] < 240 || data[idx + 1] < 240 || data[idx + 2] < 240)) {
                    if (dx < minX) minX = dx;
                    if (dx > maxX) maxX = dx;
                    if (dy < minY) minY = dy;
                    if (dy > maxY) maxY = dy;
                }
            }
        }

        if (maxX <= minX || maxY <= minY) return null;
        return {
            minX: x1 + minX,
            minY: y1 + minY,
            maxX: x1 + maxX + 1,
            maxY: y1 + maxY + 1
        };
    }

    function isBoundedTableBox(box, rec) {
        if (!box) return false;
        if (box.isRaster) return true;
        const segsInside = (rec.segments || []).filter(s => {
            const cx = (s.minX + s.maxX) / 2;
            const cy = (s.minY + s.maxY) / 2;
            return cx >= box.minX - 2 && cx <= box.maxX + 2 && cy >= box.minY - 2 && cy <= box.maxY + 2;
        });
        const hasMultiWordCell = segsInside.some(s => s.text.split(/\s+/).filter(Boolean).length >= 2);
        return segsInside.length >= 4 && hasMultiWordCell;
    }

    function refineDiagramCropBox(seg, picked) {
        const rec = seg.rec;
        const chosen = picked.box;
        const isTableOrRaster = Boolean(chosen.isRaster || isBoundedTableBox(chosen, rec));
        const guards = computeProseGuards(seg, chosen, picked.isMultiOption);

        let rx1 = chosen.minX;
        let ry1 = chosen.minY;
        let rx2 = chosen.maxX;
        let ry2 = chosen.maxY;

        if (!isTableOrRaster) {
            const labelRadius = 26;
            (rec.segments || []).forEach(s => {
                if (s.isProse) return;
                if (!picked.isMultiOption && s.isOptionMarker) return;
                if (s.text.length > 10) return;
                if (s.minX < guards.guardMinX || s.maxX > guards.guardMaxX) return;
                if (s.minY < guards.guardMinY || s.maxY > guards.guardMaxY) return;
                if (s.maxX >= chosen.minX - labelRadius && s.minX <= chosen.maxX + labelRadius &&
                    s.maxY >= chosen.minY - labelRadius && s.minY <= chosen.maxY + labelRadius) {
                    rx1 = Math.min(rx1, s.minX);
                    ry1 = Math.min(ry1, s.minY);
                    rx2 = Math.max(rx2, s.maxX);
                    ry2 = Math.max(ry2, s.maxY);
                }
            });
        }

        const searchPadX = picked.isMultiOption ? 28 : (isTableOrRaster ? 6 : 12);
        const searchPadY = isTableOrRaster ? 6 : 12;

        const sx1 = Math.max(guards.guardMinX, Math.floor(rx1 - searchPadX));
        const sy1 = Math.max(guards.guardMinY, Math.floor(ry1 - searchPadY));
        const sx2 = Math.min(guards.guardMaxX, Math.ceil(rx2 + (isTableOrRaster ? 6 : 12)));
        const sy2 = Math.min(guards.guardMaxY, Math.ceil(ry2 + searchPadY));

        const inkBox = tightenBoxToCanvasInk(rec.canvas, sx1, sy1, sx2, sy2);
        const padOut = isTableOrRaster ? 6 : 8;

        let finalX1, finalY1, finalX2, finalY2;
        if (inkBox) {
            finalX1 = Math.max(guards.guardMinX, Math.floor(inkBox.minX - padOut));
            finalY1 = Math.max(guards.guardMinY, Math.floor(inkBox.minY - padOut));
            finalX2 = Math.min(guards.guardMaxX, Math.ceil(inkBox.maxX + padOut));
            finalY2 = Math.min(guards.guardMaxY, Math.ceil(inkBox.maxY + padOut));
        } else {
            finalX1 = Math.max(guards.guardMinX, Math.floor(rx1 - padOut));
            finalY1 = Math.max(guards.guardMinY, Math.floor(ry1 - padOut));
            finalX2 = Math.min(guards.guardMaxX, Math.ceil(rx2 + padOut));
            finalY2 = Math.min(guards.guardMaxY, Math.ceil(ry2 + padOut));
        }

        return {
            x: finalX1,
            y: finalY1,
            w: Math.max(14, finalX2 - finalX1),
            h: Math.max(14, finalY2 - finalY1)
        };
    }

    function looksLikeMultiOptionGraphs(boxes, seg) {
        if (!boxes || boxes.length < 2 || boxes.length > 4) return false;
        const substantial = boxes.filter(b => (b.maxX - b.minX) >= 62 && (b.maxY - b.minY) >= 52);
        if (substantial.length !== boxes.length) return false;

        const areas = boxes.map(b => (b.maxX - b.minX) * (b.maxY - b.minY));
        const maxArea = Math.max(...areas);
        const minArea = Math.max(1, Math.min(...areas));
        if (maxArea / minArea > 4.5) return false;

        const uMinX = Math.min(...boxes.map(b => b.minX));
        const uMinY = Math.min(...boxes.map(b => b.minY));
        const uMaxX = Math.max(...boxes.map(b => b.maxX));
        const uMaxY = Math.max(...boxes.map(b => b.maxY));
        if ((uMaxX - uMinX) > seg.rec.canvas.width * 0.92 || (uMaxY - uMinY) > 560) return false;

        const optMarkers = (seg.rec.segments || []).filter(s =>
            s.isOptionMarker &&
            s.maxY >= uMinY - 35 && s.minY <= uMaxY + 35 &&
            s.maxX >= uMinX - 45 && s.minX <= uMaxX + 45
        );
        return optMarkers.length >= 2;
    }

    // Gộp các ảnh raster đứng cạnh nhau trong cùng 1 câu (VD: bảng Giá cước bên trái + ảnh Xe Taxi bên phải)
    function mergeCompanionRasters(rasters, seg) {
        if (!rasters || rasters.length === 0) return null;
        if (rasters.length === 1) return rasters[0];
        const sorted = [...rasters].sort((a, b) => ((b.maxX - b.minX) * (b.maxY - b.minY)) - ((a.maxX - a.minX) * (a.maxY - a.minY)));
        const merged = { ...sorted[0] };
        const rec = seg.rec;
        let changed = true;

        while (changed) {
            changed = false;
            for (let i = 1; i < sorted.length; i++) {
                const b = sorted[i];
                if (b._mergedUsed) continue;

                const vOverlap = Math.max(0, Math.min(merged.maxY, b.maxY) - Math.max(merged.minY, b.minY));
                const minH = Math.max(1, Math.min(merged.maxY - merged.minY, b.maxY - b.minY));
                const hGap = Math.max(0, Math.max(merged.minX, b.minX) - Math.min(merged.maxX, b.maxX));

                const hOverlap = Math.max(0, Math.min(merged.maxX, b.maxX) - Math.max(merged.minX, b.minX));
                const minW = Math.max(1, Math.min(merged.maxX - merged.minX, b.maxX - b.minX));
                const vGap = Math.max(0, Math.max(merged.minY, b.minY) - Math.min(merged.maxY, b.maxY));

                const sideBySide = (vOverlap >= minH * 0.35) && hGap <= 115;
                const stackedClose = (hOverlap >= minW * 0.35) && vGap <= 48;
                if (!sideBySide && !stackedClose) continue;

                const candMinX = Math.min(merged.minX, b.minX);
                const candMinY = Math.min(merged.minY, b.minY);
                const candMaxX = Math.max(merged.maxX, b.maxX);
                const candMaxY = Math.max(merged.maxY, b.maxY);

                const proseBlocking = stackedClose && (rec.segments || []).some(s =>
                    s.isProse && s.text.length >= 16 &&
                    s.maxX > candMinX + 8 && s.minX < candMaxX - 8 &&
                    s.minY > Math.min(merged.maxY, b.maxY) - 4 && s.maxY < Math.max(merged.minY, b.minY) + 4
                );
                if (proseBlocking) continue;

                b._mergedUsed = true;
                merged.minX = candMinX;
                merged.minY = candMinY;
                merged.maxX = candMaxX;
                merged.maxY = candMaxY;
                changed = true;
            }
        }
        return merged;
    }

    function mergeNearbySatellites(mainBox, allBoxes, rec) {
        const merged = { ...mainBox };
        let changed = true;
        while (changed) {
            changed = false;
            for (let i = 0; i < allBoxes.length; i++) {
                const b = allBoxes[i];
                if (b === mainBox) continue;
                const gap = 26;
                const near = (b.minX - gap <= merged.maxX) && (merged.minX - gap <= b.maxX) &&
                             (b.minY - gap <= merged.maxY) && (merged.minY - gap <= b.maxY);
                if (!near) continue;

                const candMinX = Math.min(merged.minX, b.minX);
                const candMinY = Math.min(merged.minY, b.minY);
                const candMaxX = Math.max(merged.maxX, b.maxX);
                const candMaxY = Math.max(merged.maxY, b.maxY);

                const proseBlocking = (rec.segments || []).some(s =>
                    s.isProse && s.text.length >= 16 &&
                    s.maxX > candMinX + 8 && s.minX < candMaxX - 8 &&
                    ((s.minY > Math.min(merged.maxY, b.maxY) - 4 && s.maxY < Math.max(merged.minY, b.minY) + 4))
                );
                if (proseBlocking) continue;

                if (candMinX !== merged.minX || candMinY !== merged.minY || candMaxX !== merged.maxX || candMaxY !== merged.maxY) {
                    merged.minX = candMinX;
                    merged.minY = candMinY;
                    merged.maxX = candMaxX;
                    merged.maxY = candMaxY;
                    changed = true;
                }
            }
        }
        return merged;
    }

    function chooseBestDiagramInSegment(seg, options = {}) {
        const {
            needsImg = false,
            hasAutoTable = false,
            claimedBoxes = []
        } = options;
        if (!needsImg) return null;

        const rec = seg.rec;
        const isTextPdf = (rec.textItems || []).length >= 10;

        let vecBoxes = (rec.visualBoxes || []).filter(vb => {
            const cy = (vb.minY + vb.maxY) / 2;
            const cx = (vb.minX + vb.maxX) / 2;
            if (cy < seg.yTop - 10 || cy > seg.yBottom + 12) return false;
            if (cx < seg.xMin - 8 || cx > seg.xMax + 8) return false;
            if (isTextContainerBox(vb, rec)) return false;
            if (boxOverlapWithClaimed(vb, claimedBoxes)) return false;
            if (hasAutoTable && !needsImg && isBoundedTableBox(vb, rec)) return false;
            return true;
        });

        let boxes = vecBoxes;
        let usedPixel = false;

        if (boxes.length === 0 && (needsImg || !isTextPdf)) {
            boxes = detectPixelConnectedComponentsInSegment(seg, claimedBoxes);
            usedPixel = true;
        }
        if (!boxes || boxes.length === 0) return null;

        const rasters = boxes.filter(b => b.isRaster);
        if (rasters.length > 0) {
            const combinedRaster = mergeCompanionRasters(rasters, seg);
            return { seg, box: combinedRaster, isMultiOption: false, usedPixel: false, score: 200 };
        }

        if (looksLikeMultiOptionGraphs(boxes, seg)) {
            const uMinX = Math.min(...boxes.map(b => b.minX));
            const uMinY = Math.min(...boxes.map(b => b.minY));
            const uMaxX = Math.max(...boxes.map(b => b.maxX));
            const uMaxY = Math.max(...boxes.map(b => b.maxY));
            return {
                seg,
                box: { minX: uMinX, minY: uMinY, maxX: uMaxX, maxY: uMaxY, isRaster: false },
                isMultiOption: true,
                usedPixel,
                score: 140
            };
        }

        const scored = boxes.map(b => {
            const bw = b.maxX - b.minX;
            const bh = b.maxY - b.minY;
            const area = bw * bh;
            let sc = Math.min(100, area / 1200);
            if (bw >= 70 && bh >= 70) sc += 30;
            if (!usedPixel) sc += 15;
            return { b, sc };
        });
        scored.sort((a, b) => b.sc - a.sc);
        const bestBox = mergeNearbySatellites(scored[0].b, boxes, rec);
        return { seg, box: bestBox, isMultiOption: false, usedPixel, score: scored[0].sc };
    }

    function cropBestDiagramFromAnchor(anchor, options = {}) {
        const {
            needsImg = false,
            hasAutoTable = false,
            claimedByPageMap = {}
        } = options;
        if (!needsImg || anchor.isSolutionLike) return null;

        const trySegmentList = (segList) => {
            let bestPick = null;
            for (let i = 0; i < segList.length; i++) {
                const seg = segList[i];
                if (seg.rec && seg.rec.isSolutionPage) continue;
                const pageKey = `${anchor.pdfId}__p${seg.pageNum}`;
                const claimedBoxes = claimedByPageMap[pageKey] || [];
                const picked = chooseBestDiagramInSegment(seg, {
                    needsImg,
                    hasAutoTable,
                    claimedBoxes
                });
                if (picked && (!bestPick || picked.score > bestPick.score)) {
                    bestPick = picked;
                }
            }
            return bestPick;
        };

        let picked = trySegmentList(anchor.segments || []);
        if (!picked && anchor.fallbackSegments && anchor.fallbackSegments !== anchor.segments) {
            picked = trySegmentList(anchor.fallbackSegments);
        }
        if (!picked) return null;

        const refined = refineDiagramCropBox(picked.seg, picked);
        if (refined.w < 28 || refined.h < 28) return null;

        return {
            seg: picked.seg,
            rect: refined,
            isCrossPage: Boolean(picked.seg.isContinuation),
            pageNum: picked.seg.pageNum,
            rec: picked.seg.rec
        };
    }

    // =========================================================================
    // ĐIỂM VÀO CHÍNH: CHỈ CẮT ẢNH CHO CÂU THỰC SỰ CẦN ẢNH (KHÔNG CẮT NHẦM CÂU CHỮ)
    // =========================================================================
    function runSmartMultiPdfAutoExtract(params) {
        const { pdfDocs, examObj, parseQuestionAddressInfo, renderScale = 2.0 } = params;
        if (!examObj || !Array.isArray(examObj.questions) || !Array.isArray(pdfDocs) || pdfDocs.length === 0) {
            return { resultsByQIdx: [], warningsByQIdx: {} };
        }

        pdfDocs.forEach(doc => {
            if (!doc.anchors) analyzePdfDocument(doc, renderScale);
        });

        const alignedMatches = alignQuestionsAcrossPdfs(examObj.questions, pdfDocs, parseQuestionAddressInfo);
        const resultsByQIdx = [];
        const warningsByQIdx = {};
        const claimedByPageMap = {};

        const registerClaim = (pdfId, pageNum, rect, qIdx) => {
            const pageKey = `${pdfId}__p${pageNum}`;
            if (!claimedByPageMap[pageKey]) claimedByPageMap[pageKey] = [];
            claimedByPageMap[pageKey].push({
                minX: rect.x,
                minY: rect.y,
                maxX: rect.x + rect.w,
                maxY: rect.y + rect.h,
                qIdx
            });
        };

        const qInfos = examObj.questions.map((q, idx) => {
            const addr = parseQuestionAddressInfo(q, q.imageKey || `q_${idx + 1}`);
            const needsImg = detectQuestionNeedsImage(q, addr);
            return {
                q,
                idx,
                addr,
                needsImg,
                hasAutoTable: Boolean(q && q._hasAutoTable),
                match: alignedMatches[idx]
            };
        });

        qInfos.forEach(info => {
            const { idx, addr, needsImg, hasAutoTable, match } = info;

            // Câu KHÔNG có hình: chỉ ghi vị trí trang PDF (nếu khớp) để tiện đối chiếu, tuyệt đối KHÔNG cắt ảnh
            if (!needsImg) {
                if (match && match.anchor) {
                    resultsByQIdx[idx] = {
                        matched: true,
                        cropped: false,
                        needsImg: false,
                        pdfId: match.anchor.pdfId,
                        pdfIndex: match.anchor.pdfIndex,
                        pdfName: match.anchor.pdfName,
                        pageNum: match.anchor.pageNum,
                        yTop: match.anchor.yTop,
                        qNum: match.anchor.qNum,
                        score: match.score
                    };
                } else {
                    resultsByQIdx[idx] = { matched: false, cropped: false, needsImg: false };
                }
                return;
            }

            if (!match || !match.anchor) {
                resultsByQIdx[idx] = { matched: false, needsImg: true };
                warningsByQIdx[idx] = `Không tìm thấy câu khớp nội dung trên ${pdfDocs.length} file PDF (Câu ${addr.cauNum || (idx + 1)}). Bấm "✂️ Khoanh tay" để chọn vùng thủ công.`;
                return;
            }

            const anchor = match.anchor;
            const cropRes = cropBestDiagramFromAnchor(anchor, {
                needsImg: true,
                hasAutoTable,
                claimedByPageMap
            });

            if (!cropRes) {
                resultsByQIdx[idx] = {
                    matched: true,
                    cropped: false,
                    needsImg: true,
                    pdfId: anchor.pdfId,
                    pdfIndex: anchor.pdfIndex,
                    pdfName: anchor.pdfName,
                    pageNum: anchor.pageNum,
                    yTop: anchor.yTop,
                    qNum: anchor.qNum,
                    score: match.score
                };
                warningsByQIdx[idx] = `Đã khớp [${anchor.pdfName} - Trang ${anchor.pageNum}] nhưng không phát hiện được khung hình vẽ. Bấm vào để kiểm tra và khoanh tay.`;
                return;
            }

            registerClaim(anchor.pdfId, cropRes.pageNum, cropRes.rect, idx);

            resultsByQIdx[idx] = {
                matched: true,
                cropped: true,
                needsImg: true,
                pdfId: anchor.pdfId,
                pdfIndex: anchor.pdfIndex,
                pdfName: anchor.pdfName,
                anchorPageNum: anchor.pageNum,
                pageNum: cropRes.pageNum,
                isCrossPage: cropRes.isCrossPage,
                yTop: cropRes.rect.y,
                anchorYTop: anchor.yTop,
                qNum: anchor.qNum,
                rect: cropRes.rect,
                rec: cropRes.rec,
                score: match.score
            };
        });

        return { resultsByQIdx, warningsByQIdx };
    }

    global.AutoPdfSmartEngine = {
        cleanPdfLineText,
        normalizeWords,
        extractVisualBoxesFromPage,
        analyzePdfDocument,
        detectQuestionNeedsImage,
        runSmartMultiPdfAutoExtract
    };
})(window);
