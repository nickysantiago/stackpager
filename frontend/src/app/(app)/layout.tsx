import { AppNav } from "@/components/app/app-nav";
import { DataStatus } from "@/components/app/data-status";
import { ThemeToggle } from "@/components/theme-toggle";

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[15rem_minmax(0,1fr)]">
      <AppNav />
      <div>
        <div className="flex items-center justify-center border-b border-line px-4 py-2 sm:px-8 lg:h-12 lg:justify-between lg:py-0">
          <DataStatus />
          <ThemeToggle className="max-lg:hidden" />
        </div>
        <main className="mx-auto max-w-6xl px-4 py-8 sm:px-8">{children}</main>
      </div>
    </div>
  );
}
