import type { Metadata } from "next";
import type { ReactNode } from "react";
import { t } from "@/messages/en.ts";
import "./globals.css";

export const metadata: Metadata = { title: t.app.name, description: t.app.description };

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
