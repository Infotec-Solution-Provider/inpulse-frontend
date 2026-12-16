import { printReportDocument } from "@/lib/reports/print-document";

export function printOriginReport({
  title,
  method,
  summary,
  columns,
  rows,
}: {
  title: string;
  method: string;
  summary: string[];
  columns: string[];
  rows: string[][];
}) {
  return printReportDocument(title, `
    @page { size: A4 landscape; margin: 12mm; }
    body { font: 11pt system-ui, sans-serif; color: #0f172a; }
    h1 { font-size: 16pt; } h2 { font-size: 12pt; }
    ul { padding-inline-start: 20px; }
    table { width: 100%; border-collapse: collapse; font-size: 9pt; }
    thead { display: table-header-group; }
    tr { break-inside: avoid; }
    th, td { text-align: right; border-bottom: 1px solid #cbd5e1; padding: 6px 3px; }
    th:first-child, td:first-child { text-align: left; }
  `, (printDocument) => {
    const heading = printDocument.createElement("h1");
    heading.textContent = title;
    const methodology = printDocument.createElement("p");
    methodology.textContent = method;
    const list = printDocument.createElement("ul");
    for (const metric of summary) {
      const item = printDocument.createElement("li");
      item.textContent = metric;
      list.append(item);
    }
    const tableTitle = printDocument.createElement("h2");
    tableTitle.textContent = `Ranking por origem · ${rows.length} registros`;
    const table = printDocument.createElement("table");
    const header = table.createTHead().insertRow();
    for (const column of columns) {
      const cell = printDocument.createElement("th");
      cell.scope = "col";
      cell.textContent = column;
      header.append(cell);
    }
    const body = table.createTBody();
    for (const row of rows) {
      const line = body.insertRow();
      for (const value of row) line.insertCell().textContent = value;
    }
    printDocument.body.append(heading, methodology, list, tableTitle, table);
  });
}
