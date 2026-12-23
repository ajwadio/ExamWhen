const published = document.getElementById('published');
const publishedToggle = document.getElementById('published-theme-toggle');
const status = document.getElementById('enhancement-status');
const message = status.querySelector('[role="status"]');
const retry = status.querySelector('button');
const page = published.dataset.page;
const hasSharedHeader = publishedToggle.closest('.site-header') !== null;
const route = location.pathname.replace(/\/$/, '');

function showStatus(text, canRetry = false) {
  message.textContent = text;
  retry.hidden = !canRetry;
  status.hidden = !text;
}

async function enhance() {
  if (page === 'directory' || page === 'info') return;
  if (page !== 'timetable' && page !== 'report' && route && route !== '/index.html') {
    showStatus('This timetable is unavailable. Browse published timetables to find a verified schedule.');
    return;
  }
  try {
    let entry;
    if (page === 'timetable') entry = await import('./timetable-entry.jsx');
    else if (page === 'report') entry = await import('./report-entry.jsx');
    else entry = await import('./picker-entry.jsx');
    const {mount} = entry;
    await mount({
      route,
      root: document.getElementById('root'),
      onReady() {
        published.hidden = true;
        if (!hasSharedHeader) {
          const transferFocus = document.activeElement === publishedToggle;
          publishedToggle.hidden = true;
          if (transferFocus) document.querySelector('#root .theme-toggle')?.focus();
        }
        showStatus('');
      },
      onError() {
        published.hidden = false;
        publishedToggle.hidden = !window.examWhenTheme;
        showStatus('Interactive features could not load. You can still use the published links and schedules.', true);
      },
    });
  } catch {
    published.hidden = false;
    showStatus('Interactive features could not load. You can still use the published links and schedules.', true);
  }
}

retry.addEventListener('click', () => location.reload());
enhance();
