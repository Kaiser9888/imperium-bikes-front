"use client"

import { useId, useMemo, useRef, useState } from "react"
import { Josefin_Sans, Mrs_Saint_Delafield, Oswald } from "next/font/google"
import qrcode from "qrcode-generator"

import { numeroDaCarta, urlDaImagem, type Carta } from "@/lib/cartas"
import { SITE_URL } from "@/lib/seo"
import { cn } from "@/lib/utils"
import s from "./CartaNoir.module.css"

const josefin = Josefin_Sans({ subsets: ["latin"], weight: ["100", "400", "600"], variable: "--font-josefin" })
const oswald = Oswald({ subsets: ["latin"], weight: ["500"], variable: "--font-oswald" })
const assinaturaFonte = Mrs_Saint_Delafield({ subsets: ["latin"], weight: "400", variable: "--font-assinatura" })

const LUGAR = ["", "1º LUGAR", "2º LUGAR", "3º LUGAR"]
const NIVEL: Record<string, string> = { ELITE: "Elite", AMADOR: "Amador", INICIANTE: "Iniciante" }
const FILETE: Record<number, [string, string, string]> = { 1: ["#8a6a24", "#c9a24a", "#fff4c8"], 2: ["#7e868f", "#c4cad1", "#ffffff"], 3: ["#6e3b1a", "#b5703e", "#ffe0c6"] }

/** Linha fina em volta com IMPERIUM BIKES; a faixa de luz segue o dedo/mouse. */
export function Filete({ id, lugar, cores, className }: { id: string; lugar: number; cores?: [string, string, string]; className?: string }) {
    const [escuro, base, claro] = cores ?? FILETE[lugar] ?? FILETE[2]
    const perimetro = 2 * (238 + 338) - 8 * 6 + 2 * Math.PI * 6
    return (
        <svg className={cn(s.filete, className)} viewBox="0 0 250 350" aria-hidden="true">
            <defs>
                <linearGradient data-luz id={id} gradientUnits="userSpaceOnUse" x1="-250" y1="-350" x2="500" y2="700">
                    <stop offset="0" stopColor={escuro} />
                    <stop offset=".42" stopColor={base} />
                    <stop offset=".5" stopColor={claro} />
                    <stop offset=".58" stopColor={base} />
                    <stop offset="1" stopColor={escuro} />
                </linearGradient>
                <path id={`${id}p`} d="M 12 6 H 238 A 6 6 0 0 1 244 12 V 338 A 6 6 0 0 1 238 344 H 12 A 6 6 0 0 1 6 338 V 12 A 6 6 0 0 1 12 6 Z" />
            </defs>
            <rect x="9.6" y="9.6" width="230.8" height="330.8" rx="3.6" fill="none" stroke={`url(#${id})`} strokeWidth=".45" />
            <text fill={`url(#${id})`} textLength={perimetro.toFixed(0)} lengthAdjust="spacing" dy="1.45">
                <textPath href={`#${id}p`}>{"IMPERIUM BIKES · ".repeat(16)}</textPath>
            </text>
        </svg>
    )
}

