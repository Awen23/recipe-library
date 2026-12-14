/** `part` of `whole` as a whole percentage, such as "12%". */
export function percent(part: number, whole: number): string {
  return whole === 0 ? '0%' : `${Math.round((part / whole) * 100)}%`
}
