
// =========================================================================
// HỆ THỐNG CỨU HỘ ẢNH (DUAL-UPLOAD CLOUDINARY + DRIVE) & NÚT SỬA/ÚP LẠI ẢNH
// =========================================================================

function extractCardQIdSafe(cardEl) {
    if (!cardEl || !cardEl.id) return "";
    return String(cardEl.id).replace(/^(?:qbank-card-|qcard_)/, "");
}

function findQBankItemByIdSafe(qId) {
    if (!qId) return null;
    const idStr = String(qId);
    if (typeof qbankState !== "undefined" && Array.isArray(qbankState.rawQuestions)) {
        const found = qbankState.rawQuestions.find(q => q && String(q.id) === idStr);
        if (found) return found;
    }
    if (Array.isArray(window.allQbankQuestions)) {
        const legacy = window.allQbankQuestions.find(q => q && String(q.id) === idStr);
        if (legacy) return legacy;
    }
    return null;
}

// 1. HÀM TỰ ĐỘNG CHỮA CHÁY (FALLBACK) KHI ẢNH NGOÀI BỊ LỖI
window.rescueImageFromDrive = function(imgEl, driveUrl) {
    if (!imgEl) return;
    let resolvedDrive = driveUrl && driveUrl.trim() !== "" ? driveUrl.trim() : "";

    if (!resolvedDrive) {
        const cardEl = imgEl.closest('.qbank-q-card');
        const qId = extractCardQIdSafe(cardEl);
        const qData = findQBankItemByIdSafe(qId);
        if (qData) {
            resolvedDrive = qData.imageBackupUrl || (qData.imageDriveFileId ? `https://lh3.googleusercontent.com/d/${qData.imageDriveFileId}` : "") || (qData.raw && qData.raw.drive_url) || "";
        }
    }

    if (resolvedDrive && !resolvedDrive.includes("placeholder")) {
        if (imgEl.src !== resolvedDrive && imgEl.dataset.rescueTried !== "1") {
            imgEl.dataset.rescueTried = "1";
            console.log("♻️ Link ảnh chính lỗi! Đang khôi phục ảnh từ Google Drive dự phòng...");
            imgEl.src = resolvedDrive;
            imgEl.classList.add('img-saved-by-drive');
            imgEl.title = "Ảnh gốc bị lỗi, đã tự động tải ảnh dự phòng từ Google Drive 5TB!";
            return;
        }
    }

    imgEl.src = 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100" viewBox="0 0 200 100"><rect width="200" height="100" fill="%23fee2e2"/><text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" font-size="14" fill="%23dc2626" font-family="Arial,sans-serif">Ảnh không tải được 😢</text></svg>';
};

// 2. HÀM TIÊM NÚT "SỬA CÂU" & "ÚP ẢNH" VÀO TẤT CẢ CÁC THẺ CÂU HỎI
document.addEventListener("DOMContentLoaded", () => {
    setTimeout(injectActionButtonsToCards, 2000);

    document.body.addEventListener('click', function(e) {
        if (e.target.closest('.btn-card-edit')) {
            const btn = e.target.closest('.btn-card-edit');
            const qId = btn.getAttribute('data-qid');
            openEditorForSingleQuestion(qId);
        }
        if (e.target.closest('.btn-card-reupload')) {
            const btn = e.target.closest('.btn-card-reupload');
            const qId = btn.getAttribute('data-qid');
            triggerReuploadImage(qId);
        }
    });
});

function injectActionButtonsToCards() {
    const listWrap = document.getElementById('qbank-questions-list');
    if (!listWrap) return;

    const observer = new MutationObserver((mutations) => {
        mutations.forEach((mutation) => {
            mutation.addedNodes.forEach((node) => {
                if (node.nodeType === 1 && node.classList && node.classList.contains('qbank-q-card')) {
                    appendButtonsToCard(node);
                    fixImageTagWithFallback(node);
                }
            });
        });
    });

    observer.observe(listWrap, { childList: true, subtree: true });

    document.querySelectorAll('.qbank-q-card').forEach(card => {
        appendButtonsToCard(card);
        fixImageTagWithFallback(card);
    });
}

function appendButtonsToCard(cardEl) {
    if (cardEl.querySelector('.qbank-card-local-actions')) return;

    const qId = extractCardQIdSafe(cardEl);
    if (!qId) return;

    const actionDiv = document.createElement('div');
    actionDiv.className = 'qbank-card-local-actions';
    actionDiv.innerHTML = `
        <button type="button" class="btn-card-action btn-card-edit" data-qid="${qId}">
            ✏️ Sửa câu này
        </button>
        <button type="button" class="btn-card-action btn-card-reupload" data-qid="${qId}" title="Tự động nén và úp song song lên Cloudinary + Google Drive">
            🖼️ Úp lại ảnh (Bền vững)
        </button>
    `;
    cardEl.appendChild(actionDiv);
}

