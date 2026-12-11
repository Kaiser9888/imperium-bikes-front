// Valor digitado em reais -> centavos, do jeito que se escreve no Brasil.
// Antes "15.000" virava R$ 15,00 (o ponto era lido como vírgula) e o preço e o limite
// do frete liam o mesmo texto de jeitos diferentes.

/** Máximo que o servidor aceita (R$ 999.999,99). */
export const PRECO_MAXIMO_CENTAVOS = 99_999_999

/**
 * "2500", "2.500", "2.500,00", "R$ 1.234.567,89", "99,9" e "12.5" dão o valor certo.
 * Texto que não dá para entender ("1,5,0", "abc", "1.50.0") volta null.
 * Vazio volta 0.
 */
export function lerReais(texto: string): number | null {
  const limpo = texto.replace(/\s/g, "").replace(/^R\$/i, "")
  if (!limpo) return 0
  if (!/^[\d.,]+$/.test(limpo)) return null

  let numero: string
  if (limpo.includes(",")) {
    // Vírgula é a casa decimal; os pontos antes dela separam milhar
    const partes = limpo.split(",")
    if (partes.length !== 2 || partes[1].length > 2) return null
    const inteiro = partes[0]
    if (inteiro.includes(".") && !/^\d{1,3}(\.\d{3})+$/.test(inteiro)) return null
    numero = `${inteiro.replace(/\./g, "") || "0"}.${partes[1] || "0"}`
  } else if (/^\d{1,3}(\.\d{3})+$/.test(limpo)) {
    // "2.500", "15.000", "1.234.567": ponto de milhar
    numero = limpo.replace(/\./g, "")
  } else if (/^\d+\.\d{1,2}$/.test(limpo)) {
    // "12.5", "99.90": ponto decimal (teclado de número do celular)
    numero = limpo
  } else if (/^\d+$/.test(limpo)) {
    numero = limpo
  } else {
    return null
  }

  const valor = Math.round(Number(numero) * 100)
  return Number.isFinite(valor) ? valor : null
}
