// =========================================================
// FILE: exam-api.js
// QUẢN LÝ KẾT NỐI REALTIME, ĐỒNG BỘ THỜI GIAN, PHÒNG THI & SĨ SỐ
// TỐI ƯU BĂNG THÔNG SUPABASE & ĐỒNG BỘ CHÍNH XÁC 100% LOG CHUYỂN TAB (RETRY + FALLBACK SCHEMA)
// ĐÃ FIX: getStorageKey() GẮN KÈM quizId CHỐNG ĐÈ CACHE GIỮA CÁC ĐỀ NHÂN BẢN
//         + ĐỒNG BỘ THỜI GIAN CÒN LẠI THEO HẠN ĐÓNG ĐỀ KHI GIA HẠN / QUAY LẠI TAB
//         + ĐẾM LƯỢT TRUY CẬP KHI VÀO THI & CHỐNG BFCACHE TỰ NỘP LẠI TRÊN MOBILE
//         + FIX TRIỆT ĐỂ active_sessions_pkey BẰNG upsertActiveSessionSafe CHỐNG ĐỤNG ĐỘ
// =========================================================

const URL1_TAB_CHEATING = "https://script.google.com/macros/s/AKfycbzAPaLBO8gjPdbzrXOhvChUMzBHsnrhIMbJQIsDhqFtNfsW2Rf1Dki-bYJf-YCM-CCU/exec";
const URL2_EXAM_RESULT  = "https://script.google.com/macros/s/AKfycbx4ezz_9YOZKt9-idYUKz8N1dXg-LeIG-_UknLYKBVZJpxCJRx3yNHwfdWEQp-yhOISog/exec";

let examData = null;
let EXAM_NAME = "ĐỀ THI TRẮC NGHIỆM";
let EXAM_PASSWORD = ""; 
let TIME_LIMIT_MINUTES = 45;  

let tabSwitchCount = 0;
let tabSwitchDurations = [];
let leaveTime = 0;
let isTabHidden = false;
let timerInterval = null;
let isShowOnlineCountEnabled = true;

let isSubmitted = false;
let examStartTime = null;
let totalTimeSeconds = 45 * 60;
let remainingSeconds = 45 * 60;

let totalQuestionsCount = 0;
let currentActiveQId = null;
let pendingSubmissionPayload = null;
let presenceInterval = null;
let realtimeConfigChannel = null;
let onlineRealtimeChannel = null;
let forceSubmitRealtimeChannel = null;

let _lastPresencePingMs = 0;
let _lastOnlineCountRefreshMs = 0;
let _isFlushingTabLogs = false;

window.localOnlineCount = 1; 

const PENDING_TAB_LOGS_KEY = "pending_tab_cheating_logs_v1";
const RT_CFG_CACHE_TTL_MS = 10 * 60 * 1000;

function isMobileInAppBrowser() {
    const ua = navigator.userAgent || navigator.vendor || window.opera || '';
    return /FBAN|FBAV|Messenger|Instagram|Zalo|Line|Twitter|Kakaotalk/i.test(ua);
}

function formatShortTabDuration(durationSec) {
    const s = Math.max(1, Math.round(Number(durationSec) || 1));
    const mins = Math.floor(s / 60);
    const secs = s % 60;
    return mins > 0 ? `${mins}p${secs}s` : `${secs}s`;
}

function formatFullTabDuration(durationSec) {
    const s = Math.max(1, Math.round(Number(durationSec) || 1));
    const mins = Math.floor(s / 60);
    const secs = s % 60;
    return mins > 0 ? `${mins} phút ${secs} giây` : `${secs} giây`;
}

async function trackVisitFromExamRoom() {
    if (window.__examRoomVisitCounted) return;
    window.__examRoomVisitCounted = true;

    try {
        const client = (typeof getSupabaseClient === 'function') ? getSupabaseClient() : supabaseClient;
        if (!client) return;

        const now = new Date();
        let todayKey = "";
        let hour = 0;
        try {
            todayKey = new Intl.DateTimeFormat('en-CA', {
                timeZone: 'Asia/Ho_Chi_Minh',
                year: 'numeric',
                month: '2-digit',
                day: '2-digit'
            }).format(now);
            const hStr = new Intl.DateTimeFormat('en-GB', {
                timeZone: 'Asia/Ho_Chi_Minh',
                hour: '2-digit',
                hourCycle: 'h23'
            }).format(now);
            hour = (parseInt(hStr, 10) || 0) % 24;
        } catch (e) {
            const vnMs = now.getTime() + (now.getTimezoneOffset() * 60000) + (7 * 3600 * 1000);
            const vn = new Date(vnMs);
            const pad = n => String(n).padStart(2, '0');
            todayKey = `${vn.getFullYear()}-${pad(vn.getMonth() + 1)}-${pad(vn.getDate())}`;
            hour = vn.getHours() % 24;
        }

        const hourStr = String(hour).padStart(2, '0');

        try {
            const { error: rpcErr } = await client.rpc('increment_site_visit', {
                p_day_key: todayKey,
                p_hour: hourStr
            });
            if (!rpcErr) {
                if (typeof safeSession !== 'undefined') safeSession.removeItem("visit_badge_cache_v1");
                return;
            }
        } catch (rpcEx) {}

        for (let attempt = 0; attempt < 3; attempt++) {
            if (attempt > 0) {
                await new Promise(r => setTimeout(r, 90 + Math.floor(Math.random() * 200)));
            }
            const { data: curRow, error: readErr } = await client
                .from('site_visits')
                .select('day_key, total, hours')
                .eq('day_key', todayKey)
                .maybeSingle();

            if (readErr) continue;

            if (!curRow) {
                const initHours = {};
                initHours[hourStr] = 1;
                const { error: insErr } = await client.from('site_visits').insert([{
                    day_key: todayKey,
                    total: 1,
                    hours: initHours
                }]);
                if (!insErr) {
                    if (typeof safeSession !== 'undefined') safeSession.removeItem("visit_badge_cache_v1");
                    return;
                }
                continue;
            }

            const prevTotal = Number(curRow.total) || 0;
            const nextTotal = prevTotal + 1;
            const nextHours = (curRow.hours && typeof curRow.hours === 'object') ? { ...curRow.hours } : {};
            nextHours[hourStr] = (Number(nextHours[hourStr]) || 0) + 1;

            const { data: updatedRows, error: updErr } = await client
                .from('site_visits')
                .update({ total: nextTotal, hours: nextHours })
                .eq('day_key', todayKey)
                .eq('total', prevTotal)
                .select('day_key');

            if (!updErr && Array.isArray(updatedRows) && updatedRows.length > 0) {
                if (typeof safeSession !== 'undefined') safeSession.removeItem("visit_badge_cache_v1");
                return;
            }
        }
    } catch (e) {}
}

