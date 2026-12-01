/**
 * Fundos das cartas do pódio, desenhados por código (arte própria do Imperium).
 * A semente vem do evento + categoria: o pódio inteiro divide o mesmo fundo e nenhum evento repete.
 */

export type Estilo = "grafite" | "fluido" | "veludo"
type RGB = [number, number, number]

export function semente(txt: string): () => number {
    let h = 2166136261
    for (const c of txt) {
        h ^= c.charCodeAt(0)
        h = Math.imul(h, 16777619)
    }
    return () => {
        h ^= h << 13
        h ^= h >>> 17
        h ^= h << 5
        return ((h >>> 0) % 100000) / 100000
    }
}

function criarRuido(seed: string) {
    const r = semente(seed)
    const perm = Array.from({ length: 256 }, (_, i) => i)
    for (let i = 255; i > 0; i--) {
        const j = (r() * (i + 1)) | 0
        ;[perm[i], perm[j]] = [perm[j], perm[i]]
    }
    const p = new Uint8Array(512)
    for (let i = 0; i < 512; i++) p[i] = perm[i & 255]
    const val = new Float32Array(256)
    for (let i = 0; i < 256; i++) val[i] = r()
    const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10)
    const n2 = (x: number, y: number) => {
        const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi
        const X = xi & 255, Y = yi & 255
        const a = val[p[X + p[Y]]], b = val[p[X + 1 + p[Y]]], c = val[p[X + p[Y + 1]]], d = val[p[X + 1 + p[Y + 1]]]
        const u = fade(xf), v = fade(yf)
        return (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v
    }
    const fbm = (x: number, y: number, oct = 5) => {
        let s = 0, amp = 0.5, f = 1, norm = 0
        for (let o = 0; o < oct; o++) {
            s += amp * n2(x * f, y * f)
            norm += amp
            amp *= 0.5
            f *= 2.02
        }
        return s / norm
    }
    return { fbm }
}

const suave = (a: number, b: number, x: number) => {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)
}
const mistura = (c1: RGB, c2: RGB, t: number): RGB => [c1[0] + (c2[0] - c1[0]) * t, c1[1] + (c2[1] - c1[1]) * t, c1[2] + (c2[2] - c1[2]) * t]

function grao(g: CanvasRenderingContext2D, w: number, h: number, forca: number, seed: string) {
    const d = g.getImageData(0, 0, w, h), p = d.data, r = semente(seed + "grao")
    for (let i = 0; i < p.length; i += 4) {
        const n = (r() - 0.5) * forca
        p[i] += n
        p[i + 1] += n
        p[i + 2] += n
    }
    g.putImageData(d, 0, 0)
}

export function tela(cv: HTMLCanvasElement): [CanvasRenderingContext2D, number, number, number] {
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    const w = Math.max(1, Math.round(cv.clientWidth * dpr)), h = Math.max(1, Math.round(cv.clientHeight * dpr))
    cv.width = w
    cv.height = h
    return [cv.getContext("2d")!, w, h, dpr]
}

