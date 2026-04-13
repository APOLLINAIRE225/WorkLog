/**
 * WorkLog Pro v2 — Main Application
 * Vanilla JS, no dependencies.
 */
'use strict';

/* ═══════════════════════════════════════════════════════════════
   HELPERS
   ═══════════════════════════════════════════════════════════════ */
function escHtml(str) {
  return String(str ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#039;');
}
function $(id) { return document.getElementById(id); }
function bytesLabel(bytes) {
  const value = Number(bytes || 0);
  if (value < 1024) return `${value} B`;
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`;
  return `${(value / 1024 / 1024).toFixed(1)} MB`;
}
function inferFileExt(name = '', mimeType = '') {
  const byName = String(name).trim().split('.').pop()?.toLowerCase() || '';
  if (byName) return byName;
  const mime = String(mimeType || '').toLowerCase();
  if (mime === 'text/plain') return 'txt';
  if (mime === 'text/csv') return 'csv';
  if (mime === 'application/pdf') return 'pdf';
  if (mime.includes('sheet') || mime.includes('excel')) return 'xlsx';
  return '';
}
function normalizeFileName(name, fallbackBase, ext) {
  const safeBase = String(name || '').trim() || fallbackBase;
  const nextExt = String(ext || '').toLowerCase();
  const stripped = safeBase.replace(/\.[a-z0-9]+$/i, '');
  return nextExt ? `${stripped}.${nextExt}` : stripped;
}
function mimeFromExt(ext) {
  const key = String(ext || '').toLowerCase();
  return {
    txt: 'text/plain',
    csv: 'text/csv',
    xls: 'application/vnd.ms-excel',
    xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    pdf: 'application/pdf',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    png: 'image/png',
    gif: 'image/gif',
    webp: 'image/webp',
  }[key] || 'application/octet-stream';
}
function attachmentHref(att, baseUrl) {
  const raw = String(att.stored_path || att.path || '');
  if (/^(blob:|data:|https?:\/\/)/i.test(raw)) return raw;
  return `${baseUrl}/${raw}`;
}
function isEditableDocument(att) {
  const ext = inferFileExt(att?.original_name || att?.stored_path || att?.path || '', att?.mime_type || '');
  return ['txt', 'csv', 'xls', 'xlsx', 'pdf'].includes(ext);
}
function buildDraftAttachment(file) {
  const ext = inferFileExt(file.name, file.type);
  const mime = file.type || mimeFromExt(ext);
  return {
    original_name: file.name,
    mime_type: mime,
    file_ext: ext,
    file_size: file.size,
    is_image: String(mime).startsWith('image/'),
    is_pdf: mime === 'application/pdf',
    is_spreadsheet: ['xls', 'xlsx', 'csv'].includes(ext),
    is_text: ext === 'txt' || mime === 'text/plain',
    draftFile: file,
  };
}
function fileIcon(att) {
  if (att?.is_image || String(att?.mime_type || '').startsWith('image/')) return '🖼️';
  if (att?.is_pdf || att?.mime_type === 'application/pdf') return '📄';
  if (att?.is_spreadsheet || ['xls','xlsx','csv'].includes(String(att?.file_ext || '').toLowerCase())) return '📊';
  if (att?.is_text || String(att?.file_ext || '').toLowerCase() === 'txt' || att?.mime_type === 'text/plain') return '📝';
  return '📎';
}
function attachmentPreviewHtml(att, baseUrl) {
  const href = attachmentHref(att, baseUrl);
  if (att.is_image || String(att.mime_type || '').startsWith('image/')) {
    return `<div class="attachment-preview"><img src="${escHtml(href)}" alt="${escHtml(att.original_name)}" loading="lazy" /></div>`;
  }
  if (att.is_pdf || att.mime_type === 'application/pdf') {
    return `<div class="attachment-preview attachment-preview-pdf"><button type="button" class="btn btn-ghost pdf-inline-open-btn" data-pdf-url="${escHtml(href)}" data-pdf-name="${escHtml(att.original_name || 'document.pdf')}"><i class="fas fa-file-pdf"></i> Open PDF in App</button></div>`;
  }
  if (att.is_spreadsheet || ['xls','xlsx','csv'].includes(String(att.file_ext || '').toLowerCase())) {
    return `<div class="attachment-preview attachment-preview-pdf"><button type="button" class="btn btn-ghost" data-sheet-url="${escHtml(href)}" data-sheet-name="${escHtml(att.original_name || 'document.xlsx')}"><i class="fas fa-table"></i> Open Spreadsheet in App</button></div>`;
  }
  if (att.is_text || String(att.file_ext || '').toLowerCase() === 'txt' || att.mime_type === 'text/plain') {
    return `<div class="attachment-preview"><iframe src="${escHtml(href)}"></iframe></div>`;
  }
  return `<div class="attachment-preview"><div class="attachment-inline-note">Inline preview is available for images, PDF and TXT. This file can still be opened or downloaded from the app.</div></div>`;
}
const AppState = {
  currentUser: null,
  users: [],
  recentEntries: [],
  taskView: 'kanban',
  registerEnabled: true,
};

/* ═══════════════════════════════════════════════════════════════
   SETTINGS
   ═══════════════════════════════════════════════════════════════ */
const Settings = (() => {
  const KEY = 'worklog_settings';
  const defaults = { apiUrl: '', perPage: 20, lastNotificationId: 0 };
  function load() {
    try { return { ...defaults, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; }
    catch { return { ...defaults }; }
  }
  function save(data) { localStorage.setItem(KEY, JSON.stringify({ ...load(), ...data })); }
  return { load, save };
})();

/* ═══════════════════════════════════════════════════════════════
   TOAST
   ═══════════════════════════════════════════════════════════════ */
function toast(msg, type = 'info', duration = 3500) {
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = msg;
  $('toast-container').appendChild(el);
  setTimeout(() => { el.style.opacity='0'; el.style.transition='opacity .3s'; setTimeout(() => el.remove(), 300); }, duration);
}

/* ═══════════════════════════════════════════════════════════════
   API CLIENT
   ═══════════════════════════════════════════════════════════════ */
const API = (() => {
  function base() { return (Settings.load().apiUrl || '').replace(/\/$/, '') || '/backend'; }

  function hdrs(extra = {}) { return { 'Content-Type': 'application/json', ...extra }; }

  async function req(path, opts = {}) {
    const res  = await fetch(base() + path, { credentials: 'include', ...opts, headers: hdrs(opts.headers) });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || `HTTP ${res.status}`);
    return data;
  }

  return {
    list:   p => { const qs = new URLSearchParams(p).toString(); return req(`/api/list.php${qs ? '?'+qs : ''}`, { headers: {} }); },
    get:    id => req(`/api/get.php?id=${id}`, { headers: {} }),
    add:    b  => req('/api/add.php',    { method:'POST', body: JSON.stringify(b) }),
    edit:   b  => req('/api/edit.php',   { method:'POST', body: JSON.stringify(b) }),
    del:    id => req('/api/delete.php', { method:'POST', body: JSON.stringify({ id }) }),
    star:   id => req('/api/star.php',   { method:'POST', body: JSON.stringify({ id }) }),
    stats:  () => req('/api/stats.php',  { headers: {} }),
    tasksList: p => { const qs = new URLSearchParams(p).toString(); return req(`/api/tasks/list.php${qs ? '?'+qs : ''}`, { headers:{} }); },
    taskAdd: b => req('/api/tasks/add.php', { method:'POST', body: JSON.stringify(b) }),
    taskEdit: b => req('/api/tasks/edit.php', { method:'POST', body: JSON.stringify(b) }),
    taskDelete: id => req('/api/tasks/delete.php', { method:'POST', body: JSON.stringify({ id }) }),
    usersList: () => req('/api/users/list.php', { headers:{} }),
    notificationsList: limit => req(`/api/notifications/list.php?limit=${limit || 20}`, { headers:{} }),
    notificationsRead: body => req('/api/notifications/read.php', { method:'POST', body: JSON.stringify(body) }),
    settingsGet: () => req('/api/settings/get.php', { headers:{} }),
    settingsUpdate: body => req('/api/settings/update.php', { method:'POST', body: JSON.stringify(body) }),
    documentsList: () => req('/api/documents/list.php', { headers:{} }),
    documentsSave: body => req('/api/documents/save.php', { method:'POST', body: JSON.stringify(body) }),
    documentsDelete: id => req('/api/documents/delete.php', { method:'POST', body: JSON.stringify({ id }) }),
    upload: file => {
      const fd = new FormData(); fd.append('file', file);
      return fetch(base() + '/api/upload.php', { method:'POST', credentials:'include', body: fd })
        .then(r => r.json()).then(d => { if (d.status !== 'ok') throw new Error(d.message); return d; });
    },
    exportUrl: (filters, type = 'logs', format = 'csv') => {
      const p = new URLSearchParams();
      p.set('type', type);
      p.set('format', format);
      if (filters.search)   p.set('search',    filters.search);
      if (filters.status)   p.set('status',    filters.status);
      if (filters.priority) p.set('priority',  filters.priority);
      if (filters.category) p.set('category',  filters.category);
      if (filters.assigned_to) p.set('assigned_to', filters.assigned_to);
      if (filters.starred)  p.set('starred',   '1');
      if (filters.overdue)  p.set('overdue',   '1');
      if (filters.dateFrom) p.set('date_from', filters.dateFrom);
      if (filters.dateTo)   p.set('date_to',   filters.dateTo);
      return base() + '/api/export.php?' + p.toString();
    },
    login:          (u, p) => req('/api/auth/login.php',           { method:'POST', body: JSON.stringify({ username:u, password:p }) }),
    logout:         ()     => req('/api/auth/logout.php',          { method:'POST' }),
    check:          ()     => req('/api/auth/check.php',           { headers:{} }),
    register:       (u, p, extra = {}) => req('/api/auth/register.php',        { method:'POST', body: JSON.stringify({ username:u, password:p, ...extra }) }),
    changePassword: (c, n) => req('/api/auth/change-password.php', { method:'POST', body: JSON.stringify({ current_password:c, new_password:n }) }),
  };
})();

/* ═══════════════════════════════════════════════════════════════
   DOCUMENT STUDIO
   ═══════════════════════════════════════════════════════════════ */
const DocumentStudio = (() => {
  const panel = $('docstudio-panel');
  const backdrop = $('docstudio-backdrop');
  const nameInput = $('docstudio-name');
  const typeSelect = $('docstudio-type');
  const metaEl = $('docstudio-meta');
  const errorEl = $('docstudio-error');
  const textSection = $('docstudio-text-section');
  const sheetSection = $('docstudio-sheet-section');
  const pdfSection = $('docstudio-pdf-section');
  const textArea = $('docstudio-textarea');
  const sheetSelect = $('docstudio-sheet-select');
  const sheetGrid = $('docstudio-grid');
  const pdfPagesWrap = $('docstudio-pdf-pages');
  const pdfKeepWrap = $('docstudio-pdf-keep-wrap');
  const pdfKeepInput = $('docstudio-pdf-keep');
  const pdfTitleInput = $('docstudio-pdf-title');
  const pdfAuthorInput = $('docstudio-pdf-author');
  const pdfSubjectInput = $('docstudio-pdf-subject');

  const state = {
    mode: 'create',
    lockedType: false,
    onSave: null,
    fileName: 'document.txt',
    docType: 'txt',
    textContent: '',
    sheets: { Sheet1: [['']] },
    activeSheet: 'Sheet1',
    pdfPages: [''],
    pdfMeta: { title: '', author: '', subject: '' },
    originalPdfBytes: null,
    keepExistingPdfPages: true,
  };

  function reset() {
    state.mode = 'create';
    state.lockedType = false;
    state.onSave = null;
    state.fileName = 'document.txt';
    state.docType = 'txt';
    state.textContent = '';
    state.sheets = { Sheet1: [['']] };
    state.activeSheet = 'Sheet1';
    state.pdfPages = [''];
    state.pdfMeta = { title: '', author: '', subject: '' };
    state.originalPdfBytes = null;
    state.keepExistingPdfPages = true;
    errorEl.textContent = '';
  }

  function show() {
    panel.classList.remove('hidden');
    backdrop.classList.remove('hidden');
    document.body.style.overflow = 'hidden';
    setTimeout(() => panel.classList.add('open'), 10);
  }

  function close() {
    panel.classList.remove('open');
    setTimeout(() => {
      panel.classList.add('hidden');
      backdrop.classList.add('hidden');
      document.body.style.overflow = '';
    }, 280);
  }

  function setError(message = '') {
    errorEl.textContent = message;
  }

  function ensureSheetData(sheetName) {
    if (!state.sheets[sheetName] || !state.sheets[sheetName].length) state.sheets[sheetName] = [['']];
    if (!state.sheets[sheetName][0]) state.sheets[sheetName][0] = [''];
    return state.sheets[sheetName];
  }

  function renderSheetSelect() {
    const names = Object.keys(state.sheets);
    sheetSelect.innerHTML = names.map(name => `<option value="${escHtml(name)}">${escHtml(name)}</option>`).join('');
    sheetSelect.value = state.activeSheet;
    const multipleSheets = state.docType === 'xlsx';
    sheetSelect.disabled = !multipleSheets;
    $('docstudio-add-sheet').style.display = multipleSheets ? '' : 'none';
  }

  function renderSheetGrid() {
    const data = ensureSheetData(state.activeSheet);
    const maxCols = Math.max(1, ...data.map(row => row.length || 0));
    const rowsHtml = data.map((row, rowIndex) => `
      <tr>
        <th>${rowIndex + 1}</th>
        ${Array.from({ length: maxCols }, (_, colIndex) => `
          <td>
            <input
              type="text"
              class="docstudio-cell"
              data-row="${rowIndex}"
              data-col="${colIndex}"
              value="${escHtml(row[colIndex] ?? '')}"
            />
          </td>
        `).join('')}
      </tr>
    `).join('');

    sheetGrid.innerHTML = `
      <table class="docstudio-table">
        <thead>
          <tr>
            <th>#</th>
            ${Array.from({ length: maxCols }, (_, index) => `<th>${String.fromCharCode(65 + index)}</th>`).join('')}
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    `;
  }

  function renderPdfPages() {
    pdfPagesWrap.innerHTML = state.pdfPages.map((content, index) => `
      <div class="docstudio-pdf-page">
        <div class="docstudio-pdf-page-head">
          <strong>Page ${index + 1}</strong>
          ${state.pdfPages.length > 1 ? `<button type="button" class="btn btn-ghost docstudio-remove-page" data-page="${index}">Remove</button>` : ''}
        </div>
        <textarea class="docstudio-pdf-text" data-page="${index}" placeholder="Write the content of page ${index + 1}...">${escHtml(content)}</textarea>
      </div>
    `).join('');
  }

  function renderMeta() {
    const capability = {
      txt: 'Create or edit plain text directly in the app.',
      csv: 'Edit CSV as a grid and export it back as CSV.',
      xlsx: 'Edit Excel sheets in the browser and save them back as XLSX.',
      pdf: state.originalPdfBytes
        ? 'Existing PDF pages are preserved; new text pages can be appended and metadata updated.'
        : 'Create a new PDF from text pages directly in the app.',
    }[state.docType] || '';
    metaEl.textContent = capability;
  }

  function render() {
    nameInput.value = state.fileName;
    typeSelect.value = state.docType;
    typeSelect.disabled = state.lockedType;
    renderMeta();

    textSection.classList.toggle('hidden', state.docType !== 'txt');
    sheetSection.classList.toggle('hidden', !['csv', 'xlsx'].includes(state.docType));
    pdfSection.classList.toggle('hidden', state.docType !== 'pdf');

    if (state.docType === 'txt') {
      textArea.value = state.textContent;
    }
    if (['csv', 'xlsx'].includes(state.docType)) {
      renderSheetSelect();
      renderSheetGrid();
    }
    if (state.docType === 'pdf') {
      pdfTitleInput.value = state.pdfMeta.title;
      pdfAuthorInput.value = state.pdfMeta.author;
      pdfSubjectInput.value = state.pdfMeta.subject;
      pdfKeepWrap.classList.toggle('hidden', !state.originalPdfBytes);
      pdfKeepInput.checked = state.keepExistingPdfPages;
      renderPdfPages();
    }
  }

  async function fetchAsText(attachment) {
    if (attachment?.draftFile) return attachment.draftFile.text();
    const base = (Settings.load().apiUrl || '/backend').replace(/\/$/, '');
    const res = await fetch(attachmentHref(attachment, base), { credentials: 'include' });
    if (!res.ok) throw new Error('Failed to load document');
    return res.text();
  }

  async function fetchAsBuffer(attachment) {
    if (attachment?.draftFile) return attachment.draftFile.arrayBuffer();
    const base = (Settings.load().apiUrl || '/backend').replace(/\/$/, '');
    const res = await fetch(attachmentHref(attachment, base), { credentials: 'include' });
    if (!res.ok) throw new Error('Failed to load document');
    return res.arrayBuffer();
  }

  function sheetStoreFromWorkbook(workbook) {
    const out = {};
    for (const name of workbook.SheetNames) {
      const rows = XLSX.utils.sheet_to_json(workbook.Sheets[name], { header: 1, defval: '' });
      out[name] = rows.length ? rows : [['']];
    }
    if (!Object.keys(out).length) out.Sheet1 = [['']];
    return out;
  }

  function workbookFromSheetStore() {
    const workbook = XLSX.utils.book_new();
    for (const [name, rows] of Object.entries(state.sheets)) {
      const normalizedRows = rows.length ? rows : [['']];
      XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(normalizedRows), name);
    }
    return workbook;
  }

  async function openCreate(options = {}) {
    reset();
    state.mode = 'create';
    state.onSave = options.onSave || null;
    state.docType = options.type || 'txt';
    state.fileName = normalizeFileName(options.name || `document.${state.docType}`, 'document', state.docType);
    state.lockedType = false;
    if (['csv', 'xlsx'].includes(state.docType)) {
      const baseSheet = state.docType === 'csv' ? 'Sheet1' : 'Sheet1';
      state.sheets = { [baseSheet]: [['']] };
      state.activeSheet = baseSheet;
    }
    render();
    show();
  }

  async function openExisting(options = {}) {
    reset();
    state.mode = 'edit';
    state.onSave = options.onSave || null;
    state.fileName = options.attachment?.original_name || 'document.txt';
    state.docType = inferFileExt(state.fileName, options.attachment?.mime_type || '');
    if (state.docType === 'xls') state.docType = 'xlsx';
    state.lockedType = true;

    if (state.docType === 'txt') {
      state.textContent = await fetchAsText(options.attachment);
    } else if (['csv', 'xlsx'].includes(state.docType)) {
      const workbook = XLSX.read(await fetchAsBuffer(options.attachment), { type: 'array' });
      state.sheets = sheetStoreFromWorkbook(workbook);
      state.activeSheet = Object.keys(state.sheets)[0];
    } else if (state.docType === 'pdf') {
      state.originalPdfBytes = await fetchAsBuffer(options.attachment);
      const pdfDoc = await PDFLib.PDFDocument.load(state.originalPdfBytes);
      state.pdfMeta = {
        title: pdfDoc.getTitle() || '',
        author: pdfDoc.getAuthor() || '',
        subject: pdfDoc.getSubject() || '',
      };
      state.pdfPages = [''];
    } else {
      throw new Error('This document type is not editable in the app yet');
    }

    render();
    show();
  }

  async function buildPdfBytes() {
    const pdfDoc = state.originalPdfBytes && state.keepExistingPdfPages
      ? await PDFLib.PDFDocument.load(state.originalPdfBytes)
      : await PDFLib.PDFDocument.create();

    if (state.pdfMeta.title) pdfDoc.setTitle(state.pdfMeta.title);
    if (state.pdfMeta.author) pdfDoc.setAuthor(state.pdfMeta.author);
    if (state.pdfMeta.subject) pdfDoc.setSubject(state.pdfMeta.subject);

    const pageTexts = state.pdfPages.map(text => String(text || '').trim()).filter(Boolean);
    for (const pageText of pageTexts) {
      const page = pdfDoc.addPage([595.28, 841.89]);
      const { width, height } = page.getSize();
      const font = await pdfDoc.embedFont(PDFLib.StandardFonts.Helvetica);
      const fontSize = 11;
      const lineHeight = 16;
      const maxWidth = width - 96;
      const lines = [];
      for (const paragraph of pageText.split('\n')) {
        if (!paragraph.trim()) {
          lines.push('');
          continue;
        }
        const words = paragraph.split(/\s+/);
        let line = '';
        for (const word of words) {
          const candidate = line ? `${line} ${word}` : word;
          if (font.widthOfTextAtSize(candidate, fontSize) > maxWidth && line) {
            lines.push(line);
            line = word;
          } else {
            line = candidate;
          }
        }
        lines.push(line);
      }
      let y = height - 56;
      for (const line of lines) {
        if (y < 56) break;
        page.drawText(line, { x: 48, y, size: fontSize, font, color: PDFLib.rgb(0.1, 0.12, 0.18) });
        y -= lineHeight;
      }
    }

    return pdfDoc.save();
  }

  async function buildFile() {
    if (!state.fileName.trim()) throw new Error('File name is required');

    if (state.docType === 'txt') {
      const fileName = normalizeFileName(state.fileName, 'document', 'txt');
      return new File([state.textContent], fileName, { type: 'text/plain' });
    }

    if (state.docType === 'csv') {
      const fileName = normalizeFileName(state.fileName, 'document', 'csv');
      const workbook = workbookFromSheetStore();
      const output = XLSX.write(workbook, { type: 'array', bookType: 'csv' });
      return new File([output], fileName, { type: 'text/csv' });
    }

    if (state.docType === 'xlsx') {
      const fileName = normalizeFileName(state.fileName, 'document', 'xlsx');
      const workbook = workbookFromSheetStore();
      const output = XLSX.write(workbook, { type: 'array', bookType: 'xlsx' });
      return new File([output], fileName, { type: mimeFromExt('xlsx') });
    }

    if (state.docType === 'pdf') {
      const fileName = normalizeFileName(state.fileName, 'document', 'pdf');
      const bytes = await buildPdfBytes();
      return new File([bytes], fileName, { type: 'application/pdf' });
    }

    throw new Error('Unsupported document type');
  }

  async function save() {
    try {
      setError('');
      const file = await buildFile();
      if (typeof state.onSave === 'function') {
        await state.onSave(file);
      }
      toast('Document saved in the app', 'success');
      close();
    } catch (err) {
      setError(err.message || 'Unable to save document');
    }
  }

  sheetGrid.addEventListener('input', e => {
    const input = e.target.closest('.docstudio-cell');
    if (!input) return;
    const rowIndex = parseInt(input.dataset.row, 10);
    const colIndex = parseInt(input.dataset.col, 10);
    const data = ensureSheetData(state.activeSheet);
    data[rowIndex] ||= [];
    data[rowIndex][colIndex] = input.value;
  });

  pdfPagesWrap.addEventListener('input', e => {
    const area = e.target.closest('.docstudio-pdf-text');
    if (!area) return;
    state.pdfPages[parseInt(area.dataset.page, 10)] = area.value;
  });
  pdfPagesWrap.addEventListener('click', e => {
    const btn = e.target.closest('.docstudio-remove-page');
    if (!btn) return;
    state.pdfPages.splice(parseInt(btn.dataset.page, 10), 1);
    renderPdfPages();
  });

  nameInput.addEventListener('input', e => { state.fileName = e.target.value; });
  typeSelect.addEventListener('change', e => {
    if (state.lockedType) return;
    state.docType = e.target.value;
    state.fileName = normalizeFileName(state.fileName || `document.${state.docType}`, 'document', state.docType);
    if (state.docType === 'txt') state.textContent ||= '';
    if (['csv', 'xlsx'].includes(state.docType)) {
      state.sheets = { Sheet1: [['']] };
      state.activeSheet = 'Sheet1';
    }
    if (state.docType === 'pdf') state.pdfPages = [''];
    render();
  });
  textArea.addEventListener('input', e => { state.textContent = e.target.value; });
  sheetSelect.addEventListener('change', e => { state.activeSheet = e.target.value; renderSheetGrid(); });
  $('docstudio-add-row').addEventListener('click', () => {
    const data = ensureSheetData(state.activeSheet);
    const width = Math.max(1, ...data.map(row => row.length || 0));
    data.push(Array.from({ length: width }, () => ''));
    renderSheetGrid();
  });
  $('docstudio-add-col').addEventListener('click', () => {
    const data = ensureSheetData(state.activeSheet);
    for (const row of data) row.push('');
    renderSheetGrid();
  });
  $('docstudio-add-sheet').addEventListener('click', () => {
    if (state.docType !== 'xlsx') return;
    let index = Object.keys(state.sheets).length + 1;
    let name = `Sheet${index}`;
    while (state.sheets[name]) {
      index += 1;
      name = `Sheet${index}`;
    }
    state.sheets[name] = [['']];
    state.activeSheet = name;
    render();
  });
  $('docstudio-add-page').addEventListener('click', () => {
    state.pdfPages.push('');
    renderPdfPages();
  });
  pdfKeepInput.addEventListener('change', e => { state.keepExistingPdfPages = e.target.checked; });
  pdfTitleInput.addEventListener('input', e => { state.pdfMeta.title = e.target.value; });
  pdfAuthorInput.addEventListener('input', e => { state.pdfMeta.author = e.target.value; });
  pdfSubjectInput.addEventListener('input', e => { state.pdfMeta.subject = e.target.value; });

  $('docstudio-save').addEventListener('click', save);
  $('docstudio-close').addEventListener('click', close);
  $('docstudio-cancel').addEventListener('click', close);
  backdrop.addEventListener('click', close);

  return { openCreate, openExisting };
})();

/* ═══════════════════════════════════════════════════════════════
   AUTH
   ═══════════════════════════════════════════════════════════════ */
const Auth = (() => {
  const overlay   = $('auth-overlay');
  const appEl     = $('app');
  const loginPnl  = $('auth-login-panel');
  const regPnl    = $('auth-register-panel');

  function showOverlay() { overlay.classList.remove('hidden'); appEl.classList.add('hidden'); }
  function hideOverlay() { overlay.classList.add('hidden');   appEl.classList.remove('hidden'); }
  function showLogin()   { loginPnl.classList.remove('hidden'); regPnl.classList.add('hidden'); }
  function showReg()     { regPnl.classList.remove('hidden');   loginPnl.classList.add('hidden'); }

  async function checkSession() {
    try {
      const d = await API.check();
      AppState.registerEnabled = d.register_enabled !== false;
      syncRegisterVisibility();
      if (d.loggedIn) { setUser(d); hideOverlay(); return true; }
    } catch { /* fall through */ }
    await detectFirstRun();
    showOverlay();
    return false;
  }

  async function detectFirstRun() {
    try {
      const apiBase = (Settings.load().apiUrl || '').replace(/\/$/, '') || '/backend';
      const res  = await fetch(apiBase + '/api/auth/register.php', {
        method: 'POST', credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: '', password: '' }),
      });
      await res.json();
      syncRegisterVisibility();
      showLogin();
    } catch { showLogin(); }
  }

  // Login
  $('auth-login-form').addEventListener('submit', async e => {
    e.preventDefault(); clearErr('auth');
    const u = $('auth-username').value.trim(), p = $('auth-password').value;
    if (!u) { setErr('auth','username','Username is required'); return; }
    if (!p) { setErr('auth','password','Password is required'); return; }
    const btn = $('auth-login-btn');
    btn.disabled = true; btn.textContent = 'Signing in…';
    try {
      const d = await API.login(u, p);
      setUser(d); hideOverlay();
      Dashboard.init(); Dashboard.refresh(); Charts.load(); TaskBoard.init(); TaskBoard.refresh(); NotificationsCenter.load(); NotificationsCenter.startPolling(); updateOnline();
    } catch(err) { setErr('auth','global', err.message); }
    btn.disabled = false;
    btn.innerHTML = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"/><polyline points="10 17 15 12 10 7"/><line x1="15" y1="12" x2="3" y2="12"/></svg> Sign In`;
  });

  // Register
  $('auth-register-form').addEventListener('submit', async e => {
    e.preventDefault(); clearErr('reg');
    const u = $('reg-username').value.trim(), p = $('reg-password').value, p2 = $('reg-password2').value;
    let ok = true;
    if (u.length < 3) { setErr('reg','username','Min 3 characters'); ok=false; }
    else if (!/^[a-zA-Z0-9_.\-]+$/.test(u)) { setErr('reg','username','Letters, digits, _ . - only'); ok=false; }
    if (p.length < 8) { setErr('reg','password','Min 8 characters'); ok=false; }
    if (p !== p2)     { setErr('reg','password2','Passwords do not match'); ok=false; }
    if (!ok) return;
    const btn = $('auth-register-btn');
    btn.disabled = true; btn.textContent = 'Creating…';
    try {
      const d = await API.register(u, p);
      setUser(d); hideOverlay();
      Dashboard.init(); Dashboard.refresh(); Charts.load(); TaskBoard.init(); TaskBoard.refresh(); NotificationsCenter.load(); NotificationsCenter.startPolling(); updateOnline();
      toast('Account created! Welcome.', 'success');
    } catch(err) { setErr('reg','global', err.message); }
    btn.disabled = false;
    btn.innerHTML = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="8.5" cy="7" r="4"/><line x1="20" y1="8" x2="20" y2="14"/><line x1="23" y1="11" x2="17" y2="11"/></svg> Create Account`;
  });

  // Logout
  $('btn-logout').addEventListener('click', async () => {
    if (!confirm('Sign out?')) return;
    try { await API.logout(); } catch { /* ignore */ }
    showOverlay(); showLogin();
    $('auth-username').value = ''; $('auth-password').value = '';
    $('topbar-user').textContent = '';
  });

  $('auth-to-register')?.addEventListener('click', showReg);
  $('auth-to-login')?.addEventListener('click', () => { showLogin(); });

  function syncRegisterVisibility() {
    const wrap = $('auth-to-register-wrap');
    if (wrap) wrap.style.display = AppState.registerEnabled ? '' : 'none';
  }

  // Password toggles
  function wt(btnId, inpId) {
    $(btnId)?.addEventListener('click', () => { const i=$(inpId); i.type = i.type==='password'?'text':'password'; });
  }
  wt('pwd-toggle-login','auth-password'); wt('pwd-toggle-reg','reg-password');

  function setUser(user) {
    AppState.currentUser = user;
    $('topbar-user').textContent = user.display_name || user.username || '';
  }
  function setErr(pre, f, msg) { const el = $(`${pre}-err-${f}`); if(el) el.textContent = msg; }
  function clearErr(pre) {
    ['username','password','password2','global'].forEach(f => { const el=$(`${pre}-err-${f}`); if(el) el.textContent=''; });
  }

  // Intercept 401 globally
  const _fetch = window.fetch.bind(window);
  window.fetch = async (...args) => {
    const res = await _fetch(...args);
    if (res.status === 401) {
      const c = res.clone();
      try { const d = await c.json(); if (d.code === 'UNAUTHENTICATED') { showOverlay(); showLogin(); } } catch {}
    }
    return res;
  };

  return { checkSession, showLogin, showReg, syncRegisterVisibility };
})();

/* ═══════════════════════════════════════════════════════════════
   ROUTER
   ═══════════════════════════════════════════════════════════════ */
const Router = (() => {
  let cur = 'dashboard';
  function go(page, skipNav = false) {
    document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
    const t = $(`page-${page}`); if (t) { t.classList.add('active'); cur = page; }
    if (!skipNav) document.querySelectorAll('.nav-btn').forEach(b => b.classList.toggle('active', b.dataset.page === page));
    $('main').scrollTop = 0;
  }
  return { go, getCurrent: () => cur };
})();

/* ═══════════════════════════════════════════════════════════════
   CHARTS
   ═══════════════════════════════════════════════════════════════ */
const Charts = (() => {
  const STATUS_COLORS = { done:'#2ecc71', pending:'#f39c12', escalated:'#e74c3c' };
  const STATUS_LABELS = { done:'Done', pending:'Pending', escalated:'Escalated' };

  async function load() {
    try {
      const s = await API.stats();
      renderWeekly(s.weekly);
      renderStatusDots(s.by_status);
      renderTopCats(s.top_categories);
      renderPriorityDots(s.tasks?.by_priority || {});
      Dashboard.renderAdvancedStats(s);
      NotificationsCenter.updateBadge(s.notifications_unread || 0);
    } catch { $('weekly-chart').innerHTML = ''; }
  }

  function renderWeekly(data) {
    const max  = Math.max(...data.map(d => d.count), 1);
    const wrap = $('weekly-chart');
    wrap.innerHTML = data.map(d => {
      const pct  = Math.round((d.count / max) * 100);
      const isToday = d.date === new Date().toISOString().slice(0,10);
      return `
        <div class="chart-col">
          <span class="chart-count">${d.count > 0 ? d.count : ''}</span>
          <div class="chart-bar${isToday ? ' today' : ''}" style="height:${Math.max(pct,3)}%"></div>
          <span class="chart-label">${d.day}</span>
        </div>`;
    }).join('');
  }

  function renderStatusDots(byStatus) {
    const wrap = $('status-dots');
    wrap.innerHTML = Object.entries(STATUS_LABELS).map(([k,lbl]) =>
      `<span class="status-dot-item"><span style="color:${STATUS_COLORS[k]}">●</span> ${lbl}: <strong>${byStatus[k] ?? 0}</strong></span>`
    ).join('');
  }

  function renderTopCats(cats) {
    const wrap = $('top-cats');
    if (!cats.length) { wrap.innerHTML = ''; return; }
    wrap.innerHTML = `<div class="top-cats-label">Top categories</div>` +
      cats.slice(0,5).map(c =>
        `<span class="tag" style="margin-bottom:.3rem;">${escHtml(c.category)} <strong>${c.n}</strong></span>`
      ).join(' ');
  }

  function renderPriorityDots(byPriority) {
    const wrap = $('priority-dots');
    if (!wrap) return;
    wrap.innerHTML = ['high','medium','low'].map(priority =>
      `<span class="status-dot-item">${priority}: <strong>${byPriority[priority] ?? 0}</strong></span>`
    ).join('');
  }

  return { load };
})();

/* ═══════════════════════════════════════════════════════════════
   DASHBOARD
   ═══════════════════════════════════════════════════════════════ */
const Dashboard = (() => {
  let page = 1, total = 0, loading = false, inited = false;
  const filters = { search:'', status:'', starred:false, category:'', dateFrom:'', dateTo:'', sort:'desc' };

  const listEl   = $('entry-list');
  const moreBtn  = $('load-more');
  let timer = null;

  const STATUS_ICONS = { done:'✅', pending:'⏳', escalated:'🚨' };
  const STATUS_CLASS = { done:'status-done', pending:'status-pending', escalated:'status-escalated' };

  function timeAgo(ts) {
    const d    = new Date(ts.replace(' ','T')+'Z');
    const diff = Math.floor((Date.now()-d)/1000);
    if (diff < 60)     return 'just now';
    if (diff < 3600)   return `${Math.floor(diff/60)}m ago`;
    if (diff < 86400)  return `${Math.floor(diff/3600)}h ago`;
    if (diff < 604800) return `${Math.floor(diff/86400)}d ago`;
    return d.toLocaleDateString(undefined, { year:'numeric', month:'short', day:'2-digit' });
  }

  function renderCard(e) {
    const card = document.createElement('article');
    card.className = 'entry-card';
    card.setAttribute('role','listitem');
    card.dataset.id = e.id;

    const tags = [];
    if (e.action)   tags.push(`<span class="tag action">${escHtml(e.action)}</span>`);
    if (e.target)   tags.push(`<span class="tag target">${escHtml(e.target)}</span>`);
    if (e.category) tags.push(`<span class="tag cat">${escHtml(e.category)}</span>`);
    const attachmentCount = (e.attachments || []).length;
    if (e.image || attachmentCount) tags.push(`<span class="tag has-image">📎 ${attachmentCount || 1} file${attachmentCount > 1 ? 's' : ''}</span>`);
    if (e.linked_task_title) tags.push(`<span class="tag">🔗 ${escHtml(e.linked_task_title)}</span>`);

    const starClass = e.starred ? 'star-icon starred' : 'star-icon';

    card.innerHTML = `
      <div class="card-top">
        <span class="status-badge ${STATUS_CLASS[e.status]}">${STATUS_ICONS[e.status]} ${e.status}</span>
        <button class="${starClass}" data-id="${e.id}" aria-label="Toggle star" title="Star">★</button>
      </div>
      <div class="task">${escHtml(e.task)}</div>
      ${tags.length ? `<div class="entry-meta">${tags.join('')}</div>` : ''}
      <div class="entry-date">
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
        ${timeAgo(e.created_at)}
      </div>
      ${e.display_name || e.username ? `<div class="entry-date">${escHtml(e.display_name || e.username)}</div>` : ''}
      ${e.image ? `<div class="entry-thumb"><img src="${escHtml((Settings.load().apiUrl||'/backend').replace(/\/$/,'') + '/' + e.image)}" alt="proof" loading="lazy" /></div>` : ''}
    `;

    // Star button (don't open detail)
    card.querySelector('.star-icon').addEventListener('click', async ev => {
      ev.stopPropagation();
      try {
        const d = await API.star(e.id);
        e.starred = d.starred;
        const btn = card.querySelector('.star-icon');
        btn.classList.toggle('starred', d.starred);
        Charts.load();
      } catch(err) { toast(err.message, 'error'); }
    });

    card.addEventListener('click', () => Detail.show(e.id));
    return card;
  }

  function updateStats(total) {
    $('stat-total').textContent = total;
  }

  function renderAdvancedStats(stats) {
    const taskStats = stats.tasks || {};
    $('stat-task-total').textContent = taskStats.total ?? '—';
    $('stat-task-done').textContent = taskStats.done ?? '—';
    $('stat-task-overdue').textContent = taskStats.overdue ?? '—';
    $('stat-starred').textContent = stats.starred_count ?? '—';
    $('stat-task-doing').textContent = taskStats.doing ?? '—';
    $('stat-task-todo').textContent = taskStats.todo ?? '—';
    $('stat-completion-rate').textContent = `${taskStats.completion_rate ?? 0}%`;
    $('stat-avg-hours').textContent = `${taskStats.avg_completion_hours ?? 0}h`;
    const delta = (taskStats.period_comparison?.current ?? 0) - (taskStats.period_comparison?.previous ?? 0);
    $('stat-period-delta').textContent = `${delta >= 0 ? '+' : ''}${delta}`;
    renderPerformance(taskStats.performance || []);
    renderDeadlines(taskStats.calendar || []);
    renderHero(taskStats, stats.starred_count ?? 0);
  }

  function renderPerformance(items) {
    const wrap = $('perf-list');
    wrap.innerHTML = items.length
      ? items.map(item => `
          <div class="stack-item">
            <div class="stack-item-main">
              <strong>${escHtml(item.display_name || item.username)}</strong>
              <span>${item.done_tasks}/${item.total_tasks} tasks done</span>
            </div>
            <div class="stack-item-side">${item.rate}%</div>
          </div>`).join('')
      : `<div class="stack-item"><div class="stack-item-main"><strong>No data</strong><span>Complete tasks to populate this block.</span></div></div>`;
  }

  function renderHero(taskStats, starredCount) {
    const title = $('hero-title');
    const text = $('hero-text');
    if (!title || !text) return;
    if ((taskStats.overdue ?? 0) > 0) {
      title.textContent = 'Delayed work needs attention';
      text.textContent = `${taskStats.overdue} overdue task(s) detected. Reassign, escalate or unblock them before they impact delivery.`;
      return;
    }
    if ((taskStats.completion_rate ?? 0) >= 70) {
      title.textContent = 'Execution quality is trending well';
      text.textContent = `Completion rate is at ${taskStats.completion_rate}%. Keep pushing on deadlines and preserve momentum.`;
      return;
    }
    title.textContent = 'Focus on high impact execution';
    text.textContent = `You currently have ${starredCount} important log(s) and ${taskStats.doing ?? 0} task(s) in progress.`;
  }

  function renderDeadlines(items) {
    const wrap = $('calendar-deadlines');
    wrap.innerHTML = items.filter(item => item.deadline).slice(0, 8).map(item => `
      <div class="stack-item">
        <div class="stack-item-main">
          <strong>${escHtml(item.title)}</strong>
          <span>${escHtml(item.status)} • ${escHtml(item.priority)}</span>
        </div>
        <div class="stack-item-side">${escHtml(item.deadline)}</div>
      </div>`).join('') || `<div class="stack-item"><div class="stack-item-main"><strong>No deadlines</strong><span>Tasks with deadlines will appear here.</span></div></div>`;
  }

  async function loadEntries(reset = false) {
    if (loading) return;
    loading = true;
    if (reset) { page = 1; listEl.innerHTML = '<div class="loader"><div class="spinner"></div></div>'; moreBtn.classList.add('hidden'); }
    const s = Settings.load();
    const p = { page, limit: s.perPage, sort: filters.sort };
    if (filters.search)   p.search    = filters.search;
    if (filters.status)   p.status    = filters.status;
    if (filters.category) p.category  = filters.category;
    if (filters.starred)  p.starred   = '1';
    if (filters.dateFrom) p.date_from = filters.dateFrom;
    if (filters.dateTo)   p.date_to   = filters.dateTo;
    try {
      const data = await API.list(p);
      total = data.total;
      AppState.recentEntries = reset ? data.entries.slice() : AppState.recentEntries.concat(data.entries);
      populateLinkedEntryOptions(AppState.recentEntries);
      if (reset) { listEl.innerHTML = ''; updateStats(total); }
      if (!data.entries.length && page === 1) {
        listEl.innerHTML = `
          <div class="empty-state">
            <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
            <p>${filters.search||filters.status||filters.starred||filters.dateFrom ? 'No results. Try adjusting filters.' : 'No entries yet. Tap <strong>Add</strong> to start logging.'}</p>
          </div>`;
      } else {
        const frag = document.createDocumentFragment();
        data.entries.forEach(e => frag.appendChild(renderCard(e)));
        listEl.appendChild(frag);
      }
      const loaded = (page-1)*s.perPage + data.entries.length;
      moreBtn.classList.toggle('hidden', loaded >= total);
    } catch(err) {
      listEl.innerHTML = `<div class="empty-state"><p style="color:var(--danger)">Error: ${escHtml(err.message)}</p></div>`;
    }
    loading = false;
  }

  function populateLinkedEntryOptions(entries) {
    const select = $('task-linked-entry');
    if (!select) return;
    const current = select.value;
    const opts = ['<option value="">No linked log</option>'].concat(
      entries.slice(0, 40).map(e => `<option value="${e.id}">${escHtml(e.task.slice(0, 80))}</option>`)
    );
    select.innerHTML = opts.join('');
    if ([...select.options].some(o => o.value === current)) select.value = current;
  }

  function updateFilterDot() {
    const active = !!(filters.status || filters.starred || filters.category || filters.dateFrom || filters.dateTo || filters.sort !== 'desc');
    $('filter-active-dot').classList.toggle('hidden', !active);
  }

  function init() {
    if (inited) return;
    inited = true;

    // Search
    $('search-input').addEventListener('input', e => {
      clearTimeout(timer);
      timer = setTimeout(() => { filters.search = e.target.value.trim(); loadEntries(true); updateFilterDot(); }, 380);
    });

    // Status chips
    $('chip-row').addEventListener('click', e => {
      const chip = e.target.closest('.chip'); if(!chip) return;
      document.querySelectorAll('#chip-row .chip').forEach(c => c.classList.remove('active'));
      chip.classList.add('active');
      if ('starred' in chip.dataset) {
        filters.starred = chip.classList.contains('active') ? true : false;
        filters.status  = '';
        // Toggle behavior: if it was already active-starred, deactivate
        // The click already toggled active so check the state
        // On first click it's active → starred true; click again → chip loses active manually
      } else {
        filters.status  = chip.dataset.status || '';
        filters.starred = false;
      }
      loadEntries(true); updateFilterDot();
    });

    // Starred chip toggle fix — needs manual toggling
    const starChip = document.querySelector('.chip-star');
    if (starChip) {
      starChip.addEventListener('click', () => {
        const wasActive = filters.starred;
        document.querySelectorAll('#chip-row .chip').forEach(c => c.classList.remove('active'));
        if (!wasActive) { starChip.classList.add('active'); filters.starred = true; filters.status = ''; }
        else            { document.querySelector('.chip[data-status=""]').classList.add('active'); filters.starred = false; }
        loadEntries(true); updateFilterDot();
      });
    }

    // Filter toggle
    $('filter-toggle').addEventListener('click', () => $('adv-filters').classList.toggle('hidden'));

    // Advanced filters
    $('filter-from').addEventListener('change',     e => { filters.dateFrom = e.target.value; loadEntries(true); updateFilterDot(); });
    $('filter-to').addEventListener('change',       e => { filters.dateTo   = e.target.value; loadEntries(true); updateFilterDot(); });
    $('filter-category').addEventListener('input',  e => {
      clearTimeout(timer);
      timer = setTimeout(() => { filters.category = e.target.value.trim(); loadEntries(true); updateFilterDot(); }, 380);
    });
    $('filter-sort').addEventListener('change',     e => { filters.sort = e.target.value; loadEntries(true); updateFilterDot(); });

    // Clear filters
    $('btn-clear-filters').addEventListener('click', () => {
      filters.search = ''; filters.status = ''; filters.starred = false;
      filters.category = ''; filters.dateFrom = ''; filters.dateTo = ''; filters.sort = 'desc';
      $('search-input').value = ''; $('filter-from').value = ''; $('filter-to').value = '';
      $('filter-category').value = ''; $('filter-sort').value = 'desc';
      document.querySelectorAll('#chip-row .chip').forEach(c => c.classList.remove('active'));
      document.querySelector('.chip[data-status=""]').classList.add('active');
      $('filter-active-dot').classList.add('hidden');
      loadEntries(true);
    });

    // Export CSV
    $('btn-export-csv').addEventListener('click', () => {
      window.open(API.exportUrl(filters, 'logs', 'csv'), '_blank');
    });

    $('btn-export-excel')?.addEventListener('click', () => {
      window.open(API.exportUrl(filters, 'logs', 'excel'), '_blank');
    });

    $('btn-export-pdf')?.addEventListener('click', () => {
      window.open(API.exportUrl(filters, 'logs', 'pdf'), '_blank');
    });

    // Print report
    $('btn-print').addEventListener('click', () => PrintReport.run(filters));

    // Load more
    moreBtn.addEventListener('click', () => { page++; loadEntries(); });
  }

  function refresh() { loadEntries(true); }

  // Called when an entry is edited/deleted — refreshes list and chart
  function softRefresh() { loadEntries(true); Charts.load(); }

  // Populate category datalist
  function populateCatList(cats) {
    ['category-list','cat-filter-list'].forEach(id => {
      const dl = $(id); if(!dl) return;
      dl.innerHTML = cats.map(c => `<option value="${escHtml(c.category)}">`).join('');
    });
  }

  return { init, refresh, softRefresh, populateCatList, renderAdvancedStats, filters, timeAgo };
})();

/* ═══════════════════════════════════════════════════════════════
   DETAIL VIEW
   ═══════════════════════════════════════════════════════════════ */
const Detail = (() => {
  const contentEl = $('detail-content');
  const apiBase   = () => (Settings.load().apiUrl || '/backend').replace(/\/$/,'');

  const STATUS_COLORS = { done:'var(--success)', pending:'#f39c12', escalated:'var(--danger)' };
  const STATUS_ICONS  = { done:'✅', pending:'⏳', escalated:'🚨' };

  function fmtDate(ts) {
    return new Date(ts.replace(' ','T')+'Z').toLocaleString(undefined, {
      weekday:'long', year:'numeric', month:'long', day:'numeric', hour:'2-digit', minute:'2-digit'
    });
  }

  async function show(id) {
    Router.go('detail', true);
    document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
    contentEl.innerHTML = '<div class="loader"><div class="spinner"></div></div>';
    try {
      const e    = await API.get(id);
      const base = apiBase();
      const tags = [];
      if (e.action)   tags.push(`<span class="tag action">${escHtml(e.action)}</span>`);
      if (e.target)   tags.push(`<span class="tag target">${escHtml(e.target)}</span>`);
      if (e.category) tags.push(`<span class="tag cat">${escHtml(e.category)}</span>`);
      if (e.linked_task_title) tags.push(`<span class="tag">🔗 ${escHtml(e.linked_task_title)}</span>`);

      contentEl.innerHTML = `
        <div class="detail-card">
          <div class="detail-card-header">
            <span class="status-badge status-${e.status}" style="font-size:.85rem;">${STATUS_ICONS[e.status]} ${e.status}</span>
            <button class="star-toggle detail-star" id="detail-star-btn" data-id="${e.id}" title="Star" aria-label="Toggle star" style="color:${e.starred?'#f4c542':'var(--text-dim)'}">★</button>
          </div>
          <div class="detail-task">${escHtml(e.task)}</div>
          ${tags.length ? `<div class="detail-meta">${tags.join('')}</div>` : ''}
          ${e.display_name || e.username ? `<div class="detail-note-label">Owner</div><div class="detail-note">${escHtml(e.display_name || e.username)}</div>` : ''}
          ${e.note ? `<div class="detail-note-label">Notes</div><div class="detail-note">${escHtml(e.note)}</div>` : ''}
          ${e.image ? `<div class="detail-image"><img src="${escHtml(base+'/'+e.image)}" alt="Proof image" id="detail-img" /></div>` : ''}
          ${(e.attachments || []).length ? `<div class="detail-note-label">Attachments</div><div class="attachment-list">${
            e.attachments.map((att, index) => `
              <div class="attachment-card">
                <div class="attachment-head">
                  <div>
                    <div class="attachment-name">${fileIcon(att)} ${escHtml(att.original_name)}</div>
                    <div class="attachment-meta">${escHtml(att.file_ext.toUpperCase())} • ${bytesLabel(att.file_size)}</div>
                  </div>
                </div>
                <div class="attachment-actions">
                  ${att.is_pdf || att.mime_type === 'application/pdf'
                    ? `<button type="button" class="btn btn-ghost" data-pdf-url="${escHtml(base+'/'+att.stored_path)}" data-pdf-name="${escHtml(att.original_name)}">Open</button>`
                    : (att.is_spreadsheet || ['xls','xlsx','csv'].includes(String(att.file_ext || '').toLowerCase()))
                      ? `<button type="button" class="btn btn-ghost" data-sheet-url="${escHtml(base+'/'+att.stored_path)}" data-sheet-name="${escHtml(att.original_name)}">Open</button>`
                    : `<a class="btn btn-ghost" href="${escHtml(base+'/'+att.stored_path)}" target="_blank" rel="noopener">Open</a>`
                  }
                  <a class="btn btn-ghost" href="${escHtml(base+'/'+att.stored_path)}" download="${escHtml(att.original_name)}">Download</a>
                  ${isEditableDocument(att) ? `<button type="button" class="btn btn-ghost detail-edit-att-btn" data-index="${index}">Edit in App</button>` : ''}
                </div>
                ${attachmentPreviewHtml(att, base)}
              </div>
            `).join('')
          }</div>` : ''}
          <div class="detail-timestamp">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
            ${fmtDate(e.created_at)}
          </div>
        </div>
        <div class="detail-actions">
          <button class="btn btn-ghost" id="detail-edit" style="flex:1;justify-content:center">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
            Edit
          </button>
          <button class="btn btn-ghost" id="detail-share" style="flex:1;justify-content:center">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/></svg>
            Share
          </button>
          <button class="btn btn-danger" id="detail-delete" style="flex:1;justify-content:center">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4h6v2"/></svg>
            Delete
          </button>
        </div>`;

      // Image lightbox
      const img = $('detail-img'); if(img) img.addEventListener('click', () => Lightbox.open(img.src));

      // Star
      $('detail-star-btn').addEventListener('click', async () => {
        try {
          const d = await API.star(e.id);
          e.starred = d.starred;
          $('detail-star-btn').style.color = d.starred ? '#f4c542' : 'var(--text-dim)';
          Charts.load();
        } catch(err) { toast(err.message,'error'); }
      });

      // Edit
      $('detail-edit').addEventListener('click', () => EditPanel.open(e));

      contentEl.querySelectorAll('.detail-edit-att-btn').forEach(btn => btn.addEventListener('click', async ev => {
        ev.stopPropagation();
        const index = parseInt(btn.dataset.index, 10);
        const attachment = e.attachments[index];
        try {
          await DocumentStudio.openExisting({
            attachment,
            onSave: async file => {
              const uploaded = await API.upload(file);
              const attachments = e.attachments.map((att, idx) => idx === index ? uploaded.file : att);
              await API.edit({
                id: e.id,
                task: e.task,
                action: e.action || '',
                target: e.target || '',
                note: e.note || '',
                status: e.status,
                category: e.category || '',
                linked_task_id: e.linked_task_id,
                attachments,
              });
              await show(e.id);
              Dashboard.softRefresh();
            },
          });
        } catch (err) {
          toast(err.message, 'error');
        }
      }));

      // Share
      $('detail-share').addEventListener('click', async () => {
        const txt = `[WorkLog Pro]\n${e.task}\nStatus: ${e.status} | Action: ${e.action||'—'} | Target: ${e.target||'—'}\n${e.created_at}`;
        try {
          if (navigator.share) await navigator.share({ title:'WorkLog Entry', text:txt });
          else { await navigator.clipboard.writeText(txt); toast('Copied to clipboard','success'); }
        } catch {}
      });

      // Delete
      $('detail-delete').addEventListener('click', async () => {
        if (!confirm('Delete this entry? This cannot be undone.')) return;
        try {
          await API.del(e.id);
          toast('Entry deleted','success');
          Dashboard.softRefresh(); Router.go('dashboard');
        } catch(err) { toast('Delete failed: '+err.message,'error'); }
      });

    } catch(err) {
      contentEl.innerHTML = `<p style="color:var(--danger);text-align:center;padding:2rem">Error: ${escHtml(err.message)}</p>`;
    }
  }

  return { show };
})();

/* ═══════════════════════════════════════════════════════════════
   EDIT PANEL (bottom sheet)
   ═══════════════════════════════════════════════════════════════ */
const EditPanel = (() => {
  const panel    = $('edit-panel');
  const backdrop = $('edit-backdrop');
  let pendingFiles = [];
  let removeImg   = false;
  let currentAttachments = [];
  let replaceAttachmentIndex = null;
  let currentLegacyImage = '';

  function open(entry) {
    // Populate fields
    $('ef-id').value       = entry.id;
    $('ef-task').value     = entry.task     || '';
    $('ef-action').value   = entry.action   || '';
    $('ef-target').value   = entry.target   || '';
    $('ef-note').value     = entry.note     || '';
    $('ef-status').value   = entry.status   || 'done';
    $('ef-category').value = entry.category || '';
    $('ef-starred').value  = entry.starred ? '1' : '0';
    $('edit-star-btn').classList.toggle('active', !!entry.starred);
    pendingFiles = []; removeImg = false; replaceAttachmentIndex = null; currentLegacyImage = entry.image || '';
    currentAttachments = [...(entry.attachments || [])];
    $('ef-upload-preview').innerHTML = '';
    $('ef-upload-label').textContent = 'Upload files';
    $('ef-image').value = '';

    const imgWrap = $('ef-existing-image');
    const apiBase = (Settings.load().apiUrl || '/backend').replace(/\/$/,'');
    renderCurrentAttachments(apiBase, currentLegacyImage);

    panel.classList.remove('hidden'); backdrop.classList.remove('hidden');
    document.body.style.overflow = 'hidden';
    setTimeout(() => panel.classList.add('open'), 10);
  }

  function renderCurrentAttachments(apiBase, legacyImage = currentLegacyImage) {
    const imgWrap = $('ef-existing-image');
    const parts = [];
    if (legacyImage && !removeImg) {
      parts.push(`
        <div class="attachment-card">
          <div class="attachment-head">
            <div>
              <div class="attachment-name">🖼️ Legacy image</div>
              <div class="attachment-meta">Existing proof image</div>
            </div>
            <button type="button" class="btn btn-danger legacy-remove-btn">Remove</button>
          </div>
          <div class="attachment-preview"><img src="${escHtml(apiBase+'/'+legacyImage)}" alt="current" /></div>
        </div>`);
    }
    parts.push(...currentAttachments.map((att, index) => `
      <div class="attachment-card" data-index="${index}">
        <div class="attachment-head">
          <div>
            <div class="attachment-name">${fileIcon(att)} ${escHtml(att.original_name)}</div>
            <div class="attachment-meta">${escHtml((att.file_ext || '').toUpperCase())} • ${bytesLabel(att.file_size)}</div>
          </div>
        </div>
        <div class="attachment-actions">
          <button type="button" class="btn btn-ghost rename-att-btn" data-index="${index}">Rename</button>
          <button type="button" class="btn btn-ghost replace-att-btn" data-index="${index}">Replace</button>
          ${isEditableDocument(att) ? `<button type="button" class="btn btn-ghost studio-att-btn" data-index="${index}">Edit in App</button>` : ''}
          <button type="button" class="btn btn-danger remove-att-btn" data-index="${index}">Remove</button>
          ${(att.stored_path || att.path)
            ? ((att.is_pdf || att.mime_type === 'application/pdf')
              ? `<button type="button" class="btn btn-ghost" data-pdf-url="${escHtml(attachmentHref(att, apiBase))}" data-pdf-name="${escHtml(att.original_name)}">Open</button>`
              : ((att.is_spreadsheet || ['xls','xlsx','csv'].includes(String(att.file_ext || '').toLowerCase()))
                ? `<button type="button" class="btn btn-ghost" data-sheet-url="${escHtml(attachmentHref(att, apiBase))}" data-sheet-name="${escHtml(att.original_name)}">Open</button>`
                : `<a class="btn btn-ghost" href="${escHtml(apiBase+'/'+(att.stored_path || att.path))}" target="_blank" rel="noopener">Open</a>`))
            : ''}
          ${(att.stored_path || att.path) ? `<a class="btn btn-ghost" href="${escHtml(apiBase+'/'+(att.stored_path || att.path))}" download="${escHtml(att.original_name)}">Download</a>` : ''}
        </div>
        ${(att.stored_path || att.path) ? attachmentPreviewHtml(att, apiBase) : `<div class="attachment-preview"><div class="attachment-inline-note">Draft document ready. It will be uploaded when you save the entry.</div></div>`}
      </div>
    `));
    imgWrap.innerHTML = parts.join('');
    imgWrap.querySelector('.legacy-remove-btn')?.addEventListener('click', () => {
      removeImg = true;
      renderCurrentAttachments(apiBase, legacyImage);
    });
    imgWrap.querySelectorAll('.remove-att-btn').forEach(btn => btn.addEventListener('click', () => {
      const idx = parseInt(btn.dataset.index, 10);
      currentAttachments.splice(idx, 1);
      renderCurrentAttachments(apiBase, legacyImage);
    }));
    imgWrap.querySelectorAll('.rename-att-btn').forEach(btn => btn.addEventListener('click', () => {
      const idx = parseInt(btn.dataset.index, 10);
      const cur = currentAttachments[idx];
      const next = prompt('Rename attachment', cur.original_name);
      if (!next) return;
      currentAttachments[idx] = { ...cur, original_name: next.trim() || cur.original_name };
      renderCurrentAttachments(apiBase, legacyImage);
    }));
    imgWrap.querySelectorAll('.replace-att-btn').forEach(btn => btn.addEventListener('click', () => {
      replaceAttachmentIndex = parseInt(btn.dataset.index, 10);
      $('ef-image').click();
    }));
    imgWrap.querySelectorAll('.studio-att-btn').forEach(btn => btn.addEventListener('click', async () => {
      const index = parseInt(btn.dataset.index, 10);
      const attachment = currentAttachments[index];
      try {
        await DocumentStudio.openExisting({
          attachment,
          onSave: async file => {
            currentAttachments[index] = buildDraftAttachment(file);
            renderCurrentAttachments(apiBase, legacyImage);
          },
        });
      } catch (err) {
        toast(err.message, 'error');
      }
    }));
  }

  function close() {
    panel.classList.remove('open');
    backdrop.classList.remove('hidden');
    setTimeout(() => { panel.classList.add('hidden'); backdrop.classList.add('hidden'); document.body.style.overflow=''; }, 280);
  }

  // Star toggle
  $('edit-star-btn').addEventListener('click', () => {
    const cur = $('ef-starred').value === '1';
    $('ef-starred').value = cur ? '0' : '1';
    $('edit-star-btn').classList.toggle('active', !cur);
  });

  // File preview
  $('ef-image').addEventListener('change', async () => {
    const files = Array.from($('ef-image').files || []);
    if (!files.length) return;
    if (replaceAttachmentIndex !== null) {
      const [file] = files;
      const current = currentAttachments[replaceAttachmentIndex];
      if (!file || !current) {
        replaceAttachmentIndex = null;
        $('ef-image').value = '';
        return;
      }
      const apiBase = (Settings.load().apiUrl || '/backend').replace(/\/$/,'');
      try {
        currentAttachments[replaceAttachmentIndex] = buildDraftAttachment(file);
        toast('Attachment replaced', 'success');
        renderCurrentAttachments(apiBase, currentLegacyImage);
      } catch (err) {
        toast('Replace failed: ' + err.message, 'error');
      }
      replaceAttachmentIndex = null;
      $('ef-image').value = '';
      $('ef-upload-label').textContent = 'Upload files';
      $('ef-upload-preview').innerHTML = '';
      return;
    }
    pendingFiles = files;
    $('ef-upload-label').textContent = `${files.length} file(s) selected`;
    $('ef-upload-preview').innerHTML = files.map(f => `<div class="attachment-card"><div class="attachment-name">${fileIcon({ file_ext: f.name.split('.').pop(), mime_type: f.type })} ${escHtml(f.name)}</div><div class="attachment-meta">${bytesLabel(f.size)}</div></div>`).join('');
  });

  // Form submit
  $('edit-form').addEventListener('submit', async e => {
    e.preventDefault();
    const id   = parseInt($('ef-id').value, 10);
    const task = $('ef-task').value.trim();
    const errEl = $('err-ef-task');
    if (!task) { if(errEl) errEl.textContent='Task is required'; return; }
    if(errEl) errEl.textContent = '';

    const btn = $('edit-save-btn');
    btn.disabled = true; btn.textContent = 'Saving…';

    try {
      let imageField = undefined;
      if (removeImg) {
        imageField = '';  // tells backend to delete it
      }
      const uploadedAttachments = [];
      const normalizedCurrentAttachments = [];
      for (const attachment of currentAttachments) {
        if (attachment.draftFile) {
          const up = await API.upload(attachment.draftFile);
          normalizedCurrentAttachments.push(up.file);
        } else {
          normalizedCurrentAttachments.push(attachment);
        }
      }
      for (const file of pendingFiles) {
        const up = await API.upload(file);
        uploadedAttachments.push(up.file);
      }

      const body = {
        id,
        task,
        action:   $('ef-action').value.trim(),
        target:   $('ef-target').value.trim(),
        note:     $('ef-note').value.trim(),
        status:   $('ef-status').value,
        category: $('ef-category').value.trim(),
        starred:  $('ef-starred').value === '1' ? 1 : 0,
        attachments: [...normalizedCurrentAttachments, ...uploadedAttachments],
      };
      if (imageField !== undefined) body.image = imageField;

      await API.edit(body);
      toast('Entry updated!', 'success');
      close();
      // Reload the detail view and dashboard
      Detail.show(id);
      Dashboard.softRefresh();
    } catch(err) { toast('Save failed: '+err.message, 'error'); }

    btn.disabled = false;
    btn.innerHTML = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg> Save Changes`;
  });

  $('edit-close').addEventListener('click', close);
  $('edit-cancel').addEventListener('click', close);
  backdrop.addEventListener('click', close);
  document.addEventListener('keydown', e => { if(e.key==='Escape') close(); });
  $('btn-edit-create-document')?.addEventListener('click', async () => {
    await DocumentStudio.openCreate({
      type: 'xlsx',
      name: 'new-document.xlsx',
      onSave: async file => {
        pendingFiles.push(file);
        $('ef-upload-label').textContent = `${pendingFiles.length} file(s) selected`;
        $('ef-upload-preview').innerHTML = pendingFiles.map(f => `<div class="attachment-card"><div class="attachment-name">${fileIcon(buildDraftAttachment(f))} ${escHtml(f.name)}</div><div class="attachment-meta">${bytesLabel(f.size)}</div></div>`).join('');
      },
    });
  });

  return { open, close };
})();

