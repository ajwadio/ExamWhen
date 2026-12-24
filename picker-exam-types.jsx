import React from 'react';
import {SegmentedControl, SegmentedControlItem} from '@astryxdesign/core/SegmentedControl';
import {Text} from '@astryxdesign/core/Text';
import {VStack} from '@astryxdesign/core/VStack';

export default function PickerExamTypes({label='Exam type', value, options, onChange}) {
  return <VStack className="picker-exam-types" gap={1}>
    <SegmentedControl label={label} layout="fill" value={value || ''} onChange={onChange}>
      {options.map(({value,label,disabled,completed})=><SegmentedControlItem key={value} value={value}
        label={label} isDisabled={disabled} data-completed={completed ? '' : undefined}
        aria-describedby={disabled || completed ? 'exam-status-'+value : undefined}/>)}
    </SegmentedControl>
    {options.filter(option=>option.disabled || option.completed).map(({value,label,description,disabled,completed})=>
      <Text key={value} id={'exam-status-'+value} className={disabled ? 'exam-type-pending' : 'home-description'} type="supporting" color="secondary">
        {label} · {description || (completed ? 'Completed' : '')}
      </Text>)}
  </VStack>;
}