/** Iniciante: tinta vermelha e azul se misturando (distorção de domínio). */
export function fundoFluido(cv: HTMLCanvasElement, seed: string, escuro = false) {
    const [g, W, H] = tela(cv)
    const esc = 2, w = Math.ceil(W / esc), h = Math.ceil(H / esc)
    const peq = document.createElement("canvas")
    peq.width = w
    peq.height = h
    const gp = peq.getContext("2d")!, img = gp.createImageData(w, h), o = img.data
    const { fbm } = criarRuido(seed)
    const NAVY: RGB = [6, 10, 48], AZUL: RGB = [28, 62, 200], PRETO: RGB = [4, 4, 10], VERM: RGB = [255, 36, 56], ROSA: RGB = [255, 170, 182], LARANJA: RGB = [255, 110, 60]
    for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
            const px = (x / w) * 1.5, py = (y / h) * 2.1
            const qx = fbm(px, py, 4), qy = fbm(px + 5.2, py + 1.3, 4)
            const rx = fbm(px + 3.8 * qx + 1.7, py + 3.8 * qy + 9.2, 4), ry = fbm(px + 3.8 * qx + 8.3, py + 3.8 * qy + 2.8, 4)
            const v = fbm(px + 3.6 * rx, py + 3.6 * ry, 5)
            let c = mistura(NAVY, AZUL, suave(0.35, 0.75, v))
            c = mistura(c, PRETO, suave(0.45, 0.7, qy) * 0.75)
            const fita = suave(0.52, 0.66, rx) * (1 - suave(0.7, 0.82, rx))
            c = mistura(c, VERM, Math.min(1, fita * 1.1 + suave(0.62, 0.82, v) * 0.25))
            c = mistura(c, LARANJA, suave(0.62, 0.7, rx) * suave(0.5, 0.7, ry) * 0.5)
            c = mistura(c, ROSA, suave(0.76, 0.86, v) * 0.55)
            if (escuro) c = mistura(c, PRETO, 0.55)
            const i = (y * w + x) * 4
            o[i] = c[0]
            o[i + 1] = c[1]
            o[i + 2] = c[2]
            o[i + 3] = 255
        }
    gp.putImageData(img, 0, 0)
    g.imageSmoothingQuality = "high"
    g.drawImage(peq, 0, 0, W, H)
    grao(g, W, H, 22, seed)
}

