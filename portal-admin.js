// =========================================================
// FILE: portal-admin.js (BẢN FIX TRIỆT ĐỂ: BẢO LƯU ĐÁP ÁN, PHÂN LOẠI CHUẨN 4 PHẦN,
// ĐỒNG BỘ ẢNH KHI UPLOAD & NHÂN BẢN ĐỘC LẬP 100% BẢO LƯU MỌI CẤU HÌNH SANG LỚP KHÁC)
// =========================================================

let currentEditingTimeQuizId = null;
let currentEditingTimeItemId = null;
let currentEditingTimeCategoryId = null;
let currentEditingTimeMode = null;

function getPortalAdminClient() {
    if (typeof getSupabaseClient === 'function') {
        const c = getSupabaseClient();
        if (c) return c;
    }
    return (typeof supabaseClient !== 'undefined') ? supabaseClient : null;
}

function clearLocalExamQuizCache(quizId) {
    if (!quizId) return;
    try {
        localStorage.removeItem(`exam_quiz_cache_${quizId}`);
    } catch (e) {}
}

function resolveQuizIdFromCardItem(itemId, explicitQuizId = null) {
    if (explicitQuizId && String(explicitQuizId).trim() !== "") return String(explicitQuizId).trim();
    try {
        if (typeof PORTAL_DATA !== "undefined" && PORTAL_DATA) {
            for (const catKey in PORTAL_DATA) {
                const list = PORTAL_DATA[catKey];
                if (Array.isArray(list)) {
                    const found = list.find(x => x && String(x.id) === String(itemId));
                    if (found) {
                        const extracted = (typeof extractQuizIdFromItem === "function") ? extractQuizIdFromItem(found) : null;
                        if (extracted) return extracted;
                    }
                }
            }
        }
    } catch (e) {}
    return String(itemId || "");
}

function updateRedirectUIElements() {
    const toggle = document.getElementById("admin-redirect-toggle");
    const statusTxt = document.getElementById("admin-redirect-status-txt");
    const urlInput = document.getElementById("admin-redirect-url-input");

    const isEnabled = Boolean(SITE_REDIRECT_CONFIG && SITE_REDIRECT_CONFIG.enabled);
    if (toggle) toggle.checked = isEnabled;
    if (statusTxt) {
        statusTxt.innerText = isEnabled ? "BẬT (Đang chuyển hướng)" : "TẮT (Để im web này)";
        statusTxt.style.color = isEnabled ? "#dc2626" : "#64748b";
    }
    if (urlInput) {
        urlInput.value = (SITE_REDIRECT_CONFIG && SITE_REDIRECT_CONFIG.targetUrl) || DEFAULT_BACKUP_WEB_URL;
    }
}

async function handleSiteRedirectToggle(isChecked) {
    const urlInput = document.getElementById("admin-redirect-url-input");
    const targetUrl = (urlInput && urlInput.value.trim()) ? urlInput.value.trim() : DEFAULT_BACKUP_WEB_URL;

    SITE_REDIRECT_CONFIG.enabled = isChecked;
    SITE_REDIRECT_CONFIG.targetUrl = targetUrl;
    updateRedirectUIElements();

    try {
        localStorage.setItem("site_redirect_config", JSON.stringify({
            enabled: isChecked,
            targetUrl: targetUrl,
            updatedAt: Date.now()
        }));
    } catch(e) {}

    try {
        const client = getPortalAdminClient();
        if (client) {
            await client.from('app_key_values').upsert({
                key: 'site_redirect_config',
                value: {
                    enabled: isChecked,
                    targetUrl: targetUrl,
                    updatedAt: Date.now()
                }
            });
        }
        if (isChecked) {
            alert(`⚠️ ĐÃ BẬT TỰ ĐỘNG CHUYỂN HƯỚNG!\n\nToàn bộ học sinh mở web này sẽ tự động chuyển sang:\n👉 ${targetUrl}\n\n(Thầy là Admin nên luôn được giữ lại trang chính này an toàn 100%)`);
        } else {
            alert("✅ ĐÃ TẮT CHUYỂN HƯỚNG!\nHọc sinh sẽ vào và làm bài trên web này bình thường.");
        }
    } catch(err) {
        console.warn("Lỗi lưu Supabase:", err);
    }
}

async function saveSiteRedirectUrl() {
    const urlInput = document.getElementById("admin-redirect-url-input");
    if (!urlInput || !urlInput.value.trim()) return alert("Vui lòng nhập đường dẫn web dự phòng!");
    
    let newUrl = urlInput.value.trim();
    if (!newUrl.startsWith("http://") && !newUrl.startsWith("https://")) {
        newUrl = "https://" + newUrl;
        urlInput.value = newUrl;
    }

    SITE_REDIRECT_CONFIG.targetUrl = newUrl;

    try {
        localStorage.setItem("site_redirect_config", JSON.stringify({
            enabled: SITE_REDIRECT_CONFIG.enabled,
            targetUrl: newUrl,
            updatedAt: Date.now()
        }));
    } catch(e) {}

    try {
        const client = getPortalAdminClient();
        if (client) {
            await client.from('app_key_values').upsert({
                key: 'site_redirect_config',
                value: {
                    enabled: SITE_REDIRECT_CONFIG.enabled,
                    targetUrl: newUrl,
                    updatedAt: Date.now()
                }
            });
        }
        alert("✅ Đã cập nhật địa chỉ web dự phòng thành công!");
    } catch(err) {
        alert("❌ Lỗi lưu: " + err.message);
    }
}

function parseScriptOrJson(content) {
    if (!content) return null;
    let clean = String(content).trim();
    try {
        return JSON.parse(clean);
    } catch(e) {}

    try {
        let scriptText = clean.replace(/^\s*(?:const|let|var)\s+[a-zA-Z0-9_$]+\s*=\s*/, 'return ');
        return new Function(scriptText)();
    } catch(e) {
        clean = clean.replace(/^\s*(?:const|let|var)\s+[a-zA-Z0-9_$]+\s*=\s*/, '').trim();
        clean = clean.replace(/;?(\s*\/\*[\s\S]*?\*\/|\s*\/\/.*)*\s*$/, '').trim();
        if (clean.endsWith(';')) clean = clean.slice(0, -1).trim();
        try {
            return new Function("return (" + clean + ");")();
        } catch(e2) {
            return null;
        }
    }
}

