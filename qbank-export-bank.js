// =========================================================
// FILE: qbank-export-bank.js
// MODULE 4/4 CỦA HỆ THỐNG NGÂN HÀNG ĐỀ:
// - POPOVER XUẤT FILE (PDF / WORD) THEO CÂY THƯ MỤC KIẾN THỨC
// - CỘT 3: TRÍCH XUẤT & LƯU ĐỀ THI MỚI / CẬP NHẬT ĐỀ ĐANG SỬA VÀO NGÂN HÀNG
//   + HỖ TRỢ ĐẦY ĐỦ CÂU AI SÁNG TÁC TƯƠNG TỰ (aiDraftQuestions) & GIỮ THỨ TỰ customOrderIds
//   + XÓA SẠCH GỢI Ý VẼ HÌNH (aiImagePrompt) & CẢNH BÁO GIỮ HÌNH KHI LƯU ĐỀ / XUẤT BẢN LỚP THI
//   + MỞ NHANH NGÂN HÀNG ĐỀ (ĐÃ LƯU) TỪ CỘT 3
// - MODAL NGÂN HÀNG ĐỀ ĐÃ LƯU:
//   + PHÓNG TO 90% TOÀN MÀN HÌNH (90vw × 90vh)
//   + THÊM NÚT "⏱️ Thời gian thi" (MẶC ĐỊNH 90 PHÚT) & "📅 Ngày giờ thi" (MẶC ĐỊNH VÔ HẠN)
//   + BẢO LƯU THỜI GIAN & KHUNG GIỜ KHI "🚀 Chuyển vào lớp thi"
//   + ĐỔI THỜI GIAN NGAY KHI HỌC SINH ĐANG THI (CẬP NHẬT quizzes + custom_links -> REALTIME)
// - KHÓA CỨNG ẢNH THEO TỪNG CÂU & TẠO quizId ĐỘC LẬP KHI CHUYỂN VÀO CÁC LỚP THI
// =========================================================

const QBANK_SAVED_EXAMS_LS_KEY = "qbank_saved_exams";
const QBANK_SAVED_EXAMS_DIRTY_KEY = "qbank_saved_exams_dirty";
const QBANK_SAVED_EXAMS_TOMBSTONE_KEY = "qbank_deleted_saved_exam_ids";
const QBANK_DEFAULT_TIME_LIMIT_MINUTES = 90;

let _savedExamsLoadEpoch = 0;
let _savedExamsSearchQuery = "";
let _clearSelectedHooked = false;
let _lastCopiedSavedExamId = null;
let _currentEditingSavedExamTimeId = null;

function ensureSavedExamLayoutStyles() {
    if (typeof document === "undefined" || !document.head) return;
    if (document.getElementById("qbank-saved-exam-layout-styles")) return;
    const style = document.createElement("style");
    style.id = "qbank-saved-exam-layout-styles";
    style.textContent = `
        #modal-qbank-saved .qbank-modal-container {
            width: 90vw !important;
            height: 90vh !important;
            height: 90dvh !important;
            max-width: 90vw !important;
            max-height: 90vh !important;
            max-height: 90dvh !important;
        }
        @media (max-width: 900px) {
            #modal-qbank-saved .qbank-modal-container {
                width: 96vw !important;
                height: 92vh !important;
                height: 92dvh !important;
                max-width: 96vw !important;
                max-height: 92vh !important;
                max-height: 92dvh !important;
            }
        }
        .saved-exam-item.qb-saved-card-v2 {
            display: flex !important;
            flex-direction: row !important;
            flex-wrap: wrap !important;
            align-items: center !important;
            justify-content: space-between !important;
            gap: 8px 12px !important;
            flex: 0 0 auto !important;
            flex-shrink: 0 !important;
            height: auto !important;
            min-height: auto !important;
            max-height: none !important;
            overflow: visible !important;
            box-sizing: border-box !important;
            padding: 10px 12px !important;
        }
        .saved-exam-item.qb-saved-card-v2.qb-saved-card-just-copied {
            border-color: #6366f1 !important;
            background: #eef2ff !important;
            box-shadow: 0 0 0 3px rgba(99, 102, 241, 0.22) !important;
            animation: qbSavedCopyFlash 1.8s ease-out forwards;
        }
        @keyframes qbSavedCopyFlash {
            0% { background: #e0e7ff; border-color: #4f46e5; box-shadow: 0 0 0 4px rgba(79, 70, 229, 0.28); }
            100% { background: #ffffff; border-color: #e2e8f0; box-shadow: none; }
        }
        .qb-saved-info-col {
            flex: 1 1 250px;
            min-width: 210px;
            height: auto;
        }
        .qb-saved-actions-col {
            flex: 1.5 1 400px;
            display: flex;
            align-items: center;
            align-content: flex-start;
            justify-content: flex-end;
            gap: 4px;
            flex-wrap: wrap;
            height: auto;
        }
        .qb-saved-mini-btn {
            font-size: 10.5px !important;
            padding: 3.5px 6px !important;
            line-height: 1.25 !important;
            white-space: nowrap !important;
            border-radius: 6px !important;
            height: auto !important;
            min-height: 0 !important;
        }
        .qb-saved-time-btn {
            background: #f0f9ff !important;
            color: #0369a1 !important;
            border: 1.2px solid #7dd3fc !important;
        }
        .qb-saved-time-btn.is-custom {
            background: #e0f2fe !important;
            color: #0c4a6e !important;
            border-color: #0284c7 !important;
        }
        .qb-saved-sched-btn {
            background: #f8fafc !important;
            color: #334155 !important;
            border: 1.2px solid #cbd5e1 !important;
        }
        .qb-saved-sched-btn.is-scheduled {
            background: #fef3c7 !important;
            color: #92400e !important;
            border-color: #f59e0b !important;
        }
        @media (max-width: 720px) {
            .saved-exam-item.qb-saved-card-v2 {
                flex-direction: column !important;
                align-items: stretch !important;
                justify-content: flex-start !important;
                gap: 8px !important;
                padding: 10px 11px !important;
                flex: 0 0 auto !important;
                flex-shrink: 0 !important;
                height: auto !important;
                min-height: auto !important;
                max-height: none !important;
                overflow: visible !important;
            }
            .qb-saved-info-col {
                flex: 0 0 auto !important;
                width: 100% !important;
                min-width: 0 !important;
                height: auto !important;
            }
            .qb-saved-actions-col {
                flex: 0 0 auto !important;
                width: 100% !important;
                min-width: 0 !important;
                height: auto !important;
                justify-content: flex-start !important;
                align-content: flex-start !important;
                gap: 5px !important;
                padding-top: 6px !important;
                border-top: 1px dashed #e2e8f0 !important;
            }
            .qb-saved-mini-btn {
                font-size: 10.5px !important;
                padding: 4px 7px !important;
            }
        }
    `;
    document.head.appendChild(style);
}

// ============================================================================
// 0. TIỆN ÍCH CẤU HÌNH THỜI GIAN THI & ĐẶT NGÀY GIỜ THI CHO ĐỀ ĐÃ LƯU
// ============================================================================
function getSavedExamTimeLimit(exam) {
    if (!exam) return QBANK_DEFAULT_TIME_LIMIT_MINUTES;
    const raw = parseInt(exam.timeLimitMinutes !== undefined ? exam.timeLimitMinutes : exam.time_limit_minutes, 10);
    return (!isNaN(raw) && raw > 0) ? raw : QBANK_DEFAULT_TIME_LIMIT_MINUTES;
}

function getSavedExamSchedule(exam) {
    if (!exam) return { startStr: null, endStr: null };
    const rawStart = exam.examStartTimeStr !== undefined ? exam.examStartTimeStr : exam.exam_start_time_str;
    const rawEnd = exam.examEndTimeStr !== undefined ? exam.examEndTimeStr : exam.exam_end_time_str;
    const startStr = (rawStart && String(rawStart).trim()) ? String(rawStart).trim() : null;
    const endStr = (rawEnd && String(rawEnd).trim()) ? String(rawEnd).trim() : null;
    return { startStr, endStr };
}

