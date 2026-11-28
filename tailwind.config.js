/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        claude: {
          bg: 'rgb(var(--bg-primary) / <alpha-value>)',
          sidebar: 'rgb(var(--bg-sidebar) / <alpha-value>)',
          surface: 'rgb(var(--bg-surface) / <alpha-value>)',
          surfaceHover: 'rgb(var(--bg-surface-hover) / <alpha-value>)',
          input: 'rgb(var(--bg-input) / <alpha-value>)',
          code: 'rgb(var(--bg-code) / <alpha-value>)',
          border: 'var(--border-subtle)',
          borderStrong: 'var(--border-strong)',
          text: 'rgb(var(--text-primary) / <alpha-value>)',
          textSecondary: 'rgb(var(--text-secondary) / <alpha-value>)',
          textMuted: 'rgb(var(--text-muted) / <alpha-value>)',
          accent: '#7C5CFF',
          accentHover: '#6A48F5',
          accentCyan: '#22D3EE',
          accentSoft: 'rgba(124, 92, 255, 0.14)',
        },
      },
      fontFamily: {
        serif: ['Newsreader', 'Georgia', 'Cambria', '"Times New Roman"', 'serif'],
        sans: ['Inter', '-apple-system', 'BlinkMacSystemFont', '"Segoe UI"', 'Roboto', 'sans-serif'],
        mono: ['"JetBrains Mono"', '"Cascadia Code"', 'Consolas', 'monospace'],
      },
      borderRadius: {
        composer: '20px',
      },
    },
  },
  plugins: [],
};
