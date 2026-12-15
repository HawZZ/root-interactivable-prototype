(function () {
  "use strict";

  const M = window.ReportModel;
  const $ = (selector) => document.querySelector(selector);
  const escape = (value) => String(value ?? "").replace(/[&<>"']/g, (char) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
  const reportsById = new Map(M.reports.map((report) => [report.id, report]));
  const types = [...new Set(M.reports.map((report) => report.type))];
  const orders = [...new Set(M.batches.map((batch) => batch.order))];
  const emptyFilters = () => ({ type: "", batch: "", order: "", product: "" });
  let filters = emptyFilters();
  let model = M.createState();
  let detail = null;
  let previewType = "日报";
  let previewAlertId = null;
  let selectedNote = "";
  let simulationTarget = M.batches[0].id;
  let simulationPhase = "issue";
  let simulationResult = "";

  const failureHeaders = ["MAC 地址", "SN", "产品", "批次号", "订单号", "签发终态", "签发失败原因", "校验终态", "校验失败原因"];
  const failureCells = (row) => [
    row.mac, row.sn, M.products[row.product], row.id, row.order,
    M.captions.issue[row.issue], row.issueReason || "—", M.captions.verify[row.verify], row.verifyReason || "—",
  ];
  const noteSets = {
    tasks: [
      ["filter", "按批次、订单或产品筛选", "日报和周报在筛选范围内重新按 MAC 去重。匹配范围为空的报告不出现在结果中。"],
      ["table", "报告任务", "批次和订单创建时已有整体报告。查看整体报告时重新计算当前状态。"],
    ],
    detail: [
      ["metrics", "终态统计和整体判定", "周期报告使用周期截止时状态；整体报告展示两个阶段的成功、失败与未操作。全部校验成功优先判 PASS。"],
      ["linked", "关联对象", "点击关联编号打开批次或订单整体报告。整体报告查询时重新读取当前状态。"],
      ["download", "下载 XLSX", "演示按当前筛选范围导出「汇总」和「失败明细」，与页面使用同一次取数。工作表布局及筛选继承待验收。"],
      ["distribution", "失败原因分布", "按阶段统计终态失败的 MAC。占比以该阶段失败台数为分母。双阶段失败在两组中各计一次，缺少原因归入「原因未记录」。"],
      ["failure", "失败明细", "签发失败或校验失败即进入明细。同一 MAC 只占一行，可同时显示两个失败原因。"],
    ],
  };
  function anchor(id) {
    const index = noteSets[detail ? "detail" : "tasks"].findIndex(([key]) => key === id);
    return `<button class="note-anchor" type="button" data-note="${id}" aria-label="查看批注 ${index + 1}">${index + 1}</button>`;
  }
  const noteHost = (id) => `data-anchor-target="${id}"`;
  const tone = (judgment) => ({ PASS: "success", OK: "primary", NG: "danger" })[judgment] || "info";
  const status = (text, color) => `<span class="tag ${color}">${escape(text)}</span>`;
  const judgmentTag = (judgment) => status(judgment, tone(judgment));
  const option = (value, label, current) => `<option value="${escape(value)}" ${value === current ? "selected" : ""}>${escape(label)}</option>`;
  function selector(id, field, label, list, current, anyLabel) {
    return `<div class="field"><label for="${id}">${label}</label><select class="select" id="${id}" data-filter="${field}">
      ${anyLabel ? option("", anyLabel, current) : ""}
      ${list.map(([value, display]) => option(value, display, current)).join("")}</select></div>`;
  }
  function filterFields(prefix, values, includeType) {
    const batchOptions = M.batches.filter((batch) => !values.order || batch.order === values.order).map((batch) => [batch.id, batch.id]);
    return (includeType ? selector(prefix + "Type", "type", "报告类型", types.map((type) => [type, type]), values.type, "全部类型") : "")
      + selector(prefix + "Order", "order", "订单号", orders.map((id) => [id, id]), values.order, "全部订单")
      + selector(prefix + "Batch", "batch", "批次号", batchOptions, values.batch, "全部批次")
      + selector(prefix + "Product", "product", "产品", Object.entries(M.products), values.product, "全部产品");
  }

  function viewFor(report) {
    if (report.start) return M.getReport(model, report, filters);
    if (filters.batch && report.type === "批次整体报告" && report.id !== filters.batch) return null;
    if (filters.order && report.type === "订单整体报告" && report.id !== filters.order) return null;
    const full = M.getReport(model, report);
    const objectBatches = M.batches.filter((batch) => report.type === "批次整体报告" ? batch.id === report.id : batch.order === report.id);
    const matches = objectBatches.some((batch) => (!filters.batch || batch.id === filters.batch)
      && (!filters.order || batch.order === filters.order) && (!filters.product || batch.product === filters.product));
    return matches ? full : null;
  }

  const taskLabel = (label) => label.split(" 至 ").map((part) => `<span class="date-part">${escape(part)}</span>`).join(" 至 <wbr>");

  function renderTasks() {
    const views = M.reports.filter((report) => !filters.type || report.type === filters.type)
      .map(viewFor).filter((view) => view && (!view.report.start || view.counts.total || ![filters.batch, filters.order, filters.product].some(Boolean)));
    $("#pageContent").innerHTML = `<div class="page-title-row">
      <div><h1 class="page-title">产测报告任务</h1><p class="page-description">查看周期终态、批次及订单整体报告</p></div>
    </div>
    <section class="panel note-host" ${noteHost("filter")}>
      ${anchor("filter")}<div class="panel-body report-filter-grid">${filterFields("task", filters, true)}
      <button class="btn" type="button" data-action="clear-filters">重置</button></div>
    </section>
    <section class="panel note-host" ${noteHost("table")}>${anchor("table")}
      <div class="panel-header"><h2 class="panel-title">报告任务</h2><span class="cell-sub">共 ${views.length} 条</span></div>
      ${views.length ? `<p class="table-scroll-hint">左右滑动查看完整统计</p><div class="table-wrap" role="region" aria-label="报告任务列表" tabindex="0"><table class="report-task-table">
        <thead><tr><th>报告类型</th><th>周期 / 编号</th><th>产品</th><th class="numeric">设备总数</th><th class="numeric">签发成功</th><th class="numeric">签发失败</th><th class="numeric">校验成功</th><th class="numeric">校验失败</th><th>整体判定</th><th>操作</th></tr></thead>
        <tbody>${views.map((view) => {
          const { counts: c, report: r } = view;
          return `<tr data-report-row="${r.id}"><td>${r.type}</td><td class="mono">${taskLabel(r.label)}</td><td>${escape(view.productNames.join("、"))}</td>
            ${[c.total, c.issue.success, c.issue.failure, c.verify.success, c.verify.failure].map((value) => `<td class="numeric">${value}</td>`).join("")}
            <td>${r.start ? "—" : judgmentTag(view.judgment)}</td><td><button class="btn text" type="button" data-open-report="${r.id}">查看</button></td></tr>`;
        }).join("")}</tbody></table></div>` : '<div class="empty-state">暂无匹配报告</div>'}
    </section>`;
  }

  function metricRows(view) {
    const c = view.counts;
    return [["设备总数", c.total], ["签发成功", c.issue.success], ["签发失败", c.issue.failure],
      ...(!view.report.start ? [["未签发", c.issue.none]] : []),
      ["校验成功", c.verify.success], ["校验失败", c.verify.failure],
      ...(!view.report.start ? [["未校验", c.verify.none]] : [])];
  }
  function reasonPanel(distribution) {
    return `<section class="panel note-host" ${noteHost("distribution")}>${anchor("distribution")}
      <div class="panel-header"><h3 class="panel-title">失败原因分布</h3><span class="cell-sub">占各阶段失败台数的比例</span></div>
      <div class="reason-grid">${distribution.map(({ phase, label, total, reasons }) =>
        `<div class="reason-stage" data-phase="${phase}">
          <h4>${label} · ${total} 台</h4>
          ${total ? reasons.map(({ name, count, percent }) => `<div class="reason-row">
            <span>${escape(name)}</span>
            <span class="reason-track" aria-hidden="true"><span style="width:${percent}%"></span></span>
            <span class="numeric">${count} 台</span><span class="numeric">${numberRate(percent)}</span>
          </div>`).join("") : '<span class="cell-sub">无失败设备</span>'}
        </div>`).join("")}
      </div>
    </section>`;
  }

  function cardReasons(distribution) {
    return `<div class="card-reasons"><strong>失败原因分布</strong>${distribution.map(({ label, total, reasons }) => {
      const items = reasons.map(({ name, count, percent }) => `<div><span>${escape(name)}</span><span>${count} 台（${numberRate(percent)}）</span></div>`);
      return `<p>${label} · ${total} 台</p>${items.join("")}`;
    }).join("")}</div>`;
  }

  function failureTable(view) {
    if (!view.failed.length) return '<div class="empty-state">当前范围无失败设备</div>';
    return `<div class="table-wrap" role="region" aria-label="设备失败明细" tabindex="0"><table class="failure-table"><thead><tr>${failureHeaders.map((label) => `<th>${label}</th>`).join("")}</tr></thead>
      <tbody>${view.failed.map((row) => `<tr data-failure-mac="${row.mac}">${failureCells(row).map((value) => `<td>${escape(value)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
  }
  const reportButtons = (ids) => ids.map((id) => `<button class="btn text mono" type="button" data-open-report="${id}">${id}</button>`).join("");

  function renderDetail() {
    const drawer = $("#reportDrawer");
    drawer.classList.toggle("open", Boolean(detail));
    $("#drawerScrim").classList.toggle("open", Boolean(detail));
    drawer.setAttribute("aria-hidden", String(!detail));
    if (!detail) return;

    const view = detail.view;
    const report = view.report;
    $("#drawerTitle").textContent = report.type;
    $("#drawerSubtitle").textContent = report.label + (report.start ? " · 周期终态" : " · 查询时刷新");
    $("#drawerContent").innerHTML = `${report.start ? `<div class="report-filter-grid drawer-filters">${filterFields("detail", detail.filters, false)}</div>` : ""}
      <div class="detail-tools note-host" ${noteHost("download")}>
        <span class="cell-sub">${report.start ? "统计范围 " + escape(report.label) : "本次查询 " + escape(detail.queriedAt)}</span>
        <div class="page-actions">${report.start ? "" : '<button class="btn" type="button" data-action="refresh-detail">刷新报告</button>'}
          <button class="btn primary" type="button" data-action="download">下载 XLSX</button>${anchor("download")}</div>
      </div>
      <section class="panel note-host" ${noteHost("metrics")}>${anchor("metrics")}
        <div class="panel-header"><h3 class="panel-title">设备汇总</h3>${report.start ? "" : judgmentTag(view.judgment)}</div>
        <div class="panel-body detail-metrics">${metricRows(view).map(([label, value]) =>
          `<div class="stat-card" data-metric="${label}"><div class="stat-label">${label}</div><div class="stat-value ${label.endsWith("失败") && value ? "danger" : ""}">${value}</div></div>`).join("")}</div>
      </section>
      ${report.type !== "批次整体报告" ? `<section class="panel note-host" ${noteHost("linked")}>${anchor("linked")}
        <div class="panel-header"><h3 class="panel-title">关联报告</h3></div>
        <div class="panel-body related-reports">
          <span>批次</span><div>${reportButtons(view.batchIds) || "—"}</div>
          ${report.start ? `<span>订单</span><div>${reportButtons(view.orderIds) || "—"}</div>` : ""}
        </div></section>` : ""}
      ${reasonPanel(view.distribution)}
      <section class="panel note-host" ${noteHost("failure")}>${anchor("failure")}
        <div class="panel-header"><h3 class="panel-title">失败明细</h3><span class="cell-sub">${view.failed.length} 台</span></div>
        ${failureTable(view)}
      </section>`;
  }

  function updateDetail() {
    detail.view = M.getReport(model, detail.report, detail.filters);
    detail.queriedAt = new Intl.DateTimeFormat("zh-CN", { timeZone: "Asia/Shanghai", timeStyle: "medium" }).format(new Date());
    renderDetail();
  }
  function openReport(id, useTaskFilters = true) {
    const report = reportsById.get(id);
    if (!report) return;
    detail = { report, filters: report.start && useTaskFilters ? { ...filters } : emptyFilters() };
    selectedNote = "";
    updateDetail();
    renderNotes();
    drawerTop();
  }
  function drawerTop() { $("#drawerContent").scrollTop = 0; }

  function renderNotes() {
    $("#annotationContext").textContent = detail ? detail.report.type : "报告任务";
    $("#annotationList").innerHTML = noteSets[detail ? "detail" : "tasks"].map(([id, title, note], index) =>
      `<button class="note-card ${selectedNote === id ? "active" : ""}" type="button" data-note="${id}">
        <span class="note-number">${index + 1}</span><span><strong>${title}</strong><span class="notes-copy">${note}</span></span>
      </button>`).join("");
  }

  const numberRate = (value) => Number(value.toFixed(2)) + "%";
  function previewCard() {
    const alert = model.alerts.find((item) => item.id === previewAlertId) || model.alerts.at(-1);
    if (previewType === "失败率告警" && !alert) return '<p class="cell-sub">跨过 5% 后可预览对应告警卡片。</p>';
    const periodic = previewType !== "失败率告警";
    const view = periodic ? M.getReport(model, M.reports.find((item) => item.type === previewType)) : null;
    const title = periodic ? `产测${previewType}｜${view.report.label}` : `产测${alert.report.type.startsWith("批次") ? "批次" : "订单"}失败率告警｜${alert.report.id}`;
    const rows = periodic ? metricRows(view).map(([key, value]) => [key, value + " 台"]) : [
      ["签发失败", `${alert.counts.issue.failure} / ${alert.counts.total}（${numberRate(alert.rates.issue)}）`],
      ["校验失败", `${alert.counts.verify.failure} / ${alert.counts.total}（${numberRate(alert.rates.verify)}）`],
      ["触发指标", alert.triggeredPhases.map((phase) => M.captions[phase].failure).join("、")],
      ["触发阈值", `${M.threshold}%`],
    ];
    const names = periodic ? view.productNames : alert.productNames;
    return `<article class="feishu-card notification-card"><h3 class="notification-title">${escape(title)}</h3><div class="feishu-card-body">
      <p class="notification-context">关联产品 ${names.length} 个 · ${escape(names.join("、"))}</p>
      <dl class="notification-group">${rows.map(([label, value]) => `<div><dt>${label}</dt><dd>${escape(value)}</dd></div>`).join("")}</dl>
      ${cardReasons(periodic ? view.distribution : alert.distribution)}
      <button class="btn text report-link" type="button" data-preview-link data-open-report="${periodic ? view.report.id : alert.report.id}">${periodic ? "查看本次报告" : "查看整体报告"} →</button>
    </div></article>`;
  }

  function renderReviewControls() {
    const report = reportsById.get(simulationTarget);
    const live = M.getReport(model, report);
    const rates = M.getRates(live.counts);
    $("#reviewControls").innerHTML = `<section class="panel review-block">
      <div class="panel-header"><h3 class="panel-title">飞书卡片预览</h3></div>
      <div class="panel-body">
        <div class="field"><label for="previewType">消息类型</label><select id="previewType" class="select">
          ${["日报", "周报", "失败率告警"].map((type) => option(type, type, previewType)).join("")}</select></div>
        <div class="preview-space">${previewCard()}</div>
      </div>
    </section>
    <section class="panel review-block">
      <div class="panel-header"><h3 class="panel-title">状态与 5% 告警演示</h3></div>
      <div class="panel-body simulation">
        <div class="field"><label for="simulationTarget">演示对象</label><select id="simulationTarget" class="select">
          ${M.reports.filter((item) => !item.start).map((item) => option(item.id, item.type + " " + item.id, simulationTarget)).join("")}</select></div>
        <p class="simulation-metrics">设备 ${live.counts.total} 台 · 签发失败 ${numberRate(rates.issue)} · 校验失败 ${numberRate(rates.verify)} ${judgmentTag(live.judgment)}</p>
        <div class="field"><label for="simulationPhase">失败率对应阶段</label><select id="simulationPhase" class="select">
          ${option("issue", "签发", simulationPhase)}${option("verify", "校验", simulationPhase)}</select></div>
        <div class="simulation-actions">${[4, 5, 6].map((value) => `<button class="btn small" type="button" data-set-rate="${value}">设为约 ${value}%</button>`).join("")}
          <button class="btn small" type="button" data-action="finish-validation">全部校验成功</button>
          <button class="btn small" type="button" data-action="repeat-failure">重复失败</button>
          <button class="btn small" type="button" data-action="reset-demo">重置演示</button>
        </div>
        <p class="cell-sub" role="status">${escape(simulationResult)}</p>
        <h4 class="panel-title">飞书告警记录 · ${model.alerts.length} 条</h4>
        ${model.alerts.length ? `<ul class="alert-list">${[...model.alerts].reverse().map((alert) => `<li>
          <strong>${alert.report.id}</strong><span>${alert.status}</span>
          <small>签发失败 ${numberRate(alert.rates.issue)} · 校验失败 ${numberRate(alert.rates.verify)}</small>
          <div class="simulation-actions"><button class="btn small text" type="button" data-preview-alert="${alert.id}">预览告警</button>
          ${alert.status === "待发送" ? `<button class="btn small text" type="button" data-dispatch-alert="${alert.id}">模拟发送成功</button>` : ""}</div>
        </li>`).join("")}</ul>` : '<p class="cell-sub">尚无跨线告警。</p>'}
        <p class="cell-sub">模拟约定：按对象合并两阶段告警，同一异常区间只发一条。两阶段都低于 5% 后恢复触发资格。空对象暂显示待判定。旧终态按事件时间回放，仅一阶段成功时取该阶段最新结果。</p>
      </div>
    </section>`;
  }

  function downloadReport() {
    const view = detail.view;
    const summary = [["报告类型", view.report.type], ["报告范围", view.report.label], ["订单筛选", detail.filters.order || "全部"],
      ["批次筛选", detail.filters.batch || "全部"], ["产品筛选", detail.filters.product ? M.products[detail.filters.product] : "全部"],
      ["关联产品", view.productNames.join("、")],
      ["取数依据", view.report.start ? "统计周期终态" : detail.queriedAt],
      ...(!view.report.start ? [["整体判定", view.judgment]] : []), ...metricRows(view)];
    summary.push([], ["失败原因分布"], ["阶段", "失败原因", "失败台数", "阶段内占比"]);
    for (const { label, total, reasons } of view.distribution) {
      if (!total) summary.push([label, "无失败设备", 0, "—"]);
      for (const { name, count, percent } of reasons) {
        summary.push([label, name, count, numberRate(percent)]);
      }
    }
    window.ReportXlsx.download(`${view.report.type}-${view.report.id}`, summary,
      [failureHeaders, ...view.failed.map(failureCells)]);
    const toast = $("#toast");
    toast.textContent = "已生成 XLSX 报告";
    toast.classList.add("show");
    clearTimeout(downloadReport.timer);
    downloadReport.timer = setTimeout(() => toast.classList.remove("show"), 2500);
  }

  function closeDetail() {
    detail = null;
    selectedNote = "";
    renderDetail();
    renderNotes();
  }

  document.addEventListener("change", (event) => {
    const target = event.target;
    const field = target.dataset.filter;
    if (field) {
      const inDrawer = target.id.startsWith("detail");
      const active = inDrawer ? detail.filters : filters;
      active[field] = target.value;
      if (field === "order" && !M.batches.some((item) => item.id === active.batch && (!active.order || item.order === active.order))) active.batch = "";
      if (inDrawer) updateDetail();
      else renderTasks();
      document.getElementById(target.id)?.focus({ preventScroll: true });
    } else if (target.id === "previewType") {
      previewType = target.value;
      previewAlertId = null;
      renderReviewControls();
    } else if (target.id === "simulationTarget" || target.id === "simulationPhase") {
      if (target.id === "simulationTarget") simulationTarget = target.value;
      else simulationPhase = target.value;
      simulationResult = "";
      renderReviewControls();
    }
  });

  function simulate(button) {
    const report = reportsById.get(simulationTarget);
    if (button.dataset.setRate) {
      simulationResult = M.setFailureLevel(model, report, simulationPhase, Number(button.dataset.setRate)) || "已提交模拟结果，请刷新整体报告。";
    } else if (button.dataset.action === "finish-validation") {
      M.continueVerification(model, report, 100);
      simulationResult = "已提交全部校验成功结果，请刷新整体报告。";
    } else if (button.dataset.action === "repeat-failure") {
      const mac = M.repeatFailure(model, report);
      simulationResult = mac ? `已模拟 ${mac} 在双成功后重复失败。` : "当前范围没有已双成功的设备。";
    } else {
      model = M.createState();
      previewAlertId = null;
      simulationResult = "已重置演示数据。";
    }
    renderTasks();
    renderReviewControls();
  }

  document.addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button) return;
    const action = button.dataset.action;
    if (button.dataset.openReport) openReport(button.dataset.openReport, !button.hasAttribute("data-preview-link"));
    else if (button.dataset.note) {
      selectedNote = button.dataset.note;
      document.querySelectorAll(".note-target-active").forEach((node) => node.classList.remove("note-target-active"));
      const panel = detail ? $("#reportDrawer") : $("#pageContent");
      panel.querySelector(`[data-anchor-target="${selectedNote}"]`)?.classList.add("note-target-active");
      renderNotes();
    } else if (action === "close-drawer") closeDetail();
    else if (action === "clear-filters") { filters = emptyFilters(); renderTasks(); }
    else if (action === "refresh-detail" && detail) updateDetail();
    else if (action === "download" && detail) downloadReport();
    else if (button.dataset.previewAlert) {
      previewType = "失败率告警";
      previewAlertId = Number(button.dataset.previewAlert);
      renderReviewControls();
    } else if (button.dataset.dispatchAlert) {
      const alert = model.alerts.find((item) => item.id === Number(button.dataset.dispatchAlert));
      if (alert?.status === "待发送") alert.status = "发送成功（模拟）";
      renderReviewControls();
    } else if (button.dataset.setRate || ["finish-validation", "repeat-failure", "reset-demo"].includes(action)) simulate(button);
  });

  $("#drawerScrim").addEventListener("click", closeDetail);
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && detail) closeDetail();
  });
  renderTasks();
  renderNotes();
  renderReviewControls();
})();
