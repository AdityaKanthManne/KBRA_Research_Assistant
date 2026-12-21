import type { Note } from "./research";
export async function downloadResearchReport(
  title: string,
  symbol: string,
  notes: Note[],
) {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const clean = (s: string) =>
    s
      .replace(/[–—]/g, "-")
      .replace(/·/g, " | ")
      .replace(/[^\x20-\x7E\n]/g, "");
  const width = 170;
  let y = 28;
  const header = () => {
    doc.setFillColor(32, 33, 36);
    doc.rect(0, 0, 210, 12, "F");
    doc.setFillColor(229, 183, 53);
    doc.rect(0, 12, 210, 1.5, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.setTextColor(255, 255, 255);
    doc.text("CREDIT RESEARCH WORKBENCH", 20, 8);
  };
  const write = (text: string, size: number, bold = false) => {
    doc.setFont("helvetica", bold ? "bold" : "normal");
    doc.setFontSize(size);
    doc.setTextColor(32, 33, 36);
    const lines = doc.splitTextToSize(clean(text), width) as string[];
    const height = size * 0.45;
    for (const line of lines) {
      if (y + height > 275) {
        doc.addPage();
        header();
        y = 28;
        doc.setFont("helvetica", bold ? "bold" : "normal");
        doc.setFontSize(size);
        doc.setTextColor(32, 33, 36);
      }
      doc.text(line, 20, y);
      y += height;
    }
    y += 4;
  };
  header();
  write(title || "Credit research report", 22, true);
  write(
    "Prepared by Aditya Kanth Manne | " + new Date().toLocaleDateString(),
    10,
  );
  if (symbol) write("Selected investment: " + symbol, 11);
  write("Research findings", 15, true);
  for (const note of notes) {
    write(note.title, 13, true);
    write(note.body || "No findings recorded.", 11);
  }
  write("Scope and limitations", 13, true);
  write(
    "Independent educational research project. Models depend on the assumptions recorded above. Verify source data and validate findings before making investment decisions. No affiliation with or endorsement by KBRA is implied.",
    10,
  );
  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    doc.setFontSize(9);
    doc.setTextColor(100, 100, 100);
    doc.text(`Page ${i} of ${pages}`, 190, 288, { align: "right" });
  }
  doc.save("credit-research-report.pdf");
}
