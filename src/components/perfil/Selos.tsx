"use client"

import { useId, useState } from "react"
import Link from "next/link"

import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { cn } from "@/lib/utils"

export type SelosDaConta = {
    vendedorVerificado?: boolean | null
    criadorVerificado?: boolean | null
    lojaVerificada?: boolean | null
    imperador?: boolean | null
    oficial?: boolean | null
    lojaNome?: string | null
}

type Chave = "vendedor" | "criador" | "imperador" | "oficial"

type TipoDeSelo = {
    chave: Chave
    rotulo: string
    /** Pontas da medalha: cada selo tem um formato próprio (não depende só da cor). 0 = coroa de louros, -1 = estrela de 12 com a orca. */
    pontas: number
    cores: [string, string]
    explica: string
    comoConquistar: string
}

/** Ordem = do mais fácil ao mais alto; ao lado do nome aparece só o último que a conta tem. */
const TIPOS: TipoDeSelo[] = [
    // Vendedor e loja são o mesmo selo azul: quem vende com segurança pelo site
    {
        chave: "vendedor",
        rotulo: "Vendedor verificado",
        pontas: 8,
        cores: ["#60a5fa", "#1d4ed8"],
        explica:
            "Identidade confirmada pela Stripe, pelo menos 3 vendas entregues pelo Imperium, boa avaliação e nenhuma denúncia procedente recente. O site confere todo dia: se deixar de cumprir, o selo sai sozinho.",
        comoConquistar: "Confirme a identidade na Stripe e entregue 3 vendas pelo site com boa avaliação. Loja com CNPJ ativo também ganha.",
    },
    {
        chave: "criador",
        rotulo: "Criador verificado",
        pontas: 16,
        cores: ["#c084fc", "#6d28d9"],
        explica:
            "Influenciador ou atleta com mais de 10 mil seguidores em outra rede (Instagram, TikTok, YouTube...). A equipe do Imperium conferiu que o perfil é mesmo desta pessoa.",
        comoConquistar: "Tenha mais de 10 mil seguidores em outra rede e prove que o perfil é seu.",
    },
    {
        chave: "imperador",
        rotulo: "Imperador",
        pontas: 0,
        cores: ["#fde68a", "#b45309"],
        explica: "O selo mais raro do site. Não se pede nem se compra: a equipe do Imperium escolheu esta pessoa a dedo.",
        comoConquistar: "Não se pede: a equipe escolhe a dedo quem marca a comunidade.",
    },
    {
        chave: "oficial",
        rotulo: "Conta oficial",
        pontas: -1,
        cores: ["#b4232a", "#5c0a10"],
        explica: "Conta oficial de empresa: a própria Imperium ou uma marca parceira. A equipe do Imperium conferiu que ela é mesmo da empresa.",
        comoConquistar: "Só contas oficiais de empresa, conferidas pela equipe.",
    },
]

/** Com loja verificada, o selo azul aparece como loja (nome oficial da empresa). */
function ehLoja(s: SelosDaConta) {
    return !!s.lojaVerificada
}

function tem(s: SelosDaConta, c: Chave) {
    return { vendedor: s.vendedorVerificado || s.lojaVerificada, criador: s.criadorVerificado, imperador: s.imperador, oficial: s.oficial }[c] === true
}

/** Coroa de louros: dois ramos de folhas subindo em arco, abertos no alto, como a dos imperadores romanos. */
function folhasDeLouro() {
    const folhas: { x: number; y: number; a: number }[] = []
    const R = 8.7
    for (const lado of [-1, 1]) {
        // φ: ângulo a partir do pé da coroa; cada ponto leva um par de folhas (uma para fora, outra para dentro)
        for (const graus of [32, 58, 84, 110, 136]) {
            const f = (graus * Math.PI) / 180
            const cx = 12 + lado * R * Math.sin(f)
            const cy = 12 + R * Math.cos(f)
            const subindo = (Math.atan2(-Math.sin(f), lado * Math.cos(f)) * 180) / Math.PI
            const nx = lado * Math.sin(f)
            const ny = Math.cos(f)
            for (const lad of [1, -1]) {
                folhas.push({ x: cx + nx * lad * 1.05, y: cy + ny * lad * 1.05, a: subindo + lado * lad * 32 })
            }
        }
    }
    return folhas
}
const LOURO = folhasDeLouro()

