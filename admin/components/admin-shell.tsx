"use client";

import { usePathname } from "next/navigation";
import Link from "next/link";
import { useState } from "react";
import { LayoutDashboard, FileText, UsersRound, Layers, MapPinned, SearchCheck, MessageSquare, BarChart3, Settings, ExternalLink, Newspaper, Megaphone, CreditCard, ChevronDown, List, Plus } from "lucide-react";
import { AdminLogout } from "./admin-logout";
import { ThemeToggle } from "./theme-toggle";
import { Logo } from "./logo";

const navigation = [
  [LayoutDashboard, "Overview", "/dashboard"],
  [FileText, "Posts", "/profiles"],
  [Megaphone, "Ads & Campaigns", "/campaigns"],
  [UsersRound, "Users", "/users"],
  [MessageSquare, "Enquiries & Reports", "/leads"],
  [Layers, "Categories", "/categories"],
  [BarChart3, "Reports", "/analytics"],
  [CreditCard, "Payments", "/payments"],
  [MapPinned, "Locations", "/locations"],
  [SearchCheck, "SEO", "/seo"],
  [Settings, "Settings", "/settings"],
] as const;

export function AdminShell({ children, user }: { children: React.ReactNode; user: { email: string; roles: string[] } }) {
  const path = usePathname();
  const [blogsOpen, setBlogsOpen] = useState(path === "/blog");
  return (
    <div className="admin-workspace">
      <aside className="admin-sidebar">
        <div className="admin-brand"><Logo /><span>Admin</span></div>
        <nav aria-label="Admin navigation">
          {navigation.map(([Icon, label, href]) => href === "/locations" ? (
            <div key="blogs" className="admin-blog-group">
              <button type="button" className="admin-blog-toggle" aria-expanded={blogsOpen} aria-controls="admin-blog-links" onClick={() => setBlogsOpen((open) => !open)}>
                <Newspaper size={20} />Blogs<ChevronDown size={16} className={`ml-auto transition-transform ${blogsOpen ? "rotate-180" : ""}`} />
              </button>
              {blogsOpen && <div id="admin-blog-links" className="admin-blog-links">
                <Link href="/blog?view=all"><List size={17} />All Blogs</Link>
                <Link href="/blog?view=new"><Plus size={17} />New Blog</Link>
              </div>}
              <Link href={href} aria-current={path === href ? "page" : undefined}><Icon size={20} />{label}</Link>
            </div>
          ) : (
            <Link key={href} href={href} aria-current={path === href || (href === "/dashboard" && path === "/") ? "page" : undefined}>
              <Icon size={20} />{label}
            </Link>
          ))}
        </nav>
        <AdminLogout />
      </aside>
      <div className="min-w-0">
        <header className="admin-topbar">
          <span className="font-semibold">Ourly Bookings administration</span>
          <div className="flex items-center gap-3">
            <a href={process.env.NEXT_PUBLIC_FRONTEND_URL || "http://localhost:3000"} target="_blank" rel="noreferrer"
              className="admin-website"><ExternalLink size={16} />View Website</a>
            <ThemeToggle />
            <div className="hidden border-l border-white/15 pl-3 text-sm sm:block">
              <p className="font-semibold">{user.roles.join(", ")}</p>
              <p className="text-xs text-muted">{user.email}</p>
            </div>
          </div>
        </header>
        <main className="admin-content">{children}</main>
      </div>
    </div>
  );
}
