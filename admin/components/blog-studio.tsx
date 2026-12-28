"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { AlignCenter, AlignJustify, AlignLeft, AlignRight, Bold, Code2, Copy, Highlighter, Image as ImageIcon, Indent, Italic, Link2, List, ListOrdered, Maximize2, Minimize2, Minus, Outdent, Pencil, Plus, Quote, Redo2, RemoveFormatting, Search, Strikethrough, Subscript, Superscript, Table2, Trash2, Underline, Undo2, Unlink2, X } from "lucide-react";

type Post = {
  id?: string; title: string; slug: string; excerpt: string; authorName: string;
  status: "DRAFT" | "PUBLISHED" | "ARCHIVED";
  content: { body?: string; format?: string; imageUrl?: string; tags?: string[]; featured?: boolean } | string;
  seo?: { seoTitle?: string; metaDescription?: string; focusKeyword?: string } | null;
  publishedAt?: string | null; updatedAt?: string; views?: number;
};
const api = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api/v1";
const slugify = (value: string) => value.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const empty: Post = { title: "", slug: "", excerpt: "", authorName: "Ourly Bookings", status: "DRAFT", content: { body: "", format: "HTML" } };

async function authorized(path: string, init: RequestInit) {
  const options = { ...init, credentials: "include" as const };
  let response = await fetch(`${api}${path}`, options);
  if (response.status === 401) {
    const refresh = await fetch(`${api}/auth/admin/refresh`, { method: "POST", credentials: "include" });
    if (refresh.ok) response = await fetch(`${api}${path}`, options);
  }
  return response;
}

type ToolbarProps = {
  command: (name: string, value?: string) => void;
  zoom: number; setZoom: (value: number) => void;
  source: boolean; toggleSource: () => void;
  fullScreen: boolean; toggleFullScreen: () => void;
  addLink: () => void; addImage: () => void; addTable: () => void;
};

function BlogToolbar({ command, zoom, setZoom, source, toggleSource, fullScreen, toggleFullScreen, addLink, addImage, addTable }: ToolbarProps) {
  const iconButton = (label: string, Icon: typeof Bold, action: () => void, disabled = source) =>
    <button type="button" title={label} aria-label={label} disabled={disabled} onMouseDown={(event) => event.preventDefault()} onClick={action} className="blog-tool-button"><Icon size={17} strokeWidth={1.7} /></button>;
  const divider = <span className="blog-tool-divider" aria-hidden="true" />;
  return <div className="blog-toolbar" aria-label="Blog editor toolbar">
    <div className="blog-toolbar-row">
      {iconButton("Undo", Undo2, () => command("undo"))}{iconButton("Redo", Redo2, () => command("redo"))}{divider}
      {iconButton("Zoom out", Minus, () => setZoom(Math.max(70, zoom - 10)), false)}<span className="blog-zoom">{zoom}%</span>{iconButton("Zoom in", Plus, () => setZoom(Math.min(150, zoom + 10)), false)}{divider}
      <select aria-label="Paragraph style" defaultValue="p" disabled={source} onChange={(event) => command("formatBlock", event.target.value)} className="blog-tool-select"><option value="p">Paragraph</option><option value="h2">Heading 2</option><option value="h3">Heading 3</option><option value="blockquote">Quote</option></select>
      <select aria-label="Font" defaultValue="Arial" disabled={source} onChange={(event) => command("fontName", event.target.value)} className="blog-tool-select blog-font-select"><option value="Arial">Font</option><option value="Georgia">Georgia</option><option value="Times New Roman">Times New Roman</option><option value="Verdana">Verdana</option></select>
      <select aria-label="Font size" defaultValue="3" disabled={source} onChange={(event) => command("fontSize", event.target.value)} className="blog-tool-select blog-size-select"><option value="2">Small</option><option value="3">Size</option><option value="4">Large</option><option value="5">Extra large</option></select>{divider}
      {iconButton("Bold", Bold, () => command("bold"))}{iconButton("Italic", Italic, () => command("italic"))}{iconButton("Underline", Underline, () => command("underline"))}{iconButton("Strikethrough", Strikethrough, () => command("strikeThrough"))}{iconButton("Superscript", Superscript, () => command("superscript"))}{iconButton("Subscript", Subscript, () => command("subscript"))}
      <label className="blog-color-control" title="Text color"><span className="font-semibold underline decoration-brand decoration-2">A</span><input type="color" aria-label="Text color" disabled={source} defaultValue="#be0015" onChange={(event) => command("foreColor", event.target.value)} /></label>
      <label className="blog-color-control" title="Highlight color"><Highlighter size={17} /><input type="color" aria-label="Highlight color" disabled={source} defaultValue="#fff2a8" onChange={(event) => command("hiliteColor", event.target.value)} /></label>
    </div>
    <div className="blog-toolbar-row">
      {iconButton("Align left", AlignLeft, () => command("justifyLeft"))}{iconButton("Align center", AlignCenter, () => command("justifyCenter"))}{iconButton("Align right", AlignRight, () => command("justifyRight"))}{iconButton("Justify", AlignJustify, () => command("justifyFull"))}{divider}
      {iconButton("Bulleted list", List, () => command("insertUnorderedList"))}{iconButton("Numbered list", ListOrdered, () => command("insertOrderedList"))}{iconButton("Increase indent", Indent, () => command("indent"))}{iconButton("Decrease indent", Outdent, () => command("outdent"))}{iconButton("Quote", Quote, () => command("formatBlock", "blockquote"))}{iconButton("Horizontal line", Minus, () => command("insertHorizontalRule"))}{divider}
      {iconButton("Add link", Link2, addLink)}{iconButton("Remove link", Unlink2, () => command("unlink"))}{iconButton("Insert image", ImageIcon, addImage)}{iconButton("Insert table", Table2, addTable)}{divider}{iconButton("Clear formatting", RemoveFormatting, () => command("removeFormat"))}
      <button type="button" onClick={toggleSource} className={`blog-source-button ${source ? "blog-source-active" : ""}`}><Code2 size={15} /> HTML Source / Paste HTML</button>
      {iconButton(fullScreen ? "Exit full screen" : "Full screen", fullScreen ? Minimize2 : Maximize2, toggleFullScreen, false)}
    </div>
  </div>;
}

