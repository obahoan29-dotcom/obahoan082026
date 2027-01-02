// =========================================================
// FILE: portal-ui-core.js (BẢN SUPABASE TỐI ƯU HIỂN THỊ TỨC THÌ 0s, CHỐNG TREO ICON TAB, ĐỒNG BỘ BANNER/AVATAR/THEME)
// =========================================================

let activeDayThemCatId = null;
let activeChinhKhoaRow1CatId = null;
let activeChinhKhoaRow2CatId = null;
let activeDantriCatId = null;

let currentActiveArticleItem = null;
let currentActiveArticleCatId = "nhac-nho";
let currentTargetAvatarItemId = null;
let currentTargetAvatarCatId = "nhac-nho";

const categoryExpandedState = {};

const PORTAL_LINKS_CACHE_TTL_MS = 5 * 60 * 1000; // 5 phút cache cho học sinh qua localStorage

const SITE_APPEARANCE_CACHE_KEY = "cached_site_appearance_config";
const SAFE_FALLBACK_BANNER_SVG = "data:image/svg+xml;utf8,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 1200 220'%3E%3Cdefs%3E%3ClinearGradient id='g' x1='0' y1='0' x2='1' y2='1'%3E%3Cstop offset='0%25' stop-color='%230f172a'/%3E%3Cstop offset='50%25' stop-color='%231e3a8a'/%3E%3Cstop offset='100%25' stop-color='%230284c7'/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect width='1200' height='220' fill='url(%23g)'/%3E%3Ccircle cx='980' cy='50' r='120' fill='rgba(255,255,255,0.06)'/%3E%3Ccircle cx='180' cy='180' r='90' fill='rgba(56,189,248,0.12)'/%3E%3C/svg%3E";
const SAFE_FALLBACK_AVATAR_SVG = "data:image/svg+xml;utf8,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 120 120'%3E%3Cdefs%3E%3ClinearGradient id='av' x1='0' y1='0' x2='1' y2='1'%3E%3Cstop offset='0%25' stop-color='%230284c7'/%3E%3Cstop offset='100%25' stop-color='%237c3aed'/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect width='120' height='120' rx='24' fill='url(%23av)'/%3E%3Ctext x='60' y='74' font-size='52' text-anchor='middle' fill='white' font-family='Arial, sans-serif' font-weight='bold'%3EO%3C/text%3E%3C/svg%3E";
const VALID_SITE_THEMES = ["light", "dark", "vibrant", "mint", "sunset"];

function getDefaultSiteAppearanceConfig() {
    return {
        bannerUrl: (typeof TOP_BANNER_URL !== "undefined" && TOP_BANNER_URL && !String(TOP_BANNER_URL).includes("catbox.moe"))
            ? TOP_BANNER_URL
            : "https://images.unsplash.com/photo-1516321318423-f06f85e504b3?w=1200&q=80&auto=format&fit=crop",
        bannerDriveFallbackUrl: "",
        bannerOverlay: 38,
        bannerPosition: "center center",
        avatarUrl: (typeof WEB_AVATAR_URL !== "undefined" && WEB_AVATAR_URL && !String(WEB_AVATAR_URL).includes("catbox.moe"))
            ? WEB_AVATAR_URL
            : "https://images.unsplash.com/photo-1509062522246-3755977927d7?w=256&q=80&auto=format&fit=crop",
        avatarDriveFallbackUrl: "",
        theme: "light",
        updatedAt: 0
    };
}

function sanitizeImageUrlForPortal(url, defaultUrl) {
    const raw = String(url || "").trim();
    if (!raw || raw.includes("catbox.moe")) return defaultUrl;
    return raw;
}

function getSavedSiteAppearanceConfig() {
    const defaults = getDefaultSiteAppearanceConfig();
    try {
        const raw = safeLocal.getItem(SITE_APPEARANCE_CACHE_KEY);
        if (!raw) return defaults;
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== "object") return defaults;
        const theme = VALID_SITE_THEMES.includes(parsed.theme) ? parsed.theme : "light";
        const overlay = Math.max(0, Math.min(80, isNaN(parseInt(parsed.bannerOverlay, 10)) ? defaults.bannerOverlay : parseInt(parsed.bannerOverlay, 10)));
        return {
            bannerUrl: sanitizeImageUrlForPortal(parsed.bannerUrl, defaults.bannerUrl),
            bannerDriveFallbackUrl: String(parsed.bannerDriveFallbackUrl || "").trim(),
            bannerOverlay: overlay,
            bannerPosition: String(parsed.bannerPosition || defaults.bannerPosition),
            avatarUrl: sanitizeImageUrlForPortal(parsed.avatarUrl, defaults.avatarUrl),
            avatarDriveFallbackUrl: String(parsed.avatarDriveFallbackUrl || "").trim(),
            theme: theme,
            updatedAt: Number(parsed.updatedAt) || 0
        };
    } catch (e) {
        return defaults;
    }
}

