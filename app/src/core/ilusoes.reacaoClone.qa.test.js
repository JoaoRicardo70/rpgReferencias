import { describe, it, expect } from 'vitest';
import {
    criarEfeitoMapa, resolverGolpeClone, vidaFalsaPara, aplicarEdicaoSobVidaFalsa, textoGolpeNoClone,
    AGUENTA_PADRAO, MARCA_FANTASMA,
} from './ilusoes';

const figura = (over = {}) => criarEfeitoMapa({ tipo: 'fantasma', nome: 'Sombra', x: 1, y: 2, cena: 'default', agora: 10, ...over });

describe('criarEfeitoMapa - reacao e aguenta', () => {
    it.each(['apanha', 'esquiva', 'atravessa'])('guarda a reacao %s', (reacao) => {
        expect(figura({ reacao }).reacao).toBe(reacao);
    });
    it.each(['mestre', '', undefined, 'explode'])('reacao %s nao e gravada (Mestre resolve)', (reacao) => {
        const e = figura({ reacao, aguenta: 5 });
        expect(e).not.toHaveProperty('reacao');
        expect(e).not.toHaveProperty('aguenta');
    });
    it('aguenta so existe quando apanha', () => {
        expect(figura({ reacao: 'esquiva', aguenta: 5 })).not.toHaveProperty('aguenta');
    });
    it.each([['', AGUENTA_PADRAO], [undefined, AGUENTA_PADRAO], [0, AGUENTA_PADRAO], [-2, AGUENTA_PADRAO], ['abc', AGUENTA_PADRAO], ['1', 1], [4.4, 4], [999, 10]])(
        'aguenta %s vira %s', (aguenta, esperado) => {
            expect(figura({ reacao: 'apanha', aguenta }).aguenta).toBe(esperado);
        });
    it('sem nome devolve null', () => {
        expect(figura({ nome: '   ', reacao: 'apanha' })).toBeNull();
    });
});

describe('resolverGolpeClone', () => {
    it('Mestre resolve devolve null', () => {
        expect(resolverGolpeClone(figura(), 'Alice')).toBeNull();
    });
    it('efeito ausente ou que nao e figura devolve null', () => {
        expect(resolverGolpeClone(null, 'Alice')).toBeNull();
        expect(resolverGolpeClone({ tipo: 'vida', reacao: 'apanha' }, 'Alice')).toBeNull();
    });
    it('esquiva mantem a figura', () => {
        const e = figura({ reacao: 'esquiva' });
        const r = resolverGolpeClone(e, 'Alice');
        expect(r.efeito).toBe(e);
        expect(r.linha).toContain('esquivou');
        expect(r.linha).toContain('Alice');
    });
    it('atravessa remove a figura', () => {
        const r = resolverGolpeClone(figura({ reacao: 'atravessa' }), 'Alice');
        expect(r.efeito).toBeNull();
        expect(r.linha).toContain('atravessou');
    });
    it('apanha perde Vida aparente ate sumir', () => {
        let e = figura({ reacao: 'apanha', aguenta: 3 });
        const original = { ...e };
        const r1 = resolverGolpeClone(e, 'Alice', 100);
        expect(r1.efeito).toMatchObject({ levados: 1, vidaPct: 67, golpeEm: 100 });
        expect(e).toEqual(original); // não muta a entrada
        const r2 = resolverGolpeClone(r1.efeito, 'Alice', 200);
        expect(r2.efeito).toMatchObject({ levados: 2, vidaPct: 33, golpeEm: 200 });
        const r3 = resolverGolpeClone(r2.efeito, 'Alice', 300);
        expect(r3.efeito).toBeNull();
        expect(r3.resumo).toContain('3 de 3');
    });
    it('aguenta 1 some no primeiro golpe', () => {
        expect(resolverGolpeClone(figura({ reacao: 'apanha', aguenta: 1 }), 'Alice').efeito).toBeNull();
    });
});

