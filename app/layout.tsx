import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import SidebarLateral from "./components/SidebarLateral";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Sistema Fraudes Zárate",
  description: "Sistema de Gestión de Deudas, Fraudes y Operaciones",
  icons: {
    icon: [{ url: "/img/logo.png", type: "image/png" }],
    shortcut: "/img/logo.png",
    apple: "/img/logo.png",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="es"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <SidebarLateral />
        <div className="app-shell" />
        <div className="app-content">
          {children}
        </div>
      </body>
    </html>
  );
}