function mergeQuestionsAndAnswers(examObj, answerObj) {
    if (!examObj || !examObj.questions || !answerObj) return examObj;
    const answersMap = answerObj.answers || answerObj.dapan || answerObj;
    const letters = ["A", "B", "C", "D"];

    examObj.questions.forEach((q, idx) => {
        const qKey = String(q.id || (idx + 1));
        const itemAns = answersMap[qKey] || answersMap[q.id];

        if (itemAns !== undefined) {
            if (typeof itemAns === 'object' && itemAns !== null) {
                if (itemAns.correct !== undefined) q.correct = itemAns.correct;
                if (itemAns.correctAnswer !== undefined) q.correctAnswer = itemAns.correctAnswer;
                if (itemAns.explanation !== undefined) q.explanation = itemAns.explanation;
                if (itemAns.statements && q.statements) {
                    q.statements.forEach(st => {
                        if (itemAns.statements[st.id] !== undefined) st.correct = itemAns.statements[st.id];
                    });
                }
            } else {
                if (q.type === 'multiple_choice') {
                    if (typeof itemAns === 'string') {
                        const u = itemAns.trim().toUpperCase();
                        q.correct = letters.indexOf(u) !== -1 ? letters.indexOf(u) : 0;
                    } else {
                        q.correct = itemAns;
                    }
                } else {
                    q.correctAnswer = String(itemAns).trim();
                }
            }
        }
    });
    return examObj;
}

function getSelectedAdminCategories() {
    return Array.from(document.querySelectorAll('input[name="admin-cat-checkbox"]:checked')).map(cb => cb.value);
}

function toggleAllAdminCategories(checkAll) {
    document.querySelectorAll('input[name="admin-cat-checkbox"]').forEach(cb => {
        cb.checked = checkAll;
        const parent = cb.closest('.cat-checkbox-item');
        if (parent) parent.classList.toggle('checked', checkAll);
    });
}

function handleCatCheckboxChange(checkbox) {
    const parent = checkbox.closest('.cat-checkbox-item');
    if (parent) parent.classList.toggle('checked', checkbox.checked);
}

function initAvatarGrid(forceRender = false) {
    const grid = document.getElementById("avatar-grid");
    if (!grid) return;

    if (!selectedAvatarUrl && Array.isArray(PRESET_AVATARS) && PRESET_AVATARS.length > 0) {
        selectedAvatarUrl = PRESET_AVATARS[0];
    }

    const isAdminNow = (typeof isSafeAdminBypass === "function") ? isSafeAdminBypass() : Boolean(isAdminLoggedIn);
    if (!forceRender && !isAdminNow) return;
    if (grid.children.length > 0 && !forceRender) return;

    grid.innerHTML = "";
    const fallbackIconSvg = "data:image/svg+xml;utf8,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' rx='14' fill='%23e0f2fe'/%3E%3Ctext x='32' y='41' font-size='28' text-anchor='middle'%3E%F0%9F%93%98%3C/text%3E%3C/svg%3E";
    PRESET_AVATARS.forEach((url, index) => {
        let img = document.createElement("img");
        img.src = url;
        img.loading = "lazy";
        img.decoding = "async";
        img.alt = `Icon ${index + 1}`;
        img.onerror = function () {
            this.onerror = null;
            this.src = fallbackIconSvg;
        };
        img.className = "avatar-option " + (url === selectedAvatarUrl || (index === 0 && !selectedAvatarUrl) ? "selected" : "");
        img.onclick = () => {
            document.querySelectorAll(".avatar-option").forEach(el => el.classList.remove("selected"));
            img.classList.add("selected");
            selectedAvatarUrl = url;
        };
        grid.appendChild(img);
    });
}

function switchAdminTab(tabName) {
    ['quiz', 'drive', 'doc'].forEach(t => {
        const btn = document.getElementById(`tab-btn-${t}`);
        const content = document.getElementById(`admin-tab-${t}`);
        if (btn) btn.classList.toggle('active', t === tabName);
        if (content) content.style.display = (t === tabName ? 'block' : 'none');
    });
}

function autoFillDriveTitle(fileInput) {
    const titleInput = document.getElementById("admin-drive-title");
    if (fileInput.files.length > 0 && titleInput && !titleInput.value.trim()) {
        titleInput.value = fileInput.files[0].name.replace(/\.[^/.]+$/, "");
    }
}

function readFileAsTextAsync(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = e => resolve(e.target.result);
        reader.onerror = err => reject(err);
        reader.readAsText(file);
    });
}

