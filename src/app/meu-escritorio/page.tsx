import { redirect } from "next/navigation";
import { usuarioAtual } from "@/lib/usuario-atual";
import { areasDoEscritorio } from "@/lib/configuracao";
import { AreasForm } from "./areas-form";

export const dynamic = "force-dynamic";

export default async function MeuEscritorioPage() {
  const eu = await usuarioAtual();
  if (eu.perfil !== "DONO") redirect("/");
  const areas = await areasDoEscritorio();
  return (
    <div className="space-y-5">
      <section>
        <h1 className="text-2xl font-bold tracking-tight">Meu escritório</h1>
        <p className="text-sm text-muted-foreground">Escolha as áreas do direito que o escritório atende. A ficha e os documentos seguem a área.</p>
      </section>
      <AreasForm iniciais={areas} />
    </div>
  );
}
