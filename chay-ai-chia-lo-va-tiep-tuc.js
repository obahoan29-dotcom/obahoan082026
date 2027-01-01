// =============================================================================
// FILE: chay-ai-chia-lo-va-tiep-tuc.js
// BỘ CHẠY SONG SONG ĐA API KEY (1–5 KEY) CHO CẢ FILE DÀI & FILE NGẮN (6 TRANG)
// + CHUỖI ƯU TIÊN TOÁN: gemini-4-hydrogen -> gemini-helium -> gemini-3.8-flash
// + TÁCH THINKING THEO MỤC ĐÍCH: TỰ GIẢI (HIGH) / CÓ SẴN LỜI GIẢI (LOW)
// + RETRY TĂNG DẦN TỪ 5s (5s -> 12s -> 20s -> 30s) GIỮ VỮNG MODEL CHÍNH
// + HẬU KIỂM TỰ GIẢI CHI TIẾT BÙ CHO MỌI CÂU THIẾU LỜI GIẢI (KÈM ĐA GỐC)
// =============================================================================

(function (global) {
    "use strict";

    const LS_BATCH_CFG_KEY = "gais_batch_runner_cfg_v3";
    const LS_LAST_DRAFT_KEY = "gais_last_draft_exam_v1";

    // Thứ tự dự phòng: 1. Hydrogen (chính) -> 2. Helium -> 3. 3.8 Flash -> các model phụ
    const DEFAULT_FALLBACK_ORDER = [
        "gemini-helium",
        "gemini-3.8-flash",
        "gemini-4-neon",
        "gemini-4-carbon",
        "gemini-3.5-flash",
        "gemini-4-hydrogen",
        "gemini-3.5-flash-lite"
    ];

    // Lịch chờ tăng dần từ 5s cho Model chính (5s -> 12s -> 20s -> 30s)
    const PRIMARY_RETRY_DELAYS_MS = [5000, 12000, 20000, 30000];
    // Lịch chờ cho Model dự phòng (5s -> 12s)
    const FALLBACK_RETRY_DELAYS_MS = [5000, 12000];

    function getDefaultConfig() {
        try {
            const raw = localStorage.getItem(LS_BATCH_CFG_KEY) || localStorage.getItem("gais_batch_runner_cfg_v2") || localStorage.getItem("gais_batch_runner_cfg_v1");
            if (raw) {
                const p = JSON.parse(raw);
                const strat = ["auto", "solve_high", "extract_low"].includes(p.thinkingStrategy) ? p.thinkingStrategy : "auto";
                return {
                    outputMode: p.outputMode === "separate" ? "separate" : "merge",
                    thinkingStrategy: strat,
                    evenSplitAcrossKeys: p.evenSplitAcrossKeys !== false,
                    enablePageOverlap: p.enablePageOverlap !== false,
                    enableChunking: p.enableChunking !== false,
                    pdfPagesPerBatch: Math.max(1, Math.min(50, parseInt(p.pdfPagesPerBatch, 10) || 5)),
                    wordQuestionsPerBatch: Math.max(3, Math.min(100, parseInt(p.wordQuestionsPerBatch, 10) || 20)),
                    autoRetryOnOverload: p.autoRetryOnOverload !== false,
                    autoFallbackModel: p.autoFallbackModel !== false,
                    preferredFallbackModel: String(p.preferredFallbackModel || "auto")
                };
            }
        } catch (e) {}
        return {
            outputMode: "merge",
            thinkingStrategy: "auto",
            evenSplitAcrossKeys: true,
            enablePageOverlap: true,
            enableChunking: true,
            pdfPagesPerBatch: 5,
            wordQuestionsPerBatch: 20,
            autoRetryOnOverload: true,
            autoFallbackModel: true,
            preferredFallbackModel: "auto"
        };
    }

    function saveConfig(cfg) {
        try {
            const strat = ["auto", "solve_high", "extract_low"].includes(cfg.thinkingStrategy) ? cfg.thinkingStrategy : "auto";
            localStorage.setItem(LS_BATCH_CFG_KEY, JSON.stringify({
                outputMode: cfg.outputMode === "separate" ? "separate" : "merge",
                thinkingStrategy: strat,
                evenSplitAcrossKeys: Boolean(cfg.evenSplitAcrossKeys !== false),
                enablePageOverlap: Boolean(cfg.enablePageOverlap !== false),
                enableChunking: Boolean(cfg.enableChunking !== false),
                pdfPagesPerBatch: Math.max(1, Math.min(50, parseInt(cfg.pdfPagesPerBatch, 10) || 5)),
                wordQuestionsPerBatch: Math.max(3, Math.min(100, parseInt(cfg.wordQuestionsPerBatch, 10) || 20)),
                autoRetryOnOverload: Boolean(cfg.autoRetryOnOverload),
                autoFallbackModel: Boolean(cfg.autoFallbackModel),
                preferredFallbackModel: String(cfg.preferredFallbackModel || "auto")
            }));
        } catch (e) {}
    }

    function saveDraftSnapshot(examObj, meta = {}) {
        if (!examObj || !Array.isArray(examObj.questions) || examObj.questions.length === 0) return;
        try {
            const compact = {
                savedAt: Date.now(),
                title: examObj.title || "Đề thi nháp",
                questionCount: examObj.questions.length,
                batchDone: meta.batchDone || 0,
                batchTotal: meta.batchTotal || 0,
                examObj
            };
            const str = JSON.stringify(compact);
            if (str.length < 3.2 * 1024 * 1024) {
                localStorage.setItem(LS_LAST_DRAFT_KEY, str);
            }
        } catch (e) {}
    }

    function loadDraftSnapshot() {
        try {
            const raw = localStorage.getItem(LS_LAST_DRAFT_KEY);
            if (!raw) return null;
            const parsed = JSON.parse(raw);
            if (parsed && parsed.examObj && Array.isArray(parsed.examObj.questions) && parsed.examObj.questions.length > 0) {
                return parsed;
            }
        } catch (e) {}
        return null;
    }

    function clearDraftSnapshot() {
        try { localStorage.removeItem(LS_LAST_DRAFT_KEY); } catch (e) {}
    }

    function sleepAbortable(ms, signal) {
        return new Promise((resolve, reject) => {
            if (ms <= 0) { resolve(); return; }
            if (signal && signal.aborted) {
                const err = new Error("Aborted");
                err.name = "AbortError";
                reject(err);
                return;
            }
            const timer = setTimeout(() => {
                if (signal) signal.removeEventListener("abort", onAbort);
                resolve();
            }, ms);
            function onAbort() {
                clearTimeout(timer);
                const err = new Error("Aborted");
                err.name = "AbortError";
                reject(err);
            }
            if (signal) signal.addEventListener("abort", onAbort, { once: true });
        });
    }

    async function sleepWithCountdownAbortable(totalMs, signal, onTick) {
        let remainingSec = Math.max(1, Math.ceil(totalMs / 1000));
        while (remainingSec > 0) {
            if (typeof onTick === "function") {
                try { onTick(remainingSec); } catch (e) {}
            }
            await sleepAbortable(1000, signal);
            remainingSec--;
        }
    }

    function uint8ArrayToBase64(bytes) {
        const chunk = 0x8000;
        let binary = "";
        for (let i = 0; i < bytes.length; i += chunk) {
            binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
        }
        return btoa(binary);
    }

    // =========================================================================
    // TỰ ĐỘNG PHÂN LOẠI THINKING THEO TỪNG LÔ (ĐỀ TRẮNG = HIGH | CÓ LỜI GIẢI = LOW)
    // =========================================================================
    function detectBatchHasDetailedSolutions(batch, state) {
        const solKeywordRe = /(?:lời\s*giải|hướng\s*dẫn\s*giải|giải\s*chi\s*tiết|hướng\s*dẫn\s*chấm|bảng\s*đáp\s*án|chọn\s*[A-D]\b|đáp\s*án\s*(?:đúng\s*)?là\s*[A-D]|cách\s*1\s*:)/gi;

        if (batch.kind === "docx") {
            const txt = String(batch.chunkText || "");
            const hits = txt.match(solKeywordRe) || [];
            if (hits.length >= 2) return true;
            if (/\b(?:Lời\s*giải|Hướng\s*dẫn\s*giải|BẢNG\s*ĐÁP\s*ÁN)\b/i.test(txt)) return true;
            return false;
        }

        if (batch.kind === "pdf" && state && Array.isArray(state.pdfDocs)) {
            const pdfDoc = state.pdfDocs.find(d => d.pdfId === batch.item.pdfId || (d.fileName === batch.fileName && d.fileSize === batch.item.file.size));
            if (!pdfDoc || !Array.isArray(pdfDoc.pages)) return false;

            const startP = batch.coreStart || batch.startPage || 1;
            const endP = batch.coreEnd || batch.endPage || pdfDoc.numPages;
            const totalInBatch = Math.max(1, endP - startP + 1);
            let solPages = 0;

            for (let p = startP; p <= endP; p++) {
                const rec = pdfDoc.pages.find(x => x.pageNum === p);
                if (!rec) continue;
                if (rec.isSolutionPage) {
                    solPages++;
                    continue;
                }
                const pageTxt = Array.isArray(rec.lines) ? rec.lines.map(l => l.text).join(" ") : "";
                const hits = pageTxt.match(solKeywordRe) || [];
                if (hits.length >= 2) solPages++;
            }
            return solPages >= Math.max(1, Math.ceil(totalInBatch * 0.6));
        }

        return false;
    }

    function resolveBatchThinkingLevel(session, batch, state) {
        const strat = session.thinkingStrategy || "auto";
        const baseLvl = String(session.thinkingLevel || "HIGH").toUpperCase();

        if (strat === "extract_low") {
            return { level: "LOW", note: "Đã có lời giải ➔ LOW (nhanh)" };
        }
        if (strat === "solve_high") {
            return { level: baseLvl, note: `Đề cần tự giải ➔ ${baseLvl}` };
        }

        const hasSol = detectBatchHasDetailedSolutions(batch, state);
        if (hasSol) {
            return { level: "LOW", note: "Tự nhận diện có lời giải/ĐA ➔ LOW (nhanh)" };
        }
        return { level: baseLvl, note: `Tự nhận diện đề trắng ➔ ${baseLvl}` };
    }

    function parseWordBlocks(docxPayload) {
        const rawText = String((docxPayload && docxPayload.aiText) || "");
        if (!rawText.trim()) return { lines: [], blocks: [] };

        const lines = rawText.split(/\r?\n/);
        const blocks = [];
        let currentSectionHeader = "";
        let currentBlockLines = [];
        let currentHeaderLabel = "";

        const isSectionRe = /^\s*(?:PHẦN\s+[IVX0-9]+|PART\s+[IVX0-9]+|A\.\s*TRẮC NGHIỆM|B\.\s*TỰ LUẬN)/i;
        const isQuestionStartRe = /^\s*(?:Câu|Bài)\s*\d+\s*[.:)]/i;

        for (let i = 0; i < lines.length; i++) {
            const ln = lines[i];
            if (isSectionRe.test(ln)) {
                if (currentBlockLines.length > 0 && currentHeaderLabel) {
                    blocks.push({ section: currentSectionHeader, lines: currentBlockLines });
                    currentBlockLines = [];
                    currentHeaderLabel = "";
                }
                currentSectionHeader = ln.trim();
                currentBlockLines.push(ln);
                continue;
            }
            if (isQuestionStartRe.test(ln)) {
                if (currentBlockLines.length > 0 && currentHeaderLabel) {
                    blocks.push({ section: currentSectionHeader, lines: currentBlockLines });
                    currentBlockLines = [];
                }
                currentHeaderLabel = ln.trim();
                currentBlockLines.push(ln);
                continue;
            }
            currentBlockLines.push(ln);
        }
        if (currentBlockLines.length > 0) {
            blocks.push({ section: currentSectionHeader, lines: currentBlockLines });
        }
        return { lines, blocks };
    }

    function splitDocxTextEvenly(docxPayload, cfg, fileCount, activeKeyCount) {
        const { lines, blocks } = parseWordBlocks(docxPayload);
        const allMedia = (docxPayload && docxPayload.mediaList) || [];
        if (!lines.length) {
            return [{ text: "", label: "Đoạn 1", mediaList: allMedia }];
        }

        const shouldSplit = cfg.enableChunking || (cfg.evenSplitAcrossKeys && activeKeyCount > 1);
        if (!shouldSplit) {
            return [{ text: docxPayload.aiText, label: "Toàn bộ file", mediaList: allMedia }];
        }

        const chunks = [];
        if (blocks.length <= 1) {
            const maxChars = (cfg.evenSplitAcrossKeys && activeKeyCount > 1)
                ? Math.max(2500, Math.ceil(docxPayload.aiText.length / Math.max(1, Math.ceil(activeKeyCount / fileCount))))
                : 12000;
            let buf = [], charSum = 0;
            for (const ln of lines) {
                buf.push(ln);
                charSum += ln.length + 1;
                if (charSum >= maxChars) {
                    chunks.push({ text: buf.join("\n"), label: `Đoạn ${chunks.length + 1}` });
                    buf = []; charSum = 0;
                }
            }
            if (buf.length) chunks.push({ text: buf.join("\n"), label: `Đoạn ${chunks.length + 1}` });
        } else {
            const maxQs = Math.max(2, cfg.wordQuestionsPerBatch || 20);
            const baseBatches = Math.ceil(blocks.length / maxQs);
            const minEvenBatches = (cfg.evenSplitAcrossKeys && activeKeyCount > 1)
                ? Math.max(1, Math.ceil(activeKeyCount / Math.max(1, fileCount)))
                : 1;
            const totalChunks = Math.min(blocks.length, Math.max(baseBatches, minEvenBatches));

            const baseSize = Math.floor(blocks.length / totalChunks);
            const rem = blocks.length % totalChunks;
            let cursor = 0;

            for (let c = 0; c < totalChunks; c++) {
                const len = baseSize + (c < rem ? 1 : 0);
                const slice = blocks.slice(cursor, cursor + len);
                const startIdx = cursor + 1;
                const endIdx = cursor + slice.length;
                cursor += len;

                const firstSec = slice[0] && slice[0].section ? slice[0].section : "";
                const bodyParts = [];
                let lastSec = "";
                slice.forEach((b, bIdx) => {
                    if (bIdx === 0 && firstSec && !b.lines.some(l => l.trim() === firstSec)) {
                        bodyParts.push(firstSec);
                        lastSec = firstSec;
                    } else if (b.section && b.section !== lastSec && !b.lines.some(l => l.trim() === b.section)) {
                        bodyParts.push(b.section);
                        lastSec = b.section;
                    }
                    bodyParts.push(b.lines.join("\n"));
                });
                chunks.push({
                    text: bodyParts.join("\n"),
                    label: `Khối câu ${startIdx}–${endIdx}/${blocks.length}`
                });
            }
        }

        return chunks.map((ch) => {
            const usedMedia = allMedia.filter(m => ch.text.includes(`[ẢNH_${m.index}:`) || ch.text.includes(m.filename));
            return { text: ch.text, label: ch.label, mediaList: usedMedia };
        });
    }

    async function getPdfLibDocCached(item) {
        if (item._pdfLibDoc) return item._pdfLibDoc;
        if (!global.PDFLib || !global.PDFLib.PDFDocument) return null;
        try {
            const buf = await item.file.arrayBuffer();
            item._pdfLibDoc = await global.PDFLib.PDFDocument.load(buf, { ignoreEncryption: true });
            return item._pdfLibDoc;
        } catch (e) {
            return null;
        }
    }

    async function getPdfPageCountForItem(item, state) {
        const pdfDocEntry = (state && state.pdfDocs || []).find(d => d.pdfId === item.pdfId || (d.fileName === item.file.name && d.fileSize === item.file.size));
        if (pdfDocEntry && pdfDocEntry.numPages) return pdfDocEntry.numPages;
        const libDoc = await getPdfLibDocCached(item);
        if (libDoc) return libDoc.getPageCount();
        if (global.pdfjsLib) {
            const doc = await global.pdfjsLib.getDocument({ data: await item.file.arrayBuffer() }).promise;
            return doc.numPages;
        }
        return 1;
    }

    async function buildPdfSliceParts(batch, state, workerApiKey, log) {
        const { item, startPage, endPage, totalPages } = batch;
        const pdfParts = [];

        if (startPage === 1 && endPage === totalPages) {
            if (item.file.size <= 14 * 1024 * 1024) {
                const b64 = uint8ArrayToBase64(new Uint8Array(await item.file.arrayBuffer()));
                pdfParts.push({ inline_data: { mime_type: "application/pdf", data: b64 } });
                return pdfParts;
            }
            if (global.GoogleAiStudioEngine && global.GoogleAiStudioEngine.uploadFileToGeminiFilesApi) {
                log(`☁️ File PDF lớn >14MB, đang tải lên Gemini File API bằng Key hiện tại...`);
                const uri = await global.GoogleAiStudioEngine.uploadFileToGeminiFilesApi(workerApiKey, item.file, "application/pdf");
                pdfParts.push({ file_data: { mime_type: "application/pdf", file_uri: uri } });
                return pdfParts;
            }
        }

        const libDoc = await getPdfLibDocCached(item);
        if (libDoc && global.PDFLib && global.PDFLib.PDFDocument) {
            try {
                const subDoc = await global.PDFLib.PDFDocument.create();
                const indices = [];
                for (let p = startPage; p <= endPage; p++) indices.push(p - 1);
                const copied = await subDoc.copyPages(libDoc, indices);
                copied.forEach(pg => subDoc.addPage(pg));
                const bytes = await subDoc.save();
                if (bytes.length <= 14 * 1024 * 1024) {
                    pdfParts.push({ inline_data: { mime_type: "application/pdf", data: uint8ArrayToBase64(bytes) } });
                    return pdfParts;
                }
            } catch (err) {
                log(`⚠️ Cắt PDF bằng pdf-lib lỗi (${err.message}), chuyển sang ảnh trang...`);
            }
        }

        const pdfDocEntry = (state && state.pdfDocs || []).find(d => d.pdfId === item.pdfId || (d.fileName === item.file.name && d.fileSize === item.file.size));
        if (pdfDocEntry && Array.isArray(pdfDocEntry.pages)) {
            for (let p = startPage; p <= endPage; p++) {
                const rec = pdfDocEntry.pages.find(x => x.pageNum === p);
                if (rec && rec.canvas) {
                    const jpgUrl = rec.canvas.toDataURL("image/jpeg", 0.88);
                    pdfParts.push({ text: `[ẢNH TRANG GỐC ${p}/${totalPages} của ${item.file.name}]:` });
                    pdfParts.push({ inline_data: { mime_type: "image/jpeg", data: jpgUrl.split(",")[1] } });
                }
            }
            if (pdfParts.length > 0) return pdfParts;
        }

        throw new Error(`Không thể đóng gói các trang ${startPage}–${endPage} của file ${item.file.name}`);
    }

    async function buildBatchPlan(inputItems, state, cfg, activeKeyCount) {
        const plan = [];
        const fileSlots = [];
        const fileCount = Math.max(1, inputItems.length);
        const keyCnt = Math.max(1, activeKeyCount || 1);

        for (let fIdx = 0; fIdx < inputItems.length; fIdx++) {
            const item = inputItems[fIdx];
            const sourceNo = fIdx + 1;
            const fileId = item.id || `file_${sourceNo}`;

            fileSlots.push({
                fileId,
                fileName: item.file.name,
                kind: item.kind,
                pdfId: item.pdfId || "",
                sourceNo
            });

            if (item.kind === "pdf") {
                const totalPages = await getPdfPageCountForItem(item, state);
                const maxPagesPerBatch = Math.max(1, cfg.pdfPagesPerBatch || 5);
                const shouldSplit = cfg.enableChunking || (cfg.evenSplitAcrossKeys && keyCnt > 1 && totalPages > 1);

                let batchesForFile = 1;
                if (shouldSplit && totalPages > 1) {
                    const baseByMax = cfg.enableChunking ? Math.ceil(totalPages / maxPagesPerBatch) : 1;
                    const minEven = (cfg.evenSplitAcrossKeys && keyCnt > 1)
                        ? Math.max(1, Math.ceil(keyCnt / fileCount))
                        : 1;
                    batchesForFile = Math.min(totalPages, Math.max(baseByMax, minEven));
                }

                const basePages = Math.floor(totalPages / batchesForFile);
                const remPages = totalPages % batchesForFile;
                let cursor = 1;

                for (let b = 0; b < batchesForFile; b++) {
                    const len = basePages + (b < remPages ? 1 : 0);
                    const coreStart = cursor;
                    const coreEnd = cursor + len - 1;
                    cursor = coreEnd + 1;

                    const useOverlap = (cfg.enablePageOverlap !== false) && batchesForFile > 1 && coreEnd < totalPages;
                    const sendStart = coreStart;
                    const sendEnd = useOverlap ? (coreEnd + 1) : coreEnd;

                    const rangeText = coreStart === coreEnd
                        ? `Trang chính ${coreStart}${useOverlap ? ` (đọc gối tr.${sendEnd})` : ""}`
                        : `Trang chính ${coreStart}–${coreEnd}${useOverlap ? ` (đọc gối tr.${sendEnd})` : ""}`;

                    plan.push({
                        batchIndex: plan.length,
                        kind: "pdf",
                        fileId,
                        sourceNo,
                        fileName: item.file.name,
                        item,
                        coreStart,
                        coreEnd,
                        startPage: sendStart,
                        endPage: sendEnd,
                        totalPages,
                        hasOverlapTail: useOverlap,
                        _status: "pending",
                        label: `No${sourceNo} (${item.file.name}) • ${rangeText}/${totalPages}`
                    });
                }
            } else if (item.kind === "docx") {
                const d = item.docxPayload;
                const chunks = splitDocxTextEvenly(d, cfg, fileCount, keyCnt);
                chunks.forEach((ch) => {
                    plan.push({
                        batchIndex: plan.length,
                        kind: "docx",
                        fileId,
                        sourceNo,
                        fileName: d.fileName,
                        item,
                        chunkText: ch.text,
                        mediaList: ch.mediaList || [],
                        _status: "pending",
                        label: `No${sourceNo} (${d.fileName}) • ${ch.label}`
                    });
                });
            }
        }
        return { plan, fileSlots };
    }

    function getLastQuestionsAnchorText(targetExamObj, count = 3) {
        if (!targetExamObj || !Array.isArray(targetExamObj.questions) || targetExamObj.questions.length === 0) {
            return "";
        }
        const tail = targetExamObj.questions.slice(-count);
        return tail.map((q) => {
            const firstLines = String(q.question || "").split(/\r?\n/).slice(0, 3).join(" ").slice(0, 180);
            return `- Câu ID ${q.id || "?"} (Phần ${q.part || (q.statements ? 2 : (q.correctAnswer !== undefined ? 3 : 1))}): ${firstLines}...`;
        }).join("\n");
    }

    function buildBatchInstructionText(params) {
        const {
            promptText,
            extraNote,
            batch,
            totalBatches,
            outputMode,
            batchExamObjSoFar,
            isContinuation,
            continuationAttempt
        } = params;

        const AI = global.GoogleAiStudioEngine;
        const chunks = [
            "=== YÊU CẦU TỪ GIÁO VIÊN ===",
            String(promptText || "").trim()
        ];

        if (extraNote && extraNote.trim()) {
            chunks.push(`=== GHI CHÚ BỔ SUNG CHO ĐỢT ĐỀ NÀY ===\n${extraNote.trim()}`);
        }

        chunks.push(`=== QUY CHUẨN JSON HỆ THỐNG ===\n${AI.SYSTEM_JSON_CONTRACT}`);

        const contextLines = [
            `=== NGỮ CẢNH XỬ LÝ LÔ ${batch.batchIndex + 1}/${totalBatches} ===`,
            `- Nguồn tài liệu hiện tại là No${batch.sourceNo}: ${batch.fileName}.`,
            outputMode === "separate"
                ? `- CHẾ ĐỘ TÁCH RIÊNG TỪNG FILE: Hãy đặt "title" và "maDe" đúng theo đề ${batch.fileName} này.`
                : `- CHẾ ĐỘ GỘP CHUNG: Các câu từ file này sẽ gộp chung vào bộ đề tổng hợp.`,
            `- BẮT BUỘC đặt tiền tố dòng đầu mỗi câu đúng chuẩn: "// No${batch.sourceNo} - ${batch.fileName}/TRANG X(trX) - PHẦN ... - CÂU Y\\n".`,
            `- NHẮC LẠI BẮT BUỘC: Mọi câu hỏi trong "questions[]" PHẢI có trường "explanation" là LỜI GIẢI CHI TIẾT TỪNG BƯỚC bằng LaTeX (cấm tuyệt đối chỉ ghi "Đáp án D").`
        ];

        if (batch.kind === "pdf") {
            if (batch.startPage > 1 || batch.endPage < batch.totalPages) {
                contextLines.push(
                    `- Tệp PDF con đính kèm lần này gồm từ TRANG GỐC ${batch.startPage} đến TRANG GỐC ${batch.endPage} (tổng tài liệu có ${batch.totalPages} trang).`,
                    `- QUY TẮC ÁNH XẠ SỐ TRANG BẮT BUỘC: Trang thứ 1 trong tệp PDF con tương ứng với TRANG GỐC ${batch.startPage} (ghi TRANG ${batch.startPage}(tr${batch.startPage}) và imageKey dạng no${batch.sourceNo}_p${batch.startPage}_c...); lần lượt đến TRANG GỐC ${batch.endPage}.`,
                    `- PHẠM VI CÂU CẦN LẤY (CỰC KỲ QUAN TRỌNG ĐỂ KHÔNG TRÙNG & KHÔNG ĐỨT CÂU):`,
                    `  • CHỈ lấy các câu hỏi có điểm BẮT ĐẦU nằm trong vùng TRANG CHÍNH ${batch.coreStart} đến ${batch.coreEnd}.`,
                    batch.coreStart > 1
                        ? `  • Ở đầu TRANG ${batch.coreStart}, nếu thấy phần đuôi/đáp án C, D của một câu bị vắt từ trang ${batch.coreStart - 1} sang thì BỎ QUA phần đuôi đó (lô trước đã lấy trọn rồi).`
                        : "",
                    batch.hasOverlapTail
                        ? `  • TRANG GỐI ĐẦU ${batch.endPage} ở cuối file con CHỈ dùng để đọc nốt phần đuôi/phương án/hình vẽ của câu cuối trang ${batch.coreEnd} nếu bị vắt sang; TUYỆT ĐỐI KHÔNG lấy các câu hỏi mới bắt đầu từ TRANG ${batch.endPage}!`
                        : "",
                    `- QUY TẮC KHI GẶP TRANG ĐÁP ÁN / LỜI GIẢI CUỐI ĐỀ (không có câu hỏi đề bài mới):`,
                    `  • Trả về "questions": [] và liệt kê đáp án vào "answerUpdates": [{"maDe":"101","cau":1,"part":1,"correct":0,"explanation":""}].`,
                    `  • Nếu trang này CHỈ có Bảng đáp án ngắn (A/B/C/D, Đúng/Sai) thì đặt "explanation": "" (hệ thống sẽ giữ hoặc tự giải chi tiết ở bước sau, KHÔNG viết dòng cụt "Đáp án D" vào explanation). Chỉ điền "explanation": "(Lời giải gốc) ..." khi trang đó thực sự có LỜI GIẢI CHI TIẾT từng bước!`
                );
            }
        } else {
            contextLines.push(`- Đang xử lý đoạn: ${batch.label}. Hãy trích xuất đầy đủ các câu hỏi trong đoạn văn bản này (kèm "wordMediaRefs": [số ảnh] nếu có [ẢNH_n:...], và giải chi tiết từng bước vào "explanation").`);
        }

        if (isContinuation && batchExamObjSoFar) {
            const anchorTxt = getLastQuestionsAnchorText(batchExamObjSoFar, 3);
            if (anchorTxt) {
                contextLines.push(
                    `⚠️ ĐÂY LÀ LƯỢT CHẠY TIẾP TỤC TRONG LÔ NÀY (Lần nối #${continuationAttempt}) DO LƯỢT TRƯỚC BỊ NGẮT GIỮA CHỪNG:`,
                    `- CÁC CÂU ĐÃ XUẤT XONG TRONG LÔ NÀY (KHÔNG ĐƯỢC LẶP LẠI):\n${anchorTxt}`,
                    `- Hãy tiếp tục xuất các câu còn lại ngay sau câu cuối cùng trên cho hết phạm vi lô.`
                );
            }
        }

        chunks.push(contextLines.filter(Boolean).join("\n"));
        return chunks.join("\n\n");
    }

    function buildFallbackModelQueue(primaryModel, preferredFallback, availableModelIds) {
        const cleanPrimary = String(primaryModel || "").trim().replace(/^models\//, "");
        const queue = [];
        const addIfValid = (mId) => {
            const c = String(mId || "").trim().replace(/^models\//, "");
            if (c && c !== cleanPrimary && !queue.includes(c)) queue.push(c);
        };

        if (preferredFallback && preferredFallback !== "auto") {
            addIfValid(preferredFallback);
        }
        DEFAULT_FALLBACK_ORDER.forEach(addIfValid);
        if (Array.isArray(availableModelIds)) {
            availableModelIds.forEach(addIfValid);
        }
        return queue;
    }

    // =========================================================================
    // CHUỖI ƯU TIÊN: 1. HYDROGEN (CHỜ 5s-12s-20s-30s) -> 2. HELIUM (5s-12s) -> 3. 3.8-FLASH
    // =========================================================================
    async function callSingleRequestWithFallback(session, keyObj, batch, parts, batchThinkingInfo, log, onProgress, onKeyStatus, activeWorkersGetter) {
        const AI = global.GoogleAiStudioEngine;
        const primaryModel = String(session.primaryModel || session.currentModel).replace(/^models\//, "");
        let activeModel = primaryModel;
        let isUsingPrimary = true;

        const fallbackQueue = session.autoFallbackModel
            ? buildFallbackModelQueue(primaryModel, session.preferredFallbackModel, session.availableModelIds)
            : [];

        let fallbackCursor = 0;
        let retryIdxInCurrentModel = 0;
        const batchNumDisplay = (batch && batch.batchIndex !== undefined) ? `Lô ${batch.batchIndex + 1}` : (batch.displayTag || "Giải bù");

        while (true) {
            if (session.abortCtrl && session.abortCtrl.signal.aborted) {
                const err = new Error("Aborted");
                err.name = "AbortError";
                throw err;
            }

            const batchThinkingLvl = batchThinkingInfo.level;
            const resolvedThinking = AI.normalizeThinkingLevelForModel(activeModel, batchThinkingLvl);
            const shortModel = activeModel.replace("gemini-", "");

            onKeyStatus(keyObj.slotIdx, "running", `⚡ ${batchNumDisplay} (${shortModel} • ${resolvedThinking || "AUTO"})`);
            log(`🚀 [K${keyObj.slotIdx + 1} • ${batchNumDisplay}] Gọi ${activeModel} (Thinking: ${resolvedThinking || "Mặc định"} — ${batchThinkingInfo.note})...`);

            let announcedWriting = false;
            try {
                const res = await AI.callGeminiGenerateContent({
                    apiKey: keyObj.key,
                    model: activeModel,
                    thinkingLevel: batchThinkingLvl,
                    parts,
                    maxOutputTokens: 65536,
                    signal: session.abortCtrl ? session.abortCtrl.signal : undefined,
                    onStreamChunk: (st) => {
                        if (st.phase === "writing" && !announcedWriting) {
                            announcedWriting = true;
                            log(`📡 [K${keyObj.slotIdx + 1} • ${batchNumDisplay}] Đang nhận JSON từ ${activeModel}...`);
                        }
                        const laneText = st.phase === "writing"
                            ? `${batchNumDisplay}: ${st.outTextLength.toLocaleString("vi-VN")} kt`
                            : `${batchNumDisplay} (${shortModel}/${resolvedThinking || "AUTO"}): Đang nghĩ...`;

                        onKeyStatus(keyObj.slotIdx, "running", `⚡ ${batchNumDisplay}`);
                        onProgress({
                            status: "running",
                            keySlotIdx: keyObj.slotIdx,
                            laneText,
                            doneCount: session.plan.filter(b => b._status === "done").length,
                            totalBatches: session.plan.length,
                            questionCount: countTotalQuestionsInSession(session),
                            label: batch.label,
                            model: activeModel,
                            activeWorkers: activeWorkersGetter(),
                            hasNewData: false
                        });
                    }
                });
                return res;
            } catch (err) {
                if (err && err.name === "AbortError") throw err;
                if (AI.isFatalKeyError && AI.isFatalKeyError(err)) {
                    err.isDeadKey = true;
                    throw err;
                }

                const isOverload = AI.isTransientOverloadError(err);
                if (!isOverload) throw err;

                const schedule = session.autoRetryOnOverload
                    ? (isUsingPrimary ? PRIMARY_RETRY_DELAYS_MS : FALLBACK_RETRY_DELAYS_MS)
                    : [];

                if (retryIdxInCurrentModel < schedule.length) {
                    const waitMs = schedule[retryIdxInCurrentModel];
                    const attemptNo = retryIdxInCurrentModel + 1;
                    const maxAttempts = schedule.length;
                    retryIdxInCurrentModel++;

                    log(`⏳ [K${keyObj.slotIdx + 1} • ${batchNumDisplay}] ${activeModel} đang bận (${err.message}). Chờ ${Math.round(waitMs / 1000)}s thử lại (lần ${attemptNo}/${maxAttempts})...`);

                    await sleepWithCountdownAbortable(waitMs, session.abortCtrl ? session.abortCtrl.signal : undefined, (secLeft) => {
                        onKeyStatus(keyObj.slotIdx, "warn", `⏳ ${shortModel} (${secLeft}s • ${attemptNo}/${maxAttempts})`);
                        onProgress({
                            status: "running",
                            keySlotIdx: keyObj.slotIdx,
                            laneText: `${batchNumDisplay}: Chờ ${shortModel} ${secLeft}s (${attemptNo}/${maxAttempts})`,
                            doneCount: session.plan.filter(b => b._status === "done").length,
                            totalBatches: session.plan.length,
                            questionCount: countTotalQuestionsInSession(session),
                            label: batch.label,
                            model: activeModel,
                            activeWorkers: activeWorkersGetter(),
                            hasNewData: false
                        });
                    });
                    continue;
                }

                if (session.autoFallbackModel && fallbackCursor < fallbackQueue.length) {
                    const nextModel = fallbackQueue[fallbackCursor++];
                    isUsingPrimary = (nextModel === primaryModel);
                    retryIdxInCurrentModel = 0;
                    onKeyStatus(keyObj.slotIdx, "warn", `🔁 Đổi ${nextModel.replace("gemini-", "")}`);
                    log(`🔁 [K${keyObj.slotIdx + 1}] ${activeModel} quá tải quá lâu ➔ Chuyển sang [${nextModel}] để xử lý ${batchNumDisplay}...`);
                    activeModel = nextModel;
                    await sleepAbortable(1000, session.abortCtrl ? session.abortCtrl.signal : undefined);
                    continue;
                }

                err.isDeadKey = true;
                throw err;
            }
        }
    }

    // =========================================================================
    // HẬU KIỂM: TỰ GIẢI CHI TIẾT BÙ SONG SONG CHO MỌI CÂU THIẾU / BỊ CỤT LỜI GIẢI
    // =========================================================================
    function formatKnownCorrectAnswerHint(q, MC) {
        if (!q) return "";
        const p = MC.getQuestionPartNum(q);
        const letters = ["A", "B", "C", "D"];
        if (p === 1 && Array.isArray(q.options)) {
            let idx = -1;
            if (typeof q.correct === "number") idx = q.correct;
            else if (typeof q.correct === "string") idx = letters.indexOf(q.correct.trim().toUpperCase());
            if (idx >= 0 && idx < q.options.length) {
                return `Đáp án đúng đã biết (ĐA gốc): ${letters[idx]} (${String(q.options[idx] || "")})`;
            }
        }
        if (p === 2 && Array.isArray(q.statements)) {
            const items = q.statements.map((st, sIdx) => {
                const lbl = (st && st.id) || ["a", "b", "c", "d"][sIdx] || String(sIdx + 1);
                const val = st ? (st.correct !== undefined ? st.correct : (st.answer !== undefined ? st.answer : st.dapan)) : false;
                const isT = val === true || String(val).toLowerCase() === "true" || String(val).toLowerCase() === "đúng";
                return `${lbl}: ${isT ? "Đúng" : "Sai"}`;
            });
            if (items.length) return `Đáp án đúng đã biết (ĐA gốc): ${items.join(", ")}`;
        }
        const ans = q.correctAnswer !== undefined ? q.correctAnswer : (q.correct_answer !== undefined ? q.correct_answer : (q.correct !== undefined ? q.correct : q.answer));
        if (ans !== undefined && ans !== null && String(ans).trim() !== "") {
            return `Đáp số đúng đã biết (ĐA gốc): ${String(ans)}`;
        }
        return "Chưa có đáp án gốc — AI tự giải chính xác rồi trình bày chi tiết từng bước.";
    }

    function collectRelevantPdfPageImagesForQuestions(qList, state, MC) {
        const parts = [];
        if (!state || !Array.isArray(state.pdfDocs) || !state.pdfDocs.length) return parts;
        const added = new Set();

        for (let i = 0; i < qList.length; i++) {
            if (added.size >= 4) break;
            const q = qList[i];
            const rawQ = String(q.question || "");
            const hasImg = q.needsImage === true || /\[câu này có ảnh|hình vẽ|đồ thị|bảng biến thiên|bảng xét dấu/i.test(rawQ);
            if (!hasImg) continue;

            const addr = MC.parseQuestionAddressInfo(q, q.imageKey);
            if (!addr.trangNum) continue;

            let doc = null;
            if (addr.noLabel && Array.isArray(state.inputItems)) {
                const noM = addr.noLabel.match(/(\d+)/);
                if (noM) {
                    const it = state.inputItems[parseInt(noM[1], 10) - 1];
                    if (it && it.pdfId) doc = state.pdfDocs.find(d => d.pdfId === it.pdfId);
                }
            }
            if (!doc) doc = state.pdfDocs[0];
            if (!doc || !Array.isArray(doc.pages)) continue;

            const rec = doc.pages.find(r => r.printedPage === addr.trangNum) || doc.pages.find(r => r.pageNum === addr.trangNum);
            if (!rec || !rec.canvas) continue;

            const key = `${doc.pdfId}_p${rec.pageNum}`;
            if (added.has(key)) continue;
            added.add(key);

            const jpgUrl = rec.canvas.toDataURL("image/jpeg", 0.82);
            parts.push({ text: `[ẢNH TRANG ĐỀ ${rec.pageNum} (${doc.fileName}) để quan sát hình vẽ/đồ thị]:` });
            parts.push({ inline_data: { mime_type: "image/jpeg", data: jpgUrl.split(",")[1] } });
        }
        return parts;
    }

    async function fillMissingExplanationsForSingleExam(session, examObj, examLabel, callbacks) {
        const AI = global.GoogleAiStudioEngine;
        const MC = global.ExamMediaCropModule;
        const log = callbacks.onLog || (() => {});
        const onProgress = callbacks.onProgress || (() => {});
        const onKeyStatus = callbacks.onKeyStatus || (() => {});

        if (!examObj || !Array.isArray(examObj.questions) || !examObj.questions.length) return;
        const isDetailed = MC.isDetailedExplanationText || ((s) => String(s || "").trim().length >= 35);

        const missingList = examObj.questions.filter(q => !isDetailed(q.explanation));
        if (!missingList.length) return;

        log(`🧠 [${examLabel}] Phát hiện ${missingList.length} câu chưa có lời giải chi tiết (chỉ mới có đáp án ngắn). Đang tự giải chi tiết song song bằng ${session.primaryModel}...`);

        const CHUNK_SIZE = 7;
        const explainChunks = [];
        for (let i = 0; i < missingList.length; i += CHUNK_SIZE) {
            explainChunks.push(missingList.slice(i, i + CHUNK_SIZE));
        }

        const chunkQueue = explainChunks.map((qs, idx) => ({ idx, qs }));
        const totalChunks = chunkQueue.length;
        const healthyKeys = session.apiKeys.filter(k => !k._dead);
        if (!healthyKeys.length) return;

        let activeWorkers = 0;
        const runExplainWorker = async (keyObj, wIdx) => {
            activeWorkers++;
            try {
                if (wIdx > 0) await sleepAbortable(wIdx * 700, session.abortCtrl.signal);
                while (chunkQueue.length > 0) {
                    if (session.abortCtrl.signal.aborted || keyObj._dead) break;
                    const job = chunkQueue.shift();
                    if (!job) break;

                    const qPayloadLines = job.qs.map((q) => {
                        const p = MC.getQuestionPartNum(q);
                        const hint = formatKnownCorrectAnswerHint(q, MC);
                        let ansDetail = "";
                        if (p === 1 && Array.isArray(q.options)) {
                            const letters = ["A", "B", "C", "D"];
                            ansDetail = q.options.map((o, oi) => `${letters[oi] || oi + 1}. ${o}`).join(" | ");
                        } else if (p === 2 && Array.isArray(q.statements)) {
                            ansDetail = q.statements.map((st, si) => `${st.id || ["a", "b", "c", "d"][si]}) ${st.statement || st.text || ""}`).join("\n");
                        }
                        return [
                            `--- CÂU ID=${q.id} (Phần ${p}) ---`,
                            `Đề bài: ${String(q.question || "").trim()}`,
                            ansDetail ? `Các lựa chọn/ý:\n${ansDetail}` : "",
                            `>>> ${hint}`
                        ].filter(Boolean).join("\n");
                    }).join("\n\n");

                    const promptStr = [
                        `NHIỆM VỤ: Hãy viết LỜI GIẢI CHI TIẾT TỪNG BƯỚC bằng LaTeX ($...$) cho ${job.qs.length} câu hỏi dưới đây.`,
                        `QUY TẮC BẮT BUỘC:`,
                        `1. Với mỗi câu đã ghi "Đáp án đúng đã biết (ĐA gốc)", hãy giải chi tiết từng bước dẫn tới đúng đáp án đó và bắt đầu bằng "(ĐA gốc - AI giải chi tiết) ...". Nếu chưa có đáp án gốc, tự giải chính xác và bắt đầu bằng "(Tự giải) ...".`,
                        `2. Với câu Phần II (Đúng/Sai), PHẢI giải thích rõ từng ý a), b), c), d) vì sao Đúng hoặc Sai.`,
                        `3. Trả về DUY NHẤT 1 JSON hợp lệ dạng:`,
                        `{ "answerUpdates": [ { "id": 1, "explanation": "(ĐA gốc - AI giải chi tiết) Ta có ..." } ] }`,
                        `\nDANH SÁCH CÂU CẦN GIẢI CHI TIẾT:\n${qPayloadLines}`
                    ].join("\n");

                    const pageImgParts = collectRelevantPdfPageImagesForQuestions(job.qs, callbacks.state, MC);
                    const parts = [{ text: promptStr }, ...pageImgParts];
                    const fakeBatch = {
                        displayTag: `Giải bù ${job.idx + 1}/${totalChunks}`,
                        label: `Giải chi tiết ${job.qs.length} câu (${examLabel})`
                    };

                    try {
                        const genRes = await callSingleRequestWithFallback(
                            session,
                            keyObj,
                            fakeBatch,
                            parts,
                            { level: String(session.thinkingLevel || "HIGH").toUpperCase(), note: "Tự giải bù chi tiết" },
                            log,
                            onProgress,
                            onKeyStatus,
                            () => activeWorkers
                        );

                        const parsed = AI.parseAiResponseWithSalvage(genRes.outText, genRes.finishReason);
                        const upds = (parsed && Array.isArray(parsed.answerUpdates) && parsed.answerUpdates.length)
                            ? parsed.answerUpdates
                            : ((parsed && parsed.examObj && Array.isArray(parsed.examObj.answerUpdates)) ? parsed.examObj.answerUpdates : []);

                        let filledHere = 0;
                        upds.forEach((u) => {
                            if (!u || !u.explanation) return;
                            const uExp = String(u.explanation).trim();
                            if (!isDetailed(uExp)) return;
                            const targetId = parseInt(u.id !== undefined ? u.id : u.cau, 10);
                            const qMatch = job.qs.find(x => parseInt(x.id, 10) === targetId);
                            if (qMatch) {
                                qMatch.explanation = uExp;
                                filledHere++;
                            }
                        });

                        log(`✅ [K${keyObj.slotIdx + 1}] Đã giải chi tiết xong +${filledHere}/${job.qs.length} câu (Nhóm ${job.idx + 1}/${totalChunks}).`);
                        onProgress({
                            status: "running",
                            keySlotIdx: keyObj.slotIdx,
                            laneText: `Giải chi tiết ${job.idx + 1}/${totalChunks} (+${filledHere})`,
                            doneCount: session.plan.length,
                            totalBatches: session.plan.length,
                            questionCount: countTotalQuestionsInSession(session),
                            label: `Đã giải chi tiết thêm ${filledHere} câu`,
                            model: genRes.model || session.primaryModel,
                            activeWorkers,
                            hasNewData: true
                        });
                    } catch (errChunk) {
                        if (errChunk && errChunk.name === "AbortError") {
                            chunkQueue.unshift(job);
                            break;
                        }
                        log(`⚠️ [K${keyObj.slotIdx + 1}] Nhóm giải bù ${job.idx + 1} lỗi: ${errChunk.message}`);
                        if (errChunk.isDeadKey) keyObj._dead = true;
                    }
                }
            } finally {
                activeWorkers--;
                if (!keyObj._dead && !session.abortCtrl.signal.aborted) {
                    onKeyStatus(keyObj.slotIdx, "ok", "🟢 Hoàn tất");
                }
            }
        };

        await Promise.allSettled(healthyKeys.slice(0, Math.max(1, totalChunks)).map((k, i) => runExplainWorker(k, i)));
    }

    async function fillAllMissingExplanations(session, callbacks) {
        if (session.outputMode === "separate") {
            const entries = Object.entries(session.separateExamMap || {});
            for (let i = 0; i < entries.length; i++) {
                if (session.abortCtrl && session.abortCtrl.signal.aborted) break;
                const [, ex] = entries[i];
                if (ex) await fillMissingExplanationsForSingleExam(session, ex, ex.title || `Đề ${i + 1}`, callbacks);
            }
        } else if (session.masterExamObj) {
            await fillMissingExplanationsForSingleExam(session, session.masterExamObj, session.masterExamObj.title || "Đề tổng hợp", callbacks);
        }
    }

    function countTotalQuestionsInSession(session) {
        if (!session) return 0;
        if (session.outputMode === "separate") {
            return Object.values(session.separateExamMap || {}).reduce((sum, ex) => sum + ((ex && Array.isArray(ex.questions)) ? ex.questions.length : 0), 0);
        }
        return (session.masterExamObj && Array.isArray(session.masterExamObj.questions)) ? session.masterExamObj.questions.length : 0;
    }

    function getTargetExamObjForBatch(session, batch, parsedExamObj) {
        if (session.outputMode === "separate") {
            if (!session.separateExamMap[batch.fileId]) {
                session.separateExamMap[batch.fileId] = {
                    maDe: parsedExamObj.maDe || "101",
                    title: parsedExamObj.title || batch.fileName.replace(/\.(pdf|docx)$/i, "").toUpperCase(),
                    password: parsedExamObj.password || "",
                    timeLimitMinutes: parseInt(parsedExamObj.timeLimitMinutes, 10) || 90,
                    examStartTimeStr: parsedExamObj.examStartTimeStr || null,
                    examEndTimeStr: parsedExamObj.examEndTimeStr || null,
                    images: {},
                    questions: []
                };
            }
            return session.separateExamMap[batch.fileId];
        }

        if (!session.masterExamObj) {
            session.masterExamObj = {
                maDe: parsedExamObj.maDe || "101",
                title: parsedExamObj.title || "ĐỀ THI TỔNG HỢP",
                password: parsedExamObj.password || "",
                timeLimitMinutes: parseInt(parsedExamObj.timeLimitMinutes, 10) || 90,
                examStartTimeStr: parsedExamObj.examStartTimeStr || null,
                examEndTimeStr: parsedExamObj.examEndTimeStr || null,
                images: {},
                questions: []
            };
        }
        return session.masterExamObj;
    }

    async function createSession(params) {
        const cfg = params.cfg || getDefaultConfig();
        saveConfig(cfg);

        const activeKeys = (Array.isArray(params.apiKeys) && params.apiKeys.length)
            ? params.apiKeys.map(k => (typeof k === "string" ? { slotIdx: 0, label: "Key 1", key: k } : { ...k, _dead: false }))
            : [{ slotIdx: 0, label: "Key 1", key: String(params.apiKey || "").trim(), _dead: false }].filter(k => Boolean(k.key));

        const { plan, fileSlots } = await buildBatchPlan(params.inputItems, params.state, cfg, activeKeys.length);

        return {
            id: "sess_" + Date.now(),
            status: "idle",
            outputMode: cfg.outputMode === "separate" ? "separate" : "merge",
            thinkingStrategy: cfg.thinkingStrategy || "auto",
            apiKeys: activeKeys,
            primaryModel: String(params.model || "").trim(),
            currentModel: String(params.model || "").trim(),
            thinkingLevel: String(params.thinkingLevel || "HIGH"),
            promptText: String(params.promptText || ""),
            extraNote: String(params.extraNote || ""),
            availableModelIds: params.availableModelIds || [],
            enableChunking: cfg.enableChunking,
            evenSplitAcrossKeys: cfg.evenSplitAcrossKeys,
            enablePageOverlap: cfg.enablePageOverlap,
            pdfPagesPerBatch: cfg.pdfPagesPerBatch,
            wordQuestionsPerBatch: cfg.wordQuestionsPerBatch,
            autoRetryOnOverload: cfg.autoRetryOnOverload,
            autoFallbackModel: cfg.autoFallbackModel,
            preferredFallbackModel: cfg.preferredFallbackModel,
            fileSlots,
            plan,
            masterExamObj: null,
            separateExamMap: {},
            pendingUpdatesByKey: {},
            _needsExplanationPass: true,
            footerComment: "",
            lastErrorMsg: "",
            abortCtrl: null
        };
    }

    // =========================================================================
    // THỰC THI SONG SONG ĐA KEY VỚI PROMISE.ALLSETTLED WORKER POOL
    // =========================================================================
    async function executeSession(session, callbacks = {}) {
        const AI = global.GoogleAiStudioEngine;
        const MC = global.ExamMediaCropModule;
        const log = typeof callbacks.onLog === "function" ? callbacks.onLog : () => {};
        const onProgress = typeof callbacks.onProgress === "function" ? callbacks.onProgress : () => {};
        const onKeyStatus = typeof callbacks.onKeyStatus === "function" ? callbacks.onKeyStatus : () => {};

        if (!session || !Array.isArray(session.plan) || session.plan.length === 0) {
            throw new Error("Không có lô xử lý nào trong hàng đợi.");
        }
        if (!Array.isArray(session.apiKeys) || session.apiKeys.length === 0) {
            throw new Error("Chưa có API Key hợp lệ nào.");
        }

        session.status = "running";
        session.lastErrorMsg = "";
        session.abortCtrl = new AbortController();

        const pendingQueue = [];
        session.plan.forEach((b, idx) => {
            if (b._status !== "done") {
                b._status = "pending";
                pendingQueue.push(idx);
            }
        });

        let activeWorkersCount = 0;
        let fatalErrorMessages = [];

        const runWorker = async (keyObj, workerOrderIdx) => {
            activeWorkersCount++;
            try {
                if (workerOrderIdx > 0) {
                    await sleepAbortable(workerOrderIdx * 900, session.abortCtrl.signal);
                }

                while (pendingQueue.length > 0) {
                    if (session.abortCtrl.signal.aborted) break;
                    if (keyObj._dead) break;

                    const bIdx = pendingQueue.shift();
                    if (bIdx === undefined) break;
                    const batch = session.plan[bIdx];
                    if (!batch || batch._status === "done") continue;

                    batch._status = "running";
                    const batchThinkingInfo = resolveBatchThinkingLevel(session, batch, callbacks.state);

                    onKeyStatus(keyObj.slotIdx, "running", `📦 Gói Lô ${bIdx + 1}`);
                    log(`📦 [K${keyObj.slotIdx + 1}] Nhận Lô ${bIdx + 1}/${session.plan.length}: ${batch.label} [${batchThinkingInfo.note}]`);

                    try {
                        if (!batch._cachedMediaParts) {
                            if (batch.kind === "pdf") {
                                batch._cachedMediaParts = await buildPdfSliceParts(batch, callbacks.state, keyObj.key, log);
                            } else {
                                const wParts = [{ text: `\n--- TÀI LIỆU WORD No${batch.sourceNo}: ${batch.fileName} (${batch.label}) ---\n${batch.chunkText}` }];
                                (batch.mediaList || []).forEach((m) => {
                                    wParts.push({ text: `Hình đính kèm ${m.tag}:` });
                                    wParts.push({ inline_data: { mime_type: m.mime, data: m.base64 } });
                                });
                                batch._cachedMediaParts = wParts;
                            }
                        }

                        const localBatchExam = { images: {}, questions: [] };
                        let contAttempt = 0;
                        let batchCompleted = false;
                        let modelUsedForBatch = session.primaryModel;

                        while (!batchCompleted) {
                            const instruction = buildBatchInstructionText({
                                promptText: session.promptText,
                                extraNote: session.extraNote,
                                batch,
                                totalBatches: session.plan.length,
                                outputMode: session.outputMode,
                                batchExamObjSoFar: localBatchExam,
                                isContinuation: contAttempt > 0,
                                continuationAttempt: contAttempt
                            });

                            const parts = [{ text: instruction }, ...batch._cachedMediaParts];
                            const genRes = await callSingleRequestWithFallback(
                                session,
                                keyObj,
                                batch,
                                parts,
                                batchThinkingInfo,
                                log,
                                onProgress,
                                onKeyStatus,
                                () => activeWorkersCount
                            );
                            modelUsedForBatch = genRes.model || session.primaryModel;

                            const parsed = AI.parseAiResponseWithSalvage(genRes.outText, genRes.finishReason);
                            if (!parsed.examObj) {
                                throw new Error(parsed.parseError || "AI không trả về dữ liệu JSON hợp lệ.");
                            }

                            if (parsed.footerComment && !session.footerComment) {
                                session.footerComment = parsed.footerComment;
                            }

                            MC.mergeBatchResultIntoMaster(localBatchExam, parsed.examObj, [], {
                                batchIndex: batch.batchIndex,
                                sourceNo: batch.sourceNo,
                                fileId: batch.fileId
                            });

                            const targetExam = getTargetExamObjForBatch(session, batch, parsed.examObj);
                            const updatesList = [
                                ...(Array.isArray(parsed.examObj.answerUpdates) ? parsed.examObj.answerUpdates : []),
                                ...(Array.isArray(parsed.answerUpdates) ? parsed.answerUpdates : [])
                            ];
                            const targetUpdateKey = session.outputMode === "separate" ? batch.fileId : "master";
                            if (updatesList.length > 0) {
                                if (!session.pendingUpdatesByKey[targetUpdateKey]) session.pendingUpdatesByKey[targetUpdateKey] = [];
                                session.pendingUpdatesByKey[targetUpdateKey].push(...updatesList);
                            }

                            const mergeStats = MC.mergeBatchResultIntoMaster(targetExam, parsed.examObj, updatesList, {
                                batchIndex: batch.batchIndex,
                                sourceNo: batch.sourceNo,
                                fileId: batch.fileId
                            });

                            if (session.masterExamObj) {
                                saveDraftSnapshot(session.masterExamObj, {
                                    batchDone: session.plan.filter(x => x._status === "done").length,
                                    batchTotal: session.plan.length
                                });
                            }

                            if (parsed.truncated) {
                                log(`⚠️ [K${keyObj.slotIdx + 1} • Lô ${bIdx + 1}] Ngắt giữa chừng — Đã cứu +${mergeStats.addedCount} câu.`);
                                if (mergeStats.addedCount > 0 && contAttempt < 4) {
                                    contAttempt++;
                                    log(`🔄 [K${keyObj.slotIdx + 1} • Lô ${bIdx + 1}] Tự động nối tiếp (lần #${contAttempt})...`);
                                    await sleepAbortable(1000, session.abortCtrl.signal);
                                    continue;
                                }
                                batchCompleted = true;
                            } else {
                                log(`✅ [K${keyObj.slotIdx + 1} • ${modelUsedForBatch} • ${batchThinkingInfo.level}] Xong Lô ${bIdx + 1}/${session.plan.length}: +${mergeStats.addedCount} câu mới${mergeStats.updatedAnswers ? `, +${mergeStats.updatedAnswers} đáp án` : ""}.`);
                                batchCompleted = true;
                            }
                        }

                        delete batch._cachedMediaParts;
                        batch._status = "done";

                        onProgress({
                            status: "running",
                            keySlotIdx: keyObj.slotIdx,
                            laneText: `Xong Lô ${bIdx + 1}`,
                            doneCount: session.plan.filter(x => x._status === "done").length,
                            totalBatches: session.plan.length,
                            questionCount: countTotalQuestionsInSession(session),
                            label: batch.label,
                            model: modelUsedForBatch,
                            activeWorkers: activeWorkersCount,
                            hasNewData: true
                        });

                        if (pendingQueue.length > 0) {
                            await sleepAbortable(1000, session.abortCtrl.signal);
                        }
                    } catch (batchErr) {
                        if (batchErr && batchErr.name === "AbortError") {
                            batch._status = "pending";
                            pendingQueue.unshift(bIdx);
                            break;
                        }

                        batch._retryFailCount = (batch._retryFailCount || 0) + 1;
                        log(`❌ [K${keyObj.slotIdx + 1}] Lỗi ở Lô ${bIdx + 1}: ${batchErr.message}`);

                        if (batchErr.isDeadKey || (AI.isFatalKeyError && AI.isFatalKeyError(batchErr))) {
                            keyObj._dead = true;
                            onKeyStatus(keyObj.slotIdx, "err", "🔴 Lỗi/Hết quota");
                            if (batch._retryFailCount <= 3) {
                                batch._status = "pending";
                                pendingQueue.push(bIdx);
                                log(`↪️ Trả Lô ${bIdx + 1} lại hàng đợi để các Key khỏe khác chạy giúp!`);
                            } else {
                                batch._status = "error";
                                fatalErrorMessages.push(`Lô ${bIdx + 1}: ${batchErr.message}`);
                            }
                            break;
                        }

                        if (batch._retryFailCount < 2 && session.apiKeys.filter(k => !k._dead).length > 1) {
                            batch._status = "pending";
                            pendingQueue.push(bIdx);
                            onKeyStatus(keyObj.slotIdx, "warn", "🟡 Nhường lô");
                            await sleepAbortable(1000, session.abortCtrl.signal);
                        } else {
                            batch._status = "error";
                            fatalErrorMessages.push(`Lô ${bIdx + 1}: ${batchErr.message}`);
                        }
                    }
                }
            } finally {
                activeWorkersCount--;
                if (!keyObj._dead && !session.abortCtrl.signal.aborted) {
                    onKeyStatus(keyObj.slotIdx, "ok", "🟢 Hoàn tất");
                }
            }
        };

        try {
            if (pendingQueue.length > 0) {
                const workersToLaunch = session.apiKeys
                    .filter(k => !k._dead)
                    .slice(0, Math.max(1, pendingQueue.length));

                await Promise.allSettled(workersToLaunch.map((k, idx) => runWorker(k, idx)));
            }

            if (session.outputMode === "separate") {
                Object.keys(session.separateExamMap).forEach((fid) => {
                    const ex = session.separateExamMap[fid];
                    const upds = session.pendingUpdatesByKey[fid];
                    if (ex && Array.isArray(upds) && upds.length && MC.applyAnswerUpdatesToMaster) {
                        MC.applyAnswerUpdatesToMaster(ex, upds);
                    }
                    if (ex) MC.sortAndRenumberMergedQuestions(ex);
                });
            } else if (session.masterExamObj) {
                const upds = session.pendingUpdatesByKey.master;
                if (Array.isArray(upds) && upds.length && MC.applyAnswerUpdatesToMaster) {
                    MC.applyAnswerUpdatesToMaster(session.masterExamObj, upds);
                }
                MC.sortAndRenumberMergedQuestions(session.masterExamObj);
                saveDraftSnapshot(session.masterExamObj, {
                    batchDone: session.plan.filter(x => x._status === "done").length,
                    batchTotal: session.plan.length
                });
            }

            if (session.abortCtrl.signal.aborted) {
                session.status = "paused";
                onProgress({
                    status: "paused",
                    doneCount: session.plan.filter(x => x._status === "done").length,
                    totalBatches: session.plan.length,
                    questionCount: countTotalQuestionsInSession(session),
                    label: "Đã tạm dừng an toàn",
                    model: session.primaryModel,
                    activeWorkers: 0,
                    hasNewData: true
                });
                return { completed: false, paused: true };
            }

            const unfinished = session.plan.filter(x => x._status !== "done");
            if (unfinished.length > 0) {
                const errSummary = fatalErrorMessages[0] || `Còn ${unfinished.length} lô chưa hoàn thành do tất cả Key đều lỗi/quá tải.`;
                session.status = "error";
                session.lastErrorMsg = errSummary;
                onProgress({
                    status: "error",
                    doneCount: session.plan.filter(x => x._status === "done").length,
                    totalBatches: session.plan.length,
                    questionCount: countTotalQuestionsInSession(session),
                    label: `Dừng lỗi (${unfinished.length} lô còn lại)`,
                    model: session.primaryModel,
                    activeWorkers: 0,
                    hasNewData: true
                });
                throw new Error(errSummary);
            }

            // HẬU KIỂM: TỰ GIẢI CHI TIẾT CHO MỌI CÂU CÒN THIẾU / BỊ CỤT LỜI GIẢI
            if (session._needsExplanationPass !== false) {
                await fillAllMissingExplanations(session, {
                    state: callbacks.state,
                    onLog: log,
                    onProgress,
                    onKeyStatus
                });

                if (session.masterExamObj) {
                    saveDraftSnapshot(session.masterExamObj, {
                        batchDone: session.plan.length,
                        batchTotal: session.plan.length
                    });
                }

                if (session.abortCtrl.signal.aborted) {
                    session.status = "paused";
                    onProgress({
                        status: "paused",
                        doneCount: session.plan.length,
                        totalBatches: session.plan.length,
                        questionCount: countTotalQuestionsInSession(session),
                        label: "Đã tạm dừng ở bước giải chi tiết bù",
                        model: session.primaryModel,
                        activeWorkers: 0,
                        hasNewData: true
                    });
                    return { completed: false, paused: true };
                }
                session._needsExplanationPass = false;
            }

            session.status = "completed";
            onProgress({
                status: "completed",
                doneCount: session.plan.length,
                totalBatches: session.plan.length,
                questionCount: countTotalQuestionsInSession(session),
                label: "Hoàn tất toàn bộ (đủ lời giải chi tiết)",
                model: session.primaryModel,
                activeWorkers: 0,
                hasNewData: true
            });
            return { completed: true };
        } finally {
            session.abortCtrl = null;
        }
    }

    function canResumeSession(session) {
        return Boolean(
            session &&
            Array.isArray(session.plan) &&
            (session.plan.some(b => b._status !== "done") || Boolean(session._needsExplanationPass)) &&
            (session.status === "paused" || session.status === "error")
        );
    }

    global.AiStudioBatchRunner = {
        DEFAULT_FALLBACK_ORDER,
        getDefaultConfig,
        saveConfig,
        saveDraftSnapshot,
        loadDraftSnapshot,
        clearDraftSnapshot,
        createSession,
        executeSession,
        canResumeSession
    };
})(window);