window.CURRENT_RT_CONFIG = {
    watchOnlineCount: true,
    watchForceSubmit: true,
    watchTimeConfig: true,
    watchImageSync: true,
    pingIntervalSec: 60
};

async function loadRealtimeExamConfig() {
    try {
        const rawLocal = safeLocal.getItem("exam_realtime_config");
        if (rawLocal) {
            window.CURRENT_RT_CONFIG = { ...window.CURRENT_RT_CONFIG, ...JSON.parse(rawLocal) };
        }

        const lastCfgFetch = parseInt(safeLocal.getItem("rt_cfg_fetched_at") || safeSession.getItem("rt_cfg_fetched_at") || "0", 10);
        if (rawLocal && lastCfgFetch > 0 && (Date.now() - lastCfgFetch) < RT_CFG_CACHE_TTL_MS) {
            return;
        }

        const client = (typeof getSupabaseClient === 'function') ? getSupabaseClient() : supabaseClient;
        if (client) {
            const { data } = await client.from('app_key_values').select('value').eq('key', 'exam_realtime_config').maybeSingle();
            if (data && data.value) {
                window.CURRENT_RT_CONFIG = { ...window.CURRENT_RT_CONFIG, ...data.value };
                safeLocal.setItem("exam_realtime_config", JSON.stringify(window.CURRENT_RT_CONFIG));
            }
            const nowStr = String(Date.now());
            safeLocal.setItem("rt_cfg_fetched_at", nowStr);
            safeSession.setItem("rt_cfg_fetched_at", nowStr);
        }
    } catch(e) {}
}

loadRealtimeExamConfig();

if ('serviceWorker' in navigator) {
    try {
        navigator.serviceWorker.getRegistrations().then((registrations) => {
            for (let reg of registrations) {
                reg.unregister().catch(() => {});
            }
        }).catch(() => {});
    } catch(e) {}
}

let wakeLockSentinel = null;
async function requestWakeLock() {
    try {
        if ('wakeLock' in navigator && navigator.wakeLock && typeof navigator.wakeLock.request === 'function') {
            wakeLockSentinel = await navigator.wakeLock.request('screen');
            wakeLockSentinel.addEventListener('release', () => { wakeLockSentinel = null; });
        }
    } catch (err) {
        wakeLockSentinel = null;
    }
}

function getExamCategory() {
    const urlParams = new URLSearchParams(window.location.search);
    let cat = urlParams.get('cat'); 
    if (cat) return cat;
    try {
        const raw = safeLocal.getItem("current_exam_student");
        if (raw) { 
            const parsed = JSON.parse(raw); 
            if (parsed && parsed.categoryId) return parsed.categoryId; 
        }
    } catch(e) {}
    return "them-11";
}

function findStudentFromDatabase(query, preferredCat = null) {
    if (!query || !window.STUDENT_ACCOUNTS) return null;
    const q = String(query).trim().toLowerCase();
    
    if (preferredCat && window.STUDENT_ACCOUNTS[preferredCat]) {
        const list = window.STUDENT_ACCOUNTS[preferredCat];
        const matched = list.find(acc => 
            (acc.sbd && String(acc.sbd).trim().toLowerCase() === q) || 
            (acc.username && String(acc.username).trim().toLowerCase() === q) || 
            (acc.name && String(acc.name).trim().toLowerCase() === q)
        );
        if (matched) return matched;
    }
    
    for (let c in window.STUDENT_ACCOUNTS) {
        const list = window.STUDENT_ACCOUNTS[c];
        if (Array.isArray(list)) {
            const m = list.find(acc => 
                (acc.sbd && String(acc.sbd).trim().toLowerCase() === q) || 
                (acc.username && String(acc.username).trim().toLowerCase() === q) || 
                (acc.name && String(acc.name).trim().toLowerCase() === q)
            );
            if (m) return m;
        }
    }
    return null;
}

function findStudentByPassword(passQuery, preferredCat = null) {
    if (!passQuery || !window.STUDENT_ACCOUNTS) return null;
    const p = String(passQuery).trim().toLowerCase();
    if (preferredCat && window.STUDENT_ACCOUNTS[preferredCat]) {
        const list = window.STUDENT_ACCOUNTS[preferredCat];
        const matched = list.find(acc => String(acc.pass).trim().toLowerCase() === p);
        if (matched) return matched;
    }
    for (let c in window.STUDENT_ACCOUNTS) {
        const list = window.STUDENT_ACCOUNTS[c];
        if (Array.isArray(list)) {
            const m = list.find(acc => String(acc.pass).trim().toLowerCase() === p);
            if (m) return m;
        }
    }
    return null;
}

function applyStudentToUI(student) {
    if (!student) return;
    const sName = student.name || student.username || "Thí sinh";
    const sId = student.sbd || student.id || "---";
    const sClass = student.className || student.lop || "---";

    const nameEl = document.getElementById("student-name"); 
    const idEl = document.getElementById("student-id"); 
    const classEl = document.getElementById("student-class");
    if (nameEl) nameEl.value = sName; 
    if (idEl) idEl.value = sId; 
    if (classEl) classEl.value = sClass;

    const navName = document.getElementById("nav-student-name"); 
    const navId = document.getElementById("nav-student-id"); 
    const navClass = document.getElementById("nav-student-class");
    if (navName) navName.innerText = sName; 
    if (navId) navId.innerText = sId; 
    if (navClass) navClass.innerText = sClass;

    safeLocal.setItem("saved_student_name", sName); 
    safeLocal.setItem("saved_student_sbd", sId); 
    safeLocal.setItem("saved_student_class", sClass);

    checkAndDisplayAttemptNoticeOnStudentCard(sId);

    if (typeof renderStudentSubmissionHistoryButtons === 'function') {
        renderStudentSubmissionHistoryButtons();
    }
}

