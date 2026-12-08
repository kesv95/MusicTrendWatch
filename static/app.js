/* =========================================
   MUSIC TREND WATCH
   K-POP / J-POP / POP : country-wide music trends
========================================= */

// =========================================
// 1. HTML 요소
// =========================================

// 차트 설정: 새 장르를 추가할 때는 여기에 한 줄만 더하면 된다.
// country는 API/chart-data.json의 키, chart는 순위 기록 구분이다.
const CHARTS = [
    { country: "korea",  chart: "kpop", label: "K-POP", regionName: "한국", regionCode: "KR" },
    // POP: YouTube API에 전 세계 통합 차트가 없어 미국 음악 차트를 기준으로 한다.
    { country: "global", chart: "pop",  label: "POP",   regionName: "글로벌(미국)", regionCode: "US" },
    { country: "japan",  chart: "jpop", label: "J-POP", regionName: "일본", regionCode: "JP" }
].map(config => ({
    ...config,
    list: document.getElementById(`${config.chart}-list`),
    count: document.getElementById(`${config.chart}-count`)
})).filter(config => config.list && config.count);

const CHART_BY_COUNTRY = Object.fromEntries(
    CHARTS.map(config => [config.country, config])
);
const updateTime = document.getElementById("update-time");
const refreshButton = document.getElementById("refresh-button");
const briefingText = document.getElementById("briefing-text");
const briefingDate = document.getElementById("briefing-date");
const briefingMode = document.getElementById("briefing-mode");
const configuredApiBase = document
    .querySelector('meta[name="music-api-base"]')
    ?.content.trim().replace(/\/+$/, "") || "";
const isLocalServer = ["localhost", "127.0.0.1", "::1"].includes(
    window.location.hostname
);
const isStaticChartMode = !configuredApiBase && !isLocalServer;

function apiUrl(path) {
    if (configuredApiBase) return `${configuredApiBase}${path}`;

    if (isStaticChartMode) {
        throw new Error(
            "정적 차트 모드에서는 Flask API를 호출할 수 없습니다."
        );
    }

    return path;
}

// =========================================
// 2. 갱신 설정
// =========================================

// 페이지가 열려 있는 동안 1시간마다 갱신
const REFRESH_INTERVAL = 15 * 60 * 1000;
const DISPLAY_LIMIT = 30;

let isRefreshing = false;

// =========================================
// 3. 공통 유틸리티
// =========================================

function formatNumber(number) {
    return Number(number || 0).toLocaleString("ko-KR");
}

function formatDate(dateString) {
    if (!dateString) return "날짜 정보 없음";

    const date = new Date(dateString);
    if (Number.isNaN(date.getTime())) return "날짜 정보 없음";

    return date.toLocaleDateString("ko-KR");
}

function formatDateTime(dateString) {
    const date = new Date(dateString);
    if (Number.isNaN(date.getTime())) return dateString || "시간 정보 없음";
    return date.toLocaleString("ko-KR", { timeZone: "Asia/Seoul" });
}

function formatRankChange(track) {
    if (track.rank_status === "NEW") return "NEW";
    if (track.rank_status === "UP") return `↑ ${track.rank_difference}`;
    if (track.rank_status === "DOWN") {
        return `↓ ${Math.abs(track.rank_difference)}`;
    }
    if (track.rank_status === "SAME") return "—";
    return "비교 정보 없음";
}

function formatViewChange(track) {
    if (track.view_status === "NEW") return "첫 수집";
    if (track.view_difference === null ||
        track.view_difference === undefined) {
        return "비교 정보 없음";
    }
    if (track.view_status === "UP") {
        return `↑ ${formatNumber(track.view_difference)}`;
    }
    if (track.view_status === "DOWN") {
        return `↓ ${formatNumber(Math.abs(track.view_difference))}`;
    }
    if (track.view_status === "SAME") return "—";
    return "비교 정보 없음";
}

// =========================================
// 4. 국가별 차트 구분
// =========================================

