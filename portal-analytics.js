// =========================================================
// FILE: portal-analytics.js
// (ĐẾM CHÍNH XÁC MỌI LƯỢT TRUY CẬP WEB + VÀO THI QUA RPC ATOMIC & FALLBACK,
//  XEM CHI TIẾT 24 GIỜ CHO TỪNG NGÀY KHI CLICK TRONG TAB 7 NGÀY)
// =========================================================

let siteVisitStatsCache = {
    todayCount: 0,
    yesterdayCount: 0,
    weekCount: 0,
    totalCount: 0,
    hourlyCounts: Array(24).fill(0),
    dailyList: [],
    visitsByDate: {},
    selectedDayKey: null
};

(function injectAnalyticsInteractiveStyles() {
    if (typeof document === 'undefined') return;
    const styleId = "portal-analytics-interactive-styles";
    if (document.getElementById(styleId)) return;
    const style = document.createElement("style");
    style.id = styleId;
    style.innerHTML = `
        .weekly-row-item.is-clickable {
            cursor: pointer;
            padding: 6px 8px;
            border-radius: 10px;
            border: 1.5px solid transparent;
            transition: background-color 0.14s ease, border-color 0.14s ease, transform 0.12s ease;
        }
        .weekly-row-item.is-clickable:hover {
            background: #e0f2fe;
            border-color: #7dd3fc;
        }
        .weekly-row-item.is-clickable:active {
            transform: scale(0.99);
        }
        .weekly-row-item.is-selected {
            background: #eff6ff;
            border-color: #0284c7;
            box-shadow: 0 2px 6px rgba(2, 132, 199, 0.12);
        }
        .weekly-row-hint-chip {
            font-size: 10.5px;
            font-weight: 800;
            color: #0284c7;
            background: #e0f2fe;
            border: 1px solid #bae6fd;
            padding: 2px 7px;
            border-radius: 999px;
            white-space: nowrap;
            flex-shrink: 0;
        }
        .weekly-row-item.is-selected .weekly-row-hint-chip {
            background: #0284c7;
            color: #ffffff;
            border-color: #0284c7;
        }
        .visit-day-quick-bar {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 8px;
            margin-top: 8px;
            padding: 6px 10px;
            background: #f0f9ff;
            border: 1px solid #bae6fd;
            border-radius: 10px;
            font-size: 11.5px;
            font-weight: 700;
            color: #0369a1;
            flex-wrap: wrap;
        }
        .btn-back-today-hours {
            background: #0284c7;
            color: #ffffff;
            border: none;
            border-radius: 8px;
            padding: 4px 10px;
            font-size: 11px;
            font-weight: 800;
            cursor: pointer;
            font-family: inherit;
        }
        .btn-back-today-hours:hover {
            filter: brightness(1.08);
        }
        @media (max-width: 520px) {
            .weekly-row-hint-chip { display: none; }
        }
    `;
    document.head.appendChild(style);
})();

function getVNDate(d = new Date()) {
    try {
        const vnTimeStr = d.toLocaleString('en-US', { timeZone: 'Asia/Ho_Chi_Minh' });
        return new Date(vnTimeStr);
    } catch(e) {
        const vnMs = d.getTime() + (d.getTimezoneOffset() * 60000) + (7 * 3600 * 1000);
        return new Date(vnMs);
    }
}

function getVNDateKey(d = new Date()) {
    try {
        return new Intl.DateTimeFormat('en-CA', {
            timeZone: 'Asia/Ho_Chi_Minh',
            year: 'numeric',
            month: '2-digit',
            day: '2-digit'
        }).format(d);
    } catch(e) {
        const vn = getVNDate(d);
        const pad = n => String(n).padStart(2, '0');
        return `${vn.getFullYear()}-${pad(vn.getMonth() + 1)}-${pad(vn.getDate())}`;
    }
}

function getVNHour(d = new Date()) {
    try {
        const hourStr = new Intl.DateTimeFormat('en-GB', {
            timeZone: 'Asia/Ho_Chi_Minh',
            hour: '2-digit',
            hourCycle: 'h23'
        }).format(d);
        const parsed = parseInt(hourStr, 10);
        if (!isNaN(parsed)) return parsed % 24;
    } catch(e) {}
    const vn = getVNDate(d);
    return vn.getHours() % 24;
}

