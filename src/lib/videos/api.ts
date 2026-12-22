import type {
    CanalStats,
    FeedOrder,
    LiveCredentials,
    ReactionResponse,
    VideoItem,
    VideoPage,
} from "./types";
import { API_BASE_URL } from "@/lib/api-config";
import { fetchRenovando } from "@/lib/fetch-renovando";

export const API_URL = API_BASE_URL;

export const PAGE_SIZE = 12;

// O servidor grátis do Render leva de 30 a 85 s para acordar: com 8 s tudo falhava (e curtir/apagar podia dar certo mostrando erro)
const TIMEOUT_MS = 30_000;

/* ================================================================
 * HELPERS
 * ================================================================ */

function authHeaders(token?: string | null): Record<string, string> {
    return token ? { Authorization: `Bearer ${token}` } : {};
}

/** Lê a mensagem de erro do backend ({ message }) quando houver. */
async function errorFrom(res: Response): Promise<Error> {
    try {
        const body = await res.json();
        const message = body?.message || body?.details || body?.error;
        if (typeof message === "string" && message) return new Error(message);
    } catch {
        // corpo vazio ou não-JSON
    }
    return new Error(`Algo deu errado (erro ${res.status}). Tente de novo.`);
}

async function getJson<T>(path: string, token?: string | null): Promise<T> {
    const pedir = (ms: number) => fetchRenovando(`${API_URL}${path}`, {
        headers: { Accept: "application/json", ...authHeaders(token) },
        signal: AbortSignal.timeout(ms),
        cache: "no-store",
    });
    let res: Response;
    try {
        res = await pedir(TIMEOUT_MS);
    } catch (erro) {
        // Leitura sem efeito colateral: servidor acordando ou rede oscilando ganha mais uma chance, mais longa
        if (erro instanceof Error && erro.name === "AbortError") throw erro; // cancelado de propósito
        res = await pedir(60_000);
    }
    if (!res.ok) throw await errorFrom(res);
    return (await res.json()) as T;
}

function normalizeVideoUrl(videoUrl?: string | null): string | undefined {
    const value = videoUrl?.trim();
    return value || undefined;
}

/**
 * Extrai o playback ID do Mux. Aceita URL completa, "ABC123" ou "ABC123.m3u8"
 * (e protege contra "ABC123.m3u8.m3u8").
 */
export function playbackIdFrom(videoUrl?: string | null): string {
    let value = videoUrl?.trim() ?? "";
    if (!value) return "";

    value = value.split("?")[0] ?? value;
    value = value.split("#")[0] ?? value;

    if (value.startsWith("http://") || value.startsWith("https://")) {
        try {
            value = new URL(value).pathname.split("/").filter(Boolean).pop() ?? "";
        } catch {
            // não é URL válida: trata como playback ID
        }
    }

    return value.replace(/(?:\.m3u8)+$/i, "").replace(/^\/+|\/+$/g, "");
}

/** URL Mux limpa: nunca gera .m3u8.m3u8. */
export function muxPlaybackUrl(videoUrl?: string | null): string {
    const playbackId = playbackIdFrom(videoUrl);
    return playbackId ? `https://stream.mux.com/${encodeURIComponent(playbackId)}.m3u8` : "";
}

export const getMuxVideoUrl = muxPlaybackUrl;

/** O backend é a fonte da verdade; aqui só preenchemos valores ausentes. */
function normalizeVideo(video: VideoItem): VideoItem {
    return {
        ...video,
        videoUrl: normalizeVideoUrl(video.videoUrl),
        // Capa enviada pelo criador volta relativa (/api/files/...)
        thumbnailUrl: video.thumbnailUrl?.startsWith("/api/files/") ? `${API_URL}${video.thumbnailUrl}` : video.thumbnailUrl ?? "",
        formattedDuration: video.formattedDuration ?? "",
        description: video.description ?? undefined,
        likesCount: video.likesCount ?? 0,
        commentsCount: video.commentsCount ?? 0,
        dislikesCount: video.dislikesCount ?? 0,
        viewCount: video.viewCount ?? 0,
        userAvatarUrl: video.userAvatarUrl ?? undefined,
        hashtags: video.hashtags ?? [],
        isShort: video.isShort ?? false,
        isLive: video.isLive ?? false,
        isLiveNow: video.isLiveNow ?? false,
    };
}

