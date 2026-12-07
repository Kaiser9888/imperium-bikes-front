import api from '@/lib/api'
import {
    ProductRequest,
    ProductResponse,
    ShippingQuote,
} from '@/types/publish/product'

const BASE = '/api/products'

export const productService = {
    create: async (data: ProductRequest): Promise<ProductResponse> => {
        const res = await api.post(BASE, data)
        return res.data
    },

    // filtro: slugs de esporte/modalidade (o backend só aceita os da lista dele)
    getAll: async (
      page = 0,
      size = 20,
      filtro: { sport?: string; modality?: string } = {}
    ): Promise<{
        content: ProductResponse[]
        totalElements: number
        totalPages: number
        number: number
        size: number
    }> => {
        const res = await api.get(BASE, {
            params: {
                page,
                size,
                ...filtro,
            },
        })

        return res.data
    },

    update: async (
      id: string,
      data: Partial<ProductRequest>
    ): Promise<ProductResponse> => {
        const res = await api.put(BASE + '/' + id, data)
        return res.data
    },

    /** contarVisita: false em carrinho e checkout (só a página do anúncio conta como visita). */
    getById: async (id: string, opcoes?: { contarVisita?: boolean }): Promise<ProductResponse> => {
        const res = await api.get(BASE + '/' + id, opcoes?.contarVisita === false ? { params: { contarVisita: false } } : undefined)
        return res.data
    },

    getMyProducts: async (
      page = 0,
      size = 10
    ): Promise<{
        content: ProductResponse[]
        totalElements: number
    }> => {
        const res = await api.get(BASE + '/my', {
            params: {
                page,
                size,
            },
        })

        return res.data
    },

    delete: async (id: string): Promise<void> => {
        await api.delete(BASE + '/' + id)
    },

    publish: async (id: string): Promise<ProductResponse> => {
        const res = await api.put(BASE + '/' + id + '/publish')
        return res.data
    },

    calculateShipping: async (
      productId: string,
      cepDestino: string
    ): Promise<ShippingQuote[]> => {
        const res = await api.post('/api/frete/cotar', {
            productId,
            cepDestino,
        })

        return res.data
    },
  }