/** Amador: spray, escorridos, pincel seco, rabiscos e respingos. */
export function fundoGrafite(cv: HTMLCanvasElement, seed: string, escuro = false) {
    const [g, W, H, dpr] = tela(cv)
    const r = semente(seed)
    g.fillStyle = "#140d10"
    g.fillRect(0, 0, W, H)
    const gauss = () => (r() + r() + r() + r() - 2) / 2
    const spray = (x0: number, y0: number, x1: number, y1: number, raio: number, cor: string, densidade: number) => {
        const n = Math.hypot(x1 - x0, y1 - y0) / (raio * 0.25) + 1
        for (let k = 0; k < n; k++) {
            const t = k / n, cx = x0 + (x1 - x0) * t + Math.sin(t * 6 + r()) * raio * 0.3, cy = y0 + (y1 - y0) * t
            g.fillStyle = `rgba(${cor},0.05)`
            g.beginPath()
            g.arc(cx, cy, raio * 1.1, 0, 6.3)
            g.fill()
            for (let i = 0; i < densidade; i++) {
                const s = (r() * 0.9 + 0.3) * dpr
                g.fillStyle = `rgba(${cor},${0.25 + r() * 0.6})`
                g.fillRect(cx + gauss() * raio, cy + gauss() * raio, s, s)
            }
        }
    }
    const VERM = "226,24,44", CREME = "243,232,214", AZUL = "60,78,170", PRETO = "10,8,10", ROSA = "255,120,140"
    spray(-W * 0.1, H * 0.08, W * 1.1, H * 0.02, W * 0.22, VERM, 220)
    spray(W * 0.1, H * 0.22, W * 0.9, H * 0.3, W * 0.12, CREME, 160)
    spray(-W * 0.1, H * 0.5, W * 0.7, H * 0.42, W * 0.18, AZUL, 160)
    spray(W * 0.4, H * 0.62, W * 1.1, H * 0.7, W * 0.2, VERM, 200)
    spray(-W * 0.1, H * 0.35, W * 0.5, H * 0.3, W * 0.14, VERM, 160)
    spray(-W * 0.1, H * 0.86, W * 1.1, H * 0.9, W * 0.15, PRETO, 120)
    spray(W * 0.6, H * 0.15, W * 0.95, H * 0.45, W * 0.08, ROSA, 90)
    for (let i = 0; i < 26; i++) {
        const x = r() * W, y = H * (0.05 + r() * 0.7), L = H * (0.04 + r() * 0.18), lw = (1 + r() * 2.4) * dpr
        const cor = [VERM, CREME, PRETO][(r() * 3) | 0]
        g.strokeStyle = `rgba(${cor},.85)`
        g.lineWidth = lw
        g.lineCap = "round"
        g.beginPath()
        g.moveTo(x, y)
        g.lineTo(x + (r() - 0.5) * dpr * 2, y + L)
        g.stroke()
        g.fillStyle = `rgba(${cor},.9)`
        g.beginPath()
        g.arc(x, y + L, lw * 0.9, 0, 6.3)
        g.fill()
    }
    const pincel = (x0: number, y0: number, x1: number, y1: number, larg: number, cor: string) => {
        const ang = Math.atan2(y1 - y0, x1 - x0), nx = -Math.sin(ang), ny = Math.cos(ang)
        for (let k = 0; k < 34; k++) {
            const off = (k / 33 - 0.5) * larg
            g.strokeStyle = `rgba(${cor},${0.15 + r() * 0.55})`
            g.lineWidth = (r() * 2.2 + 0.4) * dpr
            const ini = r() * 0.35, fim = 0.55 + r() * 0.45
            g.beginPath()
            g.moveTo(x0 + (x1 - x0) * ini + nx * off, y0 + (y1 - y0) * ini + ny * off)
            g.lineTo(x0 + (x1 - x0) * fim + nx * off, y0 + (y1 - y0) * fim + ny * off)
            g.stroke()
        }
    }
    pincel(W * 0.55, H * 0.33, W * 1.05, H * 0.28, W * 0.09, CREME)
    pincel(-W * 0.05, H * 0.7, W * 0.45, H * 0.63, W * 0.07, CREME)
    pincel(W * 0.2, H * 0.48, W * 0.8, H * 0.55, W * 0.05, PRETO)
    g.lineCap = "round"
    g.lineJoin = "round"
    for (let k = 0; k < 4; k++) {
        g.strokeStyle = k % 2 ? "rgba(10,8,10,.9)" : "rgba(243,232,214,.85)"
        g.lineWidth = (2 + r() * 3) * dpr
        g.beginPath()
        let x = r() * W, y = H * (0.55 + r() * 0.35)
        g.moveTo(x, y)
        for (let i = 0; i < 6; i++) {
            const nx = x + (r() - 0.3) * W * 0.25, ny = y + (r() - 0.5) * H * 0.1
            g.quadraticCurveTo(x + (r() - 0.5) * W * 0.2, y - r() * H * 0.08, nx, ny)
            x = nx
            y = ny
        }
        g.stroke()
    }
    for (let i = 0; i < 140; i++) {
        g.fillStyle = `rgba(${[VERM, CREME, PRETO][(r() * 3) | 0]},${0.5 + r() * 0.5})`
        g.beginPath()
        g.arc(r() * W, r() * H, r() * r() * 4 * dpr + 0.5, 0, 6.3)
        g.fill()
    }
    if (escuro) {
        g.fillStyle = "rgba(10,6,8,.62)"
        g.fillRect(0, 0, W, H)
    }
    grao(g, W, H, 18, seed)
}