async function processUpload() {
    const fileInput = document.getElementById("admin-file-upload");
    const answerFileInput = document.getElementById("admin-answer-file-upload");
    const customTitleInput = document.getElementById("admin-quiz-custom-title");
    const categories = getSelectedAdminCategories();
    const btn = document.getElementById("btn-create-quiz");

    if (categories.length === 0) { alert("⚠️ Vui lòng chọn ít nhất 1 lớp để đăng đề!"); return; }
    if (!fileInput || fileInput.files.length === 0) { alert("⚠️ Vui lòng chọn file đề thi!"); return; }

    const client = getPortalAdminClient();
    if (!client) { alert("❌ Chưa kết nối được cơ sở dữ liệu Supabase!"); return; }

    btn.innerText = "⏳ Đang xử lý..."; btn.disabled = true;

    try {
        const qContent = await readFileAsTextAsync(fileInput.files[0]);
        let parsedExam = parseScriptOrJson(qContent);

        if (!parsedExam || !parsedExam.questions) throw new Error("File đề thi không đúng cấu trúc (thiếu trường questions)!");

        if (answerFileInput && answerFileInput.files.length > 0) {
            const aContent = await readFileAsTextAsync(answerFileInput.files[0]);
            let parsedAnswers = parseScriptOrJson(aContent);
            if (parsedAnswers) parsedExam = mergeQuestionsAndAnswers(parsedExam, parsedAnswers);
        }

        const letters = ["A", "B", "C", "D"];
        const imageMap = parsedExam.images || {};

        parsedExam.questions = parsedExam.questions.map((q, idx) => {
            q.id = q.id || (idx + 1);

            if (!q.imageUrl && q.imageKey && imageMap[q.imageKey]) {
                q.imageUrl = String(imageMap[q.imageKey]).trim();
            } else if (!q.imageUrl && imageMap[`img_q_${q.id}`]) {
                q.imageUrl = String(imageMap[`img_q_${q.id}`]).trim();
                q.imageKey = `img_q_${q.id}`;
            }

            if (q.imageUrl && !q.imageKey) {
                q.imageKey = `img_q_${q.id}`;
                imageMap[q.imageKey] = q.imageUrl;
            }

            const explicitPart = parseInt(q.part, 10);
            const isP4 = (explicitPart === 4) ||
                         (q.isPart4 === true) ||
                         (q.type === "essay" || q.type === "essay_answer" || q.type === "part4") ||
                         (explicitPart !== 1 && explicitPart !== 2 && explicitPart !== 3 &&
                          q.type !== "multiple_choice" && q.type !== "true_false" &&
                          /PH[ẦA]N\s*(IV|4)/i.test(String(q.question || "")));

            if (isP4) {
                q.part = 4;
                q.isPart4 = true;
                if (q.type !== "essay" && q.type !== "essay_answer" && q.type !== "part4") {
                    q.type = "short_answer";
                }
                let ans = q.correctAnswer !== undefined ? q.correctAnswer : (q.correct !== undefined ? q.correct : (q.answer !== undefined ? q.answer : "0"));
                q.correctAnswer = String(ans).trim();
            }
            else if (q.type === "multiple_choice" || explicitPart === 1) {
                q.type = "multiple_choice";
                q.part = 1;
                q.isPart4 = false;
                const rawAns = (q.correct !== undefined && q.correct !== null) ? q.correct : ((q.answer !== undefined && q.answer !== null) ? q.answer : q.dapan);
                if (typeof rawAns === "string") {
                    const clean = rawAns.trim().toUpperCase().replace(/[^A-D0-3]/g, "");
                    q.correct = /^[0-3]$/.test(clean) ? parseInt(clean, 10) : (letters.indexOf(clean.charAt(0)) !== -1 ? letters.indexOf(clean.charAt(0)) : 0);
                } else if (typeof rawAns === "number" && rawAns >= 0 && rawAns <= 3) {
                    q.correct = Math.floor(rawAns);
                } else {
                    q.correct = 0;
                }
            }
            else if (q.type === "true_false" || explicitPart === 2) {
                q.type = "true_false";
                q.part = 2;
                q.isPart4 = false;
                if (Array.isArray(q.statements)) {
                    q.statements.forEach(st => {
                        let val = st.correct !== undefined ? st.correct : (st.answer !== undefined ? st.answer : (st.dapan !== undefined ? st.dapan : true));
                        const sv = String(val).trim().toLowerCase();
                        st.correct = (val === true || val === 1 || sv === "đúng" || sv === "dung" || sv === "true" || sv === "1" || sv === "d" || sv === "yes");
                    });
                }
            }
            else {
                q.type = "short_answer";
                q.part = 3;
                q.isPart4 = false;
                let ans = q.correctAnswer !== undefined ? q.correctAnswer : (q.correct !== undefined ? q.correct : (q.answer !== undefined ? q.answer : (q.dapan !== undefined ? q.dapan : "0")));
                q.correctAnswer = String(ans).trim();
            }

            return q;
        });

        parsedExam.images = imageMap;

        const customTitle = customTitleInput ? customTitleInput.value.trim() : "";
        if (customTitle) parsedExam.title = customTitle;
        if (!parsedExam.title) parsedExam.title = fileInput.files[0].name.replace(/\.[^/.]+$/, "");

        const baseTs = Date.now();
        const now = new Date(baseTs);
        const pad = n => String(n).padStart(2, '0');
        const dateStr = `${pad(now.getDate())}/${pad(now.getMonth()+1)}/${now.getFullYear()} - ${pad(now.getHours())}:${pad(now.getMinutes())}`;

        const finalTimeLimitMinutes = parseInt(parsedExam.timeLimitMinutes || parsedExam.time_limit_minutes, 10) || 90;
        const examStartStr = parsedExam.examStartTimeStr || null;
        const examEndStr = parsedExam.examEndTimeStr || null;
        const scoringCfg = parsedExam.scoringConfig || { mode: 'option1' };

        const quizRows = [];
        const linkRows = [];

        categories.forEach((cat, idx) => {
            const classQuizId = (categories.length === 1)
                ? `quiz_${baseTs}`
                : `quiz_${baseTs}_${idx}_${Math.random().toString(36).slice(2, 5)}`;

            quizRows.push({
                id: classQuizId,
                title: parsedExam.title,
                made: parsedExam.maDe || parsedExam.made || "101",
                time_limit_minutes: finalTimeLimitMinutes,
                exam_start_time: examStartStr,
                exam_end_time: examEndStr,
                is_shuffled: true,
                allow_free: true,
                result_mode: "show_all",
                allow_review_original: false,
                show_online_count: true,
                allow_export_exam: false,
                scoring_config: scoringCfg,
                images: parsedExam.images || {},
                questions: parsedExam.questions
            });

            linkRows.push({
                id: classQuizId,
                category_id: cat,
                title: parsedExam.title,
                date: dateStr,
                url: `./thi.html?id=${classQuizId}&cat=${encodeURIComponent(cat)}`,
                badge_text: "HOT",
                is_hot: true,
                is_doc: false,
                avatar: selectedAvatarUrl,
                timestamp: baseTs + idx,
                is_shuffled: true,
                allow_free: true,
                result_mode: "show_all",
                allow_review_original: false,
                show_online_count: true,
                allow_export_exam: false,
                time_limit_minutes: finalTimeLimitMinutes,
                exam_start_time_str: examStartStr,
                exam_end_time_str: examEndStr,
                scoring_config: scoringCfg
            });
        });

        const { error: qErr } = await client.from('quizzes').insert(quizRows);
        if (qErr) throw qErr;

        const { error: lErr } = await client.from('custom_links').insert(linkRows);
        if (lErr) throw lErr;

        alert(`✨ Đăng đề thi "${parsedExam.title}" (${finalTimeLimitMinutes} phút) thành công!\nToàn bộ hình ảnh và đáp án đã được chuẩn hóa, lưu trữ an toàn và độc lập cho từng lớp.`);
        window.location.reload(); 
    } catch (err) { 
        alert("❌ Lỗi: " + err.message); 
    } finally { 
        btn.innerText = "✨ Đăng đề thi"; btn.disabled = false; 
    }
}