function normalizePage(data: VideoPage): VideoPage {
    if (!data || !Array.isArray(data.content)) throw new Error("Resposta inválida da API");
    return { content: data.content.map(normalizeVideo), last: data.last ?? true };
}

/* ================================================================
 * LISTAGENS
 * ================================================================ */

export interface FeedOptions {
    order?: FeedOrder;
    /** Com token, cada vídeo já vem com liked/disliked de quem está vendo. */
    token?: string | null;
}

/** Feed paginado. Propaga o erro para a tela mostrar o estado de falha. */
export async function fetchVideoPage(
    page: number,
    isShort = false,
    { order = "recent", token }: FeedOptions = {}
): Promise<VideoPage> {
    const params = new URLSearchParams({
        page: String(page),
        size: String(PAGE_SIZE),
        isShort: String(isShort),
        order,
    });
    return normalizePage(await getJson<VideoPage>(`/api/videos?${params}`, token));
}

/** Busca no servidor (título, descrição e nome do criador), não só no que já foi carregado. */
export async function searchVideos(query: string, page: number, token?: string | null): Promise<VideoPage> {
    const q = query.trim();
    if (!q) return { content: [], last: true };
    const params = new URLSearchParams({ query: q, page: String(page), size: String(PAGE_SIZE) });
    return normalizePage(await getJson<VideoPage>(`/api/videos/search?${params}`, token));
}