/* ═══════════════════════════════════════════════════════════════
   ADD FORM
   ═══════════════════════════════════════════════════════════════ */
const AddForm = (() => {
  const form       = $('add-form');
  const submitBtn  = $('btn-submit');
  const resetBtn   = $('btn-reset');
  const zone       = $('upload-zone');
  const fileInput  = $('f-image');
  const preview    = $('upload-preview');
  const uplLabel   = $('upload-label');
  const starBtn    = $('add-star-btn');
  let pendingFiles  = [];

  function showErr(f, m) { const el=$(`err-${f}`), inp=$(`f-${f}`); if(el)el.textContent=m; if(inp)inp.classList.toggle('invalid',!!m); }
  function clearErrs() { ['task','image'].forEach(f=>showErr(f,'')); }

  function validate() {
    clearErrs(); let ok=true;
    const t = $('f-task').value.trim();
    if (!t) { showErr('task','Task is required.'); ok=false; }
    else if (t.length>500) { showErr('task','Max 500 chars.'); ok=false; }
    return ok;
  }

  function resetForm() {
    form.reset(); clearErrs(); pendingFiles=[]; preview.innerHTML='';
    uplLabel.textContent='Tap to select or drop files'; zone.style.borderColor='';
    $('f-starred').value='0'; starBtn.classList.remove('active');
    if ($('f-linked-task')) $('f-linked-task').value = '';
  }

  function previewFiles(files) {
    if (!files.length) return;
    pendingFiles = files;
    uplLabel.textContent = `${files.length} file(s) selected`;
    zone.style.borderColor='var(--accent)';
    preview.innerHTML = files.map(f => `<div class="attachment-card"><div class="attachment-name">${fileIcon({ file_ext: f.name.split('.').pop(), mime_type: f.type })} ${escHtml(f.name)}</div><div class="attachment-meta">${bytesLabel(f.size)}</div></div>`).join('');
    showErr('image','');
  }

  starBtn.addEventListener('click', () => {
    const cur = $('f-starred').value === '1';
    $('f-starred').value = cur ? '0' : '1';
    starBtn.classList.toggle('active', !cur);
  });

  zone.addEventListener('dragover', e => { e.preventDefault(); zone.classList.add('dragover'); });
  zone.addEventListener('dragleave', () => zone.classList.remove('dragover'));
  zone.addEventListener('drop', e => { e.preventDefault(); zone.classList.remove('dragover'); const files=Array.from(e.dataTransfer?.files || []); if(files.length)previewFiles(files); });
  fileInput.addEventListener('change', () => previewFiles(Array.from(fileInput.files || [])));
  $('btn-create-document')?.addEventListener('click', async () => {
    await DocumentStudio.openCreate({
      type: 'xlsx',
      name: 'new-document.xlsx',
      onSave: async file => {
        previewFiles([...pendingFiles, file]);
      },
    });
  });

  form.addEventListener('submit', async e => {
    e.preventDefault();
    if (!validate()) return;
    submitBtn.disabled=true; submitBtn.textContent='Saving…';
    try {
      const attachments = [];
      for (const file of pendingFiles) {
        const up = await API.upload(file);
        attachments.push(up.file);
      }
      const body = {
        task:     $('f-task').value.trim(),
        action:   $('f-action').value.trim(),
        target:   $('f-target').value.trim(),
        note:     $('f-note').value.trim(),
        status:   $('f-status').value,
        category: $('f-category').value.trim(),
        starred:  $('f-starred').value === '1' ? 1 : 0,
        linked_task_id: $('f-linked-task')?.value ? parseInt($('f-linked-task').value, 10) : null,
        attachments,
      };
      await API.add(body);
      toast('Entry saved!','success');
      resetForm(); Dashboard.softRefresh(); Router.go('dashboard');
    } catch(err) { toast('Failed: '+err.message,'error'); }
    submitBtn.disabled=false;
    submitBtn.innerHTML=`<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg> Save Entry`;
  });

  resetBtn.addEventListener('click', resetForm);
  return {};
})();