function attachSafeImageWithTimeout(imgEl, candidates, timeoutMs = 4500) {
    if (!imgEl) return;
    const queue = [];
    (candidates || []).forEach(u => {
        const s = String(u || "").trim();
        if (s && !s.includes("catbox.moe") && !queue.includes(s)) queue.push(s);
    });
    if (queue.length === 0) return;

    let idx = 0;
    let timer = null;
    const seqToken = (Number(imgEl.dataset.loadSeq || "0") + 1);
    imgEl.dataset.loadSeq = String(seqToken);

    const clearTimer = () => {
        if (timer) {
            clearTimeout(timer);
            timer = null;
        }
    };

    const tryNext = () => {
        if (imgEl.dataset.loadSeq !== String(seqToken)) return;
        clearTimer();
        if (idx >= queue.length) return;
        const nextUrl = queue[idx++];
        const isLast = (idx >= queue.length);

        if (!nextUrl.startsWith("data:")) {
            timer = setTimeout(() => {
                if (imgEl.dataset.loadSeq === String(seqToken) && !imgEl.complete) {
                    tryNext();
                }
            }, timeoutMs);
        }

        imgEl.onload = function () {
            clearTimer();
        };
        imgEl.onerror = function () {
            clearTimer();
            if (!isLast) tryNext();
        };
        if (imgEl.src !== nextUrl) {
            imgEl.src = nextUrl;
        } else if (imgEl.complete && imgEl.naturalWidth === 0 && !isLast) {
            tryNext();
        } else {
            clearTimer();
        }
    };

    tryNext();
}

function applySiteAppearanceConfig(rawCfg, persistCache = false) {
    const defaults = getDefaultSiteAppearanceConfig();
    const cfg = Object.assign({}, defaults, rawCfg || {});
    cfg.theme = VALID_SITE_THEMES.includes(cfg.theme) ? cfg.theme : "light";
    cfg.bannerOverlay = Math.max(0, Math.min(80, isNaN(parseInt(cfg.bannerOverlay, 10)) ? defaults.bannerOverlay : parseInt(cfg.bannerOverlay, 10)));
    cfg.bannerUrl = sanitizeImageUrlForPortal(cfg.bannerUrl, defaults.bannerUrl);
    cfg.avatarUrl = sanitizeImageUrlForPortal(cfg.avatarUrl, defaults.avatarUrl);
    cfg.bannerPosition = cfg.bannerPosition || "center center";

    // 1. Áp dụng theme màu toàn trang
    try {
        document.documentElement.setAttribute("data-site-theme", cfg.theme);
    } catch (e) {}

    // 2. Áp dụng Overlay & vị trí ảnh Top Banner
    try {
        const bottomAlpha = (cfg.bannerOverlay / 100).toFixed(2);
        const topAlpha = (Math.max(0, cfg.bannerOverlay - 22) / 100).toFixed(2);
        document.documentElement.style.setProperty(
            "--banner-overlay-bg",
            `linear-gradient(to bottom, rgba(15,23,42,${topAlpha}) 0%, rgba(15,23,42,${bottomAlpha}) 100%)`
        );
    } catch (e) {}

    const topImg = document.getElementById("top-banner-img");
    if (topImg) {
        topImg.style.objectPosition = cfg.bannerPosition;
        attachSafeImageWithTimeout(topImg, [
            cfg.bannerUrl,
            cfg.bannerDriveFallbackUrl,
            defaults.bannerUrl,
            SAFE_FALLBACK_BANNER_SVG
        ], 4500);
    }

    const avatarImg = document.getElementById("web-avatar-img");
    if (avatarImg) {
        attachSafeImageWithTimeout(avatarImg, [
            cfg.avatarUrl,
            cfg.avatarDriveFallbackUrl,
            defaults.avatarUrl,
            SAFE_FALLBACK_AVATAR_SVG
        ], 4500);
    }

    if (persistCache) {
        try {
            safeLocal.setItem(SITE_APPEARANCE_CACHE_KEY, JSON.stringify(cfg));
        } catch (e) {}
    }

    window.__CURRENT_SITE_APPEARANCE = cfg;
    return cfg;
}

window.getSavedSiteAppearanceConfig = getSavedSiteAppearanceConfig;
window.applySiteAppearanceConfig = applySiteAppearanceConfig;
window.getDefaultSiteAppearanceConfig = getDefaultSiteAppearanceConfig;

