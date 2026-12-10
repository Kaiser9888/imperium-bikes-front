"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { useUser } from "@clerk/nextjs"
import { Check, Clock, Copy, Minus, ShieldCheck } from "lucide-react"

import { AppShell } from "@/components/layout/app-shell"
import { PageHeading } from "@/components/layout/page-heading"
import { SimboloDoSelo } from "@/components/perfil/Selos"
import { Button } from "@/components/ui/button"
import { ErrorState } from "@/components/ui/error-state"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Loader } from "@/components/ui/loader"
import { StatusBadge } from "@/components/ui/status-badge"
import { EntrarPara } from "@/components/configuracoes/entrar-para"
import api from "@/lib/api"
import { cn } from "@/lib/utils"

type Pedido = { status: "PENDENTE" | "APROVADA" | "RECUSADA" | "REMOVIDA"; link: string; seguidores?: number | null; empresaNome?: string | null; motivo?: string | null }
type Minhas = {
    vendedor: { identidade: boolean; vendas: number; nota: number | null; avaliacoes: number; diasConta: number; semProblemas: boolean }
    vendedorVerificado: boolean
    vendasMeta: number
    criadorVerificado: boolean
    criador: Pedido | null
    seguidoresMeta: number
    lojaVerificada: boolean
    lojaNome: string | null
    loja: Pedido | null
    codigo: string
}

function mensagem(cause: unknown): string {
    const data = (cause as { response?: { data?: { message?: unknown } } })?.response?.data
    return typeof data?.message === "string" ? data.message : "Não foi possível enviar. Tente de novo."
}

export default function SelosPage() {
    const { isSignedIn, isLoaded } = useUser()
    const [dados, setDados] = useState<Minhas | null>(null)
    const [falhou, setFalhou] = useState(false)

    const carregar = useCallback(async () => {
        setFalhou(false)
        try {
            setDados((await api.get<Minhas>("/api/verificacoes/minhas")).data)
        } catch {
            setFalhou(true)
        }
    }, [])

    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- carga inicial ao entrar na conta
        if (isSignedIn) void carregar()
    }, [isSignedIn, carregar])

    return (
        <AppShell>
            <main className="mx-auto w-full max-w-3xl px-4 pb-16 pt-4 sm:px-6">
                <PageHeading
                    title="Selos de verificação"
                    description="Mostram a compradores e seguidores que a sua conta foi conferida."
                    back={{ href: "/configuracoes", label: "Configurações" }}
                />

                <p className="type-body-small mt-5 flex items-start gap-2.5 rounded-xl border border-border bg-surface px-4 py-3 text-muted-foreground">
                    <ShieldCheck className="mt-0.5 size-4 shrink-0 text-brand" aria-hidden="true" />
                    <span>
                        <strong className="text-foreground">Selo não se compra.</strong> Cada um é conferido pelo site ou pela equipe do Imperium, e sai se a
                        conta deixar de cumprir as regras.
                    </span>
                </p>

                {(!isLoaded || (isSignedIn && !dados && !falhou)) && <Loader className="py-16" />}
                {isLoaded && !isSignedIn && <EntrarPara texto="Entre para ver seus selos." volta="/configuracoes/selos" />}
                {falhou && <ErrorState onRetry={carregar} />}

                {dados && (
                    <div className="mt-8 flex flex-col gap-6">
                        <Vendedor dados={dados} />
                        <PedidoSelo
                            tipo="criador"
                            titulo="Criador verificado"
                            explica="Para atletas e criadores de conteúdo com público em outra rede."
                            requisitos={[
                                `Pelo menos ${dados.seguidoresMeta.toLocaleString("pt-BR")} seguidores numa rede social`,
                                "Perfil que mostre que é você (a equipe confere)",
                            ]}
                            ativo={dados.criadorVerificado}
                            pedido={dados.criador}
                            codigo={dados.codigo}
                            onEnviado={carregar}
                        />
                        <PedidoSelo
                            tipo="loja"
                            titulo="Loja verificada"
                            explica="Para bicicletarias, lojas e marcas. Aparece com o selo azul e o nome da empresa."
                            requisitos={["CNPJ ativo na Receita Federal", "Rede social ou site oficial da empresa"]}
                            ativo={dados.lojaVerificada}
                            nomeAtivo={dados.lojaNome}
                            pedido={dados.loja}
                            codigo={dados.codigo}
                            onEnviado={carregar}
                        />
                    </div>
                )}
            </main>
        </AppShell>
    )
}

