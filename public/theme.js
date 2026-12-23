(() => {
  const key = 'examwhen-color-scheme';
  const system = matchMedia('(prefers-color-scheme: dark)');
  const root = document.documentElement;
  const meta = document.querySelector('meta[name="color-scheme"]');
  const listeners = new Set();
  let preference = readPreference();

  function readPreference() {
    try {
      const saved = localStorage.getItem(key);
      if (saved === 'light' || saved === 'dark') return saved;
    } catch {}
    return null;
  }

  function getMode() {
    return preference ?? (system.matches ? 'dark' : 'light');
  }

  function destination(mode) {
    return mode === 'dark'
      ? {mode:'light', label:'Switch to light mode', icon:'sun'}
      : {mode:'dark', label:'Switch to dark mode', icon:'moon'};
  }

  function apply() {
    const mode = getMode();
    root.dataset.examwhenScheme = mode;
    meta.content = mode;
    for (const listener of listeners) listener();
  }

  function toggle() {
    preference = destination(getMode()).mode;
    try { localStorage.setItem(key, preference); } catch {}
    apply();
  }

  function subscribe(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }

  apply();
  window.examWhenTheme = {getMode, destination, toggle, subscribe};
  system.addEventListener('change', apply);
  window.addEventListener('storage', event => {
    if (event.key === null || event.key === key) {
      preference = readPreference();
      apply();
    }
  });
  document.addEventListener('DOMContentLoaded', () => {
    const button = document.getElementById('published-theme-toggle');
    function render() {
      const {icon,label} = destination(getMode());
      const reference = '#theme-' + icon;
      const glyph = button.querySelector('svg');
      if (glyph.querySelector('use').getAttribute('href') !== reference) {
        const next = glyph.cloneNode(true);
        next.querySelector('use').setAttribute('href', reference);
        glyph.replaceWith(next);
      }
      button.setAttribute('aria-label', label);
      button.title = label;
    }
    render();
    subscribe(render);
    button.addEventListener('click', toggle);
    button.hidden = !button.closest('.site-header') && document.getElementById('published').hidden;
  }, {once:true});
})();
