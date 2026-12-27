import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CheckCircle2 } from "lucide-react";
import { Footer } from "@/components/Footer";
import { Navbar } from "@/components/Navbar";
import { ScannerClient } from "@/components/ScannerClient";
import { getSessionContext } from "@/lib/auth";
import { TOOL_PAGES } from "@/lib/pseo-data";

export function generateStaticParams() {
  return TOOL_PAGES.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const page = TOOL_PAGES.find((p) => p.slug === slug);
  if (!page) return { title: "Tool Not Found" };
  return { title: page.title, description: page.description };
}

export default async function ToolPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const page = TOOL_PAGES.find((p) => p.slug === slug);
  if (!page) notFound();

  const session = await getSessionContext();
  const jsonLd = JSON.stringify({
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: page.title,
    applicationCategory: "BusinessApplication",
    operatingSystem: "Web",
    offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
  }).replace(/</g, "\\u003c");

  return (
    <div className="flex min-h-screen flex-col">
      <Navbar authenticated={Boolean(session)} workspaceName={session?.workspaceName} />
      <main id="main-content" className="mx-auto w-full max-w-5xl flex-1 px-4 py-12 sm:px-6">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd }} />

        <p className="text-xs font-semibold uppercase tracking-wider text-[#0F766E]">
          Free Diagnostic Utility
        </p>
        <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-[#0F2942] sm:text-4xl">
          {page.headline}
        </h1>
        <p className="mt-3 max-w-3xl text-base leading-relaxed text-[#475569]">{page.subheadline}</p>

        <ul className="mt-6 grid gap-3 sm:grid-cols-2">
          {page.checks.map((item) => (
            <li key={item} className="flex items-start gap-2.5 rounded-xl border border-[#E2E8F0] bg-white p-4 text-sm text-[#0F172A]">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#0F766E]" aria-hidden="true" />
              <span>{item}</span>
            </li>
          ))}
        </ul>

        <div className="mt-8">
          <ScannerClient />
        </div>
      </main>
      <Footer />
    </div>
  );
}
