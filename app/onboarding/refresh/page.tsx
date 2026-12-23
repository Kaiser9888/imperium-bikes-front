// app/onboarding/refresh/page.tsx
// A Stripe redireciona pra cá se o link de onboarding expirar no meio do processo
"use client";

import Link from "next/link";
import { useAuth } from "@clerk/nextjs";
import { useEffect, useState } from "react";
import ConnectStripeButton from "@/components/carteira/ConnectStripeButton";
import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/apiClient";
import type { ContaConectadaResponse } from "@/types/contaConectada";

export default function OnboardingRefreshPage() {
  const { getToken, isLoaded, isSignedIn } = useAuth();
  const [falhou, setFalhou] = useState(false);

  useEffect(() => {
    if (!isLoaded || !isSignedIn) return;
    apiFetch<ContaConectadaResponse>("/api/conta-conectada/onboarding", getToken, {
      method: "POST",
    })
      .then((data) => {
        if (data.onboardingUrl) window.location.href = data.onboardingUrl;
        else setFalhou(true);
      })
      .catch(() => setFalhou(true));
  }, [isLoaded, isSignedIn, getToken]);

  const semConta = isLoaded && !isSignedIn;

  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-4 px-4 py-20 text-center text-sm text-muted-foreground">
      <p role="status">
        {semConta
          ? "Entre na sua conta para continuar o cadastro de recebimentos."
          : falhou
            ? "O link do cadastro venceu e não deu para abrir outro agora. O que você já preencheu está salvo."
            : "Abrindo o cadastro de recebimentos de novo..."}
      </p>
      {semConta && (
        <Button asChild>
          <Link href="/sign-in?redirect_url=%2Fonboarding%2Frefresh">Entrar</Link>
        </Button>
      )}
      {falhou && <ConnectStripeButton texto="Tentar de novo" />}
    </div>
  );
}
