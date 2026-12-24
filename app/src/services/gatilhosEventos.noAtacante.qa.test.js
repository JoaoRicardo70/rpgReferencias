import { describe, it, expect, vi, beforeEach } from 'vitest';
import useStore from '../stores/useStore';
import { salvarFichaSilencioso, salvarCamposPersonagem } from './firebase-sync';
import { aplicarExternosDeGatilhos, dispararResultadoDoAcerto } from './gatilhosEventos';
import { gravarDanoEmPersonagem } from './danoAlvo';

vi.mock('../stores/useStore');
vi.mock('./firebase-sync', () => ({ salvarFichaSilencioso: vi.fn(), salvarCamposPersonagem: vi.fn(), aplicarDanoDireto: vi.fn(), aplicarFadigaDireta: vi.fn(), aplicarElementoDireto: vi.fn(), aplicarElementoNivelDireto: vi.fn() }));

const ficha = (o = {}) => ({ vida: { atual: 500000, base: 1000000 }, poderes: [], inventario: [], passivas: [], ...o });
const comGatilho = (evento, acoes) => ficha({ poderes: [{ id: 'p', nome: 'P', ativa: true, gatilhos: [{ id: 'g', nome: 'Aparar', evento, acoes }] }] });
let st;
function montar(minha, personagens = {}) {
    st = { minhaFicha: minha, meuNome: 'Heroi', personagens, updateFicha: vi.fn((cb) => cb(minha)), cenario: { ativa: 'c' } };
    useStore.getState = () => st;
}
const debuff = (o = {}) => ({ tipo: 'debuffNoAtacante', atributo: 'evasiva', valor: 5, duracao: 2, gatilhoNome: 'Aparar', atacante: { nome: 'Heroi' }, ...o });
const estado = (o = {}) => ({ tipo: 'estadoNoAtacante', estado: 'queimado', stacks: 2, duracao: 3, gatilhoNome: 'Aparar', atacante: { nome: 'Heroi' }, ...o });
const imune = (id) => ({ poderes: [{ id: 'i', ativa: true, efeitos: [{ atributo: 'imune_estado', propriedade: 'base', valor: 1, escopo: id }] }] });
beforeEach(() => vi.clearAllMocks());

describe('aplicarExternosDeGatilhos', () => {
    it('em mim: debuff e estado no rascunho e salva com debounce', () => {
        const f = ficha(); montar(f);
        const t = aplicarExternosDeGatilhos([debuff(), estado()]);
        expect(t).toHaveLength(2);
        expect(f.buffsTemporarios[0]).toMatchObject({ nome: 'Enfraquecido (Evasiva)', fonte: 'Aparar', restantes: 2 });
        expect(f.buffsTemporarios[0].efeitos[0].valor).toBe(-5);
        expect(f.condicoes.find(c => c.id === 'queimado').stacks).toBe(2);
        expect(salvarFichaSilencioso).toHaveBeenCalled();
        expect(salvarCamposPersonagem).not.toHaveBeenCalled();
    });
    it('em outro personagem: grava so os campos tocados e nao muta o store', () => {
        const v = ficha(); montar(ficha(), { Vilao: v });
        aplicarExternosDeGatilhos([debuff({ atacante: { nome: 'Vilao' } })]);
        expect(Object.keys(salvarCamposPersonagem.mock.calls[0][1])).toEqual(['buffsTemporarios']);
        expect(v.buffsTemporarios).toBeUndefined();
        vi.clearAllMocks();
        aplicarExternosDeGatilhos([estado({ atacante: { nome: 'Vilao' } })]);
        expect(Object.keys(salvarCamposPersonagem.mock.calls[0][1]).sort()).toEqual(['condicoes', 'duracaoEstados']);
    });
    it('imune ao estado: nada gravado', () => {
        montar(ficha(), { Vilao: ficha(imune('queimado')) });
        expect(aplicarExternosDeGatilhos([estado({ atacante: { nome: 'Vilao' } })])[0]).toContain('imune');
        expect(salvarCamposPersonagem).not.toHaveBeenCalled();
    });
    it('Imunidade total: nada gravado', () => {
        montar(ficha(), { Vilao: ficha({ combate: { imunidadeTotal: { turnosRestantes: 1 } } }) });
        const t = aplicarExternosDeGatilhos([debuff({ atacante: { nome: 'Vilao' } }), estado({ atacante: { nome: 'Vilao' } })]);
        expect(t.every(x => x.includes('Imunidade total'))).toBe(true);
        expect(salvarCamposPersonagem).not.toHaveBeenCalled();
    });
    it('atacante sem ficha, sem nome e lixo', () => {
        montar(ficha());
        expect(aplicarExternosDeGatilhos([estado({ atacante: { nome: 'Goblin' } }), debuff({ atacante: undefined }), null])).toEqual([]);
        expect(aplicarExternosDeGatilhos(null)).toEqual([]);
        expect(aplicarExternosDeGatilhos({})).toEqual([]);
        expect(salvarCamposPersonagem).not.toHaveBeenCalled();
    });
});

