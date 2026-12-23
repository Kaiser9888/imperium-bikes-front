"use client"

import { Fragment, useCallback, useEffect, useId, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useAuth, useUser } from "@clerk/nextjs"
import { ChevronRight, MessageCircle, Package, Star } from "lucide-react"

import { AnuncioDaCompra } from "@/components/marketplace/anuncio-da-compra"
import { EnvioDoComprador, EnvioDoVendedor, type Envio } from "@/components/marketplace/envio-pedido"
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { ProductImage } from "@/components/marketplace/ProductImage"
import { EmptyState } from "@/components/ui/empty-state"
import { ErrorState } from "@/components/ui/error-state"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Loader } from "@/components/ui/loader"
import { StatusBadge, type StatusBadgeProps } from "@/components/ui/status-badge"
import { Textarea } from "@/components/ui/textarea"
import api from "@/lib/api"
import { formatarPreco } from "@/lib/format"
import { iniciarConversa } from "@/lib/stream"
import { cn } from "@/lib/utils"
import { mensagemDaApi } from "@/services/tournamentService"

type Status = "PAGO" | "ENTREGUE" | "EM_DISPUTA" | "LIBERADO" | "REEMBOLSADO" | "CANCELADO"

type Pedido = {
    id: string
    productId: string
    productTitle: string
    valor: number
    status: Status
    /** true: eu comprei; false: eu vendi. */
    comprador: boolean
    outraParte: string
    disputaMotivo: string | null
    createdAt: string
    prazoDisputa: string
    /** Sem frete pelo site: o pagamento só libera com o código de retirada. */
    retiradaEmMaos: boolean
    /** Só vem para o comprador, enquanto espera a retirada. */
    codigoRetirada: string | null
    /** Com frete pelo site: etiqueta, destinatário e rastreio. */
    envio: Envio | null
    /** Para abrir o chat com a outra parte. */
    outraParteId?: string
    productImage?: string | null
    /** Pago e parado (sem postagem ou sem o código): o valor volta ao comprador nesta data. */
    prazoDevolucao?: string | null
    /** Envio combinado entre os dois, fora do site: libera só com o código. */
    envioCombinado?: boolean
    /** Como o vendedor disse que enviou (só no envio combinado). */
    envioDescricao?: string | null
    enviadoEm?: string | null
}

const STATUS: Record<Status, { label: string; tone: StatusBadgeProps["tone"] }> = {
    PAGO: { label: "Pago", tone: "info" },
    ENTREGUE: { label: "Recebido", tone: "success" },
    EM_DISPUTA: { label: "Em disputa", tone: "warning" },
    LIBERADO: { label: "Concluído", tone: "success" },
    REEMBOLSADO: { label: "Reembolsado", tone: "neutral" },
    CANCELADO: { label: "Cancelado", tone: "neutral" },
}

// Ações que só pedem uma confirmação. Abrir disputa tem diálogo próprio, com o motivo.
const CONFIRMACAO = {
    recebido: {
        titulo: "Confirmar que recebeu?",
        texto: "Confira o produto antes: o pagamento é liberado ao vendedor e não dá mais para abrir disputa.",
        botao: "Recebi o produto",
        chamar: (id: string) => api.post(`/api/orders/${id}/recebido`),
    },
    resolvido: {
        titulo: "Encerrar a disputa?",
        texto: "O pagamento é liberado ao vendedor e a disputa não pode ser reaberta.",
        botao: "Problema resolvido",
        chamar: (id: string) => api.post(`/api/orders/${id}/disputa/resolver`, null, { params: { reembolsar: false } }),
    },
    reembolsar: {
        titulo: "Reembolsar o comprador?",
        texto: "O valor pago volta inteiro para o comprador e sai do seu saldo pendente. Não dá para desfazer.",
        botao: "Reembolsar comprador",
        chamar: (id: string) => api.post(`/api/orders/${id}/disputa/resolver`, null, { params: { reembolsar: true } }),
    },
}
type Acao = keyof typeof CONFIRMACAO