/* ═══════════════════════════════════════════════════════════════
   PRINT REPORT
   ═══════════════════════════════════════════════════════════════ */
const PrintReport = (() => {
  async function run(filters) {
    try {
      // Fetch up to 200 entries for print
      const p = { page:1, limit:200, sort: filters.sort };
      if (filters.search)   p.search    = filters.search;
      if (filters.status)   p.status    = filters.status;
      if (filters.category) p.category  = filters.category;
      if (filters.starred)  p.starred   = '1';
      if (filters.dateFrom) p.date_from = filters.dateFrom;
      if (filters.dateTo)   p.date_to   = filters.dateTo;
      const data = await API.list(p);
      const user = $('topbar-user').textContent;
      const now  = new Date().toLocaleDateString(undefined, { year:'numeric', month:'long', day:'numeric' });

      const rows = data.entries.map(e => `
        <tr>
          <td>${escHtml(e.task)}</td>
          <td><span class="ps-${e.status}">${e.status}</span></td>
          <td>${escHtml(e.action||'')}</td>
          <td>${escHtml(e.target||'')}</td>
          <td>${escHtml(e.category||'')}</td>
          <td>${escHtml(e.note||'')}</td>
          <td>${new Date(e.created_at.replace(' ','T')+'Z').toLocaleDateString()}</td>
        </tr>`).join('');

      const html = `
        <div class="pr-header">
          <h1>WorkLog Pro — Activity Report</h1>
          <p>User: <strong>${escHtml(user)}</strong> &nbsp;|&nbsp; Generated: <strong>${now}</strong>
          ${filters.dateFrom || filters.dateTo ? `&nbsp;|&nbsp; Period: ${escHtml(filters.dateFrom||'start')} → ${escHtml(filters.dateTo||'now')}` : ''}
          ${filters.status ? `&nbsp;|&nbsp; Status: ${escHtml(filters.status)}` : ''}
          </p>
          <p>Total entries shown: <strong>${data.total}</strong></p>
        </div>
        <table class="pr-table">
          <thead><tr><th>Task</th><th>Status</th><th>Action</th><th>Target</th><th>Category</th><th>Notes</th><th>Date</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>`;

      $('print-content').innerHTML = html;
      window.print();
    } catch(err) { toast('Print failed: '+err.message, 'error'); }
  }
  return { run };
})();