function formatCompactScheduleToken(dtStr) {
    if (!dtStr) return "";
    const m = String(dtStr).trim().match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
    if (m) return `${m[3]}/${m[2]} ${m[4]}:${m[5]}`;
    const d = new Date(dtStr);
    if (!isNaN(d.getTime())) {
        const pad = n => String(n).padStart(2, "0");
        return `${pad(d.getDate())}/${pad(d.getMonth() + 1)} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
    }
    return String(dtStr);
}

function formatSavedExamScheduleShort(startStr, endStr) {
    if (!startStr && !endStr) return "Vô hạn";
    if (startStr && endStr) return `${formatCompactScheduleToken(startStr)} → ${formatCompactScheduleToken(endStr)}`;
    if (startStr) return `Từ ${formatCompactScheduleToken(startStr)}`;
    return `Đến ${formatCompactScheduleToken(endStr)}`;
}

function resolveTransferredTargetsForSavedExam(exam) {
    const targets = [];
    const seenQuizIds = new Set();
    if (!exam) return targets;

    if (Array.isArray(exam.assignedQuizLinks)) {
        exam.assignedQuizLinks.forEach(item => {
            if (!item || !item.quizId) return;
            const qid = String(item.quizId).trim();
            if (!qid || seenQuizIds.has(qid)) return;
            seenQuizIds.add(qid);
            targets.push({
                quizId: qid,
                categoryId: item.categoryId || "",
                className: item.className || item.categoryId || ""
            });
        });
    }

    const reverseClassMap = {
        "Lớp 11A": "lop-11a",
        "Lớp 11C": "lop-11c",
        "Lớp 10P": "lop-10p",
        "Lớp 11E": "lop-11e",
        "Thêm 10": "them-10",
        "Thêm 11": "them-11",
        "Thêm 12": "them-12",
        "HSG Toán 11": "hsg-toan-11"
    };

    if (Array.isArray(exam.assignedClasses) && exam.assignedClasses.length > 0 && typeof PORTAL_DATA !== "undefined" && PORTAL_DATA) {
        const normExamTitle = String(exam.title || "").trim().toLowerCase();
        exam.assignedClasses.forEach(clsLabel => {
            const catId = reverseClassMap[clsLabel] || clsLabel;
            const catList = Array.isArray(PORTAL_DATA[catId]) ? PORTAL_DATA[catId] : [];
            catList.forEach(card => {
                if (!card || card.isDoc) return;
                if (String(card.title || "").trim().toLowerCase() !== normExamTitle) return;
                const qid = (typeof extractQuizIdFromItem === "function") ? extractQuizIdFromItem(card) : card.id;
                if (qid && !seenQuizIds.has(String(qid))) {
                    seenQuizIds.add(String(qid));
                    targets.push({
                        quizId: String(qid),
                        categoryId: catId,
                        className: clsLabel
                    });
                }
            });
        });
    }

    return targets;
}

// ============================================================================
// 0.5. TRỢ GIÚP ĐỒNG BỘ BỀN VỮNG & CHẾ ĐỘ QUAY NGƯỢC SỬA ĐỀ ĐÃ LƯU + CÂU AI
// ============================================================================
function stripAiInternalFieldsFromQuestion(q) {
    if (!q || typeof q !== "object") return q;
    delete q.isAiGenerated;
    delete q.aiModeLabel;
    delete q.aiVariantOf;
    delete q.changeSummary;
    delete q.aiImagePrompt;
    delete q.aiKeepOriginalWarning;
    delete q.suggestedFolderId;
    delete q.suggestedFolderName;
    delete q._tempDataUrl;
    return q;
}

function getSelectedAiDraftQuestionsForBuilder() {
    if (typeof qbankState === "undefined" || !Array.isArray(qbankState.aiDraftQuestions)) return [];
    const selSet = qbankState.selectedQuestionIds || new Set();
    return qbankState.aiDraftQuestions.filter(q => q && selSet.has(String(q.id)));
}

function getSavedExamTombstoneSet() {
    try {
        const raw = localStorage.getItem(QBANK_SAVED_EXAMS_TOMBSTONE_KEY);
        const arr = raw ? JSON.parse(raw) : [];
        return new Set(Array.isArray(arr) ? arr.map(x => String(x)) : []);
    } catch (e) {
        return new Set();
    }
}

function addSavedExamTombstoneId(examId) {
    try {
        const set = getSavedExamTombstoneSet();
        set.add(String(examId));
        localStorage.setItem(QBANK_SAVED_EXAMS_TOMBSTONE_KEY, JSON.stringify(Array.from(set)));
        localStorage.setItem(QBANK_SAVED_EXAMS_DIRTY_KEY, "1");
    } catch (e) {}
}

function clearSavedExamsDirtyState() {
    try {
        localStorage.removeItem(QBANK_SAVED_EXAMS_DIRTY_KEY);
        localStorage.removeItem(QBANK_SAVED_EXAMS_TOMBSTONE_KEY);
    } catch (e) {}
}

function getEditingSavedExamState() {
    if (typeof qbankState === "undefined" || !qbankState.editingSavedExam) return null;
    return qbankState.editingSavedExam;
}

function getEditingSavedExamOrphanQuestions() {
    const ed = getEditingSavedExamState();
    return (ed && Array.isArray(ed.orphanQuestions)) ? ed.orphanQuestions : [];
}

function getTotalSelectedQuestionsCountForBuilder() {
    const bankAndAiCount = (typeof pruneStaleSelectedQuestionIds === "function")
        ? pruneStaleSelectedQuestionIds()
        : ((typeof qbankState !== "undefined" && qbankState.selectedQuestionIds) ? qbankState.selectedQuestionIds.size : 0);
    return bankAndAiCount + getEditingSavedExamOrphanQuestions().length;
}

function ensureClearSelectedQuestionsHooked() {
    if (_clearSelectedHooked || typeof window.clearSelectedQuestions !== "function") return;
    _clearSelectedHooked = true;
    const origClear = window.clearSelectedQuestions;
    window.clearSelectedQuestions = function(...args) {
        const ed = getEditingSavedExamState();
        if (ed && Array.isArray(ed.orphanQuestions)) {
            ed.orphanQuestions = [];
        }
        return origClear.apply(this, args);
    };
}

function normalizeQuestionTextForMatch(raw) {
    return String(raw || "")
        .replace(/<[^>]+>/g, " ")
        .replace(/&nbsp;/gi, " ")
        .replace(/\/\/\s*[^\r\n]*/g, " ")
        .replace(/\s+/g, " ")
        .trim()
        .toLowerCase();
}

function findMatchingQbankQuestionForSavedItem(sq, bankList, usedBankIds) {
    if (!sq || !Array.isArray(bankList) || bankList.length === 0) return null;

    if (sq.sourceBankQId) {
        const targetId = String(sq.sourceBankQId);
        const bySourceId = bankList.find(rq => rq && !usedBankIds.has(String(rq.id)) && String(rq.id) === targetId);
        if (bySourceId) return bySourceId;
    }

    const targetMatrixId = String(sq.sourceMatrixId || sq.matrixId || "").trim();
    if (targetMatrixId) {
        const byMatrix = bankList.find(rq => rq && !usedBankIds.has(String(rq.id)) && String(rq.matrixId || "").trim() === targetMatrixId);
        if (byMatrix) return byMatrix;
    }

    const sqPart = (typeof getQbankQuestionPart === "function") ? getQbankQuestionPart(sq) : 1;
    const sqNorm = normalizeQuestionTextForMatch(sq.question);
    if (sqNorm && sqNorm.length >= 6) {
        const candidates = bankList.filter(rq => {
            if (!rq || usedBankIds.has(String(rq.id))) return false;
            const rqPart = (typeof getQbankQuestionPart === "function") ? getQbankQuestionPart(rq) : 1;
            if (rqPart !== sqPart) return false;
            return normalizeQuestionTextForMatch(rq.question) === sqNorm;
        });
        if (candidates.length === 1) return candidates[0];
        if (candidates.length > 1) {
            if (sqPart === 1 && Array.isArray(sq.options) && sq.options[0]) {
                const opt0 = normalizeQuestionTextForMatch(sq.options[0]);
                const exactOpt = candidates.find(rq => Array.isArray(rq.options) && normalizeQuestionTextForMatch(rq.options[0]) === opt0);
                if (exactOpt) return exactOpt;
            }
            return candidates[0];
        }
    }

    return null;
}

function exitEditingSavedExamMode(clearSelection = false) {
    if (typeof qbankState === "undefined") return;
    qbankState.editingSavedExam = null;
    if (clearSelection) {
        qbankState.customOrderIds = null;
        if (typeof window.clearSelectedQuestions === "function") {
            window.clearSelectedQuestions();
        }
    } else {
        updateQbankBuilderStats();
        if (typeof refreshQbankExamPreviewModalIfOpen === "function") refreshQbankExamPreviewModalIfOpen();
    }
    if (typeof showQbankToast === "function") {
        showQbankToast("🆕 Đã thoát chế độ sửa đề cũ — Sẵn sàng tạo đề mới!", "info");
    }
}

async function editSavedExamViaPreview(examId, event) {
    if (event) { event.preventDefault(); event.stopPropagation(); }
    if (!requireQbankAdminOrPrompt()) return;

    const exam = (qbankState.savedExams || []).find(e => String(e.id) === String(examId));
    if (!exam) return alert("⚠️ Không tìm thấy đề thi này trong Ngân hàng đề đã lưu!");

    const triggerBtn = event && event.currentTarget ? event.currentTarget : null;
    const oldBtnHtml = triggerBtn ? triggerBtn.innerHTML : "";
    if (triggerBtn) {
        triggerBtn.disabled = true;
        triggerBtn.innerHTML = "⏳ Đang nạp...";
    }

    try {
        const needLoadBank = !Array.isArray(qbankState.rawQuestions) || qbankState.rawQuestions.length === 0;
        const creatorModal = document.getElementById("modal-qbank-creator");
        const isCreatorOpen = Boolean(creatorModal && creatorModal.style.display === "flex");

        if (needLoadBank || !isCreatorOpen) {
            if (typeof openQbankCreatorModal === "function") {
                await openQbankCreatorModal({ skipDraftReload: !needLoadBank });
            }
        }

        const bankList = Array.isArray(qbankState.rawQuestions) ? qbankState.rawQuestions : [];
        const usedBankIds = new Set();
        const orphanQuestions = [];
        const restoredAiQuestions = [];
        const restoredOrderIds = [];
        const matchedFolderCount = new Map();
        const examImages = (exam.images && typeof exam.images === "object") ? exam.images : {};

        qbankState.selectedQuestionIds.clear();
        qbankState.aiDraftQuestions = [];

        (exam.questions || []).forEach((sq, idx) => {
            if (!sq) return;

            if (sq.isAiGenerated) {
                const copyAi = JSON.parse(JSON.stringify(sq));
                const resolvedImg = (typeof resolveQbankImageUrl === "function") ? resolveQbankImageUrl(sq, examImages) : (sq.imageUrl || "");
                const aiId = `ai_restored_${exam.id}_${idx}_${Date.now()}`;
                copyAi.id = aiId;
                delete copyAi._isSavedOrphan;
                copyAi.isAiGenerated = true;
                copyAi.aiModeLabel = copyAi.aiModeLabel || "AI Sáng tác tương tự";
                copyAi.origIndex = idx + 1;
                if (resolvedImg && !/^data:/i.test(resolvedImg)) {
                    copyAi.imageUrl = resolvedImg;
                    const imgKey = `img_q_${aiId}`;
                    copyAi.imageKey = imgKey;
                    if (!qbankState.imagesMap) qbankState.imagesMap = {};
                    qbankState.imagesMap[imgKey] = resolvedImg;
                }
                restoredAiQuestions.push(copyAi);
                qbankState.selectedQuestionIds.add(aiId);
                restoredOrderIds.push(aiId);
                return;
            }

            const matched = findMatchingQbankQuestionForSavedItem(sq, bankList, usedBankIds);
            if (matched) {
                const mIdStr = String(matched.id);
                usedBankIds.add(mIdStr);
                qbankState.selectedQuestionIds.add(mIdStr);
                restoredOrderIds.push(mIdStr);
                if (matched.folderId) {
                    matchedFolderCount.set(matched.folderId, (matchedFolderCount.get(matched.folderId) || 0) + 1);
                }
            } else {
                const copyOrphan = JSON.parse(JSON.stringify(sq));
                const resolvedImg = (typeof resolveQbankImageUrl === "function") ? resolveQbankImageUrl(sq, examImages) : (sq.imageUrl || "");
                const orphanId = `__saved_extra_${exam.id}_${idx}_${Date.now()}`;
                copyOrphan.id = orphanId;
                copyOrphan._isSavedOrphan = true;
                copyOrphan.origIndex = idx + 1;
                if (resolvedImg) copyOrphan.imageUrl = resolvedImg;
                orphanQuestions.push(copyOrphan);
                restoredOrderIds.push(orphanId);
            }
        });

        qbankState.aiDraftQuestions = restoredAiQuestions;
        qbankState.customOrderIds = restoredOrderIds.length > 0 ? restoredOrderIds : null;

        qbankState.editingSavedExam = {
            id: exam.id,
            title: exam.title || "",
            grade: exam.grade || "Lop_11",
            assignedClasses: Array.isArray(exam.assignedClasses) ? [...exam.assignedClasses] : [],
            scoringConfig: exam.scoringConfig || { mode: "option1" },
            orphanQuestions: orphanQuestions,
            matchedCount: usedBankIds.size
        };

        const titleInp = document.getElementById("qbank-exam-name");
        const gradeSel = document.getElementById("qbank-exam-grade");
        if (titleInp) titleInp.value = exam.title || "";
        if (gradeSel && exam.grade) gradeSel.value = exam.grade;

        qbankState.pendingNav = { mode: "none", khoId: null, examId: null };
        qbankState.searchQuery = "";
        qbankState.currentMidPage = 1;
        const sInp = document.getElementById("qbank-mid-search-input");
        if (sInp) sInp.value = "";

        if (matchedFolderCount.size > 0) {
            let bestFolderId = null;
            let bestCount = -1;
            matchedFolderCount.forEach((cnt, fId) => {
                if (cnt > bestCount) { bestCount = cnt; bestFolderId = fId; }
            });
            const fNode = (bestFolderId && typeof findNodeInTree === "function") ? findNodeInTree(qbankState.currentTree, bestFolderId) : null;
            if (fNode) {
                qbankState.activeFolderId = fNode.id;
                qbankState.activeFolderObj = fNode;
                qbankState.activeFilter = { folderId: fNode.id, folderName: fNode.name, part: null, level: null };
                if (qbankState.expandedLeafMatrixIds) qbankState.expandedLeafMatrixIds.add(fNode.id);
            }
        } else {
            qbankState.activeFolderId = null;
            qbankState.activeFolderObj = null;
            qbankState.activeFilter = { folderId: null, folderName: null, part: null, level: null };
            if (restoredAiQuestions.length > 0) {
                qbankState.onlyShowSelected = true;
            }
        }

        closeSavedExamsModal();

        if (typeof syncAssignModeButtonsUI === "function") syncAssignModeButtonsUI();
        if (typeof updateQbankDeleteSelectedButtonUI === "function") updateQbankDeleteSelectedButtonUI();
        if (typeof renderQbankTree === "function") renderQbankTree();
        if (typeof renderQbankQuestions === "function") renderQbankQuestions();
        if (typeof updateQbankMatrixStats === "function") updateQbankMatrixStats();
        updateQbankBuilderStats();

        const totalLoaded = usedBankIds.size + restoredAiQuestions.length + orphanQuestions.length;
        if (totalLoaded === 0) {
            alert("⚠️ Đề thi này hiện chưa có câu hỏi nào!");
            return;
        }

        if (typeof openQbankExamPreviewModal === "function") {
            openQbankExamPreviewModal();
        }

        if (typeof showQbankToast === "function") {
            const partsDesc = [`${usedBankIds.size} câu kho`];
            if (restoredAiQuestions.length > 0) partsDesc.push(`${restoredAiQuestions.length} câu AI Sáng tác`);
            if (orphanQuestions.length > 0) partsDesc.push(`${orphanQuestions.length} câu riêng`);
            showQbankToast(`🔄 Đã nạp ${totalLoaded} câu (${partsDesc.join(" + ")}) từ đề "${exam.title}"!`, "success");
        }
    } catch (err) {
        alert("❌ Không thể nạp đề vào Xem thử đề: " + (err.message || err));
    } finally {
        if (triggerBtn) {
            triggerBtn.disabled = false;
            triggerBtn.innerHTML = oldBtnHtml;
        }
    }
}

function askSavedExamOverwriteOrNewModal(examTitle, questionCount) {
    return new Promise((resolve) => {
        const old = document.getElementById("modal-qbank-save-edit-choice");
        if (old) old.remove();

        const overlay = document.createElement("div");
        overlay.id = "modal-qbank-save-edit-choice";
        overlay.className = "qbank-modal-overlay";
        overlay.style.cssText = "display:flex; z-index:10000080;";
        overlay.innerHTML = `
            <div class="qbank-modal-container" style="width:480px; max-width:94vw; height:auto; padding:20px; background:#fff; border-radius:14px;" onclick="event.stopPropagation()">
                <div style="display:flex; align-items:center; justify-content:space-between; border-bottom:1.5px solid #e2e8f0; padding-bottom:8px; margin-bottom:12px;">
                    <h3 style="margin:0; font-size:15px; font-weight:900; color:#0f172a;">💾 LƯU ĐỀ ĐANG CHỈNH SỬA (${questionCount} CÂU)</h3>
                    <button type="button" id="btn-choice-close-x" style="background:none; border:none; font-size:18px; font-weight:900; cursor:pointer; color:#64748b;">✕</button>
                </div>
                <p style="font-size:12.5px; color:#334155; font-weight:600; line-height:1.5; margin:0 0 14px 0;">
                    Thầy đang chỉnh sửa từ đề có sẵn: <b style="color:#0284c7;">${escapeQbankHtml(examTitle)}</b>.<br>
                    Thầy muốn lưu thay đổi theo cách nào?
                </p>
                <div style="display:flex; flex-direction:column; gap:8px;">
                    <button type="button" id="btn-choice-overwrite" class="btn-qbank btn-qbank-success" style="width:100%; justify-content:center; padding:10px 12px; font-size:13px;">
                        ✅ Cập nhật đè lại đề cũ (Giữ nguyên vị trí &amp; lớp đã chuyển)
                    </button>
                    <button type="button" id="btn-choice-save-new" class="btn-qbank btn-qbank-primary" style="width:100%; justify-content:center; padding:10px 12px; font-size:13px;">
                        📑 Lưu thành một đề mới (Giữ nguyên bản cũ)
                    </button>
                    <button type="button" id="btn-choice-cancel" class="btn-qbank" style="width:100%; justify-content:center; background:#f1f5f9; color:#475569; border:1px solid #cbd5e1; padding:8px 12px;">
                        ↩️ Hủy — Quay lại chỉnh tiếp
                    </button>
                </div>
            </div>
        `;

        const done = (choice) => {
            overlay.remove();
            resolve(choice);
        };
        overlay.onclick = (e) => { if (e.target === overlay) done("cancel"); };
        document.body.appendChild(overlay);

        document.getElementById("btn-choice-overwrite").onclick = () => done("overwrite");
        document.getElementById("btn-choice-save-new").onclick = () => done("new");
        document.getElementById("btn-choice-cancel").onclick = () => done("cancel");
        document.getElementById("btn-choice-close-x").onclick = () => done("cancel");
    });
}

async function saveSavedExamsToCloud(listOverride = null) {
    const listToSave = Array.isArray(listOverride) ? listOverride : (qbankState.savedExams || []);
    qbankState.savedExams = listToSave;

    try {
        localStorage.setItem(QBANK_SAVED_EXAMS_LS_KEY, JSON.stringify(listToSave));
    } catch (e) {}

    const client = getQbankSupabaseClient();
    if (!client) {
        try { localStorage.setItem(QBANK_SAVED_EXAMS_DIRTY_KEY, "1"); } catch (e) {}
        return { ok: false, error: new Error("Chưa kết nối được Supabase!") };
    }

    try {
        const { error } = await client
            .from("app_key_values")
            .upsert({ key: QBANK_SAVED_EXAMS_LS_KEY, value: listToSave }, { onConflict: "key" });

        if (error) {
            try { localStorage.setItem(QBANK_SAVED_EXAMS_DIRTY_KEY, "1"); } catch (e) {}
            return { ok: false, error };
        }

        clearSavedExamsDirtyState();
        return { ok: true, error: null };
    } catch (err) {
        try { localStorage.setItem(QBANK_SAVED_EXAMS_DIRTY_KEY, "1"); } catch (e) {}
        return { ok: false, error: err };
    }
}

function ensureSavedExamsToolbarControls() {
    const filterSel = document.getElementById("qbank-filter-grade");
    if (!filterSel || !filterSel.parentNode) return;
    const bar = filterSel.parentNode;

    bar.style.flexWrap = "wrap";
    bar.style.paddingBottom = "10px";
    bar.style.borderBottom = "1px solid #e2e8f0";

    if (!document.getElementById("qbank-saved-search")) {
        const searchInp = document.createElement("input");
        searchInp.type = "text";
        searchInp.id = "qbank-saved-search";
        searchInp.placeholder = "🔍 Tìm tên đề...";
        searchInp.value = _savedExamsSearchQuery;
        searchInp.style.cssText = "padding: 5px 10px; border-radius: 6px; border: 1.5px solid #cbd5e1; font-weight: 600; outline: none; background: #fff; font-size: 12px; min-width: 190px; flex: 1; max-width: 280px;";
        searchInp.oninput = function() {
            _savedExamsSearchQuery = this.value || "";
            const sel = document.getElementById("qbank-filter-grade");
            filterSavedExamsList(sel ? sel.value : qbankState.savedExamFilter || "all");
        };
        bar.appendChild(searchInp);
    }

    if (!document.getElementById("qbank-saved-count-badge")) {
        const badge = document.createElement("span");
        badge.id = "qbank-saved-count-badge";
        badge.style.cssText = "margin-left:auto; font-size:11.5px; font-weight:800; color:#0369a1; background:#e0f2fe; border:1px solid #bae6fd; padding:3px 9px; border-radius:999px; white-space:nowrap;";
        badge.textContent = "0 đề";
        bar.appendChild(badge);
    }

    if (!document.getElementById("btn-qbank-saved-refresh")) {
        const refBtn = document.createElement("button");
        refBtn.type = "button";
        refBtn.id = "btn-qbank-saved-refresh";
        refBtn.className = "btn-qbank btn-qbank-primary";
        refBtn.style.padding = "5px 10px";
        refBtn.style.fontSize = "11.5px";
        refBtn.innerHTML = "🔄 Làm mới";
        refBtn.onclick = async () => {
            refBtn.disabled = true;
            refBtn.innerText = "⏳...";
            await loadSavedExamsList(true);
            refBtn.disabled = false;
            refBtn.innerHTML = "🔄 Làm mới";
        };
        bar.appendChild(refBtn);
    }
}

// ============================================================================
// 1. XUẤT FILE (PDF / WORD) THEO CÂY THƯ MỤC
// ============================================================================
function syncExportSelectedFolderIds() {
    const validIds = new Set();
    function collectIds(nodes) {
        (nodes || []).forEach(n => {
            validIds.add(n.id);
            if (n.children && n.children.length > 0) collectIds(n.children);
        });
    }
    collectIds(qbankState.currentTree);
    const hasUnassigned = (qbankState.rawQuestions || []).some(q => q && !q.folderId);
    const cleaned = new Set();
    qbankState.exportSelectedFolderIds.forEach(id => {
        if (id === QBANK_EXPORT_UNASSIGNED_KEY) { if (hasUnassigned) cleaned.add(id); }
        else if (validIds.has(id)) cleaned.add(id);
    });
    qbankState.exportSelectedFolderIds = cleaned;
}

function toggleQbankExportPopover(event) {
    if (event) { event.preventDefault(); event.stopPropagation(); }
    const popover = document.getElementById("qbank-export-popover");
    const triggerBtn = document.getElementById("btn-qbank-export-file");
    if (!popover || !triggerBtn) return;
    if (popover.classList.contains("show")) { closeQbankExportPopover(); return; }

    if (typeof closeQbankDeleteMultiMenu === "function") closeQbankDeleteMultiMenu();
    syncExportSelectedFolderIds();
    qbankState.exportCustomTitleTouched = false;
    renderQbankExportTree();
    updateQbankExportFooterUI();
    const formatMenu = document.getElementById("qbank-export-format-menu");
    if (formatMenu) formatMenu.classList.remove("show", "open-upward");

    popover.classList.add("show");
    triggerBtn.classList.add("is-open");
    const rect = triggerBtn.getBoundingClientRect();
    const popWidth = Math.min(450, window.innerWidth * 0.94);
    let left = Math.max(12, Math.min(rect.left, window.innerWidth - popWidth - 12));
    const approxHeight = Math.min(popover.offsetHeight || 420, window.innerHeight * 0.78);
    let top = rect.bottom + 8;
    if (top + approxHeight > window.innerHeight - 12) top = Math.max(12, window.innerHeight - approxHeight - 12);
    popover.style.left = `${Math.round(left)}px`;
    popover.style.top = `${Math.round(top)}px`;
}

function closeQbankExportPopover() {
    const p = document.getElementById("qbank-export-popover");
    const b = document.getElementById("btn-qbank-export-file");
    const m = document.getElementById("qbank-export-format-menu");
    if (p) p.classList.remove("show");
    if (b) b.classList.remove("is-open");
    if (m) m.classList.remove("show", "open-upward");
}

function handleQbankExportPopoverInnerClick(event) {
    event.stopPropagation();
    const actionWrap = document.getElementById("qbank-export-action-wrapper");
    const formatMenu = document.getElementById("qbank-export-format-menu");
    if (formatMenu && formatMenu.classList.contains("show") && (!actionWrap || !actionWrap.contains(event.target))) {
        formatMenu.classList.remove("show", "open-upward");
    }
}

function refreshQbankExportPopoverIfOpen() {
    const popover = document.getElementById("qbank-export-popover");
    if (popover && popover.classList.contains("show")) {
        syncExportSelectedFolderIds();
        renderQbankExportTree();
        updateQbankExportFooterUI();
    }
}

function toggleQbankExportNodeExpand(folderId, event) {
    if (event) { event.preventDefault(); event.stopPropagation(); }
    if (qbankState.exportCollapsedFolderIds.has(folderId)) qbankState.exportCollapsedFolderIds.delete(folderId);
    else qbankState.exportCollapsedFolderIds.add(folderId);
    renderQbankExportTree();
}

function getAllLeafFolderIdsOfNode(node) {
    if (!node) return [];
    if (!node.children || node.children.length === 0) return [node.id];
    let leaves = [];
    node.children.forEach(c => { leaves = leaves.concat(getAllLeafFolderIdsOfNode(c)); });
    return leaves;
}

function getExportNodeCheckState(node) {
    const isLeaf = (!node.children || node.children.length === 0);
    if (isLeaf) return { checked: qbankState.exportSelectedFolderIds.has(node.id), indeterminate: false };
    const leafIds = getAllLeafFolderIdsOfNode(node);
    if (leafIds.length === 0) return { checked: qbankState.exportSelectedFolderIds.has(node.id), indeterminate: false };
    let selectedLeafCount = 0;
    leafIds.forEach(id => { if (qbankState.exportSelectedFolderIds.has(id)) selectedLeafCount++; });
    if (selectedLeafCount === leafIds.length) return { checked: true, indeterminate: false };
    if (selectedLeafCount > 0 || qbankState.exportSelectedFolderIds.has(node.id)) return { checked: false, indeterminate: true };
    return { checked: false, indeterminate: false };
}

function toggleQbankExportFolderCheck(folderId, isChecked) {
    const targetNode = findNodeInTree(qbankState.currentTree, folderId);
    if (!targetNode) return;
    const allIds = getAllDescendantFolderIds(targetNode);
    if (isChecked) {
        allIds.forEach(id => qbankState.exportSelectedFolderIds.add(id));
    } else {
        allIds.forEach(id => qbankState.exportSelectedFolderIds.delete(id));
        const path = getFolderPathNodes(folderId);
        for (let i = 0; i < path.length - 1; i++) {
            const anc = path[i];
            if (!(qbankState.rawQuestions || []).some(q => q && q.folderId === anc.id)) {
                qbankState.exportSelectedFolderIds.delete(anc.id);
            }
        }
    }
    renderQbankExportTree();
    updateQbankExportFooterUI();
}

function toggleQbankExportUnassignedCheck(isChecked) {
    if (isChecked) qbankState.exportSelectedFolderIds.add(QBANK_EXPORT_UNASSIGNED_KEY);
    else qbankState.exportSelectedFolderIds.delete(QBANK_EXPORT_UNASSIGNED_KEY);
    updateQbankExportFooterUI();
}

function selectAllQbankExportFolders(selectAll) {
    if (!selectAll) {
        qbankState.exportSelectedFolderIds.clear();
    } else {
        function addAll(nodes) {
            (nodes || []).forEach(n => {
                qbankState.exportSelectedFolderIds.add(n.id);
                if (n.children && n.children.length > 0) addAll(n.children);
            });
        }
        addAll(qbankState.currentTree);
        if ((qbankState.rawQuestions || []).some(q => q && !q.folderId)) {
            qbankState.exportSelectedFolderIds.add(QBANK_EXPORT_UNASSIGNED_KEY);
        }
    }
    renderQbankExportTree();
    updateQbankExportFooterUI();
}

function renderQbankExportTree() {
    const container = document.getElementById("qbank-export-tree-list");
    if (!container) return;
    const directCounts = {};
    let unassignedCount = 0;
    (qbankState.rawQuestions || []).forEach(q => {
        if (!q) return;
        if (q.folderId) directCounts[q.folderId] = (directCounts[q.folderId] || 0) + 1;
        else unassignedCount++;
    });
    function getSubtreeCount(node) {
        let sum = directCounts[node.id] || 0;
        if (node.children && node.children.length > 0) node.children.forEach(c => { sum += getSubtreeCount(c); });
        return sum;
    }
    const indeterminateIds = [];
    function buildExportNodeHtml(node) {
        const isLeaf = (!node.children || node.children.length === 0);
        const isCollapsed = !isLeaf && qbankState.exportCollapsedFolderIds.has(node.id);
        const count = getSubtreeCount(node);
        const state = getExportNodeCheckState(node);
        const nodeColor = node.color || "#0284c7";
        const safeNodeId = safeQbankJsArg(node.id);
        if (state.indeterminate) indeterminateIds.push(node.id);
        const toggleBtnHtml = !isLeaf ? `<button type="button" class="export-tree-toggle" onclick="toggleQbankExportNodeExpand('${safeNodeId}', event)">${isCollapsed ? "▶" : "▼"}</button>` : `<span class="export-tree-toggle-spacer"></span>`;
        const childrenHtml = (!isLeaf && !isCollapsed) ? `<div class="export-tree-children">${node.children.map(c => buildExportNodeHtml(c)).join("")}</div>` : "";
        return `<div class="export-tree-node"><div class="export-tree-row ${count === 0 ? "is-empty-folder" : ""}">${toggleBtnHtml}<label class="export-tree-label"><input type="checkbox" id="exp-chk-${escapeQbankAttr(node.id)}" ${state.checked ? "checked" : ""} onchange="toggleQbankExportFolderCheck('${safeNodeId}', this.checked)"><span style="color:${nodeColor}; font-size:13px;">${isLeaf ? "📄" : "📁"}</span><span class="export-tree-name" style="color:${nodeColor};">${escapeQbankHtml(node.name)}</span><span class="export-tree-count ${count === 0 ? "zero" : ""}">${count} câu</span></label></div>${childrenHtml}</div>`;
    }
    let html = (qbankState.currentTree || []).map(r => buildExportNodeHtml(r)).join("");
    if (unassignedCount > 0) {
        const isUnassignedChecked = qbankState.exportSelectedFolderIds.has(QBANK_EXPORT_UNASSIGNED_KEY);
        html += `<div class="export-tree-divider"><div class="export-tree-row"><span class="export-tree-toggle-spacer"></span><label class="export-tree-label"><input type="checkbox" id="exp-chk-unassigned" ${isUnassignedChecked ? "checked" : ""} onchange="toggleQbankExportUnassignedCheck(this.checked)"><span style="font-size:13px;">📥</span><span class="export-tree-name" style="color:#b45309;">Câu chưa xếp của đề gốc</span><span class="export-tree-count">${unassignedCount} câu</span></label></div></div>`;
    }
    container.innerHTML = html || `<div style="text-align:center; padding:24px; color:#94a3b8; font-size:12px;">Chưa có thư mục nào.</div>`;
    indeterminateIds.forEach(id => {
        const chk = document.getElementById(`exp-chk-${id}`);
        if (chk) chk.indeterminate = true;
    });
}

function getSelectedQbankExportQuestions() {
    const selectedSet = qbankState.exportSelectedFolderIds;
    if (!selectedSet || selectedSet.size === 0) return [];
    const includeUnassigned = selectedSet.has(QBANK_EXPORT_UNASSIGNED_KEY);
    const list = (qbankState.rawQuestions || []).filter(q => q && (q.folderId ? selectedSet.has(q.folderId) : includeUnassigned));
    const levelOrder = { nb: 1, th: 2, vdt: 3, vdc: 4 };
    const { orderMap } = buildTreeOrderMap();
    return [...list].sort((a, b) => {
        const pA = getQbankQuestionPart(a), pB = getQbankQuestionPart(b);
        if (pA !== pB) return pA - pB;
        const lvlA = levelOrder[normalizeQbankLevel(a.level)] || 1, lvlB = levelOrder[normalizeQbankLevel(b.level)] || 1;
        if (lvlA !== lvlB) return lvlA - lvlB;
        const ordA = a.folderId ? (orderMap[a.folderId] ?? 999999) : 999999;
        const ordB = b.folderId ? (orderMap[b.folderId] ?? 999999) : 999999;
        if (ordA !== ordB) return ordA - ordB;
        if (a.matrixSeq && b.matrixSeq) return a.matrixSeq - b.matrixSeq;
        return (a.origIndex || 0) - (b.origIndex || 0);
    });
}

function onQbankExportTitleManualInput() { qbankState.exportCustomTitleTouched = true; }

function buildDefaultQbankExportTitle(questionCount) {
    const selectedNames = [];
    function collectSelectedLabels(nodes) {
        (nodes || []).forEach(n => {
            const st = getExportNodeCheckState(n);
            if (st.checked) selectedNames.push(n.name);
            else if (st.indeterminate && n.children && n.children.length > 0) collectSelectedLabels(n.children);
        });
    }
    collectSelectedLabels(qbankState.currentTree);
    if (qbankState.exportSelectedFolderIds.has(QBANK_EXPORT_UNASSIGNED_KEY)) selectedNames.push(qbankState.currentExamTitle || "Đề gốc chưa xếp");
    if (selectedNames.length === 1) return `NGÂN HÀNG ĐỀ - ${selectedNames[0].toUpperCase()}`;
    if (selectedNames.length > 1) return `ĐỀ TRÍCH XUẤT NGÂN HÀNG (${selectedNames.length} MỤC - ${questionCount} CÂU)`;
    return "ĐỀ TRÍCH XUẤT TỪ NGÂN HÀNG CÂU HỎI";
}

function updateQbankExportFooterUI() {
    const summaryEl = document.getElementById("qbank-export-summary");
    const emptyHintEl = document.getElementById("qbank-export-empty-hint");
    const actionWrap = document.getElementById("qbank-export-action-wrapper");
    const btnText = document.getElementById("btn-qbank-export-options-text");
    const formatMenu = document.getElementById("qbank-export-format-menu");
    const titleInput = document.getElementById("qbank-export-title-input");
    const qCount = getSelectedQbankExportQuestions().length;
    let selectedLeafCount = 0;
    qbankState.exportSelectedFolderIds.forEach(id => {
        if (id === QBANK_EXPORT_UNASSIGNED_KEY) selectedLeafCount++;
        else {
            const n = findNodeInTree(qbankState.currentTree, id);
            if (n && (!n.children || n.children.length === 0)) selectedLeafCount++;
        }
    });
    const hasAny = qbankState.exportSelectedFolderIds.size > 0;
    const displayFolderCount = selectedLeafCount > 0 ? selectedLeafCount : qbankState.exportSelectedFolderIds.size;
    if (summaryEl) summaryEl.innerHTML = `Đã chọn: <b>${displayFolderCount}</b> mục • <b>${qCount}</b> câu`;
    if (titleInput && !qbankState.exportCustomTitleTouched) titleInput.value = hasAny ? buildDefaultQbankExportTitle(qCount) : "";
    if (hasAny) {
        if (emptyHintEl) emptyHintEl.style.display = "none";
        if (actionWrap) actionWrap.style.display = "inline-flex";
        if (btnText) btnText.textContent = `Tùy chọn xuất (${qCount} câu)`;
    } else {
        if (emptyHintEl) emptyHintEl.style.display = "block";
        if (actionWrap) actionWrap.style.display = "none";
        if (formatMenu) formatMenu.classList.remove("show", "open-upward");
    }
}

function toggleQbankExportFormatMenu(event) {
    if (event) { event.preventDefault(); event.stopPropagation(); }
    const menu = document.getElementById("qbank-export-format-menu");
    const btn = document.getElementById("btn-qbank-export-options");
    if (!menu || !btn) return;
    if (menu.classList.contains("show")) { menu.classList.remove("show", "open-upward"); return; }
    menu.classList.toggle("open-upward", window.innerHeight - btn.getBoundingClientRect().bottom < 145);
    menu.classList.add("show");
}

function normalizeQuestionForExamOutput(rawQ, idx, imagesMap, sourceImagesMap = null) {
    const letters = ["A", "B", "C", "D"];
    const q = JSON.parse(JSON.stringify(rawQ));
    const p = getQbankQuestionPart(q);
    delete q._tempDataUrl;
    delete q.aiImagePrompt;
    delete q.aiKeepOriginalWarning;

    if (rawQ._isSavedOrphan) {
        if (rawQ.sourceBankQId) q.sourceBankQId = String(rawQ.sourceBankQId);
        if (rawQ.sourceMatrixId) q.sourceMatrixId = String(rawQ.sourceMatrixId);
    } else if (rawQ.isAiGenerated) {
        delete q.sourceBankQId;
        q.isAiGenerated = true;
        q.aiModeLabel = rawQ.aiModeLabel || "AI Sáng tác tương tự";
        if (rawQ.changeSummary) q.changeSummary = rawQ.changeSummary;
        if (rawQ.aiVariantOf) q.aiVariantOf = rawQ.aiVariantOf;
        if (rawQ.suggestedFolderId) q.suggestedFolderId = rawQ.suggestedFolderId;
        if (rawQ.suggestedFolderName) q.suggestedFolderName = rawQ.suggestedFolderName;
    } else {
        q.sourceBankQId = rawQ.sourceBankQId ? String(rawQ.sourceBankQId) : (rawQ.id ? String(rawQ.id) : "");
        if (rawQ.matrixId) q.sourceMatrixId = String(rawQ.matrixId);
    }
    delete q._isSavedOrphan;

    q.id = idx + 1;
    q.part = p;
    q.isPart4 = (p === 4);

    const effectiveSourceMap = (sourceImagesMap && typeof sourceImagesMap === "object")
        ? sourceImagesMap
        : ((typeof qbankState !== "undefined" && qbankState && qbankState.imagesMap) ? qbankState.imagesMap : imagesMap);

    if (window.QImgHelper && typeof window.QImgHelper.ensureQuestionImageLock === "function") {
        window.QImgHelper.ensureQuestionImageLock(rawQ, q, idx, effectiveSourceMap, imagesMap);
    } else {
        const ownKey = (rawQ.imageKey && String(rawQ.imageKey).trim()) ? String(rawQ.imageKey).trim() : "";
        const ownMapped = (ownKey && effectiveSourceMap && effectiveSourceMap[ownKey]) ? String(effectiveSourceMap[ownKey]).trim() : "";
        const resolvedImg = (rawQ.imageUrl && String(rawQ.imageUrl).trim()) ||
            rawQ.imageCloudinaryUrl ||
            rawQ.imageImgbbUrl ||
            ownMapped ||
            rawQ.imageBackupUrl ||
            (rawQ.imageDriveFileId ? `https://lh3.googleusercontent.com/d/${rawQ.imageDriveFileId}` : "");

        if (resolvedImg && !/^data:/i.test(resolvedImg)) {
            const lockId = rawQ.imageLockId || `qlock_${String(q.sourceBankQId || q.id).replace(/[^a-zA-Z0-9_-]/g, "")}_${Date.now().toString(36)}`;
            const lockedKey = `img_lock_${lockId}`;
            q.imageLockId = lockId;
            q._imgLocked = true;
            q.imageUrl = resolvedImg;
            q.imageKey = lockedKey;
            if (imagesMap && typeof imagesMap === "object") imagesMap[lockedKey] = resolvedImg;
        } else {
            q.imageUrl = "";
            q.imageKey = "";
            q.imageLockId = "";
            q._imgLocked = true;
            delete q.imageBackupUrl;
            delete q.imageDriveFileId;
            delete q.imageImgbbUrl;
            delete q.imageCloudinaryUrl;
            delete q.imageSources;
            delete q.preferredImageSource;
            delete q.imageZoom;
            delete q.needsImage;
        }
    }

    if (p === 1) {
        q.type = "multiple_choice";
        q.options = Array.isArray(q.options) ? q.options.map(o => String(o ?? "")) : ["", "", "", ""];
        const rawAns = (q.correct !== undefined && q.correct !== null) ? q.correct : ((q.answer !== undefined && q.answer !== null) ? q.answer : q.dapan);
        if (typeof rawAns === "string") {
            const clean = rawAns.trim().toUpperCase().replace(/[^A-D0-3]/g, "");
            if (/^[0-3]$/.test(clean)) {
                q.correct = parseInt(clean, 10);
            } else {
                const cIdx = letters.indexOf(clean.charAt(0));
                q.correct = cIdx !== -1 ? cIdx : 0;
            }
        } else if (typeof rawAns === "number" && rawAns >= 0 && rawAns <= 3) {
            q.correct = Math.floor(rawAns);
        } else {
            q.correct = 0;
        }
    } else if (p === 2) {
        q.type = "true_false";
        q.statements = Array.isArray(q.statements) ? q.statements.map((st, sIdx) => {
            const stRaw = (st.correct !== undefined && st.correct !== null) ? st.correct : ((st.answer !== undefined && st.answer !== null) ? st.answer : st.dapan);
            const sv = String(stRaw ?? "").trim().toLowerCase();
            const isT = (stRaw === true || stRaw === 1 || sv === "đúng" || sv === "dung" || sv === "true" || sv === "1" || sv === "d" || sv === "yes");
            return {
                id: st.id || ["a", "b", "c", "d"][sIdx] || String(sIdx + 1),
                statement: String(st.statement ?? ""),
                correct: isT
            };
        }) : [];
    } else if (p === 4) {
        q.type = "essay";
        const ans = q.correctAnswer !== undefined ? q.correctAnswer : (q.correct !== undefined ? q.correct : (q.answer !== undefined ? q.answer : q.dapan));
        q.correctAnswer = String(ans ?? "");
    } else {
        q.type = "short_answer";
        const ans = q.correctAnswer !== undefined ? q.correctAnswer : (q.correct !== undefined ? q.correct : (q.answer !== undefined ? q.answer : q.dapan));
        q.correctAnswer = String(ans ?? "");
    }
    return q;
}

