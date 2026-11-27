import {useEffect, useState} from 'react';

const preferenceKey = 'examwhen-color-scheme';
const systemQuery = '(prefers-color-scheme: dark)';

function readPreference() {
  try {
    const choice = localStorage.getItem(preferenceKey);
    if (choice === 'light' || choice === 'dark') return choice;
  } catch {}
  return 'system';
}

export function useThemeChoice() {
  const [choice, setChoice] = useState(readPreference);
  const [systemDark, setSystemDark] = useState(() => matchMedia(systemQuery).matches);
  useEffect(() => {
    const media = matchMedia(systemQuery);
    const syncSystem = () => setSystemDark(media.matches);
    const syncPreference = event => {
      if (!event.key || event.key === preferenceKey) setChoice(readPreference());
    };
    syncSystem();
    media.addEventListener('change', syncSystem);
    window.addEventListener('storage', syncPreference);
    return () => {
      media.removeEventListener('change', syncSystem);
      window.removeEventListener('storage', syncPreference);
    };
  }, []);
  useEffect(() => {
    if (choice === 'system') delete document.documentElement.dataset.examwhenScheme;
    else document.documentElement.dataset.examwhenScheme = choice;
    document.querySelector('meta[name="color-scheme"]').content = choice === 'system' ? 'light dark' : choice;
  }, [choice]);

  function selectTheme(next) {
    setChoice(next);
    try {
      if (next === 'system') localStorage.removeItem(preferenceKey);
      else localStorage.setItem(preferenceKey, next);
    } catch {}
  }

  return {choice, mode: choice === 'system' ? (systemDark ? 'dark' : 'light') : choice, selectTheme};
}
