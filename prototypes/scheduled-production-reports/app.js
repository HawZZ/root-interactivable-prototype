(function () {
  "use strict";

  const L = window.DemoLogic;
  const TYPE_LABELS = {
    DAILY: "日报",
    WEEKLY: "周报",
    BATCH_ISSUE: "整批签发",
    BATCH_VERIFY: "批次校验",
  };
  const REPORT_TEMPLATES = {
    DAILY: { title: "产测日报", section: "4.1", trigger: "每个自然日结束、到点即发；无记录且策略 SKIP 不推", required: "当日校验日志（九枚举/SN/MAC/时间）、当日上位机不通过上报、当日签发事件", attachments: "三张分类明细＋UNCLASSIFIED＋其他校验结果＋统一设备视图（含人工核对清单）" },
    WEEKLY: { title: "产测周报", section: "4.2", trigger: "每个配置周结束、到点即发；SKIP 同日报", required: "同日报，覆盖完整周区间", attachments: "同日报（按周聚合，明细可逐日分解）" },
    BATCH_ISSUE: { title: "产测批次签发报告", section: "4.3", trigger: "该批全部成员当前签发成功，每批一次；未全部成功不推（走即时告警）", required: "申请批次记录、逐成员签发状态、SN/双 MAC/三元组、同源 sign", attachments: "整批签发清单＋批次成员快照（含失败成员）" },
    BATCH_VERIFY: { title: "产测批次校验报告", section: "4.4", trigger: "该批每位成员至少一条匹配校验结果（任一结果即可），每批一次", required: "成员快照、截止前可见匹配日志、本批上位机上报", attachments: "本批三张分类明细＋UNCLASSIFIED＋其他校验结果＋统一设备视图＋不匹配日志" },
  };
  const STATUS_LABELS = {
    PENDING: "待推送",
    SENDING: "推送中",
    RETRY_WAIT: "待重试",
    UNKNOWN: "结果未知",
    SUCCEEDED: "已推送",
    FAILED: "推送失败",
    FAILED_FINAL: "终态失败",
    SKIPPED: "已跳过",
  };
  const SCENARIOS = [
    ["standard", "标准报告：九枚举"],
    ["mixed", "混合签名顺序"],
    ["failure", "终态失败与恢复"],
    ["mapping", "缺 BLE MAC 映射"],
    ["secret", "完整秘密等值屏蔽"],
    ["late", "晚到记录与人工修订"],
    ["partial", "部分接入（何工源未接入）"],
    ["unclassified", "未分类上报（UNCLASSIFIED）"],
    ["dataconflict", "MAC 冲突与 SN 不一致"],
    ["empty", "空周期与配置分支"],
  ];

  const reports = [
    { id: "RPT-DAILY-20261130", type: "DAILY", scenario: "standard", period: "2026-11-30", status: "SUCCEEDED", dataVersion: 1, requestCount: 10, failureCount: 2, memberText: "4/4", updated: "2026-12-01 08:10:00" },
    { id: "RPT-WEEKLY-2026W49", type: "WEEKLY", scenario: "standard", period: "2026-11-30 至 2026-12-06", status: "PENDING", dataVersion: 1, requestCount: 10, failureCount: 2, memberText: "按批次分组", updated: "2026-12-01 08:11:00" },
    { id: "RPT-BI-BN20230501", type: "BATCH_ISSUE", scenario: "mapping", period: "BN20230501", status: "SUCCEEDED", dataVersion: 1, requestCount: 5, failureCount: 0, memberText: "4/4", updated: "2026-11-30 08:05:00" },
    { id: "RPT-BV-BN20230501", type: "BATCH_VERIFY", scenario: "standard", period: "BN20230501", status: "PENDING", dataVersion: 1, requestCount: 10, failureCount: 2, memberText: "4/4", updated: "2026-11-30 10:00:00" },
    { id: "RPT-BI-BN20230502", type: "BATCH_ISSUE", scenario: "failure", period: "BN20230501 · 异常演示", status: "FAILED_FINAL", dataVersion: 1, requestCount: 5, failureCount: 1, memberText: "3/4", updated: "2026-11-30 08:10:00" },
  ];
  reports.forEach((report) => { report.pushStatus = report.status; });

  const lateItems = [
    { lateId: "LATE-001-D", sourceEventId: "V-LATE-001", targetType: "DAILY", targetReportId: "RPT-DAILY-20261130", targetLabel: "2026-11-30 日报", businessTime: "2026-11-30 09:55:00", ingestedAt: "2026-11-30 10:05:00", status: "PENDING", result: "MISMATCH" },
    { lateId: "LATE-001-B", sourceEventId: "V-LATE-001", targetType: "BATCH_VERIFY", targetReportId: "RPT-BV-BN20230501", targetLabel: "BN20230501 批次校验", businessTime: "2026-11-30 09:55:00", ingestedAt: "2026-11-30 10:05:00", status: "PENDING", result: "MISMATCH" },
    { lateId: "LATE-002-D", sourceEventId: "V-LATE-002", targetType: "DAILY", targetReportId: "RPT-DAILY-20261130", targetLabel: "2026-11-30 日报", businessTime: "2026-11-30 09:56:00", ingestedAt: "2026-11-30 10:06:00", status: "PENDING", result: "SUCCESS" },
  ];

  const state = {
    page: "tasks",
    filters: { query: "", type: "ALL", status: "ALL" },
    loading: false,
    logicScenarioId: "standard",
    logicSource: "VERIFY",
    exceptionTab: "LATE",
    activeReportId: "RPT-DAILY-20261130",
    reportType: "DAILY",
    scenarioId: "standard",
    scenario: L.createScenario("standard"),
    drawerOpen: false,
    drawerTab: "message",
    pushScenario: "success",
    pushStatus: "SUCCEEDED",
    pushAttempts: [],
    zeroDataPolicy: "PUSH",
    linkState: "OK",
    activeLateId: null,
    resolvedSources: new Set(),
    revisionHistory: [],
    activeNote: null,
  };

  const $ = (selector) => document.querySelector(selector);
  const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
  const selected = (actual, expected) => actual === expected ? "selected" : "";
  const currentReport = () => reports.find((report) => report.id === state.activeReportId) || reports[0];
  const targetReport = (id) => reports.find((report) => report.id === id);
  const statusTag = (status) => {
    const tone = status === "SUCCEEDED" ? "success" : status === "FAILED" || status === "FAILED_FINAL" ? "danger" : status === "PENDING" || status === "RETRY_WAIT" || status === "UNKNOWN" ? "warning" : "info";
    return `<span class="tag ${tone}">${esc(STATUS_LABELS[status] || status)}</span>`;
  };
  const resultTag = (result) => {
    const tone = result === "SUCCESS" ? "success" : result === "MISMATCH" || result === "NOT_FOUND" ? "danger" : result === "DUPLICATE" ? "info" : "warning";
    return `<span class="tag ${tone}" title="${esc(result)}">${esc(L.RESULT_LABELS[result] || result)}</span>`;
  };
  const anchor = (number, target) => `<button class="note-anchor" type="button" data-note="${number}" data-target="${target}" aria-label="查看批注 ${number}">${number}</button>`;
  const options = (items, actual) => items.map(([value, label]) => `<option value="${esc(value)}" ${selected(actual, value)}>${esc(label)}</option>`).join("");

  const NOTES = {
    templates: [
      { title: "四份推送报告（PRD 第 4 章）", location: "四报告推送样式 > 页头", lines: ["交付物：日报、周报、批次签发报告、批次校验报告——每份独立定义触发时机、模板、必需数据。", "配套规则（非独立报告）：签发失败即时告警、晚到修订。", "点击卡片进入对应报告的交互预览（含模拟推送、汇总、CSV、取数链路）。"] },
    ],
    tasks: [
      { title: "演示边界与评审状态", location: "报告任务 > 页面标题", lines: ["说明：用于确认报告内容、取数和推送反馈，不是生产页面截图。", "状态：需求共识已达成（MAGI R18/REQ-V8 三角色 PASS）；技术契约与交付取证另行。", "原型备注：所有 SN、MAC、sign 和报告均为虚构数据。"], assumption: true },
      { title: "报告概览", location: "报告任务 > 汇总卡片", lines: ["内容：已推送、待推送、异常告警和晚到待处理分别计数。", "交互：模拟推送或人工修订后，相关计数随状态更新。"] },
      { title: "筛选与刷新", location: "报告任务 > 筛选区", lines: ["字段：报告 ID/批次、报告类型、推送状态。", "交互：查询应用条件；重置恢复全部；刷新展示加载反馈。", "空态：无命中时显示暂无匹配报告，不伪造记录。"] },
      { title: "报告列表", location: "报告任务 > 报告表格", lines: ["内容：报告身份、周期/批次、校验与失败数、成员完成度、版本和推送状态。", "规则：请求次数不等于设备数；成员指标不与事件数混用。"] },
      { title: "报告预览入口", location: "报告任务 > 操作列 > 预览", lines: ["点击后：打开报告抽屉，可切换飞书消息、汇总、CSV 和取数链路。", "后续：模拟推送只更新本地状态，不发送网络请求。"] },
    ],
    logic: [
      { title: "可执行的演示场景", location: "取数逻辑 > 演示场景", lines: ["交互：切换场景会重新创建输入并调用 logic.js 的计算函数。", "覆盖：九枚举、混合签名、终态失败、缺 BLE、秘密等值、晚到、部分接入、未分类、MAC 冲突与空周期。"], assumption: true },
      { title: "取数链路", location: "取数逻辑 > 五步流程", lines: ["路径：配置周期 → 可见快照 → 成员匹配 → 聚合 → 同版报告。", "规则：业务时间与可见性同时满足；晚到记录不补入原 FINAL 报告。"] },
      { title: "汇总与计数公式", location: "取数逻辑 > 统计卡片与公式", lines: ["校验失败 = MISMATCH + NOT_FOUND（≡固件校验异常，同一集合不重复计数）。", "设备去重 = MAC 唯一标识（用户裁定）：同类型 MAC 相同即一台；MAC 冲突算一台+数据问题标记；双 MAC 全缺进待核、总体 UNKNOWN。", "签发成功事件包含重复成功，不等于完成成员数。"] },
      { title: "源记录表", location: "取数逻辑 > 校验日志/签发记录", lines: ["交互：切换来源查看本次计算实际使用的输入。", "字段：业务时间、入库时间、批次、SN、MAC、结果、可见性和签名一致性。", "证据边界：这些是构造数据，不是生产日志。"] },
      { title: "期末与成员范围待评审", location: "取数逻辑 > 规则说明", lines: ["已确认：日/周成员状态按业务期末回放。", "待评审：期末使用哪一版成员快照，以及哪些批次进入本期汇总。", "处理：未确认前不展示推测的跨期增员结果。"], assumption: true },
    ],
    "exceptions-late": [
      { title: "独立晚到队列", location: "晚到与重试 > 晚到待处理", lines: ["触发：业务时间属于既有报告，但记录生成后才可见。", "结果：原 FINAL 报告不变；队列记录 PENDING 并关联目标。"] },
      { title: "同一来源的多个目标", location: "晚到与重试 > 目标报告", lines: ["演示：V-LATE-001 分别关联日报和批次校验，可各自独立修订。", "待评审：多目标事务、空目标绑定与 IGNORED 恢复规则。", "原则：处理一个目标不代表其他目标已经修订。"], assumption: true },
      { title: "人工修订", location: "晚到与重试 > 操作 > 人工修订", lines: ["点击后：查看原版本、新版本和计数变化，再确认。", "规则：以最新 FINAL 为基线累计继承；同一目标同一来源只首次补录一次。", "批次差异：冻结原 sourceCutoff，不重算完成时间。"] },
      { title: "修订历史", location: "晚到与重试 > 修订记录", lines: ["内容：来源、目标、旧版、新版和处理状态。", "交互：连续处理 V-LATE-001 与 V-LATE-002 可看到日报版本递增且历史计数不回退。"] },
    ],
    "exceptions-push": [
      { title: "推送任务", location: "晚到与重试 > 推送任务", lines: ["内容：报告、接收群、推送状态、attempt 和配置版本。", "入口：点击“打开推送”回到对应报告的模拟推送面板。"] },
      { title: "回执状态机", location: "推送任务 > 状态", lines: ["状态：PENDING/SENDING/RETRY_WAIT/UNKNOWN/SUCCEEDED/FAILED。", "规则：code=0 成功；11232 有界重试；配置错误不盲重；超时进入 UNKNOWN。"] },
      { title: "人工补偿", location: "推送任务 > 恢复", lines: ["UNKNOWN：查到消息后转 SUCCEEDED，或原任务新增 attempt 补偿。", "FAILED：修复配置后回原任务。", "边界：外部消息可能重复，不宣称飞书 exactly-once。"] },
      { title: "技术配置", location: "推送任务 > 配置版本", lines: ["实际群、Webhook、安全设置、重试预算由技术受控定义。", "原型备注：演示使用虚拟群“品质产测通报群”，不对应真实群或 Webhook。"], assumption: true },
    ],
    "drawer-message": [
      { title: "报告类型与演示场景", location: "报告抽屉 > 顶部配置", lines: ["交互：切换日报、周报、整批签发、批次校验；场景用于构造边界输入。", "状态：切换后重新计算报告，不沿用前一场景的推送结果。"] },
      { title: "飞书消息样式", location: "报告抽屉 > 飞书消息", lines: ["布局：标题 → 统计范围 → 汇总 → 异常提示 → 版本 → 明细链接 → 生成时间。", "内容：日报/周报显示事件汇总；批次报告显示成员完成度；失败批次显示异常告警。", "秘密：卡片不包含业务 sign、deviceSecret 或完整明细。"] },
      { title: "报告明细入口（方案 A）", location: "飞书卡片 > 查看本次报告", lines: ["落点：产测平台报告明细页 /reports/{reportId}?v={dataVersion}，四份报告复用同一页。", "能力边界：自定义机器人卡片仅支持 open_url 跳转，不支持点击回调（飞书官方）。", "鉴权：平台登录态＋报告权限；无权限/登录失效只显示原因，不展示内容。", "点击后：正常进入同版汇总；无权限/登录失效进入明确不可读状态。不采用临时公开页或飞书文档托管明细。"] },
      { title: "模拟推送", location: "报告抽屉 > 推送控制", lines: ["交互：选择成功、限频后成功、配置错误或超时未知，再点击模拟推送。", "状态：SENDING 时按钮禁用；RETRY_WAIT 可重试；FAILED 修复后补偿；UNKNOWN 人工确认或补偿。", "限制：仅本地状态变化，无网络请求。"] },
    ],
    "drawer-summary": [
      { title: "九种原始结果与三类异常", location: "报告抽屉 > 汇总数据 > 校验汇总", lines: ["内容：每种结果显示请求数、去重设备数；失败组（MISMATCH+NOT_FOUND）≡固件校验异常，其他七类只在其他校验结果明细。", "上位机分项：UNCLASSIFIED 单列；未接入/部分接入/无积极证据显示 NOT_COLLECTED/UNKNOWN，不写真实 0。", "设备去重：MAC 唯一标识；MAC 冲突算一台+数据问题标记、问题数与台数同行并列；缺 MAC 待核时总体 UNKNOWN。"] },
      { title: "签发汇总", location: "报告抽屉 > 汇总数据 > 签发汇总", lines: ["内容：成功/失败事件、当前成功成员、未修正失败成员和映射完整度。", "示例：标准场景成功事件 5、完成成员 4，避免把重试当成新增设备。"] },
      { title: "报告身份与版本", location: "报告抽屉 > 汇总数据 > 报告信息", lines: ["内容：报告类型、scope、业务截止、可见快照、数据版本和配置版本。", "规则：同一 reportId/dataVersion 内容不可变；晚到只能人工修订。"] },
    ],
    "drawer-csv": [
      { title: "CSV 字段与格式", location: "报告抽屉 > 明细 CSV", lines: ["格式：UTF-8 CSV；字段含 SN、双 MAC、sign/signType、签发结果、请求关联和映射状态。", "批次成员快照随申请形成即可见（含失败/待处理成员），标注当前态＋更新时间，历史失败可追溯。", "缺失：字段为空并标记 INCOMPLETE，不猜配。"] },
      { title: "sign 同源与秘密屏蔽", location: "明细 CSV > sign 列", lines: ["来源：签发时生成并保存，后续校验复用。", "等值：若 sign 等于完整 deviceSecret，CSV sign 留空并显示 BLOCKED_SECRET_EQUAL。", "隔离：原始 sign 不进入飞书卡片或公开链接。"] },
      { title: "链接权限与过期", location: "明细 CSV > 链接状态", lines: ["交互：切换正常、无权限、已过期。", "结果：正常时可预览和下载；无权限/过期只显示原因，不显示 CSV 内容。"] },
      { title: "本地下载", location: "明细 CSV > 下载演示 CSV", lines: ["点击后：由当前场景生成并下载本地 CSV。", "内容：不读取生产接口，不包含真实秘密。"] },
    ],
    "drawer-lineage": [
      { title: "字段血缘", location: "报告抽屉 > 取数链路 > 字段来源", lines: ["校验：receiveTime、batchNumber、SN、MAC、result。", "签发：issueResultTime、requestId、成员状态、双 MAC。", "新增依赖：签发 sign、issuedAt/requestId 和校验 sign/signType 需平台补齐可信血缘。"] },
      { title: "逐次签名与最后一条", location: "取数链路 > 签名核对", lines: ["规则：每次尝试单独保存 MATCHED/MISMATCH。", "归约：按 receiveTime + sourceEventId 取最后一次；零次为 NOT_VERIFIED。", "保留：全部尝试与请求次数不因单行归约减少。"] },
      { title: "证据限制", location: "取数链路 > 公开证据", lines: ["Swagger 证明 schema，不证明真实生产日志或新增字段已落库。", "当前页面 401，未读取生产记录。", "下游：真实字段、文件权限、并发任务和飞书回执仍需验收。"], assumption: true },
    ],
    revision: [
      { title: "原报告不可变", location: "人工修订 > 原版本", lines: ["说明：保留原 reportId、原 dataVersion 和原文件。", "禁止：直接追加晚到记录或覆盖受控链接内容。"] },
      { title: "累计修订与恰好一次", location: "人工修订 > 新版本", lines: ["规则：以最新 FINAL 为基线，保留此前已补录内容。", "去重：同一来源对同一目标只执行一次首次补录；后续版本继承不算重复。", "一致性：报告版本和队列状态需同事务提交。"] },
      { title: "多目标独立处理", location: "人工修订 > 目标报告", lines: ["演示：日报与批次报告分别生成新版本。", "待评审：并发多目标、空目标和 IGNORED 恢复仍需技术契约闭合。"], assumption: true },
      { title: "批次截止不变", location: "人工修订 > 校验范围", lines: ["仅 BATCH_VERIFY：冻结原 sourceCutoff 和成员快照。", "结果：只补入截止前晚到记录；截止后的新记录不进入该修订。"] },
    ],
  };

  function scenarioWithVisibility() {
    const scenario = L.createScenario(state.scenarioId);
    scenario.logs.forEach((log) => {
      if (state.resolvedSources.has(`${log.sourceEventId}:${state.reportType}`)) log.visible = true;
    });
    return scenario;
  }

  function currentData() {
    const scenario = scenarioWithVisibility();
    const isBatchVerify = state.reportType === "BATCH_VERIFY";
    const verification = L.computeVerification(scenario.logs, isBatchVerify ? {
      members: scenario.members,
      batchNumber: scenario.batchNumber,
      cutoff: scenario.sourceCutoff,
    } : {});
    const issue = L.computeIssue(scenario.members, scenario.issueEvents);
    const signMatches = L.computeSignMatch(scenario, state.reportType, { cutoff: scenario.sourceCutoff });
    const upc = L.computeUpc(scenario.upcLogs, scenario.upcSources);
    return { scenario, verification, issue, signMatches, upc };
  }

  function renderAnnotations() {
    let key = state.page === "exceptions" ? `exceptions-${state.exceptionTab.toLowerCase()}` : state.page;
    let context = state.page === "tasks" ? "报告任务" : state.page === "logic" ? "取数逻辑" : state.page === "templates" ? "四报告推送样式" : "晚到与重试";
    if (state.drawerOpen) {
      key = `drawer-${state.drawerTab}`;
      context = `报告预览 > ${{ message: "飞书消息", summary: "汇总数据", csv: "明细 CSV", lineage: "取数链路" }[state.drawerTab]}`;
    }
    if (state.activeLateId) {
      key = "revision";
      context = "晚到待处理 > 人工修订弹窗";
    }
    const notes = NOTES[key] || NOTES.tasks;
    $("#annotationContext").textContent = context;
    $("#annotationList").innerHTML = notes.map((note, index) => {
      const number = index + 1;
      return `<button class="note-card ${state.activeNote === number ? "active" : ""}" type="button" data-note-card="${number}">
        <span class="note-number">${number}</span>
        <span>
          <h3>${esc(note.title)}</h3>
          <span class="note-location">关联位置：${esc(note.location)}</span>
          <ul>${note.lines.map((line) => `<li class="${note.assumption ? "assumption" : ""}">${esc(line)}</li>`).join("")}</ul>
        </span>
      </button>`;
    }).join("");
  }

  function renderStats() {
    const pushed = reports.filter((report) => report.pushStatus === "SUCCEEDED").length;
    const pending = reports.filter((report) => ["PENDING", "RETRY_WAIT", "UNKNOWN"].includes(report.pushStatus)).length;
    const failed = reports.filter((report) => ["FAILED", "FAILED_FINAL"].includes(report.pushStatus)).length;
    const late = lateItems.filter((item) => item.status === "PENDING").length;
    return `<div class="stat-grid note-host" data-anchor-target="task-stats">
      ${anchor(2, "task-stats")}
      <section class="stat-card"><div class="stat-label">已推送报告</div><div class="stat-value success">${pushed}</div><div class="stat-foot">仅演示任务</div></section>
      <section class="stat-card"><div class="stat-label">待处理推送</div><div class="stat-value warning">${pending}</div><div class="stat-foot">待推送 / 待重试 / 未知</div></section>
      <section class="stat-card"><div class="stat-label">异常告警</div><div class="stat-value danger">${failed}</div><div class="stat-foot">含终态签发失败</div></section>
      <section class="stat-card"><div class="stat-label">晚到待处理</div><div class="stat-value warning">${late}</div><div class="stat-foot">按目标报告分别处理</div></section>
    </div>`;
  }

  function filteredReports() {
    const query = state.filters.query.trim().toLowerCase();
    return reports.filter((report) => {
      const queryHit = !query || `${report.id} ${report.period}`.toLowerCase().includes(query);
      const typeHit = state.filters.type === "ALL" || report.type === state.filters.type;
      const statusHit = state.filters.status === "ALL" || report.pushStatus === state.filters.status;
      return queryHit && typeHit && statusHit;
    });
  }

  function renderTasks() {
    const rows = filteredReports();
    return `<div class="page-title-row note-host" data-anchor-target="task-intro">
      ${anchor(1, "task-intro")}
      <div><h1 class="page-title">产测定时报告</h1><p class="page-description">统一查看日/周/批次报告、受控明细和飞书推送状态。</p></div>
      <div class="page-actions"><button class="btn" type="button" data-action="refresh" ${state.loading ? "disabled" : ""}>${state.loading ? "刷新中…" : "刷新"}</button><button class="btn primary" type="button" data-action="preview" data-id="RPT-DAILY-20261130">预览今日报告</button></div>
    </div>
    ${state.loading ? '<div class="loading-bar"></div>' : ""}
    ${renderStats()}
    <section class="panel note-host" data-anchor-target="task-filters">
      ${anchor(3, "task-filters")}
      <div class="panel-body">
        <div class="filter-grid">
          <div class="field"><label for="filterQuery">报告 ID / 批次</label><input class="input" id="filterQuery" value="${esc(state.filters.query)}" placeholder="输入报告 ID 或批次号" /></div>
          <div class="field"><label for="filterType">报告类型</label><select class="select" id="filterType"><option value="ALL">全部类型</option>${options(Object.entries(TYPE_LABELS), state.filters.type)}</select></div>
          <div class="field"><label for="filterStatus">推送状态</label><select class="select" id="filterStatus"><option value="ALL">全部状态</option>${options([...new Set(reports.map((report) => report.pushStatus))].map((value) => [value, STATUS_LABELS[value] || value]), state.filters.status)}</select></div>
          <div class="filter-actions"><button class="btn primary" type="button" data-action="query">查询</button><button class="btn" type="button" data-action="reset">重置</button></div>
        </div>
      </div>
    </section>
    <section class="panel note-host" data-anchor-target="task-table">
      ${anchor(4, "task-table")}
      <div class="panel-header"><div><h2 class="panel-title">报告任务</h2><div class="panel-subtitle">共 ${rows.length} 条当前筛选结果</div></div><span class="tag info">演示数据</span></div>
      <div class="table-wrap">
        ${rows.length ? `<table><thead><tr><th>报告 ID</th><th>类型</th><th>周期 / 批次</th><th class="numeric">校验请求</th><th class="numeric">校验失败</th><th>成员完成</th><th>数据版本</th><th>推送状态</th><th>操作</th></tr></thead><tbody>${rows.map((report) => `<tr>
          <td><span class="cell-main mono">${esc(report.id)}</span><div class="cell-sub">${esc(report.updated)}</div></td>
          <td>${esc(TYPE_LABELS[report.type])}</td><td>${esc(report.period)}</td><td class="numeric">${report.requestCount}</td><td class="numeric">${report.failureCount}</td><td>${esc(report.memberText)}</td><td>v${report.dataVersion}</td><td>${statusTag(report.pushStatus)}</td>
          <td><button class="btn text note-host" type="button" data-action="preview" data-id="${esc(report.id)}" data-anchor-target="task-preview">预览${anchor(5, "task-preview")}</button></td>
        </tr>`).join("")}</tbody></table>` : `<div class="empty-state"><div class="empty-icon">∅</div><div class="cell-main">暂无匹配报告</div><div>请调整筛选条件，或点击重置恢复全部演示报告。</div></div>`}
      </div>
      <div class="pagination"><span>共 ${rows.length} 条</span><span>10 条/页</span><button class="page-button" disabled>‹</button><button class="page-button current">1</button><button class="page-button" disabled>›</button></div>
    </section>`;
  }

  function renderTemplates() {
    const types = ["DAILY", "WEEKLY", "BATCH_ISSUE", "BATCH_VERIFY"];
    return `<div class="page-title-row"><div><h1 class="page-title">四份推送报告 · 样式对照</h1><p class="page-description">PRD 第 4 章四份报告的触发时机、必需数据与实际飞书推送样式。点击卡片可进入该报告的交互预览。</p></div></div>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:18px">
      ${types.map((type) => {
        const meta = REPORT_TEMPLATES[type];
        return `<section class="panel"><div class="panel-header"><div><h2 class="panel-title">${esc(meta.title)}</h2><div class="panel-subtitle">PRD §${esc(meta.section)}</div></div></div>
        <div class="panel-body">
          <div class="source-row"><strong>触发时机</strong><span>${esc(meta.trigger)}</span></div>
          <div class="source-row"><strong>必需数据</strong><span>${esc(meta.required)}</span></div>
          <div class="source-row"><strong>随附明细</strong><span>${esc(meta.attachments)}</span></div>
          <div style="margin-top:12px">${renderMiniCard(type)}</div>
          <div class="page-actions" style="margin-top:12px"><button class="btn primary" type="button" data-action="preview-template" data-type="${type}">进入该报告交互预览</button></div>
        </div></section>`;
      }).join("")}
    </div>`;
  }

  function renderMiniCard(type) {
    // 用 standard 场景的真实计算渲染一张静态迷你飞书卡片（仅样式预览）
    const scenario = L.createScenario("standard");
    const v = L.computeVerification(scenario.logs, type === "BATCH_VERIFY" ? { members: scenario.members, batchNumber: scenario.batchNumber, cutoff: scenario.sourceCutoff } : {});
    const i = L.computeIssue(scenario.members, scenario.issueEvents);
    const u = L.computeUpc(scenario.upcLogs, scenario.upcSources);
    const meta = REPORT_TEMPLATES[type];
    let body = "";
    if (type === "DAILY" || type === "WEEKLY") {
      body = `校验请求 ${v.requestCountTotal}；校验失败 ${v.failureRequestCount}<br>产测异常：固件校验 ${v.failureRequestCount}；三元组写入/回读 0；SN 回读 0<br>未分类：记录 0；总体去重设备 ${u.distinctDeviceCount ?? "UNKNOWN"} 台<br>签发事件：成功 ${i.successEventCount}，失败 ${i.failureEventCount}<br>异常提示：无`;
    } else if (type === "BATCH_ISSUE") {
      body = `签发成员完成 ${i.completedMemberCount}/${i.expectedMemberCount}（全部成功）<br>签发事件：成功 ${i.successEventCount}，失败 ${i.failureEventCount}<br>映射完整 ${i.mappingCompleteMemberCount}；缺失 ${i.mappingIncompleteMemberCount}<br>签名一致性汇总；异常提示：无`;
    } else {
      body = `校验已有结果成员 ${v.matchedMemberCount}/${v.expectedMemberCount}<br>校验失败 ${v.failureRequestCount}（≡固件校验异常）<br>产测异常与未分类分项、总体去重设备<br>异常提示：无`;
    }
    return `<div class="feishu-window"><article class="feishu-card"><div class="feishu-card-head"><span class="bot-avatar">产</span><div><div class="feishu-card-title">${esc(meta.title)}｜${type.startsWith("BATCH") ? "BN20230501" : type === "DAILY" ? "2026-11-30" : "2026W49"}</div><div class="feishu-card-time">产测报告机器人 · 样式预览</div></div></div><div class="feishu-card-body"><div class="mini-note">${body}</div><div class="message-version" style="margin-top:8px">数据版本 v1 · 配置 cfg-demo-01</div></div></article></div>`;
  }

  function renderLogic() {
    const scenario = L.createScenario(state.logicScenarioId);
    const verification = L.computeVerification(scenario.logs);
    const issue = L.computeIssue(scenario.members, scenario.issueEvents);
    const upc = L.computeUpc(scenario.upcLogs, scenario.upcSources);
    const deviceText = verification.distinctDeviceCount === null ? "未知" : verification.distinctDeviceCount;
    const sourceTable = state.logicSource === "VERIFY" ? renderVerifySource(scenario) : renderIssueSource(scenario);
    return `<div class="page-title-row"><div><h1 class="page-title">取数逻辑</h1><p class="page-description">使用同一份构造输入，现场复算报告汇总、成员完成与导出结果。</p></div><button class="btn primary" type="button" data-action="recalculate" ${state.loading ? "disabled" : ""}>${state.loading ? "计算中…" : "重新计算"}</button></div>
    ${state.loading ? '<div class="loading-bar"></div>' : ""}
    <section class="panel note-host" data-anchor-target="logic-scenario">${anchor(1, "logic-scenario")}<div class="panel-body"><div class="inline-controls"><div class="field"><label for="logicScenario">演示场景</label><select class="select" id="logicScenario">${options(SCENARIOS, state.logicScenarioId)}</select><span class="field-help">切换后由 logic.js 重新生成输入，不读取生产数据。</span></div><div class="field"><label>当前输入</label><div><span class="tag primary">${esc(scenario.batchNumber)}</span> <span class="tag info">${esc(scenario.memberSnapshotVersion)}</span></div></div></div></div></section>
    <section class="panel note-host" data-anchor-target="logic-flow">${anchor(2, "logic-flow")}<div class="panel-header"><h2 class="panel-title">取数链路</h2></div><div class="panel-body"><div class="logic-flow">
      <div class="logic-step"><strong>01 配置周期</strong><span>时区、周期、scope、接收群和零数据策略。</span></div>
      <div class="logic-step"><strong>02 可见快照</strong><span>业务时间与可见高水位同时生效。</span></div>
      <div class="logic-step"><strong>03 成员匹配</strong><span>批次 + SN + 规范化 MAC 联合匹配。</span></div>
      <div class="logic-step"><strong>04 聚合计数</strong><span>请求、事件、成员、设备分别计算。</span></div>
      <div class="logic-step"><strong>05 同版输出</strong><span>JSON、CSV 和飞书摘要引用同版文件。</span></div>
    </div></div></section>
    <div class="stat-grid note-host" data-anchor-target="logic-summary">${anchor(3, "logic-summary")}
      <section class="stat-card"><div class="stat-label">校验请求</div><div class="stat-value">${verification.requestCountTotal}</div><div class="stat-foot">九枚举求和</div></section>
      <section class="stat-card"><div class="stat-label">校验失败</div><div class="stat-value danger">${verification.failureRequestCount}</div><div class="stat-foot">MISMATCH + NOT_FOUND</div></section>
      <section class="stat-card"><div class="stat-label">去重设备</div><div class="stat-value ${verification.identityConflict ? "warning" : ""}">${deviceText}</div><div class="stat-foot">${verification.distinctDeviceStatus}</div></section>
      <section class="stat-card"><div class="stat-label">签发事件 / 成功成员</div><div class="stat-value">${issue.successEventCount} / ${issue.completedMemberCount}</div><div class="stat-foot">重复成功不增加成员</div></section>
    </div>
    <section class="panel"><div class="panel-header"><h2 class="panel-title">计算公式</h2></div><div class="panel-body"><div class="formula">failureRequestCount = MISMATCH(${verification.counts.MISMATCH}) + NOT_FOUND(${verification.counts.NOT_FOUND}) = ${verification.failureRequestCount}（≡固件校验异常，同一集合不重复计数）<br>deviceKey = MAC 唯一标识（同类型规范化 MAC 相同即一台）；MAC 冲突算一台+数据问题标记（${verification.dataIssueDeviceCount} 台）；双 MAC 全缺待核 ${verification.pendingReviewCount} 条时总体 UNKNOWN<br>successEventCount = ${issue.successEventCount}；completedMemberCount = ${issue.completedMemberCount}；二者不可混用<br>上位机分项：${upc.totalStatus}（NOT_COLLECTED/真实 0/UNKNOWN 三态区分；UNCLASSIFIED 单列）</div></div></section>
    <section class="panel note-host" data-anchor-target="logic-source">${anchor(4, "logic-source")}<div class="panel-header"><div><h2 class="panel-title">本次源记录</h2><div class="panel-subtitle">输入记录与上方计算结果一一对应</div></div><div class="segmented"><button type="button" data-action="logic-source" data-source="VERIFY" aria-current="${state.logicSource === "VERIFY"}">校验日志</button><button type="button" data-action="logic-source" data-source="ISSUE" aria-current="${state.logicSource === "ISSUE"}">签发记录</button></div></div>${sourceTable}</section>
    <section class="panel note-host" data-anchor-target="logic-open">${anchor(5, "logic-open")}<div class="panel-body"><span class="tag warning">待评审</span><span class="mini-note"> 日/周已确定按期末状态回放；期末成员快照版本与本期批次纳入条件仍在 PRD 第 7 节保留，不在演示中推测。</span></div></section>`;
  }

  function renderVerifySource(scenario) {
    if (!scenario.logs.length) return '<div class="empty-state"><div class="empty-icon">∅</div>当前场景没有校验记录；零记录按 PUSH/SKIP 配置处理。</div>';
    return `<div class="table-wrap"><table><thead><tr><th>来源 ID</th><th>接收时间</th><th>入库可见时间</th><th>批次</th><th>SN / MAC</th><th>结果</th><th>可见</th><th>签名一致性</th></tr></thead><tbody>${scenario.logs.map((log) => {
      const member = scenario.members.find((item) => item.sn === log.sn);
      const match = member ? (member.sign === log.sign ? "MATCHED" : "MISMATCH") : "NON_MEMBER";
      return `<tr><td class="mono">${esc(log.sourceEventId)}</td><td class="mono">${esc(log.receiveTime)}</td><td class="mono">${esc(log.ingestedAt)}</td><td>${esc(log.batchNumber || "—")}</td><td><span class="cell-main">${esc(log.sn)}</span><div class="cell-sub mono">${esc(log.mac)}</div></td><td>${resultTag(log.result)}</td><td>${log.visible ? '<span class="tag success">是</span>' : '<span class="tag warning">晚到</span>'}</td><td><span class="tag ${match === "MATCHED" ? "success" : match === "MISMATCH" ? "danger" : "info"}">${match}</span></td></tr>`;
    }).join("")}</tbody></table></div>`;
  }

  function renderIssueSource(scenario) {
    if (!scenario.issueEvents.length) return '<div class="empty-state"><div class="empty-icon">∅</div>当前场景没有签发事件。</div>';
    return `<div class="table-wrap"><table><thead><tr><th>事件 ID</th><th>结果时间</th><th>SN / MAC</th><th>事件结果</th><th>请求 ID</th><th>重试关联</th></tr></thead><tbody>${scenario.issueEvents.map((event) => `<tr><td class="mono">${esc(event.sourceEventId)}</td><td class="mono">${esc(event.issueResultTime)}</td><td><span class="cell-main">${esc(event.sn)}</span><div class="cell-sub mono">${esc(event.mac)}</div></td><td>${event.result === "SUCCESS" ? '<span class="tag success">成功</span>' : '<span class="tag danger">失败</span>'}</td><td class="mono">${esc(event.requestId)}</td><td class="mono">${esc(event.retryOf || "—")}</td></tr>`).join("")}</tbody></table></div>`;
  }

  function renderExceptions() {
    const pending = lateItems.filter((item) => item.status === "PENDING").length;
    return `<div class="page-title-row"><div><h1 class="page-title">晚到与重试</h1><p class="page-description">分别处理报告版本和推送任务，避免原报告被改写或异常无恢复路径。</p></div><span class="tag warning">${pending} 条晚到待处理</span></div>
    <section class="panel"><div class="panel-body"><div class="segmented"><button type="button" data-action="exception-tab" data-tab="LATE" aria-current="${state.exceptionTab === "LATE"}">晚到待处理</button><button type="button" data-action="exception-tab" data-tab="PUSH" aria-current="${state.exceptionTab === "PUSH"}">推送任务</button></div></div></section>
    ${state.exceptionTab === "LATE" ? renderLateQueue() : renderPushTasks()}`;
  }

  function renderLateQueue() {
    return `<section class="panel note-host" data-anchor-target="late-queue">${anchor(1, "late-queue")}<div class="panel-header"><div><h2 class="panel-title">晚到待处理</h2><div class="panel-subtitle">同一来源可以分别关联日报和批次报告，各目标独立修订</div></div><span class="tag info">原 FINAL 不变</span></div><div class="table-wrap"><table><thead><tr><th>队列项</th><th>来源记录</th><th>目标报告</th><th>业务时间</th><th>可见时间</th><th>状态</th><th>操作</th></tr></thead><tbody>${lateItems.map((item) => `<tr><td class="mono">${esc(item.lateId)}</td><td><span class="cell-main mono">${esc(item.sourceEventId)}</span><div class="cell-sub">${esc(item.result)}</div></td><td>${esc(item.targetLabel)}<div class="cell-sub mono">${esc(item.targetReportId)}</div></td><td class="mono">${esc(item.businessTime)}</td><td class="mono">${esc(item.ingestedAt)}</td><td>${item.status === "PENDING" ? '<span class="tag warning">PENDING</span>' : item.status === "RESOLVED" ? '<span class="tag success">RESOLVED</span>' : '<span class="tag info">IGNORED</span>'}</td><td><button class="btn text note-host" type="button" data-action="open-revision" data-late="${esc(item.lateId)}" data-anchor-target="late-action" ${item.status !== "PENDING" ? "disabled" : ""}>人工修订${anchor(2, "late-action")}</button></td></tr>`).join("")}</tbody></table></div></section>
    <section class="panel note-host" data-anchor-target="revision-history">${anchor(3, "revision-history")}<div class="panel-header"><h2 class="panel-title">修订记录</h2></div>${state.revisionHistory.length ? `<div class="table-wrap"><table><thead><tr><th>来源</th><th>目标</th><th>版本变化</th><th>结果</th><th>说明</th></tr></thead><tbody>${state.revisionHistory.map((item) => `<tr><td class="mono">${esc(item.sourceEventId)}</td><td>${esc(item.targetLabel)}</td><td>v${item.fromVersion} → v${item.toVersion}</td><td><span class="tag success">已纳入</span></td><td>保留历史内容；原版本不变</td></tr>`).join("")}</tbody></table></div>` : '<div class="empty-state">尚无修订。选择一条 PENDING 记录开始演示。</div>'}</section>
    <section class="panel note-host" data-anchor-target="late-open">${anchor(4, "late-open")}<div class="panel-body"><span class="tag warning">待评审</span><span class="mini-note"> 多目标并发、空目标绑定和 IGNORED 恢复是技术契约依赖；演示只覆盖逐目标人工确认和累计版本。</span></div></section>`;
  }

  function renderPushTasks() {
    return `<section class="panel note-host" data-anchor-target="push-tasks">${anchor(1, "push-tasks")}<div class="panel-header"><div><h2 class="panel-title">推送任务</h2><div class="panel-subtitle">所有记录均为本地模拟，不代表真实飞书回执</div></div></div><div class="table-wrap"><table><thead><tr><th>报告</th><th>类型</th><th>接收群</th><th>状态</th><th class="numeric">Attempt</th><th>配置版本</th><th>操作</th></tr></thead><tbody>${reports.map((report) => {
      const attempts = report.id === state.activeReportId ? state.pushAttempts.length : 0;
      return `<tr><td class="mono">${esc(report.id)}</td><td>${esc(TYPE_LABELS[report.type])}</td><td>品质产测通报群 <span class="tag info">虚拟</span></td><td>${statusTag(report.pushStatus)}</td><td class="numeric">${attempts}</td><td class="mono">cfg-demo-01</td><td><button class="btn text" type="button" data-action="open-push" data-id="${esc(report.id)}">打开推送</button></td></tr>`;
    }).join("")}</tbody></table></div></section>
    <section class="panel note-host" data-anchor-target="push-rules">${anchor(2, "push-rules")}<div class="panel-body"><div class="formula">code=0 → SUCCEEDED<br>11232 / 可重试故障 → RETRY_WAIT → SENDING（有界）<br>配置或未知业务码 → FAILED，修复后人工补偿<br>超时 / 非 JSON 2xx → UNKNOWN，不自动重试</div></div></section>`;
  }

  function renderMessageCard(data) {
    const report = currentReport();
    const v = data.verification;
    const i = data.issue;
    const u = data.upc;
    const isEmpty = data.scenario.id === "empty";
    const latePending = lateItems.filter((item) => item.targetReportId === report.id && item.status === "PENDING").length;
    const titleMap = { DAILY: "产测日报", WEEKLY: "产测周报", BATCH_ISSUE: "产测批次签发报告", BATCH_VERIFY: "产测批次校验报告" };
    const title = `${titleMap[state.reportType]}${report.dataVersion > 1 ? "修订版" : ""}｜${state.reportType.startsWith("BATCH") ? data.scenario.batchNumber : state.reportType === "DAILY" ? "2026-11-30" : "2026-11-30 至 2026-12-06"}`;

    const dataIssueHint = u.dataIssueDeviceCount > 0 ? `（其中数据问题 ${u.dataIssueDeviceCount} 台，需人工核对）` : "";
    const deviceLine = () => {
      const base = u.distinctDeviceCount === null
        ? `总体去重设备：UNKNOWN（已去重 ${u.deviceCount} 台${u.pendingReviewCount ? `，待核 ${u.pendingReviewCount} 条` : ""}）`
        : `总体去重设备：${u.distinctDeviceCount} 台`;
      return base + (dataIssueHint ? `<strong style="color:var(--danger)">${esc(dataIssueHint)}</strong>` : "");
    };
    const subitemLine = () => u.subitems.map((s) => `${s.category === "TRIPLET_WRITE_READBACK" ? "三元组写入/回读" : "SN 回读"} ${s.total === "UNKNOWN" ? `UNKNOWN（已明确分类 ${s.n} 条记录）` : s.total}`).join("；") + (u.inactiveLabels.length ? `（${u.inactiveLabels.join("、")}）` : "");
    const unclassifiedLine = () => `未分类：记录 ${u.allInactive ? "NOT_COLLECTED" : u.unclassifiedRecordCount === null ? "UNKNOWN" : u.unclassifiedRecordCount}（已接入源 ${u.unclassifiedKnownCount}）`;
    const anomalies = () => {
      const parts = [];
      if (latePending) parts.push(`晚到待处理 ${latePending} 条`);
      if (i.terminalFailureMemberCount) parts.push(`签发未修正失败 ${i.terminalFailureMemberCount} 成员`);
      if (u.dataIssueDeviceCount) parts.push(`数据问题 ${u.dataIssueDeviceCount} 台`);
      if (data.signMatches.some((m) => m.signMatchStatus === "MISMATCH")) parts.push("存在签名不一致");
      return parts.length ? parts.join("；") : "无";
    };

    let metrics = "";
    if (isEmpty) {
      metrics = `<div class="message-alert">本期无记录（全部统计源均已接入且真实零记录时才显示本横幅）。</div><div class="message-alert">${u.totalStatus === "NOT_COLLECTED" ? "上位机来源：NOT_COLLECTED（两类均未接入），不写成 0。" : "上位机来源：" + esc(u.inactiveLabels.join("；") || "已接入")}。平台校验请求 0 为真实零记录。</div>`;
    } else if (state.reportType === "DAILY" || state.reportType === "WEEKLY") {
      metrics = `<div class="message-metrics"><div class="message-metric"><span>校验请求 / 失败</span><strong>${v.requestCountTotal} / ${v.failureRequestCount}</strong></div><div class="message-metric"><span>签发事件 成功 / 失败</span><strong>${i.successEventCount} / ${i.failureEventCount}</strong></div></div>
      <div class="message-alert"><strong>产测异常</strong>：固件校验 ${v.failureRequestCount}；${esc(subitemLine())}<br>${esc(unclassifiedLine())}<br>${deviceLine()}</div>
      <div class="message-alert">异常提示：${esc(anomalies())}</div>`;
    } else if (state.reportType === "BATCH_ISSUE") {
      const failed = !i.allSucceeded;
      const blocked = data.scenario.members.filter((m) => m.secretEqualsSign).length;
      const signAgg = { MATCHED: 0, MISMATCH: 0, NOT_VERIFIED: 0 };
      data.signMatches.forEach((m) => { signAgg[m.signMatchStatus] += 1; });
      metrics = `<div class="message-metrics"><div class="message-metric"><span>签发成员完成</span><strong>${i.completedMemberCount} / ${i.expectedMemberCount}</strong></div><div class="message-metric"><span>签发事件 成功 / 失败</span><strong>${i.successEventCount} / ${i.failureEventCount}</strong></div></div>
      <div class="message-alert">映射完整度：完整 ${i.mappingCompleteMemberCount}；缺失 ${i.mappingIncompleteMemberCount}<br>签名一致性：一致 ${signAgg.MATCHED}；不一致 ${signAgg.MISMATCH}；未校验 ${signAgg.NOT_VERIFIED}${blocked ? `；完整秘密等值屏蔽 ${blocked} 条` : ""}</div>
      ${failed ? `<div class="message-alert danger">存在未修正失败成员 ${i.terminalFailureMemberCount}；本报告仅在全部成员签发成功后生成。成员快照随申请可见（当前态＋更新时间）。</div>` : `<div class="message-alert">全部成员签发成功；成员快照随申请可见，历史失败可追溯。</div>`}
      ${dataIssueHint ? `<div class="message-alert danger">${esc(dataIssueHint)}</div>` : ""}`;
    } else {
      const waiting = !v.allMembersVerified;
      metrics = `<div class="message-metrics"><div class="message-metric"><span>校验已有结果成员</span><strong>${v.matchedMemberCount} / ${v.expectedMemberCount}</strong></div><div class="message-metric"><span>校验失败（≡固件校验异常）</span><strong style="color:var(--danger)">${v.failureRequestCount}</strong></div></div>
      ${waiting ? `<div class="message-alert">等待态：待处理成员 ${v.expectedMemberCount - v.matchedMemberCount}；已有结果不代表校验成功。</div>` : ""}
      <div class="message-alert"><strong>产测异常</strong>：固件校验 ${v.failureRequestCount}；${esc(subitemLine())}<br>${esc(unclassifiedLine())}<br>${deviceLine()}</div>
      <div class="message-alert">异常提示：${esc(anomalies())}${v.unmatchedLogCount ? `；不匹配日志 ${v.unmatchedLogCount} 条（见明细原因）` : ""}</div>`;
    }
    return `<div class="feishu-window note-host" data-anchor-target="message-card">${anchor(2, "message-card")}
      <div class="feishu-top"><span class="feishu-dot"></span>品质产测通报群 <span>·</span> 自定义机器人</div>
      <article class="feishu-card"><div class="feishu-card-head"><span class="bot-avatar">产</span><div><div class="feishu-card-title">${esc(title)}</div><div class="feishu-card-time">产测报告机器人 · 刚刚</div></div></div><div class="feishu-card-body">
        <div class="message-scope">统计范围：${esc(state.reportType === "DAILY" ? "2026-11-30 · Asia/Shanghai" : state.reportType === "WEEKLY" ? "2026-11-30 至 2026-12-06 · Asia/Shanghai" : `${data.scenario.batchNumber} · ${data.scenario.memberSnapshotVersion}${state.reportType === "BATCH_VERIFY" ? ` · 业务截止 ${data.scenario.sourceCutoff || "—"}` : ""}`)}</div>
        ${metrics}
        <div class="message-version">数据版本：v${report.dataVersion}　配置版本：cfg-demo-01<br>报告 ID：${esc(report.id)}</div>
        <button class="report-link" type="button" data-action="open-details" title="跳转产测平台报告明细页 /reports/${esc(report.id)}?v=${report.dataVersion}（平台登录态＋报告权限鉴权；自定义机器人卡片仅 open_url 跳转）">查看本次报告 →</button>
        <div class="mini-note" style="margin-top:4px">落点：产测平台报告明细页 /reports/${esc(report.id)}?v=${report.dataVersion}</div>
        <div class="mini-note" style="margin-top:10px">生成时间：2026-12-01 08:10:00 · Asia/Shanghai</div>
      </div></article></div>`;
  }

  function pushHistory() {
    if (!state.pushAttempts.length) return '<div class="mini-note">尚无新的模拟 attempt。初始状态来自当前演示报告。</div>';
    return `<ul class="attempt-list">${state.pushAttempts.map((attempt) => `<li class="attempt-item ${attempt.tone}">#${attempt.number} · ${esc(attempt.time)}<br>${esc(attempt.message)}<br><span class="mono">cfg-demo-01</span></li>`).join("")}</ul>`;
  }

  function renderPushPanel() {
    const status = state.pushStatus;
    let actions = `<button class="btn primary" type="button" data-action="simulate-push" ${status === "SENDING" ? "disabled" : ""}>${status === "SENDING" ? "推送中…" : "模拟推送"}</button>`;
    if (status === "RETRY_WAIT") actions = `<button class="btn primary" type="button" data-action="retry-push">执行有界重试</button>`;
    if (status === "FAILED") actions = `<button class="btn primary" type="button" data-action="repair-push">修复配置并补偿</button>`;
    if (status === "UNKNOWN") actions = `<button class="btn" type="button" data-action="unknown-found">确认群内已存在</button><button class="btn primary" type="button" data-action="unknown-compensate">人工补偿</button>`;
    return `<section class="push-panel note-host" data-anchor-target="push-panel">${anchor(4, "push-panel")}<div class="panel-body"><div class="push-status-row"><strong>模拟推送</strong>${statusTag(status)}</div><div class="field"><label for="pushScenario">回执场景</label><select class="select" id="pushScenario" ${status === "SENDING" ? "disabled" : ""}>${options([["success", "成功：code=0"], ["rateLimit", "限频：首次 11232，重试成功"], ["config", "配置错误：19021"], ["unknown", "超时：结果 UNKNOWN"]], state.pushScenario)}</select><span class="field-help">仅更新本地状态，不调用飞书或生产接口。</span></div><div class="push-actions">${actions}</div><div style="margin-top:14px">${pushHistory()}</div></div></section>`;
  }

  function renderMessageTab(data) {
    return `<div class="report-layout">${renderMessageCard(data)}${renderPushPanel()}</div>`;
  }

  function renderSummaryTab(data) {
    const v = data.verification;
    const i = data.issue;
    const u = data.upc;
    const failRows = v.perResult.filter((row) => row.group === "FAIL");
    const otherRows = v.perResult.filter((row) => row.group === "OTHER");
    const subitemRow = (s) => `<tr><td>${s.category === "TRIPLET_WRITE_READBACK" ? "三元组写入/回读" : "SN 回读"}</td><td class="numeric">${s.total === "UNKNOWN" ? "UNKNOWN" : s.total}</td><td class="numeric">${s.deviceCount === null ? "UNKNOWN" : s.deviceCount}</td><td>${s.total === "UNKNOWN" ? '<span class="tag warning">UNKNOWN</span>' : s.total === "NOT_COLLECTED" ? '<span class="tag info">NOT_COLLECTED</span>' : '<span class="tag success">OK</span>'}<div class="cell-sub">${esc(s.note || "")}</div></td></tr>`;
    const deviceTotalText = u.distinctDeviceCount === null ? "UNKNOWN" : `${u.distinctDeviceCount} 台`;
    return `<div class="stat-grid"><section class="stat-card"><div class="stat-label">校验请求</div><div class="stat-value">${v.requestCountTotal}</div></section><section class="stat-card"><div class="stat-label">校验失败（≡固件校验异常）</div><div class="stat-value danger">${v.failureRequestCount}</div></section><section class="stat-card"><div class="stat-label">签发成功事件</div><div class="stat-value">${i.successEventCount}</div></section><section class="stat-card"><div class="stat-label">当前签发成功成员</div><div class="stat-value success">${i.completedMemberCount}</div></section></div>
    <section class="panel note-host" data-anchor-target="summary-verify">${anchor(1, "summary-verify")}<div class="panel-header"><h2 class="panel-title">产测异常汇总（含上位机）</h2><div class="panel-subtitle">固件校验异常≡校验失败组，同一集合不重复计数</div></div><div class="table-wrap"><table><thead><tr><th>异常分类</th><th class="numeric">记录数</th><th class="numeric">去重设备</th><th>状态</th></tr></thead><tbody>
      <tr><td>固件校验异常（MISMATCH+NOT_FOUND）</td><td class="numeric">${v.failureRequestCount}</td><td class="numeric">${v.deviceView ? v.deviceView.deviceCount : "—"}</td><td><span class="tag success">平台日志</span></td></tr>
      ${subitemRow(u.subitems[0])}
      ${subitemRow(u.subitems[1])}
      <tr><td>UNCLASSIFIED（单列，不虚构分类）</td><td class="numeric">${u.unclassifiedRecordCount === null ? "UNKNOWN" : u.unclassifiedRecordCount}${u.unclassifiedRecordCount === null ? `（已接入源 ${u.unclassifiedKnownCount}）` : ""}</td><td class="numeric">${u.unclassifiedDeviceCount === null ? "UNKNOWN" : u.unclassifiedDeviceCount}</td><td>${u.unclassifiedRecordCount === null ? '<span class="tag warning">UNKNOWN</span>' : '<span class="tag info">单列</span>'}</td></tr>
    </tbody></table></div>
    <div class="panel-body"><div class="formula">总体去重设备：${deviceTotalText}${u.distinctDeviceCount === null ? `（已去重 ${u.deviceCount} 台${u.pendingReviewCount ? `，待核 ${u.pendingReviewCount} 条` : ""}）` : ""}${u.dataIssueDeviceCount > 0 ? `　<span style="color:var(--danger)">其中数据问题 ${u.dataIssueDeviceCount} 台，需人工核对</span>` : ""}<br><span class="mini-note">口径脚注：设备去重仅核对本期异常记录（三类异常+UNCLASSIFIED），跨期数据未核对；七类其他校验结果不参与去重。</span></div></div></section>
    <section class="panel"><div class="panel-header"><h2 class="panel-title">人工核对集中清单</h2><div class="panel-subtitle">缺 MAC 待核 / MAC 冲突数据问题 / SN 不一致，一处拉出全部</div></div>${u.checklist.length ? `<div class="table-wrap"><table><thead><tr><th>类型</th><th>记录 / 设备</th><th>详情</th></tr></thead><tbody>${u.checklist.map((item) => `<tr><td><span class="tag ${item.type === "缺 MAC/待核" ? "warning" : item.type === "数据问题" ? "danger" : "info"}">${esc(item.type)}</span></td><td class="mono">${esc(item.label)}</td><td>${esc(item.detail)}</td></tr>`).join("")}</tbody></table></div>` : '<div class="empty-state">本期无待人工核对项。</div>'}</section>
    <section class="panel"><div class="panel-header"><h2 class="panel-title">九枚举原始结果</h2><div class="panel-subtitle">失败组与其他七类分列；其他七类仅在原始汇总与其他校验结果明细呈现</div></div><div class="table-wrap"><table><thead><tr><th>原始结果</th><th>枚举</th><th>归属</th><th class="numeric">请求数</th></tr></thead><tbody>${[...failRows, ...otherRows].map((row) => `<tr><td>${resultTag(row.result)}</td><td class="mono">${esc(row.result)}</td><td>${row.group === "FAIL" ? '<span class="tag danger">固件校验异常</span>' : '<span class="tag info">其他校验结果</span>'}</td><td class="numeric">${row.requestCount}</td></tr>`).join("")}</tbody></table></div></section>
    <section class="panel note-host" data-anchor-target="summary-issue">${anchor(2, "summary-issue")}<div class="panel-header"><h2 class="panel-title">签发与成员汇总</h2></div><div class="source-list"><div class="source-row"><strong>事件数</strong><span>成功 ${i.successEventCount}；失败 ${i.failureEventCount}；可关联重试 ${i.retryEventCount}</span></div><div class="source-row"><strong>成员数</strong><span>当前签发成功 ${i.completedMemberCount}/${i.expectedMemberCount}；未修正失败 ${i.terminalFailureMemberCount}；长期无结果保持等待态并显示待处理成员数</span></div><div class="source-row"><strong>映射完整度</strong><span>完整 ${i.mappingCompleteMemberCount}；不完整 ${i.mappingIncompleteMemberCount}</span></div><div class="source-row"><strong>成员快照</strong><span>当前态＋最近更新时间；随申请可见（含失败成员）；历史失败可追溯</span></div></div></section>
    <section class="panel note-host" data-anchor-target="summary-version">${anchor(3, "summary-version")}<div class="panel-header"><h2 class="panel-title">报告信息</h2></div><div class="source-list"><div class="source-row"><strong>报告 / 版本</strong><span class="mono">${esc(currentReport().id)} · v${currentReport().dataVersion}</span></div><div class="source-row"><strong>批次 / 快照</strong><span class="mono">${esc(data.scenario.batchNumber)} · ${esc(data.scenario.memberSnapshotVersion)}</span></div><div class="source-row"><strong>业务截止</strong><span class="mono">${esc(data.scenario.sourceCutoff || "EMPTY_BATCH")}</span></div><div class="source-row"><strong>可见快照</strong><span class="mono">vs-demo-20261201-01 · high-watermark 1024</span></div></div></section>`;
  }

  function renderCsvTab(data) {
    const linkSelector = `<div class="field"><label for="linkState">链接状态</label><select class="select" id="linkState">${options([["OK", "正常：有权限且未过期"], ["FORBIDDEN", "无权限：403"], ["EXPIRED", "已过期"]], state.linkState)}</select></div>`;
    if (state.linkState !== "OK") {
      return `<section class="panel note-host" data-anchor-target="csv-access">${anchor(3, "csv-access")}<div class="panel-body">${linkSelector}<div class="permission-panel"><div class="empty-icon">×</div><h3>${state.linkState === "FORBIDDEN" ? "当前身份无权读取" : "链接已过期"}</h3><p>${state.linkState === "FORBIDDEN" ? "请联系平台技术人员开通报告明细权限。" : "请由有权限人员重新获取有效链接。"}</p></div></div></section>`;
    }
    const csv = L.buildCsv(data.scenario, state.reportType, { cutoff: data.scenario.sourceCutoff });
    return `<section class="panel note-host" data-anchor-target="csv-fields">${anchor(1, "csv-fields")}<div class="panel-body">${linkSelector}<div class="mini-note" style="margin:10px 0">UTF-8 CSV · 仅演示数据 · sign 等值完整秘密时自动留空并标记 BLOCKED_SECRET_EQUAL</div><pre class="csv-preview">${esc(csv)}</pre></div></section><div class="page-actions"><button class="btn primary" type="button" data-action="download-csv">下载演示 CSV</button></div>`;
  }

  function renderLineageTab(data) {
    return `<section class="panel note-host" data-anchor-target="lineage-fields">${anchor(1, "lineage-fields")}<div class="panel-header"><h2 class="panel-title">字段来源</h2></div><div class="source-list"><div class="source-row"><strong>校验日志</strong><span>receiveTime / batchNumber / SN / MAC / result / ingestedAt</span></div><div class="source-row"><strong>签发记录</strong><span>issueResultTime / requestId / 成员状态 / SN / Wi-Fi MAC / BLE MAC</span></div><div class="source-row"><strong>sign 血缘</strong><span>签发时生成 sign/signType/signSourceIssueRequestId；后续校验复用并逐次比较</span></div><div class="source-row"><strong>报告版本</strong><span>visibleSnapshotId + dataVersion + configVersion + detailFileId</span></div></div></section>
    <section class="panel note-host" data-anchor-target="lineage-sign">${anchor(2, "lineage-sign")}<div class="panel-header"><div><h2 class="panel-title">逐次签名核对</h2><div class="panel-subtitle">单行取最后一次；全部尝试保留</div></div></div><div class="table-wrap"><table><thead><tr><th>SN</th><th>尝试次数</th><th>逐次结果</th><th>单行状态</th><th>最后来源</th></tr></thead><tbody>${data.signMatches.map((row) => `<tr><td class="mono">${esc(row.sn)}</td><td>${row.attemptCount}</td><td>${row.attempts.length ? row.attempts.map((attempt) => `<span class="tag ${attempt.attemptSignMatchStatus === "MATCHED" ? "success" : "danger"}" title="${esc(attempt.sourceEventId)}">${attempt.attemptSignMatchStatus}</span>`).join(" ") : "—"}</td><td><span class="tag ${row.signMatchStatus === "MATCHED" ? "success" : row.signMatchStatus === "MISMATCH" ? "danger" : "info"}">${row.signMatchStatus}</span></td><td class="mono">${esc(row.latestRequestId || "—")}</td></tr>`).join("")}</tbody></table></div></section>
    <section class="panel note-host" data-anchor-target="lineage-proof">${anchor(3, "lineage-proof")}<div class="panel-body"><span class="tag warning">证据边界</span><span class="mini-note"> Swagger 仅证明公开 schema；当前无生产日志。签发 sign、结果时间、请求关联与校验 sign/signType 均需下游实现和验收。</span></div></section>`;
  }

  function renderDrawer() {
    const drawer = $("#reportDrawer");
    const scrim = $("#drawerScrim");
    drawer.classList.toggle("open", state.drawerOpen);
    scrim.classList.toggle("open", state.drawerOpen);
    drawer.setAttribute("aria-hidden", String(!state.drawerOpen));
    scrim.setAttribute("aria-hidden", String(!state.drawerOpen));
    if (!state.drawerOpen) return;
    const report = currentReport();
    const data = currentData();
    $("#drawerTitle").textContent = `${TYPE_LABELS[state.reportType]}预览`;
    $("#drawerSubtitle").textContent = `${report.id} · v${report.dataVersion} · ${state.scenario.label}`;
    $("#drawerContent").innerHTML = `<div class="drawer-controls note-host" data-anchor-target="drawer-controls">${anchor(1, "drawer-controls")}
      <div class="field"><label for="drawerReportType">报告类型</label><select class="select" id="drawerReportType">${options(Object.entries(TYPE_LABELS), state.reportType)}</select></div>
      <div class="field"><label for="drawerScenario">演示场景</label><select class="select" id="drawerScenario">${options(SCENARIOS, state.scenarioId)}</select></div>
      <div class="field"><label for="zeroDataPolicy">零数据策略</label><select class="select" id="zeroDataPolicy">${options([["PUSH", "PUSH：仍生成零记录报告"], ["SKIP", "SKIP：记录并跳过"]], state.zeroDataPolicy)}</select></div>
    </div>
    <nav class="drawer-tabs" aria-label="报告预览分页">${[["message", "飞书消息"], ["summary", "汇总数据"], ["csv", "明细 CSV"], ["lineage", "取数链路"]].map(([id, label]) => `<button class="drawer-tab" type="button" data-action="drawer-tab" data-tab="${id}" aria-current="${state.drawerTab === id}">${label}</button>`).join("")}</nav>
    ${state.drawerTab === "message" ? renderMessageTab(data) : state.drawerTab === "summary" ? renderSummaryTab(data) : state.drawerTab === "csv" ? renderCsvTab(data) : renderLineageTab(data)}`;
  }

  function renderModal() {
    const modal = $("#revisionModal");
    const open = Boolean(state.activeLateId);
    modal.classList.toggle("open", open);
    modal.setAttribute("aria-hidden", String(!open));
    if (!open) return;
    const item = lateItems.find((entry) => entry.lateId === state.activeLateId);
    const report = targetReport(item.targetReportId);
    const nextVersion = report.dataVersion + 1;
    const cutoff = item.targetType === "BATCH_VERIFY" ? "2026-11-30 10:00:00（冻结）" : "2026-11-30 23:59:59（原业务日）";
    $("#modalContent").innerHTML = `<div class="note-host" data-anchor-target="revision-original">${anchor(1, "revision-original")}<span class="tag info">${esc(item.targetLabel)}</span><p>来源记录 <span class="mono">${esc(item.sourceEventId)}</span> 在原报告生成后才可见。原报告及原文件保持不变。</p></div>
      <div class="revision-diff"><div class="revision-version"><span>原版本</span><strong>v${report.dataVersion}</strong><span>${report.requestCount} 条校验记录</span></div><div class="revision-arrow">→</div><div class="revision-version note-host" data-anchor-target="revision-next">${anchor(2, "revision-next")}<span>修订版本</span><strong>v${nextVersion}</strong><span>${report.requestCount + 1} 条校验记录</span></div></div>
      <div class="source-list"><div class="source-row"><strong>业务时间</strong><span class="mono">${esc(item.businessTime)}</span></div><div class="source-row"><strong>结果</strong><span>${resultTag(item.result)}；失败计数按规则增加</span></div><div class="source-row"><strong>业务截止</strong><span class="mono">${esc(cutoff)}</span></div><div class="source-row"><strong>历史内容</strong><span>以最新 FINAL 为基线累计保留；本来源对本目标只首次补录一次</span></div></div>
      <div class="confirm-box note-host" data-anchor-target="revision-confirm" style="margin-top:14px">${anchor(3, "revision-confirm")}确认后仅更新当前目标报告；同一来源如果还影响其他报告，仍在各自队列中保持 PENDING。</div>
      <div class="modal-actions"><button class="btn" type="button" data-action="close-modal">取消</button><button class="btn primary" type="button" data-action="confirm-revision">确认生成 v${nextVersion}</button></div>`;
  }

  function render() {
    document.querySelectorAll("[data-page]").forEach((button) => button.setAttribute("aria-current", String(button.dataset.page === state.page)));
    $("#pageContent").innerHTML = state.page === "tasks" ? renderTasks() : state.page === "logic" ? renderLogic() : state.page === "templates" ? renderTemplates() : renderExceptions();
    $("#pendingCount").textContent = lateItems.filter((item) => item.status === "PENDING").length;
    renderDrawer();
    renderModal();
    renderAnnotations();
  }

  function showToast(message, error) {
    const toast = $("#toast");
    toast.textContent = message;
    toast.classList.toggle("error", Boolean(error));
    toast.classList.add("show");
    clearTimeout(showToast.timer);
    showToast.timer = setTimeout(() => toast.classList.remove("show"), 2600);
  }

  function openReport(id) {
    const report = targetReport(id);
    if (!report) return;
    state.activeReportId = id;
    state.reportType = report.type;
    state.scenarioId = report.scenario;
    state.scenario = L.createScenario(report.scenario);
    state.drawerTab = "message";
    state.pushStatus = report.pushStatus;
    state.pushAttempts = [];
    state.pushScenario = "success";
    state.linkState = "OK";
    state.zeroDataPolicy = "PUSH";
    state.drawerOpen = true;
    state.activeNote = null;
    render();
  }

  function setDrawerScenario(id) {
    state.scenarioId = id;
    state.scenario = L.createScenario(id);
    state.pushAttempts = [];
    state.pushStatus = "PENDING";
    state.activeReportId = state.reportType === "DAILY" ? "RPT-DAILY-20261130" : state.reportType === "WEEKLY" ? "RPT-WEEKLY-2026W49" : state.reportType === "BATCH_VERIFY" ? "RPT-BV-BN20230501" : id === "failure" ? "RPT-BI-BN20230502" : "RPT-BI-BN20230501";
    state.linkState = "OK";
    targetReport(state.activeReportId).pushStatus = "PENDING";
    render();
  }

  function addAttempt(tone, message) {
    state.pushAttempts.push({
      number: state.pushAttempts.length + 1,
      time: new Date().toLocaleTimeString("zh-CN", { hour12: false }),
      tone,
      message,
    });
  }

  function updatePushStatus(status) {
    state.pushStatus = status;
    currentReport().pushStatus = status;
    currentReport().updated = "2026-12-01 · 演示更新";
    render();
  }

  function simulatePush() {
    if (state.scenarioId === "empty" && state.zeroDataPolicy === "SKIP") {
      addAttempt("warning", "零数据策略为 SKIP：记录跳过，不创建飞书消息");
      updatePushStatus("SKIPPED");
      showToast("已按 SKIP 策略记录并跳过推送");
      return;
    }
    updatePushStatus("SENDING");
    setTimeout(() => {
      if (state.pushScenario === "success") {
        addAttempt("success", "飞书业务回执 code=0，消息已接受");
        updatePushStatus("SUCCEEDED");
        showToast("模拟推送成功；未发送真实网络请求");
      } else if (state.pushScenario === "rateLimit") {
        addAttempt("warning", "飞书返回 11232：触发限频，等待有界重试");
        updatePushStatus("RETRY_WAIT");
        showToast("已进入 RETRY_WAIT，可执行一次演示重试");
      } else if (state.pushScenario === "config") {
        addAttempt("danger", "飞书返回 19021：签名或时间戳校验失败，不自动重试");
        updatePushStatus("FAILED");
        showToast("配置校验失败，请先修复再补偿", true);
      } else {
        addAttempt("warning", "请求超时，无法确认群内是否已收到；不自动重试");
        updatePushStatus("UNKNOWN");
        showToast("回执 UNKNOWN，请人工核查", true);
      }
    }, 650);
  }

  function retryPush() {
    updatePushStatus("SENDING");
    setTimeout(() => {
      addAttempt("success", "有界退避后重试，飞书返回 code=0");
      updatePushStatus("SUCCEEDED");
      showToast("重试成功，任务已结束");
    }, 650);
  }

  function repairPush() {
    updatePushStatus("SENDING");
    setTimeout(() => {
      addAttempt("success", "配置已修复，在原任务新增 attempt 并成功");
      updatePushStatus("SUCCEEDED");
      showToast("补偿成功，保留原失败记录");
    }, 650);
  }

  function unknownFound() {
    addAttempt("success", "人工确认群内已存在首次消息，UNKNOWN → SUCCEEDED");
    updatePushStatus("SUCCEEDED");
    showToast("已确认消息存在，不再补发");
  }

  function unknownCompensate() {
    updatePushStatus("SENDING");
    setTimeout(() => {
      addAttempt("success", "人工补偿已接受；保留首次 UNKNOWN，外部可能重复");
      updatePushStatus("SUCCEEDED");
      showToast("补偿完成；请注意可能存在重复消息");
    }, 650);
  }

  function confirmRevision() {
    const item = lateItems.find((entry) => entry.lateId === state.activeLateId);
    if (!item || item.status !== "PENDING") return;
    const report = targetReport(item.targetReportId);
    const fromVersion = report.dataVersion;
    report.dataVersion += 1;
    report.requestCount += 1;
    if (item.result === "MISMATCH" || item.result === "NOT_FOUND") report.failureCount += 1;
    report.updated = "2026-12-01 · 人工修订";
    item.status = "RESOLVED";
    item.resolvedDataVersion = report.dataVersion;
    state.resolvedSources.add(`${item.sourceEventId}:${item.targetType}`);
    state.revisionHistory.push({
      sourceEventId: item.sourceEventId,
      targetLabel: item.targetLabel,
      fromVersion,
      toVersion: report.dataVersion,
    });
    state.activeLateId = null;
    render();
    showToast(`${item.targetLabel}已生成 v${report.dataVersion}；原 v${fromVersion} 保持不变`);
  }

  function downloadCsv() {
    const data = currentData();
    const csv = L.buildCsv(data.scenario, state.reportType, { cutoff: data.scenario.sourceCutoff });
    const blob = new Blob(["\ufeff", csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${currentReport().id}-v${currentReport().dataVersion}-demo.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast("已生成当前场景的本地演示 CSV");
  }

  document.addEventListener("click", (event) => {
    const pageButton = event.target.closest("[data-page]");
    if (pageButton) {
      state.page = pageButton.dataset.page;
      state.activeNote = null;
      render();
      return;
    }

    const note = event.target.closest("[data-note], [data-note-card]");
    if (note) {
      const number = Number(note.dataset.note || note.dataset.noteCard);
      state.activeNote = number;
      document.querySelectorAll(".note-target-active").forEach((element) => element.classList.remove("note-target-active"));
      const target = document.querySelector(`[data-anchor-target="${note.dataset.target || ""}"]`);
      if (target) target.classList.add("note-target-active");
      renderAnnotations();
      return;
    }

    const button = event.target.closest("[data-action]");
    if (!button || button.disabled) return;
    const action = button.dataset.action;
    if (action === "refresh" || action === "recalculate") {
      state.loading = true;
      render();
      setTimeout(() => {
        state.loading = false;
        render();
        showToast(action === "refresh" ? "演示报告已刷新" : "已使用当前输入重新计算");
      }, 550);
    } else if (action === "query") {
      render();
    } else if (action === "reset") {
      state.filters = { query: "", type: "ALL", status: "ALL" };
      render();
    } else if (action === "preview" || action === "open-push") {
      openReport(button.dataset.id);
    } else if (action === "preview-template") {
      const type = button.dataset.type;
      const targetId = type === "DAILY" ? "RPT-DAILY-20261130" : type === "WEEKLY" ? "RPT-WEEKLY-2026W49" : type === "BATCH_ISSUE" ? "RPT-BI-BN20230501" : "RPT-BV-BN20230501";
      openReport(targetId);
    } else if (action === "close-drawer") {
      state.drawerOpen = false;
      state.activeNote = null;
      render();
    } else if (action === "drawer-tab") {
      state.drawerTab = button.dataset.tab;
      state.activeNote = null;
      render();
    } else if (action === "open-details") {
      state.drawerTab = state.linkState === "OK" ? "summary" : "csv";
      render();
    } else if (action === "simulate-push") {
      simulatePush();
    } else if (action === "retry-push") {
      retryPush();
    } else if (action === "repair-push") {
      repairPush();
    } else if (action === "unknown-found") {
      unknownFound();
    } else if (action === "unknown-compensate") {
      unknownCompensate();
    } else if (action === "logic-source") {
      state.logicSource = button.dataset.source;
      render();
    } else if (action === "exception-tab") {
      state.exceptionTab = button.dataset.tab;
      state.activeNote = null;
      render();
    } else if (action === "open-revision") {
      state.activeLateId = button.dataset.late;
      state.activeNote = null;
      render();
    } else if (action === "close-modal") {
      state.activeLateId = null;
      state.activeNote = null;
      render();
    } else if (action === "confirm-revision") {
      confirmRevision();
    } else if (action === "download-csv") {
      downloadCsv();
    }
  });

  document.addEventListener("input", (event) => {
    if (event.target.id === "filterQuery") state.filters.query = event.target.value;
  });

  document.addEventListener("change", (event) => {
    const target = event.target;
    if (target.id === "filterType") {
      state.filters.type = target.value;
    } else if (target.id === "filterStatus") {
      state.filters.status = target.value;
    } else if (target.id === "logicScenario") {
      state.logicScenarioId = target.value;
      render();
    } else if (target.id === "drawerReportType") {
      state.reportType = target.value;
      setDrawerScenario(state.scenarioId);
    } else if (target.id === "drawerScenario") {
      setDrawerScenario(target.value);
    } else if (target.id === "pushScenario") {
      state.pushScenario = target.value;
      state.pushAttempts = [];
      state.pushStatus = "PENDING";
      currentReport().pushStatus = "PENDING";
      render();
    } else if (target.id === "zeroDataPolicy") {
      state.zeroDataPolicy = target.value;
      render();
    } else if (target.id === "linkState") {
      state.linkState = target.value;
      render();
    }
  });

  $("#drawerScrim").addEventListener("click", () => {
    state.drawerOpen = false;
    render();
  });
  $("#revisionModal").addEventListener("click", (event) => {
    if (event.target.id === "revisionModal") {
      state.activeLateId = null;
      render();
    }
  });
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    if (state.activeLateId) state.activeLateId = null;
    else if (state.drawerOpen) state.drawerOpen = false;
    else return;
    render();
  });

  render();
})();
