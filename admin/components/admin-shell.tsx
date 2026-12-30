"use client";

import { usePathname, useSearchParams } from "next/navigation";
import Link from "next/link";
import { NotificationCenter } from "./notification-center";
import { useEffect, useRef, useState } from "react";
import { Bell, LayoutDashboard, FileText, UsersRound, Layers, MapPinned, SearchCheck, MessageSquare, BarChart3, Settings, ExternalLink, Newspaper, Megaphone, CreditCard, ChevronDown, List, Plus, Menu, X, Trash2, Search } from "lucide-react";
import { useTrashCount } from "./post-trash";
import { AdminLogout } from "./admin-logout";
import { ThemeToggle } from "./theme-toggle";
import { Logo } from "./logo";

const navigation = [
  [LayoutDashboard, "Overview", "/dashboard"],
  [FileText, "Posts", "/profiles"],

  [Megaphone, "Ads & Campaigns", "/campaigns"],
  [UsersRound, "Users", "/users"],
  [Bell, "Notifications", "/notifications"],
  [MessageSquare, "Enquiries & Reports", "/leads"],
  [Layers, "Categories", "/categories"],
  [BarChart3, "Reports", "/analytics"],
  [CreditCard, "Payments", "/payments"],
  [Megaphone, "Promotion Plans", "/promotion-plans"],
  [MapPinned, "Locations", "/locations"],
  [FileText, "Pages", "/pages"],
  [SearchCheck, "SEO", "/seo"],
  [Settings, "Settings", "/settings"],
  [Trash2, "Trash", "/trash"],
] as const;

