/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: {
        display: ['"Plus Jakarta Sans"', '"Instrument Sans"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        sans: ['"Instrument Sans"', '"Plus Jakarta Sans"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
      colors: {
        navy: {
          950: '#09090b',
          900: '#111115',
          800: '#18181f',
          700: '#27272f',
        },
        carbon: {
          950: '#09090b',
          900: '#101014',
          850: '#141419',
          800: '#191920',
          700: '#27272e',
        },
        accent: {
          50: '#eef2ff',
          100: '#e0e7ff',
          400: '#818cf8',
          500: '#6366f1',
          600: '#4f46e5',
          700: '#4338ca',
        },
      },
      boxShadow: {
        soft: '0 1px 2px rgba(0, 0, 0, 0.04), 0 0 0 1px rgba(0, 0, 0, 0.03)',
        card: '0 8px 28px -12px rgba(0, 0, 0, 0.14), 0 1px 2px rgba(0, 0, 0, 0.05)',
        elevated: '0 18px 50px -18px rgba(0, 0, 0, 0.35), 0 2px 8px rgba(0, 0, 0, 0.08)',
        'dark-bevel': 'inset 0 1px 0 0 rgba(255, 255, 255, 0.06)',
      },
      transitionTimingFunction: {
        bounce: 'cubic-bezier(0.34, 1.56, 0.64, 1)',
      },
      animation: {
        'fade-in': 'fadeIn 0.25s ease-out',
        'slide-up': 'slideUp 0.35s cubic-bezier(0.16, 1, 0.3, 1)',
        'bounce-pop': 'bouncePop 0.38s cubic-bezier(0.34, 1.56, 0.64, 1)',
      },
      keyframes: {
        fadeIn: {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        slideUp: {
          '0%': { opacity: '0', transform: 'translateY(10px) scale(0.985)' },
          '100%': { opacity: '1', transform: 'translateY(0) scale(1)' },
        },
        bouncePop: {
          '0%': { transform: 'scale(0.93)' },
          '55%': { transform: 'scale(1.045)' },
          '80%': { transform: 'scale(0.985)' },
          '100%': { transform: 'scale(1)' },
        },
      },
    },
  },
  plugins: [],
};