const DEFAULT_PADLET_LINKS = [
    {
        id: "tuluan_11a",
        firebaseId: "tuluan_11a",
        categoryId: "tu-luan-padlet",
        title: "11A nộp bài tự luận Google Drive",
        date: "16/09/2026 - 10:00",
        timestamp: 1773630004,
        url: "#",
        badgeText: "HOT",
        isDoc: true,
        avatar: "https://cdn-icons-png.flaticon.com/512/3074/3074058.png"
    },
    {
        id: "tuluan_11c",
        firebaseId: "tuluan_11c",
        categoryId: "tu-luan-padlet",
        title: "11C nộp bài tự luận Google Drive",
        date: "16/09/2026 - 10:00",
        timestamp: 1773630003,
        url: "#",
        badgeText: "HOT",
        isDoc: true,
        avatar: "https://cdn-icons-png.flaticon.com/512/3074/3074058.png"
    },
    {
        id: "tuluan_10p",
        firebaseId: "tuluan_10p",
        categoryId: "tu-luan-padlet",
        title: "10P nộp bài tự luận Google Drive",
        date: "16/09/2026 - 10:00",
        timestamp: 1773630002,
        url: "#",
        badgeText: "HOT",
        isDoc: true,
        avatar: "https://cdn-icons-png.flaticon.com/512/3074/3074058.png"
    },
    {
        id: "tuluan_11e",
        firebaseId: "tuluan_11e",
        categoryId: "tu-luan-padlet",
        title: "11E nộp bài tự luận Google Drive",
        date: "16/09/2026 - 10:00",
        timestamp: 1773630001,
        url: "#",
        badgeText: "HOT",
        isDoc: true,
        avatar: "https://cdn-icons-png.flaticon.com/512/3074/3074058.png"
    }
];

document.addEventListener("DOMContentLoaded", async function() {
    initBannerAndAvatars();
    if (typeof initTableSettings === "function") initTableSettings();
    if (typeof checkAdminSessionValidity === "function") checkAdminSessionValidity();

    // Chỉ dựng 50 icon mẫu khi là Admin để tránh làm quay tít tab trình duyệt của học sinh
    const isAdminAtBoot = (typeof isSafeAdminBypass === "function") ? isSafeAdminBypass() : Boolean(isAdminLoggedIn);
    if (isAdminAtBoot && typeof initAvatarGrid === "function") {
        initAvatarGrid(true);
    }
    const gearBtn = document.getElementById("gear-btn");
    if (gearBtn) {
        gearBtn.addEventListener("click", function () {
            if (typeof initAvatarGrid === "function") {
                initAvatarGrid(true);
            }
        });
    }

    const padletCat = CHINH_KHOA_CATEGORIES.find(c => c.id === "tu-luan-padlet");
    if (padletCat) padletCat.links = [...DEFAULT_PADLET_LINKS];

    // 1. NẠP DỮ LIỆU TỪ CACHE ĐỂ HIỂN THỊ NGAY LẬP TỨC 0s
    loadDataFromCache();
    refreshAllViews();

    // 2. NẠP DỮ LIỆU TỪ SUPABASE (CHỈ VẼ LẠI DOM NẾU DỮ LIỆU THỰC SỰ THAY ĐỔI -> HẾT NHẤP NHÁY 1 PHÁT)
    await loadDataFromSupabase();
    
    if (typeof initSiteVisitTracker === "function") initSiteVisitTracker();
});

function initBannerAndAvatars() {
    const savedAppearance = getSavedSiteAppearanceConfig();
    applySiteAppearanceConfig(savedAppearance, false);

    const botImg = document.getElementById("bottom-banner-img");
    if (botImg) {
        const safeBot = (typeof BOTTOM_BANNER_URL !== "undefined" && BOTTOM_BANNER_URL && !String(BOTTOM_BANNER_URL).includes("catbox.moe"))
            ? BOTTOM_BANNER_URL
            : "https://images.unsplash.com/photo-1503676260728-1c00da094a0b?w=1000&q=80&auto=format&fit=crop";
        attachSafeImageWithTimeout(botImg, [
            safeBot,
            "https://images.unsplash.com/photo-1497633762265-9d179a990aa6?w=1000&q=80&auto=format&fit=crop",
            SAFE_FALLBACK_BANNER_SVG
        ], 4500);
    }
}

function sortLinksNewestFirst(linksArray) {
    if (!Array.isArray(linksArray)) return [];
    return linksArray.sort((a, b) => {
        let tA = a.timestamp || (typeof parseDateString === 'function' ? parseDateString(a.date) : 0) || 0;
        let tB = b.timestamp || (typeof parseDateString === 'function' ? parseDateString(b.date) : 0) || 0;
        if (tB !== tA) return tB - tA;
        return (a.title || "").localeCompare(b.title || "");
    });
}