function executeQbankExport(format, event) {
    if (event) { event.preventDefault(); event.stopPropagation(); }
    const exportQuestions = getSelectedQbankExportQuestions();
    if (exportQuestions.length === 0) return showQbankToast("⚠️ Các thư mục đang chọn hiện có 0 câu hỏi!", "warning");
    const titleInput = document.getElementById("qbank-export-title-input");
    const exportTitle = (titleInput && titleInput.value.trim()) ? titleInput.value.trim() : buildDefaultQbankExportTitle(exportQuestions.length);
    const includeKey = document.getElementById("qbank-export-include-key") ? !!document.getElementById("qbank-export-include-key").checked : true;
    const sourceMap = { ...(qbankState.imagesMap || {}) };
    const exportImagesMap = {};
    const normalizedQuestions = exportQuestions.map((rawQ, idx) => stripAiInternalFieldsFromQuestion(normalizeQuestionForExamOutput(rawQ, idx, exportImagesMap, sourceMap)));
    const exportData = { title: exportTitle, maDe: "QBANK", timeLimitMinutes: 90, questions: normalizedQuestions, images: exportImagesMap };

    if (format === "pdf") {
        if (typeof exportExamToPDF !== "function") return alert("❌ Không tìm thấy bộ xuất PDF!");
        closeQbankExportPopover();
        exportExamToPDF(exportData, exportTitle, "QBANK", 90, includeKey);
        showQbankToast(`📄 Đã mở bản xem in / Xuất PDF (${normalizedQuestions.length} câu)!`, "success");
    } else if (format === "word") {
        if (typeof exportExamToWord !== "function") return alert("❌ Không tìm thấy bộ xuất Word!");
        closeQbankExportPopover();
        exportExamToWord(exportData, exportTitle, "QBANK", 90, includeKey);
        showQbankToast(`📝 Đã tải file Word (.doc) gồm ${normalizedQuestions.length} câu!`, "success");
    }
}

