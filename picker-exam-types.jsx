import React from 'react';
import {SegmentedControl, SegmentedControlItem} from '@astryxdesign/core/SegmentedControl';
import {Text} from '@astryxdesign/core/Text';
import {VStack} from '@astryxdesign/core/VStack';

export default function PickerExamTypes({label='Exam type', value, options, onChange}) {
  return <VStack className="picker-exam-types" gap={1}>
    <SegmentedControl label={label} layout="fill" value={value || ''} onChange={onChange}>
      {options.map(({value,label,disabled})=><SegmentedControlItem key={value} value={value}
        label={label} isDisabled={disabled} aria-describedby={disabled ? 'exam-pending-'+value : undefined}/>)}
    </SegmentedControl>
    {options.filter(option=>option.disabled).map(({value,label,description})=>
      <Text key={value} id={'exam-pending-'+value} className="exam-type-pending" type="supporting" color="secondary">
        {label} · {description}
      </Text>)}
  </VStack>;
}
