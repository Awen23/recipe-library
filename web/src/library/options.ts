export interface Option<Value> {
  value: Value
  label: string
}

/** `labels` as options, in the order of `values`. */
export function optionsOf<Value extends string>(
  values: Value[],
  labels: Record<Value, string>,
): Option<Value>[] {
  return values.map((value) => ({ value, label: labels[value] }))
}
