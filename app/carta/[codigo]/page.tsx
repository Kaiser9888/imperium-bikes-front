"use client"

import axios from "axios"
import Link from "next/link"
import { useParams } from "next/navigation"
import { useCallback, useEffect, useRef, useState } from "react"
import { useAuth } from "@clerk/nextjs"
import { BadgeCheck, Clock, ImagePlus, PenLine, Signature } from "lucide-react"
import { toast } from "sonner"

import { CartaPodio } from "@/components/cartas/CartaPodio"
import { AppShell } from "@/components/layout/app-shell"
import { Button } from "@/components/ui/button"
import { DenunciarButton } from "@/components/ui/denunciar-button"
import { ErrorState } from "@/components/ui/error-state"
import { Input } from "@/components/ui/input"
import { Loader } from "@/components/ui/loader"
import { cartasApi, numeroDaCarta, type Carta } from "@/lib/cartas"
import { compactarImagem } from "@/lib/imagem"
import { mensagemDaApi } from "@/services/tournamentService"

const dataBR = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "long", year: "numeric" }) : "")

/**
 * Conferência da carta do pódio (o QR do verso abre aqui). Qualquer pessoa vê se a carta é
 * verdadeira; o dono ajusta nome e foto uma vez; quem correu sem conta pede a carta guardada.
 */
