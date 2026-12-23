// app/torneios/page.tsx
"use client"

import Image from "next/image"
import Link from "next/link"
import { useEffect, useMemo, useState } from "react"
import { ArrowRight, Plus, Search, X } from "lucide-react"

import { AppShell } from "@/components/layout/app-shell"
import { CapaEvento } from "@/components/torneios/CapaEvento"
import { MapaBrasil } from "@/components/torneios/MapaBrasil"
import { NOMES_UF } from "@/components/torneios/mapa-brasil-dados"
import { formatarPreco, partesDaData, textoDaPremiacao } from "@/lib/format"
import { ErrorState } from "@/components/ui/error-state"
import { cn } from "@/lib/utils"
import { tournamentService, type Tournament, type TournamentStatus } from "@/services/tournamentService"

type Filtro = "todos" | TournamentStatus

/** Para a busca: sem acento e minúsculo ("sao paulo" acha "São Paulo"). */
const simples = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()

/** Acontecendo e abertos primeiro, do mais próximo ao mais longe; encerrados no fim, do mais recente. */
const PESO: Record<TournamentStatus, number> = { andamento: 0, aberto: 1, encerrado: 2 }
const naOrdem = (a: Tournament, b: Tournament) =>
    PESO[a.status] - PESO[b.status] ||
    (a.status === "encerrado" ? b.dataInicio.localeCompare(a.dataInicio) : a.dataInicio.localeCompare(b.dataInicio))

const FILTROS: { id: Filtro; label: string }[] = [
    { id: "todos", label: "Todos" },
    { id: "aberto", label: "Inscrições abertas" },
    { id: "andamento", label: "Acontecendo" },
    { id: "encerrado", label: "Encerrados" },
]