async function checkAndDisplayAttemptNoticeOnStudentCard(sId) {
    const urlParams = new URLSearchParams(window.location.search);
    const quizId = urlParams.get('id') || (typeof examData !== 'undefined' && examData && examData.id);
    if (!quizId || !sId) return;

    let attempt = 1;
    if (typeof fetchStudentAttemptNumberFromCloud === 'function') {
        attempt = await fetchStudentAttemptNumberFromCloud(quizId, sId);
    } else if (typeof getRealStudentExamAttemptNumber === 'function') {
        attempt = getRealStudentExamAttemptNumber(quizId, sId);
    }

    window.currentStudentAttemptNumber = attempt;

    let badgeEl = document.getElementById("student-card-attempt-notice");
    if (!badgeEl) {
        badgeEl = document.createElement("div");
        badgeEl.id = "student-card-attempt-notice";
        badgeEl.style.cssText = `
            margin: 10px auto 14px auto;
            padding: 8px 14px;
            border-radius: 12px;
            font-size: 13.5px;
            font-weight: 800;
            text-align: center;
            display: none;
        `;
        const startBtn = document.getElementById("btn-start-exam");
        if (startBtn && startBtn.parentNode) {
            startBtn.parentNode.insertBefore(badgeEl, startBtn);
        }
    }

    if (attempt > 1) {
        badgeEl.style.display = "block";
        badgeEl.style.background = "linear-gradient(135deg, #fef2f2 0%, #fee2e2 100%)";
        badgeEl.style.border = "1.5px solid #fca5a5";
        badgeEl.style.color = "#b91c1c";
        badgeEl.innerHTML = `🎯 <b>BẠN ĐANG DỰ THI LẦN ${attempt}</b><br><span style="font-size: 11.5px; color:#475569; font-weight:600;">(Bài thi mới tinh, đồng hồ và các câu trả lời sẽ được làm lại từ đầu)</span>`;

        const startBtn = document.getElementById("btn-start-exam");
        if (startBtn) startBtn.innerText = `Bắt Đầu Làm Bài Lần ${attempt} 🚀`;
    } else {
        badgeEl.style.display = "none";
        const startBtn = document.getElementById("btn-start-exam");
        if (startBtn) startBtn.innerText = "Vào Làm Bài 🚀";
    }
}

function syncStudentFromParamsAndStorage() {
    const urlParams = new URLSearchParams(window.location.search);
    let sbd = urlParams.get('sbd'); 
    let name = urlParams.get('name'); 
    let className = urlParams.get('class');

    const cat = getExamCategory();
    const idEl = document.getElementById("student-id");
    if (idEl && typeof getSbdPlaceholderForCategory === 'function') {
        idEl.placeholder = getSbdPlaceholderForCategory(cat);
    }

    if (name && name.trim()) { 
        applyStudentToUI({ sbd: sbd ? sbd.trim() : "---", name: name.trim(), className: className ? className.trim() : "---" }); 
        return; 
    }

    try {
        const rawSaved = safeLocal.getItem("current_exam_student");
        if (rawSaved) {
            const parsed = JSON.parse(rawSaved);
            if (parsed && parsed.name && parsed.name.trim()) { 
                applyStudentToUI({ sbd: parsed.sbd ? parsed.sbd.trim() : "---", name: parsed.name.trim(), className: parsed.className ? parsed.className.trim() : "---" }); 
                return; 
            }
        }
    } catch(e) {}

    sbd = safeLocal.getItem("saved_student_sbd"); 
    name = safeLocal.getItem("saved_student_name"); 
    className = safeLocal.getItem("saved_student_class");
    if (name && name.trim()) { 
        applyStudentToUI({ sbd: sbd ? sbd.trim() : "---", name: name.trim(), className: className ? className.trim() : "---" }); 
    }
}

function isCurrentExamAllowFree() {
    const urlParams = new URLSearchParams(window.location.search);
    const quizId = urlParams.get('id');
    if (quizId) { 
        const localVal = safeLocal.getItem(`exam_allow_free_${quizId}`); 
        if (localVal !== null) { return (localVal === 'true'); } 
    }
    if (examData && examData.allow_free !== undefined) { 
        return (examData.allow_free !== false); 
    }
    return true;
}

function getMaDe() { 
    const urlParams = new URLSearchParams(window.location.search); 
    const urlMaDe = urlParams.get('made') || urlParams.get('maDe'); 
    if (urlMaDe) return String(urlMaDe).trim(); 
    if (typeof examData !== 'undefined' && examData && examData.made) return String(examData.made).trim(); 
    return "101"; 
}

function getExamCode() { 
    let code = getMaDe() || EXAM_NAME; 
    return String(code).trim().replace(/\s+/g, '_'); 
}

function getStorageKey(attempt = null) { 
    const urlParams = new URLSearchParams(window.location.search);
    const quizId = urlParams.get('id') || (typeof examData !== 'undefined' && examData && examData.id) || EXAM_NAME;
    const sbd = document.getElementById("student-id")?.value.trim() || safeLocal.getItem("saved_student_sbd") || "guest";
    const att = attempt || window.currentStudentAttemptNumber || 1;
    return `exam_autosave_session_${quizId}_${getMaDe()}_${sbd}_lan${att}`; 
}

function applyOnlineCountVisibility() {
    const onlineBox = document.getElementById("nav-online-box");
    if (!onlineBox) return;

    const cfg = window.CURRENT_RT_CONFIG || {};
    if (cfg.watchOnlineCount === false) {
        onlineBox.style.display = "none";
        return;
    }

    if (typeof examData !== 'undefined' && examData && examData.show_online_count !== undefined) {
        isShowOnlineCountEnabled = (examData.show_online_count !== false);
    }
    onlineBox.style.display = isShowOnlineCountEnabled ? "flex" : "none";
}

function triggerOnlineBoxAnimation() {
    const box = document.getElementById("nav-online-box");
    if (box) {
        box.classList.remove("nav-online-pulse");
        requestAnimationFrame(() => {
            box.classList.add("nav-online-pulse");
        });
    }
}

