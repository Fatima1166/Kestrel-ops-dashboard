export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: { sans: ['Inter', 'system-ui', 'sans-serif'] },
      colors: {
        // Warm cream surfaces, espresso ink, and a restrained terracotta accent.
        app: '#F8F4EE',
        card: '#FFFDF9',
        subtle: '#F4EDE4',
        hover: '#EEE3D7',
        line: '#E8DDD0',
        strong: '#D3C1AE',
        ink: '#30241D',
        ink2: '#6A5546',
        mute: '#988575',
        accent: { DEFAULT: '#B85C2D', dark: '#91421F', soft: '#F8E8DC', ring: 'rgba(184,92,45,0.18)' },
        ok: '#477A63',
        bad: '#C94F45',
        warn: '#B9752F',
        info: '#A7522B',
        okBg: '#EAF2EC', okTx: '#37644F',
        badBg: '#F9EAE7', badTx: '#9D3D35',
        warnBg: '#F8EFE2', warnTx: '#80511F',
        infoBg: '#F8E8DC', infoTx: '#91421F',
      },
      boxShadow: {
        card: '0 1px 2px rgba(75,48,29,0.05), 0 12px 28px -18px rgba(75,48,29,0.18)',
        lift: '0 2px 4px rgba(75,48,29,0.07), 0 22px 48px -20px rgba(75,48,29,0.24)',
        toast: '0 10px 36px -10px rgba(48,36,29,0.30)',
        focus: '0 0 0 3px rgba(184,92,45,0.18)',
        inset: 'inset 0 1px 0 rgba(255,255,255,0.6)',
      },
      transitionTimingFunction: {
        'out-expo': 'cubic-bezier(0.16, 1, 0.3, 1)',
        'out-quint': 'cubic-bezier(0.22, 1, 0.36, 1)',
      },
    },
  },
  plugins: [],
}
