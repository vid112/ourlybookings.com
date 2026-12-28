import { load } from "cheerio";

const allowed = new Set(["p", "br", "hr", "div", "span", "font", "h2", "h3", "h4", "strong", "b", "em", "i", "u", "s", "sup", "sub", "ul", "ol", "li", "blockquote", "a", "img", "table", "tbody", "thead", "tr", "td", "th"]);
const safeColor = (value: string) => /^(#[0-9a-f]{3,8}|rgba?\([\d\s.,%]+\))$/i.test(value);

export function cleanBlogHtml(input: string) {
  const $ = load(`<main>${input}</main>`);
  $("script,style,iframe,object,embed,form,svg,math,template").remove();
  $("main *").each((_, element) => {
    if (element.type !== "tag") return;
    const tag = element.name.toLowerCase();
    if (!allowed.has(tag)) {
      $(element).replaceWith($(element).contents());
      return;
    }
    const href = tag === "a" ? $(element).attr("href") : undefined;
    const src = tag === "img" ? $(element).attr("src") : undefined;
    const alt = tag === "img" ? $(element).attr("alt") : undefined;
    const face = tag === "font" ? $(element).attr("face") : undefined;
    const size = tag === "font" ? $(element).attr("size") : undefined;
    const color = tag === "font" ? $(element).attr("color") : undefined;
    const style = $(element).attr("style") ?? "";
    for (const name of Object.keys(element.attribs ?? {})) $(element).removeAttr(name);
    if (href && /^https?:\/\//i.test(href)) {
      $(element).attr("href", href).attr("rel", "nofollow noopener noreferrer").attr("target", "_blank");
    }
    if (tag === "img" && src && /^https?:\/\//i.test(src)) $(element).attr("src", src).attr("alt", (alt ?? "Blog image").slice(0, 160));
    if (tag === "font") {
      if (face && /^(Arial|Georgia|Times New Roman|Verdana)$/i.test(face)) $(element).attr("face", face);
      if (size && /^[1-7]$/.test(size)) $(element).attr("size", size);
      if (color && safeColor(color)) $(element).attr("color", color);
    }
    const safeStyle = style.split(";").map((part) => part.trim()).filter((part) => {
      const [property, value] = part.split(":").map((item) => item?.trim().toLowerCase());
      return ((property === "color" || property === "background-color") && !!value && safeColor(value)) ||
        (property === "text-align" && /^(left|center|right|justify)$/.test(value ?? "")) ||
        (property === "font-size" && /^\d{1,2}(px|pt|em|rem)$/.test(value ?? "")) ||
        (property === "font-family" && /^(arial|georgia|times new roman|verdana)$/.test(value ?? ""));
    }).join("; ");
    if (safeStyle) $(element).attr("style", safeStyle);
  });
  return $("main").html() ?? "";
}