/** Cartão de um selo: a medalha de verdade, nome, situação e o conteúdo. */
function Cartao({
    selo,
    titulo,
    explica,
    status,
    conquistado,
    children,
}: {
    selo: "vendedor" | "criador"
    titulo: string
    explica: string
    status: React.ReactNode
    conquistado: boolean
    children: React.ReactNode
}) {
    return (
        <section className="overflow-hidden rounded-2xl border border-border bg-surface">
            <header className="flex items-start gap-4 border-b border-border p-5">
                <SimboloDoSelo chave={selo} apagado={!conquistado} className="size-12" />
                <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                        <h2 className="type-h3 text-foreground">{titulo}</h2>
                        {status}
                    </div>
                    <p className="type-body-small mt-1 text-muted-foreground">{explica}</p>
                </div>
            </header>
            <div className="p-5">{children}</div>
        </section>
    )
}

type Requisito = { estado: "ok" | "falta" | "neutro"; titulo: string; detalhe: string; progresso?: [number, number] }

/** Vendedor: automático. Lista de requisitos com barra de progresso. */
function Vendedor({ dados }: { dados: Minhas }) {
    const v = dados.vendedor
    const nota = Number(v.nota ?? 0).toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })
    const requisitos: Requisito[] = [
        {
            estado: v.identidade ? "ok" : "falta",
            titulo: "Identidade confirmada",
            detalhe: v.identidade ? "Conferida pela processadora de pagamentos." : "Ative os recebimentos na Carteira para conferir seu documento.",
        },
        {
            estado: v.vendas >= dados.vendasMeta ? "ok" : "falta",
            titulo: `${dados.vendasMeta} vendas concluídas`,
            detalhe: `${Math.min(v.vendas, dados.vendasMeta)} de ${dados.vendasMeta} entregues pelo Imperium.`,
            progresso: [Math.min(v.vendas, dados.vendasMeta), dados.vendasMeta],
        },
        {
            // Sem avaliação não bloqueia: passa a contar a partir da primeira
            estado: v.avaliacoes === 0 ? "neutro" : (v.nota ?? 0) >= 4.5 ? "ok" : "falta",
            titulo: "Avaliação 4,5 ou mais",
            detalhe:
                v.avaliacoes === 0
                    ? "Ainda sem avaliações. Passa a contar a partir da primeira."
                    : `Sua média é ${nota} em ${v.avaliacoes} ${v.avaliacoes === 1 ? "avaliação" : "avaliações"}.`,
        },
        {
            estado: v.diasConta >= 30 ? "ok" : "falta",
            titulo: "Conta com 30 dias",
            detalhe: v.diasConta >= 30 ? "Conta criada há mais de 30 dias." : `Sua conta tem ${v.diasConta} ${v.diasConta === 1 ? "dia" : "dias"}.`,
            progresso: v.diasConta >= 30 ? undefined : [v.diasConta, 30],
        },
        {
            estado: v.semProblemas ? "ok" : "falta",
            titulo: "Sem denúncias procedentes",
            detalhe: v.semProblemas ? "Nenhuma suspensão ou denúncia confirmada recente." : "Há uma suspensão ou denúncia confirmada recente na conta.",
        },
    ]
    const contam = requisitos.filter((r) => r.estado !== "neutro")
    const feitos = contam.filter((r) => r.estado === "ok").length

    return (
        <Cartao
            selo="vendedor"
            titulo="Vendedor verificado"
            explica="Aparece sozinho quando você cumpre tudo abaixo, e sai sozinho se deixar de cumprir. O site confere todo dia."
            conquistado={dados.vendedorVerificado}
            status={dados.vendedorVerificado ? <StatusBadge tone="success">Ativo</StatusBadge> : <StatusBadge tone="neutral">Automático</StatusBadge>}
        >
            {!dados.vendedorVerificado && (
                <div className="mb-5">
                    <div className="type-caption flex justify-between text-muted-foreground">
                        <span>Seu progresso</span>
                        <span className="tabular-nums">
                            {feitos} de {contam.length}
                        </span>
                    </div>
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-surface-muted" role="progressbar" aria-valuemin={0} aria-valuemax={contam.length} aria-valuenow={feitos}>
                        <div className="h-full rounded-full bg-brand transition-all" style={{ width: `${(feitos / contam.length) * 100}%` }} />
                    </div>
                </div>
            )}

            <ul className="flex flex-col divide-y divide-border">
                {requisitos.map((r) => (
                    <li key={r.titulo} className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
                        <span
                            className={cn(
                                "mt-0.5 grid size-6 shrink-0 place-items-center rounded-full",
                                r.estado === "ok" && "bg-success/15 text-success",
                                r.estado === "falta" && "border border-border text-muted-foreground",
                                r.estado === "neutro" && "bg-surface-muted text-muted-foreground",
                            )}
                            aria-label={r.estado === "ok" ? "Cumprido" : r.estado === "falta" ? "Falta" : "Ainda não conta"}
                        >
                            {r.estado === "ok" ? <Check className="size-3.5" /> : r.estado === "neutro" ? <Minus className="size-3.5" /> : null}
                        </span>
                        <div className="min-w-0 flex-1">
                            <p className={cn("type-label", r.estado === "ok" ? "text-foreground" : "text-foreground/80")}>{r.titulo}</p>
                            <p className="type-caption mt-0.5 text-muted-foreground">{r.detalhe}</p>
                            {r.progresso && r.estado !== "ok" && (
                                <div className="mt-2 h-1 w-40 overflow-hidden rounded-full bg-surface-muted">
                                    <div className="h-full rounded-full bg-foreground/50" style={{ width: `${(r.progresso[0] / r.progresso[1]) * 100}%` }} />
                                </div>
                            )}
                        </div>
                    </li>
                ))}
            </ul>

            {!v.identidade && (
                <Button asChild variant="outline" className="mt-5">
                    <Link href="/carteira">Ativar recebimentos</Link>
                </Button>
            )}
        </Cartao>
    )
}