// 이 프로젝트의 K-POP/J-POP은 아이돌 장르만 뜻하지 않는다.
// 한국/일본을 대상으로 수집한 대중음악 후보 묶음이다.
// POP은 미국 음악 차트를 기준으로 한 글로벌 팝 묶음이다.
function getDisplayChart(track) {
    return CHART_BY_COUNTRY[track.sourceCountry]?.chart || "kpop";
}

// =========================================
// 5. 음악 카드 생성
// =========================================

function createTrackCard(track) {
    const card = document.createElement("article");
    card.className = "track-card";

    const rank = document.createElement("div");
    rank.className = "track-rank";
    rank.textContent = String(track.genreRank || "-").padStart(2, "0");

    const thumbnailLink = document.createElement("a");
    thumbnailLink.className = "thumbnail-link";
    thumbnailLink.href = track.url || "#";
    thumbnailLink.target = "_blank";
    thumbnailLink.rel = "noopener noreferrer";

    const thumbnail = document.createElement("img");
    thumbnail.className = "track-thumbnail";
    thumbnail.src = track.thumbnail || "";
    thumbnail.alt = track.title || "음악 썸네일";
    thumbnail.loading = "lazy";
    thumbnailLink.appendChild(thumbnail);

    const info = document.createElement("div");
    info.className = "track-info";
    info.style.minWidth = "0";

    const title = document.createElement("a");
    title.className = "track-title";
    title.href = track.url || "#";
    title.target = "_blank";
    title.rel = "noopener noreferrer";
    title.textContent = track.title || "제목 없음";
    title.title = track.title || "제목 없음";
    title.style.display = "block";
    title.style.maxWidth = "100%";
    title.style.overflow = "hidden";
    title.style.whiteSpace = "nowrap";
    title.style.textOverflow = "ellipsis";
    title.style.paddingRight = "85px";
    title.style.boxSizing = "border-box";

    const channel = document.createElement("div");
    channel.className = "track-channel";
    channel.textContent = track.channel || track.artist || "채널 정보 없음";

    const views = document.createElement("div");
    views.className = "track-views";
    views.textContent = `조회수 ${formatNumber(track.view_count)}회`;

    const date = document.createElement("div");
    date.className = "track-date";
    date.textContent = formatDate(track.published_at);

    const trend = document.createElement("div");
    trend.className = "track-trend";

    const rankTrend = document.createElement("span");
    rankTrend.className = "rank-trend";
    rankTrend.textContent = `순위 ${formatRankChange(track)}`;

    const viewTrend = document.createElement("span");
    viewTrend.className = "view-trend";
    viewTrend.textContent = `조회수 ${formatViewChange(track)}`;

    if (track.rank_status === "UP") {
        rankTrend.classList.add("trend-up");
    } else if (track.rank_status === "DOWN") {
        rankTrend.classList.add("trend-down");
    }

    if (track.view_status === "UP") {
        viewTrend.classList.add("trend-up");
    } else if (track.view_status === "DOWN") {
        viewTrend.classList.add("trend-down");
    }

    trend.appendChild(rankTrend);
    trend.appendChild(viewTrend);

    const region = document.createElement("span");
    region.className = "region-label";

    const countryLabel =
        CHART_BY_COUNTRY[track.sourceCountry]?.regionCode || "--";
    if (track.source_type === "search") {
        region.textContent = `${countryLabel} SEARCH`;
    } else {
        region.textContent =
            `${countryLabel} CHART #${track.original_rank || track.rank || "-"}`;
    }

    info.appendChild(title);
    info.appendChild(channel);
    info.appendChild(views);
    info.appendChild(date);
    info.appendChild(trend);

    card.appendChild(rank);
    card.appendChild(thumbnailLink);
    card.appendChild(info);
    card.appendChild(region);

    return card;
}

// =========================================
// 6. 차트 화면 출력
// =========================================

function renderChart(container, tracks, countElement) {
    container.innerHTML = "";

    if (!tracks || tracks.length === 0) {
        const message = document.createElement("div");
        message.className = "empty-message";
        message.textContent = "표시할 음악 데이터가 없습니다.";
        container.appendChild(message);
        countElement.textContent = "0 TRACKS";
        return;
    }

    tracks.forEach(track => {
        container.appendChild(createTrackCard(track));
    });

    countElement.textContent = `${tracks.length} TRACKS`;
}