async function refreshOnlineCount(force = false) {
    const cfg = window.CURRENT_RT_CONFIG || {};
    if (cfg.watchOnlineCount === false) return;

    const nowMs = Date.now();
    if (!force && _lastOnlineCountRefreshMs > 0 && (nowMs - _lastOnlineCountRefreshMs) < 20000) {
        return;
    }
    _lastOnlineCountRefreshMs = nowMs;

    try {
        const urlParams = new URLSearchParams(window.location.search); 
        const currentQuizId = urlParams.get('id') || (typeof examData !== 'undefined' && examData ? (examData.id || "") : "");
        const client = (typeof getSupabaseClient === 'function') ? getSupabaseClient() : supabaseClient;
        if (!currentQuizId || !client) return;

        const activeThreshold = nowMs - (15 * 60 * 1000);
        let { count, error } = await client
            .from('active_sessions')
            .select('sbd', { count: 'exact', head: true })
            .eq('quiz_id', currentQuizId)
            .gte('last_ping', activeThreshold);

        if (!error && count !== null) {
            window.localOnlineCount = Math.max(1, count);
        }
        
        const countEl = document.getElementById("nav-online-val");
        if (countEl) countEl.innerText = window.localOnlineCount;
    } catch(e) {}
}

async function handleOnlineCountClick() {
    let isAdmin = false;
    try {
        const urlParams = new URLSearchParams(window.location.search);
        if (urlParams.get('admin') === '1') isAdmin = true;
        
        const logged = safeLocal.getItem("adminLoggedInSession");
        const exp = safeLocal.getItem("admin_expires_at");
        if (logged === "true" && exp && Date.now() < parseInt(exp, 10)) {
            isAdmin = true;
        }
    } catch(e) {}

    if (isAdmin) {
        const box = document.getElementById("nav-online-box");
        if (box) box.style.opacity = "0.5";
        await refreshOnlineCount(true);
        if (box) box.style.opacity = "1";
        triggerOnlineBoxAnimation();
        if (typeof showTimeChangeToast === 'function') {
            showTimeChangeToast(`🔄 Admin: Đã đồng bộ sĩ số thực tế (${window.localOnlineCount} em)!`);
        }
    } else {
        if (typeof showTimeChangeToast === 'function') {
            showTimeChangeToast(`👥 Đang có ${window.localOnlineCount} bạn cùng thi.`);
        }
    }
}

function startOnlineRealtimeWatcher(quizId) {
    const cfg = window.CURRENT_RT_CONFIG || {};
    if (cfg.watchOnlineCount === false) return;

    const client = (typeof getSupabaseClient === 'function') ? getSupabaseClient() : supabaseClient;
    if (!quizId || !client) return;
    if (onlineRealtimeChannel) {
        try { client.removeChannel(onlineRealtimeChannel); } catch(e) {}
        onlineRealtimeChannel = null;
    }

    onlineRealtimeChannel = client.channel(`online_count_${quizId}_${Date.now()}`)
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'active_sessions', filter: `quiz_id=eq.${quizId}` }, () => {
            window.localOnlineCount++;
            const countEl = document.getElementById("nav-online-val");
            if (countEl) countEl.innerText = window.localOnlineCount;
            triggerOnlineBoxAnimation();
        })
        .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'active_sessions', filter: `quiz_id=eq.${quizId}` }, () => {
            window.localOnlineCount = Math.max(1, window.localOnlineCount - 1);
            const countEl = document.getElementById("nav-online-val");
            if (countEl) countEl.innerText = window.localOnlineCount;
            triggerOnlineBoxAnimation();
        })
        .subscribe();
}

function startForceSubmitWatcher(quizId) {
    const cfg = window.CURRENT_RT_CONFIG || {};
    if (cfg.watchForceSubmit === false) return;

    const client = (typeof getSupabaseClient === 'function') ? getSupabaseClient() : supabaseClient;
    if (!quizId || !client) return;

    if (forceSubmitRealtimeChannel) {
        try { client.removeChannel(forceSubmitRealtimeChannel); } catch(e) {}
        forceSubmitRealtimeChannel = null;
    }

    const sbd = document.getElementById("student-id")?.value.trim() || safeLocal.getItem("saved_student_sbd") || "";
    const cleanSbd = (sbd || "user").replace(/[^a-zA-Z0-9]/g, '_').toLowerCase();

    forceSubmitRealtimeChannel = client.channel(`exam_force_submit_${quizId}`)
        .on('broadcast', { event: 'FORCE_SUBMIT' }, payload => {
            if (isSubmitted) return;
            const data = payload.payload;
            if (!data) return;

            const targetSbd = String(data.sbd || data.targetSbd || "").trim().toLowerCase();
            const mySbdClean = cleanSbd;
            const myRawSbd = String(sbd).trim().toLowerCase();

            if (targetSbd === 'all' || targetSbd === mySbdClean || targetSbd === myRawSbd) {
                if (typeof showTimeChangeToast === 'function') {
                    showTimeChangeToast("⚡ Giáo viên đã gửi lệnh thu bài ép buộc! Đang nộp bài...");
                }
                setTimeout(() => {
                    if (typeof window.executeSubmitExam === 'function') {
                        window.executeSubmitExam(true);
                    }
                }, 400);
            }
        })
        .on('broadcast', { event: 'TEMP_DRAFT_CAPTURE' }, payload => {
            if (isSubmitted || !examStartTime) return;
            if (typeof showTimeChangeToast === 'function') {
                showTimeChangeToast("📋 Thầy vừa thu bài tạm thời! Điểm nháp đang được gửi sang Drive...");
            }
            if (typeof sendCurrentDraftToGoogleSheetTemp === 'function') {
                sendCurrentDraftToGoogleSheetTemp();
            }
        })
        .subscribe();
}

async function startPresenceSystem(sId) {
    await loadRealtimeExamConfig();
    const cfg = window.CURRENT_RT_CONFIG || {};

    const cleanSbd = (sId || "user").replace(/[^a-zA-Z0-9]/g, '_');
    const urlParams = new URLSearchParams(window.location.search); 
    const currentQuizId = urlParams.get('id') || "";

    if (cfg.watchOnlineCount !== false && currentQuizId) {
        startOnlineRealtimeWatcher(currentQuizId);
        refreshOnlineCount(false);
    } else {
        const onlineBox = document.getElementById("nav-online-box");
        if (onlineBox) onlineBox.style.display = "none";
    }

    if (cfg.watchForceSubmit !== false && currentQuizId) {
        startForceSubmitWatcher(currentQuizId);
    }

    const parsedInterval = parseInt(cfg.pingIntervalSec, 10);
    const intervalSec = !isNaN(parsedInterval) ? parsedInterval : 60;
    if (presenceInterval) {
        clearInterval(presenceInterval);
        presenceInterval = null;
    }

    if (intervalSec > 0) {
        updatePresence(cleanSbd, true);
        presenceInterval = setInterval(() => { 
            updatePresence(cleanSbd, false); 
        }, intervalSec * 1000);
    }

    flushPendingTabLogs();
}

