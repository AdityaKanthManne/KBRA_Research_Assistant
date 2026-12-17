// Every shareable demo URL gets its own HTML file, so refresh works on Pages.
export function generateStaticParams() {
  return [
    [],
    ["models"],
    ["quant-lab"],
    ["report-builder"],
    ["companies"],
    ["companies", "DEMO"],
    ["companies", "HARB"],
    ["companies", "CEDR"],
    ["forecast"],
    ["credit"],
    ["runs"],
    ["reports"],
    ["pitch"],
  ].map((route) => ({ route }));
}
export default function Page() {
  return null;
}