// =========================================
// 7. 국가별 API 데이터 가져오기
// =========================================

async function fetchCountry(country) {
    if (isStaticChartMode) {
        const response = await fetch("static/chart-data.json", {
            cache: "no-store"
        });
        if (!response.ok) {
            throw new Error(`최신 차트 파일을 불러오지 못했습니다 (${response.status})`);
        }

        const chartData = await response.json();
        const result = chartData.countries?.[country];
        if (!result) {
            const label = CHART_BY_COUNTRY[country]?.label || country;
            throw new Error(
                `${label} 차트 데이터가 아직 없습니다. GitHub Actions 다음 수집 후 표시됩니다.`
            );
        }

        return {
            tracks: (result.data || []).map(track => ({
                ...track,
                sourceCountry: country
            })),
            warning: result.error
                ? `${result.error.type}: ${result.error.message} · ` +
                  `마지막 정상 수집 ${result.updated_at ? formatDateTime(result.updated_at) : "기록 없음"}`
                : chartData.source?.includes("initial snapshot")
                    ? "초기 스냅샷입니다. Actions 최초 수집 전에는 실제 곡 제목이 표시되지 않습니다."
                    : null,
            chartCount: result.chart_count || 0,
            searchCount: 0,
            updatedAt: chartData.updated_at || result.updated_at || null,
            isInitialSnapshot: chartData.source?.includes("initial snapshot") || false
        };
    }

    const response = await fetch(apiUrl(`/api/music/${country}`));

    let result;
    try {
        result = await response.json();
    } catch {
        throw new Error(`응답 JSON 변환 실패 (${response.status})`);
    }

    if (!response.ok || !result.success) {
        throw new Error(
            result.message ||
            result.error ||
            `${country} 데이터 수집 실패`
        );
    }

    const tracks = (result.data || []).map(track => ({
        ...track,
        sourceCountry: country
    }));

    return {
        tracks,
        warning: result.search_warning || null,
        chartCount: result.chart_count || 0,
        searchCount: result.search_count || 0
    };
}

async function fetchDailyBriefing() {
    if (!briefingText) return;
    try {
        const response = await fetch("static/daily-briefing.json", { cache: "no-store" });
        if (!response.ok) throw new Error("브리핑 파일이 아직 없습니다.");
        const briefing = await response.json();
        briefingText.textContent = briefing.text || "표시할 브리핑이 없습니다.";
        const comparedTo = briefing.compared_to ? ` · ${briefing.compared_to} 대비` : " · 전일 비교 없음";
        briefingDate.textContent = `${briefing.date || "날짜 정보 없음"} KST 마감 기준${comparedTo}`;
        const mode = String(briefing.mode || "");
        if (mode === "llm") {
            briefingMode.textContent = "AI 분석";
            briefingMode.title = "분석 → 검토 → 작성 LLM 체인으로 생성";
        } else {
            briefingMode.textContent = mode.includes("failed") ? "규칙 기반 (AI 실패)" : "규칙 기반";
            briefingMode.title = mode;
        }
    } catch {
        briefingText.textContent = "첫 KST 마감 스냅샷 생성 후 데일리 브리핑이 표시됩니다.";
        briefingDate.textContent = "KST 날짜별 마감 차트 변화";
        briefingMode.textContent = "대기 중";
    }
}

// =========================================
// 8. 중복 제거 및 통합 정렬
// =========================================

