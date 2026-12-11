import { toast } from "sonner"

import api from "@/lib/api"
import type { ProductResponse } from "@/types/publish/product"

// O navegador guarda uma cópia para os corações aparecerem na hora; logado, a conta é a fonte
// da verdade (favoritos aparecem em qualquer aparelho).
//  - "dono": de qual conta é a cópia ("" = favoritos de quem ainda não entrou). Outra conta no
//    mesmo aparelho nunca herda a cópia de quem saiu.
//  - "pendentes": o que o aparelho mudou e a conta ainda não confirmou (servidor dormindo, sem
//    rede). Só isso sobe na sincronização; o resto vem da conta, então o que foi tirado em outro
//    aparelho não volta.
const STORAGE_KEY = "imperium-favorites"
const DONO_KEY = "imperium-favorites-dono"
const PENDENTES_KEY = "imperium-favorites-pendentes"
export const FAVORITES_UPDATED_EVENT = "imperium-favorites-updated"

export type FavoriteProduct = Pick<ProductResponse, "id" | "title" | "price" | "images"> &
  Partial<Pick<ProductResponse, "category" | "condition" | "city" | "state" | "seller" | "status">>

type Acao = "add" | "del"
type Pendentes = Record<string, Acao>

function lerJson(chave: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(chave) ?? "null")
  } catch {
    return null
  }
}

function gravar(chave: string, valor: string | null) {
  try {
    if (valor === null) localStorage.removeItem(chave)
    else localStorage.setItem(chave, valor)
  } catch {
    // armazenamento bloqueado: segue só com a conta
  }
}

export function readFavorites(): FavoriteProduct[] {
  if (typeof window === "undefined") return []
  const value = lerJson(STORAGE_KEY)
  if (!Array.isArray(value)) return []
  return value.filter((item): item is FavoriteProduct => Boolean(
    item && typeof item === "object" &&
    typeof item.id === "string" && typeof item.title === "string" &&
    typeof item.price === "number" && Array.isArray(item.images),
  ))
}

/** Só o que o cartão de favorito usa: o anúncio inteiro (descrição, fotos todas...) não vai para o aparelho. */
function enxuto(p: FavoriteProduct): FavoriteProduct {
  const capa = p.images.find((image) => image.isMain) ?? p.images[0]
  return {
    id: p.id, title: p.title, price: Number(p.price), images: capa ? [capa] : [],
    city: p.city, state: p.state, status: p.status, condition: p.condition,
  }
}

function saveFavorites(items: FavoriteProduct[]) {
  gravar(STORAGE_KEY, JSON.stringify(items))
  window.dispatchEvent(new Event(FAVORITES_UPDATED_EVENT))
}

function lerPendentes(): Pendentes {
  const v = lerJson(PENDENTES_KEY)
  return v && typeof v === "object" && !Array.isArray(v) ? (v as Pendentes) : {}
}

function gravarPendentes(p: Pendentes) {
  gravar(PENDENTES_KEY, Object.keys(p).length ? JSON.stringify(p) : null)
}

function lerDono(): string {
  try {
    return localStorage.getItem(DONO_KEY) ?? ""
  } catch {
    return ""
  }
}

type ClerkNaJanela = { Clerk?: { session?: unknown; user?: { id?: string } | null } }

/** Id da conta logada (Clerk) ou null. */
function contaAtual(): string | null {
  if (typeof window === "undefined") return null
  const clerk = (window as unknown as ClerkNaJanela).Clerk
  return clerk?.session ? (clerk.user?.id ?? null) : null
}

/** A cópia é de outra conta: some do aparelho antes de qualquer coisa. */
function copiaDeOutraConta(): boolean {
  const dono = lerDono()
  const eu = contaAtual()
  return Boolean(dono && dono !== eu)
}

/** Saiu da conta: os favoritos dela não ficam no aparelho para a próxima pessoa. */
export function esquecerFavoritosDaConta() {
  if (typeof window === "undefined" || !lerDono()) return // favoritos de quem nunca entrou ficam
  gravar(DONO_KEY, null)
  gravarPendentes({})
  saveFavorites([])
}

export function isFavoriteProduct(id: string): boolean {
  return readFavorites().some((item) => item.id === id)
}

// Uma fila por anúncio: dois toques rápidos chegam ao servidor na ordem em que foram dados
const filas = new Map<string, Promise<void>>()

/** Erro que não adianta repetir: o servidor respondeu que não pode (próprio anúncio, anúncio fora do ar). */
function recusado(erro: unknown): boolean {
  const status = (erro as { response?: { status?: number } })?.response?.status
  return typeof status === "number" && status >= 400 && status < 500 && ![401, 408, 429].includes(status)
}

