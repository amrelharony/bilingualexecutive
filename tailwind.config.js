/** @type {import('tailwindcss').Config} */
// Ported verbatim from the former inline `tailwind.config` that the Play CDN used.
// `content` scans the HTML and every app JS file because many class names are stored
// as full string literals in JS data (e.g. color: 'text-cyan-400'). The safelist
// covers the one place classes are *constructed* at runtime — index.html builds
// `'bg-' + color.replace('text-', '')` — plus the full palette as a safety net.
module.exports = {
  content: ['./index.html', './js/**/*.js'],
  safelist: [
    {
      pattern:
        /^(text|bg|border|ring|from|to|via|fill|stroke)-(slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-(50|100|200|300|400|500|600|700|800|900)$/,
    },
  ],
  theme: {
    extend: {
      colors: {
        dark: '#0f172a',
        card: '#1e293b',
        primary: '#4ade80',
        risk: '#f87171',
        warn: '#fbbf24',
        hotpink: '#f472b6',
        textMain: '#f1f5f9',
        textMuted: '#94a3b8',
        glass: 'rgba(255,255,255,0.05)',
        'glass-border': 'rgba(255,255,255,0.1)',
      },
      fontFamily: {
        mono: ['"JetBrains Mono"', 'monospace'],
        sans: ['"Inter"', 'sans-serif'],
      },
      boxShadow: {
        glow: '0 0 15px rgba(74, 222, 128, 0.1)',
        'glow-vip': '0 0 20px rgba(244, 114, 182, 0.2)',
        glass: '0 8px 32px rgba(0, 0, 0, 0.3)',
        'glass-lg': '0 12px 48px rgba(0, 0, 0, 0.4)',
        'glass-glow': '0 0 30px rgba(74, 222, 128, 0.08), 0 8px 32px rgba(0, 0, 0, 0.3)',
      },
      animation: { glitch: 'glitch 1s linear infinite' },
    },
  },
};
