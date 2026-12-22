import type { Metadata } from "next";
import "./globals.css";
import "./research-interface.css";
import ResearchWorkspace from "@/components/research-workspace";
export const metadata: Metadata = {
  title: "Credit Research Workbench",
  description:
    "Independent quantitative research with transparent assumptions. By Aditya Kanth Manne.",
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>
        <ResearchWorkspace />
        {children}
      </body>
    </html>
  );
}
