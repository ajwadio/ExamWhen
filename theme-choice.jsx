import React from 'react';
import {IconButton} from '@astryxdesign/core/IconButton';
import {Icon} from '@astryxdesign/core/Icon';
import {themeChoice} from './app-theme.js';

function Sun(props) {
  return <svg {...props} viewBox="0 0 24 24"><use href="#theme-sun"/></svg>;
}

function Moon(props) {
  return <svg {...props} viewBox="0 0 24 24"><use href="#theme-moon"/></svg>;
}

export default function ThemeChoice({mode, floating = false}) {
  if (!themeChoice) return null;
  const {icon,label} = themeChoice.destination(mode);
  return <IconButton variant="ghost" size="lg" label={label} tooltip={label} onClick={themeChoice.toggle}
    className={floating ? 'theme-toggle theme-toggle--floating' : 'theme-toggle'}
    icon={<Icon key={icon} icon={icon === 'sun' ? Sun : Moon} size="md" className="theme-toggle-icon"/>}/>;
}
