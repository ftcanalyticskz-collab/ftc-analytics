import type { Config } from 'tailwindcss';

const config: Config = {
  darkMode: 'class',
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        /**
         * Black, red and white -- and the same scheme inverted for daylight.
         *
         * Surfaces and text are CSS variables rather than fixed hex, which is
         * what lets one attribute on `<html>` repaint the whole site; the red
         * family below is a variable too, since pure #ff4d4d is unreadable on
         * white. The ladder is the same in both themes: page, card, row.
         */
        void: 'rgb(var(--c-void) / <alpha-value>)',
        carbon: 'rgb(var(--c-carbon) / <alpha-value>)',
        panel: 'rgb(var(--c-panel) / <alpha-value>)',
        panel2: 'rgb(var(--c-panel2) / <alpha-value>)',
        hairline: 'rgb(var(--c-hairline) / <alpha-value>)',
        ink: 'rgb(var(--c-ink) / <alpha-value>)',
        muted: 'rgb(var(--c-muted) / <alpha-value>)',
        dim: 'rgb(var(--c-dim) / <alpha-value>)',
        /**
         * The red family. Pure #ff0000 on black vibrates and is unreadable at
         * text sizes, so the primary is lifted until it clears 5:1 against the
         * page, with lighter steps for anything smaller or denser.
         */
        crimson: 'rgb(var(--c-crimson) / <alpha-value>)',
        crimsonText: 'rgb(var(--c-crimson-text) / <alpha-value>)',
        scarlet: 'rgb(var(--c-scarlet) / <alpha-value>)',
        blush: 'rgb(var(--c-blush) / <alpha-value>)',
        flare: 'rgb(var(--c-flare) / <alpha-value>)',
        /**
         * Выигранный матч -- зелёный.
         *
         * Раньше `emerald` был подвязан к серому: палитра сайта держалась на
         * красном, а исход матча различался подписью. Но полоса результатов
         * турнира -- это ряд одинаковых клеток без подписей, и в сером она не
         * говорила ничего. Зелёный здесь не украшение, а единственное, что в
         * ней читается.
         */
        emerald: 'rgb(var(--c-live) / <alpha-value>)',
        /** Reserved for "happening now"; everything else stays red or grey. */
        live: 'rgb(var(--c-live) / <alpha-value>)',
        /** For solid blocks that carry white text, never for text itself. */
        crimsonDeep: 'rgb(var(--c-crimson-deep) / <alpha-value>)',
        /** Awards only. */
        gold: 'rgb(var(--c-gold) / <alpha-value>)',
        /** A lost match, paired with `live`/`emerald` for a win. Nothing else. */
        loss: 'rgb(var(--c-loss) / <alpha-value>)',
        sky: 'rgb(var(--c-dim) / <alpha-value>)',
        ftcBlue: 'rgb(var(--c-dim) / <alpha-value>)',
        cyan: 'rgb(var(--c-scarlet) / <alpha-value>)',
        plasma: 'rgb(var(--c-scarlet) / <alpha-value>)',
        magma: 'rgb(var(--c-crimson) / <alpha-value>)',
        // Alliance identity is FTC's, not the theme's: red and blue stay.
        allianceRed: '#ef4444',
        allianceBlue: '#3b82f6',
      },
      fontFamily: {
        sans: ['var(--font-sans)', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        mono: ['var(--font-mono)', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      /**
       * Свечения держались на rgba(255,77,77) -- красном, которого в палитре
       * уже нет, поэтому подсветка не совпадала по тону с самим акцентом.
       * Теперь они берут акцент переменной и меняются вместе с темой, а альфа
       * срезана: светящаяся рамка спорила с обычной.
       */
      boxShadow: {
        glow: '0 0 0 1px rgb(var(--c-crimson-text) / 0.2), 0 0 32px -8px rgb(var(--c-crimson-text) / 0.3)',
        glowVolt: '0 0 0 1px rgb(var(--c-scarlet) / 0.2), 0 0 32px -8px rgb(var(--c-scarlet) / 0.3)',
        glowMagma: '0 0 0 1px rgb(var(--c-flare) / 0.2), 0 0 32px -8px rgb(var(--c-flare) / 0.3)',
        inset: 'inset 0 1px 0 0 rgba(255,255,255,0.03)',
      },
      backgroundImage: {
        // Subtle hex field, used sparingly behind the shell.
        hex: 'repeating-linear-gradient(60deg, rgb(var(--c-crimson) / 0.04) 0 1px, transparent 1px 22px), repeating-linear-gradient(-60deg, rgb(var(--c-crimson) / 0.04) 0 1px, transparent 1px 22px)',
        grid: 'linear-gradient(to right, rgb(var(--c-hairline) / 0.5) 1px, transparent 1px), linear-gradient(to bottom, rgb(var(--c-hairline) / 0.5) 1px, transparent 1px)',
        scan: 'repeating-linear-gradient(0deg, rgb(var(--c-hairline) / 0.3) 0px, rgb(var(--c-hairline) / 0.3) 1px, transparent 1px, transparent 3px)',
      },
      backgroundSize: {
        grid: '40px 40px',
      },
      keyframes: {
        pulseRing: {
          '0%,100%': { opacity: '0.35', transform: 'scale(1)' },
          '50%': { opacity: '1', transform: 'scale(1.04)' },
        },
        sweep: {
          '0%': { transform: 'translateX(-100%)' },
          '100%': { transform: 'translateX(220%)' },
        },
        riseIn: {
          '0%': { opacity: '0', transform: 'translateY(8px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
      },
      animation: {
        pulseRing: 'pulseRing 2.4s ease-in-out infinite',
        sweep: 'sweep 2.6s ease-in-out infinite',
        riseIn: 'riseIn 0.35s ease-out both',
      },
    },
  },
  plugins: [require('tailwindcss-animate')],
};

export default config;