function mergeAndSortTracks(tracks) {
    const chartTracks = tracks
        .filter(track => track.source_type === "chart")
        .sort((a, b) =>
            (a.original_rank || a.rank || 9999) -
            (b.original_rank || b.rank || 9999)
        );

    const searchTracks = tracks
        .filter(track => track.source_type === "search")
        .sort((a, b) =>
            Number(b.view_count || 0) - Number(a.view_count || 0)
        );

    // TOP 30에 기존 국가 인기 차트 20개와 검색 후보 최대 10개를 반영한다.
    // 중복 등으로 검색 후보가 부족하면 남은 차트 데이터로 채운다.
    const selected = [];
    const seen = new Set();

    function addUnique(list, limit) {
        let added = 0;

        for (const track of list) {
            if (!track.video_id || seen.has(track.video_id)) continue;

            seen.add(track.video_id);
            selected.push(track);
            added += 1;

            if (added >= limit || selected.length >= DISPLAY_LIMIT) break;
        }
    }

    addUnique(chartTracks, 20);
    addUnique(searchTracks, DISPLAY_LIMIT - selected.length);

    // 검색 결과가 부족해 TOP 30이 채워지지 않으면 남은 차트 데이터로 보충
    if (selected.length < DISPLAY_LIMIT) {
        addUnique(chartTracks, DISPLAY_LIMIT - selected.length);
    }

    return selected.slice(0, DISPLAY_LIMIT).map((track, index) => ({
        ...track,
        genreRank: index + 1
    }));
}

// =========================================
// 9. 순위 및 조회수 변동 기록
// =========================================

async function saveChartSnapshot(chart, tracks) {
    const response = await fetch(apiUrl(`/api/music/snapshot/${chart}_v2`), {
        method: "POST",
        headers: {
            "Content-Type": "application/json"
        },
        body: JSON.stringify({
            tracks: tracks.map(track => ({
                video_id: track.video_id,
                rank: track.genreRank,
                view_count: track.view_count
            }))
        })
    });

    let result;
    try {
        result = await response.json();
    } catch {
        throw new Error(`Snapshot 응답 변환 실패 (${response.status})`);
    }

    if (!response.ok || !result.success) {
        throw new Error(
            result.message || `Snapshot 저장 실패: ${response.status}`
        );
    }

    return result.changes || {};
}

function attachChanges(tracks, changes) {
    return tracks.map(track => ({
        ...track,
        ...(changes[track.video_id] || {})
    }));
}

// =========================================
// 10. 오류 메시지 출력
// =========================================

function showCountryError(container, countElement, country, error) {
    container.innerHTML = "";

    const message = document.createElement("div");
    message.className = "empty-message";
    message.textContent =
        `${country} 데이터를 불러오지 못했습니다: ${error.message}`;

    container.appendChild(message);
    countElement.textContent = "ERROR";
}

// =========================================
// 11. 전체 음악 데이터 갱신
// =========================================