function BlogLibrary({ posts }: { posts: Post[] }) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("ALL");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [previewPost, setPreviewPost] = useState<Post | null>(null);
  const visible = posts.filter((post) => (status === "ALL" || post.status === status) && `${post.title} ${post.slug} ${post.excerpt}`.toLowerCase().includes(search.toLowerCase().trim()));
  const date = (value?: string | null) => value ? new Date(value).toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" }) : "—";
  const duplicate = async (post: Post) => {
    if (!post.id) return;
    setBusyId(post.id); setMessage("");
    try {
      const response = await authorized(`/admin/blog/${post.id}/duplicate`, { method: "POST" });
      const result = await response.json().catch(() => null) as { id?: string; message?: string } | null;
      if (!response.ok || !result?.id) throw new Error(result?.message || "Could not duplicate blog");
      router.push(`/blog?view=edit&id=${encodeURIComponent(result.id)}`); router.refresh();
    } catch (error) { setMessage(error instanceof Error ? error.message : "Could not duplicate blog"); }
    finally { setBusyId(null); }
  };
  const remove = async (post: Post) => {
    if (!post.id || !window.confirm(`Move “${post.title}” out of the blog library?`)) return;
    setBusyId(post.id); setMessage("");
    try {
      const response = await authorized(`/admin/blog/${post.id}`, { method: "DELETE" });
      if (!response.ok) throw new Error("Could not remove blog");
      setMessage("Blog removed from the library."); router.refresh();
    } catch (error) { setMessage(error instanceof Error ? error.message : "Could not remove blog"); }
    finally { setBusyId(null); }
  };
  return <div className="mt-8 space-y-4">
    <div className="flex flex-wrap justify-end gap-2"><div className="flex gap-2"><a href={`${process.env.NEXT_PUBLIC_FRONTEND_URL || "http://localhost:3000"}/blog`} target="_blank" rel="noreferrer" className="rounded-xl border border-white/15 bg-surface px-4 py-3 text-sm font-bold">View Blogs</a><Link href="/blog?view=new" className="inline-flex items-center gap-2 rounded-xl bg-brand px-4 py-3 text-sm font-bold text-white"><Plus size={16} />Add New Blog</Link></div></div>
    <div className="flex flex-wrap gap-3 rounded-2xl border border-white/15 bg-surface p-4"><label className="relative min-w-52 flex-1"><Search size={17} className="absolute left-4 top-1/2 -translate-y-1/2 text-muted" /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search title, slug or excerpt..." aria-label="Search blogs" className="w-full rounded-xl border border-white/15 bg-surface-2 py-3 pl-11 pr-4 outline-none focus:border-brand" /></label><select aria-label="Filter by status" value={status} onChange={(event) => setStatus(event.target.value)} className="min-w-44 rounded-xl border border-white/15 bg-surface-2 px-4 py-3"><option value="ALL">All status</option><option value="PUBLISHED">Published</option><option value="DRAFT">Draft</option><option value="ARCHIVED">Archived</option></select></div>
    <section className="overflow-hidden rounded-2xl border border-white/15 bg-surface"><div className="flex items-center justify-between border-b border-white/15 px-5 py-4"><h2 className="font-bold">Blog Library</h2><span className="text-xs font-semibold text-muted">{visible.length} BLOGS</span></div><div className="overflow-x-auto"><table className="blog-library-table w-full min-w-[1050px] text-left"><thead><tr><th>Image</th><th>Blog</th><th>Category</th><th>Author</th><th>Status</th><th>Published</th><th>Updated</th><th>Views</th><th className="text-right">Actions</th></tr></thead><tbody>{visible.map((post) => { const content: Exclude<Post["content"], string> = typeof post.content === "string" ? { body: post.content } : post.content; return <tr key={post.id}><td><div className="grid size-14 place-items-center overflow-hidden rounded-lg bg-brand/10">{content.imageUrl ? <img src={content.imageUrl} alt="" className="h-full w-full object-cover" /> : <span className="text-xs font-bold text-brand">OB</span>}</div></td><td className="max-w-80"><p className="line-clamp-2 font-bold">{post.title}</p><p className="mt-1 truncate text-xs text-muted">/{post.slug}</p></td><td>{content.tags?.[0] ?? "—"}</td><td>{post.authorName}</td><td><span className={`rounded-full px-3 py-1 text-xs font-bold ${post.status === "PUBLISHED" ? "bg-emerald-500/10 text-emerald-600" : post.status === "DRAFT" ? "bg-amber-500/10 text-amber-600" : "bg-zinc-500/10 text-muted"}`}>{post.status}</span></td><td className="whitespace-nowrap text-sm text-muted">{date(post.publishedAt)}</td><td className="whitespace-nowrap text-sm text-muted">{date(post.updatedAt)}</td><td>{post.views ?? "—"}</td><td><div className="flex justify-end gap-1">{post.status === "PUBLISHED" ? <a href={`${process.env.NEXT_PUBLIC_FRONTEND_URL || "http://localhost:3000"}/blog/${post.slug}`} target="_blank" rel="noopener noreferrer" title="Preview on website" aria-label={`Preview ${post.title} on website`} className="blog-action-button blog-preview-button">Preview</a> : <button type="button" title="Preview draft" aria-label={`Preview ${post.title}`} onClick={() => setPreviewPost(post)} className="blog-action-button blog-preview-button">Preview</button>}<Link href={`/blog?view=edit&id=${encodeURIComponent(post.id ?? "")}`} title="Edit" aria-label={`Edit ${post.title}`} className="blog-action-button"><Pencil size={16} /></Link><button type="button" title="Duplicate" aria-label={`Duplicate ${post.title}`} disabled={busyId === post.id} onClick={() => void duplicate(post)} className="blog-action-button"><Copy size={16} /></button><button type="button" title="Delete" aria-label={`Delete ${post.title}`} disabled={busyId === post.id} onClick={() => void remove(post)} className="blog-action-button text-red-500"><Trash2 size={16} /></button></div></td></tr>; })}</tbody></table>{!visible.length && <p className="p-8 text-center text-muted">No blogs match your search or status.</p>}</div></section>
    {message && <p role="status" className="text-sm text-brand">{message}</p>}
    {previewPost && <div role="dialog" aria-modal="true" aria-label={`Preview ${previewPost.title}`} className="fixed inset-0 z-[120] grid place-items-center bg-black/70 p-4"><div className="max-h-[90vh] w-full max-w-3xl overflow-auto rounded-2xl bg-surface p-6"><div className="flex items-start justify-between gap-4"><div><p className="text-xs font-bold uppercase text-brand">Blog preview</p><h2 className="mt-2 text-2xl font-bold">{previewPost.title}</h2><p className="mt-2 text-muted">{previewPost.excerpt}</p></div><button type="button" onClick={() => setPreviewPost(null)} aria-label="Close preview" className="blog-action-button"><X size={18} /></button></div>{typeof previewPost.content !== "string" && previewPost.content.imageUrl && <img src={previewPost.content.imageUrl} alt={previewPost.title} className="mt-6 max-h-72 w-full rounded-xl object-cover" />}<iframe title="Article content preview" sandbox="allow-popups allow-popups-to-escape-sandbox" srcDoc={`<base target="_blank"><style>body{font:17px/1.8 Arial,sans-serif;padding:16px;color:#111}img{max-width:100%}</style>${typeof previewPost.content === "string" ? previewPost.content : previewPost.content.body ?? ""}`} className="mt-5 min-h-80 w-full rounded-xl border bg-white" /></div></div>}
  </div>;
}