function processLinksData(links) {
    if (!Array.isArray(links)) return;
    const grouped = {};
    links.forEach(item => {
        const cat = item.category_id || item.categoryId;
        if (!grouped[cat]) grouped[cat] = [];
        grouped[cat].push({
            id: item.id,
            firebaseId: item.id,
            categoryId: cat,
            title: item.title,
            date: item.date,
            url: item.url,
            badgeText: item.badge_text || item.badgeText || "NONE",
            isHot: item.is_hot !== undefined ? item.is_hot : item.isHot,
            isDoc: item.is_doc !== undefined ? item.is_doc : item.isDoc,
            avatar: item.avatar,
            avatarSize: item.avatar_size || item.avatarSize || 48,
            timestamp: item.timestamp,
            isShuffled: item.is_shuffled !== undefined ? item.is_shuffled : item.isShuffled,
            allowFree: item.allow_free !== undefined ? item.allow_free : item.allowFree,
            scoringConfig: item.scoring_config || item.scoringConfig,
            timeLimitMinutes: item.time_limit_minutes || item.timeLimitMinutes,
            examStartTimeStr: item.exam_start_time_str || item.examStartTimeStr,
            examEndTimeStr: item.exam_end_time_str || item.examEndTimeStr,
            resultMode: item.result_mode || item.resultMode,
            allowReviewOriginal: item.allow_review_original !== undefined ? item.allow_review_original : item.allowReviewOriginal,
            showOnlineCount: item.show_online_count !== undefined ? item.show_online_count : item.showOnlineCount,
            allowExportExam: item.allow_export_exam !== undefined ? item.allow_export_exam : item.allowExportExam,
            articleTitle: item.article_title || item.articleTitle || item.title,
            author: item.author || "Thầy Hoan",
            articleTime: item.article_time || item.articleTime || "",
            sapo: item.sapo || "",
            articleImg: item.article_img || item.articleImg || "",
            articleImgCaption: item.article_img_caption || item.articleImgCaption || "",
            articleBody: item.article_body || item.articleBody || ""
        });
    });

    REMINDER_CATEGORY.links = grouped["nhac-nho"] ? sortLinksNewestFirst(grouped["nhac-nho"]) : [];
    KHO_TAI_LIEU_FOLDER.links = grouped["kho-tai-lieu"] ? sortLinksNewestFirst(grouped["kho-tai-lieu"]) : [];

    [...DAY_THEM_CATEGORIES, ...CHINH_KHOA_CATEGORIES].forEach(cat => {
        if (cat.id === "tu-luan-padlet") {
            cat.links = grouped[cat.id] && grouped[cat.id].length > 0 
                ? sortLinksNewestFirst(grouped[cat.id]) 
                : [...DEFAULT_PADLET_LINKS];
        } else {
            cat.links = grouped[cat.id] ? sortLinksNewestFirst(grouped[cat.id]) : [];
        }
    });
}

function buildLinksSnapshotSignature(links) {
    if (!Array.isArray(links)) return "";
    try {
        const normalized = [...links].sort((a, b) => String(a && a.id || "").localeCompare(String(b && b.id || "")));
        return JSON.stringify(normalized);
    } catch (e) {
        return "";
    }
}

function loadDataFromCache() {
    try {
        const cachedLinks = safeLocal.getItem("cached_custom_links");
        if (cachedLinks) {
            processLinksData(JSON.parse(cachedLinks));
        }
        const cachedTitle = safeLocal.getItem("cached_reminder_title");
        if (cachedTitle) {
            REMINDER_SECTION_TITLE = cachedTitle;
        }
    } catch (e) {}
}

function handleAutoOpenLoginExamFromUrl() {
    try {
        const urlParams = new URLSearchParams(window.location.search);
        const loginExamId = urlParams.get("login_exam");
        const catParam = urlParams.get("cat") || "";
        if (!loginExamId) return;

        let foundItem = null;
        let foundCatId = catParam || "";

        const allCats = [...DAY_THEM_CATEGORIES, ...CHINH_KHOA_CATEGORIES, KHO_TAI_LIEU_FOLDER];

        if (catParam) {
            const targetCat = allCats.find(c => c.id === catParam);
            if (targetCat && Array.isArray(targetCat.links)) {
                foundItem = targetCat.links.find(l => {
                    const qId = (typeof extractQuizIdFromItem === 'function') ? extractQuizIdFromItem(l) : null;
                    return (qId === loginExamId || l.id === loginExamId || l.firebaseId === loginExamId);
                });
                if (foundItem) foundCatId = targetCat.id;
            }
        }

        if (!foundItem) {
            for (const c of allCats) {
                if (!c || !Array.isArray(c.links)) continue;
                const match = c.links.find(l => {
                    const qId = (typeof extractQuizIdFromItem === 'function') ? extractQuizIdFromItem(l) : null;
                    return (qId === loginExamId || l.id === loginExamId || l.firebaseId === loginExamId);
                });
                if (match) {
                    foundItem = match;
                    foundCatId = c.id;
                    break;
                }
            }
        }

        if (foundItem) {
            const dayCat = DAY_THEM_CATEGORIES.find(c => c.id === foundCatId);
            const ckCat = CHINH_KHOA_CATEGORIES.find(c => c.id === foundCatId);
            if (dayCat) {
                activeDayThemCatId = foundCatId;
            } else if (ckCat) {
                if (ckCat.row === 1) activeChinhKhoaRow1CatId = foundCatId;
                else activeChinhKhoaRow2CatId = foundCatId;
            }
            refreshAllViews();

            if (typeof openStudentLoginModal === "function") {
                openStudentLoginModal(foundItem, foundCatId);
            }

            try {
                const cleanUrl = new URL(window.location.href);
                cleanUrl.searchParams.delete("login_exam");
                cleanUrl.searchParams.delete("cat");
                window.history.replaceState({}, "", cleanUrl.toString());
            } catch(e) {}
        }
    } catch(e) {
        console.warn("Lỗi tự động mở modal đăng nhập từ URL:", e);
    }
}

