const MOBILE_UA = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile|; wv\)|GSA\/|Instagram|FBAN|FBAV|FB_IAB|Line\/|Telegram|WhatsApp|Snapchat|Twitter|MicroMessenger|LinkedInApp/i;
const RESTRICTED_WEBVIEW_UA = /; wv\)|GSA\/|Instagram|FBAN|FBAV|FB_IAB|Line\/|Telegram|WhatsApp|Snapchat|Twitter|MicroMessenger|LinkedInApp/i;
const IOS_WKWEBVIEW_UA = /(iPhone|iPod|iPad).*AppleWebKit(?!.*Safari)/i;

export function isMobileOrWebView(nav = typeof navigator !== 'undefined' ? navigator : null) {
  if (!nav) return false;
  if (nav.userAgentData?.mobile === true) return true;
  const ua = nav.userAgent || '';
  if (MOBILE_UA.test(ua) || IOS_WKWEBVIEW_UA.test(ua)) return true;
  return nav.platform === 'MacIntel' && nav.maxTouchPoints > 1;
}

export function isRestrictedWebView(nav = typeof navigator !== 'undefined' ? navigator : null) {
  if (!nav) return false;
  const ua = nav.userAgent || '';
  return RESTRICTED_WEBVIEW_UA.test(ua) || IOS_WKWEBVIEW_UA.test(ua);
}

export function posterBaseName(title) {
  return String(title || 'exam-timetable')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'exam-timetable';
}

export function pdfFilename(title) {
  return posterBaseName(title) + '.pdf';
}

export function triggerBlobDownload(url, filename) {
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  document.body.append(link);
  link.click();
  link.remove();
}