function mensagem(erro: unknown): string {
  const m = (erro as { response?: { data?: { message?: unknown } } })?.response?.data?.message
  return typeof m === "string" ? m : "Não foi possível favoritar este anúncio."
}

function enviar(id: string, acao: Acao, avisar = true): Promise<void> {
  const pend = lerPendentes()
  pend[id] = acao
  gravarPendentes(pend)

  const anterior = filas.get(id) ?? Promise.resolve()
  const proxima = anterior.then(async () => {
    if (lerPendentes()[id] !== acao) return // outro toque já mudou de ideia: vale o último
    try {
      if (acao === "add") await api.put(`/api/favorites/products/${id}`)
      else await api.delete(`/api/favorites/products/${id}`)
      limparPendente(id, acao)
    } catch (erro) {
      if (!recusado(erro)) return // sem rede / servidor dormindo: fica pendente, sobe na próxima sincronização
      limparPendente(id, acao)
      if (acao === "add") {
        // A conta recusou: tira do aparelho e diz por quê (antes sumia calado)
        saveFavorites(readFavorites().filter((item) => item.id !== id))
        if (avisar) toast.error(mensagem(erro))
      }
    }
  })
  const fila = proxima.finally(() => {
    if (filas.get(id) === fila) filas.delete(id)
  })
  filas.set(id, fila)
  return fila
}

function limparPendente(id: string, acao: Acao) {
  const pend = lerPendentes()
  if (pend[id] === acao) {
    delete pend[id]
    gravarPendentes(pend)
  }
}

export function toggleFavorite(product: FavoriteProduct): boolean {
  if (copiaDeOutraConta()) esquecerFavoritosDaConta()
  const items = readFavorites()
  const exists = items.some((item) => item.id === product.id)
  saveFavorites(exists ? items.filter((item) => item.id !== product.id) : [enxuto(product), ...items])
  if (contaAtual()) void enviar(product.id, exists ? "del" : "add")
  return !exists
}

export function removeFavorite(id: string) {
  saveFavorites(readFavorites().filter((item) => item.id !== id))
  if (contaAtual()) void enviar(id, "del")
}

type Pagina = { content?: FavoriteProduct[]; last?: boolean; totalPages?: number }

/** Todos os favoritos da conta, página por página (antes parava nos 100 primeiros). */
async function favoritosDaConta(): Promise<FavoriteProduct[]> {
  const todos: FavoriteProduct[] = []
  for (let page = 0; page < 50; page++) {
    const { data } = await api.get<Pagina>("/api/favorites", { params: { page, size: 100 } })
    const content = Array.isArray(data?.content) ? data.content : []
    todos.push(...content)
    const temMais = typeof data?.totalPages === "number" ? page + 1 < data.totalPages : data?.last === false
    if (!temMais || content.length === 0) break
  }
  return todos.map(enxuto)
}

let sincronizando: Promise<void> | null = null

/**
 * Logado: manda para a conta o que o aparelho mudou e ainda não subiu, e traz a lista da conta.
 * Favoritos guardados antes de entrar (sem dono) sobem uma vez; os de outra conta são descartados.
 */
export function sincronizarFavoritos(): Promise<void> {
  const eu = contaAtual()
  if (!eu) return Promise.resolve()
  if (sincronizando) return sincronizando
  sincronizando = (async () => {
    const dono = lerDono()
    if (dono && dono !== eu) {
      gravarPendentes({})
      saveFavorites([])
    } else if (!dono) {
      const pend = lerPendentes()
      for (const item of readFavorites()) pend[item.id] ??= "add"
      gravarPendentes(pend)
    }
    gravar(DONO_KEY, eu)

    // Sem aviso na tela: anúncio guardado sem conta que já foi vendido só não sobe
    await Promise.allSettled(Object.entries(lerPendentes()).map(([id, acao]) => enviar(id, acao, false)))

    const conta = await favoritosDaConta()
    if (contaAtual() !== eu) return // trocou de conta no meio do caminho

    // O que ainda está pendente (servidor caiu de novo, ou toque durante a sincronização) vence a conta
    const pend = lerPendentes()
    const locais = readFavorites()
    const naConta = new Set(conta.map((p) => p.id))
    const aindaSubindo = locais.filter((p) => pend[p.id] === "add" && !naConta.has(p.id))
    saveFavorites([...aindaSubindo, ...conta.filter((p) => pend[p.id] !== "del")])
  })()
    .catch(() => {
      // backend dormindo: fica com a cópia do aparelho, pendentes continuam guardados
    })
    .finally(() => {
      sincronizando = null
    })
  return sincronizando
}
