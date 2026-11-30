"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useAuth } from "@clerk/nextjs";
import { CircleDollarSign, Clock, Eye, Heart, MessageSquare, TrendingDown, TrendingUp, UserPlus } from "lucide-react";

import { Skeleton } from "@/components/ui/skeleton";
import { sponsorImageUrl } from "@/components/perfil/SponsorBanners";
import { formatarPreco } from "@/lib/format";
import { cn } from "@/lib/utils";
import { fetchMyStats } from "@/lib/videos/api";
import { formatViews } from "@/lib/videos/format";
import type { CanalStats, CanalTotais } from "@/lib/videos/types";

type Metrica = "views" | "minutos" | "seguidores" | "curtidas" | "comentarios" | "receita";

const PERIODOS = [7, 28, 90] as const;

const METRICAS: { value: Metrica; rotulo: string; porDia: string; icone: typeof Eye }[] = [
    { value: "views", rotulo: "Visualizações", porDia: "Visualizações por dia", icone: Eye },
    { value: "minutos", rotulo: "Tempo assistido", porDia: "Minutos assistidos por dia", icone: Clock },
    { value: "seguidores", rotulo: "Novos seguidores", porDia: "Novos seguidores por dia", icone: UserPlus },
    { value: "curtidas", rotulo: "Curtidas", porDia: "Curtidas por dia", icone: Heart },
    { value: "comentarios", rotulo: "Comentários", porDia: "Comentários por dia", icone: MessageSquare },
    { value: "receita", rotulo: "Receita", porDia: "Receita por dia", icone: CircleDollarSign },
];

function valorDe(t: CanalTotais, m: Metrica): number {
    return Number(t[m] ?? 0);
}

function formatar(m: Metrica, v: number): string {
    if (m === "receita") return formatarPreco(v);
    if (m === "minutos") return v >= 60 ? `${(v / 60).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} h` : `${v} min`;
    return formatViews(v);
}

function dataCurta(iso: string): string {
    const [, mes, dia] = iso.split("-");
    return `${dia}/${mes}`;
}

/**
 * Painel do dono do canal: o que aconteceu no período escolhido, comparado com o período
 * anterior, e um gráfico por dia da métrica que a pessoa tocar. Dia sem movimento aparece zerado.
 */
export function PainelCriador() {
    const { getToken, isSignedIn } = useAuth();
    const [dias, setDias] = useState<number>(28);
    const [metrica, setMetrica] = useState<Metrica>("views");
    const [dados, setDados] = useState<CanalStats | null>(null);
    const [erro, setErro] = useState(false);

    useEffect(() => {
        if (!isSignedIn) return;
        let cancelado = false;
        (async () => {
            try {
                const token = await getToken();
                if (!token) throw new Error("sem sessão");
                const r = await fetchMyStats(token, dias);
                if (!cancelado) { setDados(r); setErro(false); }
            } catch {
                if (!cancelado) setErro(true);
            }
        })();
        return () => { cancelado = true; };
    }, [dias, getToken, isSignedIn]);

    const atual = METRICAS.find((m) => m.value === metrica)!;
    const carregando = !dados || dados.dias !== dias;

    return (
        <section aria-labelledby="painel-titulo" className="mt-6">
            <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                    <h2 id="painel-titulo" className="type-h3 text-foreground">Desempenho do canal</h2>
                    <p className="type-caption text-muted-foreground">Só você vê estes números. Toque num quadro para ver o gráfico dele.</p>
                </div>
                <div role="group" aria-label="Período" className="flex gap-1 rounded-xl border border-border bg-surface-muted/60 p-1">
                    {PERIODOS.map((p) => (
                        <button
                            key={p}
                            type="button"
                            onClick={() => setDias(p)}
                            aria-pressed={dias === p}
                            className={cn(
                                "type-caption cursor-pointer rounded-lg px-3 py-1.5 font-semibold transition-colors",
                                dias === p ? "bg-surface text-foreground shadow-sm ring-1 ring-border" : "text-muted-foreground hover:text-foreground"
                            )}
                        >
                            {p} dias
                        </button>
                    ))}
                </div>
            </div>

            {erro && !dados ? (
                <p role="alert" className="type-body-small mt-4 rounded-2xl border border-border bg-surface p-4 text-muted-foreground">
                    Não foi possível carregar os números agora. Tente de novo em instantes.
                </p>
            ) : (
                <>
                    <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                        {METRICAS.map((m) => (
                            <Quadro
                                key={m.value}
                                metrica={m}
                                ativo={metrica === m.value}
                                onClick={() => setMetrica(m.value)}
                                valor={carregando ? null : valorDe(dados.periodo, m.value)}
                                anterior={carregando ? 0 : valorDe(dados.anterior, m.value)}
                                dias={dias}
                            />
                        ))}
                    </div>

                    <div className="mt-3 rounded-2xl border border-border bg-surface p-4 sm:p-5">
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                            <h3 className="type-label text-foreground">{atual.porDia}</h3>
                            <p className="type-caption text-muted-foreground">últimos {dias} dias</p>
                        </div>
                        {carregando ? (
                            <Skeleton className="mt-4 h-48 rounded-xl" />
                        ) : (
                            <Grafico
                                pontos={dados.serie.map((d) => ({ dia: d.dia, valor: Number(d[metrica] ?? 0) }))}
                                formatar={(v) => formatar(metrica, v)}
                                rotulo={atual.porDia}
                            />
                        )}
                        {metrica === "receita" && dados && (
                            <p className="type-caption mt-3 text-muted-foreground">
                                Desde o início: <span className="font-semibold text-foreground">{formatarPreco(Number(dados.geral.receita ?? 0))}</span>.{" "}
                                <Link href="/videos/monetizacao" className="font-semibold text-foreground underline underline-offset-2">Ver monetização</Link>
                            </p>
                        )}
                    </div>

                    {dados && !carregando && <TopVideos top={dados.top} dias={dias} />}
                </>
            )}
        </section>
    );
}

