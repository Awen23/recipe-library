/** `part` of `whole` as a whole percentage, such as "12%". Only none is 0%,
 * and only all is 100%. */
export function percent(part: number, whole: number): string {
  if (whole === 0) return '0%'
  const rounded = Math.round((part / whole) * 100)
  if (part > 0 && part < whole) return `${Math.min(Math.max(rounded, 1), 99)}%`
  return `${rounded}%`
}