/** O aviso fica no topo da lista: sem isto, quem tocou num botão lá embaixo não via o erro. */
const mostrarNaTela = (el: HTMLElement | null) => el?.scrollIntoView({ block: "center" })

const dia = (iso: string) => new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "long" })

/**
 * Compras ficam em /pedidos; vendas na Central do vendedor (/vendedor/vendas).
 * Antes era uma tela só com duas abas, e o vendedor não achava onde digitar o código.
 */
export function ListaPedidos({ lado }: { lado: "compras" | "vendas" }) {
    const { isLoaded, isSignedIn } = useUser()
    const { getToken } = useAuth()
    const router = useRouter()
    const [abrindoChat, setAbrindoChat] = useState<string | null>(null)
    const [pedidos, setPedidos] = useState<Pedido[] | null>(null)
    const [falhou, setFalhou] = useState(false)

    const [confirmando, setConfirmando] = useState<{ pedido: Pedido; acao: Acao } | null>(null)
    const [disputando, setDisputando] = useState<Pedido | null>(null)
    const [motivo, setMotivo] = useState("")
    const [retirando, setRetirando] = useState<Pedido | null>(null)
    const [codigo, setCodigo] = useState("")
    const [enviando, setEnviando] = useState(false)
    const [erro, setErro] = useState<string | null>(null)

    // Avaliação: liberada depois que o comprador recebe o produto
    const [avaliados, setAvaliados] = useState<Set<string>>(new Set())
    const [avaliando, setAvaliando] = useState<Pedido | null>(null)
    const [nota, setNota] = useState(0)
    const [comentario, setComentario] = useState("")

    const carregar = useCallback(async () => {
        setFalhou(false)
        try {
            const [pedidosRes, avaliacoesRes] = await Promise.all([
                api.get("/api/orders/mine"),
                // Sem a lista de avaliações, os pedidos ainda aparecem; o backend barra avaliação duplicada
                api.get("/api/reviews/me", { params: { size: 100 } }).catch(() => ({ data: { content: [] } })),
            ])
            setPedidos(pedidosRes.data)
            setAvaliados(new Set(avaliacoesRes.data.content.map((a: { productId: string }) => a.productId)))
        } catch {
            setFalhou(true)
        }
    }, [])

    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- carga inicial
        if (isSignedIn) void carregar()
    }, [isSignedIn, carregar])

    // Etiqueta sendo gerada pelo site: confere de novo até ficar pronta
    const gerandoEtiqueta = pedidos?.some((p) => p.status === "PAGO" && p.envio?.etiqueta?.status === "PENDENTE") ?? false
    useEffect(() => {
        if (!gerandoEtiqueta) return
        const timer = setInterval(() => {
            if (document.visibilityState === "visible") void carregar()
        }, 20_000)
        return () => clearInterval(timer)
    }, [gerandoEtiqueta, carregar])

    async function executar(chamada: () => Promise<unknown>) {
        setEnviando(true)
        setErro(null)
        try {
            await chamada()
            setConfirmando(null)
            setDisputando(null)
            setMotivo("")
            setRetirando(null)
            setCodigo("")
            setAvaliando(null)
            await carregar()
        } catch (cause) {
            // O diálogo continua aberto mostrando o erro (antes fechava e o erro aparecia lá em cima)
            setErro(mensagemDaApi(cause, "Não foi possível concluir. Tente novamente."))
        } finally {
            setEnviando(false)
        }
    }

    const lista = pedidos?.filter((p) => p.comprador === (lado === "compras"))
    // Em andamento (esperando envio, código ou decisão) primeiro: antes ficavam no meio das concluídas
    const abertas = lista?.filter((p) => p.status === "PAGO" || p.status === "EM_DISPUTA") ?? []
    const ordenada = lista && [...abertas, ...lista.filter((p) => !abertas.includes(p))]
    const comSecoes = abertas.length > 0 && abertas.length < (lista?.length ?? 0)
    // Em Compras: aviso de vendas paradas esperando o vendedor (código, envio)
    const vendasAbertas = lado === "compras" ? (pedidos?.filter((p) => !p.comprador && p.status === "PAGO").length ?? 0) : 0

    async function conversar(pedido: Pedido) {
        if (!pedido.outraParteId) return
        setAbrindoChat(pedido.id)
        setErro(null)
        try {
            router.push(`/chat/${await iniciarConversa(pedido.outraParteId, pedido.productId, getToken)}`)
        } catch (cause) {
            setErro(cause instanceof Error ? cause.message : "Não foi possível abrir a conversa.")
            setAbrindoChat(null)
        }
    }

    return (
        <>
            {vendasAbertas > 0 && (
                <Link
                    href="/vendedor/vendas"
                    className="mt-6 flex items-center gap-3 rounded-xl border border-primary/40 bg-primary/5 px-4 py-3 transition-colors hover:border-primary"
                >
                    <span className="min-w-0 flex-1">
                        <span className="type-label block text-foreground">
                            {vendasAbertas === 1 ? "Você tem 1 venda esperando" : `Você tem ${vendasAbertas} vendas esperando`}
                        </span>
                        <span className="type-caption block text-muted-foreground">Toque aqui para digitar o código ou enviar.</span>
                    </span>
                    <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
                </Link>
            )}

            {erro && !disputando && !avaliando && !retirando && !confirmando && (
                <p ref={mostrarNaTela} role="alert" className="type-body-small mt-4 rounded-lg bg-destructive/10 px-3 py-2.5 text-destructive">
                    {erro}
                </p>
            )}

            <div className="mt-6 flex flex-col gap-3">
                {isLoaded && !isSignedIn && (
                    <EmptyState
                        icon={Package}
                        title={lado === "compras" ? "Entre para ver suas compras" : "Entre para ver suas vendas"}
                        action={
                            <Button asChild>
                                <Link href={`/sign-in?redirect_url=${encodeURIComponent(lado === "compras" ? "/pedidos" : "/vendedor/vendas")}`}>Entrar</Link>
                            </Button>
                        }
                    />
                )}
                {falhou && <ErrorState onRetry={carregar} />}
                {isSignedIn && !falhou && !pedidos && <Loader className="py-16" />}
                {lista?.length === 0 && (
                    <EmptyState
                        icon={Package}
                        title={lado === "compras" ? "Você ainda não comprou nada" : "Você ainda não vendeu nada"}
                        action={
                            <Button asChild>
                                <Link href={lado === "compras" ? "/produtos" : "/vendedor#publicar"}>{lado === "compras" ? "Ver anúncios" : "Criar anúncio"}</Link>
                            </Button>
                        }
                    />
                )}
                {ordenada?.map((pedido, i) => {
                    const contestacao = Boolean(pedido.disputaMotivo?.startsWith("Contestação no cartão"))
                    const naoRecebido = !pedido.comprador && (pedido.status === "REEMBOLSADO" || pedido.status === "CANCELADO")
                    return (
                    <Fragment key={pedido.id}>
                    {comSecoes && (i === 0 || i === abertas.length) && (
                        <h2 className={cn("type-label text-muted-foreground", i > 0 && "mt-4")}>{i === 0 ? "Em andamento" : "Anteriores"}</h2>
                    )}
                    <article className="rounded-xl border border-border bg-surface p-4">
                        <div className="flex items-start gap-3">
                            <Link href={`/produtos/${pedido.productId}`} className="size-14 shrink-0 overflow-hidden rounded-lg bg-surface-muted" tabIndex={-1} aria-hidden="true">
                                <ProductImage src={pedido.productImage ?? undefined} alt="" className="size-full object-cover" />
                            </Link>
                            <div className="min-w-0 flex-1">
                                <div className="flex items-start justify-between gap-3">
                                    <Link href={`/produtos/${pedido.productId}`} className="type-label min-w-0 break-words text-foreground hover:underline">
                                        {pedido.productTitle}
                                    </Link>
                                    <StatusBadge tone={STATUS[pedido.status].tone}>{STATUS[pedido.status].label}</StatusBadge>
                                </div>
                                <p className="type-caption mt-1 text-muted-foreground">
                                    {pedido.comprador ? "Vendido por" : "Comprado por"} {pedido.outraParte} · {dia(pedido.createdAt)} ·{" "}
                                    {/* Reembolsada/cancelada: o vendedor não recebe (antes parecia dinheiro a receber) */}
                                    <span className={cn(naoRecebido && "line-through")}>{formatarPreco(pedido.valor)}</span>
                                    {!pedido.comprador && (naoRecebido ? " · não recebido" : " líquidos")}
                                </p>
                            </div>
                        </div>

                        {pedido.status === "PAGO" && pedido.retiradaEmMaos && pedido.comprador && pedido.codigoRetirada && (
                            <div className="mt-3 rounded-lg border border-primary/30 bg-primary/5 px-3 py-3">
                                <p className="type-caption uppercase tracking-wider text-muted-foreground">
                                    {pedido.envioCombinado ? "Código de recebimento" : "Código de retirada"}
                                </p>
                                <p className="type-h2 mt-0.5 font-mono tracking-[0.3em] text-foreground">{pedido.codigoRetirada}</p>
                                {pedido.envioCombinado ? (
                                    <p className="type-body-small mt-2 text-muted-foreground">
                                        Só passe este código ao vendedor <strong className="text-foreground">quando o produto chegar e você conferir</strong>.
                                        Com ele, o pagamento é liberado. O frete é combinado e pago direto a ele.
                                    </p>
                                ) : (
                                    <p className="type-body-small mt-2 text-muted-foreground">
                                        Só passe este código ao vendedor <strong className="text-foreground">depois de conferir o produto</strong>. Com ele, o
                                        pagamento é liberado. Combine a entrega em local público e movimentado, e não leve dinheiro: o pagamento já foi feito
                                        pelo Imperium.
                                    </p>
                                )}
                                {pedido.envioCombinado && pedido.envioDescricao && (
                                    <p className="type-body-small mt-2 text-foreground">
                                        <span className="font-semibold">Como o vendedor enviou:</span> {pedido.envioDescricao}
                                    </p>
                                )}
                            </div>
                        )}
                        {pedido.status === "PAGO" && pedido.retiradaEmMaos && !pedido.comprador && !pedido.envioCombinado && (
                            <p className="type-body-small mt-3 text-muted-foreground">
                                Na entrega, peça o código ao comprador. Não aceite pagamento por fora.
                            </p>
                        )}
                        {pedido.status === "PAGO" && pedido.envioCombinado && !pedido.comprador && (
                            <EnvioCombinadoDoVendedor
                                descricaoAtual={pedido.envioDescricao ?? null}
                                onInformar={async (descricao) => {
                                    setErro(null)
                                    try {
                                        await api.post(`/api/orders/${pedido.id}/envio`, { descricao })
                                        await carregar()
                                    } catch (cause) {
                                        setErro(mensagemDaApi(cause, "Não foi possível salvar. Tente novamente."))
                                    }
                                }}
                            />
                        )}
                        {pedido.status === "PAGO" && pedido.envioCombinado && pedido.enviadoEm && (
                            <p className="type-body-small mt-3 text-muted-foreground">
                                {pedido.comprador
                                    ? "Chegou? Confira e passe o código. Se não chegar ou vier diferente, use \"Tive um problema\"."
                                    : "O valor é liberado quando você digitar o código que o comprador te passa ao receber. Se travar, a equipe analisa pelas provas de envio. Mande fotos do comprovante pela conversa."}
                            </p>
                        )}
                        {pedido.status === "PAGO" && pedido.envio && (
                            pedido.comprador ? (
                                <EnvioDoComprador envio={pedido.envio} pagoEm={pedido.createdAt} />
                            ) : (
                                <EnvioDoVendedor
                                    orderId={pedido.id}
                                    envio={pedido.envio}
                                    onMudou={carregar}
                                    onErro={setErro}
                                    onInformar={async (codigo) => {
                                        setErro(null)
                                        try {
                                            await api.post(`/api/orders/${pedido.id}/envio`, { codigo })
                                            await carregar()
                                        } catch (cause) {
                                            setErro(mensagemDaApi(cause, "Não foi possível salvar o código. Tente novamente."))
                                            throw cause
                                        }
                                    }}
                                />
                            )
                        )}
                        {/* Depois de entregue (ou em disputa) o comprador ainda vê por onde o pedido passou */}
                        {/* Vendedor também: em disputa é quando mais precisa do rastreio (antes sumia depois do "Pago") */}
                        {pedido.envio && (pedido.status === "ENTREGUE" || pedido.status === "LIBERADO" || pedido.status === "EM_DISPUTA") && (
                            <EnvioDoComprador envio={pedido.envio} pagoEm={pedido.createdAt} recebido={pedido.status !== "EM_DISPUTA"} vendedor={!pedido.comprador} />
                        )}
                        {!pedido.comprador && (pedido.status === "ENTREGUE" || pedido.status === "LIBERADO") && (
                            <p className="type-body-small mt-3 text-muted-foreground">
                                {pedido.status === "ENTREGUE"
                                    ? "Entrega confirmada. O valor é liberado na próxima rodada de repasses (de hora em hora)."
                                    : "Valor repassado para a sua conta de recebimento."}{" "}
                                <Link href="/carteira" className="font-medium text-primary underline-offset-2 hover:underline">
                                    Ver carteira
                                </Link>
                            </p>
                        )}
                        {pedido.status === "PAGO" && !pedido.retiradaEmMaos && pedido.envio?.enviadoEm && (
                            <p className="type-body-small mt-3 text-muted-foreground">
                                {pedido.comprador
                                    ? `Se algo der errado, avise até ${dia(pedido.prazoDisputa)}. Depois disso, com a entrega confirmada, o pagamento vai para o vendedor.`
                                    : `O valor é liberado quando o comprador confirmar o recebimento. Se ele não confirmar até ${dia(pedido.prazoDisputa)}, a entrega é conferida pelo rastreio antes de liberar.`}
                            </p>
                        )}
                        {pedido.status === "PAGO" && pedido.prazoDevolucao && (pedido.retiradaEmMaos || !pedido.envio?.enviadoEm) && (
                            <p className="type-body-small mt-3 text-muted-foreground">
                                {pedido.envioCombinado
                                    ? pedido.comprador
                                        ? `Se o vendedor não enviar até ${dia(pedido.prazoDevolucao)}, o valor volta para você automaticamente.`
                                        : `Envie e conte aqui como enviou até ${dia(pedido.prazoDevolucao)}. Depois disso o valor volta ao comprador.`
                                    : pedido.retiradaEmMaos
                                    ? pedido.comprador
                                        ? `Se a retirada não acontecer até ${dia(pedido.prazoDevolucao)}, o valor volta para você automaticamente.`
                                        : `Digite o código na entrega, até ${dia(pedido.prazoDevolucao)}. Depois disso o valor volta ao comprador.`
                                    : pedido.comprador
                                        ? `Se não for postado até ${dia(pedido.prazoDevolucao)}, o valor volta para você automaticamente.`
                                        : `Sem postagem até ${dia(pedido.prazoDevolucao)}, o pedido é cancelado e o valor volta ao comprador.`}
                            </p>
                        )}
                        {/* Já confirmou: não abre mais disputa, mas os 7 dias para desistir continuam valendo */}
                        {pedido.comprador && (pedido.status === "ENTREGUE" || pedido.status === "LIBERADO") && (
                            <p className="type-body-small mt-3 text-muted-foreground">
                                Problema com o produto ou quer desistir da compra?{" "}
                                <Link href="/ajuda/contato" className="font-medium text-primary underline underline-offset-2">Fale com a equipe</Link>.
                            </p>
                        )}
                        {pedido.comprador && pedido.status === "REEMBOLSADO" && (
                            <p className="type-body-small mt-3 text-muted-foreground">
                                O valor voltou para a forma de pagamento que você usou. No cartão, costuma levar de 5 a 10 dias úteis para aparecer.
                            </p>
                        )}
                        {pedido.status === "EM_DISPUTA" && (
                            <p className="type-body-small mt-3 rounded-lg bg-surface-muted px-3 py-2.5 text-foreground">
                                <span className="font-semibold">Problema relatado:</span> {pedido.disputaMotivo}
                                <span className="mt-1 block text-muted-foreground">
                                    {contestacao
                                        ? "O comprador contestou no banco. A equipe Imperium responde e avisa quando for decidido."
                                        : "O pagamento fica retido até vocês resolverem. Combinem pela conversa abaixo."}
                                    {!contestacao && (
                                        <>
                                            {" "}Não chegaram a um acordo?{" "}
                                            <Link href="/ajuda/contato" className="font-medium text-primary underline underline-offset-2">Fale com a equipe</Link>.
                                        </>
                                    )}
                                </span>
                            </p>
                        )}

                        <div className="mt-3 flex flex-wrap gap-2 empty:hidden">
                            {!pedido.comprador && pedido.status === "PAGO" && pedido.retiradaEmMaos && (
                                <Button
                                    size="sm"
                                    onClick={() => {
                                        setErro(null)
                                        setCodigo("")
                                        setRetirando(pedido)
                                    }}
                                >
                                    {pedido.envioCombinado ? "Digitar código do comprador" : "Digitar código de retirada"}
                                </Button>
                            )}
                            {pedido.comprador && pedido.status === "PAGO" && (
                                <>
                                    {/* Na retirada em mãos, quem confirma é o código; no envio, só depois de postado */}
                                    {!pedido.retiradaEmMaos && pedido.envio?.enviadoEm && (
                                        <Button size="sm" onClick={() => { setErro(null); setConfirmando({ pedido, acao: "recebido" }) }}>
                                            Recebi o produto
                                        </Button>
                                    )}
                                    <Button
                                        size="sm"
                                        variant="outline"
                                        onClick={() => {
                                            setErro(null)
                                            setDisputando(pedido)
                                        }}
                                    >
                                        Tive um problema
                                    </Button>
                                </>
                            )}
                            {pedido.comprador && pedido.status === "EM_DISPUTA" && !contestacao && (
                                <Button size="sm" variant="outline" onClick={() => { setErro(null); setConfirmando({ pedido, acao: "resolvido" }) }}>
                                    Problema resolvido
                                </Button>
                            )}
                            {pedido.comprador && (pedido.status === "ENTREGUE" || pedido.status === "LIBERADO") && (
                                avaliados.has(pedido.productId) ? (
                                    <span className="type-caption inline-flex items-center gap-1.5 text-muted-foreground">
                                        <Star className="size-3.5 fill-warning text-warning" aria-hidden="true" />
                                        Você já avaliou
                                    </span>
                                ) : (
                                    <Button
                                        size="sm"
                                        onClick={() => {
                                            setErro(null)
                                            setNota(0)
                                            setComentario("")
                                            setAvaliando(pedido)
                                        }}
                                    >
                                        Avaliar vendedor
                                    </Button>
                                )
                            )}
                            {(pedido.status === "PAGO" || pedido.status === "EM_DISPUTA") && pedido.outraParteId && (
                                <Button size="sm" variant="outline" loading={abrindoChat === pedido.id} onClick={() => conversar(pedido)}>
                                    <MessageCircle aria-hidden="true" />
                                    {pedido.comprador ? "Falar com o vendedor" : "Falar com o comprador"}
                                </Button>
                            )}
                            {!pedido.comprador && pedido.status === "EM_DISPUTA" && !contestacao && (
                                <Button size="sm" variant="outline" onClick={() => { setErro(null); setConfirmando({ pedido, acao: "reembolsar" }) }}>
                                    Reembolsar comprador
                                </Button>
                            )}
                            {/* O anúncio como estava na compra: o que vale se der problema */}
                            <AnuncioDaCompra orderId={pedido.id} />
                        </div>
                    </article>
                    </Fragment>
                    )
                })}
            </div>

            <AlertDialog
                open={confirmando !== null}
                onOpenChange={(open) => {
                    if (open || enviando) return
                    setConfirmando(null)
                    setErro(null)
                }}
            >
                {confirmando && (
                    <AlertDialogContent>
                        <AlertDialogHeader>
                            <AlertDialogTitle>{CONFIRMACAO[confirmando.acao].titulo}</AlertDialogTitle>
                            <AlertDialogDescription>{CONFIRMACAO[confirmando.acao].texto}</AlertDialogDescription>
                        </AlertDialogHeader>
                        {erro && (
                            <p role="alert" className="type-body-small rounded-lg bg-destructive/10 px-3 py-2.5 text-destructive">
                                {erro}
                            </p>
                        )}
                        <AlertDialogFooter>
                            <AlertDialogCancel disabled={enviando}>Voltar</AlertDialogCancel>
                            <AlertDialogAction
                                disabled={enviando}
                                onClick={(event) => {
                                    // Fica aberto até o servidor responder (reembolso no Stripe leva alguns segundos)
                                    event.preventDefault()
                                    void executar(() => CONFIRMACAO[confirmando.acao].chamar(confirmando.pedido.id))
                                }}
                            >
                                {enviando ? "Aguarde..." : CONFIRMACAO[confirmando.acao].botao}
                            </AlertDialogAction>
                        </AlertDialogFooter>
                    </AlertDialogContent>
                )}
            </AlertDialog>

            <Dialog open={disputando !== null} onOpenChange={(open) => !open && !enviando && setDisputando(null)}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>O que aconteceu?</DialogTitle>
                        <DialogDescription>O vendedor é avisado e o pagamento fica retido até o caso ser resolvido. Depois, mande fotos pela conversa do pedido: elas servem de prova.</DialogDescription>
                    </DialogHeader>
                    <form
                        className="flex flex-col gap-4"
                        onSubmit={(event) => {
                            event.preventDefault()
                            if (disputando) void executar(() => api.post(`/api/orders/${disputando.id}/disputa`, { motivo: motivo.trim() }))
                        }}
                    >
                        <div className="flex flex-col gap-2">
                            <Label htmlFor="disputa-motivo">Descreva o problema</Label>
                            <Textarea id="disputa-motivo" required rows={4} maxLength={1000} value={motivo} onChange={(e) => setMotivo(e.target.value)} />
                        </div>
                        {erro && (
                            <p role="alert" className="type-body-small rounded-lg bg-destructive/10 px-3 py-2.5 text-destructive">
                                {erro}
                            </p>
                        )}
                        <DialogFooter>
                            <Button type="button" variant="outline" onClick={() => setDisputando(null)} disabled={enviando}>
                                Cancelar
                            </Button>
                            <Button type="submit" loading={enviando} disabled={!motivo.trim()}>
                                Abrir disputa
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

            <Dialog open={retirando !== null} onOpenChange={(open) => !open && !enviando && setRetirando(null)}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>{retirando?.envioCombinado ? "Código do comprador" : "Código de retirada"}</DialogTitle>
                        <DialogDescription>
                            {retirando?.envioCombinado
                                ? "O comprador te passa quando o produto chegar e ele conferir."
                                : "O comprador te passa depois de conferir o produto."}{" "}
                            São 5 tentativas; se acabarem, a equipe Imperium confere com o comprador.
                        </DialogDescription>
                    </DialogHeader>
                    <form
                        className="flex flex-col gap-4"
                        onSubmit={(event) => {
                            event.preventDefault()
                            if (retirando) void executar(() => api.post(`/api/orders/${retirando.id}/retirada`, { codigo }))
                        }}
                    >
                        <div className="flex flex-col gap-2">
                            <Label htmlFor="codigo-retirada">Código</Label>
                            <Input
                                id="codigo-retirada"
                                inputMode="numeric"
                                autoComplete="one-time-code"
                                maxLength={6}
                                required
                                value={codigo}
                                onChange={(e) => setCodigo(e.target.value.replace(/\D/g, ""))}
                                className="font-mono text-lg tracking-[0.3em]"
                            />
                        </div>
                        {erro && (
                            <p role="alert" className="type-body-small rounded-lg bg-destructive/10 px-3 py-2.5 text-destructive">
                                {erro}
                            </p>
                        )}
                        <DialogFooter>
                            <Button type="button" variant="outline" onClick={() => setRetirando(null)} disabled={enviando}>
                                Cancelar
                            </Button>
                            <Button type="submit" loading={enviando} disabled={codigo.length !== 6}>
                                Confirmar entrega
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

            <Dialog open={avaliando !== null} onOpenChange={(open) => !open && !enviando && setAvaliando(null)}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Como foi a compra?</DialogTitle>
                        <DialogDescription>
                            {avaliando && `Sua nota para ${avaliando.outraParte} aparece no perfil e nos anúncios do vendedor.`}
                        </DialogDescription>
                    </DialogHeader>
                    <form
                        className="flex flex-col gap-4"
                        onSubmit={(event) => {
                            event.preventDefault()
                            if (avaliando && nota > 0)
                                void executar(() =>
                                    api.post("/api/reviews", { productId: avaliando.productId, rating: nota, comment: comentario.trim() || null }),
                                )
                        }}
                    >
                        <fieldset className="flex flex-col gap-2">
                            <legend className="type-label mb-2">Nota</legend>
                            <div className="flex gap-1">
                                {[1, 2, 3, 4, 5].map((n) => (
                                    <button
                                        key={n}
                                        type="button"
                                        onClick={() => setNota(n)}
                                        aria-label={`${n} de 5`}
                                        aria-pressed={nota === n}
                                        className="grid size-11 place-items-center rounded-lg transition-colors hover:bg-surface-muted"
                                    >
                                        <Star className={cn("size-7", n <= nota ? "fill-warning text-warning" : "text-border")} aria-hidden="true" />
                                    </button>
                                ))}
                            </div>
                        </fieldset>
                        <div className="flex flex-col gap-2">
                            <Label htmlFor="avaliacao-comentario">Comentário (opcional)</Label>
                            <Textarea
                                id="avaliacao-comentario"
                                rows={4}
                                maxLength={2000}
                                placeholder="O produto chegou como anunciado? O vendedor respondeu bem?"
                                value={comentario}
                                onChange={(e) => setComentario(e.target.value)}
                            />
                        </div>
                        {erro && (
                            <p role="alert" className="type-body-small rounded-lg bg-destructive/10 px-3 py-2.5 text-destructive">
                                {erro}
                            </p>
                        )}
                        <DialogFooter>
                            <Button type="button" variant="outline" onClick={() => setAvaliando(null)} disabled={enviando}>
                                Cancelar
                            </Button>
                            <Button type="submit" loading={enviando} disabled={nota === 0}>
                                Enviar avaliação
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>
        </>
    )
}

