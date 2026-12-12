/** @type {import('tailwindcss').Config} */
export default {
  content: ['./src/renderer/**/*.{html,ts,tsx}'],
  theme: {
    extend: {
      colors: {
        bg0: '#0d0f12', bg1: '#13161b', bg2: '#1a1e25', bg3: '#232832',
        line: '#2a303a', txt: '#d3d8e0', mute: '#8a93a2',
        up: '#2ebd85', down: '#f6465d', accent: '#4f8cff'
      },
      fontFamily: { sans: ['Segoe UI', 'Inter', 'system-ui', 'sans-serif'], mono: ['Cascadia Mono', 'Consolas', 'monospace'] }
    }
  },
  plugins: []
}
