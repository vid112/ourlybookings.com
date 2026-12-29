"use client";

import Link from "next/link";
import { NotificationCenter } from "./notification-center";
import { usePathname, useSearchParams } from "next/navigation";
import { LayoutDashboard, Layers, PlusCircle, UserRound, Settings, Megaphone, ArrowLeft, Trash2 } from "lucide-react";
import { useTrashCount } from "./post-trash";
import { Logo } from "./logo";

const navigation = [
  { label: "Dashboard", href: "/account", icon: LayoutDashboard },
  { label: "My Posts", href: "/account?view=posts", icon: Layers },

  { label: "Add New Post", href: "/post-ad", icon: PlusCircle },
  { label: "Profile", href: "/account?view=profile", icon: UserRound },
  { label: "Settings", href: "/account?view=settings", icon: Settings },
  { label: "Promote Post", href: "/account?view=promote", icon: Megaphone },
  { label: "Trash", href: "/account?view=trash", icon: Trash2 },
];

export function AdvertiserWorkspace({ children }: { children: React.ReactNode }) {
  const trashCount = useTrashCount("/advertiser/posts/trash");
  const path = usePathname();
  const query = useSearchParams();
  const current = path === "/post-ad" ? path : "/account" + (query.get("view") ? "?view=" + query.get("view") : "");
  return (
    <div className={`advertiser-workspace${path === "/post-ad" ? " advertiser-workspace--post-ad" : ""}`}>
      <aside className="advertiser-sidebar">
        <Logo />
        <nav aria-label="Advertiser navigation">
          {navigation.map(({ label, href, icon: Icon }) => (
            <Link key={href} href={href} aria-current={current === href ? "page" : undefined}>
              <Icon size={20} />{label === "Trash" ? `Trash (${trashCount ?? 0})` : label}
            </Link>
          ))}
        </nav>
        <Link className="advertiser-back" href="/"><ArrowLeft size={18} />Back to website</Link>
      </aside>
      <div className="advertiser-content-shell min-w-0">
        <header className="flex items-center justify-between gap-3 border-b border-current/10 px-4 py-3">
          <span className="text-sm font-semibold">Post Ad Dashboard</span>
          <NotificationCenter scope="advertiser" />
        </header>
        <div className="advertiser-content">{children}</div>
      </div>
    </div>
  );
}
