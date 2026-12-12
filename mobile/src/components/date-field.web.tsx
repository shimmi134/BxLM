/** Web date field: the browser's own date input, styled like the iOS compact picker. */
import { createElement } from 'react';

import { Colors, Fonts, Ink } from '@/constants/theme';
import { dayKey } from '@/lib/dates';

export type DateFieldProps = {
  value: string;
  onChange: (value: string) => void;
  minimumDate?: Date;
  maximumDate?: Date;
};

export function DateField({ value, onChange, minimumDate, maximumDate }: DateFieldProps) {
  return createElement('input', {
    type: 'date',
    value,
    min: minimumDate ? dayKey(minimumDate) : undefined,
    max: maximumDate ? dayKey(maximumDate) : undefined,
    onChange: (e: { target: { value: string } }) => {
      if (e.target.value) onChange(e.target.value);
    },
    style: {
      fontFamily: Fonts.sans,
      fontSize: 17,
      color: Ink.blue,
      backgroundColor: Colors.fill,
      border: 'none',
      borderRadius: 8,
      padding: '6px 10px',
      outline: 'none',
    },
  });
}