async function processUploadToGoogleDrive() {
    const fileInput = document.getElementById("admin-drive-file");
    const titleInput = document.getElementById("admin-drive-title");
    const categories = getSelectedAdminCategories();
    const btn = document.getElementById("btn-upload-drive");
    const statusBox = document.getElementById("drive-upload-status");

    if (categories.length === 0) { alert("⚠️ Vui lòng tích chọn ít nhất 1 lớp / chuyên mục để đăng tài liệu!"); return; }
    if (!fileInput || fileInput.files.length === 0) { alert("⚠️ Vui lòng chọn file PDF, Word hoặc Ảnh trên máy tính!"); return; }
    if (!GOOGLE_DRIVE_UPLOAD_GAS_URL || GOOGLE_DRIVE_UPLOAD_GAS_URL.includes("DÁN_URL")) {
        alert("⚠️ Bạn chưa cấu hình GOOGLE_DRIVE_UPLOAD_GAS_URL trong file app-config.js!"); return;
    }

    const client = getPortalAdminClient();
    if (!client) { alert("❌ Chưa kết nối được cơ sở dữ liệu Supabase!"); return; }

    const file = fileInput.files[0];
    if (file.size > 25 * 1024 * 1024) { alert("⚠️ Dung lượng file quá lớn (> 25MB)!"); return; }

    let finalTitle = (titleInput && titleInput.value.trim()) ? titleInput.value.trim() : file.name;
    btn.disabled = true; btn.innerText = "⏳ Đang chuyển đổi...";
    if (statusBox) { statusBox.style.display = "block"; statusBox.innerText = `⏳ Đang đọc file "${file.name}"...`; }

    try {
        const reader = new FileReader();
        reader.onload = async function(e) {
            try {
                let rawResult = e.target.result || "";
                let base64Data = rawResult.includes("base64,") ? rawResult.split("base64,")[1] : rawResult.split(",")[1];
                btn.innerText = "🚀 Đang tải lên Drive...";

                let mimeType = file.type || "application/octet-stream";
                let firstCatName = (typeof getCategoryDisplayName === 'function') 
                    ? getCategoryDisplayName(categories[0]) 
                    : categories[0];

                const payload = { 
                    action: "uploadFile",
                    filename: file.name, 
                    mimeType: mimeType, 
                    base64: base64Data,
                    folderName: firstCatName,
                    className: firstCatName
                };

                const res = await fetch(GOOGLE_DRIVE_UPLOAD_GAS_URL, {
                    method: 'POST',
                    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                    body: JSON.stringify(payload)
                });

                const result = await res.json();
                if (result.status === "success" && result.fileUrl) {
                    const docId = "doc_" + Date.now();
                    const now = new Date();
                    const pad = n => String(n).padStart(2, '0');
                    const dateStr = `${pad(now.getDate())}/${pad(now.getMonth()+1)}/${now.getFullYear()} - ${pad(now.getHours())}:${pad(now.getMinutes())}`;
                    
                    const saveTasks = categories.map(cat => ({
                        id: docId,
                        category_id: cat,
                        title: finalTitle,
                        date: dateStr,
                        url: result.fileUrl,
                        badge_text: "MỚI",
                        is_hot: false,
                        is_doc: true,
                        avatar: selectedAvatarUrl,
                        timestamp: Date.now()
                    }));

                    await client.from('custom_links').insert(saveTasks);
                    alert(`🎉 Tải file lên Google Drive thành công!\n📁 Tên: ${finalTitle}`);
                    window.location.reload();
                } else {
                    throw new Error(result.message || "Máy chủ Drive không phản hồi!");
                }
            } catch(uploadErr) {
                alert("❌ Lỗi khi tải file: " + uploadErr.message);
                btn.disabled = false; btn.innerText = "📤 Tải lên Drive";
                if (statusBox) statusBox.style.display = "none";
            }
        };
        reader.readAsDataURL(file);
    } catch (err) {
        alert("❌ Lỗi đọc file: " + err.message);
        btn.disabled = false; btn.innerText = "📤 Tải lên Drive";
        if (statusBox) statusBox.style.display = "none";
    }
}

async function processAddDocument() {
    const titleInput = document.getElementById("admin-doc-title").value.trim();
    const urlInput = document.getElementById("admin-doc-url").value.trim();
    const categories = getSelectedAdminCategories();
    const btn = document.getElementById("btn-create-doc");
    const client = getPortalAdminClient();

    if (categories.length === 0) { alert("⚠️ Vui lòng chọn ít nhất 1 mục để đăng!"); return; }
    if (!titleInput || !urlInput) { alert("⚠️ Vui lòng nhập đủ tên tài liệu và đường link!"); return; }
    if (!client) { alert("❌ Chưa kết nối được cơ sở dữ liệu Supabase!"); return; }

    btn.innerText = "⏳ Đang đăng..."; btn.disabled = true;

    try {
        const docId = "doc_" + Date.now();
        const now = new Date();
        const pad = n => String(n).padStart(2, '0');
        const dateStr = `${pad(now.getDate())}/${pad(now.getMonth()+1)}/${now.getFullYear()} - ${pad(now.getHours())}:${pad(now.getMinutes())}`;
        
        const tasks = categories.map(cat => ({
            id: docId,
            category_id: cat,
            title: titleInput,
            date: dateStr,
            url: urlInput,
            badge_text: "NONE",
            is_hot: false,
            is_doc: true,
            avatar: selectedAvatarUrl,
            timestamp: Date.now()
        }));

        await client.from('custom_links').insert(tasks);
        alert(`📤 Đăng tài liệu thành công!`);
        window.location.reload(); 
    } catch (err) { alert("❌ Lỗi: " + err.message); } 
    finally { btn.innerText = "🔗 Đăng tài liệu"; btn.disabled = false; }
}

async function deleteItem(categoryId, itemId, event) {
    if (event) { event.preventDefault(); event.stopPropagation(); }
    if (!confirm("⚠️ Bạn có chắc chắn muốn XÓA vĩnh viễn mục này không?")) return;

    const client = getPortalAdminClient();
    if (!client) return;

    try {
        const targetQuizId = resolveQuizIdFromCardItem(itemId);
        await client.from('custom_links').delete().match({ id: itemId, category_id: categoryId });
        if (targetQuizId && targetQuizId.startsWith('quiz_')) {
            const { data: remainLinks } = await client.from('custom_links').select('category_id, url').or(`id.eq.${targetQuizId},url.ilike.%id=${targetQuizId}%`);
            if (!remainLinks || remainLinks.length === 0) {
                await client.from('quizzes').delete().match({ id: targetQuizId });
                await client.from('submissions').delete().match({ quiz_id: targetQuizId });
                await client.from('live_drafts').delete().match({ quiz_id: targetQuizId });
                await client.from('active_sessions').delete().match({ quiz_id: targetQuizId });
            }
            clearLocalExamQuizCache(targetQuizId);
        }
        window.location.reload();
    } catch(e) {
        alert("Lỗi khi xóa: " + e.message);
    }
}

