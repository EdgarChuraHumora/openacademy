// Descarga una tabla como CSV (se abre en Excel o Google Sheets)
export function downloadCsv(name: string, rows: (string | number)[][]) {
  const quote = (v: string | number) => {
    // Un nombre que empieza con "=" o "+" se ejecutaría como fórmula en Excel
    const text = typeof v === 'string' && /^[=+\-@\t]/.test(v) ? `'${v}` : String(v)
    return `"${text.replace(/"/g, '""')}"`
  }
  // El BOM (\uFEFF) hace que Excel lea bien las tildes
  const csv = '\uFEFF' + rows.map((r) => r.map(quote).join(';')).join('\n')
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
  link.download = `resultados-${name.replace(/[^\w-]+/g, '-')}.csv`
  link.click()
  URL.revokeObjectURL(link.href)
}
