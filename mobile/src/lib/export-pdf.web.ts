/**
 * Web: show the report full screen over the app (an iframe with a small bar on top), with a button that opens the
 * browser's print dialog ("Save as PDF") and one to close it. The report always opens, even where the print dialog
 * can't (embedded browsers) and with no popup to be blocked. Only the iframe's document is printed, never the app.
 */
const OVERLAY_ID = 'report-preview';

export async function exportPdf(html: string, title: string): Promise<void> {
  document.getElementById(OVERLAY_ID)?.remove();

  const overlay = document.createElement('div');
  overlay.id = OVERLAY_ID;
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-label', title);
  Object.assign(overlay.style, {
    position: 'fixed',
    inset: '0',
    zIndex: '2147483647',
    display: 'flex',
    flexDirection: 'column',
    background: '#F2F2F7',
    fontFamily: '-apple-system, BlinkMacSystemFont, "Helvetica Neue", Helvetica, Arial, sans-serif',
  });

  const bar = document.createElement('div');
  Object.assign(bar.style, {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    padding: '10px 14px',
    background: '#FFFFFF',
    borderBottom: '1px solid #D1D1D6',
  });
  const heading = document.createElement('div');
  heading.textContent = title;
  Object.assign(heading.style, { flex: '1', fontWeight: '600', fontSize: '15px', color: '#1C1C1E' });

  const button = (label: string, primary: boolean) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    Object.assign(b.style, {
      border: '0',
      borderRadius: '99px',
      padding: '8px 14px',
      fontSize: '14px',
      fontWeight: '600',
      cursor: 'pointer',
      background: primary ? '#007AFF' : '#E5E5EA',
      color: primary ? '#FFFFFF' : '#1C1C1E',
    });
    return b;
  };
  const save = button('Desa en PDF', true);
  const close = button('Tanca', false);
  bar.append(heading, save, close);

  const frame = document.createElement('iframe');
  frame.title = title;
  Object.assign(frame.style, { flex: '1', width: '100%', border: '0', background: '#FFFFFF' });

  overlay.append(bar, frame);
  document.body.appendChild(overlay);

  const win = frame.contentWindow;
  const doc = frame.contentDocument ?? win?.document;
  if (!win || !doc) {
    overlay.remove();
    throw new Error('El navegador no ha deixat obrir l’informe.');
  }
  doc.open();
  doc.write(html);
  doc.close();
  // On screen the report gets an A4-like page; printing uses the report's own @page rules.
  const style = doc.createElement('style');
  style.textContent = '@media screen { body { max-width: 760px; margin: 24px auto !important; padding: 0 16px; } }';
  doc.head.appendChild(style);

  const onKey = (e: KeyboardEvent) => e.key === 'Escape' && dismiss();
  const dismiss = () => {
    document.removeEventListener('keydown', onKey);
    overlay.remove();
  };
  close.addEventListener('click', dismiss);
  document.addEventListener('keydown', onKey);
  save.addEventListener('click', () => {
    win.focus();
    win.print();
  });
}
