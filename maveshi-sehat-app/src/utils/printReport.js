import { NativeModules } from 'react-native';

const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/**
 * Opens Android's print screen with a table report. From there it can be saved as a PDF or printed.
 * `columns` are the headings and `rows` are arrays of cell values in the same order.
 */
export const printTableReport = async ({ title, subtitle, columns, rows, isUrdu }) => {
  const { DocumentPrinter } = NativeModules;
  if (!DocumentPrinter) throw new Error('DocumentPrinter is not available in this version of the app');

  const cells = (values, tag) => values.map((value) => `<${tag}>${escapeHtml(value)}</${tag}>`).join('');
  const html = `<!DOCTYPE html>
<html dir="${isUrdu ? 'rtl' : 'ltr'}"><head><meta charset="utf-8"><style>
  @font-face { font-family: Naskh; src: url('fonts/NotoNaskhUrdu-Regular.ttf'); }
  @font-face { font-family: Naskh; font-weight: bold; src: url('fonts/NotoNaskhUrdu-Bold.ttf'); }
  @font-face { font-family: Nastaliq; src: url('fonts/NotoNastaliqUrdu-Bold.ttf'); }
  body { font-family: Naskh, sans-serif; color: #111; }
  h1 { font-size: 20px; margin: 0 0 4px; }
  p { font-size: 12px; color: #555; margin: 0 0 16px; }
  table { width: 100%; border-collapse: collapse; font-size: 12px; }
  th, td { border: 1px solid #ccc; padding: 6px; text-align: start; vertical-align: top; }
  th { background: #e8f8ea; }
  [dir=rtl] body { line-height: 1.6; }
  [dir=rtl] h1 { font-family: Nastaliq, sans-serif; font-weight: normal; line-height: 2; }
  tr { page-break-inside: avoid; }
</style></head><body>
<h1>${escapeHtml(title)}</h1><p>${escapeHtml(subtitle)}</p>
<table><thead><tr>${cells(columns, 'th')}</tr></thead>
<tbody>${rows.map((row) => `<tr>${cells(row, 'td')}</tr>`).join('')}</tbody></table>
</body></html>`;
  await DocumentPrinter.printHtml(html, title);
};
