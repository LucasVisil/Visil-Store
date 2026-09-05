/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{vue,js,ts}'],
  theme: {
    extend: {
      colors: {
        // Lidas de LojaConfig em tempo de execução: nenhuma cor de marca fica no código.
        primaria: 'var(--color-primary)',
        secundaria: 'var(--color-secondary)',
        'primaria-contraste': 'var(--color-primary-contrast)',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
      },
    },
  },
  plugins: [require('@tailwindcss/forms')],
};
