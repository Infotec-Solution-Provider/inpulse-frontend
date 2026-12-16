export function printReportDocument(
  title: string,
  stylesheet: string,
  render: (document: Document) => void,
) {
  const frame = document.createElement("iframe");
  frame.title = title + " para impressão";
  frame.setAttribute("aria-hidden", "true");
  frame.tabIndex = -1;
  frame.style.cssText = "position:fixed;width:0;height:0;border:0";
  document.body.append(frame);

  const printWindow = frame.contentWindow;
  if (!printWindow) {
    frame.remove();
    return false;
  }

  const cleanup = () => frame.remove();
  let cleanupTimer: number | undefined;
  try {
    const printDocument = printWindow.document;
    printDocument.documentElement.lang = "pt-BR";
    printDocument.title = title;
    const style = printDocument.createElement("style");
    style.textContent = stylesheet;
    printDocument.head.append(style);
    render(printDocument);

    cleanupTimer = window.setTimeout(cleanup, 300_000);
    printWindow.addEventListener("afterprint", () => {
      window.clearTimeout(cleanupTimer);
      cleanup();
    }, { once: true });
    printWindow.print();
    return true;
  } catch {
    window.clearTimeout(cleanupTimer);
    cleanup();
    return false;
  }
}
