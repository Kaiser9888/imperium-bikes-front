"use client"

import { useId, useRef, useState } from "react"

import { numeroDaCarta, urlDaImagem, type Carta } from "@/lib/cartas"
import { SITE_URL } from "@/lib/seo"
import { cn } from "@/lib/utils"
import { COR_MOLDURA, METAL, MolduraBaralho, Orca, fontesCarta } from "./CartaEstilos"
import { Filete, QR } from "./CartaNoir"
import s from "./CartaMar.module.css"

/** Os quatro modelos da Temporada 2027, um estilo por nível. */
export type Modelo2027 = "mare" | "ignicao" | "cromo" | "ouro"

const ROMANO = ["", "I", "II", "III"]
const LUGAR = ["", "1º LUGAR", "2º LUGAR", "3º LUGAR"]
const NIVEL: Record<string, string> = { ELITE: "ELITE", AMADOR: "AMADOR", INICIANTE: "INICIANTE" }

/** Arte de fundo de cada modelo (pintada fora e salva no projeto; igual em todos os eventos). */
const ARTE: Record<Modelo2027, string> = {
    mare: "/cartas/2027/mare.webp",
    ignicao: "/cartas/2027/ignicao.webp",
    cromo: "/cartas/2027/cromo.webp",
    ouro: "/cartas/2027/ouro.webp",
}

const dataBR = (iso: string | null) => (iso ? new Date(`${iso.slice(0, 10)}T12:00:00`).toLocaleDateString("pt-BR") : "—")

/**
 * Cartas da Temporada 2027. Mesmo modelo das de 2026 (foto do atleta no centro, metal do lugar,
 * verso com ficha e QR de conferência), com um estilo bem diferente por nível:
 * Maré Cheia (Iniciante, pintura do mar), Ignição (Amador, fogo e pôster), Cromo (Elite, futurista)
 * e Onda Dourada (Edição Oficial, ouro japonês sobre laca).
 */