// ============================================================================
// 2. CỘT 3: TRÍCH XUẤT ĐỀ THI & MỞ NHANH NGÂN HÀNG ĐỀ ĐÃ LƯU
// ============================================================================
function updateQbankBuilderStats() {
    ensureClearSelectedQuestionsHooked();
    const container = document.getElementById("qbank-builder-stats");
    if (!container) return;

    const bankAndAiTotal = (typeof pruneStaleSelectedQuestionIds === "function")
        ? pruneStaleSelectedQuestionIds()
        : qbankState.selectedQuestionIds.size;
    const pickedAi = getSelectedAiDraftQuestionsForBuilder();
    const orphans = getEditingSavedExamOrphanQuestions();
    const total = bankAndAiTotal + orphans.length;
    const bankOnlyCount = Math.max(0, bankAndAiTotal - pickedAi.length);
    const ed = getEditingSavedExamState();

    const editingBannerHtml = ed ? `
        <div style="background:#fffbeb; border:1.5px solid #fcd34d; border-radius:7px; padding:5px 7px; margin-bottom:7px; font-size:11px; color:#92400e;">
            <div style="display:flex; align-items:center; justify-content:space-between; gap:4px;">
                <b style="overflow:hidden; text-overflow:ellipsis; white-space:nowrap;" title="${escapeQbankAttr(ed.title)}">✏️ Đang sửa đề: ${escapeQbankHtml(ed.title)}</b>
                <button type="button" onclick="exitEditingSavedExamMode(false)" style="background:#fff; color:#b45309; border:1px solid #f59e0b; border-radius:5px; padding:1px 6px; font-size:10px; font-weight:800; cursor:pointer; flex-shrink:0;" title="Thoát chế độ sửa đề cũ để tạo đề mới">✕ Thoát sửa</button>
            </div>
            ${(orphans.length > 0 || pickedAi.length > 0) ? `<div style="font-size:10px; margin-top:2px; color:#b45309;">Gồm <b>${bankOnlyCount}</b> câu NH${pickedAi.length > 0 ? ` + <b style="color:#ea580c;">${pickedAi.length}</b> câu AI` : ""}${orphans.length > 0 ? ` + <b>${orphans.length}</b> câu riêng` : ""}</div>` : ""}
        </div>
    ` : "";

    const saveBtn = document.getElementById("btn-save-extracted-exam");
    if (saveBtn) {
        saveBtn.innerHTML = ed ? "💾 Cập nhật / Lưu đề" : "💾 Lưu đề vào Ngân hàng";
    }

    if (total === 0) {
        container.innerHTML = `${editingBannerHtml}<p style="color:#64748b; font-style:italic;">Chưa chọn câu hỏi nào. Tích chọn (☑️) các câu ở cột giữa hoặc dùng <b>🎲 Sinh đề tự động</b>.</p>`;
        return;
    }

    const pCounts = { 1: 0, 2: 0, 3: 0, 4: 0 }, lvlCounts = { nb: 0, th: 0, vdt: 0, vdc: 0 };
    (qbankState.rawQuestions || []).forEach(q => {
        if (q && qbankState.selectedQuestionIds.has(String(q.id))) {
            const p = getQbankQuestionPart(q), lvl = normalizeQbankLevel(q.level);
            if (pCounts[p] !== undefined) pCounts[p]++;
            if (lvlCounts[lvl] !== undefined) lvlCounts[lvl]++;
        }
    });
    pickedAi.forEach(q => {
        const p = getQbankQuestionPart(q), lvl = normalizeQbankLevel(q.level);
        if (pCounts[p] !== undefined) pCounts[p]++;
        if (lvlCounts[lvl] !== undefined) lvlCounts[lvl]++;
    });
    orphans.forEach(q => {
        const p = getQbankQuestionPart(q), lvl = normalizeQbankLevel(q.level);
        if (pCounts[p] !== undefined) pCounts[p]++;
        if (lvlCounts[lvl] !== undefined) lvlCounts[lvl]++;
    });

    const aiSummaryTag = pickedAi.length > 0
        ? `<div style="font-size:10.5px; color:#c2410c; background:#fff7ed; border:1px solid #fdba74; border-radius:6px; padding:3px 6px; margin-bottom:4px; font-weight:800;">🟠 Gồm <b>${bankOnlyCount}</b> câu Ngân hàng + <b>${pickedAi.length}</b> câu (AI Sáng tác tương tự)</div>`
        : "";

    container.innerHTML = `
        ${editingBannerHtml}
        <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:5px;">
            <span style="font-weight:900; color:#10b981; font-size:13px;">🎯 Đã chọn: ${total} câu</span>
            <button type="button" onclick="clearSelectedQuestions()" style="background:#fee2e2; color:#dc2626; border:1px solid #fca5a5; border-radius:5px; padding:2px 6px; font-size:10.5px; font-weight:800; cursor:pointer;">Bỏ chọn hết</button>
        </div>
        ${aiSummaryTag}
        <div style="font-size:11px; color:#334155; margin-bottom:4px;"><b>Phần:</b> P1(${pCounts[1]}) • P2(${pCounts[2]}) • P3(${pCounts[3]}) • P4(${pCounts[4]})</div>
        <div style="font-size:11px; color:#334155; margin-bottom:4px;"><b>Mức độ:</b> NB(${lvlCounts.nb}) • TH(${lvlCounts.th}) • VD(${lvlCounts.vdt}) • VDC(${lvlCounts.vdc})</div>
        <div style="font-size:10.5px; color:#64748b;">Hệ thống sẽ tự động xếp lại câu từ 1 ➔ ${total} và bảo toàn đầy đủ phương án A,B,C,D, hình vẽ khóa cứng &amp; lời giải.</div>
    `;
}

