import {useSyncExternalStore} from 'react';

export const themeChoice = window.examWhenTheme;
const subscribeToNothing = () => () => {};
const getSystemMode = () => 'system';

export function useThemeChoice() {
  const mode = useSyncExternalStore(themeChoice?.subscribe ?? subscribeToNothing, themeChoice?.getMode ?? getSystemMode);
  return {mode};
}
