/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{vue,js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        primary: '#1a2332',
        'primary-light': '#2c3e50',
        bg: '#f4f7f6',
        'card-bg': '#ffffff',
        'accent-blue': '#3498db',
        'accent-green': '#27ae60',
        'accent-dark': '#34495e',
        'text-muted': '#95a5a6',
        q1: '#27ae60',
        q2: '#2980b9',
        q3: '#95a5a6',
        q4: '#c0392b',
      },
      borderRadius: {
        'card': '12px',
      },
      boxShadow: {
        'card': '0 2px 4px rgba(0, 0, 0, 0.06)',
        'card-hover': '0 4px 12px rgba(0, 0, 0, 0.08)',
      }
    },
  },
  plugins: [],
}
