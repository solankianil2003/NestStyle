import MenuItem from '@mui/material/MenuItem';
import Select from '@mui/material/Select';
import { ChevronDown } from 'lucide-react';
import { useTheme } from '../../hooks/useTheme';

function SelectChevron({ className = '', ...props }) {
  const svgProps = { ...props };
  delete svgProps.ownerState;
  return (
    <ChevronDown
      {...svgProps}
      className={`h-4 w-4 text-slate-400 pointer-events-none ${className}`}
    />
  );
}

export const MuiMenuItem = MenuItem;

export default function MuiSelectField({
  id,
  value,
  onChange,
  options,
  children,
  disabled = false,
  error = false,
  ariaLabel,
  compact = false,
  surface = 'white',
  className = '',
  sx = {},
  renderValue,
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

  return (
    <Select
      id={id}
      fullWidth
      displayEmpty
      size="small"
      value={value}
      onChange={onChange}
      disabled={disabled}
      error={error}
      renderValue={renderValue}
      IconComponent={SelectChevron}
      inputProps={ariaLabel ? { 'aria-label': ariaLabel } : undefined}
      className={className}
      MenuProps={{
        disableScrollLock: true,
        sx: { zIndex: 1500 },
        slotProps: {
          paper: {
            sx: {
              mt: 0.75,
              borderRadius: '14px',
              backgroundColor: isDark ? '#111C2E' : '#FFFFFF',
              border: isDark ? '1px solid #26354D' : '1px solid #E2E8F0',
              boxShadow: isDark
                ? '0 20px 45px -12px rgba(2, 6, 23, 0.7)'
                : '0 18px 40px -12px rgba(15, 23, 42, 0.18)',
              maxWidth: 'calc(100vw - 24px)',
              maxHeight: 'min(320px, 55dvh)',
            },
          },
          list: {
            sx: { py: 0.75 },
          },
        },
      }}
      sx={{
        minWidth: 0,
        height: `${heightPx}px`,
        borderRadius: `${radiusPx}px`,
        backgroundColor: bg,
        fontSize: compact ? '0.75rem' : '0.875rem',
        fontWeight: compact ? 600 : 500,
        color: isDark ? '#F1F5F9' : '#0F172A',
        '& .MuiSelect-select': {
          py: compact ? '6px' : '9px',
          pl: compact ? '10px' : '14px',
          pr: '32px !important',
          display: 'block',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap',
          minWidth: 0,
          minHeight: 'unset',
          lineHeight: compact ? '20px' : '22px',
        },
        '& .MuiSelect-icon': {
          right: compact ? '8px' : '10px',
          top: 'calc(50% - 8px)',
          transition: 'transform 160ms ease',
        },
        '& .MuiSelect-iconOpen': {
          transform: 'rotate(180deg)',
          color: '#10B981',
        },
        ...sx,
      }}
    >
      {Array.isArray(options)
        ? options.map((opt) => (
            <MenuItem key={String(opt.value)} value={opt.value} disabled={Boolean(opt.disabled)}>
              {opt.label}
            </MenuItem>
          ))
        : children}
    </Select>
  );
}
