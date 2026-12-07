import "./globals.css";

export const metadata = {
  title: "Agroconecta Mantaro — Valle del Mantaro",
  description:
    "Plataforma digital para conectar agricultores del Valle del Mantaro con mercados mayoristas y transportistas en Huancayo.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="es">
      <body className="min-h-screen bg-[#f6f8f5] text-slate-900 antialiased">
        {children}
      </body>
    </html>
  );
}
