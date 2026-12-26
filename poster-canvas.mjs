import {POSTER_COLORS, generateQrSvgData} from './poster-utils.mjs';

const CW = 1240; // A4 portrait at 150 DPI (210mm x 297mm)
const CH = 1754;
const SX = CW / 794;
const SY = CH / 1123;
const FONT_STACK = '"Figtree Variable", Figtree, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';

const DENSITY_SPEC = {
  relaxed: {padTop:56, padX:65, padBot:50, headerGap:32, title:{normal:46, long:36, xlong:27}, wordmark:35, sub:14, rowPad:34, postPad:31, postGap:16, dateCol:212, barGap:38, daySize:46, wkSize:14, monthSize:13.5, subjSize:20.5, metaSize:14, timeSize:14, warnSize:12, qrBox:172, qrPad:15, footerBrand:19, cta:13.5, ctaSub:12, clock:18},
  medium:  {padTop:50, padX:62, padBot:46, headerGap:24, title:{normal:43, long:34, xlong:26}, wordmark:33, sub:13.5, rowPad:23, postPad:22, postGap:12, dateCol:204, barGap:32, daySize:38, wkSize:13, monthSize:12.5, subjSize:18, metaSize:13, timeSize:13, warnSize:11.5, qrBox:164, qrPad:14, footerBrand:18, cta:13, ctaSub:11.5, clock:17},
  compact: {padTop:44, padX:56, padBot:40, headerGap:18, title:{normal:38, long:31, xlong:24}, wordmark:30, sub:12.5, rowPad:16, postPad:15, postGap:9, dateCol:188, barGap:26, daySize:30, wkSize:11.5, monthSize:11.5, subjSize:15.5, metaSize:11.8, timeSize:11.8, warnSize:10.5, qrBox:154, qrPad:13, footerBrand:17, cta:12.5, ctaSub:11, clock:15},
  dense:   {padTop:38, padX:50, padBot:35, headerGap:14, title:{normal:33, long:28, xlong:22}, wordmark:28, sub:11.5, rowPad:11, postPad:11, postGap:7, dateCol:170, barGap:24, daySize:24, wkSize:10.5, monthSize:10.5, subjSize:13.8, metaSize:10.8, timeSize:10.8, warnSize:9.8, qrBox:140, qrPad:12, footerBrand:16, cta:12, ctaSub:10.5, clock:13.5},
};

