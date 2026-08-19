import { safeAuthRedirect } from "@/lib/auth-redirect";
import { CheckEmailPanel } from "../AuthFlowPanel";

export default async function CheckEmailPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  return <CheckEmailPanel next={safeAuthRedirect(params.next)}/>;
}
