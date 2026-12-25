type Stream = { dict: string; data: Buffer };

function assemble(objects: Array<string | Stream>): Buffer {
  const parts = [Buffer.from("%PDF-1.4\n")];
  const offsets: number[] = [];
  let length = parts[0].length;
  const push = (chunk: Buffer | string) => {
    const buffer = Buffer.from(chunk as string);
    parts.push(buffer);
    length += buffer.length;
  };

  objects.forEach((object, index) => {
    offsets.push(length);
    push(`${index + 1} 0 obj\n`);
    if (typeof object === "string") {
      push(object);
    } else {
      push(`<< ${object.dict} /Length ${object.data.length} >>\nstream\n`);
      push(object.data);
      push("\nendstream");
    }
    push("\nendobj\n");
  });

  const xref = length;
  push(`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`);
  offsets.forEach((offset) => push(`${String(offset).padStart(10, "0")} 00000 n \n`));
  push(`trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return Buffer.concat(parts);
}

/** Builds a PDF with one page per entry, each entry being that page's lines. */
export function textPdf(pages: string[][]): Buffer {
  const pageRef = (index: number) => 4 + index * 2;
  const objects: Array<string | Stream> = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${pageRef(i)} 0 R`).join(" ")}] >>`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  pages.forEach((lines, index) => {
    const text = lines
      .map((line) => `(${line.replace(/([\\()])/g, "\\$1")}) Tj T*`)
      .join("\n");
    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents ${pageRef(index) + 1} 0 R >>`,
      { dict: "", data: Buffer.from(`BT /F1 12 Tf 14 TL 50 740 Td\n${text}\nET`) }
    );
  });
  return assemble(objects);
}

/** Builds a one-page PDF that contains only a JPEG, like a scan. */
export function imagePdf(jpeg: Buffer, width: number, height: number): Buffer {
  return assemble([
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Count 1 /Kids [3 0 R] >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /XObject << /Im 4 0 R >> >> /Contents 5 0 R >>",
    {
      dict: `/Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode`,
      data: jpeg,
    },
    { dict: "", data: Buffer.from("q 612 0 0 792 0 0 cm /Im Do Q") },
  ]);
}
