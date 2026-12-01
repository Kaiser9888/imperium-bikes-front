"use client";

import { useState } from "react";
import { Download, Loader2 } from "lucide-react";
import { toast } from "sonner";

import api from "@/lib/api";
import { cn } from "@/lib/utils";

type Situacao = { status: "DESLIGADO" | "PREPARANDO" | "PRONTO"; url?: string };

const PREPARANDO = "A cópia com a marca do criador ainda está sendo preparada. Tente de novo em alguns minutos.";

/**
 * Baixar o vídeo (só quando o criador deixou). O arquivo é uma cópia com a marca d'água do
 * criador (orca + nome + selo), nunca o original.
 */
export function BotaoBaixar({ videoId, className }: { videoId: string; className?: string }) {
    const [buscando, setBuscando] = useState(false);

    async function baixar() {
        setBuscando(true);
        try {
            const { data } = await api.get<Situacao>(`/api/videos/${videoId}/download`);
            if (data.status === "PRONTO" && data.url) window.location.href = data.url;
            else if (data.status === "PREPARANDO") toast.info(PREPARANDO);
            else toast.error("O criador não deixa baixar este vídeo.");
        } catch {
            toast.error("Não foi possível baixar agora. Tente novamente.");
        } finally {
            setBuscando(false);
        }
    }

    return (
        <button
            type="button"
            onClick={baixar}
            disabled={buscando}
            className={cn(
                "inline-flex h-10 cursor-pointer items-center gap-2 rounded-full border border-border px-4 text-sm font-medium text-foreground transition-colors hover:bg-muted/80 disabled:opacity-60",
                className,
            )}
        >
            {buscando ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <Download className="size-4" aria-hidden="true" />}
            Baixar
        </button>
    );
}

/** Em "Meus vídeos": o criador liga ou desliga o download com a marca dele. */
export function AlternarDownload({
    videoId,
    permitido,
    onMudou,
}: {
    videoId: string;
    permitido: boolean;
    onMudou: (permitido: boolean) => void;
}) {
    const [salvando, setSalvando] = useState(false);

    async function alternar() {
        setSalvando(true);
        try {
            const { data } = await api.put<Situacao>(`/api/videos/${videoId}/download`, { permitir: !permitido });
            onMudou(!permitido);
            toast.success(
                permitido
                    ? "Download desligado."
                    : data.status === "PRONTO"
                      ? "Download ligado."
                      : "Download ligado. Estamos preparando a cópia com a sua marca; em alguns minutos já dá para baixar.",
            );
        } catch (cause) {
            const msg = (cause as { response?: { data?: { message?: string } } })?.response?.data?.message;
            toast.error(msg || "Não foi possível mudar agora.");
        } finally {
            setSalvando(false);
        }
    }

    return (
        <button
            type="button"
            onClick={alternar}
            disabled={salvando}
            aria-pressed={permitido}
            title={permitido ? "Download ligado (com a sua marca). Toque para desligar." : "Deixar as pessoas baixarem (com a sua marca)"}
            aria-label={permitido ? "Desligar download" : "Permitir download com a sua marca"}
            className={cn(
                "grid size-9 cursor-pointer place-items-center rounded-lg transition-colors disabled:opacity-50",
                permitido ? "bg-brand/10 text-brand hover:bg-brand/20" : "text-muted-foreground hover:bg-surface-muted hover:text-foreground",
            )}
        >
            {salvando ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <Download className="size-4" aria-hidden="true" />}
        </button>
    );
}
