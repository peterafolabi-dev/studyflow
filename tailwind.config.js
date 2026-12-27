// A hostel block at night: plum walls and sky, one warm lamp, lilac for links.
const flat = 'linear-gradient(var(--tw-gradient-from), var(--tw-gradient-from))'

module.exports = {
  darkMode: 'class',
  content: [
    './templates/**/*.html',
    './accounts/**/*.py',
    './planner/**/*.py',
    './library/**/*.py',
    './resources/**/*.py',
    './community/**/*.py',
    './campus/**/*.py',
    './campus_life/**/*.py',
    './static/js/**/*.js',
  ],
  // Labels stay in sentence case, so the capital-letter utilities are switched off.
  corePlugins: { textTransform: false, letterSpacing: false },
  theme: {
    extend: {
      fontFamily: {
        sans: ['Instrument Sans', 'system-ui', 'sans-serif'],
        display: ['Gabarito', 'Instrument Sans', 'system-ui', 'sans-serif'],
      },
      fontSize: { xs: ['0.8125rem', '1.15rem'], sm: ['0.9375rem', '1.4rem'] },
      borderRadius: { xl: '0.5rem', '2xl': '0.625rem', '3xl': '0.75rem' },
      backgroundImage: {
        'gradient-to-r': flat, 'gradient-to-l': flat, 'gradient-to-b': flat, 'gradient-to-br': flat, 'gradient-to-tr': flat,
      },
      colors: {
        lamp: { DEFAULT: '#ffc24b', soft: '#ffdc94', deep: '#8a5200' },
        slate: {
          50: '#f8f6fb', 100: '#f1eef6', 200: '#e4dfee', 300: '#cdc6dd',
          400: '#aea5c4', 500: '#7f749b', 600: '#5b4f78', 700: '#41355f',
          800: '#2d2346', 900: '#1f1735', 950: '#150f26',
        },
        brand: {
          50: '#f6f2ff', 100: '#ece5ff', 200: '#ddd1ff', 300: '#c9b8ff',
          400: '#b39cff', 500: '#8d6cf0', 600: '#6a48d2', 700: '#5736b4',
          800: '#452a90', 900: '#38236f', 950: '#251748',
        },
      },
    },
  },
}
