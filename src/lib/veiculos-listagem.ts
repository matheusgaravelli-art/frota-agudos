import { SEM_TIPO } from "@/lib/tipos-veiculo";
import { ordenarVeiculos, SEM_DEPARTAMENTO, type StatusVeiculo } from "@/lib/frota";

export type AbaVeiculos = "veiculos" | "desativados";

export function pertenceAba(status: StatusVeiculo, aba: AbaVeiculos) {
  return aba === "desativados"
    ? status === "desativado"
    : status === "ativo" || status === "manutencao";
}

type Registro = {
  id: string;
  status: StatusVeiculo;
  codigo?: string | null;
  nome?: string | null;
  placa?: string;
  tipo?: string | null;
  cor?: string | null;
  departamento?: string | null;
  marca_modelo?: string | null;
  observacao?: string | null;
};

/** Minúsculas e sem acentos. */
export function normalizarTexto(s?: string | null) {
  return (s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}
/** Para placa/patrimônio: também sem hífens, pontos e espaços. */
function compactar(s?: string | null) {
  return normalizarTexto(s).replace(/[-.\s]/g, "");
}

/** Cada palavra digitada precisa aparecer em algum dos campos pesquisados. */
export function veiculoCorrespondeBusca(v: Omit<Registro, "id" | "status">, busca: string) {
  const palavras = normalizarTexto(busca).split(/\s+/).filter(Boolean);
  if (!palavras.length) return true;
  const textos = [v.codigo, v.nome, v.placa, v.marca_modelo, v.tipo, v.cor, v.departamento, v.observacao].map(normalizarTexto);
  const compactos = [v.codigo, v.placa].map(compactar);
  return palavras.every((p) => {
    const pc = compactar(p);
    return textos.some((t) => t.includes(p)) || (!!pc && compactos.some((t) => t.includes(pc)));
  });
}

export type FiltroEtiquetas = { selecionadas: string[]; semEtiqueta: boolean; modo: "com" | "sem" };

/** "Com": tem alguma etiqueta marcada (ou nenhuma, se "Sem etiqueta" marcada). "Sem": o contrário. */
export function correspondeEtiquetas(
  veiculoId: string,
  f: FiltroEtiquetas | undefined,
  vinculos: { veiculo_id: string; etiqueta_id: string }[],
) {
  if (!f || (!f.selecionadas.length && !f.semEtiqueta)) return true;
  const minhas = vinculos.filter((x) => x.veiculo_id === veiculoId).map((x) => x.etiqueta_id);
  const bate = (f.semEtiqueta && minhas.length === 0) || f.selecionadas.some((id) => minhas.includes(id));
  return f.modo === "com" ? bate : !bate;
}

export function filtrarVeiculos<T extends Registro>(
  veiculos: T[],
  filtros: {
    aba: AbaVeiculos;
    status: "todos" | StatusVeiculo;
    departamento: string;
    etiqueta?: string;
    etiquetas?: FiltroEtiquetas;
    busca: string;
    tipo?: string;
  },
  vinculos: { veiculo_id: string; etiqueta_id: string }[],
) {
  return ordenarVeiculos(veiculos.filter((v) => {
    if (!pertenceAba(v.status, filtros.aba)) return false;
    if (filtros.status !== "todos" && v.status !== filtros.status) return false;
    const dep = (v.departamento || "").trim();
    if (filtros.departamento === SEM_DEPARTAMENTO && dep) return false;
    if (filtros.departamento !== "todos" && filtros.departamento !== SEM_DEPARTAMENTO && dep !== filtros.departamento) return false;
    const tipo = (v.tipo || "").trim();
    if (filtros.tipo === SEM_TIPO && tipo) return false;
    if (filtros.tipo && filtros.tipo !== "todos" && filtros.tipo !== SEM_TIPO && tipo !== filtros.tipo) return false;
    if (!correspondeEtiquetas(v.id, filtros.etiquetas, vinculos)) return false;
    if (filtros.etiqueta && filtros.etiqueta !== "todos" && !vinculos.some((x) => x.veiculo_id === v.id && x.etiqueta_id === filtros.etiqueta)) return false;
    return veiculoCorrespondeBusca(v, filtros.busca);
  }));
}