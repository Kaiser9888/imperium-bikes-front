// app/videos/watch/[id]/page.tsx
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useAuth } from "@clerk/nextjs";
import { Radio, Trophy } from "lucide-react";
import { toast } from "sonner";
import { buscarVideo, fetchRelated, fetchUserVideos, fetchVideo, playbackIdFrom, likeVideo, dislikeVideo } from "@/lib/videos/api";
import { timeAgo, visualizacoes } from "@/lib/videos/format";
import { PESO, registrarInteresse } from "@/lib/videos/gosto";
import type { VideoItem } from "@/lib/videos/types";
import { VideoPlayer } from "@/components/videos/VideoPlayer";
import { YouTubePlayer } from "@/components/videos/YouTubePlayer";
import { VideoActions } from "@/components/videos/VideoActions";
import { DenunciarButton } from "@/components/ui/denunciar-button";
import { VideoComments } from "@/components/videos/VideoComments";
import { VideoSidebar } from "@/components/videos/VideoSidebar";
import { VideoAvatar } from "@/components/videos/VideoAvatar";
import { VideoDescription } from "@/components/videos/VideoDescription";
import { SubscribeButton } from "@/components/videos/SubscribeButton";
import { BotaoBaixar } from "@/components/videos/BaixarVideo";
import { Loader } from "@/components/ui/loader";
import { useUserSync } from "@/lib/UserSyncContext";

interface Reaction {
    liked: boolean;
    disliked: boolean;
    likesCount: number;
    dislikesCount: number;
}

/** Dados guardados junto com o id: trocar de vídeo já vira "carregando" sem setState no efeito. */
interface Loaded {
    id: string;
    video: VideoItem | null;
    /** Não deu para carregar (rede, servidor acordando): não é "não encontrado" */
    falhou?: boolean;
}

