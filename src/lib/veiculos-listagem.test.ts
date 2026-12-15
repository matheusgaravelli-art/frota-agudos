import { describe, test } from "node:test";
import { strict as assert } from "node:assert";
import { correspondeEtiquetas, filtrarVeiculos, pertenceAba, veiculoCorrespondeBusca } from "./veiculos-listagem";
import { veiculoTitulo, type StatusVeiculo } from "./frota";

const veiculos = [
  { id: "a", status: "ativo" as StatusVeiculo, departamento: "Saúde", placa: "AAA1234" },
  { id: "m", status: "manutencao" as StatusVeiculo, departamento: "Saúde", placa: "MMM1234" },
  { id: "d", status: "desativado" as StatusVeiculo, departamento: "Saúde", placa: "DDD1234" },
  { id: "e", status: "desativado" as StatusVeiculo, departamento: "Educação", placa: "EEE1234" },
];
const filtros = { aba: "veiculos" as const, status: "todos" as const, departamento: "todos", etiqueta: "todos", busca: "" };

describe("Separação dos veículos por aba", () => {
  test("Veículos lista e conta apenas Ativo e Em manutenção", () => {
    const lista = filtrarVeiculos(veiculos, filtros, []);
    assert.deepEqual(lista.map((v) => v.id), ["a", "m"]);
    assert.equal(lista.length, 2);
  });
  test("Desativados lista e conta apenas Desativado", () => {
    const lista = filtrarVeiculos(veiculos, { ...filtros, aba: "desativados" }, []);
    assert.deepEqual(lista.map((v) => v.id), ["e", "d"]);
    assert.equal(lista.length, 2);
  });
  test("departamento, etiqueta e busca funcionam juntos no contador", () => {
    const lista = filtrarVeiculos(veiculos, { ...filtros, aba: "desativados", departamento: "Saúde", etiqueta: "alugado", busca: "DDD" }, [{ veiculo_id: "d", etiqueta_id: "alugado" }]);
    assert.deepEqual(lista.map((v) => v.id), ["d"]);
    assert.equal(lista.length, 1);
    assert.equal(filtrarVeiculos(veiculos, { ...filtros, aba: "desativados", busca: "AAA" }, []).length, 0);
  });
  test("limpar filtros restaura somente o total da aba", () => {
    assert.equal(filtrarVeiculos(veiculos, { ...filtros, aba: "desativados" }, []).length, 2);
    assert.equal(filtrarVeiculos(veiculos, filtros, []).length, 2);
  });
  test("desativar e reativar muda a aba sem modificar os demais dados", () => {
    const original = veiculos[0];
    if (!original) throw new Error("Registro de teste ausente");
    const desativado = { ...original, status: "desativado" as StatusVeiculo };
    assert.equal(pertenceAba(desativado.status, "veiculos"), false);
    assert.equal(pertenceAba(desativado.status, "desativados"), true);
    const reativado = { ...desativado, status: "ativo" as StatusVeiculo };
    assert.equal(pertenceAba(reativado.status, "veiculos"), true);
    assert.equal(pertenceAba(reativado.status, "desativados"), false);
    assert.deepEqual(reativado, original);
  });
  test("filtro de tipo e Sem tipo", () => {
    const vs = [{ id: "c", status: "ativo" as StatusVeiculo, tipo: "Carro" }, { id: "s", status: "ativo" as StatusVeiculo, tipo: "" }];
    assert.deepEqual(filtrarVeiculos(vs, { ...filtros, tipo: "Carro" }, []).map((v) => v.id), ["c"]);
    assert.deepEqual(filtrarVeiculos(vs, { ...filtros, tipo: "sem" }, []).map((v) => v.id), ["s"]);
    assert.equal(filtrarVeiculos(vs, { ...filtros, tipo: "todos" }, []).length, 2);
  });
});

