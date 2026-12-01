"use client"

import Link from "next/link"
import { useEffect, useState } from "react"
import { CalendarDays, Clapperboard, MapPin, Medal, ShieldCheck, Star, Trophy, type LucideIcon } from "lucide-react"

import { ProdutoGrid } from "@/components/perfil/ProdutoGrid"
import { Seguidores } from "@/components/perfil/Seguidores"
import { CartasDoPerfil } from "@/components/cartas/CartasDoPerfil"
import { Selos, type SelosDaConta } from "@/components/perfil/Selos"
import { SubscribeButton } from "@/components/videos/SubscribeButton"
import { SponsorBanners, sponsorImageUrl, type Sponsor } from "@/components/perfil/SponsorBanners"
import { DenunciarButton } from "@/components/ui/denunciar-button"
import { VideoCard } from "@/components/videos/VideoCard"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { StatusBadge } from "@/components/ui/status-badge"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { fetchUserVideos } from "@/lib/videos/api"
import type { VideoItem } from "@/lib/videos/types"
import { cn } from "@/lib/utils"
import type { ProdutoItem } from "@/services/publish/seller-products.service"
import { tournamentService, type Participacao } from "@/services/tournamentService"

export type PerfilResumo = {
    /** ID do usuário no backend (UUID). */
    id: string
    nome: string
    username?: string | null
    avatarUrl?: string | null
    bio?: string | null
    cidade?: string | null
    estado?: string | null
    nivel?: string | null
    membroDesde?: string | null
    reputacao?: number | null
    totalAvaliacoes?: number | null
    /** Verificação em duas etapas ligada. */
    contaProtegida?: boolean
    /** Congelada pelo dono ("não fui eu") até o suporte liberar. */
    congelada?: boolean
    /** Capa do perfil enviada pelo usuário (/api/files/...); sem ela, a capa padrão. */
    capaUrl?: string | null
    sponsors: Sponsor[]
} & SelosDaConta

type Atividade =
    | { status: "loading" }
    | { status: "ok"; participacoes: Participacao[]; videos: VideoItem[] }

// NOVATO não ganha selo: é o nível de todo mundo que acabou de entrar. "Verificado" (só e-mail e
// telefone) saiu: confundia com os selos de verdade (componente Selos).
const NIVEIS: Record<string, string> = {
    PREMIUM: "Premium",
}

const dataCurta = new Intl.DateTimeFormat("pt-BR", { month: "short", year: "numeric" })

function formatarData(iso?: string | null): string {
    if (!iso) return ""
    const data = new Date(iso)
    return Number.isNaN(data.getTime()) ? "" : dataCurta.format(data).replace(".", "")
}

/** Ouro, prata e bronze com as cores do tema. */
const PODIO: Record<number, { rotulo: string; classe: string }> = {
    1: { rotulo: "Campeão", classe: "bg-warning/12 text-warning" },
    2: { rotulo: "2º lugar", classe: "bg-surface-muted text-foreground" },
    3: { rotulo: "3º lugar", classe: "bg-primary/10 text-primary" },
}

