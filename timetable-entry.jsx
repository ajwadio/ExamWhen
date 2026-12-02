import React from 'react';
import {mountEnhanced} from './enhancement.jsx';
import Timetable from './src.jsx';
import {parseRoute, validateTimetable} from './timetable-data.mjs';

export async function mount(options) {
  try {
    const {route} = options;
    const parsed = parseRoute(route, [{path: route}]);
    if (parsed.kind !== 'timetable') throw Error('Unknown timetable');
    const result = await fetch('/data' + route + '.json', {cache: 'no-cache'});
    if (!result.ok) throw Error('Timetable could not be loaded');
    const data = validateTimetable(await result.json(), parsed);
    mountEnhanced(options, <Timetable data={data}
      archived={Boolean(document.querySelector('#published [data-archived-cycle]'))}
      hasBranchPicker={Boolean(document.querySelector('#published [data-branch-picker]'))}/>);
  } catch {
    options.onError();
  }
}
