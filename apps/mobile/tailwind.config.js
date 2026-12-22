/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./app/**/*.{ts,tsx}', './src/**/*.{ts,tsx}'],
  presets: [require('nativewind/preset')],
  theme: {
    extend: {
      colors: {
        // EV Care 360 automotive palette (mirrors apps/web design tokens v2)
        electric: { 50: '#EEF4FE', 100: '#DCE7FB', 200: '#B9CCF4', 300: '#8FAEEA', 400: '#5B8EEA', 500: '#2F63D0', 600: '#1649B8', 700: '#123C99', 800: '#102F75', 900: '#0E285F', DEFAULT: '#1649B8' },
        navy: { 50: '#F7F8FA', 100: '#E9EBEE', 200: '#D2D6DC', 300: '#AAB2BC', 400: '#7C8794', 500: '#515B68', 600: '#363D47', 700: '#24282D', 800: '#171A1F', 900: '#101214', 950: '#0A0C0E', DEFAULT: '#101214' },
        cyan: { 50: '#F0F4FB', 100: '#DFE9F7', 200: '#C2D3EF', 300: '#99B5E1', 400: '#6390D3', 500: '#3367B8', 600: '#225CC7', 700: '#1B4BA6', DEFAULT: '#225CC7' },
        emerald: { 50: '#EDF7F1', 100: '#D6EEE0', 200: '#AEDDC4', 300: '#7BC6A0', 400: '#45A87A', 500: '#1F8A58', 600: '#16794A', 700: '#11603A', DEFAULT: '#16794A' },
        amber: { 50: '#FDF6EC', 100: '#FAE9D2', 200: '#F3D2A3', 300: '#E8B36B', 400: '#D98F2E', 500: '#B86A05', 600: '#A65D00', DEFAULT: '#A65D00' },
        red: { 50: '#FCF3F3', 100: '#F9E3E3', 200: '#F2C6C6', 300: '#E69B9B', 400: '#DA6A6A', 500: '#C83232', 600: '#B02A2A', 700: '#922323', DEFAULT: '#C83232' },
        violet: { 50: '#F1F4F8', 100: '#E2E8F0', 200: '#C6D2E0', 300: '#9FB2C8', 400: '#7189A5', 500: '#4E6785', 600: '#3E5675', DEFAULT: '#3E5675' },
        blue: { 50: '#EEF4FE', 100: '#DCE7FB', 200: '#B9CCF4', 300: '#8FAEEA', 400: '#5B8EEA', 500: '#2F63D0', 600: '#1649B8', 700: '#123C99', DEFAULT: '#1649B8' },
        sky: { 50: '#F0F5FC', 100: '#E0ECFA', 200: '#C0D6F3', 400: '#5F92DA', 600: '#225CC7', 700: '#1B4BA6', DEFAULT: '#225CC7' },
        slate: { 50: '#F7F8FA', 100: '#F0F2F5', 200: '#E3E6EA', 300: '#CBD0D7', 400: '#98A1AB', 500: '#66717D', 600: '#4C5560', 700: '#363D47', 800: '#24282D', 900: '#171A1F', 950: '#0D0F12', DEFAULT: '#66717D' },
        canvas: '#F7F8FA',
        critical: '#C83232',
        studio: '#EEF1F5',
      },
      fontFamily: {
        sans: ['Inter_400Regular'],
        medium: ['Inter_500Medium'],
        semibold: ['Inter_600SemiBold'],
        bold: ['Inter_700Bold'],
        display: ['Manrope_600SemiBold'],
        tamil: ['NotoSansTamil_400Regular'],
      },
      borderRadius: { card: '14px' },
    },
  },
  plugins: [],
};
