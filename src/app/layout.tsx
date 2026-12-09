import "../styles/globals.css";
export const metadata = { title: "Prospect Intelligence" };
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (<html lang="es"><body>{children}</body></html>);
}
