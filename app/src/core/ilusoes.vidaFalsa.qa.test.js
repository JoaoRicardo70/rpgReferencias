import { describe, it, expect } from 'vitest';
import { TIPOS_EFEITO_MAPA, criarEfeitoMapa, vidaFalsaPara, MARCA_FANTASMA } from './ilusoes';

const ilusao = (id, criadoEm, efeitos, alvos = [{ nome: 'Alice', estado: 'oculta', cd: 10 }], extra = {}) => ({
    id, usuario: 'Mestre1', poderId: 'p1', poderNome: 'Miragem', rank: 5, maestria: 0, sentidos: ['visao'], criadoEm, alvos,
    mapa: Object.fromEntries(efeitos.map((e, i) => [`e${id}${i}`, { id: `e${id}${i}`, tipo: 'vida', cena: 'default', criadoEm, ...e }])), ...extra,
});
const pers = { Mestre1: { poderes: [{ id: 'p1', ativa: true }] }, Alice: {}, Bruno: {} };

describe('criarEfeitoMapa vida', () => {
    it('tipo vida existe em TIPOS_EFEITO_MAPA', () => expect(TIPOS_EFEITO_MAPA).toContain('vida'));
    it('cria efeito valido sem x/y', () => {
        const e = criarEfeitoMapa({ tipo: 'vida', quem: 'Bruno', pct: 30, cena: 'c1', agora: 5 });
        expect(e).toMatchObject({ tipo: 'vida', quem: 'Bruno', pct: 30, cena: 'c1', criadoEm: 5 });
        expect(e).not.toHaveProperty('x');
    });
    it.each([[150, 100], [-20, 0], [0, 0], [100, 100], [33.6, 34], [33.4, 33], ['45', 45], ['0', 0]])('pct %s -> %s', (i, o) => {
        expect(criarEfeitoMapa({ tipo: 'vida', quem: 'Bruno', pct: i }).pct).toBe(o);
    });
    it.each([[''], [null], [undefined], ['abc'], [NaN], [Infinity], [{}]])('pct invalido %s -> null', (p) => {
        expect(criarEfeitoMapa({ tipo: 'vida', quem: 'Bruno', pct: p })).toBeNull();
    });
    it('sem quem -> null', () => {
        expect(criarEfeitoMapa({ tipo: 'vida', pct: 50 })).toBeNull();
        expect(criarEfeitoMapa({ tipo: 'vida', quem: '', pct: 50 })).toBeNull();
    });
    it('quem figura falsa (com marca) preservado', () => {
        expect(criarEfeitoMapa({ tipo: 'vida', quem: `Vulto${MARCA_FANTASMA}`, pct: 10 }).quem).toBe(`Vulto${MARCA_FANTASMA}`);
    });
    it('outros tipos continuam exigindo x/y e nao dependem de pct', () => {
        expect(criarEfeitoMapa({ tipo: 'esconder', quem: 'Bruno' })).toMatchObject({ tipo: 'esconder', quem: 'Bruno' });
        expect(criarEfeitoMapa({ tipo: 'deslocar', quem: 'Bruno', x: 1, y: 2 })).toMatchObject({ x: 1, y: 2 });
        expect(criarEfeitoMapa({ tipo: 'deslocar', quem: 'Bruno', pct: 5 })).toBeNull();
        expect(criarEfeitoMapa({ tipo: 'fantasma', nome: 'V', x: 1, y: 1 })).toMatchObject({ tipo: 'fantasma', nome: 'V' });
        expect(criarEfeitoMapa({ tipo: 'xyz', quem: 'a', pct: 1 })).toBeNull();
    });
});

