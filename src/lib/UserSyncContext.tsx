"use client";

import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  ReactNode,
} from "react";
import { useUser } from "@clerk/nextjs";
import api from "@/lib/api";
import { rascunhosSoDe } from "@/lib/publicar/categorias";
import { esquecerFavoritosDaConta, sincronizarFavoritos } from "@/lib/favorites";

interface UserSyncContextValue {
  /**
   * true assim que o POST /api/users/sync terminou (com sucesso OU falha).
   * Outras páginas devem esperar isSynced === true antes de disparar suas
   * próprias chamadas autenticadas — isso garante que exista no máximo UMA
   * tentativa de criar o usuário no banco por login, eliminando a corrida
   * que antes acontecia entre /users/sync, /carteira, /carteira/extrato e
   * /conta-conectada/status disparando juntos.
   */
  isSynced: boolean;
  isSyncing: boolean;
  syncError: boolean;
  /** Id do usuário logado no backend (UUID), depois do sync. */
  backendUserId: string | null;
}

const UserSyncContext = createContext<UserSyncContextValue>({
  isSynced: false,
  isSyncing: false,
  syncError: false,
  backendUserId: null,
});

export function UserSyncProvider({ children }: { children: ReactNode }) {
  const { isSignedIn, isLoaded, user } = useUser();
  const userId = user?.id ?? null;
  // Resultado do sync guardado com a conta do Clerk a que se refere: trocar de conta (ou sair)
  // invalida sozinho, sem zerar estado dentro do effect (isso renderizava em cascata)
  const [sync, setSync] = useState<{ userId: string; ok: boolean; backendUserId: string | null } | null>(null);

  // Garante que o sync só rode UMA vez por conta logada, mesmo que o componente re-renderize várias vezes.
  const sincronizadoParaRef = useRef<string | null>(null);

  useEffect(() => {
    if (!isLoaded) return;

    if (!isSignedIn || !userId) {
      // Usuário deslogou (ou ainda não logou): a próxima sessão sincroniza de novo
      sincronizadoParaRef.current = null;
      // Favoritos da conta que saiu não ficam no aparelho para a próxima pessoa
      esquecerFavoritosDaConta();
      return;
    }

    if (sincronizadoParaRef.current === userId) return;
    sincronizadoParaRef.current = userId;
    rascunhosSoDe(userId);

    api
      .post("/api/users/sync")
      .then((res) => {
        setSync({ userId, ok: true, backendUserId: res.data?.id ? String(res.data.id) : null });
        // Favoritos da conta aparecem em qualquer aparelho
        void sincronizarFavoritos();
      })
      .catch((err) => {
        console.error("[AutoSync] Erro:", err);
        // Mesmo se o /sync falhar (rede, servidor acordando, etc.), liberamos
        // as outras páginas: o filtro do backend (ClerkUserSyncFilter) já
        // sabe criar o usuário sozinho na primeira requisição autenticada
        // que chegar, então não faz sentido travar a UI inteira por causa
        // de uma falha isolada nesse endpoint específico.
        setSync({ userId, ok: false, backendUserId: null });
        // O backend cria o usuário na 1ª chamada autenticada: os favoritos ainda podem sincronizar
        void sincronizarFavoritos();
      });
  }, [isLoaded, isSignedIn, userId]);

  const atual = isSignedIn && sync !== null && sync.userId === userId ? sync : null;
  const isSynced = atual !== null;
  const isSyncing = Boolean(isSignedIn) && !isSynced;
  const syncError = atual !== null && !atual.ok;
  const backendUserId = atual?.backendUserId ?? null;

  return (
    <UserSyncContext.Provider value={{ isSynced, isSyncing, syncError, backendUserId }}>
      {children}
    </UserSyncContext.Provider>
  );
}

/**
 * Hook para páginas que fazem chamadas autenticadas ao backend.
 *
 * Uso:
 *   const { isSynced } = useUserSync();
 *   useEffect(() => {
 *     if (!isSynced) return; // espera o sync inicial terminar
 *     // ... dispara suas chamadas normalmente
 *   }, [isSynced, ...]);
 */
export function useUserSync() {
  return useContext(UserSyncContext);
}