export function CartaMar({ carta, modelo, recorte = false, vazia: vaziaProp = false, mostruario = false, className }: { carta: Carta; modelo: Modelo2027; recorte?: boolean; vazia?: boolean; mostruario?: boolean; className?: string }) {
    const vazia = vaziaProp || mostruario
    const id = useId().replace(/:/g, "")
    const [virada, setVirada] = useState(false)
    const ref = useRef<HTMLDivElement>(null)
    const lugar = Math.min(3, Math.max(1, carta.lugar))
    const foto = urlDaImagem(carta.fotoUrl)
    const assinatura = urlDaImagem(carta.assinaturaUrl)
    const ano = carta.evento.data ? carta.evento.data.slice(0, 4) : String(carta.temporada)
    const nivel = carta.oficial ? "EDIÇÃO OFICIAL" : carta.nivel ? NIVEL[carta.nivel] : carta.categoria.toUpperCase()
    const linhaLugar = `${LUGAR[lugar]} · ${nivel} · ${ano}`
    const reduz = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches

    function luz(e: React.PointerEvent) {
        const el = ref.current
        if (!el) return
        const b = el.getBoundingClientRect()
        const x = (e.clientX - b.left) / b.width, y = (e.clientY - b.top) / b.height
        el.style.setProperty("--mx", `${x * 100}%`)
        el.style.setProperty("--my", `${y * 100}%`)
        el.querySelectorAll("linearGradient[data-luz]").forEach((g) => g.setAttribute("gradientTransform", `translate(${(x - 0.5) * 500} ${(y - 0.5) * 700})`))
        if (!reduz && e.pointerType === "mouse") {
            el.style.setProperty("--rx", `${(0.5 - y) * 10}deg`)
            el.style.setProperty("--ry", `${(x - 0.5) * 12}deg`)
        }
    }

    const classeFoto = recorte ? s.recorte : s.foto
    // eslint-disable-next-line @next/next/no-img-element -- foto do atleta (recorte sem fundo ou foto comum)
    const atleta = foto ? <img className={classeFoto} src={foto} alt="" /> : <span className={s.semFoto}>FOTO DO ATLETA</span>
    const assinaturaImg = !assinatura && vazia ? (
        <span className={s.assinaturaTexto}>Imperium Bikes</span>
    ) : assinatura && (
        // eslint-disable-next-line @next/next/no-img-element -- assinatura do atleta (PNG sem fundo)
        <img className={s.assinatura} src={assinatura} alt={`Assinatura de ${carta.nome}`} />
    )
    const indices = (
        <>
            <span className={cn(s.indice, s.cima)}>
                <b>{ROMANO[lugar]}</b>
                <Orca />
            </span>
            <span className={cn(s.indice, s.baixo)}>
                <b>{ROMANO[lugar]}</b>
                <Orca />
            </span>
        </>
    )
    const nome = (
        <span className={s.nome}>
            <b>{carta.nome}</b>
            <span>{linhaLugar}</span>
        </span>
    )

    let frente: React.ReactNode
    if (modelo === "mare") {
        frente = (
            <>
                <MolduraBaralho cor={COR_MOLDURA[lugar]} padrao={false} id={`${id}f`} />
                {atleta}
                {assinaturaImg}
                {indices}
                {nome}
            </>
        )
    } else if (modelo === "ignicao") {
        frente = (
            <>
                {/* tinta da serigrafia: o atleta é "impresso" nas mesmas duas cores do pôster */}
                <svg className={s.filtros} aria-hidden="true">
                    <filter id={`${id}duo`} colorInterpolationFilters="sRGB">
                        <feColorMatrix type="saturate" values="0" />
                        {/* clareia antes de separar as tintas: foto escura não vira só silhueta */}
                        <feComponentTransfer>
                            <feFuncR type="linear" slope="1.45" intercept=".06" />
                            <feFuncG type="linear" slope="1.45" intercept=".06" />
                            <feFuncB type="linear" slope="1.45" intercept=".06" />
                        </feComponentTransfer>
                        <feComponentTransfer>
                            <feFuncR type="discrete" tableValues="0.07 0.32 0.62 0.95" />
                            <feFuncG type="discrete" tableValues="0.07 0.3 0.59 0.91" />
                            <feFuncB type="discrete" tableValues="0.08 0.27 0.52 0.77" />
                        </feComponentTransfer>
                    </filter>
                </svg>
                {foto ? (
                    // eslint-disable-next-line @next/next/no-img-element -- foto do atleta em duas tintas
                    <img className={classeFoto} src={foto} alt="" style={{ filter: `url(#${id}duo) drop-shadow(1.2cqw .9cqw 0 #d72b2b)` }} />
                ) : (
                    atleta
                )}
                {assinaturaImg}
                {indices}
                <span className={s.vertical} aria-hidden="true">IMPERIUM · TEMPORADA {ano}</span>
                {nome}
            </>
        )
    } else if (modelo === "cromo") {
        frente = (
            <>
                <span className={s.ano} aria-hidden="true">
                    {ano.slice(2)}
                </span>
                {atleta}
                {assinaturaImg}
                {indices}
                {nome}
            </>
        )
    } else {
        frente = (
            <>
                {atleta}
                {assinaturaImg}
                <span className={s.selo} aria-hidden="true">
                    <b>{ROMANO[lugar]}</b>
                    <small>IMPERIUM</small>
                </span>
                {nome}
            </>
        )
    }

    const verso = (
        <div className={cn(s.face, s.verso, s[modelo], s[`l${lugar}`])}>
            {/* eslint-disable-next-line @next/next/no-img-element -- arte fixa do modelo, escurecida para a ficha */}
            <img className={cn(s.fundo, s.escurecido)} src={ARTE[modelo]} alt="" />
            {(modelo === "mare" || modelo === "ignicao") && <MolduraBaralho cor={COR_MOLDURA[lugar]} padrao={false} id={`${id}v`} />}
            <div className={s.ficha}>
                <span className={s.marca}>{carta.oficial ? "EDIÇÃO OFICIAL" : "IMPERIUM"}</span>
                <span className={s.quem}>{carta.nome}</span>
                <span className={s.sub}>
                    {LUGAR[lugar]} · {carta.categoria.toUpperCase()}
                </span>
                <table>
                    <tbody>
                        <tr><td>Evento</td><td>{carta.evento.nome}</td></tr>
                        <tr><td>Data</td><td>{dataBR(carta.evento.data)}</td></tr>
                        {carta.evento.local && <tr><td>Local</td><td>{carta.evento.local}</td></tr>}
                        <tr><td>Lugar</td><td>{lugar}º</td></tr>
                        {carta.resultado && <tr><td>Resultado</td><td>{carta.resultado}</td></tr>}
                    </tbody>
                </table>
            </div>
            <div className={s.autentica}>
                <QR texto={`${SITE_URL}/carta/${carta.codigo}`} />
                <span>
                    Carta Nº {numeroDaCarta(carta.numero)} · Temporada {carta.temporada}
                    <br />
                    Confira em {SITE_URL.replace(/^https?:\/\//, "")}/carta
                    <b>{carta.codigo}</b>
                </span>
            </div>
            <Filete id={`${id}fv`} lugar={lugar} cores={METAL[lugar]} className={s.filete} />
        </div>
    )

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
            aria-label={vazia ? `Carta ilustrativa do ${LUGAR[lugar].toLowerCase()}` : `Carta ${LUGAR[lugar].toLowerCase()} de ${carta.nome}. Toque para ${virada ? "ver a frente" : "ver o verso"}`}
            className={cn(s.carta, s[`l${lugar}`], virada && s.virada, vaziaProp && s.vazia, mostruario && s.mostruario, ...fontesCarta.map((f) => f.variable), className)}
        >
            <div className={s.miolo}>
                <div className={cn(s.face, s[modelo], s[`l${lugar}`])}>
                    {/* eslint-disable-next-line @next/next/no-img-element -- arte fixa do modelo */}
                    <img className={s.fundo} src={ARTE[modelo]} alt="" />
                    {frente}
                    <span className={s.brilho} />
                    <Filete id={`${id}ff`} lugar={lugar} cores={METAL[lugar]} className={s.filete} />
                </div>
                {!vazia && verso}
            </div>
        </div>
    )
}
