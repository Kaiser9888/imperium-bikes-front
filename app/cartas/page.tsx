"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useEffect, useState } from "react"
import { ScanSearch } from "lucide-react"

import { CartaPodio } from "@/components/cartas/CartaPodio"
import { AppShell } from "@/components/layout/app-shell"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import api from "@/lib/api"
import { AVISO_ILUSTRATIVA, cartaIlustrativa, type Carta } from "@/lib/cartas"

type ModeloId = "IBONE" | "GRAFITE" | "FLUIDO" | "VELUDO"
type Contagem = { modelo: ModeloId; total: number; primeiro: number; segundo: number; terceiro: number }
type Temporada = { temporada: number; total: number; modelos: Contagem[] }

/** Os modelos da temporada, com a história de cada um. */
const MODELOS: { id: ModeloId; nome: string; quem: string; historia: string; nivel: Carta["nivel"]; oficial: boolean }[] = [
    {
        id: "VELUDO",
        nome: "Veludo Bordado",
        quem: "Edição Oficial",
        historia: "Só nos eventos oficiais de empresas e nomes conhecidos. Veludo preto, fio de ouro e o carimbo vermelho do Imperium. É a mais rara da temporada.",
        nivel: "ELITE",
        oficial: true,
    },
    {
        id: "IBONE",
        nome: "IB·ONE",
        quem: "Elite",
        historia: "Para quem chegou ao topo. Fundo claro, atleta em preto e branco e o metal do lugar no título. Pouca cor e nenhum enfeite: aqui o resultado fala sozinho.",
        nivel: "ELITE",
        oficial: false,
    },
    {
        id: "GRAFITE",
        nome: "Grafite",
        quem: "Amador",
        historia: "A carta de quem treina antes do trabalho e corre no fim de semana. Spray, escorrido e muro: a cara da rua de onde quase todo mundo sai para pedalar.",
        nivel: "AMADOR",
        oficial: false,
    },
    {
        id: "FLUIDO",
        nome: "Tinta Fluida",
        quem: "Iniciante",
        historia: "A primeira conquista. Tinta vermelha e azul se misturando, como quem ainda está descobrindo o próprio jeito de pedalar.",
        nivel: "INICIANTE",
        oficial: false,
    },
]

/** A partir de 2027: mesmos níveis (e mesmos ids no servidor), outros nomes e histórias. */
const MAR_2027: Record<ModeloId, { nome: string; historia: string }> = {
    VELUDO: { nome: "Onda Dourada", historia: "Só nos eventos oficiais. Ondas japonesas desenhadas em fio de ouro sobre laca azul-noite, moldura dupla no metal do lugar e o carimbo vermelho do Imperium. A mais rara de 2027." },
    IBONE: { nome: "Cromo", historia: "Para quem chegou ao topo, e já está no próximo nível. Cromo líquido, neon ciano e magenta e o 27 gigante no metal do lugar: a carta mais futurista da temporada." },
    GRAFITE: { nome: "Ignição", historia: "Cara de pôster de corrida: fogo, faísca e velocidade, com o texto vermelho correndo na lateral. A carta de quem acelera todo fim de semana." },
    FLUIDO: { nome: "Maré Cheia", historia: "A primeira conquista. Debaixo d’água, à noite: a luz da lua entrando pela superfície e uma orca passando lá no fundo. O começo de quem está aprendendo a nadar." },
}
const doAno = (m: (typeof MODELOS)[number], ano: number) => (ano >= 2027 ? { ...m, ...MAR_2027[m.id] } : m)

/** Carta-modelo ilustrativa (semente fixa por ano: o fundo do mostruário não muda a cada visita). */
function modeloDe(m: (typeof MODELOS)[number], temporada: number, lugar: 1 | 2 | 3): Carta {
    return cartaIlustrativa({ lugar, oficial: m.oficial, nivel: m.nivel, categoria: m.quem, temporada, eventoId: `mostruario-${temporada}-${m.id}` })
}

const numero = (n: number) => n.toLocaleString("pt-BR")

/**
 * Página Cartas: os modelos de cada temporada (um design por nível + a Edição Oficial), a história
 * de cada um e quantas foram emitidas. A numeração é corrida na temporada: uma carta com número
 * maior do que o total emitido não é verdadeira. O código no verso confirma cada carta.
 */