export function createSinglePageA4Pdf(jpegBytes, width, height) {
  const enc = new TextEncoder();
  const chunks = [];
  const offsets = [0];
  let cursor = 0;
  const push = data => {
    const bytes = typeof data === 'string' ? enc.encode(data) : data;
    chunks.push(bytes);
    cursor += bytes.length;
  };
  const obj = (id, body) => {
    offsets[id] = cursor;
    push(`${id} 0 obj\n${body}\nendobj\n`);
  };

  push('%PDF-1.4\n%\xff\xff\xff\xff\n');
  obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
  obj(2, '<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
  obj(3, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>');

  offsets[4] = cursor;
  push(`4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`);
  push(jpegBytes);
  push('\nendstream\nendobj\n');

  const stream = 'q 595.28 0 0 841.89 0 0 cm /Im0 Do Q';
  obj(5, `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);

  const xrefAt = cursor;
  push('xref\n0 6\n0000000000 65535 f \n');
  for (let i = 1; i <= 5; i++) push(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  push(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xrefAt}\n%%EOF\n`);
  return new Blob(chunks, {type:'application/pdf'});
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function fillPath(ctx, d, color, alpha = 1) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.fill(new Path2D(d));
  ctx.restore();
}

function strokePath(ctx, d, color, width, alpha = 1) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke(new Path2D(d));
  ctx.restore();
}

function wrapLines(ctx, text, maxWidth, maxLines = 2) {
  const words = String(text || '').split(/\s+/).filter(Boolean);
  if (!words.length) return [''];
  const lines = [];
  let line = words[0];
  for (let i = 1; i < words.length; i++) {
    const next = line + ' ' + words[i];
    if (ctx.measureText(next).width <= maxWidth) line = next;
    else {
      lines.push(line);
      line = words[i];
      if (lines.length === maxLines - 1) {
        const rest = words.slice(i).join(' ');
        let clipped = rest;
        while (clipped.length > 3 && ctx.measureText(clipped).width > maxWidth) clipped = clipped.slice(0, -1);
        lines.push(clipped === rest ? rest : clipped.trimEnd() + '\u2026');
        return lines;
      }
    }
  }
  lines.push(line);
  return lines;
}

function drawCollage(ctx) {
  ctx.fillStyle = POSTER_COLORS.bg;
  ctx.fillRect(0, 0, CW, CH);
  ctx.save();
  ctx.scale(SX, SY);
  // Top collage
  fillPath(ctx, 'M-20 -10 H240 C210 42 150 68 85 55 C20 42 -10 80 -20 110 Z', POSTER_COLORS.coral, 0.92);
  fillPath(ctx, 'M190 -10 H430 C410 38 355 58 295 44 C235 30 205 55 170 72 Z', POSTER_COLORS.cyan, 0.85);
  fillPath(ctx, 'M380 -10 H620 C595 46 530 70 465 48 C410 30 385 60 350 70 Z', POSTER_COLORS.violet, 0.88);
  fillPath(ctx, 'M565 -10 H814 V105 C750 85 715 45 660 60 C605 75 565 40 545 10 Z', POSTER_COLORS.amber, 0.92);
  fillPath(ctx, 'M60 0 C110 22 145 55 110 90 C75 115 20 82 -10 75 V0 Z', POSTER_COLORS.slate, 0.55);
  fillPath(ctx, 'M290 0 C330 26 365 20 405 52 C430 72 470 50 490 0 Z', POSTER_COLORS.orange, 0.82);
  fillPath(ctx, 'M520 0 C560 40 620 20 675 58 C710 82 760 68 804 40 V0 Z', POSTER_COLORS.emerald, 0.78);
  fillPath(ctx, 'M138 24 a14 14 0 1 0 28 0 a14 14 0 1 0 -28 0', POSTER_COLORS.amber);
  fillPath(ctx, 'M476 22 a10 10 0 1 0 20 0 a10 10 0 1 0 -20 0', POSTER_COLORS.lightAccent, 0.65);
  strokePath(ctx, 'M225 14 C250 42 290 22 315 56', POSTER_COLORS.bg, 6, 0.5);
  strokePath(ctx, 'M685 16 C705 46 742 28 770 60', POSTER_COLORS.coral, 8, 0.8);
  // Left edge
  fillPath(ctx, 'M-10 150 C35 170 52 240 20 295 C4 322 28 360 -10 390 Z', POSTER_COLORS.violet, 0.88);
  fillPath(ctx, 'M-10 315 C42 335 48 415 18 470 C0 502 26 545 -10 570 Z', POSTER_COLORS.orange, 0.85);
  fillPath(ctx, 'M-10 495 C38 515 44 610 14 665 C-4 696 32 745 -10 780 Z', POSTER_COLORS.cyan, 0.82);
  fillPath(ctx, 'M-10 685 C46 710 52 800 18 855 C2 882 32 925 -10 960 Z', POSTER_COLORS.coral, 0.9);
  fillPath(ctx, 'M-10 865 C55 890 62 965 18 1030 C0 1060 32 1095 -10 1130 Z', POSTER_COLORS.emerald, 0.88);
  fillPath(ctx, 'M-10 970 C36 995 54 1055 24 1133 H-10 Z', POSTER_COLORS.lightAccent, 0.78);
  // Right edge
  fillPath(ctx, 'M804 125 C750 155 745 235 776 295 C792 325 765 375 804 405 Z', POSTER_COLORS.emerald, 0.86);
  fillPath(ctx, 'M804 335 C748 365 742 455 778 510 C795 538 764 590 804 620 Z', POSTER_COLORS.coral, 0.88);
  fillPath(ctx, 'M804 545 C752 575 748 665 778 720 C796 752 764 800 804 835 Z', POSTER_COLORS.amber, 0.88);
  fillPath(ctx, 'M804 755 C748 790 742 875 776 935 C796 968 758 1015 804 1045 Z', POSTER_COLORS.violet, 0.86);
  fillPath(ctx, 'M804 930 C742 965 725 1030 755 1133 H804 Z', POSTER_COLORS.cyan, 0.9);
  // Bottom collage
  fillPath(ctx, 'M-10 1060 C55 1035 120 1085 190 1062 C260 1040 315 1090 385 1068 C455 1045 510 1095 585 1068 C660 1040 735 1085 804 1052 V1133 H-10 Z', POSTER_COLORS.coral, 0.86);
  fillPath(ctx, 'M40 1133 C95 1075 185 1068 255 1105 C320 1135 390 1075 465 1098 C535 1120 605 1068 685 1095 C735 1112 775 1092 804 1072 V1133 Z', POSTER_COLORS.amber, 0.9);
  fillPath(ctx, 'M180 1133 C235 1088 305 1085 370 1112 C435 1138 510 1082 595 1112 C645 1130 695 1110 735 1133 Z', POSTER_COLORS.emerald, 0.86);
  fillPath(ctx, 'M0 1092 C45 1068 95 1098 145 1085 C195 1072 220 1120 175 1133 H0 Z', POSTER_COLORS.cyan, 0.84);
  fillPath(ctx, 'M520 1133 C570 1088 655 1088 710 1133 Z', POSTER_COLORS.violet, 0.84);
  fillPath(ctx, 'M294 1102 a11 11 0 1 0 22 0 a11 11 0 1 0 -22 0', POSTER_COLORS.violet);
  fillPath(ctx, 'M626 1104 a9 9 0 1 0 18 0 a9 9 0 1 0 -18 0', POSTER_COLORS.lightAccent, 0.7);
  ctx.restore();
}

function drawClockIcon(ctx, x, y, size) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 16, size / 16);
  ctx.strokeStyle = POSTER_COLORS.muted;
  ctx.lineWidth = 1.4;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.arc(8, 8, 6, 0, Math.PI * 2);
  ctx.stroke();
  ctx.stroke(new Path2D('M8 4.8V8l2.2 1.4M2.4 2.4 4.2 1M13.6 2.4 11.8 1'));
  ctx.restore();
}

