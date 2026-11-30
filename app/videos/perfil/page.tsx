import { redirect } from "next/navigation";

/** Era um segundo "perfil" só de vídeos. O perfil é um só (/perfil/{id}); os números do canal ficam na Central. */
export default function PerfilVideosPage() {
  redirect("/videos/meus-videos");
}
