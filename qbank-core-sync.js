// =========================================================
// FILE: qbank-core-sync.js
// MODULE 1/4 CỦA HỆ THỐNG NGÂN HÀNG ĐỀ:
// - LƯU MỖI CÂU HỎI = 1 DÒNG TRONG BẢNG RIÊNG qbank_questions (TẢI SONG SONG + RETRY 3 LẦN + DELTA SYNC)
// - CACHE-FIRST < 2S: HIỂN THỊ TỨC THÌ TỪ INDEXEDDB, ĐỒNG BỘ CLOUD NGẦM KHÔNG CHẶN GIAO DIỆN
// - KHÓA CHỐNG GHI ĐÈ RỖNG (EMPTY-SNAPSHOT GUARD) KHI ĐỨT ĐƯỜNG TRUYỀN MẠNG
// - CHỈ MỤC MAP O(1) THEO THƯ MỤC / KHO / ĐỀ ĐỂ MỞ THƯ MỤC TỨC THÌ
// - ĐO & HIỂN THỊ THỜI GIAN LOAD NGÂN HÀNG CÂU HỎI
// =========================================================

const QBANK_PENDING_KHOS = [
    { id: "pending_10",    name: "Kho lớp 10 chờ xếp",     shortName: "Lớp 10", icon: "📐", color: "#0284c7", bg: "#f0f9ff", border: "#7dd3fc" },
    { id: "pending_11",    name: "Kho lớp 11 chờ xếp",     shortName: "Lớp 11", icon: "✍️", color: "#ea580c", bg: "#fff7ed", border: "#fdba74" },
    { id: "pending_12",    name: "Kho lớp 12 chờ xếp",     shortName: "Lớp 12", icon: "🎓", color: "#9333ea", bg: "#faf5ff", border: "#d8b4fe" },
    { id: "pending_hsg11", name: "Kho lớp HSG 11 chờ xếp", shortName: "HSG 11", icon: "🏆", color: "#b45309", bg: "#fffbeb", border: "#fcd34d" }
];

let qbankState = {
    storageTarget: "drive",
    savedExamFilter: "all",
    currentExamTitle: "",
    useDedicatedTable: false,
    currentMidPage: 1,
    pageSize: 50,
    searchQuery: "",
    currentTree: [
        {
            id: "node_lop10",
            name: "Lớp 10",
            color: "#0284c7",
            children: [
                {
                    id: "node_10_c1",
                    name: "Chương 1. Mệnh đề & Tập hợp",
                    color: "#059669",
                    children: [
                        { id: "node_10_c1_b1", name: "Bài 1. Mệnh đề toán học", color: "#6b21a8", children: [] },
                        { id: "node_10_c1_b2", name: "Bài 2. Tập hợp & Các phép toán", color: "#d97706", children: [] }
                    ]
                }
            ]
        },
        {
            id: "node_lop11",
            name: "Lớp 11",
            color: "#16a34a",
            children: [
                {
                    id: "node_11_c1",
                    name: "Chương 1. Hàm số lượng giác",
                    color: "#0284c7",
                    children: [
                        { id: "node_11_c1_b1", name: "Bài 1. Giá trị lượng giác", color: "#dc2626", children: [] },
                        { id: "node_11_c1_b2", name: "Bài 2. Phương trình lượng giác", color: "#7c3aed", children: [] }
                    ]
                }
            ]
        },
        {
            id: "node_lop12",
            name: "Lớp 12",
            color: "#ea580c",
            children: [
                {
                    id: "node_12_c1",
                    name: "Chương 1. Ứng dụng đạo hàm",
                    color: "#0891b2",
                    children: [
                        { id: "node_12_c1_b1", name: "Bài 1. Tính đơn điệu", color: "#059669", children: [] },
                        { id: "node_12_c1_b2", name: "Bài 2. Cực trị của hàm số", color: "#b91c1c", children: [] }
                    ]
                }
            ]
        }
    ],
    activeFolderId: null,
    activeFolderObj: null,
    rawQuestions: [],
    pendingExams: [],
    pendingNav: { mode: "none", khoId: null, examId: null },
    selectedQuestionIds: new Set(),
    savedExams: [],
    draggedQId: null,
    imagesMap: {},
    imagesBackupMap: {},
    currentExamToTransfer: null,
    treeUpdatedAt: 0,
    draftUpdatedAt: 0,
    expandedLeafMatrixIds: new Set(),
    activeFilter: { folderId: null, folderName: null, part: null, level: null },
    assignMode: true,
    hideAssigned: false,
    undoStack: [],
    exportSelectedFolderIds: new Set(),
    exportCollapsedFolderIds: new Set(),
    exportCustomTitleTouched: false
};

let qbankMidEditState = {
    isActive: false,
    title: "NGÂN HÀNG ĐỀ",
    maDe: "101",
    timeLimitMinutes: 90,
    questions: [],
    images: {},
    editingSourceIds: new Set(),
    pendingExamId: null,
    pendingKhoId: null,
    editorMode: "cards",
    splitRatio: 50,
    rawEditingCardIds: new Set(),
    debounceTimer: null,
    isDirty: false
};

const QBANK_COLOR_PALETTE = ["#0284c7", "#059669", "#7c3aed", "#ea580c", "#dc2626", "#0891b2", "#ca8a04", "#475569"];
const QBANK_EDIT_THEME_PALETTES = [
    { border: "#38bdf8", bg: "#f0f9ff", text: "#0369a1" },
    { border: "#34d399", bg: "#f0fdf4", text: "#065f46" },
    { border: "#c084fc", bg: "#faf5ff", text: "#6b21a8" },
    { border: "#fb923c", bg: "#fff7ed", text: "#9a3412" },
    { border: "#f472b6", bg: "#fdf2f8", text: "#9d174d" },
    { border: "#eab308", bg: "#fefce8", text: "#854d0e" }
];
const QBANK_MAX_UNDO = 40;
const QBANK_EXPORT_UNASSIGNED_KEY = "__UNASSIGNED__";
const QBANK_CLOUD_TREE_KEY = "qbank_tree_structure";
const QBANK_CLOUD_DRAFT_KEY = "qbank_workspace_draft";
const QBANK_CLOUD_META_KEY = "qbank_workspace_meta";
const QBANK_CLOUD_STAMP_KEY = "qbank_sync_stamp";
const QBANK_CLOUD_SIG_LS_KEY = "qbank_cloud_sig_v1";

let _qbankToastTimer = null;
let _qbankResizersInitialized = false;
let _qbankCloudTreeSyncTimer = null;
let _qbankCloudDraftSyncTimer = null;
let _qbankSyncedFingerprints = new Map();
let _qbankPendingFingerprintRows = null;
let _qbankPendingFingerprintFromState = false;
let _qbankFingerprintTimer = null;
let _qbankDeferredLocalWriteTimer = null;
let _qbankCloudSig = { count: -1, maxRowUpdatedAt: "", metaTs: 0 };
let _qbankAutoDriveLaunchTimer = null;

// Trạng thái chống đứt đường truyền, đo thời gian load & chỉ mục O(1)
let _qbankInitialCloudLoadFailed = false;
let _qbankBackgroundSyncPromise = null;
let _qbankSyncGeneration = 0;
let _qbankCloudLoadStatus = {
    state: "idle", // idle | syncing | synced | offline_cache | error
    openSec: "",
    cloudSec: "",
    folderSec: "",
    totalCount: 0,
    errorMsg: ""
};
let _qbankIndexCache = null;

// ============================================================================
// 0. TIỆN ÍCH RETRY MẠNG, BỘ ĐỆM CHỈ MỤC O(1), LỌC BASE64 & LINK PLACEHOLDER
// ============================================================================
function toIsoEpochMs(isoStr) {
    if (!isoStr) return 0;
    const t = Date.parse(String(isoStr));
    return Number.isFinite(t) ? t : 0;
}

function invalidateQbankIndexes() {
    _qbankIndexCache = null;
}

function getQbankIndexCache() {
    const rawQ = qbankState.rawQuestions || [];
    const pendingEx = qbankState.pendingExams || [];
    const treeTs = qbankState.treeUpdatedAt || 0;
    const draftTs = qbankState.draftUpdatedAt || 0;
    const firstId = rawQ.length > 0 && rawQ[0] ? String(rawQ[0].id || "") : "";
    const lastId = rawQ.length > 0 && rawQ[rawQ.length - 1] ? String(rawQ[rawQ.length - 1].id || "") : "";

    if (
        _qbankIndexCache &&
        _qbankIndexCache.rawRef === rawQ &&
        _qbankIndexCache.rawLen === rawQ.length &&
        _qbankIndexCache.pendingLen === pendingEx.length &&
        _qbankIndexCache.treeTs === treeTs &&
        _qbankIndexCache.draftTs === draftTs &&
        _qbankIndexCache.firstId === firstId &&
        _qbankIndexCache.lastId === lastId
    ) {
        return _qbankIndexCache;
    }

    const byFolderId = new Map();
    const folderCounts = new Map();
    const byPendingExamId = new Map();
    const byPendingKhoId = new Map();
    const unassigned = [];
    const idSet = new Set();
    const khoStats = {};
    const examStats = new Map();
    const examToKho = new Map();

    for (let i = 0; i < QBANK_PENDING_KHOS.length; i++) {
        khoStats[QBANK_PENDING_KHOS[i].id] = { examCount: 0, unassigned: 0, assigned: 0, total: 0 };
    }
    for (let i = 0; i < pendingEx.length; i++) {
        const ex = pendingEx[i];
        if (!ex) continue;
        const exId = String(ex.id);
        if (khoStats[ex.khoId]) khoStats[ex.khoId].examCount++;
        examToKho.set(exId, ex.khoId);
        examStats.set(exId, { total: 0, assigned: 0 });
    }

    let assignedCount = 0;
    for (let i = 0; i < rawQ.length; i++) {
        const q = rawQ[i];
        if (!q) continue;
        if (q.id !== undefined && q.id !== null) {
            idSet.add(String(q.id));
        }
        const fid = q.folderId ? String(q.folderId) : "";
        if (fid) {
            assignedCount++;
            folderCounts.set(fid, (folderCounts.get(fid) || 0) + 1);
            let fList = byFolderId.get(fid);
            if (!fList) { fList = []; byFolderId.set(fid, fList); }
            fList.push(q);
        } else {
            unassigned.push(q);
        }

        const pExamId = q.pendingExamId ? String(q.pendingExamId) : "";
        if (pExamId) {
            let eList = byPendingExamId.get(pExamId);
            if (!eList) { eList = []; byPendingExamId.set(pExamId, eList); }
            eList.push(q);

            const stEx = examStats.get(pExamId);
            if (stEx) {
                stEx.total++;
                if (fid) stEx.assigned++;
            }
        }

        const khoId = (q.pendingKhoId && khoStats[q.pendingKhoId])
            ? q.pendingKhoId
            : (pExamId ? examToKho.get(pExamId) : "");
        if (khoId && khoStats[khoId]) {
            let kList = byPendingKhoId.get(khoId);
            if (!kList) { kList = []; byPendingKhoId.set(khoId, kList); }
            kList.push(q);
            if (fid) khoStats[khoId].assigned++;
            else khoStats[khoId].unassigned++;
            khoStats[khoId].total++;
        }
    }

    const treeOrderMap = buildTreeOrderMap();

    _qbankIndexCache = {
        rawRef: rawQ,
        rawLen: rawQ.length,
        pendingLen: pendingEx.length,
        treeTs,
        draftTs,
        firstId,
        lastId,
        assignedCount,
        unassignedCount: rawQ.length - assignedCount,
        byFolderId,
        folderCounts,
        byPendingExamId,
        byPendingKhoId,
        unassigned,
        idSet,
        khoStats,
        examStats,
        treeOrderMap,
        imageStatsCache: null
    };
    return _qbankIndexCache;
}

async function runQbankPromiseWithTimeoutAndRetry(taskFn, opts = {}) {
    const timeoutMs = Number(opts.timeoutMs) || 12000;
    const retries = Number.isFinite(opts.retries) ? opts.retries : 3;
    const baseDelayMs = Number(opts.baseDelayMs) || 450;
    const shouldRetryResult = typeof opts.shouldRetryResult === "function"
        ? opts.shouldRetryResult
        : (res) => Boolean(res && res.error);

    let lastRes = null;
    let lastErr = null;

    for (let attempt = 0; attempt <= retries; attempt++) {
        let timer = null;
        try {
            const timeoutPromise = new Promise((_, reject) => {
                timer = setTimeout(() => reject(new Error("Request timeout")), timeoutMs);
            });
            const res = await Promise.race([Promise.resolve().then(() => taskFn(attempt)), timeoutPromise]);
            if (timer) clearTimeout(timer);

            if (!shouldRetryResult(res)) {
                return res;
            }
            lastRes = res;
            lastErr = (res && res.error) ? res.error : new Error("Supabase response error");
        } catch (err) {
            if (timer) clearTimeout(timer);
            lastErr = err;
            lastRes = { data: null, error: err };
        }

        if (attempt < retries) {
            const delay = Math.round(baseDelayMs * Math.pow(1.6, attempt) + Math.random() * 200);
            await new Promise(r => setTimeout(r, delay));
        }
    }

    return lastRes || { data: null, error: lastErr || new Error("Network failure") };
}

function readLocalCloudSig() {
    if (_qbankCloudSig && _qbankCloudSig.count >= 0) return _qbankCloudSig;
    try {
        const raw = localStorage.getItem(QBANK_CLOUD_SIG_LS_KEY);
        if (raw) {
            const parsed = JSON.parse(raw);
            if (parsed && typeof parsed === "object") {
                _qbankCloudSig = {
                    count: Number(parsed.count) >= 0 ? Number(parsed.count) : -1,
                    maxRowUpdatedAt: String(parsed.maxRowUpdatedAt || ""),
                    metaTs: Number(parsed.metaTs) || 0
                };
                return _qbankCloudSig;
            }
        }
    } catch (e) {}
    return { count: -1, maxRowUpdatedAt: "", metaTs: 0 };
}

function writeLocalCloudSig(count, maxRowUpdatedAt, metaTs) {
    _qbankCloudSig = {
        count: Number(count) >= 0 ? Number(count) : -1,
        maxRowUpdatedAt: String(maxRowUpdatedAt || ""),
        metaTs: Number(metaTs) || 0
    };
    try {
        localStorage.setItem(QBANK_CLOUD_SIG_LS_KEY, JSON.stringify(_qbankCloudSig));
    } catch (e) {}
}

function getPendingKhoMeta(khoId) {
    return QBANK_PENDING_KHOS.find(k => k.id === khoId) || QBANK_PENDING_KHOS[1];
}

function guessPendingKhoId(categoryId = "", title = "") {
    const cat = String(categoryId || "").toLowerCase().trim();
    const txt = String(title || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d");
    if (cat.includes("hsg") || txt.includes("hsg")) return "pending_hsg11";
    if (cat.includes("10") || /\b(toan\s*10|lop\s*10|them\s*10|10p)\b/.test(txt)) return "pending_10";
    if (cat.includes("12") || /\b(toan\s*12|lop\s*12|them\s*12)\b/.test(txt)) return "pending_12";
    return "pending_11";
}

function extractTimestampFromExamId(idStr) {
    if (!idStr) return 0;
    const m = String(idStr).match(/(?:^|_)(\d{13})(?:_|$)/);
    if (!m || !m[1]) return 0;
    const ts = Number(m[1]);
    return (Number.isFinite(ts) && ts > 1577836800000 && ts < 4102444800000) ? ts : 0;
}

function isBase64DataUrl(val) {
    return typeof val === "string" && /^\s*data:/i.test(val);
}

function isPlaceholderImageUrl(val) {
    if (!val || typeof val !== "string") return false;
    const s = val.trim().toLowerCase();
    return s.includes("i.ibb.co/placeholder/") || s.includes("/placeholder/");
}

function isGenericShortQbankImgKey(key) {
    if (!key || typeof key !== "string") return false;
    return /^(?:img_q_|q|cau_?)?\d{1,4}$/i.test(key.trim());
}

function isMultiExamQbankObj(q) {
    if (!q || typeof q !== "object") return false;
    return Boolean(
        /^qb_/i.test(String(q.id || "")) ||
        q.pendingExamId ||
        q.folderId ||
        q.imageLockId ||
        q.sourceBankQId
    );
}

function sanitizeImagesMapNoBase64(map) {
    const clean = {};
    let removedCount = 0;
    if (map && typeof map === "object") {
        for (const k in map) {
            const v = map[k];
            if (!v || typeof v !== "string") continue;
            if (isBase64DataUrl(v)) {
                removedCount++;
                continue;
            }
            if (isPlaceholderImageUrl(v)) {
                continue;
            }
            clean[k] = v.trim();
        }
    }
    return { clean, removedCount };
}

function stripBase64FromQuestions(questions) {
    let removedCount = 0;
    (questions || []).forEach(q => {
        if (!q) return;
        if (q.imageUrl && isBase64DataUrl(q.imageUrl)) {
            q.imageUrl = "";
            removedCount++;
        } else if (q.imageUrl && isPlaceholderImageUrl(q.imageUrl)) {
            q.imageUrl = "";
        }
        if (q.imageBackupUrl && isBase64DataUrl(q.imageBackupUrl)) {
            q.imageBackupUrl = "";
        }
    });
    return removedCount;
}

function rebuildQbankImagesBackupMap() {
    const map = {};
    const prev = (qbankState.imagesBackupMap && typeof qbankState.imagesBackupMap === "object") ? qbankState.imagesBackupMap : {};
    const isCloud = (u) => typeof u === "string" && /(?:res\.cloudinary\.com|cloudinary\.com)/i.test(u);
    const isImgbb = (u) => typeof u === "string" && /(?:ibb\.co|imgbb\.com)/i.test(u) && !isPlaceholderImageUrl(u);
    const validExt = (u) => Boolean(u && typeof u === "string" && u.trim() !== "" && !isBase64DataUrl(u) && !isPlaceholderImageUrl(u));

    const rawQ = qbankState.rawQuestions || [];
    const imgMap = qbankState.imagesMap || {};
    const hasLockHelper = (typeof window !== "undefined" && window.QImgHelper && typeof window.QImgHelper.lockQuestionImageIdentity === "function");

    for (let idx = 0; idx < rawQ.length; idx++) {
        const q = rawQ[idx];
        if (!q) continue;

        if (hasLockHelper && (!q._imgLocked || !q.imageLockId)) {
            window.QImgHelper.lockQuestionImageIdentity(q, imgMap);
        }

        const lockKey = q.imageLockId ? `img_lock_${q.imageLockId}` : "";
        const rawKey = q.imageKey || `img_q_${q.id}`;
        const canLookupImgMap = Boolean(
            lockKey ||
            (rawKey && (!isMultiExamQbankObj(q) || !isGenericShortQbankImgKey(rawKey)))
        );

        const rawP = validExt(q.imageUrl)
            ? q.imageUrl
            : (lockKey && validExt(imgMap[lockKey])
                ? imgMap[lockKey]
                : (canLookupImgMap && validExt(imgMap[rawKey]) ? imgMap[rawKey] : ""));
        const primaryUrl = isPlaceholderImageUrl(rawP) ? "" : rawP;

        const imgKey = lockKey || rawKey;
        let prevMeta = {};
        if (prev[imgKey] && (!prev[imgKey].questionId || String(prev[imgKey].questionId) === String(q.id))) {
            prevMeta = prev[imgKey];
        } else if (rawKey && rawKey !== imgKey && prev[rawKey] && String(prev[rawKey].questionId || "") === String(q.id)) {
            prevMeta = prev[rawKey];
        }

        const cloudinaryUrl = validExt(q.imageCloudinaryUrl)
            ? q.imageCloudinaryUrl
            : (prevMeta.cloudinaryUrl || (isCloud(primaryUrl) ? primaryUrl : (isCloud(prevMeta.primaryUrl) ? prevMeta.primaryUrl : "")));
        const imgbbUrl = validExt(q.imageImgbbUrl)
            ? q.imageImgbbUrl
            : (prevMeta.imgbbUrl || (isImgbb(primaryUrl) ? primaryUrl : (isImgbb(prevMeta.primaryUrl) ? prevMeta.primaryUrl : "")));
        const backupUrl = validExt(q.imageBackupUrl) ? q.imageBackupUrl : (prevMeta.backupUrl || "");
        const driveFileId = q.imageDriveFileId || prevMeta.driveFileId || "";
        const driveUrl = q.imageDriveUrl || prevMeta.driveUrl || "";
        const driveFolderUrl = q.imageDriveFolderUrl || prevMeta.driveFolderUrl || "";
        const drivePath = q.imageDrivePath || prevMeta.drivePath || "";
        const driveFilename = q.imageDriveFilename || prevMeta.driveFilename || "";

        if (primaryUrl || cloudinaryUrl || imgbbUrl || backupUrl || driveFileId || drivePath) {
            if (!q.imageCloudinaryUrl && cloudinaryUrl) q.imageCloudinaryUrl = cloudinaryUrl;
            if (!q.imageImgbbUrl && imgbbUrl) q.imageImgbbUrl = imgbbUrl;
            if (!q.imageBackupUrl && backupUrl) q.imageBackupUrl = backupUrl;
            if (!q.imageDriveFileId && driveFileId) q.imageDriveFileId = driveFileId;
            if (!q.imageDriveUrl && driveUrl) q.imageDriveUrl = driveUrl;
            if (!q.imageDriveFolderUrl && driveFolderUrl) q.imageDriveFolderUrl = driveFolderUrl;
            if (!q.imageDrivePath && drivePath) q.imageDrivePath = drivePath;
            if (!q.imageDriveFilename && driveFilename) q.imageDriveFilename = driveFilename;

            if (primaryUrl && imgKey) {
                imgMap[imgKey] = primaryUrl;
            }

            map[imgKey] = {
                questionId: String(q.id),
                questionNum: q.matrixSeq || q.origIndex || (idx + 1),
                matrixId: q.matrixId || "",
                imageLockId: q.imageLockId || "",
                folderName: q.folderName || q.sourceExam || "",
                primaryUrl,
                cloudinaryUrl,
                imgbbUrl,
                backupUrl,
                driveFileId,
                driveUrl,
                driveFolderUrl,
                drivePath,
                driveFilename
            };
        }
    }
    qbankState.imagesBackupMap = map;
    return map;
}

function ensureQbankPendingExamsIntegrity() {
    if (!Array.isArray(qbankState.pendingExams)) qbankState.pendingExams = [];
    const validKhoIds = new Set(QBANK_PENDING_KHOS.map(k => k.id));

    const examMap = new Map();
    const cleanedExams = [];
    qbankState.pendingExams.forEach((ex, idx) => {
        if (!ex || typeof ex !== "object") return;
        const id = String(ex.id || `pexam_legacy_${idx}_${Date.now()}`);
        if (examMap.has(id)) return;
        const khoId = validKhoIds.has(ex.khoId) ? ex.khoId : guessPendingKhoId(ex.sourceCategoryId, ex.title);
        const parsedCreated = Number(ex.createdAt) || extractTimestampFromExamId(id) || 0;
        const normalized = {
            id,
            title: String(ex.title || "Đề chưa đặt tên").trim() || "Đề chưa đặt tên",
            khoId,
            createdAt: parsedCreated,
            sourceQuizId: ex.sourceQuizId || "",
            sourceCategoryId: ex.sourceCategoryId || ""
        };
        examMap.set(id, normalized);
        cleanedExams.push(normalized);
    });
    qbankState.pendingExams = cleanedExams;

    const legacyGroups = new Map();
    (qbankState.rawQuestions || []).forEach(q => {
        if (!q) return;
        if (q.pendingExamId && examMap.has(String(q.pendingExamId))) {
            const ex = examMap.get(String(q.pendingExamId));
            q.pendingExamId = ex.id;
            q.pendingKhoId = ex.khoId;
            return;
        }
        if (!q.folderId) {
            const title = String(q.sourceExam || qbankState.currentExamTitle || "Đề chờ xếp (Dữ liệu cũ)").trim() || "Đề chờ xếp (Dữ liệu cũ)";
            const khoId = validKhoIds.has(q.pendingKhoId) ? q.pendingKhoId : guessPendingKhoId(q.sourceCategoryId, title);
            const gKey = `${khoId}::${title.toLowerCase()}`;
            let targetExam = legacyGroups.get(gKey);
            if (!targetExam) {
                targetExam = qbankState.pendingExams.find(ex => ex.khoId === khoId && ex.title.toLowerCase() === title.toLowerCase());
                if (!targetExam) {
                    const qTs = extractTimestampFromExamId(q.id) || extractTimestampFromExamId(q.sourceQuizId) || Date.now();
                    targetExam = {
                        id: `pexam_mig_${Date.now()}_${Math.floor(Math.random() * 10000)}`,
                        title,
                        khoId,
                        createdAt: qTs,
                        sourceQuizId: q.sourceQuizId || "",
                        sourceCategoryId: q.sourceCategoryId || ""
                    };
                    qbankState.pendingExams.unshift(targetExam);
                    examMap.set(targetExam.id, targetExam);
                }
                legacyGroups.set(gKey, targetExam);
            }
            q.pendingExamId = targetExam.id;
            q.pendingKhoId = targetExam.khoId;
            q.sourceExam = targetExam.title;
        }
    });

    if (!qbankState.pendingNav || typeof qbankState.pendingNav !== "object") {
        qbankState.pendingNav = { mode: "none", khoId: null, examId: null };
    }
    if (qbankState.pendingNav.mode === "kho" && !validKhoIds.has(qbankState.pendingNav.khoId)) {
        qbankState.pendingNav = { mode: "root", khoId: null, examId: null };
    } else if (qbankState.pendingNav.mode === "exam") {
        const foundEx = examMap.get(String(qbankState.pendingNav.examId || ""));
        if (!foundEx) {
            if (validKhoIds.has(qbankState.pendingNav.khoId)) {
                qbankState.pendingNav = { mode: "kho", khoId: qbankState.pendingNav.khoId, examId: null };
            } else {
                qbankState.pendingNav = { mode: "root", khoId: null, examId: null };
            }
        } else {
            qbankState.pendingNav.khoId = foundEx.khoId;
        }
    }
}

// ============================================================================
// 0.5. BỘ MÁY TỰ ĐỘNG DỰNG BẢNG ĐẸP (LaTeX tabular, Markdown, Mẫu số liệu)
// ============================================================================
function ensureQbankTableStylesInDOM() {
    if (typeof document === "undefined" || !document.head) return;
    if (document.getElementById("qb-data-table-injected-styles")) return;
    const style = document.createElement("style");
    style.id = "qb-data-table-injected-styles";
    style.textContent = `
        .qb-table-scroll {
            width: 100%;
            overflow-x: auto;
            margin: 7px 0;
            text-align: center;
        }
        table.qb-data-table {
            border-collapse: collapse;
            margin: 0 auto;
            background: #ffffff;
            font-size: 12px;
            line-height: 1.35;
            min-width: 280px;
            max-width: 100%;
            box-shadow: 0 1px 3px rgba(15, 23, 42, 0.06);
        }
        table.qb-data-table th,
        table.qb-data-table td {
            border: 1px solid #64748b;
            padding: 5px 10px;
            text-align: center;
            vertical-align: middle;
            white-space: nowrap;
        }
        table.qb-data-table th {
            background: #e0f2fe;
            color: #0f172a;
            font-weight: 800;
        }
        table.qb-data-table td.qb-row-label,
        table.qb-data-table th.qb-row-label {
            background: #f1f5f9;
            color: #0f172a;
            font-weight: 800;
            text-align: left;
            white-space: normal;
            min-width: 90px;
        }
        table.qb-data-table tr:nth-child(even) td:not(.qb-row-label) {
            background: #f8fafc;
        }
        .qb-table-caption {
            font-size: 11.5px;
            font-weight: 800;
            color: #0369a1;
            margin: 4px 0 2px 0;
            text-align: center;
        }
    `;
    document.head.appendChild(style);
}

if (typeof document !== "undefined") {
    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", ensureQbankTableStylesInDOM);
    } else {
        ensureQbankTableStylesInDOM();
    }
}