export function BlogStudio({ posts, view, selectedId }: { posts: Post[]; view?: string; selectedId?: string }) {
  const router = useRouter();
  const initialPost = view === "edit" ? posts.find((item) => item.id === selectedId) ?? empty : empty;
  const initialContent: Exclude<Post["content"], string> = typeof initialPost.content === "string" ? { body: initialPost.content } : initialPost.content;
  const [post, setPost] = useState<Post>(initialPost);
  const [body, setBody] = useState(initialContent.body ?? "");
  const [imageUrl, setImageUrl] = useState(initialContent.imageUrl ?? "");
  const [tags, setTags] = useState((initialContent.tags ?? []).join(", "));
  const [featured, setFeatured] = useState(initialContent.featured ?? false);
  const [seoTitle, setSeoTitle] = useState(initialPost.seo?.seoTitle ?? initialPost.title);
  const [metaDescription, setMetaDescription] = useState(initialPost.seo?.metaDescription ?? initialPost.excerpt);
  const [focusKeyword, setFocusKeyword] = useState(initialPost.seo?.focusKeyword ?? "");
  const [source, setSource] = useState(false);
  const [preview, setPreview] = useState(false);
  const [zoom, setZoom] = useState(100);
  const [fullScreen, setFullScreen] = useState(false);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const editor = useRef<HTMLDivElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const inlineFileInput = useRef<HTMLInputElement>(null);
  const selectionRange = useRef<Range | null>(null);
  useEffect(() => { if (!source && !preview && editor.current && editor.current.innerHTML !== body) editor.current.innerHTML = body; }, [body, source, preview]);
  const update = (patch: Partial<Post>) => setPost((current) => ({ ...current, ...patch }));
  const rememberSelection = () => { const range = window.getSelection()?.rangeCount ? window.getSelection()?.getRangeAt(0) : null; if (range && editor.current?.contains(range.commonAncestorContainer)) selectionRange.current = range.cloneRange(); };
  const command = (name: string, value?: string) => {
    if (source || !editor.current) return;
    editor.current.focus();
    if (selectionRange.current) { const selection = window.getSelection(); selection?.removeAllRanges(); selection?.addRange(selectionRange.current); }
    document.execCommand(name, false, value);
    setBody(editor.current.innerHTML); rememberSelection();
  };
  const addLink = () => { const url = window.prompt("Link URL (https://)"); if (url && /^https?:\/\//i.test(url)) command("createLink", url); };
  const addTable = () => command("insertHTML", "<table><tbody><tr><td>Cell 1</td><td>Cell 2</td></tr><tr><td>Cell 3</td><td>Cell 4</td></tr></tbody></table><p><br></p>");
  const toggleSource = () => { if (!source) setBody(editor.current?.innerHTML ?? body); setSource(!source); };
  const uploadInline = async (file: File) => {
    setPending(true); setMessage("");
    try {
      const form = new FormData(); form.set("file", file); form.set("altText", file.name.replace(/\.[^.]+$/, "") || "Blog image"); form.set("kind", "image");
      const response = await authorized("/admin/media/upload", { method: "POST", body: form });
      const result = await response.json().catch(() => null) as { secureUrl?: string; message?: string } | null;
      if (!response.ok || !result?.secureUrl) throw new Error(result?.message || "Image upload failed");
      command("insertImage", result.secureUrl); setMessage("Image inserted into the article. Save to keep it.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Image upload failed"); }
    finally { setPending(false); }
  };
  const save = async () => {
    setPending(true); setMessage("");
    try {
      const content = source ? body : editor.current?.innerHTML ?? body;
      const payload = { title: post.title.trim(), slug: slugify(post.slug || post.title), excerpt: post.excerpt.trim(), content, contentFormat: "HTML", imageUrl: imageUrl || undefined, tags, featured, authorName: post.authorName.trim(), status: post.status, seoTitle: seoTitle.trim() || post.title.trim(), metaDescription: metaDescription.trim() || post.excerpt.trim(), focusKeyword: focusKeyword || undefined };
      const response = await authorized(post.id ? `/admin/blog/${post.id}` : "/admin/blog", { method: post.id ? "PATCH" : "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) });
      const result = await response.json().catch(() => null) as { id?: string; message?: string | string[] } | null;
      if (!response.ok) throw new Error(Array.isArray(result?.message) ? result.message.join(", ") : result?.message || `Save failed (${response.status})`);
      update({ id: result?.id ?? post.id, slug: payload.slug }); setMessage("Blog saved successfully.");
      if (!post.id && result?.id) router.push(`/blog?view=edit&id=${encodeURIComponent(result.id)}`);
      router.refresh();
    } catch (error) { setMessage(error instanceof Error ? error.message : "Save failed"); }
    finally { setPending(false); }
  };
  const upload = async (file: File) => {
    setPending(true); setMessage("");
    try {
      const form = new FormData(); form.set("file", file); form.set("altText", post.title || "Blog featured image"); form.set("kind", "image");
      const response = await authorized("/admin/media/upload", { method: "POST", body: form });
      const result = await response.json().catch(() => null) as { secureUrl?: string; message?: string } | null;
      if (!response.ok || !result?.secureUrl) throw new Error(result?.message || "Image upload failed");
      setImageUrl(result.secureUrl); setMessage("Image uploaded. Save the blog to keep it.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Upload failed"); }
    finally { setPending(false); }
  };
  const field = "w-full rounded-xl border border-white/15 bg-surface-2 px-4 py-3 text-paper outline-none focus:border-brand";
  if (view !== "new" && view !== "edit") return <BlogLibrary posts={posts} />;
  if (view === "edit" && !posts.some((item) => item.id === selectedId)) return <div className="mt-8 rounded-2xl bg-surface p-6">Blog not found. <Link href="/blog?view=all" className="text-brand">Back to all blogs</Link></div>;
  return <div className="mt-8 space-y-6">
    <section className="rounded-3xl border border-white/15 bg-surface p-6 sm:p-8">
      <div className="flex flex-wrap items-center justify-between gap-4"><div><p className="text-xs font-bold uppercase tracking-[.22em] text-brand">Blog document editor</p><h2 className="mt-2 text-3xl font-bold">{post.id ? "Edit Blog" : "Add New Blog"}</h2><p className="mt-2 text-sm text-muted">Write, preview and publish website blogs.</p></div><div className="flex gap-2"><button type="button" onClick={() => setPreview(!preview)} className="rounded-xl border border-white/15 px-5 py-3 font-semibold">{preview ? "Edit" : "Preview"}</button><button type="button" disabled={pending} onClick={save} className="rounded-xl bg-brand px-5 py-3 font-bold text-white disabled:opacity-50">{pending ? "Working…" : "Save"}</button></div></div>
      {message && <p role="status" className="mt-4 text-sm text-brand">{message}</p>}
    </section>
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_320px]"><div className="min-w-0 space-y-5">
      <section className="rounded-3xl border border-white/15 bg-surface p-5"><label className="text-xs font-bold uppercase tracking-widest text-muted">Blog title<input className={`${field} mt-2 text-xl font-bold`} placeholder="Enter blog title" value={post.title} onChange={(e) => { const title=e.target.value; update({title,slug: post.slug === slugify(post.title) || !post.slug ? slugify(title) : post.slug}); }} /></label><div className="mt-4 grid gap-4 md:grid-cols-2"><label className="text-xs font-bold uppercase tracking-widest text-muted">Slug<input className={`${field} mt-2 normal-case`} value={post.slug} onChange={(e) => update({slug:e.target.value})} /></label><label className="text-xs font-bold uppercase tracking-widest text-muted">Excerpt<textarea className={`${field} mt-2 min-h-14 normal-case`} placeholder="Short blog summary" value={post.excerpt} onChange={(e) => update({excerpt:e.target.value})} /></label></div></section>
      <section className={`${fullScreen ? "fixed inset-3 z-[100] flex flex-col overflow-auto" : "overflow-hidden"} rounded-3xl border border-white/15 bg-surface`}>
        <BlogToolbar command={command} zoom={zoom} setZoom={setZoom} source={source} toggleSource={toggleSource} fullScreen={fullScreen} toggleFullScreen={() => setFullScreen(!fullScreen)} addLink={addLink} addImage={() => inlineFileInput.current?.click()} addTable={addTable} />
        <input ref={inlineFileInput} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(event) => { const file = event.target.files?.[0]; if (file) void uploadInline(file); event.currentTarget.value = ""; }} />      {preview ? <div className="min-h-[440px] bg-white p-5 text-slate-900"><h2 className="mb-6 text-4xl font-bold">{post.title || "Blog preview"}</h2>{imageUrl && <img src={imageUrl} alt={post.title} className="mb-8 max-h-80 w-full rounded-xl object-cover" />}<iframe title="Blog preview" sandbox="allow-popups allow-popups-to-escape-sandbox" srcDoc={`<base target="_blank"><style>body{font:18px/1.8 Arial,sans-serif;padding:24px;color:#111}h2,h3{line-height:1.3}blockquote{border-left:3px solid #be0015;padding-left:16px}a{color:#be0015}</style>${body}`} className="min-h-[420px] w-full border-0" /></div> : source ? <textarea className="min-h-[520px] w-full bg-surface p-5 font-mono text-sm outline-none" value={body} onChange={(e)=>setBody(e.target.value)} aria-label="Blog HTML source" /> : <div className="min-h-[520px] bg-[#f3f1ef] p-5 sm:p-9"><div ref={editor} contentEditable suppressContentEditableWarning onInput={(e)=>{setBody(e.currentTarget.innerHTML);rememberSelection();}} onMouseUp={rememberSelection} onKeyUp={rememberSelection} data-placeholder="Start writing your blog..." style={{ zoom: `${zoom}%` }} className="blog-editor-sheet mx-auto min-h-[480px] max-w-[800px] bg-white p-8 text-slate-900 shadow-xl outline-none sm:p-14" /></div>}</section>
    </div><aside className="space-y-5"><section className="rounded-3xl border border-white/15 bg-surface p-5"><h3 className="font-bold">Publish</h3><label className="mt-4 block text-xs uppercase text-muted">Status<select className={`${field} mt-2`} value={post.status} onChange={(e)=>update({status:e.target.value as Post["status"]})}><option value="DRAFT">Draft</option><option value="PUBLISHED">Published</option><option value="ARCHIVED">Archived</option></select></label><label className="mt-4 flex items-center gap-2 text-sm"><input type="checkbox" checked={featured} onChange={(e)=>setFeatured(e.target.checked)} />Featured Blog</label></section>
      <section className="rounded-3xl border border-white/15 bg-surface p-5"><h3 className="font-bold">Featured Image</h3><div className="mt-4 grid aspect-[16/9] place-items-center overflow-hidden rounded-xl bg-surface-2">{imageUrl ? <img src={imageUrl} alt="Featured preview" className="h-full w-full object-cover" /> : <span className="text-sm text-muted">No featured image</span>}</div><input ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e)=>{const file=e.target.files?.[0];if(file) void upload(file);e.target.value="";}} /><button type="button" onClick={()=>fileInput.current?.click()} className="mt-3 w-full rounded-xl border border-dashed border-brand/50 px-3 py-3 text-sm font-bold text-brand">Upload / Replace Image</button></section>
      <section className="rounded-3xl border border-white/15 bg-surface p-5"><h3 className="font-bold">Tags & author</h3><input className={`${field} mt-4`} placeholder="Tags, separated by commas" value={tags} onChange={(e)=>setTags(e.target.value)} /><input className={`${field} mt-3`} placeholder="Author" value={post.authorName} onChange={(e)=>update({authorName:e.target.value})} /></section>
      <section className="rounded-3xl border border-white/15 bg-surface p-5"><h3 className="font-bold">SEO</h3><input className={`${field} mt-4`} placeholder="SEO title" value={seoTitle} onChange={(e)=>setSeoTitle(e.target.value)} /><textarea className={`${field} mt-3 min-h-24`} placeholder="Meta description" value={metaDescription} onChange={(e)=>setMetaDescription(e.target.value)} /><input className={`${field} mt-3`} placeholder="Focus keyword" value={focusKeyword} onChange={(e)=>setFocusKeyword(e.target.value)} /></section></aside></div>
    <div className="flex flex-wrap gap-4 text-sm font-bold"><Link href="/blog?view=all" className="text-brand">← All Blogs</Link>{post.id && post.status === "PUBLISHED" && <a href={`${process.env.NEXT_PUBLIC_FRONTEND_URL || "http://localhost:3000"}/blog/${post.slug}`} target="_blank" rel="noreferrer" className="text-brand">Open public blog ↗</a>}</div>
  </div>;
}
