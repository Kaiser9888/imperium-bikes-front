"use client";

import { useEffect, useRef } from "react";

/**
 * Rolagem infinita: quando este ponto chega perto da tela (600px antes), pede a próxima página.
 * O botão "Ver mais" continua embaixo para teclado e leitor de tela.
 */
export function AoChegarNoFim({ onChegar, ativo }: { onChegar: () => void; ativo: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const chamar = useRef(onChegar);

  useEffect(() => {
    chamar.current = onChegar;
  }, [onChegar]);

  useEffect(() => {
    const alvo = ref.current;
    if (!alvo || !ativo || typeof IntersectionObserver === "undefined") return;
    const observador = new IntersectionObserver(
      (entradas) => {
        if (entradas.some((e) => e.isIntersecting)) chamar.current();
      },
      { rootMargin: "600px 0px" },
    );
    observador.observe(alvo);
    return () => observador.disconnect();
  }, [ativo]);

  return <div ref={ref} aria-hidden="true" />;
}