async function renameItem(categoryId, itemId, isDoc, currentTitle, event, explicitQuizId = null) {
    if (event) { event.preventDefault(); event.stopPropagation(); }
    const client = getPortalAdminClient();
    if (!client) return;

    let newTitle = prompt("✏️ Nhập tên mới:", currentTitle);
    if (newTitle !== null && newTitle.trim() !== "" && newTitle.trim() !== currentTitle) {
        try {
            await client.from('custom_links').update({ title: newTitle.trim() }).match({ id: itemId, category_id: categoryId });
            if (!isDoc) {
                const targetQuizId = resolveQuizIdFromCardItem(itemId, explicitQuizId);
                if (targetQuizId && targetQuizId.startsWith('quiz_')) {
                    await client.from('quizzes').update({ title: newTitle.trim() }).match({ id: targetQuizId });
                    clearLocalExamQuizCache(targetQuizId);
                }
            }
            window.location.reload();
        } catch(e) { alert("Lỗi khi sửa tên!"); }
    }
}

async function moveItemOrder(categoryId, currentId, direction, event) {
    if (event) { event.preventDefault(); event.stopPropagation(); }
    const client = getPortalAdminClient();
    if (!client) return;

    try {
        const { data: arr } = await client.from('custom_links').select('*').eq('category_id', categoryId).order('timestamp', { ascending: false });
        if (!arr || arr.length === 0) return;

        const currentIndex = arr.findIndex(item => item.id === currentId);
        if (currentIndex === -1) return;

        let targetIndex = direction === 'up' ? currentIndex - 1 : currentIndex + 1;

        if (targetIndex >= 0 && targetIndex < arr.length) {
            let currentItem = arr[currentIndex];
            let targetItem = arr[targetIndex];
            let tCurrent = currentItem.timestamp || Date.now();
            let tTarget = targetItem.timestamp || Date.now();

            if (tCurrent === tTarget) {
                tTarget = tCurrent + (direction === 'up' ? 10 : -10);
            }

            await client.from('custom_links').update({ timestamp: tTarget }).match({ id: currentItem.id, category_id: categoryId });
            await client.from('custom_links').update({ timestamp: tCurrent }).match({ id: targetItem.id, category_id: categoryId });
            window.location.reload();
        } else {
            alert(direction === 'up' ? "Mục này đã ở trên cùng!" : "Mục này đã ở dưới cùng!");
        }
    } catch(e) { alert("Lỗi đổi thứ tự: " + e.message); }
}

function openMoveModal(oldCategory, quizId, stringifiedData, event) {
    if (event) { event.preventDefault(); event.stopPropagation(); }
    currentMoveData = { oldCategory, quizId, quizData: JSON.parse(decodeURIComponent(stringifiedData)) };
    document.getElementById("move-category-select").value = oldCategory;
    document.getElementById("move-modal").style.display = "flex";
}
function closeMoveModal() { document.getElementById("move-modal").style.display = "none"; }

async function confirmMoveQuiz() {
    const newCategory = document.getElementById("move-category-select").value;
    if (newCategory === currentMoveData.oldCategory) { alert("Đã nằm ở mục này rồi!"); return; }
    const client = getPortalAdminClient();
    if (!client) return;

    try {
        const { data: srcLink } = await client
            .from('custom_links')
            .select('*')
            .match({ id: currentMoveData.quizId, category_id: currentMoveData.oldCategory })
            .maybeSingle();

        const src = srcLink || {};
        const item = currentMoveData.quizData || {};

        let itemUrl = src.url || item.url || "";
        try {
            if (itemUrl.includes("thi.html")) {
                let u = new URL(itemUrl, window.location.href);
                u.searchParams.set("cat", newCategory);
                itemUrl = u.pathname + u.search + u.hash;
            }
        } catch(e) {}

        const row = {
            id: currentMoveData.quizId,
            category_id: newCategory,
            title: src.title || item.title,
            date: src.date || item.date,
            url: itemUrl,
            badge_text: src.badge_text || item.badgeText || "HOT",
            is_hot: src.is_hot !== undefined ? !!src.is_hot : !!item.isHot,
            is_doc: src.is_doc !== undefined ? !!src.is_doc : !!item.isDoc,
            avatar: src.avatar || item.avatar,
            avatar_size: src.avatar_size || item.avatarSize || 48,
            is_shuffled: src.is_shuffled !== undefined ? src.is_shuffled : (item.isShuffled !== false),
            allow_free: src.allow_free !== undefined ? src.allow_free : (item.allowFree !== false),
            scoring_config: src.scoring_config || item.scoringConfig || { mode: "option1" },
            time_limit_minutes: src.time_limit_minutes || item.timeLimitMinutes || 90,
            exam_start_time_str: src.exam_start_time_str !== undefined ? src.exam_start_time_str : (item.examStartTimeStr || null),
            exam_end_time_str: src.exam_end_time_str !== undefined ? src.exam_end_time_str : (item.examEndTimeStr || null),
            result_mode: src.result_mode || item.resultMode || "show_all",
            allow_review_original: src.allow_review_original !== undefined ? !!src.allow_review_original : !!item.allowReviewOriginal,
            show_online_count: src.show_online_count !== undefined ? (src.show_online_count !== false) : (item.showOnlineCount !== false),
            allow_export_exam: src.allow_export_exam !== undefined ? !!src.allow_export_exam : !!item.allowExportExam,
            timestamp: Date.now()
        };

        const { error: insErr } = await client.from('custom_links').insert([row]);
        if (insErr) throw insErr;

        await client.from('custom_links').delete().match({ id: currentMoveData.quizId, category_id: currentMoveData.oldCategory });
        window.location.reload();
    } catch(e) { alert("Lỗi khi chuyển: " + e.message); }
}

