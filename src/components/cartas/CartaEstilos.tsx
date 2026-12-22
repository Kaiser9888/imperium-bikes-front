"use client"

import { useEffect, useId, useRef, useState } from "react"
import { Cinzel, Josefin_Sans, Mrs_Saint_Delafield, Oswald } from "next/font/google"

import { numeroDaCarta, urlDaImagem, type Carta } from "@/lib/cartas"
import { SITE_URL } from "@/lib/seo"
import { cn } from "@/lib/utils"
import { Filete, QR } from "./CartaNoir"
import { fundoFluido, fundoGrafite, fundoVeludo, molduraVeludo, type Estilo } from "./fundos"
import s from "./CartaEstilos.module.css"

const cinzel = Cinzel({ subsets: ["latin"], weight: ["600", "800"], variable: "--font-cinzel" })
const josefin = Josefin_Sans({ subsets: ["latin"], weight: ["400", "600", "700"], variable: "--font-josefin" })
const oswald = Oswald({ subsets: ["latin"], weight: ["500", "700"], variable: "--font-oswald" })
const assinaturaFonte = Mrs_Saint_Delafield({ subsets: ["latin"], weight: "400", variable: "--font-assinatura" })
/** As mesmas fontes servem às cartas de 2027 (CartaMar). */
export const fontesCarta = [cinzel, josefin, oswald, assinaturaFonte]

const ROMANO = ["", "I", "II", "III"]
const LUGAR = ["", "1º LUGAR", "2º LUGAR", "3º LUGAR"]
const NIVEL: Record<string, string> = { ELITE: "ELITE", AMADOR: "AMADOR", INICIANTE: "INICIANTE" }
/** Filete IMPERIUM BIKES no metal do lugar. */
export const METAL: Record<number, [string, string, string]> = { 1: ["#8a6417", "#e2bf62", "#fff2c4"], 2: ["#6f7782", "#d9dee4", "#ffffff"], 3: ["#6e3a22", "#d08a5a", "#ffe0c8"] }
export const COR_MOLDURA: Record<number, string> = { 1: "#e2bf62", 2: "#d9dee4", 3: "#d08a5a" }

/** Orca (o "naipe" do Imperium) desenhada em vetor, na cor do metal. */
export function Orca() {
    return (
        <svg viewBox="0 0 64 34" aria-hidden="true">
            <path
                fill="currentColor"
                d="M2 20c6-9 17-14 29-14 5-5 9-6 12-6-2 3-3 5-3 7 8 2 14 6 19 12l5-2-2 6c-1 3-4 5-7 5-6 1-12-1-17-3-6 3-13 4-20 3C11 27 5 24 2 20zm14-2c-2 0-3 1-3 2s2 2 4 2c3 0 5-1 6-3-2-1-4-1-7-1z"
            />
        </svg>
    )
}

/** Moldura de carta de baralho: cantos recortados para os índices, na cor do metal do lugar. */
export function MolduraBaralho({ cor, padrao, id }: { cor: string; padrao: boolean; id: string }) {
    const n = 46
    const painel = (i: number) => `M${i + n} ${i} H${250 - i} V${350 - i - n} L${250 - i - n} ${350 - i} H${i} V${i + n} Z`
    return (
        <svg className={s.moldura} viewBox="0 0 250 350" preserveAspectRatio="none" aria-hidden="true">
            {padrao && (
                <>
                    <defs>
                        <pattern id={`${id}p`} width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                            <path d="M0 3.5 Q1.75 0 3.5 3.5 T7 3.5" fill="none" stroke={cor} strokeWidth=".6" />
                        </pattern>
                    </defs>
                    <path d={`${painel(14)} ${painel(22)}`} fill={`url(#${id}p)`} fillRule="evenodd" opacity=".9" />
                </>
            )}
            <path d={painel(14)} fill="none" stroke={cor} strokeWidth="1.6" />
            <path d={painel(22)} fill="none" stroke={cor} strokeWidth=".7" />
            <path d={`M14 ${14 + n} L${14 + n} 14 M236 ${336 - n} L${236 - n} 336`} stroke={cor} strokeWidth="1.6" />
        </svg>
    )
}

function Fundo({ estilo, semente, escuro }: { estilo: Estilo; semente: string; escuro?: boolean }) {
    const ref = useRef<HTMLCanvasElement>(null)
    useEffect(() => {
        const cv = ref.current
        if (!cv) return
        // o desenho é pesado: espera a carta aparecer e o navegador respirar
        const id = requestAnimationFrame(() => {
            if (estilo === "grafite") fundoGrafite(cv, semente, escuro)
            else if (estilo === "fluido") fundoFluido(cv, semente, escuro)
            else fundoVeludo(cv, semente)
        })
        return () => cancelAnimationFrame(id)
    }, [estilo, semente, escuro])
    return <canvas ref={ref} className={s.fundo} aria-hidden="true" />
}

