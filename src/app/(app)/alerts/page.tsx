import type { Metadata } from "next";
import { AlertFeed } from "@/components/app/alert-feed";

export const metadata: Metadata = { title: "Alerts" };

export default function AlertsPage() {
  return <AlertFeed />;
}