const ROTULO_STATUS: Record<Pedido["status"], { texto: string; tom: "warning" | "success" | "destructive" | "neutral" }> = {
    PENDENTE: { texto: "Em análise", tom: "warning" },
    APROVADA: { texto: "Ativo", tom: "success" },
    RECUSADA: { texto: "Não aprovado", tom: "destructive" },
    REMOVIDA: { texto: "Removido", tom: "destructive" },
}

/** Passo numerado do pedido. */
function Passo({ n, titulo, children, ultimo }: { n: number; titulo: string; children?: React.ReactNode; ultimo?: boolean }) {
    return (
        <li className="relative flex gap-4 pb-6 last:pb-0">
            {!ultimo && <span aria-hidden="true" className="absolute left-[0.9375rem] top-9 h-[calc(100%-2.5rem)] w-px bg-border" />}
            <span className="type-label grid size-8 shrink-0 place-items-center rounded-full border border-border bg-background tabular-nums text-foreground">{n}</span>
            <div className="min-w-0 flex-1 pt-1">
                <p className="type-label text-foreground">{titulo}</p>
                {children && <div className="mt-2">{children}</div>}
            </div>
        </li>
    )
}

function PedidoSelo({
    tipo,
    titulo,
    explica,
    requisitos,
    ativo,
    nomeAtivo,
    pedido,
    codigo,
    onEnviado,
}: {
    tipo: "criador" | "loja"
    titulo: string
    explica: string
    requisitos: string[]
    ativo: boolean
    nomeAtivo?: string | null
    pedido: Pedido | null
    codigo: string
    onEnviado: () => void
}) {
    const [link, setLink] = useState("")
    const [seguidores, setSeguidores] = useState("")
    const [cnpj, setCnpj] = useState("")
    const [enviando, setEnviando] = useState(false)
    const [erro, setErro] = useState<string | null>(null)
    const [copiado, setCopiado] = useState(false)

    const emAnalise = pedido?.status === "PENDENTE"
    const status = ativo ? ROTULO_STATUS.APROVADA : pedido ? ROTULO_STATUS[pedido.status] : null
    const pode = !ativo && !emAnalise
    const valido = link.trim().length > 4 && (tipo === "criador" ? Number(seguidores) > 0 : cnpj.replace(/\D/g, "").length === 14)
    const onde = tipo === "criador" ? "na bio do seu perfil" : "na bio da rede social da loja ou numa página do site"

    async function enviar(event: React.FormEvent) {
        event.preventDefault()
        if (!valido) return
        setEnviando(true)
        setErro(null)
        try {
            await api.post(
                `/api/verificacoes/${tipo}`,
                tipo === "criador" ? { link: link.trim(), seguidores: Number(seguidores) } : { link: link.trim(), cnpj },
            )
            onEnviado()
        } catch (cause) {
            setErro(mensagem(cause))
        } finally {
            setEnviando(false)
        }
    }

    async function copiar() {
        try {
            await navigator.clipboard.writeText(codigo)
            setCopiado(true)
            setTimeout(() => setCopiado(false), 2000)
        } catch {
            /* sem área de transferência: o código está na tela para copiar à mão */
        }
    }

    // Loja usa a mesma medalha azul do vendedor
    return (
        <Cartao
            selo={tipo === "criador" ? "criador" : "vendedor"}
            titulo={titulo}
            explica={explica}
            conquistado={ativo}
            status={status ? <StatusBadge tone={status.tom}>{status.texto}</StatusBadge> : <StatusBadge tone="neutral">Por pedido</StatusBadge>}
        >
            {ativo ? (
                <p className="type-body-small text-foreground">
                    Selo ativo{nomeAtivo ? ` como ${nomeAtivo}` : ""}. Pode tirar o código da bio.
                </p>
            ) : emAnalise ? (
                <p className="type-body-small flex items-start gap-2.5 text-foreground">
                    <Clock className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden="true" />
                    <span>
                        Pedido recebido. Deixe o código <strong className="font-mono">{codigo}</strong> {onde} até a resposta. Avisamos pelo sino.
                    </span>
                </p>
            ) : (
                <>
                    <p className="type-caption font-semibold uppercase tracking-[0.14em] text-muted-foreground">Requisitos</p>
                    <ul className="mt-2 flex flex-col gap-1.5">
                        {requisitos.map((r) => (
                            <li key={r} className="type-body-small flex items-start gap-2 text-foreground">
                                <span aria-hidden="true" className="mt-2 size-1.5 shrink-0 rounded-full bg-foreground/40" />
                                {r}
                            </li>
                        ))}
                    </ul>

                    {pedido && (pedido.status === "RECUSADA" || pedido.status === "REMOVIDA") && pedido.motivo && (
                        <p className="type-body-small mt-4 rounded-lg bg-destructive/10 px-3 py-2 text-destructive">Último pedido: {pedido.motivo}</p>
                    )}

                    {pode && (
                        <form onSubmit={enviar} className="mt-6">
                            <ol>
                                <Passo n={1} titulo={tipo === "criador" ? "Prove que o perfil é seu" : "Prove que a conta é da empresa"}>
                                    <p className="type-body-small text-muted-foreground">Coloque este código {onde}. Depois da aprovação, pode tirar.</p>
                                    <div className="mt-3 flex items-stretch overflow-hidden rounded-xl border border-border bg-background">
                                        <code className="flex min-w-0 flex-1 items-center whitespace-nowrap px-4 py-3 font-mono text-base font-semibold tracking-wider text-foreground sm:text-lg">{codigo}</code>
                                        <button
                                            type="button"
                                            onClick={copiar}
                                            className="type-label flex shrink-0 cursor-pointer items-center gap-1.5 border-l border-border px-4 text-foreground transition-colors hover:bg-surface-muted"
                                        >
                                            {copiado ? <Check className="size-4 text-success" aria-hidden="true" /> : <Copy className="size-4" aria-hidden="true" />}
                                            {copiado ? "Copiado" : "Copiar"}
                                        </button>
                                    </div>
                                </Passo>

                                <Passo n={2} titulo={tipo === "criador" ? "Informe o perfil" : "Informe a empresa"}>
                                    <div className="flex flex-col gap-4">
                                        {tipo === "loja" && (
                                            <div className="flex flex-col gap-2">
                                                <Label htmlFor="selo-cnpj">CNPJ</Label>
                                                <Input id="selo-cnpj" inputMode="numeric" maxLength={18} placeholder="00.000.000/0000-00" value={cnpj} onChange={(e) => setCnpj(e.target.value)} />
                                            </div>
                                        )}
                                        <div className="flex flex-col gap-2">
                                            <Label htmlFor={`selo-link-${tipo}`}>{tipo === "criador" ? "Link do perfil" : "Rede social ou site da loja"}</Label>
                                            <Input
                                                id={`selo-link-${tipo}`}
                                                inputMode="url"
                                                maxLength={300}
                                                placeholder={tipo === "criador" ? "instagram.com/seuperfil" : "instagram.com/sualoja"}
                                                value={link}
                                                onChange={(e) => setLink(e.target.value)}
                                            />
                                        </div>
                                        {tipo === "criador" && (
                                            <div className="flex flex-col gap-2">
                                                <Label htmlFor="selo-seguidores">Seguidores nesse perfil</Label>
                                                <Input id="selo-seguidores" type="number" inputMode="numeric" min={0} placeholder="Ex.: 12500" value={seguidores} onChange={(e) => setSeguidores(e.target.value)} />
                                            </div>
                                        )}
                                    </div>
                                </Passo>

                                <Passo n={3} titulo="Envie para análise" ultimo>
                                    <p className="type-body-small text-muted-foreground">A equipe confere o código e os dados. A resposta chega pelo sino.</p>
                                    {erro && (
                                        <p role="alert" className="type-body-small mt-3 text-destructive">
                                            {erro}
                                        </p>
                                    )}
                                    <Button type="submit" loading={enviando} disabled={!valido} className="mt-4">
                                        Enviar pedido
                                    </Button>
                                </Passo>
                            </ol>
                        </form>
                    )}
                </>
            )}
        </Cartao>
    )
}