/** Envio combinado: o vendedor conta como enviou (o site não acompanha esse transporte). */
function EnvioCombinadoDoVendedor({ descricaoAtual, onInformar }: { descricaoAtual: string | null; onInformar: (descricao: string) => Promise<void> }) {
    const campo = useId()
    const [descricao, setDescricao] = useState(descricaoAtual ?? "")
    const [salvando, setSalvando] = useState(false)
    const valido = descricao.trim().length >= 10
    return (
        <form
            className="mt-3 flex flex-col gap-2 rounded-lg border border-border px-3 py-3"
            onSubmit={async (e) => {
                e.preventDefault()
                if (!valido) return
                setSalvando(true)
                await onInformar(descricao.trim())
                setSalvando(false)
            }}
        >
            <Label htmlFor={campo}>{descricaoAtual ? "Como você enviou" : "Já enviou? Conte como"}</Label>
            <Input
                id={campo}
                value={descricao}
                onChange={(e) => setDescricao(e.target.value)}
                maxLength={300}
                placeholder="Ex.: Viação Cometa, passagem 12345, para Curitiba"
            />
            <Button type="submit" size="sm" loading={salvando} disabled={!valido} className="self-start">
                {descricaoAtual ? "Atualizar" : "Informar envio"}
            </Button>
        </form>
    )
}
