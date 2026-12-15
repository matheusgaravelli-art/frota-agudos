import { analisarPP, lerLinhasPP, type LinhaPP, type RelatorioPP } from "@/lib/patrimonio-placa";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { supabase } from "@/integrations/supabase/client";
import { registrarAtividade } from "@/lib/atividades";
import {
  DEPARTAMENTOS,
  SEM_DEPARTAMENTO,
  SEM_DEPARTAMENTO_LABEL,
  valorDepartamento,
  departamentoLivre,
  normalizarDepartamento,
  listVeiculos,
  listEtiquetas,
  listVeiculoEtiquetas,
  type Etiqueta,
  statusVeiculoLabel,
  statusVeiculoTone,
  veiculoLabel,
  veiculoTitulo,
  type Veiculo,
  type StatusVeiculo,
} from "@/lib/frota";
import {
  MAX_FOTOS,
  ANEXO_ACCEPT,
  getFotoUrls,
  removeFoto,
  uploadFoto,
  isPdf,
  nomeDownloadAnexo,
} from "@/lib/veiculo-fotos";
import { AnexoViewer, type AnexoAberto } from "@/components/anexo-viewer";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import { Card, CardContent } from "@/components/ui/card";
import {
  Plus,
  Pencil,
  Trash2,
  Search,
  Upload,
  Camera,
  X,
  ChevronDown,
  Image as ImageIcon,
  FileText,
  Tag,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { filtrarVeiculos, pertenceAba, type AbaVeiculos, type FiltroEtiquetas } from "@/lib/veiculos-listagem";
import { normalizarTipo, SEM_TIPO, SEM_TIPO_LABEL, TIPOS_VEICULO } from "@/lib/tipos-veiculo";

const STATUS_MAP: Record<string, StatusVeiculo> = {
  ativo: "ativo",
  "em manutencao": "manutencao",
  "em manutenção": "manutencao",
  manutencao: "manutencao",
  manutenção: "manutencao",
  desativado: "desativado",
  inativo: "desativado",
};

export type Pendencia = "foto" | "placa" | "departamento" | "patrimonio";
export const pendenciaLabel: Record<Pendencia, string> = {
  foto: "Sem foto", placa: "Sem placa", departamento: "Sem departamento", patrimonio: "Sem patrimônio",
};
export function temPendencia(v: Veiculo, p: Pendencia) {
  if (p === "foto") return !(v.fotos ?? []).length;
  if (p === "placa") return !(v.placa ?? "").trim();
  if (p === "departamento") return !(v.departamento ?? "").trim();
  return !(v.codigo ?? "").trim();
}

export function VeiculosListagem({ aba = "veiculos", inicial }: { aba?: AbaVeiculos; inicial?: { dep?: string; pendencia?: string; abrir?: string; status?: string; tipo?: string } }) {
  const desativados = aba === "desativados";
  const qc = useQueryClient();
  const { data: veiculos = [], isLoading } = useQuery({
    queryKey: ["veiculos"],
    queryFn: listVeiculos,
  });
  const etiquetasQ = useQuery({ queryKey: ["etiquetas"], queryFn: listEtiquetas });
  const vinculosQ = useQuery({ queryKey: ["veiculo_etiquetas"], queryFn: listVeiculoEtiquetas });
  const etiquetas = etiquetasQ.data ?? [];
  const vinculos = vinculosQ.data ?? [];

  const [etiquetasOpen, setEtiquetasOpen] = useState(false);
  const [busca, setBusca] = useState("");
  const [filtroStatus, setFiltroStatus] = useState<"todos" | StatusVeiculo>(
    inicial?.status === "ativo" || inicial?.status === "manutencao" ? inicial.status : "todos",
  );
  const [filtroTipo, setFiltroTipo] = useState<string>(inicial?.tipo || "todos");
  const [filtroDep, setFiltroDep] = useState<string>(inicial?.dep || "todos");
  const [pendencia, setPendencia] = useState<Pendencia | null>(
    inicial?.pendencia && inicial.pendencia in pendenciaLabel ? (inicial.pendencia as Pendencia) : null,
  );
  const [filtroEtq, setFiltroEtq] = useState<FiltroEtiquetas>({ selecionadas: [], semEtiqueta: false, modo: "com" });
  const alternarEtq = (id: string) =>
    setFiltroEtq((f) => ({
      ...f,
      selecionadas: f.selecionadas.includes(id) ? f.selecionadas.filter((x) => x !== id) : [...f.selecionadas, id],
    }));
  const limparEtq = () => setFiltroEtq({ selecionadas: [], semEtiqueta: false, modo: "com" });
  const qtdEtq = filtroEtq.selecionadas.length + (filtroEtq.semEtiqueta ? 1 : 0);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [editing, setEditing] = useState<Veiculo | null>(null);

  const departamentos = [...DEPARTAMENTOS].sort((a, b) => a.localeCompare(b, "pt-BR", { sensitivity: "base" }));

  const veiculosDaAba = veiculos.filter((v) => pertenceAba(v.status, aba));
  const filtered = filtrarVeiculos(veiculos, {
    aba, status: desativados ? "todos" : filtroStatus,
    departamento: filtroDep, etiquetas: filtroEtq, busca, tipo: filtroTipo,
  }, vinculos).filter((v) => !pendencia || temPendencia(v, pendencia));
  const abrirFeito = useRef(false);
  useEffect(() => {
    if (abrirFeito.current || !inicial?.abrir || !veiculos.length) return;
    const alvo = veiculos.find((v) => v.id === inicial.abrir);
    abrirFeito.current = true;
    if (alvo) { setEditing(alvo); setDialogOpen(true); }
  }, [inicial?.abrir, veiculos]);

  const deleteMut = useMutation({
    mutationFn: async (id: string) => {
      const alvo = veiculos.find((v) => v.id === id);
      const { error } = await supabase.from("veiculos").delete().eq("id", id);
      if (error) throw error;
      await registrarAtividade(
        "veiculos",
        "exclusao",
        `Veículo removido: ${alvo?.marca_modelo || alvo?.nome || "sem nome"} — placa ${alvo?.placa ?? "-"}`,
      );
    },
    onSuccess: () => {
      toast.success("Veículo removido");
      qc.invalidateQueries({ queryKey: ["veiculos"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const limparMarca = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("veiculos").update({ duplicado: false }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Marcação de duplicidade removida");
      qc.invalidateQueries({ queryKey: ["veiculos"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const openNew = () => {
    setEditing(null);
    setDialogOpen(true);
  };
  const openEdit = (v: Veiculo) => {
    setEditing(v);
    setDialogOpen(true);
  };

  const marcados = veiculosDaAba.filter((v) => v.duplicado).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold tracking-tight">{desativados ? "Desativados" : "Veículos"}</h1>
          <p className="text-sm text-muted-foreground mt-1">{filtered.length === veiculosDaAba.length ? `${veiculosDaAba.length} ${desativados ? "desativado(s)" : "cadastrado(s)"}` : `${filtered.length} de ${veiculosDaAba.length} ${desativados ? "desativado(s)" : "veículo(s)"}`}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="lg" variant="outline" onClick={() => setEtiquetasOpen(true)} className="gap-2">
            <Tag className="h-4 w-4" /> Etiquetas
          </Button>
          <Button size="lg" variant="outline" onClick={() => setImportOpen(true)} className="gap-2">
            <Upload className="h-4 w-4" /> Importar planilha
          </Button>
          <Button size="lg" onClick={openNew} className="gap-2">
            <Plus className="h-4 w-4" /> Novo veículo
          </Button>
        </div>
      </div>

      {marcados > 0 && (
        <div className="rounded-md border border-warning/40 bg-warning/10 px-4 py-3 text-sm">
          <strong>{marcados}</strong> veículo(s) marcado(s) com <strong>*</strong> por placa repetida
          na última planilha adicionada. Abra cada um, confira os dados e retire a marcação.
        </div>
      )}

      {pendencia && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border bg-muted px-4 py-2 text-sm">
          <span>Mostrando apenas: <strong>{pendenciaLabel[pendencia]}</strong></span>
          <Button size="sm" variant="ghost" onClick={() => setPendencia(null)}>Limpar</Button>
        </div>
      )}

      <div className="flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Buscar por marca/modelo, placa, tipo, cor ou departamento..."
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            className="pl-9 h-11"
          />
        </div>
        <Select value={filtroDep} onValueChange={setFiltroDep}>
          <SelectTrigger className="h-11 w-full sm:w-[230px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="todos">Todos os departamentos</SelectItem>
            <SelectItem value={SEM_DEPARTAMENTO}>{SEM_DEPARTAMENTO_LABEL}</SelectItem>
            {departamentos.map((d) => (
              <SelectItem key={d} value={d}>
                {d}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {!desativados && <Select
          value={filtroStatus}
          onValueChange={(v) => setFiltroStatus(v as typeof filtroStatus)}
        >
          <SelectTrigger className="h-11 w-full sm:w-[190px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="todos">Todos os status</SelectItem>
            <SelectItem value="ativo">Ativo</SelectItem>
            <SelectItem value="manutencao">Em manutenção</SelectItem>
          </SelectContent>
        </Select>}
        <Select value={filtroTipo} onValueChange={setFiltroTipo}>
          <SelectTrigger className="h-11 w-full sm:w-[190px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="todos">Todos os tipos</SelectItem>
            <SelectItem value={SEM_TIPO}>{SEM_TIPO_LABEL}</SelectItem>
            {TIPOS_VEICULO.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}
          </SelectContent>
        </Select>
        <Popover>
          <PopoverTrigger asChild>
            <Button variant="outline" className="h-11 w-full sm:w-[190px] justify-between font-normal">
              <span className="truncate">
                {qtdEtq === 0
                  ? "Todas as etiquetas"
                  : `${filtroEtq.modo === "com" ? "Com" : "Sem"}: ${qtdEtq} etiqueta${qtdEtq > 1 ? "s" : ""}`}
              </span>
              <ChevronDown className="h-4 w-4 shrink-0 opacity-50" />
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-72 p-3" align="start">
            <div className="grid grid-cols-2 gap-1 rounded-md bg-muted p-1 mb-3" role="group" aria-label="Modo do filtro de etiquetas">
              {(["com", "sem"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  aria-pressed={filtroEtq.modo === m}
                  onClick={() => setFiltroEtq((f) => ({ ...f, modo: m }))}
                  className={cn(
                    "h-9 rounded text-sm cursor-pointer",
                    filtroEtq.modo === m ? "bg-background shadow-sm font-medium" : "text-muted-foreground",
                  )}
                >
                  {m === "com" ? "Com" : "Sem"}
                </button>
              ))}
            </div>
            <p className="text-xs text-muted-foreground mb-2">
              {filtroEtq.modo === "com"
                ? "Mostra veículos com pelo menos uma das marcadas."
                : "Esconde veículos com qualquer uma das marcadas."}
            </p>
            <div className="max-h-64 overflow-y-auto space-y-1">
              <label className="flex items-center gap-2 rounded px-2 py-2 hover:bg-accent cursor-pointer text-sm">
                <Checkbox
                  checked={filtroEtq.semEtiqueta}
                  onCheckedChange={(c) => setFiltroEtq((f) => ({ ...f, semEtiqueta: c === true }))}
                />
                Sem etiqueta
              </label>
              {etiquetas.map((e) => (
                <label key={e.id} className="flex items-center gap-2 rounded px-2 py-2 hover:bg-accent cursor-pointer text-sm">
                  <Checkbox checked={filtroEtq.selecionadas.includes(e.id)} onCheckedChange={() => alternarEtq(e.id)} />
                  <span className="h-3 w-3 rounded-full shrink-0" style={{ backgroundColor: e.cor }} />
                  <span className="truncate">{e.nome}</span>
                </label>
              ))}
            </div>
            {qtdEtq > 0 && (
              <Button variant="ghost" size="sm" className="w-full mt-2" onClick={limparEtq}>
                Limpar filtro de etiquetas
              </Button>
            )}
          </PopoverContent>
        </Popover>
      </div>
      {qtdEtq > 0 && (
        <div className="flex flex-wrap items-center gap-2 -mt-2">
          <span className="text-sm text-muted-foreground">
            {filtroEtq.modo === "com" ? "Com etiqueta:" : "Sem etiqueta:"}
          </span>
          {filtroEtq.semEtiqueta && (
            <Badge variant="outline" className="gap-1 pr-1">
              Sem etiqueta
              <button type="button" aria-label="Desmarcar Sem etiqueta" className="cursor-pointer rounded p-0.5 hover:bg-accent"
                onClick={() => setFiltroEtq((f) => ({ ...f, semEtiqueta: false }))}>
                <X className="h-3 w-3" />
              </button>
            </Badge>
          )}
          {etiquetas.filter((e) => filtroEtq.selecionadas.includes(e.id)).map((e) => (
            <Badge key={e.id} variant="outline" className="gap-1 pr-1">
              <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: e.cor }} />
              {e.nome}
              <button type="button" aria-label={`Desmarcar ${e.nome}`} className="cursor-pointer rounded p-0.5 hover:bg-accent"
                onClick={() => alternarEtq(e.id)}>
                <X className="h-3 w-3" />
              </button>
            </Badge>
          ))}
          <Button variant="link" size="sm" className="h-auto p-0" onClick={limparEtq}>Limpar</Button>
        </div>
      )}

      {isLoading ? (
        <p className="text-muted-foreground text-sm">Carregando...</p>
      ) : filtered.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center text-muted-foreground">
            {veiculosDaAba.length === 0
              ? (desativados ? "Nenhum veículo desativado." : "Nenhum veículo cadastrado ainda.")
              : "Nenhum veículo encontrado"}
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 items-start">
          {filtered.map((v) => (
            <VeiculoCard
              key={v.id}
              veiculo={v}
              etiquetas={etiquetas.filter((e) =>
                vinculos.some((x) => x.veiculo_id === v.id && x.etiqueta_id === e.id),
              )}
              onEditar={() => openEdit(v)}
              onExcluir={() => {
                if (confirm(`Excluir ${veiculoTitulo(v)} (${v.placa})?`)) deleteMut.mutate(v.id);
              }}
              onLimparMarca={() => limparMarca.mutate(v.id)}
            />
          ))}
        </div>
      )}

      <VeiculoDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        editing={editing}
        veiculos={veiculos}
        etiquetas={etiquetas}
      />
      <ImportarDialog open={importOpen} onOpenChange={setImportOpen} />
      <EtiquetasDialog open={etiquetasOpen} onOpenChange={setEtiquetasOpen} etiquetas={etiquetas} />
    </div>
  );
}

/** Tamanho da fonte do título conforme o comprimento, para nunca cortar o nome. */
function tituloClasse(titulo: string) {
  if (titulo.length <= 18) return "text-lg";
  if (titulo.length <= 28) return "text-base";
  if (titulo.length <= 40) return "text-sm";
  return "text-xs";
}

function VeiculoCard({
  veiculo: v,
  etiquetas,
  onEditar,
  onExcluir,
  onLimparMarca,
}: {
  veiculo: Veiculo;
  etiquetas: Etiqueta[];
  onEditar: () => void;
  onExcluir: () => void;
  onLimparMarca: () => void;
}) {
  const [aberto, setAberto] = useState(false);
  const [urls, setUrls] = useState<string[]>([]);
  const [anexoAberto, setAnexoAberto] = useState<AnexoAberto>(null);
  const st = (v.status ?? "ativo") as StatusVeiculo;
  const titulo = veiculoTitulo(v);
  const fotos = v.fotos ?? [];

  useEffect(() => {
    if (!aberto || fotos.length === 0) return;
    let ativo = true;
    getFotoUrls(fotos)
      .then((u) => ativo && setUrls(u))
      .catch(() => ativo && setUrls([]));
    return () => {
      ativo = false;
    };
  }, [aberto, v.id, fotos.length]);

  return (
    <Card>
      <CardContent className="pt-5 space-y-3">
        <button
          type="button"
          onClick={() => setAberto((a) => !a)}
          aria-expanded={aberto}
          className="w-full text-left flex items-start justify-between gap-2"
        >
          <div className="min-w-0">
            <div className={cn("font-semibold leading-snug break-words", tituloClasse(titulo))}>
              {v.duplicado && (
                <span className="text-destructive mr-1" title="Placa repetida na importação">
                  *
                </span>
              )}
              {titulo}
            </div>
            <div className="text-sm font-mono text-muted-foreground uppercase mt-0.5">{v.placa}</div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            {etiquetas.length > 0 && (
              <span className="flex items-center gap-0.5 mr-0.5">
                {etiquetas.map((e) => (
                  <span
                    key={e.id}
                    title={e.nome}
                    aria-label={`Etiqueta ${e.nome}`}
                    className="h-2.5 w-2.5 rounded-full border border-border"
                    style={{ backgroundColor: e.cor }}
                  />
                ))}
              </span>
            )}
            <span
              className={cn(
                "text-xs px-2 py-0.5 rounded-full border font-medium",
                statusVeiculoTone[st],
              )}
            >
              {statusVeiculoLabel[st]}
            </span>
            <ChevronDown
              className={cn("h-4 w-4 text-muted-foreground transition-transform", aberto && "rotate-180")}
            />
          </div>
        </button>

        {aberto && (
          <div className="space-y-3 border-t pt-3">
            {fotos.length > 0 ? (
              <div className="grid grid-cols-2 gap-2">
                {fotos.map((p, i) =>
                  urls[i] ? (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setAnexoAberto({ url: urls[i], path: p, nome: nomeDownloadAnexo(v, fotos, p) })}
                      className="block w-full rounded-md border overflow-hidden"
                      title="Ver em tamanho ampliado"
                    >
                      {isPdf(p) ? (
                        <span className="flex h-28 w-full items-center justify-center gap-2 bg-muted text-xs font-medium">
                          <FileText className="h-4 w-4" /> Ver PDF
                        </span>
                      ) : (
                        <img
                          src={urls[i]}
                          alt={`Anexo do veículo ${titulo}`}
                          loading="lazy"
                          className="w-full h-28 object-cover"
                        />
                      )}
                    </button>
                  ) : (
                    <div key={p} className="w-full h-28 rounded-md border bg-muted" />
                  ),
                )}
              </div>
            ) : (
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <ImageIcon className="h-3.5 w-3.5" /> Nenhuma foto anexada
              </div>
            )}

            <div className="text-sm space-y-1">
              {v.tipo && (
                <div>
                  <span className="text-muted-foreground">Tipo:</span> {v.tipo}
                </div>
              )}
              {v.cor && (
                <div>
                  <span className="text-muted-foreground">Cor:</span> {v.cor}
                </div>
              )}
              <div>
                <span className="text-muted-foreground">Departamento:</span>{" "}
                {v.departamento?.trim() || SEM_DEPARTAMENTO_LABEL}
              </div>
              {v.observacao && (
                <div>
                  <span className="text-muted-foreground">Observação:</span> {v.observacao}
                </div>
              )}
              {etiquetas.length > 0 && (
                <div className="flex flex-wrap gap-1 pt-1">
                  {etiquetas.map((e) => (
                    <span
                      key={e.id}
                      className="text-xs px-2 py-0.5 rounded-full border flex items-center gap-1"
                    >
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: e.cor }}
                      />
                      {e.nome}
                    </span>
                  ))}
                </div>
              )}
              <div className="text-xs text-muted-foreground pt-1">
                Patrimônio: {v.codigo?.trim() || "—"}
              </div>
            </div>

            {v.duplicado && (
              <Button variant="outline" size="sm" onClick={onLimparMarca} className="h-9 w-full">
                Retirar marcação de duplicidade
              </Button>
            )}

            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={onEditar} className="flex-1 gap-1 h-10">
                <Pencil className="h-3.5 w-3.5" /> Editar / fotos
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={onExcluir}
                aria-label="Excluir veículo"
                className="gap-1 h-10 text-destructive hover:text-destructive"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        )}
        <AnexoViewer anexo={anexoAberto} onClose={() => setAnexoAberto(null)} />
      </CardContent>
    </Card>
  );
}

function VeiculoDialog({
  open,
  onOpenChange,
  editing,
  veiculos,
  etiquetas,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  editing: Veiculo | null;
  veiculos: Veiculo[];
  etiquetas: Etiqueta[];
}) {
  const qc = useQueryClient();
  const [status, setStatus] = useState<StatusVeiculo>(editing?.status ?? "ativo");
  const [departamento, setDepartamento] = useState<string>(
    valorDepartamento(editing),
  );
  const [fotos, setFotos] = useState<string[]>(editing?.fotos ?? []);
  const [limite, setLimite] = useState<number>(editing?.max_anexos ?? MAX_FOTOS);
  const [selecionadas, setSelecionadas] = useState<string[]>([]);
  const [anexoAberto, setAnexoAberto] = useState<AnexoAberto>(null);
  const [urls, setUrls] = useState<string[]>([]);
  const [enviando, setEnviando] = useState(false);
  const cameraRef = useRef<HTMLInputElement>(null);
  const galeriaRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setStatus(editing?.status ?? "ativo");
    // Sempre reinicia o departamento com o valor do veículo aberto,
    // para nunca herdar o departamento do veículo editado anteriormente.
    setDepartamento(valorDepartamento(editing));
    setFotos(editing?.fotos ?? []);
    setLimite(editing?.max_anexos ?? MAX_FOTOS);
    if (editing) {
      supabase
        .from("veiculo_etiquetas")
        .select("etiqueta_id")
        .eq("veiculo_id", editing.id)
        .then(({ data }) => setSelecionadas((data ?? []).map((d) => d.etiqueta_id)));
    } else {
      setSelecionadas([]);
    }
  }, [open, editing]);

  const liberarEspaco = async () => {
    const novo = limite + 1;
    setLimite(novo);
    if (editing) {
      const { error } = await supabase
        .from("veiculos")
        .update({ max_anexos: novo })
        .eq("id", editing.id);
      if (error) {
        toast.error(`Não foi possível liberar o espaço: ${error.message}`);
        return;
      }
      qc.invalidateQueries({ queryKey: ["veiculos"] });
    }
    toast.success("Mais um espaço de anexo liberado");
  };

  const alternarEtiqueta = async (etiquetaId: string) => {
    if (!editing) {
      toast.error("Salve o veículo primeiro para aplicar etiquetas.");
      return;
    }
    const jaTem = selecionadas.includes(etiquetaId);
    const { error } = jaTem
      ? await supabase
          .from("veiculo_etiquetas")
          .delete()
          .eq("veiculo_id", editing.id)
          .eq("etiqueta_id", etiquetaId)
      : await supabase
          .from("veiculo_etiquetas")
          .insert({ veiculo_id: editing.id, etiqueta_id: etiquetaId });
    if (error) {
      toast.error(`Não foi possível atualizar a etiqueta: ${error.message}`);
      return;
    }
    setSelecionadas((s) => (jaTem ? s.filter((x) => x !== etiquetaId) : [...s, etiquetaId]));
    qc.invalidateQueries({ queryKey: ["veiculo_etiquetas"] });
  };

  useEffect(() => {
    let ativo = true;
    getFotoUrls(fotos)
      .then((u) => ativo && setUrls(u))
      .catch(() => ativo && setUrls([]));
    return () => {
      ativo = false;
    };
  }, [fotos]);

  const salvarFotos = async (novas: string[]) => {
    setFotos(novas);
    if (editing) {
      const { error } = await supabase
        .from("veiculos")
        .update({ fotos: novas })
        .eq("id", editing.id);
      if (error) throw error;
      qc.invalidateQueries({ queryKey: ["veiculos"] });
    }
  };

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    if (!editing) {
      toast.error("Salve o veículo primeiro para anexar as fotos.");
      return;
    }
    const espaco = limite - fotos.length;
    if (espaco <= 0) {
      toast.error(
        `Limite de ${limite} anexo(s) atingido. Use "Adicionar mais espaço de foto" para liberar outro.`,
      );
      return;
    }
    setEnviando(true);
    try {
      const escolhidas = Array.from(files).slice(0, espaco);
      const paths: string[] = [];
      for (const f of escolhidas) {
        paths.push(await uploadFoto(editing.id, f));
      }
      await salvarFotos([...fotos, ...paths]);
      toast.success("Foto adicionada");
    } catch (e) {
      toast.error(`Não foi possível enviar a foto: ${(e as Error).message}`);
    } finally {
      setEnviando(false);
      if (cameraRef.current) cameraRef.current.value = "";
      if (galeriaRef.current) galeriaRef.current.value = "";
    }
  };

  const excluirFoto = async (path: string) => {
    try {
      await removeFoto(path);
      await salvarFotos(fotos.filter((p) => p !== path));
      toast.success("Foto removida");
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const submit = useMutation({
    mutationFn: async (form: {
      codigo: string;
      tipo: string | null;
      cor: string | null;
      marca_modelo: string | null;
      departamento: string | null;
      placa: string;
      status: StatusVeiculo;
      observacao: string | null;
    }) => {
      if (editing) {
        const { error } = await supabase.from("veiculos").update(form).eq("id", editing.id);
        if (error) throw error;
        await registrarAtividade(
          "veiculos",
          "edicao",
          `Veículo editado: ${form.marca_modelo || "sem nome"} — placa ${form.placa || "-"}`,
        );
      } else {
        const { error } = await supabase.from("veiculos").insert({ ...form, fotos: [] });
        if (error) throw error;
        await registrarAtividade(
          "veiculos",
          "criacao",
          `Veículo cadastrado: ${form.marca_modelo || "sem nome"} — placa ${form.placa || "-"}`,
        );
      }
    },
    onSuccess: () => {
      toast.success(editing ? "Veículo atualizado" : "Veículo cadastrado");
      qc.invalidateQueries({ queryKey: ["veiculos"] });
      onOpenChange(false);
    },
    onError: (e: Error) => toast.error(`Não foi possível salvar: ${e.message}`),
  });

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const codigo = String(fd.get("codigo") || "").trim();
    const placa = String(fd.get("placa") || "")
      .trim()
      .toUpperCase();
    const texto = (k: string) => {
      const v = String(fd.get(k) || "").trim();
      return v || null;
    };
    const tipo = normalizarTipo(texto("tipo"));
    const cor = texto("cor");
    const marca_modelo = texto("marca_modelo");
    const observacao = texto("observacao");
    const depSalvo = departamento && departamento !== SEM_DEPARTAMENTO ? departamento : null;
    const camposPreenchiveis = [codigo, placa, tipo, cor, marca_modelo, depSalvo, observacao];
    const algumPreenchido = camposPreenchiveis.some((v) => v && String(v).trim());
    if (!algumPreenchido) {
      toast.error("Preencha ao menos um campo para salvar o veículo.");
      return;
    }
    if (placa) {
      const repetida = veiculos.find(
        (v) => (v.placa || "").trim().toUpperCase() === placa && v.id !== editing?.id,
      );
      if (repetida) {
        toast.error("Placa já cadastrada no sistema", {
          description: `A placa ${placa} pertence ao veículo ${veiculoTitulo(repetida)} (Patrimônio ${repetida.codigo || "—"}). Corrija a placa para continuar.`,
        });
        return;
      }
    }
    submit.mutate({
      codigo,
      placa,
      tipo,
      cor,
      marca_modelo,
      departamento: depSalvo,
      observacao,
      status,
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{editing ? "Veículo" : "Novo veículo"}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4" key={editing?.id ?? "new"}>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="codigo">Patrimônio</Label>
              <Input
                id="codigo"
                name="codigo"
                className="h-11"
                defaultValue={editing?.codigo ?? ""}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="placa">Placa</Label>
              <Input
                id="placa"
                name="placa"
                defaultValue={editing?.placa ?? ""}
                className="uppercase font-mono h-11"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="tipo">Tipo</Label>
              <Select name="tipo" defaultValue={normalizarTipo(editing?.tipo) ?? SEM_TIPO}>
                <SelectTrigger id="tipo" className="h-11"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={SEM_TIPO}>{SEM_TIPO_LABEL}</SelectItem>
                  {TIPOS_VEICULO.map((t) => (
                    <SelectItem key={t} value={t}>{t}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="cor">Cor</Label>
              <Input id="cor" name="cor" className="h-11" defaultValue={editing?.cor ?? ""} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="marca_modelo">Marca / Modelo</Label>
              <Input
                id="marca_modelo"
                name="marca_modelo"
                placeholder="Ex.: Fiat Strada"
                className="h-11"
                defaultValue={editing?.marca_modelo ?? ""}
              />
            </div>
            <div className="space-y-2">
              <Label>Dep. (secretaria responsável)</Label>
              <Select value={departamento} onValueChange={setDepartamento}>
                <SelectTrigger className="h-11">
                  <SelectValue placeholder="Selecione a secretaria" />
                </SelectTrigger>
                <SelectContent>
                  {DEPARTAMENTOS.map((d) => (
                    <SelectItem key={d} value={d}>
                      {d}
                    </SelectItem>
                  ))}
                  {departamentoLivre({ departamento }) && (
                    <SelectItem value={departamento}>
                      {departamentoLivre({ departamento })}
                    </SelectItem>
                  )}
                  <SelectItem value={SEM_DEPARTAMENTO}>{SEM_DEPARTAMENTO_LABEL}</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-2">
            <Label>Status</Label>
            <Select value={status} onValueChange={(v) => setStatus(v as StatusVeiculo)}>
              <SelectTrigger className="h-11">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ativo">Ativo</SelectItem>
                <SelectItem value="manutencao">Em manutenção</SelectItem>
                <SelectItem value="desativado">Desativado</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="observacao">Observação (opcional)</Label>
            <Textarea
              id="observacao"
              name="observacao"
              rows={3}
              placeholder="Anote aqui qualquer informação extra sobre o veículo"
              defaultValue={editing?.observacao ?? ""}
            />
          </div>

          <div className="space-y-2 border-t pt-4">
            <Label>Etiquetas</Label>
            {etiquetas.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                Nenhuma etiqueta criada ainda. Use o botão "Etiquetas" na lista de veículos.
              </p>
            ) : !editing ? (
              <p className="text-xs text-muted-foreground">
                Salve o veículo para aplicar etiquetas.
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {etiquetas.map((e) => {
                  const ativa = selecionadas.includes(e.id);
                  return (
                    <button
                      key={e.id}
                      type="button"
                      onClick={() => alternarEtiqueta(e.id)}
                      className={cn(
                        "text-sm px-3 py-1.5 rounded-full border flex items-center gap-2",
                        ativa ? "bg-accent border-foreground/30" : "text-muted-foreground",
                      )}
                    >
                      <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: e.cor }} />
                      {e.nome}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="space-y-2 border-t pt-4">
            <Label>
              Anexos do veículo — fotos ou PDF ({fotos.length}/{limite})
            </Label>
            {!editing ? (
              <p className="text-xs text-muted-foreground">
                Salve o veículo para poder anexar as fotos ou PDFs.
              </p>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-3">
                  {fotos.map((path, i) => (
                    <div key={path} className="relative rounded-md overflow-hidden border">
                      {urls[i] ? (
                        <button
                          type="button"
                          onClick={() => setAnexoAberto({ url: urls[i], path, nome: nomeDownloadAnexo(editing, fotos, path) })}
                          className="block w-full"
                          title="Ver em tamanho ampliado"
                        >
                          {isPdf(path) ? (
                            <span className="flex h-32 w-full items-center justify-center gap-2 bg-muted text-xs font-medium">
                              <FileText className="h-4 w-4" /> Ver PDF
                            </span>
                          ) : (
                            <img
                              src={urls[i]}
                              alt={`Anexo ${i + 1} do veículo ${veiculoLabel(editing)}`}
                              className="w-full h-32 object-cover"
                              loading="lazy"
                            />
                          )}
                        </button>
                      ) : (
                        <div className="w-full h-32 bg-muted" />
                      )}
                      <button
                        type="button"
                        onClick={() => excluirFoto(path)}
                        aria-label="Remover foto"
                        className="absolute top-1 right-1 rounded-full bg-background/90 border p-1"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
                {fotos.length < limite && (
                  <div className="flex flex-wrap gap-2">
                    <input
                      ref={cameraRef}
                      type="file"
                      accept={ANEXO_ACCEPT}
                      capture="environment"
                      className="hidden"
                      onChange={(e) => handleFiles(e.target.files)}
                    />
                    <input
                      ref={galeriaRef}
                      type="file"
                      accept={ANEXO_ACCEPT}
                      multiple
                      className="hidden"
                      onChange={(e) => handleFiles(e.target.files)}
                    />
                    <Button
                      type="button"
                      variant="outline"
                      className="gap-2 h-11 flex-1"
                      disabled={enviando}
                      onClick={() => cameraRef.current?.click()}
                    >
                      <Camera className="h-4 w-4" /> Tirar foto
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      className="gap-2 h-11 flex-1"
                      disabled={enviando}
                      onClick={() => galeriaRef.current?.click()}
                    >
                      <ImageIcon className="h-4 w-4" /> Escolher arquivo
                    </Button>
                  </div>
                )}
                <Button
                  type="button"
                  variant="ghost"
                  className="gap-2 h-10 w-full"
                  onClick={liberarEspaco}
                >
                  <Plus className="h-4 w-4" /> Adicionar mais espaço de foto
                </Button>
                {enviando && <p className="text-xs text-muted-foreground">Enviando anexo...</p>}
                <AnexoViewer anexo={anexoAberto} onClose={() => setAnexoAberto(null)} />
              </>
            )}
          </div>

          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Fechar
            </Button>
            <Button type="submit" disabled={submit.isPending}>
              {submit.isPending ? "Salvando..." : "Salvar"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ImportarDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const qc = useQueryClient();
  const [processando, setProcessando] = useState(false);
  const [modo, setModo] = useState<"substituir" | "adicionar" | "complementar" | "patrimonio">("adicionar");
  const [relPP, setRelPP] = useState<RelatorioPP | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [previa, setPrevia] = useState<{
    updates: Map<string, Record<string, string>>;
    naoEncontrados: string[];
  } | null>(null);
  const [resultado, setResultado] = useState<{ atualizados: number; naoEncontrados: string[] } | null>(null);

  useEffect(() => {
    if (!open) {
      setPrevia(null);
      setResultado(null);
      setRelPP(null);
    }
  }, [open]);

  const importarPatrimonio = async (file: File) => {
    setProcessando(true);
    try {
      const XLSX = await import("xlsx");
      const buf = await file.arrayBuffer();
      const csv = /\.csv$/i.test(file.name);
      // raw no CSV: mantém tudo como texto (zeros à esquerda, sem virar número/data)
      const wb = XLSX.read(buf, { type: "array", raw: csv, cellDates: false });
      const sheet = wb.Sheets[wb.SheetNames[0]!]!;
      const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, raw: false, defval: "" });
      const linhas = lerLinhasPP(rows);
      if (linhas.length === 0) {
        toast.error("A planilha está vazia. Use duas colunas: Placa e Patrimônio.");
        return;
      }
      const { data: existentes, error } = await supabase.from("veiculos").select("id, placa, codigo");
      if (error) throw error;
      const rel = analisarPP(linhas, existentes ?? []);
      const ok: typeof rel.sucesso = [];
      for (const l of rel.sucesso) {
        // só grava se o veículo continua sem patrimônio
        const { data, error: upErr } = await supabase
          .from("veiculos")
          .update({ codigo: l.patrimonio })
          .eq("id", l.veiculoId)
          .or("codigo.is.null,codigo.eq.")
          .select("id");
        if (upErr) throw upErr;
        if (data && data.length > 0) ok.push(l);
        else rel.jaTemOutro.push({ ...l, atual: "alterado por outra pessoa durante a importação" });
      }
      rel.sucesso = ok;
      if (ok.length > 0) {
        void registrarAtividade("veiculos", "edicao", `Patrimônio preenchido pela placa em ${ok.length} veículo(s)`);
      }
      qc.invalidateQueries({ queryKey: ["veiculos"] });
      setRelPP(rel);
      toast.success(`${ok.length} patrimônio(s) preenchido(s).`);
    } catch (e) {
      toast.error(`Não foi possível importar: ${(e as Error).message}`);
    } finally {
      setProcessando(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const confirmarComplemento = async () => {
    if (!previa) return;
    setProcessando(true);
    try {
      let n = 0;
      for (const [id, campos] of previa.updates) {
        const { error } = await supabase.from("veiculos").update(campos as never).eq("id", id);
        if (error) throw error;
        n++;
      }
      qc.invalidateQueries({ queryKey: ["veiculos"] });
      toast.success(`${n} veículo(s) atualizado(s).`);
      setResultado({ atualizados: n, naoEncontrados: previa.naoEncontrados });
      setPrevia(null);
    } catch (e) {
      toast.error(`Não foi possível atualizar: ${(e as Error).message}`);
    } finally {
      setProcessando(false);
    }
  };

  const pick = (row: Record<string, unknown>, chaves: string[]) => {
    for (const k of Object.keys(row)) {
      const norm = k
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replace(/[^a-z]/g, "");
      if (chaves.includes(norm)) {
        const v = row[k];
        if (v === null || v === undefined) return "";
        return String(v).trim();
      }
    }
    return "";
  };

  const importar = async (file: File) => {
    setProcessando(true);
    try {
      const XLSX = await import("xlsx");
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: "array" });
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: "" });

      const registros = rows
        .map((r) => {
          const codigo = pick(r, ["patrimonio", "idveiculo", "id", "codigo"]);
          const placa = pick(r, ["placa"]).toUpperCase();
          const statusTxt = pick(r, ["status"]).toLowerCase();
          return {
            codigo: codigo || null,
            nome: null,
            tipo: normalizarTipo(pick(r, ["tipo"])),
            cor: pick(r, ["cor"]) || null,
            marca_modelo: pick(r, ["marcamodelo", "marca", "modelo"]) || null,
            departamento: normalizarDepartamento(pick(r, ["dep", "departamento", "secretaria"])),
            placa,
            status: STATUS_MAP[statusTxt] ?? "ativo",
            fotos: [] as string[],
          };
        })
        .filter((r) => r.codigo || r.placa);

      if (registros.length === 0) {
        toast.error(
          "Nenhuma linha válida encontrada. Verifique se a planilha tem as colunas: Patrimônio (ou ID Veículo), Tipo, Cor, Dep., Placa, Status.",
        );
        return;
      }

      if (modo === "complementar") {
        const { data: existentes, error: exErr } = await supabase
          .from("veiculos")
          .select("id, placa, codigo");
        if (exErr) throw exErr;
        const porPlaca = new Map<string, string>();
        const porCodigo = new Map<string, string>();
        (existentes ?? []).forEach((e) => {
          if (e.placa) porPlaca.set(String(e.placa).toUpperCase().trim(), e.id);
          if (e.codigo) porCodigo.set(String(e.codigo).trim().toUpperCase(), e.id);
        });
        const updates = new Map<string, Record<string, string>>();
        const naoEncontrados: string[] = [];
        rows.forEach((r, idx) => {
          const codigo = pick(r, ["patrimonio", "idveiculo", "id", "codigo"]);
          const placa = pick(r, ["placa"]).toUpperCase();
          if (!codigo && !placa) return;
          const id = placa ? porPlaca.get(placa) : porCodigo.get(codigo.toUpperCase());
          if (!id) {
            naoEncontrados.push(
              `Linha ${idx + 2}: ${placa ? `Placa ${placa}` : `Patrimônio ${codigo}`}`,
            );
            return;
          }
          const campos: Record<string, string> = {};
          if (codigo) campos.codigo = codigo;
          if (placa) campos.placa = placa;
          const tipo = normalizarTipo(pick(r, ["tipo"]));
          if (tipo) campos.tipo = tipo;
          const cor = pick(r, ["cor"]);
          if (cor) campos.cor = cor;
          const mm = pick(r, ["marcamodelo", "marca", "modelo"]);
          if (mm) campos.marca_modelo = mm;
          const dep = pick(r, ["dep", "departamento", "secretaria"]);
          const depNorm = normalizarDepartamento(dep);
          if (depNorm) campos.departamento = depNorm;
          const st = STATUS_MAP[pick(r, ["status"]).toLowerCase()];
          if (st) campos.status = st;
          const obs = pick(r, ["observacao", "observacoes", "obs"]);
          if (obs) campos.observacao = obs;
          if (Object.keys(campos).length === 0) return;
          updates.set(id, { ...(updates.get(id) ?? {}), ...campos });
        });
        setPrevia({ updates, naoEncontrados });
        return;
      }

      if (modo === "substituir") {
        const { error: delErr } = await supabase.from("veiculos").delete().not("id", "is", null);
        if (delErr) throw delErr;

        for (let i = 0; i < registros.length; i += 200) {
          const { error } = await supabase.from("veiculos").insert(registros.slice(i, i + 200));
          if (error) throw error;
        }
        qc.invalidateQueries({ queryKey: ["veiculos"] });
        toast.success(`${registros.length} veículo(s) importado(s), substituindo a lista anterior.`);
        onOpenChange(false);
        return;
      }

      // Apenas adicionar: não cria registro repetido, apenas marca o existente com "*"
      const { data: existentes, error: exErr } = await supabase
        .from("veiculos")
        .select("id, placa");
      if (exErr) throw exErr;

      const mapaPlacas = new Map<string, string>();
      (existentes ?? []).forEach((e) => {
        if (e.placa) mapaPlacas.set(String(e.placa).toUpperCase().trim(), e.id);
      });

      const novos: typeof registros = [];
      const idsDuplicados = new Set<string>();
      const placasNovas = new Set<string>();

      for (const r of registros) {
        const placa = r.placa.trim();
        const jaExiste = placa ? mapaPlacas.get(placa) : undefined;
        if (jaExiste) {
          idsDuplicados.add(jaExiste);
          continue;
        }
        if (placa && placasNovas.has(placa)) continue;
        if (placa) placasNovas.add(placa);
        novos.push(r);
      }

      for (let i = 0; i < novos.length; i += 200) {
        const lote = novos.slice(i, i + 200);
        if (lote.length === 0) continue;
        const { error } = await supabase.from("veiculos").insert(lote);
        if (error) throw error;
      }

      if (idsDuplicados.size > 0) {
        const { error } = await supabase
          .from("veiculos")
          .update({ duplicado: true })
          .in("id", Array.from(idsDuplicados));
        if (error) throw error;
      }

      qc.invalidateQueries({ queryKey: ["veiculos"] });
      toast.success(
        `${novos.length} veículo(s) adicionado(s).` +
          (idsDuplicados.size > 0
            ? ` ${idsDuplicados.size} placa(s) já cadastrada(s) foram marcadas com * para você conferir.`
            : ""),
      );
      onOpenChange(false);
    } catch (e) {
      toast.error(`Não foi possível importar: ${(e as Error).message}`);
    } finally {
      setProcessando(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Importar veículos por planilha</DialogTitle>
          <DialogDescription>
            A planilha (Excel ou CSV) deve ter as colunas: Patrimônio (ou ID Veículo), Tipo, Cor, Marca/Modelo,
            Dep., Placa, Status. Cada linha vira um veículo.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label>O que fazer com os dados atuais?</Label>
            <button
              type="button"
              onClick={() => setModo("substituir")}
              className={cn(
                "w-full text-left rounded-md border p-3 text-sm transition-colors",
                modo === "substituir" ? "border-primary bg-accent" : "hover:bg-accent/50",
              )}
            >
              <span className="font-medium">1. Substituir todos os dados</span>
              <span className="block text-muted-foreground mt-1">
                Apaga os veículos cadastrados e usa somente os da nova planilha.
              </span>
            </button>
            <button
              type="button"
              onClick={() => setModo("adicionar")}
              className={cn(
                "w-full text-left rounded-md border p-3 text-sm transition-colors",
                modo === "adicionar" ? "border-primary bg-accent" : "hover:bg-accent/50",
              )}
            >
              <span className="font-medium">2. Apenas adicionar os novos</span>
              <span className="block text-muted-foreground mt-1">
                Mantém tudo que já existe. Se a placa já estiver cadastrada, nenhum registro novo é
                criado — o veículo existente recebe um <strong>*</strong> para você conferir e
                corrigir.
              </span>
            </button>
            <button
              type="button"
              onClick={() => setModo("complementar")}
              className={cn(
                "w-full text-left rounded-md border p-3 text-sm transition-colors",
                modo === "complementar" ? "border-primary bg-accent" : "hover:bg-accent/50",
              )}
            >
              <span className="font-medium">3. Complementar veículos existentes</span>
              <span className="block text-muted-foreground mt-1">
                Encontra cada veículo pela Placa (ou pelo Patrimônio, se não houver placa) e
                atualiza só o que estiver preenchido na planilha. Células vazias não apagam nada e
                nenhum veículo novo é criado.
              </span>
            </button>
            <button
              type="button"
              onClick={() => setModo("patrimonio")}
              className={cn(
                "w-full text-left rounded-md border p-3 text-sm transition-colors",
                modo === "patrimonio" ? "border-primary bg-accent" : "hover:bg-accent/50",
              )}
            >
              <span className="font-medium">4. Preencher Patrimônio pela Placa</span>
              <span className="block text-muted-foreground mt-1">
                Planilha com 2 colunas: Placa e Patrimônio (com ou sem cabeçalho). Preenche só o
                Patrimônio de veículos que ainda não têm. Nada mais é alterado e, em caso de dúvida,
                o veículo fica como está e aparece no relatório.
              </span>
            </button>
          </div>
          {relPP && <RelatorioPatrimonio rel={relPP} />}
          {previa && (
            <div className="rounded-md border p-3 text-sm space-y-2 bg-muted/40">
              <p className="font-medium">Resumo antes de confirmar</p>
              <p><strong>{previa.updates.size}</strong> veículo(s) serão atualizados.</p>
              <p><strong>{previa.naoEncontrados.length}</strong> linha(s) não encontradas no sistema.</p>
              {previa.naoEncontrados.length > 0 && (
                <ul className="max-h-32 overflow-auto text-xs text-muted-foreground list-disc pl-4">
                  {previa.naoEncontrados.map((t) => <li key={t}>{t}</li>)}
                </ul>
              )}
              <div className="flex gap-2 pt-1">
                <Button type="button" variant="outline" className="flex-1" onClick={() => setPrevia(null)}>
                  Cancelar
                </Button>
                <Button
                  type="button"
                  className="flex-1"
                  disabled={processando || previa.updates.size === 0}
                  onClick={confirmarComplemento}
                >
                  {processando ? "Atualizando..." : "Confirmar atualização"}
                </Button>
              </div>
            </div>
          )}
          {resultado && (
            <div className="rounded-md border p-3 text-sm space-y-2">
              <p><strong>{resultado.atualizados}</strong> veículo(s) atualizado(s).</p>
              {resultado.naoEncontrados.length > 0 ? (
                <>
                  <p className="font-medium">Não encontrados ({resultado.naoEncontrados.length}) — confira:</p>
                  <ul className="max-h-40 overflow-auto text-xs text-muted-foreground list-disc pl-4">
                    {resultado.naoEncontrados.map((t) => <li key={t}>{t}</li>)}
                  </ul>
                </>
              ) : (
                <p className="text-muted-foreground">Todas as linhas foram encontradas.</p>
              )}
            </div>
          )}
          <input
            ref={fileRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) (modo === "patrimonio" ? importarPatrimonio(f) : importar(f));
            }}
          />
          <Button
            type="button"
            className="w-full h-12 gap-2"
            disabled={processando}
            onClick={() => {
              setPrevia(null);
              setResultado(null);
              setRelPP(null);
              if (
                modo === "substituir" &&
                !confirm("Isso apaga todos os veículos já cadastrados. Deseja continuar?")
              )
                return;
              fileRef.current?.click();
            }}
          >
            <Upload className="h-4 w-4" />
            {processando
              ? "Importando..."
              : modo === "substituir"
                ? "Escolher planilha e substituir tudo"
                : modo === "complementar"
                  ? "Escolher planilha e ver resumo"
                  : modo === "patrimonio"
                  ? "Escolher planilha e preencher Patrimônio"
                  : "Escolher planilha e adicionar"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function RelatorioPatrimonio({ rel }: { rel: RelatorioPP }) {
  const cats: { titulo: string; itens: (LinhaPP & { atual?: string })[] }[] = [
    { titulo: "1. Preenchidos com sucesso", itens: rel.sucesso },
    { titulo: "2. Placa não encontrada no sistema", itens: rel.naoEncontrada },
    { titulo: "3. Placa repetida na planilha", itens: rel.placaRepetida },
    { titulo: "4. Patrimônio repetido ou já usado por outro veículo", itens: rel.patrimonioRepetido },
    { titulo: "5. Veículo já tem outro Patrimônio (não alterado)", itens: rel.jaTemOutro },
    { titulo: "6. Veículo já tem esse Patrimônio (sem alteração)", itens: rel.jaTemEsse },
    { titulo: "7. Linhas com problema", itens: rel.problema },
  ];
  return (
    <div className="rounded-md border p-3 text-sm space-y-3 max-h-[50vh] overflow-auto">
      <p className="font-medium">Relatório de conferência</p>
      <ul className="space-y-0.5">
        {cats.map((c) => (
          <li key={c.titulo} className="flex justify-between gap-2">
            <span>{c.titulo}</span>
            <strong>{c.itens.length}</strong>
          </li>
        ))}
      </ul>
      {cats.map((c) => (
        <div key={c.titulo} className="space-y-1 border-t pt-2">
          <p className="font-medium">{c.titulo}</p>
          {c.itens.length === 0 ? (
            <p className="text-muted-foreground">nenhum</p>
          ) : (
            <ul className="text-xs text-muted-foreground list-disc pl-4 space-y-0.5">
              {c.itens.map((i) => (
                <li key={`${c.titulo}-${i.linha}`}>
                  Linha {i.linha}: Placa {i.placa || "(vazia)"} — Patrimônio {i.patrimonio || "(vazio)"}
                  {i.atual ? ` (atual: ${i.atual})` : ""}
                  {i.motivo ? ` — ${i.motivo}` : ""}
                </li>
              ))}
            </ul>
          )}
        </div>
      ))}
    </div>
  );
}

function EtiquetasDialog({
  open,
  onOpenChange,
  etiquetas,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  etiquetas: Etiqueta[];
}) {
  const qc = useQueryClient();
  const [nome, setNome] = useState("");
  const [cor, setCor] = useState("#2563eb");

  const criar = useMutation({
    mutationFn: async () => {
      const n = nome.trim();
      if (!n) throw new Error("Informe o nome da etiqueta.");
      const { error } = await supabase.from("etiquetas").insert({ nome: n, cor });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Etiqueta criada");
      setNome("");
      qc.invalidateQueries({ queryKey: ["etiquetas"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const excluir = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("etiquetas").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Etiqueta excluída");
      qc.invalidateQueries({ queryKey: ["etiquetas"] });
      qc.invalidateQueries({ queryKey: ["veiculo_etiquetas"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Etiquetas</DialogTitle>
          <DialogDescription>
            Crie etiquetas com nome e cor. Depois aplique nos veículos ao abrir o cadastro.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="flex gap-2 items-end">
            <div className="flex-1 space-y-2">
              <Label htmlFor="etiqueta-nome">Nome</Label>
              <Input
                id="etiqueta-nome"
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                placeholder="Ex.: Precisa revisão"
                className="h-11"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="etiqueta-cor">Cor</Label>
              <Input
                id="etiqueta-cor"
                type="color"
                value={cor}
                onChange={(e) => setCor(e.target.value)}
                className="h-11 w-16 p-1"
              />
            </div>
            <Button
              type="button"
              onClick={() => criar.mutate()}
              disabled={criar.isPending}
              className="h-11 gap-1"
            >
              <Plus className="h-4 w-4" /> Criar
            </Button>
          </div>

          {etiquetas.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nenhuma etiqueta criada ainda.</p>
          ) : (
            <div className="divide-y border rounded-md">
              {etiquetas.map((e) => (
                <div key={e.id} className="flex items-center gap-3 p-3">
                  <span
                    className="h-3.5 w-3.5 rounded-full border"
                    style={{ backgroundColor: e.cor }}
                  />
                  <span className="flex-1 text-sm">{e.nome}</span>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Excluir etiqueta ${e.nome}`}
                    onClick={() => excluir.mutate(e.id)}
                    className="text-destructive hover:text-destructive"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Fechar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
