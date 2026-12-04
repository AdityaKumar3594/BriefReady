/** @type {import('tailwindcss').Config} */
// Colors sourced directly from briefready_design_system.md
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        // Primary
        primary: {
          light: '#004AC6',
          DEFAULT: '#B4C5FF',
          dark: '#B4C5FF',
          container: '#2563EB',
          'on-container': '#EEEFFF',
        },
        // Surfaces (dark theme)
        surface: {
          DEFAULT: '#11131B',
          dim: '#11131B',
          bright: '#373942',
          'container-lowest': '#0C0E16',
          'container-low': '#191B23',
          container: '#1D1F27',
          'container-high': '#282A32',
          'container-highest': '#32343D',
        },
        // Status colors (dark)
        confirmed: {
          DEFAULT: '#4ADE80',
          container: '#14532D',
          'on-container': '#BBF7D0',
        },
        unclear: {
          DEFAULT: '#FBBF24',
          container: '#78350F',
          'on-container': '#FEF3C7',
        },
        conflict: {
          DEFAULT: '#F87171',
          container: '#7F1D1D',
          'on-container': '#FEE2E2',
        },
        missing: {
          DEFAULT: '#9CA3AF',
          container: '#374151',
          'on-container': '#E5E7EB',
        },
        'ai-suggestion': {
          DEFAULT: '#60A5FA',
          container: '#1E3A8A',
          'on-container': '#DBEAFE',
        },
        // Outline
        outline: {
          DEFAULT: '#8D90A0',
          variant: '#434655',
        },
        // On-surface
        'on-surface': {
          DEFAULT: '#E1E2ED',
          variant: '#C3C6D7',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'monospace'],
      },
      fontSize: {
        'display': ['36px', { lineHeight: '44px', letterSpacing: '-0.75px', fontWeight: '600' }],
        'headline-lg': ['24px', { lineHeight: '32px', letterSpacing: '-0.4px', fontWeight: '600' }],
        'headline-md': ['18px', { lineHeight: '26px', letterSpacing: '-0.2px', fontWeight: '600' }],
        'headline-sm': ['15px', { lineHeight: '22px', letterSpacing: '-0.1px', fontWeight: '600' }],
        'body-lg': ['15px', { lineHeight: '24px', letterSpacing: '0px' }],
        'body-md': ['14px', { lineHeight: '21px', letterSpacing: '0px' }],
        'body-sm': ['12px', { lineHeight: '18px', letterSpacing: '0.1px' }],
        'label-lg': ['13px', { lineHeight: '18px', letterSpacing: '0px', fontWeight: '500' }],
        'label-md': ['12px', { lineHeight: '16px', letterSpacing: '0.1px', fontWeight: '500' }],
        'label-sm': ['11px', { lineHeight: '14px', letterSpacing: '0.2px', fontWeight: '500' }],
      },
      borderRadius: {
        sm: '6px',
        DEFAULT: '8px',
        md: '10px',
        lg: '12px',
        xl: '16px',
      },
      transitionDuration: {
        'state': '100ms',
        'surface': '200ms',
      },
      spacing: {
        '4.5': '18px',
        '13': '52px',
        '15': '60px',
        '18': '72px',
      },
    },
  },
  plugins: [],
};
