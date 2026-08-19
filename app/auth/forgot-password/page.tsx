import { safeAuthRedirect } from "@/lib/auth-redirect";
import { ForgotPasswordPanel } from "../AuthFlowPanel";

export default async function ForgotPasswordPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  return <ForgotPasswordPanel next={safeAuthRedirect(params.next)}/>;
}