export default function CartasPage() {
    const router = useRouter()
    // a Temporada 2027 já fica à mostra antes da virada do ano (pedido do dono); depois segue o relógio
    const anoAtual = Math.max(new Date().getFullYear(), 2027)
    const [temporadas, setTemporadas] = useState<Temporada[] | null>(null)
    const [ano, setAno] = useState(anoAtual)
    const [codigo, setCodigo] = useState("")

    useEffect(() => {
        api.get<Temporada[]>("/api/cartas/temporadas")
            .then(({ data }) => setTemporadas(data))
            .catch(() => setTemporadas([]))
    }, [])

    // a temporada atual aparece mesmo antes da primeira carta
    const anos = Array.from(new Set([anoAtual, new Date().getFullYear(), ...(temporadas ?? []).map((t) => t.temporada)])).sort((a, b) => b - a)
    const t = temporadas?.find((x) => x.temporada === ano)
    const contagem = (id: ModeloId): Contagem => t?.modelos.find((m) => m.modelo === id) ?? { modelo: id, total: 0, primeiro: 0, segundo: 0, terceiro: 0 }

    function conferir(e: React.FormEvent) {
        e.preventDefault()
        const c = codigo.trim().toUpperCase()
        if (c) router.push(`/carta/${encodeURIComponent(c)}`)
    }

    return (
        <AppShell>
            <main className="mx-auto w-full max-w-5xl px-4 pb-20 pt-6 sm:px-6 lg:pt-10">
                <header className="flex flex-col gap-2">
                    <p className="type-caption font-semibold uppercase tracking-[0.24em] text-brand">Cartas do pódio</p>
                    <h1 className="type-h1 text-foreground">Temporada {ano}</h1>
                    <p className="type-body max-w-prose text-muted-foreground">
                        Os três primeiros de cada categoria com 8 ou mais inscritos pelo Imperium ganham uma carta numerada. Cada nível tem o seu modelo, e o modelo muda todo ano: o de {ano} não
                        volta mais.
                    </p>
                </header>

                {anos.length > 1 && (
                    <div role="tablist" aria-label="Temporadas" className="mt-6 flex flex-wrap gap-2">
                        {anos.map((a) => (
                            <button
                                key={a}
                                type="button"
                                role="tab"
                                aria-selected={a === ano}
                                onClick={() => setAno(a)}
                                className={`type-label h-9 rounded-full border px-4 ${a === ano ? "border-foreground bg-foreground text-background" : "border-border text-foreground"}`}
                            >
                                {a}
                            </button>
                        ))}
                    </div>
                )}

                {/* números da temporada + conferência */}
                <section aria-label="Números da temporada" className="mt-8 grid gap-4 rounded-2xl border border-border bg-surface p-5 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] sm:items-center">
                    <div>
                        <p className="type-caption uppercase tracking-[0.2em] text-muted-foreground">Emitidas em {ano}</p>
                        <p className="mt-1 font-mono text-4xl font-semibold tabular-nums text-foreground">{temporadas === null ? "…" : numero(t?.total ?? 0)}</p>
                        <p className="type-caption mt-1 text-muted-foreground">
                            {t?.total ? `Numeradas de Nº 0001 a Nº ${String(t.total).padStart(4, "0")}. Número acima disso não existe.` : "A numeração começa no Nº 0001."}
                        </p>
                    </div>
                    <form onSubmit={conferir} className="flex flex-col gap-2">
                        <label htmlFor="codigo-carta" className="type-label flex items-center gap-2 text-foreground">
                            <ScanSearch className="size-4" aria-hidden="true" />
                            Conferir uma carta
                        </label>
                        <div className="flex gap-2">
                            <Input id="codigo-carta" placeholder={`IMP${String(ano).slice(2)}-0001`} value={codigo} onChange={(e) => setCodigo(e.target.value)} className="font-mono uppercase" />
                            <Button type="submit" disabled={!codigo.trim()}>
                                Conferir
                            </Button>
                        </div>
                        <p className="type-caption text-muted-foreground">O código fica no verso, junto do QR. Carta verdadeira abre a página dela aqui no Imperium.</p>
                    </form>
                </section>

                {/* um bloco por modelo */}
                <div className="mt-12 flex flex-col gap-16">
                    {MODELOS.map((modelo) => {
                        const m = doAno(modelo, ano)
                        const c = contagem(m.id)
                        return (
                            <section key={m.id} aria-labelledby={`m-${m.id}`} className="grid gap-8 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] lg:items-center">
                                <ul className="grid grid-cols-3 items-end gap-3 pt-6">
                                    {([2, 1, 3] as const).map((l) => (
                                        <li key={l} className={l === 1 ? "-translate-y-5" : undefined}>
                                            <CartaPodio carta={modeloDe(m, ano, l)} mostruario recorte />
                                        </li>
                                    ))}
                                </ul>
                                <div className="flex flex-col gap-3">
                                    <p className="type-caption font-semibold uppercase tracking-[0.2em] text-muted-foreground">{m.quem}</p>
                                    <h2 id={`m-${m.id}`} className="type-h2 text-foreground">
                                        {m.nome} <span className="text-muted-foreground">{ano}</span>
                                    </h2>
                                    <p className="type-body text-muted-foreground">{m.historia}</p>
                                    <dl className="mt-2 grid grid-cols-4 gap-2 border-t border-border pt-4 text-center">
                                        {[
                                            ["Total", c.total],
                                            ["1º", c.primeiro],
                                            ["2º", c.segundo],
                                            ["3º", c.terceiro],
                                        ].map(([rotulo, valor]) => (
                                            <div key={rotulo}>
                                                <dt className="type-caption text-muted-foreground">{rotulo}</dt>
                                                <dd className="type-h3 tabular-nums text-foreground">{numero(Number(valor))}</dd>
                                            </div>
                                        ))}
                                    </dl>
                                    <p className="type-caption text-muted-foreground">
                                        Série {m.nome} {ano} · ouro no 1º, prata no 2º, bronze no 3º
                                    </p>
                                </div>
                            </section>
                        )
                    })}
                </div>

                <p className="type-caption mt-12 text-muted-foreground">{AVISO_ILUSTRATIVA}</p>
                <p className="type-body-small mt-4 text-muted-foreground">
                    Ganhou uma carta? Ela fica no seu{" "}
                    <Link href="/perfil" className="text-foreground underline underline-offset-2">
                        perfil
                    </Link>{" "}
                    e na página do evento. Quem correu sem conta no Imperium tem 30 dias para pedir a carta.
                </p>
            </main>
        </AppShell>
    )
}
