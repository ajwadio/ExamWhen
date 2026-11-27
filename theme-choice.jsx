import React from 'react';
import {Selector} from '@astryxdesign/core/Selector';

const options = [
  {value: 'system', label: 'System theme'},
  {value: 'light', label: 'Light theme'},
  {value: 'dark', label: 'Dark theme'},
];

export default function ThemeChoice({choice, onChange}) {
  return <Selector label="Color theme" isLabelHidden size="sm" value={choice} options={options} onChange={onChange}/>;
}
