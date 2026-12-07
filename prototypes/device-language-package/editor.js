(() => {
  'use strict';

  const html = value => String(value ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[c]);
  const checked = yes => yes ? ' checked' : '';
  const selected = yes => yes ? ' selected' : '';
  const anchor = n => `<button type="button" class="pe-note" data-anchor="${n}" aria-label="查看批注 ${n}">${n}</button>`;
  const radio = (name, value, label, active) =>
    `<label class="pe-choice"><input type="radio" name="${name}" value="${value}"${checked(active)}> ${label}</label>`;
  const formatSize = bytes => bytes < 1024 ? `${bytes} B`
    : bytes < 1024 * 1024 ? `${(bytes / 1024).toFixed(1)} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;

  function open(host, {pkg, languages, onSave, onPublish, onClose, onAnchor, title, requireDraft = false}) {
    const draft = structuredClone(pkg);
    draft.langs ??= [];
    draft.priority ??= 0;
    draft.type ||= 'single';
    const knownHardware = new Set(['H1', 'H2', 'H3', ...(draft.hw || [])]);
    let firmwareRows = draft.fw ?? [];
    const hardwareRows = draft.hw || [];
    let hashing = false;
    let fileGeneration = 0;
    host.innerHTML = `<div class="pe-overlay">
      <section class="pe-panel" role="dialog" aria-label="${html(title || (draft.name ? '编辑语言包' : '新建语言包'))}">
        <header class="pe-header">
          <div><h2>${html(title || (draft.name ? '编辑语言包' : '新建语言包'))}</h2><p>产品型号 <b>${html(draft.model)}</b></p></div>
          <button class="pe-close" type="button" aria-label="关闭编辑器">×</button>
        </header>
        <div class="pe-body">
          <section class="pe-section" data-note="1">
            <h3>基础信息 ${anchor('1')}</h3>
            <div class="pe-grid">
              <label class="pe-field">包名称<input data-key="name" type="text" value="${html(draft.name)}" placeholder="输入包名称"></label>
              <label class="pe-field">包版本<input data-key="version" type="text" value="${html(draft.version)}" placeholder="例如 1.0.0"></label>
            </div>
            <fieldset class="pe-field"><legend>包类型</legend><div class="pe-options">
              ${radio('pe-type', 'single', '单语包', draft.type === 'single')}${radio('pe-type', 'regional', '大区包', draft.type === 'regional')}
            </div></fieldset>
            <fieldset class="pe-field"><legend>覆盖语言</legend>
              <details class="pe-language"><summary><span data-lang-summary></span><span aria-hidden="true">⌄</span></summary>
                <div class="pe-language-list">${languages.map(([code, label]) => `<label><input type="checkbox" data-lang="${html(code)}"${checked(draft.langs.includes(code))}>${html(label)} <small>${html(code)}</small></label>`).join('')}</div>
              </details><small data-lang-help></small>
            </fieldset>
            <div class="pe-field"><span>资源文件</span>
              <div data-file-status class="pe-file"></div>
              <input type="file" data-upload hidden aria-label="选择资源文件">
              <small>选择文件后自动计算 SHA-256 校验值。</small>
            </div>
          </section>
          <section class="pe-section" data-note="2">
            <h3>适配规则 ${anchor('2')}</h3>
            <fieldset class="pe-field"><legend>固件版本</legend><div class="pe-options">
              ${radio('pe-fw', 'any', '不限', draft.fw == null)}${radio('pe-fw', 'specific', '指定版本', draft.fw != null)}
            </div></fieldset>
            <div data-fw-box class="pe-rule-box">
              <div data-fw-rows></div>
              <div class="pe-adds"><button type="button" data-add-fw="point">＋ 添加单个版本</button><button type="button" data-add-fw="range">＋ 添加版本范围</button></div>
              <small>每行是一条条件，满足其中一行即可。</small>
            </div>
            <fieldset class="pe-field"><legend>硬件版本</legend><div class="pe-options">
              ${radio('pe-hw', 'any', '不限', draft.hw == null)}${radio('pe-hw', 'specific', '指定版本', draft.hw != null)}
            </div></fieldset>
            <div data-hw-box class="pe-rule-box">
              <div data-hw-items></div>
              <datalist id="pe-hardware-options">${[...knownHardware].filter(Boolean).map(v => `<option value="${html(v)}"></option>`).join('')}</datalist>
              <div class="pe-adds"><button type="button" data-add-hw>＋ 添加单个版本</button></div>
              <small>填写设备的完整硬件版本，符合任意一行即可。</small>
            </div>
            <label class="pe-field pe-priority">优先级<input data-key="priority" type="text" inputmode="numeric" value="${html(draft.priority)}"><small>同一设备命中多个包时，优先级数值最大的包生效。</small></label>
          </section>
        </div>
        <footer class="pe-footer" data-note="3">
          <div data-error role="alert" hidden></div>
          ${requireDraft ? '<small>修改已发布包后，请先保存草稿。</small>' : ''}
          <div class="pe-footer-row">${anchor('3')}<div class="pe-actions">
            <button type="button" data-cancel>取消</button>
            <button type="button" data-save>保存草稿</button>
            <button type="button" class="pe-primary" data-publish>发布</button>
          </div></div>
        </footer>
      </section></div>`;
    const root = host.firstElementChild;
    const find = selector => root.querySelector(selector);
    const error = message => {
      const box = find('[data-error]');
      box.textContent = message || '';
      box.hidden = !message;
    };
    function updateLanguages() {
      const labels = languages.filter(([code]) => draft.langs.includes(code)).map(([, name]) => name);
      find('[data-lang-summary]').textContent = labels.length ? labels.join('、') : '选择覆盖语言';
      find('[data-lang-help]').textContent = draft.type === 'single' ? '单语包须覆盖一种语言。' : '大区包须覆盖至少两种语言。';
    }
    function updateActions() {
      find('[data-save]').disabled = hashing;
      find('[data-publish]').disabled = hashing || requireDraft;
    }
    function drawFile() {
      const file = draft.file;
      find('[data-file-status]').innerHTML = `<div class="pe-file-line">
        <span class="pe-file-info"><b>${html(hashing ? '正在计算校验值…' : file?.name || '尚未选择文件')}</b>
        ${file && !hashing ? `<small>${html(formatSize(file.size))}</small>` : ''}</span>
        <button type="button" data-choose-file>${file ? '更换文件' : '选择文件'}</button>
        ${file ? '<button type="button" class="pe-link" data-remove-file>移除</button>' : ''}
        </div>${file && !hashing ? `<details class="pe-digest"><summary>SHA-256 校验值</summary><code>${html(file.checksum)}</code></details>` : ''}`;
      updateActions();
    }
    function drawFirmware() {
      const box = find('[data-fw-box]');
      box.hidden = draft.fw == null;
      find('[data-fw-rows]').innerHTML = firmwareRows.map((row, index) => {
        const input = (key, label, example) => `<input type="text" data-part="${key}" aria-label="${label}" value="${html(row[key])}" placeholder="${example}">`;
        const bound = (key, label, inclusive, strict) => `<select data-part="${key}" aria-label="${label}"><option value="true"${selected(row[key])}>${html(inclusive)}</option><option value="false"${selected(!row[key])}>${html(strict)}</option></select>`;
        const parts = row.kind === 'point' ? `<div class="pe-bound"><span class="pe-equals" aria-label="等于">=</span>${input('value','单个版本','例如 1.8')}</div>` :
          `${input('lo','起始版本','起始版本')}${bound('incLo','起始版本比较符号','≤','<')}<span class="pe-range-version">版本</span>${bound('incHi','结束版本比较符号','≤','<')}${input('hi','结束版本','结束版本')}`;
        return `<div class="pe-fw-row${row.kind === 'range' ? ' pe-range-row' : ''}" data-index="${index}"><span class="pe-row-kind">${row.kind === 'range' ? (index ? '或' : '') : (index ? '或 版本' : '版本')}</span><div class="pe-fw-controls">${parts}</div><button type="button" data-del-fw aria-label="删除第 ${index+1} 条固件条件">×</button></div>`;
      }).join('');
    }
    function drawHardware() {
      find('[data-hw-box]').hidden = draft.hw == null;
      find('[data-hw-items]').innerHTML = hardwareRows.map((v,i) => `<div class="pe-fw-row"><span class="pe-row-kind">${i ? '或 版本' : '版本'}</span><div class="pe-fw-controls"><div class="pe-bound"><span class="pe-equals" aria-label="等于">=</span><input type="text" list="pe-hardware-options" data-hw-index="${i}" aria-label="第 ${i+1} 个硬件版本" value="${html(v)}" placeholder="例如 H1"></div></div><button type="button" data-del-hw="${i}" aria-label="删除第 ${i+1} 个硬件版本">×</button></div>`).join('');
    }
    async function selectFile(file) {
      if (!file) return;
      const generation = ++fileGeneration;
      hashing = true;
      error('');
      drawFile();
      try {
        const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
        if (generation !== fileGeneration) return;
        const checksum = Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2,'0')).join('');
        draft.file = {name: file.name, size: file.size, checksum, url: `https://resources.example.invalid/device-language/${checksum}/${encodeURIComponent(file.name)}`};
      } catch {
        if (generation === fileGeneration) error('文件校验失败，请重新选择资源文件。');
      } finally {
        if (generation === fileGeneration) {
          hashing = false;
          drawFile();
        }
      }
    }
    function submit(publish) {
      if (hashing || (publish && requireDraft)) return;
      const priority = find('[data-key="priority"]').value.trim();
      if (!/^[+-]?\d+$/.test(priority) || !Number.isSafeInteger(Number(priority))) {
        error('优先级须填写整数。');
        return;
      }
      draft.priority = Number(priority);
      const payload = structuredClone(draft);
      if (payload.hw) payload.hw = [...new Set(payload.hw)];
      payload.name = (payload.name || '').trim();
      payload.version = (payload.version || '').trim();
      if (publish) {
        if (!payload.file) { error('请先选择资源文件。'); return; }
        if ((payload.type === 'single' && payload.langs.length !== 1) || (payload.type === 'regional' && payload.langs.length < 2)) {
          error(find('[data-lang-help]').textContent); return;
        }
      }
      const result = (publish ? onPublish : onSave)(payload);
      if (result) error(String(result));
    }
    root.addEventListener('input', ({target}) => {
      if (target.hasAttribute('data-hw-index')) hardwareRows[Number(target.dataset.hwIndex)] = target.value.trim();
      if (target.dataset.key && target.dataset.key !== 'priority') draft[target.dataset.key] = target.value;
      if (target.matches('input[data-part]')) {
        firmwareRows[Number(target.closest('[data-index]').dataset.index)][target.dataset.part] = target.value.trim();
      }
      error('');
    });
    root.addEventListener('change', ({target}) => {
      if (target.name === 'pe-type') { draft.type = target.value; updateLanguages(); }
      if (target.hasAttribute('data-lang')) {
        const code = target.dataset.lang;
        draft.langs = target.checked ? [...draft.langs, code] : draft.langs.filter(c => c !== code);
        updateLanguages();
      }
      if (target.name === 'pe-fw') {
        draft.fw = target.value === 'any' ? null : firmwareRows;
        drawFirmware();
      }
      if (target.matches('select[data-part]')) {
        firmwareRows[Number(target.closest('[data-index]').dataset.index)][target.dataset.part] = target.value === 'true';
      }
      if (target.name === 'pe-hw') {
        if (target.value === 'specific' && !hardwareRows.length) hardwareRows.push('');
        draft.hw = target.value === 'any' ? null : hardwareRows;
        drawHardware();
      }
      if (target.hasAttribute('data-upload')) {
        const file = target.files[0];
        target.value = '';
        selectFile(file);
      }
    });
    root.addEventListener('click', event => {
      const button = event.target.closest('button');
      if (!button) return;
      if (button.dataset.anchor) onAnchor?.(button.dataset.anchor);
      if (button.matches('[data-cancel], .pe-close')) onClose();
      if (button.hasAttribute('data-save')) submit(false);
      if (button.hasAttribute('data-publish')) submit(true);
      if (button.hasAttribute('data-choose-file')) find('[data-upload]').click();
      if (button.hasAttribute('data-remove-file')) {
        ++fileGeneration;
        hashing = false;
        draft.file = null;
        error('');
        drawFile();
      }
      if (button.hasAttribute('data-add-hw')) {
        hardwareRows.push(''); error(''); drawHardware();
        find(`[data-hw-index="${hardwareRows.length-1}"]`).focus();
      }
      if (button.hasAttribute('data-del-hw')) {
        const i = Number(button.dataset.delHw);
        hardwareRows.splice(i, 1); error(''); drawHardware();
        (find(`[data-hw-index="${Math.min(i, hardwareRows.length-1)}"]`) || find('[data-add-hw]')).focus();
      }
      if (button.dataset.addFw) {
        firmwareRows.push(button.dataset.addFw === 'point' ? {kind:'point', value:''} : {kind:'range', lo:'', hi:'', incLo:true, incHi:true});
        error(''); drawFirmware();
        find('[data-fw-rows]').lastElementChild.querySelector('input').focus();
      }
      if (button.hasAttribute('data-del-fw')) {
        firmwareRows.splice(Number(button.closest('[data-index]').dataset.index), 1);
        error(''); drawFirmware();
      }
    });
    root.addEventListener('keydown', event => {
      if (event.key === 'Escape') {
        const dropdown = find('details.pe-language');
        if (dropdown.open) { dropdown.open = false; dropdown.querySelector('summary').focus(); }
        else onClose();
        event.stopPropagation();
      }
    });
    updateLanguages();
    drawFirmware();
    drawHardware();
    drawFile();
    find('.pe-close').focus({preventScroll:true});
  }
  window.PackageEditor = {open};
})();