async function loadDataFromSupabase() {
    const client = (typeof getSupabaseClient === 'function') ? getSupabaseClient() : supabaseClient;
    if (!client) {
        setTimeout(loadDataFromSupabase, 500);
        return;
    }

    const isAdminNow = (typeof checkAdminSessionValidity === "function") ? checkAdminSessionValidity() : Boolean(isAdminLoggedIn);
    const hasLoginExamParam = new URLSearchParams(window.location.search).has("login_exam");

    // Nếu học sinh vừa đồng bộ trang chủ trong vòng 5 phút và đã có cache -> dùng luôn, tiết kiệm băng thông Egress
    try {
        const syncedAt = parseInt(safeLocal.getItem("portal_links_synced_at") || safeSession.getItem("portal_links_synced_at") || "0", 10);
        const hasCachedLinks = Boolean(safeLocal.getItem("cached_custom_links"));
        const hasCachedAppearance = Boolean(safeLocal.getItem(SITE_APPEARANCE_CACHE_KEY));
        if (!isAdminNow && !hasLoginExamParam && hasCachedLinks && hasCachedAppearance && syncedAt > 0 && (Date.now() - syncedAt) < PORTAL_LINKS_CACHE_TTL_MS) {
            if (window.__siteRedirectPromise) {
                try { await window.__siteRedirectPromise; } catch(e) {}
            }
            if (typeof updateRedirectUIElements === 'function') updateRedirectUIElements();
            return;
        }
    } catch(e) {}

    let prevSig = "";
    let prevTitle = "";
    let prevAppearanceSig = "";
    try {
        const oldRaw = safeLocal.getItem("cached_custom_links");
        if (oldRaw) prevSig = buildLinksSnapshotSignature(JSON.parse(oldRaw));
        prevTitle = safeLocal.getItem("cached_reminder_title") || "";
        prevAppearanceSig = safeLocal.getItem(SITE_APPEARANCE_CACHE_KEY) || "";
    } catch (e) {}

    try {
        // Đọc cùng lúc site_meta & site_appearance_config trong 1 query duy nhất (0 tốn thêm băng thông)
        const [{ data: links, error: lErr }, kvRes] = await Promise.all([
            client.from('custom_links').select('*'),
            client.from('app_key_values').select('key, value').in('key', ['site_meta', 'site_appearance_config'])
        ]);

        if (lErr) {
            console.error("Lỗi đọc dữ liệu custom_links từ Supabase:", lErr.message);
            return;
        }

        let hasDataChange = false;

        if (Array.isArray(links)) {
            const newSig = buildLinksSnapshotSignature(links);
            if (!prevSig || newSig !== prevSig) {
                hasDataChange = true;
            }
            try {
                const nowStr = String(Date.now());
                safeLocal.setItem("cached_custom_links", JSON.stringify(links));
                safeLocal.setItem("portal_links_synced_at", nowStr);
                safeSession.setItem("portal_links_synced_at", nowStr);
            } catch(e) {}
            if (hasDataChange) {
                processLinksData(links);
            }
        }

        if (kvRes && Array.isArray(kvRes.data)) {
            const metaRow = kvRes.data.find(r => r && r.key === 'site_meta');
            if (metaRow && metaRow.value && metaRow.value.reminderTitle) {
                const incomingTitle = metaRow.value.reminderTitle;
                if (incomingTitle !== prevTitle || incomingTitle !== REMINDER_SECTION_TITLE) {
                    REMINDER_SECTION_TITLE = incomingTitle;
                    safeLocal.setItem("cached_reminder_title", REMINDER_SECTION_TITLE);
                    hasDataChange = true;
                }
            }

            const appRow = kvRes.data.find(r => r && r.key === 'site_appearance_config');
            if (appRow && appRow.value && typeof appRow.value === 'object') {
                const nextAppSig = JSON.stringify(appRow.value);
                if (!prevAppearanceSig || nextAppSig !== prevAppearanceSig) {
                    applySiteAppearanceConfig(appRow.value, true);
                }
            }
        }

        // Tái sử dụng kết quả site_redirect_config đã fetch trong app-config.js (không query lần 2)
        if (window.__siteRedirectPromise) {
            try { await window.__siteRedirectPromise; } catch(e) {}
        }

        if (typeof updateRedirectUIElements === 'function') {
            updateRedirectUIElements();
        }

        if (hasDataChange) {
            refreshAllViews();
        }
        handleAutoOpenLoginExamFromUrl();
    } catch(e) {
        console.warn("Lỗi nạp dữ liệu Supabase:", e);
    }
}