export function AdminShell({ children, user }: { children: React.ReactNode; user: { email: string; roles: string[] } }) {
  const trashCount = useTrashCount("/admin/posts/trash");
  const path = usePathname();
  const query = useSearchParams();
  const categoryView = query.get("view");
  const overview = path === "/" || path === "/dashboard";
  const postsPage = path === "/profiles";
  const searchVisible = overview || postsPage;
  const canSendNotifications = user.roles.some((role) => role === "Admin" || role === "Super Admin");
  const [postsOpen, setPostsOpen] = useState<boolean | undefined>();
  const showPostLinks = postsOpen ?? postsPage;
  const [pagesOpen, setPagesOpen] = useState(path.startsWith("/pages"));
  const [categoriesOpen, setCategoriesOpen] = useState(path === "/categories");
  const [blogsOpen, setBlogsOpen] = useState(path === "/blog");
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const searchInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!searchVisible) return;
    const focusSearch = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== "k") return;
      event.preventDefault();
      searchInput.current?.focus();
    };
    window.addEventListener("keydown", focusSearch);
    return () => window.removeEventListener("keydown", focusSearch);
  }, [searchVisible]);

  useEffect(() => {
    if (!menuOpen) return;
    closeButton.current?.focus();
    const media = matchMedia("(max-width: 900px)");
    const closeOnResize = () => { if (!media.matches) setMenuOpen(false); };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setMenuOpen(false);
      menuButton.current?.focus();
    };
    media.addEventListener("change", closeOnResize);
    window.addEventListener("keydown", escape);
    return () => {
      media.removeEventListener("change", closeOnResize);
      window.removeEventListener("keydown", escape);
    };
  }, [menuOpen]);
  return (
    <div className={"admin-workspace" + (overview || postsPage ? " admin-workspace--dashboard" : "")}>
      {menuOpen && <button type="button" className="admin-mobile-backdrop" aria-label="Close admin navigation"
        onClick={() => { setMenuOpen(false); menuButton.current?.focus(); }} />}
      <aside id="admin-sidebar" data-open={menuOpen} className="admin-sidebar">
        <div className="admin-brand"><Logo /><span>Admin</span>
          <button ref={closeButton} type="button" className="admin-mobile-menu" aria-label="Close navigation"
            onClick={() => { setMenuOpen(false); menuButton.current?.focus(); }}><X size={20} /></button>
        </div>
        <nav aria-label="Admin navigation">
          {navigation.filter(([, , href]) => (href !== "/notifications" && href !== "/promotion-plans") || canSendNotifications).map(([Icon, label, href]) => href === "/pages" ? (
            <div key={href} className="admin-blog-group">
              <button type="button" className="admin-blog-toggle" aria-expanded={pagesOpen}
                aria-controls="admin-page-links" onClick={() => setPagesOpen((open) => !open)}>
                <Icon size={20} />Pages<ChevronDown size={16} className={`ml-auto ${pagesOpen ? "rotate-180" : ""}`} />
              </button>
              {pagesOpen && <div id="admin-page-links" className="admin-blog-links">
                <Link href="/pages/home" onClick={() => setMenuOpen(false)} aria-current={path === "/pages/home" ? "page" : undefined}>Home</Link>
                <Link href="/pages" onClick={() => setMenuOpen(false)} aria-current={path === "/pages" ? "page" : undefined}>Page SEO</Link>
              </div>}
            </div>
          ) : href === "/profiles" ? (
            <div key={href} className="admin-blog-group">
              <button type="button" className="admin-blog-toggle" aria-expanded={showPostLinks}
                aria-controls="admin-post-links" aria-current={postsPage ? "page" : undefined}
                onClick={() => setPostsOpen(!showPostLinks)}>
                <Icon size={20} />Posts<ChevronDown size={16} className={showPostLinks ? "ml-auto rotate-180" : "ml-auto"} />
              </button>
              {(showPostLinks) && <div id="admin-post-links" className="admin-blog-links">
                {[["", "All Posts"], ["pending", "Pending Review"], ["published", "Published"], ["rejected", "Rejected"], ["archived", "Archived"], ["draft", "Drafts"]].map(([status, title]) =>
                  <Link key={status} href={status ? "/profiles?status=" + status : "/profiles"} onClick={() => setMenuOpen(false)}
                    aria-current={postsPage && !query.get("view") && (query.get("status") ?? "") === status ? "page" : undefined}>{title}</Link>)}
              </div>}
            </div>
          ) : href === "/categories" ? (
            <div key={href} className="admin-blog-group">
              <button type="button" className="admin-blog-toggle"
                aria-expanded={categoriesOpen} aria-controls="admin-category-links" aria-current={path === href ? "page" : undefined}
                onClick={() => setCategoriesOpen((open) => !open)}>
                <Icon size={20} />Categories<ChevronDown size={16} className={categoriesOpen ? "ml-auto rotate-180" : "ml-auto"} />
              </button>
              {categoriesOpen && <div id="admin-category-links" className="admin-blog-links">
                <Link href="/categories" onClick={() => setMenuOpen(false)} aria-current={path === href && categoryView !== "new" && categoryView !== "new-subcategory" ? "page" : undefined}><List size={17} />All Categories</Link>
                <Link href="/categories?view=new" onClick={() => setMenuOpen(false)} aria-current={path === href && categoryView === "new" ? "page" : undefined}><Plus size={17} />Add Category</Link>
                <Link href="/categories?view=new-subcategory" onClick={() => setMenuOpen(false)} aria-current={path === href && categoryView === "new-subcategory" ? "page" : undefined}><Plus size={17} />Add Subcategory</Link>
              </div>}
            </div>
          ) : href === "/locations" ? (
            <div key="blogs" className="admin-blog-group">
              <button type="button" className="admin-blog-toggle" aria-expanded={blogsOpen} aria-controls="admin-blog-links" onClick={() => setBlogsOpen((open) => !open)}>
                <Newspaper size={20} />Blogs<ChevronDown size={16} className={`ml-auto transition-transform ${blogsOpen ? "rotate-180" : ""}`} />
              </button>
              {blogsOpen && <div id="admin-blog-links" className="admin-blog-links">
                <Link href="/blog?view=all" onClick={() => setMenuOpen(false)}><List size={17} />All Blogs</Link>
                <Link href="/blog?view=new" onClick={() => setMenuOpen(false)}><Plus size={17} />New Blog</Link>
              </div>}
              <Link href={href} onClick={() => setMenuOpen(false)} aria-current={path === href ? "page" : undefined}><Icon size={20} />{label}</Link>
            </div>
          ) : (
            <Link key={href} href={href} onClick={() => setMenuOpen(false)} aria-current={path === href || (href === "/dashboard" && path === "/") ? "page" : undefined}>
              <Icon size={20} />{label === "Trash" ? `Trash (${trashCount ?? 0})` : label}
            </Link>
          ))}
        </nav>
        <AdminLogout />
      </aside>
      <div className="min-w-0">
        <header className="admin-topbar">
          <div className="flex min-w-0 items-center gap-2">
            <button ref={menuButton} type="button" className="admin-mobile-menu" aria-label="Open admin navigation"
              aria-expanded={menuOpen} aria-controls="admin-sidebar" onClick={() => setMenuOpen(true)}><Menu size={20} /></button>
            <div className="admin-mobile-brand"><Logo /></div>
            {searchVisible ? <form action={postsPage ? "/profiles" : "/dashboard"} className="admin-dash-search" role="search">
              {(postsPage ? ["status", "category", "city", "owner", "from", "to", "size"] : ["days", "metric"]).map((key) => {
                const value = query.get(key);
                return value ? <input key={key} type="hidden" name={key} value={value} /> : null;
              })}
              <button type="submit" aria-label="Search recent posts"><Search size={19} /></button>
              <input ref={searchInput} key={query.get("q") ?? ""} type="search" name="q" maxLength={100} defaultValue={query.get("q") ?? ""} aria-label="Search posts by title, owner or category" placeholder="Search posts by title, owner or category..." />
              <kbd>Ctrl + K</kbd>
            </form> : <span className="hidden font-semibold sm:inline">{path === "/pages/home" ? <>Pages / <strong>Home</strong></> : "Ourly Bookings administration"}</span>}
          </div>
          <div className="flex items-center gap-3">
            <a href={process.env.NEXT_PUBLIC_FRONTEND_URL || (process.env.NODE_ENV === "development" ? "http://localhost:3000" : "https://ourlybookings.com")} target="_blank" rel="noreferrer"
              className="admin-website" aria-label="View Website"><ExternalLink size={16} /><span className="hidden sm:inline">View Website</span></a>
            <NotificationCenter scope="admin" />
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