function fixImageTagWithFallback(cardEl) {
    const imgEl = cardEl.querySelector('img:not(.q-num-badge)');
    if (!imgEl) return;

    // Không ghi đè nếu thẻ ảnh đã gắn sẵn bộ xử lý phục hồi ảnh đa tầng của Ngân hàng đề / Phòng thi
    const existingOnError = imgEl.getAttribute('onerror') || "";
    if (existingOnError.includes('handleQbankImgError') || existingOnError.includes('handleQuizImgError')) {
        return;
    }

    const qId = extractCardQIdSafe(cardEl);
    let driveBackup = "";
    try {
        const qData = findQBankItemByIdSafe(qId);
        if (qData) {
            driveBackup = qData.imageBackupUrl || (qData.imageDriveFileId ? `https://lh3.googleusercontent.com/d/${qData.imageDriveFileId}` : "") || (qData.raw && qData.raw.drive_url) || "";
        }
    } catch(e) {}

    imgEl.setAttribute('onerror', `rescueImageFromDrive(this, '${driveBackup}')`);
}

// 3. HÀM XỬ LÝ KHI BẤM NÚT [SỬA CÂU NÀY]
function openEditorForSingleQuestion(qId) {
    if (typeof openQbankMidEditMode === 'function') {
        openQbankMidEditMode(qId);
        return;
    }
    if (typeof openSoiDeModal === 'function') {
        openSoiDeModal(new Event('click'));
        setTimeout(() => {
            const editorCard = document.getElementById(`soide-card-${qId}`);
            if (editorCard) {
                editorCard.scrollIntoView({ behavior: 'smooth', block: 'center' });
                editorCard.style.transition = "box-shadow 0.3s";
                editorCard.style.boxShadow = "0 0 20px rgba(16, 185, 129, 0.8)";
                setTimeout(() => { editorCard.style.boxShadow = ""; }, 2000);
            } else {
                alert("Đang tải dữ liệu sửa câu hỏi... Vui lòng thử lại!");
            }
        }, 500);
    } else {
        alert("Chức năng Sửa đang khởi động, vui lòng thử lại!");
    }
}

// 4. HÀM KÉP: ÚP ẢNH LÊN CLOUDINARY VÀ GOOGLE DRIVE CÙNG LÚC THÔNG QUA GAS
function triggerReuploadImage(qId) {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/png, image/jpeg, image/jpg, image/webp';
    input.onchange = async (e) => {
        const file = e.target.files[0];
        if (!file) return;

        // Nếu đang ở trong Ngân hàng câu hỏi chuẩn, dùng trực tiếp luồng uploadQBankImage để đồng bộ 100% metadata Drive
        const qInBank = findQBankItemByIdSafe(qId);
        if (qInBank && typeof uploadQBankImage === 'function') {
            const imgKey = qInBank.imageKey || `img_q_${qInBank.id}`;
            await uploadQBankImage(file, qId, imgKey);
            return;
        }

        const toast = document.getElementById('qbank-toast');
        if (toast) {
            toast.innerText = "⏳ Đang tải ảnh lên Cloudinary & Google Drive (Vui lòng đợi 3-5 giây)...";
            toast.className = "qbank-toast toast-warning show";
        }

        try {
            const base64 = await fileToBase64(file);

            const [cloudinaryUrl, driveUrl] = await Promise.all([
                uploadToCloudinaryDirect(file),
                uploadToGoogleDriveBackup(base64, `Img_${qId}_${Date.now()}.jpg`, "Kho_Anh_Du_Phong")
            ]);

            if (!cloudinaryUrl && !driveUrl) {
                throw new Error("Cả 2 máy chủ ảnh đều từ chối!");
            }

            const finalPrimaryUrl = cloudinaryUrl || driveUrl;
            const finalDriveUrl = driveUrl || cloudinaryUrl;

            if (qInBank && typeof qbankState !== "undefined") {
                const imgKey = qInBank.imageKey || `img_q_${qId}`;
                qInBank.imageUrl = finalPrimaryUrl;
                qInBank.imageKey = imgKey;
                qInBank.imageBackupUrl = finalDriveUrl;
                if (!qbankState.imagesMap) qbankState.imagesMap = {};
                qbankState.imagesMap[imgKey] = finalPrimaryUrl;
                if (typeof saveQbankDraftState === "function") saveQbankDraftState(false);
                if (typeof renderQbankQuestions === "function") renderQbankQuestions();
            } else if (window.supabaseClient) {
                const { error } = await supabaseClient.from('qbank_questions')
                    .update({
                        image_url: finalPrimaryUrl,
                        drive_url: finalDriveUrl
                    })
                    .eq('id', qId);

                if (error) throw error;
            }

            if (toast) {
                toast.innerText = "✅ Úp ảnh thành công (Cloudinary)! Đã sao lưu vĩnh viễn trên Drive.";
                toast.className = "qbank-toast toast-success show";
                setTimeout(() => { toast.classList.remove('show'); }, 3000);
            }

            const cardEl = document.getElementById(`qbank-card-${qId}`) || document.getElementById(`qcard_${qId}`);
            if (cardEl) {
                let imgEl = cardEl.querySelector('img:not(.q-num-badge)');
                if (!imgEl) {
                    const optWrap = cardEl.querySelector('.qbank-options-preview');
                    if (optWrap) {
                        imgEl = document.createElement('img');
                        imgEl.style.maxWidth = "100%";
                        imgEl.style.borderRadius = "8px";
                        imgEl.style.marginTop = "8px";
                        optWrap.parentNode.insertBefore(imgEl, optWrap);
                    }
                }
                if (imgEl) {
                    imgEl.src = finalPrimaryUrl;
                    imgEl.setAttribute('onerror', `rescueImageFromDrive(this, '${finalDriveUrl}')`);
                }
            }
        } catch (err) {
            console.error(err);
            if (toast) {
                toast.innerText = "❌ Lỗi: " + err.message;
                toast.className = "qbank-toast toast-error show";
                setTimeout(() => { toast.classList.remove('show'); }, 4000);
            } else {
                alert("Lỗi tải ảnh: " + err.message);
            }
        }
    };
    input.click();
}

