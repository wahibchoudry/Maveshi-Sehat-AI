/** Downloads rows as `<name>_<today>.csv`. Cells must already be quoted. The BOM makes Excel read Urdu correctly. */
export const downloadCsv = (name, headers, rows) => {
  const csv = '\uFEFF' + [headers, ...rows].map((row) => row.join(',')).join('\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `${name}_${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
};