const _activeSessionInFlight = new Map();
const _activeSessionLastSync = new Map();
let _activeSessionsConflictMode = 'composite';

async function upsertActiveSessionSafe(client, sessionPayload, options = {}) {
    if (!client || !sessionPayload || !sessionPayload.quiz_id || !sessionPayload.sbd) {
        return { data: null, error: null };
    }

    const quizId = String(sessionPayload.quiz_id).trim();
    const sbd = String(sessionPayload.sbd).trim();
    const lockKey = `${quizId}__${sbd}`;
    const minIntervalMs = (typeof options.minIntervalMs === 'number') ? options.minIntervalMs : 4000;
    const nowMs = Date.now();

    if (_activeSessionInFlight.has(lockKey)) {
        return _activeSessionInFlight.get(lockKey);
    }

    const lastSyncedAt = _activeSessionLastSync.get(lockKey) || 0;
    if (!options.force && lastSyncedAt > 0 && (nowMs - lastSyncedAt) < minIntervalMs) {
        return { data: null, error: null, skipped: true };
    }

    const runPromise = (async () => {
        try {
            let res;
            if (_activeSessionsConflictMode === 'composite') {
                res = await client
                    .from('active_sessions')
                    .upsert([sessionPayload], { onConflict: 'quiz_id,sbd' });
            } else {
                res = await client
                    .from('active_sessions')
                    .upsert([sessionPayload]);
            }

            if (!res.error) {
                _activeSessionLastSync.set(lockKey, Date.now());
                return res;
            }

            const errCode = String(res.error.code || "");
            const errMsg = String(res.error.message || "").toLowerCase();

            // Fallback nếu bảng active_sessions trên DB không khai báo khóa kép (quiz_id, sbd)
            if (_activeSessionsConflictMode === 'composite' && (errCode === "42P10" || errMsg.includes("no unique or exclusion constraint"))) {
                _activeSessionsConflictMode = 'default_pk';
                const resDefaultPk = await client
                    .from('active_sessions')
                    .upsert([sessionPayload]);

                if (!resDefaultPk.error) {
                    _activeSessionLastSync.set(lockKey, Date.now());
                    return resDefaultPk;
                }
                res = resDefaultPk;
            }

            // Fallback cuối nếu vẫn báo 23505 (ví dụ PK chỉ là cột sbd)
            const code2 = String(res.error?.code || "");
            const msg2 = String(res.error?.message || "").toLowerCase();
            if (code2 === "23505" || msg2.includes("duplicate key") || msg2.includes("active_sessions_pkey")) {
                const { quiz_id: _q, sbd: _s, ...updateFields } = sessionPayload;
                const resUpd = await client
                    .from('active_sessions')
                    .update(updateFields)
                    .match({ quiz_id: quizId, sbd: sbd })
                    .select('sbd');

                if (!resUpd.error && Array.isArray(resUpd.data) && resUpd.data.length > 0) {
                    _activeSessionLastSync.set(lockKey, Date.now());
                    return resUpd;
                }

                const resUpdBySbd = await client
                    .from('active_sessions')
                    .update(sessionPayload)
                    .eq('sbd', sbd);

                if (!resUpdBySbd.error) {
                    _activeSessionLastSync.set(lockKey, Date.now());
                }
                return resUpdBySbd;
            }

            return res;
        } finally {
            _activeSessionInFlight.delete(lockKey);
        }
    })();

    _activeSessionInFlight.set(lockKey, runPromise);
    return runPromise;
}

async function updatePresence(cleanSbd, force = false) {
    try {
        const client = (typeof getSupabaseClient === 'function') ? getSupabaseClient() : supabaseClient;
        const urlParams = new URLSearchParams(window.location.search); 
        const currentQuizId = urlParams.get('id') || "";
        if (!currentQuizId || isSubmitted || (typeof isSubmittingInProgress !== 'undefined' && isSubmittingInProgress) || !client) return;

        const nowMs = Date.now();
        if (!force && _lastPresencePingMs > 0 && (nowMs - _lastPresencePingMs) < 15000) {
            return;
        }
        _lastPresencePingMs = nowMs;

        const sId = document.getElementById("student-id")?.value.trim() || cleanSbd;
        const sName = document.getElementById("student-name")?.value.trim() || "Thí sinh";
        const sClass = document.getElementById("student-class")?.value.trim() || "Lớp";
        const currentCat = typeof getExamCategory === 'function' ? getExamCategory() : "them-11";
        const strictClassName = typeof getStrictStandardClassName === 'function'
            ? getStrictStandardClassName(sClass || currentCat, sId)
            : sClass;

        const currentAttempt = window.currentStudentAttemptNumber || 1;
        const originStored = safeLocal.getItem(`exam_start_time_origin_${currentQuizId}_${cleanSbd}_lan${currentAttempt}`);
        const parsedOrigin = originStored ? parseInt(originStored, 10) : NaN;
        const reliableStartTime = (!isNaN(parsedOrigin) && parsedOrigin > 0) ? parsedOrigin : (examStartTime || nowMs);

        const sessionPayload = {
            quiz_id: currentQuizId,
            sbd: cleanSbd,
            name: sName,
            class_name: strictClassName,
            category_id: currentCat,
            is_free: !(typeof findStudentFromDatabase === 'function' && findStudentFromDatabase(sId, currentCat)),
            ma_de: typeof getMaDe === 'function' ? getMaDe() : "101",
            exam_title: typeof EXAM_NAME !== 'undefined' ? EXAM_NAME : "Đề thi",
            start_time: reliableStartTime,
            last_ping: nowMs
        };

        await upsertActiveSessionSafe(client, sessionPayload, { minIntervalMs: 4000 });
    } catch(e) {}
}

