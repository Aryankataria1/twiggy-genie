import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Geist_Mono, Plus_Jakarta_Sans } from "next/font/google";
import CursorFx from "@/components/fx/CursorFx";
import { ToastProvider } from "@/components/ui/Toast";
import "./globals.css";

const display = Bricolage_Grotesque({ variable: "--font-display", subsets: ["latin"], weight: ["500", "600", "700", "800"] });
const body = Plus_Jakarta_Sans({ variable: "--font-body", subsets: ["latin"] });
const mono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Twiggy Genie · Order food just by asking",
  description: "Tell Genie what you're craving. It respects your diet and allergies, finds the food, and asks before it orders.",
};

export const viewport: Viewport = { themeColor: "#fff8f0", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable} ${mono.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">
        <ToastProvider>
          {children}
          <CursorFx />
        </ToastProvider>
      </body>
    </html>
  );
}
