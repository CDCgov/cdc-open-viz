export const formatDataPreviewValue = (value: unknown): string => {
  if (value === undefined) return '—'
  if (typeof value === 'bigint') return `${value}n`
  if (value === null || typeof value !== 'object') return String(value)

  const ancestors: object[] = []

  try {
    return (
      JSON.stringify(value, function (_key, entry) {
        if (typeof entry === 'bigint') return `${entry}n`
        if (entry && typeof entry === 'object') {
          while (ancestors.length && ancestors[ancestors.length - 1] !== this) ancestors.pop()
          if (ancestors.includes(entry)) return '[Circular]'
          ancestors.push(entry)
        }
        return entry
      }) ?? '—'
    )
  } catch {
    return 'Unable to display this value.'
  }
}