function drawWarningPill(ctx, text, x, y, fontSize) {
  ctx.save();
  ctx.font = `600 ${fontSize}px ${FONT_STACK}`;
  const iconW = fontSize * 1.1;
  const padX = 11;
  const gap = 6;
  const h = fontSize + 11;
  const w = padX * 2 + iconW + gap + ctx.measureText(text).width;
  roundRect(ctx, x, y, w, h, 7);
  ctx.fillStyle = 'rgba(245,158,11,0.14)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(245,158,11,0.34)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  // Triangle warning icon
  ctx.save();
  ctx.translate(x + padX, y + (h - iconW) / 2);
  ctx.scale(iconW / 16, iconW / 16);
  fillPath(ctx, 'M8 1.8 14.6 13.5H1.4L8 1.8Z', POSTER_COLORS.amber);
  strokePath(ctx, 'M8 6.1v3.6M8 11.6v.1', POSTER_COLORS.card, 1.5);
  ctx.restore();
  ctx.fillStyle = POSTER_COLORS.amberLight;
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x + padX + iconW + gap, y + h / 2 + 0.5);
  ctx.restore();
  return h;
}

function drawQrDoodles(ctx, bx, by, bs) {
  // Coral curved arrow pointing toward QR box
  ctx.save();
  ctx.translate(bx - 62, by + 12);
  ctx.scale(1.55, 1.55);
  strokePath(ctx, 'M3 15 C12 2 24 2 33 15', POSTER_COLORS.coral, 2.1);
  strokePath(ctx, 'M27.5 13.8 33.4 15.6 32.8 9.2', POSTER_COLORS.coral, 2.1);
  ctx.restore();
  // Top-right amber 4-point star + bursts
  ctx.save();
  ctx.translate(bx + bs - 32, by - 36);
  ctx.scale(1.5, 1.5);
  strokePath(ctx, 'M18 6 20.6 15.4 30 18 20.6 20.6 18 30 15.4 20.6 6 18 15.4 15.4 Z', POSTER_COLORS.amber, 2);
  strokePath(ctx, 'M33 7 37 3M36 16h5M28 33l3 4', POSTER_COLORS.amber, 1.9);
  fillPath(ctx, 'M6.2 8 a1.8 1.8 0 1 0 3.6 0 a1.8 1.8 0 1 0 -3.6 0', POSTER_COLORS.coral);
  fillPath(ctx, 'M32.4 26 a1.6 1.6 0 1 0 3.2 0 a1.6 1.6 0 1 0 -3.2 0', POSTER_COLORS.cyan);
  ctx.restore();
  // Right-edge teal swirl
  ctx.save();
  ctx.translate(bx + bs - 2, by + bs * 0.36);
  ctx.scale(1.45, 1.45);
  strokePath(ctx, 'M12 4 C20 12 4 20 12 28 C18 34 8 38 10 42', POSTER_COLORS.cyan, 2);
  ctx.restore();
  // Bottom coral squiggle
  ctx.save();
  ctx.translate(bx - 10, by + bs + 6);
  ctx.scale(1.5, 1.5);
  strokePath(ctx, 'M3 8 C8 2 14 12 20 7 C26 2 32 12 38 7 C44 2 48 10 53 6', POSTER_COLORS.coral, 2);
  fillPath(ctx, 'M8.4 11 a1.6 1.6 0 1 0 3.2 0 a1.6 1.6 0 1 0 -3.2 0', POSTER_COLORS.emerald);
  ctx.restore();
  // Bottom-right violet sparkle
  ctx.save();
  ctx.translate(bx + bs - 12, by + bs - 8);
  ctx.scale(1.45, 1.45);
  fillPath(ctx, 'M12 2 14.5 9.5 22 12 14.5 14.5 12 22 9.5 14.5 2 12 9.5 9.5 Z', POSTER_COLORS.violet, 0.9);
  ctx.restore();
}