function openSavedExamsFromCreatorCol3(event) {
    if (event) { event.preventDefault(); event.stopPropagation(); }
    if (!requireQbankAdminOrPrompt()) return;

    if (typeof closeQbankExportPopover === "function") closeQbankExportPopover();
    if (typeof closeQbankDeleteMultiMenu === "function") closeQbankDeleteMultiMenu();
    if (typeof closeQbankUploadMenu === "function") closeQbankUploadMenu();

    if (typeof saveQbankDraftState === "function") {
        try { saveQbankDraftState(false); } catch (e) {}
    }

    if (typeof openSavedExamsModal === "function") {
        openSavedExamsModal();
    } else {
        const modal = document.getElementById("modal-qbank-saved");
        if (modal) modal.style.display = "flex";
        loadSavedExamsList(true);
    }
}

async function saveExtractedExamToBank() {
    if (!requireQbankAdminOrPrompt()) return;
    const titleInp = document.getElementById("qbank-exam-name");
    const gradeSel = document.getElementById("qbank-exam-grade");
    const title = titleInp ? titleInp.value.trim() : "";
    const grade = gradeSel ? gradeSel.value : "Lop_11";
    if (!title) { alert("⚠️ Vui lòng nhập Tên đề thi mới!"); if (titleInp) titleInp.focus(); return; }

    const pickedBank = (qbankState.rawQuestions || []).filter(q => q && qbankState.selectedQuestionIds.has(String(q.id)));
    const pickedAi = getSelectedAiDraftQuestionsForBuilder();
    const orphans = getEditingSavedExamOrphanQuestions();
    const pickedRaw = [...pickedBank, ...pickedAi, ...orphans];

    if (pickedRaw.length === 0) {
        updateQbankDeleteSelectedButtonUI();
        updateQbankBuilderStats();
        return alert("⚠️ Thầy chưa tích chọn câu hỏi nào ở cột giữa!");
    }

    const ed = getEditingSavedExamState();
    let saveMode = "new";
    if (ed && ed.id) {
        saveMode = await askSavedExamOverwriteOrNewModal(ed.title || title, pickedRaw.length);
        if (saveMode === "cancel") return;
    }

    const customList = Array.isArray(qbankState.customOrderIds) ? qbankState.customOrderIds : null;
    const customMap = (customList && customList.length > 0) ? new Map(customList.map((id, i) => [String(id), i])) : null;
    const { orderMap } = (typeof buildTreeOrderMap === "function") ? buildTreeOrderMap() : { orderMap: {} };
    const levelOrder = { nb: 1, th: 2, vdt: 3, vdc: 4 };

    pickedRaw.sort((a, b) => {
        if (customMap) {
            const idxA = customMap.has(String(a.id)) ? customMap.get(String(a.id)) : 999999;
            const idxB = customMap.has(String(b.id)) ? customMap.get(String(b.id)) : 999999;
            if (idxA !== idxB) return idxA - idxB;
        }
        const pA = getQbankQuestionPart(a), pB = getQbankQuestionPart(b);
        if (pA !== pB) return pA - pB;
        const fidA = a.folderId || a.suggestedFolderId || "", fidB = b.folderId || b.suggestedFolderId || "";
        const ordA = fidA ? (orderMap[fidA] ?? 999999) : 999999, ordB = fidB ? (orderMap[fidB] ?? 999999) : 999999;
        if (ordA !== ordB) return ordA - ordB;
        const lA = levelOrder[normalizeQbankLevel(a.level)] || 1, lB = levelOrder[normalizeQbankLevel(b.level)] || 1;
        if (lA !== lB) return lA - lB;
        if (a.matrixSeq && b.matrixSeq) return a.matrixSeq - b.matrixSeq;
        return (Number(a.origIndex) || 0) - (Number(b.origIndex) || 0);
    });

    const sourceMap = { ...(qbankState.imagesMap || {}) };
    const examImagesMap = {};
    const selectedQ = pickedRaw.map((q, idx) => normalizeQuestionForExamOutput(q, idx, examImagesMap, sourceMap));

    const btn = document.getElementById("btn-save-extracted-exam");
    if (btn) { btn.disabled = true; btn.innerText = "⏳ Đang lưu đề..."; }

    try {
        await loadSavedExamsList(false);
        _savedExamsLoadEpoch++;

        let finalExamObj = null;
        let successNotice = "";

        if (saveMode === "overwrite" && ed && ed.id) {
            const idx = (qbankState.savedExams || []).findIndex(e => String(e.id) === String(ed.id));
            if (idx !== -1) {
                const existing = qbankState.savedExams[idx];
                const existingSched = getSavedExamSchedule(existing);
                finalExamObj = {
                    ...existing,
                    title,
                    grade,
                    questionCount: selectedQ.length,
                    updatedAt: new Date().toISOString(),
                    timeLimitMinutes: getSavedExamTimeLimit(existing),
                    examStartTimeStr: existingSched.startStr,
                    examEndTimeStr: existingSched.endStr,
                    assignedQuizLinks: Array.isArray(existing.assignedQuizLinks) ? existing.assignedQuizLinks : [],
                    questions: selectedQ,
                    images: examImagesMap
                };
                qbankState.savedExams[idx] = finalExamObj;
                successNotice = `✅ ĐÃ CẬP NHẬT ĐỀ "${title}" (${selectedQ.length} câu) THÀNH CÔNG!`;
            }
        }

        if (!finalExamObj) {
            finalExamObj = {
                id: "exam_bank_" + Date.now(),
                title,
                grade,
                questionCount: selectedQ.length,
                createdAt: new Date().toISOString(),
                timeLimitMinutes: QBANK_DEFAULT_TIME_LIMIT_MINUTES,
                examStartTimeStr: null,
                examEndTimeStr: null,
                assignedClasses: [],
                assignedQuizLinks: [],
                questions: selectedQ,
                images: examImagesMap,
                scoringConfig: (ed && ed.scoringConfig) ? ed.scoringConfig : { mode: "option1" }
            };
            qbankState.savedExams.unshift(finalExamObj);
            successNotice = `🎉 ĐÃ LƯU ĐỀ "${title}" VÀO NGÂN HÀNG THÀNH CÔNG!`;
        }

        const saveRes = await saveSavedExamsToCloud(qbankState.savedExams);
        if (!saveRes.ok) {
            throw saveRes.error || new Error("Không thể lưu đề lên Supabase!");
        }

        if (qbankState.storageTarget === "drive" && typeof GOOGLE_DRIVE_UPLOAD_GAS_URL !== "undefined" && !GOOGLE_DRIVE_UPLOAD_GAS_URL.includes("DÁN_URL")) {
            fetch(GOOGLE_DRIVE_UPLOAD_GAS_URL, {
                method: "POST",
                headers: { "Content-Type": "text/plain;charset=utf-8" },
                body: JSON.stringify({
                    action: "saveQuestionBankData",
                    path: `KHO_TAI_LIEU_PDF_WORD_ANH_VIDEO/Kho_ngan_hang_cau_hoi/${grade}`,
                    filename: `${title.replace(/\s/g, "_")}.json`,
                    data: finalExamObj
                })
            }).catch(() => {});
        }

        qbankState.editingSavedExam = null;
        updateQbankBuilderStats();
        alert(successNotice);
        closeQbankCreatorModal();
        openSavedExamsModal();
    } catch (err) {
        alert("❌ Lỗi lưu đề: " + (err.message || err));
    } finally {
        if (btn) {
            btn.disabled = false;
            btn.innerText = getEditingSavedExamState() ? "💾 Cập nhật / Lưu đề" : "💾 Lưu đề vào Ngân hàng";
        }
    }
}

async function loadSavedExamsList(doRender = true) {
    const myEpoch = ++_savedExamsLoadEpoch;
    ensureSavedExamLayoutStyles();
    ensureSavedExamsToolbarControls();

    let localList = [];
    try {
        const local = localStorage.getItem(QBANK_SAVED_EXAMS_LS_KEY);
        if (local) {
            const parsed = JSON.parse(local);
            if (Array.isArray(parsed)) localList = parsed;
        }
    } catch (e) {}

    const tombstones = getSavedExamTombstoneSet();
    const isDirty = (localStorage.getItem(QBANK_SAVED_EXAMS_DIRTY_KEY) === "1");

    if (tombstones.size > 0) {
        localList = localList.filter(e => e && !tombstones.has(String(e.id)));
    }
    qbankState.savedExams = localList;

    const client = getQbankSupabaseClient();
    if (client) {
        try {
            const { data, error } = await client
                .from("app_key_values")
                .select("value")
                .eq("key", QBANK_SAVED_EXAMS_LS_KEY)
                .maybeSingle();

            if (myEpoch !== _savedExamsLoadEpoch) return;

            if (!error && data && Array.isArray(data.value)) {
                if (isDirty) {
                    const filteredLocal = localList.filter(e => e && !tombstones.has(String(e.id)));
                    qbankState.savedExams = filteredLocal;
                    await saveSavedExamsToCloud(filteredLocal);
                } else {
                    const cloudCleaned = tombstones.size > 0
                        ? data.value.filter(e => e && !tombstones.has(String(e.id)))
                        : data.value;

                    qbankState.savedExams = cloudCleaned;
                    try {
                        localStorage.setItem(QBANK_SAVED_EXAMS_LS_KEY, JSON.stringify(cloudCleaned));
                    } catch (e) {}

                    if (tombstones.size > 0 && cloudCleaned.length !== data.value.length) {
                        await saveSavedExamsToCloud(cloudCleaned);
                    }
                }
            } else if (isDirty && localList.length >= 0) {
                await saveSavedExamsToCloud(localList);
            }
        } catch (e) {}
    }

    if (myEpoch !== _savedExamsLoadEpoch) return;

    if (doRender) {
        const filterSel = document.getElementById("qbank-filter-grade");
        filterSavedExamsList(filterSel ? filterSel.value : "all");
    }
}

function filterSavedExamsList(gradeVal) {
    ensureSavedExamLayoutStyles();
    ensureSavedExamsToolbarControls();
    qbankState.savedExamFilter = gradeVal || "all";
    const container = document.getElementById("qbank-saved-list");
    const countBadge = document.getElementById("qbank-saved-count-badge");
    if (!container) return;

    let list = qbankState.savedExams || [];
    if (qbankState.savedExamFilter !== "all") {
        list = list.filter(e => e.grade === qbankState.savedExamFilter);
    }

    const q = (_savedExamsSearchQuery || "").trim().toLowerCase();
    if (q) {
        list = list.filter(e => (e.title || "").toLowerCase().includes(q));
    }

    if (countBadge) {
        const totalAll = (qbankState.savedExams || []).length;
        countBadge.textContent = (list.length === totalAll) ? `${totalAll} đề` : `${list.length} / ${totalAll} đề`;
    }

    if (list.length === 0) {
        container.innerHTML = `<div style="text-align:center; padding:30px; color:#64748b; font-size:12px;">${q ? `Không tìm thấy đề nào khớp từ khóa "${escapeQbankHtml(q)}".` : "Chưa có đề thi nào trong phân loại này."}</div>`;
        return;
    }

    const justCopiedId = _lastCopiedSavedExamId ? String(_lastCopiedSavedExamId) : "";
    _lastCopiedSavedExamId = null;

    container.innerHTML = list.map(exam => {
        const dateStr = exam.updatedAt
            ? `Cập nhật: ${new Date(exam.updatedAt).toLocaleString("vi-VN")}`
            : (exam.createdAt ? `Tạo: ${new Date(exam.createdAt).toLocaleString("vi-VN")}` : "---");
        const assignedTags = (exam.assignedClasses && exam.assignedClasses.length > 0)
            ? exam.assignedClasses.map(c => `<span class="exam-tag" style="font-size:10.5px; padding:1px 6px;">✅ ${escapeQbankHtml(c)}</span>`).join("")
            : `<span style="font-size:10.5px; color:#94a3b8; font-style:italic;">Chưa chuyển</span>`;
        const aiCount = Array.isArray(exam.questions) ? exam.questions.filter(item => item && item.isAiGenerated).length : 0;
        const aiPill = aiCount > 0
            ? `<span style="font-size:10px; font-weight:800; color:#c2410c; background:#ffedd5; border:1px solid #fdba74; padding:1px 6px; border-radius:999px;">🟠 ${aiCount} câu AI</span>`
            : "";
        const mins = getSavedExamTimeLimit(exam);
        const sched = getSavedExamSchedule(exam);
        const schedShort = formatSavedExamScheduleShort(sched.startStr, sched.endStr);
        const isCustomTime = (mins !== QBANK_DEFAULT_TIME_LIMIT_MINUTES);
        const isScheduled = Boolean(sched.startStr || sched.endStr);
        const safeId = safeQbankJsArg(exam.id);
        const copiedHighlightClass = (justCopiedId && String(exam.id) === justCopiedId) ? " qb-saved-card-just-copied" : "";
        return `
            <div class="saved-exam-item qb-saved-card-v2${copiedHighlightClass}" data-saved-exam-id="${escapeQbankAttr(exam.id)}">
                <div class="qb-saved-info-col">
                    <div style="font-size:13.5px; font-weight:900; color:#0f172a; line-height:1.35; word-break:break-word;">📑 ${escapeQbankHtml(exam.title)} ${aiPill}</div>
                    <div style="font-size:11.5px; color:#64748b; font-weight:600; margin-top:3px; line-height:1.35;">${exam.questionCount || (exam.questions ? exam.questions.length : 0)} câu • Khối: <b style="color:#0284c7;">${escapeQbankHtml(exam.grade)}</b> • ${dateStr}</div>
                    <div class="exam-assigned-tags" style="display:flex; gap:4px; margin-top:5px; flex-wrap:wrap;">${assignedTags}</div>
                </div>
                <div class="qb-saved-actions-col">
                    <button type="button" class="btn-qbank qb-saved-mini-btn qb-saved-time-btn${isCustomTime ? " is-custom" : ""}" onclick="openSavedExamTimeConfigModal('${safeId}', 'minutes', event)" title="Cài đặt thời gian làm bài (mặc định 90 phút). Hỗ trợ đổi giờ trực tiếp khi đang thi.">⏱️ Thời gian thi: ${mins}p</button>
                    <button type="button" class="btn-qbank qb-saved-mini-btn qb-saved-sched-btn${isScheduled ? " is-scheduled" : ""}" onclick="openSavedExamTimeConfigModal('${safeId}', 'schedule', event)" title="Đặt ngày giờ mở/đóng đề (để trống là thời gian vô hạn). Hỗ trợ gia hạn khi đang thi.">📅 Ngày giờ thi: ${escapeQbankHtml(schedShort)}</button>
                    <button type="button" class="btn-qbank btn-qbank-primary qb-saved-mini-btn" onclick="openTransferExamModal('${safeId}')">🚀 Chuyển vào lớp thi</button>
                    <button type="button" class="btn-qbank btn-qbank-success qb-saved-mini-btn" onclick="previewSavedExam('${safeId}')">👁️ Xem đề</button>
                    <button type="button" class="btn-qbank qb-saved-mini-btn" style="background:linear-gradient(135deg,#f59e0b,#d97706); color:#fff; border:1px solid #fbbf24;" onclick="editSavedExamViaPreview('${safeId}', event)" title="Quay lại Xem thử đề &amp; Trích xuất để thêm bớt câu hỏi cho đề này">🔄 Quay lại Xem thử đề</button>
                    <button type="button" class="btn-qbank qb-saved-mini-btn" style="background:#8b5cf6; color:#fff;" onclick="openInSoiDeFromBank('${safeId}')" title="Mở sang công cụ Soi đề">🔬 Soi đề</button>
                    <button type="button" class="btn-qbank qb-saved-mini-btn" style="background:#eff6ff; color:#1d4ed8; border:1px solid #bfdbfe;" onclick="renameSavedExam('${safeId}')" title="Đổi tên đề này">✏️</button>
                    <button type="button" class="btn-qbank qb-saved-mini-btn" style="background:#f0fdfa; color:#0f766e; border:1px solid #99f6e4;" onclick="exportSavedExamFromBank('${safeId}', 'pdf')" title="Xuất PDF đề thi">📄 PDF</button>
                    <button type="button" class="btn-qbank qb-saved-mini-btn" style="background:#eef2ff; color:#4338ca; border:1px solid #c7d2fe;" onclick="copySavedExam('${safeId}', event)" title="Tạo bản sao giống hệt đề này (thêm - copy ở cuối tên)">📋 Copy</button>
                    <button type="button" class="btn-qbank qb-saved-mini-btn" style="background:#f0f9ff; color:#0369a1; border:1px solid #bae6fd;" onclick="exportSavedExamFromBank('${safeId}', 'word')" title="Xuất file Word (.doc)">📝 Word</button>
                    <button type="button" class="btn-qbank qb-saved-mini-btn" style="background:#f1f5f9; color:#334155; border:1px solid #cbd5e1;" onclick="downloadSavedExamJson('${safeId}')">💾 JSON</button>
                    <button type="button" class="btn-qbank btn-qbank-danger qb-saved-mini-btn" onclick="deleteSavedExam('${safeId}', event)" title="Xóa vĩnh viễn đề này">🗑️</button>
                </div>
            </div>
        `;
    }).join("");
}

