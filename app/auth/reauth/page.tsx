import { safeAuthRedirect } from "@/lib/auth-redirect";
import { ReauthPanel } from "./ReauthPanel";

export default async function ReauthPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  return <ReauthPanel next={safeAuthRedirect(params.next)}/>;
}