async function refreshMusic() {
    if (isRefreshing) return;

    isRefreshing = true;
    fetchDailyBriefing();

    if (refreshButton) {
        refreshButton.disabled = true;
        refreshButton.textContent = "불러오는 중...";
    }

    const errors = [];
    const warnings = [];

    try {
        // 모든 차트 데이터를 병렬로 수집
        const settled = await Promise.allSettled(
            CHARTS.map(config => fetchCountry(config.country))
        );

        const states = CHARTS.map((config, index) => {
            const outcome = settled[index];
            const state = { config, outcome, success: false, tracks: [] };

            if (outcome.status === "fulfilled") {
                state.success = true;
                const result = outcome.value;

                // 국가별 대중음악 후보를 해당 차트 TOP 30으로 통합
                state.tracks = mergeAndSortTracks(result.tracks);

                if (result.warning) {
                    warnings.push(
                        `${config.regionName} ${isStaticChartMode ? "차트 수집" : "검색"}: ${result.warning}`
                    );
                }
            } else {
                errors.push(`${config.regionName}: ${outcome.reason.message}`);
                showCountryError(
                    config.list, config.count, config.regionName,
                    outcome.reason
                );
            }

            return state;
        });

        // 순위 기록은 차트별로 독립 저장
        if (!isStaticChartMode) {
            await Promise.all(
                states
                    .filter(state => state.success)
                    .map(state =>
                        saveChartSnapshot(state.config.chart, state.tracks)
                            .then(changes => {
                                state.tracks = attachChanges(state.tracks, changes);
                            })
                            .catch(error => {
                                console.error(`${state.config.label} 순위 기록 오류:`, error);
                                warnings.push(`${state.config.label} 순위 기록: ${error.message}`);
                            })
                    )
            );
        }

        states
            .filter(state => state.success)
            .forEach(state => {
                renderChart(state.config.list, state.tracks, state.config.count);
            });

        const now = new Date();
        const fulfilled = states.filter(state => state.success);
        const staticUpdate = isStaticChartMode
            ? fulfilled[0]?.outcome.value.updatedAt || null
            : null;
        const isInitialSnapshot = isStaticChartMode &&
            fulfilled.some(state => state.outcome.value.isInitialSnapshot);

        const statusParts = [
            ...(isStaticChartMode
                ? [isInitialSnapshot
                    ? "초기 스냅샷 · GitHub Actions 최초 수집 전"
                    : `마지막 차트 변경 반영: ${staticUpdate ? formatDateTime(staticUpdate) : "기록 없음"}`]
                : [`마지막 조회: ${now.toLocaleString("ko-KR")}`]),
            ...states.map(state =>
                `${state.config.label} ${state.success ? state.tracks.length + "곡" : "수집 실패"}`
            )
        ];

        if (errors.length) statusParts.push(errors.join(" / "));
        if (warnings.length) statusParts.push(warnings.join(" / "));

        updateTime.textContent = statusParts.join(" | ");

        states.forEach(state => {
            console.log(`${state.config.label} 음악 후보:`, state.tracks);
        });
        console.log("수집 오류:", errors);
        console.log("수집 경고:", warnings);

    } catch (error) {
        console.error("전체 차트 오류:", error);
        updateTime.textContent = `차트 갱신 오류: ${error.message}`;
    } finally {
        isRefreshing = false;

        if (pendingHashSection) {
            jumpTo(pendingHashSection);
            setActiveButton(navSections.indexOf(pendingHashSection));
            pendingHashSection = null;
        }

        if (refreshButton) {
            refreshButton.disabled = false;
            refreshButton.textContent = "↻ 새로고침";
        }
    }
}

// =========================================
// 12. TOP 버튼
// =========================================

function initializeTopButton() {
    const topButton = document.getElementById("top-button");
    if (!topButton) return;

    topButton.addEventListener("click", () => {
        window.scrollTo({ top: 0, behavior: "smooth" });
    });
}

// =========================================
// 13. 새로고침 버튼
// =========================================

function initializeRefreshButton() {
    if (!refreshButton) return;
    refreshButton.addEventListener("click", refreshMusic);
}

// =========================================
// 13-1. 장르 메뉴: 상단 고정 + 가로 슬라이드 전환
// =========================================

// 실제 이동은 세로 스크롤이지만, 화면은 가로로 넘어가는 것처럼 보이게 한다.
// 1) 현재 화면을 옆으로 밀어내며 흐리게 → 2) 그 사이 세로 위치를 즉시 이동
// → 3) 새 섹션을 반대편에서 밀어 넣는다.
// 방향은 메뉴 순서(K-POP → POP → J-POP)를 따른다.
// 메뉴는 화면 상단에 고정되어 어느 차트에서든 바로 다른 장르로 이동할 수 있고,
// 키보드 ←/→ 와 모바일 좌우 스와이프로도 장르를 넘길 수 있다.
const SLIDE_OUT_MS = 260;
const SLIDE_IN_MS = 380;
const SECTION_GAP = 16; // 고정 메뉴와 섹션 제목 사이 여백(px)

const chartNav = document.getElementById("chart-nav");
let navButtons = [];
let navSections = [];
let isSliding = false;
// #pop-chart 같은 주소로 들어온 경우, 차트 로딩이 끝난 뒤 그 위치로 이동한다.
let pendingHashSection = null;

function wait(ms) {
    return new Promise(resolve => window.setTimeout(resolve, ms));
}

function nextFrame() {
    return new Promise(resolve => requestAnimationFrame(() => resolve()));
}

function getNavHeight() {
    return chartNav ? chartNav.getBoundingClientRect().height : 0;
}

// 고정 메뉴 높이만큼 앵커 이동 위치를 보정한다.
function updateScrollPadding() {
    document.documentElement.style.scrollPaddingTop =
        `${Math.round(getNavHeight() + SECTION_GAP)}px`;
}

