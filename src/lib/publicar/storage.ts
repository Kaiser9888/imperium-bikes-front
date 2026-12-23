// src/lib/publicar/storage.ts

import { apagarFotos } from "@/lib/publicar/fotos-rascunho"

export interface CustoItem {
  label: string
  valor_centavos: number
}

export interface LocalizacaoFrete {
  endereco: string
  cidade: string
  estado: string
  cep: string
  /** Serviço: bairro e endereço da oficina que aparecem no anúncio. */
  bairro?: string
  endereco_publico?: string
}

export interface FreteDraft {
  localizacao: LocalizacaoFrete
  // Serviço não é enviado: só tem a localização
  peso_g?: number
  altura_cm?: number
  largura_cm?: number
  comprimento_cm?: number
  pagador?: "vendedor" | "comprador" | "retirada_local"
  /** Com pagador "vendedor": quanto ele cobre do frete, em centavos. */
  limite_frete_centavos?: number
}

export interface PrecoDraft {
  valor_centavos: number
  custos?: CustoItem[]
  /** Serviço: valor depende de avaliação ("a partir de", combinado direto). */
  a_partir_de?: boolean
}

export interface DestacarDraft {
  tier_id: string
}

export interface PublishDraft {
  titulo?: string
  descricao?: string
  condicao?: string
  quantidade?: number

  categoryId?: string

  // Etapa: características
  subcategoryId?: string
  bikeType?: string
  peca?: string
  material?: string
  aro?: string
  tamanho?: string

  subModality?: string
  saleFormat?: string
  tipo?: string

  // Identificação (ver lib/publicar/taxonomia)
  sport?: string
  modality?: string
  marca?: string
  modelo?: string
  /** Número de série do quadro (opcional): vira o selo no anúncio. */
  numeroSerie?: string

  // Etapa: informações
  title?: string
  description?: string
  condition?: string

  // Etapa: fotos. As fotos ficam no IndexedDB (fotos-rascunho.ts); aqui só a quantidade.
  totalFotos?: number
  /** Rascunho antigo: as fotos vinham aqui dentro, em base64. */
  photos?: string[]

  // Etapa: frete
  frete?: FreteDraft

  // Etapa: preço
  preco?: PrecoDraft

  // Etapa: destaque
  destacar?: DestacarDraft
  /** Retirada: aceita receber direto (sem a Proteção). */
  aceitaPagamentoDireto?: boolean

  /** Rascunho feito pelo "Duplicar anúncio": título do anúncio de origem (só para o aviso). */
  copiaDe?: string
}

function storageKey(categoria: string) {
  return `imperium_publish_draft:${categoria}`
}

export function getDraft(categoria: string): PublishDraft {
  if (typeof window === "undefined") {
    return {}
  }

  const raw = sessionStorage.getItem(storageKey(categoria))

  if (!raw) {
    return {}
  }

  try {
    const parsed = JSON.parse(raw)

    if (
      parsed &&
      typeof parsed === "object" &&
      !Array.isArray(parsed)
    ) {
      return parsed as PublishDraft
    }

    return {}
  } catch {
    return {}
  }
}

export function saveDraft(
  categoria: string,
  patch: Partial<PublishDraft>
): PublishDraft {
  const current = getDraft(categoria)

  const updated: PublishDraft = {
    ...current,
    ...patch,
    categoryId: categoria,
  }

  if (typeof window !== "undefined") {
    try {
      sessionStorage.setItem(
        storageKey(categoria),
        JSON.stringify(updated)
      )
    } catch {
      // Sem espaço: sem isto o botão "Continuar" parava sem aviso nenhum
      throw new Error("O navegador não conseguiu guardar o rascunho. Feche outras abas do Imperium e tente de novo.")
    }
  }

  return updated
}

/*
  Depois de publicar, as etapas continuam no histórico do navegador: o botão voltar levava de
  novo ao formulário. A marca abaixo faz essas etapas mandarem para a Central do vendedor.
  Começar outro anúncio (escolher a categoria em /publicar ou "?novo=1") apaga a marca.
*/
const CHAVE_PUBLICADO = "imperium_publicado"
const VALIDADE_PUBLICADO_MS = 30 * 60 * 1000

export function marcarPublicado(categoria: string) {
  try {
    sessionStorage.setItem(CHAVE_PUBLICADO, JSON.stringify({ categoria, em: Date.now() }))
  } catch {
    // sem armazenamento: o voltar só cai no formulário vazio, como antes
  }
}

export function limparPublicado() {
  try {
    sessionStorage.removeItem(CHAVE_PUBLICADO)
  } catch {}
}

/** Acabou de publicar nesta categoria (e está voltando pelo histórico)? */
export function acabouDePublicar(categoria: string): boolean {
  try {
    const marca = JSON.parse(sessionStorage.getItem(CHAVE_PUBLICADO) ?? "null") as { categoria?: string; em?: number } | null
    return !!marca && marca.categoria === categoria && Date.now() - (marca.em ?? 0) < VALIDADE_PUBLICADO_MS
  } catch {
    return false
  }
}

/** Botão Cancelar: apaga o rascunho só se a pessoa confirmar (um toque sem querer perdia fotos e textos). */
export function cancelarRascunho(categoria: string): boolean {
  if (!window.confirm("Cancelar este anúncio? O que você preencheu e as fotos serão apagados.")) return false
  clearDraft(categoria)
  return true
}

export function clearDraft(categoria: string) {
  if (typeof window === "undefined") {
    return
  }

  sessionStorage.removeItem(storageKey(categoria))
  void apagarFotos(categoria)
}

