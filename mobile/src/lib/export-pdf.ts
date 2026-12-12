/** iOS / Android: render the HTML to an A4 PDF and open the system share sheet (Mail, Files, AirDrop…). */
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';

export async function exportPdf(html: string, title: string): Promise<void> {
  // A4 in points (72 dpi).
  const { uri } = await Print.printToFileAsync({ html, width: 595, height: 842 });
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle: title });
  } else {
    await Print.printAsync({ uri });
  }
}
