/** Lógica da importação "Preencher Patrimônio pela Placa". Só decide; não grava nada. */

export type LinhaPP = { linha: number; placa: string; patrimonio: string; motivo?: string };

export type RelatorioPP = {
  sucesso: (LinhaPP & { veiculoId: string })[];
  naoEncontrada: LinhaPP[];
  placaRepetida: LinhaPP[];
  patrimonioRepetido: LinhaPP[];
  jaTemOutro: (LinhaPP & { atual: string })[];
  jaTemEsse: LinhaPP[];
  problema: LinhaPP[];
};

export function normalizarPlaca(p: string) {
  return p.toUpperCase().replace(/[\s-]+/g, "");
}

const normPat = (p: string) => p.trim().toUpperCase();
const cel = (v: unknown) => (v === null || v === undefined ? "" : String(v).trim());
const semAcento = (s: string) =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z]/g, "");

/** Recebe as linhas da planilha (como texto) e separa o que é Placa e Patrimônio. */
export function lerLinhasPP(rows: unknown[][]): LinhaPP[] {
  let colPlaca = 0;
  let colPat = 1;
  let inicio = 0;
  const primeira = (rows[0] ?? []).map((c) => semAcento(cel(c)));
  const iPlaca = primeira.findIndex((c) => c === "placa");
  const iPat = primeira.findIndex((c) => ["patrimonio", "idveiculo", "codigo"].includes(c));
  if (iPlaca >= 0 || iPat >= 0) {
    inicio = 1;
    if (iPlaca >= 0) colPlaca = iPlaca;
    if (iPat >= 0) colPat = iPat;
    if (iPlaca < 0) colPlaca = iPat === 0 ? 1 : 0;
    if (iPat < 0) colPat = iPlaca === 0 ? 1 : 0;
  }
  const out: LinhaPP[] = [];
  rows.slice(inicio).forEach((r, i) => {
    const placa = cel(r?.[colPlaca]);
    const patrimonio = cel(r?.[colPat]);
    if (!placa && !patrimonio) return; // linha totalmente vazia: ignora
    out.push({ linha: i + inicio + 1, placa, patrimonio });
  });
  return out;
}

const PLACA_OK = /^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$/;

export function analisarPP(
  linhas: LinhaPP[],
  veiculos: { id: string; placa: string | null; codigo: string | null }[],
): RelatorioPP {
  const rel: RelatorioPP = {
    sucesso: [], naoEncontrada: [], placaRepetida: [], patrimonioRepetido: [],
    jaTemOutro: [], jaTemEsse: [], problema: [],
  };

  // 7. Linhas com problema
  const validas: LinhaPP[] = [];
  for (const l of linhas) {
    if (!l.placa) rel.problema.push({ ...l, motivo: "placa vazia" });
    else if (!l.patrimonio) rel.problema.push({ ...l, motivo: "patrimônio vazio" });
    else if (!PLACA_OK.test(normalizarPlaca(l.placa)))
      rel.problema.push({ ...l, motivo: "placa em formato inválido" });
    else if (/^[0-9.,]+e[+-]?[0-9]+$/i.test(l.patrimonio))
      rel.problema.push({ ...l, motivo: "patrimônio em notação científica — formate a coluna como texto" });
    else validas.push(l);
  }

  // 3. Placa repetida na planilha
  const porPlaca = new Map<string, LinhaPP[]>();
  for (const l of validas) {
    const k = normalizarPlaca(l.placa);
    porPlaca.set(k, [...(porPlaca.get(k) ?? []), l]);
  }
  const unicas: LinhaPP[] = [];
  for (const grupo of porPlaca.values()) {
    const pats = new Set(grupo.map((g) => normPat(g.patrimonio)));
    if (pats.size > 1) rel.placaRepetida.push(...grupo.map((g) => ({ ...g, motivo: "patrimônios diferentes" })));
    else unicas.push(grupo[0]!); // mesma placa e mesmo patrimônio: considera uma vez
  }

  // 4a. Patrimônio repetido para placas diferentes na planilha
  const contPat = new Map<string, number>();
  for (const l of unicas) contPat.set(normPat(l.patrimonio), (contPat.get(normPat(l.patrimonio)) ?? 0) + 1);

  const sistemaPorPlaca = new Map<string, typeof veiculos>();
  const sistemaPorPat = new Map<string, typeof veiculos>();
  for (const v of veiculos) {
    if (v.placa) {
      const k = normalizarPlaca(v.placa);
      sistemaPorPlaca.set(k, [...(sistemaPorPlaca.get(k) ?? []), v]);
    }
    if (v.codigo?.trim()) {
      const k = normPat(v.codigo);
      sistemaPorPat.set(k, [...(sistemaPorPat.get(k) ?? []), v]);
    }
  }

  for (const l of unicas) {
    const pat = normPat(l.patrimonio);
    if ((contPat.get(pat) ?? 0) > 1) {
      rel.patrimonioRepetido.push({ ...l, motivo: "repetido na planilha para outra placa" });
      continue;
    }
    const achados = sistemaPorPlaca.get(normalizarPlaca(l.placa)) ?? [];
    if (achados.length === 0) { rel.naoEncontrada.push(l); continue; }
    if (achados.length > 1) {
      rel.naoEncontrada.push({ ...l, motivo: "placa cadastrada em mais de um veículo" });
      continue;
    }
    const v = achados[0]!;
    const atual = (v.codigo ?? "").trim();
    if (atual && normPat(atual) === pat) { rel.jaTemEsse.push(l); continue; }
    if (atual) { rel.jaTemOutro.push({ ...l, atual }); continue; }
    const outros = (sistemaPorPat.get(pat) ?? []).filter((o) => o.id !== v.id);
    if (outros.length > 0) {
      rel.patrimonioRepetido.push({
        ...l,
        motivo: `já usado pelo veículo de placa ${outros.map((o) => o.placa || "sem placa").join(", ")}`,
      });
      continue;
    }
    rel.sucesso.push({ ...l, veiculoId: v.id });
  }
  return rel;
}