// ============================================================================
// 2.5. MODAL CÀI ĐẶT THỜI GIAN THI & ĐẶT NGÀY GIỜ THI (ĐỔI ĐƯỢC KHI ĐANG THI)
// ============================================================================
function createSavedExamTimeModalInDOM() {
    if (document.getElementById("modal-qbank-saved-time")) return;
    const div = document.createElement("div");
    div.id = "modal-qbank-saved-time";
    div.className = "qbank-modal-overlay";
    div.style.cssText = "display:none; z-index:10000085;";
    div.onclick = function(e) {
        if (e.target === div) closeSavedExamTimeConfigModal();
    };
    div.innerHTML = `
        <div class="qbank-modal-container" style="width:490px; max-width:95vw; height:auto; max-height:92vh; padding:18px; background:#ffffff; border-radius:14px; overflow-y:auto;" onclick="event.stopPropagation()">
            <div style="display:flex; align-items:center; justify-content:space-between; border-bottom:1.5px solid #e2e8f0; padding-bottom:8px; margin-bottom:10px;">
                <h3 style="margin:0; font-size:14.5px; font-weight:900; color:#0284c7; display:flex; align-items:center; gap:6px;">
                    <span>⏱️</span> <span>THỜI GIAN THI &amp; ĐẶT NGÀY GIỜ THI</span>
                </h3>
                <button type="button" onclick="closeSavedExamTimeConfigModal()" style="background:none; border:none; font-size:18px; font-weight:900; color:#64748b; cursor:pointer;">✕</button>
            </div>

            <div id="qbst-exam-title" style="font-size:12.5px; font-weight:800; color:#0f172a; background:#f8fafc; border:1px solid #cbd5e1; border-radius:8px; padding:7px 10px; margin-bottom:12px; word-break:break-word;">...</div>

            <div style="background:#f0f9ff; border:1.2px solid #bae6fd; border-radius:10px; padding:10px 12px; margin-bottom:11px;">
                <label for="qbst-minutes-input" style="display:block; font-size:12px; font-weight:900; color:#0369a1; margin-bottom:6px;">
                    ⏱️ Thời lượng làm bài (phút) — Mặc định 90 phút:
                </label>
                <div style="display:flex; align-items:center; gap:8px; margin-bottom:8px;">
                    <input type="number" id="qbst-minutes-input" min="1" max="600" value="90" style="width:110px; padding:6px 10px; border-radius:8px; border:1.5px solid #38bdf8; font-size:14px; font-weight:900; color:#0f172a; outline:none; background:#fff;">
                    <span style="font-size:12px; font-weight:700; color:#475569;">phút</span>
                </div>
                <div style="display:flex; gap:5px; flex-wrap:wrap;">
                    <button type="button" class="btn-qbank" style="background:#fff; color:#0369a1; border:1px solid #7dd3fc; padding:3px 8px; font-size:11px;" onclick="setSavedExamTimePreset(15)">15p</button>
                    <button type="button" class="btn-qbank" style="background:#fff; color:#0369a1; border:1px solid #7dd3fc; padding:3px 8px; font-size:11px;" onclick="setSavedExamTimePreset(30)">30p</button>
                    <button type="button" class="btn-qbank" style="background:#fff; color:#0369a1; border:1px solid #7dd3fc; padding:3px 8px; font-size:11px;" onclick="setSavedExamTimePreset(45)">45p</button>
                    <button type="button" class="btn-qbank" style="background:#fff; color:#0369a1; border:1px solid #7dd3fc; padding:3px 8px; font-size:11px;" onclick="setSavedExamTimePreset(60)">60p</button>
                    <button type="button" class="btn-qbank" style="background:#e0f2fe; color:#0c4a6e; border:1.2px solid #0284c7; padding:3px 8px; font-size:11px;" onclick="setSavedExamTimePreset(90)">90p (Mặc định)</button>
                    <button type="button" class="btn-qbank" style="background:#fff; color:#0369a1; border:1px solid #7dd3fc; padding:3px 8px; font-size:11px;" onclick="setSavedExamTimePreset(120)">120p</button>
                </div>
            </div>

            <div style="background:#fffbeb; border:1.2px solid #fde68a; border-radius:10px; padding:10px 12px; margin-bottom:11px;">
                <div style="display:flex; align-items:center; justify-content:space-between; gap:6px; margin-bottom:7px; flex-wrap:wrap;">
                    <span style="font-size:12px; font-weight:900; color:#92400e;">📅 Đặt ngày giờ thi (Để trống = Thời gian vô hạn):</span>
                    <button type="button" class="btn-qbank" style="background:#fff; color:#b45309; border:1px solid #f59e0b; padding:3px 8px; font-size:10.5px;" onclick="setSavedExamScheduleInfinite()">♾️ Đặt vô hạn</button>
                </div>
                <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px; margin-bottom:8px;">
                    <div>
                        <label for="qbst-start-input" style="display:block; font-size:11px; font-weight:800; color:#475569; margin-bottom:3px;">Mở đề (Bắt đầu):</label>
                        <input type="datetime-local" id="qbst-start-input" style="width:100%; box-sizing:border-box; padding:5px 7px; border-radius:7px; border:1.2px solid #cbd5e1; font-size:11.5px; font-weight:700; background:#fff; outline:none;">
                    </div>
                    <div>
                        <label for="qbst-end-input" style="display:block; font-size:11px; font-weight:800; color:#475569; margin-bottom:3px;">Đóng đề (Hết hạn):</label>
                        <input type="datetime-local" id="qbst-end-input" style="width:100%; box-sizing:border-box; padding:5px 7px; border-radius:7px; border:1.2px solid #cbd5e1; font-size:11.5px; font-weight:700; background:#fff; outline:none;">
                    </div>
                </div>
                <div style="display:flex; gap:5px; flex-wrap:wrap;">
                    <button type="button" class="btn-qbank" style="background:#fff; color:#92400e; border:1px solid #fcd34d; padding:3px 8px; font-size:10.5px;" onclick="setSavedExamScheduleNowPlus(90)">⚡ Mở ngay ➔ +90 phút</button>
                    <button type="button" class="btn-qbank" style="background:#fff; color:#92400e; border:1px solid #fcd34d; padding:3px 8px; font-size:10.5px;" onclick="setSavedExamScheduleNowPlus(120)">⚡ Mở ngay ➔ +2 giờ</button>
                    <button type="button" class="btn-qbank" style="background:#fff; color:#92400e; border:1px solid #fcd34d; padding:3px 8px; font-size:10.5px;" onclick="setSavedExamScheduleNowPlus(1440)">⚡ Mở ngay ➔ +24 giờ</button>
                </div>
            </div>

            <div id="qbst-live-sync-box" style="display:none; background:#ecfdf5; border:1.5px solid #6ee7b7; border-radius:10px; padding:9px 11px; margin-bottom:12px;">
                <label style="display:flex; align-items:flex-start; gap:8px; cursor:pointer; font-size:11.5px; font-weight:800; color:#065f46; line-height:1.4;">
                    <input type="checkbox" id="qbst-sync-live-classes" checked style="width:16px; height:16px; margin-top:2px; accent-color:#059669; flex-shrink:0; cursor:pointer;">
                    <span id="qbst-live-sync-text">⚡ Cập nhật ngay sang các lớp đã chuyển (đồng bộ trực tiếp nếu học sinh đang thi)</span>
                </label>
            </div>

            <div style="display:flex; gap:8px; justify-content:flex-end;">
                <button type="button" class="btn-qbank" style="background:#f1f5f9; color:#475569; border:1px solid #cbd5e1;" onclick="closeSavedExamTimeConfigModal()">Hủy</button>
                <button type="button" class="btn-qbank btn-qbank-success" id="btn-qbst-save" onclick="saveSavedExamTimeConfig()" style="padding:8px 16px;">💾 Lưu cấu hình thời gian</button>
            </div>
        </div>
    `;
    document.body.appendChild(div);
}

function openSavedExamTimeConfigModal(examId, focusMode = "minutes", event = null) {
    if (event) { event.preventDefault(); event.stopPropagation(); }
    if (!requireQbankAdminOrPrompt()) return;
    const exam = (qbankState.savedExams || []).find(e => String(e.id) === String(examId));
    if (!exam) return alert("⚠️ Không tìm thấy đề thi này!");

    _currentEditingSavedExamTimeId = exam.id;
    createSavedExamTimeModalInDOM();

    const titleEl = document.getElementById("qbst-exam-title");
    const minsInp = document.getElementById("qbst-minutes-input");
    const startInp = document.getElementById("qbst-start-input");
    const endInp = document.getElementById("qbst-end-input");
    const liveBox = document.getElementById("qbst-live-sync-box");
    const liveChk = document.getElementById("qbst-sync-live-classes");
    const liveTxt = document.getElementById("qbst-live-sync-text");

    const mins = getSavedExamTimeLimit(exam);
    const sched = getSavedExamSchedule(exam);

    if (titleEl) titleEl.textContent = `📑 ${exam.title || "Đề thi"}`;
    if (minsInp) minsInp.value = String(mins);
    if (startInp) startInp.value = sched.startStr || "";
    if (endInp) endInp.value = sched.endStr || "";

    const targets = resolveTransferredTargetsForSavedExam(exam);
    if (liveBox && liveChk && liveTxt) {
        if (targets.length > 0) {
            const clsNames = Array.from(new Set(targets.map(t => t.className || t.categoryId))).join(", ");
            liveBox.style.display = "block";
            liveChk.checked = true;
            liveTxt.innerHTML = `⚡ Cập nhật đồng bộ ngay sang <b>${targets.length}</b> lớp đã chuyển (<i>${escapeQbankHtml(clsNames)}</i>) — <b>đổi giờ trực tiếp kể cả khi học sinh đang thi!</b>`;
        } else {
            liveBox.style.display = "none";
            liveChk.checked = false;
        }
    }

    const modal = document.getElementById("modal-qbank-saved-time");
    if (modal) modal.style.display = "flex";

    setTimeout(() => {
        if (focusMode === "schedule" && startInp) startInp.focus();
        else if (minsInp) { minsInp.focus(); minsInp.select(); }
    }, 30);
}

function closeSavedExamTimeConfigModal() {
    const modal = document.getElementById("modal-qbank-saved-time");
    if (modal) modal.style.display = "none";
    _currentEditingSavedExamTimeId = null;
}

function setSavedExamTimePreset(mins) {
    const inp = document.getElementById("qbst-minutes-input");
    if (inp) inp.value = String(mins);
}

function setSavedExamScheduleInfinite() {
    const s = document.getElementById("qbst-start-input");
    const e = document.getElementById("qbst-end-input");
    if (s) s.value = "";
    if (e) e.value = "";
}

function setSavedExamScheduleNowPlus(durationMins) {
    const pad = n => String(n).padStart(2, "0");
    const toLocalStr = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
    const now = new Date();
    const end = new Date(now.getTime() + (Number(durationMins) || 90) * 60000);
    const s = document.getElementById("qbst-start-input");
    const e = document.getElementById("qbst-end-input");
    if (s) s.value = toLocalStr(now);
    if (e) e.value = toLocalStr(end);
}

