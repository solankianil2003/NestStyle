import { useMemo } from 'react';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { AdapterDayjs } from '@mui/x-date-pickers/AdapterDayjs';
import { useTheme } from '../../hooks/useTheme';

export default function AppMuiProvider({ children }) {
  const { isDark } = useTheme();

  const sellerDeskMuiTheme = useMemo(
    () =>
      createTheme({
        palette: {
          mode: isDark ? 'dark' : 'light',
          primary: {
            main: '#059669',
            dark: '#047857',
            light: '#10B981',
            contrastText: '#FFFFFF',
          },
          error: {
            main: '#E11D48',
          },
          text: {
            primary: isDark ? '#F1F5F9' : '#0F172A',
            secondary: isDark ? '#94A3B8' : '#475569',
          },
          background: {
            paper: isDark ? '#111C2E' : '#FFFFFF',
            default: isDark ? '#0B1220' : '#F8FAFC',
          },
          divider: isDark ? '#26354D' : '#E2E8F0',
        },
        typography: {
          fontFamily:
            "var(--font-i18n, 'Plus Jakarta Sans', ui-sans-serif, system-ui, -apple-system, sans-serif)",
          fontSize: 13,
        },
        shape: {
          borderRadius: 12,
        },
        components: {
          MuiOutlinedInput: {
            styleOverrides: {
              root: {
                borderRadius: 12,
                backgroundColor: isDark ? '#162238' : '#FFFFFF',
                color: isDark ? '#F1F5F9' : '#0F172A',
                transition:
                  'border-color 150ms ease, box-shadow 150ms ease, background-color 150ms ease',
                '& .MuiOutlinedInput-notchedOutline': {
                  borderColor: isDark ? '#26354D' : '#E2E8F0',
                  transition: 'border-color 150ms ease',
                },
                '&:hover .MuiOutlinedInput-notchedOutline': {
                  borderColor: isDark ? '#3B4F70' : '#CBD5E1',
                },
                '&.Mui-focused .MuiOutlinedInput-notchedOutline': {
                  borderColor: '#059669',
                  borderWidth: '1.5px',
                },
                '&.Mui-focused': {
                  boxShadow: '0 0 0 3px rgba(5, 150, 105, 0.16)',
                },
                '&.Mui-disabled': {
                  backgroundColor: isDark ? '#0F172A' : '#F8FAFC',
                  color: '#64748B',
                },
                '&.Mui-disabled .MuiOutlinedInput-notchedOutline': {
                  borderColor: isDark ? '#1E293B' : '#E2E8F0',
                },
              },
            },
          },
          MuiPickersOutlinedInput: {
            styleOverrides: {
              root: {
                borderRadius: 12,
                backgroundColor: isDark ? '#162238' : '#FFFFFF',
                fontSize: '0.875rem',
                fontWeight: 500,
                color: isDark ? '#F1F5F9' : '#0F172A',
                transition:
                  'border-color 150ms ease, box-shadow 150ms ease, background-color 150ms ease',
                '& .MuiPickersOutlinedInput-notchedOutline': {
                  borderColor: isDark ? '#26354D' : '#E2E8F0',
                },
                '&:hover .MuiPickersOutlinedInput-notchedOutline': {
                  borderColor: isDark ? '#3B4F70' : '#CBD5E1',
                },
                '&.Mui-focused .MuiPickersOutlinedInput-notchedOutline': {
                  borderColor: '#059669',
                  borderWidth: '1.5px',
                },
                '&.Mui-focused': {
                  boxShadow: '0 0 0 3px rgba(5, 150, 105, 0.16)',
                },
                '&.Mui-disabled': {
                  backgroundColor: isDark ? '#0F172A' : '#F8FAFC',
                  color: '#64748B',
                },
              },
            },
          },
          MuiPaper: {
            styleOverrides: {
              root: {
                backgroundImage: 'none',
                backgroundColor: isDark ? '#111C2E' : '#FFFFFF',
                borderRadius: 16,
                border: isDark ? '1px solid #26354D' : '1px solid #E2E8F0',
                boxShadow: isDark
                  ? '0 20px 45px -12px rgba(2, 6, 23, 0.65)'
                  : '0 18px 40px -12px rgba(15, 23, 42, 0.18)',
              },
            },
          },
          MuiMenuItem: {
            styleOverrides: {
              root: {
                borderRadius: 10,
                margin: '2px 6px',
                padding: '8px 12px',
                fontSize: '0.8125rem',
                fontWeight: 500,
                lineHeight: 1.35,
                whiteSpace: 'normal',
                overflowWrap: 'anywhere',
                color: isDark ? '#E2E8F0' : '#1E293B',
                minHeight: 36,
                transition: 'background-color 120ms ease, color 120ms ease',
                '&:hover': {
                  backgroundColor: isDark ? '#1E293B' : '#F1F5F9',
                },
                '&.Mui-selected': {
                  backgroundColor: isDark
                    ? 'rgba(16, 185, 129, 0.16)'
                    : 'rgba(5, 150, 105, 0.10)',
                  color: isDark ? '#6EE7B7' : '#065F46',
                  fontWeight: 700,
                },
                '&.Mui-selected:hover': {
                  backgroundColor: isDark
                    ? 'rgba(16, 185, 129, 0.24)'
                    : 'rgba(5, 150, 105, 0.16)',
                },
              },
            },
          },
          MuiPickersCalendarHeader: {
            styleOverrides: {
              label: {
                fontWeight: 700,
                color: isDark ? '#F1F5F9' : '#0F172A',
              },
              switchViewButton: {
                color: isDark ? '#94A3B8' : '#475569',
              },
            },
          },
          MuiDayCalendar: {
            styleOverrides: {
              weekDayLabel: {
                fontWeight: 700,
                color: isDark ? '#94A3B8' : '#64748B',
              },
            },
          },
          MuiPickersDay: {
            styleOverrides: {
              root: {
                borderRadius: 10,
                fontSize: '0.8125rem',
                fontWeight: 600,
                color: isDark ? '#E2E8F0' : '#0F172A',
                '&:hover': {
                  backgroundColor: isDark ? '#1E293B' : '#ECFDF5',
                  color: isDark ? '#6EE7B7' : '#065F46',
                },
                '&.Mui-selected': {
                  backgroundColor: '#059669',
                  color: '#FFFFFF',
                  fontWeight: 700,
                },
                '&.Mui-selected:hover': {
                  backgroundColor: '#047857',
                },
                '&.MuiPickersDay-today:not(.Mui-selected)': {
                  borderColor: '#10B981',
                  color: isDark ? '#6EE7B7' : '#047857',
                },
              },
            },
          },
          MuiYearCalendar: {
            styleOverrides: {
              button: {
                borderRadius: 10,
                fontWeight: 600,
                color: isDark ? '#E2E8F0' : '#0F172A',
                '&.Mui-selected': {
                  backgroundColor: '#059669',
                  color: '#FFFFFF',
                },
              },
            },
          },
        },
      }),
    [isDark]
  );

  return (
    <ThemeProvider theme={sellerDeskMuiTheme}>
      <LocalizationProvider dateAdapter={AdapterDayjs}>
        {children}
      </LocalizationProvider>
    </ThemeProvider>
  );
}
