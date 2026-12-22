/** @type {import('tailwindcss').Config} */
module.exports = {
    darkMode: ["class"],
    content: [
    "./src/**/*.{js,jsx,ts,tsx}",
    "./public/index.html"
  ],
  theme: {
    extend: {
      fontFamily: {
        display: ['"Archivo Narrow"', '"Noto Sans Devanagari"', 'sans-serif'],
        sans: ['"Archivo Narrow"', '"Noto Sans Devanagari"', 'sans-serif'],
        header: ['"Archivo Narrow"', '"Noto Sans Devanagari"', 'sans-serif'],
      },
      colors: {
        ink: 'rgb(var(--brand-ink-rgb) / <alpha-value>)',
        paper: 'rgb(var(--brand-paper-rgb) / <alpha-value>)',
        smoke: 'rgb(var(--brand-smoke-rgb) / <alpha-value>)',
        line: 'rgb(var(--brand-line-rgb) / <alpha-value>)',
        charcoal: 'rgb(var(--brand-charcoal-rgb) / <alpha-value>)',
        concrete: 'rgb(var(--brand-concrete-rgb) / <alpha-value>)',
        rust: 'rgb(var(--brand-rust-rgb) / <alpha-value>)',
        white: 'rgb(var(--brand-white-rgb) / <alpha-value>)',
        black: 'rgb(var(--brand-ink-rgb) / <alpha-value>)',
        neutral: {
          50: '#FBFAF7',
          100: '#F4F2EE',
          200: '#E4E0D9',
          300: '#D8D4CD',
          400: '#AAA59D',
          500: '#827D75',
          600: '#6E6C68',
          700: '#514F4B',
          800: '#393837',
          900: '#242424',
          950: '#121212',
        },
        background: 'hsl(var(--background))',
        foreground: 'hsl(var(--foreground))',
        card: {
          DEFAULT: 'hsl(var(--card))',
          foreground: 'hsl(var(--card-foreground))'
        },
        popover: {
          DEFAULT: 'hsl(var(--popover))',
          foreground: 'hsl(var(--popover-foreground))'
        },
        primary: {
          DEFAULT: 'hsl(var(--primary))',
          foreground: 'hsl(var(--primary-foreground))'
        },
        secondary: {
          DEFAULT: 'hsl(var(--secondary))',
          foreground: 'hsl(var(--secondary-foreground))'
        },
        muted: {
          DEFAULT: 'hsl(var(--muted))',
          foreground: 'hsl(var(--muted-foreground))'
        },
        accent: {
          DEFAULT: 'hsl(var(--accent))',
          foreground: 'hsl(var(--accent-foreground))'
        },
        destructive: {
          DEFAULT: 'hsl(var(--destructive))',
          foreground: 'hsl(var(--destructive-foreground))'
        },
        border: 'hsl(var(--border))',
        input: 'hsl(var(--input))',
        ring: 'hsl(var(--ring))'
      },
      keyframes: {
        'accordion-down': {
          from: { height: '0' },
          to: { height: 'var(--radix-accordion-content-height)' }
        },
        'accordion-up': {
          from: { height: 'var(--radix-accordion-content-height)' },
          to: { height: '0' }
        }
      },
      animation: {
        'accordion-down': 'accordion-down 0.2s ease-out',
        'accordion-up': 'accordion-up 0.2s ease-out'
      }
    }
  },
  plugins: [require("tailwindcss-animate")],
};
