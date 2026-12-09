/* Shared card geometry: the preview and PDF use these same drawing operations. */
(function (root) {
  'use strict';
  const MM = 72 / 25.4;
  const G = Object.freeze({ width: 90 * MM, height: 45 * MM, photoHeight: 40 * MM,
    pageWidth: 297 * MM, pageHeight: 210 * MM, left: 10 * MM, top: 10 * MM, columns: 3, rows: 4 });
  const DAYS = ['PO', 'ST', 'PÁ'];
  function normalizeDays(value) {
    const raw = String(value || '').trim().toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    if (!raw) return [];
    const parts = raw.split(/[\s,;/+]+/).filter(Boolean);
    const bad = parts.filter(x => !['PO', 'ST', 'PA'].includes(x));
    if (bad.length) throw new Error('Neznámé dny: ' + bad.join(', ') + '. Použijte PO, ST, PÁ.');
    return DAYS.filter(x => parts.includes(x === 'PÁ' ? 'PA' : x));
  }
  function schoolYear(value) {
    const m = String(value).trim().match(/^(\d{2}|\d{4})\s*[\/–-]\s*(\d{2}|\d{4})$/);
    if (!m) throw new Error('Zadejte školní rok například 2026/2027 nebo 26/27.');
    const a = +m[1], b = +m[2];
    if ((a + 1) % 100 !== b % 100 || (m[1].length === 4 && m[2].length === 4 && b !== a + 1))
      throw new Error('Školní rok musí obsahovat dva po sobě jdoucí roky.');
    return String(a % 100).padStart(2, '0') + '/' + String(b % 100).padStart(2, '0');
  }
  function parseTable(text) {
    text = String(text).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').replace(/^\n+|\n+$/g, '');
    if (!text.trim()) throw new Error('Nejprve vložte seznam žáků.');
    const delim = text.includes('\t') ? '\t' : ';';
    const rows = []; let row = [], cell = '', quoted = false;
    for (let i = 0; i <= text.length; i++) {
      const c = text[i];
      if (c === '"') {
        if (quoted && text[i + 1] === '"') { cell += '"'; i++; }
        else quoted = !quoted;
      } else if ((c === delim || c === '\n' || c === undefined) && !quoted) {
        row.push(cell.trim()); cell = '';
        if (c !== delim) { if (row.some(Boolean)) rows.push(row); row = []; }
      } else if (c !== undefined) cell += c;
    }
    if (quoted) throw new Error('V seznamu chybí uzavírací uvozovka.');
    return rows;
  }
  function parseStudents(text) {
    const rows = parseTable(text), result = [], errors = [];
    rows.forEach((cols, index) => {
      if (index === 0 && cols.some(x => /^t[rř][ií]da$/i.test(x))) return;
      let name, classroom, days;
      if (cols.length === 4) { name = cols[0] + ' ' + cols[1]; classroom = cols[2]; days = cols[3]; }
      else if (cols.length === 3) [name, classroom, days] = cols;
      else { errors.push('Řádek ' + (index + 1) + ': očekávám 3 sloupce (jméno, třída, dny) nebo 4 (jméno, příjmení, třída, dny).'); return; }
      try {
        if (!name.trim() || !classroom.trim()) throw new Error('Chybí jméno nebo třída.');
        if (name.length > 150 || classroom.length > 30) throw new Error('Jméno nebo třída jsou příliš dlouhé.');
        result.push({ name: name.replace(/\s+/g, ' ').trim(), classroom, days: normalizeDays(days) });
      } catch (e) { errors.push('Řádek ' + (index + 1) + ': ' + e.message); }
    });
    return { students: result, errors };
  }
  function fit(text, font, maxWidth, initial = 16) {
    return Math.min(initial, maxWidth / Math.max(font.widthOfTextAtSize(text, 1), 0.01));
  }
  function cardOps(student, year, font) {
    const ops = [], textX = 35 * MM, right = 87 * MM, textWidth = right - textX;
    if (student.photo) {
      const width = G.photoHeight * student.photo.width / student.photo.height;
      if (width > 32 * MM + 0.01) throw new Error(student.name + ': fotografie je příliš široká. Upravte výřez nebo vložte portrét.');
      ops.push({ kind: 'photo', x: (33 * MM - width) / 2, y: 2.5 * MM, width, height: G.photoHeight });
    }
    ops.push({ kind: 'text', text: student.name, x: textX, y: 10.7 * MM,
      size: fit(student.name, font, textWidth) });
    ops.push({ kind: 'text', text: student.classroom, x: textX, y: 17.4 * MM,
      size: fit(student.classroom, font, textWidth) });
    const days = student.days.join(', '), daySize = fit(days, font, textWidth);
    ops.push({ kind: 'text', text: days, x: right - font.widthOfTextAtSize(days, daySize), y: 24.2 * MM, size: daySize });
    ops.push({ kind: 'text', text: year, x: textX, y: 37.8 * MM, size: 14 });
    ops.push({ kind: 'logo', x: 50.5 * MM, y: 28 * MM, width: 38.6 * MM, height: 16.44 * MM });
    return ops;
  }
  async function makePdf(students, year, assets, PDFLib, fontkit, onProgress) {
    const { PDFDocument, rgb, PrintScaling } = PDFLib;
    if (!students.length) throw new Error('Vyberte alespoň jednoho žáka.');
    const shortYear = schoolYear(year);
    const pdf = await PDFDocument.create(); pdf.registerFontkit(fontkit);
    const font = await pdf.embedFont(assets.font, { subset: true });
    const logo = await pdf.embedPng(assets.logo);
    const photoCache = new Map();
    pdf.setTitle('Kartičky žáků ' + shortYear); pdf.setLanguage('cs-CZ');
    pdf.catalog.getOrCreateViewerPreferences().setPrintScaling(PrintScaling.None);
    for (let i = 0; i < students.length; i++) {
      const slot = i % 12, col = slot % 3, row = Math.floor(slot / 3);
      const page = slot === 0 ? pdf.addPage([G.pageWidth, G.pageHeight]) : pdf.getPages().at(-1);
      const ox = G.left + col * G.width, oy = G.top + row * G.height;
      const student = students[i];
      page.drawRectangle({ x: ox, y: G.pageHeight - oy - G.height, width: G.width, height: G.height,
        borderColor: rgb(0.35, 0.35, 0.35), borderWidth: 0.4 });
      let photo;
      if (student.photo) {
        photo = photoCache.get(student.photo.data);
        if (!photo) { photo = await pdf.embedJpg(student.photo.data); photoCache.set(student.photo.data, photo); }
      }
      for (const op of cardOps(student, shortYear, font)) {
        if (op.kind === 'text' && op.text) page.drawText(op.text, { x: ox + op.x,
          y: G.pageHeight - oy - op.y, size: op.size, font, color: rgb(0, 0, 0) });
        else if (op.kind !== 'text') page.drawImage(op.kind === 'logo' ? logo : photo, {
          x: ox + op.x, y: G.pageHeight - oy - op.y - op.height, width: op.width, height: op.height });
      }
      if (onProgress) await onProgress(i + 1, students.length);
    }
    return await pdf.save();
  }
  function validateProject(value) {
    if (!value || value.format !== 'ag-karticky' || value.version !== 1 || !Array.isArray(value.students))
      throw new Error('Tento soubor není uložený seznam z této aplikace.');
    schoolYear(value.year);
    if (value.students.length > 3000) throw new Error('V jednom souboru může být nejvýše 3 000 žáků.');
    const ids = new Set();
    const students = value.students.map((s, i) => {
      if (!s || typeof s.name !== 'string' || typeof s.classroom !== 'string' || !s.name.trim() || !s.classroom.trim()
        || s.name.length > 150 || s.classroom.length > 30 || !Array.isArray(s.days)) throw new Error('Neplatné údaje u žáka č. ' + (i + 1));
      const days = normalizeDays(s.days.join(',')); let photo = null;
      if (s.photo) {
        const p = s.photo;
        if (!Number.isFinite(p.width) || !Number.isFinite(p.height) || p.width <= 0 || p.height <= 0 || p.width > 12000 || p.height > 12000
          || typeof p.data !== 'string' || !/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(p.data)
          || p.data.length > 8000000 || p.width / p.height > 0.8001) throw new Error('Neplatná fotografie u žáka č. ' + (i + 1));
        photo = { data: p.data, width: p.width, height: p.height };
      }
      let id = String(s.id || 'import-' + i); if (ids.has(id)) id += '-' + i; ids.add(id);
      return { id, name: s.name.trim(), classroom: s.classroom.trim(), days, photo, selected: s.selected !== false };
    });
    return { year: value.year, students };
  }
  const api = { MM, G, DAYS, schoolYear, normalizeDays, parseStudents, cardOps, makePdf, validateProject };
  if (typeof module !== 'undefined') module.exports = api;
  else root.CardCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
