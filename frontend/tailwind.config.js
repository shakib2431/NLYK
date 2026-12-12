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
        ink: '#171614',
        paper: '#F3F0E8',
        smoke: '#AAA49A',
        line: '#3B3B3B',
        charcoal: '#2A2A2A',
        concrete: '#777777',
        rust: '#7A4331',
        white: '#FBFAF7',
        black: '#171614',
        neutral: {
          50: '#F8F6F0',
          100: '#F0EDE5',
          200: '#E4E0D6',
          300: '#D5CFC4',
          400: '#AAA397',
          500: '#827B71',
          600: '#686259',
          700: '#514C44',
          800: '#393630',
          900: '#25231F',
          950: '#171614',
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
