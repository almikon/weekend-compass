import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Weekend Compass",
  description: "Подбор направления на выходные по погоде и интересным местам",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ru">
      <body>{children}</body>
    </html>
  );
}