/** Bordado do Oficial (moldura + textos + carimbo) desenhado depois que as fontes carregam. */
function Bordado({ textos, carimbo, lugar }: { textos: { linha: string; fonte: string; y: number; espaco?: number }[]; carimbo: string | null; lugar: number }) {
    const ref = useRef<HTMLCanvasElement>(null)
    const chave = JSON.stringify(textos) + carimbo + lugar
    useEffect(() => {
        const cv = ref.current
        if (!cv) return
        let vivo = true
        void document.fonts.ready.then(() => vivo && molduraVeludo(cv, textos, carimbo, cinzel.style.fontFamily, lugar))
        return () => {
            vivo = false
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps -- a chave resume os textos
    }, [chave])
    return <canvas ref={ref} className={s.camada} style={{ zIndex: 40 }} aria-hidden="true" />
}

const dataBR = (iso: string | null) => (iso ? new Date(`${iso.slice(0, 10)}T12:00:00`).toLocaleDateString("pt-BR") : "—")

/**
 * Cartas do pódio em três estilos: Grafite (Amador), Tinta fluida (Iniciante) e Veludo bordado
 * (Edição Oficial). O fundo é desenhado com a semente do evento + categoria (cada evento é único) e
 * a moldura muda de cor com o lugar (ouro, prata, bronze). Toque vira a carta.
 */
export function CartaEstilo({ carta, estilo, recorte = false, vazia: vaziaProp = false, mostruario = false, className }: { carta: Carta; estilo: Estilo; recorte?: boolean; vazia?: boolean; mostruario?: boolean; className?: string }) {
    // mostruário: o modelo da temporada, aceso, sem atleta (página Cartas)
    const vazia = vaziaProp || mostruario
    const id = useId().replace(/:/g, "")
    const [virada, setVirada] = useState(false)
    const ref = useRef<HTMLDivElement>(null)
    const lugar = Math.min(3, Math.max(1, carta.lugar))
    const foto = urlDaImagem(carta.fotoUrl)
    const assinatura = urlDaImagem(carta.assinaturaUrl)
    const semente = `${carta.evento.id}:${carta.categoria}`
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

    const atleta = foto ? (
        // eslint-disable-next-line @next/next/no-img-element -- foto do atleta (recorte sem fundo ou foto comum)
        <img className={recorte ? s.recorte : s.foto} src={foto} alt="" />
    ) : (
        <span className={s.semFoto}>FOTO DO ATLETA</span>
    )
    // carta ilustrativa: "Imperium Bikes" faz o papel da assinatura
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
    const verso = (
        <div className={cn(s.face, s.verso, s[estilo])}>
            <Fundo estilo={estilo} semente={semente} escuro />
            {estilo === "veludo" ? (
                <Bordado textos={[]} carimbo={null} lugar={lugar} />
            ) : (
                <MolduraBaralho cor={COR_MOLDURA[lugar]} padrao={estilo === "grafite"} id={`${id}v`} />
            )}
            <div className={s.ficha}>
                <span className={s.marca}>{carta.oficial ? "EDIÇÃO OFICIAL" : "IMPERIUM"}</span>
                <span className={s.quem}>{carta.nome}</span>
                <span className={s.sub}>{LUGAR[lugar]} · {carta.categoria.toUpperCase()}</span>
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
            className={cn(s.carta, s[`l${lugar}`], virada && s.virada, vaziaProp && s.vazia, mostruario && s.mostruario, cinzel.variable, josefin.variable, oswald.variable, assinaturaFonte.variable, className)}
        >
            <div className={s.miolo}>
                <div className={cn(s.face, s[estilo], s[`l${lugar}`])}>
                    <Fundo estilo={estilo} semente={semente} />
                    {estilo === "veludo" ? (
                        <>
                            {atleta}
                            {assinaturaImg}
                            <Bordado
                                lugar={lugar}
                                carimbo={ROMANO[lugar]}
                                textos={[
                                    { linha: carta.nome.toUpperCase(), fonte: `800 {0.07} ${cinzel.style.fontFamily}`, y: 0.79 },
                                    { linha: vazia ? `${LUGAR[lugar]} · EDIÇÃO OFICIAL · ${ano}` : `${LUGAR[lugar]} · ${carta.evento.nome.toUpperCase()} · ${ano}`, fonte: `700 {0.026} ${josefin.style.fontFamily}`, y: 0.835, espaco: 0.008 },
                                ]}
                            />
                        </>
                    ) : (
                        <>
                            <MolduraBaralho cor={COR_MOLDURA[lugar]} padrao={estilo === "grafite"} id={`${id}f`} />
                            {atleta}
                            {assinaturaImg}
                            {indices}
                            <span className={s.nome}>
                                <b>{carta.nome}</b>
                                <span>{linhaLugar}</span>
                            </span>
                        </>
                    )}
                    <span className={s.brilho} />
                    <Filete id={`${id}ff`} lugar={lugar} cores={METAL[lugar]} className={s.filete} />
                </div>
                {!vazia && verso}
            </div>
        </div>
    )
}
