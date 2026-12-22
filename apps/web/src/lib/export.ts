import { jsPDF } from 'jspdf';
import { downloadBlob, toCsv } from './utils';

export function exportCsv(filename: string, rows: Array<Record<string, unknown>>, columns?: string[]) {
  const csv = toCsv(rows, columns);
  downloadBlob(`\uFEFF${csv}`, filename.endsWith('.csv') ? filename : `${filename}.csv`, 'text/csv;charset=utf-8;');
}

export interface PdfSection {
  heading?: string;
  lines?: string[];
  table?: { columns: string[]; rows: string[][]; width?: number };
}

/** Lightweight branded PDF report generator (client-side, no server dependency). */
export function exportPdf(filename: string, title: string, subtitle: string, sections: PdfSection[]) {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 44;
  let y = 0;

  const drawHeader = () => {
    doc.setFillColor(15, 23, 42);
    doc.rect(0, 0, pageWidth, 92, 'F');
    doc.setFillColor(37, 99, 235);
    doc.rect(0, 88, pageWidth, 4, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(19);
    doc.text('Tata EV Care', margin, 42);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(148, 163, 184);
    doc.text('Report. Track. Resolve.', margin, 60);
    doc.setFontSize(9);
    doc.text(`Generated ${new Date().toLocaleString('en-IN')}`, pageWidth - margin, 60, { align: 'right' });
    y = 124;
  };

  const ensureSpace = (needed: number) => {
    if (y + needed > pageHeight - 54) {
      doc.addPage();
      y = 54;
    }
  };

  drawHeader();
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text(title, margin, y);
  y += 20;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(100, 116, 139);
  doc.text(subtitle, margin, y);
  y += 26;

  sections.forEach((section) => {
    if (section.heading) {
      ensureSpace(40);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(12);
      doc.setTextColor(15, 23, 42);
      doc.text(section.heading, margin, y);
      y += 8;
      doc.setDrawColor(226, 232, 240);
      doc.line(margin, y, pageWidth - margin, y);
      y += 16;
    }
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(51, 65, 85);
    (section.lines ?? []).forEach((line) => {
      const wrapped = doc.splitTextToSize(line, pageWidth - margin * 2);
      ensureSpace(wrapped.length * 14 + 6);
      doc.text(wrapped, margin, y);
      y += wrapped.length * 14 + 4;
    });

    if (section.table) {
      const { columns, rows } = section.table;
      const usable = pageWidth - margin * 2;
      const colWidth = usable / columns.length;
      const drawRow = (cells: string[], header = false, zebra = false) => {
        const wrappedCells = cells.map((c) => doc.splitTextToSize(String(c ?? '—'), colWidth - 10));
        const rowHeight = Math.max(...wrappedCells.map((w) => w.length)) * 12 + 12;
        ensureSpace(rowHeight + 4);
        if (header) {
          doc.setFillColor(15, 23, 42);
          doc.rect(margin, y, usable, rowHeight, 'F');
          doc.setTextColor(255, 255, 255);
          doc.setFont('helvetica', 'bold');
        } else {
          if (zebra) {
            doc.setFillColor(248, 250, 252);
            doc.rect(margin, y, usable, rowHeight, 'F');
          }
          doc.setTextColor(30, 41, 59);
          doc.setFont('helvetica', 'normal');
        }
        doc.setFontSize(8.5);
        wrappedCells.forEach((lines, i) => {
          doc.text(lines, margin + i * colWidth + 5, y + 14);
        });
        doc.setDrawColor(226, 232, 240);
        doc.line(margin, y + rowHeight, pageWidth - margin, y + rowHeight);
        y += rowHeight;
      };
      drawRow(columns, true);
      rows.forEach((row, i) => drawRow(row, false, i % 2 === 1));
      y += 18;
    }
  });

  // footer page numbers
  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    doc.setFontSize(8);
    doc.setTextColor(148, 163, 184);
    doc.text('Tata EV Care — Confidential service report', margin, pageHeight - 26);
    doc.text(`Page ${i} of ${pages}`, pageWidth - margin, pageHeight - 26, { align: 'right' });
  }

  doc.save(filename.endsWith('.pdf') ? filename : `${filename}.pdf`);
}