/* ═══════════════════════════════════════════════════════════════
   SETTINGS PAGE
   ═══════════════════════════════════════════════════════════════ */
const SettingsPage = (() => {
  function load() {
    const s = Settings.load();
    $('s-api-url').value  = s.apiUrl;
    $('s-per-page').value = s.perPage;
    const createForm = $('create-user-form');
    if (createForm) createForm.style.display = AppState.currentUser?.role === 'admin' ? '' : 'none';
    NotificationsCenter.renderPermissionState();
    loadRegistrationSetting();
    loadUsers();
  }

  $('btn-save-settings').addEventListener('click', () => {
    Settings.save({ apiUrl: $('s-api-url').value.trim(), perPage: parseInt($('s-per-page').value,10)||20 });
    toast('Settings saved','success');
    Dashboard.refresh();
  });

  $('btn-change-pwd').addEventListener('click', async () => {
    const cur = $('s-cur-pwd').value, np = $('s-new-pwd').value, np2 = $('s-new-pwd2').value;
    const errEl = $('s-pwd-error'); errEl.textContent='';
    if (!cur) { errEl.textContent='Current password required'; return; }
    if (np.length < 8) { errEl.textContent='New password min 8 chars'; return; }
    if (np !== np2) { errEl.textContent='Passwords do not match'; return; }
    const btn = $('btn-change-pwd');
    btn.disabled=true; btn.textContent='Updating…';
    try {
      await API.changePassword(cur, np);
      toast('Password changed!','success');
      $('s-cur-pwd').value=''; $('s-new-pwd').value=''; $('s-new-pwd2').value='';
    } catch(err) { errEl.textContent = err.message; }
    btn.disabled=false; btn.textContent='Change Password';
  });

  $('btn-enable-notifications')?.addEventListener('click', async () => {
    const result = await NotificationsCenter.requestPermission();
    toast(result === 'granted' ? 'Notifications enabled' : `Notification permission: ${result}`, result === 'granted' ? 'success' : 'info');
    NotificationsCenter.renderPermissionState();
  });

  async function loadUsers() {
    const wrap = $('settings-users');
    if (!wrap) return;
    try {
      const data = await API.usersList();
      AppState.users = data.users || [];
      TaskBoard.populateUsers(AppState.users);
      wrap.innerHTML = AppState.users.map(user => `
        <div class="stack-item">
          <div class="stack-item-main">
            <strong>${escHtml(user.display_name || user.username)}</strong>
            <span>${escHtml(user.username)} • ${escHtml(user.role)}</span>
          </div>
          <div class="stack-item-side">${escHtml(user.email || '')}</div>
        </div>
      `).join('') || `<div class="stack-item"><div class="stack-item-main"><strong>No users</strong><span>Create the first team member below.</span></div></div>`;
    } catch (err) {
      wrap.innerHTML = `<div class="stack-item"><div class="stack-item-main"><strong>Error</strong><span>${escHtml(err.message)}</span></div></div>`;
    }
  }

  $('create-user-form')?.addEventListener('submit', async e => {
    e.preventDefault();
    const errEl = $('su-error');
    errEl.textContent = '';
    const username = $('su-username').value.trim();
    const password = $('su-password').value;
    if (username.length < 3) { errEl.textContent = 'Username too short'; return; }
    if (password.length < 8) { errEl.textContent = 'Password must be at least 8 characters'; return; }
    const btn = $('btn-create-user');
    btn.disabled = true;
    btn.textContent = 'Creating…';
    try {
      await API.register(username, password, {
        role: $('su-role').value,
        display_name: $('su-display').value.trim(),
      });
      $('create-user-form').reset();
      toast('User created', 'success');
      await loadUsers();
    } catch (err) {
      errEl.textContent = err.message;
    }
    btn.disabled = false;
    btn.textContent = 'Create User';
  });

  async function loadRegistrationSetting() {
    const toggle = $('s-allow-register');
    const text = $('register-state-text');
    if (!toggle || !text) return;
    if (AppState.currentUser?.role !== 'admin') {
      toggle.disabled = true;
      text.textContent = 'Only admins can change this setting.';
      return;
    }
    try {
      const data = await API.settingsGet();
      toggle.checked = !!data.allow_self_register;
      AppState.registerEnabled = !!data.allow_self_register;
      Auth.syncRegisterVisibility();
      text.textContent = toggle.checked ? 'Public registration is enabled.' : 'Public registration is disabled.';
    } catch (err) {
      text.textContent = err.message;
    }
  }

  $('s-allow-register')?.addEventListener('change', async e => {
    const toggle = e.currentTarget;
    const text = $('register-state-text');
    try {
      await API.settingsUpdate({ allow_self_register: !!toggle.checked });
      AppState.registerEnabled = !!toggle.checked;
      Auth.syncRegisterVisibility();
      text.textContent = toggle.checked ? 'Public registration is enabled.' : 'Public registration is disabled.';
      toast('Registration setting updated', 'success');
    } catch (err) {
      toggle.checked = !toggle.checked;
      text.textContent = err.message;
      toast(err.message, 'error');
    }
  });

  return { load };
})();

