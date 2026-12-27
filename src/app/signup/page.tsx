import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthFormClient } from "@/components/AuthFormClient";
import { Footer } from "@/components/Footer";
import { Navbar } from "@/components/Navbar";
import { getSessionContext } from "@/lib/auth";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Create Free Workspace",
  description: "Create a ConsentPulse workspace to continuously monitor Consent Mode v2 and pre-consent tracker leaks.",
};

export default async function SignupPage() {
  const session = await getSessionContext();
  if (session) {
    redirect("/dashboard");
  }

  return (
    <div className="flex min-h-screen flex-col">
      <Navbar />
      <main id="main-content" className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 py-12">
        <AuthFormClient mode="signup" />
      </main>
      <Footer />
    </div>
  );
}
