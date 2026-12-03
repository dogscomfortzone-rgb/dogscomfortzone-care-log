/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./*.{js,ts,jsx,tsx}",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        cream: '#FAF7F2',
        sand: '#F5EFE6',
        cocoa: '#7C5E44',
        darkcocoa: '#4A3828',
        caramel: '#A38266',
        morandi: '#C98A82',
        sage: '#6B8E78',
      }
    },
  },
  plugins: [],
}
