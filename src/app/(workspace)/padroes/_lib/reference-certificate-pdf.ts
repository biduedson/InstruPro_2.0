export const MAX_REFERENCE_PDF_BYTES = 5 * 1024 * 1024;
const PDF_HEADER = "%PDF-";

export async function isReferencePdf(file: File): Promise<boolean> {
  if (file.size <= PDF_HEADER.length || file.size > MAX_REFERENCE_PDF_BYTES) return false;
  return await file.slice(0, PDF_HEADER.length).text() === PDF_HEADER;
}
