"use client"

import { useState } from "react"
import { API_BASE_URL } from "@/lib/api-config"

type ProductImageProps = {
  src?: string | null
  alt: string
  className?: string
  fallback?: string
}

function resolveImageUrl(src: string): string {
  if (/^https?:\/\//i.test(src)) return src
  if (src.startsWith("/api/files/")) return `${API_BASE_URL}${src}`
  return src
}

// Fotos de anúncio são públicas no backend (GET /api/files/images/** sem login): carrega direto,
// para quem não está logado também ver. Antes só baixava com token e o visitante via o desenho.
export function ProductImage({ src, alt, className, fallback = "/placeholder.svg" }: ProductImageProps) {
  const [quebrada, setQuebrada] = useState<string | null>(null)
  const url = src && quebrada !== src ? resolveImageUrl(src) : fallback
  return <img src={url} alt={alt} className={className} onError={() => src && setQuebrada(src)} />
}
