"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@clerk/nextjs";
import { useRouter } from "next/navigation";
import { BellRing, Check, Plus } from "lucide-react";
import { toast } from "sonner";

import api from "@/lib/api";
import { useUserSync } from "@/lib/UserSyncContext";
import { cn } from "@/lib/utils";
import { formatViews } from "@/lib/videos/format";

type Props = {
  /** Id do criador no backend. */
  userId?: string;
  /** "dark": sobre vídeo (Memento); "compact": só o ícone de +. */
  variant?: "default" | "dark" | "compact";
  /** Ação principal da página (perfil): botão cheio e da altura dos outros botões. */
  destaque?: boolean;
  /** Mostra "N seguidores" ao lado. */
  showCount?: boolean;
  className?: string;
  /** Avisa quem está em volta (ex.: total de seguidores do perfil) quando seguir ou deixar de seguir. */
  onMudou?: (seguindo: boolean) => void;
};

/** Mesmo formato das views: "1 mil", "1,2 mil" (antes "1,0 mil"). */
export function formatInscritos(n: number): string {
  return formatViews(n);
}

/** Seguir o criador. Some no próprio canal. */
export function SubscribeButton({ userId, variant = "default", destaque = false, showCount = false, className, onMudou }: Props) {
  const { isSignedIn } = useAuth();
  const router = useRouter();
  const { backendUserId } = useUserSync();
  const [inscrito, setInscrito] = useState(false);
  const [total, setTotal] = useState<number | null>(null);
  const [ocupado, setOcupado] = useState(false);
  // Até saber se já segue, o botão não responde: antes dava para "seguir" de novo e somar +1 só na tela
  const [conhecido, setConhecido] = useState(false);

  useEffect(() => {
    if (!userId) return;
    let ativo = true;
    api.get(`/api/users/${userId}/followers/count`).then((r) => ativo && setTotal(r.data.count)).catch(() => {});
    if (isSignedIn) {
      api.get(`/api/users/${userId}/is-following`)
        .then((r) => ativo && setInscrito(Boolean(r.data.isFollowing)))
        .catch(() => {})
        .finally(() => ativo && setConhecido(true));
    }
    return () => {
      ativo = false;
    };
  }, [userId, isSignedIn]);

  if (!userId || (backendUserId && backendUserId === userId)) return null;

  async function alternar() {
    if (!isSignedIn) {
      router.push(`/sign-in?redirect_url=${encodeURIComponent(window.location.pathname + window.location.search)}`);
      return;
    }
    setOcupado(true);
    const antes = inscrito;
    // Otimista: muda já e desfaz se o servidor recusar
    setInscrito(!antes);
    setTotal((t) => (t == null ? t : t + (antes ? -1 : 1)));
    try {
      if (antes) await api.delete(`/api/users/${userId}/follow`);
      else await api.post(`/api/users/${userId}/follow`);
      if (!antes) toast("Agora você segue este perfil.");
      onMudou?.(!antes);
    } catch {
      setInscrito(antes);
      setTotal((t) => (t == null ? t : t + (antes ? 1 : -1)));
      toast.error("Não foi possível atualizar. Tente de novo.");
    } finally {
      setOcupado(false);
    }
  }

  if (variant === "compact") {
    return (
      <button
        type="button"
        onClick={alternar}
        disabled={ocupado || (Boolean(isSignedIn) && !conhecido)}
        aria-pressed={inscrito}
        aria-label={inscrito ? "Deixar de seguir" : "Seguir"}
        className={cn(
          // O círculo é pequeno, mas a área de toque vai a 44px (before invisível)
          "relative grid size-5 cursor-pointer place-items-center rounded-full text-white shadow ring-2 ring-black/40 transition before:absolute before:-inset-3 before:content-['']",
          inscrito ? "bg-white text-black" : "bg-primary",
          className,
        )}
      >
        {inscrito ? <Check className="size-3" aria-hidden="true" /> : <Plus className="size-3" aria-hidden="true" />}
      </button>
    );
  }

  return (
    <div className={cn("flex items-center gap-3", className)}>
      {showCount && total != null && (
        <span className={cn("type-caption tabular-nums", variant === "dark" ? "text-white/70" : "text-muted-foreground")}>
          {formatInscritos(total)} {total === 1 ? "seguidor" : "seguidores"}
        </span>
      )}
      <button
        type="button"
        onClick={alternar}
        disabled={ocupado || (Boolean(isSignedIn) && !conhecido)}
        aria-pressed={inscrito}
        className={cn(
          // Simples e sem cor: contorno, cantos retos (não a pílula branca de outras plataformas)
          // Destaque usa a mesma fonte dos outros botões da linha (Mensagem)
          destaque ? "type-button" : "type-label",
          "inline-flex h-10 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-3.5 transition-colors disabled:opacity-60",
          destaque && "h-10 w-full px-5",
          destaque && !inscrito
            ? "bg-foreground text-background hover:bg-foreground/85"
            : inscrito
            ? variant === "dark"
              ? "bg-white/15 text-white hover:bg-white/25"
              : "bg-surface-muted text-foreground hover:bg-border"
            : variant === "dark"
              ? "text-white ring-1 ring-white/70 hover:bg-white/10"
              : "text-foreground ring-1 ring-foreground/60 hover:bg-foreground/5",
        )}
      >
        {inscrito ? <BellRing className="size-4" aria-hidden="true" /> : null}
        {inscrito ? "Seguindo" : "Seguir"}
      </button>
    </div>
  );
}
