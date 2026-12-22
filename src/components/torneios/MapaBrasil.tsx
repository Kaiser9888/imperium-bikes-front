"use client"

import { useEffect, useId, useRef, useState, type CSSProperties, type PointerEvent as PE } from "react"
import Link from "next/link"
import { ArrowDown, Minus, Plus, Shrink, X } from "lucide-react"

import { partesDaData } from "@/lib/format"
import { cn } from "@/lib/utils"
import type { Tournament } from "@/services/tournamentService"
import { ESTADOS_MAPA, MAPA_EQUADOR, MAPA_GRADE, MAPA_H, MAPA_TROPICO, MAPA_VB, NOMES_UF, PLACAS } from "./mapa-brasil-dados"

/** O que o mapa precisa de cada evento. */
export type EventoMapa = Pick<Tournament, "id" | "nome" | "dataInicio" | "local" | "estado" | "status">

type Props = {
    /** Eventos que contam no mapa (a página já aplicou a aba escolhida). */
    eventos: EventoMapa[]
    selecionado: string | null
    onSelecionar: (uf: string | null) => void
    className?: string
}

const VB = MAPA_VB
/** Placa mais longe que isto do estado ficou no mar: ganha a linha até ele. */
const NO_MAR = 60

/** Aproximação máxima (6x: dá para ver a divisa entre os estados pequenos do Nordeste). */
const ZOOM_MAX = 6
/**
 * O zoom aplicado dentro do SVG (não na caixa), para as linhas continuarem finas ao aproximar.
 * Leva o ponto p a s·p + VB0·(1−s) + t·largura, com origem no (0,0) do viewBox.
 */
const VISTA_SVG = {
    transformBox: "view-box",
    transformOrigin: "0 0",
    transform: `translate(calc((${VB[0]} * (1 - var(--s)) + var(--tx) * ${VB[2]}) * 1px), calc((${VB[1]} * (1 - var(--s)) + var(--ty) * ${VB[3]}) * 1px)) scale(var(--s))`,
} as CSSProperties
const TODAS_AS_DIVISAS = Object.values(ESTADOS_MAPA).map((e) => e.d).join("")
const limitar = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v))

/**
 * Zoom e arrastar sem re-renderizar: a vista (escala e deslocamento, em fração da caixa) vai em
 * variáveis CSS; o mapa e as placas leem dali. As placas não crescem com o zoom, só andam.
 */
