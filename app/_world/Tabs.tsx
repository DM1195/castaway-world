"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

// The five tabs, in one place over every tab's screen. The recap is reached from Settings and shows no tab as current.
const TABS = [
  { href: "/", label: "World" },
  { href: "/tasks", label: "Tasks" },
  { href: "/journal", label: "Journal" },
  { href: "/puzzles", label: "Puzzles" },
  { href: "/stats", label: "Stats" },
] as const;

// `bar`: the phone's bottom tab bar (WalkWorld), hidden while a scene, a step, a cutscene or photo mode plays.
export default function Tabs({ bar = false, hidden = false }: { bar?: boolean; hidden?: boolean }) {
  const path = usePathname();
  return (
    <nav className={bar ? "tab-bar" : "tabs"} aria-label={bar ? "Tabs" : "World"} hidden={hidden}>
      {TABS.map((t) => {
        const on = t.href === "/" ? path === "/" : path.startsWith(t.href);
        return (
          <Link key={t.href} href={t.href} className={bar ? "tab-bar-link" : `btn tab ${on ? "btn-primary" : "btn-secondary"}`} aria-current={on ? "page" : undefined}>
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}
