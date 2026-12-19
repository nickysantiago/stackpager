import { AppNav } from "@/components/app/app-nav";

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[15rem_minmax(0,1fr)]">
      <AppNav />
      <div>
        <p className="border-b border-line px-4 py-2 text-center text-[13px] text-ink-3 sm:px-8">
          Preview: alerts are samples, no emails are sent.
        </p>
        <main className="mx-auto max-w-6xl px-4 py-8 sm:px-8">{children}</main>
      </div>
    </div>
  );
}
