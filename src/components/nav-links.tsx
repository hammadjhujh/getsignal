"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const NAV = [
  { href: "/", label: "Overview" },
  { href: "/competitors", label: "Competitors" },
  { href: "/insights", label: "Insights" },
  { href: "/changes", label: "Changes" },
  { href: "/reports", label: "Reports" },
  { href: "/settings", label: "Settings" },
];

export function NavLinks() {
  const pathname = usePathname();

  return (
    <nav className="flex flex-wrap items-stretch">
      {NAV.map((item) => {
        const active =
          item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            className={`display border-2 border-l-0 px-3.5 py-2 text-xs leading-none transition-colors first:border-l-2 ${
              active
                ? "border-edge bg-edge text-[#0a0a0a]"
                : "border-line text-muted hover:border-edge hover:text-foreground"
            }`}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
