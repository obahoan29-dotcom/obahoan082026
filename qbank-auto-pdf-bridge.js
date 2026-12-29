// =============================================================================
// FILE: qbank-auto-pdf-bridge.js
// CẦU NỐI GIỮA MODAL HỆ THỐNG BIÊN SOẠN & AUTO PDF / PDF-WORD-JSON UPLOADER
// HỖ TRỢ ĐỦ: NẠP TRỰC TIẾP QUA importFilesIntoPendingKho + MENU 3 TÙY CHỌN
// =============================================================================

(function () {
    function detectActiveQbankKhoTarget() {
        try {
            if (window.qbankState && window.qbankState.pendingNav && window.qbankState.pendingNav.khoId) {
                const kId = String(window.qbankState.pendingNav.khoId);
                if (kId === "pending_hsg11") return "kho:hsg11";
                if (kId === "pending_12") return "kho:12";
                if (kId === "pending_11") return "kho:11";
                if (kId === "pending_10") return "kho:10";
            }
            const texts = [];
            const crumb = document.querySelector(".qbank-pending-crumb-current");
            if (crumb) texts.push(crumb.textContent || "");
            const bar = document.getElementById("qbank-mid-exam-name");
            if (bar) texts.push(bar.textContent || "");
            const joined = texts.join(" ").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
            if (joined.includes("hsg")) return "kho:hsg11";
            if (joined.includes("12")) return "kho:12";
            if (joined.includes("11")) return "kho:11";
            if (joined.includes("10")) return "kho:10";
        } catch (e) {}
        return "kho:10";
    }

    function mapKhoTargetToKhoId(khoTarget) {
        const t = String(khoTarget || "").toLowerCase().trim();
        if (t === "kho:hsg11" || t === "pending_hsg11") return "pending_hsg11";
        if (t === "kho:12" || t === "pending_12") return "pending_12";
        if (t === "kho:11" || t === "pending_11") return "pending_11";
        return "pending_10";
    }

    // =========================================================================
    // MENU XÒE 3 TÙY CHỌN TẠI NÚT "🖼️ Up file đề có ảnh ▾"
    // =========================================================================
    window.closeUpFileHasImageMenu = function () {
        const menu = document.getElementById("qbank-upfile-floating-menu");
        if (menu) menu.classList.remove("show");
    };

    window.toggleUpFileHasImageMenu = function (e) {
        if (e && typeof e.stopPropagation === "function") e.stopPropagation();
        const menu = document.getElementById("qbank-upfile-floating-menu");
        const btn = document.getElementById("btn-qbank-open-auto-pdf");
        if (!menu || !btn) {
            if (typeof window.openAutoPdfModal === "function") window.openAutoPdfModal(e);
            return;
        }
        const willShow = !menu.classList.contains("show");
        if (!willShow) {
            menu.classList.remove("show");
            return;
        }
        const rect = btn.getBoundingClientRect();
        const menuW = 275;
        let left = rect.left;
        if (left + menuW > window.innerWidth - 10) {
            left = Math.max(10, window.innerWidth - menuW - 10);
        }
        let top = rect.bottom + 6;
        if (top + 185 > window.innerHeight - 10) {
            top = Math.max(10, rect.top - 185);
        }
        menu.style.left = left + "px";
        menu.style.top = top + "px";
        menu.classList.add("show");
    };

    document.addEventListener("click", (ev) => {
        const menu = document.getElementById("qbank-upfile-floating-menu");
        if (!menu || !menu.classList.contains("show")) return;
        const btn = document.getElementById("btn-qbank-open-auto-pdf");
        if (btn && (btn === ev.target || btn.contains(ev.target))) return;
        if (menu.contains(ev.target)) return;
        menu.classList.remove("show");
    });

    // =========================================================================
    // CHỨC NĂNG 1: AUTO PDF + JSON CẮT ẢNH (GIỮ NGUYÊN 100%)
    // =========================================================================
    window.openAutoPdfModal = function (e) {
        if (e && typeof e.stopPropagation === "function") e.stopPropagation();
        window.closeUpFileHasImageMenu();
        const modal = document.getElementById("modal-auto-pdf-uploader");
        const iframe = document.getElementById("auto-pdf-iframe");
        if (!modal || !iframe) return;

        const targetKho = detectActiveQbankKhoTarget();
        if (!iframe.dataset.loaded) {
            iframe.src = `./auto-pdf-img-uploader.html?embedded=1&kho=${encodeURIComponent(targetKho)}`;
            iframe.dataset.loaded = "1";
        }
        modal.style.display = "flex";
    };

    window.closeAutoPdfModal = function () {
        const modal = document.getElementById("modal-auto-pdf-uploader");
        if (modal) modal.style.display = "none";
    };

    window.reloadAutoPdfIframe = function () {
        const iframe = document.getElementById("auto-pdf-iframe");
        if (!iframe) return;
        const targetKho = detectActiveQbankKhoTarget();
        iframe.src = `./auto-pdf-img-uploader.html?embedded=1&kho=${encodeURIComponent(targetKho)}&t=${Date.now()}`;
        iframe.dataset.loaded = "1";
    };

    // =========================================================================
    // CHỨC NĂNG 2 & 3: MODAL UPLOAD PDF CẮT ẢNH & WORD COPY ẢNH (LAZY LOAD)
    // =========================================================================
    let currentPdfWordMode = "pdf";

    function updatePdfWordHeaderByMode(mode) {
        const iconEl = document.getElementById("pdfword-modal-icon");
        const titleEl = document.getElementById("pdfword-modal-title");
        if (mode === "word") {
            if (iconEl) iconEl.textContent = "📘";
            if (titleEl) titleEl.textContent = "2/3. UPLOAD FILE WORD (.DOCX) ➔ CHUYỂN JSON & COPY ẢNH GỐC";
        } else {
            if (iconEl) iconEl.textContent = "📕";
            if (titleEl) titleEl.textContent = "2/3. UPLOAD FILE PDF ➔ CHUYỂN JSON & CẮT ẢNH TỰ ĐỘNG";
        }
    }

    window.openPdfWordJsonModal = function (mode, e) {
        if (e && typeof e.stopPropagation === "function") e.stopPropagation();
        window.closeUpFileHasImageMenu();

        const normalizedMode = (mode === "word") ? "word" : "pdf";
        currentPdfWordMode = normalizedMode;
        updatePdfWordHeaderByMode(normalizedMode);

        const modal = document.getElementById("modal-pdf-word-json-uploader");
        const iframe = document.getElementById("pdf-word-json-iframe");
        if (!modal || !iframe) return;

        const targetKho = detectActiveQbankKhoTarget();
        if (!iframe.dataset.loaded) {
            iframe.src = `./modal-upload-pdf-word-json.html?embedded=1&mode=${encodeURIComponent(normalizedMode)}&kho=${encodeURIComponent(targetKho)}`;
            iframe.dataset.loaded = "1";
            iframe.dataset.mode = normalizedMode;
        } else if (iframe.dataset.mode !== normalizedMode) {
            iframe.dataset.mode = normalizedMode;
            try {
                if (iframe.contentWindow) {
                    iframe.contentWindow.postMessage({
                        type: "PDFWORD_SET_MODE",
                        mode: normalizedMode,
                        kho: targetKho
                    }, "*");
                }
            } catch (err) {
                iframe.src = `./modal-upload-pdf-word-json.html?embedded=1&mode=${encodeURIComponent(normalizedMode)}&kho=${encodeURIComponent(targetKho)}&t=${Date.now()}`;
            }
        }
        modal.style.display = "flex";
    };

    window.closePdfWordJsonModal = function () {
        const modal = document.getElementById("modal-pdf-word-json-uploader");
        if (modal) modal.style.display = "none";
    };

    window.reloadPdfWordJsonIframe = function () {
        const iframe = document.getElementById("pdf-word-json-iframe");
        if (!iframe) return;
        const targetKho = detectActiveQbankKhoTarget();
        iframe.src = `./modal-upload-pdf-word-json.html?embedded=1&mode=${encodeURIComponent(currentPdfWordMode)}&kho=${encodeURIComponent(targetKho)}&t=${Date.now()}`;
        iframe.dataset.loaded = "1";
        iframe.dataset.mode = currentPdfWordMode;
    };

    // =========================================================================
    // CẦU NỐI NẠP FILE VÀO KHO CHỜ XẾP & CẬP NHẬT TRANG CHỦ
    // =========================================================================
    function normalizeText(str) {
        return String(str || "")
            .toLowerCase()
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .replace(/đ/g, "d");
    }

    function matchKhoElement(elements, khoTarget) {
        return elements.find((el) => {
            const t = normalizeText(el.textContent);
            if (khoTarget === "kho:hsg11") return t.includes("hsg");
            if (khoTarget === "kho:12") return t.includes("12");
            if (khoTarget === "kho:11") return t.includes("11") && !t.includes("hsg");
            if (khoTarget === "kho:10") return t.includes("10");
            return false;
        }) || null;
    }

    function getUploadButtonElement() {
        return (
            document.getElementById("btn-qbank-upload-json") ||
            document.querySelector('#qbank-col-mid button[onclick*="triggerQbankUpload"]') ||
            document.querySelector('#modal-qbank-creator button[onclick*="triggerQbankUpload"]') ||
            Array.from(document.querySelectorAll("#modal-qbank-creator button")).find((b) =>
                normalizeText(b.textContent).includes("upload file json")
            ) ||
            null
        );
    }

    function closeAnyUploadDropdownMenu() {
        document.querySelectorAll(".qbank-upload-menu.show").forEach((m) => m.classList.remove("show"));
        const uploadBtn = getUploadButtonElement();
        if (uploadBtn) uploadBtn.classList.remove("is-open");
    }

    function findDirectFileInput(container) {
        if (!container) return null;
        if (container.tagName === "INPUT" && container.type === "file") return container;
        const inner = container.querySelector('input[type="file"]');
        if (inner) return inner;
        if (container.tagName === "LABEL" && container.htmlFor) {
            const linked = document.getElementById(container.htmlFor);
            if (linked && linked.type === "file") return linked;
        }
        return null;
    }

    function feedFileToInput(inputEl, dt) {
        if (!inputEl) return false;
        try {
            inputEl.files = dt.files;
            inputEl.dispatchEvent(new Event("change", { bubbles: true }));
            return true;
        } catch (err) {
            console.error("[AutoPDF Bridge] feedFileToInput error:", err);
            return false;
        }
    }

    async function dispatchFileIntoQbankKho(khoTarget, fileName, fileContent) {
        const file = new File([fileContent], fileName || "de_co_anh.json", { type: "application/json" });

        // Ưu tiên nạp trực tiếp qua API chuẩn của qbank-tree-questions.js (nhanh, chuẩn xác, không phụ thuộc UI click)
        if (typeof window.importFilesIntoPendingKho === "function") {
            try {
                const khoId = mapKhoTargetToKhoId(khoTarget);
                await window.importFilesIntoPendingKho([file], khoId);
                return { ok: true, diag: `direct:${khoId}` };
            } catch (directErr) {
                console.warn("[AutoPDF Bridge] Direct import fallback:", directErr);
            }
        }

        const dt = new DataTransfer();
        dt.items.add(file);

        const origInputClick = HTMLInputElement.prototype.click;
        const origHtmlClick = HTMLElement.prototype.click;
        let intercepted = false;
        let restoreTimer = null;

        const restore = () => {
            if (HTMLInputElement.prototype.click !== origInputClick) {
                HTMLInputElement.prototype.click = origInputClick;
            }
            if (HTMLElement.prototype.click !== origHtmlClick) {
                HTMLElement.prototype.click = origHtmlClick;
            }
            if (restoreTimer) {
                clearTimeout(restoreTimer);
                restoreTimer = null;
            }
        };

        const handleFileClickTrap = function () {
            if (!intercepted && this instanceof HTMLInputElement && this.type === "file") {
                intercepted = true;
                const targetInput = this;
                restore();
                setTimeout(() => feedFileToInput(targetInput, dt), 25);
                return true;
            }
            return false;
        };

        HTMLInputElement.prototype.click = function () {
            if (handleFileClickTrap.call(this)) return;
            return origInputClick.apply(this, arguments);
        };
        HTMLElement.prototype.click = function () {
            if (handleFileClickTrap.call(this)) return;
            return origHtmlClick.apply(this, arguments);
        };

        restoreTimer = setTimeout(restore, 3000);

        const uploadBtn = getUploadButtonElement();
        let items = Array.from(document.querySelectorAll(".qbank-upload-menu .qbank-upload-menu-item, .qbank-upload-menu-item"));
        let menuItem = matchKhoElement(items, khoTarget);

        if (!menuItem) {
            if (uploadBtn) {
                origHtmlClick.call(uploadBtn);
            } else if (typeof window.triggerQbankUpload === "function") {
                window.triggerQbankUpload();
            }
            for (let t = 0; t < 4 && !intercepted && !menuItem; t++) {
                await new Promise((r) => setTimeout(r, 70));
                items = Array.from(document.querySelectorAll(".qbank-upload-menu .qbank-upload-menu-item, .qbank-upload-menu-item"));
                menuItem = matchKhoElement(items, khoTarget);
            }
        }

        if (!menuItem && !intercepted) {
            const khoCards = Array.from(document.querySelectorAll(".qbank-kho-folder-card"));
            menuItem = matchKhoElement(khoCards, khoTarget);
        }

        if (menuItem && !intercepted) {
            const directMenuInput = findDirectFileInput(menuItem);
            if (directMenuInput) {
                intercepted = feedFileToInput(directMenuInput, dt);
            } else {
                origHtmlClick.call(menuItem);
            }
            closeAnyUploadDropdownMenu();
            for (let i = 0; i < 6 && !intercepted; i++) {
                await new Promise((r) => setTimeout(r, 50));
            }
        }

        const dropzone = document.querySelector("#qbank-questions-list .qbank-kho-dropzone, .qbank-kho-dropzone");
        if (!intercepted && dropzone) {
            const dzInput = findDirectFileInput(dropzone);
            if (dzInput) {
                intercepted = feedFileToInput(dzInput, dt);
            } else {
                origHtmlClick.call(dropzone);
                for (let i = 0; i < 5 && !intercepted; i++) {
                    await new Promise((r) => setTimeout(r, 50));
                }
            }

            if (!intercepted) {
                const beforeCount = document.querySelectorAll("#qbank-questions-list .qbank-pending-exam-card, #qbank-questions-list .qbank-q-card").length;
                try {
                    const dropEvt = new Event("drop", { bubbles: true, cancelable: true });
                    Object.defineProperty(dropEvt, "dataTransfer", { value: dt });
                    dropzone.dispatchEvent(dropEvt);
                    await new Promise((r) => setTimeout(r, 300));
                    const afterCount = document.querySelectorAll("#qbank-questions-list .qbank-pending-exam-card, #qbank-questions-list .qbank-q-card").length;
                    const toastShown = Boolean(document.querySelector("#qbank-toast.show"));
                    if (afterCount > beforeCount || toastShown) {
                        intercepted = true;
                    }
                } catch (eDrop) {
                    console.warn("[AutoPDF Bridge] Drop fallback warning:", eDrop);
                }
            }
        }

        const creatorInputs = Array.from(document.querySelectorAll('#modal-qbank-creator input[type="file"]')).filter((inp) => {
            if (inp.closest("#modal-qbank-restore")) return false;
            const acc = (inp.getAttribute("accept") || "").toLowerCase();
            return !acc.includes("image") && (acc.includes("json") || acc.includes(".js") || acc === "*/*" || acc === "");
        });
        if (!intercepted && creatorInputs.length > 0) {
            intercepted = feedFileToInput(creatorInputs[0], dt);
        }

        restore();
        closeAnyUploadDropdownMenu();
        return {
            ok: intercepted,
            diag: `btn=${Boolean(uploadBtn)}, menu=${items.length}, hit=${Boolean(menuItem)}, dz=${Boolean(dropzone)}, inp=${creatorInputs.length}`
        };
    }

    window.addEventListener("message", async (event) => {
        const msg = event && event.data;
        if (!msg || typeof msg !== "object") return;

        if (msg.type === "QBANK_AUTOPDF_IMPORT_TO_KHO") {
            const res = await dispatchFileIntoQbankKho(msg.khoTarget, msg.fileName, msg.fileContent);
            const label = msg.khoLabel || msg.khoTarget;

            if (event.source && typeof event.source.postMessage === "function") {
                event.source.postMessage({
                    type: "QBANK_AUTOPDF_IMPORT_ACK",
                    ok: res.ok,
                    message: res.ok
                        ? `Đã nạp đề có ảnh thật & bảng đẹp vào ${label} thành công!`
                        : `Chưa nạp được tự động vào ${label} (${res.diag}). Hãy bấm [Tải .js (có link ảnh)] để nạp thủ công.`
                }, "*");
            }

            if (res.ok) {
                setTimeout(() => {
                    window.closeAutoPdfModal();
                    window.closePdfWordJsonModal();
                }, 500);
                if (typeof window.showQbankToast === "function") {
                    window.showQbankToast(`🎉 Đã nạp đề có ảnh & bảng đẹp vào ${label}!`, "success");
                }
            }
        } else if (msg.type === "QBANK_AUTOPDF_PUBLISHED_CLASS") {
            if (typeof window.loadCustomLinks === "function") {
                try { window.loadCustomLinks(); } catch (e) {}
            }
            if (typeof window.showQbankToast === "function") {
                window.showQbankToast(`🚀 Đã đăng đề "${msg.title || ""}" lên lớp [${msg.category}]!`, "success");
            }
        } else if (msg.type === "PDFWORD_MODE_CHANGED") {
            currentPdfWordMode = msg.mode === "word" ? "word" : "pdf";
            const iframe = document.getElementById("pdf-word-json-iframe");
            if (iframe) iframe.dataset.mode = currentPdfWordMode;
            updatePdfWordHeaderByMode(currentPdfWordMode);
        }
    });

    window.addEventListener("keydown", (e) => {
        if (e.key === "Escape") {
            window.closeUpFileHasImageMenu();
            const modal1 = document.getElementById("modal-auto-pdf-uploader");
            if (modal1 && modal1.style.display === "flex") {
                window.closeAutoPdfModal();
            }
            const modal2 = document.getElementById("modal-pdf-word-json-uploader");
            if (modal2 && modal2.style.display === "flex") {
                window.closePdfWordJsonModal();
            }
        }
    });

    function installOpenCreatorPendingHook() {
        if (typeof window.openQbankCreatorModal === "function" && !window.openQbankCreatorModal._autoPdfHooked) {
            const origOpenCreator = window.openQbankCreatorModal;
            const wrapped = function () {
                const res = origOpenCreator.apply(this, arguments);
                try {
                    const raw = localStorage.getItem("pending_autopdf_qbank_import");
                    if (raw) {
                        const data = JSON.parse(raw);
                        if (data && data.savedAt && (Date.now() - data.savedAt < 15 * 60 * 1000)) {
                            localStorage.removeItem("pending_autopdf_qbank_import");
                            setTimeout(async () => {
                                if (confirm(`📦 Phát hiện đề vừa xử lý ảnh:\n"${data.fileName}"\n\nThầy có muốn nạp thẳng vào [${data.khoLabel || data.khoTarget}] ngay không?`)) {
                                    await dispatchFileIntoQbankKho(data.khoTarget, data.fileName, data.fileContent);
                                }
                            }, 350);
                        } else {
                            localStorage.removeItem("pending_autopdf_qbank_import");
                        }
                    }
                } catch (e) {}
                return res;
            };
            wrapped._autoPdfHooked = true;
            window.openQbankCreatorModal = wrapped;
        }
    }

    if (document.readyState === "complete") {
        installOpenCreatorPendingHook();
    } else {
        window.addEventListener("load", installOpenCreatorPendingHook);
    }
})();