describe('dispararResultadoDoAcerto com golpe errado', () => {
    const aparar = () => comGatilho({ tipo: 'inimigoErrou', nivel: 'falha_critica' }, [{ tipo: 'debuffNoAtacante', valor: 5 }]);
    it('1 natural: o alvo enfraquece o atacante (eu)', () => {
        const eu = ficha(); montar(eu, { Vilao: aparar() });
        const t = dispararResultadoDoAcerto([{ nome: 'Vilao', acertou: false, natural: 1 }], { atacanteSouEu: true, nomeAtacante: 'Heroi' });
        expect(eu.buffsTemporarios).toHaveLength(1);
        expect(t.join()).toContain('Heroi');
    });
    it('erro normal nao dispara falha_critica', () => {
        const eu = ficha(); montar(eu, { Vilao: aparar() });
        dispararResultadoDoAcerto([{ nome: 'Vilao', acertou: false }], { atacanteSouEu: true, nomeAtacante: 'Heroi' });
        expect(eu.buffsTemporarios).toBeUndefined();
    });
    it('eu defendo (sou o alvo) e o atacante e outro personagem', () => {
        montar(aparar(), { Vilao: ficha() });
        dispararResultadoDoAcerto([{ nome: 'Heroi', acertou: false, natural: 1 }], { atacanteSouEu: false, nomeAtacante: 'Vilao' });
        expect(salvarCamposPersonagem).toHaveBeenCalledWith('Vilao', expect.objectContaining({ buffsTemporarios: expect.any(Array) }));
    });
    it('atacante sem ficha: nada gravado', () => {
        montar(aparar(), {});
        expect(() => dispararResultadoDoAcerto([{ nome: 'Heroi', acertou: false, natural: 1 }], { atacanteSouEu: false, nomeAtacante: 'Goblin' })).not.toThrow();
        expect(salvarCamposPersonagem).not.toHaveBeenCalled();
    });
    it('errou do atacante com falha critica', () => {
        const eu = comGatilho({ tipo: 'errou', nivel: 'falha_critica' }, [{ tipo: 'mensagem', texto: 'tropecei' }]);
        montar(eu, { Vilao: ficha() });
        expect(dispararResultadoDoAcerto([{ nome: 'Vilao', acertou: false }], { nomeAtacante: 'Heroi' }).join()).not.toContain('tropecei');
        expect(dispararResultadoDoAcerto([{ nome: 'Vilao', acertou: false, natural: 1 }], { nomeAtacante: 'Heroi' }).join()).toContain('tropecei');
    });
});

describe('danoAlvo devolve externos com o atacante conhecido', () => {
    const vilao = () => comGatilho({ tipo: 'atingido', nivel: 'qualquer' }, [{ tipo: 'debuffNoAtacante', valor: 3 }]);
    const bater = (golpe) => { const v = vilao(); montar(ficha(), { Vilao: v, Aliado: ficha() }); return gravarDanoEmPersonagem('Vilao', v, 400000, { golpe }); };
    it('atacante sou eu', () => expect(bater({ nivel: 'normal', atacante: 'Heroi' }).externos[0]).toMatchObject({ tipo: 'debuffNoAtacante', atacante: { nome: 'Heroi' } }));
    it('atacante e outro personagem', () => expect(bater({ nivel: 'normal', atacante: 'Aliado' }).externos[0].atacante.nome).toBe('Aliado'));
    it.each([['Goblin'], ['Vilao'], [undefined]])('atacante %s (sem ficha / o proprio / nenhum): sem externos', (a) => {
        expect(bater({ nivel: 'normal', ...(a ? { atacante: a } : {}) }).externos || []).toEqual([]);
    });
});
