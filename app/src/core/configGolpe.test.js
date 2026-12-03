// @vitest-environment node
import { describe, it, expect, vi } from 'vitest';
import { montarHabilidadesDoGolpe, temFatores } from './configGolpe';

const poder = (extra = {}) => ({ id: 'p1', nome: 'Golpe', ativa: true, ...extra });
const tecnica = (extra = {}) => ({ id: 'm1', nome: 'Bola', equipado: true, elemento: 'Fogo', ...extra });

describe('temFatores', () => {
    it('true só com objeto statusFatores não vazio', () => {
        expect(temFatores({ statusFatores: { forca: 2 } })).toBe(true);
        [null, undefined, {}, { statusFatores: {} }, { statusFatores: null }, { statusFatores: 'x' }].forEach(p => expect(temFatores(p)).toBe(false));
    });
});

describe('montarHabilidadesDoGolpe', () => {
    it('sem poderes nem magias devolve lista vazia, mesmo com ficha vazia', () => {
        expect(montarHabilidadesDoGolpe({ ficha: {} })).toEqual([]);
    });
    it('aplica os padrões de um Poder mínimo', () => {
        const [h] = montarHabilidadesDoGolpe({ ficha: {}, poderes: [poder()] });
        expect(h).toMatchObject({ id: 'p1', nome: 'Golpe', dadosQtd: 0, dadosFaces: 20, custoPercentual: 0, comoPoder: false, semComoPoder: false, armaVinculada: '', statusUsados: ['forca'], energiaCombustao: 'mana', vertente: '', elemento: '' });
        expect(h).not.toHaveProperty('dadosExtra');
        expect(h).not.toHaveProperty('statusFatores');
    });
    it('com statusFatores não usa a Força implícita', () => {
        const [h] = montarHabilidadesDoGolpe({ ficha: {}, poderes: [poder({ statusFatores: { destreza: 3 } })] });
        expect(h.statusUsados).toEqual([]);
        expect(h.statusFatores).toEqual({ destreza: 3 });
    });
    it('skillCfg tem prioridade sobre o Poder', () => {
        const [h] = montarHabilidadesDoGolpe({ ficha: {}, poderes: [poder({ statusUsados: ['forca'], energiaCombustao: 'mana' })], skillCfg: { p1: { statusUsados: ['carisma'], energiaCombustao: 'aura', comoPoder: true, percComoPoder: 7 } } });
        expect(h).toMatchObject({ statusUsados: ['carisma'], energiaCombustao: 'aura', comoPoder: true, percComoPoder: 7 });
    });
    it('dadosExtra vem da ficha por padrão e aceita substituto (reuso)', () => {
        const p = poder({ dadosExtra: [{ qtd: 1, faces: 6 }] });
        expect(montarHabilidadesDoGolpe({ ficha: {}, poderes: [p] })[0].dadosExtra).toEqual([{ qtd: 1, faces: 6 }]);
        const fn = vi.fn(() => [{ qtd: 2, faces: 4 }]);
        expect(montarHabilidadesDoGolpe({ ficha: {}, poderes: [p], dadosExtraDoPoder: fn })[0].dadosExtra).toEqual([{ qtd: 2, faces: 4 }]);
    });
    it('Técnica: padrão de Inteligência, bônus vira efeito e Poderes vêm antes', () => {
        const r = montarHabilidadesDoGolpe({ ficha: {}, poderes: [poder()], magias: [tecnica({ bonusTipo: 'mbase', bonusValor: 2, custoValor: 5 })] });
        expect(r.map(x => x.id)).toEqual(['p1', 'm1']);
        expect(r[1]).toMatchObject({ statusUsados: ['inteligencia'], custoPercentual: 5, vertente: 'magia', elemento: 'Fogo', efeitos: [{ atributo: 'todos_status', propriedade: 'mbase', valor: 2 }] });
    });
    it('bonusTipo "nenhum" não gera efeito e elemento vazio vira Neutro', () => {
        const [h] = montarHabilidadesDoGolpe({ ficha: {}, magias: [tecnica({ bonusTipo: 'nenhum', elemento: '' })] });
        expect(h.efeitos).toEqual([]);
        expect(h.elemento).toBe('Neutro');
    });
    it.each([
        ['Poder elemental ativo', { poderes: [{ ativa: true, vertente: 'Elemental', elemento: ' Fogo ' }] }, 'elemental'],
        ['Poder elemental desligado', { poderes: [{ ativa: false, vertente: 'Elemental', elemento: 'Fogo' }] }, 'magia'],
        ['hierarquia.poder', { hierarquia: { poder: 'X', poderVertente: 'elemental', poderElemento: 'FOGO' } }, 'elemental'],
        ['hierarquia.infinity', { hierarquia: { infinity: 'Y', infinityVertente: 'elemental', infinityElemento: 'fogo' } }, 'elemental'],
    ])('elemento inato por %s', (_, ficha, vertente) => {
        expect(montarHabilidadesDoGolpe({ ficha, magias: [tecnica()] })[0].vertente).toBe(vertente);
    });
    it('respeita o limite de dados do elemento (Fogo básico = 50)', () => {
        const [h] = montarHabilidadesDoGolpe({ ficha: {}, magias: [tecnica({ dadosExtraQtd: 20, dadosExtraFaces: 10 })] });
        expect(h.dadosQtd).toBe(5);
        expect(h.dadosFaces).toBe(10);
    });
    it('não altera a ficha nem as fontes', () => {
        const ficha = { poderes: [poder({ efeitos: [] })], ataquesElementais: [tecnica()] };
        const antes = JSON.stringify(ficha);
        montarHabilidadesDoGolpe({ ficha, poderes: ficha.poderes, magias: ficha.ataquesElementais });
        expect(JSON.stringify(ficha)).toBe(antes);
    });
});
