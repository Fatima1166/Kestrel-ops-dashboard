const c = (name) => `rgb(var(--c-${name}) / <alpha-value>)`

export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: { sans: ['Inter', 'system-ui', 'sans-serif'] },
      colors: {
        // Warm cream surfaces in light mode, rich espresso in dark mode, with terracotta accent.
        app: c('app'),
        card: c('card'),
        subtle: c('subtle'),
        hover: c('hover'),
        line: c('line'),
        strong: c('strong'),
        ink: c('ink'),
        ink2: c('ink2'),
        mute: c('mute'),
        accent: { DEFAULT: c('accent'), dark: c('accent-dark'), soft: c('accent-soft'), ring: 'rgb(var(--c-accent) / 0.18)' },
        ok: c('ok'),
        bad: c('bad'),
        warn: c('warn'),
        info: c('info'),
        okBg: c('ok-bg'), okTx: c('ok-tx'),
        badBg: c('bad-bg'), badTx: c('bad-tx'),
        warnBg: c('warn-bg'), warnTx: c('warn-tx'),
        infoBg: c('info-bg'), infoTx: c('info-tx'),
      },
      boxShadow: {
        card: 'var(--shadow-card)',
        lift: 'var(--shadow-lift)',
        toast: 'var(--shadow-toast)',
        focus: '0 0 0 3px rgb(var(--c-accent) / 0.2)',
        inset: 'var(--shadow-inset)',
      },
      transitionTimingFunction: {
        'out-expo': 'cubic-bezier(0.16, 1, 0.3, 1)',
        'out-quint': 'cubic-bezier(0.22, 1, 0.36, 1)',
      },
    },
  },
  plugins: [],
}
