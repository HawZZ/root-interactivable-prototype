(function (root) {
  "use strict";

  const products = { AIR: "样例吸奶器 A", FLOW: "样例洗奶瓶机 B" };
  const batches = [
    { id: "BN-1214-A", order: "PO-1214-01", product: "AIR", size: 100 },
    { id: "BN-1214-B", order: "PO-1214-01", product: "FLOW", size: 80 },
    { id: "BN-1214-C", order: "PO-1214-02", product: "AIR", size: 20 },
  ];
  const reports = [
    { id: "DAILY-1214", type: "日报", label: "2026-12-14", start: "2026-12-14", end: "2026-12-15" },
    { id: "WEEKLY-1214", type: "周报", label: "2026-12-08 至 2026-12-14", start: "2026-12-08", end: "2026-12-15" },
    ...batches.map((batch) => ({ id: batch.id, type: "批次整体报告", label: batch.id })),
    ...[...new Set(batches.map((batch) => batch.order))].map((id) => ({ id, type: "订单整体报告", label: id })),
  ];
  const devices = batches.flatMap((batch, batchIndex) =>
    Array.from({ length: batch.size }, (_, index) => ({
      ...batch, index, mac: `02:00:00:15:${(batchIndex + 1).toString(16).padStart(2, "0")}:${(index + 1).toString(16).padStart(2, "0")}`.toUpperCase(),
      sn: `DEMO-${batchIndex + 1}-${String(index + 1).padStart(3, "0")}`,
    })));
  const threshold = 5;
  const phases = ["issue", "verify"];
  const captions = {
    issue: { success: "签发成功", failure: "签发失败", none: "未签发" },
    verify: { success: "校验成功", failure: "校验失败", none: "未校验" },
  };
  function sampleReason(device, phase) {
    if (phase === "issue") return device.index % 3 === 0 ? "签发请求超时" : "签发参数缺失";
    return device.index % 3 === 0 ? "未找到三元组" : "三元组不匹配";
  }

  function createState() {
    const events = [];
    const add = (device, phase, status, date) => events.push({
      mac: device.mac, phase, status, date, reason: status === "failure" ? sampleReason(device, phase) : "",
    });
    for (const device of devices) {
      if (device.index < Math.floor(device.size * .85)) {
        add(device, "issue", "success", "2026-12-13T09:00:00");
        add(device, "verify", "success", "2026-12-14T09:20:00");
        if (device.index === 0) add(device, "verify", "failure", "2026-12-14T10:00:00");
      } else if (device.id === "BN-1214-A" && device.index < 89) {
        add(device, "issue", "failure", "2026-12-14T09:00:00");
      } else if (device.id === "BN-1214-B" && device.index < 71) {
        add(device, "verify", "failure", "2026-12-14T09:00:00");
      } else if (device.id === "BN-1214-C" && device.index === 18) {
        add(device, "issue", "success", "2026-12-10T09:00:00");
        add(device, "verify", "success", "2026-12-10T10:00:00");
      }
    }
    events.sort((a, b) => a.date.localeCompare(b.date));
    return { events, alerts: [], above: new Map(), eventStep: 0 };
  }

  function buildStates(events, report) {
    const states = new Map();
    const visible = new Set();
    for (const event of events) {
      if (report.end && event.date >= report.end) continue;
      if (!report.start || event.date >= report.start) visible.add(event.mac);
      if (!states.has(event.mac)) states.set(event.mac, { issue: "none", verify: "none", issueReason: "", verifyReason: "" });
      const row = states.get(event.mac);
      if (row.issue === "success" && row.verify === "success") continue;
      row[event.phase] = event.status;
      row[event.phase + "Reason"] = event.status === "failure" ? event.reason?.trim() || "原因未记录" : "";
    }
    return { states, visible };
  }

  function failureDistribution(failed, counts) {
    return phases.map((phase) => {
      const totals = new Map();
      for (const row of failed) {
        if (row[phase] !== "failure") continue;
        const reason = row[phase + "Reason"];
        totals.set(reason, (totals.get(reason) || 0) + 1);
      }
      const total = counts[phase].failure;
      const reasons = Array.from(totals, ([name, count]) => ({ name, count, percent: count * 100 / total }));
      reasons.sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "zh-CN"));
      return { phase, label: captions[phase].failure, total, reasons };
    });
  }

  function getReport(state, report, filter = {}) {
    const { states, visible } = buildStates(state.events, report);
    const rows = devices.filter((device) => (
      (report.start || (report.type === "批次整体报告" ? device.id === report.id : device.order === report.id))
      && (!report.start || visible.has(device.mac))
      && (!filter.batch || filter.batch === device.id)
      && (!filter.order || filter.order === device.order)
      && (!filter.product || filter.product === device.product)
    )).map((device) => ({ ...device, issue: "none", verify: "none", ...states.get(device.mac) }));
    const counts = { total: rows.length, issue: { success: 0, failure: 0, none: 0 }, verify: { success: 0, failure: 0, none: 0 } };
    for (const row of rows) for (const phase of phases) counts[phase][row[phase]] += 1;
    const failed = rows.filter((row) => phases.some((phase) => row[phase] === "failure"));
    const judgment = !counts.total ? "待判定" : counts.verify.success === counts.total ? "PASS" : failed.length ? "NG" : "OK";
    const batchIds = [...new Set(rows.map((row) => row.id))];
    const orderIds = [...new Set(rows.map((row) => row.order))];
    const productNames = [...new Set(rows.map((row) => products[row.product]))];
    const distribution = failureDistribution(failed, counts);
    return { report, rows, counts, failed, distribution, judgment, batchIds, orderIds, productNames };
  }

  function getRates(counts) {
    return Object.fromEntries(phases.map((phase) => [phase, counts.total ? counts[phase].failure * 100 / counts.total : 0]));
  }

  function applyEvents(state, changes) {
    if (!changes.length) return;
    state.eventStep += 1;
    const date = "2026-12-15T10:" + String(Math.floor(state.eventStep / 60)).padStart(2, "0") + ":" + String(state.eventStep % 60).padStart(2, "0");
    for (const {device, phase, status} of changes) {
      state.events.push({ mac: device.mac, phase, status, date, reason: status === "failure" ? sampleReason(device, phase) : "" });
    }
    for (const report of reports.filter((item) => !item.start)) {
      const view = getReport(state, report);
      const rates = getRates(view.counts);
      const triggeredPhases = phases.filter((phase) => view.counts.total > 0
        && view.counts[phase].failure * 100 >= view.counts.total * threshold);
      const above = triggeredPhases.length > 0;
      if (above && !state.above.get(report.id)) {
        state.alerts.push({ id: state.alerts.length + 1, report, counts: view.counts, distribution: view.distribution,
          productNames: view.productNames, triggeredPhases, rates, date, status: "待发送" });
      }
      state.above.set(report.id, above);
    }
  }

  function setFailureLevel(state, report, phase, percent) {
    const view = getReport(state, report);
    const desired = percent < threshold
      ? Math.floor(view.counts.total * percent / 100)
      : Math.ceil(view.counts.total * percent / 100);
    const candidates = view.rows.filter((row) => phases.some((key) => row[key] !== "success"));
    if (desired > candidates.length) return "当前可调整设备不足，重置模拟数据后可重新演示。";
    applyEvents(state, candidates.map((device, index) => ({
      device, phase, status: index < desired ? "failure" : device[phase] === "failure" ? "success" : device[phase],
    })).filter(({device, phase: key, status}) => device[key] !== status));
    return "";
  }

  function continueVerification(state, report, percent) {
    const view = getReport(state, report);
    const target = Math.ceil(view.counts.total * percent / 100);
    const needed = Math.max(0, target - view.counts.verify.success);
    applyEvents(state, view.rows.filter((row) => row.verify !== "success").slice(0, needed)
      .map((device) => ({ device, phase: "verify", status: "success" })));
  }

  function repeatFailure(state, report) {
    const device = getReport(state, report).rows.find((row) => row.issue === "success" && row.verify === "success");
    if (!device) return "";
    applyEvents(state, phases.map((phase) => ({ device, phase, status: "failure" })));
    return device.mac;
  }

  const api = { products, batches, reports, captions, threshold, createState, getReport, getRates,
    setFailureLevel, continueVerification, repeatFailure };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.ReportModel = api;
})(typeof window === "undefined" ? globalThis : window);
