const shortMonth = new Intl.DateTimeFormat('en-US', {month:'short', year:'numeric', timeZone:'UTC'});

export function posterDateSpan(exams, fallbackLabel = '') {
  const dates = exams.map(exam => exam.date).filter(Boolean).sort();
  if (!dates.length) return String(fallbackLabel || '').toUpperCase();
  const first = shortMonth.format(Date.parse(dates[0] + 'T00:00:00Z')).toUpperCase();
  const last = shortMonth.format(Date.parse(dates.at(-1) + 'T00:00:00Z')).toUpperCase();
  return first === last ? first : `${first} \u2013 ${last}`;
}

export function posterDensity(count) {
  if (count <= 5) return 'relaxed';
  if (count <= 7) return 'medium';
  if (count <= 10) return 'compact';
  return 'dense';
}

export function posterTitleTier(text) {
  const len = String(text || '').length;
  if (len > 56) return 'xlong';
  if (len > 36) return 'long';
  return 'normal';
}

export function buildQrPath(qr) {
  const size = qr.getModuleCount();
  const parts = [];
  for (let row = 0; row < size; row++) {
    let col = 0;
    while (col < size) {
      if (!qr.isDark(row, col)) {
        col++;
        continue;
      }
      const start = col;
      while (col < size && qr.isDark(row, col)) col++;
      parts.push(`M${start} ${row}h${col - start}v1h-${col - start}z`);
    }
  }
  return {size, d: parts.join('')};
}

export async function generateQrSvgData(url) {
  const {default: qrcode} = await import('qrcode-generator');
  const qr = qrcode(0, 'M');
  qr.addData(url);
  qr.make();
  return buildQrPath(qr);
}
