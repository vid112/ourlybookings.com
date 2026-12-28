import { pageMetadata } from "@/lib/page-seo";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getBlogPost, getBlogPosts } from "@/lib/blog";
import { BlogViewTracker } from "@/components/blog-view-tracker";

type Props = { params: Promise<{ slug: string }> };
async function defaultMetadata({ params }: Props): Promise<Metadata> {
  const post = await getBlogPost((await params).slug); if (!post) return {};
  const seo=post.seo; const image=typeof post.content === "string" ? undefined : post.content.imageUrl;
  return { title:seo?.seoTitle ?? post.title, description:seo?.metaDescription ?? post.excerpt, alternates:{canonical:seo?.canonicalUrl ?? `/blog/${post.slug}`}, robots:{index:seo?.robotsIndex ?? true,follow:seo?.robotsFollow ?? true}, openGraph:{title:seo?.seoTitle ?? post.title,description:seo?.metaDescription ?? post.excerpt,type:"article",images:image ? [image] : undefined} };
}
export default async function BlogPostPage({params}:Props) {
  const post=await getBlogPost((await params).slug); if(!post) notFound();
  const content=typeof post.content === "string" ? {body:post.content} : post.content;
  const body=content.body ?? ""; const related=(await getBlogPosts()).filter((item)=>item.id!==post.id).slice(0,4);
  return <main className="section-space"><BlogViewTracker slug={post.slug} /><div className="site-container"><Link href="/blog" className="text-sm font-bold uppercase tracking-[.16em] text-brand">← Back to blogs</Link><div className="mt-10 max-w-5xl"><p className="text-sm text-muted">{post.publishedAt ? new Date(post.publishedAt).toLocaleDateString("en-IN",{day:"numeric",month:"long",year:"numeric"}) : ""}</p><h1 className="mt-5 font-display text-5xl font-bold leading-tight tracking-tight sm:text-6xl">{post.title}</h1><p className="mt-7 text-xl leading-9 text-muted">{post.excerpt}</p><p className="mt-5 text-sm text-muted">By {post.authorName}</p></div><div className="mt-12 grid gap-8 lg:grid-cols-[minmax(0,1fr)_320px]"><div className="min-w-0">{content.imageUrl && <img src={content.imageUrl} alt={post.title} className="mb-8 aspect-[16/9] w-full rounded-3xl object-cover" />}<article className="blog-article surface-border rounded-3xl bg-surface p-6 text-lg leading-9 sm:p-10">{content.format === "HTML" ? <div dangerouslySetInnerHTML={{__html:body}} /> : body.split(/\n{2,}/).filter(Boolean).map((paragraph,index)=><p key={index}>{paragraph}</p>)}</article>{content.tags?.length ? <div className="mt-6 flex flex-wrap gap-2">{content.tags.map((tag)=><span key={tag} className="rounded-full bg-brand/10 px-4 py-2 text-sm text-brand">{tag}</span>)}</div> : null}</div><aside className="h-fit rounded-3xl border border-white/15 bg-surface p-6"><h2 className="text-xl font-bold">Related & latest blogs</h2><div className="mt-5 space-y-5">{related.map((item)=><Link href={`/blog/${item.slug}`} key={item.id} className="block border-b border-white/15 pb-5 font-semibold hover:text-brand">{item.title}</Link>)}</div><Link href="/blog" className="mt-5 inline-block font-bold text-brand">View all blogs →</Link></aside></div></div></main>;
}
export const dynamic="force-dynamic";

export async function generateMetadata(props: Props) {
  const route = await props.params;
  return pageMetadata(`/blog/${route.slug}`, await defaultMetadata(props));
}