/** Orca do logo da Imperium (contorno tirado de public/logo1-dark.png); as manchas brancas ficam vazadas (evenodd). */
const ORCA = "M9.99 6.99L10.46 7.03L10.96 7.23L11.60 7.80L11.60 7.86L12.10 8.40L12.44 8.57L13.24 8.57L14.38 8.73L15.18 8.94L16.29 9.37L17.16 9.87L17.83 10.44L18.13 10.61L18.63 11.21L18.87 11.75L18.97 12.15L19.00 13.19L18.80 13.46L18.50 13.46L18.36 13.39L17.86 13.02L17.73 12.85L17.66 12.85L17.09 12.32L16.39 11.98L16.09 11.92L15.55 11.95L15.58 12.28L15.45 12.42L15.45 12.49L15.65 12.59L16.22 12.79L16.96 13.16L18.03 13.49L18.43 13.49L18.33 13.56L17.59 13.52L17.06 13.39L15.25 12.65L14.61 13.02L14.18 13.16L13.37 13.19L13.00 13.12L12.57 12.89L12.57 12.75L12.97 12.32L13.07 12.15L12.77 12.05L11.80 11.92L10.93 11.92L9.72 12.15L8.78 12.55L8.18 12.95L7.65 13.46L7.11 14.26L7.11 14.46L7.24 14.70L7.88 15.30L8.05 15.57L8.15 16.00L8.15 16.30L8.05 16.67L7.91 16.67L7.91 16.50L7.78 16.34L7.01 16.10L6.78 15.97L6.67 15.77L6.61 15.77L6.54 15.97L6.37 16.10L6.04 16.20L5.40 16.54L5.27 16.74L5.23 17.01L5.13 16.97L5.00 16.57L5.00 16.10L5.07 15.87L5.40 15.30L6.00 14.73L6.24 14.39L6.51 12.85L6.71 12.42L6.71 12.28L7.14 11.45L7.65 10.78L8.35 10.07L9.29 9.40L10.12 9.00L10.39 8.70L10.43 8.37L10.29 7.86L10.09 7.46L9.89 7.23L9.79 7.19L9.79 7.09ZM15.55 10.31L15.48 10.38L15.72 10.61L16.02 11.15L16.25 11.38L16.59 11.55L17.22 11.65L17.29 11.55L17.09 11.08L16.76 10.74L16.09 10.38ZM9.39 10.38L9.15 10.44L8.72 10.71L8.05 11.31L7.78 11.72L7.78 11.88L7.85 11.95L8.15 11.92L8.72 11.65L9.22 11.51L9.52 11.51L9.76 11.61L9.76 11.78L9.45 12.02L9.69 12.02L10.46 11.78L10.86 11.75L11.26 11.68L12.17 11.68L13.00 11.82L13.34 11.82L13.31 11.75L12.33 11.51L10.83 11.41L10.43 11.11L10.19 10.71L9.96 10.48L9.76 10.38ZM7.11 13.79L7.01 13.86L6.74 14.33L6.61 14.76L6.61 15.27L6.67 15.27L6.78 14.63Z"

/** Estrela de pontas suaves (as pontas ficam arredondadas pelo traço com junção redonda). */
function estrela(pontas: number) {
    const pts: string[] = []
    for (let i = 0; i < pontas * 2; i++) {
        const r = i % 2 === 0 ? 10.4 : 8.9
        const a = (Math.PI * i) / pontas - Math.PI / 2
        pts.push(`${(12 + r * Math.cos(a)).toFixed(2)},${(12 + r * Math.sin(a)).toFixed(2)}`)
    }
    return pts.join(" ")
}

