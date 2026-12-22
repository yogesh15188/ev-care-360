import type { Config } from 'tailwindcss';
import animate from 'tailwindcss-animate';

/**
 * EV Care 360 — Design tokens (v2 · Premium Automotive Minimalism)
 *
 * Palette: Porcelain White #F7F8FA · Pure White #FFFFFF · Carbon Black #101214 · Graphite #24282D
 *          Steel Grey #66717D · Platinum Grey #E3E6EA · Deep Automotive Blue #1649B8 · Midnight Navy #102444
 *          Ice Blue #EAF1FC · Obsidian #0D0F12 · Carbon Surface #171A1F · Elevated Graphite #20242B
 *          Titanium Grey #929BA8 · Pearl White #F4F6F8 · Signature Blue #79A9FF
 * Status:  Success #16794A · Warning #A65D00 · Critical #C83232 · Information #225CC7
 *
 * Tailwind's default blue/sky/cyan/emerald/amber/red/violet ramps are intentionally
 * overridden with the automotive palette so every existing utility class resolves
 * to the new identity without changing business components.
 */
export default {
  darkMode: ['class'],
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    container: { center: true, padding: '1.5rem', screens: { '2xl': '1440px' } },
    extend: {
      fontFamily: {
        sans: ['"Inter Variable"', 'Inter', '"Noto Sans Tamil"', 'system-ui', 'sans-serif'],
        display: ['"Manrope Variable"', 'Manrope', '"Noto Sans Tamil"', '"Inter Variable"', 'sans-serif'],
        tamil: ['"Noto Sans Tamil"', '"Inter Variable"', 'sans-serif'],
      },
      colors: {
        border: 'hsl(var(--border))',
        input: 'hsl(var(--input))',
        ring: 'hsl(var(--ring))',
        background: 'hsl(var(--background))',
        foreground: 'hsl(var(--foreground))',
        primary: { DEFAULT: 'hsl(var(--primary))', foreground: 'hsl(var(--primary-foreground))', soft: 'hsl(var(--primary-soft))' },
        secondary: { DEFAULT: 'hsl(var(--secondary))', foreground: 'hsl(var(--secondary-foreground))' },
        destructive: { DEFAULT: 'hsl(var(--destructive))', foreground: 'hsl(var(--destructive-foreground))' },
        success: { DEFAULT: 'hsl(var(--success))', foreground: 'hsl(var(--success-foreground))' },
        warning: { DEFAULT: 'hsl(var(--warning))', foreground: 'hsl(var(--warning-foreground))' },
        info: { DEFAULT: 'hsl(var(--info))', foreground: 'hsl(var(--info-foreground))' },
        muted: { DEFAULT: 'hsl(var(--muted))', foreground: 'hsl(var(--muted-foreground))' },
        accent: { DEFAULT: 'hsl(var(--accent))', foreground: 'hsl(var(--accent-foreground))' },
        popover: { DEFAULT: 'hsl(var(--popover))', foreground: 'hsl(var(--popover-foreground))' },
        card: { DEFAULT: 'hsl(var(--card))', foreground: 'hsl(var(--card-foreground))' },

        // Automotive brand palette (kept as names for existing components)
        electric: { 50: '#EEF4FE', 100: '#DCE7FB', 200: '#B9CCF4', 300: '#8FAEEA', 400: '#5B8EEA', 500: '#2F63D0', 600: '#1649B8', 700: '#123C99', 800: '#102F75', 900: '#0E285F', DEFAULT: '#1649B8' },
        navy: { 50: '#F7F8FA', 100: '#E9EBEE', 200: '#D2D6DC', 300: '#AAB2BC', 400: '#7C8794', 500: '#515B68', 600: '#363D47', 700: '#24282D', 800: '#171A1F', 900: '#101214', 950: '#0A0C0E', DEFAULT: '#101214' },
        cyan: { 50: '#F0F4FB', 100: '#DFE9F7', 200: '#C2D3EF', 300: '#99B5E1', 400: '#6390D3', 500: '#3367B8', 600: '#225CC7', 700: '#1B4BA6', DEFAULT: '#225CC7' },
        emerald: { 50: '#EDF7F1', 100: '#D6EEE0', 200: '#AEDDC4', 300: '#7BC6A0', 400: '#45A87A', 500: '#1F8A58', 600: '#16794A', 700: '#11603A', 800: '#0E4C2F', 900: '#0B3D26', DEFAULT: '#16794A' },
        amber: { 50: '#FDF6EC', 100: '#FAE9D2', 200: '#F3D2A3', 300: '#E8B36B', 400: '#D98F2E', 500: '#B86A05', 600: '#A65D00', 700: '#854B00', 800: '#6A3C03', 900: '#573206', DEFAULT: '#A65D00' },
        red: { 50: '#FCF3F3', 100: '#F9E3E3', 200: '#F2C6C6', 300: '#E69B9B', 400: '#DA6A6A', 500: '#C83232', 600: '#B02A2A', 700: '#922323', 800: '#771F1F', 900: '#621B1B', DEFAULT: '#C83232' },
        violet: { 50: '#F1F4F8', 100: '#E2E8F0', 200: '#C6D2E0', 300: '#9FB2C8', 400: '#7189A5', 500: '#4E6785', 600: '#3E5675', 700: '#32465F', 800: '#2A3A4F', 900: '#232F3F', DEFAULT: '#3E5675' },
        blue: { 50: '#EEF4FE', 100: '#DCE7FB', 200: '#B9CCF4', 300: '#8FAEEA', 400: '#5B8EEA', 500: '#2F63D0', 600: '#1649B8', 700: '#123C99', 800: '#102F75', 900: '#0E285F', DEFAULT: '#1649B8' },
        sky: { 50: '#F0F5FC', 100: '#E0ECFA', 200: '#C0D6F3', 300: '#97BAE8', 400: '#5F92DA', 500: '#2F6BC4', 600: '#225CC7', 700: '#1B4BA6', 800: '#163C85', 900: '#142F63', DEFAULT: '#225CC7' },
        slate: { 50: '#F7F8FA', 100: '#F0F2F5', 200: '#E3E6EA', 300: '#CBD0D7', 400: '#98A1AB', 500: '#66717D', 600: '#4C5560', 700: '#363D47', 800: '#24282D', 900: '#171A1F', 950: '#0D0F12', DEFAULT: '#66717D' },
      },
      borderRadius: {
        lg: 'var(--radius)',
        md: 'calc(var(--radius) - 2px)',
        sm: 'calc(var(--radius) - 4px)',
        xl: 'calc(var(--radius) + 4px)',
        '2xl': 'calc(var(--radius) + 6px)',
      },
      boxShadow: {
        soft: '0 1px 2px 0 rgb(16 18 20 / 0.04), 0 4px 14px -6px rgb(16 18 20 / 0.08)',
        lift: '0 2px 4px 0 rgb(16 18 20 / 0.05), 0 16px 36px -14px rgb(16 18 20 / 0.18)',
        glow: '0 0 0 1px hsl(var(--primary) / 0.28)',
        'inner-line': 'inset 0 1px 0 0 rgb(255 255 255 / 0.05)',
      },
      backgroundImage: {
        'grid-light':
          'linear-gradient(to right, rgb(16 18 20 / 0.035) 1px, transparent 1px), linear-gradient(to bottom, rgb(16 18 20 / 0.035) 1px, transparent 1px)',
        'grid-dark': 'linear-gradient(to right, rgb(255 255 255 / 0.04) 1px, transparent 1px), linear-gradient(to bottom, rgb(255 255 255 / 0.04) 1px, transparent 1px)',
        'hero-glow': 'radial-gradient(70% 80% at 80% 0%, rgb(22 73 184 / 0.10) 0%, transparent 60%)',
      },
      keyframes: {
        'pulse-ring': {
          '0%': { boxShadow: '0 0 0 0 rgb(200 50 50 / 0.35)' },
          '70%': { boxShadow: '0 0 0 8px rgb(200 50 50 / 0)' },
          '100%': { boxShadow: '0 0 0 0 rgb(200 50 50 / 0)' },
        },
        shimmer: { '100%': { transform: 'translateX(100%)' } },
      },
      animation: {
        'pulse-ring': 'pulse-ring 2.4s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        shimmer: 'shimmer 1.6s infinite',
      },
      transitionDuration: { DEFAULT: '150ms' },
    },
  },
  plugins: [animate],
} satisfies Config;
