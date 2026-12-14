/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        hohai: {
          50: '#F3F8FC',
          100: '#E3EFF9',
          200: '#C4DEF2',
          300: '#93C5E8',
          400: '#00A6D6',
          500: '#0B84C0',
          600: '#0A6CA8',
          700: '#004B97',
          800: '#013D7B',
          900: '#022F5E',
        },
        ink: {
          900: '#0B1B2B',
          700: '#22364A',
          500: '#51677D',
          400: '#7B8FA3',
          300: '#A9B9C7',
        },
        ok: '#10B981',
        warn: '#F59E0B',
        danger: '#F43F5E',
      },
      fontFamily: {
        sans: ['"PingFang SC"', '"Microsoft YaHei"', '"Noto Sans SC"', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        soft: '0 6px 24px -10px rgba(0, 75, 151, 0.18)',
        card: '0 10px 30px -18px rgba(9, 42, 74, 0.35)',
        float: '0 18px 40px -20px rgba(0, 75, 151, 0.45)',
        glow: '0 0 0 4px rgba(0, 166, 214, 0.16)',
      },
      borderRadius: {
        '2.5xl': '1.375rem',
        '3xl': '1.75rem',
      },
      keyframes: {
        floaty: {
          '0%,100%': { transform: 'translateY(0)' },
          '50%': { transform: 'translateY(-6px)' },
        },
        breathe: {
          '0%,100%': { transform: 'scale(1)', opacity: '1' },
          '50%': { transform: 'scale(1.045)', opacity: '0.92' },
        },
        blink: {
          '0%,92%,100%': { transform: 'scaleY(1)' },
          '95%': { transform: 'scaleY(0.08)' },
        },
        shimmer: {
          '0%': { backgroundPosition: '-200% 0' },
          '100%': { backgroundPosition: '200% 0' },
        },
        popIn: {
          '0%': { opacity: '0', transform: 'translateY(16px) scale(0.96)' },
          '100%': { opacity: '1', transform: 'translateY(0) scale(1)' },
        },
        fadeIn: {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        slideUp: {
          '0%': { transform: 'translateY(100%)' },
          '100%': { transform: 'translateY(0)' },
        },
        ripple: {
          '0%': { transform: 'scale(0.8)', opacity: '0.5' },
          '100%': { transform: 'scale(2.2)', opacity: '0' },
        },
      },
      animation: {
        floaty: 'floaty 4s ease-in-out infinite',
        breathe: 'breathe 3.4s ease-in-out infinite',
        blink: 'blink 5s ease-in-out infinite',
        shimmer: 'shimmer 2.4s linear infinite',
        popIn: 'popIn 0.24s ease-out both',
        fadeIn: 'fadeIn 0.2s ease-out both',
        slideUp: 'slideUp 0.26s cubic-bezier(0.22, 1, 0.36, 1) both',
        ripple: 'ripple 1.6s ease-out infinite',
      },
    },
  },
  plugins: [],
};
