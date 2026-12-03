(function (root) {
  "use strict";

  const RESULTS = [
    "SUCCESS",
    "DUPLICATE",
    "MISMATCH",
    "NOT_FOUND",
    "PARAM_ERROR",
    "AUTH_DENIED",
    "FORBIDDEN",
    "BANNED",
    "TECH_ERROR",
  ];

  const RESULT_LABELS = {
    SUCCESS: "成功",
    DUPLICATE: "重复校验",
    MISMATCH: "校验失败",
    NOT_FOUND: "未找到 SN/MAC",
    PARAM_ERROR: "参数错误",
    AUTH_DENIED: "认证拒绝",
    FORBIDDEN: "权限不足",
    BANNED: "禁用期拦截",
    TECH_ERROR: "技术异常",
  };

  const BASE_MEMBERS = [
    {
      sn: "DEMO-SN-001",
      mac: "02:00:00:00:00:01",
      wifiMac: "02:00:00:00:00:01",
      bleMac: "02:00:00:00:00:81",
      productKey: "DEMO_PK",
      deviceName: "DEMO_DEVICE_001",
      issueState: "SUCCEEDED",
      issueResult: "SUCCESS",
      issuedAt: "2026-11-30 08:01:00",
      requestId: "ISSUE-001",
      sign: "0011223344556677",
      signType: 0,
      signSourceIssueRequestId: "ISSUE-001",
      secretEqualsSign: false,
    },
    {
      sn: "DEMO-SN-002",
      mac: "02:00:00:00:00:02",
      wifiMac: "02:00:00:00:00:02",
      bleMac: "02:00:00:00:00:82",
      productKey: "DEMO_PK",
      deviceName: "DEMO_DEVICE_002",
      issueState: "SUCCEEDED",
      issueResult: "SUCCESS",
      issuedAt: "2026-11-30 08:02:00",
      requestId: "ISSUE-002",
      sign: "1122334455667788",
      signType: 0,
      signSourceIssueRequestId: "ISSUE-002",
      secretEqualsSign: false,
    },
    {
      sn: "DEMO-SN-003",
      mac: "02:00:00:00:00:03",
      wifiMac: "02:00:00:00:00:03",
      bleMac: "02:00:00:00:00:83",
      productKey: "DEMO_PK",
      deviceName: "DEMO_DEVICE_003",
      issueState: "SUCCEEDED",
      issueResult: "SUCCESS",
      issuedAt: "2026-11-30 08:03:00",
      requestId: "ISSUE-003",
      sign: "2233445566778899",
      signType: 0,
      signSourceIssueRequestId: "ISSUE-003",
      secretEqualsSign: false,
    },
    {
      sn: "DEMO-SN-004",
      mac: "02:00:00:00:00:04",
      wifiMac: "02:00:00:00:00:04",
      bleMac: "02:00:00:00:00:84",
      productKey: "DEMO_PK",
      deviceName: "DEMO_DEVICE_004",
      issueState: "SUCCEEDED",
      issueResult: "SUCCESS",
      issuedAt: "2026-11-30 08:04:00",
      requestId: "ISSUE-004",
      sign: "3344556677889900",
      signType: 0,
      signSourceIssueRequestId: "ISSUE-004",
      secretEqualsSign: false,
    },
  ];

  const BASE_LOGS = [
    ["V-001", "2026-11-30 09:00:00", "DEMO-SN-001", "02:00:00:00:00:01", "SUCCESS"],
    ["V-002", "2026-11-30 09:01:00", "DEMO-SN-001", "02:00:00:00:00:01", "DUPLICATE"],
    ["V-003", "2026-11-30 09:02:00", "DEMO-SN-002", "02:00:00:00:00:02", "MISMATCH"],
    ["V-004", "2026-11-30 09:03:00", "DEMO-SN-002", "02:00:00:00:00:02", "NOT_FOUND"],
    ["V-005", "2026-11-30 09:04:00", "DEMO-SN-003", "02:00:00:00:00:03", "PARAM_ERROR"],
    ["V-006", "2026-11-30 09:05:00", "DEMO-SN-003", "02:00:00:00:00:03", "AUTH_DENIED"],
    ["V-007", "2026-11-30 09:06:00", "DEMO-SN-004", "02:00:00:00:00:04", "FORBIDDEN"],
    ["V-008", "2026-11-30 09:07:00", "DEMO-SN-004", "02:00:00:00:00:04", "BANNED"],
    ["V-009", "2026-11-30 09:08:00", "DEMO-SN-001", "02:00:00:00:00:01", "TECH_ERROR"],
    ["V-010", "2026-11-30 09:09:00", "DEMO-SN-002", "02:00:00:00:00:02", "SUCCESS"],
  ];

  const UPC_SOURCES = { SUPPLIER: "供应商上位机", HE: "何工上位机" };

  function normalizeMac(mac) {
    return String(mac || "").replace(/[^a-fA-F0-9]/g, "").toUpperCase();
  }

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function createIssueEvents(members) {
    const events = [];
    members.forEach((member, index) => {
      if (member.issueState === "SUCCEEDED") {
        events.push({
          sourceEventId: `IE-${String(index + 1).padStart(3, "0")}-A`,
          sn: member.sn,
          mac: member.mac,
          result: "SUCCESS",
          issueResultTime: member.issuedAt,
          requestId: member.requestId,
          retryOf: null,
        });
      }
    });
    if (members[0] && members[0].issueState === "SUCCEEDED") {
      events.push({
        sourceEventId: "IE-001-B",
        sn: members[0].sn,
        mac: members[0].mac,
        result: "SUCCESS",
        issueResultTime: "2026-11-30 08:01:30",
        requestId: "ISSUE-001-R1",
        retryOf: "ISSUE-001",
      });
    }
    members.forEach((member, index) => {
      if (member.issueState === "FAILED_FINAL") {
        events.push({
          sourceEventId: `IE-${String(index + 1).padStart(3, "0")}-F`,
          sn: member.sn,
          mac: member.mac,
          result: "FAILURE",
          issueResultTime: "2026-11-30 08:10:00",
          requestId: `${member.requestId}-F`,
          retryOf: null,
        });
      }
    });
    return events;
  }

  function createScenario(id) {
    const members = clone(BASE_MEMBERS);
    let logs = BASE_LOGS.map((row) => ({
      sourceEventId: row[0],
      receiveTime: row[1],
      ingestedAt: "2026-11-30 10:00:00",
      batchNumber: "BN20230501",
      sn: row[2],
      mac: row[3],
      result: row[4],
      visible: true,
      sign: members.find((m) => m.sn === row[2]).sign,
      signType: 0,
    }));

    if (id === "failure") {
      members[3].issueState = "FAILED_FINAL";
      members[3].issueResult = "FAILURE";
      members[3].issuedAt = null;
      logs = logs.filter((log) => log.sn !== "DEMO-SN-004");
    }

    if (id === "mapping") {
      members[1].bleMac = null;
    }

    if (id === "secret") {
      members[1].signType = 1;
      members[1].sign = "abcdef12";
      members[1].secretEqualsSign = true;
      logs.forEach((log) => {
        if (log.sn === members[1].sn) {
          log.sign = "abcdef12";
          log.signType = 1;
        }
      });
    }

    if (id === "mixed") {
      const first = logs.find((log) => log.sourceEventId === "V-001");
      first.sign = "ffffffffffffffff";
      first.attemptNote = "第一次签名不一致";
      const second = logs.find((log) => log.sourceEventId === "V-002");
      second.attemptNote = "最后一次签名一致";
    }

    if (id === "late") {
      logs.push({
        sourceEventId: "V-LATE-001",
        receiveTime: "2026-11-30 09:55:00",
        ingestedAt: "2026-11-30 10:05:00",
        batchNumber: "BN20230501",
        sn: "DEMO-SN-004",
        mac: "02:00:00:00:00:04",
        result: "MISMATCH",
        visible: false,
        sign: members[3].sign,
        signType: 0,
      });
      logs.push({
        sourceEventId: "V-LATE-002",
        receiveTime: "2026-11-30 09:56:00",
        ingestedAt: "2026-11-30 10:06:00",
        batchNumber: "BN20230501",
        sn: "DEMO-SN-003",
        mac: "02:00:00:00:00:03",
        result: "SUCCESS",
        visible: false,
        sign: members[2].sign,
        signType: 0,
      });
    }

    const upcSources = () => ({
      SUPPLIER: { registered: true, connected: true, hasEvidence: true },
      HE: { registered: true, connected: true, hasEvidence: true },
    });

    if (id === "partial") {
      return {
        id,
        label: "部分接入（何工源未接入）",
        batchNumber: "BN20230501",
        memberSnapshotVersion: "msv-20261130-01",
        sourceCutoff: "2026-11-30 10:00:00",
        members,
        logs,
        upcLogs: [],
        issueEvents: createIssueEvents(members),
        upcSources: { SUPPLIER: { registered: true, connected: true, hasEvidence: true }, HE: { registered: true, connected: false, hasEvidence: false } },
      };
    }

    if (id === "unclassified") {
      return {
        id,
        label: "未分类上报（UNCLASSIFIED）",
        batchNumber: "BN20230501",
        memberSnapshotVersion: "msv-20261130-01",
        sourceCutoff: "2026-11-30 10:00:00",
        members,
        logs,
        upcLogs: [
          { sourceEventId: "U-001", receiveTime: "2026-11-30 09:20:00", source: "SUPPLIER", failureSource: "UNCLASSIFIED", rawText: "整机测试不通过（未区分阶段）", sn: "DEMO-SN-001", wifiMac: "02:00:00:00:00:01", bleMac: "02:00:00:00:00:81" },
          { sourceEventId: "U-002", receiveTime: "2026-11-30 09:21:00", source: "SUPPLIER", failureSource: "TRIPLET_WRITE_READBACK", rawText: "三元组回读不一致", sn: "DEMO-SN-002", wifiMac: "02:00:00:00:00:02", bleMac: "02:00:00:00:00:82" },
        ],
        issueEvents: createIssueEvents(members),
        upcSources: upcSources(),
      };
    }

    if (id === "dataconflict") {
      return {
        id,
        label: "MAC 冲突与 SN 不一致",
        batchNumber: "BN20230501",
        memberSnapshotVersion: "msv-20261130-01",
        sourceCutoff: "2026-11-30 10:00:00",
        members,
        logs,
        upcLogs: [
          { sourceEventId: "U-C1", receiveTime: "2026-11-30 09:20:00", source: "SUPPLIER", failureSource: "TRIPLET_WRITE_READBACK", rawText: "回读失败", sn: "DEMO-SN-001", wifiMac: "02:00:00:00:00:01", bleMac: "02:00:00:00:00:81" },
          { sourceEventId: "U-C2", receiveTime: "2026-11-30 09:21:00", source: "HE", failureSource: "SN_READBACK", rawText: "SN 回读异常", sn: "DEMO-SN-001", wifiMac: "02:00:00:00:00:01", bleMac: "02:00:00:00:00:99" },
          { sourceEventId: "U-C3", receiveTime: "2026-11-30 09:22:00", source: "SUPPLIER", failureSource: "TRIPLET_WRITE_READBACK", rawText: "回读失败", sn: "DEMO-SN-002", wifiMac: "02:00:00:00:00:02", bleMac: "02:00:00:00:00:82" },
          { sourceEventId: "U-C4", receiveTime: "2026-11-30 09:23:00", source: "HE", failureSource: "SN_READBACK", rawText: "SN 回读异常", sn: "DEMO-SN-099", wifiMac: "02:00:00:00:00:02", bleMac: "02:00:00:00:00:82" },
          { sourceEventId: "U-C5", receiveTime: "2026-11-30 09:24:00", source: "SUPPLIER", failureSource: "SN_READBACK", rawText: "SN 回读异常（缺标识）", sn: null, wifiMac: null, bleMac: null },
        ],
        issueEvents: createIssueEvents(members),
        upcSources: upcSources(),
      };
    }

    if (id === "empty") {
      return {
        id,
        label: "空周期与配置分支",
        batchNumber: "BN20230501",
        memberSnapshotVersion: "msv-0",
        sourceCutoff: null,
        members: [],
        logs: [],
        upcLogs: [],
        issueEvents: [],
        upcSources: { SUPPLIER: { registered: true, connected: false, hasEvidence: false }, HE: { registered: true, connected: false, hasEvidence: false } },
      };
    }

    return {
      id,
      label: {
        standard: "标准报告：九枚举",
        failure: "终态失败与恢复",
        mapping: "缺 BLE MAC 映射",
        secret: "完整秘密等值屏蔽",
        mixed: "混合签名顺序",
        late: "晚到记录与人工修订",
      }[id] || "标准报告：九枚举",
      batchNumber: "BN20230501",
      memberSnapshotVersion: "msv-20261130-01",
      sourceCutoff: "2026-11-30 10:00:00",
      members,
      logs,
      upcLogs: [],
      issueEvents: createIssueEvents(members),
      upcSources: upcSources(),
    };
  }

  function memberKey(member) {
    return `${member.sn}|${normalizeMac(member.mac)}`;
  }

  function logMatchesMember(log, member, batchNumber) {
    return log.batchNumber === batchNumber && log.sn === member.sn && normalizeMac(log.mac) === normalizeMac(member.mac);
  }

  // ---- REQ-V8：MAC 唯一标识去重（用户 2026-12-03 裁定） ----
  // 同类型 MAC 相同即同一台；MAC 冲突算一台+数据问题标记；SN 不一致显式标记；
  // 双 MAC 全缺进待核；问题数与台数同行并列。
  function computeDeviceView(records) {
    const parent = new Map();
    const find = (x) => { let root = x; while (parent.get(root) !== root) root = parent.get(root); let cur = x; while (parent.get(cur) !== cur) { const next = parent.get(cur); parent.set(cur, root); cur = next; } return root; };
    const ensure = (x) => { if (!parent.has(x)) parent.set(x, x); };
    const macOf = (record) => ({ wifi: normalizeMac(record.wifiMac), ble: normalizeMac(record.bleMac) });
    records.forEach((record) => {
      const { wifi, ble } = macOf(record);
      if (wifi) ensure(`W:${wifi}`);
      if (ble) ensure(`B:${ble}`);
    });
    records.forEach((record) => {
      const { wifi, ble } = macOf(record);
      if (wifi && ble) { parent.set(find(`B:${ble}`), find(`W:${wifi}`)); }
    });

    const groups = new Map();
    records.forEach((record) => {
      const { wifi, ble } = macOf(record);
      if (!wifi && !ble) return;
      const rootKey = wifi ? find(`W:${wifi}`) : find(`B:${ble}`);
      if (!groups.has(rootKey)) groups.set(rootKey, { records: [], wifiMacs: new Set(), bleMacs: new Set(), sns: new Set(), categories: new Set(), firstAt: record.receiveTime, lastAt: record.receiveTime });
      const group = groups.get(rootKey);
      group.records.push(record);
      if (wifi) group.wifiMacs.add(record.wifiMac);
      if (ble) group.bleMacs.add(record.bleMac);
      if (record.sn) group.sns.add(record.sn);
      if (record.failureSource) group.categories.add(record.failureSource);
      if (record.receiveTime < group.firstAt) group.firstAt = record.receiveTime;
      if (record.receiveTime > group.lastAt) group.lastAt = record.receiveTime;
    });

    const devices = [];
    groups.forEach((group) => {
      const dataIssue = group.wifiMacs.size > 1 || group.bleMacs.size > 1;
      const snDiff = group.sns.size > 1;
      devices.push({
        macLabel: [...group.wifiMacs, ...group.bleMacs].join(" / "),
        wifiMacs: [...group.wifiMacs], bleMacs: [...group.bleMacs], sns: [...group.sns],
        categories: [...group.categories],
        firstAt: group.firstAt, lastAt: group.lastAt,
        recordCount: group.records.length,
        dataIssue, snDiff,
        markers: [dataIssue ? "数据问题" : null, snDiff ? "SN 不一致" : null].filter(Boolean),
      });
    });

    const pendingRecords = records.filter((record) => { const { wifi, ble } = macOf(record); return !wifi && !ble; });
    const dataIssueDeviceCount = devices.filter((d) => d.dataIssue).length;
    const checklist = [
      ...pendingRecords.map((record) => ({ type: "缺 MAC/待核", label: record.sourceEventId, detail: record.rawText || "Wi-Fi 与蓝牙 MAC 均缺失" })),
      ...devices.filter((d) => d.dataIssue).map((d) => ({ type: "数据问题", label: d.macLabel, detail: `差异 MAC：${[...d.wifiMacs, ...d.bleMacs].join(" / ")}` })),
      ...devices.filter((d) => d.snDiff && !d.dataIssue).map((d) => ({ type: "SN 不一致", label: d.macLabel, detail: `差异 SN：${d.sns.join(" / ")}` })),
    ];
    return {
      devices,
      deviceCount: devices.length,
      distinctDeviceCount: pendingRecords.length ? null : devices.length,
      pendingRecords,
      pendingReviewCount: pendingRecords.length,
      dataIssueDeviceCount,
      checklist,
    };
  }

  function computeUpc(upcLogs, sources) {
    const records = upcLogs || [];
    const src = sources || { SUPPLIER: { registered: true, connected: true, hasEvidence: true }, HE: { registered: true, connected: true, hasEvidence: true } };
    const registeredKeys = Object.keys(src).filter((key) => src[key].registered);
    const inactive = registeredKeys.filter((key) => !src[key].connected || !src[key].hasEvidence);
    const allInactive = registeredKeys.every((key) => !src[key].connected || !src[key].hasEvidence);
    const partialAccess = inactive.length > 0 && !allInactive;
    const inactiveLabels = inactive.map((key) => `${UPC_SOURCES[key]}${src[key].connected ? "无有效上报证据" : "未接入"}`);

    const classifiedCount = (category) => records.filter((record) => record.failureSource === category).length;
    const unclassifiedRecords = records.filter((record) => record.failureSource === "UNCLASSIFIED");
    const view = computeDeviceView(records);
    const unclassifiedView = computeDeviceView(unclassifiedRecords);

    const subitem = (category) => {
      const n = classifiedCount(category);
      const categoryRecords = records.filter((record) => record.failureSource === category);
      const categoryView = computeDeviceView(categoryRecords);
      const deviceCount = partialAccess || categoryView.pendingReviewCount ? null : categoryView.deviceCount;
      if (allInactive && registeredKeys.length) return { category, total: "NOT_COLLECTED", n: 0, deviceCount: null, note: "全部预期来源未接入" };
      if (partialAccess) return { category, total: "UNKNOWN", n, deviceCount, note: `部分接入：${inactiveLabels.join("、")}` };
      if (unclassifiedRecords.length) return { category, total: "UNKNOWN", n, deviceCount, note: `总数 UNKNOWN（已明确分类 ${n} 条记录）` };
      return { category, total: n, n, deviceCount, note: deviceCount === null ? "存在缺 MAC 待核记录" : "" };
    };

    const totalStatus = allInactive ? "NOT_COLLECTED" : partialAccess ? "UNKNOWN" : "OK";
    return {
      records,
      subitems: [subitem("TRIPLET_WRITE_READBACK"), subitem("SN_READBACK")],
      unclassifiedRecordCount: partialAccess || allInactive ? null : unclassifiedRecords.length,
      unclassifiedKnownCount: unclassifiedRecords.length,
      unclassifiedDeviceCount: partialAccess || allInactive ? null : unclassifiedView.deviceCount,
      unclassifiedPending: unclassifiedView.pendingReviewCount,
      view,
      deviceCount: view.deviceCount,
      distinctDeviceCount: totalStatus === "OK" ? view.distinctDeviceCount : null,
      totalStatus,
      inactiveLabels,
      partialAccess,
      allInactive,
      dataIssueDeviceCount: view.dataIssueDeviceCount,
      pendingReviewCount: view.pendingReviewCount,
      checklist: view.checklist,
    };
  }

  function computeVerification(logs, options) {
    const opts = Object.assign({ visibleOnly: true, cutoff: null, members: null, batchNumber: null }, options || {});
    const members = opts.members || null;
    const visibleLogs = logs.filter((log) => !opts.visibleOnly || log.visible !== false);
    const inBusinessRange = visibleLogs.filter((log) => !opts.cutoff || log.receiveTime <= opts.cutoff);
    const matchedLogs = members
      ? inBusinessRange.filter((log) => members.some((member) => logMatchesMember(log, member, opts.batchNumber)))
      : inBusinessRange;
    const unmatchedLogs = members
      ? inBusinessRange.filter((log) => !members.some((member) => logMatchesMember(log, member, opts.batchNumber)))
      : [];

    const counts = Object.fromEntries(RESULTS.map((result) => [result, 0]));
    matchedLogs.forEach((log) => {
      if (Object.hasOwn(counts, log.result)) counts[log.result] += 1;
    });

    const perResult = RESULTS.map((result) => {
      const rows = matchedLogs.filter((log) => log.result === result);
      const group = result === "MISMATCH" || result === "NOT_FOUND" ? "FAIL" : "OTHER";
      const keys = new Set(rows.map((log) => normalizeMac(log.mac) || log.sn));
      const view = computeDeviceView(rows.map((log) => ({ sourceEventId: log.sourceEventId, receiveTime: log.receiveTime, sn: log.sn, wifiMac: log.mac, bleMac: null, failureSource: null })));
      return {
        result,
        label: RESULT_LABELS[result],
        group,
        requestCount: counts[result],
        distinctDeviceCount: rows.length ? keys.size : 0,
        distinctDeviceStatus: "OK",
        view,
      };
    });

    const snToMac = new Map();
    const macToSn = new Map();
    matchedLogs.forEach((log) => {
      const mac = normalizeMac(log.mac);
      if (!snToMac.has(log.sn)) snToMac.set(log.sn, new Set());
      if (!macToSn.has(mac)) macToSn.set(mac, new Set());
      snToMac.get(log.sn).add(mac);
      macToSn.get(mac).add(log.sn);
    });
    const view = computeDeviceView(matchedLogs.map((log) => ({ sourceEventId: log.sourceEventId, receiveTime: log.receiveTime, sn: log.sn, wifiMac: log.mac, bleMac: null, failureSource: null })));
    const hasConflict = view.dataIssueDeviceCount > 0 || view.pendingReviewCount > 0;

    const matchedMemberKeys = new Set();
    (members || []).forEach((member) => {
      if (matchedLogs.some((log) => logMatchesMember(log, member, opts.batchNumber))) {
        matchedMemberKeys.add(memberKey(member));
      }
    });

    return {
      counts,
      perResult,
      requestCountTotal: matchedLogs.length,
      failureRequestCount: counts.MISMATCH + counts.NOT_FOUND,
      distinctDeviceCount: view.distinctDeviceCount,
      distinctDeviceStatus: hasConflict ? "UNKNOWN" : "OK",
      identityConflict: hasConflict,
      dataIssueDeviceCount: view.dataIssueDeviceCount,
      pendingReviewCount: view.pendingReviewCount,
      deviceView: view,
      expectedMemberCount: members ? members.length : null,
      matchedMemberCount: members ? matchedMemberKeys.size : null,
      unmatchedLogCount: unmatchedLogs.length,
      matchedLogs,
      unmatchedLogs,
      allMembersVerified: members ? members.length > 0 && matchedMemberKeys.size === members.length : false,
    };
  }

  function computeIssue(members, issueEvents) {
    const successEventCount = issueEvents.filter((event) => event.result === "SUCCESS").length;
    const failureEventCount = issueEvents.filter((event) => event.result === "FAILURE").length;
    const completedMemberCount = members.filter((member) => member.issueState === "SUCCEEDED").length;
    const terminalFailureMemberCount = members.filter((member) => member.issueState === "FAILED_FINAL").length;
    const mappingCompleteMemberCount = members.filter((member) => member.issueState === "SUCCEEDED" && member.sn && member.wifiMac && member.bleMac).length;
    const mappingIncompleteMemberCount = completedMemberCount - mappingCompleteMemberCount;
    const retryableEvents = issueEvents.filter((event) => event.retryOf);
    return {
      successEventCount,
      failureEventCount,
      expectedMemberCount: members.length,
      completedMemberCount,
      terminalFailureMemberCount,
      mappingCompleteMemberCount,
      mappingIncompleteMemberCount,
      retryEventCount: retryableEvents.length,
      retryCorrelationStatus: "OK",
      allSucceeded: members.length > 0 && completedMemberCount === members.length,
    };
  }

  function computeSignMatch(scenario, reportType, options) {
    const opts = Object.assign({ visibleOnly: true, cutoff: null }, options || {});
    return scenario.members.map((member) => {
      const attempts = scenario.logs
        .filter((log) => log.sn === member.sn && normalizeMac(log.mac) === normalizeMac(member.mac))
        .filter((log) => log.batchNumber === scenario.batchNumber)
        .filter((log) => !opts.visibleOnly || log.visible !== false)
        .filter((log) => reportType !== "BATCH_VERIFY" || !opts.cutoff || log.receiveTime <= opts.cutoff)
        .sort((a, b) => `${a.receiveTime}|${a.sourceEventId}`.localeCompare(`${b.receiveTime}|${b.sourceEventId}`));
      const latest = attempts[attempts.length - 1];
      return {
        sn: member.sn,
        mac: member.mac,
        signMatchStatus: latest ? (latest.sign === member.sign ? "MATCHED" : "MISMATCH") : "NOT_VERIFIED",
        latestRequestId: latest ? latest.sourceEventId : null,
        attemptCount: attempts.length,
        attempts: attempts.map((log) => ({
          sourceEventId: log.sourceEventId,
          receiveTime: log.receiveTime,
          signType: log.signType,
          attemptSignMatchStatus: log.sign === member.sign ? "MATCHED" : "MISMATCH",
        })),
      };
    });
  }

  function buildCsv(scenario, reportType, options) {
    const signMatches = computeSignMatch(scenario, reportType, options);
    const header = [
      "batchNumber",
      "memberSnapshotVersion",
      "sn",
      "wifiMac",
      "bleMac",
      "productKey",
      "deviceName",
      "sign",
      "signType",
      "signMatchStatus",
      "signStatus",
      "issueResult",
      "issuedAt",
      "requestId",
      "mappingStatus",
    ];
    const rows = scenario.members.map((member, index) => {
      const blocked = member.secretEqualsSign;
      const mappingStatus = member.sn && member.wifiMac && member.bleMac ? "COMPLETE" : "INCOMPLETE";
      return [
        scenario.batchNumber,
        scenario.memberSnapshotVersion,
        member.sn,
        member.wifiMac,
        member.bleMac,
        member.productKey,
        member.deviceName,
        blocked ? "" : member.sign,
        member.signType,
        signMatches[index].signMatchStatus,
        blocked ? "BLOCKED_SECRET_EQUAL" : "OK",
        member.issueResult,
        member.issuedAt,
        member.requestId,
        mappingStatus,
      ];
    });
    const escape = (value) => {
      const text = value === null || value === undefined ? "" : String(value);
      return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
    };
    return [header, ...rows].map((row) => row.map(escape).join(",")).join("\n");
  }

  const api = {
    RESULTS,
    RESULT_LABELS,
    UPC_SOURCES,
    normalizeMac,
    createScenario,
    computeVerification,
    computeIssue,
    computeSignMatch,
    buildCsv,
    computeDeviceView,
    computeUpc,
  };

  root.DemoLogic = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
