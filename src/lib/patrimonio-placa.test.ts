import { describe, it } from "node:test";
import { strict as assert } from "node:assert";
import { analisarPP, lerLinhasPP } from "./patrimonio-placa";

const sis = [
  { id: "1", placa: "ABC1D23", codigo: null },
  { id: "2", placa: "XYZ9876", codigo: "500" },
  { id: "3", placa: "QWE1234", codigo: "" },
  { id: "4", placa: "RTY5678", codigo: "0777" },
];

describe("preencher patrimônio pela placa", () => {
  it("compara placa ignorando maiúsculas, hífens e espaços e preserva zeros", () => {
    const r = analisarPP(lerLinhasPP([["abc-1d 23", "00123"]]), sis);
    assert.equal((r.sucesso).length, 1);
    assert.equal(r.sucesso[0]?.patrimonio, "00123");
    assert.equal(r.sucesso[0]?.veiculoId, "1");
  });
  it("detecta cabeçalho e colunas invertidas", () => {
    const l = lerLinhasPP([["Patrimônio", "Placa"], ["0042", "QWE1234"]]);
    assert.deepEqual(l, [{ linha: 2, placa: "QWE1234", patrimonio: "0042" }]);
  });
  it("placa repetida com patrimônios diferentes não aplica nenhum", () => {
    const r = analisarPP(lerLinhasPP([["ABC1D23", "1"], ["abc1d23", "2"]]), sis);
    assert.equal((r.sucesso).length, 0);
    assert.equal((r.placaRepetida).length, 2);
  });
  it("patrimônio repetido na planilha ou já usado por outro veículo", () => {
    const r = analisarPP(lerLinhasPP([["ABC1D23", "9"], ["QWE1234", "9"]]), sis);
    assert.equal((r.patrimonioRepetido).length, 2);
    const r2 = analisarPP(lerLinhasPP([["ABC1D23", "0777"]]), sis);
    assert.equal((r2.patrimonioRepetido).length, 1);
  });
  it("não sobrescreve patrimônio diferente e reconhece o igual", () => {
    const r = analisarPP(lerLinhasPP([["XYZ9876", "600"], ["RTY-5678", "0777"]]), sis);
    assert.equal((r.jaTemOutro).length, 1);
    assert.equal((r.jaTemEsse).length, 1);
    assert.equal((r.sucesso).length, 0);
  });
  it("lista placa não encontrada e linhas com problema", () => {
    const r = analisarPP(lerLinhasPP([["AAA1111", "1"], ["", "2"], ["ABC1D23", ""], ["12", "3"], ["QWE1234", "1.23E+11"]]), sis);
    assert.equal((r.naoEncontrada).length, 1);
    assert.equal((r.problema).length, 4);
  });
});