/* ═══════════════════════════════════════════════════════════════
   NOTIFICATIONS
   ═══════════════════════════════════════════════════════════════ */
const NotificationsCenter = (() => {
  const panel = $('notif-panel');
  const backdrop = $('notif-backdrop');
  let currentItems = [];
  let poller = null;

  function permissionState() {
    if (!('Notification' in window)) return 'unsupported';
    return Notification.permission;
  }

  function renderPermissionState() {
    const stateEl = $('notification-permission-state');
    const btn = $('btn-enable-notifications');
    const state = permissionState();
    if (stateEl) {
      stateEl.textContent =
        state === 'granted' ? 'Permission granted' :
        state === 'denied' ? 'Permission denied in browser settings' :
        state === 'default' ? 'Permission not requested yet' :
        'Browser notifications unsupported';
    }
    if (btn) {
      btn.disabled = state === 'granted' || state === 'unsupported';
      btn.textContent = state === 'granted' ? 'Enabled' : 'Enable';
    }
  }

  async function requestPermission() {
    if (!('Notification' in window)) return 'unsupported';
    const result = await Notification.requestPermission();
    renderPermissionState();
    return result;
  }

  async function pushBrowserNotification(item) {
    if (permissionState() !== 'granted') return;
    const registration = await navigator.serviceWorker.getRegistration();
    if (!registration) return;
    registration.active?.postMessage({
      type: 'SHOW_NOTIFICATION',
      payload: {
        title: item.title,
        body: item.body || item.type,
        link: item.link ? `/frontend/index.html${item.link}` : '/frontend/index.html',
        tag: `worklog-notification-${item.id}`,
      },
    });
  }

  async function emitNewBrowserNotifications(items) {
    const settings = Settings.load();
    const lastSeenId = Number(settings.lastNotificationId || 0);
    const unread = items.filter(item => !item.is_read);
    const fresh = unread.filter(item => item.id > lastSeenId).sort((a, b) => a.id - b.id);
    for (const item of fresh) {
      await pushBrowserNotification(item);
    }
    const maxId = items.reduce((max, item) => Math.max(max, Number(item.id || 0)), lastSeenId);
    if (maxId !== lastSeenId) Settings.save({ lastNotificationId: maxId });
  }

  function updateBadge(count) {
    const badge = $('notif-badge');
    if (!badge) return;
    badge.textContent = count > 99 ? '99+' : String(count || 0);
    badge.classList.toggle('hidden', !count);
  }

  async function load() {
    const wrap = $('notif-list');
    if (!wrap) return;
    try {
      const data = await API.notificationsList(30);
      currentItems = data.notifications || [];
      wrap.innerHTML = currentItems.map(item => `
        <div class="stack-item notif-item ${item.is_read ? '' : 'unread'}" data-id="${item.id}">
          <div class="stack-item-main">
            <strong>${escHtml(item.title)}</strong>
            <span>${escHtml(item.body || item.type)}</span>
          </div>
          <div class="stack-item-side">${Dashboard.timeAgo(item.created_at)}</div>
        </div>
      `).join('') || `<div class="stack-item"><div class="stack-item-main"><strong>No notifications</strong><span>You're up to date.</span></div></div>`;
      updateBadge(currentItems.filter(n => !n.is_read).length);
      await emitNewBrowserNotifications(currentItems);
      wrap.querySelectorAll('.notif-item').forEach(el => {
        el.addEventListener('click', async () => {
          const id = parseInt(el.dataset.id, 10);
          try {
            await API.notificationsRead({ id });
            el.classList.remove('unread');
            await load();
          } catch {}
        });
      });
    } catch (err) {
      wrap.innerHTML = `<div class="stack-item"><div class="stack-item-main"><strong>Error</strong><span>${escHtml(err.message)}</span></div></div>`;
    }
  }

  function open() {
    panel.classList.remove('hidden');
    backdrop.classList.remove('hidden');
    setTimeout(() => panel.classList.add('open'), 10);
    load();
  }

  function close() {
    panel.classList.remove('open');
    setTimeout(() => {
      panel.classList.add('hidden');
      backdrop.classList.add('hidden');
    }, 250);
  }

  $('btn-notifications')?.addEventListener('click', open);
  $('notif-close')?.addEventListener('click', close);
  $('notif-backdrop')?.addEventListener('click', close);
  $('notif-mark-all')?.addEventListener('click', async () => {
    await API.notificationsRead({ all: true });
    await load();
  });

  function startPolling() {
    if (poller) clearInterval(poller);
    poller = setInterval(() => {
      if (!AppState.currentUser) return;
      load().catch(() => {});
    }, 30000);
  }

  return { load, updateBadge, requestPermission, renderPermissionState, startPolling };
})();