function measureRowHeight(ctx, row, spec, subjW) {
  ctx.font = `700 ${spec.subjSize}px ${FONT_STACK}`;
  const titleLines = wrapLines(ctx, row.name, subjW, 2);
  const titleH = titleLines.length * (spec.subjSize * 1.2);
  const metaH = spec.metaSize * 1.25;
  const timeH = Math.max(spec.clock, spec.timeSize * 1.2);
  const warnH = row.isPostponed ? spec.warnSize + 15 : 0;
  const textH = titleH + 6 + metaH + (warnH ? 6 + warnH : 0) + 6 + timeH;
  const pad = row.isPostponed ? spec.postPad : spec.rowPad;
  const minLeft = row.isPostponed ? 98 : spec.daySize + spec.monthSize + 18;
  return {height: Math.max(textH, minLeft) + pad * 2, titleLines, pad};
}

export async function waitFontsReady() {
  if (!document.fonts?.ready) return;
  await Promise.race([
    document.fonts.ready.catch(() => {}),
    new Promise(resolve => setTimeout(resolve, 400)),
  ]);
}

export async function renderPosterCanvas(model, qrData) {
  await waitFontsReady();
  const canvas = document.createElement('canvas');
  canvas.width = CW;
  canvas.height = CH;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D unavailable');

  drawCollage(ctx);

  const spec = DENSITY_SPEC[model.density] || DENSITY_SPEC.relaxed;
  const cardX = 41, cardY = 41, cardW = CW - 82, cardH = CH - 82;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = 42;
  ctx.shadowOffsetY = 12;
  roundRect(ctx, cardX, cardY, cardW, cardH, 35);
  ctx.fillStyle = POSTER_COLORS.card;
  ctx.fill();
  ctx.restore();
  roundRect(ctx, cardX, cardY, cardW, cardH, 35);
  ctx.strokeStyle = 'rgba(255,255,255,0.09)';
  ctx.lineWidth = 2;
  ctx.stroke();

  const innerX = cardX + spec.padX;
  const innerW = cardW - spec.padX * 2;
  let y = cardY + spec.padTop;

  // Top bar: Wordmark + 3 dynamic pills
  ctx.textBaseline = 'top';
  ctx.font = `800 ${spec.wordmark}px ${FONT_STACK}`;
  ctx.fillStyle = POSTER_COLORS.white;
  ctx.fillText('Exam', innerX, y);
  const examW = ctx.measureText('Exam').width;
  ctx.fillStyle = POSTER_COLORS.coral;
  ctx.fillText('When?', innerX + examW, y);
  ctx.font = `400 ${spec.metaSize * 0.9}px ${FONT_STACK}`;
  ctx.fillStyle = POSTER_COLORS.muted;
  ctx.fillText('Know Exactly How Long till Your Next Exam', innerX, y + spec.wordmark + 5);

  // Pills aligned top-right
  ctx.font = `600 ${Math.max(10, spec.sub * 0.8)}px ${FONT_STACK}`;
  const pillH = Math.round(spec.sub * 1.9);
  const pillPadX = 16;
  const pillGap = 10;
  let px = innerX + innerW;
  for (let i = model.pills.length - 1; i >= 0; i--) {
    const label = model.pills[i];
    const pw = ctx.measureText(label).width + pillPadX * 2;
    px -= pw;
    roundRect(ctx, px, y + 4, pw, pillH, pillH / 2);
    ctx.fillStyle = 'rgba(255,255,255,0.03)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = POSTER_COLORS.pillText;
    ctx.textBaseline = 'middle';
    ctx.fillText(label, px + pillPadX, y + 4 + pillH / 2 + 0.5);
    px -= pillGap;
  }

  y += spec.wordmark + spec.metaSize + spec.headerGap;

  // Hero heading + coral subtitle
  const titleSize = spec.title[model.titleTier] || spec.title.normal;
  ctx.textBaseline = 'top';
  ctx.font = `800 ${titleSize}px ${FONT_STACK}`;
  ctx.fillStyle = POSTER_COLORS.white;
  const headingLines = wrapLines(ctx, model.heading, innerW, 2);
  for (const line of headingLines) {
    ctx.fillText(line, innerX, y);
    y += titleSize * 1.1;
  }
  y += 10;
  ctx.font = `700 ${spec.sub}px ${FONT_STACK}`;
  ctx.fillStyle = POSTER_COLORS.coral;
  ctx.fillText(model.subtitleLead, innerX, y);
  const leadW = ctx.measureText(model.subtitleLead).width;
  ctx.fillStyle = POSTER_COLORS.muted;
  ctx.fillText(` EXAM TIMETABLE${model.dateSpan ? ' \u00b7 ' + model.dateSpan : ''}`, innerX + leadW, y);
  y += spec.sub * 1.5 + 14;

  // Footer coordinates (anchored cleanly at bottom of card)
  const footerBot = cardY + cardH - spec.padBot;
  const qrBox = spec.qrBox;
  const qrX = innerX + innerW - qrBox - 16;
  const qrY = footerBot - qrBox - 8;
  const rowsAreaBottom = qrY - 34;

  // Schedule rows vertically centered within available space
  const barW = 5;
  const subjX = innerX + spec.dateCol + spec.barGap + barW + spec.barGap;
  const subjW = innerX + innerW - subjX - 10;
  const layouts = model.rows.map(row => measureRowHeight(ctx, row, spec, subjW));
  const totalH = layouts.reduce((sum, item, i) => sum + item.height + (model.rows[i].isPostponed ? spec.postGap : 0), 0);
  let ry = Math.max(y, y + (rowsAreaBottom - y - totalH) / 2);

  model.rows.forEach((row, index) => {
    const {height, titleLines, pad} = layouts[index];
    if (row.isPostponed) {
      roundRect(ctx, innerX, ry, innerW, height, 18);
      ctx.fillStyle = 'rgba(245,158,11,0.06)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(245,158,11,0.24)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    } else if (index < model.rows.length - 1) {
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.fillRect(innerX, ry + height - 1, innerW, 1.5);
    }

    const midY = ry + height / 2;
    const centerX = innerX + spec.dateCol / 2;

    if (row.isPostponed) {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `800 ${Math.round(spec.daySize * 0.44)}px ${FONT_STACK}`;
      ctx.fillStyle = POSTER_COLORS.amber;
      ctx.fillText('POSTPONED', centerX, midY - 26);
      ctx.font = `600 ${spec.monthSize * 0.92}px ${FONT_STACK}`;
      ctx.fillText('Revised Date TBA', centerX, midY - 4);
      if (row.slotLabel) {
        ctx.font = `700 ${spec.monthSize * 0.9}px ${FONT_STACK}`;
        const sw = ctx.measureText(row.slotLabel).width + 24;
        const sh = spec.monthSize + 10;
        roundRect(ctx, centerX - sw / 2, midY + 9, sw, sh, 7);
        ctx.fillStyle = 'rgba(245,158,11,0.18)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(245,158,11,0.36)';
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.fillStyle = POSTER_COLORS.amberLight;
        ctx.fillText(row.slotLabel, centerX, midY + 9 + sh / 2 + 0.5);
      }
      if (row.monthYear) {
        ctx.font = `500 ${spec.monthSize * 0.92}px ${FONT_STACK}`;
        ctx.fillStyle = POSTER_COLORS.muted;
        ctx.fillText(row.monthYear, centerX, midY + 42);
      }
      ctx.textAlign = 'left';
    } else {
      ctx.font = `700 ${spec.wkSize}px ${FONT_STACK}`;
      const wkW = ctx.measureText(row.weekday).width + 22;
      const wkH = spec.wkSize + 11;
      ctx.font = `800 ${spec.daySize}px ${FONT_STACK}`;
      const dayW = ctx.measureText(row.dayNum).width;
      const groupW = wkW + 13 + dayW;
      const startX = centerX - groupW / 2;
      const topLineY = midY - spec.monthSize * 0.6;

      roundRect(ctx, startX, topLineY - wkH / 2, wkW, wkH, 7);
      ctx.fillStyle = row.accent;
      ctx.fill();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `700 ${spec.wkSize}px ${FONT_STACK}`;
      ctx.fillStyle = POSTER_COLORS.white;
      ctx.fillText(row.weekday, startX + wkW / 2, topLineY + 0.5);

      ctx.textAlign = 'left';
      ctx.font = `800 ${spec.daySize}px ${FONT_STACK}`;
      ctx.fillStyle = POSTER_COLORS.white;
      ctx.fillText(row.dayNum, startX + wkW + 13, topLineY + 1);

      ctx.textAlign = 'center';
      ctx.font = `500 ${spec.monthSize}px ${FONT_STACK}`;
      ctx.fillStyle = POSTER_COLORS.muted;
      ctx.fillText(row.monthYear, centerX, midY + spec.daySize * 0.45);
      ctx.textAlign = 'left';
    }

    // Vertical accent bar
    const barX = innerX + spec.dateCol + spec.barGap;
    roundRect(ctx, barX, ry + pad, barW, Math.max(26, height - pad * 2), barW / 2);
    ctx.fillStyle = row.accent;
    ctx.fill();

    // Subject block
    const titleBlockH = titleLines.length * (spec.subjSize * 1.2);
    const metaBlockH = spec.metaSize * 1.25;
    const warnBlockH = row.isPostponed ? spec.warnSize + 15 : 0;
    const timeBlockH = Math.max(spec.clock, spec.timeSize * 1.2);
    const fullSubjH = titleBlockH + 6 + metaBlockH + (warnBlockH ? 6 + warnBlockH : 0) + 6 + timeBlockH;
    let sy = midY - fullSubjH / 2;

    ctx.textBaseline = 'top';
    ctx.font = `700 ${spec.subjSize}px ${FONT_STACK}`;
    ctx.fillStyle = POSTER_COLORS.white;
    for (const line of titleLines) {
      ctx.fillText(line, subjX, sy);
      sy += spec.subjSize * 1.2;
    }
    sy += 6;
    ctx.font = `500 ${spec.metaSize}px ${FONT_STACK}`;
    ctx.fillStyle = POSTER_COLORS.muted;
    ctx.fillText(row.meta, subjX, sy);
    sy += metaBlockH + 6;
    if (row.isPostponed) {
      sy += drawWarningPill(ctx, row.warningText, subjX, sy, spec.warnSize) + 6;
    }
    drawClockIcon(ctx, subjX, sy + (timeBlockH - spec.clock) / 2, spec.clock);
    ctx.font = `500 ${spec.timeSize}px ${FONT_STACK}`;
    ctx.fillStyle = POSTER_COLORS.timeText;
    ctx.fillText(row.timeText, subjX + spec.clock + 8, sy + (timeBlockH - spec.timeSize) / 2);

    ry += height + (row.isPostponed ? spec.postGap : 0);
  });

  // Footer left: examwhen.info wordmark only
  ctx.textAlign = 'left';
  ctx.textBaseline = 'bottom';
  ctx.font = `700 ${spec.footerBrand}px ${FONT_STACK}`;
  ctx.fillStyle = POSTER_COLORS.coral;
  ctx.fillText('examwhen', innerX, footerBot - 8);
  const ewW = ctx.measureText('examwhen').width;
  ctx.fillStyle = POSTER_COLORS.white;
  ctx.fillText('.info', innerX + ewW, footerBot - 8);

  // Footer right: CTA + doodles + white QR card
  drawQrDoodles(ctx, qrX, qrY, qrBox);
  ctx.textAlign = 'right';
  ctx.textBaseline = 'bottom';
  const ctaX = qrX - 30;
  ctx.font = `700 ${spec.cta}px ${FONT_STACK}`;
  ctx.fillStyle = POSTER_COLORS.text;
  ctx.fillText('Scan for live countdown', ctaX, footerBot - 44);
  ctx.fillText('& schedule updates', ctaX, footerBot - 25);
  ctx.font = `500 ${spec.ctaSub}px ${FONT_STACK}`;
  ctx.fillStyle = POSTER_COLORS.muted;
  ctx.fillText('examwhen.info', ctaX, footerBot - 6);
  ctx.textAlign = 'left';

  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.35)';
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 6;
  roundRect(ctx, qrX, qrY, qrBox, qrBox, 18);
  ctx.fillStyle = POSTER_COLORS.white;
  ctx.fill();
  ctx.restore();

  if (qrData?.d) {
    const innerQr = qrBox - spec.qrPad * 2;
    const scale = innerQr / qrData.size;
    ctx.save();
    ctx.translate(qrX + spec.qrPad, qrY + spec.qrPad);
    ctx.scale(scale, scale);
    ctx.fillStyle = POSTER_COLORS.card;
    ctx.fill(new Path2D(qrData.d));
    ctx.restore();
  }

  return canvas;
}