function Quadro({
    metrica,
    ativo,
    onClick,
    valor,
    anterior,
    dias,
}: {
    metrica: (typeof METRICAS)[number];
    ativo: boolean;
    onClick: () => void;
    valor: number | null;
    anterior: number;
    dias: number;
}) {
    const Icone = metrica.icone;
    let variacao: { texto: string; sobe: boolean } | null = null;
    if (valor !== null && anterior > 0) {
        const pct = Math.round(((valor - anterior) / anterior) * 100);
        variacao = { texto: `${pct > 0 ? "+" : ""}${pct}%`, sobe: pct >= 0 };
    }

    return (
        <button
            type="button"
            onClick={onClick}
            aria-pressed={ativo}
            className={cn(
                "flex cursor-pointer flex-col items-start gap-1 rounded-2xl border bg-surface p-3.5 text-left transition-colors sm:p-4",
                ativo ? "border-brand ring-1 ring-brand" : "border-border hover:border-foreground/30"
            )}
        >
            <span className="type-caption flex items-center gap-1.5 text-muted-foreground">
                <Icone className={cn("size-4", ativo && "text-brand")} aria-hidden="true" />
                {metrica.rotulo}
            </span>
            <span className="type-h3 tabular-nums text-foreground">
                {valor === null ? <Skeleton className="h-6 w-14" /> : formatar(metrica.value, valor)}
            </span>
            <span className="type-caption flex items-center gap-1 text-muted-foreground">
                {variacao ? (
                    <>
                        {variacao.sobe
                            ? <TrendingUp className="size-3.5 text-success" aria-hidden="true" />
                            : <TrendingDown className="size-3.5 text-destructive" aria-hidden="true" />}
                        <span className="font-semibold text-foreground">{variacao.texto}</span> vs. {dias} dias antes
                    </>
                ) : (
                    <>sem comparação ainda</>
                )}
            </span>
        </button>
    );
}

