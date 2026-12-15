import type { Config } from 'tailwindcss';

const config: Config = {
  darkMode: 'class',
  content: [
    './app/**/*.{js,ts,jsx,tsx,mdx}',
    './components/**/*.{js,ts,jsx,tsx,mdx}',
    './lib/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        navy: {
          950: '#0B1120',
          900: '#131C31',
        },
        brand: {
          50: '#ECFDF5',
          100: '#D1FAE5',
          500: '#10B981',
          600: '#006A4E',
          700: '#00523C',
        },
        bdgreen: {
          50: '#ECFDF5',
          100: '#D1FAE5',
          500: '#10B981',
          600: '#006A4E',
          700: '#00523C',
          900: '#022C22',
        },
        bdcrimson: {
          50: '#FFF1F2',
          500: '#F42A41',
          600: '#DC1E35',
        },
      },
      boxShadow: {
        soft: '0 2px 8px rgba(15, 23, 42, 0.05), 0 10px 28px rgba(15, 23, 42, 0.06)',
      },
    },
  },
  plugins: [],
};

export default config;