function refreshAllViews() {
    renderDantriNav();
    renderReminderSection();
    renderDayThemSection();
    renderChinhKhoaSection();
    renderKhoTaiLieuSection();
    renderNewsSection();

    const isAdminNow = (typeof checkAdminSessionValidity === "function")
        ? checkAdminSessionValidity()
        : Boolean(isAdminLoggedIn);

    const gear = document.getElementById("gear-btn");
    if (gear) {
        if (isAdminNow) gear.classList.add("active-gear");
        else gear.classList.remove("active-gear");
    }

    const qbankWrappers = document.querySelectorAll(".qbank-dropdown-wrapper");
    qbankWrappers.forEach(wrap => {
        wrap.style.display = isAdminNow ? "inline-flex" : "none";
    });

    if (isAdminNow && typeof initAvatarGrid === "function") {
        initAvatarGrid(false);
    }

    if (typeof updateRedirectUIElements === 'function') {
        updateRedirectUIElements();
    }
}

function renderDantriNav() {
    const bar = document.getElementById("dantri-nav-bar");
    if (!bar) return;
    bar.innerHTML = "";
    DANTRI_NAV_CATEGORIES.forEach(cat => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "dantri-nav-btn" + (activeDantriCatId === cat.id ? " active" : "");
        btn.innerHTML = `<span>${cat.title}</span> <span class="caret-icon">▼</span>`;
        btn.onclick = () => toggleDantriCategory(cat.id);
        bar.appendChild(btn);
    });
    renderDantriDropdown();
}

function toggleDantriCategory(catId) {
    activeDantriCatId = (activeDantriCatId === catId) ? null : catId;
    renderDantriNav();
}

function renderDantriDropdown() {
    const panel = document.getElementById("dantri-dropdown-panel");
    const subTitle = document.getElementById("dantri-sub-title");
    const list = document.getElementById("dantri-news-list");
    if (!panel || !list) return;

    if (!activeDantriCatId) { panel.classList.remove("show"); return; }
    const cat = DANTRI_NAV_CATEGORIES.find(c => c.id === activeDantriCatId);
    if (!cat) { panel.classList.remove("show"); return; }

    subTitle.innerHTML = cat.subTitle || "📌 Tin tức nổi bật";
    list.innerHTML = "";

    (cat.news || []).forEach(n => {
        const item = document.createElement("a");
        item.href = n.url || "#";
        item.target = "_blank";
        item.className = "news-item";
        item.innerHTML = `
            <div class="news-content">
                <div class="news-title"><span style="color:#059669; font-weight:800;">[${n.tag || 'TIN'}]</span> ${n.title}</div>
                <div class="news-date">⏱ ${n.date || 'Hôm nay'}</div>
            </div>
            <div class="arrow">›</div>
        `;
        list.appendChild(item);
    });
    panel.classList.add("show");
}

