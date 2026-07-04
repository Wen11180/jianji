/** @type {import('tailwindcss').Config} */
export default {
  content: ['./src/renderer/index.html', './src/renderer/src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: '#17211b',
        panel: '#f7f7f4',
        accent: '#0f7a6c'
      }
    }
  },
  plugins: []
}