function getScrollPadding() {
    const value = parseFloat(
        getComputedStyle(document.documentElement).scrollPaddingTop
    );
    return Number.isNaN(value) ? 0 : value;
}

// 지금 화면에 보이는 장르 섹션의 순서(없으면 -1: 소개 영역)
function getCurrentSectionIndex() {
    // 페이지 맨 아래에 닿으면 마지막 장르로 본다.
    const atBottom = window.innerHeight + window.scrollY >=
        document.documentElement.scrollHeight - 2;
    if (atBottom && navSections.length) return navSections.length - 1;

    const line = getNavHeight() + window.innerHeight * 0.3;
    let current = -1;

    navSections.forEach((section, index) => {
        if (section.getBoundingClientRect().top <= line) current = index;
    });

    return current;
}

function setActiveButton(index) {
    navButtons.forEach((button, buttonIndex) => {
        const active = buttonIndex === index;
        button.classList.toggle("is-active", active);
        if (active) {
            button.setAttribute("aria-current", "true");
        } else {
            button.removeAttribute("aria-current");
        }
    });
}

function jumpTo(section) {
    const top = section.getBoundingClientRect().top +
        window.scrollY - getScrollPadding();

    // CSS의 smooth 스크롤을 잠시 끄고 즉시 이동
    const root = document.documentElement;
    const previous = root.style.scrollBehavior;
    root.style.scrollBehavior = "auto";
    window.scrollTo(0, Math.max(0, top));
    root.style.scrollBehavior = previous;
}

async function slideToSection(section, direction) {
    const stage = document.querySelector("main.container");
    if (!stage) {
        jumpTo(section);
        return;
    }

    const distance = Math.min(window.innerWidth * 0.35, 420);
    // direction 1: 다음 장르(현재 화면은 왼쪽으로, 새 화면은 오른쪽에서)
    const outX = -direction * distance;
    const inX = direction * distance;

    isSliding = true;
    stage.classList.add("is-sliding");

    try {
        // 1) 밀어내기
        stage.style.transition =
            `transform ${SLIDE_OUT_MS}ms cubic-bezier(0.55, 0, 1, 0.45), ` +
            `opacity ${SLIDE_OUT_MS}ms ease-in, filter ${SLIDE_OUT_MS}ms ease-in`;
        stage.style.transform = `translateX(${outX}px)`;
        stage.style.opacity = "0";
        stage.style.filter = "blur(2px)";
        await wait(SLIDE_OUT_MS);

        // 2) 보이지 않는 동안 세로 이동 + 반대편으로 옮겨 두기
        stage.style.transition = "none";
        jumpTo(section);
        stage.style.transform = `translateX(${inX}px)`;
        await nextFrame();
        await nextFrame();

        // 3) 밀어 넣기
        stage.style.transition =
            `transform ${SLIDE_IN_MS}ms cubic-bezier(0.22, 1, 0.36, 1), ` +
            `opacity ${SLIDE_IN_MS}ms ease-out, filter ${SLIDE_IN_MS}ms ease-out`;
        stage.style.transform = "translateX(0)";
        stage.style.opacity = "1";
        stage.style.filter = "none";
        await wait(SLIDE_IN_MS);
    } finally {
        stage.style.transition = "";
        stage.style.transform = "";
        stage.style.opacity = "";
        stage.style.filter = "";
        stage.classList.remove("is-sliding");
        isSliding = false;
        setActiveButton(getCurrentSectionIndex());
    }
}

// 메뉴 버튼·키보드·스와이프가 모두 이 함수로 장르를 이동한다.
function goToChart(targetIndex) {
    const target = navSections[targetIndex];
    if (!target || isSliding) return;

    const currentIndex = getCurrentSectionIndex();
    // 주소창에는 #kpop-chart 같은 위치 표시를 남기지 않는다.

    setActiveButton(targetIndex);

    // 움직임 줄이기 설정을 켠 사용자에게는 애니메이션 없이 이동
    const reduceMotion = window.matchMedia?.(
        "(prefers-reduced-motion: reduce)"
    );
    if (reduceMotion?.matches) {
        jumpTo(target);
        return;
    }

    const direction = targetIndex < currentIndex ? -1 : 1;
    slideToSection(target, direction);
}

