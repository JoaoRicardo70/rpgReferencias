import { describe, it, expect } from 'vitest';
import { nomesEscondidosPara, ilusaoDoFantasma, textoGolpeNoClone, MARCA_FANTASMA } from './ilusoes';

const GENJ = { id: 'p1', nome: 'Miragem', ativa: true };
const personagens = (ativa = true) => ({ Mestre1: { poderes: [{ ...GENJ, ativa }] }, Alice: {}, Bruno: {}, Carla: {} });
const il = (extra = {}) => ({
    id: 'i1', usuario: 'Mestre1', poderId: 'p1', poderNome: 'Miragem', rank: 5, maestria: 0, sentidos: ['visao'], criadoEm: 1,
    alvos: [{ nome: 'Alice', estado: 'oculta', cd: 10 }],
    mapa: {
        e1: { id: 'e1', tipo: 'esconder', quem: 'Bruno', cena: 'c1', criadoEm: 1 },
        e2: { id: 'e2', tipo: 'esconder', quem: 'Carla', cena: 'c2', criadoEm: 2 },
        e3: { id: 'e3', tipo: 'fantasma', nome: 'Sombra', x: 1, y: 2, cena: 'c1', criadoEm: 3 },
    },
    ...extra,
});
const mapa = (i = il()) => ({ i1: i });

describe('nomesEscondidosPara', () => {
    it('devolve quem foi escondido, filtrando pela cena', () => {
        expect(nomesEscondidosPara(mapa(), 'Alice', personagens(), 'c1')).toEqual(['Bruno']);
        expect(nomesEscondidosPara(mapa(), 'Alice', personagens(), 'c2')).toEqual(['Carla']);
        expect(nomesEscondidosPara(mapa(), 'Alice', personagens(), 'outra')).toEqual([]);
    });
    it('sem cenaId (undefined) vale para todas as cenas, ordenado', () => {
        expect(nomesEscondidosPara(mapa(), 'Alice', personagens())).toEqual(['Bruno', 'Carla']);
    });
    it('cena vazia/null cai em "default"', () => {
        const i = il({ mapa: { e1: { id: 'e1', tipo: 'esconder', quem: 'Bruno' } } });
        expect(nomesEscondidosPara(mapa(i), 'Alice', personagens(), '')).toEqual(['Bruno']);
        expect(nomesEscondidosPara(mapa(i), 'Alice', personagens(), null)).toEqual(['Bruno']);
    });
    it('quem nao esta enganado recebe lista vazia', () => {
        expect(nomesEscondidosPara(mapa(), 'Bruno', personagens(), 'c1')).toEqual([]);
        expect(nomesEscondidosPara(mapa(), 'Carla', personagens(), 'c1')).toEqual([]);
    });
    it('ignora alvo quebrada ou resistiu', () => {
        ['quebrada', 'resistiu', 'pendente'].forEach((estado) => {
            const i = il({ alvos: [{ nome: 'Alice', estado, cd: 1 }] });
            expect(nomesEscondidosPara(mapa(i), 'Alice', personagens(), 'c1')).toEqual([]);
        });
    });
    it('alvo detectada continua sob efeito', () => {
        const i = il({ alvos: [{ nome: 'Alice', estado: 'detectada', cd: 1 }] });
        expect(nomesEscondidosPara(mapa(i), 'Alice', personagens(), 'c1')).toEqual(['Bruno']);
    });
    it('ignora ilusao cujo usuario nao segura mais o Poder', () => {
        expect(nomesEscondidosPara(mapa(), 'Alice', personagens(false), 'c1')).toEqual([]);
        expect(nomesEscondidosPara(mapa(), 'Alice', {}, 'c1')).toEqual([]);
    });
    it('nunca esconde o proprio jogador e ignora deslocar/fantasma', () => {
        const i = il({ mapa: { e1: { id: 'e1', tipo: 'esconder', quem: 'Alice', cena: 'c1' }, e2: { id: 'e2', tipo: 'deslocar', quem: 'Bruno', x: 1, y: 1, cena: 'c1' } } });
        expect(nomesEscondidosPara(mapa(i), 'Alice', personagens(), 'c1')).toEqual([]);
    });
    it('entradas invalidas', () => {
        expect(nomesEscondidosPara(null, 'Alice', {}, 'c1')).toEqual([]);
        expect(nomesEscondidosPara(mapa(), '', personagens(), 'c1')).toEqual([]);
        expect(nomesEscondidosPara(mapa(), undefined, personagens(), 'c1')).toEqual([]);
        expect(nomesEscondidosPara([], 'Alice', personagens(), 'c1')).toEqual([]);
    });
    it('sem duplicatas com duas ilusoes escondendo o mesmo', () => {
        const dois = { i1: il(), i2: il({ id: 'i2' }) };
        expect(nomesEscondidosPara(dois, 'Alice', personagens(), 'c1')).toEqual(['Bruno']);
    });
    it('mapa de efeitos como lista tambem funciona', () => {
        const i = il({ mapa: [{ id: 'e1', tipo: 'esconder', quem: 'Bruno', cena: 'c1' }] });
        expect(nomesEscondidosPara(mapa(i), 'Alice', personagens(), 'c1')).toEqual(['Bruno']);
    });
});