export default function TorneiosPage() {
    const [filtro, setFiltro] = useState<Filtro>("todos")
    const [busca, setBusca] = useState("")
    const [uf, setUf] = useState<string | null>(null)
    const [torneios, setTorneios] = useState<Tournament[]>([])
    const [carregando, setCarregando] = useState(true)
    const [erro, setErro] = useState<string | null>(null)

    const [tentativa, setTentativa] = useState(0)
    useEffect(() => {
        let active = true
        tournamentService.listar().then((result) => {
            if (active) setTorneios(result)
        }).catch(() => {
            if (active) setErro("Não foi possível carregar os eventos")
        }).finally(() => { if (active) setCarregando(false) })
        return () => { active = false }
    }, [tentativa])

    // Abas contam dentro do estado escolhido no mapa
    const contagem = useMemo(() => {
        const doEstado = uf ? torneios.filter((t) => t.estado === uf) : torneios
        const c: Record<Filtro, number> = { todos: doEstado.length, aberto: 0, andamento: 0, encerrado: 0 }
        for (const t of doEstado) c[t.status]++
        return c
    }, [torneios, uf])
    // O painel fala do Brasil todo, não do estado escolhido
    const abertosNoBrasil = useMemo(() => torneios.filter((t) => t.status === "aberto").length, [torneios])

    /** Trocar de aba: se o estado escolhido não tem nada nela, solta o estado (senão a lista fica vazia). */
    const trocarFiltro = (f: Filtro) => {
        setFiltro(f)
        if (uf && !torneios.some((t) => t.estado === uf && (f === "todos" || t.status === f))) setUf(null)
    }

    // O mapa acompanha a aba escolhida (Inscrições abertas acende só onde dá para se inscrever)
    const doMapa = useMemo(() => torneios.filter((t) => filtro === "todos" || t.status === filtro), [torneios, filtro])

    const visiveis = useMemo(() => {
        const termo = simples(busca.trim())
        return torneios
            .filter((t) =>
                (filtro === "todos" || t.status === filtro) &&
                (!uf || t.estado === uf) &&
                (!termo ||
                    [t.nome, t.local, NOMES_UF[t.estado] ?? ""].some((x) => simples(x).includes(termo)) ||
                    simples(t.estado) === termo))
            .sort(naOrdem)
    }, [torneios, filtro, busca, uf])

    return (
        <AppShell>
            <main className="mx-auto max-w-6xl px-4 pb-10 pt-5 sm:px-6 sm:pt-8">
                {/* Faixa escura fixa nos dois temas, como o painel da Central do vendedor */}
                <section className="relative isolate overflow-hidden rounded-2xl bg-[oklch(0.21_0.03_255)] px-5 py-7 text-white sm:px-8 sm:py-10 dark:bg-surface-secondary dark:ring-1 dark:ring-border">
                    <span aria-hidden="true" className="pointer-events-none absolute -bottom-8 -right-3 -z-10 select-none text-[7rem] font-black leading-none tracking-tighter text-white/[0.04] sm:-bottom-14 sm:text-[12rem]">
                        {new Date().getFullYear()}
                    </span>
                    <Image src="/sigillum/lorica.jpg" alt="" width={430} height={600} aria-hidden="true" className="pointer-events-none absolute -right-14 -top-4 -z-10 h-80 w-auto select-none opacity-[0.05] invert mix-blend-screen sm:-top-6 sm:right-[22%] sm:h-[130%]" />
                    <div className="lg:grid lg:grid-cols-[1fr_30rem] lg:items-center lg:gap-10">
                        <div>
                            {/* Criar evento na mesma linha do rótulo: o painel fica mais baixo e a lista aparece antes */}
                            <div className="flex items-center justify-between gap-4">
                                <p className="type-caption font-semibold uppercase tracking-[0.2em] text-white/60">Calendário</p>
                                <Link href="/torneios/criar" className="underline-btn inline-block">
                                    <span className="flex items-center gap-2 py-1.5">
                                        <Plus className="size-5" aria-hidden="true" />
                                        Criar evento
                                    </span>
                                </Link>
                            </div>
                            <h1 className="type-display mt-1">Eventos</h1>
                            <p className="type-body-small mt-2 max-w-sm text-white/75">
                                {carregando
                                    ? "Buscando o que vem por aí…"
                                    : erro
                                    ? "Eventos de bike no Brasil."
                                    : abertosNoBrasil > 0
                                        ? `${abertosNoBrasil} ${abertosNoBrasil === 1 ? "evento com inscrição aberta" : "eventos com inscrições abertas"} agora.`
                                        : "Nenhuma inscrição aberta no momento. Que tal organizar o próximo?"}
                            </p>
                            <Link href="/cartas" className="type-caption mt-3 inline-flex items-center gap-1.5 font-semibold text-white/80 underline underline-offset-4 hover:text-white">
                                Cartas do pódio da temporada
                            </Link>
                        </div>

                        {/* O mapa faz parte do painel: some só enquanto carrega ou se deu erro */}
                        {!carregando && !erro && (
                            <MapaBrasil
                                eventos={doMapa}
                                selecionado={uf}
                                onSelecionar={setUf}
                                className="mt-5 border-t border-white/10 pt-4 lg:mt-0 lg:border-l lg:border-t-0 lg:pl-10 lg:pt-0"
                            />
                        )}
                    </div>
                </section>

                {/* Filtros + busca: só com eventos para filtrar */}
                <div className={cn("mt-8 flex flex-col gap-5 md:flex-row md:items-center md:justify-between", !carregando && torneios.length === 0 && "hidden")}>
                    <div className="-mx-4 overflow-x-auto px-4 [scrollbar-width:none] md:mx-0 md:px-0">
                        <div className="flex gap-6">
                            {FILTROS.map((f) => (
                                <button
                                    key={f.id}
                                    type="button"
                                    onClick={() => trocarFiltro(f.id)}
                                    aria-pressed={filtro === f.id}
                                    className="line-btn line-btn--sm line-btn--muted"
                                >
                                    {f.label}
                                    <span className="font-medium tabular-nums opacity-60">{contagem[f.id]}</span>
                                </button>
                            ))}
                            {/* Estado escolhido no mapa: aparece aqui, junto da lista, e sai com um toque */}
                            {uf && (
                                <button
                                    type="button"
                                    onClick={() => setUf(null)}
                                    aria-label={`Tirar o filtro ${NOMES_UF[uf]}`}
                                    className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 self-center rounded-full bg-brand px-3 py-1 text-sm font-medium text-white"
                                >
                                    {NOMES_UF[uf]}
                                    <X className="size-3.5" aria-hidden="true" />
                                </button>
                            )}
                        </div>
                    </div>
                    <label className="relative md:w-72">
                        <span className="sr-only">Buscar evento</span>
                        <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                        <input
                            type="search"
                            value={busca}
                            onChange={(e) => setBusca(e.target.value)}
                            placeholder="Nome, cidade ou estado"
                            className="w-full rounded-lg bg-surface py-2.5 pl-10 pr-3 text-base outline-none md:text-sm"
                        />
                    </label>
                </div>

                {erro && (
                    <ErrorState title={erro} description="O servidor pode estar acordando. Tente de novo." onRetry={() => { setErro(null); setCarregando(true); setTentativa((n) => n + 1) }} />
                )}

                <ul id="lista-eventos" className="mt-6 scroll-mt-24 grid grid-cols-1 gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
                    {carregando && [0, 1, 2].map((i) => (
                        <li key={i} aria-hidden="true">
                            <div className="aspect-[4/3] animate-pulse rounded-lg bg-surface-muted" />
                            <div className="mt-4 h-3 w-1/3 animate-pulse rounded bg-surface-muted" />
                            <div className="mt-2 h-5 w-3/4 animate-pulse rounded bg-surface-muted" />
                        </li>
                    ))}
                    {visiveis.map((t) => <CartaoEvento key={t.id} torneio={t} />)}
                </ul>

                {!carregando && !erro && visiveis.length === 0 && (
                    <div className="border-t border-border py-16">
                        <p className="type-h2">
                            {torneios.length === 0 ? "Ainda não tem nenhum evento por aqui." : "Nada com esse filtro."}
                        </p>
                        <p className="type-body-small mt-2 max-w-md text-muted-foreground">
                            {torneios.length === 0
                                ? "Crie o primeiro: coloque nome, data e local, e as inscrições abrem na hora."
                                : "Tente outro nome, outra cidade, outro estado ou volte para todos os eventos."}
                        </p>
                        {torneios.length > 0 && (
                            <div className="mt-6">
                                <button type="button" onClick={() => { setFiltro("todos"); setBusca(""); setUf(null) }} className="line-btn line-btn--sm">
                                    Limpar filtros
                                </button>
                            </div>
                        )}
                    </div>
                )}
            </main>
        </AppShell>
    )
}

