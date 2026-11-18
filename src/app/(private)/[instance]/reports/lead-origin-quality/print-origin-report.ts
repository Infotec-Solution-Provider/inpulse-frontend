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
  const frame = document.createElement("iframe");
  frame.title = "Relatório de Origem x Qualidade para impressão";
  frame.setAttribute("aria-hidden", "true");
  frame.tabIndex = -1;
  frame.style.cssText = "position:fixed;width:0;height:0;border:0";
  document.body.append(frame);

  const printWindow = frame.contentWindow;
  if (!printWindow) {
    frame.remove();
    return false;
  }

  const printDocument = printWindow.document;
  printDocument.documentElement.lang = "pt-BR";
  printDocument.title = title;
  const style = printDocument.createElement("style");
  style.textContent = `
    @page { size: A4 landscape; margin: 12mm; }
    body { font: 11pt system-ui, sans-serif; color: #0f172a; }
    h1 { font-size: 16pt; } h2 { font-size: 12pt; }
    ul { padding-inline-start: 20px; }
    table { width: 100%; border-collapse: collapse; font-size: 9pt; }
    thead { display: table-header-group; }
    tr { break-inside: avoid; }
    th, td { text-align: right; border-bottom: 1px solid #cbd5e1; padding: 6px 3px; }
    th:first-child, td:first-child { text-align: left; }
  `;
  printDocument.head.append(style);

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

  const cleanup = () => frame.remove();
  const cleanupTimer = window.setTimeout(cleanup, 300_000);
  printWindow.addEventListener(
    "afterprint",
    () => {
      window.clearTimeout(cleanupTimer);
      cleanup();
    },
    { once: true },
  );

  try {
    printWindow.print();
    return true;
  } catch {
    window.clearTimeout(cleanupTimer);
    cleanup();
    return false;
  }
}