function standardizeDayKey(rawKey) {
    if (!rawKey || typeof rawKey !== 'string') return null;
    const str = rawKey.trim();
    const lower = str.toLowerCase();

    if (['summary', 'days', 'total', 'visits', 'all', 'undefined', 'null'].includes(lower)) {
        return null;
    }

    const mIso = str.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
    if (mIso) {
        return `${mIso[1]}-${mIso[2].padStart(2, '0')}-${mIso[3].padStart(2, '0')}`;
    }

    const mSlash = str.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (mSlash) {
        const p1 = parseInt(mSlash[1], 10);
        const p2 = parseInt(mSlash[2], 10);
        const year = mSlash[3];
        let month = p1;
        let day = p2;
        if (p1 > 12) { day = p1; month = p2; }
        else if (p2 > 12) { month = p1; day = p2; }
        return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }

    const d = new Date(str);
    if (!isNaN(d.getTime()) && d.getFullYear() >= 2020) {
        return getVNDateKey(d);
    }

    return null;
}

function extractHourlyArrayFromHoursMap(hoursObj) {
    const arr = Array(24).fill(0);
    if (!hoursObj || typeof hoursObj !== 'object') return arr;
    for (let h = 0; h < 24; h++) {
        const padded = String(h).padStart(2, '0');
        const unpadded = String(h);
        let val = Number(hoursObj[padded]) || 0;
        if (padded !== unpadded && hoursObj[unpadded] !== undefined) {
            val += Number(hoursObj[unpadded]) || 0;
        }
        arr[h] = val;
    }
    if (hoursObj["24"] !== undefined) {
        arr[0] += Number(hoursObj["24"]) || 0;
    }
    return arr;
}

async function initSiteVisitTracker() {
    const client = (typeof getSupabaseClient === 'function') ? getSupabaseClient() : supabaseClient;
    if (!client) return;

    const todayKey = getVNDateKey();
    const currentHour = getVNHour();

    let didRecordNow = false;
    // Mỗi lần tải trang web mới đếm 1 lượt (một người vào bao nhiêu lần đếm tất cả, chỉ chặn gọi đúp trong cùng 1 lần tải trang)
    if (!window.__portalVisitCountedThisPageLoad) {
        window.__portalVisitCountedThisPageLoad = true;
        await recordSiteVisit(todayKey, currentHour);
        didRecordNow = true;
    }
    await fetchAndRenderVisitStats(false, didRecordNow);
}