/* ═══════════════════════════════════════════════════════════════
   TASK BOARD
   ═══════════════════════════════════════════════════════════════ */
const TaskBoard = (() => {
  let inited = false;
  const filters = { search: '', status: '', priority: '', assigned_to: '', overdue: false };

  function populateUsers(users) {
    const selects = [$('task-assigned-to'), $('task-filter-user'), $('f-linked-task')];
    if ($('task-assigned-to')) {
      const value = $('task-assigned-to').value;
      $('task-assigned-to').innerHTML = '<option value="">Unassigned</option>' + users.map(u => `<option value="${u.id}">${escHtml(u.display_name || u.username)} (${escHtml(u.role)})</option>`).join('');
      $('task-assigned-to').value = value;
    }
    if ($('task-filter-user')) {
      const value = $('task-filter-user').value;
      $('task-filter-user').innerHTML = '<option value="">All users</option>' + users.map(u => `<option value="${u.id}">${escHtml(u.display_name || u.username)}</option>`).join('');
      $('task-filter-user').value = value;
    }
  }

  function populateLinkedTasks(tasks) {
    const select = $('f-linked-task');
    if (!select) return;
    const current = select.value;
    select.innerHTML = '<option value="">No linked task</option>' + tasks.slice(0, 40).map(task => `<option value="${task.id}">${escHtml(task.title)}</option>`).join('');
    if ([...select.options].some(o => o.value === current)) select.value = current;
  }

  function resetForm() {
    $('task-form').reset();
    $('task-id').value = '';
    $('task-submit').textContent = 'Save Task';
    $('task-err-title').textContent = '';
  }

  function taskCard(task) {
    const el = document.createElement('div');
    el.className = 'task-card';
    el.draggable = true;
    el.dataset.id = task.id;
    el.innerHTML = `
      <h4>${escHtml(task.title)}</h4>
      <p>${escHtml(task.description || '')}</p>
      <div class="task-meta">
        <span class="priority-badge priority-${escHtml(task.priority)}">${escHtml(task.priority)}</span>
        ${task.is_overdue ? '<span class="pill overdue">Overdue</span>' : ''}
        ${task.linked_entry_id ? '<span class="pill linked">Linked log</span>' : ''}
      </div>
      <div class="muted">${escHtml(task.assigned_name || task.assigned_username || 'Unassigned')} ${task.deadline ? '• ' + escHtml(task.deadline) : ''}</div>
      <div class="task-actions">
        <button class="btn btn-ghost task-edit">Edit</button>
        <button class="btn btn-danger task-del">Delete</button>
      </div>
    `;
    el.addEventListener('dragstart', () => { el.classList.add('dragging'); });
    el.addEventListener('dragend', () => { el.classList.remove('dragging'); });
    el.querySelector('.task-edit').addEventListener('click', ev => { ev.stopPropagation(); fillForm(task); });
    el.querySelector('.task-del').addEventListener('click', async ev => {
      ev.stopPropagation();
      if (!confirm('Delete this task?')) return;
      await API.taskDelete(task.id);
      toast('Task deleted', 'success');
      refresh();
      Charts.load();
    });
    return el;
  }

  function fillForm(task) {
    $('task-id').value = task.id;
    $('task-title').value = task.title || '';
    $('task-description').value = task.description || '';
    $('task-priority').value = task.priority || 'medium';
    $('task-status').value = task.status || 'todo';
    $('task-deadline').value = task.deadline || '';
    $('task-assigned-to').value = task.assigned_to || '';
    $('task-linked-entry').value = task.linked_entry_id || '';
    $('task-submit').textContent = 'Update Task';
    Router.go('tasks');
  }

  async function refresh() {
    const params = {};
    Object.entries(filters).forEach(([k, v]) => { if (v) params[k] = v; });
    const data = await API.tasksList(params);
    const tasks = data.tasks || [];
    populateLinkedTasks(tasks);
    renderKanban(tasks);
    renderList(tasks);
    renderCalendar(tasks);
  }

  function renderKanban(tasks) {
    ['todo', 'doing', 'done'].forEach(status => {
      const wrap = $(`kanban-${status}`);
      if (!wrap) return;
      wrap.innerHTML = '';
      tasks.filter(task => task.status === status).forEach(task => wrap.appendChild(taskCard(task)));
    });
  }

  function renderList(tasks) {
    const wrap = $('task-list');
    if (!wrap) return;
    wrap.innerHTML = '';
    if (!tasks.length) {
      wrap.innerHTML = `<div class="empty-state"><p>No tasks match these filters.</p></div>`;
      return;
    }
    tasks.forEach(task => wrap.appendChild(taskCard(task)));
  }

  function renderCalendar(tasks) {
    const wrap = $('task-calendar');
    if (!wrap) return;
    const groups = tasks.filter(t => t.deadline).reduce((acc, task) => {
      acc[task.deadline] ||= [];
      acc[task.deadline].push(task);
      return acc;
    }, {});
    wrap.innerHTML = Object.keys(groups).sort().map(date => `
      <div class="stack-item">
        <div class="stack-item-main">
          <strong>${escHtml(date)}</strong>
          <span>${groups[date].map(task => escHtml(task.title)).join(', ')}</span>
        </div>
        <div class="stack-item-side">${groups[date].length} task(s)</div>
      </div>
    `).join('') || `<div class="stack-item"><div class="stack-item-main"><strong>No deadlines</strong><span>Add deadlines to populate the calendar.</span></div></div>`;
  }

  function switchView(view) {
    AppState.taskView = view;
    document.querySelectorAll('.task-view').forEach(el => el.classList.toggle('active', el.id === `task-view-${view}`));
    document.querySelectorAll('.task-view-btn').forEach(btn => btn.classList.toggle('active', btn.dataset.view === view));
  }

  function initDnD() {
    document.querySelectorAll('.kanban-list').forEach(list => {
      list.addEventListener('dragover', e => e.preventDefault());
      list.addEventListener('drop', async e => {
        e.preventDefault();
        const card = document.querySelector('.dragging');
        if (!card) return;
        const id = parseInt(card.dataset.id, 10);
        const status = list.parentElement.dataset.status;
        await API.taskEdit({ id, status });
        toast('Task updated', 'success');
        refresh();
        Charts.load();
      });
    });
  }

  function init() {
    if (inited) return;
    inited = true;
    initDnD();
    API.usersList().then(data => {
      AppState.users = data.users || [];
      populateUsers(AppState.users);
    }).catch(() => {});

    $('task-search')?.addEventListener('input', e => { filters.search = e.target.value.trim(); refresh(); });
    $('task-filter-status')?.addEventListener('change', e => { filters.status = e.target.value; refresh(); });
    $('task-filter-priority')?.addEventListener('change', e => { filters.priority = e.target.value; refresh(); });
    $('task-filter-user')?.addEventListener('change', e => { filters.assigned_to = e.target.value; refresh(); });
    $('task-overdue-toggle')?.addEventListener('click', e => {
      filters.overdue = !filters.overdue;
      e.currentTarget.classList.toggle('active', filters.overdue);
      refresh();
    });
    document.querySelectorAll('.task-view-btn').forEach(btn => btn.addEventListener('click', () => switchView(btn.dataset.view)));

    $('task-form')?.addEventListener('submit', async e => {
      e.preventDefault();
      const title = $('task-title').value.trim();
      if (!title) { $('task-err-title').textContent = 'Title is required'; return; }
      const payload = {
        title,
        description: $('task-description').value.trim(),
        priority: $('task-priority').value,
        status: $('task-status').value,
        deadline: $('task-deadline').value || null,
        assigned_to: $('task-assigned-to').value ? parseInt($('task-assigned-to').value, 10) : null,
        linked_entry_id: $('task-linked-entry').value ? parseInt($('task-linked-entry').value, 10) : null,
      };
      const id = $('task-id').value ? parseInt($('task-id').value, 10) : null;
      if (id) payload.id = id;
      if (id) await API.taskEdit(payload);
      else await API.taskAdd(payload);
      toast(id ? 'Task updated' : 'Task created', 'success');
      resetForm();
      refresh();
      Charts.load();
    });

    $('task-reset')?.addEventListener('click', resetForm);
    $('btn-task-export-excel')?.addEventListener('click', () => window.open(API.exportUrl(filters, 'tasks', 'excel'), '_blank'));
    $('btn-task-export-pdf')?.addEventListener('click', () => window.open(API.exportUrl(filters, 'tasks', 'pdf'), '_blank'));
  }

  return { init, refresh, populateUsers };
})();

