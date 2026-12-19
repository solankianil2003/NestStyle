import { DatePicker } from '@mui/x-date-pickers/DatePicker';
import dayjs from 'dayjs';
import { Calendar } from 'lucide-react';
import { useTheme } from '../../hooks/useTheme';

function PickerCalendarIcon({ className = '', ...props }) {
  const svgProps = { ...props };
  delete svgProps.ownerState;
  return <Calendar {...svgProps} className={`h-4 w-4 text-slate-400 ${className}`} />;
}

function parseIsoDate(value) {
  if (!value) return null;
  const parsed = dayjs(value, 'YYYY-MM-DD', true);
  if (parsed.isValid()) return parsed;
  const loose = dayjs(value);
  return loose.isValid() ? loose : null;
}

export default function MuiDatePickerField({
  value,
  onChange,
  ariaLabel,
  disabled = false,
  required = false,
  clearable = false,
  compact = false,
  surface = 'white',
  minDate,
  maxDate,
  className = '',
  sx = {},
}) {
  const { isDark } = useTheme();
  const heightPx = compact ? 34 : 42;
  const radiusPx = compact ? 10 : 12;
  const bg = isDark
    ? disabled
      ? '#0F172A'
      : surface === 'subtle'
        ? '#162238'
        : '#111C2E'
    : disabled
      ? '#F8FAFC'
      : surface === 'subtle'
        ? '#F8FAFC'
        : '#FFFFFF';

  const handleChange = (nextVal) => {
    if (!onChange) return;
    if (nextVal && dayjs.isDayjs(nextVal) && nextVal.isValid()) {
      onChange(nextVal.format('YYYY-MM-DD'));
    } else {
      onChange('');
    }
  };

  return (
    <DatePicker
      value={parseIsoDate(value)}
      onChange={handleChange}
      format="DD MMM YYYY"
      disabled={disabled}
      minDate={minDate ? parseIsoDate(minDate) : undefined}
      maxDate={maxDate ? parseIsoDate(maxDate) : undefined}
      closeOnSelect
      className={className}
      slots={{
        openPickerIcon: PickerCalendarIcon,
      }}
      slotProps={{
        field: {
          clearable,
        },
        popper: {
          sx: {
            zIndex: 1500,
          },
        },
        dialog: {
          sx: {
            zIndex: 1500,
          },
        },
        openPickerButton: {
          size: 'small',
          sx: {
            p: '4px',
            borderRadius: '8px',
            color: isDark ? '#94A3B8' : '#64748B',
            '&:hover': {
              backgroundColor: isDark ? 'rgba(16, 185, 129, 0.16)' : '#ECFDF5',
              color: isDark ? '#34D399' : '#059669',
            },
          },
        },
        textField: {
          size: 'small',
          fullWidth: true,
          required,
          inputProps: ariaLabel ? { 'aria-label': ariaLabel } : undefined,
          sx: {
            width: '100%',
            '& .MuiPickersInputBase-root, & .MuiPickersOutlinedInput-root': {
              height: `${heightPx}px`,
              borderRadius: `${radiusPx}px`,
              backgroundColor: bg,
              fontSize: compact ? '0.75rem' : '0.875rem',
              fontWeight: 600,
              color: isDark ? '#F1F5F9' : '#0F172A',
              fontVariantNumeric: 'tabular-nums',
            },
            '& .MuiPickersSectionList-root': {
              py: compact ? '6px' : '9px',
              fontSize: compact ? '0.75rem' : '0.875rem',
              color: isDark ? '#F1F5F9' : '#0F172A',
            },
            ...sx,
          },
        },
      }}
    />
  );
}