async function recordSiteVisit(todayKey = getVNDateKey(), hour = getVNHour()) {
    try {
        const client = (typeof getSupabaseClient === 'function') ? getSupabaseClient() : supabaseClient;
        if (!client) return null;

        const safeHour = ((parseInt(hour, 10) || 0) % 24 + 24) % 24;
        const hourStr = String(safeHour).padStart(2, '0');

        // 1. Ưu tiên RPC atomic (không bao giờ mất lượt kể cả hàng trăm người vào cùng 1 giây)
        try {
            const { data: rpcData, error: rpcErr } = await client.rpc('increment_site_visit', {
                p_day_key: todayKey,
                p_hour: hourStr
            });
            if (!rpcErr) {
                if (typeof safeSession !== 'undefined') {
                    safeSession.removeItem("visit_badge_cache_v1");
                }
                const row = Array.isArray(rpcData) ? rpcData[0] : rpcData;
                if (row && row.total !== undefined) {
                    const badgeNumber = document.getElementById("visit-today-count");
                    if (badgeNumber) badgeNumber.innerText = Number(row.total).toLocaleString("vi-VN");
                }
                return row || true;
            }
        } catch(rpcEx) {}

        // 2. Fallback an toàn nếu DB chưa tạo RPC: optimistic concurrency + jitter retry
        for (let attempt = 0; attempt < 3; attempt++) {
            if (attempt > 0) {
                await new Promise(r => setTimeout(r, 80 + Math.floor(Math.random() * 220)));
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
                    return { day_key: todayKey, total: 1, hours: initHours };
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
                .select('day_key, total, hours');

            if (!updErr && Array.isArray(updatedRows) && updatedRows.length > 0) {
                if (typeof safeSession !== 'undefined') safeSession.removeItem("visit_badge_cache_v1");
                return updatedRows[0];
            }
        }
    } catch(e) {}
    return null;
}

// loadFullHistory = false: chỉ tải 1 dòng ngày hôm nay cho badge ngoài trang chủ (tiết kiệm 95% băng thông!)
// loadFullHistory = true: tải đầy đủ lịch sử khi bấm mở popup Thống kê
async function fetchAndRenderVisitStats(loadFullHistory = false, bypassCache = false) {
    try {
        const client = (typeof getSupabaseClient === 'function') ? getSupabaseClient() : supabaseClient;
        if (!client) return;

        const todayKey = getVNDateKey();

        // Cache 30 giây trên trang chủ nếu chỉ hiển thị badge "Hôm nay"
        if (!loadFullHistory && !bypassCache && typeof safeSession !== 'undefined') {
            try {
                const cachedRaw = safeSession.getItem("visit_badge_cache_v1");
                if (cachedRaw) {
                    const cached = JSON.parse(cachedRaw);
                    if (cached && cached.dayKey === todayKey && (Date.now() - cached.savedAt) < 30000) {
                        const badgeNumber = document.getElementById("visit-today-count");
                        if (badgeNumber) badgeNumber.innerText = Number(cached.todayCount || 0).toLocaleString("vi-VN");
                        return;
                    }
                }
            } catch(e) {}
        }

        if (!loadFullHistory) {
            const { data: todayRow } = await client
                .from('site_visits')
                .select('day_key, total')
                .eq('day_key', todayKey)
                .maybeSingle();

            const todayCount = todayRow ? (Number(todayRow.total) || 0) : 0;
            const badgeNumber = document.getElementById("visit-today-count");
            if (badgeNumber) badgeNumber.innerText = todayCount.toLocaleString("vi-VN");

            if (typeof safeSession !== 'undefined') {
                safeSession.setItem("visit_badge_cache_v1", JSON.stringify({
                    dayKey: todayKey,
                    todayCount: todayCount,
                    savedAt: Date.now()
                }));
            }
            return;
        }

        const [visitsRes, metaRes] = await Promise.all([
            client.from('site_visits').select('*'),
            client.from('app_key_values').select('value').eq('key', 'site_meta').maybeSingle()
        ]);

        const rawList = visitsRes.data || [];
        const visitsByDate = {};
        const garbageKeys = [];
        let legacyHistoricalVisits = 0;

        if (metaRes && metaRes.data && metaRes.data.value) {
            const metaVal = metaRes.data.value;
            legacyHistoricalVisits = Math.max(
                legacyHistoricalVisits,
                Number(metaVal.totalVisits || metaVal.visits || metaVal.allTimeVisits || metaVal.total_visits || metaVal.total || 0)
            );
        }

        rawList.forEach(row => {
            if (!row) return;
            const rawKey = String(row.day_key || "").trim();
            const stdKey = standardizeDayKey(rawKey);

            if (!stdKey) {
                garbageKeys.push(rawKey);
                if (rawKey.toLowerCase() === 'summary' && Number(row.total) > 0) {
                    legacyHistoricalVisits = Math.max(legacyHistoricalVisits, Number(row.total));
                }
                return;
            }

            const rowTotal = Number(row.total) || 0;
            if (!visitsByDate[stdKey]) {
                visitsByDate[stdKey] = {
                    day_key: stdKey,
                    total: rowTotal,
                    hours: (row.hours && typeof row.hours === 'object') ? { ...row.hours } : {}
                };
            } else {
                visitsByDate[stdKey].total += rowTotal;
                if (row.hours && typeof row.hours === 'object') {
                    for (let h in row.hours) {
                        const hs = String(h).padStart(2, '0');
                        visitsByDate[stdKey].hours[hs] = (Number(visitsByDate[stdKey].hours[hs]) || 0) + (Number(row.hours[h]) || 0);
                    }
                }
            }

            if (rawKey !== stdKey) {
                garbageKeys.push(rawKey);
            }
        });

        if (garbageKeys.length > 0 && typeof isSafeAdminBypass === 'function' && isSafeAdminBypass()) {
            client.from('site_visits').delete().in('day_key', garbageKeys).then();
            if (visitsByDate[todayKey]) {
                client.from('site_visits').upsert(visitsByDate[todayKey]).then();
            }
        }

        const vnNow = getVNDate();
        const last7Days = [];
        const dayNames = ["Chủ Nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"];
        let weekSum = 0;

        for (let i = 0; i < 7; i++) {
            const curDate = new Date(vnNow);
            curDate.setDate(vnNow.getDate() - i);

            const k = getVNDateKey(curDate);
            const dayOfWeek = curDate.getDay();
            const dStr = String(curDate.getDate()).padStart(2, '0');
            const mStr = String(curDate.getMonth() + 1).padStart(2, '0');
            const shortDate = `${dStr}/${mStr}`;

            let label = "";
            if (i === 0) label = `Hôm nay (${shortDate})`;
            else if (i === 1) label = `Hôm qua (${shortDate})`;
            else label = `${dayNames[dayOfWeek]} (${shortDate})`;

            const dayRec = visitsByDate[k];
            const dayCount = dayRec ? (Number(dayRec.total) || 0) : 0;
            const dayHourly = extractHourlyArrayFromHoursMap(dayRec ? dayRec.hours : null);
            weekSum += dayCount;

            last7Days.push({
                day_key: k,
                label: label,
                isToday: (i === 0),
                total: dayCount,
                hourly: dayHourly
            });
        }

        const todayCount = last7Days[0].total;
        const yesterdayCount = last7Days[1].total;
        const weekCount = weekSum;

        const allDbDaysSum = Object.values(visitsByDate).reduce((sum, r) => sum + (Number(r.total) || 0), 0);
        let finalAllTime = Math.max(allDbDaysSum, legacyHistoricalVisits);
        if (legacyHistoricalVisits > 0 && allDbDaysSum < legacyHistoricalVisits) {
            finalAllTime = legacyHistoricalVisits + todayCount;
        }

        const prevSelectedKey = siteVisitStatsCache.selectedDayKey;
        const validSelectedDay = last7Days.find(d => d.day_key === prevSelectedKey) || last7Days[0];
        const hourly = validSelectedDay ? validSelectedDay.hourly : Array(24).fill(0);

        siteVisitStatsCache = {
            todayCount,
            yesterdayCount,
            weekCount,
            totalCount: finalAllTime,
            hourlyCounts: hourly,
            dailyList: last7Days,
            visitsByDate: visitsByDate,
            selectedDayKey: validSelectedDay ? validSelectedDay.day_key : todayKey
        };

        const badgeNumber = document.getElementById("visit-today-count");
        if (badgeNumber) badgeNumber.innerText = todayCount.toLocaleString("vi-VN");

        const kpiToday = document.getElementById("kpi-visit-today");
        if (kpiToday) kpiToday.innerText = todayCount.toLocaleString("vi-VN");

        const kpiYesterday = document.getElementById("kpi-visit-yesterday");
        if (kpiYesterday) kpiYesterday.innerText = yesterdayCount.toLocaleString("vi-VN");

        const kpiWeek = document.getElementById("kpi-visit-7days");
        if (kpiWeek) kpiWeek.innerText = weekCount.toLocaleString("vi-VN");

        const kpiTotal = document.getElementById("kpi-visit-alltime");
        if (kpiTotal) kpiTotal.innerText = finalAllTime.toLocaleString("vi-VN");

        renderHourlyBars(hourly, getVNHour(), validSelectedDay);
        renderWeeklyBars(last7Days);

    } catch(e) {
        console.warn("Lỗi fetch thống kê:", e);
    }
}

function toggleVisitStatsModal(event) {
    if (event) {
        event.preventDefault();
        event.stopPropagation();
    }
    const modal = document.getElementById("visit-stats-modal");
    if (!modal) return;

    const isVisible = (modal.style.display === "flex");
    if (isVisible) {
        closeVisitStatsModal();
    } else {
        siteVisitStatsCache.selectedDayKey = getVNDateKey();
        modal.style.display = "flex";
        fetchAndRenderVisitStats(true, true);
    }
}

function closeVisitStatsModal(event) {
    if (event) {
        event.preventDefault();
        event.stopPropagation();
    }
    const modal = document.getElementById("visit-stats-modal");
    if (modal) modal.style.display = "none";
}

function switchVisitStatsTab(tabName) {
    const tabHoursBtn = document.getElementById("tab-btn-hours");
    const tabWeekBtn = document.getElementById("tab-btn-week");
    const contentHours = document.getElementById("visit-tab-content-hours");
    const contentWeek = document.getElementById("visit-tab-content-week");

    if (tabName === 'hours') {
        if (tabHoursBtn) tabHoursBtn.classList.add("active");
        if (tabWeekBtn) tabWeekBtn.classList.remove("active");
        if (contentHours) contentHours.style.display = "block";
        if (contentWeek) contentWeek.style.display = "none";

        const container = document.getElementById("hourly-bars-container");
        if (container) {
            const curBar = container.querySelector('.hourly-bar-col.is-current');
            if (curBar) {
                container.scrollTo({
                    left: curBar.offsetLeft - (container.clientWidth / 2) + (curBar.clientWidth / 2),
                    behavior: 'smooth'
                });
            }
        }
    } else {
        if (tabHoursBtn) tabHoursBtn.classList.remove("active");
        if (tabWeekBtn) tabWeekBtn.classList.add("active");
        if (contentHours) contentHours.style.display = "none";
        if (contentWeek) contentWeek.style.display = "block";
    }
}

async function refreshVisitStatsData() {
    const btn = document.querySelector(".btn-refresh-visits");
    if (btn) {
        btn.disabled = true;
        btn.innerText = "⏳ Đang tải...";
    }
    await fetchAndRenderVisitStats(true, true);
    if (btn) {
        btn.disabled = false;
        btn.innerText = "🔄 Cập nhật";
    }
}

function selectVisitStatsDay(dayKey) {
    if (!dayKey) return;
    const list = siteVisitStatsCache.dailyList || [];
    let targetDay = list.find(d => d.day_key === dayKey);

    if (!targetDay && siteVisitStatsCache.visitsByDate && siteVisitStatsCache.visitsByDate[dayKey]) {
        const rec = siteVisitStatsCache.visitsByDate[dayKey];
        targetDay = {
            day_key: dayKey,
            label: dayKey,
            isToday: (dayKey === getVNDateKey()),
            total: Number(rec.total) || 0,
            hourly: extractHourlyArrayFromHoursMap(rec.hours)
        };
    }
    if (!targetDay) return;

    siteVisitStatsCache.selectedDayKey = targetDay.day_key;
    siteVisitStatsCache.hourlyCounts = targetDay.hourly;

    renderHourlyBars(targetDay.hourly, getVNHour(), targetDay);
    renderWeeklyBars(list);
    switchVisitStatsTab('hours');
}

function renderHourlyBars(hourlyArray, currentHour, selectedDayMeta = null) {
    const container = document.getElementById("hourly-bars-container");
    if (!container) return;

    const todayKey = getVNDateKey();
    const dayMeta = selectedDayMeta || (siteVisitStatsCache.dailyList || []).find(d => d.day_key === (siteVisitStatsCache.selectedDayKey || todayKey));
    const isViewingToday = !dayMeta || dayMeta.isToday || dayMeta.day_key === todayKey;

    const hourBadge = document.getElementById("current-hour-badge");
    if (hourBadge) {
        if (isViewingToday) {
            hourBadge.innerText = `Hiện tại: ${String(currentHour).padStart(2, '0')}:00`;
        } else {
            hourBadge.innerText = `📅 ${dayMeta.label} • ${Number(dayMeta.total || 0).toLocaleString("vi-VN")} lượt`;
        }
    }

    const contentHours = document.getElementById("visit-tab-content-hours");
    if (contentHours) {
        let quickBar = document.getElementById("visit-day-quick-bar");
        if (!isViewingToday) {
            if (!quickBar) {
                quickBar = document.createElement("div");
                quickBar.id = "visit-day-quick-bar";
                quickBar.className = "visit-day-quick-bar";
                contentHours.appendChild(quickBar);
            }
            quickBar.style.display = "flex";
            quickBar.innerHTML = `
                <span>📊 Đang xem chi tiết theo giờ của: <b>${dayMeta.label}</b></span>
                <button type="button" class="btn-back-today-hours" onclick="selectVisitStatsDay('${todayKey}')">↩️ Về Hôm nay</button>
            `;
        } else if (quickBar) {
            quickBar.style.display = "none";
        }
    }

    const safeHours = Array.isArray(hourlyArray) && hourlyArray.length === 24 ? hourlyArray : Array(24).fill(0);
    const maxVal = Math.max(...safeHours, 1);
    let html = "";

    for (let h = 0; h < 24; h++) {
        const val = safeHours[h] || 0;
        const percent = Math.min(100, Math.max(4, Math.round((val / maxVal) * 100)));
        const isCur = isViewingToday && (h === currentHour);

        html += `
            <div class="hourly-bar-col ${isCur ? 'is-current' : ''}">
                <div class="hourly-bar-val">${val > 0 ? val : ''}</div>
                <div class="hourly-bar-track" title="${h}h (${dayMeta ? dayMeta.label : 'Hôm nay'}): ${val} lượt">
                    <div class="hourly-bar-fill" style="height: ${percent}%;"></div>
                </div>
                <div class="hourly-bar-hour">${h}h</div>
            </div>
        `;
    }
    container.innerHTML = html;

    setTimeout(() => {
        if (isViewingToday) {
            const curBar = container.querySelector('.hourly-bar-col.is-current');
            if (curBar) {
                container.scrollTo({
                    left: curBar.offsetLeft - (container.clientWidth / 2) + (curBar.clientWidth / 2),
                    behavior: 'smooth'
                });
            }
        } else {
            let peakIdx = 0;
            let peakVal = -1;
            for (let i = 0; i < safeHours.length; i++) {
                if ((safeHours[i] || 0) > peakVal) {
                    peakVal = safeHours[i] || 0;
                    peakIdx = i;
                }
            }
            const cols = container.querySelectorAll('.hourly-bar-col');
            const targetCol = (peakVal > 0 && cols[peakIdx]) ? cols[peakIdx] : cols[0];
            if (targetCol) {
                container.scrollTo({
                    left: Math.max(0, targetCol.offsetLeft - (container.clientWidth / 2) + (targetCol.clientWidth / 2)),
                    behavior: 'smooth'
                });
            }
        }
    }, 100);
}

function renderWeeklyBars(last7DaysList) {
    const container = document.getElementById("weekly-bars-container");
    if (!container) return;

    if (!Array.isArray(last7DaysList) || last7DaysList.length === 0) {
        container.innerHTML = `<div style="text-align:center; color:#64748b; font-size:12px; padding:10px;">Chưa có dữ liệu thống kê tuần.</div>`;
        return;
    }

    const activeDayKey = siteVisitStatsCache.selectedDayKey || getVNDateKey();
    const maxVal = Math.max(...last7DaysList.map(r => r.total), 1);
    let html = `<div style="font-size:11px; font-weight:700; color:#64748b; margin-bottom:2px;">👆 Bấm vào ngày bất kỳ bên dưới để xem chi tiết theo từng giờ của ngày đó:</div>`;

    last7DaysList.forEach(item => {
        const count = Number(item.total) || 0;
        const percent = count > 0 ? Math.min(100, Math.max(6, Math.round((count / maxVal) * 100))) : 0;
        const isSelected = (item.day_key === activeDayKey);

        html += `
            <div class="weekly-row-item is-clickable ${item.isToday ? 'is-today' : ''} ${isSelected ? 'is-selected' : ''}"
                 onclick="selectVisitStatsDay('${item.day_key}')"
                 title="Bấm để xem biểu đồ 24 giờ của ${item.label}">
                <div class="weekly-row-day ${item.isToday ? 'is-today' : ''}" style="width: 130px; min-width: 130px;">
                    ${item.label}
                </div>
                <div class="weekly-row-bar-wrap">
                    <div class="weekly-row-bar-fill" style="width: ${percent}%;"></div>
                </div>
                <div class="weekly-row-count">${count.toLocaleString("vi-VN")}</div>
                <span class="weekly-row-hint-chip">🕒 Xem giờ</span>
            </div>
        `;
    });

    container.innerHTML = html;
}

window.initSiteVisitTracker = initSiteVisitTracker;
window.recordSiteVisit = recordSiteVisit;
window.fetchAndRenderVisitStats = fetchAndRenderVisitStats;
window.toggleVisitStatsModal = toggleVisitStatsModal;
window.closeVisitStatsModal = closeVisitStatsModal;
window.switchVisitStatsTab = switchVisitStatsTab;
window.refreshVisitStatsData = refreshVisitStatsData;
window.selectVisitStatsDay = selectVisitStatsDay;
window.renderHourlyBars = renderHourlyBars;
window.renderWeeklyBars = renderWeeklyBars;
