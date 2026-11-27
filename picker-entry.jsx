import React from 'react';
import {mountEnhanced} from './enhancement.jsx';
import Landing from './landing.jsx';

export function mount(options) {
  mountEnhanced(options, <Landing/>);
}
