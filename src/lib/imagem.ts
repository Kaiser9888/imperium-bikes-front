/**
 * Reduz a imagem no navegador e devolve um data URL JPEG. O disco do Render
 * é apagado a cada deploy, então artes do painel vão direto para o banco
 * (mesma estratégia das fotos dos anúncios).
 */
export async function compactarImagem(arquivo: File, larguraMax = 1600, bytesMax = 600 * 1024): Promise<string> {
    if (!arquivo.type.startsWith("image/")) throw new Error("Escolha um arquivo de imagem.")

    const bitmap = await createImageBitmap(arquivo)
    const escala = Math.min(1, larguraMax / bitmap.width)
    const canvas = document.createElement("canvas")
    canvas.width = Math.round(bitmap.width * escala)
    canvas.height = Math.round(bitmap.height * escala)
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    bitmap.close()

    for (let qualidade = 0.85; qualidade >= 0.5; qualidade -= 0.07) {
        const dataUrl = canvas.toDataURL("image/jpeg", qualidade)
        // base64 ocupa ~4/3 dos bytes reais
        if (dataUrl.length * 0.75 <= bytesMax) return dataUrl
    }
    throw new Error("A imagem é grande demais mesmo compactada. Tente uma arte mais leve.")
}

/**
 * Diminui a foto no aparelho antes do envio (foto de celular tem 3-8 MB). PNG continua PNG para não perder
 * o fundo transparente (logos); GIF/SVG e imagem que o navegador não abre vão como vieram.
 */
export async function diminuirArquivo(arquivo: File, ladoMax = 1600, bytesMax = 600 * 1024): Promise<File> {
    if (!arquivo.type.startsWith("image/")) throw new Error("Escolha um arquivo de imagem.")
    if (arquivo.type === "image/gif" || arquivo.type === "image/svg+xml") return arquivo
    let bitmap: ImageBitmap
    try {
        bitmap = await createImageBitmap(arquivo)
    } catch {
        return arquivo // ex.: HEIC fora do Safari: o servidor decide
    }
    const escala = Math.min(1, ladoMax / Math.max(bitmap.width, bitmap.height))
    if (escala === 1 && arquivo.size <= bytesMax) {
        bitmap.close()
        return arquivo
    }
    const canvas = document.createElement("canvas")
    canvas.width = Math.max(1, Math.round(bitmap.width * escala))
    canvas.height = Math.max(1, Math.round(bitmap.height * escala))
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    bitmap.close()

    const png = arquivo.type === "image/png"
    const tipo = png ? "image/png" : "image/jpeg"
    let blob: Blob | null = null
    for (let qualidade = 0.85; qualidade >= 0.5; qualidade -= 0.07) {
        blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, tipo, qualidade))
        if (png || !blob || blob.size <= bytesMax) break // PNG ignora qualidade
    }
    if (!blob || blob.size >= arquivo.size) return arquivo
    const nome = arquivo.name.replace(/\.[^.]*$/, "") + (png ? ".png" : ".jpg")
    return new File([blob], nome, { type: tipo })
}