function cleanCellLatexTextOutsideMath(rawCell) {
    if (!rawCell) return "";
    let s = String(rawCell).trim();
    const mathTokens = [];
    s = s.replace(/\$\$[\s\S]*?\$\$|\$[^$\r\n]*?\$/g, (m) => {
        const tok = `__QBM_${mathTokens.length}__`;
        mathTokens.push(m);
        return tok;
    });
    s = s.replace(/\\textbf\{([^{}]*)\}/g, "<b>$1</b>");
    s = s.replace(/\\textit\{([^{}]*)\}/g, "<i>$1</i>");
    s = s.replace(/\\text\{([^{}]*)\}/g, "$1");
    s = s.replace(/\\mathrm\{([^{}]*)\}/g, "$1");
    s = s.replace(/\\centering\b/g, "");
    s = s.replace(/\s+/g, " ").trim();
    return s.replace(/__QBM_(\d+)__/g, (_, i) => mathTokens[Number(i)] || "");
}

function splitLatexRowCellsSafe(rowStr) {
    const cells = [];
    let cur = "";
    let braceDepth = 0;
    let inDollar = false;
    for (let i = 0; i < rowStr.length; i++) {
        const ch = rowStr[i];
        const prev = i > 0 ? rowStr[i - 1] : "";
        if (ch === "\\" && i + 1 < rowStr.length) {
            cur += ch + rowStr[i + 1];
            i++;
            continue;
        }
        if (ch === "$" && prev !== "\\") {
            inDollar = !inDollar;
            cur += ch;
            continue;
        }
        if (!inDollar) {
            if (ch === "{") braceDepth++;
            else if (ch === "}" && braceDepth > 0) braceDepth--;
            else if (ch === "&" && braceDepth === 0) {
                cells.push(cur.trim());
                cur = "";
                continue;
            }
        }
        cur += ch;
    }
    cells.push(cur.trim());
    return cells;
}

function splitLatexTableRowsSafe(bodyStr) {
    const rows = [];
    let cur = "";
    let braceDepth = 0;
    let envDepth = 0;
    for (let i = 0; i < bodyStr.length; i++) {
        if (bodyStr.startsWith("\\begin{", i)) envDepth++;
        else if (bodyStr.startsWith("\\end{", i) && envDepth > 0) envDepth--;

        const ch = bodyStr[i];
        if (ch === "{") braceDepth++;
        else if (ch === "}" && braceDepth > 0) braceDepth--;

        if (ch === "\\" && bodyStr[i + 1] === "\\" && braceDepth === 0 && envDepth === 0) {
            rows.push(cur.trim());
            cur = "";
            i++;
            if (bodyStr[i + 1] === "[") {
                const closeBr = bodyStr.indexOf("]", i + 1);
                if (closeBr !== -1 && closeBr - i < 16) i = closeBr;
            }
            continue;
        }
        cur += ch;
    }
    if (cur.trim()) rows.push(cur.trim());
    return rows;
}

function parseLatexTabularColAligns(colSpec) {
    const aligns = [];
    const s = String(colSpec || "");
    for (let i = 0; i < s.length; i++) {
        const ch = s[i];
        if (ch === "{") {
            let depth = 1;
            while (i + 1 < s.length && depth > 0) {
                i++;
                if (s[i] === "{") depth++;
                else if (s[i] === "}") depth--;
            }
            continue;
        }
        if (ch === "l") aligns.push("left");
        else if (ch === "r") aligns.push("right");
        else if (ch === "c" || ch === "p" || ch === "m" || ch === "b" || ch === "X") aligns.push("center");
    }
    return aligns;
}

function convertLatexTabularToHtmlTable(text) {
    if (!text || !/\\begin\{tabular\}/i.test(text)) return text;
    let out = String(text);

    out = out.replace(/\$\$\s*(\\begin\{tabular\}[\s\S]*?\\end\{tabular\})\s*\$\$/gi, "$1");
    out = out.replace(/\\\[\s*(\\begin\{tabular\}[\s\S]*?\\end\{tabular\})\s*\\\]/gi, "$1");

    let idx = 0;
    let result = "";
    while (idx < out.length) {
        const startPos = out.slice(idx).search(/\\begin\{tabular\}/i);
        if (startPos === -1) {
            result += out.slice(idx);
            break;
        }
        const absStart = idx + startPos;
        result += out.slice(idx, absStart);

        let cursor = absStart + "\\begin{tabular}".length;
        while (cursor < out.length && /\s/.test(out[cursor])) cursor++;
        if (out[cursor] === "[") {
            const endOpt = out.indexOf("]", cursor);
            if (endOpt !== -1) cursor = endOpt + 1;
        }
        while (cursor < out.length && /\s/.test(out[cursor])) cursor++;

        let colSpec = "";
        if (out[cursor] === "{") {
            let depth = 1;
            const specStart = cursor + 1;
            while (cursor + 1 < out.length && depth > 0) {
                cursor++;
                if (out[cursor] === "{") depth++;
                else if (out[cursor] === "}") depth--;
            }
            colSpec = out.slice(specStart, cursor);
            cursor++;
        }

        const endTagRel = out.slice(cursor).search(/\\end\{tabular\}/i);
        if (endTagRel === -1) {
            result += out.slice(absStart);
            break;
        }
        const bodyRaw = out.slice(cursor, cursor + endTagRel);
        idx = cursor + endTagRel + "\\end{tabular}".length;

        const aligns = parseLatexTabularColAligns(colSpec);
        const rawRows = splitLatexTableRowsSafe(bodyRaw);
        const parsedRows = [];

        rawRows.forEach(r => {
            let rowClean = r
                .replace(/\\(?:hline|toprule|midrule|bottomrule)\b/gi, "")
                .replace(/\\cline\{[^{}]*\}/gi, "")
                .replace(/\\noalign\{[^{}]*\}/gi, "")
                .trim();
            if (!rowClean) return;
            const cells = splitLatexRowCellsSafe(rowClean);
            if (cells.length > 0 && cells.some(c => c !== "")) {
                parsedRows.push(cells);
            }
        });

        if (parsedRows.length === 0) {
            result += out.slice(absStart, idx);
            continue;
        }

        let html = `<div class="qb-table-scroll"><table class="qb-data-table">`;
        parsedRows.forEach((cells, rIdx) => {
            html += "<tr>";
            cells.forEach((rawCell, cIdx) => {
                let cellContent = rawCell;
                let colspanAttr = "";
                const mcMatch = cellContent.match(/^\\multicolumn\{(\d+)\}\{[^{}]*\}\{([\s\S]*)\}$/);
                if (mcMatch) {
                    colspanAttr = ` colspan="${parseInt(mcMatch[1], 10) || 1}"`;
                    cellContent = mcMatch[2];
                }
                const renderedCell = cleanCellLatexTextOutsideMath(cellContent);
                const tag = (rIdx === 0 || cIdx === 0) ? "th" : "td";
                const align = aligns[cIdx] || (cIdx === 0 ? "left" : "center");
                const clsAttr = (cIdx === 0) ? ` class="qb-row-label"` : "";
                const styleAlign = (align && align !== "center" && cIdx > 0) ? ` style="text-align:${align};"` : "";
                html += `<${tag}${colspanAttr}${clsAttr}${styleAlign}>${renderedCell}</${tag}>`;
            });
            html += "</tr>";
        });
        html += `</table></div>`;
        result += html;
    }
    return result;
}

function convertMarkdownTablesToHtml(text) {
    if (!text || !text.includes("|")) return text;
    const lines = String(text).split(/\r?\n/);
    const out = [];
    let i = 0;

    const parseMdRow = (line) => {
        let trimmed = line.trim();
        if (trimmed.startsWith("|")) trimmed = trimmed.slice(1);
        if (trimmed.endsWith("|")) trimmed = trimmed.slice(0, -1);
        return trimmed.split("|").map(c => c.trim());
    };
    const isMdSepLine = (line) => {
        const t = line.trim();
        if (!t.includes("|") || !t.includes("-")) return false;
        return /^[\|\s:\-]+$/.test(t) && parseMdRow(t).every(cell => /^:?-{2,}:?$/.test(cell) || cell === "");
    };

    while (i < lines.length) {
        if (
            i + 1 < lines.length &&
            lines[i].includes("|") &&
            isMdSepLine(lines[i + 1])
        ) {
            const headers = parseMdRow(lines[i]);
            if (headers.length >= 2) {
                const bodyRows = [];
                let j = i + 2;
                while (j < lines.length && lines[j].trim().includes("|") && !isMdSepLine(lines[j])) {
                    bodyRows.push(parseMdRow(lines[j]));
                    j++;
                }
                let html = `<div class="qb-table-scroll"><table class="qb-data-table"><tr>`;
                headers.forEach((h, cIdx) => {
                    html += `<th${cIdx === 0 ? ' class="qb-row-label"' : ""}>${h}</th>`;
                });
                html += `</tr>`;
                bodyRows.forEach(row => {
                    html += `<tr>`;
                    for (let cIdx = 0; cIdx < headers.length; cIdx++) {
                        const val = row[cIdx] !== undefined ? row[cIdx] : "";
                        html += cIdx === 0 ? `<th class="qb-row-label">${val}</th>` : `<td>${val}</td>`;
                    }
                    html += `</tr>`;
                });
                html += `</table></div>`;
                out.push(html);
                i = j;
                continue;
            }
        }
        out.push(lines[i]);
        i++;
    }
    return out.join("\n");
}

function inferGroupedTableHeaders(contextBefore, commonUnit, intervals) {
    const ctx = String(contextBefore || "").slice(-260).toLowerCase();
    let row1 = "Nhóm";
    if (/chiều cao/.test(ctx)) {
        const unit = /\bcm\b/.test(ctx) ? " ($\\text{cm}$)" : (/\bm\b/.test(ctx) ? " ($\\text{m}$)" : "");
        row1 = "Chiều cao" + unit;
    } else if (/cân nặng/.test(ctx)) {
        const hasKgInIntervals = intervals.some(iv => /kg/i.test(iv));
        const unit = (!hasKgInIntervals && /\b(kg|kilôgam|kilogram)\b/i.test(ctx)) ? " ($\\text{kg}$)" : "";
        row1 = "Cân nặng" + unit;
    } else if (/tuổi/.test(ctx)) {
        row1 = /khoảng tuổi/.test(ctx) ? "Khoảng tuổi" : "Nhóm tuổi";
    } else if (/thời gian/.test(ctx)) {
        const hasUnitInIntervals = intervals.some(iv => /(phút|giờ)/i.test(iv));
        let unit = "";
        if (!hasUnitInIntervals) {
            if (/phút/.test(ctx)) unit = " (phút)";
            else if (/giờ/.test(ctx)) unit = " (giờ)";
        }
        row1 = "Thời gian" + unit;
    } else if (/chi phí|tiền/.test(ctx)) {
        const unit = /triệu đồng/.test(ctx) ? " (triệu đồng)" : (/nghìn đồng/.test(ctx) ? " (nghìn đồng)" : "");
        row1 = "Chi phí" + unit;
    } else if (/quãng đường/.test(ctx)) {
        const unit = /\bkm\b/.test(ctx) ? " ($\\text{km}$)" : "";
        row1 = "Quãng đường" + unit;
    } else if (/điểm/.test(ctx)) {
        row1 = "Điểm";
    } else if (/thu nhập|lương/.test(ctx)) {
        row1 = "Thu nhập";
    } else if (/nhiệt độ/.test(ctx)) {
        row1 = "Nhiệt độ";
    }

    let row2 = "Tần số";
    if (commonUnit) {
        const capUnit = commonUnit.trim();
        row2 = /^số\s/i.test(capUnit) ? capUnit : `Số ${capUnit}`;
    } else if (/bé trai|bé gái|trẻ/.test(ctx)) {
        row2 = /bé trai/.test(ctx) ? "Số bé trai" : "Số trẻ";
    } else if (/học sinh/.test(ctx)) {
        row2 = "Số học sinh";
    } else if (/học viên/.test(ctx)) {
        row2 = "Số học viên";
    } else if (/giáo viên/.test(ctx)) {
        row2 = "Số giáo viên";
    } else if (/người/.test(ctx)) {
        row2 = "Số người";
    }
    return { row1, row2 };
}

function extractCommonValueUnit(rawValues) {
    if (!rawValues || rawValues.length < 2) return { cleanValues: rawValues, unit: "" };
    const splitItems = rawValues.map(v => {
        const s = String(v || "").trim().replace(/[.,;]+$/, "");
        const m = s.match(/^(\$?[^$\s]+\$?)\s+([a-zA-ZÀ-ỹ][a-zA-ZÀ-ỹ\s]{0,24})$/);
        if (m) return { val: m[1].trim(), unit: m[2].trim() };
        return { val: s, unit: "" };
    });
    const units = splitItems.map(x => x.unit).filter(Boolean);
    if (units.length >= Math.max(2, Math.ceil(rawValues.length * 0.7))) {
        const firstU = units[0].toLowerCase();
        if (units.every(u => u.toLowerCase() === firstU)) {
            return {
                cleanValues: splitItems.map(x => x.val),
                unit: units[0]
            };
        }
    }
    return { cleanValues: rawValues.map(v => String(v || "").trim().replace(/[.,;]+$/, "")), unit: "" };
}