function useZoom() {
    const caixa = useRef<HTMLDivElement>(null)
    const vista = useRef({ s: 1, tx: 0, ty: 0 })
    const dedos = useRef(new Map<number, { x: number; y: number }>())
    const arrastou = useRef(false)
    const [ampliado, setAmpliado] = useState(false)
    const [noMaximo, setNoMaximo] = useState(false)

    const aplicar = (s: number, tx: number, ty: number) => {
        const el = caixa.current
        if (!el) return
        s = limitar(s, 1, ZOOM_MAX)
        tx = limitar(tx, 1 - s, 0) // o mapa nunca sai da caixa
        ty = limitar(ty, 1 - s, 0)
        vista.current = { s, tx, ty }
        el.style.setProperty("--s", String(s))
        el.style.setProperty("--tx", String(tx))
        el.style.setProperty("--ty", String(ty))
        // De 1,5x a 3x as placas que estavam no mar deslizam para cima do estado (já cabem lá)
        el.style.setProperty("--p", String(limitar((s - 1.5) / 1.5, 0, 1)))
        setAmpliado(s > 1.001)
        setNoMaximo(s >= ZOOM_MAX - 0.001)
    }
    /** Aproxima por `fator` mantendo parado o ponto (fx, fy), em fração da caixa. */
    const zoomEm = (fx: number, fy: number, fator: number) => {
        const { s, tx, ty } = vista.current
        const s2 = limitar(s * fator, 1, ZOOM_MAX)
        aplicar(s2, fx - (fx - tx) * (s2 / s), fy - (fy - ty) * (s2 / s))
    }
    const fracao = (x: number, y: number) => {
        const r = caixa.current!.getBoundingClientRect()
        return [(x - r.left) / r.width, (y - r.top) / r.height] as const
    }

    // Pinça do trackpad e Ctrl+roda: precisa de listener não passivo para não dar zoom na página
    useEffect(() => {
        const el = caixa.current
        if (!el) return
        const roda = (e: WheelEvent) => {
            if (!e.ctrlKey) return // roda sozinha continua rolando a página
            e.preventDefault()
            const r = el.getBoundingClientRect()
            zoomEm((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height, Math.exp(-e.deltaY / 200))
        }
        el.addEventListener("wheel", roda, { passive: false })
        return () => el.removeEventListener("wheel", roda)
    })

    const gestos = {
        onPointerDown: (e: PE<HTMLDivElement>) => {
            if (e.pointerType === "mouse" && e.button !== 0) return
            if (dedos.current.size === 0) arrastou.current = false
            dedos.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
        },
        onPointerMove: (e: PE<HTMLDivElement>) => {
            const antes = dedos.current.get(e.pointerId)
            if (!antes) return
            const r = caixa.current!.getBoundingClientRect()
            if (dedos.current.size === 1) {
                if (!ampliado) return
                const dx = e.clientX - antes.x, dy = e.clientY - antes.y
                if (!arrastou.current && Math.hypot(dx, dy) < 4) return // ainda é um toque
                if (!arrastou.current) e.currentTarget.setPointerCapture(e.pointerId)
                arrastou.current = true
                const { s, tx, ty } = vista.current
                aplicar(s, tx + dx / r.width, ty + dy / r.height)
            } else if (dedos.current.size === 2) {
                const [a, b] = [...dedos.current.entries()].map(([id, p]) => (id === e.pointerId ? { x: e.clientX, y: e.clientY } : p))
                const [oa, ob] = [...dedos.current.values()]
                const fator = Math.hypot(a.x - b.x, a.y - b.y) / Math.max(1, Math.hypot(oa.x - ob.x, oa.y - ob.y))
                const [fx, fy] = fracao((a.x + b.x) / 2, (a.y + b.y) / 2)
                arrastou.current = true
                zoomEm(fx, fy, fator)
            }
            dedos.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
        },
        onPointerUp: (e: PE<HTMLDivElement>) => {
            dedos.current.delete(e.pointerId)
            // o clique do fim do arraste chega logo depois do pointerup; depois disso, esquece
            if (dedos.current.size === 0) setTimeout(() => (arrastou.current = false), 0)
        },
        onPointerCancel: (e: PE<HTMLDivElement>) => void dedos.current.delete(e.pointerId),
        // Arrastar não pode virar clique na placa ou no estado onde o dedo soltou
        onClickCapture: (e: React.MouseEvent) => {
            // detail 0 = Enter/Espaço do teclado: nunca é fim de arraste
            if (arrastou.current && e.detail > 0) { e.stopPropagation(); e.preventDefault() }
        },
        onDoubleClick: (e: React.MouseEvent) => {
            const [fx, fy] = fracao(e.clientX, e.clientY)
            if (noMaximo) aplicar(1, 0, 0)
            else zoomEm(fx, fy, 2)
        },
    }
    return {
        caixa, gestos, ampliado, noMaximo,
        /** Aproxima; com `foco` (ponto do mapa, em fração) aproxima já centralizando nele. */
        mais: (foco?: readonly [number, number]) => {
            if (!foco) return zoomEm(0.5, 0.5, 1.6)
            const s2 = limitar(vista.current.s * 1.6, 1, ZOOM_MAX)
            aplicar(s2, 0.5 - foco[0] * s2, 0.5 - foco[1] * s2)
        },
        menos: () => zoomEm(0.5, 0.5, 1 / 1.6),
        inteiro: () => aplicar(1, 0, 0),
    }
}

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`
/** Posição da placa na caixa, seguindo o zoom (as variáveis CSS que useZoom atualiza). */
const naVista = (placa: number, centro: number, inicio: number, tamanho: number, eixo: "x" | "y") =>
    `calc(((${(placa - inicio) / tamanho} + ${(centro - placa) / tamanho} * var(--p)) * var(--s) + var(--t${eixo})) * 100%)`
const SITUACAO: Record<EventoMapa["status"], string> = {
    aberto: "Inscrições abertas",
    andamento: "Acontecendo",
    encerrado: "Encerrado",
}

/**
 * O evento que vale mostrar do estado: o próximo que ainda não acabou; se todos acabaram, o mais recente.
 * Pelo status, não pela data: cancelado vem como "encerrado" com data no futuro.
 */
function destaque(lista: EventoMapa[]): EventoMapa | undefined {
    const valendo = lista.filter((e) => e.status !== "encerrado").sort((a, b) => a.dataInicio.localeCompare(b.dataInicio))
    return valendo[0] ?? [...lista].sort((a, b) => b.dataInicio.localeCompare(a.dataInicio))[0]
}

/**
 * Mapa dos eventos por estado, em cima de uma carta com grade de latitude e longitude.
 * Cada estado com evento ganha uma placa de número de prova (a do guidão, com os furos da
 * braçadeira) com quantos eventos tem, e fica mais vermelho quanto mais eventos tiver.
 * Passar o mouse ou focar uma placa mostra o próximo evento dali; tocar filtra a lista abaixo.
 * Feito para o painel escuro do topo de Eventos (escuro nos dois temas).
 */
export function MapaBrasil({ eventos, selecionado, onSelecionar, className }: Props) {
    const porUf: Record<string, EventoMapa[]> = {}
    for (const e of eventos) if (ESTADOS_MAPA[e.estado]) (porUf[e.estado] ??= []).push(e)
    const comEvento = Object.keys(porUf).sort()
    const total = comEvento.reduce((n, uf) => n + porUf[uf].length, 0)
    const maior = Math.max(1, ...comEvento.map((uf) => porUf[uf].length))
    const alternar = (uf: string) => onSelecionar(selecionado === uf ? null : uf)

    // Estado que o card mostra: o que está sob o mouse/foco, senão o escolhido
    const [espiando, setEspiando] = useState<string | null>(null)
    const emFoco = (espiando && porUf[espiando] ? espiando : null) ?? (selecionado && porUf[selecionado] ? selecionado : null)
    const { caixa, gestos, ampliado, noMaximo, mais, menos, inteiro } = useZoom()
    const recorte = useId()

    /** Vermelho proporcional ao número de eventos (o estado com mais fica mais forte). */
    const tinta = (uf: string) => {
        if (selecionado === uf) return "var(--brand)"
        const forca = 24 + (porUf[uf].length / maior) * 42
        return `color-mix(in oklab, var(--brand) ${Math.round(forca)}%, oklch(0.27 0.03 255))`
    }

    return (
        <div role="group" aria-label="Mapa de eventos por estado" className={cn("text-white", className)}>
            <div className="flex items-baseline justify-between gap-3">
                <h2 className="text-sm font-semibold text-white/85">Onde tem evento</h2>
                <p className="text-xs tabular-nums text-white/55">
                    {comEvento.length > 0 ? `${plural(total, "evento", "eventos")} em ${plural(comEvento.length, "estado", "estados")}` : "Nenhum ainda"}
                </p>
            </div>

            <div
                ref={caixa}
                {...gestos}
                className={cn(
                    "relative mx-auto mt-3 w-full max-w-[24rem] select-none overflow-hidden rounded-xl lg:max-w-none",
                    // Sem zoom o dedo rola a página; com zoom o dedo arrasta o mapa
                    ampliado ? "cursor-grab touch-none active:cursor-grabbing" : "touch-pan-y",
                )}
                style={{ aspectRatio: `${VB[2]} / ${VB[3]}`, "--s": 1, "--tx": 0, "--ty": 0, "--p": 0 } as CSSProperties}
                onMouseLeave={() => setEspiando(null)}
            >
                {/* Carta: grade de 5°, Equador e Trópico de Capricórnio, apagando nas bordas */}
                <svg viewBox={VB.join(" ")} className="absolute inset-0 size-full [mask-image:radial-gradient(ellipse_at_55%_50%,black_35%,transparent_72%)]" aria-hidden="true">
                    <g fill="none" style={VISTA_SVG}>
                        <path d={MAPA_GRADE} className="stroke-white/[0.06]" strokeWidth={1} vectorEffect="non-scaling-stroke" />
                        <path d={MAPA_EQUADOR} className="stroke-white/[0.13]" strokeWidth={1} vectorEffect="non-scaling-stroke" />
                        <path d={MAPA_TROPICO} className="stroke-white/[0.13]" strokeWidth={1} strokeDasharray="3 4" vectorEffect="non-scaling-stroke" />
                    </g>
                </svg>
                <svg viewBox={VB.join(" ")} className="absolute inset-0 size-full" aria-hidden="true">
                    <g style={VISTA_SVG}>

                    {/* O país em relevo sobre a carta: sombra embaixo, estados por cima */}
                    <g className="[filter:drop-shadow(0_10px_14px_rgb(0_0_0/0.45))]">
                        {Object.entries(ESTADOS_MAPA).map(([uf, e]) => {
                            const tem = !!porUf[uf]
                            const ativo = selecionado === uf
                            return (
                                <path
                                    key={uf}
                                    d={e.d}
                                    onClick={tem ? () => alternar(uf) : undefined}
                                    onMouseEnter={tem ? () => setEspiando(uf) : undefined}
                                    vectorEffect="non-scaling-stroke"
                                    strokeLinejoin="round"
                                    strokeWidth={1}
                                    className={cn(
                                        "transition-[fill,opacity,filter] duration-300",
                                        tem ? "mapa-acende cursor-pointer stroke-white/50 hover:brightness-125" : "fill-[oklch(0.27_0.03_255)] stroke-white/[0.16]",
                                        // Com um estado escolhido, os outros acesos recuam
                                        tem && selecionado && !ativo && "opacity-50",
                                    )}
                                    style={tem ? ({ fill: tinta(uf), "--atraso": `${Math.round((e.c[1] / MAPA_H) * 500)}ms` } as CSSProperties) : undefined}
                                />
                            )
                        })}
                    </g>

                    {/* Relevo sombreado (serras e chapadas), só dentro do Brasil, misturado às cores */}
                    <defs>
                        <clipPath id={recorte}>
                            <path d={TODAS_AS_DIVISAS} />
                        </clipPath>
                    </defs>
                    <image
                        href="/mapa/relevo.webp"
                        x={VB[0]}
                        y={VB[1]}
                        width={VB[2]}
                        height={VB[3]}
                        preserveAspectRatio="none"
                        clipPath={`url(#${recorte})`}
                        className="pointer-events-none mix-blend-overlay"
                    />

                    {/* Contorno do escolhido por cima dos vizinhos */}
                    {selecionado && porUf[selecionado] && (
                        <path d={ESTADOS_MAPA[selecionado].d} fill="none" className="pointer-events-none stroke-white" strokeWidth={2} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
                    )}

                    {/* Linha da placa que ficou no mar até o estado */}
                    {comEvento.map((uf) => {
                        const [px, py] = PLACAS[uf]
                        const [x, y] = ESTADOS_MAPA[uf].c
                        if (Math.hypot(px - x, py - y) < NO_MAR) return null
                        return (
                            // some enquanto a placa desliza para o estado; a bolinha não cresce com o zoom
                            <g key={uf} style={{ opacity: `calc((1 - var(--p)) * ${selecionado && selecionado !== uf ? 0.4 : 1})` }}>
                                <path d={`M${x} ${y}L${px} ${py}`} className="stroke-white/55" strokeWidth={1} vectorEffect="non-scaling-stroke" />
                                <circle cx={x} cy={y} r={5} style={{ r: "calc(5px / var(--s))" } as CSSProperties} className="fill-white" />
                            </g>
                        )
                    })}
                    </g>
                </svg>

                {/* Placas: botões de verdade (teclado e leitor de tela), do mesmo tamanho em qualquer tela */}
                {comEvento.map((uf) => {
                    const [x, y] = PLACAS[uf]
                    const [cx, cy] = ESTADOS_MAPA[uf].c
                    const ativo = selecionado === uf
                    const n = porUf[uf].length
                    return (
                        <div
                            key={uf}
                            className={cn("absolute -translate-x-1/2 -translate-y-1/2 hover:z-20 focus-within:z-20", ativo && "z-10")}
                            style={{ left: naVista(x, cx, VB[0], VB[2], "x"), top: naVista(y, cy, VB[1], VB[3], "y") }}
                        >
                            <button
                                type="button"
                                onClick={() => alternar(uf)}
                                onMouseEnter={() => setEspiando(uf)}
                                onFocus={() => setEspiando(uf)}
                                onBlur={() => setEspiando(null)}
                                aria-pressed={ativo}
                                aria-label={`${NOMES_UF[uf]}: ${plural(n, "evento", "eventos")}`}
                                className={cn(
                                    "placa-prova relative grid h-6 min-w-7 cursor-pointer place-items-center rounded-[6px] px-1.5 pt-0.5 text-[0.8125rem] font-extrabold leading-none tabular-nums",
                                    "shadow-[0_2px_0_rgb(0_0_0/0.45),0_6px_14px_rgb(0_0_0/0.35)] transition-transform duration-200 hover:-translate-y-0.5 active:translate-y-0",
                                    "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white",
                                    ativo ? "bg-brand text-white ring-2 ring-white" : "bg-white text-[oklch(0.21_0.03_255)]",
                                    espiando === uf && !ativo && "-translate-y-0.5 ring-2 ring-brand",
                                )}
                            >
                                {n}
                            </button>
                        </div>
                    )
                })}

                {/* Zoom: botões sempre (teclado e quem não sabe da pinça); dois dedos e duplo clique também */}
                <div className="absolute bottom-2 left-2 z-30 flex gap-1">
                    {[
                        {
                            rotulo: "Aproximar o mapa",
                            icone: Plus,
                            // com um estado escolhido, aproxima nele
                            acao: () => mais(selecionado && porUf[selecionado] ? ([(ESTADOS_MAPA[selecionado].c[0] - VB[0]) / VB[2], (ESTADOS_MAPA[selecionado].c[1] - VB[1]) / VB[3]] as const) : undefined),
                            desligado: noMaximo,
                        },
                        { rotulo: "Afastar o mapa", icone: Minus, acao: menos, desligado: !ampliado },
                    ].map(({ rotulo, icone: Icone, acao, desligado }) => (
                        <button
                            key={rotulo}
                            type="button"
                            onClick={acao}
                            disabled={desligado}
                            aria-label={rotulo}
                            className="grid size-8 cursor-pointer place-items-center rounded-lg bg-[oklch(0.21_0.03_255/0.85)] text-white/85 ring-1 ring-white/15 backdrop-blur-sm hover:bg-[oklch(0.28_0.03_255/0.9)] hover:text-white focus-visible:outline-2 focus-visible:outline-white disabled:cursor-default disabled:opacity-35"
                        >
                            <Icone className="size-4" aria-hidden="true" />
                        </button>
                    ))}
                    {ampliado && (
                        <button
                            type="button"
                            onClick={inteiro}
                            className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg bg-[oklch(0.21_0.03_255/0.85)] px-2.5 text-xs font-medium text-white/85 ring-1 ring-white/15 backdrop-blur-sm hover:text-white focus-visible:outline-2 focus-visible:outline-white"
                        >
                            <Shrink className="size-3.5" aria-hidden="true" /> Brasil inteiro
                        </button>
                    )}
                </div>
            </div>

            {/* Card do estado em foco: o próximo evento de lá; sem foco, a dica */}
            <div className="mt-3 border-t border-white/10 pt-3">
                {emFoco ? (
                    <CardEstado uf={emFoco} eventos={porUf[emFoco]} escolhido={selecionado === emFoco} onVerTodos={() => onSelecionar(null)} />
                ) : (
                    <p className="flex min-h-[3.25rem] items-center text-sm text-white/55">
                        {comEvento.length > 0 ? "Toque numa placa para ver só os eventos daquele estado." : "Quando sair o primeiro evento, o estado dele acende aqui."}
                    </p>
                )}
            </div>
        </div>
    )
}

