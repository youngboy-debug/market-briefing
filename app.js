(() => {
  const state = {
    data: null,
    charts: null,
    activeSlot: null,
    ytFilter: "all",
    tgFilter: "전체",
    rotHorizon: "5d",
    searchQuery: "",
    pages: {
      kr_focus: 0,
      semiconductors: 0,
      optical: 0,
      ai_power: 0,
      bigtech: 0,
      weekly_trend: 0,
    },
    flipped: {},
    chartTf: {},
  };

  const PAGE_SIZE = 4;
  const PANEL_MAP = [
    { key: "kr_focus", gridId: "krFocusGrid" },
    { key: "semiconductors", gridId: "semiGrid" },
    { key: "optical", gridId: "opticalGrid" },
    { key: "ai_power", gridId: "aiPowerGrid" },
    { key: "bigtech", gridId: "bigtechGrid" },
    { key: "weekly_trend", gridId: "weeklyTrendGrid" },
  ];

  const TG_CATEGORIES = ["전체", "거시·금리", "반도체", "광통신", "미국장", "한국장", "종목·리포트"];
  const ROT_HORIZONS = [
    { key: "1d", field: "change_pct", label: "1일 (1D)" },
    { key: "5d", field: "change_5d_pct", label: "1주 (5D)" },
    { key: "20d", field: "change_20d_pct", label: "1개월 (1M)" },
  ];

  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function renderRich(str) {
    return escapeHtml(str).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
  }

  function formatPrice(item) {
    if (item.price === null || item.price === undefined) return "N/A";
    const dec = Number.isInteger(item.decimals) ? item.decimals : 2;
    const formatted = Number(item.price).toLocaleString("en-US", {
      minimumFractionDigits: dec,
      maximumFractionDigits: dec,
    });
    const sym = String(item.symbol ?? "");
    if (item.unit === "%") return `${formatted}%`;
    if (item.unit === "pt" || sym.startsWith("^") || sym === "DX-Y.NYB") return formatted;
    if (item.currency === "KRW" || item.unit === "KRW" || sym.endsWith(".KS") || sym.endsWith(".KQ")) {
      return `₩${formatted}`;
    }
    return `$${formatted}`;
  }

  function pctBadge(pct) {
    if (pct === null || pct === undefined) {
      return '<span class="pct flat">-</span>';
    }
    const num = Number(pct);
    const cls = num > 0 ? "up" : num < 0 ? "down" : "flat";
    const arrow = num > 0 ? "▲" : num < 0 ? "▼" : "";
    const sign = num > 0 ? "+" : "";
    return `<span class="pct ${cls}">${arrow} ${sign}${num.toFixed(2)}%</span>`;
  }

  function matchesSearch(text) {
    const q = state.searchQuery.trim().toLowerCase();
    if (!q) return true;
    return String(text ?? "").toLowerCase().includes(q);
  }

  function renderTickerStrip() {
    const el = document.getElementById("tickerStrip");
    const rows = state.data?.market?.groups?.indices_macro || [];
    const row1Syms = new Set(["^KS11", "^KQ11", "^GSPC", "^IXIC", "^DJI"]);
    const row1 = rows.filter((r) => row1Syms.has(r.symbol));
    const row2 = rows.filter((r) => !row1Syms.has(r.symbol));

    const chip = (r) => `
      <div class="ticker-chip">
        <span class="ticker-chip-left">
          <span class="ticker-name">${escapeHtml(r.name)}</span>
          <span class="ticker-price">${formatPrice(r)}</span>
        </span>
        ${pctBadge(r.change_pct)}
      </div>
    `;

    el.innerHTML = `
      <div class="ticker-row-5">${row1.map(chip).join("")}</div>
      <div class="ticker-row-4">${row2.map(chip).join("")}</div>
    `;
  }

  function renderSpotlights() {
    const groups = state.data?.market?.groups || {};
    const hotEl = document.getElementById("hotStocksRibbon");
    const secEl = document.getElementById("spotlightSectorsRibbon");
    const searching = Boolean(state.searchQuery.trim());

    const hotFeed = (state.data?.market?.hot_feed || []).filter((r) =>
      matchesSearch(`${r.symbol} ${r.name} ${r.source_tag || ""}`)
    );
    const hotHtml = hotFeed
      .map(
        (r) => `
        <div class="marquee-item">
          <span class="hot-src">${escapeHtml(r.source_tag || "HOT")}</span>
          <span class="ticker-name">${escapeHtml(r.symbol)}</span>
          <span class="ticker-price">${formatPrice(r)}</span>
          ${pctBadge(r.change_pct)}
        </div>
      `
      )
      .join("");
    hotEl.classList.toggle("paused-static", searching || !hotFeed.length);
    hotEl.innerHTML = searching ? hotHtml : hotHtml + hotHtml;

    const usPick = ["CIBR", "XBI", "ITA", "XLC", "XLE", "XLK", "XLF"];
    const krPick = ["449450.KS", "091180.KS", "487240.KS", "466920.KS", "244580.KS"];
    const usMap = Object.fromEntries((groups.us_sectors || []).map((r) => [r.symbol, r]));
    const krMap = Object.fromEntries((groups.kr_sectors || []).map((r) => [r.symbol, r]));
    const secList = [
      ...usPick.map((s) => usMap[s]).filter(Boolean),
      ...krPick.map((s) => krMap[s]).filter(Boolean).map((r) => ({ ...r, name: `KR ${r.name}` })),
    ].filter((r) => matchesSearch(`${r.symbol} ${r.name} ${r.tag}`));

    const secHtml = secList
      .map(
        (r) => `
        <div class="marquee-item">
          <span class="ticker-name">${escapeHtml(r.name)} (${escapeHtml(shortSymbol(r.symbol))})</span>
          ${pctBadge(r.change_pct)}
        </div>
      `
      )
      .join("");
    secEl.classList.toggle("paused-static", searching || !secList.length);
    secEl.innerHTML = searching ? secHtml : secHtml + secHtml;
  }

  function shortSymbol(symbol) {
    return String(symbol ?? "").replace(/\.(KS|KQ)$/i, "");
  }

  function formatDisplayName(item) {
    const name = String(item.name ?? "").trim();
    const sym = shortSymbol(item.symbol);
    if (!sym || name.toUpperCase() === sym.toUpperCase()) {
      return name || sym;
    }
    return `${name} (${sym})`;
  }

  function isMarketOpen(market) {
    try {
      const tz = market === "KR" ? "Asia/Seoul" : "America/New_York";
      const parts = new Intl.DateTimeFormat("en-US", {
        timeZone: tz,
        weekday: "short",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      }).formatToParts(new Date());
      const get = (t) => parts.find((p) => p.type === t)?.value || "";
      const wd = get("weekday");
      if (wd === "Sat" || wd === "Sun") return false;
      const mins = Number(get("hour")) * 60 + Number(get("minute"));
      if (market === "KR") return mins >= 9 * 60 && mins <= 15 * 60 + 30;
      return mins >= 9 * 60 + 30 && mins <= 16 * 60;
    } catch {
      return false;
    }
  }

  function renderCandlestickSvg(bars, decimals) {
    if (!bars || !bars.length) {
      return '<div class="chart-empty">차트 데이터 대기 중</div>';
    }
    const W = 220;
    const H = 48;
    const padL = 2;
    const padR = 36;
    const padT = 3;
    const padB = 9;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    let minL = Infinity;
    let maxH = -Infinity;
    for (const b of bars) {
      if (b[3] < minL) minL = b[3];
      if (b[2] > maxH) maxH = b[2];
    }
    if (!isFinite(minL) || !isFinite(maxH) || maxH <= minL) {
      maxH = minL + 1;
    }

    const yOf = (v) => padT + ((maxH - v) / (maxH - minL)) * plotH;
    const n = bars.length;
    const step = plotW / Math.max(n, 1);
    const bodyW = Math.max(1.6, Math.min(5.5, step * 0.65));

    const candles = bars
      .map((b, i) => {
        const [, o, h, l, c] = b;
        const cx = padL + i * step + step / 2;
        const color = c >= o ? "#ef5350" : "#42a5f5";
        const yH = yOf(h);
        const yL = yOf(l);
        const yTop = yOf(Math.max(o, c));
        const yBot = yOf(Math.min(o, c));
        const bh = Math.max(1.2, yBot - yTop);
        return (
          `<line x1="${cx.toFixed(1)}" y1="${yH.toFixed(1)}" x2="${cx.toFixed(1)}" y2="${yL.toFixed(1)}" stroke="${color}" stroke-width="1"/>` +
          `<rect x="${(cx - bodyW / 2).toFixed(1)}" y="${yTop.toFixed(1)}" width="${bodyW.toFixed(1)}" height="${bh.toFixed(1)}" fill="${color}"/>`
        );
      })
      .join("");

    const dec = Number.isInteger(decimals) ? decimals : 2;
    const fmt = (v) => Number(v).toLocaleString("en-US", { maximumFractionDigits: dec });
    const firstT = escapeHtml(bars[0][0]);
    const lastT = escapeHtml(bars[bars.length - 1][0]);

    return `
      <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">
        <line x1="${padL}" y1="${padT}" x2="${padL + plotW}" y2="${padT}" stroke="rgba(147,164,188,0.18)" stroke-dasharray="2,2"/>
        <line x1="${padL}" y1="${padT + plotH}" x2="${padL + plotW}" y2="${padT + plotH}" stroke="rgba(147,164,188,0.18)" stroke-dasharray="2,2"/>
        ${candles}
        <text x="${W - 1}" y="${padT + 6}" text-anchor="end" fill="#93a4bc" font-size="6.5">${fmt(maxH)}</text>
        <text x="${W - 1}" y="${padT + plotH}" text-anchor="end" fill="#93a4bc" font-size="6.5">${fmt(minL)}</text>
        <text x="${padL}" y="${H - 1}" text-anchor="start" fill="#93a4bc" font-size="6">${firstT}</text>
        <text x="${padL + plotW}" y="${H - 1}" text-anchor="end" fill="#93a4bc" font-size="6">${lastT}</text>
      </svg>
    `;
  }

  function renderPanel(panelKey, gridId) {
    const el = document.getElementById(gridId);
    const pagerEl = document.getElementById(`pager-${panelKey}`);
    const rows = (state.data?.market?.groups?.[panelKey] || []).filter((r) =>
      matchesSearch(`${r.symbol} ${r.name} ${r.tag}`)
    );

    if (!rows.length) {
      el.innerHTML = '<div class="empty-state">조건에 맞는 종목이 없습니다.</div>';
      if (pagerEl) pagerEl.innerHTML = "";
      return;
    }

    const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
    const curPage = Math.min(state.pages[panelKey] || 0, totalPages - 1);
    state.pages[panelKey] = curPage;
    const pageRows = rows.slice(curPage * PAGE_SIZE, (curPage + 1) * PAGE_SIZE);

    if (pagerEl) {
      if (totalPages > 1) {
        pagerEl.innerHTML = `
          <button class="pager-btn" data-dir="-1" type="button" ${curPage === 0 ? "disabled" : ""} aria-label="이전">‹</button>
          <span class="pager-info">${curPage + 1}/${totalPages}</span>
          <button class="pager-btn" data-dir="1" type="button" ${curPage >= totalPages - 1 ? "disabled" : ""} aria-label="다음">›</button>
        `;
        pagerEl.querySelectorAll(".pager-btn").forEach((btn) => {
          btn.addEventListener("click", (e) => {
            e.stopPropagation();
            const dir = Number(btn.dataset.dir);
            state.pages[panelKey] = Math.max(0, Math.min(totalPages - 1, curPage + dir));
            renderPanel(panelKey, gridId);
          });
        });
      } else {
        pagerEl.innerHTML = "";
      }
    }

    el.innerHTML = pageRows
      .map((r) => {
        const sym = r.symbol;
        const isFlipped = Boolean(state.flipped[sym]);
        const cEntry = state.charts?.symbols?.[sym];
        const defaultTf = isMarketOpen(r.market) && cEntry?.["5m"]?.length ? "5m" : "1d";
        const tf = state.chartTf[sym] || defaultTf;
        const bars = cEntry?.[tf]?.length ? cEntry[tf] : cEntry?.["1d"] || [];
        const activeTf = cEntry?.[tf]?.length ? tf : "1d";

        return `
          <div class="flip-card ${isFlipped ? "flipped" : ""}" data-sym="${escapeHtml(sym)}" data-panel="${escapeHtml(panelKey)}">
            <div class="flip-inner">
              <div class="flip-front">
                <div class="quote-top">
                  <span class="quote-name">${escapeHtml(formatDisplayName(r))}</span>
                </div>
                <div class="quote-sym">${escapeHtml(r.tag || "")}</div>
                <div class="quote-bottom">
                  <span class="quote-price">${formatPrice(r)}</span>
                  ${pctBadge(r.change_pct)}
                </div>
              </div>
              <div class="flip-back">
                <div class="chart-back-head">
                  <span class="chart-back-title">${escapeHtml(r.name)} ${pctBadge(r.change_pct)}</span>
                  <span class="chart-tf-group">
                    <button class="tf-btn ${activeTf === "5m" ? "active" : ""}" data-tf="5m" type="button">5분</button>
                    <button class="tf-btn ${activeTf === "1d" ? "active" : ""}" data-tf="1d" type="button">일봉</button>
                  </span>
                </div>
                <div class="chart-svg-wrap">
                  ${renderCandlestickSvg(bars, r.decimals)}
                </div>
              </div>
            </div>
          </div>
        `;
      })
      .join("");

    el.querySelectorAll(".flip-card").forEach((card) => {
      card.addEventListener("click", () => {
        const sym = card.dataset.sym;
        state.flipped[sym] = !state.flipped[sym];
        card.classList.toggle("flipped", state.flipped[sym]);
      });
      card.querySelectorAll(".tf-btn").forEach((btn) => {
        btn.addEventListener("click", (e) => {
          e.stopPropagation();
          const sym = card.dataset.sym;
          state.chartTf[sym] = btn.dataset.tf;
          state.flipped[sym] = true;
          renderPanel(panelKey, gridId);
        });
      });
    });
  }

  function renderRotationPanel(rows, summaryId, barsId, field) {
    const summaryEl = document.getElementById(summaryId);
    const barsEl = document.getElementById(barsId);
    const valid = (rows || []).filter((r) => r[field] !== null && r[field] !== undefined);
    if (!valid.length) {
      summaryEl.innerHTML = "";
      barsEl.innerHTML = '<div class="empty-state">섹터 로테이션 데이터를 수집 중입니다.</div>';
      return;
    }

    const sortedDesc = [...valid].sort((a, b) => Number(b[field]) - Number(a[field]));
    const leaders = sortedDesc.slice(0, 3);
    const laggards = [...sortedDesc].reverse().slice(0, 3);

    const chipHtml = (list, cls) =>
      list
        .map((r) => {
          const val = Number(r[field]);
          const sign = val > 0 ? "+" : "";
          return `<span class="rot-chip ${cls}">${escapeHtml(r.name)} ${sign}${val.toFixed(1)}%</span>`;
        })
        .join("");

    summaryEl.innerHTML = `
      <div class="rot-box">
        <div class="rot-box-title up">▲ 상승 주도 TOP 3</div>
        <div class="rot-chips">${chipHtml(leaders, "up")}</div>
      </div>
      <div class="rot-box">
        <div class="rot-box-title down">▼ 하락·부진 하위 3</div>
        <div class="rot-chips">${chipHtml(laggards, "down")}</div>
      </div>
    `;

    const filtered = sortedDesc.filter((r) => matchesSearch(`${r.symbol} ${r.name} ${r.tag}`));
    const maxAbs = Math.max(...filtered.map((r) => Math.abs(Number(r[field]))), 1);

    barsEl.innerHTML = filtered
      .map((r) => {
        const val = Number(r[field]);
        const cls = val > 0 ? "up" : val < 0 ? "down" : "flat";
        const width = Math.min(100, Math.max(4, (Math.abs(val) / maxAbs) * 100));
        const sign = val > 0 ? "+" : "";
        return `
          <div class="rot-row">
            <div class="rot-label">
              <strong>${escapeHtml(r.name)}</strong>
              <span>(${escapeHtml(shortSymbol(r.symbol))})</span>
            </div>
            <div class="rot-track">
              <div class="rot-fill ${cls}" style="width:${width.toFixed(1)}%"></div>
            </div>
            <div class="rot-val ${cls}">${sign}${val.toFixed(2)}%</div>
          </div>
        `;
      })
      .join("");
  }

  function renderSectorRotation() {
    const pillsEl = document.getElementById("rotationHorizonPills");
    pillsEl.innerHTML = ROT_HORIZONS.map(
      (h) => `
        <button class="pill ${state.rotHorizon === h.key ? "active" : ""}" data-h="${escapeHtml(h.key)}" type="button">
          ${escapeHtml(h.label)}
        </button>
      `
    ).join("");

    pillsEl.querySelectorAll(".pill").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.rotHorizon = btn.dataset.h;
        renderSectorRotation();
      });
    });

    const active = ROT_HORIZONS.find((h) => h.key === state.rotHorizon) || ROT_HORIZONS[1];
    const groups = state.data?.market?.groups || {};
    renderRotationPanel(groups.us_sectors || [], "usRotationSummary", "usRotationBars", active.field);
    renderRotationPanel(groups.kr_sectors || [], "krRotationSummary", "krRotationBars", active.field);
  }

  function renderBriefing() {
    const slotsMeta = state.data?.slots_meta || [];
    const briefings = state.data?.briefings || {};
    const tabsEl = document.getElementById("slotTabs");
    const bodyEl = document.getElementById("briefingBody");
    const dateBadge = document.getElementById("briefingDateBadge");

    dateBadge.textContent = `기준일: ${state.data?.active_date_et || "-"} (ET)`;

    if (!state.activeSlot) {
      const firstPopulated = slotsMeta.find((s) => briefings[s.key]);
      state.activeSlot = firstPopulated ? firstPopulated.key : (slotsMeta[0]?.key || "morning");
    }

    tabsEl.innerHTML = slotsMeta
      .map((s) => {
        const hasData = Boolean(briefings[s.key]);
        const active = state.activeSlot === s.key ? "active" : "";
        const dot = hasData ? "● " : "○ ";
        return `
          <button class="tab-btn ${active}" data-slot="${escapeHtml(s.key)}" type="button">
            <span class="tab-title">${dot}${escapeHtml(s.label)}</span>
            <span class="tab-sub">${escapeHtml(s.sublabel)}</span>
          </button>
        `;
      })
      .join("");

    tabsEl.querySelectorAll(".tab-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.activeSlot = btn.dataset.slot;
        renderBriefing();
      });
    });

    const b = briefings[state.activeSlot];
    if (!b) {
      const meta = slotsMeta.find((s) => s.key === state.activeSlot);
      bodyEl.innerHTML = `
        <div class="empty-state">
          <strong>${escapeHtml(meta?.label || state.activeSlot)}</strong> 브리핑이 아직 생성되지 않았습니다.<br />
          예정 시각: ${escapeHtml(meta?.sublabel || "")}
        </div>
      `;
      return;
    }

    const radar = b.sector_radar || {};
    const execItems = (b.executive_summary || []).map((x) => `<li>${renderRich(x)}</li>`).join("");
    const checkItems = (b.checkpoints || []).map((x) => `<li>${renderRich(x)}</li>`).join("");

    bodyEl.innerHTML = `
      <div class="panel-head">
        <h3 class="briefing-headline">${renderRich(b.headline || b.slot_label || "")}</h3>
        <span class="badge badge-blue">${escapeHtml(b.model_used || "")}</span>
      </div>
      <div class="radar-box">
        <div class="radar-title">관심 섹터 레이더 (지수 · 반도체 · 광통신 · 삼성전자/하이닉스)</div>
        <div class="radar-grid">
          <div class="radar-item"><strong>주요 지수 · 매크로</strong>${renderRich(radar.indices || "특이사항 없음")}</div>
          <div class="radar-item"><strong>반도체 메인</strong>${renderRich(radar.semiconductors || "특이사항 없음")}</div>
          <div class="radar-item"><strong>광통신 · AI 네트워킹</strong>${renderRich(radar.optical || "특이사항 없음")}</div>
          <div class="radar-item"><strong>삼성전자 · SK하이닉스</strong>${renderRich(radar.kr_semi || "특이사항 없음")}</div>
          ${radar.market_rotation ? `<div class="radar-item" style="grid-column:1 / -1;"><strong>섹터 로테이션 흐름</strong>${renderRich(radar.market_rotation)}</div>` : ""}
        </div>
      </div>
      <div class="briefing-cols">
        <div>
          <h4>핵심 요약</h4>
          <ul class="bullet-list">${execItems || "<li>요약 항목이 없습니다.</li>"}</ul>
        </div>
        <div>
          <h4>체크포인트</h4>
          <ul class="bullet-list">${checkItems || "<li>등록된 체크포인트가 없습니다.</li>"}</ul>
        </div>
      </div>
    `;
  }

  function renderYouTube() {
    const filterEl = document.getElementById("ytFilters");
    const gridEl = document.getElementById("youtubeGrid");
    const channels = [{ key: "all", name: "전체" }, ...(state.data?.channels_meta || [])];

    filterEl.innerHTML = channels
      .map(
        (c) => `
        <button class="pill ${state.ytFilter === c.key ? "active" : ""}" data-ch="${escapeHtml(c.key)}" type="button">
          ${escapeHtml(c.name)}
        </button>
      `
      )
      .join("");

    filterEl.querySelectorAll(".pill").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.ytFilter = btn.dataset.ch;
        renderYouTube();
      });
    });

    const cards = (state.data?.youtube || []).filter((v) => {
      if (state.ytFilter !== "all" && v.channel_key !== state.ytFilter) return false;
      const blob = `${v.channel_name} ${v.title} ${(v.takeaways || []).join(" ")} ${(v.mentioned_tickers || []).join(" ")} ${v.sector_relevance || ""}`;
      return matchesSearch(blob);
    });

    if (!cards.length) {
      gridEl.innerHTML = '<div class="empty-state">조건에 해당하는 유튜브 요약 방송이 없습니다.</div>';
      return;
    }

    gridEl.innerHTML = cards
      .map((v) => {
        const pub = v.published_at ? v.published_at.slice(0, 10) : "-";
        const mins = v.duration_sec ? `${Math.round(v.duration_sec / 60)}분` : "";
        const takeaways = (v.takeaways || []).map((t) => `<li>${renderRich(t)}</li>`).join("");
        const tags = (v.mentioned_tickers || []).map((t) => `<span class="tag-chip">${escapeHtml(t)}</span>`).join("");
        const statusBadge =
          v.status === "summarized"
            ? '<span class="badge badge-blue">요약 완료</span>'
            : v.status === "transcript_ready"
            ? '<span class="badge badge-warn">자막 대기</span>'
            : '<span class="badge badge-warn">자막 생성 중</span>';

        return `
          <article class="yt-card">
            <div class="yt-meta">
              <span><strong>${escapeHtml(v.channel_name)}</strong> · ${escapeHtml(pub)} ${mins ? `· ${mins}` : ""}</span>
              ${statusBadge}
            </div>
            <h3 class="yt-title">
              <a href="${escapeHtml(v.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(v.title)}</a>
            </h3>
            ${v.sector_relevance ? `<div class="yt-relevance">${renderRich(v.sector_relevance)}</div>` : ""}
            ${takeaways ? `<ul class="bullet-list">${takeaways}</ul>` : '<p class="meta-text">아직 요약 전입니다.</p>'}
            ${tags ? `<div class="ticker-tags">${tags}</div>` : ""}
          </article>
        `;
      })
      .join("");
  }

  function renderTelegram() {
    const filterEl = document.getElementById("tgCategoryFilters");
    const container = document.getElementById("telegramContainer");

    filterEl.innerHTML = TG_CATEGORIES.map(
      (cat) => `
        <button class="pill ${state.tgFilter === cat ? "active" : ""}" data-cat="${escapeHtml(cat)}" type="button">
          ${escapeHtml(cat)}
        </button>
      `
    ).join("");

    filterEl.querySelectorAll(".pill").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.tgFilter = btn.dataset.cat;
        renderTelegram();
      });
    });

    const tgStatus = state.data?.telegram_status || {};
    const digests = state.data?.telegram_digests || [];

    if (!digests.length) {
      const sched = (tgStatus.schedule_et || ["07:00", "11:00", "15:00", "19:00", "23:00"]).join(" / ");
      const msg = tgStatus.configured
        ? `텔레그램 '${escapeHtml(tgStatus.folder_name || "Market")}' 폴더가 연결되었습니다. 다음 수집 시각(${escapeHtml(sched)} ET)에 첫 속보 요약이 표시됩니다.`
        : `텔레그램 '${escapeHtml(tgStatus.folder_name || "Market")}' 폴더(9개 채널) 연동 대기 중입니다. 로컬 .secrets/.env 에 API 키를 입력하고 setup_telegram.py 를 1회 실행하면 ${escapeHtml(sched)} ET 주기로 자동 요약됩니다.`;
      container.innerHTML = `<div class="empty-state">${msg}</div>`;
      return;
    }

    const htmlBlocks = digests
      .map((d) => {
        const items = (d.items || []).filter((it) => {
          if (state.tgFilter !== "전체" && it.category !== state.tgFilter) return false;
          return matchesSearch(`${it.title} ${it.summary} ${it.category} ${(it.sources || []).join(" ")}`);
        });
        if (!items.length && state.searchQuery.trim()) return "";

        const itemsHtml = items
          .map((it) => {
            const impCls = it.importance === "high" ? "imp-high" : it.importance === "medium" ? "imp-medium" : "imp-low";
            const impText = it.importance === "high" ? "중요" : it.importance === "medium" ? "주요" : "일반";
            const src = (it.sources || []).join(", ");
            const link = it.url ? ` · <a href="${escapeHtml(it.url)}" target="_blank" rel="noopener noreferrer">원문</a>` : "";
            return `
              <div class="tg-item">
                <div class="tg-head">
                  <span class="badge badge-purple">${escapeHtml(it.category || "기타")}</span>
                  <span class="${impCls}">${impText}</span>
                  <span class="meta-text">${escapeHtml(src)}${link}</span>
                </div>
                <strong>${renderRich(it.title || "")}</strong>
                <p style="margin:4px 0 0;font-size:0.88rem;">${renderRich(it.summary || "")}</p>
              </div>
            `;
          })
          .join("");

        return `
          <div class="panel" style="margin-bottom:14px;">
            <div class="panel-head">
              <h3>${escapeHtml(d.date_et)} · ${escapeHtml(d.window_label)} — ${escapeHtml(d.headline || "")}</h3>
              <span class="badge badge-blue">${escapeHtml(d.model_used || "")}</span>
            </div>
            ${itemsHtml || '<p class="meta-text">선택한 카테고리에 해당하는 항목이 없습니다.</p>'}
          </div>
        `;
      })
      .filter(Boolean)
      .join("");

    container.innerHTML = htmlBlocks || '<div class="empty-state">검색 조건에 맞는 텔레그램 속보가 없습니다.</div>';
  }

  function renderAll() {
    if (!state.data) return;
    document.getElementById("updatedMeta").textContent =
      `업데이트: ${state.data.updated_at_et || "-"} / ${state.data.updated_at_kst || "-"}`;
    const wMeta = state.data?.market?.weekly_trend_meta;
    if (wMeta && wMeta.title) {
      const tEl = document.getElementById("weeklyTrendTitle");
      const bEl = document.getElementById("weeklyTrendBadge");
      if (tEl) tEl.textContent = `주간 추천 · ${wMeta.title}`;
      if (bEl && wMeta.week) bEl.textContent = `${wMeta.week.slice(-3)} 추천`;
    }

    renderTickerStrip();
    for (const p of PANEL_MAP) {
      renderPanel(p.key, p.gridId);
    }
    renderSpotlights();
    renderSectorRotation();
    renderBriefing();
    renderYouTube();
    renderTelegram();
  }

  async function loadDay(dateStr) {
    const url = dateStr === "latest" ? "./data/latest.json" : `./data/days/${dateStr}.json`;
    const res = await fetch(`${url}?t=${Date.now()}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    state.data = await res.json();
    state.activeSlot = null;
    renderAll();
  }

  async function init() {
    const params = new URLSearchParams(window.location.search);
    if (params.get("mode") === "wallpaper") {
      document.body.classList.add("wallpaper-mode");
      setInterval(() => loadDay("latest").catch(console.error), 600000);
    }

    try {
      const archRes = await fetch(`./data/archive_index.json?t=${Date.now()}`);
      if (archRes.ok) {
        const arch = await archRes.json();
        const sel = document.getElementById("dateSelect");
        sel.innerHTML = (arch.dates || [])
          .map((d, idx) => `<option value="${idx === 0 ? "latest" : escapeHtml(d)}">${escapeHtml(d)}${idx === 0 ? " (최신)" : ""}</option>`)
          .join("");
        sel.addEventListener("change", () => loadDay(sel.value).catch(console.error));
      }
    } catch (err) {
      console.warn("archive_index load skipped:", err);
    }

    document.getElementById("searchInput").addEventListener("input", (e) => {
      state.searchQuery = e.target.value;
      renderAll();
    });

    const themeBtn = document.getElementById("themeToggle");
    themeBtn.addEventListener("click", () => {
      const root = document.documentElement;
      const next = root.getAttribute("data-theme") === "dark" ? "light" : "dark";
      root.setAttribute("data-theme", next);
      themeBtn.textContent = next === "dark" ? "라이트" : "다크";
    });

    try {
      await loadDay("latest");
    } catch (err) {
      document.getElementById("briefingBody").innerHTML =
        `<div class="empty-state">데이터를 불러오지 못했습니다: ${escapeHtml(err.message)}</div>`;
    }

    // Bind mouse-wheel pagination on each 2x3 panel
    let wheelLock = 0;
    document.querySelectorAll(".sector-grid-2x3 .panel[data-panel]").forEach((panel) => {
      panel.addEventListener(
        "wheel",
        (e) => {
          const pkey = panel.dataset.panel;
          const rows = state.data?.market?.groups?.[pkey] || [];
          const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
          if (totalPages <= 1) return;
          const now = Date.now();
          if (now - wheelLock < 220) return;
          wheelLock = now;
          e.preventDefault();
          const cur = state.pages[pkey] || 0;
          const next = e.deltaY > 0 ? Math.min(totalPages - 1, cur + 1) : Math.max(0, cur - 1);
          if (next !== cur) {
            state.pages[pkey] = next;
            const entry = PANEL_MAP.find((p) => p.key === pkey);
            if (entry) renderPanel(pkey, entry.gridId);
          }
        },
        { passive: false }
      );
    });

    // Lazy-load OHLC charts.json for instant 3D card flip candlestick charts
    fetch(`./data/charts.json?t=${Date.now()}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((c) => {
        if (c) {
          state.charts = c;
          for (const p of PANEL_MAP) {
            renderPanel(p.key, p.gridId);
          }
        }
      })
      .catch(() => {});
  }

  init();
})();
