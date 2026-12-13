/** Web: downloads the file through the browser (nothing is kept by the app). */
export async function shareTextFile(text: string, fileName: string, mimeType: string, _uti: string): Promise<void> {
  const url = URL.createObjectURL(new Blob([text], { type: mimeType }));
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export function clearSharedFiles(): void {}
