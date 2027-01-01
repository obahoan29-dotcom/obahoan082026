// =========================================================
// FILE: qbank-auto-generator.js
// MODAL SINH ĐỀ TỰ ĐỘNG NGẪU NHIÊN TỪ NGÂN HÀNG CÂU HỎI (GIAI ĐOẠN 1)
// - Tùy chọn 1: Chọn số câu theo cây thư mục cột trái (100% JS thuần O(1), 0đ AI)
// - Sắp xếp chuẩn 4 Phần (P1 -> P2 -> P3 -> P4), trong mỗi phần giữ đúng thứ tự cây thư mục
// - Hỗ trợ: Tránh trùng đề đã lưu, lọc ảnh, lưu/nạp mẫu ma trận, chọn chi tiết P1..P4 & NB/TH/VD/VDC
// - Khung Tab 2 (Ma trận Word AI) & Tab 3 (Đề mẫu tương tự AI) chuẩn bị sẵn cho Giai đoạn 2
// =========================================================

(function initQbankAutoGeneratorModule() {
    if (typeof window === "undefined") return;

    const PRESETS_STORAGE_KEY = "qbank_autogen_tree_presets_v1";
    const AFTER_ACTION_STORAGE_KEY = "qbank_autogen_after_action_v1";

    const autogenState = {
        activeTab: "tree",
        searchQuery: "",
        imageFilter: "all",       // all | no_image | has_image
        avoidSavedDup: true,
        keepTreeOrderInPart: true,
        afterAction: "both",      // both (lọc giữa + mở cột 3) | mid_only | modal_preview
        collapsedNodeIds: new Set(),
        expandedDetailIds: new Set(),
        // specs[nodeId] = { total: 0, mode: "simple" | "detail", parts: { 1:{total,nb,th,vdt,vdc}, ... } }
        specs: {},
        savedUsedQIdSet: new Set()
    };

    try {
        const savedAction = localStorage.getItem(AFTER_ACTION_STORAGE_KEY);
        if (savedAction && ["both", "mid_only", "modal_preview"].includes(savedAction)) {
            autogenState.afterAction = savedAction;
        }
    } catch (e) {}

    function ensureAutoGenCssLoaded() {
        if (document.getElementById("qbank-auto-generator-css-link")) return;
        const link = document.createElement("link");
        link.id = "qbank-auto-generator-css-link";
        link.rel = "stylesheet";
        link.href = "qbank-auto-generator.css";
        document.head.appendChild(link);
    }

    function escHtml(s) {
        return (typeof escapeQbankHtml === "function")
            ? escapeQbankHtml(s)
            : String(s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
    }

    function escAttr(s) {
        return (typeof escapeQbankAttr === "function")
            ? escapeQbankAttr(s)
            : String(s || "").replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/'/g, "&#39;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    }

    function safeArg(s) {
        return (typeof safeQbankJsArg === "function")
            ? safeQbankJsArg(s)
            : String(s ?? "").replace(/\\/g, "\\\\").replace(/'/g, "\\'");
    }

    function qHasImage(q) {
        if (!q) return false;
        if (q.needsImage === true && !q.needsImageDismissed) return true;
        const imgMap = (typeof qbankState !== "undefined" && qbankState.imagesMap) ? qbankState.imagesMap : {};
        const url = (typeof resolveQbankImageUrl === "function") ? resolveQbankImageUrl(q, imgMap) : (q.imageUrl || "");
        return Boolean(url && String(url).trim() !== "");
    }

    function collectUsedQuestionIdsFromSavedExams() {
        const used = new Set();
        let list = (typeof qbankState !== "undefined" && Array.isArray(qbankState.savedExams))
            ? qbankState.savedExams
            : [];
        if (list.length === 0) {
            try {
                const raw = localStorage.getItem("qbank_saved_exams");
                if (raw) {
                    const parsed = JSON.parse(raw);
                    if (Array.isArray(parsed)) list = parsed;
                }
            } catch (e) {}
        }
        list.forEach(ex => {
            if (!ex || !Array.isArray(ex.questions)) return;
            ex.questions.forEach(q => {
                if (!q) return;
                if (q.sourceBankQId) used.add(String(q.sourceBankQId));
                else if (q.id && String(q.id).startsWith("qb_")) used.add(String(q.id));
            });
        });
        autogenState.savedUsedQIdSet = used;
        return used;
    }

    async function refreshSavedUsedIdsFromCloudIfEmpty() {
        if (autogenState.savedUsedQIdSet.size > 0) return;
        const client = (typeof getQbankSupabaseClient === "function") ? getQbankSupabaseClient() : null;
        if (!client) return;
        try {
            const { data, error } = await client.from("app_key_values").select("value").eq("key", "qbank_saved_exams").maybeSingle();
            if (!error && data && Array.isArray(data.value)) {
                if (typeof qbankState !== "undefined" && (!qbankState.savedExams || qbankState.savedExams.length === 0)) {
                    qbankState.savedExams = data.value;
                }
                collectUsedQuestionIdsFromSavedExams();
                refreshAutoGenTreeAndSummary();
            }
        } catch (e) {}
    }

    function getNodeSpec(nodeId) {
        const id = String(nodeId);
        if (!autogenState.specs[id]) {
            autogenState.specs[id] = {
                total: 0,
                mode: "simple",
                parts: {
                    1: { total: 0, nb: 0, th: 0, vdt: 0, vdc: 0 },
                    2: { total: 0, nb: 0, th: 0, vdt: 0, vdc: 0 },
                    3: { total: 0, nb: 0, th: 0, vdt: 0, vdc: 0 },
                    4: { total: 0, nb: 0, th: 0, vdt: 0, vdc: 0 }
                }
            };
        }
        return autogenState.specs[id];
    }

    function getFilteredPoolForNode(node, isDirectOnly = false) {
        if (typeof qbankState === "undefined" || !node) return [];
        const idxCache = (typeof getQbankIndexCache === "function") ? getQbankIndexCache() : null;
        const ids = isDirectOnly
            ? [String(node.id)]
            : ((typeof getAllDescendantFolderIds === "function") ? getAllDescendantFolderIds(node).map(String) : [String(node.id)]);

        let rawList = [];
        if (idxCache && idxCache.byFolderId) {
            ids.forEach(fid => {
                const bucket = idxCache.byFolderId.get(fid);
                if (bucket && bucket.length > 0) rawList.push(...bucket);
            });
        } else {
            const setIds = new Set(ids);
            rawList = (qbankState.rawQuestions || []).filter(q => q && q.folderId && setIds.has(String(q.folderId)));
        }

        const out = [];
        for (let i = 0; i < rawList.length; i++) {
            const q = rawList[i];
            if (!q) continue;
            if (autogenState.imageFilter === "no_image" && qHasImage(q)) continue;
            if (autogenState.imageFilter === "has_image" && !qHasImage(q)) continue;
            out.push(q);
        }
        return out;
    }

    function computePoolStats(pool) {
        const stats = {
            total: 0,
            freshTotal: 0,
            1: { total: 0, nb: 0, th: 0, vdt: 0, vdc: 0 },
            2: { total: 0, nb: 0, th: 0, vdt: 0, vdc: 0 },
            3: { total: 0, nb: 0, th: 0, vdt: 0, vdc: 0 },
            4: { total: 0, nb: 0, th: 0, vdt: 0, vdc: 0 }
        };
        const usedSet = autogenState.savedUsedQIdSet;
        for (let i = 0; i < pool.length; i++) {
            const q = pool[i];
            const p = (typeof getQbankQuestionPart === "function") ? getQbankQuestionPart(q) : (parseInt(q.part, 10) || 1);
            const lvl = (typeof normalizeQbankLevel === "function") ? normalizeQbankLevel(q.level) : (q.level || "nb");
            stats.total++;
            if (!usedSet.has(String(q.id))) stats.freshTotal++;
            if (stats[p]) {
                stats[p].total++;
                if (stats[p][lvl] !== undefined) stats[p][lvl]++;
            }
        }
        return stats;
    }

    function getSpecRequestedTotal(spec) {
        if (!spec) return 0;
        if (spec.mode !== "detail") return Math.max(0, parseInt(spec.total, 10) || 0);
        let sum = 0;
        [1, 2, 3, 4].forEach(p => {
            const ps = spec.parts[p];
            if (!ps) return;
            const lvlSum = (parseInt(ps.nb, 10) || 0) + (parseInt(ps.th, 10) || 0) + (parseInt(ps.vdt, 10) || 0) + (parseInt(ps.vdc, 10) || 0);
            sum += lvlSum > 0 ? lvlSum : (parseInt(ps.total, 10) || 0);
        });
        return sum;
    }

    function checkNodeSpecErrors(node, stats) {
        const spec = getNodeSpec(node.id);
        const errors = [];
        if (spec.mode !== "detail") {
            const req = Math.max(0, parseInt(spec.total, 10) || 0);
            if (req > stats.total) errors.push(`Thiếu ${req - stats.total} câu`);
            return errors;
        }
        [1, 2, 3, 4].forEach(p => {
            const ps = spec.parts[p];
            const stP = stats[p] || { total: 0, nb: 0, th: 0, vdt: 0, vdc: 0 };
            const lvlSum = (ps.nb || 0) + (ps.th || 0) + (ps.vdt || 0) + (ps.vdc || 0);
            if (lvlSum > 0) {
                ["nb", "th", "vdt", "vdc"].forEach(l => {
                    if ((ps[l] || 0) > (stP[l] || 0)) {
                        errors.push(`P${p}-${l.toUpperCase()} thiếu ${(ps[l] || 0) - (stP[l] || 0)}`);
                    }
                });
            } else if ((ps.total || 0) > stP.total) {
                errors.push(`P${p} thiếu ${(ps.total || 0) - stP.total}`);
            }
        });
        return errors;
    }

    function ensureAutoGeneratorModalDOM() {
        ensureAutoGenCssLoaded();
        let modal = document.getElementById("modal-qbank-auto-generator");
        if (modal) return modal;

        modal = document.createElement("div");
        modal.id = "modal-qbank-auto-generator";
        modal.className = "qb-autogen-overlay";
        modal.onclick = function(e) { if (e.target === modal) closeQbankAutoGeneratorModal(); };
        modal.innerHTML = `
            <div class="qb-autogen-card" onclick="event.stopPropagation()">
                <div class="qb-autogen-header">
                    <div class="qb-autogen-header-left">
                        <span style="font-size:24px;">🎲</span>
                        <div>
                            <div class="qb-autogen-header-title">SINH ĐỀ TỰ ĐỘNG NGẪU NHIÊN TỪ NGÂN HÀNG CÂU HỎI</div>
                            <div class="qb-autogen-header-sub">Chọn câu theo cây thư mục • Sắp xếp chuẩn 4 Phần theo thứ tự bài học • Tích sẵn đầy đủ nút thao tác</div>
                        </div>
                    </div>
                    <button type="button" class="qb-autogen-close-btn" onclick="closeQbankAutoGeneratorModal()" title="Đóng">✕</button>
                </div>

                <div class="qb-autogen-tabs">
                    <button type="button" class="qb-autogen-tab-btn active" id="qb-ag-tab-btn-tree" onclick="switchAutoGenTab('tree')">
                        <span>🌳</span> <span>1. Theo cây thư mục cột trái</span>
                        <span class="qb-autogen-tab-badge">0đ AI • Tức thì</span>
                    </button>
                    <button type="button" class="qb-autogen-tab-btn" id="qb-ag-tab-btn-matrix" onclick="switchAutoGenTab('matrix')">
                        <span>📋</span> <span>2. Theo ma trận Word (.docx)</span>
                        <span class="qb-autogen-tab-badge">AI GĐ2</span>
                    </button>
                    <button type="button" class="qb-autogen-tab-btn" id="qb-ag-tab-btn-sample" onclick="switchAutoGenTab('sample')">
                        <span>🧬</span> <span>3. Tương tự đề mẫu (AI thay số)</span>
                        <span class="qb-autogen-tab-badge">AI GĐ2</span>
                    </button>
                </div>

                <div class="qb-autogen-body">
                    <!-- TAB 1: CÂY THƯ MỤC -->
                    <div class="qb-autogen-tab-pane active" id="qb-ag-pane-tree">
                        <div class="qb-autogen-config-card">
                            <div class="qb-autogen-row">
                                <div class="qb-autogen-field" style="flex:1.8;">
                                    <label for="qb-ag-exam-title">Tên đề thi mới (tự điền sang Cột 3):</label>
                                    <input type="text" id="qb-ag-exam-title" placeholder="VD: Đề kiểm tra Giữa kỳ 1 Toán 11 - Đề ngẫu nhiên...">
                                </div>
                                <div class="qb-autogen-field" style="flex:0.9; min-width:140px;">
                                    <label for="qb-ag-exam-grade">Khối lớp (Folder Drive):</label>
                                    <select id="qb-ag-exam-grade">
                                        <option value="Lop_10">Khối Lớp 10</option>
                                        <option value="Lop_11" selected>Khối Lớp 11</option>
                                        <option value="Lop_12">Khối Lớp 12</option>
                                        <option value="Lop_HSG_11">Khối Lớp HSG 11</option>
                                    </select>
                                </div>
                                <div class="qb-autogen-field" style="flex:0.9; min-width:155px;">
                                    <label for="qb-ag-img-filter">Lọc câu có hình ảnh:</label>
                                    <select id="qb-ag-img-filter" onchange="onAutoGenOptionChange()">
                                        <option value="all">Tất cả (Có &amp; Không ảnh)</option>
                                        <option value="no_image">Chỉ câu KHÔNG có ảnh</option>
                                        <option value="has_image">Chỉ câu CÓ ảnh</option>
                                    </select>
                                </div>
                            </div>
                            <div class="qb-autogen-options-bar">
                                <label class="qb-autogen-chk" title="Ưu tiên bốc các câu chưa nằm trong bất kỳ đề nào của Ngân hàng đề (Đã lưu)">
                                    <input type="checkbox" id="qb-ag-avoid-dup" checked onchange="onAutoGenOptionChange()">
                                    <span>🛡️ Ưu tiên tránh trùng đề đã lưu (<b id="qb-ag-used-count">0</b> câu đã dùng)</span>
                                </label>
                                <label class="qb-autogen-chk" title="Trong từng Phần I..IV, xếp câu theo đúng thứ tự Chương / Bài trên cây thư mục">
                                    <input type="checkbox" id="qb-ag-keep-order" checked onchange="onAutoGenOptionChange()">
                                    <span>📑 Xếp theo thứ tự Bài học trong từng Phần</span>
                                </label>
                            </div>
                        </div>

                        <div class="qb-autogen-tree-toolbar">
                            <div class="qb-autogen-preset-group">
                                <select id="qb-ag-preset-select" style="padding:4px 8px; border-radius:7px; border:1.2px solid #cbd5e1; font-size:11.5px; font-weight:800; max-width:210px;">
                                    <option value="">-- Mẫu cấu trúc đã lưu --</option>
                                </select>
                                <button type="button" class="qb-autogen-mini-btn" onclick="loadAutoGenTreePreset()">📂 Nạp mẫu</button>
                                <button type="button" class="qb-autogen-mini-btn" onclick="saveAutoGenTreePreset()">💾 Lưu mẫu</button>
                                <button type="button" class="qb-autogen-mini-btn is-danger" onclick="deleteAutoGenTreePreset()">🗑️ Xóa mẫu</button>
                                <button type="button" class="qb-autogen-mini-btn is-danger" onclick="resetAutoGenAllCounts()">↺ Đặt lại số 0</button>
                            </div>
                            <input type="text" id="qb-ag-tree-search" class="qb-autogen-search-box" placeholder="🔍 Lọc nhanh tên lớp / chương / bài..." oninput="onAutoGenTreeSearchInput(this.value)">
                        </div>

                        <div class="qb-autogen-tree-list" id="qb-ag-tree-container"></div>
                    </div>

                    <!-- TAB 2: MA TRẬN WORD AI -->
                    <div class="qb-autogen-tab-pane" id="qb-ag-pane-matrix">
                        <div class="qb-autogen-phase2-box">
                            <div style="font-size:38px; margin-bottom:8px;">📋🤖</div>
                            <h3 style="margin:0 0 6px 0; font-size:16px; font-weight:900; color:#4c1d95;">SINH ĐỀ THEO FILE MA TRẬN WORD (.DOCX) — GIAI ĐOẠN 2</h3>
                            <p style="font-size:12.5px; color:#475569; margin:0;">Cơ chế đã được chuẩn hóa sẵn sàng nối với cụm <b>Google AI Studio API (5 Key song song)</b> ở Giai đoạn 2:</p>
                            <div class="qb-autogen-phase2-steps">
                                <b>Luồng xử lý tự động sẽ kích hoạt ở Giai đoạn 2:</b><br>
                                1. Thầy tải lên file Word bảng ma trận đặc tả (<code>.docx</code>).<br>
                                2. Chỉ gửi bảng ma trận + danh sách rút gọn tên cây thư mục cho AI (rất nhẹ, tiết kiệm token) để AI ánh xạ chính xác sang lệnh bốc <code>folder_id / Phần / Mức độ / Số lượng</code>.<br>
                                3. Hiện <b>Bảng kiểm duyệt Đủ / Thiếu</b> trước khi bốc: nếu kho bài nào đang thiếu <i>Thông hiểu / Vận dụng</i>, thầy chọn 1 nút: <i>Nới mức độ / Mở rộng sang cả chương / Hoặc nhờ AI tạo bù</i>.
                            </div>
                        </div>
                    </div>

                    <!-- TAB 3: ĐỀ TƯƠNG TỰ ĐỀ MẪU -->
                    <div class="qb-autogen-tab-pane" id="qb-ag-pane-sample">
                        <div class="qb-autogen-phase2-box">
                            <div style="font-size:38px; margin-bottom:8px;">🧬🤖</div>
                            <h3 style="margin:0 0 6px 0; font-size:16px; font-weight:900; color:#4c1d95;">SINH ĐỀ TƯƠNG TỰ ĐỀ MẪU (.DOCX / .PDF) — GIAI ĐOẠN 2</h3>
                            <p style="font-size:12.5px; color:#475569; margin:0;">Sử dụng mô hình lai 2 tầng thông minh (Kho gốc ưu tiên + AI thay số có tự giải kiểm chứng):</p>
                            <div class="qb-autogen-phase2-steps">
                                <b>Luồng xử lý tự động sẽ kích hoạt ở Giai đoạn 2:</b><br>
                                1. Thầy upload đề mẫu <b>Word (<code>.docx</code>)</b> hoặc <b>PDF (<code>.pdf</code>)</b>.<br>
                                2. AI phân tích từng câu thành <i>Bài học + Dạng toán</i> $\\rightarrow$ JS lọc ra 15–20 ứng viên cùng Bài/Phần $\\rightarrow$ AI chọn câu giống nhất trong kho.<br>
                                3. Câu nào kho <b>không có</b>: AI tự sáng tác câu thay số liệu (nghiệm đẹp + tự giải kiểm tra lại đáp án), gắn nhãn <b>🟠 AI thay số</b> để phân biệt rõ với câu <b>🟢 Ngân hàng</b> (vẫn giữ an toàn ở <code>orphanQuestions</code>, không làm bẩn kho gốc).
                            </div>
                        </div>
                    </div>
                </div>

                <div class="qb-autogen-footer">
                    <div class="qb-autogen-summary" id="qb-ag-summary">
                        <span class="qb-ag-sum-pill is-total">Tổng chọn: <b>0</b> câu</span>
                    </div>
                    <div class="qb-autogen-footer-right">
                        <select id="qb-ag-after-action" class="qb-autogen-after-sel" onchange="onAutoGenAfterActionChange(this.value)" title="Chọn nơi hiển thị các câu vừa sinh xong">
                            <option value="both">✅ Lọc hiện Cột giữa + Mở Xem thử Cột 3</option>
                            <option value="mid_only">📋 Chỉ tích chọn &amp; Lọc hiện ở Cột giữa</option>
                            <option value="modal_preview">🪟 Tích chọn &amp; Mở Modal Xem thử riêng</option>
                        </select>
                        <button type="button" class="qb-autogen-mini-btn" style="padding:7px 12px;" onclick="closeQbankAutoGeneratorModal()">Đóng</button>
                        <button type="button" class="btn-qb-autogen-run" id="btn-qb-ag-run" onclick="generateRandomExamFromTree()" disabled>🎲 Sinh đề ngẫu nhiên</button>
                    </div>
                </div>
            </div>
        `;
        document.body.appendChild(modal);
        return modal;
    }

    function openQbankAutoGeneratorModal(event) {
        if (event) {
            if (event.preventDefault) event.preventDefault();
            if (event.stopPropagation) event.stopPropagation();
        }
        if (typeof requireQbankAdminOrPrompt === "function" && !requireQbankAdminOrPrompt()) return;
        if (typeof qbankState === "undefined" || !Array.isArray(qbankState.currentTree)) return;

        const modal = ensureAutoGeneratorModalDOM();
        collectUsedQuestionIdsFromSavedExams();

        const titleInp = document.getElementById("qb-ag-exam-title");
        const col3TitleInp = document.getElementById("qbank-exam-name");
        if (titleInp && col3TitleInp && col3TitleInp.value.trim() && !titleInp.value.trim()) {
            titleInp.value = col3TitleInp.value.trim();
        }

        const gradeSel = document.getElementById("qb-ag-exam-grade");
        const col3GradeSel = document.getElementById("qbank-exam-grade");
        if (gradeSel && col3GradeSel && col3GradeSel.value) {
            gradeSel.value = col3GradeSel.value;
        }

        const afterSel = document.getElementById("qb-ag-after-action");
        if (afterSel) afterSel.value = autogenState.afterAction;

        const usedCountEl = document.getElementById("qb-ag-used-count");
        if (usedCountEl) usedCountEl.textContent = String(autogenState.savedUsedQIdSet.size);

        populateAutoGenPresetDropdown();
        refreshAutoGenTreeAndSummary();
        modal.classList.add("show");
        refreshSavedUsedIdsFromCloudIfEmpty();
    }

    function closeQbankAutoGeneratorModal() {
        const modal = document.getElementById("modal-qbank-auto-generator");
        if (modal) modal.classList.remove("show");
    }

    function switchAutoGenTab(tabKey) {
        autogenState.activeTab = tabKey;
        ["tree", "matrix", "sample"].forEach(k => {
            const btn = document.getElementById(`qb-ag-tab-btn-${k}`);
            const pane = document.getElementById(`qb-ag-pane-${k}`);
            if (btn) btn.classList.toggle("active", k === tabKey);
            if (pane) pane.classList.toggle("active", k === tabKey);
        });
        const runBtn = document.getElementById("btn-qb-ag-run");
        if (runBtn) {
            if (tabKey === "tree") {
                refreshAutoGenSummaryOnly();
            } else {
                runBtn.disabled = true;
                runBtn.textContent = "⏳ Sắp mở ở Giai đoạn 2";
            }
        }
    }

    function nodeMatchesQuery(node, qLower) {
        if (!qLower) return true;
        if (String(node.name || "").toLowerCase().includes(qLower)) return true;
        if (Array.isArray(node.children)) {
            return node.children.some(c => nodeMatchesQuery(c, qLower));
        }
        return false;
    }

    function buildAutoGenNodeHtml(node, depth = 0) {
        const qLower = (autogenState.searchQuery || "").trim().toLowerCase();
        if (qLower && !nodeMatchesQuery(node, qLower)) return "";

        const pool = getFilteredPoolForNode(node, false);
        const stats = computePoolStats(pool);
        const spec = getNodeSpec(node.id);
        const reqTotal = getSpecRequestedTotal(spec);
        const errors = checkNodeSpecErrors(node, stats);
        const hasChildren = Array.isArray(node.children) && node.children.length > 0;
        const isCollapsed = !qLower && autogenState.collapsedNodeIds.has(node.id);
        const isDetailOpen = autogenState.expandedDetailIds.has(node.id);
        const safeId = safeArg(node.id);
        const nodeColor = node.color || "#0284c7";

        const childrenHtml = (hasChildren && !isCollapsed)
            ? `<div class="qb-ag-children">${node.children.map(c => buildAutoGenNodeHtml(c, depth + 1)).join("")}</div>`
            : "";

        let detailPanelHtml = "";
        if (isDetailOpen) {
            const lvlLabels = { nb: "NB", th: "TH", vdt: "VD", vdc: "VDC" };
            detailPanelHtml = `
                <div class="qb-ag-matrix-panel">
                    <div style="font-size:10.5px; font-weight:800; color:#5b21b6;">
                        🎯 Nhập chi tiết theo Phần &amp; Mức độ (để 0 ở mức độ nếu muốn lấy ngẫu nhiên mọi mức độ trong Phần đó):
                    </div>
                    <div class="qb-ag-part-grid">
                        ${[1, 2, 3, 4].map(p => {
                            const ps = spec.parts[p];
                            const stP = stats[p];
                            const lvlSum = (ps.nb || 0) + (ps.th || 0) + (ps.vdt || 0) + (ps.vdc || 0);
                            const pDisplayTotal = lvlSum > 0 ? lvlSum : (ps.total || 0);
                            const pErr = pDisplayTotal > stP.total;
                            return `
                                <div class="qb-ag-part-box">
                                    <div class="qb-ag-part-head">
                                        <span>Phần ${p} (Kho: ${stP.total})</span>
                                        <span style="display:inline-flex; align-items:center; gap:3px;">
                                            Tổng P${p}:
                                            <input type="number" min="0" max="${stP.total}" value="${pDisplayTotal}"
                                                ${lvlSum > 0 ? "disabled title='Đang tính tự động từ NB+TH+VD+VDC bên dưới'" : ""}
                                                class="${pErr ? "is-error" : ""}"
                                                style="width:42px; height:21px; border-radius:4px; border:1px solid #a78bfa; text-align:center; font-weight:900; font-size:11px;"
                                                onchange="onAutoGenPartTotalInput('${safeId}', ${p}, this.value)">
                                        </span>
                                    </div>
                                    <div class="qb-ag-lvl-row">
                                        ${["nb", "th", "vdt", "vdc"].map(l => {
                                            const availL = stP[l] || 0;
                                            const valL = ps[l] || 0;
                                            return `
                                                <label class="qb-ag-lvl-cell" title="Kho có ${availL} câu ${lvlLabels[l]}">
                                                    <span>${lvlLabels[l]} (${availL})</span>
                                                    <input type="number" min="0" max="${availL}" value="${valL}"
                                                        class="${valL > availL ? "is-error" : ""}"
                                                        onchange="onAutoGenPartLevelInput('${safeId}', ${p}, '${l}', this.value)">
                                                </label>
                                            `;
                                        }).join("")}
                                    </div>
                                </div>
                            `;
                        }).join("")}
                    </div>
                </div>
            `;
        }

        const availTitle = autogenState.avoidSavedDup
            ? `Khả dụng: ${stats.total} câu (trong đó ${stats.freshTotal} câu chưa từng dùng trong đề đã lưu)`
            : `Khả dụng: ${stats.total} câu`;

        return `
            <div class="qb-ag-node-block depth-${Math.min(depth, 2)}">
                <div class="qb-ag-node-row ${reqTotal > 0 ? "has-pick" : ""} ${errors.length > 0 ? "is-over-limit" : ""}">
                    <div class="qb-ag-node-left">
                        ${hasChildren
                            ? `<button type="button" class="qb-ag-collapse-btn" onclick="toggleAutoGenCollapse('${safeId}')" title="${isCollapsed ? "Mở mục con" : "Thu gọn"}">${isCollapsed ? "▸" : "▾"}</button>`
                            : `<span style="width:20px; text-align:center; font-size:12px;">📄</span>`
                        }
                        <span class="qb-ag-node-name" style="color:${nodeColor};" title="${escAttr(node.name)}">${escHtml(node.name)}</span>
                        <span class="qb-ag-avail-pill ${stats.total > 0 ? "has-q" : ""}" title="${escAttr(availTitle)}">
                            ${stats.total} câu${autogenState.avoidSavedDup && stats.freshTotal < stats.total ? ` (${stats.freshTotal} mới)` : ""}
                        </span>
                        ${errors.length > 0 ? `<span class="qb-ag-err-badge">⚠️ ${escHtml(errors[0])}</span>` : ""}
                    </div>
                    <div class="qb-ag-node-controls">
                        <button type="button" class="qb-ag-detail-toggle ${isDetailOpen ? "is-open" : ""}" onclick="toggleAutoGenDetail('${safeId}')" title="Xòe chi tiết chọn từng Phần I..IV & NB/TH/VD/VDC">
                            ${isDetailOpen ? "▲ Thu P1–P4" : "▾ P1–P4"}
                        </button>
                        <label class="qb-ag-qty-wrap" title="Nhập số câu muốn lấy ngẫu nhiên từ mục này">
                            <span>Lấy:</span>
                            <input type="number" min="0" max="${stats.total}" value="${reqTotal}"
                                class="qb-ag-qty-input ${reqTotal > 0 ? "has-val" : ""} ${errors.length > 0 ? "is-error" : ""}"
                                ${spec.mode === "detail" ? "disabled title='Đang tính theo bảng P1–P4 bên dưới (bấm về 0 các ô dưới để nhập tổng)'" : ""}
                                onfocus="this.select()"
                                onchange="onAutoGenSimpleQtyInput('${safeId}', this.value)">
                        </label>
                    </div>
                </div>
                ${detailPanelHtml}
                ${childrenHtml}
            </div>
        `;
    }

    function refreshAutoGenTreeAndSummary() {
        const container = document.getElementById("qb-ag-tree-container");
        if (container && typeof qbankState !== "undefined") {
            const html = (qbankState.currentTree || []).map(n => buildAutoGenNodeHtml(n, 0)).join("");
            container.innerHTML = html || `<div style="padding:24px; text-align:center; color:#64748b; font-weight:700;">Không tìm thấy thư mục phù hợp.</div>`;
        }
        refreshAutoGenSummaryOnly();
    }

    function refreshAutoGenSummaryOnly() {
        const summaryEl = document.getElementById("qb-ag-summary");
        const runBtn = document.getElementById("btn-qb-ag-run");
        if (!summaryEl || typeof qbankState === "undefined") return;

        let totalPick = 0;
        let hasError = false;
        const pTotals = { 1: 0, 2: 0, 3: 0, 4: 0 };
        let flexCount = 0;

        function walk(nodes) {
            (nodes || []).forEach(n => {
                const spec = getNodeSpec(n.id);
                const pool = getFilteredPoolForNode(n, false);
                const stats = computePoolStats(pool);
                const errs = checkNodeSpecErrors(n, stats);
                if (errs.length > 0) hasError = true;

                const req = getSpecRequestedTotal(spec);
                if (req > 0) {
                    totalPick += req;
                    if (spec.mode === "detail") {
                        [1, 2, 3, 4].forEach(p => {
                            const ps = spec.parts[p];
                            const lvlSum = (ps.nb || 0) + (ps.th || 0) + (ps.vdt || 0) + (ps.vdc || 0);
                            pTotals[p] += lvlSum > 0 ? lvlSum : (ps.total || 0);
                        });
                    } else {
                        flexCount += req;
                    }
                }
                if (n.children && n.children.length > 0) walk(n.children);
            });
        }
        walk(qbankState.currentTree);

        let pills = `<span class="qb-ag-sum-pill is-total">Tổng dự kiến bốc: <b>${totalPick}</b> câu</span>`;
        if (pTotals[1] + pTotals[2] + pTotals[3] + pTotals[4] > 0) {
            pills += `<span class="qb-ag-sum-pill">P1: <b>${pTotals[1]}</b> • P2: <b>${pTotals[2]}</b> • P3: <b>${pTotals[3]}</b> • P4: <b>${pTotals[4]}</b></span>`;
        }
        if (flexCount > 0) {
            pills += `<span class="qb-ag-sum-pill">Ngẫu nhiên mọi phần: <b>${flexCount}</b></span>`;
        }
        if (hasError) {
            pills += `<span class="qb-ag-sum-pill" style="background:#fee2e2; border-color:#fca5a5; color:#dc2626;">⚠️ Có mục nhập vượt số câu kho đang có</span>`;
        }
        summaryEl.innerHTML = pills;

        if (runBtn && autogenState.activeTab === "tree") {
            runBtn.disabled = (totalPick <= 0 || hasError);
            runBtn.textContent = totalPick > 0 ? `🎲 Sinh đề ngay (${totalPick} câu)` : "🎲 Sinh đề ngẫu nhiên";
        }
    }

    function toggleAutoGenCollapse(nodeId) {
        if (autogenState.collapsedNodeIds.has(nodeId)) autogenState.collapsedNodeIds.delete(nodeId);
        else autogenState.collapsedNodeIds.add(nodeId);
        refreshAutoGenTreeAndSummary();
    }

    function toggleAutoGenDetail(nodeId) {
        const spec = getNodeSpec(nodeId);
        if (autogenState.expandedDetailIds.has(nodeId)) {
            autogenState.expandedDetailIds.delete(nodeId);
        } else {
            autogenState.expandedDetailIds.add(nodeId);
        }
        refreshAutoGenTreeAndSummary();
        // Nếu mọi phần đều bằng 0 thì giữ mode simple để ô tổng vẫn gõ được
        const detailSum = [1, 2, 3, 4].reduce((s, p) => {
            const ps = spec.parts[p];
            const lSum = (ps.nb || 0) + (ps.th || 0) + (ps.vdt || 0) + (ps.vdc || 0);
            return s + (lSum > 0 ? lSum : (ps.total || 0));
        }, 0);
        if (detailSum === 0) spec.mode = "simple";
    }

    function onAutoGenSimpleQtyInput(nodeId, val) {
        const spec = getNodeSpec(nodeId);
        spec.mode = "simple";
        spec.total = Math.max(0, parseInt(val, 10) || 0);
        refreshAutoGenTreeAndSummary();
    }

    function syncSpecModeAfterDetailEdit(spec) {
        let sum = 0;
        [1, 2, 3, 4].forEach(p => {
            const ps = spec.parts[p];
            const lSum = (ps.nb || 0) + (ps.th || 0) + (ps.vdt || 0) + (ps.vdc || 0);
            sum += lSum > 0 ? lSum : (ps.total || 0);
        });
        spec.mode = sum > 0 ? "detail" : "simple";
        if (sum > 0) spec.total = sum;
    }

    function onAutoGenPartTotalInput(nodeId, part, val) {
        const spec = getNodeSpec(nodeId);
        spec.parts[part].total = Math.max(0, parseInt(val, 10) || 0);
        syncSpecModeAfterDetailEdit(spec);
        refreshAutoGenTreeAndSummary();
    }

    function onAutoGenPartLevelInput(nodeId, part, lvl, val) {
        const spec = getNodeSpec(nodeId);
        spec.parts[part][lvl] = Math.max(0, parseInt(val, 10) || 0);
        const ps = spec.parts[part];
        ps.total = (ps.nb || 0) + (ps.th || 0) + (ps.vdt || 0) + (ps.vdc || 0);
        syncSpecModeAfterDetailEdit(spec);
        refreshAutoGenTreeAndSummary();
    }

    function onAutoGenOptionChange() {
        const imgSel = document.getElementById("qb-ag-img-filter");
        const avoidChk = document.getElementById("qb-ag-avoid-dup");
        const keepChk = document.getElementById("qb-ag-keep-order");
        if (imgSel) autogenState.imageFilter = imgSel.value || "all";
        if (avoidChk) autogenState.avoidSavedDup = Boolean(avoidChk.checked);
        if (keepChk) autogenState.keepTreeOrderInPart = Boolean(keepChk.checked);
        refreshAutoGenTreeAndSummary();
    }

    function onAutoGenTreeSearchInput(val) {
        autogenState.searchQuery = String(val || "");
        refreshAutoGenTreeAndSummary();
    }

    function onAutoGenAfterActionChange(val) {
        autogenState.afterAction = val || "both";
        try { localStorage.setItem(AFTER_ACTION_STORAGE_KEY, autogenState.afterAction); } catch (e) {}
    }

    function resetAutoGenAllCounts() {
        autogenState.specs = {};
        refreshAutoGenTreeAndSummary();
    }

    // Fisher-Yates shuffle
    function shuffleArray(arr) {
        const a = [...arr];
        for (let i = a.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            const t = a[i];
            a[i] = a[j];
            a[j] = t;
        }
        return a;
    }

    function pickRandomAvoidingUsed(candidates, count, alreadyPickedSet) {
        if (count <= 0) return [];
        const available = candidates.filter(q => q && !alreadyPickedSet.has(String(q.id)));
        if (!autogenState.avoidSavedDup) {
            return shuffleArray(available).slice(0, count);
        }
        const usedSet = autogenState.savedUsedQIdSet;
        const fresh = [];
        const used = [];
        available.forEach(q => {
            if (usedSet.has(String(q.id))) used.push(q);
            else fresh.push(q);
        });
        const chosenFresh = shuffleArray(fresh).slice(0, count);
        if (chosenFresh.length >= count) return chosenFresh;
        const needMore = count - chosenFresh.length;
        return [...chosenFresh, ...shuffleArray(used).slice(0, needMore)];
    }

    function collectLeafFirstOrderedNodes(nodes, out = []) {
        (nodes || []).forEach(n => {
            if (n.children && n.children.length > 0) {
                collectLeafFirstOrderedNodes(n.children, out);
            }
            out.push(n);
        });
        return out;
    }

    function generateRandomExamFromTree() {
        if (typeof qbankState === "undefined") return;
        const orderedNodes = collectLeafFirstOrderedNodes(qbankState.currentTree, []);
        const pickedIdSet = new Set();
        const pickedQuestions = [];
        const shortages = [];

        orderedNodes.forEach(node => {
            const spec = getNodeSpec(node.id);
            const reqTotal = getSpecRequestedTotal(spec);
            if (reqTotal <= 0) return;

            const pool = getFilteredPoolForNode(node, false);

            if (spec.mode !== "detail") {
                const chosen = pickRandomAvoidingUsed(pool, reqTotal, pickedIdSet);
                chosen.forEach(q => {
                    pickedIdSet.add(String(q.id));
                    pickedQuestions.push(q);
                });
                if (chosen.length < reqTotal) {
                    shortages.push(`"${node.name}": cần ${reqTotal}, chỉ lấy được ${chosen.length}`);
                }
                return;
            }

            [1, 2, 3, 4].forEach(p => {
                const ps = spec.parts[p];
                const partPool = pool.filter(q => {
                    const qp = (typeof getQbankQuestionPart === "function") ? getQbankQuestionPart(q) : (parseInt(q.part, 10) || 1);
                    return qp === p;
                });
                const lvlSum = (ps.nb || 0) + (ps.th || 0) + (ps.vdt || 0) + (ps.vdc || 0);
                if (lvlSum > 0) {
                    ["nb", "th", "vdt", "vdc"].forEach(lvl => {
                        const needL = ps[lvl] || 0;
                        if (needL <= 0) return;
                        const lvlPool = partPool.filter(q => {
                            const ql = (typeof normalizeQbankLevel === "function") ? normalizeQbankLevel(q.level) : (q.level || "nb");
                            return ql === lvl;
                        });
                        const chosen = pickRandomAvoidingUsed(lvlPool, needL, pickedIdSet);
                        chosen.forEach(q => {
                            pickedIdSet.add(String(q.id));
                            pickedQuestions.push(q);
                        });
                        if (chosen.length < needL) {
                            shortages.push(`"${node.name}" P${p}-${lvl.toUpperCase()}: cần ${needL}, lấy được ${chosen.length}`);
                        }
                    });
                } else if ((ps.total || 0) > 0) {
                    const chosen = pickRandomAvoidingUsed(partPool, ps.total, pickedIdSet);
                    chosen.forEach(q => {
                        pickedIdSet.add(String(q.id));
                        pickedQuestions.push(q);
                    });
                    if (chosen.length < ps.total) {
                        shortages.push(`"${node.name}" P${p}: cần ${ps.total}, lấy được ${chosen.length}`);
                    }
                }
            });
        });

        if (pickedQuestions.length === 0) {
            alert("⚠️ Chưa chọn được câu hỏi nào! Thầy kiểm tra lại số lượng nhập ở các thư mục nhé.");
            return;
        }

        // Khóa ảnh an toàn cho từng câu trước khi đưa ra đề
        if (window.QImgHelper && typeof window.QImgHelper.lockQuestionImageIdentity === "function") {
            pickedQuestions.forEach(q => window.QImgHelper.lockQuestionImageIdentity(q, qbankState.imagesMap));
        }

        // Đưa vào danh sách câu đang chọn của Ngân hàng
        qbankState.selectedQuestionIds = new Set(pickedQuestions.map(q => String(q.id)));

        // Đồng bộ Tên đề & Khối lớp sang Cột 3
        const agTitleInp = document.getElementById("qb-ag-exam-title");
        const col3TitleInp = document.getElementById("qbank-exam-name");
        if (col3TitleInp) {
            if (agTitleInp && agTitleInp.value.trim()) {
                col3TitleInp.value = agTitleInp.value.trim();
            } else if (!col3TitleInp.value.trim()) {
                const now = new Date();
                const dStr = `${String(now.getDate()).padStart(2, "0")}/${String(now.getMonth() + 1).padStart(2, "0")}`;
                col3TitleInp.value = `Đề sinh tự động (${pickedQuestions.length} câu - ${dStr})`;
            }
        }
        const agGradeSel = document.getElementById("qb-ag-exam-grade");
        const col3GradeSel = document.getElementById("qbank-exam-grade");
        if (agGradeSel && col3GradeSel) col3GradeSel.value = agGradeSel.value;

        // Cập nhật trạng thái UI & Bộ lọc câu đã chọn ở Cột giữa
        qbankState.onlyShowSelected = (autogenState.afterAction !== "modal_preview");
        qbankState.activeFilter = { folderId: null, folderName: null, part: null, level: null };
        qbankState.activeFolderId = null;
        qbankState.activeFolderObj = null;
        qbankState.pendingNav = { mode: "none", khoId: null, examId: null };
        qbankState.currentMidPage = 1;

        closeQbankAutoGeneratorModal();

        if (typeof syncAssignModeButtonsUI === "function") syncAssignModeButtonsUI();
        if (typeof updateQbankDeleteSelectedButtonUI === "function") updateQbankDeleteSelectedButtonUI();
        if (typeof updateQbankBuilderStats === "function") updateQbankBuilderStats();
        if (typeof renderQbankTree === "function") renderQbankTree();
        if (typeof renderQbankQuestions === "function") (window.renderQbankQuestions || renderQbankQuestions)({ folderNavOnly: true });
        if (typeof updateQbankMatrixStats === "function") updateQbankMatrixStats();

        if (autogenState.afterAction === "both") {
            if (typeof openQbankCol3InlinePreview === "function") openQbankCol3InlinePreview();
        } else if (autogenState.afterAction === "modal_preview") {
            if (typeof openQbankExamPreviewModal === "function") openQbankExamPreviewModal();
        }

        if (shortages.length > 0) {
            alert(`⚠️ Đã sinh được ${pickedQuestions.length} câu, nhưng có mục không đủ câu khả dụng:\n\n• ${shortages.join("\n• ")}`);
        } else if (typeof showQbankToast === "function") {
            showQbankToast(`🎲 Đã sinh ngẫu nhiên ${pickedQuestions.length} câu (xếp chuẩn Phần I→IV theo thứ tự bài học)!`, "success");
        }
    }

    // =========================================================================
    // LƯU / NẠP MẪU CẤU TRÚC MA TRẬN CÂY THƯ MỤC
    // =========================================================================
    function readAutoGenPresets() {
        try {
            const raw = localStorage.getItem(PRESETS_STORAGE_KEY);
            const parsed = raw ? JSON.parse(raw) : [];
            return Array.isArray(parsed) ? parsed : [];
        } catch (e) {
            return [];
        }
    }

    function writeAutoGenPresets(list) {
        try { localStorage.setItem(PRESETS_STORAGE_KEY, JSON.stringify(list || [])); } catch (e) {}
    }

    function populateAutoGenPresetDropdown() {
        const sel = document.getElementById("qb-ag-preset-select");
        if (!sel) return;
        const curVal = sel.value;
        const presets = readAutoGenPresets();
        sel.innerHTML = `<option value="">-- Mẫu cấu trúc đã lưu (${presets.length}) --</option>` +
            presets.map(p => `<option value="${escAttr(p.id)}">${escHtml(p.name)}</option>`).join("");
        if (curVal && presets.some(p => p.id === curVal)) sel.value = curVal;
    }

    function saveAutoGenTreePreset() {
        const activeSpecs = {};
        let total = 0;
        Object.keys(autogenState.specs).forEach(k => {
            const req = getSpecRequestedTotal(autogenState.specs[k]);
            if (req > 0) {
                activeSpecs[k] = JSON.parse(JSON.stringify(autogenState.specs[k]));
                total += req;
            }
        });
        if (total === 0) {
            alert("⚠️ Thầy hãy nhập số câu cần lấy ở ít nhất 1 mục trước khi lưu mẫu!");
            return;
        }
        const defaultName = `Mẫu đề ${total} câu`;
        const name = prompt("💾 Nhập tên để lưu mẫu cấu trúc ma trận này:", defaultName);
        if (!name || !name.trim()) return;

        const presets = readAutoGenPresets();
        const newPreset = {
            id: `preset_${Date.now()}`,
            name: name.trim(),
            specs: activeSpecs,
            imageFilter: autogenState.imageFilter,
            avoidSavedDup: autogenState.avoidSavedDup
        };
        presets.unshift(newPreset);
        writeAutoGenPresets(presets);
        populateAutoGenPresetDropdown();
        const sel = document.getElementById("qb-ag-preset-select");
        if (sel) sel.value = newPreset.id;
        if (typeof showQbankToast === "function") showQbankToast(`💾 Đã lưu mẫu "${newPreset.name}"!`, "success");
    }

    function loadAutoGenTreePreset() {
        const sel = document.getElementById("qb-ag-preset-select");
        if (!sel || !sel.value) return alert("ℹ️ Vui lòng chọn 1 mẫu cấu trúc trong danh sách để nạp!");
        const presets = readAutoGenPresets();
        const found = presets.find(p => p.id === sel.value);
        if (!found) return;
        autogenState.specs = JSON.parse(JSON.stringify(found.specs || {}));
        if (found.imageFilter) {
            autogenState.imageFilter = found.imageFilter;
            const imgSel = document.getElementById("qb-ag-img-filter");
            if (imgSel) imgSel.value = found.imageFilter;
        }
        if (found.avoidSavedDup !== undefined) {
            autogenState.avoidSavedDup = Boolean(found.avoidSavedDup);
            const avoidChk = document.getElementById("qb-ag-avoid-dup");
            if (avoidChk) avoidChk.checked = autogenState.avoidSavedDup;
        }
        refreshAutoGenTreeAndSummary();
        if (typeof showQbankToast === "function") showQbankToast(`📂 Đã nạp mẫu "${found.name}"!`, "info");
    }

    function deleteAutoGenTreePreset() {
        const sel = document.getElementById("qb-ag-preset-select");
        if (!sel || !sel.value) return alert("ℹ️ Vui lòng chọn mẫu cần xóa!");
        const presets = readAutoGenPresets();
        const found = presets.find(p => p.id === sel.value);
        if (!found || !confirm(`🗑️ Xóa mẫu cấu trúc "${found.name}"?`)) return;
        writeAutoGenPresets(presets.filter(p => p.id !== sel.value));
        populateAutoGenPresetDropdown();
    }

    // Gắn CSS sớm khi modal QBank mở
    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", ensureAutoGenCssLoaded);
    } else {
        ensureAutoGenCssLoaded();
    }

    window.openQbankAutoGeneratorModal = openQbankAutoGeneratorModal;
    window.closeQbankAutoGeneratorModal = closeQbankAutoGeneratorModal;
    window.switchAutoGenTab = switchAutoGenTab;
    window.toggleAutoGenCollapse = toggleAutoGenCollapse;
    window.toggleAutoGenDetail = toggleAutoGenDetail;
    window.onAutoGenSimpleQtyInput = onAutoGenSimpleQtyInput;
    window.onAutoGenPartTotalInput = onAutoGenPartTotalInput;
    window.onAutoGenPartLevelInput = onAutoGenPartLevelInput;
    window.onAutoGenOptionChange = onAutoGenOptionChange;
    window.onAutoGenTreeSearchInput = onAutoGenTreeSearchInput;
    window.onAutoGenAfterActionChange = onAutoGenAfterActionChange;
    window.resetAutoGenAllCounts = resetAutoGenAllCounts;
    window.generateRandomExamFromTree = generateRandomExamFromTree;
    window.saveAutoGenTreePreset = saveAutoGenTreePreset;
    window.loadAutoGenTreePreset = loadAutoGenTreePreset;
    window.deleteAutoGenTreePreset = deleteAutoGenTreePreset;
})();