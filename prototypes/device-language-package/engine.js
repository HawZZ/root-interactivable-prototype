(function () {
  "use strict";

  const nonempty = value => typeof value === "string" && value.trim().length > 0;
  const matches = (value, pattern) => nonempty(value) && value === value.trim() && pattern.test(value);
  const validFw = value => matches(value, /^\d+(?:\.\d+)*$/);
  const validHw = value => matches(value, /^[A-Za-z0-9][A-Za-z0-9._-]*$/);
  const validLang = value => matches(value, /^[A-Za-z]+(?:[-_][A-Za-z0-9]+)*$/);
  const validModel = value => matches(value, /^[A-Za-z0-9][A-Za-z0-9 ._-]*$/);

  function compare(a, b) {
    const left = a.split(".");
    const right = b.split(".");
    for (let i = 0; i < Math.max(left.length, right.length); i++) {
      const x = BigInt(left[i] || "0");
      const y = BigInt(right[i] || "0");
      if (x !== y) return x < y ? -1 : 1;
    }
    return 0;
  }

  function validCondition(rule) {
    if (rule?.kind === "point") return validFw(rule.value);
    if (rule?.kind !== "range" || !validFw(rule.lo) || !validFw(rule.hi)) return false;
    if (typeof rule.incLo !== "boolean" || typeof rule.incHi !== "boolean") return false;
    const order = compare(rule.lo, rule.hi);
    return order < 0 || (order === 0 && rule.incLo && rule.incHi);
  }

  function resourceReady(file) {
    return nonempty(file?.name) && nonempty(file.url) && nonempty(file.checksum) &&
      Number.isSafeInteger(file.size) && file.size > 0;
  }

  function validate(pkg) {
    if (!pkg || !nonempty(pkg.id) || !validModel(pkg.model)) return "缺少包 ID 或产品型号无效";
    if (!nonempty(pkg.name) || !nonempty(pkg.version)) return "请填写包名称和包版本";
    if (!resourceReady(pkg.file)) return "资源未就绪，请检查文件、大小、下载地址和校验值";
    if (!Array.isArray(pkg.langs) || !pkg.langs.length || !pkg.langs.every(validLang)) return "请选择有效的覆盖语言";
    const count = new Set(pkg.langs).size;
    if (count !== pkg.langs.length) return "覆盖语言中存在重复项";
    if (!["single", "regional"].includes(pkg.type)) return "请选择包类型";
    if (pkg.type === "single" && count !== 1) return "单语包须覆盖一种语言";
    if (pkg.type === "regional" && count < 2) return "大区包须覆盖至少两种语言";
    if (!Number.isSafeInteger(pkg.priority)) return "优先级须为整数";
    if (pkg.fw !== null && (!Array.isArray(pkg.fw) || !pkg.fw.length || !pkg.fw.every(validCondition))) {
      return "请填写有效的固件版本，并确认版本范围内至少有一个可用版本";
    }
    if (pkg.hw !== null && (!Array.isArray(pkg.hw) || !pkg.hw.length || !pkg.hw.every(validHw))) {
      return "请选择「不限」或至少一个有效的硬件版本";
    }
    return "";
  }

  function asRange(rule) {
    if (rule.kind === "range") return rule;
    return { lo: rule.value, hi: rule.value, incLo: true, incHi: true };
  }

  function inside(value, range) {
    const lo = compare(value, range.lo);
    const hi = compare(value, range.hi);
    return (lo > 0 || (lo === 0 && range.incLo)) && (hi < 0 || (hi === 0 && range.incHi));
  }

  function witness(a, b) {
    if (!a && !b) return "不限";
    const left = asRange(a || b);
    const right = asRange(b || a);
    const lo = compare(left.lo, right.lo) >= 0 ? left.lo : right.lo;
    const hi = compare(left.hi, right.hi) <= 0 ? left.hi : right.hi;
    if (inside(lo, left) && inside(lo, right)) return lo;
    if (inside(hi, left) && inside(hi, right)) return hi;
    if (compare(lo, hi) >= 0) return null;
    // Both endpoints are open. An extra component after both precisions gives
    // a concrete dotted version strictly greater than lo and less than hi.
    const extra = Math.max(0, hi.split(".").length - lo.split(".").length);
    return lo + ".0".repeat(extra) + ".1";
  }

  function commonFirmware(left, right) {
    for (const a of left || [null]) {
      for (const b of right || [null]) {
        const value = witness(a, b);
        if (value !== null) return value;
      }
    }
    return null;
  }

  function commonHardware(left, right) {
    if (!left && !right) return "不限";
    if (!left || !right) return (left || right)[0];
    return left.find(value => right.includes(value));
  }

  function conflict(pkg, livePackages) {
    for (const other of livePackages) {
      if (other.id === pkg.id || other.model !== pkg.model || other.priority !== pkg.priority) continue;
      const lang = pkg.langs.find(value => other.langs.includes(value));
      if (!lang) continue;
      const hw = commonHardware(pkg.hw, other.hw);
      if (!hw) continue;
      const fw = commonFirmware(pkg.fw, other.fw);
      if (fw !== null) {
        return "与「" + other.name + "」（" + other.id + "）发布冲突：语言 " + lang +
          "、固件 " + fw + "、硬件 " + hw + " 同时命中，优先级均为 " + pkg.priority;
      }
    }
    return "";
  }

  function formatFirmware(rule) {
    if (rule.kind === "point") return "= " + (rule.value || "…");
    return (rule.lo || "…") + (rule.incLo ? " ≤ 版本 " : " < 版本 ") + (rule.incHi ? "≤ " : "< ") + (rule.hi || "…");
  }

  function matchingRule(pkg, request) {
    if (pkg.hw !== null && !pkg.hw.includes(request.hw)) return "";
    let firmware = "不限";
    if (pkg.fw !== null) {
      const rule = pkg.fw.find(item => inside(request.fw, asRange(item)));
      if (!rule) return "";
      firmware = formatFirmware(rule);
    }
    return "固件 " + firmware + "，硬件 " + (pkg.hw === null ? "不限" : request.hw);
  }

  function query(request, snapshot) {
    const fail = reason => ({ ok: false, reason });
    const { model, lang, fw, hw } = request || {};
    if (!validModel(model)) return fail("请求参数错误：产品型号缺失或格式非法");
    if (!validLang(lang)) return fail("请求参数错误：目标语言缺失或格式非法");
    if (!validFw(fw)) return fail("请求参数错误：固件版本缺失或格式非法");
    if (!validHw(hw)) return fail("请求参数错误：硬件版本缺失或格式非法");
    if (!snapshot.models.includes(model)) return fail("型号不可用");
    if (!snapshot.langs.includes(lang)) return fail("目标语言不支持");
    const published = snapshot.live.filter(pkg => pkg.model === model && pkg.langs.includes(lang));
    if (!published.length) {
      return fail(snapshot.history.includes(model + "|" + lang) ? "当前无可用发布包" : "当前产品该语言从未发布");
    }
    const hits = new Map();
    for (const pkg of published) {
      const rule = matchingRule(pkg, request);
      if (rule) hits.set(pkg.id, { pkg, rule });
    }
    if (!hits.size) return fail("版本无匹配：已发布包均不适配");
    const ranked = [...hits.values()].sort((a, b) => b.pkg.priority - a.pkg.priority);
    const { pkg, rule } = ranked[0];
    const matching = ranked.map(hit => hit.pkg.id);
    if (ranked[1]?.pkg.priority === pkg.priority) {
      return { ...fail("配置异常：最高优先级并列"), matching };
    }
    if (!resourceReady(pkg.file)) return { ...fail("配置异常：选中的包资源信息缺失"), matching };
    return { ok: true, reason: "已命中", pkg, lang, rule, matching, revision: snapshot.revision };
  }

  const engine = { validate, conflict, query, formatFirmware };
  if (typeof window !== "undefined") window.Engine = engine;
  if (typeof module !== "undefined" && module.exports) module.exports = engine;
})();
