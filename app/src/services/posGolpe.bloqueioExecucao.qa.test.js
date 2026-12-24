import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('./firebase-sync', () => ({
    salvarCamposPersonagem: vi.fn(), salvarFichaSilencioso: vi.fn(),
    aplicarDanoDireto: vi.fn(), aplicarFadigaDireta: vi.fn(), aplicarElementoDireto: vi.fn(), aplicarElementoNivelDireto: vi.fn(),
}));

import { salvarCamposPersonagem } from './firebase-sync';
import { criarPosGolpe } from './posGolpe';
import useStore from '../stores/useStore';

const ficha = (o = {}) => ({ vida: { atual: 500000, base: 1000000 }, mana: { atual: 100000, base: 100000 }, poderes: [], iniciativa: 10, ...o });
const alvo = (o = {}, f = ficha()) => ({ isPersonagem: true, personagemNome: 'Vilao', nome: 'Vilao', ficha: f, hpMax: 1000000, hpAtual: 500000, ...o });
const exe = (valor = 20, o = {}) => ({ tipo: 'executarAlvo', modo: 'fixo', valor, origem: 'Guilhotina', ...o });
const rep = { tipo: 'repetirDanoAlvo', modo: 'fixo', valor: 50, origem: 'Raio' };
const gravado = () => Object.assign({}, ...salvarCamposPersonagem.mock.calls.map(c => c[1]));

beforeEach(() => { vi.clearAllMocks(); useStore.setState({ personagens: {}, meuNome: 'Heroi' }); });

describe('execucao', () => {
    const preparar = (o = {}, a = alvo(), opts) => { const p = criarPosGolpe({ aoAcertar: [exe()], nomeAtacante: 'Heroi', ...o }); p.aplicar('pj:Vilao', a, 50, opts); return p; };
    it('no limite ou abaixo: 0 e anuncia so depois de gravar', () => {
        const p = preparar();
        expect(p.vidaDepois('pj:Vilao', alvo(), 200000)).toBe(0);
        expect(p.executou('pj:Vilao')).toBe(true);
        expect(p.resultado().textos.join()).not.toContain('executou');
        p.anunciarExecucao('pj:Vilao', 0);
        expect(p.resultado().textos.join()).toContain('Guilhotina executou Vilao');
        expect(p.executou('pj:Vilao')).toBe(false);
    });
    it('acima do limite nada muda', () => {
        const p = preparar();
        expect(p.vidaDepois('pj:Vilao', alvo(), 200001)).toBe(200001);
        expect(p.executou('pj:Vilao')).toBe(false);
    });
    it('gatilho salvou o alvo: nao anuncia', () => {
        const p = preparar(); p.vidaDepois('pj:Vilao', alvo(), 100000); p.anunciarExecucao('pj:Vilao', 1);
        expect(p.resultado().textos.join()).not.toContain('executou');
    });
    it('ja em 0 ou sem hpMax ou alvo sem golpe: nada', () => {
        const p = preparar();
        expect(p.vidaDepois('pj:Vilao', alvo(), 0)).toBe(0); expect(p.executou('pj:Vilao')).toBe(false);
        expect(p.vidaDepois('pj:Vilao', alvo({ hpMax: 0 }), 10)).toBe(10);
        expect(p.vidaDepois('outro', alvo(), 10)).toBe(10);
    });
    it('dano 0 nao executa', () => {
        const p = criarPosGolpe({ aoAcertar: [exe()] }); p.aplicar('pj:Vilao', alvo(), 0);
        expect(p.vidaDepois('pj:Vilao', alvo(), 10)).toBe(10);
    });
    it('escudo que absorve tudo impede a execucao', () => {
        const a = alvo({}, ficha({ escudos: [{ id: 'e', nome: 'D', valor: 100, tipo: 'escudo' }] }));
        const p = preparar({}, a);
        expect(p.vidaDepois('pj:Vilao', a, 100000)).toBe(100000);
    });
    it('apenasCritico', () => {
        const p = criarPosGolpe({ aoAcertar: [exe(20, { apenasCritico: true })] }); p.aplicar('pj:Vilao', alvo(), 5);
        expect(p.vidaDepois('pj:Vilao', alvo(), 10)).toBe(10);
    });
    it('NPC sem ficha nao e executado', () => {
        const npc = { nome: 'Goblin', isPersonagem: false, hpMax: 1000 };
        const p = criarPosGolpe({ aoAcertar: [exe()] }); p.aplicar('g', npc, 5);
        expect(p.vidaDepois('g', npc, 10)).toBe(10);
    });
    it.each(['reduzidos', 'nenhum', 'inteiros'])('golpe bloqueado (%s) nao executa', (b) => {
        const p = preparar({}, alvo(), { bloqueado: b });
        expect(p.vidaDepois('pj:Vilao', alvo(), 100000)).toBe(100000);
    });
});

describe('aplicar com bloqueado e repetir dano', () => {
    const estados = [{ id: 'queimado', stacks: 4, duracao: 4 }];
    const stacks = () => ((gravado().condicoes || []).find(c => c.id === 'queimado') || {}).stacks;
    it('inteiro / reduzidos / nenhum', () => {
        criarPosGolpe({ estados }).aplicar('pj:Vilao', alvo(), 10);
        expect(stacks()).toBe(4);
        vi.clearAllMocks(); criarPosGolpe({ estados }).aplicar('pj:Vilao', alvo(), 10, { bloqueado: 'reduzidos' });
        expect(stacks()).toBe(2);
        vi.clearAllMocks(); criarPosGolpe({ estados }).aplicar('pj:Vilao', alvo(), 10, { bloqueado: 'nenhum' });
        expect(salvarCamposPersonagem).not.toHaveBeenCalled();
    });
    it('repete 50% do dano causado, grava no alvo', () => {
        criarPosGolpe({ aoAcertar: [rep], nomeAtacante: 'Heroi' }).aplicar('pj:Vilao', alvo(), 80);
        expect(gravado()['combate/danosAdiados']).toEqual([{ valor: 40, origem: 'Raio' }]);
    });
});

describe('golpe / externos', () => {
    it('golpe() leva o atacante so quando conhecido', () => {
        expect(criarPosGolpe({ nomeAtacante: 'Heroi', nivel: 'critico' }).golpe()).toEqual({ nivel: 'critico', atacante: 'Heroi' });
        expect(criarPosGolpe().golpe()).toEqual({ nivel: 'normal' });
    });
    it('junta externos e devolve copia; ignora nulos', () => {
        const p = criarPosGolpe();
        p.adicionarTextos(null); p.adicionarTextos(undefined); p.adicionarTextos({ textos: [] });
        p.adicionarTextos({ textos: ['a'], externos: [{ tipo: 'x' }] });
        p.adicionarTextos({ externos: [{ tipo: 'y' }] });
        const e = p.externosDosAlvos(); e.pop();
        expect(p.externosDosAlvos()).toHaveLength(2);
        expect(p.resultado().textos).toEqual(['🔔 a']);
    });
});
