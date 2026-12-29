import { describe, it, expect, beforeEach } from 'vitest';
import { reduzirDanoNoAlvo } from './alvoCombate';
import { calcularDanoRapido } from './danoRapido';
import useStore from '../stores/useStore';

// QA - dano com elementos em volta.
const base = useStore.getState();
beforeEach(() => useStore.setState(base, true));

const vital = (b) => ({ base: b, mBase: 1, mGeral: 1, mFormas: 1, mAbsoluto: 1, mUnico: '1.0', atual: b });
const pos = { x: 0, y: 0, z: 0, cenaId: 'c1' };
const ficha = (extra = {}) => ({ vida: vital(1000000000), mana: vital(1), aura: vital(1), chakra: vital(1), corpo: vital(1), forca: { base: 1 }, poderes: [], inventario: [], passivas: [], divisores: {}, posicao: pos, ...extra });
const zona = { id: 1, nome: 'Zona de Vilao (fogo)', elemento: 'fogo', x: 0, y: 0, z: 0, raio: 2, cenaId: 'c1' };
const cen = (extra = {}, cena = {}) => ({ ativa: 'c1', lista: { c1: { escala: 1.5, ...cena } }, zonas: [zona], ...extra });

const nosDois = (elemento, c, f = ficha(), extra = {}) => {
    useStore.setState({ meuNome: 'Heroi', minhaFicha: ficha(), personagens: { Goblin: f, ...(extra.personagens || {}) }, cenario: c });
    const a = reduzirDanoNoAlvo({ isPersonagem: true, nome: 'Goblin', ficha: f }, 1000, elemento, { cenario: c, verdadeiro: !!extra.verdadeiro });
    const b = calcularDanoRapido({ alvo: { nome: 'Goblin', ficha: f }, fichaDoAlvo: f, dano: 1000, elemento, divisorMesa: 1, pontosVida: 0, cenario: c, verdadeiro: !!extra.verdadeiro });
    expect(b.valor).toBe(a.final);
    return { valor: a.final, texto: `${a.texto} ${b.textoReducao}` };
};

describe('dano x elementos em volta', () => {
    it('Água em Zona de Fogo +25%; Vento -25%', () => {
        expect(nosDois('agua', cen()).valor).toBe(1250);
        expect(nosDois('vento', cen()).valor).toBe(750);
    });
    it('Fogo já em si: só o ±50%', () => {
        const f = ficha({ poderes: [{ id: 'p', nome: 'Manto', ativa: true, vertente: 'Elemental', elemento: 'fogo' }] });
        expect(nosDois('agua', cen(), f).valor).toBe(1500);
        expect(nosDois('vento', cen(), f).valor).toBe(500);
    });
    it('Cena vale e soma com a mesma Zona só uma vez', () => {
        expect(nosDois('agua', cen({ zonas: [] }, { elementos: ['fogo'] })).valor).toBe(1250);
        expect(nosDois('agua', cen({}, { elementos: ['fogo'] })).valor).toBe(1250);
    });
    it('Dano Verdadeiro e sistema desligado ignoram', () => {
        expect(nosDois('agua', cen(), ficha(), { verdadeiro: true }).valor).toBe(1000);
        expect(nosDois('agua', cen({ vantagensElementais: { ligado: false } })).valor).toBe(1000);
    });
    it('aura secreta: conta no dano, sem citar fonte nem elemento', () => {
        const dono = ficha({ poderes: [{ id: 's', nome: 'Brasa Oculta', ativa: true, secreta: true, vertente: 'Elemental', elemento: 'fogo', auraTurno: { raio: 2, efeitos: { dano: { valor: '1' } } } }] });
        const r = nosDois('agua', cen({ zonas: [] }), ficha(), { personagens: { Vilao: dono } });
        expect(r.valor).toBe(1250);
        expect(r.texto).toContain('Vantagem elemental');
        expect(r.texto).not.toMatch(/Brasa|Fogo/);
    });
});
