import { ThemeProvider, createTheme } from '@mui/material/styles';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { AdapterDayjs } from '@mui/x-date-pickers/AdapterDayjs';

const sellerDeskMuiTheme = createTheme({
  palette: {
    mode: 'light',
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
      primary: '#0F172A',
      secondary: '#475569',
    },
    background: {
      paper: '#FFFFFF',
      default: '#F8FAFC',
    },
    divider: '#E2E8F0',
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
          backgroundColor: '#FFFFFF',
          transition: 'border-color 150ms ease, box-shadow 150ms ease, background-color 150ms ease',
          '& .MuiOutlinedInput-notchedOutline': {
            borderColor: '#E2E8F0',
            transition: 'border-color 150ms ease',
          },
          '&:hover .MuiOutlinedInput-notchedOutline': {
            borderColor: '#CBD5E1',
          },
          '&.Mui-focused .MuiOutlinedInput-notchedOutline': {
            borderColor: '#059669',
            borderWidth: '1.5px',
          },
          '&.Mui-focused': {
            boxShadow: '0 0 0 3px rgba(5, 150, 105, 0.14)',
          },
          '&.Mui-disabled': {
            backgroundColor: '#F8FAFC',
            color: '#64748B',
          },
          '&.Mui-disabled .MuiOutlinedInput-notchedOutline': {
            borderColor: '#E2E8F0',
          },
        },
      },
    },
    MuiPickersOutlinedInput: {
      styleOverrides: {
        root: {
          borderRadius: 12,
          backgroundColor: '#FFFFFF',
          fontSize: '0.875rem',
          fontWeight: 500,
          color: '#0F172A',
          transition: 'border-color 150ms ease, box-shadow 150ms ease, background-color 150ms ease',
          '& .MuiPickersOutlinedInput-notchedOutline': {
            borderColor: '#E2E8F0',
          },
          '&:hover .MuiPickersOutlinedInput-notchedOutline': {
            borderColor: '#CBD5E1',
          },
          '&.Mui-focused .MuiPickersOutlinedInput-notchedOutline': {
            borderColor: '#059669',
            borderWidth: '1.5px',
          },
          '&.Mui-focused': {
            boxShadow: '0 0 0 3px rgba(5, 150, 105, 0.14)',
          },
          '&.Mui-disabled': {
            backgroundColor: '#F8FAFC',
            color: '#64748B',
          },
        },
      },
    },
    MuiPaper: {
      styleOverrides: {
        root: {
          backgroundImage: 'none',
          borderRadius: 16,
          border: '1px solid #E2E8F0',
          boxShadow: '0 18px 40px -12px rgba(15, 23, 42, 0.18)',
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
          color: '#1E293B',
          minHeight: 36,
          transition: 'background-color 120ms ease, color 120ms ease',
          '&:hover': {
            backgroundColor: '#F1F5F9',
          },
          '&.Mui-selected': {
            backgroundColor: 'rgba(5, 150, 105, 0.10)',
            color: '#065F46',
            fontWeight: 700,
          },
          '&.Mui-selected:hover': {
            backgroundColor: 'rgba(5, 150, 105, 0.16)',
          },
        },
      },
    },
    MuiPickersDay: {
      styleOverrides: {
        root: {
          borderRadius: 10,
          fontSize: '0.8125rem',
          fontWeight: 600,
          color: '#0F172A',
          '&:hover': {
            backgroundColor: '#ECFDF5',
            color: '#065F46',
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
            color: '#047857',
          },
        },
      },
    },
    MuiYearCalendar: {
      styleOverrides: {
        button: {
          borderRadius: 10,
          fontWeight: 600,
          '&.Mui-selected': {
            backgroundColor: '#059669',
            color: '#FFFFFF',
          },
        },
      },
    },
  },
});

export default function AppMuiProvider({ children }) {
  return (
    <ThemeProvider theme={sellerDeskMuiTheme}>
      <LocalizationProvider dateAdapter={AdapterDayjs}>
        {children}
      </LocalizationProvider>
    </ThemeProvider>
  );
}
