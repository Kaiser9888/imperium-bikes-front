import { API_URL, deleteVideo } from "./api";

export interface UploadPayload {
    file: File;
    title: string;
    description: string;
    hashtags: string;
    isShort: boolean;
    /** Evento marcado no vídeo (opcional). */
    tournamentId?: string | null;
    token?: string | null;
}

export interface UploadCallbacks {
    onProgress?: (percent: number) => void;
    onProcessing?: () => void;
    /** Botão Cancelar: interrompe o envio na hora. */
    signal?: AbortSignal;
}

const MAX_PUT_RETRIES = 3;

/** Envio interrompido pela pessoa (Cancelar): não tenta de novo nem mostra como erro. */
export class EnvioCancelado extends Error {
    constructor() {
        super("Envio cancelado.");
        this.name = "EnvioCancelado";
    }
}

function putFile(url: string, file: File, onProgress?: (percent: number) => void, signal?: AbortSignal): Promise<void> {
    return new Promise<void>((resolve, reject) => {
        if (signal?.aborted) return reject(new EnvioCancelado());
        const xhr = new XMLHttpRequest();
        signal?.addEventListener("abort", () => xhr.abort(), { once: true });
        xhr.open("PUT", url);
        xhr.timeout = 30 * 60 * 1000; // 30min — vídeo longo pode demorar bem mais que 5min pra subir

        xhr.upload.onprogress = (e) => {
            if (e.lengthComputable) onProgress?.(Math.round((e.loaded / e.total) * 100));
        };

        xhr.onload = () => {
            if (xhr.status >= 200 && xhr.status < 300) {
                resolve();
            } else {
                reject(new Error(`Upload falhou (HTTP ${xhr.status}): ${xhr.statusText || "sem detalhes"}`));
            }
        };

        xhr.onerror = () => reject(new Error("Falha de conexão no envio. Verifique sua internet e tente de novo."));
        xhr.ontimeout = () => reject(new Error("O envio demorou demais e foi cancelado."));
        xhr.onabort = () => reject(new EnvioCancelado());

        xhr.send(file);
    });
}

export async function putFileWithRetry(
  url: string,
  file: File,
  onProgress?: (percent: number) => void,
  signal?: AbortSignal,
): Promise<void> {
    let lastError: Error | null = null;
    for (let attempt = 1; attempt <= MAX_PUT_RETRIES; attempt++) {
        try {
            await putFile(url, file, onProgress, signal);
            return;
        } catch (e) {
            if (e instanceof EnvioCancelado) throw e;
            lastError = e instanceof Error ? e : new Error("Erro desconhecido no envio");
            if (attempt < MAX_PUT_RETRIES) await new Promise((r) => setTimeout(r, 2000 * attempt));
        }
    }
    throw new Error(`Falha após ${MAX_PUT_RETRIES} tentativas. Último erro: ${lastError?.message ?? "desconhecido"}`);
}

/**
 * Fluxo novo:
 * 1. upload-url -> já cria o vídeo no banco (status PROCESSING) e devolve videoId + uploadUrl
 * 2. PUT direto pro Mux
 * 3. Pronto. O Mux processa em background e chama nosso webhook quando termina,
 *    que marca o vídeo como PUBLISHED. Não dependemos mais do navegador ficar
 *    aberto até o fim — por isso não existe mais o polling com timeout aqui,
 *    que era a causa dos vídeos longos sumirem.
 */
export async function uploadVideo(
  { file, title, description, hashtags, isShort, tournamentId, token }: UploadPayload,
  { onProgress, onProcessing, signal }: UploadCallbacks = {},
): Promise<{ id: string }> {
    const authHeaders: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};

    const res = await fetch(`${API_URL}/api/videos/upload-url`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHeaders },
        body: JSON.stringify({
            title,
            description: `${description} ${hashtags}`.trim(),
            isShort,
            tournamentId: tournamentId || null,
        }),
    });

    if (!res.ok) {
        // O backend responde { message } (ex.: limite de envios por dia): mostra isso, não o JSON cru
        const body = await res.json().catch(() => null);
        const message = body?.message || body?.details;
        throw new Error(typeof message === "string" && message ? message : `Erro ao criar upload (HTTP ${res.status})`);
    }

    const data = (await res.json()) as { uploadUrl: string; uploadId: string; videoId: string };

    try {
        await putFileWithRetry(data.uploadUrl, file, onProgress, signal);
    } catch (e) {
        // O vídeo já existe no banco (PROCESSING): sem o arquivo ele ficaria "Processando" para
        // sempre em Meus vídeos, e cada nova tentativa criaria mais um. Apaga sem esperar.
        if (token) void deleteVideo(token, data.videoId).catch(() => undefined);
        throw e;
    }

    onProcessing?.();

    return { id: data.videoId };
}