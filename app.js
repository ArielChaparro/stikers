(function () {
  'use strict';

  const STORAGE_KEY = 'qr_sticker_studio_v3';

  const PAPER_SIZES = {
    a4: { name: 'A4', w: 210, h: 297, css: 'A4 portrait' },
    letter: { name: 'Carta', w: 215.9, h: 279.4, css: 'letter portrait' },
  };

  const PRESETS = {
    '70x25': { w: 70, h: 25, layout: 'horizontal' },
    '50x25': { w: 50, h: 25, layout: 'horizontal' },
    '60x40': { w: 60, h: 40, layout: 'horizontal' },
    '70x50': { w: 70, h: 50, layout: 'horizontal' },
    '40x40': { w: 40, h: 40, layout: 'vertical' },
  };

  const DEFAULT_CONFIG = {
    preset: '70x25',
    width: 70,
    height: 25,
    layout: 'horizontal',
    paper: 'thermal',
    gap: 3,
    margin: 10,
    ec: 'M',
    fontScale: 100,
    cutlines: false,
  };

  const state = {
    queue: [],
    config: { ...DEFAULT_CONFIG },
    editingId: null,
    zoom: 1.5,
  };

  // DOM references
  const els = {
    form: document.getElementById('sticker-form'),
    formTitle: document.getElementById('form-title'),
    fDatetime: document.getElementById('f-datetime'),
    fNroIs: document.getElementById('f-nro-is'),
    fCliente: document.getElementById('f-cliente'),
    fExtra: document.getElementById('f-extra'),
    fCopies: document.getElementById('f-copies'),
    fQrMode: document.getElementById('f-qr-mode'),
    fQrCustom: document.getElementById('f-qr-custom'),
    customQrWrap: document.getElementById('custom-qr-wrap'),
    qrPayloadText: document.getElementById('qr-payload-text'),
    btnNow: document.getElementById('btn-now'),
    btnAdd: document.getElementById('btn-add-sticker'),
    btnPrintSingle: document.getElementById('btn-print-single'),
    btnCancelEdit: document.getElementById('btn-cancel-edit'),
    btnResetForm: document.getElementById('btn-reset-form'),

    queueList: document.getElementById('queue-list'),
    totalBadge: document.getElementById('total-badge'),
    btnLoadDemo: document.getElementById('btn-load-demo'),
    btnClearQueue: document.getElementById('btn-clear-queue'),

    cPreset: document.getElementById('c-preset'),
    cWidth: document.getElementById('c-width'),
    cHeight: document.getElementById('c-height'),
    cLayout: document.getElementById('c-layout'),
    cPaper: document.getElementById('c-paper'),
    cGap: document.getElementById('c-gap'),
    cMargin: document.getElementById('c-margin'),
    cEc: document.getElementById('c-ec'),
    cFontScale: document.getElementById('c-font-scale'),
    fontScaleVal: document.getElementById('font-scale-val'),
    cCutlines: document.getElementById('c-cutlines'),

    fitSummary: document.getElementById('fit-summary'),
    singlePreview: document.getElementById('single-sticker-preview'),
    sheetPreviewStage: document.getElementById('sheet-preview-stage'),
    sheetInfo: document.getElementById('sheet-info'),
    printArea: document.getElementById('print-area'),
    dynamicPrintStyle: document.getElementById('dynamic-print-style'),

    btnPrint: document.getElementById('btn-print'),
    btnDownloadPng: document.getElementById('btn-download-png'),
    btnImportCsv: document.getElementById('btn-import-csv'),
    csvFileInput: document.getElementById('csv-file-input'),
    btnCsvTemplate: document.getElementById('btn-csv-template'),
    toast: document.getElementById('toast'),
  };

  function uid() {
    return 'etq_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
  }

  function formatNow() {
    const d = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  let toastTimer = null;
  function showToast(msg) {
    els.toast.textContent = msg;
    els.toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => els.toast.classList.remove('show'), 2600);
  }

  function saveState() {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ queue: state.queue, config: state.config })
      );
    } catch (_) {}
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed.queue)) state.queue = parsed.queue;
      if (parsed.config && typeof parsed.config === 'object') {
        state.config = { ...DEFAULT_CONFIG, ...parsed.config };
      }
    } catch (_) {}
  }

  // Build QR payload from label fields
  function buildQrPayload(item) {
    const mode = item.qrMode || 'auto-text';
    if (mode === 'custom') {
      return (item.qrCustom || '').trim() || item.nroIs || 'QR';
    }
    if (mode === 'auto-code') {
      return (item.nroIs || 'QR').trim();
    }
    if (mode === 'auto-json') {
      const obj = {};
      if (item.datetime) obj.fechaHora = item.datetime;
      if (item.nroIs) obj.nroIS = item.nroIs;
      if (item.cliente) obj.cliente = item.cliente;
      if (item.extra) obj.extra = item.extra;
      return JSON.stringify(obj);
    }
    // auto-text (coincide con el formato impreso en la etiqueta)
    const lines = [];
    if (item.datetime) lines.push(`Fecha/Hora: ${item.datetime}`);
    if (item.nroIs) lines.push(`Nro IS: ${item.nroIs}`);
    if (item.cliente) lines.push(`Cliente: ${item.cliente}`);
    if (item.extra) lines.push(item.extra);
    return lines.join('\n') || 'Etiqueta QR';
  }

  // Visible text lines rendered on the right side of the label
  function buildLabelLines(item) {
    const lines = [];
    if (item.datetime) {
      lines.push({ text: 'Fecha/Hora:', isCode: false });
      lines.push({ text: item.datetime, isCode: false });
    }
    if (item.nroIs) {
      lines.push({ text: `Nro IS: ${item.nroIs}`, isCode: true });
    }
    if (item.cliente) {
      lines.push({ text: `Cliente: ${item.cliente}`, isCode: false });
    }
    if (item.extra) {
      lines.push({ text: item.extra, isCode: false });
    }
    return lines;
  }

  function getDraftItem() {
    return {
      datetime: els.fDatetime.value.trim(),
      nroIs: els.fNroIs.value.trim(),
      cliente: els.fCliente.value.trim(),
      extra: els.fExtra.value.trim(),
      qrMode: els.fQrMode.value,
      qrCustom: els.fQrCustom.value.trim(),
      copies: Math.max(1, Math.min(500, parseInt(els.fCopies.value, 10) || 1)),
    };
  }

  function getSampleItem() {
    return {
      datetime: '31/07/2025 08:20',
      nroIs: '2856294',
      cliente: 'MITIC-Ministerio de Tecnologías de la Información y Comunicación',
      extra: '',
      qrMode: els.fQrMode.value || 'auto-text',
      qrCustom: '',
      copies: 1,
    };
  }

  function hasDraftContent(draft) {
    return Boolean(draft.nroIs || draft.cliente || draft.extra || draft.qrCustom);
  }

  function computeBaseFontPt(w, h, layout) {
    if (layout === 'qr-only') {
      return Math.max(5.5, Math.min(10, Math.min(w, h) * 0.24));
    }
    if (layout === 'vertical') {
      return Math.max(5.5, Math.min(10, h * 0.16));
    }
    // Horizontal: para 70×25 mm resulta ~6.9pt, ideal para 5-6 líneas nítidas
    return Math.max(5.5, Math.min(11, Math.min(h * 0.275, w * 0.13)));
  }

  // Render a single label DOM element
  function createStickerElement(item, cfg) {
    const payload = buildQrPayload(item);
    let qrSvg = '';
    try {
      const qr = window.QRStickerEngine.encode(payload, cfg.ec);
      qrSvg = qr.toSVG(1, '#000000', '#ffffff');
    } catch (_) {
      qrSvg = `<div style="font-size:6.5pt;color:#dc2626;text-align:center;">QR demasiado largo</div>`;
    }

    const basePt = computeBaseFontPt(cfg.width, cfg.height, cfg.layout);
    const el = document.createElement('div');
    el.className = [
      'sticker',
      `layout-${cfg.layout}`,
      cfg.cutlines ? 'with-cutline' : '',
    ]
      .filter(Boolean)
      .join(' ');

    el.style.setProperty('--sticker-w', `${cfg.width}mm`);
    el.style.setProperty('--sticker-h', `${cfg.height}mm`);
    el.style.setProperty('--base-font', `${basePt.toFixed(2)}pt`);
    el.style.setProperty('--font-scale', (cfg.fontScale / 100).toFixed(2));

    const lines = buildLabelLines(item);
    const linesHtml = lines
      .map(
        (l) =>
          `<div class="sticker-line${l.isCode ? ' is-code-line' : ''}">${escapeHtml(l.text)}</div>`
      )
      .join('');

    el.innerHTML = `
      <div class="sticker-qr">${qrSvg}</div>
      <div class="sticker-info">${linesHtml}</div>
    `;
    return el;
  }

  function computeSheetGrid(cfg) {
    if (cfg.paper === 'thermal') {
      return { cols: 1, rows: 1, perPage: 1, pageW: cfg.width, pageH: cfg.height };
    }
    const paper = PAPER_SIZES[cfg.paper] || PAPER_SIZES.a4;
    const availW = Math.max(10, paper.w - cfg.margin * 2);
    const availH = Math.max(10, paper.h - cfg.margin * 2);
    const cols = Math.max(1, Math.floor((availW + cfg.gap) / (cfg.width + cfg.gap)));
    const rows = Math.max(1, Math.floor((availH + cfg.gap) / (cfg.height + cfg.gap)));
    return { cols, rows, perPage: cols * rows, pageW: paper.w, pageH: paper.h };
  }

  function getExpandedStickers() {
    const list = [];
    for (const item of state.queue) {
      const count = Math.max(1, parseInt(item.copies, 10) || 1);
      for (let i = 0; i < count; i++) {
        list.push(item);
      }
    }
    return list;
  }

  function buildPrintSheets(stickers, cfg) {
    const grid = computeSheetGrid(cfg);
    const sheets = [];

    for (let i = 0; i < stickers.length; i += grid.perPage) {
      const chunk = stickers.slice(i, i + grid.perPage);
      const sheet = document.createElement('div');
      sheet.className = 'print-sheet' + (cfg.paper === 'thermal' ? ' thermal-sheet' : '');
      sheet.style.width = `${grid.pageW}mm`;
      sheet.style.height = `${grid.pageH}mm`;

      if (cfg.paper !== 'thermal') {
        sheet.style.padding = `${cfg.margin}mm`;
        sheet.style.gridTemplateColumns = `repeat(${grid.cols}, ${cfg.width}mm)`;
        sheet.style.gridAutoRows = `${cfg.height}mm`;
        sheet.style.gap = `${cfg.gap}mm`;
      }

      for (const item of chunk) {
        sheet.appendChild(createStickerElement(item, cfg));
      }
      sheets.push(sheet);
    }

    return { sheets, grid };
  }

  function updateDynamicPrintStyle(cfg) {
    if (cfg.paper === 'thermal') {
      els.dynamicPrintStyle.textContent = `@page { size: ${cfg.width}mm ${cfg.height}mm; margin: 0; }`;
    } else {
      const paper = PAPER_SIZES[cfg.paper] || PAPER_SIZES.a4;
      els.dynamicPrintStyle.textContent = `@page { size: ${paper.css}; margin: 0; }`;
    }
  }

  function renderSinglePreview() {
    const draft = getDraftItem();
    const previewItem = hasDraftContent(draft) ? draft : getSampleItem();

    els.qrPayloadText.textContent = buildQrPayload(previewItem);
    els.singlePreview.innerHTML = '';

    const stickerEl = createStickerElement(previewItem, state.config);
    stickerEl.style.transform = `scale(${state.zoom})`;
    stickerEl.style.transformOrigin = 'center center';
    els.singlePreview.appendChild(stickerEl);
  }

  function renderQueue() {
    const totalCopies = state.queue.reduce((acc, s) => acc + (parseInt(s.copies, 10) || 1), 0);
    els.totalBadge.textContent = `${totalCopies} ${totalCopies === 1 ? 'etiqueta' : 'etiquetas'} en cola`;

    if (state.queue.length === 0) {
      els.queueList.innerHTML = `
        <div class="queue-empty">
          No hay etiquetas en la cola.<br/>
          Podés cargar los datos arriba y pulsar <strong>Imprimir ahora</strong> o <strong>+ Agregar a la cola</strong> para imprimir varias juntas.
        </div>
      `;
      return;
    }

    els.queueList.innerHTML = '';
    for (const item of state.queue) {
      const row = document.createElement('div');
      row.className = 'queue-item' + (state.editingId === item.id ? ' editing' : '');

      const title = item.nroIs ? `Nro IS: ${item.nroIs}` : item.cliente || 'Etiqueta';
      const meta = [item.datetime, item.cliente].filter(Boolean).join(' · ');

      row.innerHTML = `
        <div style="min-width:0">
          <div class="queue-item-title">${escapeHtml(title)}</div>
          <div class="queue-item-meta">${escapeHtml(meta)}</div>
        </div>
        <div class="queue-item-controls">
          <div class="qty-control" title="Cantidad de copias">
            <button type="button" data-action="dec" data-id="${item.id}" aria-label="Restar copia">−</button>
            <span>${item.copies}</span>
            <button type="button" data-action="inc" data-id="${item.id}" aria-label="Sumar copia">+</button>
          </div>
          <button type="button" class="icon-btn" data-action="edit" data-id="${item.id}" title="Editar">✎</button>
          <button type="button" class="icon-btn" data-action="dup" data-id="${item.id}" title="Duplicar">⧉</button>
          <button type="button" class="icon-btn danger" data-action="del" data-id="${item.id}" title="Eliminar">✕</button>
        </div>
      `;
      els.queueList.appendChild(row);
    }
  }

  function populatePrintArea(itemsList) {
    const cfg = state.config;
    updateDynamicPrintStyle(cfg);
    const { sheets } = buildPrintSheets(itemsList, cfg);
    els.printArea.innerHTML = '';
    for (const s of sheets) {
      els.printArea.appendChild(s);
    }
  }

  function renderPrintPreview() {
    const cfg = state.config;
    updateDynamicPrintStyle(cfg);

    const expanded = getExpandedStickers();
    const grid = computeSheetGrid(cfg);

    if (cfg.paper === 'thermal') {
      els.fitSummary.textContent = `Etiqueta térmica · ${cfg.width} × ${cfg.height} mm`;
    } else {
      const paper = PAPER_SIZES[cfg.paper] || PAPER_SIZES.a4;
      els.fitSummary.textContent = `${grid.cols} × ${grid.rows} = ${grid.perPage} por hoja ${paper.name}`;
    }

    const draft = getDraftItem();
    const fallbackList = [];
    const fallbackItem = hasDraftContent(draft) ? draft : getSampleItem();
    const fallbackCopies = hasDraftContent(draft) ? draft.copies : 1;
    for (let i = 0; i < fallbackCopies; i++) fallbackList.push(fallbackItem);

    const sourceList = expanded.length > 0 ? expanded : fallbackList;

    // Populate real print area
    populatePrintArea(sourceList);

    // Populate scaled preview
    const { sheets: previewSheets } = buildPrintSheets(sourceList, cfg);
    els.sheetPreviewStage.innerHTML = '';

    const pageCount = previewSheets.length;
    els.sheetInfo.textContent =
      expanded.length === 0
        ? hasDraftContent(draft)
          ? `Listo para imprimir (${fallbackCopies} ${fallbackCopies === 1 ? 'copia' : 'copias'} del formulario)`
          : 'Mostrando etiqueta de ejemplo (70 × 25 mm)'
        : `${expanded.length} ${expanded.length === 1 ? 'etiqueta' : 'etiquetas'} en ${pageCount} ${pageCount === 1 ? 'página' : 'páginas'}`;

    const mmToPx = 96 / 25.4;
    const rawWpx = grid.pageW * mmToPx;
    const rawHpx = grid.pageH * mmToPx;
    const maxDisplayW = cfg.paper === 'thermal' ? 360 : 580;
    const scale = Math.min(cfg.paper === 'thermal' ? 1.35 : 0.72, maxDisplayW / rawWpx);

    const previewLimit = Math.min(previewSheets.length, 6);
    for (let i = 0; i < previewLimit; i++) {
      const wrapper = document.createElement('div');
      wrapper.className = 'sheet-preview-wrapper';

      const label = document.createElement('div');
      label.className = 'sheet-page-label';
      label.textContent =
        cfg.paper === 'thermal'
          ? `Etiqueta ${i + 1} de ${pageCount} (${cfg.width} × ${cfg.height} mm)`
          : `Página ${i + 1} de ${pageCount}`;

      const scaleBox = document.createElement('div');
      scaleBox.className = 'sheet-scale-box';
      scaleBox.style.width = `${Math.round(rawWpx * scale)}px`;
      scaleBox.style.height = `${Math.round(rawHpx * scale)}px`;

      const sheetEl = previewSheets[i];
      sheetEl.style.transform = `scale(${scale})`;
      sheetEl.style.transformOrigin = 'top left';

      scaleBox.appendChild(sheetEl);
      wrapper.appendChild(label);
      wrapper.appendChild(scaleBox);
      els.sheetPreviewStage.appendChild(wrapper);
    }

    if (previewSheets.length > previewLimit) {
      const more = document.createElement('div');
      more.className = 'muted';
      more.textContent = `... y ${previewSheets.length - previewLimit} etiquetas más (se imprimirán todas al pulsar "Imprimir Etiquetas").`;
      els.sheetPreviewStage.appendChild(more);
    }
  }

  function renderAll() {
    renderQueue();
    renderSinglePreview();
    renderPrintPreview();
    saveState();
  }

  function syncConfigInputs() {
    const c = state.config;
    els.cPreset.value = c.preset;
    els.cWidth.value = c.width;
    els.cHeight.value = c.height;
    els.cLayout.value = c.layout;
    els.cPaper.value = c.paper;
    els.cGap.value = c.gap;
    els.cMargin.value = c.margin;
    els.cEc.value = c.ec;
    els.cFontScale.value = c.fontScale;
    els.fontScaleVal.textContent = `${c.fontScale}%`;
    els.cCutlines.checked = c.cutlines;

    const isThermal = c.paper === 'thermal';
    els.cGap.disabled = isThermal;
    els.cMargin.disabled = isThermal;
  }

  function resetForm() {
    state.editingId = null;
    els.form.reset();
    els.fDatetime.value = formatNow();
    els.fCopies.value = 1;
    els.fQrMode.value = 'auto-text';
    els.customQrWrap.hidden = true;
    els.formTitle.textContent = '1. Datos de la Etiqueta';
    els.btnAdd.textContent = '+ Agregar a la cola';
    els.btnCancelEdit.hidden = true;
    renderAll();
  }

  function startEditing(id) {
    const item = state.queue.find((x) => x.id === id);
    if (!item) return;
    state.editingId = id;
    els.fDatetime.value = item.datetime || '';
    els.fNroIs.value = item.nroIs || '';
    els.fCliente.value = item.cliente || '';
    els.fExtra.value = item.extra || '';
    els.fCopies.value = item.copies || 1;
    els.fQrMode.value = item.qrMode || 'auto-text';
    els.fQrCustom.value = item.qrCustom || '';
    els.customQrWrap.hidden = els.fQrMode.value !== 'custom';
    els.formTitle.textContent = 'Editando Etiqueta';
    els.btnAdd.textContent = 'Guardar cambios';
    els.btnCancelEdit.hidden = false;
    els.fNroIs.focus();
    renderAll();
  }

  // Word-wrap helper for 300 DPI PNG export
  function wrapCanvasText(ctx, text, maxWidth) {
    const words = String(text || '').split(/\s+/);
    const lines = [];
    let current = '';
    for (const word of words) {
      const test = current ? current + ' ' + word : word;
      if (ctx.measureText(test).width <= maxWidth) {
        current = test;
      } else {
        if (current) lines.push(current);
        current = word;
      }
    }
    if (current) lines.push(current);
    return lines;
  }

  // High-resolution 300 DPI PNG export
  function downloadCurrentStickerPng() {
    const draft = getDraftItem();
    const item = hasDraftContent(draft) ? draft : state.queue[0] || getSampleItem();
    const cfg = state.config;
    const dpi = 300;
    const mmToPx = dpi / 25.4;
    const wPx = Math.round(cfg.width * mmToPx);
    const hPx = Math.round(cfg.height * mmToPx);
    const padX = Math.round(2.5 * mmToPx);
    const padY = Math.round(1.8 * mmToPx);

    const canvas = document.createElement('canvas');
    canvas.width = wPx;
    canvas.height = hPx;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, wPx, hPx);

    if (cfg.cutlines) {
      ctx.save();
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = Math.max(1, Math.round(0.3 * mmToPx));
      ctx.setLineDash([Math.round(1.5 * mmToPx), Math.round(1.5 * mmToPx)]);
      ctx.strokeRect(ctx.lineWidth / 2, ctx.lineWidth / 2, wPx - ctx.lineWidth, hPx - ctx.lineWidth);
      ctx.restore();
    }

    const payload = buildQrPayload(item);
    let qr;
    try {
      qr = window.QRStickerEngine.encode(payload, cfg.ec);
    } catch (_) {
      showToast('Error al generar el QR: contenido demasiado largo.');
      return;
    }

    const basePt = computeBaseFontPt(cfg.width, cfg.height, cfg.layout) * (cfg.fontScale / 100);
    const fontPx = Math.round(basePt * (dpi / 72));
    const lineH = Math.round(fontPx * 1.18);

    const innerW = wPx - padX * 2;
    const innerH = hPx - padY * 2;
    const rawLines = buildLabelLines(item);

    ctx.font = `400 ${fontPx}px Arial, Helvetica, sans-serif`;
    ctx.fillStyle = '#000000';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';

    if (cfg.layout === 'horizontal') {
      const qrSize = Math.min(innerH, Math.floor(innerW * 0.44));
      const qrX = padX;
      const qrY = Math.round((hPx - qrSize) / 2);
      qr.drawToCanvas(ctx, qrX, qrY, qrSize, 1, '#000000', '#ffffff');

      const textLeft = qrX + qrSize + Math.round(2.2 * mmToPx);
      const maxTextW = wPx - padX - textLeft;
      const textCenterX = textLeft + maxTextW / 2;

      const wrapped = [];
      for (const l of rawLines) {
        wrapped.push(...wrapCanvasText(ctx, l.text, maxTextW));
      }

      const totalH = wrapped.length * lineH;
      let curY = Math.max(padY, Math.round((hPx - totalH) / 2));
      for (const line of wrapped) {
        if (curY + fontPx > hPx - padY / 2) break;
        ctx.fillText(line, textCenterX, curY);
        curY += lineH;
      }
    } else if (cfg.layout === 'vertical') {
      const qrSize = Math.min(innerW, Math.floor(innerH * 0.56));
      const qrX = Math.round((wPx - qrSize) / 2);
      const qrY = padY;
      qr.drawToCanvas(ctx, qrX, qrY, qrSize, 1, '#000000', '#ffffff');

      const wrapped = [];
      for (const l of rawLines) {
        wrapped.push(...wrapCanvasText(ctx, l.text, innerW));
      }
      let curY = qrY + qrSize + Math.round(1.2 * mmToPx);
      for (const line of wrapped) {
        if (curY + fontPx > hPx - padY / 2) break;
        ctx.fillText(line, wPx / 2, curY);
        curY += lineH;
      }
    } else {
      const codeText = item.nroIs ? `Nro IS: ${item.nroIs}` : '';
      const labelH = codeText ? lineH : 0;
      const qrSize = Math.min(innerW, innerH - labelH);
      const qrX = Math.round((wPx - qrSize) / 2);
      const qrY = Math.round((hPx - (qrSize + labelH)) / 2);
      qr.drawToCanvas(ctx, qrX, qrY, qrSize, 1, '#000000', '#ffffff');
      if (codeText) {
        ctx.fillText(codeText, wPx / 2, qrY + qrSize + Math.round(0.6 * mmToPx));
      }
    }

    const slug = (item.nroIs || 'etiqueta').replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 32);
    const link = document.createElement('a');
    link.download = `etiqueta-qr-${slug}-${cfg.width}x${cfg.height}mm.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
    showToast(`PNG 300 DPI descargado (${cfg.width}×${cfg.height} mm)`);
  }

  // CSV Template & Import
  function downloadCsvTemplate() {
    const csv = [
      'fecha_hora,nro_is,cliente,extra,qr_personalizado,copias',
      '"31/07/2025 08:20","2856294","MITIC-Ministerio de Tecnologías de la Información y Comunicación","","",1',
      '"31/07/2025 09:15","2856295","ANDE - Administración Nacional de Electricidad","","",2',
    ].join('\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'plantilla-etiquetas-qr.csv';
    a.click();
    URL.revokeObjectURL(url);
    showToast('Plantilla CSV descargada.');
  }

  function parseCsvLine(line) {
    const out = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (inQuotes) {
        if (ch === '"' && line[i + 1] === '"') {
          cur += '"';
          i++;
        } else if (ch === '"') {
          inQuotes = false;
        } else {
          cur += ch;
        }
      } else {
        if (ch === '"') {
          inQuotes = true;
        } else if (ch === ',' || ch === ';') {
          out.push(cur.trim());
          cur = '';
        } else {
          cur += ch;
        }
      }
    }
    out.push(cur.trim());
    return out;
  }

  function importCsvFile(file) {
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || '').replace(/^\uFEFF/, '');
      const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
      if (lines.length < 2) {
        showToast('El archivo CSV no tiene filas de datos.');
        return;
      }
      let added = 0;
      for (let i = 1; i < lines.length; i++) {
        const cols = parseCsvLine(lines[i]);
        const datetime = cols[0] || formatNow();
        const nroIs = cols[1] || '';
        const cliente = cols[2] || '';
        const extra = cols[3] || '';
        const qrCustom = cols[4] || '';
        const copies = Math.max(1, Math.min(500, parseInt(cols[5], 10) || 1));
        if (!nroIs && !cliente) continue;
        state.queue.push({
          id: uid(),
          datetime,
          nroIs,
          cliente,
          extra,
          qrMode: qrCustom ? 'custom' : 'auto-text',
          qrCustom,
          copies,
        });
        added++;
      }
      renderAll();
      showToast(`Se importaron ${added} etiquetas desde el CSV.`);
    };
    reader.readAsText(file, 'UTF-8');
  }

  function loadDemoSticker() {
    state.queue.push({
      id: uid(),
      datetime: '31/07/2025 08:20',
      nroIs: '2856294',
      cliente: 'MITIC-Ministerio de Tecnologías de la Información y Comunicación',
      extra: '',
      qrMode: 'auto-text',
      qrCustom: '',
      copies: 1,
    });
    renderAll();
    showToast('Ejemplo cargado en la cola.');
  }

  function bindEvents() {
    [els.fDatetime, els.fNroIs, els.fCliente, els.fExtra, els.fQrCustom, els.fCopies].forEach((input) => {
      input.addEventListener('input', () => {
        renderSinglePreview();
        if (state.queue.length === 0) renderPrintPreview();
      });
    });

    els.btnNow.addEventListener('click', () => {
      els.fDatetime.value = formatNow();
      renderSinglePreview();
      if (state.queue.length === 0) renderPrintPreview();
    });

    els.fQrMode.addEventListener('change', () => {
      els.customQrWrap.hidden = els.fQrMode.value !== 'custom';
      renderSinglePreview();
      if (state.queue.length === 0) renderPrintPreview();
    });

    els.form.addEventListener('submit', (e) => {
      e.preventDefault();
      const draft = getDraftItem();
      if (!draft.nroIs && !draft.cliente) {
        els.fNroIs.focus();
        return;
      }
      if (state.editingId) {
        const idx = state.queue.findIndex((x) => x.id === state.editingId);
        if (idx !== -1) {
          state.queue[idx] = { ...state.queue[idx], ...draft };
          showToast('Etiqueta actualizada.');
        }
        resetForm();
      } else {
        state.queue.push({ id: uid(), ...draft });
        showToast('Etiqueta agregada a la cola.');
        resetForm();
      }
    });

    // Imprimir directamente solo los datos cargados en el formulario
    els.btnPrintSingle.addEventListener('click', () => {
      const draft = getDraftItem();
      if (!hasDraftContent(draft)) {
        showToast('Cargá al menos Nro IS o Cliente para imprimir.');
        els.fNroIs.focus();
        return;
      }
      const list = [];
      for (let i = 0; i < draft.copies; i++) list.push(draft);
      populatePrintArea(list);
      window.print();
      // Restaurar área de impresión a la cola después de imprimir
      setTimeout(renderPrintPreview, 300);
    });

    els.btnCancelEdit.addEventListener('click', resetForm);
    els.btnResetForm.addEventListener('click', resetForm);

    els.queueList.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-action]');
      if (!btn) return;
      const { action, id } = btn.dataset;
      const idx = state.queue.findIndex((x) => x.id === id);
      if (idx === -1) return;

      if (action === 'inc') {
        state.queue[idx].copies = Math.min(500, (state.queue[idx].copies || 1) + 1);
      } else if (action === 'dec') {
        state.queue[idx].copies = Math.max(1, (state.queue[idx].copies || 1) - 1);
      } else if (action === 'edit') {
        startEditing(id);
        return;
      } else if (action === 'dup') {
        const copy = { ...state.queue[idx], id: uid() };
        state.queue.splice(idx + 1, 0, copy);
        showToast('Etiqueta duplicada.');
      } else if (action === 'del') {
        state.queue.splice(idx, 1);
        if (state.editingId === id) resetForm();
        showToast('Etiqueta eliminada.');
      }
      renderAll();
    });

    els.btnLoadDemo.addEventListener('click', loadDemoSticker);
    els.btnClearQueue.addEventListener('click', () => {
      if (state.queue.length === 0) return;
      if (confirm('¿Vaciar toda la cola de impresión?')) {
        state.queue = [];
        resetForm();
        showToast('Cola vaciada.');
      }
    });

    els.cPreset.addEventListener('change', () => {
      const val = els.cPreset.value;
      state.config.preset = val;
      if (PRESETS[val]) {
        state.config.width = PRESETS[val].w;
        state.config.height = PRESETS[val].h;
        state.config.layout = PRESETS[val].layout;
      }
      syncConfigInputs();
      renderAll();
    });

    const onCustomSize = () => {
      state.config.width = Math.max(15, Math.min(200, parseFloat(els.cWidth.value) || 70));
      state.config.height = Math.max(15, Math.min(200, parseFloat(els.cHeight.value) || 25));
      state.config.preset = 'custom';
      els.cPreset.value = 'custom';
      renderAll();
    };
    els.cWidth.addEventListener('input', onCustomSize);
    els.cHeight.addEventListener('input', onCustomSize);

    els.cLayout.addEventListener('change', () => {
      state.config.layout = els.cLayout.value;
      renderAll();
    });

    els.cPaper.addEventListener('change', () => {
      state.config.paper = els.cPaper.value;
      syncConfigInputs();
      renderAll();
    });

    els.cGap.addEventListener('input', () => {
      state.config.gap = Math.max(0, Math.min(20, parseFloat(els.cGap.value) || 0));
      renderAll();
    });

    els.cMargin.addEventListener('input', () => {
      state.config.margin = Math.max(0, Math.min(30, parseFloat(els.cMargin.value) || 0));
      renderAll();
    });

    els.cEc.addEventListener('change', () => {
      state.config.ec = els.cEc.value;
      renderAll();
    });

    els.cFontScale.addEventListener('input', () => {
      state.config.fontScale = parseInt(els.cFontScale.value, 10) || 100;
      els.fontScaleVal.textContent = `${state.config.fontScale}%`;
      renderAll();
    });

    els.cCutlines.addEventListener('change', () => {
      state.config.cutlines = els.cCutlines.checked;
      renderAll();
    });

    document.querySelectorAll('.btn-chip[data-zoom]').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.btn-chip[data-zoom]').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        state.zoom = parseFloat(btn.dataset.zoom) || 1;
        renderSinglePreview();
      });
    });

    els.btnPrint.addEventListener('click', () => {
      const draft = getDraftItem();
      if (state.queue.length === 0 && !hasDraftContent(draft)) {
        showToast('Cargá los datos de una etiqueta antes de imprimir.');
        return;
      }
      renderPrintPreview();
      window.print();
    });

    els.btnDownloadPng.addEventListener('click', downloadCurrentStickerPng);
    els.btnCsvTemplate.addEventListener('click', downloadCsvTemplate);
    els.btnImportCsv.addEventListener('click', () => els.csvFileInput.click());
    els.csvFileInput.addEventListener('change', () => {
      const file = els.csvFileInput.files && els.csvFileInput.files[0];
      if (file) importCsvFile(file);
      els.csvFileInput.value = '';
    });
  }

  // Initialize
  loadState();
  els.fDatetime.value = formatNow();
  syncConfigInputs();
  bindEvents();
  renderAll();
})();
