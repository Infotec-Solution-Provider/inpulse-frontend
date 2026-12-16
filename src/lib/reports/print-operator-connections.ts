import { printReportDocument } from "./print-document";

interface PrintTable {
  title: string;
  headers: string[];
  rows: (number | string)[][];
}

const styles = `
  @page { size: A4 landscape; margin: 12mm; }
  body { color: #111827; font: 10pt system-ui, sans-serif; margin: 0; }
  h1 { font-size: 18pt; margin: 0 0 8px; }
  h2 { font-size: 12pt; margin: 16px 0 6px; break-after: avoid; }
  p { margin: 0 0 6px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 12px; }
  thead { display: table-header-group; }
  th, td { border: 1px solid #94a3b8; padding: 4px 6px; text-align: left; overflow-wrap: anywhere; }
  th { background: #f1f5f9; }
  tr { break-inside: avoid; }
`;

export function printOperatorConnections(context: string[], tables: PrintTable[]) {
  const title = "Conexão telefônica observada";
  return printReportDocument(title, styles, (doc) => {
    const appendText = (tag: "h1" | "h2" | "p", text: string) => {
      const element = doc.createElement(tag);
      element.textContent = text;
      doc.body.append(element);
    };
    appendText("h1", title);
    for (const line of context) appendText("p", line);
    appendText(
      "p",
      "O tempo termina no último sinal. Os totais contam conexões simultâneas uma vez por operador.",
    );
    for (const section of tables) {
      appendText("h2", section.title);
      const table = doc.createElement("table");
      const header = table.createTHead().insertRow();
      for (const label of section.headers) {
        const cell = doc.createElement("th");
        cell.scope = "col";
        cell.textContent = label;
        header.append(cell);
      }
      const body = table.createTBody();
      for (const values of section.rows) {
        const row = body.insertRow();
        for (const value of values) row.insertCell().textContent = String(value);
      }
      doc.body.append(table);
    }
  });
}
