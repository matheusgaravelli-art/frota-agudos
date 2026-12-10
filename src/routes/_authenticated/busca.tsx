import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo } from "react";
import { z } from "zod";
import { useQuery } from "@tanstack/react-query";
import {
  listVeiculos,
  statusVeiculoLabel,
  type StatusVeiculo,
  statusVeiculoTone,
  veiculoTitulo,
  SEM_DEPARTAMENTO_LABEL,
} from "@/lib/frota";
import { veiculoCorrespondeBusca } from "@/lib/veiculos-listagem";
import { cn } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Search, Truck } from "lucide-react";

const search = z.object({ q: z.string().optional().default("") });

export const Route = createFileRoute("/_authenticated/busca")({
  head: () => ({ meta: [
    { title: "Busca de veículos | Gestão de Frota" },
    { name: "description", content: "Busque veículos da frota por marca, placa ou patrimônio." },
    { property: "og:title", content: "Busca de veículos | Gestão de Frota" },
    { property: "og:description", content: "Encontre os veículos cadastrados na frota." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  validateSearch: search,
  component: BuscaPage,
});

function BuscaPage() {
  const { q } = Route.useSearch();
  const term = q.trim().toLowerCase();

  const veiculos = useQuery({ queryKey: ["veiculos"], queryFn: listVeiculos });
  const veicMatch = useMemo(() => {
    if (!term) return [];
    return (veiculos.data ?? []).filter((v) => veiculoCorrespondeBusca(v, term));
  }, [veiculos.data, term]);

  const total = veicMatch.length;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl md:text-3xl font-bold tracking-tight flex items-center gap-2">
          <Search className="h-6 w-6" /> Busca
        </h1>
        <p className="text-sm text-muted-foreground mt-1">
          {term ? <>Resultados para <span className="font-semibold text-foreground">"{q}"</span> — {total} encontrado(s)</> : "Digite algo na busca do topo"}
        </p>
      </div>

      {term && total === 0 && (
        <Card><CardContent className="py-12 text-center text-muted-foreground">Nenhum veículo encontrado</CardContent></Card>
      )}

      {veicMatch.length > 0 && (
        <Card>
          <CardHeader className="pb-3"><CardTitle className="text-base flex items-center gap-2"><Truck className="h-4 w-4" /> Veículos ({veicMatch.length})</CardTitle></CardHeader>
          <CardContent className="divide-y">
            {veicMatch.map((v) => (
              <Link
                key={v.id}
                {...(v.status === "desativado"
                  ? { to: "/desativados" as const, search: { abrir: v.id } }
                  : { to: "/veiculos" as const, search: { abrir: v.id } })}
                className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 py-2.5 hover:bg-muted/50 rounded-md px-2 -mx-2 cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="font-medium truncate">{veiculoTitulo(v)}</div>
                  <div className="text-xs text-muted-foreground truncate">
                    Placa: <span className="font-mono">{v.placa || "—"}</span> · Patrimônio: <span className="font-mono">{v.codigo || "—"}</span> · {v.departamento?.trim() || SEM_DEPARTAMENTO_LABEL}
                  </div>
                </div>
                <span className={cn("text-xs border rounded-full px-2 py-0.5 shrink-0", statusVeiculoTone[(v.status ?? "ativo") as StatusVeiculo])}>
                  {statusVeiculoLabel[(v.status ?? "ativo") as StatusVeiculo]}
                </span>
              </Link>
            ))}
          </CardContent>
        </Card>
      )}

    </div>
  );
}