function openCopyModal(sourceCategory, itemId, stringifiedData, event) {
    if (event) { event.preventDefault(); event.stopPropagation(); }
    currentCopyData = { sourceCategory, itemId, itemData: JSON.parse(decodeURIComponent(stringifiedData)) };
    document.getElementById("copy-category-select").value = sourceCategory;
    document.getElementById("copy-modal").style.display = "flex";
}
function closeCopyModal() { document.getElementById("copy-modal").style.display = "none"; }

async function confirmCopyItem() {
    const destCategory = document.getElementById("copy-category-select").value;
    const btn = document.querySelector("#copy-modal .move-btn-submit");
    const client = getPortalAdminClient();
    if (!client) return;
    if (btn) { btn.disabled = true; btn.innerText = "⏳ Đang sao chép..."; }

    try {
        const srcItem = currentCopyData.itemData || {};
        const isDoc = !!srcItem.isDoc;
        const newItemId = (isDoc ? "doc_" : "quiz_") + Date.now() + "_" + Math.random().toString(36).slice(2, 5);

        const { data: srcLink } = await client
            .from('custom_links')
            .select('*')
            .match({ id: currentCopyData.itemId, category_id: currentCopyData.sourceCategory })
            .maybeSingle();

        let quizData = null;
        if (!isDoc) {
            let oldQuizId = (typeof extractQuizIdFromItem === 'function') ? extractQuizIdFromItem(srcItem) : currentCopyData.itemId;
            if (oldQuizId) {
                const { data: qRow, error: qFetchErr } = await client.from('quizzes').select('*').eq('id', oldQuizId).single();
                if (qFetchErr || !qRow) throw new Error("Không tải được dữ liệu đề gốc để nhân bản!");
                quizData = qRow;
            }
        }

        const pickDefined = (...vals) => {
            for (let i = 0; i < vals.length; i++) {
                if (vals[i] !== undefined && vals[i] !== null) return vals[i];
            }
            return undefined;
        };

        const resolvedIsShuffled = pickDefined(srcLink?.is_shuffled, srcItem.isShuffled, quizData?.is_shuffled, true) !== false;
        const resolvedAllowFree = pickDefined(srcLink?.allow_free, srcItem.allowFree, quizData?.allow_free, true) !== false;
        const resolvedScoring = pickDefined(srcLink?.scoring_config, srcItem.scoringConfig, quizData?.scoring_config, { mode: "option1" });
        const resolvedTimeLimit = parseInt(pickDefined(srcLink?.time_limit_minutes, srcItem.timeLimitMinutes, quizData?.time_limit_minutes, 90), 10) || 90;
        const resolvedStartStr = pickDefined(srcLink?.exam_start_time_str, srcItem.examStartTimeStr, quizData?.exam_start_time, null);
        const resolvedEndStr = pickDefined(srcLink?.exam_end_time_str, srcItem.examEndTimeStr, quizData?.exam_end_time, null);
        const resolvedResultMode = pickDefined(srcLink?.result_mode, srcItem.resultMode, quizData?.result_mode, "show_all");
        const resolvedAllowReview = !!pickDefined(srcLink?.allow_review_original, srcItem.allowReviewOriginal, quizData?.allow_review_original, false);
        const resolvedShowOnline = pickDefined(srcLink?.show_online_count, srcItem.showOnlineCount, quizData?.show_online_count, true) !== false;
        const resolvedAllowExport = !!pickDefined(srcLink?.allow_export_exam, srcItem.allowExportExam, quizData?.allow_export_exam, false);
        const resolvedAvatarSize = parseInt(pickDefined(srcLink?.avatar_size, srcItem.avatarSize, 48), 10) || 48;
        const resolvedTitle = pickDefined(srcLink?.title, srcItem.title, quizData?.title, "Bài kiểm tra");

        let itemUrl = srcLink?.url || srcItem.url || "";

        if (!isDoc && quizData) {
            const newQuizPayload = { ...quizData };
            delete newQuizPayload.created_at;
            newQuizPayload.id = newItemId;
            newQuizPayload.title = resolvedTitle;
            newQuizPayload.time_limit_minutes = resolvedTimeLimit;
            newQuizPayload.exam_start_time = resolvedStartStr;
            newQuizPayload.exam_end_time = resolvedEndStr;
            newQuizPayload.is_shuffled = resolvedIsShuffled;
            newQuizPayload.allow_free = resolvedAllowFree;
            newQuizPayload.scoring_config = resolvedScoring;
            newQuizPayload.result_mode = resolvedResultMode;
            newQuizPayload.allow_review_original = resolvedAllowReview;
            newQuizPayload.show_online_count = resolvedShowOnline;
            newQuizPayload.allow_export_exam = resolvedAllowExport;

            const { error: qInsErr } = await client.from('quizzes').insert([newQuizPayload]);
            if (qInsErr) throw qInsErr;

            itemUrl = `./thi.html?id=${newItemId}&cat=${encodeURIComponent(destCategory)}`;
        }

        const newLinkPayload = {
            id: newItemId,
            category_id: destCategory,
            title: resolvedTitle,
            date: srcLink?.date || srcItem.date,
            url: itemUrl,
            badge_text: srcLink?.badge_text || srcItem.badgeText || "HOT",
            is_hot: srcLink?.is_hot !== undefined ? !!srcLink.is_hot : !!srcItem.isHot,
            is_doc: isDoc,
            avatar: srcLink?.avatar || srcItem.avatar,
            avatar_size: resolvedAvatarSize,
            is_shuffled: resolvedIsShuffled,
            allow_free: resolvedAllowFree,
            scoring_config: resolvedScoring,
            time_limit_minutes: resolvedTimeLimit,
            exam_start_time_str: resolvedStartStr,
            exam_end_time_str: resolvedEndStr,
            result_mode: resolvedResultMode,
            allow_review_original: resolvedAllowReview,
            show_online_count: resolvedShowOnline,
            allow_export_exam: resolvedAllowExport,
            timestamp: Date.now()
        };

        const { error: lInsErr } = await client.from('custom_links').insert([newLinkPayload]);
        if (lInsErr) throw lInsErr;

        alert(`📋 Đã nhân bản độc lập 100% sang mục mới thành công!\n✅ Bảo lưu nguyên vẹn toàn bộ đáp án, biểu điểm, đảo đề, thời gian & các công tắc cấu hình.`);
        window.location.reload();
    } catch(e) { 
        alert("Lỗi sao chép: " + e.message); 
    } finally {
        if (btn) { btn.disabled = false; btn.innerText = "Sao chép"; }
    }
}