/* ═══════════════════════════════════════════════════════════════
   DOCUMENT HUB
   ═══════════════════════════════════════════════════════════════ */
const DocHub = (() => {
  let inited = false;
  let docs = [];
  let deviceFiles = [];
  let deviceDirectoryHandle = null;
  const filters = { search: '', source: '', type: '' };

  function sourceLabel(sourceType) {
    return {
      library: 'Hub Library',
      entry_attachment: 'Entry Attachment',
      entry_image: 'Entry Image',
    }[sourceType] || sourceType;
  }

  function fileTypeMatch(doc) {
    if (!filters.type) return true;
    if (filters.type === 'image') return !!doc.is_image;
    return String(doc.file_ext || '').toLowerCase() === filters.type;
  }

  function filteredDocs() {
    const search = filters.search.toLowerCase();
    return docs.filter(doc => {
      if (filters.source && doc.source_type !== filters.source) return false;
      if (!fileTypeMatch(doc)) return false;
      if (!search) return true;
      return [
        doc.title,
        doc.original_name,
        doc.file_ext,
        doc.source_type,
      ].some(value => String(value || '').toLowerCase().includes(search));
    });
  }

  async function saveLibraryDocument(file, existing = null) {
    const uploaded = await API.upload(file);
    await API.documentsSave({
      id: existing?.id || null,
      title: normalizeFileName(file.name, existing?.title || 'document', inferFileExt(file.name, file.type)),
      original_name: uploaded.file.original_name,
      stored_path: uploaded.file.path,
      mime_type: uploaded.file.mime_type,
      file_ext: uploaded.file.file_ext,
      file_size: uploaded.file.file_size,
    });
  }

  function renderDocs() {
    const wrap = $('dochub-list');
    const base = (Settings.load().apiUrl || '/backend').replace(/\/$/, '');
    const items = filteredDocs();
    wrap.innerHTML = items.length ? items.map((doc, index) => `
      <div class="stack-item doc-hub-card">
        <div class="stack-item-main">
          <strong>${fileIcon(doc)} ${escHtml(doc.title || doc.original_name)}</strong>
          <span>${escHtml((doc.original_name || '').trim())}</span>
          <span>${escHtml(sourceLabel(doc.source_type))} • ${escHtml((doc.file_ext || '').toUpperCase())} • ${bytesLabel(doc.file_size || 0)}</span>
        </div>
        <div class="attachment-actions">
          ${doc.is_pdf || doc.mime_type === 'application/pdf'
            ? `<button type="button" class="btn btn-ghost icon-btn" data-pdf-url="${escHtml(attachmentHref(doc, base))}" data-pdf-name="${escHtml(doc.original_name)}" title="Open" aria-label="Open"><i class="fas fa-up-right-from-square"></i></button>`
            : ((doc.is_spreadsheet || ['xls','xlsx','csv'].includes(String(doc.file_ext || '').toLowerCase()))
              ? `<button type="button" class="btn btn-ghost icon-btn" data-sheet-url="${escHtml(attachmentHref(doc, base))}" data-sheet-name="${escHtml(doc.original_name)}" title="Open" aria-label="Open"><i class="fas fa-up-right-from-square"></i></button>`
            : `<a class="btn btn-ghost icon-btn" href="${escHtml(attachmentHref(doc, base))}" target="_blank" rel="noopener" title="Open" aria-label="Open"><i class="fas fa-up-right-from-square"></i></a>`
          )}
          <a class="btn btn-ghost icon-btn" href="${escHtml(attachmentHref(doc, base))}" download="${escHtml(doc.original_name)}" title="Download" aria-label="Download"><i class="fas fa-download"></i></a>
          ${isEditableDocument(doc) ? `<button type="button" class="btn btn-ghost icon-btn dochub-edit-btn" data-index="${index}" title="Edit" aria-label="Edit"><i class="fas fa-pen-to-square"></i></button>` : ''}
          ${doc.source_type === 'library' ? `<button type="button" class="btn btn-danger icon-btn dochub-delete-btn" data-index="${index}" title="Delete" aria-label="Delete"><i class="fas fa-trash"></i></button>` : ''}
          ${doc.entry_id ? `<button type="button" class="btn btn-ghost icon-btn dochub-open-entry-btn" data-entry-id="${doc.entry_id}" title="Open entry" aria-label="Open entry"><i class="fas fa-link"></i></button>` : ''}
        </div>
      </div>
    `).join('') : `<div class="stack-item"><div class="stack-item-main"><strong>No documents</strong><span>Create, import or attach files to populate the hub.</span></div></div>`;

    wrap.querySelectorAll('.dochub-edit-btn').forEach(btn => btn.addEventListener('click', async () => {
      const doc = items[parseInt(btn.dataset.index, 10)];
      try {
        await DocumentStudio.openExisting({
          attachment: doc,
          onSave: async file => {
            if (doc.source_type === 'library') {
              await saveLibraryDocument(file, doc);
            } else if (doc.source_type === 'entry_attachment') {
              const entry = await API.get(doc.entry_id);
              const idx = (entry.attachments || []).findIndex(att => att.id === doc.attachment_id);
              if (idx < 0) throw new Error('Attachment not found on entry');
              const uploaded = await API.upload(file);
              const nextAttachments = [...entry.attachments];
              nextAttachments[idx] = uploaded.file;
              await API.edit({
                id: entry.id,
                task: entry.task,
                action: entry.action || '',
                target: entry.target || '',
                note: entry.note || '',
                status: entry.status,
                category: entry.category || '',
                linked_task_id: entry.linked_task_id,
                attachments: nextAttachments,
              });
            } else {
              throw new Error('This document cannot be modified from the hub');
            }
            await refresh();
            Dashboard.softRefresh();
          },
        });
      } catch (err) {
        toast(err.message, 'error');
      }
    }));

    wrap.querySelectorAll('.dochub-delete-btn').forEach(btn => btn.addEventListener('click', async () => {
      const doc = items[parseInt(btn.dataset.index, 10)];
      if (!confirm(`Delete "${doc.title || doc.original_name}" from the document hub?`)) return;
      try {
        await API.documentsDelete(doc.id);
        toast('Document deleted', 'success');
        refresh();
      } catch (err) {
        toast(err.message, 'error');
      }
    }));

    wrap.querySelectorAll('.dochub-open-entry-btn').forEach(btn => btn.addEventListener('click', () => {
      Detail.show(parseInt(btn.dataset.entryId, 10));
    }));
  }

  function renderDeviceFiles() {
    const wrap = $('dochub-device-list');
    wrap.innerHTML = deviceFiles.length ? deviceFiles.map((item, index) => `
      <div class="stack-item doc-hub-card">
        <div class="stack-item-main">
          <strong>${fileIcon(buildDraftAttachment(item.file))} ${escHtml(item.file.name)}</strong>
          <span>${escHtml(item.relativePath || item.file.name)}</span>
          <span>${bytesLabel(item.file.size)}</span>
        </div>
        <div class="attachment-actions">
          <button type="button" class="btn btn-ghost icon-btn dochub-import-device-btn" data-index="${index}" title="Import to hub" aria-label="Import to hub"><i class="fas fa-file-import"></i></button>
          ${isEditableDocument(buildDraftAttachment(item.file)) ? `<button type="button" class="btn btn-ghost icon-btn dochub-open-device-btn" data-index="${index}" title="Edit" aria-label="Edit"><i class="fas fa-pen-to-square"></i></button>` : ''}
        </div>
      </div>
    `).join('') : `<div class="stack-item"><div class="stack-item-main"><strong>No device files loaded</strong><span>Use storage permission or import files from the device.</span></div></div>`;

    wrap.querySelectorAll('.dochub-import-device-btn').forEach(btn => btn.addEventListener('click', async () => {
      const item = deviceFiles[parseInt(btn.dataset.index, 10)];
      try {
        await saveLibraryDocument(item.file);
        toast('Imported into Doc Hub', 'success');
        await refresh();
      } catch (err) {
        toast(err.message, 'error');
      }
    }));

    wrap.querySelectorAll('.dochub-open-device-btn').forEach(btn => btn.addEventListener('click', async () => {
      const item = deviceFiles[parseInt(btn.dataset.index, 10)];
      try {
        await DocumentStudio.openExisting({
          attachment: buildDraftAttachment(item.file),
          onSave: async file => {
            await saveLibraryDocument(file);
            toast('Document imported into Doc Hub', 'success');
            await refresh();
          },
        });
      } catch (err) {
        toast(err.message, 'error');
      }
    }));
  }

  async function refresh() {
    const data = await API.documentsList();
    docs = data.documents || [];
    renderDocs();
    renderDeviceFiles();
  }

  async function walkDirectory(dirHandle, prefix = '') {
    const out = [];
    for await (const entry of dirHandle.values()) {
      const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (entry.kind === 'directory') {
        out.push(...await walkDirectory(entry, rel));
        continue;
      }
      const file = await entry.getFile();
      const ext = inferFileExt(file.name, file.type);
      if (!['jpg', 'jpeg', 'png', 'gif', 'webp', 'pdf', 'xls', 'xlsx', 'csv', 'txt'].includes(ext)) continue;
      out.push({ file, relativePath: rel });
    }
    return out;
  }

  async function connectStorage() {
    if (!window.showDirectoryPicker) {
      $('dochub-storage-status').textContent = 'Directory permission is not supported in this browser. Use Import Files instead.';
      toast('Storage directory permission is not supported here', 'info');
      return;
    }
    try {
      deviceDirectoryHandle = await window.showDirectoryPicker({ mode: 'read' });
      deviceFiles = await walkDirectory(deviceDirectoryHandle);
      $('dochub-storage-status').textContent = `${deviceFiles.length} document(s) loaded from "${deviceDirectoryHandle.name}".`;
      renderDeviceFiles();
    } catch (err) {
      if (err?.name !== 'AbortError') toast('Storage permission failed', 'error');
    }
  }

  async function importPickedFiles(files) {
    const list = Array.from(files || []).map(file => ({ file, relativePath: file.webkitRelativePath || file.name }));
    deviceFiles = list;
    $('dochub-storage-status').textContent = `${deviceFiles.length} imported document(s) loaded from the device picker.`;
    renderDeviceFiles();
  }

  function init() {
    if (inited) return;
    inited = true;

    $('docs-search')?.addEventListener('input', e => { filters.search = e.target.value.trim(); renderDocs(); });
    $('docs-filter-source')?.addEventListener('change', e => { filters.source = e.target.value; renderDocs(); });
    $('docs-filter-type')?.addEventListener('change', e => { filters.type = e.target.value; renderDocs(); });
    $('btn-dochub-refresh')?.addEventListener('click', refresh);
    $('btn-dochub-storage')?.addEventListener('click', connectStorage);
    $('btn-dochub-import')?.addEventListener('click', () => $('dochub-import-input')?.click());
    $('dochub-import-input')?.addEventListener('change', e => importPickedFiles(e.target.files));
    $('btn-dochub-create')?.addEventListener('click', async () => {
      await DocumentStudio.openCreate({
        type: 'xlsx',
        name: 'hub-document.xlsx',
        onSave: async file => {
          await saveLibraryDocument(file);
          await refresh();
        },
      });
    });
  }

  return { init, refresh };
})();

/* ═══════════════════════════════════════════════════════════════
   LIGHTBOX
   ═══════════════════════════════════════════════════════════════ */
const Lightbox = (() => {
  const box = $('lightbox'), img = $('lightbox-img'), closeBtn = $('lightbox-close');
  function open(src) { img.src=src; box.classList.remove('hidden'); document.body.style.overflow='hidden'; }
  function close()   { box.classList.add('hidden'); document.body.style.overflow=''; img.src=''; }
  box.addEventListener('click', e => { if(e.target===box)close(); });
  closeBtn.addEventListener('click', close);
  document.addEventListener('keydown', e => { if(e.key==='Escape')close(); });
  return { open, close };
})();

/* ═══════════════════════════════════════════════════════════════
   PDF VIEWER
   ═══════════════════════════════════════════════════════════════ */
