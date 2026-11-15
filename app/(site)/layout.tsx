import { Footer } from "@/components/footer";
import { Topbar } from "@/components/topbar";
import { getSite } from "@/app/lib/content";
import { SectionHero } from "./components/section-hero";

/**
 * Site chrome. The nav is fixed and the hero sits beneath it, so `<main>`
 * carries no top padding — pages that aren't full-bleed add their own.
 *
 * The hero lives here rather than in each page so it survives navigation:
 * moving between sections re-tints one running glyph field instead of
 * tearing it down and building another.
 */
export default async function SiteLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const site = await getSite();

  return (
    <>
      <Topbar links={site.nav} />
      <main className="flex-1">
        <SectionHero
          site={{
            name: site.name,
            role: site.role,
            tagline: site.tagline,
            roles: site.roles,
            substackUrl: site.externalBlog.profileUrl,
            goodreadsUrl: site.goodreads.profileUrl,
          }}
        />
        {children}
      </main>
      <Footer site={site} />
    </>
  );
}