const ilusoes = (efeitos, over = {}) => ({
    i1: {
        id: 'i1', usuario: 'Mestre1', poderId: 'p1', rank: 5, sentidos: ['visao'], criadoEm: 1,
        alvos: [{ nome: 'Alice', estado: 'oculta', cd: 10 }],
        mapa: Object.fromEntries(efeitos.map((e, i) => [`e${i}`, { id: `e${i}`, cena: 'default', ...e }])), ...over,
    },
});
const pers = { Mestre1: { poderes: [{ id: 'p1', ativa: true }] } };
const idSombra = `Sombra${MARCA_FANTASMA}`;

describe('vidaFalsaPara - propria Vida e figura que apanhou', () => {
    it('vale para a propria Vida', () => {
        expect(vidaFalsaPara(ilusoes([{ tipo: 'vida', quem: 'Alice', pct: 30, criadoEm: 2 }]), 'Alice', pers, 'Alice')).toBe(30);
    });
    it('quem nao e enganado ve null', () => {
        expect(vidaFalsaPara(ilusoes([{ tipo: 'vida', quem: 'Bruno', pct: 30 }]), 'Bruno', pers, 'Bruno')).toBeNull();
    });
    it('figura intacta nao falseia nada', () => {
        expect(vidaFalsaPara(ilusoes([{ tipo: 'fantasma', nome: 'Sombra', criadoEm: 2 }]), 'Alice', pers, idSombra)).toBeNull();
    });
    it('vidaPct da figura vence um efeito vida mais velho', () => {
        const il = ilusoes([{ tipo: 'vida', quem: idSombra, pct: 90, criadoEm: 5 }, { tipo: 'fantasma', nome: 'Sombra', vidaPct: 67, golpeEm: 9, criadoEm: 2 }]);
        expect(vidaFalsaPara(il, 'Alice', pers, idSombra)).toBe(67);
    });
    it('efeito vida mais novo que o golpe vence, em qualquer ordem', () => {
        const golpe = { tipo: 'fantasma', nome: 'Sombra', vidaPct: 67, golpeEm: 9, criadoEm: 2 };
        const vida = { tipo: 'vida', quem: idSombra, pct: 90, criadoEm: 20 };
        expect(vidaFalsaPara(ilusoes([golpe, vida]), 'Alice', pers, idSombra)).toBe(90);
        expect(vidaFalsaPara(ilusoes([vida, golpe]), 'Alice', pers, idSombra)).toBe(90);
    });
});

describe('aplicarEdicaoSobVidaFalsa', () => {
    it('aplica so a diferenca no valor real', () => {
        expect(aplicarEdicaoSobVidaFalsa(800, 500, 490, 1000)).toBe(790);
        expect(aplicarEdicaoSobVidaFalsa(800, 500, 600, 1000)).toBe(900);
    });
    it('sem mudanca mantem o real', () => {
        expect(aplicarEdicaoSobVidaFalsa(800, 500, 500, 1000)).toBe(800);
    });
    it('limita entre 0 e o maximo', () => {
        expect(aplicarEdicaoSobVidaFalsa(100, 500, 0, 1000)).toBe(0);
        expect(aplicarEdicaoSobVidaFalsa(900, 500, 1000, 1000)).toBe(1000);
    });
    it('Vida real ausente parte do maximo', () => {
        expect(aplicarEdicaoSobVidaFalsa(undefined, 500, 400, 1000)).toBe(900);
    });
});

describe('textoGolpeNoClone', () => {
    const base = { atacante: 'Alice', clone: 'Sombra', usuario: 'Mestre1' };
    it('muda o final conforme quem resolve', () => {
        expect(textoGolpeNoClone(base)).toContain('Resolva');
        expect(textoGolpeNoClone({ ...base, automatico: true })).toContain('O app resolve quando o Dano for rolado');
        expect(textoGolpeNoClone({ ...base, resumo: 'A figura esquivou.' })).toContain('Resolvido pelo app: A figura esquivou.');
    });
});