async function openEditMinutesModal(quizId, itemId, event, categoryId = null) {
    if (event) { event.preventDefault(); event.stopPropagation(); }
    currentEditingTimeQuizId = quizId;
    currentEditingTimeItemId = itemId;
    currentEditingTimeCategoryId = categoryId;
    currentEditingTimeMode = 'minutes';

    document.getElementById("exam-time-modal-title").innerText = "⏱ Đổi thời lượng làm bài";
    document.getElementById("modal-time-minutes-group").style.display = "block";
    document.getElementById("modal-time-schedule-group").style.display = "none";
    document.getElementById("edit-time-limit").value = "";

    try {
        const client = getPortalAdminClient();
        if (client) {
            const { data: qData } = await client.from('quizzes').select('time_limit_minutes').eq('id', quizId).single();
            if (qData && qData.time_limit_minutes) {
                document.getElementById("edit-time-limit").value = qData.time_limit_minutes;
            }
        }
    } catch(e) {}

    document.getElementById("exam-time-modal").style.display = "flex";
}

async function openEditScheduleModal(quizId, itemId, event, categoryId = null) {
    if (event) { event.preventDefault(); event.stopPropagation(); }
    currentEditingTimeQuizId = quizId;
    currentEditingTimeItemId = itemId;
    currentEditingTimeCategoryId = categoryId;
    currentEditingTimeMode = 'schedule';

    document.getElementById("exam-time-modal-title").innerText = "📅 Gia hạn khung giờ làm bài";
    document.getElementById("modal-time-minutes-group").style.display = "none";
    document.getElementById("modal-time-schedule-group").style.display = "block";

    const startInput = document.getElementById("edit-start-time");
    const endInput = document.getElementById("edit-end-time");
    startInput.value = "";
    endInput.value = "";

    try {
        const client = getPortalAdminClient();
        if (client) {
            const { data: qData } = await client.from('quizzes').select('exam_start_time, exam_end_time').eq('id', quizId).single();
            if (qData) {
                if (qData.exam_start_time) startInput.value = qData.exam_start_time;
                if (qData.exam_end_time) endInput.value = qData.exam_end_time;
            }
        }
    } catch(e) {}

    document.getElementById("exam-time-modal").style.display = "flex";
}

function closeExamTimeModal() {
    document.getElementById("exam-time-modal").style.display = "none";
    currentEditingTimeQuizId = null;
    currentEditingTimeItemId = null;
    currentEditingTimeCategoryId = null;
    currentEditingTimeMode = null;
}

async function saveExamTimeConfig() {
    if (!currentEditingTimeQuizId || !currentEditingTimeItemId) return;
    const btn = document.getElementById("btn-save-exam-time");
    const client = getPortalAdminClient();
    if (!client) return;

    btn.innerText = "⏳ Đang lưu..."; btn.disabled = true;

    try {
        let quizPayload = {};
        let linkPayload = {};
        if (currentEditingTimeMode === 'minutes') {
            const mins = parseInt(document.getElementById("edit-time-limit").value, 10);
            if (isNaN(mins) || mins <= 0) {
                alert("⚠️ Vui lòng nhập số phút hợp lệ (> 0)!");
                btn.innerText = "Lưu cấu hình"; btn.disabled = false;
                return;
            }
            quizPayload.time_limit_minutes = mins;
            linkPayload.time_limit_minutes = mins;
        } else if (currentEditingTimeMode === 'schedule') {
            const stVal = document.getElementById("edit-start-time").value;
            const enVal = document.getElementById("edit-end-time").value;
            quizPayload.exam_start_time = stVal;
            quizPayload.exam_end_time = enVal;
            linkPayload.exam_start_time_str = stVal;
            linkPayload.exam_end_time_str = enVal;
        }

        await client.from('quizzes').update(quizPayload).match({ id: currentEditingTimeQuizId });
        if (currentEditingTimeCategoryId) {
            await client.from('custom_links').update(linkPayload).match({ id: currentEditingTimeItemId, category_id: currentEditingTimeCategoryId });
        } else {
            await client.from('custom_links').update(linkPayload).match({ id: currentEditingTimeItemId });
        }
        clearLocalExamQuizCache(currentEditingTimeQuizId);

        const savedItemId = currentEditingTimeItemId;
        const savedCatId = currentEditingTimeCategoryId;

        alert("✅ Đã cập nhật thời gian đề thi thành công!");
        closeExamTimeModal();
        
        const timeBox = document.getElementById(`time-box-${savedItemId}`);
        if (timeBox && typeof buildTimeBoxHtml === 'function') {
            let q = client.from('custom_links').select('*').eq('id', savedItemId);
            if (savedCatId) q = q.eq('category_id', savedCatId);
            const { data } = await q.limit(1).maybeSingle();
            if (data) {
                timeBox.innerHTML = buildTimeBoxHtml(
                    data.time_limit_minutes || quizPayload.time_limit_minutes, 
                    data.exam_start_time_str || quizPayload.exam_start_time, 
                    data.exam_end_time_str || quizPayload.exam_end_time, 
                    data.date
                );
            }
        }
    } catch(e) {
        alert("❌ Lỗi lưu cấu hình: " + e.message);
    } finally {
        btn.innerText = "Lưu cấu hình"; btn.disabled = false;
    }
}

async function handleAllowFreeToggleChange(categoryId, itemId, isChecked, event, explicitQuizId = null) {
    if (event) event.stopPropagation();
    const txt = document.getElementById(`free-status-txt-${itemId}`);
    if (txt) {
        txt.innerText = isChecked ? 'BẬT' : 'TẮT';
        txt.className = `free-toggle-status ${isChecked ? 'st-on' : 'st-off'}`;
    }

    try {
        const client = getPortalAdminClient();
        if (client) {
            const targetQuizId = resolveQuizIdFromCardItem(itemId, explicitQuizId);
            await client.from('custom_links').update({ allow_free: isChecked }).match({ id: itemId, category_id: categoryId });
            if (targetQuizId) {
                await client.from('quizzes').update({ allow_free: isChecked }).match({ id: targetQuizId });
                clearLocalExamQuizCache(targetQuizId);
            }
        }
    } catch(e) {
        console.error("Lỗi toggle tự do:", e);
    }
}