/** O símbolo em si: medalha com degradê, brilho e check. `apagado` = selo ainda não conquistado. */
export function SimboloSelo({ tipo, className, apagado }: { tipo: TipoDeSelo; className?: string; apagado?: boolean }) {
    const id = useId().replace(/:/g, "")
    const [claro, escuro] = apagado ? ["#d4d4d8", "#a1a1aa"] : tipo.cores
    return (
        <svg viewBox="0 0 24 24" className={cn("shrink-0", className)} aria-hidden="true">
            <defs>
                <linearGradient id={`g${id}`} x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0" stopColor={claro} />
                    <stop offset="1" stopColor={escuro} />
                </linearGradient>
                <linearGradient id={`b${id}`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stopColor="#fff" stopOpacity="0.45" />
                    <stop offset="0.55" stopColor="#fff" stopOpacity="0" />
                </linearGradient>
            </defs>
            {tipo.pontas === -1 ? (
                <>
                    {/* Oficial: estrela de 12 pontas como as outras, com a orca do logo branca no lugar do check.
                        Brilho só no alto e fraco: o brilho cheio virava uma bolha rosa no bordô */}
                    <polygon points={estrela(12)} fill={`url(#g${id})`} stroke={`url(#g${id})`} strokeWidth="1.6" strokeLinejoin="round" />
                    <polygon points={estrela(12)} fill={`url(#b${id})`} opacity="0.5" />
                    <g transform="translate(12 12.4) scale(0.9) translate(-12 -12)">
                        <path d={ORCA} fill="#fff" fillRule="evenodd" />
                    </g>
                </>
            ) : tipo.pontas === 0 ? (
                <>
                    {LOURO.map((f, i) => (
                        <ellipse key={i} cx={f.x} cy={f.y} rx="1.85" ry="0.8" transform={`rotate(${f.a} ${f.x} ${f.y})`} fill={`url(#g${id})`} />
                    ))}
                    <circle cx="12" cy="12" r="5.6" fill={`url(#g${id})`} />
                    <circle cx="12" cy="12" r="5.6" fill={`url(#b${id})`} />
                    <path d="M9.4 12.1l1.8 1.8 3.5-3.7" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                </>
            ) : (
                <>
                    <polygon points={estrela(tipo.pontas)} fill={`url(#g${id})`} stroke={`url(#g${id})`} strokeWidth="1.6" strokeLinejoin="round" />
                    <circle cx="12" cy="12" r="7.6" fill={`url(#b${id})`} />
                    <path d="M8.2 12.3l2.5 2.5 5.1-5.3" fill="none" stroke="#fff" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
                </>
            )}
        </svg>
    )
}

/**
 * Selos da conta como símbolos ao lado do nome (sem texto). Tocar abre o que cada um significa
 * e mostra os que faltam conquistar. Nada aparece se a conta não tem selo.
 */
export function Selos({ selos, pequeno, className }: { selos: SelosDaConta; pequeno?: boolean; className?: string }) {
    const [aberto, setAberto] = useState(false)
    const lista = TIPOS.filter((t) => tem(selos, t.chave))
    if (lista.length === 0) return null
    // Ao lado do nome, só o mais alto (vários lado a lado poluíam o perfil); tocar mostra todos
    const principal = lista[lista.length - 1]
    // Oficial não se conquista: só aparece na lista para quem é conta oficial
    const naLista = TIPOS.filter((t) => t.chave !== "oficial" || tem(selos, "oficial"))

    // Loja aparece com o nome oficial da empresa; o explica da loja troca o do vendedor
    const loja = ehLoja(selos)
    const nome = (t: TipoDeSelo) => (t.chave === "vendedor" && loja ? `Loja verificada${selos.lojaNome ? ` · ${selos.lojaNome}` : ""}` : t.rotulo)
    const explica = (t: TipoDeSelo) =>
        t.chave === "vendedor" && loja ? "Empresa com CNPJ ativo na Receita Federal. A equipe do Imperium conferiu que esta conta é mesmo da empresa." : t.explica

    return (
        <>
            <button
                type="button"
                onClick={() => setAberto(true)}
                aria-label={lista.map(nome).join(", ")}
                title={lista.map(nome).join(" · ")}
                className={cn(
                    "inline-flex shrink-0 cursor-pointer items-center rounded-full transition-transform hover:scale-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                    className,
                )}
            >
                <SimboloSelo tipo={principal} className={pequeno ? "size-[18px]" : "size-6"} />
            </button>

            <Dialog open={aberto} onOpenChange={setAberto}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Selos do Imperium</DialogTitle>
                        <DialogDescription>Ninguém compra selo: cada um é conquistado ou dado pela equipe do Imperium.</DialogDescription>
                    </DialogHeader>
                    <ul className="flex flex-col gap-4">
                        {naLista.map((t) => {
                            const ganhou = tem(selos, t.chave)
                            return (
                                <li key={t.chave} className={cn("flex gap-3", !ganhou && "opacity-70")}>
                                    <SimboloSelo tipo={t} apagado={!ganhou} className="size-9" />
                                    <span>
                                        <span className="type-label block text-foreground">
                                            {nome(t)}
                                            {!ganhou && <span className="type-caption ml-2 text-muted-foreground">ainda não</span>}
                                        </span>
                                        <span className="type-body-small text-muted-foreground">
                                            {ganhou ? explica(t) : t.comoConquistar}
                                        </span>
                                    </span>
                                </li>
                            )
                        })}
                    </ul>
                    <p className="type-caption text-muted-foreground">
                        Selo não é garantia: pague sempre pelo site, que é o que protege o seu dinheiro.{" "}
                        <Link href="/configuracoes/selos" className="font-semibold text-primary hover:underline">
                            Conquistar os meus
                        </Link>
                    </p>
                </DialogContent>
            </Dialog>
        </>
    )
}

/** A medalha de um selo pelo nome (página de selos, onde não há conta para olhar). */
export function SimboloDoSelo({ chave, className, apagado }: { chave: "vendedor" | "criador" | "imperador" | "oficial"; className?: string; apagado?: boolean }) {
    const tipo = TIPOS.find((t) => t.chave === chave)!
    return <SimboloSelo tipo={tipo} className={className} apagado={apagado} />
}
