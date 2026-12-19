import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AlertPage } from "@/components/alert/alert-page";
import { AlertUnavailable } from "@/components/alert/alert-unavailable";
import { fetchAlert, fetchRelated } from "@/lib/server-api";

type Props = PageProps<"/alerts/[id]">;

/** People paste CVE ids in capitals, so /alerts/CVE-2026-53362 works too. */
const readId = async (params: Props["params"]) => decodeURIComponent((await params).id).toLowerCase();

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  // If the API is down, the page below says so.
  const alert = await fetchAlert(await readId(params)).catch(() => null);
  return { title: alert?.title ?? "Alert" };
}

export default async function Page({ params }: Props) {
  let alert;
  try {
    alert = await fetchAlert(await readId(params));
  } catch (error) {
    console.error("Can't load the alert:", error);
    return <AlertUnavailable />;
  }
  if (!alert) notFound();
  const [tool] = alert.tools;
  // Nice to have, so the page doesn't depend on it.
  const related = tool ? await fetchRelated(tool.id, alert.id).catch(() => []) : [];
  return <AlertPage alert={alert} related={related} />;
}
