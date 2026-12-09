/* No server, analytics, remote requests or browser storage of pupil records. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const C = window.CardCore;
  let students = [], activeId = null, dirty = false, ready = false, exporting = false;
  let metrics, fontBytes, logoImage, previewGeneration = 0, cropPending = null, photoBusy = false;
  let toastTimer;
  const active = () => students.find(s => s.id === activeId);
  const uid = () => globalThis.crypto?.randomUUID?.() || Date.now().toString(36) + Math.random().toString(36).slice(2);
  const plural = (n, one, few, many) => n + ' ' + (n === 1 ? one : n >= 2 && n <= 4 ? few : many);
  const fold = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('cs');
  const visible = () => { const q = fold($('search').value.trim()); return students.filter(s => fold(s.name + ' ' + s.classroom).includes(q)); };
  function notify(message, error = false) {
    clearTimeout(toastTimer); $('toast').textContent = message; $('toast').className = 'toast' + (error ? ' error' : '');
    $('toast').hidden = false; toastTimer = setTimeout(() => { $('toast').hidden = true; }, error ? 9000 : 4500);
  }
  function changed() { dirty = true; $('saveState').textContent = 'Neuložené změny'; }
  function ask(title, text, label = 'Pokračovat') {
    return new Promise(resolve => {
      $('confirmTitle').textContent = title; $('confirmText').textContent = text; $('confirmOk').textContent = label;
      const dialog = $('confirmDialog');
      const finish = answer => { dialog.close(); dialog.oncancel = null; $('confirmOk').onclick = null; $('confirmCancel').onclick = null; resolve(answer); };
      $('confirmOk').onclick = () => finish(true); $('confirmCancel').onclick = () => finish(false);
      dialog.oncancel = event => { event.preventDefault(); finish(false); }; dialog.showModal();
    });
  }
  function imageFrom(src) {
    return new Promise((resolve, reject) => { const img = new Image(); img.onload = () => resolve(img); img.onerror = () => reject(new Error('Obrázek se nepodařilo načíst.')); img.src = src; });
  }
  function renderList() {
    const list = $('studentList'), shown = visible(); list.replaceChildren();
    if (!shown.length) {
      const el = document.createElement('div'); el.className = 'empty-list';
      const icon = document.createElement('div'); icon.className = 'empty-icon'; icon.textContent = '▤';
      const h = document.createElement('h3'); h.textContent = students.length ? 'Žádný odpovídající žák' : 'Váš seznam začíná tady';
      const p = document.createElement('p'); p.textContent = students.length ? 'Zkuste jiné jméno nebo třídu.' : 'Vložte tabulku z Excelu, nebo přidejte prvního žáka ručně.';
      el.append(icon, h, p); list.append(el);
    }
    for (const s of shown) {
      const row = document.createElement('div'); row.className = 'student-row' + (s.id === activeId ? ' active' : ''); row.dataset.id = s.id;
      const cb = document.createElement('input'); cb.type = 'checkbox'; cb.checked = s.selected; cb.setAttribute('aria-label', 'Zahrnout do PDF: ' + (s.name || 'Nový žák'));
      cb.onchange = () => { s.selected = cb.checked; changed(); updateCounts(); if (s.id === activeId) $('studentSelected').checked = s.selected; };
      const avatar = document.createElement('span'); avatar.className = 'student-avatar'; avatar.setAttribute('aria-hidden', 'true');
      if (s.photo) { const img = document.createElement('img'); img.src = s.photo.data; img.alt = ''; avatar.append(img); }
      else avatar.textContent = s.name.trim().split(/\s+/).slice(0, 2).map(x => x[0]).join('').toUpperCase() || '…';
      const open = document.createElement('button'); open.className = 'student-open';
      const name = document.createElement('strong'); name.textContent = s.name || 'Nový žák';
      const cl = document.createElement('small'); cl.textContent = s.classroom || 'Doplňte třídu'; open.append(name, cl);
      open.setAttribute('aria-label', 'Upravit: ' + (s.name || 'Nový žák')); open.setAttribute('aria-pressed', String(s.id === activeId));
      const days = document.createElement('span'); days.className = 'student-days'; days.textContent = s.days.join(', ') || 'Bez dnů';
      const status = document.createElement('span'); status.className = 'photo-status' + (s.photo ? ' ready' : ''); status.textContent = s.photo ? 'Fotka vložena' : 'Chybí fotka';
      const choose = () => { activeId = s.id; renderList(); renderEditor(); };
      open.onclick = choose; row.onclick = e => { if (!e.target.closest('button,input')) choose(); };
      row.append(cb, avatar, open, days, status); list.append(row);
    }
    updateCounts();
  }
  function updateCounts() {
    const selected = students.filter(s => s.selected), shown = visible(), n = selected.length, missing = selected.filter(s => !s.photo).length;
    $('totalBadge').textContent = students.length;
    $('selectedInfo').textContent = students.length ? 'Vybráno ' + n + ' z ' + students.length + ' žáků' : 'Zatím žádní žáci';
    $('exportInfo').textContent = n ? plural(n, 'kartička', 'kartičky', 'kartiček') + ' · ' + plural(Math.ceil(n / 12), 'strana', 'strany', 'stran') + ' A4' + (missing ? ' · ' + missing + ' bez fotky' : '') : 'Vyberte žáky pro společné PDF.';
    $('pdfBtn').disabled = !ready || !n || exporting || photoBusy;
    $('selectAll').checked = shown.length > 0 && shown.every(s => s.selected);
    $('selectAll').indeterminate = shown.some(s => s.selected) && !shown.every(s => s.selected);
    $('selectAll').disabled = !shown.length;
    $('saveBtn').disabled = !students.length || exporting || photoBusy;
    $('prevBtn').disabled = !active() || students.findIndex(s => s.id === activeId) <= 0;
    $('nextBtn').disabled = !active() || students.findIndex(s => s.id === activeId) >= students.length - 1;
  }
  function renderEditor() {
    const s = active(); $('editorEmpty').hidden = !!s; $('editorFields').hidden = !s;
    $('editorTitle').textContent = s ? 'Detail kartičky' : 'Detail kartičky';
    if (!s) { updateCounts(); return; }
    $('studentName').value = s.name; $('studentClass').value = s.classroom; $('studentSelected').checked = s.selected;
    document.querySelectorAll('input[name=day]').forEach(cb => { cb.checked = s.days.includes(cb.value); });
    $('photoThumb').hidden = !s.photo; $('photoPrompt').hidden = !!s.photo; $('removePhotoBtn').hidden = !s.photo;
    if (s.photo) $('photoThumb').src = s.photo.data; else $('photoThumb').removeAttribute('src');
    $('photoTarget').setAttribute('aria-label', (s.photo ? 'Nahradit fotografii' : 'Vložit fotografii') + ': klikněte a stiskněte Ctrl V');
    updateCounts(); drawPreview();
  }
  async function drawPreview() {
    const s = active(); if (!s || !ready) return;
    const generation = ++previewGeneration, canvas = $('cardPreview'), ctx = canvas.getContext('2d');
    canvas.width = 1200; canvas.height = 600;
    ctx.setTransform(canvas.width / C.G.width, 0, 0, canvas.height / C.G.height, 0, 0);
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, C.G.width, C.G.height);
    ctx.strokeStyle = '#555'; ctx.lineWidth = .4; ctx.strokeRect(.2, .2, C.G.width - .4, C.G.height - .4);
    try {
      const photo = s.photo ? await imageFrom(s.photo.data) : null;
      if (generation !== previewGeneration) return;
      const ops = C.cardOps(s, C.schoolYear($('year').value), metrics);
      for (const op of ops) {
        if (op.kind === 'text') { ctx.font = '500 ' + op.size + 'px Alexandria'; ctx.fillStyle = '#000'; ctx.fillText(op.text, op.x, op.y); }
        else ctx.drawImage(op.kind === 'logo' ? logoImage : photo, op.x, op.y, op.width, op.height);
      }
      if (!photo) {
        ctx.fillStyle = '#f0f3f4'; ctx.fillRect(C.MM, 2.5 * C.MM, 30 * C.MM, 40 * C.MM);
        ctx.font = '6px system-ui'; ctx.textAlign = 'center'; ctx.fillStyle = '#8da0a8'; ctx.fillText('Fotografie', 16 * C.MM, 22 * C.MM); ctx.textAlign = 'left';
      }
      const nameSize = ops.find(op => op.kind === 'text').size;
      $('previewNote').textContent = !s.name.trim() || !s.classroom.trim() ? 'Doplňte jméno a třídu.' : nameSize < 12
        ? 'Dlouhé jméno: písmo zmenšeno na ' + nameSize.toFixed(1) + ' bodů.'
        : !s.photo ? 'Bez fotografie zůstane levá část PDF prázdná.' : 'Stejné rozložení se použije v PDF.';
    } catch (e) { $('previewNote').textContent = e.message; }
  }
  function download(data, type, filename) {
    const url = URL.createObjectURL(new Blob([data], { type })), a = document.createElement('a');
    a.href = url; a.download = filename; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000);
  }
  function complete(list) {
    const s = list.find(x => !x.name.trim() || !x.classroom.trim());
    if (s) { activeId = s.id; renderList(); renderEditor(); throw new Error('Doplňte jméno a třídu u všech příslušných žáků.'); }
  }
  $('importBtn').onclick = () => {
    try {
      const parsed = C.parseStudents($('pasteData').value);
      if (parsed.errors.length) { $('importErrors').textContent = parsed.errors.join('\n'); $('importErrors').hidden = false; return; }
      if (!parsed.students.length) throw new Error('Seznam neobsahuje žádné žáky.');
      if (students.length + parsed.students.length > 3000) throw new Error('Nejvýše 3 000 žáků v jednom seznamu.');
      const imported = parsed.students.map(s => ({ ...s, id: uid(), photo: null, selected: true }));
      students.push(...imported); activeId = imported[0].id; $('pasteData').value = ''; $('search').value = '';
      $('importErrors').hidden = true; changed(); renderList(); renderEditor(); notify('Přidáno žáků: ' + imported.length + '. Nyní doplňte fotografie.');
    } catch (e) { $('importErrors').textContent = e.message; $('importErrors').hidden = false; }
  };
  $('addBtn').onclick = () => {
    if (students.length >= 3000) { notify('Nejvýše 3 000 žáků v jednom seznamu.', true); return; }
    const previous = active(); const s = { id: uid(), name: '', classroom: previous?.classroom || '', days: [], photo: null, selected: true };
    students.push(s); activeId = s.id; $('search').value = ''; changed(); renderList(); renderEditor(); $('studentName').focus();
  };
  $('studentName').oninput = () => { const s = active(); if (!s) return; s.name = $('studentName').value; changed(); renderList(); drawPreview(); };
  $('studentClass').oninput = () => { const s = active(); if (!s) return; s.classroom = $('studentClass').value; changed(); renderList(); drawPreview(); };
  document.querySelectorAll('input[name=day]').forEach(cb => { cb.onchange = () => {
    const s = active(); if (!s) return; s.days = C.DAYS.filter(d => document.querySelector('input[name=day][value="' + d + '"]').checked);
    changed(); renderList(); drawPreview();
  }; });
  $('studentSelected').onchange = () => { const s = active(); if (!s) return; s.selected = $('studentSelected').checked; changed(); renderList(); };
  $('search').oninput = renderList;
  $('selectAll').onchange = () => { visible().forEach(s => { s.selected = $('selectAll').checked; }); changed(); renderList(); renderEditor(); };
  $('sortBtn').onclick = () => { students.sort((a, b) => a.name.localeCompare(b.name, 'cs', { sensitivity: 'base', numeric: true })); changed(); renderList(); };
  $('year').oninput = () => { $('year').setCustomValidity(''); changed(); drawPreview(); };
  $('year').onblur = () => { try { C.schoolYear($('year').value); $('year').setCustomValidity(''); } catch (e) { $('year').setCustomValidity(e.message); $('year').reportValidity(); } };
  function step(delta) { const i = students.findIndex(s => s.id === activeId); if (students[i + delta]) { activeId = students[i + delta].id; renderList(); renderEditor(); document.querySelector('.student-row.active')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } }
  $('prevBtn').onclick = () => step(-1); $('nextBtn').onclick = () => step(1);
  $('deleteBtn').onclick = async () => {
    const s = active(); if (!s) return;
    if (!await ask('Smazat žáka?', 'Ze seznamu se odstraní ' + (s.name || 'nový žák') + ' včetně vložené fotografie.', 'Smazat žáka')) return;
    const i = students.indexOf(s); students.splice(i, 1); activeId = students[Math.min(i, students.length - 1)]?.id || null;
    changed(); renderList(); renderEditor();
  };
  $('saveBtn').onclick = () => {
    try {
      C.schoolYear($('year').value); complete(students);
      const data = { format: 'ag-karticky', version: 1, year: $('year').value.trim(), students };
      download(JSON.stringify(data), 'application/json', 'karticky-' + C.schoolYear(data.year).replace('/', '-') + '.json');
      dirty = false; $('saveState').textContent = 'Soubor s prací stažen'; notify('Práce byla stažena do souboru včetně fotografií.');
    } catch (e) { notify(e.message, true); }
  };
  $('loadBtn').onclick = () => { $('projectFile').value = ''; $('projectFile').click(); };
  $('projectFile').onchange = async () => {
    const file = $('projectFile').files[0]; if (!file) return;
    try {
      if (file.size > 200 * 1024 * 1024) throw new Error('Soubor je příliš velký (maximum 200 MB).');
      const loaded = C.validateProject(JSON.parse(await file.text()));
      // Decode all photos before replacing current work; do not trust declared image dimensions.
      for (const s of loaded.students) if (s.photo) {
        const img = await imageFrom(s.photo.data);
        if (img.naturalWidth !== s.photo.width || img.naturalHeight !== s.photo.height) throw new Error('Nesouhlasí rozměry fotografie: ' + s.name);
      }
      if (students.length && !await ask('Otevřít uložený seznam?', 'Otevřený soubor nahradí současný seznam.' + (dirty ? ' Máte neuložené změny; pokud je chcete uchovat, nejprve je uložte.' : ''), 'Nahradit seznam')) return;
      students = loaded.students; $('year').value = loaded.year; $('year').setCustomValidity(''); activeId = students[0]?.id || null;
      $('search').value = ''; dirty = false; $('saveState').textContent = 'Načteno ze souboru'; renderList(); renderEditor(); notify('Seznam a fotografie byly načteny.');
    } catch (e) { notify('Soubor nelze otevřít: ' + e.message, true); }
  };
  function chooseCrop(img) {
    return new Promise(resolve => {
      cropPending = { img, resolve }; $('cropImage').src = img.src; $('cropPosition').value = '50'; $('cropImage').style.objectPosition = '50% 50%'; $('cropDialog').showModal();
    });
  }
  function cancelCrop() { if (cropPending) { const pending = cropPending; cropPending = null; $('cropDialog').close(); pending.resolve(null); } }
  document.querySelectorAll('[data-crop-cancel]').forEach(b => { b.onclick = cancelCrop; });
  $('cropDialog').addEventListener('cancel', e => { e.preventDefault(); cancelCrop(); });
  $('cropPosition').oninput = () => { $('cropImage').style.objectPosition = $('cropPosition').value + '% 50%'; };
  $('cropConfirm').onclick = () => {
    if (!cropPending) return; const { img, resolve } = cropPending;
    const width = img.naturalHeight * .8, x = (img.naturalWidth - width) * (+$('cropPosition').value / 100);
    cropPending = null; $('cropDialog').close(); resolve({ x, y: 0, width, height: img.naturalHeight });
  };
  async function addPhoto(file, id) {
    if (!id) { notify('Nejprve vyberte žáka.', true); return; }
    if (photoBusy) { notify('Počkejte na dokončení vložení fotografie.'); return; }
    if (!file?.type.startsWith('image/')) { notify('Vyberte soubor s obrázkem.', true); return; }
    if (file.size > 25 * 1024 * 1024) { notify('Obrázek je příliš velký (maximum 25 MB).', true); return; }
    photoBusy = true; updateCounts(); let url;
    try {
      url = URL.createObjectURL(file); const img = await imageFrom(url);
      if (!img.naturalWidth || !img.naturalHeight || img.naturalWidth * img.naturalHeight > 50000000) throw new Error('Obrázek má příliš vysoké rozlišení. Použijte menší fotografii.');
      let box = { x: 0, y: 0, width: img.naturalWidth, height: img.naturalHeight };
      if (img.naturalWidth / img.naturalHeight > .8) { box = await chooseCrop(img); if (!box) return; }
      const scale = Math.min(1, 1200 / box.height), canvas = document.createElement('canvas');
      canvas.height = Math.round(box.height * scale); canvas.width = Math.max(1, Math.floor(box.width * scale));
      const ctx = canvas.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, box.x, box.y, box.width, box.height, 0, 0, canvas.width, canvas.height);
      const s = students.find(x => x.id === id); if (!s) return;
      s.photo = { data: canvas.toDataURL('image/jpeg', .92), width: canvas.width, height: canvas.height };
      changed(); renderList(); if (activeId === id) renderEditor(); notify('Fotografie vložena: ' + (s.name || 'nový žák') + '.');
    } catch (e) { notify(e.message || 'Obrázek nelze zpracovat. Zkuste JPEG nebo PNG.', true); }
    finally { if (url) URL.revokeObjectURL(url); photoBusy = false; updateCounts(); }
  }
  $('photoTarget').onclick = () => { $('photoTarget').focus(); notify('Nyní stiskněte Ctrl + V pro vložení fotografie ze schránky.'); };
  $('photoTarget').onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('photoTarget').click(); } };
  document.addEventListener('paste', e => {
    if (document.querySelector('dialog[open]')) return;
    if (e.target.closest('textarea,input:not([type=checkbox])')) return;
    const file = Array.from(e.clipboardData?.items || []).find(x => x.kind === 'file' && x.type.startsWith('image/'))?.getAsFile();
    if (file) { e.preventDefault(); addPhoto(file, activeId); }
  });
  $('uploadBtn').onclick = () => { $('photoFile').value = ''; $('photoFile').click(); };
  $('photoFile').onchange = () => { if ($('photoFile').files[0]) addPhoto($('photoFile').files[0], activeId); };
  $('removePhotoBtn').onclick = async () => { const s = active(); if (!s) return; if (!await ask('Odebrat fotografii?', 'Fotografie se z této kartičky odstraní.', 'Odebrat')) return; s.photo = null; changed(); renderList(); renderEditor(); };
  $('photoTarget').ondragover = e => { e.preventDefault(); };
  $('photoTarget').ondrop = e => { e.preventDefault(); if (e.dataTransfer.files[0]) addPhoto(e.dataTransfer.files[0], activeId); };
  $('pdfBtn').onclick = async () => {
    if (!ready || exporting) return;
    try {
      C.schoolYear($('year').value); const list = students.filter(s => s.selected); complete(list);
      const missing = list.filter(s => !s.photo).length;
      if (missing && !await ask('Některé fotografie chybí', 'Počet vybraných žáků bez fotografie: ' + missing + '. Jejich levá část kartičky zůstane prázdná.', 'Vytvořit PDF')) return;
      // Snapshot protects the export if the user edits another record while it is being generated.
      const snapshot = list.map(s => ({ ...s, days: [...s.days], photo: s.photo ? { ...s.photo } : null }));
      const year = $('year').value; exporting = true; updateCounts();
      const bytes = await C.makePdf(snapshot, year, { font: fontBytes, logo: CARD_ASSETS.logo }, PDFLib, fontkit,
        async (done, total) => { $('pdfBtn').textContent = 'Vytvářím ' + done + '/' + total; await new Promise(resolve => setTimeout(resolve, 0)); });
      download(bytes, 'application/pdf', 'karticky-' + C.schoolYear(year).replace('/', '-') + '.pdf');
      notify('PDF vytvořeno. Při tisku nastavte skutečnou velikost 100 %.');
    } catch (e) { notify('PDF se nepodařilo vytvořit: ' + e.message, true); }
    finally { exporting = false; $('pdfBtn').textContent = 'Stáhnout PDF'; updateCounts(); }
  };
  $('helpBtn').onclick = () => $('helpDialog').showModal();
  document.querySelectorAll('[data-close]').forEach(b => { b.onclick = () => b.closest('dialog').close(); });
  window.addEventListener('beforeunload', e => { if (dirty || $('pasteData').value.trim() || photoBusy) { e.preventDefault(); e.returnValue = ''; } });
  async function init() {
    renderList(); renderEditor();
    try {
      if (!C || !window.PDFLib || !window.fontkit || !window.CARD_ASSETS) throw new Error('Chybí některý soubor aplikace. Nahrajte na GitHub celý obsah balíčku včetně složky vendor.');
      fontBytes = Uint8Array.from(atob(CARD_ASSETS.font), c => c.charCodeAt(0));
      const face = new FontFace('Alexandria', fontBytes, { weight: '500' }); document.fonts.add(await face.load());
      logoImage = await imageFrom(CARD_ASSETS.logo);
      const doc = await PDFLib.PDFDocument.create(); doc.registerFontkit(fontkit); metrics = await doc.embedFont(fontBytes);
      ready = true; renderEditor(); updateCounts();
    } catch (e) { notify('Aplikace se nemohla připravit: ' + e.message, true); $('exportInfo').textContent = 'Chyba načítání. Znovu načtěte stránku.'; }
  }
  init();
})();