/** Oficial: veludo preto (pelo e brilho do tecido). */
export function fundoVeludo(cv: HTMLCanvasElement, seed: string) {
    const [g, W, H, dpr] = tela(cv)
    const r = semente(seed)
    const { fbm } = criarRuido(seed)
    const img = g.createImageData(W, H), p = img.data
    for (let y = 0; y < H; y++)
        for (let x = 0; x < W; x++) {
            const v = 6 + fbm((x / W) * 2.5, (y / H) * 1.2, 4) * 22, i = (y * W + x) * 4
            p[i] = v
            p[i + 1] = v
            p[i + 2] = v + 1
            p[i + 3] = 255
        }
    g.putImageData(img, 0, 0)
    for (let i = 0; i < (W * H) / 14; i++) {
        const x = r() * W, y = r() * H, L = (3 + r() * 9) * dpr, c = 20 + r() * 40
        g.strokeStyle = `rgba(${c},${c},${c + 3},${0.08 + r() * 0.14})`
        g.lineWidth = 0.5 * dpr
        g.beginPath()
        g.moveTo(x, y)
        g.lineTo(x + (r() - 0.5) * dpr * 1.5, y + L)
        g.stroke()
    }
    const lz = g.createLinearGradient(0, 0, W, H)
    lz.addColorStop(0, "rgba(255,255,255,.05)")
    lz.addColorStop(0.45, "rgba(255,255,255,0)")
    lz.addColorStop(0.7, "rgba(255,255,255,.035)")
    lz.addColorStop(1, "rgba(0,0,0,.2)")
    g.fillStyle = lz
    g.fillRect(0, 0, W, H)
    // luz vermelha atrás do atleta
    const luz = g.createRadialGradient(W * 0.5, H * 0.42, 0, W * 0.5, H * 0.45, W * 0.7)
    luz.addColorStop(0, "rgba(120,20,30,.35)")
    luz.addColorStop(0.5, "rgba(60,10,15,.18)")
    luz.addColorStop(1, "rgba(0,0,0,0)")
    g.fillStyle = luz
    g.fillRect(0, 0, W, H)
}

/** Bordado a fio de ouro: o que for desenhado na máscara vira linha bordada, com relevo e sombra. */
/** Tons da linha do bordado por lugar: ouro, prata, bronze. */
export const FIOS: Record<number, { base: string; tons: string[] }> = {
    1: { base: "#b8862b", tons: ["#f7e1a0", "#e8c46c", "#c99a3e", "#a87a26", "#ffefc2"] },
    2: { base: "#8d949c", tons: ["#f4f6f8", "#d3d8de", "#aeb5bd", "#868d96", "#ffffff"] },
    3: { base: "#8f5530", tons: ["#f3c3a0", "#d9935f", "#b8713f", "#8a4f28", "#ffd9bf"] },
}

export function bordar(g: CanvasRenderingContext2D, w: number, h: number, dpr: number, desenhar: (m: CanvasRenderingContext2D) => void, lugar = 1) {
    const fio = FIOS[lugar] ?? FIOS[1]
    const mask = document.createElement("canvas")
    mask.width = w
    mask.height = h
    desenhar(mask.getContext("2d")!)
    const pontos = document.createElement("canvas")
    pontos.width = w
    pontos.height = h
    const gp = pontos.getContext("2d")!
    const r = semente("linha")
    gp.fillStyle = fio.base
    gp.fillRect(0, 0, w, h)
    const tons = fio.tons
    gp.lineWidth = 1.1 * dpr
    for (let x = -h; x < w; x += 1.6 * dpr) {
        gp.strokeStyle = tons[(r() * tons.length) | 0]
        gp.beginPath()
        gp.moveTo(x + (r() - 0.5) * dpr, 0)
        gp.lineTo(x + h * 0.45, h)
        gp.stroke()
    }
    gp.globalCompositeOperation = "destination-in"
    gp.drawImage(mask, 0, 0)
    g.save()
    g.shadowColor = "rgba(0,0,0,.85)"
    g.shadowBlur = 2.5 * dpr
    g.shadowOffsetX = dpr
    g.shadowOffsetY = 1.6 * dpr
    g.drawImage(pontos, 0, 0)
    g.restore()
    const luz = document.createElement("canvas")
    luz.width = w
    luz.height = h
    const gl = luz.getContext("2d")!
    gl.drawImage(mask, -dpr * 0.8, -dpr * 0.8)
    gl.globalCompositeOperation = "source-in"
    gl.fillStyle = "rgba(255,248,215,.35)"
    gl.fillRect(0, 0, w, h)
    gl.globalCompositeOperation = "destination-out"
    gl.drawImage(mask, dpr * 0.4, dpr * 0.4)
    g.drawImage(luz, 0, 0)
}

