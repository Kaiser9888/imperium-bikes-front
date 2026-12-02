// components/carteira/StripeStatusBanner.tsx
"use client";

import { useState } from "react";
import { useAuth } from "@clerk/nextjs";

import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/apiClient";

import type { ContaConectadaResponse } from "@/types/contaConectada";
import ConnectStripeButton from "./ConnectStripeButton";
import { EmAnaliseStripe } from "./EmAnaliseStripe";

export default function StripeStatusBanner({ status: inicial }: { status: ContaConectadaResponse }) {
  const [status, setStatus] = useState(inicial);

  if (status.emAnalise && !status.onboardingCompleto) {
    return <EmAnaliseStripe onPronto={setStatus} />;
  }

  // Pronto para vender, mas a Stripe travou o depósito no banco: sem este aviso o vendedor via
  // "tudo certo" enquanto o dinheiro ficava parado e achava que tinha sido roubado
  if (status.onboardingCompleto && status.saqueBloqueado) {
    return (
      <div role="alert" className="rounded-lg border border-warning/40 bg-warning/10 px-4 py-4">
        <p className="text-sm font-semibold text-foreground">O depósito no seu banco está parado</p>
        <p className="mt-1 mb-3 text-sm text-muted-foreground">
          {status.temPendencia
            ? "Suas vendas estão seguras e o dinheiro está guardado no seu saldo da Stripe, mas ela só deposita no banco depois que você enviar o que está faltando no cadastro (geralmente um documento ou a conta bancária). Leva poucos minutos."
            : "Suas vendas estão seguras e o dinheiro está guardado no seu saldo da Stripe. Ela está conferindo seus dados e libera o depósito assim que terminar, em geral em até 2 dias úteis."}
        </p>
        {status.temPendencia ? (
          <ConnectStripeButton texto="Resolver na Stripe" />
        ) : (
          <ConferirDeNovo onStatus={setStatus} />
        )}
      </div>
    );
  }

  // Conta "Ativada", mas o depósito voltou (banco errado): o dinheiro fica no saldo até corrigir
  if (status.onboardingCompleto && status.repasseFalhou) {
    return (
      <div role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-4">
        <p className="text-sm font-semibold text-foreground">O depósito no seu banco falhou</p>
        <p className="mt-1 mb-3 text-sm text-muted-foreground">
          O dinheiro não se perdeu: voltou para o seu saldo na Stripe. Quase sempre é a conta bancária
          cadastrada errada (banco, agência ou número). Corrija na sua conta da Stripe e o próximo
          depósito sai com o valor todo.
        </p>
        <ConnectStripeButton rota="/api/conta-conectada/painel" texto="Corrigir conta bancária" novaAba />
      </div>
    );
  }

  if (status.onboardingCompleto) {
    return (
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-3 rounded-lg border border-verdigris/30 bg-verdigris/5 px-4 py-3">
        <span className="wax-seal flex h-6 w-6 items-center justify-center rounded-full bg-verdigris text-[11px] font-bold text-white">
          ✓
        </span>
        <span className="flex-1 text-sm text-foreground">
          Sua conta está conectada e pronta para receber pagamentos.
        </span>
        <ConnectStripeButton rota="/api/conta-conectada/painel" texto="Meus depósitos e dados bancários" novaAba variante="secondary" />
      </div>
    );
  }

  if (status.temConta && !status.onboardingCompleto) {
    return (
      <div className="rounded-lg border border-accent/40 bg-accent/10 px-4 py-4">
        <p className="text-sm text-foreground mb-3">
          Seu cadastro na Stripe está incompleto. Finalize para poder receber
          os valores das suas vendas.
        </p>
        <ConnectStripeButton />
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-border bg-muted px-4 py-4">
      <p className="text-sm text-foreground mb-3">
        Para vender e receber pagamentos, você precisa conectar uma conta na
        Stripe. Leva poucos minutos.
      </p>
      <ConnectStripeButton />
    </div>
  );
}

/** Pergunta à Stripe de novo; se o depósito foi liberado, o aviso vira o "pronta" verde. */
function ConferirDeNovo({ onStatus }: { onStatus: (s: ContaConectadaResponse) => void }) {
  const { getToken } = useAuth();
  const [conferindo, setConferindo] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);

  async function conferir() {
    setConferindo(true);
    setAviso(null);
    try {
      const s = await apiFetch<ContaConectadaResponse>("/api/conta-conectada/atualizar-status", getToken, { method: "POST" });
      if (s.saqueBloqueado && !s.temPendencia) setAviso("Ainda em análise. Tente de novo mais tarde.");
      onStatus(s);
    } catch {
      setAviso("Não deu para conferir agora. Tente de novo em instantes.");
    } finally {
      setConferindo(false);
    }
  }

  return (
    <div>
      <Button variant="secondary" onClick={conferir} disabled={conferindo}>
        {conferindo ? "Conferindo..." : "Conferir de novo"}
      </Button>
      {aviso && <p role="status" className="mt-2 text-sm text-muted-foreground">{aviso}</p>}
    </div>
  );
}
