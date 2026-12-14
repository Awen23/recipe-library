/** The charts' tooltips, in the page's colours rather than Recharts' own. */
export const tooltipStyle = {
  contentStyle: {
    background: 'var(--surface)',
    border: '1px solid var(--border)',
    borderRadius: '0.5rem',
    color: 'var(--text)',
  },
  itemStyle: { color: 'var(--text)' },
  wrapperStyle: { zIndex: 1 }, // over the number in a donut's middle
}
