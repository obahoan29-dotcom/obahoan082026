// =============================================================================
// FILE: qbank-auto-pdf-bridge.js
// CẦU NỐI GIỮA MODAL HỆ THỐNG BIÊN SOẠN & AUTO PDF UPLOADER (XÁC NHẬN THẬT 100%)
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

    function matchKhoMenuElement(items, khoTarget) {
        return items.find((el) => {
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
            document.querySelector('#modal-qbank-creator button[onclick*="triggerQbankUpload"]')
        );
    }

    function closeAnyUploadDropdownMenu() {
        document.querySelectorAll(".qbank-upload-menu.show").forEach((m) => m.classList.remove("show"));
        const uploadBtn = getUploadButtonElement();
        if (uploadBtn) uploadBtn.classList.remove("is-open");
    }

    async function dispatchFileIntoQbankKho(khoTarget, fileName, fileContent) {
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
                const targetInput = this;
                restore();
                setTimeout(() => {
                    try {
                        targetInput.files = dt.files;
                        targetInput.dispatchEvent(new Event("change", { bubbles: true }));
                    } catch (err) {
                        console.error("[AutoPDF Bridge] Lỗi gán file vào input:", err);
                    }
                }, 25);
                return;
            }
            return origClick.apply(this, arguments);
        };

        restoreTimer = setTimeout(restore, 2200);

        // Bước 1: Tìm các mục Kho trong menu của nút Upload file JSON đề
        let items = Array.from(document.querySelectorAll(".qbank-upload-menu .qbank-upload-menu-item, .qbank-upload-menu-item"));
        let menuItem = matchKhoMenuElement(items, khoTarget);

        // Bước 2: Nếu menu chưa được tạo/mở, bấm nút Upload file JSON đề để dựng menu
        if (!menuItem) {
            const uploadBtn = getUploadButtonElement();
            if (uploadBtn) {
                uploadBtn.click();
            } else if (typeof window.triggerQbankUpload === "function") {
                window.triggerQbankUpload();
            }
            await new Promise((r) => setTimeout(r, 90));

            if (!intercepted) {
                items = Array.from(document.querySelectorAll(".qbank-upload-menu .qbank-upload-menu-item, .qbank-upload-menu-item"));
                menuItem = matchKhoMenuElement(items, khoTarget);
            }
        }

        // Bước 3: Bấm đúng mục Kho lớp 10 / 11 / 12 / HSG11 chờ xếp
        if (menuItem && !intercepted) {
            menuItem.click();
            closeAnyUploadDropdownMenu();
        }

        // Bước 4: Đợi tối đa 450ms xem input[type=file].click() có thực sự được gọi chưa
        for (let i = 0; i < 9; i++) {
            if (intercepted) break;
            await new Promise((r) => setTimeout(r, 50));
        }

        restore();
        closeAnyUploadDropdownMenu();
        return intercepted;
    }

    window.addEventListener("message", async (event) => {
        const msg = event && event.data;
        if (!msg || typeof msg !== "object") return;

        if (msg.type === "QBANK_AUTOPDF_IMPORT_TO_KHO") {
            const ok = await dispatchFileIntoQbankKho(msg.khoTarget, msg.fileName, msg.fileContent);
            const label = msg.khoLabel || msg.khoTarget;

            if (event.source && typeof event.source.postMessage === "function") {
                event.source.postMessage({
                    type: "QBANK_AUTOPDF_IMPORT_ACK",
                    ok,
                    message: ok
                        ? `Đã nạp đề có ảnh thật vào ${label} thành công!`
                        : `Không mở được hộp nạp file tự động của ${label}. Hãy bấm [Tải .js (có link ảnh)] rồi nạp thủ công vào Kho.`
                }, "*");
            }

            if (ok) {
                setTimeout(() => window.closeAutoPdfModal(), 500);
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
                            setTimeout(async () => {
                                if (confirm(`📦 Phát hiện đề vừa xử lý ảnh từ Auto PDF:\n"${data.fileName}"\n\nThầy có muốn nạp thẳng vào [${data.khoLabel || data.khoTarget}] ngay không?`)) {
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
        }
    });
})();