export async function fetchVideosByHashtag(tag: string, page: number): Promise<VideoPage> {
    const cleanTag = tag.trim().replace(/^#/, "");
    if (!cleanTag) return { content: [], last: true };
    const params = new URLSearchParams({ page: String(page), size: String(PAGE_SIZE) });
    return normalizePage(
        await getJson<VideoPage>(`/api/videos/hashtag/${encodeURIComponent(cleanTag)}?${params}`)
    );
}

/** Hashtags que existem nos vídeos públicos, da mais usada para a menos. Falha silenciosa: sem categorias extras. */
export async function fetchPopularHashtags(limit = 30): Promise<{ tag: string; count: number }[]> {
    try {
        const data = await getJson<{ tag: string; count: number }[]>(`/api/videos/hashtags?limit=${limit}`);
        return Array.isArray(data) ? data.filter((h) => typeof h?.tag === "string" && h.count > 0) : [];
    } catch {
        return [];
    }
}

/** Lives no ar agora. Falha silenciosa: a faixa "Ao vivo" só mostra "nenhuma live". */
export async function fetchLiveVideos(): Promise<VideoItem[]> {
    try {
        const data = await getJson<VideoPage>("/api/videos/live?size=8");
        return Array.isArray(data?.content) ? data.content.map(normalizeVideo) : [];
    } catch {
        return [];
    }
}

/** Vídeos marcados com o evento, para a página dele. */
export async function fetchTournamentVideos(tournamentId: string, page = 0): Promise<VideoPage> {
    const params = new URLSearchParams({ page: String(page), size: "12" });
    return normalizePage(
        await getJson<VideoPage>(`/api/videos/tournament/${encodeURIComponent(tournamentId)}?${params}`)
    );
}

/** Todos os vídeos de quem está logado, em qualquer estado (Central de Vídeos e Perfil). */
export async function fetchMyVideos(token: string, page: number): Promise<VideoPage> {
    const params = new URLSearchParams({ page: String(page), size: String(PAGE_SIZE) });
    return normalizePage(await getJson<VideoPage>(`/api/videos/my-videos?${params}`, token));
}

/** Vídeos publicados de um usuário (perfil público). */
export async function fetchUserVideos(userId: string, page = 0): Promise<VideoPage> {
    const params = new URLSearchParams({ page: String(page), size: "24" });
    return normalizePage(await getJson<VideoPage>(`/api/videos/user/${encodeURIComponent(userId)}?${params}`));
}

/* ================================================================
 * UM VÍDEO
 * ================================================================ */

/** Com token, vem com liked/disliked e o dono vê os próprios vídeos privados. */
export async function fetchVideo(id: string, token?: string | null): Promise<VideoItem | null> {
    if (!id) return null;
    try {
        return normalizeVideo(await getJson<VideoItem>(`/api/videos/${encodeURIComponent(id)}`, token));
    } catch {
        return null;
    }
}

/**
 * Para a página do vídeo: separa "não existe" de "não deu para carregar". O servidor gratuito leva
 * até ~50 s para acordar; com o limite curto de sempre, um link aberto de manhã virava "não encontrado".
 */
export type BuscaVideo = { video: VideoItem } | { naoExiste: true } | { falhou: true };

export async function buscarVideo(id: string, token?: string | null): Promise<BuscaVideo> {
    try {
        const res = await fetchRenovando(`${API_URL}/api/videos/${encodeURIComponent(id)}`, {
            headers: { Accept: "application/json", ...authHeaders(token) },
            signal: AbortSignal.timeout(60_000),
            cache: "no-store",
        });
        if (res.status === 404 || res.status === 400 || res.status === 403) return { naoExiste: true };
        if (!res.ok) return { falhou: true };
        return { video: normalizeVideo((await res.json()) as VideoItem) };
    } catch {
        return { falhou: true };
    }
}

/** Mesmo autor primeiro, depois os mais recentes do mesmo formato. */
export async function fetchRelated(id: string): Promise<VideoItem[]> {
    try {
        const list = await getJson<VideoItem[]>(`/api/videos/${encodeURIComponent(id)}/related?limit=8`);
        return Array.isArray(list) ? list.map(normalizeVideo) : [];
    } catch {
        return [];
    }
}

/* ================================================================
 * LIKE / DISLIKE
 * ================================================================ */

async function react(id: string, token: string, kind: "like" | "dislike"): Promise<ReactionResponse | null> {
    if (!id || !token) return null;
    try {
        const res = await fetchRenovando(`${API_URL}/api/videos/${encodeURIComponent(id)}/${kind}`, {
            method: "POST",
            headers: { Accept: "application/json", ...authHeaders(token) },
            signal: AbortSignal.timeout(TIMEOUT_MS),
        });
        if (!res.ok) return null;
        return (await res.json()) as ReactionResponse;
    } catch {
        return null;
    }
}

export const likeVideo = (id: string, token: string) => react(id, token, "like");
export const dislikeVideo = (id: string, token: string) => react(id, token, "dislike");

/* ================================================================
 * TEMPO ASSISTIDO (views)
 * ================================================================ */

/**
 * Heartbeat do player. O backend só conta a view depois de ~30s assistidos,
 * uma vez por pessoa a cada 24h. `keepalive` deixa o último envio sair ao fechar a aba.
 */
export function sendWatchTime(id: string, seconds: number, token?: string | null): void {
    const whole = Math.min(120, Math.round(seconds));
    if (!id || whole < 1) return;
    fetchRenovando(`${API_URL}/api/videos/${encodeURIComponent(id)}/watch`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHeaders(token) },
        body: JSON.stringify({ seconds: whole }),
        keepalive: true,
    }).catch(() => {
        // métrica: perder um heartbeat não pode atrapalhar quem está assistindo
    });
}

/* ================================================================
 * LIVES
 * ================================================================ */

/** Com `tournamentId`, a live aparece no topo da página do evento (só o organizador pode). */
export async function createLive(token: string, title: string, description: string, tournamentId?: string | null): Promise<LiveCredentials> {
    const res = await fetchRenovando(`${API_URL}/api/videos/live`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHeaders(token) },
        body: JSON.stringify({ title, description, tournamentId: tournamentId || null }),
        // O backend grátis dorme e leva ~50s para acordar; com 20s a live "não ia"
        signal: AbortSignal.timeout(75000),
    });
    if (!res.ok) throw await errorFrom(res);
    return (await res.json()) as LiveCredentials;
}

/** Live feita no YouTube e exibida aqui pelo player dele: entra no ar na hora. */
export async function createYouTubeLive(
    token: string,
    youtubeUrl: string,
    title: string,
    description: string,
    tournamentId?: string | null
): Promise<LiveCredentials> {
    const res = await fetchRenovando(`${API_URL}/api/videos/live/youtube`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHeaders(token) },
        body: JSON.stringify({ youtubeUrl, title, description, tournamentId: tournamentId || null }),
        signal: AbortSignal.timeout(75000),
    });
    if (!res.ok) throw await errorFrom(res);
    return (await res.json()) as LiveCredentials;
}

