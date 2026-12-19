import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AlertDetail } from "@/components/alert/alert-detail";
import { getAlertDetails } from "@/lib/alert-details";
import { getAlert, sampleAlerts } from "@/lib/alerts";

type Props = PageProps<"/alerts/[id]">;

export function generateStaticParams() {
  return sampleAlerts.map(({ id }) => ({ id }));
}

/** People paste CVE ids in capitals, so /alerts/CVE-2025-55182 works too. */
async function findAlert(params: Props["params"]) {
  return getAlert((await params).id.toLowerCase());
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const alert = await findAlert(params);
  return { title: alert?.title ?? "Alert not found" };
}

export default async function AlertPage({ params }: Props) {
  const alert = await findAlert(params);
  if (!alert) notFound();
  return <AlertDetail alert={alert} details={getAlertDetails(alert.id)} />;
}
