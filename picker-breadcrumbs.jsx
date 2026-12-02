import React from 'react';
import {Breadcrumbs, BreadcrumbItem} from '@astryxdesign/core/Breadcrumbs';
import {pickerUrl} from './selection.mjs';

export default function PickerBreadcrumbs({items, onNavigate}) {
  return <Breadcrumbs className="picker-breadcrumbs" label="Timetable path" variant="supporting" separator="›">
    {items.map(({label, step}, index)=>{
      const next = items[index+1];
      return <BreadcrumbItem key={label} isCurrent={!next} href={next ? pickerUrl(step) : undefined}
        onClick={next && onNavigate ? event=>onNavigate(step,next.focus,event) : undefined}>{label}</BreadcrumbItem>;
    })}
  </Breadcrumbs>;
}
