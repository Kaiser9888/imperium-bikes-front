// src/lib/publicar/duplicar.ts
//
// "Duplicar anúncio" (Central do vendedor): monta o rascunho do publicar com os
// dados de um anúncio que já existe. O vendedor troca o que muda (cor, tamanho,
// fotos) e publica um anúncio novo, separado, com estoque próprio.
//
// Não vêm na cópia: fotos (cada cor tem as suas), número de série (é de uma
// unidade só) e o destaque. Marca e modelo vêm iguais de propósito: é por eles
// que a página do anúncio acha os irmãos ("Também disponível em").

import { PERGUNTAS } from "@/lib/publicar/perguntas"
import type { PublishDraft } from "@/lib/publicar/storage"

/** O que o servidor devolve em GET /api/products/{id} (só o que a cópia usa). */
export type AnuncioParaCopiar = {
  title?: string | null
  description?: string | null
  condition?: string | null
  stock?: number | null
  brand?: string | null
  model?: string | null
  sport?: string | null
  modality?: string | null
  categorySlug?: string | null
  ficha?: { chave: string; valor: string }[] | null
  price?: number | null
  precoAPartirDe?: boolean | null
  bairro?: string | null
  enderecoAtendimento?: string | null
  originPostalCode?: string | null
  city?: string | null
  state?: string | null
  somenteRetirada?: boolean | null
  aceitaPagamentoDireto?: boolean | null
  freeShippingLimit?: number | null
  weightKg?: number | null
  heightCm?: number | null
  widthCm?: number | null
  lengthCm?: number | null
}

/** Categorias que o publicar sabe montar (esportes escondidos ficam de fora). */
export const podeDuplicar = (categoria: string | null | undefined) => Boolean(categoria && PERGUNTAS[categoria])

const centavos = (reais: number | null | undefined) =>
  typeof reais === "number" && Number.isFinite(reais) && reais > 0 ? Math.round(reais * 100) : 0

const positivo = (n: number | null | undefined) => (typeof n === "number" && Number.isFinite(n) && n > 0 ? n : undefined)

/** Rascunho pronto para gravar, ou null se a categoria não tem publicar. */
export function rascunhoDaCopia(p: AnuncioParaCopiar): { categoria: string; rascunho: PublishDraft & Record<string, unknown> } | null {
  const categoria = p.categorySlug ?? ""
  if (!podeDuplicar(categoria)) return null

  // Respostas da etapa 1: só as perguntas que ainda existem (opção apagada da lista fica de fora)
  const respostas: Record<string, string> = {}
  const chaves = new Set(PERGUNTAS[categoria].secoes.flatMap((s) => s.perguntas.map((q) => q.chave)))
  for (const item of p.ficha ?? []) {
    if (item && chaves.has(item.chave) && typeof item.valor === "string" && item.valor) respostas[item.chave] = item.valor
  }

  const servico = categoria === "servicos"
  const retirada = Boolean(p.somenteRetirada)
  const limite = centavos(p.freeShippingLimit)
  const cep = (p.originPostalCode ?? "").replace(/\D/g, "")
  const titulo = (p.title ?? "").trim()
  const estoque = typeof p.stock === "number" && Number.isInteger(p.stock) && p.stock >= 1 ? p.stock : 1

  const rascunho: PublishDraft & Record<string, unknown> = {
    ...respostas,
    categoryId: categoria,
    copiaDe: titulo,

    titulo,
    descricao: (p.description ?? "").trim(),
    condicao: p.condition === "NEW" ? "novo" : p.condition === "USED" ? "usado" : "",
    quantidade: estoque,
    marca: servico ? "" : (p.brand ?? "").trim(),
    modelo: servico ? "" : (p.model ?? "").trim(),
    numeroSerie: "",
    ...(p.modality ? { modality: p.modality } : {}),
    ...(p.sport ? { sport: p.sport } : {}),

    // Fotos não vêm: o rascunho novo começa sem nenhuma
    totalFotos: 0,

    ...(cep.length === 8
      ? {
          frete: servico
            ? {
                localizacao: {
                  endereco: "",
                  cidade: p.city ?? "",
                  estado: p.state ?? "",
                  cep,
                  bairro: p.bairro ?? "",
                  endereco_publico: p.enderecoAtendimento ?? "",
                },
              }
            : {
                localizacao: { endereco: "", cidade: p.city ?? "", estado: p.state ?? "", cep },
                ...(retirada
                  ? {}
                  : {
                      peso_g: positivo(p.weightKg) ? Math.round(p.weightKg! * 1000) : undefined,
                      altura_cm: positivo(p.heightCm),
                      largura_cm: positivo(p.widthCm),
                      comprimento_cm: positivo(p.lengthCm),
                    }),
                pagador: retirada ? "retirada_local" : limite > 0 ? "vendedor" : "comprador",
                limite_frete_centavos: !retirada && limite > 0 ? limite : undefined,
              },
        }
      : {}),

    ...(centavos(p.price) > 0
      ? { preco: { valor_centavos: centavos(p.price), a_partir_de: servico && Boolean(p.precoAPartirDe) } }
      : {}),

    aceitaPagamentoDireto: !servico && Boolean(p.aceitaPagamentoDireto),
  }

  return { categoria, rascunho }
}
