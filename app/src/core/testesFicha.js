// ==========================================
// 🎲 TESTES DE PERÍCIA E ATRIBUTO — a rolagem de um teste por uma ficha qualquer (lógica pura; a lista fica em core/listaDeTestes.js).
// Um teste = d20 + dezena do atributo + proficiência da perícia, com as vantagens/desvantagens e o piso do d20 que a ficha tem para ele.
// Usado no teste resistido dos estados (core/estadosGolpe.js: um rola contra o outro).
// ==========================================
import { getRawBase } from './attributes.js';
import { modificadorDezena } from './utils.js';
import { modificadoresDeEstados } from './condicoes.js';
import { testePorId, rotuloDoTeste } from './listaDeTestes.js';
import { valoresDeEfeitos, montarContextoDeCombate } from './efeitosCondicionais.js';

const MAX_LIQUIDO = 20; // vantagens/desvantagens líquidas numa rolagem
const d20 = () => Math.floor(Math.random() * 20) + 1;

// O que a ficha tem para o teste `id`: { mod, prof, vant, desv, piso }. null se o teste não existe.
export function preparoDoTeste(ficha, id) {
    const teste = testePorId(id);
    if (!teste || !ficha) return null;
    const estados = modificadoresDeEstados(ficha);
    const opcoes = { contexto: montarContextoDeCombate(ficha), rolagem: { tipo: 'teste', ids: [id, teste.attr] } };
    const soma = (atributo) => Math.max(0, Math.floor(valoresDeEfeitos(ficha, atributo, { ...opcoes, escopoPadrao: 'ataque' }).reduce((t, v) => t + v, 0)));
    return {
        mod: modificadorDezena(getRawBase(ficha, teste.attr)),
        prof: (Number(ficha.proficiencias && ficha.proficiencias[id]) || 0) * (parseInt(ficha.proficienciaBase) || 0),
        vant: soma('vantagem'),
        desv: soma('desvantagem') + estados.desvTestes + ((estados.desvPorAtributo && estados.desvPorAtributo[teste.attr]) || 0),
        piso: Math.max(0, ...valoresDeEfeitos(ficha, 'piso_d20', { ...opcoes, escopoPadrao: 'teste' }).map(v => Math.floor(v))),
    };
}

// Rola o teste. Devolve { dado, total, rotulo } ou null se o teste não existe. `vantagem`: vantagens a mais que quem chama dá.
export function rolarTeste(ficha, id, { rolar = d20, vantagem = 0 } = {}) {
    const p = preparoDoTeste(ficha, id);
    if (!p) return null;
    const liquido = Math.max(-MAX_LIQUIDO, Math.min(MAX_LIQUIDO, p.vant + vantagem - p.desv));
    const dados = Array.from({ length: 1 + Math.abs(liquido) }, () => rolar());
    const dado = Math.max(p.piso, liquido < 0 ? Math.min(...dados) : Math.max(...dados));
    return { dado, total: dado + p.mod + p.prof, rotulo: rotuloDoTeste(id) };
}
