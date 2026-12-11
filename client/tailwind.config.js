/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        navy: {
          50: '#EEF3FA',
          100: '#D9E4F5',
          200: '#B3C8EB',
          300: '#82A6DF',
          400: '#4F80CE',
          500: '#2E5CA8',
          600: '#234785',
          700: '#1B3463',
          800: '#132547',
          900: '#0C1830',
          950: '#060D1C',
        },
        coral: {
          50: '#FFF2F0',
          100: '#FFE0DB',
          200: '#FFC2B8',
          300: '#FF9B8C',
          400: '#FF7D6B',
          500: '#FF5E4D',
          600: '#E64332',
          700: '#C02F20',
          800: '#9B271B',
          900: '#7D231A',
          950: '#44100B',
        },
      },
      boxShadow: {
        'coral-glow': '0 10px 30px -10px rgba(255, 94, 77, 0.45)',
        'blue-glow': '0 10px 30px -10px rgba(59, 130, 246, 0.4)',
        'navy-card': '0 20px 45px -15px rgba(2, 6, 18, 0.75)',
      },
    },
  },
  plugins: [],
};