const PDFViewer = (() => {
  const panel = $('pdfviewer-panel');
  const backdrop = $('pdfviewer-backdrop');
  const canvas = $('pdfviewer-canvas');
  const ctx = canvas.getContext('2d');
  const status = $('pdfviewer-status');
  const wrap = $('pdfviewer-canvas-wrap');
  const fileNameEl = $('pdfviewer-filename');
  const currentPageEl = $('pdfviewer-page-current');
  const totalPagesEl = $('pdfviewer-page-total');
  const downloadEl = $('pdfviewer-download');
  let pdfjsPromise = null;
  let pdfDoc = null;
  let pageNum = 1;
  let scale = 1.2;
  let url = '';
  let name = '';
  let rendering = false;

  async function loadLib() {
    if (!pdfjsPromise) {
      pdfjsPromise = import('./vendor/pdfjs/pdf.min.mjs').then(mod => {
        mod.GlobalWorkerOptions.workerSrc = './vendor/pdfjs/pdf.worker.min.mjs';
        return mod;
      });
    }
    return pdfjsPromise;
  }

  function showStatus(message) {
    status.textContent = message;
    status.classList.remove('hidden');
    wrap.classList.add('hidden');
  }

  function showCanvas() {
    status.classList.add('hidden');
    wrap.classList.remove('hidden');
  }

  async function renderPage() {
    if (!pdfDoc || rendering) return;
    rendering = true;
    showStatus('Rendering page…');
    try {
      const page = await pdfDoc.getPage(pageNum);
      const viewport = page.getViewport({ scale });
      const ratio = window.devicePixelRatio || 1;
      canvas.width = Math.floor(viewport.width * ratio);
      canvas.height = Math.floor(viewport.height * ratio);
      canvas.style.width = `${viewport.width}px`;
      canvas.style.height = `${viewport.height}px`;
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      await page.render({ canvasContext: ctx, viewport }).promise;
      currentPageEl.textContent = String(pageNum);
      totalPagesEl.textContent = String(pdfDoc.numPages);
      showCanvas();
    } catch (err) {
      showStatus(`Unable to render PDF: ${err.message}`);
    } finally {
      rendering = false;
    }
  }

  async function open(nextUrl, nextName = 'document.pdf') {
    url = nextUrl;
    name = nextName;
    pageNum = 1;
    scale = Math.min(Math.max((window.innerWidth - 48) / 595, 0.85), 1.5);
    fileNameEl.textContent = name;
    downloadEl.href = url;
    downloadEl.download = name;
    panel.classList.remove('hidden');
    backdrop.classList.remove('hidden');
    document.body.style.overflow = 'hidden';
    setTimeout(() => panel.classList.add('open'), 10);
    showStatus('Loading PDF…');
    try {
      const pdfjs = await loadLib();
      pdfDoc = await pdfjs.getDocument(url).promise;
      await renderPage();
    } catch (err) {
      showStatus(`Unable to open PDF: ${err.message}`);
    }
  }

  function close() {
    panel.classList.remove('open');
    setTimeout(() => {
      panel.classList.add('hidden');
      backdrop.classList.add('hidden');
      document.body.style.overflow = '';
    }, 280);
    pdfDoc = null;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  }

  $('pdfviewer-prev').addEventListener('click', async () => {
    if (!pdfDoc || pageNum <= 1) return;
    pageNum -= 1;
    await renderPage();
  });
  $('pdfviewer-next').addEventListener('click', async () => {
    if (!pdfDoc || pageNum >= pdfDoc.numPages) return;
    pageNum += 1;
    await renderPage();
  });
  $('pdfviewer-zoom-in').addEventListener('click', async () => {
    if (!pdfDoc) return;
    scale = Math.min(scale + 0.2, 3);
    await renderPage();
  });
  $('pdfviewer-zoom-out').addEventListener('click', async () => {
    if (!pdfDoc) return;
    scale = Math.max(scale - 0.2, 0.6);
    await renderPage();
  });
  $('pdfviewer-close').addEventListener('click', close);
  backdrop.addEventListener('click', close);
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !panel.classList.contains('hidden')) close();
  });

  document.addEventListener('click', e => {
    const trigger = e.target.closest('[data-pdf-url]');
    if (!trigger) return;
    e.preventDefault();
    open(trigger.dataset.pdfUrl, trigger.dataset.pdfName || 'document.pdf');
  });

  return { open, close };
})();

/* ═══════════════════════════════════════════════════════════════
   SPREADSHEET VIEWER
   ═══════════════════════════════════════════════════════════════ */
const SpreadsheetViewer = (() => {
  const panel = $('sheetviewer-panel');
  const backdrop = $('sheetviewer-backdrop');
  const status = $('sheetviewer-status');
  const wrap = $('sheetviewer-wrap');
  const table = $('sheetviewer-table');
  const fileNameEl = $('sheetviewer-filename');
  const sheetSelect = $('sheetviewer-sheet-select');
  const searchInput = $('sheetviewer-search');
  const downloadEl = $('sheetviewer-download');
  const resetWidthsBtn = $('sheetviewer-reset-widths');
  let workbook = null;
  let url = '';
  let name = '';
  let currentSheetName = '';
  let currentRows = [];
  let columnWidths = [];
  let searchTerm = '';
  let touchState = null;

  function showStatus(message) {
    status.textContent = message;
    status.classList.remove('hidden');
    wrap.classList.add('hidden');
  }

  function showTable() {
    status.classList.add('hidden');
    wrap.classList.remove('hidden');
  }

  async function loadWorkbook(nextUrl) {
    const res = await fetch(nextUrl, { credentials: 'include' });
    if (!res.ok) throw new Error('Failed to load spreadsheet');
    const buffer = await res.arrayBuffer();
    workbook = XLSX.read(buffer, { type: 'array' });
    return workbook;
  }

  function columnLabel(index) {
    let n = index + 1;
    let out = '';
    while (n > 0) {
      const rem = (n - 1) % 26;
      out = String.fromCharCode(65 + rem) + out;
      n = Math.floor((n - 1) / 26);
    }
    return out;
  }

  function ensureColumnWidths(count) {
    if (columnWidths.length < count) {
      for (let i = columnWidths.length; i < count; i += 1) columnWidths.push(160);
    } else if (columnWidths.length > count) {
      columnWidths = columnWidths.slice(0, count);
    }
  }

  function normalizeValue(value) {
    return String(value ?? '');
  }

  function matchesSearch(row) {
    if (!searchTerm) return true;
    const term = searchTerm.toLowerCase();
    return row.some(cell => normalizeValue(cell).toLowerCase().includes(term));
  }

  function highlightCell(value) {
    const text = normalizeValue(value);
    if (!searchTerm) return escHtml(text);
    const escaped = escHtml(text);
    const regex = new RegExp(`(${searchTerm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'ig');
    return escaped.replace(regex, '<mark>$1</mark>');
  }

  function bindResizeHandles() {
    table.querySelectorAll('.sheetviewer-resize').forEach(handle => {
      handle.addEventListener('pointerdown', e => {
        e.preventDefault();
        const col = parseInt(handle.dataset.col, 10);
        const startX = e.clientX;
        const startWidth = columnWidths[col] || 160;

        const onMove = moveEvent => {
          const delta = moveEvent.clientX - startX;
          columnWidths[col] = Math.max(88, startWidth + delta);
          renderSheet(currentSheetName);
        };
        const onUp = () => {
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
        };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
      });
    });
  }

  function bindTouchNavigation() {
    wrap.onpointerdown = e => {
      if (e.pointerType !== 'touch') return;
      touchState = {
        id: e.pointerId,
        x: e.clientX,
        y: e.clientY,
        scrollLeft: wrap.scrollLeft,
        scrollTop: wrap.scrollTop,
      };
      wrap.classList.add('dragging');
    };
    wrap.onpointermove = e => {
      if (!touchState || touchState.id !== e.pointerId || e.pointerType !== 'touch') return;
      const dx = e.clientX - touchState.x;
      const dy = e.clientY - touchState.y;
      wrap.scrollLeft = touchState.scrollLeft - dx;
      wrap.scrollTop = touchState.scrollTop - dy;
    };
    const clearTouch = () => {
      touchState = null;
      wrap.classList.remove('dragging');
    };
    wrap.onpointerup = clearTouch;
    wrap.onpointercancel = clearTouch;
  }

  function renderSheet(sheetName) {
    if (!workbook || !workbook.Sheets[sheetName]) return;
    currentSheetName = sheetName;
    currentRows = XLSX.utils.sheet_to_json(workbook.Sheets[sheetName], { header: 1, defval: '' });
    const safeRows = currentRows.length ? currentRows : [['']];
    const maxCols = Math.max(1, ...safeRows.map(row => row.length || 0));
    ensureColumnWidths(maxCols);
    const visibleRows = safeRows.filter(matchesSearch);
    table.innerHTML = `
      <colgroup>
        <col style="width:60px" />
        ${Array.from({ length: maxCols }, (_, index) => `<col style="width:${columnWidths[index]}px" />`).join('')}
      </colgroup>
      <thead>
        <tr>
          <th class="sheetviewer-corner">#</th>
          ${Array.from({ length: maxCols }, (_, index) => `
            <th class="sheetviewer-colhead">
              <span>${columnLabel(index)}</span>
              <span class="sheetviewer-resize" data-col="${index}"></span>
            </th>
          `).join('')}
        </tr>
      </thead>
      <tbody>
        ${visibleRows.map((row, rowIndex) => `
          <tr>
            <th class="sheetviewer-rowhead">${rowIndex + 1}</th>
            ${Array.from({ length: maxCols }, (_, colIndex) => `<td>${highlightCell(row[colIndex] ?? '')}</td>`).join('')}
          </tr>
        `).join('')}
      </tbody>
    `;
    bindResizeHandles();
    bindTouchNavigation();
    showTable();
  }

  async function open(nextUrl, nextName = 'document.xlsx') {
    url = nextUrl;
    name = nextName;
    fileNameEl.textContent = name;
    downloadEl.href = url;
    downloadEl.download = name;
    panel.classList.remove('hidden');
    backdrop.classList.remove('hidden');
    document.body.style.overflow = 'hidden';
    setTimeout(() => panel.classList.add('open'), 10);
    showStatus('Loading spreadsheet…');
    try {
      const wb = await loadWorkbook(url);
      sheetSelect.innerHTML = wb.SheetNames.map(sheet => `<option value="${escHtml(sheet)}">${escHtml(sheet)}</option>`).join('');
      searchInput.value = '';
      searchTerm = '';
      columnWidths = [];
      renderSheet(wb.SheetNames[0]);
    } catch (err) {
      showStatus(`Unable to open spreadsheet: ${err.message}`);
    }
  }

  function close() {
    panel.classList.remove('open');
    setTimeout(() => {
      panel.classList.add('hidden');
      backdrop.classList.add('hidden');
      document.body.style.overflow = '';
    }, 280);
    workbook = null;
    table.innerHTML = '';
    currentRows = [];
    currentSheetName = '';
    columnWidths = [];
    searchTerm = '';
  }

  sheetSelect.addEventListener('change', e => renderSheet(e.target.value));
  searchInput.addEventListener('input', e => {
    searchTerm = e.target.value.trim();
    renderSheet(currentSheetName || sheetSelect.value);
  });
  $('sheetviewer-clear-search').addEventListener('click', () => {
    searchInput.value = '';
    searchTerm = '';
    renderSheet(currentSheetName || sheetSelect.value);
  });
  resetWidthsBtn.addEventListener('click', () => {
    columnWidths = [];
    renderSheet(currentSheetName || sheetSelect.value);
  });
  $('sheetviewer-close').addEventListener('click', close);
  backdrop.addEventListener('click', close);
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !panel.classList.contains('hidden')) close();
  });
  document.addEventListener('click', e => {
    const trigger = e.target.closest('[data-sheet-url]');
    if (!trigger) return;
    e.preventDefault();
    open(trigger.dataset.sheetUrl, trigger.dataset.sheetName || 'document.xlsx');
  });

  return { open, close };
})();

/* ═══════════════════════════════════════════════════════════════
   PWA
   ═══════════════════════════════════════════════════════════════ */
let deferredInstall = null;
let appReloadingForUpdate = false;
window.addEventListener('beforeinstallprompt', e => {
  e.preventDefault(); deferredInstall=e;
  const btn=$('btn-install'), st=$('install-status');
  btn.style.display=''; st.textContent='Available';
  btn.addEventListener('click', async () => {
    deferredInstall.prompt();
    const {outcome} = await deferredInstall.userChoice;
    if (outcome==='accepted') { st.textContent='Installed!'; btn.style.display='none'; }
    deferredInstall=null;
  }, { once:true });
});
window.addEventListener('appinstalled', () => {
  $('install-status').textContent='Installed';
  $('btn-install').style.display='none';
  toast('App installed to home screen!','success');
});

/* ═══════════════════════════════════════════════════════════════
   OFFLINE INDICATOR
   ═══════════════════════════════════════════════════════════════ */
function updateOnline() {
  $('offline-badge').classList.toggle('hidden', navigator.onLine);
  if (!navigator.onLine) toast('Offline — showing cached data','info');
}
window.addEventListener('online',  updateOnline);
window.addEventListener('offline', updateOnline);

/* ═══════════════════════════════════════════════════════════════
   SERVICE WORKER
   ═══════════════════════════════════════════════════════════════ */
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./service-worker.js').then(registration => {
      registration.update().catch(() => {});

      if (registration.waiting) {
        registration.waiting.postMessage({ type: 'SKIP_WAITING' });
      }

      registration.addEventListener('updatefound', () => {
        const newWorker = registration.installing;
        if (!newWorker) return;
        newWorker.addEventListener('statechange', () => {
          if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
            newWorker.postMessage({ type: 'SKIP_WAITING' });
          }
        });
      });

      setInterval(() => {
        registration.update().catch(() => {});
      }, 60000);
    }).catch(err => console.warn('SW:', err));
  });

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (appReloadingForUpdate) return;
    appReloadingForUpdate = true;
    window.location.reload();
  });

  navigator.serviceWorker.addEventListener('message', event => {
    const data = event.data || {};
    if (data.type === 'OPEN_LINK') {
      const link = String(data.link || '');
      if (link.includes('#tasks/')) {
        Router.go('tasks');
      } else if (link.includes('#')) {
        Router.go('dashboard');
      }
    }
  });
}

/* ═══════════════════════════════════════════════════════════════
   BOOTSTRAP
   ═══════════════════════════════════════════════════════════════ */
document.addEventListener('DOMContentLoaded', async () => {
  // Nav wiring
  document.querySelectorAll('.nav-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const page = btn.dataset.page;
      if (page === 'settings') SettingsPage.load();
      if (page === 'tasks') TaskBoard.refresh();
      if (page === 'docs') { DocHub.init(); DocHub.refresh(); }
      Router.go(page);
    });
  });

  $('btn-back').addEventListener('click', () => Router.go('dashboard'));

  // Auth gate — everything waits behind this
  const loggedIn = await Auth.checkSession();
  if (loggedIn) {
    Dashboard.init();
    Dashboard.refresh();
    TaskBoard.init();
    TaskBoard.refresh();
    DocHub.init();
    Charts.load().then(() => {
      // Populate category datalist from stats
      API.stats().then(s => Dashboard.populateCatList(s.top_categories)).catch(()=>{});
    });
    DocHub.refresh().catch(() => {});
    NotificationsCenter.load();
    NotificationsCenter.startPolling();
    NotificationsCenter.renderPermissionState();
    updateOnline();
  }
});
