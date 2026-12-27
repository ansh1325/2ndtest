import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CheckCircle2 } from "lucide-react";
import { Footer } from "@/components/Footer";
import { Navbar } from "@/components/Navbar";
import { ScannerClient } from "@/components/ScannerClient";
import { getSessionContext } from "@/lib/auth";
import { COMPARE_PAGES } from "@/lib/pseo-data";

export function generateStaticParams() {
  return COMPARE_PAGES.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const page = COMPARE_PAGES.find((p) => p.slug === slug);
  if (!page) return { title: "Comparison Not Found" };
  return { title: page.title, description: page.description };
}

export default async function ComparePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const page = COMPARE_PAGES.find((p) => p.slug === slug);
  if (!page) notFound();

  const session = await getSessionContext();
  const jsonLd = JSON.stringify({
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: page.faqs.map((f) => ({
      "@type": "Question",
      name: f.q,
      acceptedAnswer: { "@type": "Answer", text: f.a },
    })),
  }).replace(/</g, "\\u003c");

  return (
    <div className="flex min-h-screen flex-col">
      <Navbar authenticated={Boolean(session)} workspaceName={session?.workspaceName} />
      <main id="main-content" className="mx-auto w-full max-w-5xl flex-1 px-4 py-12 sm:px-6">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd }} />

        <p className="text-xs font-semibold uppercase tracking-wider text-[#0F766E]">
          ConsentPulse vs. {page.competitor}
        </p>
        <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-[#0F2942] sm:text-4xl">
          {page.headline}
        </h1>
        <p className="mt-4 max-w-3xl text-base leading-relaxed text-[#475569]">{page.painSummary}</p>

        <div className="mt-8 grid gap-4 sm:grid-cols-2">
          <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-5">
            <p className="text-xs font-semibold uppercase text-[#991B1B]">{page.competitor} Typical Cost</p>
            <p className="mt-1 text-2xl font-extrabold text-[#991B1B] tabular-nums">{page.competitorCost}</p>
          </div>
          <div className="rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] p-5">
            <p className="text-xs font-semibold uppercase text-[#065F46]">ConsentPulse Flat Rate</p>
            <p className="mt-1 text-2xl font-extrabold text-[#065F46] tabular-nums">{page.consentPulseCost}</p>
          </div>
        </div>

        <div className="mt-8 overflow-hidden rounded-2xl border border-[#CBD5E1] bg-white">
          <div tabIndex={0} aria-label="Competitor feature comparison table" className="overflow-x-auto focus-visible:outline-2 focus-visible:outline-[#0F766E]">
            <table className="w-full text-left text-sm">
            <thead className="bg-[#0F2942] text-white">
              <tr>
                <th className="px-5 py-3.5 font-semibold">Capability</th>
                <th className="px-5 py-3.5 font-semibold">{page.competitor}</th>
                <th className="px-5 py-3.5 font-semibold">ConsentPulse</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {page.rows.map((row) => (
                <tr key={row.feature}>
                  <td className="px-5 py-3.5 font-semibold text-[#0F172A]">{row.feature}</td>
                  <td className="px-5 py-3.5 text-[#475569]">{row.competitorVal}</td>
                  <td className="px-5 py-3.5 font-semibold text-[#065F46]">
                    <span className="inline-flex items-center gap-1.5">
                      <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                      {row.consentPulseVal}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        </div>

        <div className="mt-10">
          <ScannerClient />
        </div>

        <section aria-labelledby="faq-heading" className="mt-12 rounded-2xl border border-[#E2E8F0] bg-white p-6">
          <h2 id="faq-heading" className="text-xl font-bold text-[#0F2942]">
            Migration &amp; Billing FAQ
          </h2>
          <dl className="mt-4 space-y-4">
            {page.faqs.map((faq) => (
              <div key={faq.q}>
                <dt className="text-sm font-bold text-[#0F172A]">{faq.q}</dt>
                <dd className="mt-1 text-sm text-[#475569]">{faq.a}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-6">
            <Link
              href="/pricing"
              className="inline-flex rounded-lg bg-[#0F2942] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#173B5E]"
            >
              View Flat-Rate Agency Plans
            </Link>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