async function saveSavedExamTimeConfig() {
    if (!requireQbankAdminOrPrompt()) return;
    if (!_currentEditingSavedExamTimeId) return;
    const exam = (qbankState.savedExams || []).find(e => String(e.id) === String(_currentEditingSavedExamTimeId));
    if (!exam) return closeSavedExamTimeConfigModal();

    const minsInp = document.getElementById("qbst-minutes-input");
    const startInp = document.getElementById("qbst-start-input");
    const endInp = document.getElementById("qbst-end-input");
    const liveChk = document.getElementById("qbst-sync-live-classes");
    const btn = document.getElementById("btn-qbst-save");

    const mins = parseInt(minsInp ? minsInp.value : "", 10);
    if (isNaN(mins) || mins <= 0) {
        alert("⚠️ Vui lòng nhập số phút làm bài hợp lệ (> 0)!");
        if (minsInp) minsInp.focus();
        return;
    }

    const startStr = (startInp && startInp.value && startInp.value.trim()) ? startInp.value.trim() : null;
    const endStr = (endInp && endInp.value && endInp.value.trim()) ? endInp.value.trim() : null;
    if (startStr && endStr && new Date(endStr).getTime() <= new Date(startStr).getTime()) {
        alert("⚠️ Thời gian đóng đề (Hết hạn) phải sau thời gian mở đề (Bắt đầu)!");
        if (endInp) endInp.focus();
        return;
    }

    if (btn) { btn.disabled = true; btn.innerText = "⏳ Đang lưu..."; }

    try {
        _savedExamsLoadEpoch++;
        exam.timeLimitMinutes = mins;
        exam.examStartTimeStr = startStr;
        exam.examEndTimeStr = endStr;
        exam.updatedAt = new Date().toISOString();

        const saveRes = await saveSavedExamsToCloud(qbankState.savedExams);
        if (!saveRes.ok) {
            throw saveRes.error || new Error("Không thể lưu cấu hình lên Supabase!");
        }

        let liveUpdatedCount = 0;
        const shouldSyncLive = Boolean(liveChk && liveChk.checked);
        if (shouldSyncLive) {
            const targets = resolveTransferredTargetsForSavedExam(exam);
            const uniqueQuizIds = Array.from(new Set(targets.map(t => t.quizId).filter(Boolean)));
            const client = getQbankSupabaseClient();
            if (client && uniqueQuizIds.length > 0) {
                const { error: qUpErr } = await client
                    .from("quizzes")
                    .update({
                        time_limit_minutes: mins,
                        exam_start_time: startStr,
                        exam_end_time: endStr
                    })
                    .in("id", uniqueQuizIds);
                if (qUpErr) throw qUpErr;

                const { error: lUpErr } = await client
                    .from("custom_links")
                    .update({
                        time_limit_minutes: mins,
                        exam_start_time_str: startStr,
                        exam_end_time_str: endStr
                    })
                    .in("id", uniqueQuizIds);
                if (lUpErr) throw lUpErr;

                uniqueQuizIds.forEach(qid => {
                    try { localStorage.removeItem(`exam_quiz_cache_${qid}`); } catch (e) {}
                    const timeBox = document.getElementById(`time-box-${qid}`);
                    if (timeBox && typeof buildTimeBoxHtml === "function") {
                        timeBox.innerHTML = buildTimeBoxHtml(mins, startStr, endStr, "");
                    }
                });
                liveUpdatedCount = uniqueQuizIds.length;
                if (typeof loadDataFromSupabase === "function") {
                    try { loadDataFromSupabase(); } catch (e) {}
                }
            }
        }

        filterSavedExamsList(qbankState.savedExamFilter);

        const transferModal = document.getElementById("modal-transfer-exam");
        if (transferModal && transferModal.style.display === "flex" && qbankState.currentExamToTransfer && String(qbankState.currentExamToTransfer.id) === String(exam.id)) {
            updateTransferExamTimeSummaryUI(exam);
        }

        closeSavedExamTimeConfigModal();
        const schedText = formatSavedExamScheduleShort(startStr, endStr);
        if (liveUpdatedCount > 0) {
            alert(`✅ Đã lưu thời gian thi: ${mins} phút • Khung giờ: ${schedText}\n⚡ Đã cập nhật trực tiếp sang ${liveUpdatedCount} lớp đang thi (máy học sinh tự nhận giờ mới qua Realtime)!`);
        } else if (typeof showQbankToast === "function") {
            showQbankToast(`✅ Đã lưu thời gian thi: ${mins} phút • Ngày giờ thi: ${schedText}`, "success");
        }
    } catch (err) {
        alert("❌ Lỗi lưu cấu hình thời gian: " + (err.message || err));
    } finally {
        if (btn && btn.isConnected) {
            btn.disabled = false;
            btn.innerText = "💾 Lưu cấu hình thời gian";
        }
    }
}

function previewSavedExam(examId) {
    if (!requireQbankAdminOrPrompt()) return;
    const exam = qbankState.savedExams.find(e => String(e.id) === String(examId));
    if (!exam) return;
    let modal = document.getElementById("modal-qbank-preview");
    if (!modal) {
        modal = document.createElement("div");
        modal.id = "modal-qbank-preview";
        modal.className = "qbank-modal-overlay";
        modal.innerHTML = `<div class="qbank-modal-container" style="width:820px; height:85vh; max-width:95vw;"><div class="qbank-header"><div style="font-size:14.5px; font-weight:900; display:flex; align-items:center; gap:8px;"><span>👁️</span> <span id="qbank-preview-title">Xem trước đề</span></div><button onclick="document.getElementById('modal-qbank-preview').style.display='none'" style="background:none; border:none; color:#fff; font-size:20px; font-weight:900; cursor:pointer;">✕</button></div><div id="qbank-preview-body" style="flex:1; overflow-y:auto; padding:14px; background:#ffffff;"></div></div>`;
        document.body.appendChild(modal);
    }
    document.getElementById("qbank-preview-title").innerText = `📑 ${exam.title} (${exam.questionCount} câu)`;
    const body = document.getElementById("qbank-preview-body");
    const letters = ["A", "B", "C", "D"];
    const examImages = exam.images || {};
    let html = "";
    (exam.questions || []).forEach((q, idx) => {
        const imgUrl = window.QImgHelper
            ? window.QImgHelper.resolveDisplayPlan(q, examImages).primaryUrl
            : resolveQbankImageUrl(q, examImages);
        const zoomPct = (q && q.imageZoom) ? Math.max(30, Math.min(200, parseInt(q.imageZoom, 10) || 100)) : 100;
        const imgStyle = (zoomPct !== 100)
            ? `width:${Math.round(360 * zoomPct / 100)}px; max-width:100%; height:auto; border-radius:8px; border:1px solid #cbd5e1;`
            : `max-height:180px; max-width:100%; border-radius:8px; border:1px solid #cbd5e1;`;
        const imgHtml = imgUrl ? `<div style="text-align:center; margin:6px 0;"><img src="${escapeQbankAttr(imgUrl)}" onerror="handleQbankImgError(this)" style="${imgStyle}" alt="Hình câu ${idx + 1}"></div>` : "";
        let optionsHtml = "";
        const p = getQbankQuestionPart(q);
        if (p === 1 && Array.isArray(q.options)) {
            let cIdx = typeof q.correct === "number" ? q.correct : letters.indexOf(String(q.correct).toUpperCase());
            optionsHtml = `<div style="display:grid; grid-template-columns:1fr 1fr; gap:5px; margin-top:5px;">${q.options.map((opt, oIdx) => `<div style="padding:5px 8px; border-radius:5px; border:1px solid #cbd5e1; background:${oIdx === cIdx ? "#dcfce7" : "#f8fafc"}; font-size:12px; font-weight:${oIdx === cIdx ? "800" : "600"}; color:${oIdx === cIdx ? "#15803d" : "#1e293b"};"><b>${letters[oIdx]}.</b> ${opt} ${oIdx === cIdx ? "✓" : ""}</div>`).join("")}</div>`;
        } else if (p === 2 && Array.isArray(q.statements)) {
            optionsHtml = `<div style="margin-top:5px; border:1px solid #e2e8f0; border-radius:5px; padding:5px; background:#f8fafc;">${q.statements.map(st => { const isT = (st.correct === true || String(st.correct).toLowerCase() === "đúng" || String(st.correct).toLowerCase() === "true"); return `<div style="font-size:11.5px; margin-bottom:3px; display:flex; justify-content:space-between;"><span><b>${st.id})</b> ${st.statement}</span><b style="color:${isT ? "#16a34a" : "#dc2626"};">${isT ? "🟢 Đúng" : "🔴 Sai"}</b></div>`; }).join("")}</div>`;
        } else {
            optionsHtml = `<div style="margin-top:5px; font-size:12px; font-weight:800; color:#0d9488;">🎯 Đáp số: <span style="color:#0f172a;">${q.correctAnswer || q.correct || "---"}</span></div>`;
        }
        const expHtml = q.explanation ? `<div style="font-size:11px; color:#78350f; background:#fffbeb; padding:5px; border-radius:5px; margin-top:5px; border-left:3px solid #f59e0b;">💡 <b>Lời giải:</b> ${q.explanation}</div>` : "";
        const redIdBadge = q.matrixId ? `<span class="qbank-q-id-badge" style="margin-left:6px; font-size:10.5px;">${escapeQbankHtml(q.matrixId)}</span>` : "";
        const isAi = Boolean(q && q.isAiGenerated);
        const aiBadge = isAi
            ? `<span style="display:inline-flex; align-items:center; gap:3px; background:linear-gradient(135deg,#f97316,#ea580c); color:#fff; font-size:10px; font-weight:900; padding:1px 7px; border-radius:999px; margin-left:6px;">🟠 (${escapeQbankHtml(q.aiModeLabel || "AI Sáng tác tương tự")})</span>`
            : "";
        const cardStyle = isAi
            ? "margin-bottom:12px; padding:10px 12px; border:1.5px solid #fb923c; border-left:5px solid #ea580c; border-radius:9px; background:linear-gradient(135deg,#fffbeb 0%,#fff7ed 100%);"
            : "margin-bottom:12px; padding-bottom:10px; border-bottom:1px dashed #cbd5e1;";
        html += `<div style="${cardStyle}"><div style="font-size:13px; font-weight:700; color:#0f172a;"><b style="color:${isAi ? "#ea580c" : "#0284c7"};">Câu ${idx + 1}:</b> ${qbFormatQuestionText(q.question || "")} ${aiBadge}${redIdBadge}</div>${imgHtml}${optionsHtml}${expHtml}</div>`;
    });
    body.innerHTML = html;
    modal.style.display = "flex";
    if (window.MathJax && MathJax.typesetPromise) { try { MathJax.typesetPromise([body]).catch(() => {}); } catch (e) {} }
}

function openInSoiDeFromBank(examId) {
    if (!requireQbankAdminOrPrompt()) return;
    const exam = qbankState.savedExams.find(e => String(e.id) === String(examId));
    if (!exam) return;
    if (typeof ensureSoiDeModalInDOM === "function") ensureSoiDeModalInDOM();
    if (typeof soiDeState !== "undefined") {
        soiDeState.examData = {
            id: exam.id,
            title: exam.title,
            maDe: "101",
            timeLimitMinutes: getSavedExamTimeLimit(exam),
            images: { ...(exam.images || {}) },
            questions: JSON.parse(JSON.stringify(exam.questions || [])),
            scoringConfig: exam.scoringConfig || { mode: "option1" }
        };
        soiDeState.isFromQBank = false;
        if (typeof openSoiDeModal === "function") { closeSavedExamsModal(); openSoiDeModal(); }
    } else {
        alert("⚠️ Không tìm thấy công cụ Soi đề trên trang này!");
    }
}

function updateTransferExamTimeSummaryUI(exam) {
    const box = document.getElementById("transfer-exam-time-summary");
    if (!box || !exam) return;
    const mins = getSavedExamTimeLimit(exam);
    const sched = getSavedExamSchedule(exam);
    const schedText = formatSavedExamScheduleShort(sched.startStr, sched.endStr);
    box.innerHTML = `
        <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap;">
            <span>⏱️ <b>${mins} phút</b> &nbsp;•&nbsp; 📅 Ngày giờ thi: <b>${escapeQbankHtml(schedText)}</b></span>
            <button type="button" class="btn-qbank" style="background:#fff; color:#0284c7; border:1px solid #7dd3fc; padding:2px 7px; font-size:10.5px;" onclick="editCurrentTransferExamTime(event)">✏️ Chỉnh giờ</button>
        </div>
    `;
}

function editCurrentTransferExamTime(event) {
    if (event) { event.preventDefault(); event.stopPropagation(); }
    const exam = qbankState.currentExamToTransfer;
    if (exam) openSavedExamTimeConfigModal(exam.id, "minutes", event);
}

function openTransferExamModal(examId) {
    if (!requireQbankAdminOrPrompt()) return;
    const exam = qbankState.savedExams.find(e => String(e.id) === String(examId));
    if (!exam) return;
    qbankState.currentExamToTransfer = exam;
    createTransferModalInDOM();
    const titleEl = document.getElementById("transfer-exam-title");
    if (titleEl) titleEl.innerText = exam.title;
    updateTransferExamTimeSummaryUI(exam);
    const modal = document.getElementById("modal-transfer-exam");
    if (modal) modal.style.display = "flex";
}

function createTransferModalInDOM() {
    if (document.getElementById("modal-transfer-exam")) return;
    const div = document.createElement("div");
    div.id = "modal-transfer-exam";
    div.className = "qbank-modal-overlay";
    div.innerHTML = `
        <div class="qbank-modal-container" style="width:490px; max-width:95vw; height:auto; padding:18px;">
            <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:1.5px solid #e2e8f0; padding-bottom:6px; margin-bottom:10px;">
                <h3 style="font-size:14.5px; font-weight:900; color:#0284c7;">🚀 CHUYỂN VÀO LỚP THI</h3>
                <button onclick="document.getElementById('modal-transfer-exam').style.display='none'" style="background:none; border:none; font-size:18px; font-weight:900; cursor:pointer;">✕</button>
            </div>
            <div style="font-size:12px; font-weight:700; color:#1e293b; margin-bottom:8px;" id="transfer-exam-title">...</div>
            <div id="transfer-exam-time-summary" style="font-size:11.5px; color:#0369a1; background:#f0f9ff; border:1px solid #bae6fd; border-radius:8px; padding:6px 10px; margin-bottom:10px;"></div>
            <div style="display:grid; grid-template-columns:1fr 1fr; gap:6px; margin-bottom:14px;" id="transfer-class-list">
                <label class="cat-checkbox-item"><input type="checkbox" value="lop-11a"> <span>🏫 Lớp 11A</span></label>
                <label class="cat-checkbox-item"><input type="checkbox" value="lop-11c"> <span>🏫 Lớp 11C</span></label>
                <label class="cat-checkbox-item"><input type="checkbox" value="lop-10p"> <span>🏫 Lớp 10P</span></label>
                <label class="cat-checkbox-item"><input type="checkbox" value="lop-11e"> <span>🏫 Lớp 11E</span></label>
                <label class="cat-checkbox-item"><input type="checkbox" value="them-10"> <span>📐 Thêm 10</span></label>
                <label class="cat-checkbox-item"><input type="checkbox" value="them-11" checked> <span>✍️ Thêm 11</span></label>
                <label class="cat-checkbox-item"><input type="checkbox" value="them-12"> <span>🎓 Thêm 12</span></label>
                <label class="cat-checkbox-item"><input type="checkbox" value="hsg-toan-11"> <span>🏆 HSG Toán 11</span></label>
            </div>
            <div style="display:flex; gap:6px;">
                <button class="btn-qbank" style="flex:1; background:#f1f5f9; color:#475569;" onclick="document.getElementById('modal-transfer-exam').style.display='none'">Hủy</button>
                <button class="btn-qbank btn-qbank-success" style="flex:1.5;" onclick="confirmTransferExamToClasses()">🚀 Xác nhận chuyển</button>
            </div>
        </div>`;
    document.body.appendChild(div);
}

