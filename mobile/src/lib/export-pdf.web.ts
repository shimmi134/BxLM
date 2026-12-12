/**
 * Web: expo-print can only print the current page, so open the report in a new tab and call the browser's
 * print dialog, where the user picks "Save as PDF".
 */
export async function exportPdf(html: string, _title: string): Promise<void> {
  const win = window.open('', '_blank');
  if (!win) {
    throw new Error('El navegador ha bloquejat la finestra emergent.');
  }
  win.document.open();
  win.document.write(html);
  win.document.close();
  win.focus();
  // Give the browser a moment to lay out the SVG charts before printing.
  setTimeout(() => win.print(), 400);
}
