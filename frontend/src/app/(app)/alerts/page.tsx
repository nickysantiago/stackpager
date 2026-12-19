import type { Metadata } from "next";
import { Suspense } from "react";
import { AlertFeed } from "@/components/app/alert-feed";
import { LoadingPanel, PageHeader } from "@/components/app/panel";

export const metadata: Metadata = { title: "Alerts" };

export default function AlertsPage() {
  return (
    <div className="space-y-6">
      <PageHeader title="Alerts" />
      {/* The filters are in the address, which isn't known until someone opens the page. */}
      <Suspense fallback={<LoadingPanel />}>
        <AlertFeed />
      </Suspense>
    </div>
  );
}
