"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Loader2, Save, Scale } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AREAS, type Area } from "@/lib/areas";

export function AreasForm({ iniciais }: { iniciais: Area[] }) {
  const router = useRouter();
  const [marcadas, setMarcadas] = useState<Area[]>(iniciais);
  const [msg, setMsg] = useState<{ ok: boolean; texto: string } | null>(null);
  const [pending, start] = useTransition();

  const alternar = (a: Area) => {
    setMsg(null);
    setMarcadas((m) => (m.includes(a) ? m.filter((x) => x !== a) : [...m, a]));
  };

  function salvar() {
    start(async () => {
      const res = await fetch("/api/configuracao", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ areas: marcadas }),
      }).catch(() => null);
      const d = await res?.json().catch(() => ({}));
      if (!res?.ok) return setMsg({ ok: false, texto: typeof d?.error === "string" ? d.error : "Não foi possível salvar agora." });
      setMsg({ ok: true, texto: "Áreas salvas." });
      router.refresh();
    });
  }

  return (
    <section className="space-y-3 rounded-2xl border border-border bg-card p-4">
      <div className="flex items-center gap-2">
        <Scale className="h-5 w-5 text-primary" />
        <h2 className="font-semibold">Áreas do direito</h2>
      </div>
      <div className="space-y-2">
        {AREAS.map((a) => (
          <label key={a.id} className="flex cursor-pointer items-center gap-3 rounded-xl border border-border/70 px-3 py-2.5 hover:bg-accent/40">
            <input type="checkbox" className="h-4 w-4 accent-[var(--marca)]" checked={marcadas.includes(a.id)} onChange={() => alternar(a.id)} disabled={pending} />
            <span className="text-sm font-medium">{a.rotulo}</span>
            {a.demonstracao && (
              <span className="rounded-md bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-300">demonstração</span>
            )}
          </label>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">
        Modelos de partida: peça a um advogado da área para revisar antes de usar com clientes.
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" onClick={salvar} disabled={pending || marcadas.length === 0}>
          {pending ? <Loader2 className="animate-spin" /> : <Save />} Salvar
        </Button>
        {marcadas.length === 0 && <span className="text-xs text-rose-300">Marque pelo menos uma área.</span>}
        {msg && (
          <span className={`flex items-center gap-1 text-xs ${msg.ok ? "text-emerald-400" : "text-rose-300"}`}>
            {msg.ok && <CheckCircle2 className="h-4 w-4" />} {msg.texto}
          </span>
        )}
      </div>
    </section>
  );
}
