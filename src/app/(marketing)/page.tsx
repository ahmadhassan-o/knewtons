// Public landing page served at the root of knewtons.pk (marketing host).
// Tenant-scoped subdomains will hit the same route but with a tenant context;
// for now we keep this purely marketing-focused.
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { GraduationCap, Receipt, Workflow } from "lucide-react";

const features = [
  {
    icon: Workflow,
    title: "Multi-tenant by design",
    body: "Every school gets its own subdomain, branding, and data isolation — no shared tables, no leakage.",
  },
  {
    icon: Receipt,
    title: "Pakistan-native vouchers",
    body: "Bank challans, JazzCash & EasyPaisa flows, fee categories, and late-fee rules built for local realities.",
  },
  {
    icon: GraduationCap,
    title: "Flexible exams",
    body: "Term, mid, final, mock — configure marking schemes, grading scales, and report cards per institution.",
  },
];

export default function MarketingPage() {
  return (
    <main className="flex flex-1 flex-col">
      <section className="border-b">
        <div className="mx-auto max-w-5xl px-6 py-24 text-center">
          <p className="mb-4 text-sm font-medium uppercase tracking-wider text-muted-foreground">
            Knewtons
          </p>
          <h1 className="text-balance text-5xl font-semibold tracking-tight sm:text-6xl">
            The operating system for Pakistani schools & colleges.
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-pretty text-lg text-muted-foreground">
            Admissions, fees, attendance, exams, and reports — one platform built for the way
            institutions in Pakistan actually run.
          </p>
          <div className="mt-10 flex justify-center gap-3">
            <Button asChild size="lg">
              <Link href="/sign-up">Get started</Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link href="/sign-in">Sign in</Link>
            </Button>
          </div>
        </div>
      </section>

      <section className="mx-auto w-full max-w-5xl px-6 py-20">
        <div className="grid gap-6 md:grid-cols-3">
          {features.map(({ icon: Icon, title, body }) => (
            <Card key={title}>
              <CardHeader>
                <Icon className="mb-3 h-6 w-6" />
                <CardTitle>{title}</CardTitle>
                <CardDescription>{body}</CardDescription>
              </CardHeader>
              <CardContent />
            </Card>
          ))}
        </div>
      </section>

      <footer className="mt-auto border-t">
        <div className="mx-auto max-w-5xl px-6 py-6 text-sm text-muted-foreground">
          © {new Date().getFullYear()} Knewtons
        </div>
      </footer>
    </main>
  );
}