function convertGroupedBulletsToHtmlTables(text) {
    if (!text || !/[\[\(][^\]\)\r\n]+;[^\]\)\r\n]+[\]\)]/.test(text)) return text;
    const lines = String(text).split(/\r?\n/);
    const out = [];
    let i = 0;

    const parseMultiPairLine = (line) => {
        const mLine = line.match(/^\s*[-•*]\s*([^:\r\n]+?)\s*:\s*(.+)$/);
        if (!mLine) return null;
        const label = mLine[1].trim();
        const rest = mLine[2].trim();
        if (/^\$?\s*[\[\(]/.test(label)) return null;
        const pairs = [];
        const pairRe = /(\$?\s*[\[\(][^\]\)\r\n;]+;[^\]\)\r\n]+[\]\)]\s*(?:\\text\{[^{}]*\}\s*\$?|\$)?[^:\r\n;]{0,20}?)\s*:\s*([^;\r\n]+)/g;
        let pm;
        while ((pm = pairRe.exec(rest)) !== null) {
            pairs.push({
                interval: pm[1].trim(),
                val: pm[2].trim().replace(/[.,;]+$/, "")
            });
        }
        if (pairs.length < 2) return null;
        return { label, pairs };
    };

    const parseSinglePairLine = (line) => {
        const m = line.match(/^\s*[-•*]\s*(?:Nhóm\s*)?(\$?\s*[\[\(][^\]\)\r\n;]+;[^\]\)\r\n]+[\]\)]\s*(?:\\text\{[^{}]*\}\s*\$?|\$)?[^\r\n:]{0,25}?)\s*:\s*(.+?)\s*$/);
        if (!m) return null;
        return { interval: m[1].trim(), rawVal: m[2].trim() };
    };

    while (i < lines.length) {
        const firstMulti = parseMultiPairLine(lines[i]);
        if (firstMulti) {
            const multiRows = [firstMulti];
            let j = i + 1;
            while (j < lines.length) {
                const nextM = parseMultiPairLine(lines[j]);
                if (!nextM) break;
                multiRows.push(nextM);
                j++;
            }
            const firstCols = multiRows[0].pairs.map(p => p.interval);
            const sameCols = multiRows.every(r =>
                r.pairs.length === firstCols.length &&
                r.pairs.every((p, idx) => p.interval.replace(/\s+/g, "") === firstCols[idx].replace(/\s+/g, ""))
            );

            if (sameCols) {
                const { row1 } = inferGroupedTableHeaders(out.join("\n"), "", firstCols);
                let html = `<div class="qb-table-scroll"><table class="qb-data-table"><tr><th class="qb-row-label">${row1 === "Nhóm" ? "Nhóm / Điểm" : row1}</th>`;
                firstCols.forEach(c => { html += `<th>${c}</th>`; });
                html += `</tr>`;
                multiRows.forEach(r => {
                    html += `<tr><th class="qb-row-label">${r.label}</th>`;
                    r.pairs.forEach(p => { html += `<td>${p.val}</td>`; });
                    html += `</tr>`;
                });
                html += `</table></div>`;
                out.push(html);
            } else {
                multiRows.forEach(r => {
                    let html = `<div class="qb-table-caption">${r.label}</div><div class="qb-table-scroll"><table class="qb-data-table"><tr><th class="qb-row-label">Nhóm</th>`;
                    r.pairs.forEach(p => { html += `<th>${p.interval}</th>`; });
                    html += `</tr><tr><th class="qb-row-label">Tần số</th>`;
                    r.pairs.forEach(p => { html += `<td>${p.val}</td>`; });
                    html += `</tr></table></div>`;
                    out.push(html);
                });
            }
            i = j;
            continue;
        }

        const firstSingle = parseSinglePairLine(lines[i]);
        if (firstSingle) {
            const items = [firstSingle];
            let j = i + 1;
            while (j < lines.length) {
                const nextS = parseSinglePairLine(lines[j]);
                if (!nextS) break;
                items.push(nextS);
                j++;
            }
            if (items.length >= 2) {
                const intervals = items.map(x => x.interval);
                const { cleanValues, unit } = extractCommonValueUnit(items.map(x => x.rawVal));
                const { row1, row2 } = inferGroupedTableHeaders(out.join("\n"), unit, intervals);

                let html = `<div class="qb-table-scroll"><table class="qb-data-table"><tr><th class="qb-row-label">${row1}</th>`;
                intervals.forEach(iv => { html += `<th>${iv}</th>`; });
                html += `</tr><tr><th class="qb-row-label">${row2}</th>`;
                cleanValues.forEach(v => { html += `<td>${v}</td>`; });
                html += `</tr></table></div>`;
                out.push(html);
                i = j;
                continue;
            }
        }

        out.push(lines[i]);
        i++;
    }
    return out.join("\n");
}

function convertQuestionTablesToHtml(text) {
    if (!text) return "";
    const raw = String(text);

    // Đường chạy nhanh O(1): Bỏ qua toàn bộ phân tích bảng cho ~90% câu hỏi bình thường
    const hasHtmlTbl = raw.includes("<table") || raw.includes("<TABLE");
    const hasTabular = raw.includes("tabular");
    const hasPipe = raw.includes("|");
    const hasSemicolonBullet = raw.includes(";") && (raw.includes("-") || raw.includes("•") || raw.includes("*"));
    if (!hasHtmlTbl && !hasTabular && !hasPipe && !hasSemicolonBullet) {
        return raw;
    }

    let s = raw;
    const existingTables = [];
    if (hasHtmlTbl) {
        s = s.replace(/<div[^>]*class=["'][^"']*qb-table-scroll[^"']*["'][^>]*>\s*<table[\s\S]*?<\/table>\s*<\/div>|<table[\s\S]*?<\/table>/gi, (m) => {
            const tok = `__QB_EXISTING_TBL_${existingTables.length}__`;
            let tbl = m;
            if (!/qb-data-table/i.test(tbl)) {
                tbl = tbl.replace(/<table\b/i, '<table class="qb-data-table"');
            }
            if (!/qb-table-scroll/i.test(tbl)) {
                tbl = `<div class="qb-table-scroll">${tbl}</div>`;
            }
            existingTables.push(tbl);
            return tok;
        });
    }

    if (hasTabular) s = convertLatexTabularToHtmlTable(s);
    if (hasPipe) s = convertMarkdownTablesToHtml(s);
    if (hasSemicolonBullet) s = convertGroupedBulletsToHtmlTables(s);

    return existingTables.length > 0
        ? s.replace(/__QB_EXISTING_TBL_(\d+)__/g, (_, i) => existingTables[Number(i)] || "")
        : s;
}

function normalizeQbankQuestionTables(q) {
    if (!q || typeof q !== "object") return q;
    if (typeof q.question === "string" && q.question.trim() !== "") {
        q.question = convertQuestionTablesToHtml(q.question);
    }
    return q;
}

// ============================================================================
// 1. KIỂM TRA QUYỀN ADMIN
// ============================================================================
function isQbankAdminAuthorized() {
    try {
        if (typeof isAdminLoggedIn !== "undefined" && isAdminLoggedIn === true) return true;
        if (typeof checkAdminSessionValidity === "function" && checkAdminSessionValidity()) return true;
        const logged = (typeof safeLocal !== "undefined") ? safeLocal.getItem("adminLoggedInSession") : localStorage.getItem("adminLoggedInSession");
        const expiresAt = (typeof safeLocal !== "undefined") ? safeLocal.getItem("admin_expires_at") : localStorage.getItem("admin_expires_at");
        if (logged === "true" && expiresAt && Date.now() < parseInt(expiresAt, 10)) return true;
    } catch (e) {}
    return false;
}

function requireQbankAdminOrPrompt() {
    if (isQbankAdminAuthorized()) return true;
    const menu = document.getElementById("qbank-dropdown-menu");
    if (menu) menu.classList.remove("show");
    const creatorModal = document.getElementById("modal-qbank-creator");
    if (creatorModal) creatorModal.style.display = "none";
    const savedModal = document.getElementById("modal-qbank-saved");
    if (savedModal) savedModal.style.display = "none";
    alert("🔒 Chức năng Hệ thống biên soạn & Ngân hàng đề chỉ dành cho Quản trị viên!\n\nVui lòng bấm ⚙️ và đăng nhập mật khẩu Admin trước.");
    const authContainer = document.getElementById("auth-container");
    const passInput = document.getElementById("admin-pass-input");
    if (authContainer) {
        authContainer.classList.add("show");
        if (passInput) passInput.focus();
    }
    return false;
}

function getQbankSupabaseClient() {
    if (typeof getSupabaseClient === "function") return getSupabaseClient();
    if (typeof supabaseClient !== "undefined" && supabaseClient) return supabaseClient;
    return null;
}

// ============================================================================
// 2. TOAST & TIỆN ÍCH XỬ LÝ CHUỖI / ẢNH
// ============================================================================
function showQbankToast(message, type = "success") {
    const toast = document.getElementById("qbank-toast");
    if (!toast) return;
    toast.textContent = message;
    toast.className = "qbank-toast";
    if (type === "info") toast.classList.add("toast-info");
    else if (type === "warning") toast.classList.add("toast-warning");
    else if (type === "error") toast.classList.add("toast-error");
    void toast.offsetWidth;
    toast.classList.add("show");
    if (_qbankToastTimer) clearTimeout(_qbankToastTimer);
    _qbankToastTimer = setTimeout(() => { toast.classList.remove("show"); }, 3500);
}

function escapeQbankHtml(str) {
    return String(str || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function escapeQbankAttr(str) {
    return String(str || "").replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/'/g, "&#39;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function safeQbankJsArg(val) {
    return String(val ?? "").replace(/\\/g, "\\\\").replace(/'/g, "\\'");
}

function formatBoldMarkdownOutsideMath(str) {
    if (!str || !str.includes("**")) return str;
    const tokens = [];
    let s = String(str).replace(/\$\$[\s\S]*?\$\$|\$[^$\r\n]*?\$/g, (m) => {
        const tok = `__QBMATH_${tokens.length}__`;
        tokens.push(m);
        return tok;
    });
    s = s.replace(/\*\*([^*\r\n]+)\*\*/g, "<b>$1</b>");
    return s.replace(/__QBMATH_(\d+)__/g, (_, i) => tokens[Number(i)] || "");
}

function qbFormatQuestionText(text) {
    if (!text) return "";
    ensureQbankTableStylesInDOM();

    let prepared = convertQuestionTablesToHtml(String(text));

    const hasProtectedTbl = prepared.includes("qb-table-scroll") || prepared.includes("<table") || prepared.includes("qb-table-caption");
    const tableBlocks = [];
    if (hasProtectedTbl) {
        prepared = prepared.replace(/<div[^>]*class=["'][^"']*qb-table-scroll[^"']*["'][^>]*>\s*<table[\s\S]*?<\/table>\s*<\/div>|<table[\s\S]*?<\/table>|<div[^>]*class=["'][^"']*qb-table-caption[^"']*["'][^>]*>[\s\S]*?<\/div>/gi, (m) => {
            const tok = `__QBANK_PROTECTED_TBL_${tableBlocks.length}__`;
            tableBlocks.push(m);
            return tok;
        });
    }

    if (prepared.includes("**")) {
        prepared = formatBoldMarkdownOutsideMath(prepared);
    }

    let formatted = "";
    if (typeof formatQuestionText === "function") {
        formatted = formatQuestionText(prepared);
    } else {
        formatted = prepared
            .replace(/\\begin\{center\}/gi, '<div style="width:100%; overflow-x:auto; text-align:center; margin: 10px 0; padding-bottom: 5px;">')
            .replace(/\\end\{center\}/gi, "</div>")
            .replace(/(^|[^:])\/\/\s*([^\r\n<]+)/g, (m, p, c) => p + '<span style="color: #78350f; font-weight: 800;">// ' + c.trim() + "</span>");
    }

    if (formatted.includes("\n")) {
        const hasMathBlock = formatted.includes("$$") || formatted.includes("\\begin{");
        if (hasMathBlock) {
            const mathProtected = [];
            formatted = String(formatted).replace(/\$\$[\s\S]*?\$\$|\\begin\{[\s\S]*?\\end\{[^}]+\}/g, (m) => {
                const tok = `__QBANK_MATHBLK_${mathProtected.length}__`;
                mathProtected.push(m);
                return tok;
            });
            formatted = formatted
                .replace(/\r?\n\s*(?=(?:__QBANK_PROTECTED_TBL_\d+__|<div\b))/g, "")
                .replace(/(?:__QBANK_PROTECTED_TBL_\d+__|<\/div>)\s*\r?\n/g, (m) => m.replace(/\r?\n/g, ""))
                .replace(/\r?\n/g, "<br>");
            formatted = formatted.replace(/__QBANK_MATHBLK_(\d+)__/g, (_, i) => mathProtected[Number(i)] || "");
        } else {
            formatted = formatted
                .replace(/\r?\n\s*(?=(?:__QBANK_PROTECTED_TBL_\d+__|<div\b))/g, "")
                .replace(/(?:__QBANK_PROTECTED_TBL_\d+__|<\/div>)\s*\r?\n/g, (m) => m.replace(/\r?\n/g, ""))
                .replace(/\r?\n/g, "<br>");
        }
    }

    return tableBlocks.length > 0
        ? formatted.replace(/__QBANK_PROTECTED_TBL_(\d+)__/g, (_, i) => tableBlocks[Number(i)] || "")
        : formatted;
}

function normalizeDriveImageLinkIfNeeded(rawUrl) {
    if (!rawUrl) return "";
    const clean = String(rawUrl).trim();
    if (!clean) return "";
    if (isBase64DataUrl(clean) || isPlaceholderImageUrl(clean)) return "";
    if (typeof toDirectGoogleDriveImageUrl === "function") return toDirectGoogleDriveImageUrl(clean);
    return clean;
}

function resolveQbankImageUrl(q, imageMap) {
    if (!q) return "";
    const map = (imageMap && typeof imageMap === "object") ? imageMap : {};
    const validExt = (u) => Boolean(u && String(u).trim() !== "" && !isBase64DataUrl(u) && !isPlaceholderImageUrl(u));

    const hasOwnImgFields = Boolean(
        validExt(q.imageUrl) ||
        validExt(q.imageCloudinaryUrl) ||
        validExt(q.imageImgbbUrl) ||
        validExt(q.imageBackupUrl) ||
        validExt(q.imageDriveUrl) ||
        (q.imageDriveFileId && String(q.imageDriveFileId).trim() !== "") ||
        (q.imageSources && typeof q.imageSources === "object" && (
            validExt(q.imageSources.cloudinary) ||
            validExt(q.imageSources.imgbb) ||
            validExt(q.imageSources.drive) ||
            validExt(q.imageSources.other) ||
            (q.imageSources.driveFileId && String(q.imageSources.driveFileId).trim() !== "")
        ))
    );

    const lockKey = q.imageLockId ? `img_lock_${String(q.imageLockId).trim()}` : "";

    if (q._imgLocked === true && !hasOwnImgFields) {
        if (lockKey && validExt(map[lockKey])) return normalizeDriveImageLinkIfNeeded(map[lockKey]);
        return "";
    }

    if (validExt(q.imageUrl)) return normalizeDriveImageLinkIfNeeded(q.imageUrl);
    if (lockKey && validExt(map[lockKey])) return normalizeDriveImageLinkIfNeeded(map[lockKey]);

    const multiExamQ = isMultiExamQbankObj(q);
    if (q.imageKey && (!multiExamQ || q.imageKey.startsWith("img_lock_") || !isGenericShortQbankImgKey(q.imageKey))) {
        if (validExt(map[q.imageKey])) return normalizeDriveImageLinkIfNeeded(map[q.imageKey]);
    }

    if (validExt(q.imageCloudinaryUrl)) return normalizeDriveImageLinkIfNeeded(q.imageCloudinaryUrl);
    if (validExt(q.imageImgbbUrl)) return normalizeDriveImageLinkIfNeeded(q.imageImgbbUrl);
    if (validExt(q.imageBackupUrl)) return normalizeDriveImageLinkIfNeeded(q.imageBackupUrl);
    if (validExt(q.imageDriveUrl)) return normalizeDriveImageLinkIfNeeded(q.imageDriveUrl);
    if (q.imageDriveFileId && String(q.imageDriveFileId).trim() !== "") {
        return `https://lh3.googleusercontent.com/d/${String(q.imageDriveFileId).trim()}`;
    }

    if (q.imageSources && typeof q.imageSources === "object") {
        const s = q.imageSources;
        if (validExt(s.cloudinary)) return normalizeDriveImageLinkIfNeeded(s.cloudinary);
        if (validExt(s.imgbb)) return normalizeDriveImageLinkIfNeeded(s.imgbb);
        if (validExt(s.other)) return normalizeDriveImageLinkIfNeeded(s.other);
        if (validExt(s.drive)) return normalizeDriveImageLinkIfNeeded(s.drive);
        if (s.driveFileId && String(s.driveFileId).trim() !== "") {
            return `https://lh3.googleusercontent.com/d/${String(s.driveFileId).trim()}`;
        }
    }

    const backupMap = (typeof qbankState !== "undefined" && qbankState.imagesBackupMap) ? qbankState.imagesBackupMap : {};
    const canonicalQId = String(q.sourceBankQId || q.id || "");
    const bKey = lockKey || ((q.imageKey && (!multiExamQ || !isGenericShortQbankImgKey(q.imageKey))) ? q.imageKey : "");
    if (bKey && backupMap[bKey]) {
        const bm = backupMap[bKey];
        if (!bm.questionId || !canonicalQId || String(bm.questionId) === canonicalQId) {
            if (validExt(bm.primaryUrl)) return normalizeDriveImageLinkIfNeeded(bm.primaryUrl);
            if (validExt(bm.cloudinaryUrl)) return normalizeDriveImageLinkIfNeeded(bm.cloudinaryUrl);
            if (validExt(bm.imgbbUrl)) return normalizeDriveImageLinkIfNeeded(bm.imgbbUrl);
            if (validExt(bm.backupUrl)) return normalizeDriveImageLinkIfNeeded(bm.backupUrl);
            if (bm.driveFileId) return `https://lh3.googleusercontent.com/d/${bm.driveFileId}`;
        }
    }

    const qIdStr = String(q.id || "").trim();
    if (qIdStr && !isGenericShortQbankImgKey(qIdStr)) {
        const uniqueKey = `img_q_${qIdStr}`;
        if (validExt(map[uniqueKey])) return normalizeDriveImageLinkIfNeeded(map[uniqueKey]);
    }

    return "";
}

function handleQbankImgError(imgEl, qId = "") {
    if (!imgEl) return;
    let qObj = null;
    if (qId) {
        if (typeof qbankMidEditState !== "undefined" && qbankMidEditState.isActive && Array.isArray(qbankMidEditState.questions)) {
            qObj = qbankMidEditState.questions.find(x => x && String(x.id) === String(qId)) || null;
        }
        if (!qObj && typeof qbankState !== "undefined" && Array.isArray(qbankState.rawQuestions)) {
            qObj = qbankState.rawQuestions.find(x => x && String(x.id) === String(qId)) || null;
        }
    }

    if (typeof window.handleSmartQuestionImgError === "function") {
        const reloadFnName = (typeof qbankMidEditState !== "undefined" && qbankMidEditState.isActive) ? "qbEditReloadQuestionImage" : "reloadQBankImg";
        window.handleSmartQuestionImgError(imgEl, qObj, { qId, reloadFnName });
        return;
    }

    if (!imgEl.src) return;
    const currentSrc = imgEl.src;
    if (currentSrc.includes("googleusercontent.com") || currentSrc.includes("drive.google.com")) {
        const m = currentSrc.match(/(?:file\/d\/|id=|open\?id=|\/d\/)([a-zA-Z0-9_-]{25,})/);
        if (m && m[1]) {
            const fileId = m[1];
            const triedLevel = parseInt(imgEl.dataset.fallbackLevel || "0", 10);
            if (triedLevel === 0) { imgEl.dataset.fallbackLevel = "1"; imgEl.src = `https://drive.google.com/thumbnail?id=${fileId}&sz=w1400`; return; }
            if (triedLevel === 1) { imgEl.dataset.fallbackLevel = "2"; imgEl.src = `https://lh3.googleusercontent.com/u/0/d/${fileId}`; return; }
            if (triedLevel === 2) { imgEl.dataset.fallbackLevel = "3"; imgEl.src = `https://drive.google.com/uc?export=view&id=${fileId}`; return; }
        }
    }
    imgEl.style.display = "none";
}

function parseUniversalExamText(text) {
    if (!text) return null;
    let clean = String(text).replace(/^\uFEFF/, "").trim();
    try { return JSON.parse(clean); } catch (e) {}
    try {
        const body = clean
            .replace(/^\s*(?:const|let|var)\s+[a-zA-Z0-9_$]+\s*=\s*/, "")
            .replace(/;\s*(?:\/\*[\s\S]*?\*\/\s*|\/\/[^\r\n]*\s*)*$/, "")
            .trim();
        return new Function("return (\n" + body + "\n);")();
    } catch (e) {
        try {
            let fallback = clean.replace(/^\s*(?:const|let|var)\s+[a-zA-Z0-9_$]+\s*=\s*/, "").trim();
            if (fallback.endsWith(";")) fallback = fallback.slice(0, -1).trim();
            return new Function("return (" + fallback + ");")();
        } catch (e2) {
            return null;
        }
    }
}

// ============================================================================
// 3. NHẬN DIỆN PHẦN 1..4 CHUẨN XÁC & ĐÁNH SỐ ID TỰ ĐỘNG O(N)
// ============================================================================
function normalizeQbankLevel(level) {
    const raw = String(level || "nb").trim().toLowerCase()
        .normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d");
    if (raw === "th" || raw.includes("thong hieu")) return "th";
    if (raw === "vdc" || raw.includes("van dung cao")) return "vdc";
    if (raw === "vdt" || raw === "vd" || raw.includes("van dung")) return "vdt";
    return "nb";
}

function parseExplicitQbankPartValue(rawPart) {
    if (rawPart === undefined || rawPart === null || rawPart === "") return 0;
    if (typeof rawPart === "number") {
        return (rawPart >= 1 && rawPart <= 4) ? Math.floor(rawPart) : 0;
    }
    const s = String(rawPart).trim().toUpperCase()
        .normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/Đ/g, "D");
    if (!s) return 0;
    if (/^[1-4]$/.test(s)) return parseInt(s, 10);
    if (/^(?:P|PHAN\s*)?IV$|^PHAN\s*4$/.test(s)) return 4;
    if (/^(?:P|PHAN\s*)?III$|^PHAN\s*3$/.test(s)) return 3;
    if (/^(?:P|PHAN\s*)?II$|^PHAN\s*2$/.test(s)) return 2;
    if (/^(?:P|PHAN\s*)?I$|^PHAN\s*1$/.test(s)) return 1;
    const mNum = s.match(/^(?:P|PHAN)\s*([1-4])\b/);
    if (mNum) return parseInt(mNum[1], 10);
    return 0;
}

function hasValidTrueFalseStatements(q) {
    if (!q || !Array.isArray(q.statements) || q.statements.length === 0) return false;
    return q.statements.some(st => st && typeof st === "object" && String(st.statement ?? st.text ?? "").trim() !== "");
}

function hasValidMcqOptions(q) {
    if (!q || !Array.isArray(q.options) || q.options.length < 2) return false;
    const nonEmpty = q.options.filter(o => o !== null && o !== undefined && String(o).trim() !== "");
    if (nonEmpty.length < 2) return false;
    const defaultPlaceholders = ["phương án a", "phương án b", "phương án c", "phương án d"];
    const allGeneric = nonEmpty.every((o, i) => String(o).trim().toLowerCase() === defaultPlaceholders[i]);
    if (allGeneric && (q.part === 3 || q.part === 4 || q.type === "short_answer" || q.type === "essay")) return false;
    return true;
}

function getQbankQuestionPart(q) {
    if (!q) return 1;
    const rawType = String(q.type || "").trim().toLowerCase().replace(/[\s-]+/g, "_");
    const explicitPart = parseExplicitQbankPartValue(q.part !== undefined ? q.part : (q.section !== undefined ? q.section : q.phan));

    if (q.isPart4 === true || rawType === "essay" || rawType === "essay_answer" || rawType === "part4" || rawType === "tu_luan") {
        return 4;
    }

    if (q.folderId && explicitPart >= 1 && explicitPart <= 4) {
        return explicitPart;
    }

    if (hasValidTrueFalseStatements(q)) return 2;
    if (hasValidMcqOptions(q) && explicitPart !== 4) {
        if (q.isPart4 !== true) {
            const txtCheck = String(q.question || "").toUpperCase();
            if (!(q.isPart4 !== false && (txtCheck.includes("PHẦN IV") || txtCheck.includes("PHAN IV") || txtCheck.includes("PHẦN 4")))) {
                return 1;
            }
        }
    }

    if (explicitPart >= 1 && explicitPart <= 4) return explicitPart;
    if (rawType === "multiple_choice" || rawType === "mcq" || rawType === "trac_nghiem") return 1;
    if (rawType === "true_false" || rawType === "tf" || rawType === "dung_sai") return 2;
    if (q.isPart4 !== false) {
        const txt = String(q.question || "").toUpperCase();
        if (txt.includes("PHẦN IV") || txt.includes("PHAN IV") || txt.includes("PHẦN 4") || txt.includes("PHAN 4")) return 4;
    }
    if (rawType === "short_answer" || rawType === "sa" || rawType === "tra_loi_ngan") return 3;
    return 1;
}

if (typeof window !== "undefined") {
    window.isPart4Question = function(q) {
        if (!q) return false;
        const explicitPart = parseExplicitQbankPartValue(q.part);
        if (explicitPart >= 1 && explicitPart <= 4) return explicitPart === 4;
        if (q.isPart4 === true) return true;
        if (q.isPart4 === false) return false;
        if (q.type === "essay" || q.type === "essay_answer" || q.type === "part4") return true;
        if (q.type === "multiple_choice" || q.type === "true_false") return false;
        const txt = String(q.question || "").toUpperCase();
        if (txt.includes("PHẦN IV") || txt.includes("PHAN IV") || txt.includes("PHẦN 4") || txt.includes("PHAN 4")) return true;
        return false;
    };
}

function getQbankLevelLabel(level) {
    const map = { nb: "Nhận biết", th: "Thông hiểu", vdt: "Vận dụng", vdc: "Vận dụng cao" };
    return map[normalizeQbankLevel(level)] || "Nhận biết";
}

function formatNodeSlugForId(name) {
    const raw = String(name || "").trim();
    if (!raw) return "M";
    const norm = raw.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[đĐ]/g, "d");
    const lower = norm.toLowerCase();

    const mHsg = lower.match(/(?:lop|khoi)?\s*hsg\s*(?:toan\s*)?(\d+)?/);
    if (mHsg) return "LHSG" + (mHsg[1] || "");
    const mLop = lower.match(/(?:lop|khoi)\s*(\d+[a-z]?)/);
    if (mLop) return "L" + mLop[1].toUpperCase();
    const mChuong = lower.match(/chuong\s*(\d+)/);
    if (mChuong) return "Ch" + mChuong[1];
    const mBai = lower.match(/bai\s*(\d+)/);
    if (mBai) return "Bai" + mBai[1];
    const mCd = lower.match(/chuyen\s*de\s*(\d+)/);
    if (mCd) return "CD" + mCd[1];
    const mDang = lower.match(/dang\s*(\d+)/);
    if (mDang) return "D" + mDang[1];
    const mMuc = lower.match(/(?:chu\s*de|muc|phan|tiet)\s*(\d+)/);
    if (mMuc) return "M" + mMuc[1];

    const words = norm.replace(/[^a-zA-Z0-9\s]/g, " ").trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) return "M";
    if (words.length === 1) return words[0].substring(0, 10);
    return words.slice(0, 2).map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join("").substring(0, 10);
}

