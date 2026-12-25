const MOBILE_WEBVIEW_UA = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile|; wv\)|Instagram|FBAN|FBAV|FB_IAB|Line\/|Telegram|WhatsApp|Snapchat|Twitter|MicroMessenger/i;

export function isMobileOrWebView(nav = typeof navigator !== 'undefined' ? navigator : null) {
  if (!nav) return false;
  if (nav.userAgentData?.mobile === true) return true;
  if (MOBILE_WEBVIEW_UA.test(nav.userAgent || '')) return true;
  return nav.platform === 'MacIntel' && nav.maxTouchPoints > 1;
}

export function pdfFilename(title) {
  const slug = String(title || 'exam-timetable')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return (slug || 'exam-timetable') + '.pdf';
}

export async function downloadTimetablePdf(element, filename) {
  const {default: html2pdf} = await import('html2pdf.js');
  // Measure inside an offscreen print-styled host so page breaks match the compact A4 table.
  const wrapper = document.createElement('div');
  wrapper.style.cssText = 'position:fixed;inset-inline-start:-9999px;inset-block-start:0;pointer-events:none';
  const host = document.createElement('div');
  host.className = 'pdf-export';
  host.setAttribute('data-theme', 'light');
  host.style.width = '190mm';
  host.append(element.cloneNode(true));
  wrapper.append(host);
  document.body.append(wrapper);
  try {
    await html2pdf()
      .set({
        margin: 10,
        filename,
        image: {type: 'jpeg', quality: 0.92},
        pagebreak: {mode: ['css', 'legacy'], avoid: 'tr'},
        jsPDF: {unit: 'mm', format: 'a4', orientation: 'portrait'},
        html2canvas: {
          scale: 2,
          backgroundColor: '#ffffff',
          useCORS: true,
          logging: false,
          windowWidth: 794,
          onclone(clonedDoc) {
            clonedDoc.documentElement.setAttribute('data-theme', 'light');
            clonedDoc.documentElement.classList.add('pdf-export');
          },
        },
      })
      .from(host)
      .save();
  } finally {
    wrapper.remove();
  }
}
