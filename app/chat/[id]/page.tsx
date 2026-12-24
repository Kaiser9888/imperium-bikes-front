/* eslint-disable react-hooks/set-state-in-effect, @typescript-eslint/no-explicit-any */
// app/chat/[id]/page.tsx
"use client"
import { Button } from "@/components/ui/button"

import { useUser } from "@clerk/nextjs"
import { Ban, ImagePlus, Loader2, Send, ShieldAlert, X } from "lucide-react"
import { toast } from "sonner"
import Link from "next/link"
import { Logo } from "@/components/layout/logo"
import { useParams } from "next/navigation"
import { Fragment, useEffect, useRef, useState } from "react"
import { flushSync } from "react-dom"
import type { Channel } from "stream-chat"
import { useStreamClient } from "@/lib/stream"
import { enviarFotoDoChat, fotoDoChat } from "@/lib/foto-chat"
import { mensagemDaApi } from "@/services/tournamentService"
import { atualizarContadores } from "@/hooks/useContadores"
import { AVISO_PAGAMENTO_FORA, pareceNegociacaoFora } from "@/lib/seguranca"

import { BackButton } from "@/components/ui/back-button"
import { DenunciarButton } from "@/components/ui/denunciar-button"

function hora(d?: Date | string | null) {
    if (!d) return ""
    return new Date(d).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })
}

/** Separador de dia da conversa: "Hoje", "Ontem" ou a data completa (serve de registro em disputa). */
function dia(d?: Date | string | null) {
    if (!d) return ""
    const data = new Date(d)
    const hoje = new Date()
    const ontem = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() - 1)
    if (data.toDateString() === hoje.toDateString()) return "Hoje"
    if (data.toDateString() === ontem.toDateString()) return "Ontem"
    return data.toLocaleDateString("pt-BR", { weekday: "short", day: "numeric", month: "long", year: "numeric" })
}

const dataHoraCompleta = (d?: Date | string | null) =>
    d ? new Date(d).toLocaleString("pt-BR", { dateStyle: "full", timeStyle: "medium" }) : undefined

