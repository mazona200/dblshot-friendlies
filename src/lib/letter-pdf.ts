import { readFile } from "node:fs/promises";
import path from "node:path";
import { PDFDocument, rgb, StandardFonts, type PDFFont } from "pdf-lib";
import type { LetterContent } from "@/db/schema";
import { toT } from "./time";

const longDate = (d: string) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(toT(d)));

/** Breaks text into lines that fit, also cutting a single word that is wider than the line. */
function wrap(text: string, font: PDFFont, size: number, width: number): string[] {
  const out: string[] = [];
  for (const para of text.split("\n")) {
    let line = "";
    for (let word of para.split(/\s+/).filter(Boolean)) {
      if (line && font.widthOfTextAtSize(`${line} ${word}`, size) <= width) { line += ` ${word}`; continue; }
      if (line) out.push(line);
      while (font.widthOfTextAtSize(word, size) > width) {
        let n = word.length - 1;
        while (n > 1 && font.widthOfTextAtSize(word.slice(0, n), size) > width) n--;
        out.push(word.slice(0, n));
        word = word.slice(n);
      }
      line = word;
    }
    out.push(line);
  }
  return out;
}

/** The employment letter: one A4 page with room for a signature and stamp. */
export async function letterPdf(c: LetterContent, addressedTo: string | null, ref: string): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const [regular, bold, logo] = await Promise.all([
    pdf.embedFont(StandardFonts.Helvetica),
    pdf.embedFont(StandardFonts.HelveticaBold),
    readFile(path.join(process.cwd(), "public/brand/word-navy.png")).then((b) => pdf.embedPng(b)),
  ]);
  pdf.setTitle(`Employment letter - ${c.name}`);
  pdf.setAuthor(c.company);
  const page = pdf.addPage([595.28, 841.89]);
  const left = 68, width = 595.28 - left * 2;
  const ink = rgb(0.1, 0.12, 0.2), soft = rgb(0.4, 0.42, 0.5), gold = rgb(0.988, 0.725, 0.071);
  let y = 770;

  const h = 26, w = (logo.width / logo.height) * h;
  page.drawImage(logo, { x: left, y: y - h + 8, width: w, height: h });
  const right = (t: string, at: number) => page.drawText(t, { x: left + width - regular.widthOfTextAtSize(t, 9.5), y: at, size: 9.5, font: regular, color: soft });
  right(longDate(c.issuedOn), y);
  right(`Ref: ${ref}`, y - 14);
  y -= 38;
  page.drawRectangle({ x: left, y, width, height: 2, color: gold });
  y -= 62;

  const put = (t: string, o: { font?: PDFFont; size?: number; gap?: number } = {}) => {
    const font = o.font ?? regular, size = o.size ?? 11.5;
    for (const line of wrap(t, font, size, width)) {
      page.drawText(line, { x: left, y, size, font, color: ink });
      y -= size * 1.6;
    }
    y -= o.gap ?? 12;
  };

  put("Employment letter", { font: bold, size: 20, gap: 14 });
  put(addressedTo ? `To: ${addressedTo}` : "To whom it may concern,", { font: addressedTo ? bold : regular });
  put(c.intern
    ? `This is to confirm that ${c.name} is an intern at ${c.company}, in the position of ${c.title}, and has been with us since ${longDate(c.startDate)}.`
    : `This is to confirm that ${c.name} is employed by ${c.company} as ${c.title}, and has been with us since ${longDate(c.startDate)}.`);
  put(`As of the date of this letter, ${c.name} is still working with us.`);
  put(`This letter was issued at the request of ${c.name}, without any liability on the part of ${c.company} towards third parties.`, { gap: 34 });

  put("For and on behalf of", { gap: 0 });
  put(c.company, { font: bold, gap: 58 });
  page.drawLine({ start: { x: left, y: y + 14 }, end: { x: left + 210, y: y + 14 }, thickness: 0.8, color: soft });
  put("Signature and stamp", { size: 9.5, gap: 4 });
  put(`Approved by ${c.approvedBy} on ${longDate(c.issuedOn)}`, { size: 9.5 });

  const foot = [c.company, c.address, c.contact].filter(Boolean).flatMap((t) => wrap(t, regular, 8.5, width));
  let fy = 44 + (foot.length - 1) * 12;
  page.drawLine({ start: { x: left, y: fy + 18 }, end: { x: left + width, y: fy + 18 }, thickness: 0.5, color: rgb(0.85, 0.86, 0.9) });
  for (const t of foot) { page.drawText(t, { x: left, y: fy, size: 8.5, font: regular, color: soft }); fy -= 12; }
  return pdf.save();
}