function findNodeInTree(nodes, id) {
    for (let n of (nodes || [])) {
        if (n.id === id) return n;
        if (n.children && n.children.length > 0) {
            const f = findNodeInTree(n.children, id);
            if (f) return f;
        }
    }
    return null;
}

function findParentNodeInTree(nodes, childId) {
    for (let n of (nodes || [])) {
        if (n.children && n.children.some(c => c.id === childId)) return n;
        if (n.children && n.children.length > 0) {
            const f = findParentNodeInTree(n.children, childId);
            if (f) return f;
        }
    }
    return null;
}

function getAllDescendantFolderIds(node) {
    if (!node) return [];
    let ids = [node.id];
    if (node.children && node.children.length > 0) {
        node.children.forEach(c => { ids = ids.concat(getAllDescendantFolderIds(c)); });
    }
    return ids;
}

function getFolderPathNodes(targetId) {
    if (!targetId) return [];
    let foundPath = [];
    function traverse(nodes, currentPath) {
        for (let n of (nodes || [])) {
            const nextPath = [...currentPath, n];
            if (n.id === targetId) { foundPath = nextPath; return true; }
            if (n.children && n.children.length > 0 && traverse(n.children, nextPath)) return true;
        }
        return false;
    }
    traverse(qbankState.currentTree, []);
    return foundPath;
}

function buildTreeOrderMap() {
    const orderMap = {};
    const rootOfMap = {};
    const pathSlugMap = {};
    const lastNameMap = {};
    let counter = 0;
    function walk(nodes, rootId, slugParts) {
        (nodes || []).forEach(n => {
            const rId = rootId || n.id;
            const nextSlugs = [...slugParts, formatNodeSlugForId(n.name)];
            orderMap[n.id] = counter++;
            rootOfMap[n.id] = rId;
            pathSlugMap[n.id] = nextSlugs.join("-");
            lastNameMap[n.id] = n.name;
            if (n.children && n.children.length > 0) walk(n.children, rId, nextSlugs);
        });
    }
    walk(qbankState.currentTree, null, []);
    return { orderMap, rootOfMap, pathSlugMap, lastNameMap };
}

function recomputeAllMatrixIds() {
    const { orderMap, rootOfMap, pathSlugMap, lastNameMap } = buildTreeOrderMap();
    const classCounters = {};
    const levelOrder = { nb: 1, th: 2, vdt: 3, vdc: 4 };
    const questions = qbankState.rawQuestions || [];

    const assignedEntries = [];
    for (let i = 0; i < questions.length; i++) {
        const q = questions[i];
        if (!q) continue;
        q.level = normalizeQbankLevel(q.level);
        if (!q.folderId || orderMap[q.folderId] === undefined) {
            q.folderId = null;
            q.folderName = "";
            q.matrixId = "";
            q.matrixSeq = 0;
            q.matrixPathSlug = "";
            q.rootClassId = "";
            if (q.imageBoundMatrixId) q.imageBoundMatrixId = "";
            delete q.assignedAt;
        } else {
            const part = getQbankQuestionPart(q);
            assignedEntries.push({
                q,
                order: orderMap[q.folderId] ?? 999999,
                part,
                lvlRank: levelOrder[q.level] || 1,
                assignedAt: Number(q.assignedAt) || 0,
                origIndex: Number(q.origIndex) || 0
            });
        }
    }

    assignedEntries.sort((a, b) => {
        if (a.order !== b.order) return a.order - b.order;
        if (a.part !== b.part) return a.part - b.part;
        if (a.lvlRank !== b.lvlRank) return a.lvlRank - b.lvlRank;
        if (a.assignedAt !== b.assignedAt) return a.assignedAt - b.assignedAt;
        return a.origIndex - b.origIndex;
    });

    for (let i = 0; i < assignedEntries.length; i++) {
        const entry = assignedEntries[i];
        const q = entry.q;
        const pathSlug = pathSlugMap[q.folderId];
        if (!pathSlug) {
            q.folderId = null; q.folderName = ""; q.matrixId = ""; q.matrixSeq = 0; q.matrixPathSlug = ""; q.rootClassId = "";
            if (q.imageBoundMatrixId) q.imageBoundMatrixId = "";
            continue;
        }

        const rootClassId = rootOfMap[q.folderId] || "";
        q.folderName = lastNameMap[q.folderId] || "";
        q.rootClassId = rootClassId;

        const part = entry.part;
        const levelKey = q.level;
        const levelLabel = getQbankLevelLabel(levelKey);

        const seqNum = (classCounters[rootClassId] || 0) + 1;
        classCounters[rootClassId] = seqNum;

        q.matrixSeq = seqNum;
        q.matrixPathSlug = pathSlug;
        q.matrixId = `ID.${pathSlug}-P${part}-${levelLabel}-C${seqNum}`;
        if (q.imageLockId || q.imageUrl || q._imgLocked) {
            q.imageBoundMatrixId = q.matrixId;
        }
    }
    invalidateQbankIndexes();
}

// ============================================================================
// 4. BỘ MÁY UNDO (CTRL + Z)
// ============================================================================
function pushQbankUndoState(actionLabel = "Thao tác") {
    flushPendingFingerprintBuild();
    try {
        const snapshot = {
            label: actionLabel,
            rawQuestions: JSON.parse(JSON.stringify(qbankState.rawQuestions || [])),
            pendingExams: JSON.parse(JSON.stringify(qbankState.pendingExams || [])),
            pendingNav: JSON.parse(JSON.stringify(qbankState.pendingNav || { mode: "none", khoId: null, examId: null })),
            imagesMap: JSON.parse(JSON.stringify(qbankState.imagesMap || {})),
            imagesBackupMap: JSON.parse(JSON.stringify(qbankState.imagesBackupMap || {})),
            currentTree: JSON.parse(JSON.stringify(qbankState.currentTree || [])),
            currentExamTitle: qbankState.currentExamTitle || "",
            selectedQuestionIds: Array.from(qbankState.selectedQuestionIds || []),
            assignMode: !!qbankState.assignMode,
            hideAssigned: !!qbankState.hideAssigned,
            searchQuery: qbankState.searchQuery || "",
            currentMidPage: qbankState.currentMidPage || 1,
            activeFilter: JSON.parse(JSON.stringify(qbankState.activeFilter || {}))
        };
        qbankState.undoStack.push(snapshot);
        if (qbankState.undoStack.length > QBANK_MAX_UNDO) qbankState.undoStack.shift();
        updateQbankUndoButtonUI();
    } catch (e) {}
}

function updateQbankUndoButtonUI() {
    const btn = document.getElementById("btn-qbank-undo");
    if (!btn) return;
    const count = qbankState.undoStack.length;
    btn.disabled = count === 0;
    if (count > 0) {
        const lastLabel = qbankState.undoStack[count - 1].label || "thao tác gần nhất";
        btn.innerHTML = `<span>↩️</span> <span>Lùi (${count})</span>`;
        btn.title = `Lùi lại: ${lastLabel} (Phím tắt: Ctrl + Z)`;
    } else {
        btn.innerHTML = `<span>↩️</span> <span>Lùi</span>`;
        btn.title = "Chưa có thao tác nào để lùi lại";
    }
}

function undoQbankAction() {
    if (!qbankState.undoStack || qbankState.undoStack.length === 0) {
        showQbankToast("ℹ️ Không còn thao tác nào để lùi lại!", "info");
        return;
    }
    const prev = qbankState.undoStack.pop();
    qbankState.rawQuestions = prev.rawQuestions || [];
    qbankState.pendingExams = Array.isArray(prev.pendingExams) ? prev.pendingExams : [];
    qbankState.pendingNav = prev.pendingNav || { mode: "none", khoId: null, examId: null };
    if (prev.imagesMap) qbankState.imagesMap = prev.imagesMap;
    if (prev.imagesBackupMap) qbankState.imagesBackupMap = prev.imagesBackupMap;
    qbankState.currentTree = prev.currentTree || qbankState.currentTree;
    qbankState.currentExamTitle = prev.currentExamTitle || "";
    qbankState.selectedQuestionIds = new Set(prev.selectedQuestionIds || []);
    qbankState.assignMode = prev.assignMode !== undefined ? !!prev.assignMode : true;
    qbankState.hideAssigned = !!prev.hideAssigned;
    qbankState.searchQuery = prev.searchQuery || "";
    qbankState.currentMidPage = prev.currentMidPage || 1;
    qbankState.activeFilter = prev.activeFilter || { folderId: null, folderName: null, part: null, level: null };
    qbankState.activeFolderId = qbankState.activeFilter.folderId || null;
    qbankState.activeFolderObj = qbankState.activeFolderId ? findNodeInTree(qbankState.currentTree, qbankState.activeFolderId) : null;

    invalidateQbankIndexes();
    ensureQbankPendingExamsIntegrity();
    recomputeAllMatrixIds();
    saveQbankTreeData();
    saveQbankDraftState(false);

    if (typeof syncAssignModeButtonsUI === "function") syncAssignModeButtonsUI();
    updateQbankUndoButtonUI();
    if (typeof updateQbankDeleteSelectedButtonUI === "function") updateQbankDeleteSelectedButtonUI();
    if (typeof updateQbankUploadMenuCounts === "function") updateQbankUploadMenuCounts();
    renderQbankHeaderAndMidExamTitle();
    if (typeof renderQbankTree === "function") renderQbankTree();
    if (typeof renderQbankQuestions === "function") (window.renderQbankQuestions || renderQbankQuestions)({ skipRecompute: true });
    if (typeof updateQbankMatrixStats === "function") updateQbankMatrixStats();
    if (typeof updateQbankBuilderStats === "function") updateQbankBuilderStats();
    if (typeof refreshQbankExportPopoverIfOpen === "function") refreshQbankExportPopoverIfOpen();
    if (typeof refreshQbankExamPreviewModalIfOpen === "function") refreshQbankExamPreviewModalIfOpen();
    showQbankToast(`↩️ Đã lùi lại: ${prev.label}`, "warning");
}

document.addEventListener("keydown", function(e) {
    const modal = document.getElementById("modal-qbank-creator");
    if (!modal || modal.style.display !== "flex") return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s" && qbankMidEditState.isActive) {
        e.preventDefault();
        if (typeof commitQbankMidEditChanges === "function") commitQbankMidEditChanges(true);
        return;
    }
    const tag = (e.target && e.target.tagName) ? e.target.tagName.toUpperCase() : "";
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === "z") {
        e.preventDefault();
        undoQbankAction();
    }
});

// ============================================================================
// 5. ĐỒNG BỘ 2 CHIỀU CLOUD TỐI ƯU BẢNG RIÊNG qbank_questions (RETRY + DELTA + CACHE-FIRST)
// ============================================================================
function serializeQbankQuestionRow(q, isoNow = "") {
    const part = getQbankQuestionPart(q);
    const level = normalizeQbankLevel(q.level);
    const qCopy = { ...q };
    if (qCopy.imageUrl && (isBase64DataUrl(qCopy.imageUrl) || isPlaceholderImageUrl(qCopy.imageUrl))) {
        qCopy.imageUrl = "";
    }
    if (qCopy.imageBackupUrl && isBase64DataUrl(qCopy.imageBackupUrl)) {
        qCopy.imageBackupUrl = "";
    }
    delete qCopy._driveBackingUp;
    qCopy.part = part;
    qCopy.isPart4 = (part === 4);
    qCopy.level = level;

    return {
        id: String(q.id),
        folder_id: q.folderId ? String(q.folderId) : null,
        folder_name: q.folderName ? String(q.folderName) : "",
        root_class_id: q.rootClassId ? String(q.rootClassId) : "",
        pending_exam_id: q.pendingExamId ? String(q.pendingExamId) : null,
        pending_kho_id: q.pendingKhoId ? String(q.pendingKhoId) : null,
        source_exam: q.sourceExam ? String(q.sourceExam) : "",
        source_quiz_id: q.sourceQuizId ? String(q.sourceQuizId) : "",
        source_category_id: q.sourceCategoryId ? String(q.sourceCategoryId) : "",
        part: part,
        level: level,
        matrix_id: q.matrixId ? String(q.matrixId) : "",
        matrix_seq: Number(q.matrixSeq) || 0,
        matrix_path_slug: q.matrixPathSlug ? String(q.matrixPathSlug) : "",
        orig_index: Number(q.origIndex) || 0,
        assigned_at: q.assignedAt ? Number(q.assignedAt) : null,
        question_data: qCopy,
        updated_at: isoNow || new Date().toISOString()
    };
}

function deserializeQbankQuestionRow(row, imagesMapForLock = null) {
    if (!row) return null;
    const base = (row.question_data && typeof row.question_data === "object") ? { ...row.question_data } : {};
    base.id = String(row.id || base.id);
    base.folderId = row.folder_id || null;
    base.folderName = row.folder_name || "";
    base.rootClassId = row.root_class_id || "";
    base.pendingExamId = row.pending_exam_id || "";
    base.pendingKhoId = row.pending_kho_id || "";
    base.sourceExam = row.source_exam || base.sourceExam || "";
    base.sourceQuizId = row.source_quiz_id || base.sourceQuizId || "";
    base.sourceCategoryId = row.source_category_id || base.sourceCategoryId || "";
    base.level = normalizeQbankLevel(row.level || base.level || "nb");
    base.matrixId = row.matrix_id || "";
    base.matrixSeq = Number(row.matrix_seq) || 0;
    base.matrixPathSlug = row.matrix_path_slug || "";
    base.origIndex = Number(row.orig_index) || Number(base.origIndex) || 0;
    if (row.assigned_at) base.assignedAt = Number(row.assigned_at);
    else delete base.assignedAt;

    if (base.folderId) {
        base.part = parseExplicitQbankPartValue(row.part) || getQbankQuestionPart(base);
    } else {
        if (hasValidTrueFalseStatements(base)) {
            base.part = 2;
            base.type = "true_false";
        } else if (hasValidMcqOptions(base) && parseExplicitQbankPartValue(row.part) !== 4 && base.isPart4 !== true) {
            base.part = 1;
            base.type = "multiple_choice";
            if (base.correct === undefined && typeof base.correctAnswer === "string") {
                const idx = ["A", "B", "C", "D"].indexOf(base.correctAnswer.trim().toUpperCase());
                if (idx !== -1) base.correct = idx;
            }
        } else {
            base.part = parseExplicitQbankPartValue(row.part) || getQbankQuestionPart(base);
        }
    }
    base.isPart4 = (base.part === 4);

    if (base.imageUrl && (isBase64DataUrl(base.imageUrl) || isPlaceholderImageUrl(base.imageUrl))) {
        base.imageUrl = "";
    }
    if (base.imageBackupUrl && isBase64DataUrl(base.imageBackupUrl)) {
        base.imageBackupUrl = "";
    }
    delete base._driveBackingUp;

    if (window.QImgHelper && typeof window.QImgHelper.lockQuestionImageIdentity === "function") {
        const hasOwnOrLocked = Boolean(
            base.imageUrl || base.imageCloudinaryUrl || base.imageImgbbUrl ||
            base.imageBackupUrl || base.imageDriveFileId || base.imageSources ||
            base._imgLocked === true || !base.imageKey || isGenericShortQbankImgKey(base.imageKey)
        );
        if (hasOwnOrLocked || imagesMapForLock) {
            window.QImgHelper.lockQuestionImageIdentity(base, imagesMapForLock);
        }
    }
    return base;
}

function computeQbankRowFingerprint(row) {
    if (!row) return "";
    const { updated_at, ...rest } = row;
    return JSON.stringify(rest);
}

function rebuildSyncedFingerprintsFromState() {
    const map = new Map();
    const list = qbankState.rawQuestions || [];
    for (let i = 0; i < list.length; i++) {
        const q = list[i];
        if (!q || !q.id) continue;
        const row = serializeQbankQuestionRow(q);
        map.set(row.id, computeQbankRowFingerprint(row));
    }
    _qbankSyncedFingerprints = map;
    _qbankPendingFingerprintRows = null;
    _qbankPendingFingerprintFromState = false;
}

function flushPendingFingerprintBuild() {
    if (_qbankFingerprintTimer) {
        clearTimeout(_qbankFingerprintTimer);
        _qbankFingerprintTimer = null;
    }
    if (Array.isArray(_qbankPendingFingerprintRows)) {
        const rows = _qbankPendingFingerprintRows;
        _qbankPendingFingerprintRows = null;
        _qbankPendingFingerprintFromState = false;
        const tmpMap = new Map();
        for (let i = 0; i < rows.length; i++) {
            const r = rows[i];
            if (r && r.id) tmpMap.set(String(r.id), computeQbankRowFingerprint(r));
        }
        _qbankSyncedFingerprints = tmpMap;
        return;
    }
    if (_qbankPendingFingerprintFromState) {
        rebuildSyncedFingerprintsFromState();
    }
}

