export type SessionScope = "admin" | "post-ad";
export const issuer = "ourly-bookings";
export const sessionCookies = (scope: SessionScope) => ({
  access: scope === "admin" ? "ourly_admin_access" : "ourly_post_ad_access",
  refresh: scope === "admin" ? "ourly_admin_refresh" : "ourly_post_ad_refresh",
});
export const sessionKey = (scope: SessionScope, suffix: string) =>
  (scope === "admin" ? "ADMIN_" : "POST_AD_") + suffix;
export const hasScopeRole = (scope: SessionScope, roles: string[]) =>
  scope === "admin"
    ? roles.some((role) => ["Super Admin", "Admin", "Content Editor"].includes(role))
    : roles.includes("Advertiser");
