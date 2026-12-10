import { createFileRoute } from "@tanstack/react-router";
import { zodValidator, fallback } from "@tanstack/zod-adapter";
import { z } from "zod";
import { VeiculosListagem } from "@/components/veiculos-listagem";

const schema = z.object({ abrir: fallback(z.string(), "").default("") });

export const Route = createFileRoute("/_authenticated/desativados")({
  validateSearch: zodValidator(schema),
  component: DesativadosPage,
  head: () => ({
    meta: [
      { title: "Veículos desativados | Gestão de Frota" },
      { name: "description", content: "Consulte e edite veículos desativados da frota, com busca e filtros por departamento e etiqueta." },
      { property: "og:title", content: "Veículos desativados | Gestão de Frota" },
      { property: "og:description", content: "Organize os veículos desativados da frota e atualize seu status para reativá-los." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

function DesativadosPage() {
  const search = Route.useSearch();
  return <VeiculosListagem key={search.abrir} aba="desativados" inicial={search} />;
}