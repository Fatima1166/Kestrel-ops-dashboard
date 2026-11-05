export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: { sans: ['Inter', 'system-ui', 'sans-serif'] },
      colors: {
        // Corporate light theme: cool paper surfaces, navy ink, one brand blue.
        app: '#F5F7FB',
        card: '#FFFFFF',
        subtle: '#F1F4FA',
        hover: '#E9EEF7',
        line: '#E2E7F1',
        strong: '#C8D2E2',
        ink: '#0A1526',
        ink2: '#42506A',
        mute: '#8592A8',
        accent: { DEFAULT: '#2F5BEA', dark: '#1D44C0', soft: '#EDF2FF', ring: 'rgba(47,91,234,0.18)' },
        ok: '#0F9D77',
        bad: '#D64550',
        warn: '#B4690E',
        info: '#2F5BEA',
        okBg: '#E9F7F2', okTx: '#0A6B51',
        badBg: '#FDEEEF', badTx: '#9B2730',
        warnBg: '#FBF2E3', warnTx: '#7C4708',
        infoBg: '#EDF2FF', infoTx: '#1D44C0',
      },
      boxShadow: {
        card: '0 1px 2px rgba(10,21,38,0.05), 0 12px 28px -18px rgba(10,21,38,0.16)',
        lift: '0 2px 4px rgba(10,21,38,0.06), 0 22px 48px -20px rgba(10,21,38,0.22)',
        toast: '0 10px 36px -10px rgba(10,21,38,0.30)',
        focus: '0 0 0 3px rgba(47,91,234,0.18)',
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
