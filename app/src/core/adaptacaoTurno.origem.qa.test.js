import { describe, it, expect } from 'vitest';
import { aplicarAdaptacaoNoTurno } from './adaptacaoTurno';
import { registrarTurnoAdaptacao } from './adaptacao';
import { getPoderParaDisputa } from './disputaPoder';

const clone = (o) => JSON.parse(JSON.stringify(o));
const base = (origem, itemExtra = {}) => ({
    poderes: [{ id: 'p1', nome: 'Poder A', categoria: 'poder', ativa: false, ...itemExtra }],
    combate: { adaptacaoLigada: true, ...(origem ? { adaptacaoOrigem: origem } : {}) },
});
const ref = (extra = {}) => ({ tipo: 'poder', id: 'p1', nome: 'Poder A', ...extra });
const poder = getPoderParaDisputa(base(), 1);
const ctx = { oponente: { nome: 'Goblin', poder: poder * 1.5 }, divisorPoderMesa: 1 };

describe('aplicarAdaptacaoNoTurno com origem', () => {
    it('o portador de teste tem Poder positivo', () => expect(poder).toBeGreaterThan(0));
    it('sem origem: resultado, texto e ficha idênticos ao registro direto', () => {
        const a = base(); const b = clone(a);
        const esperado = registrarTurnoAdaptacao(b, { poderPortador: getPoderParaDisputa(b, 1), poderOponente: ctx.oponente.poder, nomeOponente: 'Goblin' });
        expect(aplicarAdaptacaoNoTurno(a, ctx)).toStrictEqual(esperado);
        expect(a).toStrictEqual(b);
        expect(esperado.texto).toMatch(/^Adaptação: \+25% neste turno \(oponente Goblin \+50% mais forte\)/);
    });
    it('passiva ganha com o item desligado e o texto cita a origem', () => {
        const f = base(ref());
        const r = aplicarAdaptacaoNoTurno(f, ctx);
        expect(r.gain).toBeCloseTo(25, 6);
        expect(r.texto).toMatch(/^Adaptação de Poder A \(Poder\): \+25%/);
        expect(f.combate.adaptacaoTurnos).toBe(1);
    });
    it('ativa desligada: null e não mexe em nada', () => {
        const f = base(ref({ exige: true }));
        Object.assign(f.combate, { adaptacaoFator: 1.2, adaptacaoSoma: 20, adaptacaoTurnos: 1, adaptacaoUltimo: { gain: 20 } });
        const antes = clone(f);
        expect(aplicarAdaptacaoNoTurno(f, ctx)).toBeNull();
        expect(f).toStrictEqual(antes);
    });
    it('ativa com item que saiu da ficha: null', () => {
        const f = base(ref({ exige: true })); f.poderes = [];
        expect(aplicarAdaptacaoNoTurno(f, ctx)).toBeNull();
        expect(f.combate.adaptacaoTurnos).toBeUndefined();
    });
    it('ativa ligada ganha igual à passiva', () => {
        const a = base(ref({ exige: true }), { ativa: true }); const p = base(ref(), { ativa: true });
        expect(aplicarAdaptacaoNoTurno(a, ctx)).toStrictEqual(aplicarAdaptacaoNoTurno(p, ctx));
        expect(a.combate.adaptacaoFator).toBe(p.combate.adaptacaoFator);
    });
    it('turno parado não entra na média: ligar, parar, ligar', () => {
        const f = base(ref({ exige: true }), { ativa: true });
        aplicarAdaptacaoNoTurno(f, ctx);
        f.poderes[0].ativa = false;
        aplicarAdaptacaoNoTurno(f, ctx);
        expect(f.combate.adaptacaoTurnos).toBe(1);
        f.poderes[0].ativa = true;
        aplicarAdaptacaoNoTurno(f, ctx);
        expect(f.combate.adaptacaoTurnos).toBe(2);
    });
    it('item secreto: ganha, mas o texto do Feed não cita', () => {
        const r = aplicarAdaptacaoNoTurno(base(ref(), { secreta: true }), ctx);
        expect(r.texto).toMatch(/^Adaptação: /); expect(r.texto).not.toContain('Poder A');
    });
});
