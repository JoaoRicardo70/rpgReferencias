import { describe, it, expect } from 'vitest';
import { normalizarAcaoGatilho, normalizarGatilhos, descreverAcaoGatilho } from './gatilhos';
import { aplicarAcoesNoRascunho, dispararEventoNaFicha, camposParaGravar, camposDeGatilhosAlterados } from './gatilhosAplicar';

const ficha = (atual = 2) => ({
    poderes: [], passivas: [], inventario: [], combate: {},
    acoes: { padrao: { max: 2, atual, extra: 0 }, bonus: { max: 2, atual, extra: 0 }, reacao: { max: 2, atual, extra: 0 } },
});
const acao = (acaoQual, valor) => ({ tipo: 'perderAcoes', acao: acaoQual, valor, gatilhoNome: 'G' });
const atuais = (f) => [f.acoes.padrao.atual, f.acoes.bonus.atual, f.acoes.reacao.atual];

describe('perderAcoes: normalizacao e descricao', () => {
    it.each([
        [{}, { tipo: 'perderAcoes', acao: 'padrao', valor: 1 }],
        [{ acao: 'todas', valor: 2 }, { tipo: 'perderAcoes', acao: 'todas', valor: 2 }],
        [{ acao: 'reacao', valor: '3' }, { tipo: 'perderAcoes', acao: 'reacao', valor: 3 }],
        [{ acao: 'xyz', valor: 99 }, { tipo: 'perderAcoes', acao: 'padrao', valor: 5 }],
        [{ acao: 'bonus', valor: 1.9 }, { tipo: 'perderAcoes', acao: 'bonus', valor: 1 }],
    ])('%o', (entrada, saida) => {
        expect(normalizarAcaoGatilho({ tipo: 'perderAcoes', ...entrada })).toEqual(saida);
    });
    it.each([0, -1, 0.5])('valor %o e descartado', (valor) => {
        expect(normalizarAcaoGatilho({ tipo: 'perderAcoes', valor })).toBeNull();
    });
    it('descricao', () => {
        expect(descreverAcaoGatilho({ tipo: 'perderAcoes', acao: 'padrao', valor: 1 })).toBe('perder 1 Ação(ões)');
        expect(descreverAcaoGatilho({ tipo: 'perderAcoes', acao: 'todas', valor: 2 })).toBe('perder 2 de cada tipo de Ação');
    });
});

describe('perderAcoes: aplicacao', () => {
    it.each([['padrao', [1, 2, 2]], ['bonus', [2, 1, 2]], ['reacao', [2, 2, 1]], ['todas', [1, 1, 1]]])('%s', (tipo, esperado) => {
        const f = ficha();
        const r = aplicarAcoesNoRascunho(f, [acao(tipo, 1)]);
        expect(atuais(f)).toEqual(esperado);
        const tipos = tipo === 'todas' ? ['padrao', 'bonus', 'reacao'] : [tipo];
        expect([...r.caminhos].sort()).toEqual(tipos.map(t => `acoes/${t}/atual`).sort());
        expect(r.textos).toHaveLength(1);
    });
    it('nunca abaixo de 0; sem nada a perder nao grava nem anuncia', () => {
        const f = ficha(1);
        aplicarAcoesNoRascunho(f, [acao('todas', 5)]);
        expect(atuais(f)).toEqual([0, 0, 0]);
        const r = aplicarAcoesNoRascunho(f, [acao('todas', 1)]);
        expect(r.caminhos).toEqual([]);
        expect(r.textos).toEqual([]);
    });
    it('ficha sem acoes: cria e perde', () => {
        const f = { poderes: [], passivas: [], inventario: [] };
        aplicarAcoesNoRascunho(f, [acao('padrao', 1)]);
        expect(f.acoes.padrao.atual).toBe(1);
    });
    it('dentro de rolarTabela', () => {
        const f = ficha();
        const tabela = normalizarAcaoGatilho({ tipo: 'rolarTabela', dado: '1d4', resultados: [{ ate: 4, texto: 'tonto', acoes: [{ tipo: 'perderAcoes', acao: 'todas', valor: 1 }] }] });
        expect(tabela).not.toBeNull();
        const r = aplicarAcoesNoRascunho(f, [{ ...tabela, gatilhoNome: 'G' }], { rng: () => 0 });
        expect(atuais(f)).toEqual([1, 1, 1]);
        expect(r.caminhos.every(c => /^acoes\/(padrao|bonus|reacao)\/atual$/.test(c))).toBe(true);
        const campos = camposParaGravar(f, r.caminhos);
        expect(Object.keys(campos)).not.toContain('acoes');
    });
    it('turnoInicio via Poder e camposDeGatilhosAlterados usam so os caminhos de atual', () => {
        const g = normalizarGatilhos([{ id: 'g', nome: 'G', evento: { tipo: 'turnoInicio' }, acoes: [{ tipo: 'perderAcoes', acao: 'bonus', valor: 1 }] }]).gatilhos;
        const antes = { ...ficha(), poderes: [{ id: 'p', nome: 'P', ativa: true, gatilhos: g }] };
        const depois = JSON.parse(JSON.stringify(antes));
        const r = dispararEventoNaFicha(depois, { tipo: 'turnoInicio' }, {});
        expect(depois.acoes.bonus.atual).toBe(1);
        expect(r.caminhos).toContain('acoes/bonus/atual');
        expect(r.caminhos).not.toContain('acoes');
        const campos = camposDeGatilhosAlterados(antes, depois);
        expect(campos['acoes/bonus/atual']).toBe(1);
        expect(Object.keys(campos).filter(c => c.startsWith('acoes'))).toEqual(['acoes/bonus/atual']);
    });
});
