// =============================================================================
// FILE: chay-ai-chia-lo-va-tiep-tuc.js
// BỘ CHẠY ĐỀ DÀI VÀI TRĂM CÂU (CHIA LÔ PDF/WORD) + STREAMING TIẾN ĐỘ THẬT
// + CHỜ 3S THỬ LẠI 1 NHỊP RỒI CHUYỂN NGAY MODEL DỰ PHÒNG KHI GẶP HIGH DEMAND
// + CỨU JSON BỊ CẮT NGANG + TẠM DỪNG & CHẠY TIẾP (RESUME)
// =============================================================================

(function (global) {
    "use strict";

    const LS_BATCH_CFG_KEY = "gais_batch_runner_cfg_v1";
    const LS_LAST_DRAFT_KEY = "gais_last_draft_exam_v1";
    const DEFAULT_FALLBACK_ORDER = [
        "gemini-3.8-flash",
        "gemini-helium",
        "gemini-4-neon",
        "gemini-3.5-flash",
        "gemini-4-carbon",
        "gemini-4-hydrogen",
        "gemini-3.5-flash-lite"
    ];

    function getDefaultConfig() {
        try {
            const raw = localStorage.getItem(LS_BATCH_CFG_KEY);
            if (raw) {
                const p = JSON.parse(raw);
                return {
                    enableChunking: p.enableChunking !== false,
                    pdfPagesPerBatch: Math.max(1, Math.min(50, parseInt(p.pdfPagesPerBatch, 10) || 5)),
                    wordQuestionsPerBatch: Math.max(5, Math.min(100, parseInt(p.wordQuestionsPerBatch, 10) || 20)),
                    autoRetryOnOverload: p.autoRetryOnOverload !== false,
                    autoFallbackModel: p.autoFallbackModel !== false,
                    preferredFallbackModel: String(p.preferredFallbackModel || "auto")
                };
            }
        } catch (e) {}
        return {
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
            localStorage.setItem(LS_BATCH_CFG_KEY, JSON.stringify({
                enableChunking: Boolean(cfg.enableChunking),
                pdfPagesPerBatch: Math.max(1, Math.min(50, parseInt(cfg.pdfPagesPerBatch, 10) || 5)),
                wordQuestionsPerBatch: Math.max(5, Math.min(100, parseInt(cfg.wordQuestionsPerBatch, 10) || 20)),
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

    function uint8ArrayToBase64(bytes) {
        const chunk = 0x8000;
        let binary = "";
        for (let i = 0; i < bytes.length; i += chunk) {
            binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
        }
        return btoa(binary);
    }

    function splitDocxTextIntoChunks(docxPayload, maxQuestionsPerChunk) {
        const rawText = String((docxPayload && docxPayload.aiText) || "");
        if (!rawText.trim()) return [{ text: "", label: "Đoạn 1", mediaList: docxPayload.mediaList || [] }];

        const lines = rawText.split(/\r?\n/);
        const blocks = [];
        let currentSectionHeader = "";
        let currentBlockLines = [];
        let currentHeaderLabel = "";

        const isSectionRe = /^\s*(?:PHẦN\s+[IVX0-9]+|PART\s+[IVX0-9]+|A\.\s*TRẮC NGHIỆM|B\.\s*TỰ LUẬN)/i;
        const isQuestionStartRe = /^\s*(?:Câu|Bài)\s+\d+\s*[.:)]/i;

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

        const chunks = [];
        if (blocks.length <= 1) {
            const MAX_CHARS = 12000;
            let buf = [];
            let charSum = 0;
            for (const ln of lines) {
                buf.push(ln);
                charSum += ln.length + 1;
                if (charSum >= MAX_CHARS) {
                    chunks.push({ text: buf.join("\n"), label: `Đoạn ${chunks.length + 1}` });
                    buf = [];
                    charSum = 0;
                }
            }
            if (buf.length) chunks.push({ text: buf.join("\n"), label: `Đoạn ${chunks.length + 1}` });
        } else {
            for (let i = 0; i < blocks.length; i += maxQuestionsPerChunk) {
                const slice = blocks.slice(i, i + maxQuestionsPerChunk);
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
                    label: `Khối câu ${i + 1}–${Math.min(blocks.length, i + slice.length)}/${blocks.length}`
                });
            }
        }

        const allMedia = docxPayload.mediaList || [];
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
        const pdfDocEntry = (state && state.pdfDocs || []).find(d => d.fileName === item.file.name && d.fileSize === item.file.size);
        if (pdfDocEntry && pdfDocEntry.numPages) return pdfDocEntry.numPages;
        const libDoc = await getPdfLibDocCached(item);
        if (libDoc) return libDoc.getPageCount();
        if (global.pdfjsLib) {
            const doc = await global.pdfjsLib.getDocument({ data: await item.file.arrayBuffer() }).promise;
            return doc.numPages;
        }
        return 1;
    }

    async function buildPdfSliceParts(batch, state, apiKey, log) {
        const { item, startPage, endPage, totalPages } = batch;
        const pdfParts = [];

        if (startPage === 1 && endPage === totalPages) {
            if (item.file.size <= 14 * 1024 * 1024) {
                const b64 = uint8ArrayToBase64(new Uint8Array(await item.file.arrayBuffer()));
                pdfParts.push({ inline_data: { mime_type: "application/pdf", data: b64 } });
                return pdfParts;
            }
            if (global.GoogleAiStudioEngine && global.GoogleAiStudioEngine.uploadFileToGeminiFilesApi) {
                log(`☁️ File PDF lớn >14MB, đang tải lên Gemini File API...`);
                const uri = await global.GoogleAiStudioEngine.uploadFileToGeminiFilesApi(apiKey, item.file, "application/pdf");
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
                log(`⚠️ Cắt PDF bằng pdf-lib không khả dụng (${err.message}), chuyển sang ảnh từng trang...`);
            }
        }

        const pdfDocEntry = (state && state.pdfDocs || []).find(d => d.fileName === item.file.name && d.fileSize === item.file.size);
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

    async function buildBatchPlan(inputItems, state, cfg) {
        const plan = [];
        for (let fIdx = 0; fIdx < inputItems.length; fIdx++) {
            const item = inputItems[fIdx];
            const sourceNo = fIdx + 1;

            if (item.kind === "pdf") {
                const totalPages = await getPdfPageCountForItem(item, state);
                const step = cfg.enableChunking ? Math.max(1, cfg.pdfPagesPerBatch || 5) : totalPages;
                for (let p = 1; p <= totalPages; p += step) {
                    const endP = Math.min(totalPages, p + step - 1);
                    plan.push({
                        batchIndex: plan.length,
                        kind: "pdf",
                        sourceNo,
                        fileName: item.file.name,
                        item,
                        startPage: p,
                        endPage: endP,
                        totalPages,
                        label: `No${sourceNo} (${item.file.name}) • Trang ${p}–${endP}/${totalPages}`
                    });
                }
            } else if (item.kind === "docx") {
                const d = item.docxPayload;
                if (!cfg.enableChunking) {
                    plan.push({
                        batchIndex: plan.length,
                        kind: "docx",
                        sourceNo,
                        fileName: d.fileName,
                        item,
                        chunkText: d.aiText,
                        mediaList: d.mediaList || [],
                        label: `No${sourceNo} (${d.fileName}) • Toàn bộ file`
                    });
                } else {
                    const chunks = splitDocxTextIntoChunks(d, cfg.wordQuestionsPerBatch || 20);
                    chunks.forEach((ch) => {
                        plan.push({
                            batchIndex: plan.length,
                            kind: "docx",
                            sourceNo,
                            fileName: d.fileName,
                            item,
                            chunkText: ch.text,
                            mediaList: ch.mediaList || [],
                            label: `No${sourceNo} (${d.fileName}) • ${ch.label}`
                        });
                    });
                }
            }
        }
        return plan;
    }

    function getLastQuestionsAnchorText(masterExamObj, count = 3) {
        if (!masterExamObj || !Array.isArray(masterExamObj.questions) || masterExamObj.questions.length === 0) {
            return "";
        }
        const tail = masterExamObj.questions.slice(-count);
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
            batchPos,
            totalBatches,
            masterExamObj,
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
            `=== NGỮ CẢNH XỬ LÝ LÔ ${batchPos + 1}/${totalBatches} ===`,
            `- Nguồn tài liệu hiện tại là No${batch.sourceNo}: ${batch.fileName}.`,
            `- BẮT BUỘC đặt tiền tố dòng đầu mỗi câu đúng chuẩn: "// No${batch.sourceNo} - ${batch.fileName}/TRANG X(trX) - PHẦN ... - CÂU Y\\n".`
        ];

        if (batch.kind === "pdf") {
            if (batch.startPage > 1 || batch.endPage < batch.totalPages) {
                contextLines.push(
                    `- Tệp PDF đính kèm lần này CHỈ LÀ MỘT PHẦN CỦA TÀI LIỆU GỐC (từ TRANG GỐC ${batch.startPage} đến TRANG GỐC ${batch.endPage}, tổng tài liệu có ${batch.totalPages} trang).`,
                    `- QUY TẮC ÁNH XẠ SỐ TRANG BẮT BUỘC: Trang thứ 1 trong tệp PDF con đính kèm tương ứng với TRANG GỐC ${batch.startPage} (ghi TRANG ${batch.startPage}(tr${batch.startPage}) và imageKey dạng no${batch.sourceNo}_p${batch.startPage}_c...); trang thứ 2 tương ứng TRANG GỐC ${Math.min(batch.endPage, batch.startPage + 1)}, lần lượt đến TRANG GỐC ${batch.endPage}.`,
                    `- Nếu các trang này CHỈ chứa BẢNG ĐÁP ÁN hoặc LỜI GIẢI CHI TIẾT cho các câu đã trích xuất ở các trang trước (không có câu hỏi mới), hãy trả về "questions": [] và liệt kê đáp án/lời giải vào mảng "answerUpdates": [{"cau": 1, "part": 1, "correct": 0, "explanation": "(ĐA GỐC) ..."}] (hoặc "statements", "correctAnswer").`
                );
            }
        } else {
            contextLines.push(`- Đang xử lý đoạn: ${batch.label}. Chỉ trích xuất đầy đủ các câu có trong đoạn văn bản này.`);
        }

        const anchorTxt = getLastQuestionsAnchorText(masterExamObj, 3);
        if (anchorTxt) {
            contextLines.push(
                `- CÁC CÂU CUỐI CÙNG ĐÃ TRÍCH XUẤT XONG Ở CÁC LƯỢT TRƯỚC (KHÔNG ĐƯỢC LẶP LẠI CÁC CÂU NÀY):\n${anchorTxt}`
            );
        }

        if (isContinuation) {
            contextLines.push(
                `⚠️ ĐÂY LÀ LƯỢT CHẠY TIẾP TỤC (Lần nối #${continuationAttempt}) DO LƯỢT TRƯỚC BỊ ĐỨT GIỮA CHỪNG VÌ QUÁ DÀI:`,
                `- Hãy BỎ QUA toàn bộ các câu đã liệt kê ở trên, chỉ xuất TIẾP TỤC các câu ngay sau câu cuối cùng vừa liệt kê cho đến hết phạm vi của lô hiện tại!`,
                `- Trả về đúng 1 đối tượng JSON { "maDe": "...", "title": "...", "images": {...}, "questions": [...] }.`
            );
        }

        chunks.push(contextLines.join("\n"));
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

    async function callBatchWithOverloadProtection(session, parts, log, onProgress) {
        const AI = global.GoogleAiStudioEngine;
        let activeModel = String(session.currentModel || session.primaryModel).replace(/^models\//, "");
        const fallbackQueue = session.autoFallbackModel
            ? buildFallbackModelQueue(activeModel, session.preferredFallbackModel, session.availableModelIds)
            : [];

        let fallbackCursor = 0;
        // Chờ đúng 1 nhịp ngắn 3s trên cùng model, nếu vẫn báo High demand thì chuyển ngay Model dự phòng!
        const maxSameModelRetries = session.autoRetryOnOverload ? 1 : 0;
        let sameModelRetries = 0;

        while (true) {
            if (session.abortCtrl && session.abortCtrl.signal.aborted) {
                const err = new Error("Aborted");
                err.name = "AbortError";
                throw err;
            }

            const resolvedThinking = AI.normalizeThinkingLevelForModel(activeModel, session.thinkingLevel);
            log(`🚀 [Lô ${session.currentBatchIdx + 1}/${session.plan.length}] Gọi ${activeModel} (SSE Streaming • Thinking: ${resolvedThinking || "Mặc định"})${session.continuationAttemptInBatch > 0 ? ` [Nối tiếp #${session.continuationAttemptInBatch}]` : ""}...`);

            let announcedWriting = false;
            try {
                const res = await AI.callGeminiGenerateContent({
                    apiKey: session.apiKey,
                    model: activeModel,
                    thinkingLevel: session.thinkingLevel,
                    parts,
                    maxOutputTokens: 65536,
                    signal: session.abortCtrl ? session.abortCtrl.signal : undefined,
                    onStreamChunk: (st) => {
                        const existingQ = session.masterExamObj ? session.masterExamObj.questions.length : 0;
                        if (st.phase === "writing" && !announcedWriting) {
                            announcedWriting = true;
                            log(`📡 Đã kết nối stream (${activeModel}) — AI đang viết JSON...`);
                        }
                        const streamText = st.phase === "writing"
                            ? `📡 Đang viết JSON: ${st.outTextLength.toLocaleString("vi-VN")} ký tự (~+${st.estQuestions} câu)`
                            : `🧠 AI đang suy nghĩ (${st.thoughtLength.toLocaleString("vi-VN")} ký tự)...`;

                        if (typeof onProgress === "function") {
                            onProgress({
                                status: "running",
                                batchIdx: session.currentBatchIdx,
                                totalBatches: session.plan.length,
                                questionCount: existingQ + st.estQuestions,
                                label: streamText,
                                model: activeModel,
                                examObj: null
                            });
                        }
                        try {
                            const statusEl = global.document && global.document.getElementById("status-global");
                            if (statusEl) {
                                statusEl.textContent = `[Lô ${session.currentBatchIdx + 1}/${session.plan.length} • ${activeModel}] ${streamText}`;
                            }
                        } catch (e) {}
                    }
                });
                session.currentModel = activeModel;
                return res;
            } catch (err) {
                if (err && err.name === "AbortError") throw err;

                const isOverload = AI.isTransientOverloadError(err);
                if (!isOverload) throw err;

                if (sameModelRetries < maxSameModelRetries) {
                    sameModelRetries++;
                    log(`⚠️ Model ${activeModel} báo quá tải (${err.message}). Chờ nhanh 3s thử lại 1 nhịp...`);
                    await sleepAbortable(3000, session.abortCtrl ? session.abortCtrl.signal : undefined);
                    continue;
                }

                if (session.autoFallbackModel && fallbackCursor < fallbackQueue.length) {
                    const nextModel = fallbackQueue[fallbackCursor++];
                    sameModelRetries = 0;
                    log(`🔁 ${activeModel} vẫn đang quá tải! Chuyển ngay sang Model dự phòng [${nextModel}] và chạy tiếp...`);
                    activeModel = nextModel;
                    session.currentModel = nextModel;
                    if (typeof session.onModelSwitched === "function") {
                        try { session.onModelSwitched(nextModel); } catch (e) {}
                    }
                    await sleepAbortable(800, session.abortCtrl ? session.abortCtrl.signal : undefined);
                    continue;
                }

                throw err;
            }
        }
    }

    async function createSession(params) {
        const cfg = params.cfg || getDefaultConfig();
        saveConfig(cfg);

        const plan = await buildBatchPlan(params.inputItems, params.state, cfg);
        return {
            id: "sess_" + Date.now(),
            status: "idle",
            apiKey: String(params.apiKey || "").trim(),
            primaryModel: String(params.model || "").trim(),
            currentModel: String(params.model || "").trim(),
            thinkingLevel: String(params.thinkingLevel || "HIGH"),
            promptText: String(params.promptText || ""),
            extraNote: String(params.extraNote || ""),
            availableModelIds: params.availableModelIds || [],
            enableChunking: cfg.enableChunking,
            pdfPagesPerBatch: cfg.pdfPagesPerBatch,
            wordQuestionsPerBatch: cfg.wordQuestionsPerBatch,
            autoRetryOnOverload: cfg.autoRetryOnOverload,
            autoFallbackModel: cfg.autoFallbackModel,
            preferredFallbackModel: cfg.preferredFallbackModel,
            plan,
            currentBatchIdx: 0,
            continuationAttemptInBatch: 0,
            masterExamObj: null,
            footerComment: "",
            lastErrorMsg: "",
            abortCtrl: null,
            onModelSwitched: params.onModelSwitched || null
        };
    }

    async function executeSession(session, callbacks = {}) {
        const AI = global.GoogleAiStudioEngine;
        const MC = global.ExamMediaCropModule;
        const log = typeof callbacks.onLog === "function" ? callbacks.onLog : () => {};
        const onProgress = typeof callbacks.onProgress === "function" ? callbacks.onProgress : () => {};

        if (!session || !Array.isArray(session.plan) || session.plan.length === 0) {
            throw new Error("Không có lô xử lý nào trong hàng đợi.");
        }

        session.status = "running";
        session.lastErrorMsg = "";
        session.abortCtrl = new AbortController();

        try {
            while (session.currentBatchIdx < session.plan.length) {
                if (session.abortCtrl.signal.aborted) {
                    const e = new Error("Aborted");
                    e.name = "AbortError";
                    throw e;
                }

                const batch = session.plan[session.currentBatchIdx];
                onProgress({
                    status: "running",
                    batchIdx: session.currentBatchIdx,
                    totalBatches: session.plan.length,
                    questionCount: session.masterExamObj ? session.masterExamObj.questions.length : 0,
                    label: batch.label,
                    model: session.currentModel
                });

                log(`📦 Đang chuẩn bị Lô ${session.currentBatchIdx + 1}/${session.plan.length}: ${batch.label}...`);

                if (!batch._cachedMediaParts) {
                    if (batch.kind === "pdf") {
                        batch._cachedMediaParts = await buildPdfSliceParts(batch, callbacks.state, session.apiKey, log);
                    } else {
                        const wParts = [{ text: `\n--- TÀI LIỆU WORD No${batch.sourceNo}: ${batch.fileName} (${batch.label}) ---\n${batch.chunkText}` }];
                        (batch.mediaList || []).forEach((m) => {
                            wParts.push({ text: `Hình đính kèm ${m.tag}:` });
                            wParts.push({ inline_data: { mime_type: m.mime, data: m.base64 } });
                        });
                        batch._cachedMediaParts = wParts;
                    }
                }

                let batchCompleted = false;
                while (!batchCompleted) {
                    const isCont = session.continuationAttemptInBatch > 0;
                    const instruction = buildBatchInstructionText({
                        promptText: session.promptText,
                        extraNote: session.extraNote,
                        batch,
                        batchPos: session.currentBatchIdx,
                        totalBatches: session.plan.length,
                        masterExamObj: session.masterExamObj,
                        isContinuation: isCont,
                        continuationAttempt: session.continuationAttemptInBatch
                    });

                    const parts = [{ text: instruction }, ...batch._cachedMediaParts];
                    const genRes = await callBatchWithOverloadProtection(session, parts, log, onProgress);

                    const parsed = AI.parseAiResponseWithSalvage(genRes.outText, genRes.finishReason);
                    if (!parsed.examObj) {
                        throw new Error(parsed.parseError || "AI không trả về dữ liệu JSON hợp lệ trong lô này.");
                    }

                    if (!session.masterExamObj) {
                        session.masterExamObj = {
                            maDe: parsed.examObj.maDe || "101",
                            title: parsed.examObj.title || "ĐỀ THI TỔNG HỢP",
                            password: parsed.examObj.password || "",
                            timeLimitMinutes: parseInt(parsed.examObj.timeLimitMinutes, 10) || 90,
                            examStartTimeStr: parsed.examObj.examStartTimeStr || null,
                            examEndTimeStr: parsed.examObj.examEndTimeStr || null,
                            images: {},
                            questions: []
                        };
                    }

                    if (parsed.footerComment && !session.footerComment) {
                        session.footerComment = parsed.footerComment;
                    }

                    const mergeStats = MC.mergeBatchResultIntoMaster(session.masterExamObj, parsed.examObj, parsed.answerUpdates);
                    saveDraftSnapshot(session.masterExamObj, {
                        batchDone: session.currentBatchIdx + (parsed.truncated ? 0 : 1),
                        batchTotal: session.plan.length
                    });

                    onProgress({
                        status: "running",
                        batchIdx: session.currentBatchIdx,
                        totalBatches: session.plan.length,
                        questionCount: session.masterExamObj.questions.length,
                        label: batch.label,
                        model: session.currentModel,
                        examObj: session.masterExamObj
                    });

                    if (parsed.truncated) {
                        log(`⚠️ Lô ${session.currentBatchIdx + 1} dừng giữa chừng (${genRes.streamInterrupted ? "ngắt stream" : "MAX_TOKENS"}) — Đã cứu an toàn +${mergeStats.addedCount} câu (tổng ${session.masterExamObj.questions.length} câu).`);
                        if (mergeStats.addedCount > 0 && session.continuationAttemptInBatch < 4) {
                            session.continuationAttemptInBatch++;
                            log(`🔄 Tự động chạy nối tiếp phần còn lại của Lô ${session.currentBatchIdx + 1} (lần #${session.continuationAttemptInBatch})...`);
                            await sleepAbortable(1500, session.abortCtrl.signal);
                            continue;
                        } else {
                            log(`⚠️ Đã thử nối tiếp tối đa ở Lô ${session.currentBatchIdx + 1}, chuyển sang lô tiếp theo...`);
                            batchCompleted = true;
                        }
                    } else {
                        log(`✅ Xong Lô ${session.currentBatchIdx + 1}/${session.plan.length}: +${mergeStats.addedCount} câu mới${mergeStats.updatedAnswers ? `, cập nhật ${mergeStats.updatedAnswers} đáp án` : ""} (Tổng: ${session.masterExamObj.questions.length} câu).`);
                        batchCompleted = true;
                    }
                }

                delete batch._cachedMediaParts;
                session.currentBatchIdx++;
                session.continuationAttemptInBatch = 0;

                if (session.currentBatchIdx < session.plan.length) {
                    log(`⏳ Nghỉ 2.5s tránh dồn request trước khi chạy Lô ${session.currentBatchIdx + 1}/${session.plan.length}...`);
                    await sleepAbortable(2500, session.abortCtrl.signal);
                }
            }

            if (session.masterExamObj) {
                MC.sortAndRenumberMergedQuestions(session.masterExamObj);
                saveDraftSnapshot(session.masterExamObj, {
                    batchDone: session.plan.length,
                    batchTotal: session.plan.length
                });
            }

            session.status = "completed";
            onProgress({
                status: "completed",
                batchIdx: session.plan.length,
                totalBatches: session.plan.length,
                questionCount: session.masterExamObj ? session.masterExamObj.questions.length : 0,
                label: "Hoàn tất tất cả các lô",
                model: session.currentModel,
                examObj: session.masterExamObj
            });

            return {
                completed: true,
                examObj: session.masterExamObj,
                footerComment: session.footerComment
            };
        } catch (err) {
            if (err && err.name === "AbortError") {
                session.status = "paused";
                if (session.masterExamObj) {
                    saveDraftSnapshot(session.masterExamObj, {
                        batchDone: session.currentBatchIdx,
                        batchTotal: session.plan.length
                    });
                }
                onProgress({
                    status: "paused",
                    batchIdx: session.currentBatchIdx,
                    totalBatches: session.plan.length,
                    questionCount: session.masterExamObj ? session.masterExamObj.questions.length : 0,
                    label: `Tạm dừng tại Lô ${session.currentBatchIdx + 1}/${session.plan.length}`,
                    model: session.currentModel,
                    examObj: session.masterExamObj
                });
                return { completed: false, paused: true, examObj: session.masterExamObj, footerComment: session.footerComment };
            }

            session.status = "error";
            session.lastErrorMsg = err ? err.message : "Lỗi không xác định";
            if (session.masterExamObj) {
                saveDraftSnapshot(session.masterExamObj, {
                    batchDone: session.currentBatchIdx,
                    batchTotal: session.plan.length
                });
            }
            onProgress({
                status: "error",
                batchIdx: session.currentBatchIdx,
                totalBatches: session.plan.length,
                questionCount: session.masterExamObj ? session.masterExamObj.questions.length : 0,
                label: `Dừng lỗi ở Lô ${session.currentBatchIdx + 1}/${session.plan.length}`,
                model: session.currentModel,
                errorMsg: session.lastErrorMsg,
                examObj: session.masterExamObj
            });
            throw err;
        } finally {
            session.abortCtrl = null;
        }
    }

    function canResumeSession(session) {
        return Boolean(
            session &&
            Array.isArray(session.plan) &&
            session.currentBatchIdx < session.plan.length &&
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