/** QR de verdade para a página de conferência da carta. */
export function QR({ texto, tinta = "#2a2a2a", fundo = "#fff" }: { texto: string; tinta?: string; fundo?: string }) {
    const caminho = useMemo(() => {
        const q = qrcode(0, "M")
        q.addData(texto)
        q.make()
        const n = q.getModuleCount()
        let d = ""
        for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`
        return { d, n }
    }, [texto])
    return (
        <svg viewBox={`-1 -1 ${caminho.n + 2} ${caminho.n + 2}`} shapeRendering="crispEdges" aria-label="QR code de conferência">
            <rect x="-1" y="-1" width={caminho.n + 2} height={caminho.n + 2} fill={fundo} />
            <path d={caminho.d} fill={tinta} />
        </svg>
    )
}

const dataBR = (iso: string | null) => (iso ? new Date(`${iso.slice(0, 10)}T12:00:00`).toLocaleDateString("pt-BR") : "—")

/**
 * Carta Noir: fundo claro, atleta em preto e branco com sombra na parede, título e letras na cor
 * do metal do lugar (ouro, prata, bronze). Frente só com o ano; verso com a ficha e o QR.
 * Toque vira a carta.
 */
export function CartaNoir({ carta, recorte = false, vazia: vaziaProp = false, mostruario = false, className }: { carta: Carta; recorte?: boolean; vazia?: boolean; mostruario?: boolean; className?: string }) {
    const vazia = vaziaProp || mostruario
    const id = useId().replace(/:/g, "")
    const [virada, setVirada] = useState(false)
    const ref = useRef<HTMLDivElement>(null)
    const foto = urlDaImagem(carta.fotoUrl)
    const assinatura = urlDaImagem(carta.assinaturaUrl)
    const lugar = Math.min(3, Math.max(1, carta.lugar))
    const nivel = carta.nivel ? NIVEL[carta.nivel] : null
    const subtitulo = [nivel, carta.categoria !== nivel ? carta.categoria : null].filter(Boolean).join(" · ")
    const ano = carta.evento.data ? carta.evento.data.slice(0, 4) : String(carta.temporada)
    const reduz = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches

    function luz(e: React.PointerEvent) {
        const el = ref.current
        if (!el) return
        const b = el.getBoundingClientRect()
        const x = (e.clientX - b.left) / b.width, y = (e.clientY - b.top) / b.height
        el.style.setProperty("--mx", `${x * 100}%`)
        el.style.setProperty("--my", `${y * 100}%`)
        el.style.setProperty("--px", `${x * 100}%`)
        el.querySelectorAll("linearGradient[data-luz]").forEach((g) => g.setAttribute("gradientTransform", `translate(${(x - 0.5) * 500} ${(y - 0.5) * 700})`))
        if (!reduz && e.pointerType === "mouse") {
            el.style.setProperty("--rx", `${(0.5 - y) * 10}deg`)
            el.style.setProperty("--ry", `${(x - 0.5) * 12}deg`)
        }
    }

    return (
        <div
            ref={ref}
            role="button"
            tabIndex={0}
            onClick={() => !vazia && setVirada((v) => !v)}
            onKeyDown={(e) => {
                if (vazia) return
                if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault()
                    setVirada((v) => !v)
                }
            }}
            onPointerMove={luz}
            onPointerLeave={() => {
                ref.current?.style.setProperty("--rx", "0deg")
                ref.current?.style.setProperty("--ry", "0deg")
            }}
            aria-label={`Carta ${LUGAR[lugar].toLowerCase()} de ${carta.nome}. Toque para ${virada ? "ver a frente" : "ver o verso"}`}
            className={cn(s.carta, s[`l${lugar}`], virada && s.virada, vaziaProp && s.vazia, mostruario && s.mostruario, josefin.variable, oswald.variable, assinaturaFonte.variable, className)}
        >
            <div className={s.miolo}>
                {/* frente */}
                <div className={cn(s.face, s.frente)}>
                    <span className={s.parede} />
                    <span className={cn(s.titulo, s.metalico)}>IB·ONE</span>
                    {carta.oficial && <span className={s.oficial}>EDIÇÃO OFICIAL</span>}
                    {foto && recorte && (
                        <>
                            {/* eslint-disable-next-line @next/next/no-img-element -- recorte do atleta */}
                            <img className={s.sombra} src={foto} alt="" />
                            {/* eslint-disable-next-line @next/next/no-img-element -- recorte do atleta */}
                            <img className={s.recorte} src={foto} alt="" />
                        </>
                    )}
                    {foto && !recorte && (
                        // eslint-disable-next-line @next/next/no-img-element -- foto do atleta (upload nosso ou Clerk)
                        <img className={s.foto} src={foto} alt="" />
                    )}
                    {!foto && <span className={s.semFoto}>FOTO DO ATLETA</span>}
                    <span className={s.lugar}>{LUGAR[lugar]}</span>
                    <span className={s.vertical}>{[carta.nome, subtitulo].filter(Boolean).join(" · ").toUpperCase()}</span>
                    {/* carta ilustrativa: "Imperium Bikes" faz o papel da assinatura */}
                    {!assinatura && vazia && <span className={s.assinaturaTexto}>Imperium Bikes</span>}
                    {assinatura && (
                        // eslint-disable-next-line @next/next/no-img-element -- assinatura do atleta (PNG sem fundo)
                        <img className={s.assinatura} src={assinatura} alt={`Assinatura de ${carta.nome}`} />
                    )}
                    <span className={s.rodape}>
                        <span>{ano}</span>
                        <span>{vazia ? "" : `Nº ${numeroDaCarta(carta.numero)}`}</span>
                    </span>
                    <span className={s.reflexo} />
                    <Filete id={`${id}f`} lugar={lugar} />
                </div>

                {/* verso */}
                <div className={cn(s.face, s.verso, s.versoFundo)}>
                    <div className={s.conteudo}>
                        <span className={s.marca}>IB·ONE</span>
                        <span className={s.quem}>
                            <b>{carta.nome}</b>
                            <span>{subtitulo || carta.categoria}</span>
                        </span>
                        <table className={s.ficha}>
                            <tbody>
                                <tr><td>Evento</td><td>{carta.evento.nome}</td></tr>
                                <tr><td>Data</td><td>{dataBR(carta.evento.data)}</td></tr>
                                {carta.evento.local && <tr><td>Local</td><td>{carta.evento.local}</td></tr>}
                                <tr><td>Lugar</td><td>{lugar}º</td></tr>
                                {carta.resultado && <tr><td>Resultado</td><td>{carta.resultado}</td></tr>}
                                {carta.evento.distanciaM ? (
                                    <tr>
                                        <td>Percurso</td>
                                        <td>
                                            {(carta.evento.distanciaM / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} km
                                            {carta.evento.subidaM ? ` · +${carta.evento.subidaM} m` : ""}
                                        </td>
                                    </tr>
                                ) : null}
                            </tbody>
                        </table>
                        <div className={s.autentica}>
                            <QR texto={`${SITE_URL}/carta/${carta.codigo}`} />
                            <p>
                                Carta Nº {numeroDaCarta(carta.numero)} · Temporada {carta.temporada}
                                <br />
                                Confira em {SITE_URL.replace(/^https?:\/\//, "")}/carta
                                <b>{carta.codigo}</b>
                            </p>
                        </div>
                    </div>
                    <Filete id={`${id}v`} lugar={lugar} />
                </div>
            </div>
        </div>
    )
}
