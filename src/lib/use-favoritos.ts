"use client"

import { useEffect, useState } from "react"

import { FAVORITES_UPDATED_EVENT, readFavorites, type FavoriteProduct } from "@/lib/favorites"

/** Favoritos do aparelho, atualizados ao vivo (esta aba, outras abas e a sincronização com a conta). */
export function useFavoritos(): FavoriteProduct[] {
  const [lista, setLista] = useState<FavoriteProduct[]>([])
  useEffect(() => {
    const atualizar = () => setLista(readFavorites())
    atualizar()
    window.addEventListener(FAVORITES_UPDATED_EVENT, atualizar)
    window.addEventListener("storage", atualizar)
    return () => {
      window.removeEventListener(FAVORITES_UPDATED_EVENT, atualizar)
      window.removeEventListener("storage", atualizar)
    }
  }, [])
  return lista
}
