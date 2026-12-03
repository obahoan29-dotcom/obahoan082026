// =============================================================================
// FILE: qbank-auto-pdf-bridge.js
// CẦU NỐI GIỮA MODAL HỆ THỐNG BIÊN SOẠN & AUTO PDF UPLOADER (KHÔNG ĐỤNG FILE CŨ)
// =============================================================================

(function () {
    function detectActiveQbankKhoTarget() {
        try {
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

    window.openAutoPdfModal = function (e) {
        if (e && typeof e.stopPropagation === "function") e.stopPropagation();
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

    function normalizeText(str) {
        return String(str || "")
            .toLowerCase()
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .replace(/đ/g, "d");
    }

    function findQbankUploadMenuItem(khoTarget) {
        let items = Array.from(document.querySelectorAll(".qbank-upload-menu .qbank-upload-menu-item"));
        if (items.length === 0) {
            const uploadBtn = document.getElementById("btn-qbank-upload-json");
            if (uploadBtn) {
                uploadBtn.click();
                items = Array.from(document.querySelectorAll(".qbank-upload-menu .qbank-upload-menu-item"));
                const menu = document.querySelector(".qbank-upload-menu");
                if (menu) menu.classList.remove("show");
                uploadBtn.classList.remove("is-open");
            }
        }
        if (items.length === 0) return null;

        return items.find((el) => {
            const t = normalizeText(el.textContent);
            if (khoTarget === "kho:hsg11") return t.includes("hsg");
            if (khoTarget === "kho:12") return t.includes("12");
            if (khoTarget === "kho:11") return t.includes("11") && !t.includes("hsg");
            if (khoTarget === "kho:10") return t.includes("10");
            return false;
        }) || null;
    }

    function dispatchFileIntoQbankKho(khoTarget, fileName, fileContent) {
        const file = new File([fileContent], fileName || "de_co_anh.json", { type: "application/json" });
        const dt = new DataTransfer();
        dt.items.add(file);

        const origClick = HTMLInputElement.prototype.click;
        let intercepted = false;
        let restoreTimer = null;

        const restore = () => {
            if (HTMLInputElement.prototype.click !== origClick) {
                HTMLInputElement.prototype.click = origClick;
            }
            if (restoreTimer) {
                clearTimeout(restoreTimer);
                restoreTimer = null;
            }
        };

        HTMLInputElement.prototype.click = function () {
            if (!intercepted && this && this.type === "file") {
                intercepted = true;
                restore();
                try {
                    this.files = dt.files;
                    this.dispatchEvent(new Event("change", { bubbles: true }));
                } catch (err) {
                    console.error("Bridge file dispatch error:", err);
                }
                return;
            }
            return origClick.apply(this, arguments);
        };

        restoreTimer = setTimeout(restore, 2000);

        const menuItem = findQbankUploadMenuItem(khoTarget);
        if (menuItem) {
            menuItem.click();
            const menu = document.querySelector(".qbank-upload-menu");
            if (menu) menu.classList.remove("show");
            const uploadBtn = document.getElementById("btn-qbank-upload-json");
            if (uploadBtn) uploadBtn.classList.remove("is-open");
            return true;
        }

        if (typeof window.triggerQbankUpload === "function") {
            window.triggerQbankUpload();
            return true;
        }

        restore();
        return false;
    }

    window.addEventListener("message", (event) => {
        const msg = event && event.data;
        if (!msg || typeof msg !== "object") return;

        if (msg.type === "QBANK_AUTOPDF_IMPORT_TO_KHO") {
            const ok = dispatchFileIntoQbankKho(msg.khoTarget, msg.fileName, msg.fileContent);
            const label = msg.khoLabel || msg.khoTarget;

            if (event.source && typeof event.source.postMessage === "function") {
                event.source.postMessage({
                    type: "QBANK_AUTOPDF_IMPORT_ACK",
                    ok,
                    message: ok
                        ? `Đã nạp đề có ảnh thật vào ${label} thành công!`
                        : `Không tìm thấy bộ nạp của ${label}. Hãy tải file .js về rồi chọn thủ công.`
                }, "*");
            }

            if (ok) {
                window.closeAutoPdfModal();
                if (typeof window.showQbankToast === "function") {
                    window.showQbankToast(`🎉 Đã nạp đề có ảnh vào ${label}!`, "success");
                }
            }
        } else if (msg.type === "QBANK_AUTOPDF_PUBLISHED_CLASS") {
            if (typeof window.loadCustomLinks === "function") {
                try { window.loadCustomLinks(); } catch (e) {}
            }
            if (typeof window.showQbankToast === "function") {
                window.showQbankToast(`🚀 Đã đăng đề "${msg.title || ""}" lên lớp [${msg.category}]!`, "success");
            }
        }
    });

    window.addEventListener("keydown", (e) => {
        if (e.key === "Escape") {
            const modal = document.getElementById("modal-auto-pdf-uploader");
            if (modal && modal.style.display === "flex") {
                window.closeAutoPdfModal();
            }
        }
    });

    // Hỗ trợ tự nạp nếu trước đó Thầy dùng trang Auto PDF rời ngoài tab
    window.addEventListener("load", () => {
        if (typeof window.openQbankCreatorModal === "function") {
            const origOpenCreator = window.openQbankCreatorModal;
            window.openQbankCreatorModal = function () {
                const res = origOpenCreator.apply(this, arguments);
                try {
                    const raw = localStorage.getItem("pending_autopdf_qbank_import");
                    if (raw) {
                        const data = JSON.parse(raw);
                        if (data && data.savedAt && (Date.now() - data.savedAt < 15 * 60 * 1000)) {
                            localStorage.removeItem("pending_autopdf_qbank_import");
                            setTimeout(() => {
                                if (confirm(`📦 Phát hiện đề vừa xử lý ảnh từ Auto PDF:\n"${data.fileName}"\n\nThầy có muốn nạp thẳng vào [${data.khoLabel || data.khoTarget}] ngay không?`)) {
                                    dispatchFileIntoQbankKho(data.khoTarget, data.fileName, data.fileContent);
                                }
                            }, 350);
                        } else {
                            localStorage.removeItem("pending_autopdf_qbank_import");
                        }
                    }
                } catch (e) {}
                return res;
            };
        }
    });
})();