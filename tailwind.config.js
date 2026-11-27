/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        'll-bg': 'var(--ll-bg)',
        'll-bg-2': 'var(--ll-bg-2)',
        'll-surface': 'var(--ll-surface)',
        'll-surface-elevated': 'var(--ll-surface-elevated)',
        'll-primary': 'var(--ll-primary)',
        'll-primary-accessible': 'var(--ll-primary-accessible)',
        'll-electric': 'var(--ll-electric)',
        'll-accent': 'var(--ll-accent)',
        'll-navy': 'var(--ll-navy)',
        'll-muted': 'var(--ll-muted)',
        'll-border': 'var(--ll-border)',
        'll-success': 'var(--ll-success)',
        'll-warning': 'var(--ll-warning)',
        'll-danger': 'var(--ll-danger)',
      },
      fontFamily: {
        display: ['"Plus Jakarta Sans"', 'system-ui', 'sans-serif'],
        sans: ['"Inter"', 'system-ui', 'sans-serif'],
        mono: ['"Red Hat Mono"', 'ui-monospace', 'monospace'],
      },
      borderRadius: {
        'll-sm': '10px',
        'll-md': '14px',
        'll-lg': '20px',
        'll-xl': '26px',
      },
      boxShadow: {
        'll-card': '0 10px 30px -10px rgba(55, 139, 238, 0.14), 0 2px 8px -2px rgba(23, 50, 79, 0.05)',
        'll-glow': '0 12px 32px -8px rgba(85, 200, 255, 0.35), 0 4px 12px -2px rgba(55, 139, 238, 0.25)',
        'll-orb': '0 0 36px rgba(85, 200, 255, 0.45), 0 0 72px rgba(55, 139, 238, 0.22)',
      },
      backgroundImage: {
        'electric-gradient': 'linear-gradient(135deg, #378BEE 0%, #55C8FF 52%, #8BDFFF 100%)',
        'electric-line': 'linear-gradient(90deg, transparent 0%, #378BEE 35%, #55C8FF 65%, transparent 100%)',
      },
    },
  },
  plugins: [],
};