function scheduleLazyFingerprintBuildFromRows(rows) {
    if (_qbankFingerprintTimer) clearTimeout(_qbankFingerprintTimer);
    _qbankPendingFingerprintRows = Array.isArray(rows) ? rows : null;
    _qbankPendingFingerprintFromState = false;
    _qbankFingerprintTimer = setTimeout(() => {
        _qbankFingerprintTimer = null;
        flushPendingFingerprintBuild();
    }, 60);
}

function scheduleLazyFingerprintBuildFromState() {
    if (_qbankFingerprintTimer) clearTimeout(_qbankFingerprintTimer);
    _qbankPendingFingerprintRows = null;
    _qbankPendingFingerprintFromState = true;
    _qbankFingerprintTimer = setTimeout(() => {
        _qbankFingerprintTimer = null;
        flushPendingFingerprintBuild();
    }, 80);
}

function isSupabaseTableMissingError(err) {
    if (!err) return false;
    const msg = String(err.message || err.details || err.hint || "").toLowerCase();
    const code = String(err.code || "");
    return code === "42P01" || (msg.includes("qbank_questions") && (msg.includes("does not exist") || msg.includes("not found")));
}

// CHỈ TẢI TREE (~3KB) + SYNC STAMP (~100B) + COUNT + MAX(updated_at) VỚI RETRY & TIMEOUT
async function fetchQbankCloudFreshnessMeta(client) {
    try {
        const [kvRes, countRes, latestRes] = await Promise.all([
            runQbankPromiseWithTimeoutAndRetry(
                () => client.from("app_key_values").select("key, value").in("key", [QBANK_CLOUD_TREE_KEY, QBANK_CLOUD_STAMP_KEY]),
                { timeoutMs: 8500, retries: 2, baseDelayMs: 350 }
            ),
            runQbankPromiseWithTimeoutAndRetry(
                () => client.from("qbank_questions").select("id", { count: "exact", head: true }),
                {
                    timeoutMs: 8500,
                    retries: 2,
                    baseDelayMs: 350,
                    shouldRetryResult: (res) => Boolean(res && res.error && !isSupabaseTableMissingError(res.error))
                }
            ),
            runQbankPromiseWithTimeoutAndRetry(
                () => client.from("qbank_questions").select("updated_at").order("updated_at", { ascending: false }).limit(1),
                {
                    timeoutMs: 8500,
                    retries: 2,
                    baseDelayMs: 350,
                    shouldRetryResult: (res) => Boolean(res && res.error && !isSupabaseTableMissingError(res.error))
                }
            )
        ]);

        const kvOk = Boolean(kvRes && !kvRes.error);
        const countOk = Boolean(countRes && !countRes.error && typeof countRes.count === "number");
        const tableMissing = Boolean(countRes && countRes.error && isSupabaseTableMissingError(countRes.error));
        const maxRowUpdatedAt = (latestRes && !latestRes.error && Array.isArray(latestRes.data) && latestRes.data[0])
            ? String(latestRes.data[0].updated_at || "")
            : "";

        return {
            kvRes: kvOk ? kvRes : { data: [], error: kvRes && kvRes.error },
            kvOk,
            tableAvailable: countOk,
            tableMissing,
            cloudReachable: kvOk || countOk,
            cloudCount: countOk ? countRes.count : -1,
            maxRowUpdatedAt
        };
    } catch (err) {
        return {
            kvRes: { data: [], error: err },
            kvOk: false,
            tableAvailable: false,
            tableMissing: false,
            cloudReachable: false,
            cloudCount: -1,
            maxRowUpdatedAt: ""
        };
    }
}

async function fetchQbankKvMetaRow(client) {
    try {
        const res = await runQbankPromiseWithTimeoutAndRetry(
            () => client.from("app_key_values").select("key, value").in("key", [QBANK_CLOUD_META_KEY, QBANK_CLOUD_DRAFT_KEY]),
            { timeoutMs: 9000, retries: 2, baseDelayMs: 400 }
        );
        if (res && !res.error && Array.isArray(res.data)) return res.data;
        return [];
    } catch (e) {
        return [];
    }
}

async function fetchDeltaQbankQuestionsSince(client, sinceIso, cloudCount, localQuestions) {
    try {
        if (!sinceIso || !Array.isArray(localQuestions) || localQuestions.length === 0) {
            return { ok: false };
        }
        const res = await runQbankPromiseWithTimeoutAndRetry(
            () => client.from("qbank_questions").select("*").gt("updated_at", sinceIso).order("updated_at", { ascending: true }).limit(800),
            { timeoutMs: 10000, retries: 2, baseDelayMs: 400 }
        );

        if (!res || res.error || !Array.isArray(res.data)) return { ok: false };
        const data = res.data;
        if (data.length >= 800) return { ok: false };

        const mergedMap = new Map();
        for (let i = 0; i < localQuestions.length; i++) {
            const q = localQuestions[i];
            if (q && q.id) mergedMap.set(String(q.id), q);
        }

        const decodedDelta = [];
        let maxIso = sinceIso;
        let maxMs = toIsoEpochMs(sinceIso);

        for (let i = 0; i < data.length; i++) {
            const row = data[i];
            const dq = deserializeQbankQuestionRow(row, qbankState.imagesMap);
            if (dq) {
                mergedMap.set(String(dq.id), dq);
                decodedDelta.push(dq);
            }
            if (row && row.updated_at) {
                const ms = toIsoEpochMs(row.updated_at);
                if (ms > maxMs) {
                    maxMs = ms;
                    maxIso = String(row.updated_at);
                }
            }
        }

        if (cloudCount >= 0 && mergedMap.size !== cloudCount) {
            return { ok: false };
        }

        return {
            ok: true,
            mergedQuestions: Array.from(mergedMap.values()),
            deltaCount: decodedDelta.length,
            maxRowUpdatedAt: maxIso
        };
    } catch (e) {
        return { ok: false };
    }
}

async function fetchAllQbankQuestionsFromTable(client, onProgress = null) {
    try {
        const pageSize = 1000;
        const firstRes = await runQbankPromiseWithTimeoutAndRetry(
            () => client
                .from("qbank_questions")
                .select("*", { count: "exact" })
                .order("orig_index", { ascending: true })
                .order("id", { ascending: true })
                .range(0, pageSize - 1),
            {
                timeoutMs: 15000,
                retries: 3,
                baseDelayMs: 500,
                shouldRetryResult: (res) => Boolean(res && res.error && !isSupabaseTableMissingError(res.error))
            }
        );

        if (!firstRes || firstRes.error) {
            return {
                ok: false,
                tableMissing: Boolean(firstRes && firstRes.error && isSupabaseTableMissingError(firstRes.error)),
                error: (firstRes && firstRes.error) || new Error("Query error"),
                rows: []
            };
        }
        const firstRows = Array.isArray(firstRes.rows) ? firstRes.rows : (Array.isArray(firstRes.data) ? firstRes.data : []);
        const totalCount = (typeof firstRes.count === "number" && firstRes.count >= 0) ? firstRes.count : 0;

        if (firstRows.length < pageSize && (totalCount === 0 || firstRows.length >= totalCount)) {
            if (typeof onProgress === "function") {
                onProgress(88, `Đang tải từ Supabase: ${firstRows.length.toLocaleString("vi-VN")} câu hỏi...`);
            }
            return { ok: true, error: null, rows: firstRows };
        }

        if (typeof onProgress === "function") {
            const totalLabel = totalCount > 0 ? totalCount.toLocaleString("vi-VN") : `${firstRows.length.toLocaleString("vi-VN")}+`;
            onProgress(42, `Đang tải song song từ Supabase: ${firstRows.length.toLocaleString("vi-VN")} / ${totalLabel} câu hỏi...`);
        }

        const allRows = [...firstRows];

        if (totalCount > pageSize) {
            const offsets = [];
            for (let off = pageSize; off < totalCount; off += pageSize) {
                offsets.push(off);
            }
            const batchSize = 4;
            for (let b = 0; b < offsets.length; b += batchSize) {
                const batchOffsets = offsets.slice(b, b + batchSize);
                const batchResults = await Promise.all(
                    batchOffsets.map(async (off) => {
                        return await runQbankPromiseWithTimeoutAndRetry(
                            () => client
                                .from("qbank_questions")
                                .select("*")
                                .order("orig_index", { ascending: true })
                                .order("id", { ascending: true })
                                .range(off, off + pageSize - 1),
                            { timeoutMs: 15000, retries: 3, baseDelayMs: 550 }
                        );
                    })
                );
                for (const res of batchResults) {
                    if (!res || res.error) {
                        return { ok: false, error: (res && res.error) || new Error("Batch query error"), rows: [] };
                    }
                    if (Array.isArray(res.data) && res.data.length > 0) {
                        allRows.push(...res.data);
                    }
                }
                if (typeof onProgress === "function") {
                    const pct = Math.min(88, 42 + Math.round((allRows.length / totalCount) * 46));
                    onProgress(pct, `Đang tải song song từ Supabase: ${allRows.length.toLocaleString("vi-VN")} / ${totalCount.toLocaleString("vi-VN")} câu hỏi...`);
                }
            }
            return { ok: true, error: null, rows: allRows };
        }

        let from = pageSize;
        let chunkIdx = 1;
        while (true) {
            const chunkRes = await runQbankPromiseWithTimeoutAndRetry(
                () => client
                    .from("qbank_questions")
                    .select("*")
                    .order("orig_index", { ascending: true })
                    .order("id", { ascending: true })
                    .range(from, from + pageSize - 1),
                { timeoutMs: 15000, retries: 3, baseDelayMs: 550 }
            );
            if (!chunkRes || chunkRes.error) {
                return { ok: false, error: (chunkRes && chunkRes.error) || new Error("Chunk query error"), rows: [] };
            }
            const data = chunkRes.data;
            if (!data || data.length === 0) break;
            allRows.push(...data);
            chunkIdx++;
            if (typeof onProgress === "function") {
                const pct = Math.min(86, 42 + chunkIdx * 12);
                onProgress(pct, `Đang tải từ Supabase: ${allRows.length.toLocaleString("vi-VN")} câu hỏi...`);
            }
            if (data.length < pageSize) break;
            from += pageSize;
        }
        return { ok: true, error: null, rows: allRows };
    } catch (err) {
        return { ok: false, error: err, rows: [] };
    }
}

async function syncQbankTreeToCloud() {
    const client = getQbankSupabaseClient();
    if (!client) return false;
    try {
        const ts = qbankState.treeUpdatedAt || Date.now();
        qbankState.treeUpdatedAt = ts;
        const { error } = await client.from("app_key_values").upsert({
            key: QBANK_CLOUD_TREE_KEY,
            value: { tree: qbankState.currentTree, updatedAt: ts }
        }, { onConflict: "key" });
        return !error;
    } catch (e) { return false; }
}

async function syncQbankDraftToCloud() {
    const client = getQbankSupabaseClient();
    if (!client) return false;
    if (_qbankInitialCloudLoadFailed && (qbankState.rawQuestions || []).length === 0) {
        return false;
    }
    try {
        flushPendingFingerprintBuild();

        const ts = qbankState.draftUpdatedAt || Date.now();
        qbankState.draftUpdatedAt = ts;

        const { clean: cleanImagesMap } = sanitizeImagesMapNoBase64(qbankState.imagesMap || {});
        qbankState.imagesMap = cleanImagesMap;
        stripBase64FromQuestions(qbankState.rawQuestions || []);
        const cleanBackupMap = rebuildQbankImagesBackupMap();

        if (qbankState.useDedicatedTable) {
            const currentIdSet = new Set();
            const upsertMap = new Map();
            const nextFingerprints = new Map();
            const isoNow = new Date().toISOString();

            (qbankState.rawQuestions || []).forEach(q => {
                if (!q || !q.id) return;
                const row = serializeQbankQuestionRow(q, isoNow);
                const fp = computeQbankRowFingerprint(row);
                currentIdSet.add(row.id);
                nextFingerprints.set(row.id, fp);

                if (_qbankSyncedFingerprints.get(row.id) !== fp) {
                    upsertMap.set(row.id, row);
                }
            });

            const toUpsert = Array.from(upsertMap.values());
            const toDeleteIds = [];
            _qbankSyncedFingerprints.forEach((_, oldId) => {
                if (!currentIdSet.has(oldId)) toDeleteIds.push(oldId);
            });

            for (let i = 0; i < toUpsert.length; i += 200) {
                const chunk = toUpsert.slice(i, i + 200);
                const { error: upErr } = await client.from("qbank_questions").upsert(chunk, { onConflict: "id" });
                if (upErr) throw upErr;
            }

            for (let i = 0; i < toDeleteIds.length; i += 200) {
                const chunk = toDeleteIds.slice(i, i + 200);
                const { error: delErr } = await client.from("qbank_questions").delete().in("id", chunk);
                if (delErr) throw delErr;
            }

            _qbankSyncedFingerprints = nextFingerprints;

            const prevSig = readLocalCloudSig();
            const nextMaxUpdatedAt = toUpsert.length > 0 ? isoNow : (prevSig.maxRowUpdatedAt || isoNow);

            const { error: metaErr } = await client.from("app_key_values").upsert([
                {
                    key: QBANK_CLOUD_META_KEY,
                    value: {
                        pendingExams: qbankState.pendingExams || [],
                        images: cleanImagesMap,
                        imagesBackupMap: cleanBackupMap,
                        currentExamTitle: qbankState.currentExamTitle || "",
                        updatedAt: ts,
                        questionCount: currentIdSet.size
                    }
                },
                {
                    key: QBANK_CLOUD_STAMP_KEY,
                    value: {
                        metaTs: ts,
                        count: currentIdSet.size,
                        maxRowUpdatedAt: nextMaxUpdatedAt
                    }
                }
            ], { onConflict: "key" });

            if (!metaErr) {
                writeLocalCloudSig(currentIdSet.size, nextMaxUpdatedAt, ts);
            }
            return !metaErr;
        }

        const { error } = await client.from("app_key_values").upsert({
            key: QBANK_CLOUD_DRAFT_KEY,
            value: {
                questions: qbankState.rawQuestions || [],
                pendingExams: qbankState.pendingExams || [],
                images: cleanImagesMap,
                imagesBackupMap: cleanBackupMap,
                currentExamTitle: qbankState.currentExamTitle || "",
                updatedAt: ts
            }
        }, { onConflict: "key" });
        return !error;
    } catch (e) {
        console.warn("Lỗi syncQbankDraftToCloud:", e);
        return false;
    }
}

function scheduleQbankTreeCloudSync() {
    if (_qbankCloudTreeSyncTimer) clearTimeout(_qbankCloudTreeSyncTimer);
    _qbankCloudTreeSyncTimer = setTimeout(() => { syncQbankTreeToCloud(); }, 350);
}

function scheduleQbankDraftCloudSync() {
    if (_qbankCloudDraftSyncTimer) clearTimeout(_qbankCloudDraftSyncTimer);
    _qbankCloudDraftSyncTimer = setTimeout(() => { syncQbankDraftToCloud(); }, 400);
}

function writeQbankTreeLocalStorage(ts) {
    try {
        localStorage.setItem("qbank_tree_structure", JSON.stringify(qbankState.currentTree));
        localStorage.setItem("qbank_tree_updated_at", String(ts));
    } catch (e) {}
}

async function writeQbankDraftLocalStorages(ts) {
    let savedLocal = false;
    let savedIDB = false;

    const cleanQuestionsForSave = (qbankState.rawQuestions || []).map(q => {
        if (!q || !q._driveBackingUp) return q;
        const { _driveBackingUp, ...rest } = q;
        return rest;
    });

    // Khóa an toàn chống ghi đè rỗng lên IndexedDB khi tải Cloud ban đầu bị đứt mạng
    if (_qbankInitialCloudLoadFailed && cleanQuestionsForSave.length === 0) {
        return false;
    }

    if (typeof examIndexedDB !== "undefined") {
        try {
            savedIDB = await examIndexedDB.setItem("exam_states", {
                key: "qbank_draft_state_v1",
                questions: cleanQuestionsForSave,
                pendingExams: qbankState.pendingExams || [],
                images: qbankState.imagesMap || {},
                imagesBackupMap: qbankState.imagesBackupMap || {},
                currentExamTitle: qbankState.currentExamTitle || "",
                currentTree: qbankState.currentTree,
                cloudSig: readLocalCloudSig(),
                useDedicatedTable: Boolean(qbankState.useDedicatedTable),
                updatedAt: ts
            });
        } catch (e) {}
    }

    if (savedIDB && cleanQuestionsForSave.length > 400) {
        try {
            localStorage.removeItem("qbank_draft_questions");
            localStorage.removeItem("qbank_draft_images");
            localStorage.removeItem("qbank_draft_images_backup");
            localStorage.setItem("qbank_draft_pending_exams", JSON.stringify(qbankState.pendingExams || []));
            localStorage.setItem("qbank_draft_exam_title", qbankState.currentExamTitle || "");
            localStorage.setItem("qbank_draft_updated_at", String(ts));
            savedLocal = true;
        } catch (e) {}
    } else {
        try {
            localStorage.setItem("qbank_draft_questions", JSON.stringify(cleanQuestionsForSave));
            localStorage.setItem("qbank_draft_pending_exams", JSON.stringify(qbankState.pendingExams || []));
            localStorage.setItem("qbank_draft_images", JSON.stringify(qbankState.imagesMap || {}));
            localStorage.setItem("qbank_draft_images_backup", JSON.stringify(qbankState.imagesBackupMap || {}));
            localStorage.setItem("qbank_draft_exam_title", qbankState.currentExamTitle || "");
            localStorage.setItem("qbank_draft_updated_at", String(ts));
            savedLocal = true;
        } catch (e) {
            try {
                localStorage.removeItem("qbank_draft_questions");
                localStorage.removeItem("qbank_draft_images");
                localStorage.removeItem("qbank_draft_images_backup");
                localStorage.removeItem("qbank_draft_pending_exams");
                localStorage.removeItem("qbank_draft_updated_at");
            } catch (e2) {}
        }
    }
    return savedLocal || savedIDB;
}

function scheduleDeferredDraftLocalWrite(ts) {
    if (_qbankDeferredLocalWriteTimer) clearTimeout(_qbankDeferredLocalWriteTimer);
    _qbankDeferredLocalWriteTimer = setTimeout(() => {
        _qbankDeferredLocalWriteTimer = null;
        writeQbankDraftLocalStorages(ts);
    }, 35);
}

function saveQbankTreeData() {
    const ts = Date.now();
    qbankState.treeUpdatedAt = ts;
    invalidateQbankIndexes();
    writeQbankTreeLocalStorage(ts);
    scheduleQbankTreeCloudSync();
}

function loadQbankTreeData() {
    try {
        const local = localStorage.getItem("qbank_tree_structure");
        const localTs = parseInt(localStorage.getItem("qbank_tree_updated_at") || "0", 10) || 0;
        if (local) {
            const parsed = JSON.parse(local);
            if (Array.isArray(parsed) && parsed.length > 0) {
                qbankState.currentTree = parsed;
                qbankState.treeUpdatedAt = localTs > 0 ? localTs : 1;
                return true;
            }
        }
    } catch (e) {}
    qbankState.treeUpdatedAt = 0;
    return false;
}

async function saveQbankDraftState(showFeedback = false) {
    if ((qbankState.rawQuestions || []).length > 0 || (qbankState.pendingExams || []).length > 0) {
        _qbankInitialCloudLoadFailed = false;
    }
    ensureQbankPendingExamsIntegrity();
    recomputeAllMatrixIds();
    rebuildQbankImagesBackupMap();
    const ts = Date.now();
    qbankState.draftUpdatedAt = ts;
    qbankState.treeUpdatedAt = Math.max(qbankState.treeUpdatedAt || 0, ts);
    invalidateQbankIndexes();

    writeQbankTreeLocalStorage(qbankState.treeUpdatedAt);
    const savedOffline = await writeQbankDraftLocalStorages(ts);

    let syncedCloud = false;
    if (showFeedback) {
        const [treeOk, draftOk] = await Promise.all([syncQbankTreeToCloud(), syncQbankDraftToCloud()]);
        syncedCloud = treeOk && draftOk;
    } else {
        scheduleQbankTreeCloudSync();
        scheduleQbankDraftCloudSync();
    }

    if (showFeedback) {
        const total = (qbankState.rawQuestions || []).length;
        const idxCache = getQbankIndexCache();
        const assignedCount = idxCache ? idxCache.assignedCount : (qbankState.rawQuestions || []).filter(q => Boolean(q.folderId)).length;
        const unassignedCount = total - assignedCount;
        const tableBadge = qbankState.useDedicatedTable ? " [Bảng riêng qbank_questions]" : "";
        if (syncedCloud) {
            showQbankToast(`✅ Đã lưu & đồng bộ đám mây${tableBadge}! (Ngân hàng: ${assignedCount} • Chờ xếp: ${unassignedCount})`, "success");
        } else if (savedOffline) {
            showQbankToast(`⚠️ Đã lưu trên máy (chưa đồng bộ Cloud). Ngân hàng: ${assignedCount} • Chờ xếp: ${unassignedCount}.`, "warning");
        } else {
            showQbankToast("⚠️ Bộ nhớ trình duyệt hạn chế, hãy xuất JSON dự phòng!", "warning");
        }
    }
    return savedOffline || syncedCloud;
}