async function confirmTransferExamToClasses() {
    if (!requireQbankAdminOrPrompt()) return;
    const exam = qbankState.currentExamToTransfer;
    if (!exam) return;
    const checked = Array.from(document.querySelectorAll("#transfer-class-list input:checked")).map(c => c.value);
    if (checked.length === 0) return alert("⚠️ Vui lòng chọn ít nhất 1 lớp!");
    const client = getQbankSupabaseClient();
    if (!client) return alert("❌ Chưa kết nối Supabase!");

    try {
        const baseTs = Date.now();
        const nowObj = new Date(baseTs);
        const pad = n => String(n).padStart(2, "0");
        const dateStr = `${pad(nowObj.getDate())}/${pad(nowObj.getMonth() + 1)}/${nowObj.getFullYear()} - ${pad(nowObj.getHours())}:${pad(nowObj.getMinutes())}`;
        const defaultAvatar = (typeof PRESET_AVATARS !== "undefined" && PRESET_AVATARS[0]) ? PRESET_AVATARS[0] : "";
        const resolvedScoring = (exam.scoringConfig && typeof exam.scoringConfig === "object") ? exam.scoringConfig : { mode: "option1" };
        const sourceImages = (exam.images && typeof exam.images === "object") ? exam.images : {};

        const finalTimeLimitMinutes = getSavedExamTimeLimit(exam);
        const sched = getSavedExamSchedule(exam);
        const finalStartTimeStr = sched.startStr;
        const finalEndTimeStr = sched.endStr;

        const rebuiltImagesMap = {};
        const cleanQuestions = Array.isArray(exam.questions)
            ? exam.questions.map((q, qIdx) => stripAiInternalFieldsFromQuestion(normalizeQuestionForExamOutput(q, qIdx, rebuiltImagesMap, sourceImages)))
            : [];

        const quizRows = [];
        const linkRows = [];
        checked.forEach((cat, idx) => {
            const classQuizId = (checked.length === 1)
                ? `quiz_${baseTs}`
                : `quiz_${baseTs}_${idx}_${Math.random().toString(36).slice(2, 5)}`;

            quizRows.push({
                id: classQuizId,
                title: exam.title,
                made: "101",
                time_limit_minutes: finalTimeLimitMinutes,
                exam_start_time: finalStartTimeStr,
                exam_end_time: finalEndTimeStr,
                allow_free: true,
                result_mode: "show_all",
                allow_review_original: false,
                show_online_count: true,
                allow_export_exam: false,
                is_shuffled: true,
                scoring_config: resolvedScoring,
                questions: JSON.parse(JSON.stringify(cleanQuestions)),
                images: { ...rebuiltImagesMap }
            });

            linkRows.push({
                id: classQuizId,
                category_id: cat,
                title: exam.title,
                date: dateStr,
                url: `./thi.html?id=${classQuizId}&cat=${encodeURIComponent(cat)}`,
                badge_text: "HOT",
                is_hot: true,
                is_doc: false,
                avatar: defaultAvatar,
                is_shuffled: true,
                allow_free: true,
                result_mode: "show_all",
                allow_review_original: false,
                show_online_count: true,
                allow_export_exam: false,
                scoring_config: resolvedScoring,
                time_limit_minutes: finalTimeLimitMinutes,
                exam_start_time_str: finalStartTimeStr,
                exam_end_time_str: finalEndTimeStr,
                timestamp: baseTs + idx
            });
        });

        const { error: qErr } = await client.from("quizzes").upsert(quizRows);
        if (qErr) throw qErr;

        const { error: lErr } = await client.from("custom_links").insert(linkRows);
        if (lErr) throw lErr;

        const classNamesMap = { "lop-11a": "Lớp 11A", "lop-11c": "Lớp 11C", "lop-10p": "Lớp 10P", "lop-11e": "Lớp 11E", "them-10": "Thêm 10", "them-11": "Thêm 11", "them-12": "Thêm 12", "hsg-toan-11": "HSG Toán 11" };
        if (!exam.assignedClasses) exam.assignedClasses = [];
        checked.map(c => classNamesMap[c] || c).forEach(c => { if (!exam.assignedClasses.includes(c)) exam.assignedClasses.push(c); });

        if (!Array.isArray(exam.assignedQuizLinks)) exam.assignedQuizLinks = [];
        checked.forEach((cat, idx) => {
            const qid = quizRows[idx].id;
            exam.assignedQuizLinks.push({
                quizId: qid,
                categoryId: cat,
                className: classNamesMap[cat] || cat,
                transferredAt: baseTs
            });
        });

        _savedExamsLoadEpoch++;
        await saveSavedExamsToCloud(qbankState.savedExams);

        const schedLabel = formatSavedExamScheduleShort(finalStartTimeStr, finalEndTimeStr);
        alert(`🎉 ĐÃ CHUYỂN ĐỀ "${exam.title}" THÀNH CÔNG VÀO ${checked.length} LỚP!\n⏱️ Thời gian thi: ${finalTimeLimitMinutes} phút • 📅 Ngày giờ thi: ${schedLabel}\n(Mỗi lớp đều có mã đề độc lập 100%, hỗ trợ đổi giờ trực tiếp khi đang thi, khóa cứng hình ảnh & bảo lưu toàn bộ đáp án)`);
        document.getElementById("modal-transfer-exam").style.display = "none";
        filterSavedExamsList(qbankState.savedExamFilter);
        if (typeof loadDataFromSupabase === "function") loadDataFromSupabase();
    } catch (err) {
        alert("❌ Lỗi chuyển đề: " + err.message);
    }
}

async function renameSavedExam(examId) {
    if (!requireQbankAdminOrPrompt()) return;
    const exam = (qbankState.savedExams || []).find(e => String(e.id) === String(examId));
    if (!exam) return;

    const newTitle = prompt("✏️ Nhập tên mới cho đề thi trong Ngân hàng:", exam.title || "");
    if (!newTitle || !newTitle.trim() || newTitle.trim() === exam.title) return;

    _savedExamsLoadEpoch++;
    exam.title = newTitle.trim();
    filterSavedExamsList(qbankState.savedExamFilter);

    const res = await saveSavedExamsToCloud(qbankState.savedExams);
    if (!res.ok) {
        alert("⚠️ Đã đổi tên trên máy, nhưng lỗi đồng bộ Supabase: " + (res.error?.message || "Mất kết nối"));
    }
}

async function copySavedExam(examId, event) {
    if (event) { event.preventDefault(); event.stopPropagation(); }
    if (!requireQbankAdminOrPrompt()) return;

    const list = Array.isArray(qbankState.savedExams) ? qbankState.savedExams : [];
    const sourceIdx = list.findIndex(e => e && String(e.id) === String(examId));
    if (sourceIdx === -1) {
        return alert("⚠️ Không tìm thấy đề thi gốc để sao chép!");
    }

    const sourceExam = list[sourceIdx];
    const triggerBtn = event && event.currentTarget ? event.currentTarget : null;
    const oldBtnHtml = triggerBtn ? triggerBtn.innerHTML : "";
    if (triggerBtn) {
        triggerBtn.disabled = true;
        triggerBtn.innerHTML = "⏳...";
    }

    try {
        _savedExamsLoadEpoch++;

        const clonedSource = JSON.parse(JSON.stringify(sourceExam));
        const clonedQuestions = Array.isArray(clonedSource.questions) ? clonedSource.questions : [];
        const clonedImages = (clonedSource.images && typeof clonedSource.images === "object") ? clonedSource.images : {};
        const clonedScoring = (clonedSource.scoringConfig && typeof clonedSource.scoringConfig === "object")
            ? clonedSource.scoringConfig
            : { mode: "option1" };
        const sourceSched = getSavedExamSchedule(sourceExam);

        const baseTitle = String(sourceExam.title || "Đề thi").trim();
        const newTitle = `${baseTitle} - copy`;
        const newId = "exam_bank_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6);

        const copiedExam = {
            ...clonedSource,
            id: newId,
            title: newTitle,
            grade: sourceExam.grade || "Lop_11",
            questionCount: clonedQuestions.length,
            createdAt: new Date().toISOString(),
            timeLimitMinutes: getSavedExamTimeLimit(sourceExam),
            examStartTimeStr: sourceSched.startStr,
            examEndTimeStr: sourceSched.endStr,
            assignedClasses: [],
            assignedQuizLinks: [],
            questions: clonedQuestions,
            images: clonedImages,
            scoringConfig: clonedScoring
        };
        delete copiedExam.updatedAt;

        list.splice(sourceIdx + 1, 0, copiedExam);
        qbankState.savedExams = list;
        _lastCopiedSavedExamId = newId;

        try {
            localStorage.setItem(QBANK_SAVED_EXAMS_LS_KEY, JSON.stringify(qbankState.savedExams));
        } catch (e) {}

        filterSavedExamsList(qbankState.savedExamFilter);

        const res = await saveSavedExamsToCloud(qbankState.savedExams);
        if (!res.ok) {
            alert(`⚠️ Đã tạo bản sao "${newTitle}" trên máy, nhưng chưa đồng bộ được lên Supabase (${res.error?.message || "Lỗi mạng"}).`);
        } else if (typeof showQbankToast === "function") {
            showQbankToast(`📋 Đã tạo bản sao: "${newTitle}"`, "success");
        }
    } catch (err) {
        alert("❌ Lỗi khi copy đề: " + (err.message || err));
    } finally {
        if (triggerBtn && triggerBtn.isConnected) {
            triggerBtn.disabled = false;
            triggerBtn.innerHTML = oldBtnHtml;
        }
    }
}

function exportSavedExamFromBank(examId, format) {
    if (!requireQbankAdminOrPrompt()) return;
    const exam = (qbankState.savedExams || []).find(e => String(e.id) === String(examId));
    if (!exam) return;
    const includeKey = confirm(`Xuất "${exam.title}" ra ${format === "pdf" ? "PDF" : "Word"}:\n\n• Bấm [OK] để xuất KÈM ĐÁP ÁN & LỜI GIẢI\n• Bấm [Cancel] để xuất CHỈ ĐỀ THI (không đáp án)`);
    const mins = getSavedExamTimeLimit(exam);
    const cleanQuestions = Array.isArray(exam.questions)
        ? exam.questions.map(q => stripAiInternalFieldsFromQuestion(JSON.parse(JSON.stringify(q))))
        : [];
    const exportData = {
        title: exam.title,
        maDe: "101",
        timeLimitMinutes: mins,
        questions: cleanQuestions,
        images: exam.images || {}
    };
    if (format === "pdf") {
        if (typeof exportExamToPDF !== "function") return alert("❌ Không tìm thấy bộ xuất PDF!");
        exportExamToPDF(exportData, exam.title, "101", mins, includeKey);
    } else {
        if (typeof exportExamToWord !== "function") return alert("❌ Không tìm thấy bộ xuất Word!");
        exportExamToWord(exportData, exam.title, "101", mins, includeKey);
    }
}

function downloadSavedExamJson(examId) {
    if (!requireQbankAdminOrPrompt()) return;
    const exam = qbankState.savedExams.find(e => String(e.id) === String(examId));
    if (!exam) return;
    const a = document.createElement("a");
    const blob = new Blob([JSON.stringify(exam, null, 2)], { type: "application/json" });
    a.href = URL.createObjectURL(blob);
    a.download = `${exam.title.replace(/\s+/g, "_")}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(a.href), 1500);
}

async function deleteSavedExam(examId, event) {
    if (event) { event.preventDefault(); event.stopPropagation(); }
    if (!requireQbankAdminOrPrompt()) return;

    const target = (qbankState.savedExams || []).find(e => String(e.id) === String(examId));
    const examName = target ? target.title : examId;
    if (!confirm(`⚠️ Bạn có chắc chắn muốn XÓA VĨNH VIỄN đề thi:\n"${examName}"\nkhỏi Ngân hàng đề đã lưu không?`)) return;

    const triggerBtn = event && event.currentTarget ? event.currentTarget : null;
    if (triggerBtn) {
        triggerBtn.disabled = true;
        triggerBtn.innerText = "⏳";
    }

    _savedExamsLoadEpoch++;
    addSavedExamTombstoneId(examId);

    qbankState.savedExams = (qbankState.savedExams || []).filter(e => String(e.id) !== String(examId));
    try {
        localStorage.setItem(QBANK_SAVED_EXAMS_LS_KEY, JSON.stringify(qbankState.savedExams));
    } catch (e) {}

    filterSavedExamsList(qbankState.savedExamFilter);

    const res = await saveSavedExamsToCloud(qbankState.savedExams);
    if (!res.ok) {
        alert(`⚠️ Đã xóa trên máy nhưng chưa đồng bộ được lên Supabase (${res.error?.message || "Lỗi mạng"}).\nHệ thống đã đánh dấu chờ và sẽ tự động xóa trên máy chủ khi có mạng trở lại.`);
    }
}

// Xuất ra window scope
window.stripAiInternalFieldsFromQuestion = stripAiInternalFieldsFromQuestion;
window.getSavedExamTimeLimit = getSavedExamTimeLimit;
window.getSavedExamSchedule = getSavedExamSchedule;
window.openSavedExamTimeConfigModal = openSavedExamTimeConfigModal;
window.closeSavedExamTimeConfigModal = closeSavedExamTimeConfigModal;
window.setSavedExamTimePreset = setSavedExamTimePreset;
window.setSavedExamScheduleInfinite = setSavedExamScheduleInfinite;
window.setSavedExamScheduleNowPlus = setSavedExamScheduleNowPlus;
window.saveSavedExamTimeConfig = saveSavedExamTimeConfig;
window.editCurrentTransferExamTime = editCurrentTransferExamTime;
window.getEditingSavedExamState = getEditingSavedExamState;
window.getEditingSavedExamOrphanQuestions = getEditingSavedExamOrphanQuestions;
window.getTotalSelectedQuestionsCountForBuilder = getTotalSelectedQuestionsCountForBuilder;
window.exitEditingSavedExamMode = exitEditingSavedExamMode;
window.editSavedExamViaPreview = editSavedExamViaPreview;
window.openSavedExamsFromCreatorCol3 = openSavedExamsFromCreatorCol3;
window.toggleQbankExportPopover = toggleQbankExportPopover;
window.closeQbankExportPopover = closeQbankExportPopover;
window.handleQbankExportPopoverInnerClick = handleQbankExportPopoverInnerClick;
window.refreshQbankExportPopoverIfOpen = refreshQbankExportPopoverIfOpen;
window.toggleQbankExportNodeExpand = toggleQbankExportNodeExpand;
window.toggleQbankExportFolderCheck = toggleQbankExportFolderCheck;
window.toggleQbankExportUnassignedCheck = toggleQbankExportUnassignedCheck;
window.selectAllQbankExportFolders = selectAllQbankExportFolders;
window.onQbankExportTitleManualInput = onQbankExportTitleManualInput;
window.toggleQbankExportFormatMenu = toggleQbankExportFormatMenu;
window.executeQbankExport = executeQbankExport;
window.normalizeQuestionForExamOutput = normalizeQuestionForExamOutput;
window.updateQbankBuilderStats = updateQbankBuilderStats;
window.saveExtractedExamToBank = saveExtractedExamToBank;
window.loadSavedExamsList = loadSavedExamsList;
window.filterSavedExamsList = filterSavedExamsList;
window.previewSavedExam = previewSavedExam;
window.openInSoiDeFromBank = openInSoiDeFromBank;
window.openTransferExamModal = openTransferExamModal;
window.confirmTransferExamToClasses = confirmTransferExamToClasses;
window.renameSavedExam = renameSavedExam;
window.copySavedExam = copySavedExam;
window.exportSavedExamFromBank = exportSavedExamFromBank;
window.downloadSavedExamJson = downloadSavedExamJson;
window.deleteSavedExam = deleteSavedExam;
