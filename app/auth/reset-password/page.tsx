import { safeAuthRedirect } from "@/lib/auth-redirect";
import { ResetPasswordPanel } from "../AuthFlowPanel";

export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const token = Array.isArray(params.token) ? params.token[0] : params.token;
  const error = Array.isArray(params.error) ? params.error[0] : params.error;
  return <ResetPasswordPanel token={token || ""} next={safeAuthRedirect(params.next)} invalid={Boolean(error)}/>;
}
