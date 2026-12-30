"use client";

import Link from "next/link";
import { createContext, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { LayoutDashboard, Layers, PlusCircle, UserRound, Settings, Megaphone, ArrowLeft, Trash2, Bell, BadgeCheck } from "lucide-react";
import { ConfirmAction, useTrashCount } from "./post-trash";
import { Logo } from "./logo";

type WorkspaceAccount = { name: string; verified: boolean; logout: () => Promise<void> };
export const AdvertiserWorkspaceAccount = createContext<((account: WorkspaceAccount | null) => void) | null>(null);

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
  const [account, setAccount] = useState<WorkspaceAccount | null>(null);
  const trashCount = useTrashCount("/advertiser/posts/trash");
  const path = usePathname();
  const query = useSearchParams();
  const overview = path === "/account" && !query.get("view");
  const posts = path === "/account" && query.get("view") === "posts";
  const current = path === "/post-ad" ? path : "/account" + (query.get("view") ? "?view=" + query.get("view") : "");
  return (
    <div className={`advertiser-workspace${path === "/post-ad" ? " advertiser-workspace--post-ad" : ""}${overview ? " advertiser-workspace--overview" : ""}${posts ? " advertiser-workspace--posts" : ""}`}>
      <aside className="advertiser-sidebar">
        {account ? <Link href="/account?view=profile" className="advertiser-sidebar-identity">
          <span aria-hidden="true" className="advertiser-sidebar-avatar">{account.name.trim().charAt(0).toUpperCase() || "U"}</span>
          <span><strong>{account.name}{account.verified && <BadgeCheck size={17} aria-label="Verified" />}</strong>
            {account.verified && <small>Verified User</small>}
          </span>
        </Link> : <Logo />}
        <nav aria-label="Advertiser navigation">
          {navigation.map(({ label, href, icon: Icon }) => (
            <div className="advertiser-nav-item" key={href}>

            <Link href={href} aria-current={current === href ? "page" : undefined}>
              <Icon size={20} />{label === "Trash" ? `Trash (${trashCount ?? 0})` : label}
            </Link>
            {label === "Add New Post" && account && <button type="button" className="advertiser-sidebar-notifications"
              onClick={() => window.dispatchEvent(new Event("ourly:open-advertiser-notifications"))}><Bell size={20} />Notifications</button>}
            </div>
          ))}
        </nav>
        <div className="advertiser-sidebar-footer">
          <Link className="advertiser-back" href="/"><ArrowLeft size={18} />Back to website</Link>
          {account && <ConfirmAction label="Logout" question="Log out of your account?" action={account.logout} />}
        </div>
      </aside>
      <div className="advertiser-content-shell min-w-0">
        <div className="advertiser-content"><AdvertiserWorkspaceAccount.Provider value={setAccount}>{children}</AdvertiserWorkspaceAccount.Provider></div>
      </div>
    </div>
  );
}