async function manualSaveQbankDraftState(event) {
    if (event) { event.preventDefault(); event.stopPropagation(); }
    const btn = document.getElementById("btn-qbank-save-draft");
    if (btn) { btn.disabled = true; btn.innerHTML = "⏳ Đang lưu..."; }

    const ok = await saveQbankDraftState(true);

    if (qbankState.storageTarget === "drive" && typeof GOOGLE_DRIVE_UPLOAD_GAS_URL !== "undefined" && !GOOGLE_DRIVE_UPLOAD_GAS_URL.includes("DÁN_URL")) {
        try {
            fetch(GOOGLE_DRIVE_UPLOAD_GAS_URL, {
                method: "POST",
                headers: { "Content-Type": "text/plain;charset=utf-8" },
                body: JSON.stringify({
                    action: "saveQuestionBankData",
                    path: "KHO_TAI_LIEU_PDF_WORD_ANH_VIDEO/Kho_ngan_hang_cau_hoi/Workspace_Backup",
                    filename: "NganHangCauHoi_Workspace.json",
                    data: {
                        updatedAt: qbankState.draftUpdatedAt,
                        currentExamTitle: qbankState.currentExamTitle,
                        currentTree: qbankState.currentTree,
                        pendingExams: qbankState.pendingExams,
                        questions: qbankState.rawQuestions,
                        images: qbankState.imagesMap,
                        imagesBackupMap: qbankState.imagesBackupMap
                    }
                })
            }).catch(() => {});
        } catch (e) {}
    }

    if (btn) {
        btn.innerHTML = ok ? "✅ Đã lưu!" : "💾 Lưu dữ liệu";
        setTimeout(() => { btn.innerHTML = "💾 Lưu dữ liệu"; btn.disabled = false; }, ok ? 1500 : 0);
    }
}

function getMaxUpdatedAtFromRows(rows) {
    let maxIso = "";
    let maxMs = 0;
    for (let i = 0; i < (rows || []).length; i++) {
        const u = rows[i] && rows[i].updated_at;
        if (!u) continue;
        const ms = toIsoEpochMs(u);
        if (ms > maxMs) {
            maxMs = ms;
            maxIso = String(u);
        }
    }
    return maxIso;
}

function updateQbankLoadStatusBadge(customStatus = null) {
    if (customStatus && typeof customStatus === "object") {
        Object.assign(_qbankCloudLoadStatus, customStatus);
    }
    if (typeof window.renderQbankLoadTimePillUI === "function") {
        window.renderQbankLoadTimePillUI(_qbankCloudLoadStatus);
    }
}

async function applyCloudMetaAndRowsSafely({
    client,
    kvRows,
    tableRes,
    hasLocalData,
    hasLocalTree,
    localQuestions,
    localDraftTsAtStart,
    syncGen,
    onProgress
}) {
    const report = (pct, text) => {
        if (typeof onProgress === "function") onProgress(pct, text);
    };

    let dataChanged = false;
    const userMutatedLocallyDuringSync = (qbankState.draftUpdatedAt || 0) > (localDraftTsAtStart || 0);

    const treeRow = (kvRows || []).find(r => r.key === QBANK_CLOUD_TREE_KEY);
    const metaRow = (kvRows || []).find(r => r.key === QBANK_CLOUD_META_KEY);
    const draftRow = (kvRows || []).find(r => r.key === QBANK_CLOUD_DRAFT_KEY);

    const cloudTreeVal = treeRow ? treeRow.value : null;
    const cloudTree = Array.isArray(cloudTreeVal)
        ? cloudTreeVal
        : (cloudTreeVal && Array.isArray(cloudTreeVal.tree) ? cloudTreeVal.tree : null);
    const cloudTreeTs = (cloudTreeVal && !Array.isArray(cloudTreeVal) && cloudTreeVal.updatedAt)
        ? Number(cloudTreeVal.updatedAt) || 0 : (cloudTree ? 1 : 0);

    if (cloudTree && cloudTree.length > 0) {
        if (!hasLocalTree || cloudTreeTs > (qbankState.treeUpdatedAt || 0)) {
            qbankState.currentTree = cloudTree;
            qbankState.treeUpdatedAt = cloudTreeTs || Date.now();
            writeQbankTreeLocalStorage(qbankState.treeUpdatedAt);
            dataChanged = true;
        } else if ((qbankState.treeUpdatedAt || 0) > cloudTreeTs) {
            syncQbankTreeToCloud();
        }
    } else if (hasLocalTree && treeRow !== undefined) {
        qbankState.treeUpdatedAt = Date.now();
        writeQbankTreeLocalStorage(qbankState.treeUpdatedAt);
        syncQbankTreeToCloud();
    }

    if (tableRes && (tableRes.skippedByFastCache || tableRes.skippedByDeltaSync)) {
        _qbankInitialCloudLoadFailed = false;
        if (tableRes.skippedByDeltaSync) dataChanged = true;
        return { ok: true, dataChanged };
    }

    if (tableRes && tableRes.ok) {
        report(90, "Đang đối chiếu & hợp nhất cây thư mục...");
        _qbankInitialCloudLoadFailed = false;
        qbankState.useDedicatedTable = true;
        const metaVal = (metaRow && metaRow.value) ? metaRow.value : {};
        const legacyDraft = (draftRow && draftRow.value) ? draftRow.value : null;
        const cloudMetaTs = Number(metaVal.updatedAt) || 0;

        if (tableRes.rows.length > 0) {
            if (userMutatedLocallyDuringSync) {
                scheduleLazyFingerprintBuildFromRows(tableRes.rows);
                syncQbankDraftToCloud();
                return { ok: true, dataChanged: false };
            }

            const cloudImages = sanitizeImagesMapNoBase64(metaVal.images || {}).clean;
            const cloudBackupMap = (metaVal.imagesBackupMap && typeof metaVal.imagesBackupMap === "object") ? metaVal.imagesBackupMap : {};

            const cloudQuestions = [];
            for (let i = 0; i < tableRes.rows.length; i++) {
                const dq = deserializeQbankQuestionRow(tableRes.rows[i], cloudImages);
                if (dq) {
                    if (dq.imageUrl && !isBase64DataUrl(dq.imageUrl) && !isPlaceholderImageUrl(dq.imageUrl)) {
                        const k = dq.imageLockId ? `img_lock_${dq.imageLockId}` : (dq.imageKey || `img_q_${dq.id}`);
                        if (!cloudImages[k]) cloudImages[k] = dq.imageUrl;
                    }
                    cloudQuestions.push(dq);
                }
            }

            const localTsNow = qbankState.draftUpdatedAt || 0;
            const shouldTakeCloud = !hasLocalData || (localTsNow === 0) || (cloudMetaTs >= localTsNow);
            const maxRowUpdatedAt = getMaxUpdatedAtFromRows(tableRes.rows);

            if (shouldTakeCloud) {
                qbankState.rawQuestions = cloudQuestions;
                qbankState.pendingExams = Array.isArray(metaVal.pendingExams) ? metaVal.pendingExams : [];
                qbankState.imagesMap = cloudImages;
                qbankState.imagesBackupMap = cloudBackupMap;
                qbankState.currentExamTitle = metaVal.currentExamTitle || "";
                qbankState.draftUpdatedAt = cloudMetaTs || Date.now();
                writeLocalCloudSig(tableRes.rows.length, maxRowUpdatedAt, qbankState.draftUpdatedAt);
                scheduleLazyFingerprintBuildFromRows(tableRes.rows);
                scheduleDeferredDraftLocalWrite(qbankState.draftUpdatedAt);
                dataChanged = true;
            } else {
                scheduleLazyFingerprintBuildFromRows(tableRes.rows);
                syncQbankDraftToCloud();
            }
            return { ok: true, dataChanged };
        }

        // Trường hợp qbank_questions có 0 dòng hợp lệ (không lỗi mạng)
        const legacyQuestions = (legacyDraft && Array.isArray(legacyDraft.questions)) ? legacyDraft.questions : [];
        const legacyTs = Number(legacyDraft && legacyDraft.updatedAt) || 0;

        if (legacyQuestions.length > 0 && (!hasLocalData || legacyTs >= (qbankState.draftUpdatedAt || 0))) {
            stripBase64FromQuestions(legacyQuestions);
            qbankState.rawQuestions = legacyQuestions;
            qbankState.pendingExams = Array.isArray(legacyDraft.pendingExams) ? legacyDraft.pendingExams : [];
            qbankState.imagesMap = sanitizeImagesMapNoBase64(legacyDraft.images || {}).clean;
            qbankState.imagesBackupMap = (legacyDraft.imagesBackupMap && typeof legacyDraft.imagesBackupMap === "object") ? legacyDraft.imagesBackupMap : {};
            qbankState.currentExamTitle = legacyDraft.currentExamTitle || "";
            qbankState.draftUpdatedAt = legacyTs || Date.now();
            ensureQbankPendingExamsIntegrity();
            recomputeAllMatrixIds();
            await writeQbankDraftLocalStorages(qbankState.draftUpdatedAt);
            const migrated = await syncQbankDraftToCloud();
            if (migrated) {
                (async () => {
                    try {
                        await client.from("app_key_values").upsert({
                            key: QBANK_CLOUD_DRAFT_KEY,
                            value: { migratedToTable: true, updatedAt: qbankState.draftUpdatedAt }
                        }, { onConflict: "key" });
                    } catch (e) {}
                })();
                showQbankToast(`🚀 Đã di trú tự động ${legacyQuestions.length} câu sang bảng riêng qbank_questions!`, "success");
            }
            dataChanged = true;
        } else if (hasLocalData) {
            qbankState.draftUpdatedAt = Date.now();
            scheduleDeferredDraftLocalWrite(qbankState.draftUpdatedAt);
            syncQbankDraftToCloud();
        }
        return { ok: true, dataChanged };
    }

    // CHỈ rơi về bảng cũ nếu bảng qbank_questions THỰC SỰ CHƯA TỒN TẠI (42P01), tuyệt đối không rơi về khi đứt đường truyền!
    if (tableRes && tableRes.tableMissing) {
        qbankState.useDedicatedTable = false;
        const cloudDraft = draftRow ? draftRow.value : null;
        const cloudQuestions = (cloudDraft && Array.isArray(cloudDraft.questions)) ? cloudDraft.questions : null;
        const cloudPendingExams = (cloudDraft && Array.isArray(cloudDraft.pendingExams)) ? cloudDraft.pendingExams : null;
        const cloudDraftTs = (cloudDraft && cloudDraft.updatedAt) ? Number(cloudDraft.updatedAt) || 0 : 0;

        if (cloudQuestions) {
            const localTsNow = qbankState.draftUpdatedAt || 0;
            const shouldTakeCloud = !hasLocalData || (localTsNow === 0 && (cloudQuestions.length > 0 || (cloudPendingExams && cloudPendingExams.length > 0))) || (cloudDraftTs >= localTsNow);
            if (shouldTakeCloud) {
                stripBase64FromQuestions(cloudQuestions);
                qbankState.rawQuestions = cloudQuestions;
                qbankState.pendingExams = Array.isArray(cloudPendingExams) ? cloudPendingExams : [];
                qbankState.imagesMap = sanitizeImagesMapNoBase64(cloudDraft.images || {}).clean;
                qbankState.imagesBackupMap = (cloudDraft.imagesBackupMap && typeof cloudDraft.imagesBackupMap === "object") ? cloudDraft.imagesBackupMap : {};
                qbankState.currentExamTitle = cloudDraft.currentExamTitle || "";
                qbankState.draftUpdatedAt = cloudDraftTs || Date.now();
                scheduleDeferredDraftLocalWrite(qbankState.draftUpdatedAt);
                dataChanged = true;
            } else if (localTsNow > cloudDraftTs) {
                syncQbankDraftToCloud();
            }
        } else if (hasLocalData) {
            qbankState.draftUpdatedAt = Date.now();
            scheduleDeferredDraftLocalWrite(qbankState.draftUpdatedAt);
            syncQbankDraftToCloud();
        }
        return { ok: true, dataChanged };
    }

    // Lỗi mạng / đứt đường truyền: giữ nguyên 100% dữ liệu đang có trong máy!
    if (!hasLocalData && (qbankState.rawQuestions || []).length === 0) {
        _qbankInitialCloudLoadFailed = true;
    }
    return {
        ok: false,
        dataChanged: false,
        error: (tableRes && tableRes.error) || new Error("Đứt đường truyền kết nối tới Supabase")
    };
}

async function runCloudSyncCycle({
    client,
    hasProbableLocalCache,
    hasLocalData,
    hasLocalTree,
    hasWarmMemoryData,
    localQuestions,
    localDraftTsAtStart,
    syncGen,
    onProgress
}) {
    const cloudStart = performance.now();
    const report = (pct, text) => {
        if (typeof onProgress === "function") onProgress(pct, text);
    };

    try {
        let kvRows = [];
        let tableRes = null;

        if (hasProbableLocalCache && hasLocalData) {
            const metaInfo = await fetchQbankCloudFreshnessMeta(client);
            if (!metaInfo || !metaInfo.cloudReachable) {
                return { ok: false, dataChanged: false, cloudSec: ((performance.now() - cloudStart) / 1000).toFixed(2), error: new Error("Mất kết nối tới Supabase") };
            }

            kvRows = (metaInfo.kvRes && Array.isArray(metaInfo.kvRes.data)) ? metaInfo.kvRes.data : [];
            const stampRow = kvRows.find(r => r.key === QBANK_CLOUD_STAMP_KEY);
            const stampVal = (stampRow && stampRow.value) ? stampRow.value : null;

            let cloudMetaTs = stampVal ? (Number(stampVal.metaTs) || 0) : 0;
            let extraKvRows = [];

            if (!stampVal) {
                extraKvRows = await fetchQbankKvMetaRow(client);
                const metaR = extraKvRows.find(r => r.key === QBANK_CLOUD_META_KEY);
                cloudMetaTs = (metaR && metaR.value && metaR.value.updatedAt) ? (Number(metaR.value.updatedAt) || 0) : 0;
            }

            const localSigNow = readLocalCloudSig();
            const sameCount = metaInfo.tableAvailable && (metaInfo.cloudCount === localQuestions.length);
            const sameMetaTs = (cloudMetaTs <= localDraftTsAtStart);
            const sameMaxRow = Boolean(
                localSigNow.maxRowUpdatedAt &&
                metaInfo.maxRowUpdatedAt &&
                toIsoEpochMs(localSigNow.maxRowUpdatedAt) === toIsoEpochMs(metaInfo.maxRowUpdatedAt)
            );

            if (hasLocalData && sameCount && metaInfo.cloudCount > 0 && sameMetaTs && sameMaxRow) {
                qbankState.useDedicatedTable = true;
                report(92, `Đã khớp bộ nhớ đệm (${localQuestions.length.toLocaleString("vi-VN")} câu)...`);
                if (!hasWarmMemoryData && _qbankSyncedFingerprints.size === 0) {
                    scheduleLazyFingerprintBuildFromState();
                }
                tableRes = { skippedByFastCache: true };
            } else if (
                metaInfo.tableAvailable &&
                hasLocalData &&
                metaInfo.cloudCount >= localQuestions.length &&
                localQuestions.length > 0 &&
                localSigNow.maxRowUpdatedAt &&
                metaInfo.maxRowUpdatedAt &&
                (cloudMetaTs >= localDraftTsAtStart)
            ) {
                report(45, "Đang đồng bộ nhanh các câu thay đổi (Delta Sync)...");
                const deltaRes = await fetchDeltaQbankQuestionsSince(
                    client,
                    localSigNow.maxRowUpdatedAt,
                    metaInfo.cloudCount,
                    localQuestions
                );

                if (deltaRes && deltaRes.ok) {
                    if (stampVal && extraKvRows.length === 0 && !sameMetaTs) {
                        extraKvRows = await fetchQbankKvMetaRow(client);
                    }
                    const allKv = [...kvRows, ...extraKvRows];
                    const metaRowD = allKv.find(r => r.key === QBANK_CLOUD_META_KEY);
                    const metaValD = (metaRowD && metaRowD.value) ? metaRowD.value : null;

                    if ((qbankState.draftUpdatedAt || 0) <= localDraftTsAtStart) {
                        qbankState.useDedicatedTable = true;
                        qbankState.rawQuestions = deltaRes.mergedQuestions;
                        if (metaValD) {
                            if (Array.isArray(metaValD.pendingExams)) qbankState.pendingExams = metaValD.pendingExams;
                            if (metaValD.images) qbankState.imagesMap = sanitizeImagesMapNoBase64(metaValD.images).clean;
                            if (metaValD.imagesBackupMap && typeof metaValD.imagesBackupMap === "object") {
                                qbankState.imagesBackupMap = metaValD.imagesBackupMap;
                            }
                            if (metaValD.currentExamTitle !== undefined) qbankState.currentExamTitle = metaValD.currentExamTitle;
                        }
                        qbankState.draftUpdatedAt = Math.max(cloudMetaTs, Date.now());
                        writeLocalCloudSig(
                            qbankState.rawQuestions.length,
                            deltaRes.maxRowUpdatedAt || metaInfo.maxRowUpdatedAt,
                            qbankState.draftUpdatedAt
                        );
                        scheduleLazyFingerprintBuildFromState();
                        scheduleDeferredDraftLocalWrite(qbankState.draftUpdatedAt);
                    }
                    tableRes = { skippedByDeltaSync: true };
                    report(90, `Đã đồng bộ Delta (+${deltaRes.deltaCount} câu thay đổi)...`);
                } else {
                    if (extraKvRows.length === 0) extraKvRows = await fetchQbankKvMetaRow(client);
                    kvRows = [...kvRows, ...extraKvRows];
                    report(28, "Phát hiện thay đổi mới trên Cloud, đang tải song song...");
                    tableRes = await fetchAllQbankQuestionsFromTable(client, onProgress);
                }
            } else if (metaInfo.tableAvailable) {
                if (extraKvRows.length === 0) extraKvRows = await fetchQbankKvMetaRow(client);
                kvRows = [...kvRows, ...extraKvRows];
                report(28, "Phát hiện thay đổi mới trên Cloud, đang tải song song...");
                tableRes = await fetchAllQbankQuestionsFromTable(client, onProgress);
            } else {
                if (extraKvRows.length === 0) extraKvRows = await fetchQbankKvMetaRow(client);
                kvRows = [...kvRows, ...extraKvRows];
                tableRes = { ok: false, tableMissing: metaInfo.tableMissing, error: new Error("Không truy cập được bảng qbank_questions"), rows: [] };
            }
        } else {
            // Cold start hoặc không có dữ liệu cục bộ: tải song song kèm retry 3 lần
            const [tRes, kvResObj] = await Promise.all([
                fetchAllQbankQuestionsFromTable(client, onProgress),
                runQbankPromiseWithTimeoutAndRetry(
                    () => client.from("app_key_values").select("key, value").in("key", [QBANK_CLOUD_TREE_KEY, QBANK_CLOUD_META_KEY, QBANK_CLOUD_DRAFT_KEY]),
                    { timeoutMs: 10000, retries: 2, baseDelayMs: 400 }
                )
            ]);
            tableRes = tRes;
            kvRows = (kvResObj && !kvResObj.error && Array.isArray(kvResObj.data)) ? kvResObj.data : [];
        }

        const merged = await applyCloudMetaAndRowsSafely({
            client,
            kvRows,
            tableRes,
            hasLocalData,
            hasLocalTree,
            localQuestions,
            localDraftTsAtStart,
            syncGen,
            onProgress
        });

        return {
            ok: merged.ok,
            dataChanged: merged.dataChanged,
            cloudSec: ((performance.now() - cloudStart) / 1000).toFixed(2),
            error: merged.error || null
        };
    } catch (err) {
        return {
            ok: false,
            dataChanged: false,
            cloudSec: ((performance.now() - cloudStart) / 1000).toFixed(2),
            error: err
        };
    }
}