function dataUrlToBytes(dataUrl) {
  const binary = atob(dataUrl.split(',')[1]);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function canvasToBlob(canvas, type, quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => (blob ? resolve(blob) : reject(new Error('Image export failed'))), type, quality);
  });
}

export async function exportPosterBundle(model, url, baseName) {
  const qrData = await generateQrSvgData(url);
  const canvas = await renderPosterCanvas(model, qrData);
  const jpegBytes = dataUrlToBytes(canvas.toDataURL('image/jpeg', 0.9));
  const pdfBlob = createSinglePageA4Pdf(jpegBytes, canvas.width, canvas.height);
  const pngBlob = await canvasToBlob(canvas, 'image/png', 1);
  const pdfName = `${baseName}.pdf`;
  const pngName = `${baseName}.png`;
  const pdfFile = new File([pdfBlob], pdfName, {type:'application/pdf'});
  const pngFile = new File([pngBlob], pngName, {type:'image/png'});
  const pdfUrl = URL.createObjectURL(pdfBlob);
  const previewUrl = URL.createObjectURL(pngBlob);
  return {
    pdfBlob,
    pngBlob,
    pdfFile,
    pngFile,
    pdfName,
    pngName,
    pdfUrl,
    pngUrl: previewUrl,
    previewUrl,
    dispose() {
      URL.revokeObjectURL(pdfUrl);
      URL.revokeObjectURL(previewUrl);
    },
  };
}