export default function ConversaPage() {
    const { isLoaded, isSignedIn } = useUser()
    const { client, erro } = useStreamClient()
    const params = useParams<{ id: string }>()
    const chatId = params?.id

    const [canal, setCanal] = useState<Channel | null>(null)
    const [mensagens, setMensagens] = useState<any[]>([])
    const [texto, setTexto] = useState("")
    const [foto, setFoto] = useState<{ arquivo: File; previa: string } | null>(null)
    const fotoInput = useRef<HTMLInputElement>(null)
    const [enviando, setEnviando] = useState(false)
    const [loading, setLoading] = useState(true)
    const [erroCanal, setErroCanal] = useState<"sumiu" | "conexao" | null>(null)
    const [rodada, setRodada] = useState(0)
    const [temAntigas, setTemAntigas] = useState(false)
    const [buscandoAntigas, setBuscandoAntigas] = useState(false)
    const fimRef = useRef<HTMLDivElement>(null)
    const [bloqueado, setBloqueado] = useState(false)
    const [bloqueando, setBloqueando] = useState(false)

    useEffect(() => {
        if (!client || !chatId) return
        let vivo = true
        const ch = client.channel("messaging", chatId)

        ch.watch()
          .then(() => {
              if (!vivo) return
              setCanal(ch)
              setMensagens([...ch.state.messages])
              setTemAntigas(ch.state.messagePagination.hasPrev)
              void ch.markRead().then(atualizarContadores).catch(() => {})
              setLoading(false)
          })
          .catch((e) => {
              console.error("[Chat] erro ao abrir conversa:", e)
              if (!vivo) return
              // O Stream respondeu que não (não existe ou não é sua); sem resposta é internet
              setErroCanal([400, 403, 404].includes(e?.status) ? "sumiu" : "conexao")
              setLoading(false)
          })

        const sub = ch.on((ev) => {
            if (ev.type?.startsWith("message.")) {
                setMensagens([...ch.state.messages])
                if (ev.type === "message.new") ch.markRead().catch(() => {})
            }
        })

        return () => {
            vivo = false
            sub.unsubscribe()
        }
    }, [client, chatId, rodada])

    // Só desce quando chega mensagem no fim: carregar as antigas não pode tirar a pessoa do lugar
    const ultimaId = mensagens[mensagens.length - 1]?.id
    useEffect(() => {
        fimRef.current?.scrollIntoView({ behavior: "smooth" })
    }, [ultimaId])

    const verAntigas = async () => {
        const primeira = canal?.state.messages[0]
        if (!canal || !primeira || buscandoAntigas) return
        setBuscandoAntigas(true)
        try {
            await canal.query({ messages: { limit: 50, id_lt: primeira.id } })
            const pagina = document.documentElement
            const y = window.scrollY
            const altura = pagina.scrollHeight
            flushSync(() => {
                setMensagens([...canal.state.messages])
                setTemAntigas(canal.state.messagePagination.hasPrev)
            })
            window.scrollTo(0, y + pagina.scrollHeight - altura)
        } catch (e) {
            console.error("[Chat] erro ao buscar mensagens antigas:", e)
            toast.error("Não foi possível carregar as mensagens antigas.")
        }
        setBuscandoAntigas(false)
    }

    const meuId = client?.userID
    const outro = canal
      ? Object.values(canal.state.members).find((m) => m.user_id !== meuId)?.user
      : null
    const produto = (canal?.data as any)?.produtoTitulo as string | undefined
    const produtoId = (canal?.data as any)?.produtoId as string | undefined
    const outroId = outro?.id

    useEffect(() => {
        if (!client || !outroId) return
        client.getBlockedUsers()
          .then((r) => setBloqueado(r.blocks.some((b) => b.blocked_user_id === outroId)))
          .catch(() => {})
    }, [client, outroId])

    // Bloqueio do Stream: esconde de mim as conversas a dois com a pessoa e as mensagens dela; ela não é avisada
    const alternarBloqueio = async () => {
        if (!client || !outroId || bloqueando) return
        if (!bloqueado && !window.confirm(`Bloquear ${outro?.name ?? "esta pessoa"}? Você deixa de ver as mensagens dela. Ela não é avisada.`)) return
        setBloqueando(true)
        try {
            if (bloqueado) {
                await client.unBlockUser(outroId)
                await canal?.show().catch(() => {})
                toast.success("Desbloqueado.")
            } else {
                await client.blockUser(outroId)
                toast.success("Bloqueado. As mensagens dessa pessoa ficam escondidas para você.")
            }
            setBloqueado(!bloqueado)
        } catch (e) {
            console.error("[Chat] erro ao bloquear:", e)
            toast.error("Não foi possível. Tente de novo.")
        }
        setBloqueando(false)
    }

    // Serviço "a partir de": combinar valor e pagamento aqui é o esperado, sem alerta
    const combinadoDireto = Boolean((canal?.data as any)?.combinadoDireto)

    // Solta a prévia da memória ao trocar, enviar ou sair
    useEffect(() => () => { if (foto) URL.revokeObjectURL(foto.previa) }, [foto])

    const escolherFoto = (event: React.ChangeEvent<HTMLInputElement>) => {
        const arquivo = event.target.files?.[0]
        event.target.value = ""
        if (arquivo) setFoto({ arquivo, previa: URL.createObjectURL(arquivo) })
    }

    const enviar = async () => {
        const t = texto.trim()
        if ((!t && !foto) || !canal || enviando) return
        setEnviando(true)
        let endereco: string | null = null
        if (foto) {
            try {
                endereco = await enviarFotoDoChat(foto.arquivo)
            } catch (e) {
                console.error("[Chat] erro ao enviar foto:", e)
                toast.error(mensagemDaApi(e, "A foto não foi enviada. Confira a internet ou use uma foto JPG ou PNG."))
                setEnviando(false)
                return
            }
        }
        try {
            await canal.sendMessage({ text: t, ...(endereco && { attachments: [{ type: "image", image_url: endereco }] }) })
            setTexto("")
            setFoto(null)
            setMensagens([...canal.state.messages])
        } catch (e) {
            console.error("[Chat] erro ao enviar:", e)
            toast.error("A mensagem não foi enviada. Confira a internet e toque em enviar de novo.")
        }
        setEnviando(false)
    }

    if (!isLoaded || (isSignedIn && loading && !erro)) {
        return (
          <div className="min-h-screen bg-background grid place-items-center">
              <Loader2 className="size-6 animate-spin text-muted-foreground" />
          </div>
        )
    }

    if (!isSignedIn || erro || erroCanal) {
        return (
          <div className="min-h-screen bg-background grid place-items-center px-6 text-center">
              <div>
                  <p className="text-sm text-muted-foreground">
                      {!isSignedIn ? "Entre para ver esta conversa." : erro ?? (erroCanal === "sumiu" ? "Conversa não encontrada." : "Não deu para abrir a conversa. Confira a internet.")}
                  </p>
                  {!isSignedIn ? (
                    <Button asChild className="mt-4"><Link href={`/sign-in?redirect_url=${encodeURIComponent(`/chat/${chatId}`)}`}>Entrar</Link></Button>
                  ) : erroCanal !== "sumiu" && (
                    <Button
                      className="mt-4"
                      onClick={() => {
                          if (erro) return window.location.reload()
                          setErroCanal(null)
                          setLoading(true)
                          setRodada((r) => r + 1)
                      }}
                    >
                        Tentar de novo
                    </Button>
                  )}
                  <Link href="/chat" className="mt-4 block text-sm font-semibold text-primary">Voltar às mensagens</Link>
              </div>
          </div>
        )
    }

    const visiveis = mensagens.filter((m) => m.type !== "system")

    return (
      <div className="flex min-h-screen flex-col bg-background">
          <header className="sticky top-0 z-40 border-b border-border bg-background/95 backdrop-blur-md">
              <div>
                  <div className="mx-auto flex w-full max-w-2xl items-center gap-3 px-4 py-3">
                      <BackButton href="/chat" />
                      <img src={outro?.image || "/placeholder.svg"} alt={outro?.name ?? "Usuário"} className="size-9 rounded-full object-cover" />
                      <div className="min-w-0 flex-1">
                          {outroId
                            ? <Link href={`/perfil/${outroId}`} className="block truncate text-sm font-semibold text-foreground hover:underline">{outro?.name ?? "Conversa"}</Link>
                            : <p className="truncate text-sm font-semibold text-foreground">Conversa</p>}
                          {produto && (produtoId
                            ? <Link href={`/produtos/${produtoId}`} className="block truncate text-xs text-muted-foreground underline underline-offset-2">{produto}</Link>
                            : <p className="truncate text-xs text-muted-foreground">{produto}</p>)}
                      </div>
                      <Logo compact />
                  </div>
              </div>
          </header>

          <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-4 pb-32">
              <p className="mb-2 flex items-start gap-2 rounded-lg bg-surface-muted px-3 py-2 text-xs text-muted-foreground">
                  <ShieldAlert className="mt-0.5 size-3.5 shrink-0 text-primary" aria-hidden="true" />
                  {combinadoDireto
                    ? "Serviço combinado direto: valor e pagamento são acertados entre vocês, sem garantia do Imperium."
                    : "Pague só pelo botão Comprar do anúncio. Na retirada em mãos, entregue o código só depois de conferir o produto."}
              </p>
              {outroId && (
                <div className="mb-2 flex items-center justify-end gap-4">
                    <DenunciarButton tipo="USER" id={outroId} />
                    <button
                      type="button"
                      onClick={alternarBloqueio}
                      disabled={bloqueando}
                      className="type-caption inline-flex min-h-9 items-center gap-1.5 text-muted-foreground transition-colors hover:text-destructive disabled:opacity-50"
                    >
                        <Ban className="size-3.5" aria-hidden="true" />
                        {bloqueado ? "Desbloquear" : "Bloquear"}
                    </button>
                </div>
              )}
              {bloqueado && (
                <p role="status" className="mb-2 rounded-lg bg-surface-muted px-3 py-2 text-xs text-muted-foreground">
                    Você bloqueou {outro?.name ?? "esta pessoa"}. As mensagens novas dela não aparecem para você.
                </p>
              )}
              {temAntigas && (
                <Button variant="ghost" className="w-full" loading={buscandoAntigas} onClick={verAntigas}>Ver mensagens antigas</Button>
              )}
              {visiveis.length === 0 && (
                <p className="py-10 text-center text-sm text-muted-foreground">Nenhuma mensagem ainda. Envie a primeira!</p>
              )}

              {visiveis.map((m, i) => {
                  const minha = m.user?.id === meuId
                  const anterior = visiveis[i - 1]
                  const proxima = visiveis[i + 1]
                  const novoDia = dia(anterior?.created_at) !== dia(m.created_at)
                  const proximoDia = proxima && dia(proxima.created_at) !== dia(m.created_at)
                  // Virou o dia: a conversa recomeça um grupo, para a hora aparecer em cada dia
                  const primeiraDoGrupo = novoDia || anterior?.user?.id !== m.user?.id
                  const ultimaDoGrupo = proximoDia || proxima?.user?.id !== m.user?.id
                  const apagada = m.type === "deleted"
                  const fotos = apagada ? [] : ((m.attachments ?? []) as any[]).map((a) => fotoDoChat(a.image_url)).filter((u): u is string => u !== null)
                  const editada = !apagada && Boolean(m.message_text_updated_at)

                  return (
                    <Fragment key={m.id}>
                    {novoDia && (
                      <p className="my-4 text-center">
                          <span className="rounded-full bg-surface-muted px-3 py-1 text-[0.6875rem] font-medium text-muted-foreground first-letter:uppercase">
                              {dia(m.created_at)}
                          </span>
                      </p>
                    )}
                    <div
                      className={`flex items-end gap-2 ${minha ? "justify-end" : "justify-start"} ${primeiraDoGrupo ? "mt-3" : "mt-0.5"}`}
                    >
                        {/* avatar do outro usuário (só na última do grupo) */}
                        {!minha && (
                          <div className="size-7 shrink-0">
                              {ultimaDoGrupo && (
                                <img
                                  src={m.user?.image || outro?.image || "/placeholder.svg"}
                                  alt={m.user?.name ?? "Usuário"}
                                  className="size-7 rounded-full object-cover"
                                />
                              )}
                          </div>
                        )}

                        <div
                          className={`max-w-[75%] px-4 py-2 shadow-sm ${
                            minha
                              ? "rounded-2xl rounded-br-md bg-primary text-primary-foreground"
                              : "rounded-2xl rounded-bl-md bg-muted text-foreground"
                          }`}
                        >
                            {fotos.map((url) => (
                              <a key={url} href={url} target="_blank" rel="noopener noreferrer" className="my-1 block">
                                  <img src={url} onLoad={() => { if (!proxima) fimRef.current?.scrollIntoView() }} alt="Foto da conversa: abrir em tamanho real" className="max-h-72 min-h-24 w-auto rounded-lg" />
                              </a>
                            ))}
                            {(apagada || m.text || fotos.length === 0) && (
                              <p className={`whitespace-pre-wrap break-words text-sm ${apagada ? "italic opacity-70" : ""}`}>
                                  {apagada ? "Mensagem apagada" : m.text || "Anexo não disponível"}
                              </p>
                            )}
                            {(ultimaDoGrupo || editada) && (
                              <p className={`mt-1 text-right text-[0.6rem] ${minha ? "text-primary-foreground/70" : "text-muted-foreground"}`}>
                                  <time dateTime={new Date(m.created_at).toISOString()} title={dataHoraCompleta(m.created_at)}>
                                      {hora(m.created_at)}
                                  </time>
                                  {editada && <span title={`Editada em ${dataHoraCompleta(m.message_text_updated_at)}`}> · editada</span>}
                              </p>
                            )}
                            {!apagada && !minha && !combinadoDireto && pareceNegociacaoFora(m.text) && (
                              <p role="note" className="mt-2 flex items-start gap-1.5 border-t border-border pt-2 text-xs font-medium text-warning">
                                  <ShieldAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                                  {AVISO_PAGAMENTO_FORA}
                              </p>
                            )}
                        </div>
                    </div>
                    </Fragment>
                  )
              })}
              <div ref={fimRef} />
          </main>

          <div className="fixed bottom-0 left-0 right-0 z-30 border-t border-border bg-background px-4 py-3">
              {!combinadoDireto && pareceNegociacaoFora(texto) && (
                <p role="status" className="mx-auto mb-2 flex max-w-2xl items-start gap-1.5 text-xs font-medium text-warning">
                    <ShieldAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                    {AVISO_PAGAMENTO_FORA}
                </p>
              )}
              {foto && (
                <div className="mx-auto mb-2 flex max-w-2xl items-center gap-3">
                    <img src={foto.previa} alt="Foto escolhida" className="size-16 rounded-lg object-cover" />
                    <p className="flex-1 text-xs text-muted-foreground">{enviando ? "Enviando a foto..." : "Toque em enviar para mandar esta foto."}</p>
                    <Button type="button" variant="ghost" size="icon" aria-label="Tirar a foto" disabled={enviando} onClick={() => setFoto(null)}>
                        <X className="size-4" />
                    </Button>
                </div>
              )}
              <div className="mx-auto flex max-w-2xl items-center gap-2">
                  <input ref={fotoInput} type="file" accept="image/*" onChange={escolherFoto} className="sr-only" tabIndex={-1} aria-hidden="true" />
                  <Button type="button" variant="ghost" size="icon" className="shrink-0" aria-label="Enviar foto" disabled={enviando} onClick={() => fotoInput.current?.click()}>
                      <ImagePlus className="size-5" />
                  </Button>
                  <input
                    type="text"
                    value={texto}
                    onChange={(e) => setTexto(e.target.value)}
                    onKeyDown={(e) => {
                        if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                            e.preventDefault()
                            enviar()
                        }
                    }}
                    placeholder="Mensagem..."
                    className="min-w-0 flex-1 rounded-full border border-border bg-card px-5 py-3 text-base outline-none md:text-sm focus:border-primary/30"
                  />
                  <Button
                    onClick={enviar}
                    disabled={(!texto.trim() && !foto) || enviando}
                    aria-label="Enviar mensagem"
                    size="icon" className="shrink-0"
                  >
                      {enviando ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
                  </Button>
              </div>
          </div>
      </div>
    )
}