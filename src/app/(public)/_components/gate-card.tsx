// Shared chrome for the three subscription/feature gate pages: cream background,
// centered white card, brand wordmark up top, footer note about data retention.
import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export type GateAction =
  | { kind: "primary"; href: string; label: string }
  | { kind: "ghost"; href: string; label: string };

export function GateCard({
  caption,
  heading,
  body,
  actions,
  footer,
}: {
  caption?: string;
  heading: string;
  body: React.ReactNode;
  actions: GateAction[];
  footer?: React.ReactNode;
}) {
  return (
    <main className="flex min-h-screen flex-1 flex-col items-center justify-center px-4 py-12">
      <div className="mb-8">
        <Logo size="lg" href="/" />
      </div>
      <div className="w-full max-w-md">
        <Card className="border border-border-soft bg-card shadow-[0_8px_30px_-20px_rgba(20,26,16,0.18)]">
          <CardHeader className="text-center">
            {caption && (
              <p className="text-[12px] font-medium uppercase tracking-[0.1em] text-primary-700">
                {caption}
              </p>
            )}
            <CardTitle className="text-xl font-bold tracking-tight md:text-2xl">
              {heading}
            </CardTitle>
            <CardDescription className="text-base leading-relaxed text-muted-foreground">
              {body}
            </CardDescription>
          </CardHeader>
          <CardContent />
          <CardFooter className="flex flex-col gap-2.5">
            {actions.map((a) => (
              <Link key={a.label} href={a.href} className="w-full">
                <Button
                  variant={a.kind === "primary" ? "action" : "ghost"}
                  className="w-full"
                  size="lg"
                >
                  {a.label}
                </Button>
              </Link>
            ))}
          </CardFooter>
        </Card>
        {footer && (
          <p className="mt-6 text-center text-xs text-muted-foreground">{footer}</p>
        )}
      </div>
    </main>
  );
}
