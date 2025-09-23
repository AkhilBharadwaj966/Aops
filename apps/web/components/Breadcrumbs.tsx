"use client";
import { usePathname } from "next/navigation";

export default function Breadcrumbs() {
  const pathname = usePathname() || "/";
  const parts = pathname.split("/").filter(Boolean);
  const items = [{ href: "/", label: "Dashboard" }];
  let acc = "";
  for (let i = 0; i < parts.length; i++) {
    acc += "/" + parts[i];
    const raw = parts[i];
    const label = mapLabel(raw);
    items.push({ href: acc, label });
  }
  // Avoid duplicate Dashboard when at root
  const display = items.length > 1 ? items : items.slice(0, 1);
  return (
    <nav aria-label="Breadcrumb" style={{ marginBottom: 8, fontSize: 12, color: "#9fb3c8" }}>
      {display.map((it, idx) => (
        <span key={it.href}>
          {idx > 0 && <span style={{ margin: "0 6px" }}>&gt;</span>}
          {idx < display.length - 1 ? (
            <a href={it.href} className="underline" title={it.href}>{it.label}</a>
          ) : (
            <span>{it.label}</span>
          )}
        </span>
      ))}
    </nav>
  );
}

function mapLabel(raw: string) {
  if (!raw) return "Dashboard";
  if (raw === "agents") return "Agents";
  if (raw === "graph") return "Graph";
  if (raw === "runs") return "Runs";
  // likely an id; shorten
  if (raw.length > 8) return raw.slice(0, 8);
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

