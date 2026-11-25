import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = { title: "Selecionar empresa" };

export default function PublicLayout({ children }: { children: ReactNode }) {
  return children;
}
