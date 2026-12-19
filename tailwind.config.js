/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"DM Sans"', 'system-ui', 'sans-serif'],
        serif: ['"Newsreader"', 'Georgia', 'serif'],
        display: ['"Newsreader"', 'Georgia', 'serif'],
        mono: ['"JetBrains Mono"', 'monospace'],
      },
      colors: {
        paper: {
          DEFAULT: '#FAF8F5',
          card: '#FFFFFF',
          subtle: '#F2EFE9',
          border: '#E6E2DA',
        },
        ink: {
          DEFAULT: '#141413',
          muted: '#5C5A55',
          soft: '#8A867E',
        },
        accent: {
          DEFAULT: '#C2410C',
          hover: '#9A3412',
          soft: '#FFF4ED',
        },
      },
    },
  },
  plugins: [],
};