function CartaoEvento({ torneio: t }: { torneio: Tournament }) {
    const data = partesDaData(t.dataInicio)
    const cidade = t.local.split(",").slice(-2).join(",").trim() || t.local
    const limite = t.maxParticipantes > 0
    const restantes = Math.max(0, t.maxParticipantes - t.participantes)
    const ocupacao = limite ? Math.min(1, t.participantes / t.maxParticipantes) : 0
    const encerrado = t.status === "encerrado"

    return (
        <li>
            <Link href={`/torneios/${t.id}`} className="group block rounded-lg">
                <div className="relative aspect-[4/3] overflow-hidden rounded-lg border border-foreground bg-surface-muted">
                    <CapaEvento src={t.banner} nome={t.nome} apagada={encerrado} className="size-full transition-transform duration-700 group-hover:scale-[1.04]" />
                    {data && (
                        <div className="absolute left-3 top-3 min-w-14 border border-foreground bg-surface px-2 py-1.5 text-center text-foreground">
                            <p className="text-2xl font-bold leading-none tabular-nums">{data.dia}</p>
                            <p className="mt-1 text-[0.6875rem] font-semibold uppercase tracking-[0.14em]">{data.mes}</p>
                        </div>
                    )}
                    {t.status === "andamento" && (
                        <span className="absolute right-3 top-3 bg-accent px-2 py-1 text-[0.6875rem] font-bold uppercase tracking-[0.12em] text-accent-foreground">
                            Acontecendo
                        </span>
                    )}
                    {encerrado && (
                        <span className="absolute right-3 top-3 bg-foreground px-2 py-1 text-[0.6875rem] font-bold uppercase tracking-[0.12em] text-background">
                            {t.cancelado ? "Cancelado" : "Encerrado"}
                        </span>
                    )}
                </div>

                <p className="type-caption mt-4 truncate uppercase tracking-[0.12em] text-muted-foreground">
                    {cidade}{t.organizadorNome && ` · ${t.organizadorNome}`}
                </p>
                <h2 className="type-h3 mt-1 line-clamp-2 decoration-accent decoration-2 underline-offset-4 group-hover:underline group-focus-visible:underline">
                    {t.nome}
                </h2>
                {t.premiacao && <p className="type-body-small mt-1 line-clamp-1 text-muted-foreground">Prêmio: {textoDaPremiacao(t.premiacao)}</p>}

                <div className="mt-4 flex items-end justify-between gap-4 border-t border-border pt-3">
                    {encerrado ? (
                        <p className="type-label inline-flex items-center gap-1.5 text-foreground">
                            {t.cancelado ? "Evento cancelado" : "Ver resultado"}
                            {!t.cancelado && <ArrowRight className="size-4" aria-hidden="true" />}
                        </p>
                    ) : (
                        <div>
                            <p className="type-caption text-muted-foreground">Inscrição</p>
                            <p className="font-bold tabular-nums">{t.categoriasDetalhadas.some((c) => c.valor !== t.valorInscricao) && "até "}{t.valorInscricao > 0 ? formatarPreco(t.valorInscricao) : "Grátis"}</p>
                        </div>
                    )}
                    {limite && !encerrado && (
                        <div className="w-28 text-right">
                            <p className={`type-caption tabular-nums ${restantes <= t.maxParticipantes * 0.2 ? "font-semibold text-accent" : "text-muted-foreground"}`}>
                                {restantes === 0 ? "Esgotado" : `${restantes} ${restantes === 1 ? "vaga" : "vagas"}`}
                            </p>
                            <div className="mt-1.5 h-1 bg-surface-muted">
                                <div className="h-full bg-foreground" style={{ width: `${ocupacao * 100}%` }} />
                            </div>
                        </div>
                    )}
                </div>
            </Link>
        </li>
    )
}
