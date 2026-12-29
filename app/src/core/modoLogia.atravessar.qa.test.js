import { describe, it, expect } from 'vitest';
import { energiasDaHabilidade, energiasNoFeed } from './modoLogia.js';
import { reduzirDanoNoAlvo } from './alvoCombate.js';
import { calcularDanoRapido } from './danoRapido.js';
import { dadosDoGolpe } from './arremessoAutomatico.js';
import { criarPosGolpe } from '../services/posGolpe.js';

const cenario = { logias: { Goblin: ['fogo'] } };
const ficha = { logiaAtiva: 'fogo', vida: { atual: 1000 } };
const alvo = { nome: 'Goblin', personagemNome: 'Goblin', isPersonagem: true, ficha };

describe('Modo Logia - o que atravessa o corpo não deixa efeito', () => {
    it('reduzirDanoNoAlvo avisa quando o golpe atravessou, e só nesse caso', () => {
        expect(reduzirDanoNoAlvo(alvo, 100, 'fisico', { cenario, energias: [] })).toMatchObject({ final: 0, atravessou: true });
        expect(reduzirDanoNoAlvo(alvo, 100, 'fisico', { cenario, energias: ['aura'] }).atravessou).toBeUndefined();
        const comDominioSimples = reduzirDanoNoAlvo(alvo, 100, 'fisico', { cenario, energias: [], dominioSimples: true });
        expect(comDominioSimples).toMatchObject({ final: 50 });
        expect(comDominioSimples.atravessou).toBeUndefined();
    });
    it('estados, Reflexo e "ao acertar" não entram; o texto explica', () => {
        const pg = criarPosGolpe({ estados: [{ id: 'envenenado', chance: 100 }], danoOriginal: 100, nomeAtacante: 'Heroi' });
        expect(pg.aplicar('pj:Goblin', alvo, 0, { atravessou: true })).toBe(0);
        expect(pg.causouDano()).toBe(false);
        expect(pg.resultado().textos).toEqual(['🌫️ o golpe atravessou o corpo de Goblin (Modo Logia)']);
        expect(pg.alvoParaGravar('pj:Goblin', alvo)).toBe(alvo);
    });
    it('não empurra', () => {
        expect(dadosDoGolpe({ ficha, dano: 0, atravessou: true }).anulado).toBe(true);
        expect(dadosDoGolpe({ ficha, dano: 0 }).anulado).toBe(false);
    });
    it('Dano Rápido: energia informada vale mais que o padrão', () => {
        const base = { alvo: { nome: 'Goblin', ficha }, fichaDoAlvo: ficha, dano: 100, cenario, atacante: { nome: 'Heroi', ficha: {} } };
        expect(calcularDanoRapido(base)).toMatchObject({ valor: 0, atravessouOCorpo: true });
        expect(calcularDanoRapido({ ...base, energias: ['mana'] }).atravessouOCorpo).toBe(false);
        expect(calcularDanoRapido({ ...base, atacante: null }).atravessouOCorpo).toBe(false);
    });
    it('energias da Habilidade e do Feed', () => {
        const mana = { energia: 'mana', valor: 10, modo: 'fixo' };
        expect(energiasDaHabilidade({ custo: mana })).toEqual(['mana']);
        expect(energiasDaHabilidade({}, { custoPercentual: 10, energiaCombustao: 'aura' })).toEqual(['aura']);
        expect(energiasDaHabilidade({}, { custoPorTurno: mana })).toEqual(['mana']);
        expect(energiasDaHabilidade({}, {})).toEqual([]);
        expect(energiasDaHabilidade({ dano: { valor: '10' } }, {}, true)).toBe(null);
        expect(energiasDaHabilidade({ dano: { valor: '10', tiposDano: ['cortante'] } }, {}, true)).toEqual([]);
        expect(energiasNoFeed({ tipoAtaque: 'Físico', energiasUsadas: { 0: 'mana' }, energiasEscondidas: ['aura'] })).toEqual(['mana', 'aura']);
        expect(energiasNoFeed({ energiasUsadas: [] })).toBeUndefined();
    });
});
