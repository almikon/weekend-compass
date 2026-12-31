import pdf from "pdfmake/build/pdfmake";
import fonts from "pdfmake/build/vfs_fonts";
import type { tripSummary } from "./summary";

export function programPdf(summary: ReturnType<typeof tripSummary>) {
  pdf.addVirtualFileSystem(fonts);
  return pdf.createPdf({
    info: { title: "Поездка на день", author: "Weekend Compass" },
    pageSize: "A5",
    pageMargins: [26, 30, 26, 36],
    defaultStyle: { fontSize: 12, lineHeight: 1.2, color: "#18372d" },
    footer: (page, total) => ({ text: `Weekend Compass   ·   ${page} / ${total}`, alignment: "center", fontSize: 9 }),
    content: [
      { text: summary.title, bold: true, fontSize: 21 },
      { text: summary.date, fontSize: 14 },
      ...summary.sections.flatMap(({ heading, lines }) => [
        { text: heading, bold: true, fontSize: 15, marginTop: 14, marginBottom: 6 },
        ...lines.map(text => ({ text, marginBottom: 4 })),
      ]),
    ],
  });
}