function goToAdjacentChart(step) {
    const currentIndex = getCurrentSectionIndex();
    // 소개 영역(-1)에서 "다음"은 첫 장르, "이전"은 이동하지 않음
    const targetIndex = currentIndex < 0
        ? (step > 0 ? 0 : -1)
        : currentIndex + step;

    if (targetIndex >= 0 && targetIndex < navSections.length) {
        goToChart(targetIndex);
    }
}

function initializeChartNav() {
    if (!chartNav) return;

    const pairs = Array.from(chartNav.querySelectorAll('a[href^="#"]'))
        .map(button => ({
            button,
            section: document.querySelector(button.getAttribute("href"))
        }))
        .filter(pair => pair.section);

    navButtons = pairs.map(pair => pair.button);
    navSections = pairs.map(pair => pair.section);

    // #pop-chart 같은 주소로 들어온 경우 주소창은 정리하고,
    // 차트가 다 그려진 뒤(refreshMusic 끝) 해당 장르로 이동한다.
    if (location.hash) {
        pendingHashSection = navSections.find(
            section => `#${section.id}` === location.hash
        ) || null;
        history.replaceState(null, "", location.pathname + location.search);
    }

    if (!navSections.length) return;

    // 1) 메뉴 버튼
    navButtons.forEach((button, index) => {
        button.addEventListener("click", event => {
            event.preventDefault();
            goToChart(index);
        });
    });

    // 2) 스크롤 위치에 따라 현재 장르 버튼 강조 + 메뉴 그림자
    let ticking = false;
    function onScroll() {
        if (ticking) return;
        ticking = true;
        requestAnimationFrame(() => {
            ticking = false;
            chartNav.classList.toggle("is-stuck", window.scrollY > 0);
            if (!isSliding) setActiveButton(getCurrentSectionIndex());
        });
    }
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", () => {
        updateScrollPadding();
        onScroll();
    });
    updateScrollPadding();
    onScroll();

    // 3) 키보드 ←/→ (입력 중이거나 조합키를 누른 경우는 제외)
    document.addEventListener("keydown", event => {
        if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
        const tag = event.target?.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" ||
            event.target?.isContentEditable) return;

        if (event.key === "ArrowRight") {
            event.preventDefault();
            goToAdjacentChart(1);
        } else if (event.key === "ArrowLeft") {
            event.preventDefault();
            goToAdjacentChart(-1);
        }
    });

    // 4) 모바일 좌우 스와이프 (세로 스크롤과 구분되는 뚜렷한 가로 동작만 인식)
    let touchStart = null;
    document.addEventListener("touchstart", event => {
        if (event.touches.length !== 1) {
            touchStart = null;
            return;
        }
        const touch = event.touches[0];
        touchStart = { x: touch.clientX, y: touch.clientY, time: Date.now() };
    }, { passive: true });

    document.addEventListener("touchend", event => {
        if (!touchStart) return;
        const touch = event.changedTouches[0];
        const dx = touch.clientX - touchStart.x;
        const dy = touch.clientY - touchStart.y;
        const elapsed = Date.now() - touchStart.time;
        touchStart = null;

        if (elapsed > 600) return;
        if (Math.abs(dx) < 70 || Math.abs(dx) < Math.abs(dy) * 1.8) return;

        // 왼쪽으로 밀면 다음 장르, 오른쪽으로 밀면 이전 장르
        goToAdjacentChart(dx < 0 ? 1 : -1);
    }, { passive: true });
}

// =========================================
// 14. 자동 갱신
// =========================================

function initializeAutoRefresh() {
    window.setInterval(refreshMusic, REFRESH_INTERVAL);
}

// =========================================
// 15. 페이지 초기화
// =========================================

function initializeApp() {
    console.log("MUSIC TREND WATCH 시작");

    initializeTopButton();
    initializeChartNav();
    initializeRefreshButton();
    initializeAutoRefresh();

    refreshMusic();
}

if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initializeApp);
} else {
    initializeApp();
}
