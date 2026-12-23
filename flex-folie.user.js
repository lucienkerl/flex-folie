// ==UserScript==
// @name         Flex-Folie: PDF-Export für den Loxone Flex Configurator
// @namespace    flex-folie
// @version      1.2.0
// @description  Exportiert Icons und Beschriftungen im Maßstab 1:1 als PDF oder SVG
// @match        https://configurator.loxone.com/*
// @grant        none
// @run-at       document-idle
// ==/UserScript==
(function () {
  'use strict';

  const PT = 72 / 25.4;               // PDF-Punkte pro mm; der Configurator zeichnet ebenfalls in pt
  const A4 = { w: 210, h: 297 };
  const GAP = 10, TOP = 12;
  const n = (v) => String(+v.toFixed(4));

  // ---------- Pfade: beliebige SVG-Pfaddaten -> absolute M/L/C/Z ----------

  function arcToCubics(x1, y1, rx, ry, deg, large, sweep, x2, y2) {
    rx = Math.abs(rx); ry = Math.abs(ry);
    if (!rx || !ry) return [['L', x2, y2]];
    if (x1 === x2 && y1 === y2) return [];
    const phi = (deg * Math.PI) / 180, c = Math.cos(phi), s = Math.sin(phi);
    const dx = (x1 - x2) / 2, dy = (y1 - y2) / 2;
    const xp = c * dx + s * dy, yp = -s * dx + c * dy;
    const l = (xp / rx) ** 2 + (yp / ry) ** 2;
    if (l > 1) { rx *= Math.sqrt(l); ry *= Math.sqrt(l); }
    const den = (rx * yp) ** 2 + (ry * xp) ** 2;
    const k = (large === sweep ? -1 : 1) * Math.sqrt(Math.max(0, ((rx * ry) ** 2 - den) / den));
    const cxp = (k * rx * yp) / ry, cyp = (-k * ry * xp) / rx;
    const cx = c * cxp - s * cyp + (x1 + x2) / 2, cy = s * cxp + c * cyp + (y1 + y2) / 2;
    const a1 = Math.atan2((yp - cyp) / ry, (xp - cxp) / rx);
    let da = Math.atan2((-yp - cyp) / ry, (-xp - cxp) / rx) - a1;
    if (sweep && da < 0) da += 2 * Math.PI;
    if (!sweep && da > 0) da -= 2 * Math.PI;
    const parts = Math.max(1, Math.ceil(Math.abs(da) / (Math.PI / 2) - 1e-9));
    const d = da / parts, t = (4 / 3) * Math.tan(d / 4), out = [];
    const pt = (u, v) => [cx + c * rx * u - s * ry * v, cy + s * rx * u + c * ry * v];
    for (let i = 0; i < parts; i++) {
      const a = a1 + i * d, b = a + d;
      out.push(['C',
        ...pt(Math.cos(a) - t * Math.sin(a), Math.sin(a) + t * Math.cos(a)),
        ...pt(Math.cos(b) + t * Math.sin(b), Math.sin(b) - t * Math.cos(b)),
        ...(i === parts - 1 ? [x2, y2] : pt(Math.cos(b), Math.sin(b)))]);
    }
    return out;
  }

  function parsePath(d) {
    const ARGS = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7, Z: 0 };
    const NUM = /[\s,]*([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)/y;
    const FLAG = /[\s,]*([01])/y, CMD = /[\s,]*([a-zA-Z])/y;
    let i = 0;
    const eat = (re) => { re.lastIndex = i; const m = re.exec(d); if (m) i = re.lastIndex; return m && m[1]; };
    const out = [];
    let x = 0, y = 0, sx = 0, sy = 0, cmd = null, prev = '', px = 0, py = 0;
    for (;;) {
      const c = eat(CMD);
      if (c) cmd = c;
      else if (!cmd || /z/i.test(cmd) || !/[\d.]/.test(d.slice(i))) break;
      else if (cmd === 'M') cmd = 'L';
      else if (cmd === 'm') cmd = 'l';
      const U = cmd.toUpperCase(), rel = cmd !== U;
      if (!(U in ARGS)) throw new Error('Unbekannter Pfadbefehl ' + cmd);
      const a = [];
      for (let k = 0; k < ARGS[U]; k++) {
        const v = eat(U === 'A' && (k === 3 || k === 4) ? FLAG : NUM);
        if (v === null) throw new Error('Unvollständiger Pfad');
        a.push(+v);
      }
      if (rel) {
        if (U === 'H') a[0] += x;
        else if (U === 'V') a[0] += y;
        else if (U === 'A') { a[5] += x; a[6] += y; }
        else for (let k = 0; k < a.length; k += 2) { a[k] += x; a[k + 1] += y; }
      }
      const quad = (qx, qy, ex, ey) => {
        out.push(['C', x + (2 / 3) * (qx - x), y + (2 / 3) * (qy - y), ex + (2 / 3) * (qx - ex), ey + (2 / 3) * (qy - ey), ex, ey]);
        px = qx; py = qy; x = ex; y = ey;
      };
      if (U === 'Z') { out.push(['Z']); x = sx; y = sy; }
      else if (U === 'M') { [x, y] = a; sx = x; sy = y; out.push(['M', x, y]); }
      else if (U === 'L') { [x, y] = a; out.push(['L', x, y]); }
      else if (U === 'H') { x = a[0]; out.push(['L', x, y]); }
      else if (U === 'V') { y = a[0]; out.push(['L', x, y]); }
      else if (U === 'C') { out.push(['C', ...a]); px = a[2]; py = a[3]; x = a[4]; y = a[5]; }
      else if (U === 'S') {
        const r = /[CS]/.test(prev) ? [2 * x - px, 2 * y - py] : [x, y];
        out.push(['C', ...r, ...a]); px = a[0]; py = a[1]; x = a[2]; y = a[3];
      }
      else if (U === 'Q') quad(...a);
      else if (U === 'T') { const r = /[QT]/.test(prev) ? [2 * x - px, 2 * y - py] : [x, y]; quad(...r, ...a); }
      else if (U === 'A') { out.push(...arcToCubics(x, y, ...a)); x = a[5]; y = a[6]; }
      prev = U;
    }
    if (/\S/.test(d.slice(i))) throw new Error('Pfad nicht lesbar');
    return out;
  }

  // m = [a, b, c, d, e, f] wie in SVG
  const mapSegs = (segs, m) => segs.map(([c, ...p]) => {
    const o = [c];
    for (let k = 0; k < p.length; k += 2) o.push(m[0] * p[k] + m[2] * p[k + 1] + m[4], m[1] * p[k] + m[3] * p[k + 1] + m[5]);
    return o;
  });
  const segsToD = (segs) => segs.map(([c, ...p]) => c + p.map(n).join(' ')).join('');
  const mirrorMatrix = (item) => [-1, 0, 0, 1, item.w, 0];

  // ---------- Layout aus der Seite lesen (Ergebnis in mm, Ursprung oben links) ----------

  const findSvg = () => document.querySelector('[class*="ar-touch-"] svg[viewBox][aria-label^="Device"]')
    || document.querySelector('svg[role="img"][aria-label^="Device labels"]');

  function shapeToD(el) {
    const v = (k) => el[k].baseVal.value;
    switch (el.tagName) {
      case 'path': return el.getAttribute('d') || '';
      case 'line': return `M${v('x1')} ${v('y1')}L${v('x2')} ${v('y2')}`;
      case 'polyline': return 'M' + el.getAttribute('points');
      case 'polygon': return 'M' + el.getAttribute('points') + 'Z';
      case 'circle': case 'ellipse': {
        const rx = el.tagName === 'circle' ? v('r') : v('rx'), ry = el.tagName === 'circle' ? rx : v('ry');
        return `M${v('cx') - rx} ${v('cy')}a${rx} ${ry} 0 1 0 ${2 * rx} 0a${rx} ${ry} 0 1 0 ${-2 * rx} 0Z`;
      }
      case 'rect': {
        const x = v('x'), y = v('y'), w = v('width'), h = v('height');
        const rx = Math.min(v('rx') || v('ry'), w / 2), ry = Math.min(v('ry') || v('rx'), h / 2);
        if (!rx) return `M${x} ${y}h${w}v${h}h${-w}Z`;
        const a = (dx, dy) => `a${rx} ${ry} 0 0 1 ${dx} ${dy}`;
        return `M${x + rx} ${y}h${w - 2 * rx}${a(rx, ry)}v${h - 2 * ry}${a(-rx, ry)}h${2 * rx - w}${a(-rx, -ry)}v${2 * ry - h}${a(rx, -ry)}Z`;
      }
    }
    return '';
  }

  function readLayout() {
    const svg = findSvg();
    if (!svg) return null;
    const vb = svg.viewBox.baseVal, inv = svg.getScreenCTM().inverse();
    const root = svg.closest('[class*="ar-touch-"]') || svg.parentElement;
    const areas = [...root.querySelectorAll('.ar-tpf-area')].map((a) => a.getBoundingClientRect());
    const item = { name: '', w: vb.width / PT, h: vb.height / PT, shapes: [] };
    const skipped = svg.querySelectorAll('text, image, use, foreignObject').length;
    for (const el of svg.querySelectorAll('path, line, polyline, polygon, circle, ellipse, rect')) {
      if (el.closest('defs, clipPath, mask, symbol, pattern')) continue;
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden') continue;
      const fill = cs.fill !== 'none' && el.tagName !== 'line', stroke = cs.stroke !== 'none';
      if (!fill && !stroke) continue;
      const m = inv.multiply(el.getScreenCTM());
      const mm = [m.a, m.b, m.c, m.d, m.e - vb.x, m.f - vb.y].map((q) => q / PT);
      const segs = mapSegs(parsePath(shapeToD(el)), mm);
      if (!segs.length) continue;
      const b = el.getBoundingClientRect(), cx = b.x + b.width / 2, cy = b.y + b.height / 2;
      // Auf/Ab-Pfeile liegen als einzige Zeichnung außerhalb der belegbaren Tastfelder
      const arrow = areas.length > 0 && !areas.some((r) => cx >= r.left && cx <= r.right && cy >= r.top && cy <= r.bottom);
      item.shapes.push({
        d: segsToD(segs), fill, arrow,
        evenodd: cs.fillRule === 'evenodd',
        stroke: stroke ? parseFloat(cs.strokeWidth) * Math.sqrt(Math.abs(mm[0] * mm[3] - mm[1] * mm[2])) : 0,
      });
    }
    const id = (location.pathname.match(/\/editor\/([^/]+)/) || [])[1] || 'Layout';
    const label = (svg.getAttribute('aria-label') || '').replace(/^Device labels:\s*/, '');
    item.name = id + (label ? ' - ' + label : '');
    return { item, skipped };
  }

  const visibleShapes = (item, opt) => item.shapes.filter((s) => opt.arrows || !s.arrow);

  // ---------- PDF ----------

  function hexToRgb(hex) { return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255); }

  function paginate(items) {
    const pages = [];
    let page = null, x = 0, y = 0, rowH = 0;
    const maxW = A4.w - 2 * 10, maxH = A4.h - 30;   // unten bleibt Platz für das Kontrolllineal
    for (const it of items) {
      if (page && x > 0 && x + it.w > maxW + 1e-6) { x = 0; y += rowH + GAP; rowH = 0; }
      if (!page || y + it.h > maxH) { page = []; pages.push(page); x = 0; y = TOP; rowH = 0; }
      page.push({ item: it, x: 10 + x, y });
      x += it.w + GAP; rowH = Math.max(rowH, it.h);
    }
    return pages;
  }

  function buildPdf(items, opt) {
    const k = (opt.correction || 100) / 100;
    const ops = { M: 'm', L: 'l', C: 'c', Z: 'h' };
    // Seite in mm mit y nach unten; die Druckerkorrektur skaliert um die Seitenmitte
    const base = [PT * k, 0, 0, -PT * k, (A4.w / 2) * PT * (1 - k), (A4.h / 2) * PT * (1 + k)];
    const put = (segs) => segs.map(([c, ...p]) => (p.length ? p.map(n).join(' ') + ' ' : '') + ops[c]).join('\n');
    const line = (x1, y1, x2, y2) => `${n(x1)} ${n(y1)} m ${n(x2)} ${n(y2)} l S\n`;
    const text = (x, y, size, t) => {
      const safe = t.replace(/[^\x20-\x7e\xa0-\xff]/g, '?').replace(/[\\()]/g, '\\$&');
      return `BT /F1 ${n(size)} Tf 1 0 0 -1 ${n(x)} ${n(y)} Tm (${safe}) Tj ET\n`;
    };
    const rgb = hexToRgb(opt.color);
    const color = rgb.every((v) => v === rgb[0]) ? `${n(rgb[0])} g ${n(rgb[0])} G\n` : `${rgb.map(n).join(' ')} rg ${rgb.map(n).join(' ')} RG\n`;

    const streams = paginate(items).map((tiles) => {
      let s = `q ${base.map(n).join(' ')} cm\n`;
      for (const { item, x, y } of tiles) {
        s += `q 1 0 0 1 ${n(x)} ${n(y)} cm\n${color}`;
        for (const sh of visibleShapes(item, opt)) {
          let segs = parsePath(sh.d);
          if (opt.mirror) segs = mapSegs(segs, mirrorMatrix(item));
          const eo = sh.evenodd ? '*' : '';
          if (sh.stroke) s += `${n(sh.stroke)} w 1 J 1 j\n`;
          s += put(segs) + '\n' + (sh.fill ? (sh.stroke ? 'B' : 'f') + eo : 'S') + '\n';
        }
        // Schnittmarken außerhalb der Folie
        const i = opt.inset || 0, L = i, T = i, R = item.w - i, B = item.h - i;
        s += '0 g 0 G 0.1 w 0 J\n';
        for (const py of [T, B]) s += line(-4, py, -1, py) + line(item.w + 1, py, item.w + 4, py);
        for (const px of [L, R]) s += line(px, -4, px, -1) + line(px, item.h + 1, px, item.h + 4);
        s += 'Q\n';
      }
      const ry = A4.h - 16;
      s += '0 g 0 G 0.15 w 0 J\n' + line(10, ry, 110, ry);
      for (let c = 0; c <= 100; c += 5) s += line(10 + c, ry, 10 + c, ry - (c % 50 === 0 ? 4 : c % 10 === 0 ? 2.5 : 1.5));
      s += text(10, ry + 4, 2.8, 'Kontrolle: Diese Linie muss genau 100 mm lang sein. Mit 100 % / "Tatsächliche Größe" drucken.');
      s += text(10, ry + 8, 2.4, tiles.map((t) => t.item.name).join('  |  ').slice(0, 130) + (opt.mirror ? '   (gespiegelt)' : ''));
      return s + 'Q\n';
    });

    const objs = [];
    const kids = streams.map((_, i) => `${4 + 2 * i} 0 R`).join(' ');
    objs.push('<< /Type /Catalog /Pages 2 0 R /ViewerPreferences << /PrintScaling /None >> >>');
    objs.push(`<< /Type /Pages /Kids [${kids}] /Count ${streams.length} >>`);
    objs.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
    streams.forEach((s, i) => {
      objs.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${n(A4.w * PT)} ${n(A4.h * PT)}] /Resources << /Font << /F1 3 0 R >> >> /Contents ${5 + 2 * i} 0 R >>`);
      objs.push(`<< /Length ${s.length} >>\nstream\n${s}endstream`);
    });
    let pdf = '%PDF-1.4\n';
    const offs = objs.map((o, i) => { const at = pdf.length; pdf += `${i + 1} 0 obj\n${o}\nendobj\n`; return at; });
    const xref = pdf.length;
    pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offs.map((o) => String(o).padStart(10, '0') + ' 00000 n \n').join('');
    pdf += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
    return Uint8Array.from(pdf, (c) => c.charCodeAt(0));   // nur Latin-1, daher 1 Zeichen = 1 Byte
  }

  // ---------- SVG (Plotter, Vorschau) ----------

  // Außenkontur der Folie, um den Einzug verkleinert, Ecken optional gerundet
  function cutPath(item, opt) {
    const i = opt.inset || 0, w = item.w - 2 * i, h = item.h - 2 * i, r = Math.min(opt.radius || 0, w / 2, h / 2);
    if (!r) return `M${n(i)} ${n(i)}h${n(w)}v${n(h)}h${n(-w)}Z`;
    const a = (dx, dy) => `a${n(r)} ${n(r)} 0 0 1 ${n(dx)} ${n(dy)}`;
    return `M${n(i + r)} ${n(i)}h${n(w - 2 * r)}${a(r, r)}v${n(h - 2 * r)}${a(-r, r)}h${n(2 * r - w)}${a(-r, -r)}v${n(2 * r - h)}${a(r, -r)}Z`;
  }

  // Druck und Schnitt in getrennten Gruppen und Farben: Lasersoftware trennt Ebenen nach Farbe
  function svgDoc(w, h, tiles, opt) {
    const [cr, cg, cb] = hexToRgb(opt.color);
    const cutColor = cr > 0.6 && cg < 0.4 && cb < 0.4 ? '#0000ff' : '#ff0000';
    const at = (x, y, body) => (x || y ? `<g transform="translate(${n(x)} ${n(y)})">\n${body}\n</g>` : body);
    const art = tiles.map(({ item, x, y }) => {
      const g = visibleShapes(item, opt).map((s) =>
        `<path d="${s.d}" fill="${s.fill ? opt.color : 'none'}"${s.evenodd ? ' fill-rule="evenodd"' : ''}`
        + (s.stroke ? ` stroke="${opt.color}" stroke-width="${n(s.stroke)}" stroke-linecap="round" stroke-linejoin="round"` : '') + '/>').join('\n');
      return at(x, y, opt.mirror ? `<g transform="matrix(${mirrorMatrix(item).map(n).join(' ')})">\n${g}\n</g>` : g);
    }).join('\n');
    const cut = tiles.map(({ item, x, y }) =>
      at(x, y, `<path d="${cutPath(item, opt)}" fill="none" stroke="${cutColor}" stroke-width="0.1"/>`)).join('\n');
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${n(w)}mm" height="${n(h)}mm" viewBox="0 0 ${n(w)} ${n(h)}">\n`
      + `<g id="Druck">\n${art}\n</g>\n` + (opt.cut ? `<g id="Schnitt">\n${cut}\n</g>\n` : '') + '</svg>';
  }

  const buildSvg = (item, opt) => svgDoc(item.w, item.h, [{ item, x: 0, y: 0 }], opt);
  // Ein A4-SVG pro Seite, gleiche Positionen wie in der PDF. Die Druckerkorrektur gilt nur für
  // den Drucker, der Laser schneidet nach echten Millimetern.
  const buildSheetSvgs = (items, opt) => paginate(items).map((tiles) => svgDoc(A4.w, A4.h, tiles, opt));

  // ---------- PNG (Farbdruckmodul) ----------

  const DPI = 600;

  // Canvas schreibt keine Auflösung in die Datei; ohne pHYs würde das Bild in falscher Größe importiert
  function withDpi(png, dpi) {
    const chunk = new Uint8Array(21), dv = new DataView(chunk.buffer), ppm = Math.round(dpi / 0.0254);
    dv.setUint32(0, 9);
    chunk.set([0x70, 0x48, 0x59, 0x73], 4);
    dv.setUint32(8, ppm); dv.setUint32(12, ppm); chunk[16] = 1;
    let crc = 0xffffffff;
    for (const b of chunk.subarray(4, 17)) {
      crc ^= b;
      for (let k = 0; k < 8; k++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
    dv.setUint32(17, (crc ^ 0xffffffff) >>> 0);
    const at = 33;   // direkt hinter Signatur (8) und IHDR (25)
    const out = new Uint8Array(png.length + chunk.length);
    out.set(png.subarray(0, at)); out.set(chunk, at); out.set(png.subarray(at), at + chunk.length);
    return out;
  }

  async function buildPng(item, opt) {
    const k = DPI / 25.4, c = document.createElement('canvas');
    c.width = Math.round(item.w * k); c.height = Math.round(item.h * k);
    const g = c.getContext('2d');
    g.setTransform(opt.mirror ? -k : k, 0, 0, k, opt.mirror ? c.width : 0, 0);
    g.fillStyle = g.strokeStyle = opt.color;
    g.lineCap = g.lineJoin = 'round';
    for (const s of visibleShapes(item, opt)) {
      const path = new Path2D(s.d);
      if (s.fill) g.fill(path, s.evenodd ? 'evenodd' : 'nonzero');
      if (s.stroke) { g.lineWidth = s.stroke; g.stroke(path); }
    }
    const blob = await new Promise((ok) => c.toBlob(ok, 'image/png'));
    if (!blob) throw new Error('Bild konnte nicht erzeugt werden');
    return withDpi(new Uint8Array(await blob.arrayBuffer()), DPI);
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { parsePath, buildPdf, buildSvg, buildSheetSvgs, withDpi, paginate, mapSegs, segsToD, PT };
    return;
  }

  // ---------- Oberfläche ----------

  if (document.getElementById('flex-folie')) return;
  const KEY = 'flex-folie';
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
  const state = Object.assign({ opt: {}, sheet: [] }, load());
  state.opt = Object.assign({ color: '#000000', mirror: false, arrows: false, cut: true, inset: 0, radius: 0, correction: 100 }, state.opt);
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { note('Sammelbogen konnte nicht gespeichert werden.'); } };

  const host = document.createElement('div');
  host.id = 'flex-folie';
  const ui = host.attachShadow({ mode: 'open' });
  ui.innerHTML = `
<style>
  :host { position: fixed; right: 20px; bottom: 20px; z-index: 2147483000; }
  #open, #panel { font: 14px/1.4 system-ui, sans-serif; color: #171717; }
  * { box-sizing: border-box; }
  [hidden] { display: none !important; }
  button { font: inherit; padding: 9px 14px; border: 1px solid #171717; border-radius: 8px; background: #fff; color: inherit; cursor: pointer; }
  button:hover { background: #f0f0f0; }
  button:disabled { opacity: .45; cursor: default; }
  button:focus-visible, input:focus-visible { outline: 2px solid #1a73e8; outline-offset: 2px; }
  .main, #open.main { background: #171717; color: #fff; }
  .main:hover { background: #383838; }
  #open { box-shadow: 0 3px 12px #0004; }
  #panel { width: 330px; max-height: calc(100vh - 40px); overflow: auto; padding: 16px; background: #fff; border-radius: 14px; box-shadow: 0 8px 36px #0005; }
  header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; }
  h2 { font-size: 17px; margin: 0; }
  #close { border: 0; padding: 4px 10px; font-size: 18px; }
  #preview { border: 1px solid #ccc; border-radius: 4px; background: #eef0f0; display: flex; }
  #preview svg { width: 100%; height: auto; display: block; }
  label { display: flex; justify-content: space-between; align-items: center; gap: 10px; margin: 9px 0; }
  input[type=number] { width: 76px; font: inherit; padding: 4px 6px; border: 1px solid #999; border-radius: 6px; }
  input[type=checkbox] { width: 18px; height: 18px; }
  input[type=color] { width: 44px; height: 28px; padding: 1px; }
  .row { display: flex; gap: 8px; margin-top: 8px; }
  .row button { flex: 1; }
  #sheet { margin-top: 14px; padding-top: 12px; border-top: 1px solid #ddd; }
  #note { margin: 10px 0 0; color: #9a3412; }
  small { color: #555; display: block; }
</style>
<button id="open" class="main">Folie exportieren</button>
<section id="panel" role="dialog" aria-label="Folie exportieren" hidden>
  <header><h2>Folie exportieren</h2><button id="close" aria-label="Schließen">×</button></header>
  <div id="preview"></div>
  <small id="size"></small>
  <label>Farbe <input type="color" id="color"></label>
  <label>Spiegeln (Druck auf Folienrückseite) <input type="checkbox" id="mirror"></label>
  <label>Auf/Ab-Pfeile mitdrucken <input type="checkbox" id="arrows"></label>
  <label>Folie pro Seite kleiner (mm) <input type="number" id="inset" min="0" max="5" step="0.1"></label>
  <label>Eckenradius der Schnittlinie (mm) <input type="number" id="radius" min="0" max="20" step="0.1"></label>
  <label>Schnittlinie im SVG (Laser, rot) <input type="checkbox" id="cut"></label>
  <label>Druckerkorrektur (%) <input type="number" id="correction" min="95" max="105" step="0.1"></label>
  <div class="row"><button id="pdf" class="main">PDF</button><button id="svg">SVG</button><button id="png">PNG</button></div>
  <div id="sheet">
    <b>Sammelbogen: <span id="count"></span></b>
    <small>Mehrere Layouts auf einem A4-Blatt sammeln, bis zu 4 pro Seite.</small>
    <div class="row"><button id="add">Hinzufügen</button><button id="clear">Leeren</button></div>
    <div class="row"><button id="sheetpdf" class="main">Bogen als PDF</button><button id="sheetsvg">Bogen als SVG</button></div>
  </div>
  <p id="note" role="status" hidden></p>
</section>`;
  const $ = (id) => ui.getElementById(id);
  let current = null, lastSvg = '';

  function note(t) { $('note').textContent = t || ''; $('note').hidden = !t; }

  function download(data, type, name) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([data], { type }));
    a.download = name.replace(/[^\w.-]+/g, '_');
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  }

  function render() {
    for (const k of ['mirror', 'arrows', 'cut']) $(k).checked = state.opt[k];
    for (const k of ['color', 'inset', 'radius', 'correction']) if (ui.activeElement !== $(k)) $(k).value = state.opt[k];
    $('count').textContent = state.sheet.length + (state.sheet.length === 1 ? ' Layout' : ' Layouts');
    $('clear').disabled = $('sheetpdf').disabled = $('sheetsvg').disabled = !state.sheet.length;
    const has = !!current && visibleShapes(current, state.opt).length > 0;
    for (const id of ['pdf', 'svg', 'png', 'add']) $(id).disabled = !has;
    if (!current) return;
    const svg = buildSvg(current, state.opt);
    if (svg !== lastSvg) { $('preview').innerHTML = svg; lastSvg = svg; }
    $('size').textContent = `${current.w.toFixed(1)} × ${current.h.toFixed(1)} mm` + (has ? '' : ' - keine Icons oder Texte vorhanden');
  }

  function refresh() {
    try {
      const r = readLayout();
      current = r && r.item;
      note(r && r.skipped ? `${r.skipped} Element(e) sind keine Vektorpfade und fehlen im Export.` : '');
    } catch (e) {
      current = null;
      note('Layout konnte nicht gelesen werden: ' + e.message);
    }
    render();
  }

  $('open').onclick = () => { $('panel').hidden = false; $('open').hidden = true; refresh(); };
  $('close').onclick = () => { $('panel').hidden = true; $('open').hidden = false; };
  for (const k of ['mirror', 'arrows', 'cut']) $(k).onchange = (e) => { state.opt[k] = e.target.checked; save(); render(); };
  $('color').oninput = (e) => { state.opt.color = e.target.value; save(); render(); };
  for (const [k, lo, hi] of [['inset', 0, 5], ['radius', 0, 20], ['correction', 95, 105]]) {
    $(k).onchange = (e) => {
      const v = parseFloat(e.target.value);
      state.opt[k] = Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : (k === 'correction' ? 100 : 0);
      e.target.value = state.opt[k]; save(); render();
    };
  }
  const id = () => current.name.split(' ')[0];
  $('pdf').onclick = () => { refresh(); if (current) download(buildPdf([current], state.opt), 'application/pdf', `Folie_${id()}.pdf`); };
  $('svg').onclick = () => { refresh(); if (current) download(buildSvg(current, state.opt), 'image/svg+xml', `Folie_${id()}.svg`); };
  $('png').onclick = async () => {
    refresh();
    if (!current) return;
    try { const name = `Folie_${id()}.png`; download(await buildPng(current, state.opt), 'image/png', name); }
    catch (e) { note('PNG-Export fehlgeschlagen: ' + e.message); }
  };
  $('add').onclick = () => { refresh(); if (current) { state.sheet.push(current); save(); render(); } };
  $('clear').onclick = () => { state.sheet = []; save(); render(); };
  $('sheetpdf').onclick = () => download(buildPdf(state.sheet, state.opt), 'application/pdf', 'Folie_Sammelbogen.pdf');
  $('sheetsvg').onclick = () => buildSheetSvgs(state.sheet, state.opt).forEach((s, i, all) =>
    download(s, 'image/svg+xml', `Folie_Sammelbogen${all.length > 1 ? '_' + (i + 1) : ''}.svg`));

  document.documentElement.append(host);
  // Der Configurator ist eine Single-Page-App: Knopf nur zeigen, solange ein Taster sichtbar ist
  const tick = () => {
    const there = !!findSvg();
    host.hidden = !there;
    host.style.display = there ? '' : 'none';
    if (there && !$('panel').hidden) refresh();
  };
  tick();
  setInterval(tick, 1000);
})();
