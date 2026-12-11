(function (root) {
  "use strict";

  const products = Object.freeze({ AIR: "样例吸奶器 A", FLOW: "样例洗奶瓶机 B" });
  const storageKey = "production-reports.demo-owners.v1";
  const defaultOwners = { AIR: ["quality.air@example.com"], FLOW: ["quality.flow@example.com"] };
  const parseEmails = (text) => [...new Set(text.split(/\s+/).filter(Boolean).map((email) => email.toLowerCase()))];
  const validEmail = (email) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email);
  const reached = (completed, total, threshold) => total > 0 && completed * 100 >= total * threshold;
  const targets = (keys, owners) => [...new Set(keys.flatMap((key) => owners[key] || []))];
  const statusLabels = { pending: "待发送", sent: "发送成功", failed: "发送失败", skipped: "未配置收件人" };

  function createDemo() {
    return { batches: [{ id: "BN-100", product: "AIR", total: 100, completed: 89, report: null }], order: null };
  }

  function orderCounts(demo) {
    return demo.batches.reduce((count, batch) => ({
      total: count.total + batch.total, completed: count.completed + batch.completed,
    }), { total: 0, completed: 0 });
  }

  function createReport(id, completed, total, threshold, recipients) {
    return { id, completed, total, threshold, recipients,
      channels: { feishu: "pending", email: recipients.length ? "pending" : "skipped" } };
  }

  function recordVerification(demo, batch, completed, config, owners) {
    batch.completed = Math.max(batch.completed, Math.min(completed, batch.total));
    if (!batch.report && reached(batch.completed, batch.total, config.batch)) {
      batch.report = createReport(batch.id, batch.completed, batch.total, config.batch, targets([batch.product], owners));
    }
    const count = orderCounts(demo);
    if (!demo.order && reached(count.completed, count.total, config.order)) {
      demo.order = createReport("PO-0180", count.completed, count.total, config.order,
        targets(demo.batches.map((item) => item.product), owners));
    }
  }

  function setDelivery(report, channel, result) {
    if (report && ["feishu", "email"].includes(channel) && ["sent", "failed"].includes(result)
        && ["pending", "failed"].includes(report.channels[channel])) {
      report.channels[channel] = result;
    }
  }

  if (typeof module !== "undefined" && module.exports) {
    module.exports = { createDemo, orderCounts, recordVerification, setDelivery, parseEmails, validEmail };
    return;
  }

  const escape = (value) => String(value).replace(/[&<>"']/g, (char) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
  const $ = (selector) => document.querySelector(selector);
  const owners = { ...defaultOwners };
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) || "{}");
    for (const key of Object.keys(products)) {
      if (Array.isArray(saved?.[key]) && saved[key].every((email) => typeof email === "string" && validEmail(email))) owners[key] = saved[key];
    }
  } catch { /* Use the session defaults if storage is unavailable. */ }

  const dialog = $("#productConfig");
  const configForm = $("#productConfigForm");
  const productSelect = $("#ownerProduct");
  const emailField = $("#ownerEmails");
  const ownerStatus = $("#ownerStatus");
  productSelect.innerHTML = Object.entries(products).map(([id, name]) => `<option value="${id}">${escape(name)}</option>`).join("");
  function showOwners() {
    emailField.value = owners[productSelect.value].join("\n");
    ownerStatus.textContent = "";
    emailField.setCustomValidity("");
  }
  productSelect.addEventListener("change", showOwners);
  emailField.addEventListener("input", () => {
    emailField.setCustomValidity("");
    ownerStatus.textContent = "";
  });
  configForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const emails = parseEmails(emailField.value);
    const invalid = emails.find((email) => !validEmail(email));
    if (invalid) {
      emailField.setCustomValidity("请输入有效邮箱：" + invalid);
      emailField.reportValidity();
      return;
    }
    owners[productSelect.value] = emails;
    try { localStorage.setItem(storageKey, JSON.stringify(owners)); } catch { /* Remain usable in this session. */ }
    showOwners();
    ownerStatus.textContent = emails.length ? `已保存 ${emails.length} 个负责人邮箱` : "已保存，当前产品未配置收件人";
  });
  $("#closeProductConfig").addEventListener("click", () => dialog.close());

  let demo = createDemo();
  let showDemo = false;
  let configuration = { batch: 90, order: 90 };
  const slot = $("#deliveryDemoSlot");
  const channelRows = (report) => Object.entries(report.channels).map(([channel, status]) => {
    const name = channel === "feishu" ? "飞书" : "邮件";
    const updatable = status === "pending" || status === "failed";
    return `<tr><td>${name}</td><td>${statusLabels[status]}${channel === "email" && report.recipients.length
      ? `<div class="cell-sub delivery-address">${report.recipients.map(escape).join("、")}</div>` : ""}</td><td>${updatable
      ? `<button class="btn text" type="button" data-delivery="sent" data-id="${report.id}" data-channel="${channel}">${status === "failed" ? "重试成功" : "模拟成功"}</button>
         <button class="btn text" type="button" data-delivery="failed" data-id="${report.id}" data-channel="${channel}">模拟失败</button>` : "—"}</td></tr>`;
  }).join("");

  function renderDemo() {
    const toggle = $("#deliveryDemoToggle");
    toggle.setAttribute("aria-expanded", String(showDemo));
    if (!showDemo) { slot.innerHTML = ""; return; }
    const count = orderCounts(demo);
    const first = demo.batches[0];
    const second = demo.batches[1];
    const firstThreshold = Math.ceil(first.total * configuration.batch / 100);
    const secondThreshold = second ? Math.ceil(second.total * configuration.batch / 100) : 0;
    const reports = [...demo.batches.map((batch) => batch.report), demo.order].filter(Boolean);
    slot.innerHTML = `<section class="panel" aria-label="首达及发送演示">
      <div class="panel-header"><div><h2 class="panel-title">首达及发送演示</h2><div class="panel-subtitle">虚构校验事件和发送结果</div></div></div>
      <div class="panel-body">
        <p>批次阈值 ${configuration.batch}% · 订单阈值 ${configuration.order}%</p>
        <div class="table-wrap"><table><thead><tr><th>对象</th><th>当前有效校验</th><th>自动报告数</th></tr></thead><tbody>
          ${demo.batches.map((batch) => `<tr data-demo-object="${batch.id}"><td>批次 ${batch.id}</td><td>${batch.completed} / ${batch.total}</td><td>${batch.report ? 1 : 0}</td></tr>`).join("")}
          <tr data-demo-object="PO-0180"><td>订单 PO-0180</td><td>${count.completed} / ${count.total}</td><td>${demo.order ? 1 : 0}</td></tr>
        </tbody></table></div>
        <div class="delivery-actions">
          <button class="btn" type="button" data-demo-step="first" ${first.report ? "disabled" : ""}>首批校验至 ${firstThreshold} 台</button>
          <button class="btn" type="button" data-demo-step="add" ${!first.report || second ? "disabled" : ""}>登记第二批 80 台</button>
          <button class="btn" type="button" data-demo-step="second" ${!second || second.report ? "disabled" : ""}>第二批校验至 ${secondThreshold || Math.ceil(80 * configuration.batch / 100)} 台</button>
          ${second?.report && !demo.order ? '<button class="btn" type="button" data-demo-step="complete">继续校验至全量</button>' : ""}
          <button class="btn" type="button" data-demo-step="replay" ${!second?.report ? "disabled" : ""}>重放校验事件</button>
          <button class="btn" type="button" data-demo-step="reset">重置演示</button>
        </div>
        <div aria-live="polite">${reports.length ? reports.map((report) => `<section class="delivery-report" data-delivery-report="${report.id}">
          <h3 class="panel-title">${report.id} · 首达 ${report.completed} / ${report.total}</h3>
          <p class="cell-sub">触发阈值 ${report.threshold}% · 生成时收件人已保存</p>
          <div class="table-wrap"><table><thead><tr><th>渠道</th><th>状态</th><th>模拟结果</th></tr></thead><tbody>${channelRows(report)}</tbody></table></div>
        </section>`).join("") : "<p>尚未生成自动报告。</p>"}</div>
      </div></section>`;
  }

  $("#deliveryDemoToggle").addEventListener("click", () => { showDemo = !showDemo; renderDemo(); });
  slot.addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button || button.disabled) return;
    const step = button.dataset.demoStep;
    const [first, second] = demo.batches;
    if (step === "reset") demo = createDemo();
    else if (step === "add" && first.report && !second) demo.batches.push({ id: "BN-080", product: "FLOW", total: 80, completed: 0, report: null });
    else if (step === "first") recordVerification(demo, first, Math.ceil(first.total * configuration.batch / 100), configuration, owners);
    else if (step === "second" && second) recordVerification(demo, second, Math.ceil(second.total * configuration.batch / 100), configuration, owners);
    else if (step === "complete" && second) {
      recordVerification(demo, first, first.total, configuration, owners);
      recordVerification(demo, second, second.total, configuration, owners);
    } else if (step === "replay" && second) recordVerification(demo, second, second.completed, configuration, owners);
    else if (button.dataset.delivery) {
      const report = [demo.order, ...demo.batches.map((batch) => batch.report)].find((item) => item?.id === button.dataset.id);
      setDelivery(report, button.dataset.channel, button.dataset.delivery);
    }
    renderDemo();
  });

  root.ReportProductDemo = {
    products,
    openConfig() { showOwners(); if (!dialog.open) dialog.showModal(); },
    setThresholds(batch, order) { configuration = { batch, order }; renderDemo(); },
  };
})(typeof window === "undefined" ? globalThis : window);