/** Live do organizador no ar agora na página do evento; null quando não há. */
export async function fetchTournamentLive(tournamentId: string): Promise<VideoItem | null> {
    try {
        const res = await fetchRenovando(`${API_URL}/api/tournaments/${encodeURIComponent(tournamentId)}/live`, {
            headers: { Accept: "application/json" },
            signal: AbortSignal.timeout(TIMEOUT_MS),
            cache: "no-store",
        });
        if (res.status === 204 || !res.ok) return null;
        return normalizeVideo((await res.json()) as VideoItem);
    } catch {
        return null;
    }
}

export function fetchLiveCredentials(token: string, videoId: string): Promise<LiveCredentials> {
    return getJson<LiveCredentials>(`/api/videos/${encodeURIComponent(videoId)}/live/credentials`, token);
}

export async function endLive(token: string, videoId: string): Promise<void> {
    const res = await fetchRenovando(`${API_URL}/api/videos/${encodeURIComponent(videoId)}/live/end`, {
        method: "POST",
        headers: authHeaders(token),
        signal: AbortSignal.timeout(20000),
    });
    if (!res.ok) throw await errorFrom(res);
}

/* ================================================================
 * EXCLUIR
 * ================================================================ */

export async function deleteVideo(token: string, videoId: string): Promise<void> {
    const res = await fetchRenovando(`${API_URL}/api/videos/${encodeURIComponent(videoId)}`, {
        method: "DELETE",
        headers: authHeaders(token),
        signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) throw await errorFrom(res);
}

/* ================================================================
 * SALVOS, CURTIDOS E CAPA (Central de Vídeos)
 * ================================================================ */

async function send(path: string, token: string, method: "POST" | "PUT" | "DELETE", body?: unknown): Promise<Response> {
    const res = await fetchRenovando(`${API_URL}${path}`, {
        method,
        headers: {
            ...authHeaders(token),
            ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
        },
        body: body !== undefined ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) throw await errorFrom(res);
    return res;
}

export async function fetchSavedVideos(token: string, page: number): Promise<VideoPage> {
    const params = new URLSearchParams({ page: String(page), size: String(PAGE_SIZE) });
    return normalizePage(await getJson<VideoPage>(`/api/videos/saved?${params}`, token));
}

export async function fetchLikedVideos(token: string, page: number): Promise<VideoPage> {
    const params = new URLSearchParams({ page: String(page), size: String(PAGE_SIZE) });
    return normalizePage(await getJson<VideoPage>(`/api/videos/liked?${params}`, token));
}

export async function fetchSavedIds(token: string): Promise<string[]> {
    const ids = await getJson<string[]>("/api/videos/saved/ids", token);
    return Array.isArray(ids) ? ids : [];
}

export async function saveVideo(token: string, videoId: string, saved: boolean): Promise<void> {
    await send(`/api/videos/${encodeURIComponent(videoId)}/save`, token, saved ? "POST" : "DELETE");
}

/** capaUrl = caminho do nosso upload (/api/files/...); null volta à miniatura automática. */
export async function setVideoCapa(token: string, videoId: string, capaUrl: string | null): Promise<VideoItem> {
    const res = await send(`/api/videos/${encodeURIComponent(videoId)}/capa`, token, "PUT", { capaUrl: capaUrl ?? "" });
    return normalizeVideo((await res.json()) as VideoItem);
}

/** Painel do criador: números do canal dia a dia (7, 28 ou 90 dias). */
export async function fetchMyStats(token: string, dias: number): Promise<CanalStats> {
    return getJson(`/api/videos/my-stats?dias=${dias}`, token);
}

/** O dono escolhe quem vê o vídeo (com senha fica de fora: o site não tem onde digitar a senha). */
export async function mudarVisibilidade(token: string, videoId: string, visibilidade: "PUBLIC" | "UNLISTED" | "PRIVATE"): Promise<void> {
    await send(`/api/videos/${encodeURIComponent(videoId)}/visibility?visibility=${visibilidade}`, token, "PUT");
}

/** O dono corrige título e descrição de um vídeo já publicado. */
export async function editarVideo(token: string, videoId: string, title: string, description: string): Promise<VideoItem> {
    const res = await send(`/api/videos/${encodeURIComponent(videoId)}`, token, "PUT", { title, description });
    return normalizeVideo((await res.json()) as VideoItem);
}