describe('ilusaoDoFantasma', () => {
    const id = `Sombra${MARCA_FANTASMA}`;
    it('acha a ilusao e o efeito pelo id com a marca U+200B', () => {
        const r = ilusaoDoFantasma(mapa(), 'Alice', personagens(), id);
        expect(r.ilusao.id).toBe('i1');
        expect(r.efeito.nome).toBe('Sombra');
        expect(id.endsWith('\u200b')).toBe(true);
    });
    it('id sem a marca ou de personagem real devolve null', () => {
        expect(ilusaoDoFantasma(mapa(), 'Alice', personagens(), 'Sombra')).toBeNull();
        expect(ilusaoDoFantasma(mapa(), 'Alice', personagens(), 'Bruno')).toBeNull();
        expect(ilusaoDoFantasma(mapa(), 'Alice', personagens(), `Outro${MARCA_FANTASMA}`)).toBeNull();
    });
    it('null para quem nao esta enganado, quebrada ou Poder desligado', () => {
        expect(ilusaoDoFantasma(mapa(), 'Bruno', personagens(), id)).toBeNull();
        expect(ilusaoDoFantasma(mapa(il({ alvos: [{ nome: 'Alice', estado: 'quebrada' }] })), 'Alice', personagens(), id)).toBeNull();
        expect(ilusaoDoFantasma(mapa(), 'Alice', personagens(false), id)).toBeNull();
    });
    it('entradas invalidas', () => {
        expect(ilusaoDoFantasma(null, 'Alice', personagens(), id)).toBeNull();
        expect(ilusaoDoFantasma(mapa(), '', personagens(), id)).toBeNull();
        expect(ilusaoDoFantasma(mapa(), 'Alice', personagens(), undefined)).toBeNull();
    });
});

describe('textoGolpeNoClone', () => {
    it('inclui atacante, clone e usuario', () => {
        const t = textoGolpeNoClone({ atacante: 'Alice', clone: 'Sombra', usuario: 'Mestre1' });
        expect(t).toContain('Alice');
        expect(t).toContain('"Sombra"');
        expect(t).toContain('ilusão de Mestre1');
        expect(t).not.toContain('Acerto:');
        expect(t).not.toContain('Dano rolado:');
    });
    it('inclui acerto e dano arredondados para baixo, aceitando 0', () => {
        const t = textoGolpeNoClone({ atacante: 'Alice', clone: 'S', golpes: { acerto: 17.9, dano: 0 } });
        expect(t).toContain('Acerto: 17');
        expect(t).toContain('Dano rolado: 0');
        expect(t).not.toContain('ilusão de');
    });
    it('ignora valores nao numericos', () => {
        const t = textoGolpeNoClone({ atacante: 'A', clone: 'S', golpes: { acerto: undefined, dano: 'abc' } });
        expect(t).not.toContain('Acerto:');
        expect(t).not.toContain('Dano rolado:');
    });
    it('BUG candidato: acerto null/"" vira 0 (Number(null)=0) e aparece como Acerto: 0', () => {
        const t = textoGolpeNoClone({ atacante: 'A', clone: 'S', golpes: { acerto: null, dano: '' } });
        expect(t).not.toContain('Acerto:');
        expect(t).not.toContain('Dano rolado:');
    });
});
