(function (root) {
  "use strict";

  function evaluateOrder(order) {
    const total = order.batches.reduce((sum, batch) => sum + batch.total, 0);
    const completed = order.batches.reduce((sum, batch) => sum + batch.completed, 0);
    if (!order.report && total > 0 && completed * 10 >= total * 9) {
      order.report = Object.freeze({ completed, total });
    }
    return { completed, total, report: order.report };
  }

  const rootApi = { evaluateOrder };
  if (typeof module !== "undefined" && module.exports) {
    module.exports = rootApi;
    return;
  }

  function createOrder() {
    return { batches: [{ name: "BN-100", total: 100, completed: 89 }], report: null };
  }

  let order = createOrder();
  let section = "order";
  let product = "ALL";
  let period = "DAILY";
  const products = [
    { id: "air", name: "Air 1", emails: ["quality.air@example.com"], daily: [18, 1], weekly: [112, 5] },
    { id: "flow", name: "Flow 2", emails: ["quality.flow@example.com"], daily: [9, 2], weekly: [61, 7] },
  ];
  let editedProduct = products[0];

  const escape = (value) => String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[char]);
  const ratio = (n, d) => d ? (n * 100 / d).toFixed(1) + "%" : "待核";
  const orderPanel = () => {
    const { total, completed, report } = evaluateOrder(order);
    const batch = order.batches.find((item) => item.name === "BN-080");
    return `<section class="panel"><div class="panel-header"><div><h2 class="panel-title">订单 PO-0180</h2>
      <div class="panel-subtitle">Air 1 · 当前进度 ${completed}/${total} · ${ratio(completed, total)}</div></div>
      <span class="cell-main">${report ? "自动报告已生成" : "等待首次达到 90%"}</span></div>
      <div class="table-wrap"><table><thead><tr><th>登记批次</th><th>申请数量</th><th>有效校验</th><th>批次报告</th></tr></thead><tbody>
        ${order.batches.map((item) => `<tr><td>${item.name}</td><td>${item.total}</td><td>${item.completed}</td><td>${item.sent ? "已生成 · 飞书＋邮件" : "未触发"}</td></tr>`).join("")}
      </tbody></table></div>
      <div class="panel-body" id="orderOutcome" aria-live="polite">${report ?
        `<h3 class="panel-title">产测订单整体报告｜PO-0180</h3>
        <p>产品 Air 1 · 触发时 ${report.completed}/${report.total}（${ratio(report.completed, report.total)}）</p>
        <p>自动报告 1 份 · 飞书卡片 1 条 · 邮件收件人 ${order.recipients.length ? order.recipients.map(escape).join("、") : "未配置"}</p>` :
        "<p>尚未生成订单报告。</p>"}
      </div></section>
      <section class="panel"><div class="panel-body"><h3 class="panel-title">演示数据</h3>
      <div class="page-actions">
      <button class="btn" type="button" data-order-demo="first" ${order.batches[0].completed >= 90 ? "disabled" : ""}>首批校验至 90 台</button>
      <button class="btn" type="button" data-order-demo="add" ${batch ? "disabled" : ""}>登记第二批 80 台</button>
      <button class="btn" type="button" data-order-demo="second" ${!batch || batch.completed >= 72 ? "disabled" : ""}>第二批校验至 72 台</button>
      <button class="btn" type="button" data-order-demo="reset">重置演示</button></div></div></section>`;
  };

  const productPanel = () => `<section class="panel"><div class="panel-header"><h2 class="panel-title">产品负责人</h2></div><div class="panel-body">
    <form id="productRecipients"><div class="field"><label for="ownerProduct">产品</label><select id="ownerProduct" class="select">
    ${products.map((item) => `<option value="${item.id}" ${item === editedProduct ? "selected" : ""}>${item.name}</option>`).join("")}</select></div>
    <div class="field"><label for="ownerEmails">负责人邮箱（每行一个）</label><textarea id="ownerEmails" class="input" rows="4">${editedProduct.emails.map(escape).join("\n")}</textarea></div>
    <button class="btn primary" type="submit">保存</button> <span id="ownerStatus" role="status"></span></form></div></section>`;

  function periodicPanel() {
    const items = products.filter((item) => product === "ALL" || item.id === product);
    const label = period === "DAILY" ? "日报" : "周报";
    const key = period === "DAILY" ? "daily" : "weekly";
    const counts = items.reduce(([requests, failures], item) => [requests + item[key][0], failures + item[key][1]], [0, 0]);
    return `<section class="panel"><div class="panel-header"><h2 class="panel-title">周期报告</h2></div><div class="panel-body">
      <div class="filter-grid"><div class="field"><label for="periodFilter">报告类型</label><select class="select" id="periodFilter">
      <option value="DAILY" ${period === "DAILY" ? "selected" : ""}>日报</option><option value="WEEKLY" ${period === "WEEKLY" ? "selected" : ""}>周报</option></select></div>
      <div class="field"><label for="periodProduct">产品</label><select class="select" id="periodProduct"><option value="ALL">全部产品</option>
      ${products.map((item) => `<option value="${item.id}" ${item.id === product ? "selected" : ""}>${item.name}</option>`).join("")}</select></div></div>
      <p id="periodSummary">当前筛选汇总 · 校验请求 ${counts[0]} · 失败 ${counts[1]}</p>
      <table><thead><tr><th>报告</th><th>产品</th><th>校验请求</th><th>失败</th></tr></thead><tbody>
      ${items.map((item) => `<tr><td>${label}</td><td>${item.name}</td><td>${item[key][0]}</td><td>${item[key][1]}</td></tr>`).join("")}</tbody></table>
      <h3 class="panel-title">飞书卡片 · 产测${label}</h3>
      <p>关联产品：${products.map((item) => item.name).join("、")} · 邮件 0 封</p></div></section>`;
  }

  function render() {
    return `<div class="page-title-row"><div><h1 class="page-title">订单与产品报告</h1>
      <p class="page-description">查看订单报告、维护产品负责人和筛选周期报告。</p></div></div>
      <div class="page-actions" role="group" aria-label="订单与产品报告导航">
      ${[["order", "订单整体报告"], ["period", "周期报告"], ["owners", "产品负责人"]].map(([key, label]) =>
        `<button class="btn ${key === section ? "primary" : ""}" type="button" data-order-section="${key}">${label}</button>`).join("")}</div>
      ${section === "order" ? orderPanel() : section === "period" ? periodicPanel() : productPanel()}`;
  }

  function redraw() {
    document.querySelector("#pageContent").innerHTML = render();
  }

  document.addEventListener("click", (event) => {
    const tab = event.target.closest("[data-order-section]");
    if (tab) {
      section = tab.dataset.orderSection;
      redraw();
      return;
    }
    const action = event.target.closest("[data-order-demo]")?.dataset.orderDemo;
    if (!action) return;
    if (action === "reset") order = createOrder();
    if (action === "add") order.batches.push({ name: "BN-080", total: 80, completed: 0 });
    if (action === "first" || action === "second") {
      const target = order.batches[action === "first" ? 0 : 1];
      target.completed = target.total * 0.9;
      target.sent = true;
    }
    const hasReport = Boolean(order.report);
    evaluateOrder(order);
    if (!hasReport && order.report) order.recipients = [...products[0].emails];
    redraw();
  });

  document.addEventListener("change", (event) => {
    if (event.target.id === "ownerProduct") editedProduct = products.find((item) => item.id === event.target.value);
    else if (event.target.id === "periodProduct") product = event.target.value;
    else if (event.target.id === "periodFilter") period = event.target.value;
    else return;
    redraw();
  });

  document.addEventListener("submit", (event) => {
    if (event.target.id !== "productRecipients") return;
    event.preventDefault();
    const emails = [...new Set(document.querySelector("#ownerEmails").value.split(/\s+/).filter(Boolean).map((item) => item.toLowerCase()))];
    const invalid = emails.find((item) => !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(item));
    if (invalid) {
      document.querySelector("#ownerStatus").textContent = "请检查邮箱：" + invalid;
      return;
    }
    editedProduct.emails = emails;
    redraw();
    document.querySelector("#ownerStatus").textContent = "已保存";
  });

  root.OrderReports = { render };
})(typeof window === "undefined" ? globalThis : window);
