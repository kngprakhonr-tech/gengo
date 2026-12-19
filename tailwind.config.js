/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      screens: {
        md600: '600px',
        wide840: '840px',
      },
      colors: {
        ks: {
          canvas: 'var(--ks-canvas)',
          surface: 'var(--ks-surface)',
          'surface-raised': 'var(--ks-surface-raised)',
          'surface-subtle': 'var(--ks-surface-subtle)',
          border: 'var(--ks-border)',
          'border-strong': 'var(--ks-border-strong)',
          'border-control': 'var(--ks-border-control)',
          ink: 'var(--ks-ink)',
          'ink-secondary': 'var(--ks-ink-secondary)',
          'ink-muted': 'var(--ks-ink-muted)',
          primary: 'var(--ks-primary)',
          'primary-hover': 'var(--ks-primary-hover)',
          'primary-depth': 'var(--ks-primary-depth)',
          'primary-ink': 'var(--ks-primary-ink)',
          'primary-soft': 'var(--ks-primary-soft)',
          correction: 'var(--ks-correction)',
          'correction-soft': 'var(--ks-correction-soft)',
          'correction-depth': 'var(--ks-correction-depth)',
          'correction-ink': 'var(--ks-correction-ink)',
          reward: 'var(--ks-reward)',
          'reward-soft': 'var(--ks-reward-soft)',
          'reward-depth': 'var(--ks-reward-depth)',
          'reward-ink': 'var(--ks-reward-ink)',
          focus: 'var(--ks-focus)',
        },
      },
      borderRadius: {
        control: '12px',
        panel: '20px',
        sheet: '28px',
      },
      fontFamily: {
        sans: ["'Nunito'", "'IBM Plex Sans Thai'", 'system-ui', '-apple-system', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