describe("Busca de veículos", () => {
  const v = { codigo: "000123", placa: "ABC-1D23", marca_modelo: "Fiat Strada", departamento: "Secretaria de Saúde", observacao: "Pneu novo" };
  test("parte do texto", () => assert.ok(veiculoCorrespondeBusca(v, "123")));
  test("sem acento e maiúsculas", () => assert.ok(veiculoCorrespondeBusca(v, "SAUDE")));
  test("placa sem hífen", () => assert.ok(veiculoCorrespondeBusca(v, "abc1d23")));
  test("várias palavras em campos diferentes", () => assert.ok(veiculoCorrespondeBusca(v, "fiat saude")));
  test("todas as palavras são exigidas", () => assert.ok(!veiculoCorrespondeBusca(v, "fiat educacao")));
  test("observação é pesquisada", () => assert.ok(veiculoCorrespondeBusca(v, "pneu")));
});

describe("título do card (só exibição)", () => {
  test("usa Marca/Modelo, depois Placa, depois 'Sem identificação' — nunca o Patrimônio", () => {
    assert.equal(veiculoTitulo({ marca_modelo: "Trator", codigo: "123", placa: "ABC1D23" }), "Trator");
    assert.equal(veiculoTitulo({ marca_modelo: "", codigo: "123", placa: "ABC1D23" }), "ABC1D23");
    assert.equal(veiculoTitulo({ marca_modelo: null, codigo: "123", nome: "x", placa: "" }), "Sem identificação");
  });
});

describe("filtro de etiquetas", () => {
  const vin = [{ veiculo_id: "a", etiqueta_id: "azul" }, { veiculo_id: "b", etiqueta_id: "verde" }];
  const ids = ["a", "b", "c"]; // c não tem etiqueta
  const r = (f: Parameters<typeof correspondeEtiquetas>[1]) => ids.filter((id) => correspondeEtiquetas(id, f, vin));
  test("Com: pelo menos uma das marcadas", () => assert.deepEqual(r({ selecionadas: ["azul", "verde"], semEtiqueta: false, modo: "com" }), ["a", "b"]));
  test("Sem: esconde as marcadas (Azul no modo Sem mostra todos menos os Azuis)", () => assert.deepEqual(r({ selecionadas: ["azul"], semEtiqueta: false, modo: "sem" }), ["b", "c"]));
  test("Sem etiqueta sozinha mostra só os sem etiqueta", () => assert.deepEqual(r({ selecionadas: [], semEtiqueta: true, modo: "com" }), ["c"]));
  test("Sem etiqueta + Azul no modo Com soma os dois", () => assert.deepEqual(r({ selecionadas: ["azul"], semEtiqueta: true, modo: "com" }), ["a", "c"]));
  test("nada marcado não filtra", () => assert.deepEqual(r({ selecionadas: [], semEtiqueta: false, modo: "sem" }), ids));
  test("etiquetas combinam com status, departamento, tipo e busca nas duas abas e no contador", () => {
    const registros = [
      { id: "a", status: "ativo" as const, departamento: "Saúde", tipo: "Carro", marca_modelo: "Fiat" },
      { id: "b", status: "manutencao" as const, departamento: "Saúde", tipo: "Carro", marca_modelo: "Fiat" },
      { id: "c", status: "ativo" as const, departamento: "Educação", tipo: "Carro", marca_modelo: "Fiat" },
      { id: "d", status: "desativado" as const, departamento: "Saúde", tipo: "Carro", marca_modelo: "Fiat" },
    ];
    const links = [...vin, { veiculo_id: "d", etiqueta_id: "azul" }];
    const base = { ...filtros, status: "ativo" as const, departamento: "Saúde", tipo: "Carro", busca: "fiat", etiquetas: { selecionadas: ["azul"], semEtiqueta: true, modo: "com" as const } };
    const ativos = filtrarVeiculos(registros, base, links);
    assert.deepEqual(ativos.map((v) => v.id), ["a"]);
    assert.equal(ativos.length, 1);
    const inativos = filtrarVeiculos(registros, { ...base, aba: "desativados", status: "todos" }, links);
    assert.deepEqual(inativos.map((v) => v.id), ["d"]);
    assert.equal(inativos.length, 1);
  });
});
