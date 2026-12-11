(function () {
  "use strict";

  const L = window.DemoLogic;
  const productDemo = window.ReportProductDemo;
  const productOptions = [["ALL", "全部产品"], ...Object.entries(productDemo.products)];
  // Stable sample device-to-product relation shared by report totals and details.
  const productBySn = new Map([
    ["DEMO-SN-001", "AIR"], ["DEMO-SN-002", "AIR"],
    ["DEMO-SN-003", "FLOW"], ["DEMO-SN-004", "FLOW"],
  ]);
  const isPeriodic = (type) => type === "DAILY" || type === "WEEKLY";
  const productsFor = (report) => isPeriodic(report.type) || report.type === "ORDER"
    ? Object.keys(productDemo.products) : [report.period === "BN20230502" ? "FLOW" : "AIR"];
  const TYPE_LABELS = {
    DAILY: "日报",
    WEEKLY: "周报",
    BATCH: "批次整体报告",
    ORDER: "订单整体报告",
  };
  const REPORT_TEMPLATES = {
    DAILY: { title: "产测日报", section: "4.1", trigger: "每个自然日结束、到点即发；无记录且策略 SKIP 不推", required: "当日校验日志（九枚举/SN/MAC/时间）、当日上位机不通过上报、当日签发事件", attachments: "三张分类明细＋UNCLASSIFIED＋其他校验结果＋统一设备视图（含人工核对清单）" },
    WEEKLY: { title: "产测周报", section: "4.2", trigger: "每个配置周结束、到点即发；SKIP 同日报", required: "同日报，覆盖完整周区间", attachments: "同日报（按周聚合，明细可逐日分解）" },
    BATCH: { title: "产测批次整体报告", section: "4.3", trigger: "批次消耗≥阈值（默认 90%）首达触发一次，或手动生成（每次新记录不覆盖历史）", required: "批次记录、批次总数、本批成员去重 MAC、签发状态与错误码、SN/双 MAC/三元组、同源 sign、本批校验日志", attachments: "签发失败＆校验失败三元组＋SN＋MAC 清单（按 MAC 去重）＋批次成员快照" },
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
    ["late", "晚到数据留平台"],
    ["partial", "部分接入（何工源未接入）"],
    ["unclassified", "未分类上报（UNCLASSIFIED）"],
    ["dataconflict", "MAC 冲突与 SN 不一致"],
    ["empty", "空周期与配置分支"],
  ];

  const reports = [
    { id: "RPT-DAILY-20261130", type: "DAILY", scenario: "standard", period: "2026-11-30", status: "SUCCEEDED", dataVersion: 1, requestCount: 10, failureCount: 2, memberText: "4/4", updated: "2026-12-01 08:10:00" },
    { id: "RPT-WEEKLY-2026W49", type: "WEEKLY", scenario: "standard", period: "2026-11-30 至 2026-12-06", status: "PENDING", dataVersion: 1, requestCount: 10, failureCount: 2, memberText: "按批次分组", updated: "2026-12-01 08:11:00" },
    { id: "RPT-BATCH-BN20230501", type: "BATCH", scenario: "mapping", period: "BN20230501", status: "SUCCEEDED", dataVersion: 1, requestCount: 5, failureCount: 0, memberText: "4/4", updated: "2026-11-30 08:05:00" },
    { id: "RPT-BATCH-BN20230502", type: "BATCH", scenario: "standard", period: "BN20230502", status: "PENDING", dataVersion: 1, requestCount: 10, failureCount: 2, memberText: "4/4", updated: "2026-11-30 10:00:00" },
    { id: "RPT-BATCH-BN20230503", type: "BATCH", scenario: "failure", period: "BN20230501 · 异常演示", status: "FAILED_FINAL", dataVersion: 1, requestCount: 5, failureCount: 1, memberText: "3/4", updated: "2026-11-30 08:10:00" },
  ];
  reports.forEach((report) => { report.pushStatus = report.status; });


  const state = {
    page: "tasks",
    filters: { query: "", type: "ALL", status: "ALL", product: "ALL" },
    loading: false,
    logicScenarioId: "standard",
    logicSource: "VERIFY",
    exceptionTab: "LATE",
    activeReportId: "RPT-DAILY-20261130",
    reportType: "DAILY",
    scenarioId: "standard",
    scenario: L.createScenario("standard"),
    drawerOpen: false,
    drawerProduct: "ALL",
    drawerTab: "summary",
    pushScenario: "success",
    pushStatus: "SUCCEEDED",
    pushAttempts: [],
    zeroDataPolicy: "PUSH",
    linkState: "OK",
    batchThreshold: 90,
    manualReports: [],
    manualModalOpen: false,
    showMessagePreview: false,
    manualType: "BATCH",
    manualSelection: null,
    manualQuery: "",
    previewType: "DAILY",
    orderThreshold: 90,
    resolvedSources: new Set(),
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
      { title: "演示数据边界", location: "报告任务 > 报告表格", lines: ["本页所有报告、SN、MAC、sign、接收群均为虚构演示数据，不读取生产接口。", "推送、修订、下载只更新本地状态，不发送网络请求。"] },
      { title: "菜单与布局还原", location: "产品导航", lines: ["生产管理（生产凭证/生产记录）为既有菜单，仅还原布局不可点击。", "产品导航中的产测报告仅保留报告任务。飞书卡片示例在原型批注区。", "布局沿用产测平台既有深色侧栏+顶栏+内容区结构，未改动平台既有页面。"], assumption: true },
      { title: "演示边界与评审状态", location: "报告任务 > 页面标题", lines: ["说明：用于确认报告内容、取数和推送反馈，不是生产页面截图。", "本版应用用户反馈。示例数据、消息及渠道均用于原型验证。", "原型备注：所有 SN、MAC、sign 和报告均为虚构数据。"], assumption: true },
      { title: "报告概览", location: "报告任务 > 汇总卡片", lines: ["内容：已推送、待推送、异常告警和晚到待处理分别计数。", "交互：模拟推送或人工修订后，相关计数随状态更新。"] },
      { title: "筛选与刷新", location: "报告任务 > 筛选区", lines: ["字段：报告 ID/批次号/订单号、报告类型、推送状态和产品。", "交互：查询应用条件；重置恢复全部；刷新展示加载反馈。", "空态：无命中时显示暂无匹配报告，不伪造记录。"] },
      { title: "报告列表", location: "报告任务 > 报告表格", lines: ["内容：报告身份、周期/批次、校验与失败数、成员完成度、版本和推送状态。", "规则：请求次数不等于设备数；成员指标不与事件数混用。"] },
      { title: "报告预览入口", location: "报告任务 > 操作列 > 预览", lines: ["点击后：打开报告抽屉，查看汇总与失败明细。", "后续：模拟推送只更新本地状态，不发送网络请求。"] },
    ],
    logic: [
      { title: "演示辅助页（非产品页面）", location: "批注栏 > 查看取数逻辑", lines: ["取数逻辑是供评审核对计算的演示辅助页，不是产测平台产品页面。", "产品内取数过程在报告抽屉 > 取数链路。", "入口已从产品导航撤下，仅在批注栏进入。"], assumption: true },
      { title: "可执行的演示场景", location: "取数逻辑 > 演示场景", lines: ["交互：切换场景会重新创建输入并调用 logic.js 的计算函数。", "覆盖：九枚举、混合签名、终态失败、缺 BLE、秘密等值、晚到、部分接入、未分类、MAC 冲突与空周期。"], assumption: true },
      { title: "取数链路", location: "取数逻辑 > 五步流程", lines: ["路径：配置周期 → 可见快照 → 成员匹配 → 聚合 → 同版报告。", "规则：业务时间与可见性同时满足；晚到记录不补入原 FINAL 报告。"] },
      { title: "汇总与计数公式", location: "取数逻辑 > 统计卡片（原计算公式面板移入批注）", lines: ["校验失败 = MISMATCH + NOT_FOUND（≡固件校验异常，同一集合不重复计数）。", "设备去重 = MAC 唯一标识（用户裁定）：同类型 MAC 相同即一台；MAC 冲突算一台+数据问题标记；双 MAC 全缺进待核、总体 UNKNOWN。", "签发成功事件包含重复成功，不等于完成成员数。", "上位机分项三态：NOT_COLLECTED / 真实 0 / UNKNOWN；UNCLASSIFIED 单列。", "演示场景切换后由 logic.js 重新生成输入，不读取生产数据。"] },
      { title: "源记录表", location: "取数逻辑 > 校验日志/签发记录", lines: ["交互：切换来源查看本次计算实际使用的输入。", "字段：业务时间、入库时间、批次、SN、MAC、结果、可见性和签名一致性。", "证据边界：这些是构造数据，不是生产日志。"] },
      { title: "期末与成员范围待评审", location: "取数逻辑 > 规则说明", lines: ["已确认：日/周成员状态按业务期末回放。", "待评审：期末使用哪一版成员快照，以及哪些批次进入本期汇总。", "处理：未确认前不展示推测的跨期增员结果。"], assumption: true },
    ],
    "exceptions-push": [
      { title: "推送任务", location: "推送任务 > 推送任务", lines: ["内容：报告、接收群、推送状态、attempt 和配置版本。", "入口：点击“打开推送”回到对应报告的模拟推送面板。"] },
      { title: "回执状态机", location: "推送任务 > 状态（原规则面板移入批注）", lines: ["状态：PENDING/SENDING/RETRY_WAIT/UNKNOWN/SUCCEEDED/FAILED。", "规则：code=0 成功；11232 有界重试；配置或未知业务码 FAILED 修复后补偿；超时/非 JSON 2xx 进入 UNKNOWN 不自动重试。", "所有记录均为本地模拟，不代表真实飞书回执。"] },
      { title: "人工补偿", location: "推送任务 > 恢复", lines: ["UNKNOWN：查到消息后转 SUCCEEDED，或原任务新增 attempt 补偿。", "FAILED：修复配置后回原任务。", "边界：外部消息可能重复，不宣称飞书 exactly-once。"] },
      { title: "技术配置", location: "推送任务 > 配置版本", lines: ["实际群、Webhook、安全设置、重试预算由技术受控定义。", "原型备注：演示使用虚拟群“品质产测通报群”，不对应真实群或 Webhook。"], assumption: true },
    ],
    "drawer-message": [
      { title: "报告类型与演示场景", location: "批注栏 > 演示控制", lines: ["交互：切换日报、周报、整批签发、批次校验；场景用于构造边界输入。", "位置：演示控制位于批注栏（不属产品页面内容）。", "状态：切换后重新计算报告，不沿用前一场景的推送结果。"] },
      { title: "飞书消息样式", location: "报告抽屉 > 飞书消息", lines: ["布局：标题 → 统计范围 → 汇总 → 异常提示 → 版本 → 明细链接 → 生成时间。", "内容：日报/周报显示事件汇总；批次报告显示成员完成度；失败批次显示异常告警。", "秘密：卡片不包含业务 sign、deviceSecret 或完整明细。"] },
      { title: "报告明细入口（方案 A）", location: "飞书卡片 > 查看本次报告（按钮 title 亦标注）", lines: ["落点：产测平台报告明细页 /reports/{reportId}?v={dataVersion}，四份报告复用同一页。", "能力边界：自定义机器人卡片仅支持 open_url 跳转，不支持点击回调（飞书官方）。", "鉴权：平台登录态＋报告权限；无权限/登录失效只显示原因，不展示内容。", "点击后：正常进入同版汇总；无权限/登录失效进入明确不可读状态。不采用临时公开页或飞书文档托管明细。"] },
      { title: "模拟推送", location: "报告抽屉 > 推送控制", lines: ["交互：选择成功、限频后成功、配置错误或超时未知，再点击模拟推送。", "状态：SENDING 时按钮禁用；RETRY_WAIT 可重试；FAILED 修复后补偿；UNKNOWN 人工确认或补偿。", "限制：仅本地状态变化，无网络请求。"] },
    ],
    "drawer-summary": [
      { title: "九种原始结果与三类异常", location: "报告抽屉 > 汇总数据 > 校验汇总", lines: ["内容：每种结果显示请求数、去重设备数；失败组（MISMATCH+NOT_FOUND）≡固件校验异常，其他七类只在其他校验结果明细。", "上位机分项：UNCLASSIFIED 单列；未接入/部分接入/无积极证据显示 NOT_COLLECTED/UNKNOWN，不写真实 0。", "设备去重：MAC 唯一标识；MAC 冲突算一台+数据问题标记、问题数与台数同行并列；缺 MAC 待核时总体 UNKNOWN。"] },
      { title: "签发汇总", location: "报告抽屉 > 汇总数据 > 签发汇总", lines: ["内容：成功/失败事件、当前成功成员、未修正失败成员和映射完整度。", "示例：标准场景成功事件 5、完成成员 4，避免把重试当成新增设备。"] },
      { title: "计算口径与出处", location: "汇总数据 > 产测异常汇总", lines: [
        "固件校验异常＝平台校验日志 result∈{MISMATCH,NOT_FOUND} 的记录数（当前标准场景 2 条：V-003 MISMATCH、V-004 NOT_FOUND，见 logic.js BASE_LOGS 第 98–99 行）；去重设备＝这批记录按 MAC 去重的台数。",
        "三元组写入/回读＝上位机上报 failureSource=TRIPLET_WRITE_READBACK 的记录数（标准场景 upcLogs=[]，故 0；该字段来源见 logic.js 各场景 upcLogs）；去重设备同理按 MAC。",
        "SN 回读＝上位机上报 failureSource=SN_READBACK 的记录数（标准场景 0）。",
        "UNCLASSIFIED＝failureSource=UNCLASSIFIED 的记录数（标准场景 0）；单列并保留原文。",
        "总体去重设备＝统一设备视图按 MAC 去重后的台数（含三类异常＋UNCLASSIFIED；缺 MAC 待核时显示 UNKNOWN）。",
        "固件校验异常≡校验失败组，同一集合不重复计数；七类其他校验结果不参与去重。"
      ] },
      { title: "口径脚注", location: "汇总数据 > 产测异常汇总", lines: ["设备去重仅核对本期异常记录（三类异常+UNCLASSIFIED），跨期数据未核对；七类其他校验结果不参与去重。", "固件校验异常≡校验失败组，同一集合不重复计数。"] },
      { title: "报告身份与版本", location: "报告抽屉 > 汇总数据 > 报告信息", lines: ["内容：报告类型、scope、业务截止、可见快照、数据版本和配置版本。", "规则：同一 reportId/dataVersion 内容不可变；晚到只能人工修订。"] },
    ],
    "drawer-csv": [
      { title: "CSV 字段与格式", location: "报告抽屉 > 明细 CSV", lines: ["格式：UTF-8 CSV（带 BOM）；字段含 SN、双 MAC、sign/signType、签发结果、请求关联和映射状态。", "sign 等值完整秘密时自动留空并标记 BLOCKED_SECRET_EQUAL。", "批次成员快照随申请形成即可见（含失败/待处理成员），标注当前态＋更新时间，历史失败可追溯。", "缺失：字段为空并标记 INCOMPLETE，不猜配。"] },
      { title: "sign 同源与秘密屏蔽", location: "明细 CSV > sign 列", lines: ["来源：签发时生成并保存，后续校验复用。", "等值：若 sign 等于完整 deviceSecret，CSV sign 留空并显示 BLOCKED_SECRET_EQUAL。", "隔离：原始 sign 不进入飞书卡片或公开链接。"] },
      { title: "链接权限与过期", location: "明细 CSV > 链接状态", lines: ["交互：切换正常、无权限、已过期。", "结果：正常时可预览和下载；无权限/过期只显示原因，不显示 CSV 内容。"] },
      { title: "本地下载", location: "明细 CSV > 下载 CSV", lines: ["点击后：由当前场景生成并下载本地 CSV。", "内容：不读取生产接口，不包含真实秘密。"] },
    ],
    "drawer-lineage": [
      { title: "字段血缘", location: "报告抽屉 > 取数链路 > 字段来源", lines: ["校验：receiveTime、batchNumber、SN、MAC、result。", "签发：issueResultTime、requestId、成员状态、双 MAC。", "新增依赖：签发 sign、issuedAt/requestId 和校验 sign/signType 需平台补齐可信血缘。"] },
      { title: "逐次签名与最后一条", location: "取数链路 > 签名核对", lines: ["规则：每次尝试单独保存 MATCHED/MISMATCH。", "归约：按 receiveTime + sourceEventId 取最后一次；零次为 NOT_VERIFIED。", "保留：全部尝试与请求次数不因单行归约减少。"] },
      { title: "证据限制", location: "取数链路（原证据边界面板移入批注）", lines: ["Swagger 证明 schema，不证明真实生产日志或新增字段已落库。", "当前页面 401，未读取生产记录。", "下游：真实字段、文件权限、并发任务和飞书回执仍需验收。"], assumption: true },
    ],
  };

  function scopePeriodicScenario(scenario, product) {
    if (product === "ALL") return scenario;
    const matches = (row) => productBySn.get(row.sn) === product;
    return { ...scenario, members: scenario.members.filter(matches), logs: scenario.logs.filter(matches),
      issueEvents: scenario.issueEvents.filter(matches), upcLogs: scenario.upcLogs.filter(matches) };
  }

  function scenarioWithVisibility() {
    const scenario = L.createScenario(state.scenarioId);
    scenario.logs.forEach((log) => {
      if (state.resolvedSources.has(`${log.sourceEventId}:${state.reportType}`)) log.visible = true;
    });
    // 批次报告以当前报告记录的批次号为准
    const report = currentReport();
    if (report && report.type === "BATCH" && report.period) scenario.batchNumber = report.period;
    return isPeriodic(state.reportType) ? scopePeriodicScenario(scenario, state.drawerProduct) : scenario;
  }

  function currentData() {
    const scenario = scenarioWithVisibility();
    const isBatchVerify = false;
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


  function previewCardData(type) {
    const products = ["样例吸奶器 A", "样例洗奶瓶机 B"];
    const periodic = {
      DAILY: {range: "2026-12-10", requests: 1824, failed: 11, issued: 1760, issueErrors: 3, triplet: 4, sn: 2, devices: 15},
      WEEKLY: {range: "2026-11-30 ～ 2026-12-06", requests: 10348, failed: 64, issued: 9840, issueErrors: 16, triplet: 28, sn: 9, devices: 89},
    }[type];
    if (periodic) {
      return {
        subject: periodic.range,
        context: `统计范围：${periodic.range} · Asia/Shanghai`,
        groups: [
          [["关联产品", `${products.length} 个 · ${products.join("、")}`],
           ["校验请求", `${periodic.requests} 次 · 失败 ${periodic.failed} 次`],
           ["签发事件", `成功 ${periodic.issued} 次 · 失败 ${periodic.issueErrors} 次`]],
          [["产测异常", `固件校验 ${periodic.failed} · 三元组写入/回读 ${periodic.triplet} · SN 回读 ${periodic.sn}`],
           ["未分类", "0 条 · 0 台"], ["总体去重异常设备", `${periodic.devices} 台`],
           ["异常提示", `签发失败事件 ${periodic.issueErrors} 次`]],
        ],
      };
    }

    const order = type === "ORDER";
    const threshold = order ? state.orderThreshold : state.batchThreshold;
    const first = {id: "DEMO-BATCH-1210-A", product: products[0], total: 1000, baseline: 912};
    const second = {id: "DEMO-BATCH-1210-B", product: products[1], total: 500, baseline: 449};
    const batches = order ? [first, second] : [first];
    const total = order ? 1500 : 1000;
    const baseline = order ? 1361 : 912;
    const completed = threshold === 90 ? baseline : Math.ceil(total * threshold / 100);
    const firstChecked = Math.max(completed - second.total, Math.min(first.total, Math.round(completed * first.baseline / baseline)));
    const progress = order ? [firstChecked, completed - firstChecked] : [completed];
    const issueErrors = order ? 5 : 3;
    const mismatch = order ? 7 : 4;
    const notFound = order ? 3 : 2;
    const failed = mismatch + notFound;
    return {
      subject: order ? "DEMO-PO-1210-01" : first.id,
      context: `关联产品：${batches.map(({product}) => product).join("、")}`,
      groups: [
        [["有效校验进度", `${completed} / ${total}（${(completed * 100 / total).toFixed(1)}%）`],
         [order ? "订单阈值" : "批次阈值", `${threshold}%`],
         ["签发", `成功 ${total - issueErrors} · 失败 ${issueErrors}`],
         ["校验", `成功 ${Math.max(0, completed - failed)} 次 · 失败 ${failed} 次`]],
        [["签发失败原因", `签发服务超时 ${issueErrors}`],
         ["校验失败原因", `三元组不匹配 ${mismatch} · 未找到记录 ${notFound}`],
         ...batches.map((batch, index) => ["申请批次", `${batch.id} · ${progress[index]} / ${batch.total}`])],
      ],
    };
  }

  function renderMessagePreviewSlot() {
    const slot = $("#messagePreviewSlot");
    if (!state.showMessagePreview) {
      slot.innerHTML = "";
      return;
    }
    const type = state.previewType;
    const periodic = type === "DAILY" || type === "WEEKLY";
    const threshold = type === "BATCH" ? state.batchThreshold : state.orderThreshold;
    const card = previewCardData(type);
    slot.innerHTML = `<section class="panel">
      <div class="panel-header"><div><h2 class="panel-title">飞书推送效果</h2><div class="panel-subtitle">虚构示例</div></div></div>
      <div class="panel-body">
        <div class="field"><label for="previewType">报告类型</label><select class="select" id="previewType">${options(Object.entries(TYPE_LABELS), type)}</select></div>
        ${periodic ? "" : `<div class="field"><label for="previewThreshold">触发阈值配置（%）</label><input class="input" id="previewThreshold" type="number" min="1" max="100" value="${threshold}"></div>`}
        <div class="feishu-window"><article class="feishu-card notification-card">
          <h3 class="notification-title">产测${TYPE_LABELS[type]}｜${esc(card.subject)}</h3>
          <div class="feishu-card-body">
            <p class="notification-context">${esc(card.context)}</p>
            ${card.groups.map((group) => `<dl class="notification-group">${group.map(([label, value]) =>
              `<div><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`).join("")}</dl>`).join("")}
            <span class="report-link">查看本次报告 →</span>
          </div>
        </article></div>
      </div></section>`;
  }

  function setPreviewHighlight(part, on) {
    document.querySelectorAll("#messagePreviewSlot .msg-block").forEach((el) => {
      el.classList.toggle("hl", on && el.dataset.part === part);
    });
    document.querySelectorAll("#messagePreviewSlot .preview-legend li").forEach((el) => {
      el.classList.toggle("hl", on && el.dataset.part === part);
    });
  }

  function renderAnnotations() {
    let key = state.page === "exceptions" ? "exceptions-push" : state.page;
    let context = state.page === "tasks" ? "报告任务" : state.page === "logic" ? "取数逻辑" : state.page === "templates" ? "四报告推送样式" : "推送任务";
    if (state.drawerOpen) {
      key = `drawer-${state.drawerTab}`;
      context = `报告预览 > ${{ message: "飞书消息", summary: "汇总数据", csv: "明细 CSV", lineage: "取数链路" }[state.drawerTab]}`;
    }
    const notes = NOTES[key] || NOTES.tasks;
    $("#annotationContext").textContent = context;
    // 演示控制（报告类型/场景/零数据策略）属于原型批注区，不属于产品内容
    const demoControls = state.drawerOpen ? `<div class="note-card demo-controls" style="display:block;cursor:default">
      <h3 style="margin:0 0 8px">演示控制</h3>
      <div class="field"><label for="drawerReportType">报告类型</label><select class="select" id="drawerReportType">${options(Object.entries(TYPE_LABELS), state.reportType)}</select></div>
      <div class="field"><label for="drawerScenario">演示场景</label><select class="select" id="drawerScenario">${options(SCENARIOS, state.scenarioId)}</select></div>
      <div class="field"><label for="zeroDataPolicy">零数据策略</label><select class="select" id="zeroDataPolicy">${options([["PUSH", "PUSH：仍生成零记录报告"], ["SKIP", "SKIP：记录并跳过"]], state.zeroDataPolicy)}</select></div>
      <div class="field"><label for="batchThreshold">批次消耗触发阈值（%）</label><input class="input" id="batchThreshold" type="number" min="1" max="100" value="${state.batchThreshold}" /></div>
    </div>` : "";
    $("#annotationList").innerHTML = demoControls + notes.map((note, index) => {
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

  function renderStats(rows) {
    const pushed = rows.filter((report) => report.pushStatus === "SUCCEEDED").length;
    const pending = rows.filter((report) => ["PENDING", "RETRY_WAIT", "UNKNOWN"].includes(report.pushStatus)).length;
    const failed = rows.filter((report) => ["FAILED", "FAILED_FINAL"].includes(report.pushStatus)).length;
    return `<div class="stat-grid task-stats note-host" data-anchor-target="task-stats">
      ${anchor(2, "task-stats")}
      <section class="stat-card"><div class="stat-label">已推送报告</div><div class="stat-value success">${pushed}</div></section>
      <section class="stat-card"><div class="stat-label">待处理推送</div><div class="stat-value warning">${pending}</div><div class="stat-foot">待推送 / 待重试 / 未知</div></section>
      <section class="stat-card"><div class="stat-label">异常告警</div><div class="stat-value danger">${failed}</div><div class="stat-foot">含终态签发失败</div></section>
    </div>`;
  }

  function filteredReports() {
    const query = state.filters.query.trim().toLowerCase();
    return reports.filter((report) => {
      const queryHit = !query || `${report.id} ${report.period}`.toLowerCase().includes(query);
      const typeHit = state.filters.type === "ALL" || report.type === state.filters.type;
      const statusHit = state.filters.status === "ALL" || report.pushStatus === state.filters.status;
      const productHit = state.filters.product === "ALL" || productsFor(report).includes(state.filters.product);
      return queryHit && typeHit && statusHit && productHit;
    });
  }

  function taskCounts(report) {
    if (!isPeriodic(report.type) || state.filters.product === "ALL") {
      return { requests: report.requestCount, failures: report.failureCount };
    }
    const data = scopePeriodicScenario(L.createScenario(report.scenario), state.filters.product);
    const counts = L.computeVerification(data.logs);
    return { requests: counts.requestCountTotal, failures: counts.failureRequestCount };
  }

  function renderTasks() {
    const rows = filteredReports();
    const periodicSummary = rows.filter((report) => isPeriodic(report.type)).map((report) => {
      const counts = taskCounts(report);
      return `<span>${TYPE_LABELS[report.type]} · 校验请求 <strong>${counts.requests}</strong> · 失败 <strong>${counts.failures}</strong></span>`;
    });
    return `<div class="page-title-row note-host" data-anchor-target="task-intro">
      ${anchor(1, "task-intro")}
      <div><h1 class="page-title">产测定时报告</h1><p class="page-description">查看日报、周报、批次和订单报告及受控明细。</p></div>
      <div class="page-actions"><button class="btn" type="button" data-action="product-config">产品配置</button><button class="btn" type="button" data-action="refresh" ${state.loading ? "disabled" : ""}>${state.loading ? "刷新中…" : "刷新"}</button><button class="btn" type="button" data-action="manual-generate">手动生成报告</button></div>
    </div>
    ${state.loading ? '<div class="loading-bar"></div>' : ""}
    ${renderStats(rows)}
    <section class="panel note-host" data-anchor-target="task-filters">
      ${anchor(3, "task-filters")}
      <div class="panel-body">
        <div class="filter-grid">
          <div class="field"><label for="filterQuery">报告 ID / 批次号 / 订单号</label><input class="input" id="filterQuery" value="${esc(state.filters.query)}" placeholder="输入报告 ID、批次号或订单号" /></div>
          <div class="field"><label for="filterType">报告类型</label><select class="select" id="filterType"><option value="ALL">全部类型</option>${options(Object.entries(TYPE_LABELS), state.filters.type)}</select></div>
          <div class="field"><label for="filterStatus">推送状态</label><select class="select" id="filterStatus"><option value="ALL">全部状态</option>${options([...new Set(reports.map((report) => report.pushStatus))].map((value) => [value, STATUS_LABELS[value] || value]), state.filters.status)}</select></div>
          <div class="field"><label for="filterProduct">产品</label><select class="select" id="filterProduct">${options(productOptions, state.filters.product)}</select></div>
          <div class="filter-actions"><button class="btn primary" type="button" data-action="query">查询</button><button class="btn" type="button" data-action="reset">重置</button></div>
        </div>
      </div>
    </section>
    <section class="panel note-host" data-anchor-target="task-table">
      ${anchor(4, "task-table")}
      <div class="panel-header"><div><h2 class="panel-title">报告任务</h2><div class="panel-subtitle">共 ${rows.length} 条当前筛选结果</div></div></div>
      ${periodicSummary.length ? `<div id="taskProductSummary" class="panel-body task-product-summary">${periodicSummary.join("")}</div>` : ""}
      <div class="table-wrap">
        ${rows.length ? `<table><thead><tr><th>报告 ID</th><th>类型</th><th>周期 / 批次 / 订单</th><th>关联产品</th><th class="numeric">校验请求</th><th class="numeric">校验失败</th><th>成员完成</th><th>生成版本</th><th>推送状态</th><th>操作</th></tr></thead><tbody>${rows.map((report) => `<tr>
          <td><span class="cell-main mono">${esc(report.id)}</span><div class="cell-sub">${esc(report.updated)}</div></td>
          <td>${esc(TYPE_LABELS[report.type])}</td><td>${esc(report.period)}</td><td>${esc((state.filters.product === "ALL" ? productsFor(report) : [state.filters.product]).map((id) => productDemo.products[id]).join("、"))}</td><td class="numeric">${taskCounts(report).requests}</td><td class="numeric">${taskCounts(report).failures}</td><td>${esc(report.memberText)}</td><td>v${report.dataVersion}</td><td>${report.manual ? "仅平台查看" : statusTag(report.pushStatus)}</td>
          <td><button class="btn text note-host" type="button" data-action="preview" data-id="${esc(report.id)}" data-anchor-target="task-preview">预览${anchor(5, "task-preview")}</button></td>
        </tr>`).join("")}</tbody></table>` : `<div class="empty-state"><div class="empty-icon">∅</div><div class="cell-main">暂无匹配报告</div><div>请调整筛选条件，或点击重置恢复。</div></div>`}
      </div>
      <div class="pagination"><span>共 ${rows.length} 条</span><span>10 条/页</span><button class="page-button" disabled>‹</button><button class="page-button current">1</button><button class="page-button" disabled>›</button></div>
    </section>`;
  }

  function renderTemplates() {
    const types = ["DAILY", "WEEKLY", "BATCH"];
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
    const v = L.computeVerification(scenario.logs, {});
    const i = L.computeIssue(scenario.members, scenario.issueEvents);
    const u = L.computeUpc(scenario.upcLogs, scenario.upcSources);
    const meta = REPORT_TEMPLATES[type];
    let body = "";
    if (type === "DAILY" || type === "WEEKLY") {
      body = `校验请求 ${v.requestCountTotal}；校验失败 ${v.failureRequestCount}<br>产测异常：固件校验 ${v.failureRequestCount}；三元组写入/回读 0；SN 回读 0<br>未分类：记录 0；总体去重设备 ${u.distinctDeviceCount ?? "UNKNOWN"} 台<br>签发事件：成功 ${i.successEventCount}，失败 ${i.failureEventCount}<br>异常提示：无`;
    } else if (type === "BATCH") {
      body = `签发成员完成 ${i.completedMemberCount}/${i.expectedMemberCount}（全部成功）<br>签发事件：成功 ${i.successEventCount}，失败 ${i.failureEventCount}<br>映射完整 ${i.mappingCompleteMemberCount}；缺失 ${i.mappingIncompleteMemberCount}<br>签名一致性汇总；异常提示：无`;
    } else if (false) {
      body = `校验已有结果成员 ${v.matchedMemberCount}/${v.expectedMemberCount}<br>校验失败 ${v.failureRequestCount}（≡固件校验异常）<br>产测异常与未分类分项、总体去重设备<br>异常提示：无`;
    }
    return `<div class="feishu-window"><article class="feishu-card"><div class="feishu-card-head"><span class="bot-avatar">产</span><div><div class="feishu-card-title">${esc(meta.title)}｜${type.startsWith("BATCH") ? "BN20230501" : type === "DAILY" ? "2026-11-30" : "2026W49"}</div><div class="feishu-card-time">产测报告机器人</div></div></div><div class="feishu-card-body"><div class="mini-note">${body}</div><div class="message-version" style="margin-top:8px">数据版本 v1 · 配置 cfg-demo-01</div></div></article></div>`;
  }

  function renderLogic() {
    const scenario = L.createScenario(state.logicScenarioId);
    const verification = L.computeVerification(scenario.logs);
    const issue = L.computeIssue(scenario.members, scenario.issueEvents);
    const upc = L.computeUpc(scenario.upcLogs, scenario.upcSources);
    const deviceText = verification.distinctDeviceCount === null ? "未知" : verification.distinctDeviceCount;
    const sourceTable = state.logicSource === "VERIFY" ? renderVerifySource(scenario) : renderIssueSource(scenario);
    return `<div class="page-title-row"><div><h1 class="page-title">取数逻辑<span class="tag info" style="margin-left:8px">演示辅助 · 非产品页面</span></h1><p class="page-description">供评审核对计算过程：选场景→现场复算→对源记录。产品内取数过程见报告抽屉"取数链路"。<button class="btn text" type="button" data-page="tasks">返回报告任务</button></p></div><button class="btn primary" type="button" data-action="recalculate" ${state.loading ? "disabled" : ""}>${state.loading ? "计算中…" : "重新计算"}</button></div>
    ${state.loading ? '<div class="loading-bar"></div>' : ""}
    <section class="panel note-host" data-anchor-target="logic-scenario">${anchor(1, "logic-scenario")}<div class="panel-body"><div class="inline-controls"><div class="field"><label for="logicScenario">演示场景</label><select class="select" id="logicScenario">${options(SCENARIOS, state.logicScenarioId)}</select></div><div class="field"><label>当前输入</label><div><span class="tag primary">${esc(scenario.batchNumber)}</span> <span class="tag info">${esc(scenario.memberSnapshotVersion)}</span></div></div></div></div></section>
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
    <section class="panel note-host" data-anchor-target="logic-source">${anchor(4, "logic-source")}<div class="panel-header"><div><h2 class="panel-title">本次源记录</h2><div class="panel-subtitle">输入记录与上方计算结果一一对应</div></div><div class="segmented"><button type="button" data-action="logic-source" data-source="VERIFY" aria-current="${state.logicSource === "VERIFY"}">校验日志</button><button type="button" data-action="logic-source" data-source="ISSUE" aria-current="${state.logicSource === "ISSUE"}">签发记录</button></div></div>${sourceTable}</section>
`;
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
    return `<div class="page-title-row"><div><h1 class="page-title">推送任务</h1><p class="page-description">查看各报告的飞书推送状态与恢复。</p></div></div>
    ${renderPushTasks()}`;
  }


  function renderPushTasks() {
    return `<section class="panel note-host" data-anchor-target="push-tasks">${anchor(1, "push-tasks")}<div class="panel-header"><div><h2 class="panel-title">推送任务</h2></div></div><div class="table-wrap"><table><thead><tr><th>报告</th><th>类型</th><th>接收群</th><th>状态</th><th class="numeric">Attempt</th><th>配置版本</th><th>操作</th></tr></thead><tbody>${reports.map((report) => {
      const attempts = report.id === state.activeReportId ? state.pushAttempts.length : 0;
      return `<tr><td class="mono">${esc(report.id)}</td><td>${esc(TYPE_LABELS[report.type])}</td><td>品质产测通报群 <span class="tag info">虚拟</span></td><td>${report.manual ? "仅平台查看" : statusTag(report.pushStatus)}</td><td class="numeric">${attempts}</td><td class="mono">cfg-demo-01</td><td><button class="btn text" type="button" data-action="open-push" data-id="${esc(report.id)}">打开推送</button></td></tr>`;
    }).join("")}</tbody></table></div></section>`;
  }

  function renderMessageCard(data) {
    const report = currentReport();
    const v = data.verification;
    const i = data.issue;
    const u = data.upc;
    const isEmpty = data.scenario.id === "empty";
    const titleMap = { DAILY: "产测日报", WEEKLY: "产测周报", BATCH: "产测批次整体报告" };
    const isManual = state.manualReports.includes(state.activeReportId);
    const title = `${titleMap[state.reportType]}｜${state.reportType.startsWith("BATCH") ? data.scenario.batchNumber : state.reportType === "DAILY" ? "2026-11-30" : "2026-11-30 至 2026-12-06"}${isManual ? "（手动生成 · 仅平台查看）" : ""}`;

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
    } else if (state.reportType === "BATCH") {
      // 批次整体报告模板（PRD §4.3）：消耗＋签发/校验成功失败＋失败原因分布＋成员快照
      const total = data.scenario.members.length || 100;
      const macSet = new Set(v.matchedLogs.map((l) => L.normalizeMac(l.mac)).filter(Boolean));
      const consumed = Math.round((macSet.size / total) * 100);
      const issueFail = i.terminalFailureMemberCount;
      const issueReasons = issueFail ? `签发失败 ${issueFail}（按错误码/状态分组；未知单列"未分类/未知原因"）` : "签发失败 0";
      const verifyReasons = v.perResult.filter((r) => r.requestCount > 0 && (r.result === "MISMATCH" || r.result === "NOT_FOUND")).map((r) => `${r.result} ${r.requestCount}`).join("、");
      metrics = `<div class="message-metrics"><div class="message-metric"><span>批次消耗</span><strong>${macSet.size} / ${total} ＝ ${consumed}%</strong></div><div class="message-metric"><span>阈值</span><strong>${state.batchThreshold}%</strong></div></div>
      <div class="message-alert"><strong>签发</strong>：成功 ${i.completedMemberCount}；失败 ${issueFail}<br>签发失败原因分布：${esc(issueReasons)}<br><strong>校验</strong>：成功 ${v.counts.SUCCESS}；失败 ${v.failureRequestCount}<br>校验失败原因分布：${esc(verifyReasons || "无")}（MISMATCH+NOT_FOUND 为校验失败组）</div>
      <div class="message-alert">成员快照：随申请即可见（当前态＋最近更新时间），不依赖本报告。<br>异常提示：${esc(anomalies())}</div>`;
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
        <div class="message-scope">统计范围：${esc(state.reportType === "DAILY" ? "2026-11-30 · Asia/Shanghai" : state.reportType === "WEEKLY" ? "2026-11-30 至 2026-12-06 · Asia/Shanghai" : `${data.scenario.batchNumber} · ${data.scenario.memberSnapshotVersion}`)}</div>
        ${metrics}
        <div class="message-version">生成版本：v1（快照固定）　配置版本：cfg-demo-01<br>报告 ID：${esc(report.id)}</div>
        <div class="mini-note" style="margin-top:8px">本消息为生成时点快照，数据不自动更新；如需最新数据请手动生成新报告。</div>
        <button class="report-link" type="button" data-action="open-details" title="跳转产测平台报告明细页 /reports/${esc(report.id)}?v=${report.dataVersion}（平台登录态＋报告权限鉴权；自定义机器人卡片仅 open_url 跳转）">查看本次报告 →</button>
        <div class="mini-note" style="margin-top:10px">生成时间：2026-12-01 08:10:00 · Asia/Shanghai</div>
      </div></article></div>`;
  }

  function pushHistory() {
    if (!state.pushAttempts.length) return '<div class="mini-note">尚无新的推送尝试。</div>';
    return `<ul class="attempt-list">${state.pushAttempts.map((attempt) => `<li class="attempt-item ${attempt.tone}">#${attempt.number} · ${esc(attempt.time)}<br>${esc(attempt.message)}<br><span class="mono">cfg-demo-01</span></li>`).join("")}</ul>`;
  }

  function renderPushPanel() {
    const status = state.pushStatus;
    let actions = `<button class="btn primary" type="button" data-action="simulate-push" ${status === "SENDING" ? "disabled" : ""}>${status === "SENDING" ? "推送中…" : "模拟推送"}</button>`;
    if (status === "RETRY_WAIT") actions = `<button class="btn primary" type="button" data-action="retry-push">执行有界重试</button>`;
    if (status === "FAILED") actions = `<button class="btn primary" type="button" data-action="repair-push">修复配置并补偿</button>`;
    if (status === "UNKNOWN") actions = `<button class="btn" type="button" data-action="unknown-found">确认群内已存在</button><button class="btn primary" type="button" data-action="unknown-compensate">人工补偿</button>`;
    return `<section class="push-panel note-host" data-anchor-target="push-panel">${anchor(4, "push-panel")}<div class="panel-body"><div class="push-status-row"><strong>模拟推送</strong>${statusTag(status)}</div><div class="field"><label for="pushScenario">回执场景</label><select class="select" id="pushScenario" ${status === "SENDING" ? "disabled" : ""}>${options([["success", "成功：code=0"], ["rateLimit", "限频：首次 11232，重试成功"], ["config", "配置错误：19021"], ["unknown", "超时：结果 UNKNOWN"]], state.pushScenario)}</select></div><div class="push-actions">${actions}</div><div style="margin-top:14px">${pushHistory()}</div></div></section>`;
  }

  function renderMessageTab(data) {
    // 手动生成的报告不发群、只在平台查看：不显示模拟推送面板
    const isManual = state.manualReports.includes(state.activeReportId);
    if (isManual) {
      return `<div class="report-layout">${renderMessageCard(data)}<section class="push-panel"><div class="panel-body"><div class="mini-note">手动生成的报告仅在平台查看，不推送飞书群。</div></div></section></div>`;
    }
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
    <section class="panel note-host" data-anchor-target="summary-verify">${anchor(1, "summary-verify")}<div class="panel-header"><h2 class="panel-title">产测异常汇总（含上位机）</h2></div><div class="table-wrap"><table><thead><tr><th>异常分类</th><th class="numeric">记录数</th><th class="numeric">去重设备</th><th>状态</th></tr></thead><tbody>
      <tr><td>固件校验异常（MISMATCH+NOT_FOUND）</td><td class="numeric">${v.failureRequestCount}</td><td class="numeric">${v.deviceView ? v.deviceView.deviceCount : "—"}</td><td><span class="tag success">平台日志</span></td></tr>
      ${subitemRow(u.subitems[0])}
      ${subitemRow(u.subitems[1])}
      <tr><td>UNCLASSIFIED（未分类）</td><td class="numeric">${u.unclassifiedRecordCount === null ? "UNKNOWN" : u.unclassifiedRecordCount}${u.unclassifiedRecordCount === null ? `（已接入源 ${u.unclassifiedKnownCount}）` : ""}</td><td class="numeric">${u.unclassifiedDeviceCount === null ? "UNKNOWN" : u.unclassifiedDeviceCount}</td><td>${u.unclassifiedRecordCount === null ? '<span class="tag warning">UNKNOWN</span>' : '<span class="tag info">单列</span>'}</td></tr>
    </tbody></table></div>
    <div class="panel-body"><div class="formula">总体去重设备：${deviceTotalText}${u.distinctDeviceCount === null ? `（已去重 ${u.deviceCount} 台${u.pendingReviewCount ? `，待核 ${u.pendingReviewCount} 条` : ""}）` : ""}${u.dataIssueDeviceCount > 0 ? `　<span style="color:var(--danger)">其中数据问题 ${u.dataIssueDeviceCount} 台，需人工核对</span>` : ""}</div></div></section>
    <section class="panel"><div class="panel-header"><h2 class="panel-title">人工核对集中清单</h2><div class="panel-subtitle">缺 MAC 待核 / MAC 冲突数据问题 / SN 不一致，一处拉出全部</div></div>${u.checklist.length ? `<div class="table-wrap"><table><thead><tr><th>类型</th><th>记录 / 设备</th><th>详情</th></tr></thead><tbody>${u.checklist.map((item) => `<tr><td><span class="tag ${item.type === "缺 MAC/待核" ? "warning" : item.type === "数据问题" ? "danger" : "info"}">${esc(item.type)}</span></td><td class="mono">${esc(item.label)}</td><td>${esc(item.detail)}</td></tr>`).join("")}</tbody></table></div>` : '<div class="empty-state">本期无待人工核对项。</div>'}</section>
    <section class="panel"><div class="panel-header"><h2 class="panel-title">九枚举原始结果</h2></div><div class="table-wrap"><table><thead><tr><th>原始结果</th><th>枚举</th><th>归属</th><th class="numeric">请求数</th></tr></thead><tbody>${[...failRows, ...otherRows].map((row) => `<tr><td>${resultTag(row.result)}</td><td class="mono">${esc(row.result)}</td><td>${row.group === "FAIL" ? '<span class="tag danger">固件校验异常</span>' : '<span class="tag info">其他校验结果</span>'}</td><td class="numeric">${row.requestCount}</td></tr>`).join("")}</tbody></table></div></section>
`;
  }

  function renderCsvTab(data) {
    const linkSelector = `<div class="field"><label for="linkState">访问权限</label><select class="select" id="linkState">${options([["OK", "正常：有权限"], ["FORBIDDEN", "无权限"], ["EXPIRED", "登录已失效"]], state.linkState)}</select></div>`;
    if (state.linkState !== "OK") {
      return `<section class="panel note-host" data-anchor-target="csv-access">${anchor(1, "csv-access")}<div class="panel-body">${linkSelector}<div class="permission-panel"><div class="empty-icon">×</div><h3>${state.linkState === "FORBIDDEN" ? "当前身份无权读取" : "登录已失效"}</h3><p>请联系平台技术人员。</p></div></div></section>`;
    }
    // 失败明细表格：SN、MAC、三元组摘要、失败原因，按 MAC 去重
    const rows = buildFailureRows(data);
    return `<section class="panel note-host" data-anchor-target="csv-fields">${anchor(1, "csv-fields")}<div class="panel-header"><div><h2 class="panel-title">失败明细</h2><div class="panel-subtitle">签发失败与校验失败设备清单，按 MAC 去重</div></div></div>${linkSelector}
    <div class="table-wrap"><table><thead><tr><th>SN</th><th>MAC</th><th>三元组摘要</th><th>失败原因</th></tr></thead><tbody>${rows.map((r) => `<tr><td class="mono">${esc(r.sn)}${r.snDiff ? ' <span class="tag warning">SN 不一致</span>' : ""}</td><td class="mono">${esc(r.mac)}${r.dataIssue ? ' <span class="tag danger">数据问题</span>' : ""}</td><td>${esc(r.triplet)}</td><td>${esc(r.reason)}</td></tr>`).join("")}</tbody></table></div></section>`;
  }

  function buildFailureRows(data) {
    // 汇总校验失败（MISMATCH/NOT_FOUND）与签发失败成员，按 MAC 去重
    const map = new Map();
    const add = (sn, mac, triplet, reason) => {
      const key = L.normalizeMac(mac) || sn || "unknown";
      if (!map.has(key)) map.set(key, { sn, mac, triplet, reason: [], dataIssue: false, snDiff: false });
      const row = map.get(key);
      if (!row.reason.includes(reason)) row.reason.push(reason);
    };
    data.scenario.logs.filter((l) => l.visible !== false && (l.result === "MISMATCH" || l.result === "NOT_FOUND")).forEach((l) => {
      add(l.sn, l.mac, `${data.scenario.members.find((m) => m.sn === l.sn)?.productKey || "DEMO_PK"} / ${l.sn}`, l.result === "MISMATCH" ? "校验失败：签名不一致" : "校验失败：未找到 SN/MAC");
    });
    data.scenario.members.filter((m) => m.issueState === "FAILED_FINAL").forEach((m) => {
      add(m.sn, m.mac, `${m.productKey} / ${m.deviceName}`, "签发失败");
    });
    // SN 不一致与 MAC 冲突标记（沿用 R04 规则）
    const bySn = {};
    [...map.values()].forEach((r) => { bySn[r.sn] = bySn[r.sn] || []; bySn[r.sn].push(r); });
    Object.values(bySn).forEach((list) => { if (list.length > 1) list.forEach((r) => { r.snDiff = true; }); });
    return [...map.values()].map((r) => ({ ...r, reason: r.reason.join("；") }));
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
    if (report.orderSnapshot) {
      data.verification.requestCountTotal = report.requestCount;
      data.verification.failureRequestCount = report.failureCount;
    }
    $("#drawerTitle").textContent = `${TYPE_LABELS[state.reportType]}预览`;
    $("#drawerSubtitle").textContent = `${report.id} · v${report.dataVersion} · ${state.scenario.label}`;
    const orderProgress = report.orderSnapshot ? `<div class="panel-body">订单 ${esc(report.period)} · 登记批次 ${report.orderSnapshot.batches.length} 个 · 有效校验 ${report.orderSnapshot.completed}/${report.orderSnapshot.total}</div>` : "";
    const productFilter = isPeriodic(report.type) ? `<div class="panel-body"><div class="field">
      <label for="drawerProduct">汇总产品</label><select class="select" id="drawerProduct">${options(productOptions, state.drawerProduct)}</select>
      </div></div>` : "";
    $("#drawerContent").innerHTML = `${orderProgress}${productFilter}<nav class="drawer-tabs" aria-label="报告预览分页">${[["summary", "汇总数据"], ["csv", "失败明细"]].map(([id, label]) => `<button class="drawer-tab" type="button" data-action="drawer-tab" data-tab="${id}" aria-current="${state.drawerTab === id}">${label}</button>`).join("")}</nav>
    ${state.drawerTab === "csv" ? renderCsvTab(data) : renderSummaryTab(data)}`;
  }

  const MANUAL_TARGETS = {
    BATCH: ["BN20230501", "BN20230502", "BN20230503", "BN20230504", "BN20230505", "BN20230601", "BN20230701"],
    ORDER: ["PO-0180"],
  };

  function renderManualResults() {
    const label = state.manualType === "BATCH" ? "批次号" : "订单号";
    const query = state.manualQuery.trim().toLowerCase();
    const hits = query ? MANUAL_TARGETS[state.manualType].filter((id) => id.toLowerCase().includes(query)) : [];
    if (!query) return `<div class="empty-state">输入${label}关键字进行查询。</div>`;
    if (!hits.length) return `<div class="empty-state">无匹配${label}。</div>`;
    return `<div class="table-wrap"><table><thead><tr><th>${label}</th><th>操作</th></tr></thead><tbody>${hits.map((id) =>
      `<tr><td class="mono">${esc(id)}</td><td><button class="btn text" type="button" data-action="select-manual-target" data-target-id="${esc(id)}">选择</button></td></tr>`).join("")}</tbody></table></div>`;
  }

  function renderModal() {
    const modal = $("#revisionModal");
    const open = Boolean(state.manualModalOpen);
    modal.classList.toggle("open", open);
    modal.setAttribute("aria-hidden", String(!open));
    if (!open) return;
    const label = state.manualType === "BATCH" ? "批次号" : "订单号";
    $("#modalContent").innerHTML = `<div class="note-host" data-anchor-target="manual-select">
      <fieldset class="manual-mode"><legend>生成依据</legend>
        <label><input type="radio" name="manualType" value="BATCH" ${state.manualType === "BATCH" ? "checked" : ""}> 批次号</label>
        <label><input type="radio" name="manualType" value="ORDER" ${state.manualType === "ORDER" ? "checked" : ""}> 订单号</label>
      </fieldset>
      <div class="field"><label for="manualQuery">${label}查询</label><input class="input" id="manualQuery" value="${esc(state.manualQuery)}" placeholder="输入${label}关键字" autocomplete="off"></div>
      <div id="manualResults">${renderManualResults()}</div>
      <p id="manualSelection" aria-live="polite">${state.manualSelection ? `已选${label}：${esc(state.manualSelection)}` : "请从查询结果中选择一项。"}</p>
      <div class="modal-actions"><button class="btn" type="button" data-action="close-modal">取消</button><button class="btn primary" type="button" data-action="confirm-manual-generate" ${state.manualSelection ? "" : "disabled"}>生成报告</button></div>
    </div>`;
  }

  function render() {
    document.querySelectorAll("[data-page]").forEach((button) => button.setAttribute("aria-current", String(button.dataset.page === state.page)));
    $("#pageContent").innerHTML = state.page === "tasks" ? renderTasks() : state.page === "logic" ? renderLogic() : state.page === "templates" ? renderTemplates() : renderExceptions();
    renderDrawer();
    renderModal();
    renderAnnotations();
    renderMessagePreviewSlot();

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
    state.drawerProduct = isPeriodic(report.type) ? state.filters.product : "ALL";
    state.scenarioId = report.scenario;
    state.scenario = L.createScenario(report.scenario);
    // 手动生成的报告用所选批次号
    if (report.period && report.type === "BATCH") state.scenario.batchNumber = report.period;
    state.drawerTab = "summary";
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
    state.activeReportId = state.reportType === "DAILY" ? "RPT-DAILY-20261130" : state.reportType === "WEEKLY" ? "RPT-WEEKLY-2026W49" : "RPT-BATCH-BN20230501";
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
    currentReport().updated = new Date().toLocaleString("zh-CN", { hour12: false });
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
        showToast("推送成功");
      } else if (state.pushScenario === "rateLimit") {
        addAttempt("warning", "飞书返回 11232：触发限频，等待有界重试");
        updatePushStatus("RETRY_WAIT");
        showToast("已进入 RETRY_WAIT，可重试");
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
    } else if (action === "product-config") {
      productDemo.openConfig();
    } else if (action === "show-message-preview") {
      state.showMessagePreview = !state.showMessagePreview;
      render();
    } else if (action === "manual-generate") {
      state.manualModalOpen = true;
      state.manualType = "BATCH";
      state.manualSelection = null;
      state.manualQuery = "";
      render();
    } else if (action === "select-manual-target") {
      state.manualSelection = button.dataset.targetId;
      renderModal();
    } else if (action === "confirm-manual-generate") {
      const period = state.manualSelection;
      const type = state.manualType;
      if (!MANUAL_TARGETS[type].includes(period)) return;
      const n = state.manualReports.length + 1;
      const id = `RPT-${type}-MANUAL-${String(n).padStart(3, "0")}`;
      const orderSnapshot = type === "ORDER" ? { batches: ["BN20230501", "BN20230502"], total: 180, completed: 162 } : null;
      const record = { id, type, scenario: "standard", period, status: "SKIPPED", pushStatus: "SKIPPED", manual: true, dataVersion: 1,
        requestCount: orderSnapshot ? 164 : 10, failureCount: 2, memberText: orderSnapshot ? "162/180" : "手动", orderSnapshot,
        updated: new Date().toLocaleString("zh-CN", { hour12: false }) };
      reports.unshift(record);
      state.manualReports.push(id);
      state.manualModalOpen = false;
      openReport(id);
      showToast(`已生成${TYPE_LABELS[type]}：${period}`);
    } else if (action === "close-modal") {
      state.manualModalOpen = false;
      render();
    } else if (action === "query") {
      render();
    } else if (action === "reset") {
      state.filters = { query: "", type: "ALL", status: "ALL", product: "ALL" };
      render();
    } else if (action === "preview" || action === "open-push") {
      openReport(button.dataset.id);
    } else if (action === "preview-template") {
      const type = button.dataset.type;
      const targetId = type === "DAILY" ? "RPT-DAILY-20261130" : type === "WEEKLY" ? "RPT-WEEKLY-2026W49" : "RPT-BATCH-BN20230501";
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
    } else if (action === "download-csv") {
      downloadCsv();
    }
  });

  document.addEventListener("input", (event) => {
    if (event.target.id === "filterQuery") state.filters.query = event.target.value;
    if (event.target.id === "manualQuery") {
      state.manualQuery = event.target.value;
      state.manualSelection = null;
      $("#manualResults").innerHTML = renderManualResults();
      $("#manualSelection").textContent = "请从查询结果中选择一项。";
      $('[data-action="confirm-manual-generate"]').disabled = true;
    }

  });

  document.addEventListener("change", (event) => {
    const target = event.target;
    if (target.name === "manualType") {
      state.manualType = target.value;
      state.manualSelection = null;
      state.manualQuery = "";
      renderModal();
    } else if (target.id === "previewType") {
      state.previewType = target.value;
      renderMessagePreviewSlot();
    } else if (target.id === "previewThreshold") {
      const key = state.previewType === "BATCH" ? "batchThreshold" : "orderThreshold";
      state[key] = Math.min(100, Math.max(1, Math.round(Number(target.value) || 90)));
      productDemo.setThresholds(state.batchThreshold, state.orderThreshold);
      renderMessagePreviewSlot();
    } else if (target.id === "filterProduct") {
      state.filters.product = target.value;
      render();
    } else if (target.id === "drawerProduct") {
      state.drawerProduct = target.value;
      renderDrawer();
    } else if (target.id === "filterType") {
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
    } else if (target.id === "batchThreshold") {
      const val = Math.min(100, Math.max(1, Number(target.value) || 90));
      state.batchThreshold = val;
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
      state.manualModalOpen = false;
      render();
    }
  });
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    if (state.manualModalOpen) state.manualModalOpen = false;
    else if (state.drawerOpen) state.drawerOpen = false;
    else return;
    render();
  });

  render();
})();