export default function CartaPage() {
    const { codigo } = useParams<{ codigo: string }>()
    const { isSignedIn, isLoaded } = useAuth()
    const [carta, setCarta] = useState<Carta | null>(null)
    // "nao-existe" = o código não é de carta nenhuma; "erro" = servidor fora/lento (não dizer que a carta é falsa)
    const [falhou, setFalhou] = useState<false | "nao-existe" | "erro">(false)
    const [ocupado, setOcupado] = useState(false)
    const [novoNome, setNovoNome] = useState("")
    const fotoInput = useRef<HTMLInputElement>(null)

    const carregar = useCallback(async () => {
        setFalhou(false)
        try {
            setCarta(await cartasApi.ver(codigo))
        } catch (cause) {
            setFalhou(axios.isAxiosError(cause) && cause.response?.status === 404 ? "nao-existe" : "erro")
        }
    }, [codigo])

    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- carga inicial (de novo quando o login termina)
        if (isLoaded) void carregar()
    }, [isLoaded, isSignedIn, carregar])

    async function acao(fazer: () => Promise<Carta>, ok: string) {
        setOcupado(true)
        try {
            setCarta(await fazer())
            toast.success(ok)
        } catch (cause) {
            toast.error(mensagemDaApi(cause, "Não foi possível concluir."))
        } finally {
            setOcupado(false)
        }
    }

    async function trocarFoto(arquivo: File | undefined) {
        if (!arquivo || !carta) return
        await acao(async () => {
            const dataUrl = await compactarImagem(arquivo, 1400, 900 * 1024)
            const blob = await (await fetch(dataUrl)).blob()
            const url = await cartasApi.subirImagem(blob, "carta.jpg")
            return cartasApi.trocarFoto(carta.codigo, url)
        }, "Foto da carta trocada")
    }

    if (falhou) {
        return (
            <AppShell busca={false}>
                {falhou === "nao-existe" ? (
                    <ErrorState title="Carta não encontrada" description="Confira o código. Cartas verdadeiras do Imperium têm o formato IMP26-0014." />
                ) : (
                    <ErrorState
                        title="Não deu para conferir agora"
                        description="Nosso servidor está ocupado ou demorou para responder. Isso não quer dizer que a carta é falsa."
                        onRetry={() => {
                            setFalhou(false)
                            void carregar()
                        }}
                    />
                )}
            </AppShell>
        )
    }
    if (!carta) {
        return (
            <AppShell busca={false}>
                <Loader className="py-24" />
            </AppShell>
        )
    }

    const verdadeira = carta.status !== "EXPIRADA"

    return (
        <AppShell busca={false}>
            <main className="mx-auto grid w-full max-w-5xl gap-10 px-4 pb-20 pt-6 sm:px-6 lg:grid-cols-[minmax(0,320px)_minmax(0,1fr)] lg:pt-12">
                <div className="mx-auto w-full max-w-[320px]">
                    <CartaPodio carta={carta} />
                    <p className="type-caption mt-3 text-center text-muted-foreground">Toque na carta para ver o verso</p>
                </div>

                <section className="flex min-w-0 flex-col gap-6">
                    <div>
                        <p className="type-caption font-semibold uppercase tracking-[0.2em] text-muted-foreground">Carta do pódio · Temporada {carta.temporada}</p>
                        <h1 className="type-h1 mt-1 text-foreground">{carta.nome}</h1>
                        <p className="type-body mt-1 text-muted-foreground">
                            {carta.lugar}º lugar · {carta.categoria} ·{" "}
                            <Link href={`/torneios/${carta.evento.id}`} className="text-foreground underline underline-offset-2">
                                {carta.evento.nome}
                            </Link>
                        </p>
                    </div>

                    {verdadeira ? (
                        <div className="flex items-start gap-3 rounded-xl border border-success/40 bg-success/10 p-4">
                            <BadgeCheck className="mt-0.5 size-5 shrink-0 text-success" aria-hidden="true" />
                            <div>
                                <p className="type-label text-foreground">Carta verdadeira, emitida pelo Imperium</p>
                                <p className="type-body-small mt-0.5 text-muted-foreground">
                                    Nº {numeroDaCarta(carta.numero)} da temporada {carta.temporada} · código <span className="font-mono">{carta.codigo}</span>
                                    {carta.oficial && " · Edição Oficial"}
                                </p>
                            </div>
                        </div>
                    ) : (
                        <div className="rounded-xl border border-border bg-surface p-4">
                            <p className="type-label text-foreground">Carta não resgatada</p>
                            <p className="type-body-small mt-0.5 text-muted-foreground">Ninguém pediu esta carta nos 30 dias. O número ficou guardado e não vai para outra pessoa.</p>
                        </div>
                    )}

                    {carta.status === "EMITIDA" && carta.donoId && (
                        <Button asChild variant="outline" className="self-start">
                            <Link href={`/perfil/${carta.donoId}`}>Ver o perfil de {carta.nome.split(" ")[0]}</Link>
                        </Button>
                    )}

                    {/* Carta guardada: o atleta correu sem conta no site */}
                    {carta.status === "RESERVADA" && (
                        <div className="rounded-xl border border-border bg-surface p-4">
                            <p className="type-label flex items-center gap-2 text-foreground">
                                <Clock className="size-4" aria-hidden="true" />
                                Guardada até {dataBR(carta.reservadaAte)}
                            </p>
                            <p className="type-body-small mt-1 text-muted-foreground">
                                {carta.nome} correu esta prova sem conta no Imperium. Se é você, peça a carta: o organizador confirma que é a mesma pessoa.
                            </p>
                            {carta.souOrganizador && carta.pedidoNome ? (
                                <div className="mt-3 flex flex-col gap-2">
                                    <p className="type-body-small text-foreground">
                                        <strong>{carta.pedidoNome}</strong> pediu esta carta. É a mesma pessoa que correu?
                                    </p>
                                    <div className="flex gap-2">
                                        <Button size="sm" loading={ocupado} onClick={() => acao(() => cartasApi.decidir(carta.codigo, true), "Carta entregue")}>
                                            Sim, entregar
                                        </Button>
                                        <Button size="sm" variant="outline" disabled={ocupado} onClick={() => acao(() => cartasApi.decidir(carta.codigo, false), "Pedido recusado")}>
                                            Não é
                                        </Button>
                                    </div>
                                </div>
                            ) : carta.pedidoMeu ? (
                                <p className="type-body-small mt-3 text-foreground">Pedido enviado. Avisamos pelo sino quando o organizador confirmar.</p>
                            ) : carta.souOrganizador ? (
                                <p className="type-body-small mt-3 text-muted-foreground">Ninguém pediu esta carta ainda.</p>
                            ) : isSignedIn ? (
                                <Button size="sm" className="mt-3" loading={ocupado} onClick={() => acao(() => cartasApi.pedir(carta.codigo), "Pedido enviado ao organizador")}>
                                    Esta carta é minha
                                </Button>
                            ) : (
                                <Button asChild size="sm" className="mt-3">
                                    <Link href={`/sign-in?redirect_url=${encodeURIComponent(`/carta/${carta.codigo}`)}`}>Entrar para pedir a carta</Link>
                                </Button>
                            )}
                        </div>
                    )}

                    {/* Dono: nome e foto trocam uma vez cada, nos primeiros 30 dias */}
                    {carta.souDono && (
                        <div className="flex flex-col gap-4 rounded-xl border border-border bg-surface p-4">
                            <p className="type-label text-foreground">Sua carta</p>
                            {!carta.assinaturaUrl && (
                                <Link href="/configuracoes/assinatura" className="type-body-small flex items-center gap-2 text-foreground underline underline-offset-2">
                                    <Signature className="size-4" aria-hidden="true" />
                                    Cadastrar sua assinatura (vai em todas as suas cartas)
                                </Link>
                            )}
                            {carta.podeTrocarNome ? (
                                <form
                                    className="flex flex-col gap-2"
                                    onSubmit={(e) => {
                                        e.preventDefault()
                                        if (novoNome.trim().length >= 2) void acao(() => cartasApi.trocarNome(carta.codigo, novoNome.trim()), "Nome da carta trocado")
                                    }}
                                >
                                    <label htmlFor="nome-carta" className="type-body-small flex items-center gap-2 text-foreground">
                                        <PenLine className="size-4" aria-hidden="true" />
                                        Nome na carta (dá para trocar uma vez só)
                                    </label>
                                    <div className="flex gap-2">
                                        <Input id="nome-carta" maxLength={60} placeholder={carta.nome} value={novoNome} onChange={(e) => setNovoNome(e.target.value)} />
                                        <Button type="submit" variant="outline" loading={ocupado} disabled={novoNome.trim().length < 2}>
                                            Trocar
                                        </Button>
                                    </div>
                                </form>
                            ) : (
                                <p className="type-caption text-muted-foreground">O nome da carta já foi definido.</p>
                            )}
                            {carta.podeTrocarFoto ? (
                                <div>
                                    <Button variant="outline" size="sm" loading={ocupado} onClick={() => fotoInput.current?.click()}>
                                        <ImagePlus aria-hidden="true" />
                                        Trocar a foto da carta (uma vez só)
                                    </Button>
                                    <p className="type-caption mt-1.5 text-muted-foreground">Use uma foto sua de perto, nítida, com a bike. Fica em preto e branco na carta.</p>
                                    <input ref={fotoInput} type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" tabIndex={-1} aria-hidden="true" onChange={(e) => void trocarFoto(e.target.files?.[0])} />
                                </div>
                            ) : (
                                <p className="type-caption text-muted-foreground">A foto da carta já foi definida.</p>
                            )}
                        </div>
                    )}

                    {!carta.souDono && carta.status === "EMITIDA" && <DenunciarButton tipo="CARTA" id={carta.id} className="self-start" />}
                </section>
            </main>
        </AppShell>
    )
}
