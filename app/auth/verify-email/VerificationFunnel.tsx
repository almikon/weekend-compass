"use client";

import { useEffect } from "react";
import { trackAccountFunnel } from "@/lib/account-funnel";

export function VerificationFunnel() {
  useEffect(() => trackAccountFunnel("email_verified", true), []);
  return null;
}