async function loadQbankDraftState(onProgress = null, options = {}) {
    const report = (pct, text) => {
        if (typeof onProgress === "function") onProgress(pct, text);
    };
    const syncGen = ++_qbankSyncGeneration;

    const hasWarmMemoryData = Array.isArray(qbankState.rawQuestions) && qbankState.rawQuestions.length > 0 && Number(qbankState.draftUpdatedAt) > 0;
    let hasLocalTree = hasWarmMemoryData ? Boolean(qbankState.treeUpdatedAt) : loadQbankTreeData();
    const lsDraftTs = parseInt(localStorage.getItem("qbank_draft_updated_at") || "0", 10) || 0;

    report(12, hasWarmMemoryData ? "Đang mở nhanh từ bộ nhớ..." : "Đang nạp bộ nhớ đệm IndexedDB...");

    let idbData = null;
    if (!hasWarmMemoryData && typeof examIndexedDB !== "undefined") {
        try {
            const idbRes = await Promise.race([
                examIndexedDB.getItem("exam_states", "qbank_draft_state_v1"),
                new Promise(resolve => setTimeout(() => resolve(null), 1800))
            ]);
            idbData = idbRes || null;
        } catch (e) {
            idbData = null;
        }
    }

    let localQuestions = hasWarmMemoryData ? qbankState.rawQuestions : [];
    let localPendingExams = hasWarmMemoryData ? (qbankState.pendingExams || []) : [];
    let localImages = hasWarmMemoryData ? (qbankState.imagesMap || {}) : {};
    let localImagesBackup = hasWarmMemoryData ? (qbankState.imagesBackupMap || {}) : {};
    let localTitle = hasWarmMemoryData ? (qbankState.currentExamTitle || "") : "";
    let localDraftTs = hasWarmMemoryData ? (qbankState.draftUpdatedAt || 0) : lsDraftTs;
    let hasLoadedDraftFromIDB = hasWarmMemoryData;

    if (!hasWarmMemoryData && idbData && Array.isArray(idbData.questions)) {
        const idbTs = Number(idbData.updatedAt) || 0;
        if (idbTs >= lsDraftTs || !localStorage.getItem("qbank_draft_questions")) {
            hasLoadedDraftFromIDB = true;
            localQuestions = idbData.questions;
            if (Array.isArray(idbData.pendingExams)) localPendingExams = idbData.pendingExams;
            localImages = idbData.images || {};
            localImagesBackup = idbData.imagesBackupMap || {};
            if (idbData.currentExamTitle) localTitle = idbData.currentExamTitle;
            if (idbTs > localDraftTs) localDraftTs = idbTs;
            if (idbData.useDedicatedTable) qbankState.useDedicatedTable = true;
            if (idbData.cloudSig && typeof idbData.cloudSig === "object") {
                const curSig = readLocalCloudSig();
                if (!curSig.maxRowUpdatedAt && idbData.cloudSig.maxRowUpdatedAt) {
                    writeLocalCloudSig(idbData.cloudSig.count, idbData.cloudSig.maxRowUpdatedAt, idbData.cloudSig.metaTs);
                }
            }
        }
        if (!hasLocalTree && Array.isArray(idbData.currentTree) && idbData.currentTree.length > 0) {
            qbankState.currentTree = idbData.currentTree;
            hasLocalTree = true;
        }
    }

    if (!hasLoadedDraftFromIDB) {
        try {
            const lsRawQ = localStorage.getItem("qbank_draft_questions");
            const pe = localStorage.getItem("qbank_draft_pending_exams");
            const img = localStorage.getItem("qbank_draft_images");
            const imgBk = localStorage.getItem("qbank_draft_images_backup");
            const title = localStorage.getItem("qbank_draft_exam_title");
            if (lsRawQ) { const pq = JSON.parse(lsRawQ); if (Array.isArray(pq)) localQuestions = pq; }
            if (pe) { const ppe = JSON.parse(pe); if (Array.isArray(ppe)) localPendingExams = ppe; }
            if (img) { const pi = JSON.parse(img); if (pi && typeof pi === "object") localImages = pi; }
            if (imgBk) { const pib = JSON.parse(imgBk); if (pib && typeof pib === "object") localImagesBackup = pib; }
            if (title) localTitle = title;
        } catch (e) {}
    } else if (localPendingExams.length === 0) {
        try {
            const pe = localStorage.getItem("qbank_draft_pending_exams");
            if (pe) { const ppe = JSON.parse(pe); if (Array.isArray(ppe)) localPendingExams = ppe; }
        } catch (e) {}
    }

    const hasLocalData = (localQuestions.length > 0 || localPendingExams.length > 0);
    if (!hasLocalData) {
        localDraftTs = 0;
    } else if (localDraftTs === 0) {
        localDraftTs = 1;
    }

    if (!hasWarmMemoryData && hasLocalData) {
        stripBase64FromQuestions(localQuestions);
        localImages = sanitizeImagesMapNoBase64(localImages).clean;
        qbankState.rawQuestions = localQuestions;
        qbankState.pendingExams = localPendingExams;
        qbankState.imagesMap = localImages;
        qbankState.imagesBackupMap = (localImagesBackup && typeof localImagesBackup === "object") ? localImagesBackup : {};
        qbankState.currentExamTitle = localTitle;
        qbankState.draftUpdatedAt = localDraftTs;
        _qbankSyncedFingerprints = new Map();
        _qbankInitialCloudLoadFailed = false;
        ensureQbankPendingExamsIntegrity();
        recomputeAllMatrixIds();
        rebuildQbankImagesBackupMap();
        invalidateQbankIndexes();
    }

    const client = getQbankSupabaseClient();
    const localSig = readLocalCloudSig();
    const hasProbableLocalCache = hasWarmMemoryData || hasLocalData || lsDraftTs > 0 || localSig.count > 0;

    // ĐƯỜNG DẪN CACHE-FIRST (< 2s): Đã có dữ liệu trong máy -> trả về NGAY để vẽ giao diện, đồng bộ Cloud chạy ngầm!
    if (hasLocalData && !options.forceAwaitCloud) {
        updateQbankLoadStatusBadge({
            state: client ? "syncing" : "synced",
            totalCount: qbankState.rawQuestions.length
        });

        if (client) {
            const bgSnapshot = {
                client,
                hasProbableLocalCache,
                hasLocalData,
                hasLocalTree,
                hasWarmMemoryData,
                localQuestions: [...qbankState.rawQuestions],
                localDraftTsAtStart: qbankState.draftUpdatedAt || localDraftTs,
                syncGen,
                onProgress: null
            };
            _qbankBackgroundSyncPromise = runCloudSyncCycle(bgSnapshot).then((res) => {
                _qbankBackgroundSyncPromise = null;
                if (syncGen !== _qbankSyncGeneration) return res;

                if (res && res.ok) {
                    if (res.dataChanged) {
                        ensureQbankPendingExamsIntegrity();
                        recomputeAllMatrixIds();
                        rebuildQbankImagesBackupMap();
                        invalidateQbankIndexes();
                        const modal = document.getElementById("modal-qbank-creator");
                        if (modal && modal.style.display === "flex") {
                            if (typeof syncAssignModeButtonsUI === "function") syncAssignModeButtonsUI();
                            if (typeof renderQbankTree === "function") renderQbankTree();
                            if (typeof renderQbankQuestions === "function") (window.renderQbankQuestions || renderQbankQuestions)({ skipRecompute: true });
                            if (typeof updateQbankMatrixStats === "function") updateQbankMatrixStats();
                            if (typeof updateQbankBuilderStats === "function") updateQbankBuilderStats();
                        }
                        showQbankToast(`☁️ Đã cập nhật dữ liệu mới từ Supabase (${qbankState.rawQuestions.length} câu)!`, "info");
                    } else if (_qbankSyncedFingerprints.size === 0) {
                        scheduleLazyFingerprintBuildFromState();
                    }
                    updateQbankLoadStatusBadge({
                        state: "synced",
                        cloudSec: res.cloudSec,
                        totalCount: qbankState.rawQuestions.length,
                        errorMsg: ""
                    });
                } else {
                    updateQbankLoadStatusBadge({
                        state: "offline_cache",
                        cloudSec: (res && res.cloudSec) || "",
                        totalCount: qbankState.rawQuestions.length,
                        errorMsg: "Mạng chập chờn — Đang dùng bản lưu trên máy"
                    });
                }
                return res;
            }).catch((err) => {
                _qbankBackgroundSyncPromise = null;
                updateQbankLoadStatusBadge({
                    state: "offline_cache",
                    totalCount: qbankState.rawQuestions.length,
                    errorMsg: (err && err.message) || "Mất kết nối Cloud"
                });
                return { ok: false, error: err };
            });
        }
        return { usedCacheFirst: true, ok: true };
    }

    // COLD START (Máy chưa có cache) hoặc Force Retry: Tải trực tiếp từ Supabase với 3 lần retry mỗi chunk
    if (!client) {
        _qbankInitialCloudLoadFailed = !hasLocalData;
        updateQbankLoadStatusBadge({
            state: hasLocalData ? "offline_cache" : "error",
            totalCount: (qbankState.rawQuestions || []).length,
            errorMsg: "Chưa kết nối được Supabase"
        });
        return { usedCacheFirst: false, ok: hasLocalData };
    }

    report(22, "Đang kết nối Supabase tải Ngân hàng câu hỏi...");
    const syncRes = await runCloudSyncCycle({
        client,
        hasProbableLocalCache,
        hasLocalData,
        hasLocalTree,
        hasWarmMemoryData,
        localQuestions,
        localDraftTsAtStart: localDraftTs,
        syncGen,
        onProgress
    });

    if (syncRes && syncRes.ok) {
        report(95, "Đang đánh số ID ma trận & chia trang...");
        ensureQbankPendingExamsIntegrity();
        recomputeAllMatrixIds();
        rebuildQbankImagesBackupMap();
        invalidateQbankIndexes();
        updateQbankLoadStatusBadge({
            state: "synced",
            cloudSec: syncRes.cloudSec,
            totalCount: qbankState.rawQuestions.length,
            errorMsg: ""
        });
        return { usedCacheFirst: false, ok: true, cloudSec: syncRes.cloudSec };
    }

    // Nếu Cold Start bị đứt đường truyền: không xóa dữ liệu, báo lỗi rõ kèm nút Tải lại!
    if (!hasLocalData && (qbankState.rawQuestions || []).length === 0) {
        _qbankInitialCloudLoadFailed = true;
    }
    updateQbankLoadStatusBadge({
        state: (qbankState.rawQuestions || []).length > 0 ? "offline_cache" : "error",
        cloudSec: (syncRes && syncRes.cloudSec) || "",
        totalCount: (qbankState.rawQuestions || []).length,
        errorMsg: (syncRes && syncRes.error && syncRes.error.message) || "Đứt đường truyền khi tải từ Supabase"
    });
    return { usedCacheFirst: false, ok: false, error: syncRes && syncRes.error };
}

async function retryQbankCloudSync(event) {
    if (event) {
        if (event.preventDefault) event.preventDefault();
        if (event.stopPropagation) event.stopPropagation();
    }
    if (!requireQbankAdminOrPrompt()) return;

    const t0 = performance.now();
    _qbankInitialCloudLoadFailed = false;
    updateQbankLoadStatusBadge({ state: "syncing", errorMsg: "" });
    if (typeof startQbankProgressBar === "function") {
        startQbankProgressBar("Đang thử kết nối lại & tải Ngân hàng câu hỏi từ Supabase...");
    }

    const res = await loadQbankDraftState((pct, label) => {
        if (typeof updateQbankProgressBar === "function") updateQbankProgressBar(pct, label);
    }, { forceAwaitCloud: true });

    const elapsedSec = ((performance.now() - t0) / 1000).toFixed(2);
    updateQbankLoadStatusBadge({
        openSec: elapsedSec,
        totalCount: (qbankState.rawQuestions || []).length
    });

    if (typeof syncAssignModeButtonsUI === "function") syncAssignModeButtonsUI();
    if (typeof renderQbankTree === "function") renderQbankTree();
    if (typeof renderQbankQuestions === "function") (window.renderQbankQuestions || renderQbankQuestions)({ skipRecompute: true });
    if (typeof updateQbankMatrixStats === "function") updateQbankMatrixStats();
    if (typeof updateQbankBuilderStats === "function") updateQbankBuilderStats();

    if (typeof finishQbankProgressBar === "function") {
        finishQbankProgressBar((qbankState.rawQuestions || []).length, elapsedSec, !(res && res.ok));
    }

    if (res && res.ok) {
        showQbankToast(`✅ Đã kết nối & đồng bộ xong ${(qbankState.rawQuestions || []).length} câu hỏi (${elapsedSec}s)!`, "success");
    } else {
        showQbankToast("⚠️ Đường truyền vẫn chưa ổn định. Vui lòng kiểm tra mạng rồi bấm Thử lại!", "error");
    }
}