export function PerfilView({
    perfil,
    produtos,
    dono = false,
    acoes,
    avatarExtra,
    capaExtra,
    aviso,
}: {
    perfil: PerfilResumo
    produtos: ProdutoItem[]
    /** true no próprio perfil: atalhos de gestão e textos na segunda pessoa. */
    dono?: boolean
    /** Botões ao lado do avatar (ex.: Editar perfil). */
    acoes?: React.ReactNode
    /** Sobreposto ao avatar (ex.: botão de trocar foto). */
    avatarExtra?: React.ReactNode
    /** Sobreposto à capa (ex.: botão de trocar capa). */
    capaExtra?: React.ReactNode
    /** Mensagem logo abaixo da bio (ex.: erro ao trocar foto). */
    aviso?: React.ReactNode
}) {
    const [atividade, setAtividade] = useState<Atividade>({ status: "loading" })
    // Visitante seguiu/deixou de seguir agora: soma no total sem buscar de novo
    const [ajusteSeguidores, setAjusteSeguidores] = useState(0)

    useEffect(() => {
        let cancelado = false
        // Cada lista falha sozinha: sem torneios ou vídeos, o perfil continua aparecendo
        void Promise.all([
            tournamentService.participacoesDe(perfil.id).catch(() => []),
            fetchUserVideos(perfil.id).then((p) => p.content).catch(() => []),
        ]).then(([participacoes, videos]) => {
            if (!cancelado) setAtividade({ status: "ok", participacoes, videos })
        })
        return () => {
            cancelado = true
        }
    }, [perfil.id])

    const participacoes = atividade.status === "ok" ? atividade.participacoes : []
    const videos = atividade.status === "ok" ? atividade.videos : []
    const podios = participacoes
        .filter((p) => p.posicao !== null && p.posicao <= 3)
        .sort((a, b) => a.posicao! - b.posicao!)
    const vitorias = podios.filter((p) => p.posicao === 1).length
    const carregando = atividade.status === "loading"

    // Só o que as abas não mostram: anúncios e vídeos já aparecem com a contagem na aba
    const numeros = [
        { rotulo: "Eventos", um: "evento", varios: "eventos", icon: Trophy, valor: participacoes.length },
        { rotulo: "Pódios", um: "pódio", varios: "pódios", icon: Medal, valor: podios.length },
        { rotulo: "Vitórias", um: "vitória", varios: "vitórias", icon: Trophy, valor: vitorias, destaque: true },
    ].filter((n) => n.valor > 0)
    const abas = [
        produtos.length > 0 && "anuncios",
        participacoes.length > 0 && "torneios",
        videos.length > 0 && "videos",
    ].filter(Boolean) as string[]

    const local = [perfil.cidade, perfil.estado].filter(Boolean).join(", ")
    const membroDesde = formatarData(perfil.membroDesde)
    const nivel = perfil.nivel ? NIVEIS[perfil.nivel] : undefined

    return (
        <>
            <section aria-label="Perfil" className="overflow-hidden rounded-2xl border border-border bg-surface">
                {/* Capa: a imagem que a pessoa subiu; sem ela, uma trilha escurecida (identidade de bike) */}
                <div className="relative h-32 overflow-hidden bg-[#111] sm:h-48">
                    {/* eslint-disable-next-line @next/next/no-img-element -- capa enviada pelo usuário ou imagem local */}
                    <img
                        src={perfil.capaUrl ? sponsorImageUrl(perfil.capaUrl) : "/images/mountain-poster.png"}
                        alt=""
                        aria-hidden="true"
                        className={cn("size-full object-cover", !perfil.capaUrl && "opacity-50")}
                    />
                    {!perfil.capaUrl && <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-black/70 to-black/10" />}
                    {capaExtra}
                </div>

                <div className="px-5 pb-6 sm:px-8">
                    <div className="relative -mt-12 size-24 shrink-0 sm:-mt-14 sm:size-28">
                        {/* eslint-disable-next-line @next/next/no-img-element -- avatar do Clerk ou do backend, domínio variável */}
                        <img
                            src={perfil.avatarUrl || "/placeholder.svg"}
                            alt=""
                            className="size-full rounded-full bg-surface-muted object-cover ring-4 ring-surface"
                        />
                        {avatarExtra}
                    </div>

                    <div className="mt-4 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                            <span className="flex min-w-0 items-center gap-1.5">
                                <h1 className="type-h1 min-w-0 truncate text-foreground">{perfil.nome}</h1>
                                <Selos selos={perfil} />
                            </span>
                            {nivel && <StatusBadge tone="info">{nivel}</StatusBadge>}
                            {perfil.contaProtegida && !perfil.congelada && (
                                <StatusBadge tone="success">
                                    <ShieldCheck className="size-3.5" aria-hidden="true" />
                                    Conta protegida
                                </StatusBadge>
                            )}
                        </div>
                        {perfil.congelada && (
                            <p role="note" className="type-body-small mt-2 rounded-lg bg-warning/10 px-3 py-2 text-foreground">
                                Esta conta está em verificação de segurança. Não feche negócio com ela até a verificação terminar.
                            </p>
                        )}
                        {perfil.username && <p className="type-body-small text-muted-foreground">@{perfil.username}</p>}

                        <ul className="type-body-small mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-muted-foreground">
                            {local && (
                                <li className="flex items-center gap-1.5">
                                    <MapPin className="size-4 shrink-0" aria-hidden="true" />
                                    {local}
                                </li>
                            )}
                            {membroDesde && (
                                <li className="flex items-center gap-1.5">
                                    <CalendarDays className="size-4 shrink-0" aria-hidden="true" />
                                    No Imperium desde {membroDesde}
                                </li>
                            )}
                            {!!perfil.totalAvaliacoes && perfil.reputacao != null && (
                                <li className="flex items-center gap-1.5">
                                    <Star className="size-4 shrink-0 fill-warning text-warning" aria-hidden="true" />
                                    {Number(perfil.reputacao).toFixed(1)} ({perfil.totalAvaliacoes} avaliações)
                                </li>
                            )}
                            {/* Números numa linha com o resto: um número sozinho não ocupa mais uma faixa inteira */}
                            {numeros.map((n) => (
                                <li key={n.rotulo} className={cn("flex items-center gap-1.5", n.destaque && "text-warning")}>
                                    <n.icon className="size-4 shrink-0" aria-hidden="true" />
                                    <span>
                                        <b className="font-semibold tabular-nums text-foreground">{n.valor}</b> {n.valor === 1 ? n.um : n.varios}
                                    </span>
                                </li>
                            ))}
                        </ul>

                        {/* key: ao trocar de perfil, as listas começam do zero */}
                        <Seguidores key={perfil.id} userId={perfil.id} dono={dono} ajuste={ajusteSeguidores} />

                        {perfil.bio && (
                            <p className="type-body mt-4 max-w-prose whitespace-pre-line text-pretty text-foreground">{perfil.bio}</p>
                        )}
                        {aviso}
                        {/* Lado a lado quando cabem; em tela estreita o segundo desce em vez de vazar do cartão */}
                        {/* Perfil de outra pessoa: Seguir (o mesmo botão dos vídeos; some no próprio perfil) */}
                        {(acoes || !dono) && (
                            <div className="mt-5 flex flex-wrap gap-2 max-sm:[&>*]:grow">
                                {acoes}
                                {!dono && (
                                    <SubscribeButton
                                        userId={perfil.id}
                                        onMudou={(seguindo) => setAjusteSeguidores((n) => n + (seguindo ? 1 : -1))}
                                    />
                                )}
                            </div>
                        )}
                        {/* Depois dos botões: Seguir fica junto do nome e dos números */}
                        <SponsorBanners sponsors={perfil.sponsors} gerenciarHref={dono ? "/configuracoes/patrocinadores" : undefined} />
                    </div>
                </div>
            </section>

            {!dono && <DenunciarButton tipo="USER" id={perfil.id} className="mt-3" />}

            <CartasDoPerfil key={`cartas-${perfil.id}`} userId={perfil.id} />

            {carregando && abas.length === 0 && <ListaCarregando />}
            {!carregando && abas.length === 0 && (
                <p className="type-body-small mt-10 text-muted-foreground">
                    {dono ? (
                        <>
                            Seu perfil ainda está vazio.{" "}
                            <Link href="/vendedor" className="font-semibold text-primary underline underline-offset-2">Anuncie</Link>,{" "}
                            <Link href="/torneios" className="font-semibold text-primary underline underline-offset-2">participe de um evento</Link> ou{" "}
                            <Link href="/videos/upload" className="font-semibold text-primary underline underline-offset-2">publique um vídeo</Link>.
                        </>
                    ) : (
                        "Ainda não há anúncios, eventos ou vídeos por aqui."
                    )}
                </p>
            )}

            {abas.length > 0 && (
            <Tabs key={abas.join()} defaultValue={abas[0]} className="mt-10">
                <TabsList className="h-auto w-full justify-start gap-6 overflow-x-auto rounded-none border-b border-border bg-transparent p-0">
                    {abas.includes("anuncios") && <Aba value="anuncios" rotulo="Anúncios" total={produtos.length} />}
                    {abas.includes("torneios") && <Aba value="torneios" rotulo="Eventos" total={participacoes.length} />}
                    {abas.includes("videos") && <Aba value="videos" rotulo="Vídeos" total={videos.length} />}
                </TabsList>

                <TabsContent value="anuncios" className="mt-6">
                    <ProdutoGrid produtos={produtos} dono={dono} />
                </TabsContent>

                <TabsContent value="torneios" className="mt-6">
                    {carregando ? (
                        <ListaCarregando />
                    ) : participacoes.length === 0 ? (
                        <Vazio
                            icon={Trophy}
                            texto={dono ? "Você ainda não participou de eventos" : "Nenhum evento por aqui ainda"}
                            acao={dono ? { href: "/torneios", rotulo: "Ver eventos abertos" } : undefined}
                        />
                    ) : (
                        <div className="flex flex-col gap-8">
                            {podios.length > 0 && (
                                <section aria-labelledby="conquistas-title">
                                    <h3 id="conquistas-title" className="type-label uppercase tracking-wider text-muted-foreground">
                                        Conquistas
                                    </h3>
                                    <ul className="mt-3 grid gap-3 sm:grid-cols-2">
                                        {podios.map((p) => (
                                            <li key={p.id}>
                                                <Link
                                                    href={`/torneios/${p.torneioId}`}
                                                    className="flex items-center gap-4 rounded-xl border border-border bg-surface p-4 transition-colors hover:border-primary/40"
                                                >
                                                    <span className={cn("grid size-12 shrink-0 place-items-center rounded-full", PODIO[p.posicao!].classe)}>
                                                        {p.posicao === 1 ? (
                                                            <Trophy className="size-6" aria-hidden="true" />
                                                        ) : (
                                                            <Medal className="size-6" aria-hidden="true" />
                                                        )}
                                                    </span>
                                                    <span className="min-w-0">
                                                        <span className="type-label block truncate text-foreground">{p.torneioNome}</span>
                                                        <span className="type-caption text-muted-foreground">
                                                            {PODIO[p.posicao!].rotulo}
                                                            {p.categoria && ` · ${p.categoria}`}
                                                        </span>
                                                    </span>
                                                </Link>
                                            </li>
                                        ))}
                                    </ul>
                                </section>
                            )}

                            <section aria-labelledby="historico-title">
                                <h3 id="historico-title" className="type-label uppercase tracking-wider text-muted-foreground">
                                    Histórico
                                </h3>
                                <ul className="mt-3 divide-y divide-border rounded-xl border border-border bg-surface">
                                    {participacoes.map((p) => (
                                        <li key={p.id}>
                                            <Link
                                                href={`/torneios/${p.torneioId}`}
                                                className="flex items-center gap-3 px-4 py-3.5 transition-colors hover:bg-surface-muted"
                                            >
                                                <Trophy className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
                                                <span className="min-w-0 flex-1">
                                                    <span className="type-label block truncate text-foreground">{p.torneioNome}</span>
                                                    <span className="type-caption text-muted-foreground">
                                                        {[p.categoria, formatarData(p.data)].filter(Boolean).join(" · ")}
                                                    </span>
                                                </span>
                                                {p.posicao !== null ? (
                                                    <span className="type-label shrink-0 tabular-nums text-foreground">{p.posicao}º</span>
                                                ) : (
                                                    <StatusBadge tone={p.finalizado ? "neutral" : "success"}>
                                                        {p.finalizado ? "Concluído" : "Inscrito"}
                                                    </StatusBadge>
                                                )}
                                            </Link>
                                        </li>
                                    ))}
                                </ul>
                            </section>
                        </div>
                    )}
                </TabsContent>

                <TabsContent value="videos" className="mt-6">
                    {carregando ? (
                        <ListaCarregando />
                    ) : videos.length === 0 ? (
                        <Vazio
                            icon={Clapperboard}
                            texto={dono ? "Você ainda não publicou vídeos" : "Nenhum vídeo publicado"}
                            acao={dono ? { href: "/videos/upload", rotulo: "Publicar vídeo" } : undefined}
                        />
                    ) : (
                        <div className="grid gap-x-4 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
                            {videos.map((video) => (
                                <VideoCard key={video.id} video={video} />
                            ))}
                        </div>
                    )}
                </TabsContent>
            </Tabs>
            )}
        </>
    )
}

function Aba({ value, rotulo, total }: { value: string; rotulo: string; total?: number }) {
    return (
        <TabsTrigger
            value={value}
            className="type-label -mb-px gap-2 rounded-none border-b-2 border-transparent px-0 pb-3 pt-1 text-muted-foreground hover:text-foreground data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:text-foreground data-[state=active]:shadow-none"
        >
            {rotulo}
            {total !== undefined && (
                <span className="type-caption rounded-full bg-surface-muted px-2 py-0.5 tabular-nums text-muted-foreground">{total}</span>
            )}
        </TabsTrigger>
    )
}

function Vazio({ icon: Icon, texto, acao }: { icon: LucideIcon; texto: string; acao?: { href: string; rotulo: string } }) {
    return (
        <div className="flex flex-col items-center py-16 text-center">
            <Icon className="size-14 text-muted-foreground/30" aria-hidden="true" />
            <p className="type-label mt-4 text-muted-foreground">{texto}</p>
            {acao && (
                <Button asChild variant="outline" className="mt-6">
                    <Link href={acao.href}>{acao.rotulo}</Link>
                </Button>
            )}
        </div>
    )
}

function ListaCarregando() {
    return (
        <div className="flex flex-col gap-3" aria-busy="true">
            {[0, 1, 2].map((i) => (
                <Skeleton key={i} className="h-16 w-full rounded-xl" />
            ))}
        </div>
    )
}

/** Esqueleto do cabeçalho enquanto o perfil carrega. */
export function PerfilViewSkeleton() {
    return (
        <div className="overflow-hidden rounded-2xl border border-border bg-surface" aria-busy="true">
            <Skeleton className="h-28 rounded-none sm:h-36" />
            <div className="px-5 pb-6 sm:px-8">
                <Skeleton className="-mt-12 size-24 rounded-full ring-4 ring-surface sm:-mt-14 sm:size-28" />
                <Skeleton className="mt-4 h-8 w-1/2" />
                <Skeleton className="mt-2 h-4 w-1/3" />
                <Skeleton className="mt-4 h-4 w-2/3" />
            </div>
        </div>
    )
}
