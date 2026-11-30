const published = document.getElementById('published');
const status = document.getElementById('enhancement-status');
const message = status.querySelector('[role="status"]');
const retry = status.querySelector('button');
const page = published.dataset.page;
const route = location.pathname.replace(/\/$/, '');

function showStatus(text, canRetry = false) {
  message.textContent = text;
  retry.hidden = !canRetry;
  status.hidden = !text;
}

async function enhance() {
  if (page === 'directory') return;
  if (page === 'timetable') {
    showStatus('Loading the live countdown and personal schedule…');
  } else if (page !== 'report' && route && route !== '/index.html') {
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
        showStatus('');
      },
      onError() {
        published.hidden = false;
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