function CardEstado({ uf, eventos, escolhido, onVerTodos }: { uf: string; eventos: EventoMapa[]; escolhido: boolean; onVerTodos: () => void }) {
    const e = destaque(eventos)
    if (!e) return null
    const data = partesDaData(e.dataInicio)
    const outros = eventos.length - 1
    return (
        <div aria-live="polite">
            <div className="flex min-h-[3.25rem] items-center gap-3">
                {data && (
                    <div className="grid w-11 shrink-0 place-items-center rounded-lg bg-white/[0.07] py-1.5 leading-none ring-1 ring-white/10">
                        <span className="text-lg font-extrabold tabular-nums">{data.dia}</span>
                        <span className="mt-0.5 text-[0.6875rem] text-white/60">{data.mes}</span>
                    </div>
                )}
                <div className="min-w-0 flex-1">
                    <Link href={`/torneios/${e.id}`} className="block truncate text-sm font-semibold text-white underline-offset-4 hover:underline focus-visible:underline">
                        {e.nome}
                    </Link>
                    <p className="mt-0.5 line-clamp-2 text-xs text-white/60">
                        <span className={cn(e.status === "aberto" && "font-medium text-[color-mix(in_oklch,var(--brand)_45%,white)]")}>{SITUACAO[e.status]}</span>
                        {`, ${e.local || NOMES_UF[uf]}`}
                        {outros > 0 && <span className="text-white/45">{`, e mais ${outros} no estado`}</span>}
                    </p>
                </div>
            </div>
            {/* Estado escolhido: atalho para a lista já filtrada (no celular fica fora da tela) e a saída do filtro */}
            {escolhido && (
                <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm font-medium">
                    {eventos.length > 1 && (
                        <a href="#lista-eventos" className="inline-flex items-center gap-1 py-1 text-white underline underline-offset-4 hover:text-white/80">
                            Ver os {eventos.length} eventos de {NOMES_UF[uf]}
                            <ArrowDown className="size-3.5" aria-hidden="true" />
                        </a>
                    )}
                    <button
                        type="button"
                        onClick={onVerTodos}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-md py-1 text-white/70 hover:text-white focus-visible:outline-2 focus-visible:outline-white"
                    >
                        <X className="size-4" aria-hidden="true" /> Todos os estados
                    </button>
                </div>
            )}
        </div>
    )
}
