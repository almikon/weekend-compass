import { safeAuthRedirect } from "@/lib/auth-redirect";
import { TwoFactorChallenge } from "./TwoFactorChallenge";

export default async function TwoFactorPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  return <TwoFactorChallenge initialNext={safeAuthRedirect(params.next)}/>;
}