function renderLinksWithFold(container, links, categoryId, visibleLimit = 2) {
    if (!container) return;
    container.innerHTML = "";

    if (!links || links.length === 0) {
        container.innerHTML = `<div class="empty-folder">Chưa có bài tập hoặc tài liệu nào trong mục này.</div>`;
        return;
    }

    const sortedLinks = sortLinksNewestFirst(links);
    const total = sortedLinks.length;
    const isReminder = (categoryId === "nhac-nho");

    const firstPortion = sortedLinks.slice(0, visibleLimit);
    firstPortion.forEach(item => {
        if (typeof createItemCardElement === 'function') {
            container.appendChild(createItemCardElement(item, categoryId));
        }
    });

    if (total > visibleLimit) {
        const remainingCount = total - visibleLimit;
        const remainingLinks = sortedLinks.slice(visibleLimit);
        const isExpanded = !!categoryExpandedState[categoryId];

        const foldWrapper = document.createElement("div");
        foldWrapper.className = "category-fold-wrapper";
        foldWrapper.style.width = "100%";

        const hiddenBox = document.createElement("div");
        hiddenBox.id = `fold-hidden-box-${categoryId}`;
        hiddenBox.className = "category-hidden-links";
        hiddenBox.style.display = isExpanded ? "flex" : "none";
        hiddenBox.style.flexDirection = "column";
        hiddenBox.style.gap = "8px";
        hiddenBox.style.marginTop = "8px";
        hiddenBox.style.width = "100%";

        remainingLinks.forEach(item => {
            if (typeof createItemCardElement === 'function') {
                hiddenBox.appendChild(createItemCardElement(item, categoryId));
            }
        });

        const toggleBtn = document.createElement("button");
        toggleBtn.type = "button";
        toggleBtn.id = `fold-btn-${categoryId}`;
        toggleBtn.className = "load-more-btn category-expand-toggle-btn";
        toggleBtn.style.display = "flex";
        toggleBtn.style.alignItems = "center";
        toggleBtn.style.justifyContent = "center";
        toggleBtn.style.gap = "6px";
        toggleBtn.style.margin = "8px 0 0 0";
        toggleBtn.style.padding = "9px 14px";
        toggleBtn.style.borderRadius = "12px";
        toggleBtn.style.fontWeight = "800";
        toggleBtn.style.fontSize = "13px";
        toggleBtn.style.cursor = "pointer";
        toggleBtn.style.transition = "all 0.15s ease";

        if (isReminder) {
            toggleBtn.innerHTML = isExpanded 
                ? `▲ Thu gọn bài viết (${remainingCount} bài)` 
                : `▼ Xem tiếp ${remainingCount} bài viết cũ hơn`;
        } else {
            toggleBtn.innerHTML = isExpanded 
                ? `▲ Thu gọn lại (${remainingCount} mục)` 
                : `▼ Ấn vào đây để xem tiếp ${remainingCount} mục còn lại`;
        }

        toggleBtn.onclick = (e) => {
            e.stopPropagation();
            categoryExpandedState[categoryId] = !categoryExpandedState[categoryId];
            const nowExpanded = categoryExpandedState[categoryId];
            hiddenBox.style.display = nowExpanded ? "flex" : "none";
            if (isReminder) {
                toggleBtn.innerHTML = nowExpanded 
                    ? `▲ Thu gọn bài viết (${remainingCount} bài)` 
                    : `▼ Xem tiếp ${remainingCount} bài viết cũ hơn`;
            } else {
                toggleBtn.innerHTML = nowExpanded 
                    ? `▲ Thu gọn lại (${remainingCount} mục)` 
                    : `▼ Ấn vào đây để xem tiếp ${remainingCount} mục còn lại`;
            }
        };

        foldWrapper.appendChild(hiddenBox);
        foldWrapper.appendChild(toggleBtn);
        container.appendChild(foldWrapper);
    }
}

function renderDayThemSection() {
    const bar = document.getElementById("daythem-nav-bar");
    const panel = document.getElementById("daythem-dropdown-panel");
    const list = document.getElementById("daythem-links-container");
    if (!bar || !panel || !list) return;

    bar.innerHTML = "";
    DAY_THEM_CATEGORIES.forEach(cat => {
        const isActive = (activeDayThemCatId === cat.id);
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = `dantri-nav-btn cat-btn-${cat.id}` + (isActive ? " active" : "");
        btn.innerHTML = `<span>${cat.title}</span> <span class="caret-icon">${isActive ? "▲" : "▼"}</span>`;
        btn.onclick = () => {
            activeDayThemCatId = (activeDayThemCatId === cat.id) ? null : cat.id;
            renderDayThemSection();
        };
        bar.appendChild(btn);
    });

    list.innerHTML = "";
    if (!activeDayThemCatId) { 
        panel.className = "dantri-dropdown-panel";
        return; 
    }

    const activeCat = DAY_THEM_CATEGORIES.find(c => c.id === activeDayThemCatId);
    panel.className = `dantri-dropdown-panel show cat-theme-${activeDayThemCatId}`;

    if (activeCat && activeCat.links && activeCat.links.length > 0) {
        renderLinksWithFold(list, activeCat.links, activeCat.id, 2);
    } else {
        list.innerHTML = `<div class="empty-folder">Chưa có bài kiểm tra nào trong mục này.</div>`;
    }
}