describe('vidaFalsaPara', () => {
    const base = { i1: ilusao('i1', 10, [{ quem: 'Bruno', pct: 25 }]) };
    it('devolve pct para o enganado', () => expect(vidaFalsaPara(base, 'Alice', pers, 'Bruno')).toBe(25));
    it('aceita pct 0', () => expect(vidaFalsaPara({ i1: ilusao('i1', 10, [{ quem: 'Bruno', pct: 0 }]) }, 'Alice', pers, 'Bruno')).toBe(0));
    it('estado detectada tambem engana', () => {
        const il = { i1: ilusao('i1', 10, [{ quem: 'Bruno', pct: 40 }], [{ nome: 'Alice', estado: 'detectada', cd: 1 }]) };
        expect(vidaFalsaPara(il, 'Alice', pers, 'Bruno')).toBe(40);
    });
    it.each(['pendente', 'quebrada', 'resistiu'])('estado %s nao engana', (estado) => {
        const il = { i1: ilusao('i1', 10, [{ quem: 'Bruno', pct: 40 }], [{ nome: 'Alice', estado, cd: 1 }]) };
        expect(vidaFalsaPara(il, 'Alice', pers, 'Bruno')).toBeNull();
    });
    it('usuario sem o Poder ativo (ilusao nao mantida) -> null', () => {
        expect(vidaFalsaPara(base, 'Alice', { ...pers, Mestre1: { poderes: [] } }, 'Bruno')).toBeNull();
        expect(vidaFalsaPara(base, 'Alice', { ...pers, Mestre1: { poderes: [{ id: 'p1', ativa: false }] } }, 'Bruno')).toBeNull();
        expect(vidaFalsaPara(base, 'Alice', {}, 'Bruno')).toBeNull();
    });
    it('nao enganado (Carla) e outros personagens -> null', () => {
        expect(vidaFalsaPara(base, 'Carla', pers, 'Bruno')).toBeNull();
        expect(vidaFalsaPara(base, 'Alice', pers, 'Mestre1')).toBeNull();
    });
    it('vale tambem para a propria Vida do enganado', () => {
        const il = { i1: ilusao('i1', 10, [{ quem: 'Alice', pct: 5 }]) };
        expect(vidaFalsaPara(il, 'Alice', pers, 'Alice')).toBe(5);
    });
    it('a mais recente vence (dentro da mesma ilusao e entre ilusoes)', () => {
        const il = { i1: ilusao('i1', 10, [{ quem: 'Bruno', pct: 25, criadoEm: 3 }, { quem: 'Bruno', pct: 60, criadoEm: 9 }]), i2: ilusao('i2', 5, [{ quem: 'Bruno', pct: 80, criadoEm: 7 }]) };
        expect(vidaFalsaPara(il, 'Alice', pers, 'Bruno')).toBe(60);
        const il2 = { i1: ilusao('i1', 10, [{ quem: 'Bruno', pct: 25, criadoEm: 3 }]), i2: ilusao('i2', 5, [{ quem: 'Bruno', pct: 80, criadoEm: 7 }]) };
        expect(vidaFalsaPara(il2, 'Alice', pers, 'Bruno')).toBe(80);
    });
    it('ilusao que nao engana Alice nao interfere na que engana', () => {
        const il = { i1: ilusao('i1', 10, [{ quem: 'Bruno', pct: 25, criadoEm: 3 }]), i2: ilusao('i2', 5, [{ quem: 'Bruno', pct: 80, criadoEm: 99 }], [{ nome: 'Carla', estado: 'oculta', cd: 1 }]) };
        expect(vidaFalsaPara(il, 'Alice', pers, 'Bruno')).toBe(25);
    });
    it('figura falsa: id com marca', () => {
        const f = `Vulto${MARCA_FANTASMA}`;
        const il = { i1: ilusao('i1', 10, [{ quem: f, pct: 70 }]) };
        expect(vidaFalsaPara(il, 'Alice', pers, f)).toBe(70);
        expect(vidaFalsaPara(il, 'Alice', pers, 'Vulto')).toBeNull();
    });
    it('efeitos de outros tipos ignorados', () => {
        const il = ilusao('i1', 10, []);
        il.mapa = { a: { id: 'a', tipo: 'esconder', quem: 'Bruno', pct: 5, cena: 'default', criadoEm: 1 } };
        expect(vidaFalsaPara({ i1: il }, 'Alice', pers, 'Bruno')).toBeNull();
    });
    it('pct fora da faixa ou invalido no dado e tratado', () => {
        expect(vidaFalsaPara({ i1: ilusao('i1', 1, [{ quem: 'Bruno', pct: 500 }]) }, 'Alice', pers, 'Bruno')).toBe(100);
        expect(vidaFalsaPara({ i1: ilusao('i1', 1, [{ quem: 'Bruno', pct: -5 }]) }, 'Alice', pers, 'Bruno')).toBe(0);
        expect(vidaFalsaPara({ i1: ilusao('i1', 1, [{ quem: 'Bruno', pct: 'x' }]) }, 'Alice', pers, 'Bruno')).toBeNull();
    });
    it.each([[null], [undefined], [{}], ['x'], [[]]])('ilusoes invalidas %s -> null', (v) => expect(vidaFalsaPara(v, 'Alice', pers, 'Bruno')).toBeNull());
    it('argumentos faltando -> null', () => {
        expect(vidaFalsaPara(base, '', pers, 'Bruno')).toBeNull();
        expect(vidaFalsaPara(base, null, pers, 'Bruno')).toBeNull();
        expect(vidaFalsaPara(base, 'Alice', pers, '')).toBeNull();
        expect(vidaFalsaPara(base, 'Alice', pers, undefined)).toBeNull();
        expect(vidaFalsaPara(base, 'Alice', undefined, 'Bruno')).toBeNull();
    });
    it('nao muta a entrada', () => {
        const c = JSON.stringify(base);
        vidaFalsaPara(base, 'Alice', pers, 'Bruno');
        expect(JSON.stringify(base)).toBe(c);
    });
});
