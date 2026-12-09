"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
const items = [
  { href: "/", label: "Panel" },
  { href: "/empresas", label: "Empresas" },
  { href: "/busquedas", label: "Búsquedas" },
];
export default function Sidebar() {
  const p = usePathname();
  const on = (h: string) => (h === "/" ? p === "/" : p.startsWith(h));
  return (
    <aside className="side">
      <div className="brand">PROSPECT<span>·</span>INTELLIGENCE</div>
      <nav className="nav">{items.map((i) => <Link key={i.href} href={i.href} className={on(i.href) ? "active" : ""}>{i.label}</Link>)}</nav>
      <div className="foot">Puntuaciones heurísticas, no una medida científica.</div>
    </aside>
  );
}