function renderChinhKhoaSection() {
    const row1Bar = document.getElementById("chinhkhoa-row1-bar");
    const row1Panel = document.getElementById("chinhkhoa-row1-dropdown");
    const row1List = document.getElementById("chinhkhoa-row1-links");

    const row1Cats = CHINH_KHOA_CATEGORIES.filter(c => c.row === 1);
    if (row1Bar && row1Panel && row1List) {
        row1Bar.innerHTML = "";
        row1Cats.forEach(cat => {
            const isActive = (activeChinhKhoaRow1CatId === cat.id);
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = `dantri-nav-btn cat-btn-${cat.id}` + (isActive ? " active" : "");
            btn.innerHTML = `<span>${cat.title}</span> <span class="caret-icon">${isActive ? "▲" : "▼"}</span>`;
            btn.onclick = () => {
                activeChinhKhoaRow1CatId = (activeChinhKhoaRow1CatId === cat.id) ? null : cat.id;
                renderChinhKhoaSection();
            };
            row1Bar.appendChild(btn);
        });

        row1List.innerHTML = "";
        if (!activeChinhKhoaRow1CatId) {
            row1Panel.className = "dantri-dropdown-panel";
        } else {
            const activeCat1 = row1Cats.find(c => c.id === activeChinhKhoaRow1CatId);
            row1Panel.className = `dantri-dropdown-panel show cat-theme-${activeChinhKhoaRow1CatId}`;
            if (activeCat1 && activeCat1.links && activeCat1.links.length > 0) {
                renderLinksWithFold(row1List, activeCat1.links, activeCat1.id, 2);
            } else {
                row1List.innerHTML = `<div class="empty-folder">Chưa có bài tập cho lớp này.</div>`;
            }
        }
    }

    const row2Bar = document.getElementById("chinhkhoa-row2-bar");
    const row2Panel = document.getElementById("chinhkhoa-row2-dropdown");
    const row2List = document.getElementById("chinhkhoa-row2-links");

    const row2Cats = CHINH_KHOA_CATEGORIES.filter(c => c.row === 2);
    if (row2Bar && row2Panel && row2List) {
        row2Bar.innerHTML = "";
        row2Cats.forEach(cat => {
            const isActive = (activeChinhKhoaRow2CatId === cat.id);
            const btn = document.createElement("button");
            btn.type = "button";
            let customCls = ` cat-btn-${cat.id}`;
            if (cat.id === "lop-11e") customCls += " lop11e-btn";
            else if (cat.isGold) customCls += " hsg-gold-btn";
            else if (cat.isPurple) customCls += " padlet-purple-btn";

            btn.className = "dantri-nav-btn" + customCls + (isActive ? " active" : "");
            btn.innerHTML = `<span>${cat.title}</span> <span class="caret-icon">${isActive ? "▲" : "▼"}</span>`;
            btn.onclick = () => {
                activeChinhKhoaRow2CatId = (activeChinhKhoaRow2CatId === cat.id) ? null : cat.id;
                renderChinhKhoaSection();
            };
            row2Bar.appendChild(btn);
        });

        row2List.innerHTML = "";
        if (!activeChinhKhoaRow2CatId) {
            row2Panel.className = "dantri-dropdown-panel";
        } else {
            const activeCat2 = row2Cats.find(c => c.id === activeChinhKhoaRow2CatId);
            row2Panel.className = `dantri-dropdown-panel show cat-theme-${activeChinhKhoaRow2CatId}`;
            if (activeCat2 && activeCat2.links && activeCat2.links.length > 0) {
                renderLinksWithFold(row2List, activeCat2.links, activeCat2.id, 2);
            } else {
                row2List.innerHTML = `<div class="empty-folder">Chưa có nội dung trong chuyên mục này.</div>`;
            }
        }
    }
}

function renderKhoTaiLieuSection() {
    const container = document.getElementById("kho-tai-lieu-container");
    if (!container) return;

    container.innerHTML = `
        <details class="folder-section cat-theme-kho-tai-lieu" open>
            <summary class="folder-header">
                <img src="${KHO_TAI_LIEU_FOLDER.folderAvatar}" class="folder-avatar" alt="Kho tài liệu" loading="lazy" onerror="this.style.display='none'">
                <h3 class="folder-title">${KHO_TAI_LIEU_FOLDER.folderName}</h3>
                <span class="folder-arrow">▶</span>
            </summary>
            <div class="link-list" id="kho-tai-lieu-links-list"></div>
        </details>
    `;

    const subList = document.getElementById("kho-tai-lieu-links-list");
    if (subList) {
        renderLinksWithFold(subList, KHO_TAI_LIEU_FOLDER.links || [], "kho-tai-lieu", 2);
    }
}

function renderNewsSection() {
    const container = document.getElementById("news-container");
    if (!container) return;
    container.innerHTML = "";

    NEWS_DATA.forEach(n => {
        const a = document.createElement("a");
        a.className = "news-item";
        a.href = n.url || "#";
        a.target = n.url && n.url !== "#" ? "_blank" : "_self";
        const safeImg = (n.image && !String(n.image).includes("catbox.moe"))
            ? n.image
            : "https://images.unsplash.com/photo-1454165804606-c3d57bc86b40?w=300&q=80&auto=format&fit=crop";
        a.innerHTML = `
            <div class="news-content">
                <div class="news-title">${n.title}</div>
                <div class="news-date">📅 ${n.date}</div>
            </div>
            <div class="news-img-box">
                <img class="news-img" src="${safeImg}" alt="Tin tức" loading="lazy" onerror="this.src='https://images.unsplash.com/photo-1434030216411-0b793f4b4173?w=300&q=80&auto=format&fit=crop'; this.onerror=null;">
            </div>
        `;
        container.appendChild(a);
    });
}