async function toggleShuffle(categoryId, itemId, isChecked, event, explicitQuizId = null) {
    if (event) event.stopPropagation();
    try {
        const client = getPortalAdminClient();
        if (client) {
            const targetQuizId = resolveQuizIdFromCardItem(itemId, explicitQuizId);
            await client.from('custom_links').update({ is_shuffled: isChecked }).match({ id: itemId, category_id: categoryId });
            if (targetQuizId) {
                await client.from('quizzes').update({ is_shuffled: isChecked }).match({ id: targetQuizId });
                clearLocalExamQuizCache(targetQuizId);
            }
        }
    } catch(e) { alert("❌ Lỗi đổi trạng thái đảo đề!"); }
}

function openItemAvatarPicker(itemId, event) {
    if (!isAdminLoggedIn) return;
    if (event) { event.preventDefault(); event.stopPropagation(); }

    const targetPop = document.getElementById(`avatar-popover-${itemId}`);
    const isAlreadyOpen = targetPop && targetPop.classList.contains("show");

    document.querySelectorAll(".avatar-selection-popover.show").forEach(p => p.classList.remove("show"));
    document.querySelectorAll(".exam-card.has-active-popover").forEach(c => c.classList.remove("has-active-popover"));

    if (targetPop && !isAlreadyOpen) {
        targetPop.classList.add("show");
        const card = document.getElementById(`card-${itemId}`);
        if (card) card.classList.add("has-active-popover");
    }
}

function closeAvatarPopover(itemId, event) {
    if (event) { event.preventDefault(); event.stopPropagation(); }
    const pop = document.getElementById(`avatar-popover-${itemId}`);
    if (pop) pop.classList.remove("show");
    const card = document.getElementById(`card-${itemId}`);
    if (card) card.classList.remove("has-active-popover");
}

async function selectItemAvatar(categoryId, itemId, avatarUrl, event) {
    if (event) { event.preventDefault(); event.stopPropagation(); }
    closeAvatarPopover(itemId, event);

    try {
        const client = getPortalAdminClient();
        await client.from('custom_links').update({ avatar: avatarUrl }).match({ id: itemId, category_id: categoryId });
        window.location.reload();
    } catch(e) { alert("❌ Lỗi đổi avatar: " + e.message); }
}

async function changeAvatarSize(categoryId, itemId, sizePx, event) {
    if (event) { event.preventDefault(); event.stopPropagation(); }
    try {
        const client = getPortalAdminClient();
        await client.from('custom_links').update({ avatar_size: sizePx }).match({ id: itemId, category_id: categoryId });
        window.location.reload();
    } catch(e) { alert("❌ Lỗi đổi cỡ avatar: " + e.message); }
}

// =========================================================
// QUẢN LÝ CẤU HÌNH LẮNG NGHE REALTIME
// =========================================================

const DEFAULT_REALTIME_CONFIG = {
    watchOnlineCount: true,
    watchForceSubmit: true,
    watchTimeConfig: true,
    watchImageSync: true,
    pingIntervalSec: 30
};

async function openRealtimeConfigModal(event) {
    if (event) { event.preventDefault(); event.stopPropagation(); }
    const modal = document.getElementById("realtime-config-modal");
    if (!modal) return;

    modal.style.display = "flex";

    let cfg = { ...DEFAULT_REALTIME_CONFIG };
    try {
        const raw = localStorage.getItem("exam_realtime_config");
        if (raw) cfg = { ...cfg, ...JSON.parse(raw) };
    } catch(e) {}

    const client = getPortalAdminClient();
    if (client) {
        try {
            const { data } = await client.from('app_key_values').select('value').eq('key', 'exam_realtime_config').single();
            if (data && data.value) cfg = { ...cfg, ...data.value };
        } catch(e) {}
    }

    const chkOnline = document.getElementById("cfg-watch-online");
    const chkForce = document.getElementById("cfg-watch-forcesubmit");
    const chkTime = document.getElementById("cfg-watch-timeconfig");
    const chkImg = document.getElementById("cfg-watch-imagesync");
    const selPing = document.getElementById("cfg-ping-interval");

    if (chkOnline) chkOnline.checked = !!cfg.watchOnlineCount;
    if (chkForce) chkForce.checked = !!cfg.watchForceSubmit;
    if (chkTime) chkTime.checked = !!cfg.watchTimeConfig;
    if (chkImg) chkImg.checked = !!cfg.watchImageSync;
    if (selPing) selPing.value = String(cfg.pingIntervalSec !== undefined ? cfg.pingIntervalSec : 30);
}

function closeRealtimeConfigModal() {
    const modal = document.getElementById("realtime-config-modal");
    if (modal) modal.style.display = "none";
}

async function saveRealtimeConfigToCloud() {
    const btn = document.getElementById("btn-save-rt-cfg");
    if (btn) { btn.disabled = true; btn.innerText = "⏳ Đang lưu..."; }

    const newConfig = {
        watchOnlineCount: document.getElementById("cfg-watch-online").checked,
        watchForceSubmit: document.getElementById("cfg-watch-forcesubmit").checked,
        watchTimeConfig: document.getElementById("cfg-watch-timeconfig").checked,
        watchImageSync: document.getElementById("cfg-watch-imagesync").checked,
        pingIntervalSec: parseInt(document.getElementById("cfg-ping-interval").value, 10),
        updatedAt: Date.now()
    };

    try {
        localStorage.setItem("exam_realtime_config", JSON.stringify(newConfig));
        const client = getPortalAdminClient();
        if (client) {
            await client.from('app_key_values').upsert({
                key: 'exam_realtime_config',
                value: newConfig
            });
        }
        alert("🎉 ĐÃ LƯU CẤU HÌNH LẮNG NGHE THÀNH CÔNG!\n\nToàn bộ máy học sinh khi vào thi sẽ tự động áp dụng cấu hình này.");
        closeRealtimeConfigModal();
    } catch(err) {
        alert("❌ Lỗi khi lưu cấu hình: " + err.message);
    } finally {
        if (btn) { btn.disabled = false; btn.innerText = "💾 Lưu cài đặt"; }
    }
}

window.handleSiteRedirectToggle = handleSiteRedirectToggle;
window.saveSiteRedirectUrl = saveSiteRedirectUrl;
window.updateRedirectUIElements = updateRedirectUIElements;
window.openEditMinutesModal = openEditMinutesModal;
window.openEditScheduleModal = openEditScheduleModal;
window.openRealtimeConfigModal = openRealtimeConfigModal;
window.closeRealtimeConfigModal = closeRealtimeConfigModal;
window.saveRealtimeConfigToCloud = saveRealtimeConfigToCloud;
