// The report: one designed A4 page drawn on a canvas, so it looks the same on every phone, in a PDF and on paper.

const PAGE_W = 1240;
const PAGE_H = 1754;
const REPORT_COLORS = { new: '#8a99a5', learning: '#d98a00', learned: '#1c8a56', active: '#7a4fc4', bad: '#b3261e' };

// d: { name, dates, days: [{ label, n, r }], studyDays, n, r, pct, test, by, words, hard, totals }
function drawReport(d, accent) {
  const canvas = document.createElement('canvas'),
    x = canvas.getContext('2d'),
    scale = 1.5,
    M = 80,
    W = PAGE_W - M * 2,
    INK = '#14202a',
    MUT = '#5b6a76',
    LINE = '#dde4e9',
    SOFT = '#f3f6f8';
  canvas.width = PAGE_W * scale;
  canvas.height = PAGE_H * scale;
  x.scale(scale, scale);
  x.textBaseline = 'alphabetic';
  const font = (size, weight = 400) =>
    (x.font = `${weight} ${size}px system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans", sans-serif`);
  const box = (l, t, w, h, r, color) => {
    if (w <= 0 || h <= 0) return;
    r = Math.min(r, w / 2, h / 2);
    x.fillStyle = color;
    x.beginPath();
    x.moveTo(l + r, t);
    x.arcTo(l + w, t, l + w, t + h, r);
    x.arcTo(l + w, t + h, l, t + h, r);
    x.arcTo(l, t + h, l, t, r);
    x.arcTo(l, t, l + w, t, r);
    x.fill();
  };
  // Text that never leaves its column
  const text = (s, l, y, size, { weight = 400, color = INK, max = W, align = 'left' } = {}) => {
    s = String(s);
    font(size, weight);
    if (x.measureText(s).width > max) {
      while (s && x.measureText(s + '…').width > max) s = s.slice(0, -1);
      s = s.trimEnd() + '…';
    }
    x.fillStyle = color;
    x.textAlign = align;
    x.fillText(s, l, y);
    const w = x.measureText(s).width;
    x.textAlign = 'left';
    return w;
  };
  const heading = (s, l, y, max) => text(s, l, y, 28, { weight: 700, max });

  x.fillStyle = '#fff';
  x.fillRect(0, 0, PAGE_W, PAGE_H);

  // title
  x.fillStyle = accent;
  x.fillRect(0, 0, PAGE_W, 236);
  text(tr('reportTitle', d.name), M, 118, 58, { weight: 800, color: '#fff', max: W - 170 });
  text(d.dates, M, 172, 27, { color: '#ffffffd9', max: W - 170 });
  text(d.studyDays >= 5 ? '🏆' : '📚', PAGE_W - M, 158, 100, { align: 'right' });

  // four numbers
  const tiles = [
    [`${d.studyDays}/7`, tr('studyDays'), accent],
    [d.n, tr('newWords'), REPORT_COLORS.learning],
    [d.pct === null ? '–' : d.pct + '%', tr('correct'), REPORT_COLORS.learned],
    [d.test ? `${d.test.ok}/${d.test.of}` : '–', tr('lastTest'), REPORT_COLORS.active],
  ];
  const tw = (W - 3 * 20) / 4;
  tiles.forEach(([big, small, color], i) => {
    const l = M + i * (tw + 20);
    box(l, 276, tw, 156, 18, SOFT);
    text(big, l + 26, 354, 58, { weight: 800, color, max: tw - 40 });
    text(small, l + 26, 398, 23, { color: MUT, max: tw - 40 });
  });

  // answers a day
  const top = 500,
    cw = 620,
    base = top + 268,
    most = Math.max(10, ...d.days.map((v) => v.n + v.r));
  heading(tr('reportDays'), M, top, cw);
  d.days.forEach((v, i) => {
    const step = cw / 7,
      bw = 50,
      l = M + i * step + (step - bw) / 2,
      all = v.n + v.r,
      h = (all / most) * 180,
      hn = (v.n / most) * 180;
    if (all) {
      box(l, base - h, bw, h, 8, accent);
      if (v.n) box(l, base - hn, bw, hn, 8, REPORT_COLORS.learning);
      text(all, l + bw / 2, base - h - 10, 22, { weight: 700, align: 'center' });
    } else box(l, base - 4, bw, 4, 2, LINE);
    text(v.label, l + bw / 2, base + 32, 22, { color: MUT, align: 'center' });
  });
  let l = M;
  for (const [color, label] of [
    [accent, tr('reportRevised')],
    [REPORT_COLORS.learning, tr('newWords')],
  ]) {
    box(l, base + 58, 18, 18, 5, color);
    l += 28 + text(label, l + 28, base + 74, 21, { color: MUT, max: 260 }) + 34;
  }

  // all words by status
  const right = M + cw + 60,
    rw = W - cw - 60,
    biggest = Math.max(1, d.by.learning, d.by.learned, d.by.active);
  heading(tr('stages'), right, top, rw);
  ['learning', 'learned', 'active'].forEach((k, i) => {
    const y = top + 54 + i * 84;
    text(tr('stage')[k], right, y, 23, { color: MUT, max: rw - 90 });
    text(d.by[k], right + rw, y, 25, { weight: 700, align: 'right' });
    box(right, y + 14, rw, 18, 9, SOFT);
    box(right, y + 14, d.by[k] ? Math.max(18, (rw * d.by[k]) / biggest) : 0, 18, 9, REPORT_COLORS[k]);
  });

  // lists of words
  const lists = (title, items, y, rows, color) => {
    heading(title, M, y, W);
    if (!items.length) {
      text(tr('reportNone'), M, y + 48, 24, { color: MUT });
      return y + 100;
    }
    const cols = 3,
      gap = 30,
      w = (W - gap * (cols - 1)) / cols,
      shown = items.slice(0, rows * cols),
      used = Math.ceil(shown.length / cols);
    shown.forEach((c, i) => {
      const left = M + (i % cols) * (w + gap),
        t = y + 24 + Math.floor(i / cols) * 54;
      box(left, t + 6, 6, 40, 3, color);
      const ww = text(c.word, left + 20, t + 34, 24, { weight: 700, max: w * 0.5 });
      text(c.russian, left + 32 + ww, t + 34, 21, { color: MUT, max: w - 36 - ww });
    });
    let end = y + 24 + used * 54;
    if (items.length > shown.length) {
      text(tr('reportMore', items.length - shown.length), M, end + 26, 21, { color: MUT });
      end += 34;
    }
    return end + 56;
  };
  let y = lists(tr('reportNew'), d.words, 924, 5, REPORT_COLORS.learning);
  y = lists(tr('reportHard'), d.hard, y, 2, REPORT_COLORS.bad);

  // goals
  const gy = Math.max(y - 20, 1500);
  const gw = (W - 3 * 20) / 4;
  d.totals.forEach(([value, label], i) => {
    const left = M + i * (gw + 20);
    box(left, gy, gw, 112, 16, SOFT);
    text(value, left + 22, gy + 52, 34, { weight: 800, max: gw - 36 });
    text(label, left + 22, gy + 86, 20, { color: MUT, max: gw - 36 });
  });

  x.fillStyle = LINE;
  x.fillRect(M, PAGE_H - 92, W, 2);
  text(tr('title'), M, PAGE_H - 50, 20, { weight: 700, color: accent });
  text('temirkhansmagulov.github.io/Vocabulary-Learning', PAGE_W - M, PAGE_H - 50, 20, {
    color: MUT,
    align: 'right',
    max: 700,
  });
  return canvas;
}

// A PDF file with the canvas as one A4 page. Written by hand, so the app needs no library.
function canvasToPdf(canvas) {
  const image = atob(canvas.toDataURL('image/jpeg', 0.92).split(',')[1]),
    draw = 'q 595.28 0 0 841.89 0 0 cm /I Do Q',
    objects = [
      '<< /Type /Catalog /Pages 2 0 R >>',
      '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
      '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /XObject << /I 5 0 R >> >> /Contents 4 0 R >>',
      `<< /Length ${draw.length} >>\nstream\n${draw}\nendstream`,
      `<< /Type /XObject /Subtype /Image /Width ${canvas.width} /Height ${canvas.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${image.length} >>\nstream\n${image}\nendstream`,
    ];
  let out = '%PDF-1.4\n%\xff\xff\xff\xff\n';
  const starts = objects.map((o, i) => {
    const at = out.length;
    out += `${i + 1} 0 obj\n${o}\nendobj\n`;
    return at;
  });
  const xref = out.length;
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${starts.map((n) => String(n).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Uint8Array.from(out, (c) => c.charCodeAt(0) & 255);
}
