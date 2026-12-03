// =========================================================
// FILE: qbank-page-edit-tools.js
// MODULE BỔ SUNG CHO CHẾ ĐỘ SỬA CÂU / TRANG Ở CỘT GIỮA:
// - NÚT "✏️ Sửa trang (N câu)" TRÊN THANH CÔNG CỤ CỘT GIỮA
// - TỰ ĐỘNG CẬP NHẬT SỐ CÂU ĐÚNG THEO TRANG HIỆN TẠI (50, 35...)
// - CHUYỂN TRANG NGAY TRONG MÀN HÌNH SỬA CHIA ĐÔI (◀ Trang X/Y ▶)
// - TÌM / NHẢY NHANH ĐẾN CÂU TRONG 35-50 CÂU ĐANG SỬA
// - ĐÁNH DẤU CÂU ĐÃ CHỈNH SỬA & ĐẾM SỐ CÂU THAY ĐỔI TRÊN NÚT UPDATE
// =========================================================

(function initQbankPageEditToolsModule() {
    if (typeof window === "undefined") return;

    let _renderHookInstalled = false;
    let _qbEditSearchCursor = -1;

    function getCurrentPageSliceInfo() {
        if (typeof qbankState === "undefined" || typeof getFilteredAndSortedQuestions !== "function") {
            return { isFolderCardLevel: true, items: [], page: 1, totalPages: 1, total: 0 };
        }
        const nav = qbankState.pendingNav || { mode: "none", khoId: null, examId: null };
        const hasPartOrLevelFilter = Boolean(
            (qbankState.activeFilter && (qbankState.activeFilter.part || qbankState.activeFilter.level)) ||
            (qbankState.searchQuery || "").trim()
        );
        const isFolderCardLevel = (nav.mode === "root" || nav.mode === "kho") &&
            !(qbankState.activeFilter && qbankState.activeFilter.folderId) &&
            !hasPartOrLevelFilter;

        if (isFolderCardLevel) {
            return { isFolderCardLevel: true, items: [], page: 1, totalPages: 1, total: 0 };
        }

        const allFiltered = getFilteredAndSortedQuestions();
        const paged = (typeof paginateQbankQuestionsList === "function")
            ? paginateQbankQuestionsList(allFiltered)
            : {
                items: allFiltered.slice(0, qbankState.pageSize || 50),
                page: 1,
                pageSize: qbankState.pageSize || 50,
                total: allFiltered.length,
                totalPages: Math.max(1, Math.ceil(allFiltered.length / (qbankState.pageSize || 50)))
            };

        return {
            isFolderCardLevel: false,
            items: paged.items || [],
            page: paged.page || 1,
            totalPages: paged.totalPages || 1,
            total: paged.total || 0
        };
    }

    function updateQbankPageEditButtonUI() {
        const btn = document.getElementById("btn-qbank-edit-page");
        const txt = document.getElementById("btn-qbank-edit-page-text");
        if (!btn || !txt) return;

        const isEditing = (typeof qbankMidEditState !== "undefined" && qbankMidEditState.isActive);
        const editScope = isEditing ? (qbankMidEditState.editScope || "page") : null;

        if (isEditing && editScope === "page") {
            btn.classList.add("is-active");
            const cnt = (qbankMidEditState.questions || []).length;
            txt.textContent = `Đóng sửa trang (${cnt} câu)`;
            btn.title = "Đóng chế độ sửa trang chia đôi hiện tại";
            return;
        }

        btn.classList.remove("is-active");
        const info = getCurrentPageSliceInfo();
        if (info.isFolderCardLevel) {
            txt.textContent = "Sửa trang";
            btn.title = "Mở 1 Đề hoặc chọn 1 thư mục bên trái để sửa trang hiện tại";
        } else if (info.items.length > 0) {
            txt.textContent = `Sửa trang (${info.items.length} câu)`;
            btn.title = `Mở sửa chia đôi đúng Trang ${info.page}/${info.totalPages} (${info.items.length} câu), không nạp các trang khác`;
        } else {
            txt.textContent = "Sửa trang (0)";
            btn.title = "Trang hiện tại không có câu hỏi nào để sửa";
        }
    }

    async function toggleQbankPageEditMode(event) {
        if (event) {
            event.preventDefault();
            event.stopPropagation();
        }
        if (typeof requireQbankAdminOrPrompt === "function" && !requireQbankAdminOrPrompt()) return;

        if (typeof qbankMidEditState !== "undefined" && qbankMidEditState.isActive) {
            if (qbankMidEditState.editScope === "page") {
                if (typeof closeQbankMidEditMode === "function") {
                    await closeQbankMidEditMode(false);
                }
                updateQbankPageEditButtonUI();
                return;
            }
            // Đang mở sửa 1 câu mà bấm sang Sửa cả trang
            if (qbankMidEditState.isDirty) {
                const ok = confirm("💾 Bạn đang có chỉnh sửa ở câu hiện tại chưa bấm Update.\n\n• Bấm [OK] để LƯU câu đang sửa rồi mở Sửa cả trang.\n• Bấm [Cancel] để bỏ qua chỉnh sửa câu đó và mở Sửa cả trang.");
                if (ok && typeof commitQbankMidEditChanges === "function") {
                    await commitQbankMidEditChanges(true);
                }
            }
            if (typeof closeQbankMidEditMode === "function") {
                await closeQbankMidEditMode(true);
            }
        }

        if (typeof openQbankMidEditMode === "function") {
            openQbankMidEditMode(null, { scope: "page" });
        }
        updateQbankPageEditButtonUI();
    }

    function ensureQbEditTopbarExtraTools() {
        const toolsBox = document.querySelector("#qbank-mid-edit-workspace .qb-edit-topbar-tools");
        if (!toolsBox) return;

        // 1. Bộ chuyển trang ngay trong chế độ Sửa trang
        let pageNav = document.getElementById("qb-edit-page-switcher");
        if (!pageNav) {
            pageNav = document.createElement("div");
            pageNav.id = "qb-edit-page-switcher";
            pageNav.className = "qb-edit-page-nav-pill";
            pageNav.innerHTML = `
                <button type="button" class="qb-edit-pg-btn" id="qb-edit-pg-prev" onclick="switchPageInsideMidEdit(-1)" title="Chuyển sang trang trước">◀</button>
                <span id="qb-edit-pg-label">Tr. 1/1</span>
                <button type="button" class="qb-edit-pg-btn" id="qb-edit-pg-next" onclick="switchPageInsideMidEdit(1)" title="Chuyển sang trang sau">▶</button>
            `;
            const closeBtn = toolsBox.querySelector(".btn-qb-edit-close");
            if (closeBtn) toolsBox.insertBefore(pageNav, closeBtn);
            else toolsBox.appendChild(pageNav);
        }

        // 2. Ô tìm / nhảy nhanh tới câu thứ N hoặc ID/từ khóa trong trang đang sửa
        let jumpWrap = document.getElementById("qb-edit-jump-wrap");
        if (!jumpWrap) {
            jumpWrap = document.createElement("div");
            jumpWrap.id = "qb-edit-jump-wrap";
            jumpWrap.className = "qb-edit-jump-wrap";
            jumpWrap.innerHTML = `
                <input type="text" id="qb-edit-jump-input" class="qb-edit-jump-input"
                       placeholder="🔎 Câu # / từ khóa..."
                       title="Gõ số thứ tự câu (VD: 15) hoặc từ khóa rồi nhấn Enter để nhảy nhanh"
                       onkeydown="if(event.key==='Enter'){ event.preventDefault(); jumpToQuestionInMidEdit(this.value); }">
            `;
            const closeBtn = toolsBox.querySelector(".btn-qb-edit-close");
            if (closeBtn) toolsBox.insertBefore(jumpWrap, closeBtn);
            else toolsBox.appendChild(jumpWrap);
        }

        syncQbEditTopbarExtraUI();
    }

    function syncQbEditTopbarExtraUI() {
        const isEditing = (typeof qbankMidEditState !== "undefined" && qbankMidEditState.isActive);
        if (!isEditing) return;

        // Cập nhật tiêu đề topbar phân biệt rõ Sửa 1 câu hay Sửa Trang X/Y
        const titleEl = document.querySelector("#qbank-mid-edit-workspace .qb-edit-topbar-title");
        const count = (qbankMidEditState.questions || []).length;
        if (titleEl) {
            if (qbankMidEditState.editScope === "single") {
                const q0 = (qbankMidEditState.questions || [])[0];
                const tag = q0 ? (q0.matrixId || `Câu ${q0.origIndex || 1}`) : "1 câu";
                titleEl.innerHTML = `<span>🔬</span><span>SỬA 1 CÂU: ${typeof escapeQbankHtml === "function" ? escapeQbankHtml(tag) : tag}</span>`;
            } else {
                const pInfo = qbankMidEditState.editingPageInfo || { page: 1, totalPages: 1 };
                titleEl.innerHTML = `<span>🔬</span><span>SỬA TRANG ${pInfo.page}/${pInfo.totalPages} (${count} câu)</span>`;
            }
        }

        // Cập nhật thanh chuyển trang trong chế độ sửa trang
        const pageNav = document.getElementById("qb-edit-page-switcher");
        if (pageNav) {
            const pInfo = qbankMidEditState.editingPageInfo || { page: 1, totalPages: 1 };
            if (qbankMidEditState.editScope === "page" && pInfo.totalPages > 1) {
                pageNav.style.display = "inline-flex";
                const lbl = document.getElementById("qb-edit-pg-label");
                const prevBtn = document.getElementById("qb-edit-pg-prev");
                const nextBtn = document.getElementById("qb-edit-pg-next");
                if (lbl) lbl.textContent = `Tr. ${pInfo.page}/${pInfo.totalPages}`;
                if (prevBtn) prevBtn.disabled = pInfo.page <= 1;
                if (nextBtn) nextBtn.disabled = pInfo.page >= pInfo.totalPages;
            } else {
                pageNav.style.display = "none";
            }
        }

        // Ẩn ô nhảy nhanh nếu chỉ đang sửa 1 câu
        const jumpWrap = document.getElementById("qb-edit-jump-wrap");
        if (jumpWrap) {
            jumpWrap.style.display = (qbankMidEditState.editScope === "single" && count <= 1) ? "none" : "inline-flex";
        }

        updateQbEditDirtyIndicatorUI();
    }

    async function switchPageInsideMidEdit(delta) {
        if (typeof qbankMidEditState === "undefined" || !qbankMidEditState.isActive) return;
        const pInfo = qbankMidEditState.editingPageInfo || { page: 1, totalPages: 1 };
        const targetPage = pInfo.page + delta;
        if (targetPage < 1 || targetPage > pInfo.totalPages) return;

        if (qbankMidEditState.isDirty) {
            const wantSave = confirm(
                `💾 Trang ${pInfo.page} hiện có ${getQbEditDirtyCount()} thay đổi chưa bấm ⚡ Update.\n\n` +
                `• Bấm [OK] để LƯU Trang ${pInfo.page} rồi chuyển sang Trang ${targetPage}.\n` +
                `• Bấm [Cancel] để ở lại Trang ${pInfo.page}.`
            );
            if (!wantSave) return;
            if (typeof commitQbankMidEditChanges === "function") {
                await commitQbankMidEditChanges(true);
                if (qbankMidEditState.isDirty) return; // Nếu lưu lỗi thì dừng lại
            }
        }

        qbankState.currentMidPage = targetPage;
        if (typeof openQbankMidEditMode === "function") {
            openQbankMidEditMode(null, { scope: "page", forceSwitch: true });
        }
        updateQbankPageEditButtonUI();
    }

    function jumpToQuestionInMidEdit(rawQuery) {
        if (typeof qbankMidEditState === "undefined" || !qbankMidEditState.isActive) return;
        const qList = qbankMidEditState.questions || [];
        if (qList.length === 0) return;

        const qStr = String(rawQuery || "").trim();
        if (!qStr) return;

        let targetQ = null;
        if (/^\d+$/.test(qStr)) {
            const idx = parseInt(qStr, 10) - 1;
            if (idx >= 0 && idx < qList.length) targetQ = qList[idx];
        }

        if (!targetQ) {
            const lower = qStr.toLowerCase();
            const matches = [];
            qList.forEach((q, i) => {
                const hay = [
                    q.matrixId, q.question, q.explanation, q.correctAnswer, q.id,
                    ...(Array.isArray(q.options) ? q.options : []),
                    ...(Array.isArray(q.statements) ? q.statements.map(s => s && s.statement) : [])
                ].filter(Boolean).join(" ").toLowerCase();
                if (hay.includes(lower)) matches.push({ q, i });
            });
            if (matches.length > 0) {
                _qbEditSearchCursor = (_qbEditSearchCursor + 1) % matches.length;
                targetQ = matches[_qbEditSearchCursor].q;
            }
        }

        if (!targetQ) {
            if (typeof showQbankToast === "function") {
                showQbankToast(`🔍 Không tìm thấy "${qStr}" trong ${qList.length} câu đang sửa.`, "warning");
            }
            return;
        }

        if (typeof qbEditScrollToLeftPreview === "function") qbEditScrollToLeftPreview(targetQ.id, true);
        if (typeof qbEditScrollToRightEditor === "function") qbEditScrollToRightEditor(targetQ.id, true);
    }

    function markQbEditCardDirty(qId) {
        if (typeof qbankMidEditState === "undefined") return;
        if (!(qbankMidEditState.dirtyCardIds instanceof Set)) {
            qbankMidEditState.dirtyCardIds = new Set();
        }
        qbankMidEditState.dirtyCardIds.add(String(qId));

        const rightCard = document.getElementById(`qb-edit-qcard-${qId}`);
        const leftCard = document.getElementById(`qb-edit-preview-card-${qId}`);
        if (rightCard) rightCard.classList.add("is-dirty-card");
        if (leftCard) leftCard.classList.add("is-dirty-card");

        updateQbEditDirtyIndicatorUI();
    }

    function getQbEditDirtyCount() {
        if (typeof qbankMidEditState === "undefined") return 0;
        if (qbankMidEditState.dirtyCardIds instanceof Set && qbankMidEditState.dirtyCardIds.size > 0) {
            return qbankMidEditState.dirtyCardIds.size;
        }
        return qbankMidEditState.isDirty ? 1 : 0;
    }

    function updateQbEditDirtyIndicatorUI() {
        const saveBtn = document.getElementById("btn-qb-edit-save");
        if (!saveBtn || typeof qbankMidEditState === "undefined") return;
        const dirtyCount = getQbEditDirtyCount();
        if (dirtyCount > 0 && qbankMidEditState.isDirty) {
            saveBtn.textContent = `⚡ Update (${dirtyCount})`;
            saveBtn.classList.add("has-pending-changes");
        } else {
            saveBtn.textContent = "⚡ Update";
            saveBtn.classList.remove("has-pending-changes");
        }
    }

    function installRenderQuestionsHook() {
        if (_renderHookInstalled || typeof window.renderQbankQuestions !== "function") return;
        _renderHookInstalled = true;
        const origRender = window.renderQbankQuestions;
        window.renderQbankQuestions = function(...args) {
            const res = origRender.apply(this, args);
            updateQbankPageEditButtonUI();
            return res;
        };
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", () => {
            installRenderQuestionsHook();
            updateQbankPageEditButtonUI();
        });
    } else {
        installRenderQuestionsHook();
        updateQbankPageEditButtonUI();
    }

    window.getCurrentPageSliceInfo = getCurrentPageSliceInfo;
    window.updateQbankPageEditButtonUI = updateQbankPageEditButtonUI;
    window.toggleQbankPageEditMode = toggleQbankPageEditMode;
    window.ensureQbEditTopbarExtraTools = ensureQbEditTopbarExtraTools;
    window.syncQbEditTopbarExtraUI = syncQbEditTopbarExtraUI;
    window.switchPageInsideMidEdit = switchPageInsideMidEdit;
    window.jumpToQuestionInMidEdit = jumpToQuestionInMidEdit;
    window.markQbEditCardDirty = markQbEditCardDirty;
    window.updateQbEditDirtyIndicatorUI = updateQbEditDirtyIndicatorUI;
})();