// ============================================================================
// 5.5. SAO LƯU & KHÔI PHỤC TỪ FILE BACKUP DRIVE / JSON
// ============================================================================
function downloadQbankFullBackupJson(event) {
    if (event) { event.preventDefault(); event.stopPropagation(); }
    if (!requireQbankAdminOrPrompt()) return;

    ensureQbankPendingExamsIntegrity();
    recomputeAllMatrixIds();
    const backupImgMeta = rebuildQbankImagesBackupMap();

    const backupObj = {
        format: "obahoan_qbank_workspace_backup_v2",
        exportedAt: new Date().toISOString(),
        updatedAt: qbankState.draftUpdatedAt || Date.now(),
        currentExamTitle: qbankState.currentExamTitle || "",
        currentTree: qbankState.currentTree || [],
        pendingExams: qbankState.pendingExams || [],
        questions: qbankState.rawQuestions || [],
        images: qbankState.imagesMap || {},
        imagesBackupMap: backupImgMeta
    };

    const blob = new Blob([JSON.stringify(backupObj, null, 2)], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `NganHangCauHoi_Workspace_${Date.now()}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    showQbankToast(`💾 Đã tải xuống file Backup (${backupObj.questions.length} câu, kèm link dự phòng Drive)!`, "success");
}

function openQbankRestoreModal(event) {
    if (event) { event.preventDefault(); event.stopPropagation(); }
    if (!requireQbankAdminOrPrompt()) return;
    const modal = document.getElementById("modal-qbank-restore");
    const status = document.getElementById("qbank-restore-status");
    const fileIn = document.getElementById("qbank-restore-file-input");
    if (status) { status.style.display = "none"; status.textContent = ""; }
    if (fileIn) fileIn.value = "";
    if (modal) modal.style.display = "flex";
}

function closeQbankRestoreModal() {
    const modal = document.getElementById("modal-qbank-restore");
    if (modal) modal.style.display = "none";
}

function getSelectedQbankRestoreMode() {
    const checked = document.querySelector('input[name="qbank-restore-mode"]:checked');
    return checked ? checked.value : "overwrite";
}

async function applyQbankBackupPayload(parsed, sourceLabel = "Backup") {
    if (!parsed || typeof parsed !== "object") {
        throw new Error("Dữ liệu Backup không hợp lệ!");
    }

    const incomingQuestions = Array.isArray(parsed.questions)
        ? parsed.questions
        : (Array.isArray(parsed) ? parsed : null);

    if (!incomingQuestions) {
        throw new Error("File không chứa mảng questions hợp lệ!");
    }

    const mode = getSelectedQbankRestoreMode();
    pushQbankUndoState(`Khôi phục ${sourceLabel} (${mode === "merge" ? "Gộp thêm" : "Ghi đè"})`);

    const incomingTree = Array.isArray(parsed.currentTree) && parsed.currentTree.length > 0 ? parsed.currentTree : null;
    const incomingPendingExams = Array.isArray(parsed.pendingExams) ? parsed.pendingExams : [];
    const incomingImages = sanitizeImagesMapNoBase64(parsed.images || {}).clean;
    const incomingImagesBackup = (parsed.imagesBackupMap && typeof parsed.imagesBackupMap === "object") ? parsed.imagesBackupMap : {};
    const strippedInQ = stripBase64FromQuestions(incomingQuestions);
    incomingQuestions.forEach(q => {
        normalizeQbankQuestionTables(q);
        if (window.QImgHelper && typeof window.QImgHelper.lockQuestionImageIdentity === "function") {
            window.QImgHelper.lockQuestionImageIdentity(q, incomingImages);
        }
    });

    if (mode === "overwrite") {
        if (incomingTree) qbankState.currentTree = incomingTree;
        qbankState.rawQuestions = incomingQuestions;
        qbankState.pendingExams = incomingPendingExams;
        qbankState.imagesMap = incomingImages;
        qbankState.imagesBackupMap = incomingImagesBackup;
        qbankState.currentExamTitle = parsed.currentExamTitle || "";
        qbankState.selectedQuestionIds.clear();
        qbankState.activeFilter = { folderId: null, folderName: null, part: null, level: null };
        qbankState.activeFolderId = null;
        qbankState.activeFolderObj = null;
        qbankState.pendingNav = { mode: "none", khoId: null, examId: null };
        qbankState.searchQuery = "";
        qbankState.currentMidPage = 1;
    } else {
        if (incomingTree && qbankState.currentTree.length === 0) {
            qbankState.currentTree = incomingTree;
        }
        const existingQMap = new Map((qbankState.rawQuestions || []).map(q => [String(q.id), q]));
        incomingQuestions.forEach(iq => {
            if (!iq || !iq.id) return;
            if (!existingQMap.has(String(iq.id))) {
                qbankState.rawQuestions.push(iq);
                existingQMap.set(String(iq.id), iq);
            }
        });

        const existingExamIds = new Set((qbankState.pendingExams || []).map(e => String(e.id)));
        incomingPendingExams.forEach(pe => {
            if (pe && pe.id && !existingExamIds.has(String(pe.id))) {
                qbankState.pendingExams.push(pe);
                existingExamIds.add(String(pe.id));
            }
        });

        qbankState.imagesMap = { ...(qbankState.imagesMap || {}), ...incomingImages };
        qbankState.imagesBackupMap = { ...(qbankState.imagesBackupMap || {}), ...incomingImagesBackup };
    }

    _qbankInitialCloudLoadFailed = false;
    invalidateQbankIndexes();
    ensureQbankPendingExamsIntegrity();
    recomputeAllMatrixIds();
    rebuildQbankImagesBackupMap();
    saveQbankTreeData();
    await saveQbankDraftState(true);

    if (typeof syncAssignModeButtonsUI === "function") syncAssignModeButtonsUI();
    updateQbankUndoButtonUI();
    if (typeof renderQbankTree === "function") renderQbankTree();
    if (typeof renderQbankQuestions === "function") (window.renderQbankQuestions || renderQbankQuestions)({ skipRecompute: true });
    if (typeof updateQbankMatrixStats === "function") updateQbankMatrixStats();
    if (typeof updateQbankBuilderStats === "function") updateQbankBuilderStats();
    if (typeof refreshQbankExportPopoverIfOpen === "function") refreshQbankExportPopoverIfOpen();

    closeQbankRestoreModal();
    const extraWarn = strippedInQ > 0 ? ` (Đã tự động lọc bỏ ${strippedInQ} ảnh Base64 quá cỡ)` : "";
    showQbankToast(`🎉 Khôi phục thành công ${qbankState.rawQuestions.length} câu từ ${sourceLabel}!${extraWarn}`, "success");
}

async function restoreQbankFromDriveGAS() {
    const statusEl = document.getElementById("qbank-restore-status");
    const btn = document.getElementById("btn-qbank-restore-drive");
    if (typeof GOOGLE_DRIVE_UPLOAD_GAS_URL === "undefined" || !GOOGLE_DRIVE_UPLOAD_GAS_URL || GOOGLE_DRIVE_UPLOAD_GAS_URL.includes("DÁN_URL")) {
        alert("⚠️ Chưa cấu hình GOOGLE_DRIVE_UPLOAD_GAS_URL trong app-config.js!");
        return;
    }

    if (btn) { btn.disabled = true; btn.textContent = "⏳ Đang tải từ Drive 5TB..."; }
    if (statusEl) {
        statusEl.style.display = "block";
        statusEl.style.color = "#0284c7";
        statusEl.textContent = "⏳ Đang kết nối Google Drive 5TB để đọc NganHangCauHoi_Workspace.json...";
    }

    try {
        const res = await fetch(GOOGLE_DRIVE_UPLOAD_GAS_URL, {
            method: "POST",
            headers: { "Content-Type": "text/plain;charset=utf-8" },
            body: JSON.stringify({
                action: "loadQuestionBankData",
                path: "KHO_TAI_LIEU_PDF_WORD_ANH_VIDEO/Kho_ngan_hang_cau_hoi/Workspace_Backup",
                filename: "NganHangCauHoi_Workspace.json"
            })
        });
        const json = await res.json();
        if (!json || json.status !== "success" || !json.data) {
            throw new Error((json && json.message) || "Không tìm thấy file NganHangCauHoi_Workspace.json trên Drive (hoặc chưa deploy bản Code.gs mới).");
        }
        await applyQbankBackupPayload(json.data, "Google Drive 5TB");
    } catch (err) {
        if (statusEl) {
            statusEl.style.display = "block";
            statusEl.style.color = "#dc2626";
            statusEl.textContent = "❌ " + err.message;
        }
        alert("❌ Không tải được từ Drive: " + err.message + "\n\n💡 Thầy có thể chọn file NganHangCauHoi_Workspace.json từ máy tính ở ô bên dưới.");
    } finally {
        if (btn) { btn.disabled = false; btn.textContent = "☁️ Tải thẳng từ Google Drive 5TB"; }
    }
}

function handleRestoreQbankFileSelected(input) {
    if (!input || !input.files || !input.files[0]) return;
    const file = input.files[0];
    const statusEl = document.getElementById("qbank-restore-status");
    if (statusEl) {
        statusEl.style.display = "block";
        statusEl.style.color = "#0284c7";
        statusEl.textContent = `⏳ Đang đọc tệp ${file.name}...`;
    }
    const reader = new FileReader();
    reader.onload = async function(e) {
        try {
            const parsed = parseUniversalExamText(e.target.result);
            await applyQbankBackupPayload(parsed, `tệp ${file.name}`);
        } catch (err) {
            if (statusEl) {
                statusEl.style.display = "block";
                statusEl.style.color = "#dc2626";
                statusEl.textContent = "❌ " + err.message;
            }
            alert("❌ Lỗi khôi phục file Backup: " + err.message);
        } finally {
            input.value = "";
        }
    };
    reader.readAsText(file);
}

// ============================================================================
// 6. HIỂN THỊ ĐẦY ĐỦ ĐỀ ĐANG XỬ LÝ TRÊN HEADER, MENU & CO GIÃN 3 CỘT
// ============================================================================
function renderQbankHeaderAndMidExamTitle() {
    const headerBadge = document.getElementById("qbank-header-exam-title");
    const midNameEl = document.getElementById("qbank-mid-exam-name");
    const midCounterEl = document.getElementById("qbank-mid-exam-counter");

    const nav = qbankState.pendingNav || { mode: "none", khoId: null, examId: null };
    const idxCache = getQbankIndexCache();
    const assignedCount = idxCache ? idxCache.assignedCount : 0;
    const unassignedCount = idxCache ? idxCache.unassignedCount : 0;

    let displayTitle = (qbankState.currentExamTitle || "").trim();
    if (nav.mode === "exam" && nav.examId) {
        const ex = (qbankState.pendingExams || []).find(e => e.id === nav.examId);
        if (ex) displayTitle = ex.title;
    } else if (nav.mode === "kho" && nav.khoId) {
        const kho = getPendingKhoMeta(nav.khoId);
        const khoExamsCount = (qbankState.pendingExams || []).filter(e => e.khoId === nav.khoId).length;
        displayTitle = `${kho.name} (${khoExamsCount} đề)`;
    } else if (nav.mode === "root") {
        displayTitle = `Kho đề chờ xếp (${(qbankState.pendingExams || []).length} đề trong 4 kho)`;
    }

    if (headerBadge) {
        if (displayTitle) {
            headerBadge.classList.add("has-exam");
            headerBadge.title = `Đề gốc đang xử lý: ${displayTitle}`;
            headerBadge.innerHTML = `<span style="flex-shrink:0;">📄</span> <span>Đề gốc đang xử lý: ${escapeQbankHtml(displayTitle)}</span>`;
        } else {
            headerBadge.classList.remove("has-exam");
            headerBadge.title = "Chưa nạp đề gốc";
            headerBadge.innerHTML = `<span style="flex-shrink:0;">📄</span> <span>Chưa nạp đề gốc</span>`;
        }
    }
    if (midNameEl) {
        midNameEl.textContent = displayTitle || "Chưa nạp đề gốc (Bấm Upload file JSON đề)";
        midNameEl.title = displayTitle || "";
    }
    if (midCounterEl) {
        midCounterEl.textContent = `Chờ xếp: ${unassignedCount} • Ngân hàng: ${assignedCount}`;
    }
}

function applySavedQbankColWidths() {
    const leftCol = document.getElementById("qbank-col-left");
    const rightCol = document.getElementById("qbank-col-right");
    if (!leftCol || !rightCol) return;
    try {
        const saved = JSON.parse(localStorage.getItem("qbank_col_widths") || "null");
        if (saved) {
            if (saved.left >= 210 && saved.left <= window.innerWidth * 0.55) { leftCol.style.flex = `0 0 ${saved.left}px`; leftCol.style.width = `${saved.left}px`; }
            if (saved.right >= 210 && saved.right <= window.innerWidth * 0.45) { rightCol.style.flex = `0 0 ${saved.right}px`; rightCol.style.width = `${saved.right}px`; }
        }
    } catch (e) {}
}

function resetQbankColWidths() {
    const leftCol = document.getElementById("qbank-col-left");
    const rightCol = document.getElementById("qbank-col-right");
    if (leftCol) { leftCol.style.flex = "0 0 330px"; leftCol.style.width = "330px"; }
    if (rightCol) { rightCol.style.flex = "0 0 310px"; rightCol.style.width = "310px"; }
    try { localStorage.removeItem("qbank_col_widths"); } catch (e) {}
    showQbankToast("↔️ Đã khôi phục độ rộng mặc định cho 3 cột!", "info");
}

function initQbankColumnResizers() {
    applySavedQbankColWidths();
    if (_qbankResizersInitialized) return;
    const container = document.getElementById("qbank-body-3cols");
    const leftCol = document.getElementById("qbank-col-left");
    const rightCol = document.getElementById("qbank-col-right");
    const resizerLeft = document.getElementById("qbank-resizer-left");
    const resizerRight = document.getElementById("qbank-resizer-right");
    if (!container || !leftCol || !rightCol || !resizerLeft || !resizerRight) return;
    _qbankResizersInitialized = true;

    let activeSide = null, startX = 0, startLeftWidth = 0, startRightWidth = 0;
    const getClientX = (e) => (e.touches && e.touches.length > 0) ? e.touches[0].clientX : e.clientX;
    function startDrag(side, e) {
        if (window.innerWidth <= 900) return;
        e.preventDefault(); activeSide = side; startX = getClientX(e);
        startLeftWidth = leftCol.getBoundingClientRect().width;
        startRightWidth = rightCol.getBoundingClientRect().width;
        container.classList.add("is-resizing");
        (side === "left" ? resizerLeft : resizerRight).classList.add("is-dragging");
    }
    function onMove(e) {
        if (!activeSide) return;
        const containerWidth = container.getBoundingClientRect().width;
        const minCol = 210, minMid = 260, resizersTotal = 14, dx = getClientX(e) - startX;
        if (activeSide === "left") {
            const maxLeft = Math.max(minCol, containerWidth - rightCol.getBoundingClientRect().width - minMid - resizersTotal);
            const newLeft = Math.round(Math.min(Math.max(minCol, startLeftWidth + dx), maxLeft));
            leftCol.style.flex = `0 0 ${newLeft}px`; leftCol.style.width = `${newLeft}px`;
        } else {
            const maxRight = Math.max(minCol, containerWidth - leftCol.getBoundingClientRect().width - minMid - resizersTotal);
            const newRight = Math.round(Math.min(Math.max(minCol, startRightWidth - dx), maxRight));
            rightCol.style.flex = `0 0 ${newRight}px`; rightCol.style.width = `${newRight}px`;
        }
    }
    function endDrag() {
        if (!activeSide) return;
        container.classList.remove("is-resizing"); resizerLeft.classList.remove("is-dragging"); resizerRight.classList.remove("is-dragging"); activeSide = null;
        try { localStorage.setItem("qbank_col_widths", JSON.stringify({ left: Math.round(leftCol.getBoundingClientRect().width), right: Math.round(rightCol.getBoundingClientRect().width) })); } catch (e) {}
    }
    resizerLeft.addEventListener("mousedown", e => startDrag("left", e));
    resizerRight.addEventListener("mousedown", e => startDrag("right", e));
    resizerLeft.addEventListener("touchstart", e => startDrag("left", e), { passive: false });
    resizerRight.addEventListener("touchstart", e => startDrag("right", e), { passive: false });
    resizerLeft.addEventListener("dblclick", resetQbankColWidths);
    resizerRight.addEventListener("dblclick", resetQbankColWidths);
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", endDrag);
    window.addEventListener("touchmove", onMove, { passive: false });
    window.addEventListener("touchend", endDrag);
}

function toggleQbankMenu(e) {
    if (e) { e.preventDefault(); e.stopPropagation(); }
    if (!requireQbankAdminOrPrompt()) return;
    const btn = document.getElementById("qbank-btn");
    const menu = document.getElementById("qbank-dropdown-menu");
    if (!btn || !menu) return;
    if (menu.classList.contains("show")) { menu.classList.remove("show"); return; }

    const adminPanel = document.getElementById("admin-popover-panel");
    if (adminPanel) adminPanel.classList.remove("show");

    const rect = btn.getBoundingClientRect(), menuWidth = 285;
    let left = Math.max(10, Math.min(rect.right - menuWidth, window.innerWidth - menuWidth - 10));
    if (window.innerHeight - rect.bottom < 180 && rect.top > 180) {
        menu.style.top = "auto"; menu.style.bottom = `${window.innerHeight - rect.top + 6}px`;
    } else {
        menu.style.bottom = "auto"; menu.style.top = `${rect.bottom + 6}px`;
    }
    menu.style.left = `${left}px`;
    menu.classList.add("show");
}

document.addEventListener("click", function(e) {
    const wrap = e.target.closest(".qbank-dropdown-wrapper");
    const menu = document.getElementById("qbank-dropdown-menu");
    if (!wrap && menu && menu.classList.contains("show")) menu.classList.remove("show");

    const exportPop = document.getElementById("qbank-export-popover");
    const exportTrigger = document.getElementById("btn-qbank-export-file");
    if (exportPop && exportPop.classList.contains("show")) {
        if (!exportPop.contains(e.target) && !(exportTrigger && exportTrigger.contains(e.target))) {
            if (typeof closeQbankExportPopover === "function") closeQbankExportPopover();
        }
    }
});

async function openQbankCreatorModal(options = {}) {
    if (!requireQbankAdminOrPrompt()) return;
    const menu = document.getElementById("qbank-dropdown-menu");
    if (menu) menu.classList.remove("show");
    const modal = document.getElementById("modal-qbank-creator");
    if (!modal) return;

    ensureQbankTableStylesInDOM();
    modal.style.display = "flex";
    if (typeof ensureQbankMidEditControlsInDOM === "function") ensureQbankMidEditControlsInDOM();
    if (typeof ensureQbankUploadDropdownInDOM === "function") ensureQbankUploadDropdownInDOM();
    if (typeof ensureQbankPreviewAndPaginationUI === "function") ensureQbankPreviewAndPaginationUI();
    if (typeof applyQbankMidRowsVisibility === "function") applyQbankMidRowsVisibility();
    if (qbankMidEditState.isActive && typeof closeQbankMidEditMode === "function") closeQbankMidEditMode(true);

    initQbankColumnResizers();

    const loadStartTime = performance.now();
    if (typeof startQbankProgressBar === "function") {
        startQbankProgressBar(
            options && options.skipDraftReload
                ? "Đang chuẩn bị giao diện làm việc..."
                : "Đang mở nhanh Ngân hàng câu hỏi..."
        );
    }

    let hadLoadError = false;
    let loadRes = { usedCacheFirst: false, ok: true };
    try {
        if (!options || !options.skipDraftReload) {
            loadRes = await loadQbankDraftState((pct, label) => {
                if (typeof updateQbankProgressBar === "function") updateQbankProgressBar(pct, label);
            });
            if (loadRes && loadRes.ok === false) hadLoadError = true;
        } else {
            if (typeof updateQbankProgressBar === "function") updateQbankProgressBar(85, "Đang sắp xếp ma trận câu hỏi...");
        }
    } catch (err) {
        hadLoadError = true;
        console.error("Lỗi khi nạp Ngân hàng đề:", err);
        ensureQbankPendingExamsIntegrity();
        recomputeAllMatrixIds();
    }

    try {
        if (typeof updateQbankProgressBar === "function") updateQbankProgressBar(96, "Đang dựng cây thư mục & phân trang...");

        if (typeof syncAssignModeButtonsUI === "function") syncAssignModeButtonsUI();
        updateQbankUndoButtonUI();

        if (typeof renderQbankTree === "function") {
            renderQbankTree();
        } else {
            const treeRoot = document.getElementById("qbank-tree-root");
            if (treeRoot) treeRoot.innerHTML = `<div style="padding:14px; color:#dc2626; font-weight:800; font-size:12px;">⚠️ Lỗi chưa nạp được module cây thư mục (qbank-tree-questions.js). Vui lòng tải lại trang (Ctrl+F5)!</div>`;
        }

        if (typeof renderQbankQuestions === "function") {
            (window.renderQbankQuestions || renderQbankQuestions)({ skipRecompute: true, folderNavOnly: true });
        } else {
            renderQbankHeaderAndMidExamTitle();
            if (typeof updateQbankDeleteSelectedButtonUI === "function") updateQbankDeleteSelectedButtonUI();
            if (typeof updateQbankUploadMenuCounts === "function") updateQbankUploadMenuCounts();
            if (typeof updateAutoBackupButtonUI === "function") updateAutoBackupButtonUI();
            const qList = document.getElementById("qbank-questions-list");
            if (qList) qList.innerHTML = `<div style="padding:24px; text-align:center; color:#dc2626; font-weight:800;">⚠️ Module hiển thị câu hỏi (qbank-tree-questions.js) bị lỗi tải hoặc lỗi cú pháp. Vui lòng kiểm tra Console (F12) và nhấn Ctrl+F5!</div>`;
        }

        if (typeof updateQbankMatrixStats === "function") updateQbankMatrixStats();
        if (typeof updateQbankBuilderStats === "function") updateQbankBuilderStats();

        const elapsedSec = ((performance.now() - loadStartTime) / 1000).toFixed(2);
        const totalQ = (qbankState.rawQuestions || []).length;
        updateQbankLoadStatusBadge({
            openSec: elapsedSec,
            totalCount: totalQ
        });

        if (typeof finishQbankProgressBar === "function") {
            finishQbankProgressBar(totalQ, elapsedSec, hadLoadError);
        }

        if (_qbankAutoDriveLaunchTimer) clearTimeout(_qbankAutoDriveLaunchTimer);
        _qbankAutoDriveLaunchTimer = setTimeout(async () => {
            if (_qbankBackgroundSyncPromise) {
                try { await _qbankBackgroundSyncPromise; } catch (e) {}
            }
            const m = document.getElementById("modal-qbank-creator");
            if (m && m.style.display === "flex" && typeof runAutoBackupAllQbankImagesToDrive === "function") {
                runAutoBackupAllQbankImagesToDrive({ autoTriggered: true });
            }
        }, 2000);
    } catch (renderErr) {
        console.error("Lỗi khi dựng giao diện Ngân hàng đề:", renderErr);
        if (typeof finishQbankProgressBar === "function") {
            finishQbankProgressBar((qbankState.rawQuestions || []).length, "0.00", true);
        }
    }
}

function closeQbankCreatorModal() {
    if (_qbankAutoDriveLaunchTimer) {
        clearTimeout(_qbankAutoDriveLaunchTimer);
        _qbankAutoDriveLaunchTimer = null;
    }
    if (typeof stopAutoBackupQbankImages === "function") stopAutoBackupQbankImages();
    if (typeof closeQbankExportPopover === "function") closeQbankExportPopover();
    if (typeof closeQbankDeleteMultiMenu === "function") closeQbankDeleteMultiMenu();
    if (typeof closeQbankUploadMenu === "function") closeQbankUploadMenu();
    if (typeof closeQbankTreeVisMenu === "function") closeQbankTreeVisMenu();
    if (typeof closeQbankMidRowsVisMenu === "function") closeQbankMidRowsVisMenu();
    if (typeof closeClassTransferKhoPopover === "function") closeClassTransferKhoPopover();
    if (typeof closeQbankPreviewModeMenu === "function") closeQbankPreviewModeMenu();
    if (typeof closeQbankExamPreviewModal === "function") closeQbankExamPreviewModal();
    closeQbankRestoreModal();
    if (qbankMidEditState.isActive && typeof closeQbankMidEditMode === "function") closeQbankMidEditMode(false);
    const modal = document.getElementById("modal-qbank-creator");
    if (modal) modal.style.display = "none";
}

function openSavedExamsModal() {
    if (!requireQbankAdminOrPrompt()) return;
    const menu = document.getElementById("qbank-dropdown-menu");
    if (menu) menu.classList.remove("show");
    const modal = document.getElementById("modal-qbank-saved");
    if (modal) {
        modal.style.display = "flex";
        if (typeof loadSavedExamsList === "function") loadSavedExamsList();
    }
}

function closeSavedExamsModal() {
    const modal = document.getElementById("modal-qbank-saved");
    if (modal) modal.style.display = "none";
}

function toggleStorageLocation(selectEl) { qbankState.storageTarget = selectEl.value; }

function openSoiDeFromQBank() {
    if (!requireQbankAdminOrPrompt()) return;
    if (qbankState.rawQuestions.length === 0) return alert("⚠️ Ngân hàng đề đang trống. Vui lòng thêm câu hỏi trước khi Soi đề!");
    if (typeof closeQbankExportPopover === "function") closeQbankExportPopover();
    if (typeof closeQbankUploadMenu === "function") closeQbankUploadMenu();

    let targetQuestions = (typeof getFilteredAndSortedQuestions === "function") ? getFilteredAndSortedQuestions() : qbankState.rawQuestions;
    if (!targetQuestions || targetQuestions.length === 0) targetQuestions = qbankState.rawQuestions;

    if (targetQuestions.length > 200) {
        if (!confirm(`⚠️ Đang có ${targetQuestions.length} câu hỏi trong vùng đang xem.\nMở tất cả cùng lúc trong Soi đề có thể khiến trình duyệt tải công thức toán chậm.\n\nBạn nên lọc riêng 1 thư mục hoặc 1 đề rồi bấm Soi đề, hoặc bấm [OK] để tiếp tục mở ${targetQuestions.length} câu.`)) {
            return;
        }
    }

    if (typeof soiDeState !== "undefined") {
        const cleanPayload = (window.QImgHelper && typeof window.QImgHelper.cleanExamImagesPayload === "function")
            ? window.QImgHelper.cleanExamImagesPayload(targetQuestions, qbankState.imagesMap, true)
            : {
                images: JSON.parse(JSON.stringify(qbankState.imagesMap || {})),
                questions: JSON.parse(JSON.stringify(targetQuestions))
            };

        soiDeState.examData = {
            id: "qbank_preview_" + Date.now(),
            title: qbankState.activeFilter.folderName || qbankState.currentExamTitle || "NGÂN HÀNG CÂU HỎI",
            maDe: "QBANK",
            timeLimitMinutes: 120,
            images: cleanPayload.images,
            questions: cleanPayload.questions,
            scoringConfig: { mode: "option1" }
        };
        soiDeState.isFromQBank = true;
        if (typeof ensureSoiDeModalInDOM === "function") ensureSoiDeModalInDOM();
        if (typeof openSoiDeModal === "function") openSoiDeModal();
    } else {
        alert("⚠️ Lỗi: Không tìm thấy công cụ Soi Đề!");
    }
}

window.QBANK_PENDING_KHOS = QBANK_PENDING_KHOS;
window.invalidateQbankIndexes = invalidateQbankIndexes;
window.getQbankIndexCache = getQbankIndexCache;
window.isQbankInitialCloudLoadFailed = () => Boolean(_qbankInitialCloudLoadFailed);
window.getQbankLoadStatusSnapshot = () => ({ ..._qbankCloudLoadStatus });
window.updateQbankLoadStatusBadge = updateQbankLoadStatusBadge;
window.retryQbankCloudSync = retryQbankCloudSync;
window.getPendingKhoMeta = getPendingKhoMeta;
window.guessPendingKhoId = guessPendingKhoId;
window.extractTimestampFromExamId = extractTimestampFromExamId;
window.isBase64DataUrl = isBase64DataUrl;
window.isPlaceholderImageUrl = isPlaceholderImageUrl;
window.sanitizeImagesMapNoBase64 = sanitizeImagesMapNoBase64;
window.stripBase64FromQuestions = stripBase64FromQuestions;
window.rebuildQbankImagesBackupMap = rebuildQbankImagesBackupMap;
window.ensureQbankPendingExamsIntegrity = ensureQbankPendingExamsIntegrity;
window.ensureQbankTableStylesInDOM = ensureQbankTableStylesInDOM;
window.convertLatexTabularToHtmlTable = convertLatexTabularToHtmlTable;
window.convertMarkdownTablesToHtml = convertMarkdownTablesToHtml;
window.convertGroupedBulletsToHtmlTables = convertGroupedBulletsToHtmlTables;
window.convertQuestionTablesToHtml = convertQuestionTablesToHtml;
window.normalizeQbankQuestionTables = normalizeQbankQuestionTables;
window.isQbankAdminAuthorized = isQbankAdminAuthorized;
window.requireQbankAdminOrPrompt = requireQbankAdminOrPrompt;
window.getQbankSupabaseClient = getQbankSupabaseClient;
window.showQbankToast = showQbankToast;
window.escapeQbankHtml = escapeQbankHtml;
window.escapeQbankAttr = escapeQbankAttr;
window.safeQbankJsArg = safeQbankJsArg;
window.qbFormatQuestionText = qbFormatQuestionText;
window.normalizeDriveImageLinkIfNeeded = normalizeDriveImageLinkIfNeeded;
window.resolveQbankImageUrl = resolveQbankImageUrl;
window.handleQbankImgError = handleQbankImgError;
window.parseUniversalExamText = parseUniversalExamText;
window.normalizeQbankLevel = normalizeQbankLevel;
window.parseExplicitQbankPartValue = parseExplicitQbankPartValue;
window.hasValidTrueFalseStatements = hasValidTrueFalseStatements;
window.hasValidMcqOptions = hasValidMcqOptions;
window.getQbankQuestionPart = getQbankQuestionPart;
window.getQbankLevelLabel = getQbankLevelLabel;
window.formatNodeSlugForId = formatNodeSlugForId;
window.findNodeInTree = findNodeInTree;
window.findParentNodeInTree = findParentNodeInTree;
window.getAllDescendantFolderIds = getAllDescendantFolderIds;
window.getFolderPathNodes = getFolderPathNodes;
window.buildTreeOrderMap = buildTreeOrderMap;
window.recomputeAllMatrixIds = recomputeAllMatrixIds;
window.pushQbankUndoState = pushQbankUndoState;
window.updateQbankUndoButtonUI = updateQbankUndoButtonUI;
window.undoQbankAction = undoQbankAction;
window.syncQbankTreeToCloud = syncQbankTreeToCloud;
window.syncQbankDraftToCloud = syncQbankDraftToCloud;
window.saveQbankTreeData = saveQbankTreeData;
window.loadQbankTreeData = loadQbankTreeData;
window.saveQbankDraftState = saveQbankDraftState;
window.manualSaveQbankDraftState = manualSaveQbankDraftState;
window.loadQbankDraftState = loadQbankDraftState;
window.downloadQbankFullBackupJson = downloadQbankFullBackupJson;
window.openQbankRestoreModal = openQbankRestoreModal;
window.closeQbankRestoreModal = closeQbankRestoreModal;
window.restoreQbankFromDriveGAS = restoreQbankFromDriveGAS;
window.handleRestoreQbankFileSelected = handleRestoreQbankFileSelected;
window.renderQbankHeaderAndMidExamTitle = renderQbankHeaderAndMidExamTitle;
window.resetQbankColWidths = resetQbankColWidths;
window.initQbankColumnResizers = initQbankColumnResizers;
window.toggleQbankMenu = toggleQbankMenu;
window.openQbankCreatorModal = openQbankCreatorModal;
window.closeQbankCreatorModal = closeQbankCreatorModal;
window.openSavedExamsModal = openSavedExamsModal;
window.closeSavedExamsModal = closeSavedExamsModal;
window.toggleStorageLocation = toggleStorageLocation;
window.openSoiDeFromQBank = openSoiDeFromQBank;