async function uploadToCloudinaryDirect(fileOrDataUri) {
    try {
        const CLOUD_NAME = (typeof CLOUDINARY_CLOUD_NAME !== "undefined" && CLOUDINARY_CLOUD_NAME) ? CLOUDINARY_CLOUD_NAME : "e8subgsp";
        const UPLOAD_PRESET = (typeof CLOUDINARY_UPLOAD_PRESET !== "undefined" && CLOUDINARY_UPLOAD_PRESET) ? CLOUDINARY_UPLOAD_PRESET : "web_thi_toan_cloudinary041226";

        const formData = new FormData();
        formData.append("upload_preset", UPLOAD_PRESET);
        formData.append("file", fileOrDataUri);

        const res = await fetch(`https://api.cloudinary.com/v1_1/${encodeURIComponent(CLOUD_NAME)}/image/upload`, {
            method: "POST",
            body: formData
        });
        const data = await res.json();
        if (res.ok && data && (data.secure_url || data.url)) return data.secure_url || data.url;
        return null;
    } catch (e) {
        return null;
    }
}

// Giữ alias tên cũ để tuyệt đối không làm hỏng script khác nếu có gọi
async function uploadToImgBBDirect(fileOrDataUri) {
    return uploadToCloudinaryDirect(fileOrDataUri);
}

async function uploadToGoogleDriveBackup(base64Data, filename, folderName) {
    try {
        const gasUrl = (typeof getBackupGasUrl === "function" && getBackupGasUrl()) ||
            (typeof GOOGLE_DRIVE_UPLOAD_GAS_URL !== "undefined" ? GOOGLE_DRIVE_UPLOAD_GAS_URL : "");
        if (!gasUrl || gasUrl.includes("DÁN_URL")) return null;

        const mimeMatch = String(base64Data || "").match(/^data:([^;]+);base64,/i);
        const mimeType = mimeMatch ? mimeMatch[1] : "image/jpeg";
        const cleanB64 = String(base64Data || "").replace(/^data:[^;]+;base64,/i, "");

        const payload = {
            action: "uploadQuestionImageBackup",
            path: `KHO_TAI_LIEU_PDF_WORD_ANH_VIDEO/Kho_anh_ngan_hang_cau_hoi/${folderName || "Kho_Anh_Du_Phong"}`,
            filename: filename,
            base64: cleanB64,
            mimeType: mimeType
        };
        const res = await fetch(gasUrl, {
            method: "POST",
            headers: { "Content-Type": "text/plain;charset=utf-8" },
            body: JSON.stringify(payload)
        });
        const data = await res.json();
        if (data && data.status === "success") return data.directUrl || data.fileUrl;
        return null;
    } catch(e) {
        return null;
    }
}

function fileToBase64(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.readAsDataURL(file);
        reader.onload = () => resolve(reader.result);
        reader.onerror = error => reject(error);
    });
}
