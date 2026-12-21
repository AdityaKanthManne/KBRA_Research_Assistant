/** Export the current rendered workspace as a self-contained, readable HTML snapshot. */
export async function downloadWorkspacePage(root: HTMLElement, symbol: string) {
  const clone = root.cloneNode(true) as HTMLElement;
  const originals = [root, ...root.querySelectorAll("*")];
  const copies = [clone, ...clone.querySelectorAll("*")];
  const properties = [
    "display",
    "position",
    "box-sizing",
    "width",
    "height",
    "max-width",
    "min-width",
    "min-height",
    "margin",
    "padding",
    "gap",
    "row-gap",
    "column-gap",
    "flex",
    "flex-direction",
    "flex-wrap",
    "align-items",
    "justify-content",
    "grid-template-columns",
    "grid-column",
    "overflow",
    "background-color",
    "color",
    "border",
    "border-top",
    "border-bottom",
    "border-left",
    "border-radius",
    "font-family",
    "font-size",
    "font-weight",
    "font-style",
    "line-height",
    "letter-spacing",
    "text-align",
    "text-decoration",
    "white-space",
    "opacity",
    "fill",
    "stroke",
    "stroke-width",
    "stroke-dasharray",
    "fill-opacity",
    "stroke-opacity",
    "visibility",
    "transform",
    "vertical-align",
  ];
  const images: Promise<void>[] = [];
  originals.forEach((original, i) => {
    const copy = copies[i] as HTMLElement | SVGElement;
    if (!copy || !("style" in copy)) return;
    const computed = getComputedStyle(original);
    for (const property of properties) {
      let value = computed.getPropertyValue(property);
      // SVG chart references must point into the exported document.
      value = value.replace(/url\(["']?[^)]*#([^)"']+)["']?\)/g, "url(#$1)");
      if (value) copy.style.setProperty(property, value);
    }
    if (
      original instanceof HTMLImageElement &&
      copy instanceof HTMLImageElement
    ) {
      images.push(
        (async () => {
          try {
            const response = await fetch(original.currentSrc || original.src);
            if (!response.ok) throw new Error("Image unavailable");
            const blob = await response.blob();
            const data = await new Promise<string>((resolve, reject) => {
              const reader = new FileReader();
              reader.onload = () => resolve(String(reader.result));
              reader.onerror = reject;
              reader.readAsDataURL(blob);
            });
            copy.src = data;
            copy.removeAttribute("srcset");
          } catch {
            copy.removeAttribute("src");
            copy.alt = original.alt;
          }
        })(),
      );
    }
    if (
      original instanceof HTMLInputElement ||
      original instanceof HTMLSelectElement ||
      original instanceof HTMLTextAreaElement
    ) {
      const text = document.createElement("span");
      text.textContent =
        original instanceof HTMLSelectElement
          ? original.selectedOptions[0]?.textContent || original.value
          : original.value;
      text.setAttribute(
        "style",
        "display:inline-block;white-space:pre-wrap;padding:4px 8px;border:1px solid #deded9;border-radius:5px;color:#202124;background:#fff",
      );
      copy.replaceWith(text);
    }
    if (original instanceof HTMLButtonElement) {
      if (original.hasAttribute("data-export-ignore")) copy.remove();
      else {
        const text = document.createElement("span");
        text.style.cssText = copy.style.cssText;
        text.textContent = original.textContent;
        copy.replaceWith(text);
      }
    }
    if (original instanceof HTMLCanvasElement) {
      const image = document.createElement("img");
      image.src = original.toDataURL("image/png");
      image.alt = original.getAttribute("aria-label") || "Research chart";
      image.style.cssText = copy.style.cssText;
      copy.replaceWith(image);
    }
  });
  await Promise.all(images);
  clone
    .querySelectorAll("script, [data-export-ignore], nav")
    .forEach((el) => el.remove());
  clone.querySelectorAll("a").forEach((a) => {
    if (a.getAttribute("href")?.startsWith("#")) a.removeAttribute("href");
  });
  const stamp = new Date().toISOString().slice(0, 10);
  const html =
    '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Credit Research Workbench snapshot</title><style>body{margin:0;background:#fff} @media print{*{print-color-adjust:exact} .research-card{break-inside:avoid} }</style></head><body>' +
    clone.outerHTML +
    "</body></html>";
  const url = URL.createObjectURL(
    new Blob([html], { type: "text/html;charset=utf-8" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = `credit-research-${(symbol || "workspace").replace(/[^a-z0-9-]/gi, "-")}-${stamp}.html`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