/** Moldura bordada do Oficial (cantos em degraus + borda dupla) com textos bordados e o carimbo vermelho. */
export function molduraVeludo(cv: HTMLCanvasElement, textos: { linha: string; fonte: string; y: number; espaco?: number }[], carimbo: string | null, familiaSelo: string, lugar = 1) {
    const [g, w, h, dpr] = tela(cv)
    bordar(g, w, h, dpr, (m) => {
        m.strokeStyle = "#fff"
        m.lineCap = "square"
        m.lineJoin = "miter"
        const u = w * 0.022, ins = w * 0.05
        m.lineWidth = u * 0.55
        m.strokeRect(ins, ins, w - ins * 2, h - ins * 2)
        m.lineWidth = u * 0.28
        m.strokeRect(ins + u * 1.6, ins + u * 1.6, w - (ins + u * 1.6) * 2, h - (ins + u * 1.6) * 2)
        const canto = (sx: number, sy: number, rot: number) => {
            m.save()
            m.translate(sx, sy)
            m.rotate(rot)
            m.lineWidth = u * 0.55
            m.beginPath()
            const pts = [[0, 0], [6, 0], [6, 4], [2, 4], [2, 2], [4, 2], [4, 6], [0, 6], [0, 10], [8, 10], [8, 8], [10, 8], [10, 0], [14, 0]]
            pts.forEach(([x, y], i) => (i ? m.lineTo(x * u, y * u) : m.moveTo(x * u, y * u)))
            m.moveTo(0, 0)
            m.lineTo(0, 14 * u)
            m.stroke()
            m.restore()
        }
        canto(ins - u * 0.3, ins - u * 0.3, 0)
        canto(w - ins + u * 0.3, ins - u * 0.3, Math.PI / 2)
        canto(w - ins + u * 0.3, h - ins + u * 0.3, Math.PI)
        canto(ins - u * 0.3, h - ins + u * 0.3, -Math.PI / 2)
        m.fillStyle = "#fff"
        m.textAlign = "center"
        m.textBaseline = "middle"
        for (const t of textos) {
            // "{0.07}" = 7% da largura da carta, em px
            m.font = t.fonte.replace(/\{(\d*\.?\d+)\}/g, (_, k: string) => `${(w * Number(k)).toFixed(1)}px`)
            if ("letterSpacing" in m) (m as unknown as { letterSpacing: string }).letterSpacing = `${(t.espaco ?? 0) * w}px`
            m.fillText(t.linha, w / 2, h * t.y)
        }
    }, lugar)
    if (!carimbo) return
    const s = w * 0.17, sx = w * 0.73, sy = h * 0.085
    g.save()
    g.translate(sx, sy)
    g.rotate(-0.04)
    g.fillStyle = "#b3121f"
    g.fillRect(0, 0, s, s * 1.15)
    g.globalCompositeOperation = "destination-out"
    const r = semente("selo" + carimbo)
    for (let i = 0; i < 260; i++) {
        g.globalAlpha = r() * 0.7
        g.fillRect(r() * s, r() * s * 1.15, (r() * 2 + 0.5) * dpr, (r() * 2 + 0.5) * dpr)
    }
    g.globalAlpha = 1
    g.textAlign = "center"
    g.textBaseline = "middle"
    g.font = `800 ${s * 0.52}px ${familiaSelo}`
    g.fillText(carimbo, s / 2, s * 0.42)
    g.font = `800 ${s * 0.15}px ${familiaSelo}`
    g.fillText("IMPERIUM", s / 2, s * 0.92)
    g.lineWidth = s * 0.04
    g.strokeRect(s * 0.08, s * 0.08, s * 0.84, s * 0.99)
    g.restore()
}
