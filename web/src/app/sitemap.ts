import type { MetadataRoute } from "next";
import { SITE } from "@/lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  return ["/", "/register", "/login"].map((path) => ({ url: new URL(path, SITE.url).href }));
}
