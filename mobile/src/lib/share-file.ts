/**
 * iOS / Android: writes a text file to the app's cache and opens the system share sheet (Mail, Files, Drive…), where the
 * person decides where it goes. The file is not encrypted (it is meant to leave the app), so only the latest one is
 * kept and `clearSharedFiles` removes it when every datum is erased.
 */
import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

const folder = () => new Directory(Paths.cache, 'export');

export async function shareTextFile(text: string, fileName: string, mimeType: string, uti: string): Promise<void> {
  if (!(await Sharing.isAvailableAsync())) throw new Error('Aquest dispositiu no permet compartir fitxers.');
  clearSharedFiles(); // an earlier export is not left behind
  const dir = folder();
  dir.create({ intermediates: true });
  const file = new File(dir, fileName);
  file.create();
  await file.write(text);
  await Sharing.shareAsync(file.uri, { mimeType, UTI: uti, dialogTitle: fileName });
}

export function clearSharedFiles(): void {
  try {
    const dir = folder();
    if (dir.exists) dir.delete();
  } catch (e) {
    console.warn('Could not delete the exported file', e); // the system may also clear the cache by itself
  }
}
