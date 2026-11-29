/** Bank menyimpan sebagian opsi sebagai markup SVG (soal figural). */
const isSvg = (text: string) => /^\s*<svg[\s>]/i.test(text);

/** Buang bagian markup yang bisa menjalankan skrip sebelum masuk DOM. */
export function safeSvg(markup: string): string {
  return markup
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/javascript:/gi, "");
}

/** Teks biasa atau gambar SVG, tergantung isi bank soal. */
export function Rendered({ text }: { text: string }) {
  if (!isSvg(text)) return <>{text}</>;
  return <span className="svg-box" dangerouslySetInnerHTML={{ __html: safeSvg(text) }} />;
}