function clearPresence(sId, quizIdOverride = null) {
    if (presenceInterval) {
        clearInterval(presenceInterval);
        presenceInterval = null;
    }
    const client = (typeof getSupabaseClient === 'function') ? getSupabaseClient() : supabaseClient;
    
    if (onlineRealtimeChannel && client) {
        try { client.removeChannel(onlineRealtimeChannel); } catch(e) {}
        onlineRealtimeChannel = null;
    }
    if (forceSubmitRealtimeChannel && client) {
        try { client.removeChannel(forceSubmitRealtimeChannel); } catch(e) {}
        forceSubmitRealtimeChannel = null;
    }

    const cleanSbd = (sId || "user").replace(/[^a-zA-Z0-9]/g, '_');
    const urlParams = new URLSearchParams(window.location.search); 
    const currentQuizId = quizIdOverride || urlParams.get('id') || (typeof examData !== 'undefined' && examData && examData.id) || "";

    if (client && currentQuizId) {
        _activeSessionLastSync.delete(`${currentQuizId}__${cleanSbd}`);
        client.from('active_sessions').delete().match({ quiz_id: currentQuizId, sbd: cleanSbd }).then();
    }
}

function showTimeChangeToast(message) {
    const toast = document.getElementById("time-change-toast"); 
    const msg = document.getElementById("time-change-toast-msg");
    if (!toast || !msg) return; 
    msg.innerText = message; 
    toast.classList.add("show");
    setTimeout(() => { toast.classList.remove("show"); }, 4500);
}

function startTimeWatcherRealtime(quizId) {
    const cfg = window.CURRENT_RT_CONFIG || {};
    if (cfg.watchTimeConfig === false) return;

    const client = (typeof getSupabaseClient === 'function') ? getSupabaseClient() : supabaseClient;
    if (!quizId || !client) return;
    if (realtimeConfigChannel) { 
        try { client.removeChannel(realtimeConfigChannel); } catch(e) {}
    }

    realtimeConfigChannel = client.channel(`exam_config_${quizId}`)
        .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'quizzes', filter: `id=eq.${quizId}` }, payload => {
            const freshData = payload.new;
            if (!freshData || isSubmitted || !examStartTime) return;

            let shouldRefreshTimer = false;
            const freshMins = parseInt(freshData.time_limit_minutes, 10);
            if (!isNaN(freshMins) && freshMins > 0 && freshMins !== TIME_LIMIT_MINUTES) {
                TIME_LIMIT_MINUTES = freshMins;
                totalTimeSeconds = TIME_LIMIT_MINUTES * 60;
                shouldRefreshTimer = true;
                showTimeChangeToast(`⏱ Giáo viên vừa cập nhật thời gian: ${TIME_LIMIT_MINUTES} phút!`);
            }

            if (freshData.exam_start_time !== undefined || freshData.exam_end_time !== undefined) {
                const prevStart = examData ? (examData.examStartTimeStr || examData.exam_start_time || null) : null;
                const prevEnd = examData ? (examData.examEndTimeStr || examData.exam_end_time || null) : null;
                const nextStart = freshData.exam_start_time !== undefined ? (freshData.exam_start_time || null) : prevStart;
                const nextEnd = freshData.exam_end_time !== undefined ? (freshData.exam_end_time || null) : prevEnd;
                const isScheduleChanged = (String(prevStart || "") !== String(nextStart || "")) || (String(prevEnd || "") !== String(nextEnd || ""));

                if (examData) {
                    if (freshData.exam_start_time !== undefined) {
                        examData.exam_start_time = freshData.exam_start_time;
                        examData.examStartTimeStr = freshData.exam_start_time;
                    }
                    if (freshData.exam_end_time !== undefined) {
                        examData.exam_end_time = freshData.exam_end_time;
                        examData.examEndTimeStr = freshData.exam_end_time;
                    }
                }
                const noticeEl = document.getElementById("exam-time-notice");
                if (noticeEl) {
                    const st = nextStart ? new Date(nextStart).toLocaleString("vi-VN") : "";
                    const et = nextEnd ? new Date(nextEnd).toLocaleString("vi-VN") : "";
                    if (st && et) {
                        noticeEl.innerText = `⏱ Mở từ: ${st} - Đến: ${et}`;
                        noticeEl.style.display = "inline-block";
                    } else if (et) {
                        noticeEl.innerText = `⏱ Hạn đóng đề: ${et}`;
                        noticeEl.style.display = "inline-block";
                    } else if (st) {
                        noticeEl.innerText = `⏱ Mở từ: ${st}`;
                        noticeEl.style.display = "inline-block";
                    } else {
                        noticeEl.style.display = "none";
                    }
                }
                if (isScheduleChanged) {
                    shouldRefreshTimer = true;
                    showTimeChangeToast(`📅 Giáo viên vừa cập nhật lại khung giờ làm bài!`);
                }
            }

            if (shouldRefreshTimer) {
                const urlParams = new URLSearchParams(window.location.search);
                const isAdminPreview = (urlParams.get('admin') === '1');
                remainingSeconds = (typeof computeEffectiveRemainingSeconds === 'function')
                    ? computeEffectiveRemainingSeconds(examStartTime, isAdminPreview)
                    : Math.max(0, totalTimeSeconds - Math.max(0, Math.floor((Date.now() - examStartTime) / 1000)));

                const timerVal = document.getElementById("nav-timer-val");
                const timerBox = document.getElementById("nav-timer-box");
                if (timerVal && typeof formatHHMMSS === 'function') {
                    timerVal.innerText = formatHHMMSS(remainingSeconds);
                }
                if (timerBox) {
                    timerBox.classList.add("timer-updated");
                    setTimeout(() => timerBox.classList.remove("timer-updated"), 2000);
                }
                if (typeof startCountdownTimer === 'function' && (typeof isExamLocked === 'undefined' || !isExamLocked) && remainingSeconds > 0) {
                    startCountdownTimer();
                }
            }

            if (freshData.show_online_count !== undefined) {
                if (examData) examData.show_online_count = freshData.show_online_count;
                applyOnlineCountVisibility();
            }

            if (freshData.title && freshData.title !== EXAM_NAME) {
                EXAM_NAME = freshData.title;
                if (examData) examData.title = freshData.title;
                const bannerTitle = document.getElementById("banner-title");
                if (bannerTitle) bannerTitle.innerText = freshData.title;
            }
        }).subscribe();
}