function reactionOf(video: VideoItem | null): Reaction {
    return {
        liked: video?.liked ?? false,
        disliked: video?.disliked ?? false,
        likesCount: video?.likesCount ?? 0,
        dislikesCount: video?.dislikesCount ?? 0,
    };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const dataCompleta = (iso: string) => new Date(iso).toLocaleDateString("pt-BR", { day: "numeric", month: "long", year: "numeric" });

export default function WatchPage() {
    const { id } = useParams<{ id: string }>();
    const { getToken, isLoaded, isSignedIn } = useAuth();
    const { backendUserId } = useUserSync();
    const reagindo = useRef(false);
    const router = useRouter();

    const [loaded, setLoaded] = useState<Loaded | null>(null);
    const [related, setRelated] = useState<VideoItem[]>([]);
    const [reaction, setReaction] = useState<Reaction>(reactionOf(null));
    const [showMore, setShowMore] = useState(false);
    const [totalComentarios, setTotalComentarios] = useState<number | null>(null);
    const [tentativa, setTentativa] = useState(0);
    const idInvalido = !UUID.test(id ?? "");

    // Com token: liked/disliked de quem está vendo e acesso aos próprios vídeos privados
    useEffect(() => {
        if (!isLoaded || idInvalido) return;
        let cancelled = false;
        const relacionados = fetchRelated(id);
        (async () => {
            const token = await getToken().catch(() => null);
            const busca = await buscarVideo(id, token);
            if (cancelled) return;
            const data = "video" in busca ? busca.video : null;
            setLoaded({ id, video: data, falhou: "falhou" in busca });
            setReaction(reactionOf(data));
            // Aprende o gosto: assistir pesa nas hashtags deste vídeo
            if (data) registrarInteresse(data.hashtags ?? [], PESO.assistiu);
            // Sem relacionados: mostra os outros vídeos do mesmo criador
            let lista = await relacionados;
            if (lista.length === 0 && data?.userId) {
                lista = (await fetchUserVideos(data.userId).catch(() => null))?.content.filter((v) => v.id !== id) ?? [];
            }
            if (!cancelled) setRelated(lista);
        })();
        return () => {
            cancelled = true;
        };
    }, [id, isLoaded, getToken, idInvalido, tentativa]);

    const video = loaded?.id === id ? loaded.video : null;
    const loading = !idInvalido && loaded?.id !== id;

    // Vídeo processando ou live aguardando o encoder: consulta de novo a cada 5s
    const waiting = video?.status === "PROCESSING" || (video?.isLive && !video.isLiveNow && video.status === "READY");
    useEffect(() => {
        if (!waiting) return;
        // Uma consulta por vez (servidor lento não empilha chamadas) e nada grava depois de sair do vídeo
        let ativo = true;
        let timer: ReturnType<typeof setTimeout>;
        const consultar = async () => {
            const token = await getToken().catch(() => null);
            const data = await fetchVideo(id, token);
            if (!ativo) return;
            if (data) setLoaded({ id, video: data });
            timer = setTimeout(consultar, 5000);
        };
        timer = setTimeout(consultar, 5000);
        return () => {
            ativo = false;
            clearTimeout(timer);
        };
    }, [id, waiting, getToken]);

    const aoContarComentarios = useCallback((total: number) => setTotalComentarios(total), []);

    async function toggle(kind: "like" | "dislike") {
        if (!video) return;
        if (!isSignedIn) {
            toast("Entre para reagir aos vídeos", {
                action: { label: "Entrar", onClick: () => router.push(`/sign-in?redirect_url=${encodeURIComponent(`/videos/watch/${video.id}`)}`) },
            });
            return;
        }
        // Dois toques rápidos mandavam dois pedidos e o total ficava errado
        if (reagindo.current) return;
        reagindo.current = true;
        const previous = reaction;
        const isLike = kind === "like";
        const wasOn = isLike ? previous.liked : previous.disliked;
        const otherOn = isLike ? previous.disliked : previous.liked;
        if (isLike && !wasOn) registrarInteresse(video.hashtags ?? [], PESO.curtiu);

        // Otimista: atualiza já e corrige com a resposta do servidor
        setReaction({
            liked: isLike ? !wasOn : false,
            disliked: isLike ? false : !wasOn,
            likesCount: previous.likesCount + (isLike ? (wasOn ? -1 : 1) : otherOn ? -1 : 0),
            dislikesCount: previous.dislikesCount + (isLike ? (otherOn ? -1 : 0) : wasOn ? -1 : 1),
        });

        let result: Awaited<ReturnType<typeof likeVideo>> = null;
        try {
            const token = await getToken();
            result = token ? await (isLike ? likeVideo : dislikeVideo)(video.id, token) : null;
        } catch {
            result = null;
        } finally {
            reagindo.current = false;
        }
        if (!result) {
            setReaction(previous);
            toast.error("Não foi possível registrar sua reação.");
            return;
        }
        setReaction({
            liked: result.liked,
            disliked: result.disliked,
            likesCount: result.likesCount,
            dislikesCount: result.dislikesCount,
        });
    }

    if (loading) {
        return (
          <div className="mx-auto max-w-7xl animate-pulse px-4 py-6 sm:px-6 lg:px-8">
              <div className="aspect-video w-full rounded-xl bg-card" />
              <div className="mt-4 h-6 w-2/3 rounded bg-card" />
              <div className="mt-4 flex items-center gap-3">
                  <div className="size-10 rounded-full bg-card" />
                  <div className="h-4 w-40 rounded bg-card" />
              </div>
          </div>
        );
    }

    if (!video && loaded?.falhou) {
        return (
          <div className="flex flex-col items-center gap-4 px-6 py-20 text-center">
              <p className="text-muted-foreground">Não foi possível carregar o vídeo.</p>
              <button
                type="button"
                onClick={() => {
                    setLoaded(null);
                    setTentativa((n) => n + 1);
                }}
                className="type-button inline-flex h-10 items-center rounded-lg border border-border px-5 transition-colors hover:bg-accent"
              >
                  Tentar de novo
              </button>
          </div>
        );
    }

    if (!video) {
        return (
          <div className="flex flex-col items-center gap-4 px-6 py-20 text-center text-muted-foreground">
              <p>Este vídeo não existe mais ou é privado.</p>
              <Link href="/videos" className="type-button inline-flex h-10 items-center rounded-lg border border-border px-5 text-foreground transition-colors hover:bg-accent">
                  Ver outros vídeos
              </Link>
          </div>
        );
    }

    const liveWaiting = video.isLive && !video.isLiveNow;
    const souDono = !!backendUserId && backendUserId === video.userId;
    const temDescricao = Boolean(video.description?.trim()) || (video.hashtags?.length ?? 0) > 0;
    const textoDescricao = `${video.description ?? ""} ${(video.hashtags ?? []).map((h) => `#${h}`).join(" ")}`;
    const descricaoLonga = textoDescricao.length > 140 || textoDescricao.split("\n").length > 3;

    const actions = (
      <VideoActions
        videoId={video.id}
        liked={reaction.liked}
        disliked={reaction.disliked}
        likesCount={reaction.likesCount}
        dislikesCount={reaction.dislikesCount}
        onToggleLike={() => void toggle("like")}
        onToggleDislike={() => void toggle("dislike")}
      >
          {video.downloadPermitido && <BotaoBaixar videoId={video.id} />}
      </VideoActions>
    );

    return (
      <div className="mx-auto max-w-7xl px-0 sm:px-6 lg:px-8 lg:py-8">
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-8">
              <div className="min-w-0">
                  <div className="relative overflow-hidden sm:rounded-xl">
                      {video.status === "PROCESSING" || video.status === "FAILED" || liveWaiting ? (
                          <div role="status" className="flex aspect-video w-full flex-col items-center justify-center gap-3 bg-surface-muted px-6 text-center">
                              {video.status === "PROCESSING" && <Loader label="Processando vídeo" />}
                              {liveWaiting && <Radio className="size-8 text-primary" aria-hidden="true" />}
                              <p className="type-body-small text-muted-foreground">
                                  {video.status === "PROCESSING"
                                      ? "Processando o vídeo. Ele aparece aqui assim que ficar pronto."
                                      : liveWaiting
                                        ? "A transmissão ainda não começou."
                                        : souDono
                                          ? "Não foi possível processar este vídeo. Envie o arquivo novamente."
                                          : "Este vídeo não está disponível."}
                              </p>
                          </div>
                      ) : video.platform === "YOUTUBE" && video.videoUrl ? (
                          <YouTubePlayer embedUrl={video.videoUrl} title={video.title} autoplay={video.isLiveNow} />
                      ) : (
                          <VideoPlayer
                            videoId={video.id}
                            playbackId={playbackIdFrom(video.videoUrl)}
                            title={video.title}
                            poster={video.thumbnailUrl || undefined}
                            live={video.isLiveNow}
                          />
                      )}
                      {video.isLiveNow && (
                        <span className="pointer-events-none absolute left-3 top-3 inline-flex items-center gap-1.5 rounded bg-brand px-2 py-0.5 text-[0.6875rem] font-bold uppercase tracking-widest text-white">
                            <span className="size-1.5 rounded-full bg-white" aria-hidden="true" />
                            Ao vivo
                        </span>
                      )}
                  </div>

                  <div className="px-4 sm:px-0">
                      {/* Hashtags ficam só na descrição */}
                      <h1 className="type-h2 mt-4 break-words text-foreground">{video.title}</h1>
                      {/* Denunciar discreto na linha dos números: na fileira de botões ficava cortado */}
                      <div className="flex items-center justify-between gap-3">
                          <p className="type-caption text-muted-foreground">
                              {video.isLiveNow ? "Ao vivo" : visualizacoes(video.viewCount)} ·{" "}
                              <time dateTime={video.createdAt} title={dataCompleta(video.createdAt)}>{timeAgo(video.createdAt)}</time>
                          </p>
                          <DenunciarButton tipo="VIDEO" id={video.id} className="shrink-0" />
                      </div>
                      {video.tournamentId && (
                        <Link
                          href={`/torneios/${video.tournamentId}`}
                          className="type-label mt-2 inline-flex max-w-full items-center gap-1.5 rounded-full border border-border px-3 py-1 text-foreground transition-colors hover:border-primary/50 hover:text-primary"
                        >
                            <Trophy className="size-3.5 shrink-0 text-primary" aria-hidden="true" />
                            <span className="truncate">{video.tournamentName || "Ver o evento"}</span>
                        </Link>
                      )}

                      {/* Canal + ações */}
                      <div className="mt-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                          <div className="flex min-w-0 items-center gap-3">
                              {/* Sem id do canal (conta removida) não há para onde ir: nada de link "#" que sobe a página */}
                              {video.userId ? (
                                <Link href={`/perfil/${video.userId}`} className="flex min-w-0 items-center gap-3 hover:text-primary">
                                    <VideoAvatar name={video.userName} url={video.userAvatarUrl} className="size-11 shrink-0" />
                                    <span className="type-label truncate text-foreground">{video.userName}</span>
                                </Link>
                              ) : (
                                <span className="flex min-w-0 items-center gap-3">
                                    <VideoAvatar name={video.userName} url={video.userAvatarUrl} className="size-11 shrink-0" />
                                    <span className="type-label truncate text-foreground">{video.userName}</span>
                                </span>
                              )}
                              <SubscribeButton userId={video.userId} showCount className="ml-auto lg:ml-4" />
                          </div>
                          {actions}
                      </div>

                      {liveWaiting && souDono && (
                        <p className="type-body-small mt-4 rounded-xl border border-border bg-surface px-4 py-3 text-muted-foreground">
                            Os dados da transmissão estão em{" "}
                            <Link href={`/videos/live?id=${video.id}`} className="font-medium text-primary hover:underline">
                                Fazer live
                            </Link>
                            .
                        </p>
                      )}

                      {temDescricao && (
                        <section aria-label="Sobre o vídeo" className="mt-4 rounded-xl bg-surface p-3">
                            <div>
                                <div className={showMore ? "" : "line-clamp-3"}>
                                    <VideoDescription description={video.description || " "} hashtags={video.hashtags} />
                                </div>
                                {/* Só quando a descrição passa das 3 linhas: em texto curto o botão não abria nada */}
                                {descricaoLonga && (
                                  <button
                                    type="button"
                                    onClick={() => setShowMore((v) => !v)}
                                    aria-expanded={showMore}
                                    className="type-label mt-1 inline-flex min-h-10 cursor-pointer items-center text-primary hover:underline"
                                  >
                                      {showMore ? "Mostrar menos" : "Ler mais"}
                                  </button>
                                )}
                            </div>
                        </section>
                      )}

                      {/* Comentários */}
                      <section aria-labelledby="comentarios-title" className="mt-8">
                          <h2 id="comentarios-title" className="type-h3 mb-4 flex items-center gap-2 text-foreground">
                              Comentários
                              <span className="type-body-small text-muted-foreground tabular-nums">
                                  {totalComentarios ?? video.commentsCount}
                              </span>
                          </h2>
                          <VideoComments
                            videoId={video.id}
                            initialCount={video.commentsCount}
                            creatorId={video.userId}
                            onCountChange={aoContarComentarios}
                          />
                      </section>
                  </div>
              </div>

              <div className="px-4 pb-10 sm:px-0">
                  <VideoSidebar videos={related} />
              </div>
          </div>
      </div>
    );
}
