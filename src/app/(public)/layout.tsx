// Standalone public gate pages: subscription-expired, subscription-cancelled,
// upgrade-required, and the onboarding placeholder. No app shell, no
// authenticated chrome — just the marketing background and a centered card.
export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return <div className="flex min-h-screen flex-1 flex-col bg-background">{children}</div>;
}