function setupBackPrevention() { 
    try {
        window.history.pushState({ page: 'quiz' }, "", ""); 
        window.addEventListener('popstate', function () { 
            if (!isSubmitted && examStartTime) { 
                window.history.pushState({ page: 'quiz' }, "", ""); 
                if (typeof showTimeChangeToast === 'function') {
                    showTimeChangeToast("⚠️ BẠN ĐANG TRONG BÀI THI! Hãy làm bài và bấm nút NỘP BÀI.");
                }
            } 
        }); 

        window.addEventListener('beforeunload', function (e) { 
            if (!isSubmitted && examStartTime) { 
                if (typeof window.__saveExamState === 'function') window.__saveExamState(); 
                e.preventDefault(); 
                e.returnValue = 'Bài làm của bạn chưa được nộp. Dữ liệu đã được lưu tạm an toàn.'; 
            } 
        });

        window.addEventListener('pagehide', function() {
            if (!isSubmitted && examStartTime) {
                if (typeof window.__saveExamState === 'function') window.__saveExamState();
            }
        });

        // Chống lỗi Back-Forward Cache (bfcache) trên iOS Safari / Android Chrome làm hồi sinh trang thi cũ sau khi đã nộp
        window.addEventListener('pageshow', function(event) {
            if (event && event.persisted) {
                const urlParams = new URLSearchParams(window.location.search);
                const isAdminOrReview = (urlParams.get('admin') === '1' || urlParams.get('review') === '1');
                if (!isAdminOrReview && (isSubmitted || safeLocal.getItem("last_submission_cleared") === "true")) {
                    window.location.replace("./index.html");
                }
            }
        });
    } catch(e) {}

    window.addEventListener('online', function() { 
        const banner = document.getElementById("net-status-banner");
        if (banner) banner.style.display = "none"; 
        checkPendingSubmissionOnLoad();
        flushPendingTabLogs();
    }); 
    window.addEventListener('offline', function() { 
        const banner = document.getElementById("net-status-banner");
        if (banner) banner.style.display = "block"; 
        updateTopBackupStatus(false);
    }); 
}

function updateTopBackupStatus(isServerConfirmed = false) {
    const statusText = document.getElementById("backup-status-text");
    const statusIcon = document.getElementById("backup-status-icon");
    const indicator = document.getElementById("backup-status-indicator");
    const resendBtn = document.getElementById("btn-universal-resend");

    if (isServerConfirmed) {
        if (statusText) statusText.innerText = "✅ Đã lưu máy chủ an toàn 100%";
        if (statusIcon) statusIcon.innerText = "🟢";
        if (indicator) indicator.className = "backup-status-indicator synced";
        if (resendBtn) resendBtn.style.display = "none";
    } else {
        const hasPending = Boolean(safeLocal.getItem("pending_exam_submission"));
        if (hasPending) {
            if (statusText) statusText.innerText = "⚠️ Chưa gửi thành công lên máy chủ (Đã bảo lưu an toàn)";
            if (statusIcon) statusIcon.innerText = "🔴";
            if (indicator) indicator.className = "backup-status-indicator pending";
            if (resendBtn) resendBtn.style.display = "inline-flex";
        } else {
            if (statusText) statusText.innerText = "";
            if (statusIcon) statusIcon.innerText = "";
            if (indicator) indicator.className = "backup-status-indicator";
            if (resendBtn) resendBtn.style.display = "none";
        }
    }
}

async function checkPendingSubmissionOnLoad() { 
    try { 
        let raw = safeLocal.getItem("pending_exam_submission"); 
        if (!raw && typeof examIndexedDB !== 'undefined') {
            const list = await examIndexedDB.getAll('pending_submissions');
            if (list && list.length > 0) {
                raw = JSON.stringify(list[0].payload);
            }
        }
        if (raw) { 
            const parsed = JSON.parse(raw); 
            if (parsed && (parsed.studentName || parsed.studentId || parsed.student_name)) { 
                pendingSubmissionPayload = parsed; 
                updateTopBackupStatus(false);
                return;
            } 
        } 
    } catch(e) {} 
    updateTopBackupStatus(isSubmitted);
}

// =========================================================================
// HÀNG ĐỢI GỬI LOG CHUYỂN TAB CÓ RETRY + FALLBACK SCHEMA KHÔNG CẦN duration_sec
// =========================================================================
function readPendingTabLogsQueue() {
    try {
        const raw = safeLocal.getItem(PENDING_TAB_LOGS_KEY);
        const arr = raw ? JSON.parse(raw) : [];
        return Array.isArray(arr) ? arr : [];
    } catch(e) {
        return [];
    }
}

function writePendingTabLogsQueue(arr) {
    try {
        if (!arr || arr.length === 0) safeLocal.removeItem(PENDING_TAB_LOGS_KEY);
        else safeLocal.setItem(PENDING_TAB_LOGS_KEY, JSON.stringify(arr.slice(-30)));
    } catch(e) {}
}

async function insertTabLogWithRetry(client, row) {
    const delays = [0, 1500, 4000];
    let payloadToSend = { ...row };

    for (let i = 0; i < delays.length; i++) {
        if (delays[i] > 0) {
            await new Promise(r => setTimeout(r, delays[i]));
        }
        try {
            const { error } = await client.from('cheating_logs').insert([payloadToSend]);
            if (!error) return true;

            const errMsg = String(error.message || "").toLowerCase();
            const errCode = String(error.code || "");
            if (
                payloadToSend.duration_sec !== undefined &&
                (errCode === "42703" || errCode === "PGRST204" || errMsg.includes("duration_sec") || errMsg.includes("column"))
            ) {
                const { duration_sec, ...fallbackRow } = payloadToSend;
                payloadToSend = fallbackRow;
                const { error: errFallback } = await client.from('cheating_logs').insert([payloadToSend]);
                if (!errFallback) return true;
            }
        } catch(e) {}
    }
    return false;
}

async function flushPendingTabLogs() {
    if (_isFlushingTabLogs) return;
    if (typeof navigator !== "undefined" && navigator.onLine === false) return;
    const client = (typeof getSupabaseClient === 'function') ? getSupabaseClient() : supabaseClient;
    if (!client) return;

    const queue = readPendingTabLogsQueue();
    if (queue.length === 0) return;

    _isFlushingTabLogs = true;
    try {
        const remaining = [];
        for (let i = 0; i < queue.length; i++) {
            const ok = await insertTabLogWithRetry(client, queue[i]);
            if (!ok) {
                remaining.push(...queue.slice(i));
                break;
            }
        }
        writePendingTabLogsQueue(remaining);
    } finally {
        _isFlushingTabLogs = false;
    }
}