/** Área de um dia por ponto, com linha guia e balão ao passar o dedo ou o mouse. */
function Grafico({ pontos, formatar, rotulo }: { pontos: { dia: string; valor: number }[]; formatar: (v: number) => string; rotulo: string }) {
    const gradId = useId();
    const caixa = useRef<HTMLDivElement>(null);
    const [foco, setFoco] = useState<number | null>(null);

    const max = useMemo(() => {
        const m = Math.max(0, ...pontos.map((p) => p.valor));
        if (m === 0) return 1;
        // Topo "redondo" (1, 2, 5, 10, 20, 50...) para as linhas de grade lerem fácil
        const base = 10 ** Math.floor(Math.log10(m));
        return [1, 2, 5, 10].map((k) => k * base).find((v) => v >= m) ?? m;
    }, [pontos]);

    const n = pontos.length;
    const x = (i: number) => (n <= 1 ? 50 : (i / (n - 1)) * 100);
    const y = (v: number) => 100 - (v / max) * 100;
    const linha = pontos.map((p, i) => `${i === 0 ? "M" : "L"}${x(i)},${y(p.valor)}`).join(" ");
    const area = `${linha} L100,100 L0,100 Z`;
    const vazio = pontos.every((p) => p.valor === 0);

    function mover(clientX: number) {
        const r = caixa.current?.getBoundingClientRect();
        if (!r || n === 0) return;
        const t = Math.min(1, Math.max(0, (clientX - r.left) / r.width));
        setFoco(Math.round(t * (n - 1)));
    }

    const p = foco !== null ? pontos[foco] : null;

    return (
        <div className="mt-4">
            <div className="flex gap-2">
                {/* Eixo Y: só topo, meio e zero */}
                <div className="type-caption flex h-48 w-12 shrink-0 flex-col justify-between text-right tabular-nums text-muted-foreground" aria-hidden="true">
                    {/* Zerado: só o 0 (um "R$ 1,00" no topo sugeriria um valor que não existe) */}
                    <span className="-translate-y-1/2">{vazio ? "" : formatar(max)}</span>
                    <span>{vazio ? "" : formatar(max / 2)}</span>
                    <span className="translate-y-1/2">{formatar(0)}</span>
                </div>
                <div
                    ref={caixa}
                    className="relative h-48 min-w-0 flex-1 touch-pan-y"
                    onPointerMove={(e) => mover(e.clientX)}
                    onPointerDown={(e) => mover(e.clientX)}
                    onPointerLeave={() => setFoco(null)}
                    role="img"
                    aria-label={`${rotulo}: total ${formatar(pontos.reduce((s, q) => s + q.valor, 0))}`}
                >
                    {/* Grade recuada */}
                    {[0, 50, 100].map((g) => (
                        <div key={g} className="absolute inset-x-0 border-t border-border/70" style={{ top: `${g}%` }} aria-hidden="true" />
                    ))}
                    <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible text-brand" aria-hidden="true">
                        <defs>
                            <linearGradient id={gradId} x1="0" x2="0" y1="0" y2="1">
                                <stop offset="0" stopColor="currentColor" stopOpacity="0.28" />
                                <stop offset="1" stopColor="currentColor" stopOpacity="0" />
                            </linearGradient>
                        </defs>
                        {!vazio && <path d={area} fill={`url(#${gradId})`} />}
                        <path d={linha} fill="none" stroke="currentColor" strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" />
                    </svg>

                    {vazio && (
                        <p className="type-caption absolute inset-x-0 top-1/3 text-center text-muted-foreground">
                            Nada neste período ainda. Os números aparecem aqui conforme o canal cresce.
                        </p>
                    )}

                    {p && foco !== null && (
                        <>
                            <div className="pointer-events-none absolute inset-y-0 w-px bg-foreground/30" style={{ left: `${x(foco)}%` }} aria-hidden="true" />
                            <div
                                className="pointer-events-none absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-brand ring-2 ring-surface"
                                style={{ left: `${x(foco)}%`, top: `${y(p.valor)}%` }}
                                aria-hidden="true"
                            />
                            <div
                                className="pointer-events-none absolute -top-2 z-10 -translate-y-full whitespace-nowrap rounded-lg border border-border bg-popover px-2.5 py-1.5 shadow-md"
                                style={{ left: `${x(foco)}%`, transform: `translate(${x(foco) > 70 ? "-100%" : x(foco) < 30 ? "0" : "-50%"}, -100%)` }}
                            >
                                <p className="type-caption text-muted-foreground">{dataCurta(p.dia)}</p>
                                <p className="type-label tabular-nums text-foreground">{formatar(p.valor)}</p>
                            </div>
                        </>
                    )}
                </div>
            </div>
            {/* Eixo X: primeiro, meio e último dia */}
            {n > 0 && (
                <div className="type-caption ml-14 mt-1.5 flex justify-between tabular-nums text-muted-foreground" aria-hidden="true">
                    <span>{dataCurta(pontos[0].dia)}</span>
                    <span>{dataCurta(pontos[Math.floor((n - 1) / 2)].dia)}</span>
                    <span>{dataCurta(pontos[n - 1].dia)}</span>
                </div>
            )}
            <table className="sr-only">
                <caption>{rotulo}</caption>
                <tbody>
                    {pontos.map((q) => (
                        <tr key={q.dia}><th scope="row">{dataCurta(q.dia)}</th><td>{formatar(q.valor)}</td></tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}

/** Os vídeos que mais trouxeram visualizações no período, em barras. */
function TopVideos({ top, dias }: { top: CanalStats["top"]; dias: number }) {
    if (top.length === 0) return null;
    const max = Math.max(...top.map((t) => t.views), 1);
    return (
        <div className="mt-3 rounded-2xl border border-border bg-surface p-4 sm:p-5">
            <h3 className="type-label text-foreground">Mais vistos nos últimos {dias} dias</h3>
            <ol className="mt-3 flex flex-col gap-3">
                {top.map((t) => (
                    <li key={t.id}>
                        <Link href={t.memento ? `/videos/memento?video=${t.id}` : `/videos/watch/${t.id}`} className="group flex items-center gap-3">
                            <span className={cn("shrink-0 overflow-hidden rounded-lg bg-secondary", t.memento ? "h-14 w-9" : "h-9 w-16")}>
                                {t.capa && (
                                    // eslint-disable-next-line @next/next/no-img-element -- miniatura do vídeo
                                    <img src={sponsorImageUrl(t.capa)} alt="" className="size-full object-cover" />
                                )}
                            </span>
                            <span className="min-w-0 flex-1">
                                <span className="type-caption flex justify-between gap-2">
                                    <span className="truncate font-semibold text-foreground group-hover:underline">{t.titulo || "Sem título"}</span>
                                    <span className="shrink-0 tabular-nums text-muted-foreground">{formatViews(t.views)}</span>
                                </span>
                                <span className="mt-1.5 block h-2 rounded-full bg-secondary" aria-hidden="true">
                                    <span className="block h-full rounded-full bg-brand" style={{ width: `${Math.max(4, (t.views / max) * 100)}%` }} />
                                </span>
                            </span>
                        </Link>
                    </li>
                ))}
            </ol>
        </div>
    );
}