function sendTabSwitchLog(switchCount, durationStr, durationSec = 0) { 
    let sId = document.getElementById("student-id") ? document.getElementById("student-id").value.trim() : (safeLocal.getItem("saved_student_sbd") || ""); 
    let sName = document.getElementById("student-name") ? document.getElementById("student-name").value.trim() : (safeLocal.getItem("saved_student_name") || ""); 
    let sClass = document.getElementById("student-class") ? document.getElementById("student-class").value.trim() : (safeLocal.getItem("saved_student_class") || ""); 
    const currentCat = getExamCategory(); 
    const urlParams = new URLSearchParams(window.location.search); 
    const currentQuizId = urlParams.get('id') || (typeof examData !== 'undefined' && examData ? examData.id : "") || "";

    const row = {
        quiz_id: currentQuizId,
        sbd: (sId || "user").replace(/[^a-zA-Z0-9]/g, '_'),
        student_name: sName || "Chưa nhập",
        student_class: sClass || "Chưa nhập",
        category_id: currentCat,
        switch_count: switchCount,
        duration_str: durationStr,
        duration_sec: durationSec
    };

    const queue = readPendingTabLogsQueue();
    queue.push(row);
    writePendingTabLogsQueue(queue);
    flushPendingTabLogs();
}

function finalizePendingTabLeaveIfAny(isAdminPreviewUrl = false) {
    if (isTabHidden && leaveTime > 0) {
        isTabHidden = false;
        const durationSec = Math.max(1, Math.round((Date.now() - leaveTime) / 1000));
        leaveTime = 0;
        const durationStr = formatFullTabDuration(durationSec);
        const shortDur = formatShortTabDuration(durationSec);
        if (!Array.isArray(tabSwitchDurations)) tabSwitchDurations = [];
        tabSwitchDurations.push(shortDur);
        tabSwitchCount = Math.max(tabSwitchCount, tabSwitchDurations.length);
        if (!isAdminPreviewUrl) {
            sendTabSwitchLog(tabSwitchCount, durationStr, durationSec);
        }
        return { durationSec, durationStr, shortDur };
    }
    return null;
}

document.addEventListener("visibilitychange", async function() { 
    if (wakeLockSentinel === null && !document.hidden) { 
        await requestWakeLock(); 
    }
    if (typeof hasInitExamEngine !== 'undefined' && !hasInitExamEngine) return;
    if (!examStartTime || !totalTimeSeconds || isSubmitted || (typeof isExamLocked !== 'undefined' && isExamLocked)) return; 

    const sId = document.getElementById("student-id")?.value.trim() || safeLocal.getItem("saved_student_sbd") || "";
    const cleanSbd = (sId || "user").replace(/[^a-zA-Z0-9]/g, '_');

    const urlParams = new URLSearchParams(window.location.search);
    const isAdminPreviewUrl = (urlParams.get('admin') === '1');

    if (!document.hidden) {
        if (!isAdminPreviewUrl) {
            updatePresence(cleanSbd, false);

            const remNow = (typeof computeEffectiveRemainingSeconds === 'function')
                ? computeEffectiveRemainingSeconds(examStartTime, false)
                : (totalTimeSeconds - Math.floor((Date.now() - examStartTime) / 1000));
            if (remNow <= 0) {
                const elapsedSecNow = Math.max(0, Math.floor((Date.now() - examStartTime) / 1000));
                const ansCountNow = (window.SECURE_VAULT && window.SECURE_VAULT.userAnswers)
                    ? Object.keys(window.SECURE_VAULT.userAnswers).length
                    : 0;
                if (elapsedSecNow <= 15 && ansCountNow === 0) {
                    window.location.replace("./index.html");
                    return;
                }
                finalizePendingTabLeaveIfAny(false);
                if (typeof window.__saveExamState === 'function') window.__saveExamState();
                if (typeof window.executeSubmitExam === 'function') {
                    window.executeSubmitExam(true);
                    return;
                }
            }
        }
    }

    if (document.hidden) { 
        if (!isTabHidden) { 
            isTabHidden = true; 
            leaveTime = Date.now(); 
            if (!Array.isArray(tabSwitchDurations)) tabSwitchDurations = [];
            tabSwitchCount = Math.max(tabSwitchCount, tabSwitchDurations.length) + 1; 
            if (!isAdminPreviewUrl && typeof window.__saveExamState === 'function') window.__saveExamState();
        } 
    } else { 
        if (isTabHidden && leaveTime > 0) { 
            const finalized = finalizePendingTabLeaveIfAny(isAdminPreviewUrl);
            if (!isAdminPreviewUrl && typeof window.__saveExamState === 'function') {
                window.__saveExamState();
            }
            if (finalized && typeof showTimeChangeToast === 'function') {
                showTimeChangeToast(`⚠️ Bạn vừa rời bài thi ${finalized.durationStr} (Lần ${tabSwitchCount})!`);
            }
        } else if (!isAdminPreviewUrl) {
            flushPendingTabLogs();
        }
    } 
});

window.addEventListener("focus", function() {
    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.get('admin') === '1') return;
    if (examStartTime && !isSubmitted) {
        const sId = document.getElementById("student-id")?.value.trim() || safeLocal.getItem("saved_student_sbd") || "";
        const cleanSbd = (sId || "user").replace(/[^a-zA-Z0-9]/g, '_');
        updatePresence(cleanSbd, false);
        flushPendingTabLogs();
    }
});

window.upsertActiveSessionSafe = upsertActiveSessionSafe;
window.trackVisitFromExamRoom = trackVisitFromExamRoom;
window.startForceSubmitWatcher = startForceSubmitWatcher;
window.updateTopBackupStatus = updateTopBackupStatus;
window.refreshOnlineCount = refreshOnlineCount;
window.applyOnlineCountVisibility = applyOnlineCountVisibility;
window.handleOnlineCountClick = handleOnlineCountClick;
window.startPresenceSystem = startPresenceSystem;
window.clearPresence = clearPresence;
window.checkPendingSubmissionOnLoad = checkPendingSubmissionOnLoad;
window.getStorageKey = getStorageKey;
window.checkAndDisplayAttemptNoticeOnStudentCard = checkAndDisplayAttemptNoticeOnStudentCard;
window.loadRealtimeExamConfig = loadRealtimeExamConfig;
window.finalizePendingTabLeaveIfAny = finalizePendingTabLeaveIfAny;
window.flushPendingTabLogs = flushPendingTabLogs;
window.formatShortTabDuration = formatShortTabDuration;
