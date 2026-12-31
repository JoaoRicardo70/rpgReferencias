import { describe, it, expect, beforeEach } from 'vitest';
import useStore from '../stores/useStore';
import { calcularCA } from './engine';
import { coletarEfeitos, valoresDeEfeitos, somarEfeitosBase, fontesDoEfeito, ATRIBUTOS_COM_QUANDO } from './efeitosCondicionais';
import { coletarEfeitosDeInimigos, LIMITE_PENALIDADE_INIMIGOS } from './efeitosDeInimigos';
import { getPropriedadesDoAtributo, ATRIBUTOS_AGRUPADOS, ajustarPropriedade } from './efeitos-constants';
import { efeitoAceitaEscalaMovimento } from './movimentoNoTurno';
import { normalizarPoder } from './sextaFeiraCriacao';
import { normalizarBuff } from './combos';

// QA - efeito `ca` = Evasiva + Resistencia.
const POS = { c1: { x: 1, y: 1 } };
const ef = (atributo, valor, extra = {}) => ({ atributo, propriedade: 'base', valor, ...extra });
const ficha = (extra = {}) => ({ bio: {}, forca: { base: 1000000 }, destreza: { base: 1000000 }, posicoes: { ...POS }, poderes: [], ...extra });
const poder = (efeitos = [], efeitosPassivos = [], extra = {}) => ({ id: 'p1', nome: 'Manto', ativa: true, efeitos, efeitosPassivos, ...extra });
const comPoder = (...a) => ficha({ poderes: [poder(...a)] });
const cas = (f) => [calcularCA(f, 'evasiva'), calcularCA(f, 'resistencia')];
const somas = (f, ctx) => [somarEfeitosBase(f, 'evasiva', ctx), somarEfeitosBase(f, 'resistencia', ctx)];

beforeEach(() => useStore.setState({ personagens: {}, cenario: { ativa: 'c1' }, minhaFicha: null }));

describe('constantes', () => {
    it('ca esta no grupo de defesa, so com base, com condicao e escala por movimento', () => {
        expect(ATRIBUTOS_AGRUPADOS.flatMap(g => g.options)).toContain('ca');
        expect(getPropriedadesDoAtributo('ca')).toEqual(['base']);
        expect(ajustarPropriedade('ca', 'mbase')).toBe('base');
        expect(ATRIBUTOS_COM_QUANDO).toContain('ca');
        expect(efeitoAceitaEscalaMovimento('ca')).toBe(true);
    });
});

describe('calcularCA com ca', () => {
    it('sobe as duas e equivale a dois efeitos separados', () => {
        const sem = cas(ficha());
        const junto = cas(comPoder([ef('ca', '50')]));
        expect(junto).toEqual(cas(comPoder([ef('evasiva', '50'), ef('resistencia', '50')])));
        expect(junto[0]).toBeGreaterThan(sem[0]);
        expect(junto[1]).toBeGreaterThan(sem[1]);
    });
    it('soma com efeitos evasiva/resistencia sem contar em dobro', () => {
        const f = comPoder([ef('ca', 5), ef('evasiva', 2), ef('resistencia', 3)]);
        expect(somas(f)).toEqual([7, 8]);
    });
    it('negativo reduz as duas', () => {
        const f = comPoder([ef('ca', '-20')]);
        expect(somas(f)).toEqual([-20, -20]);
        expect(cas(f)).toEqual(cas(comPoder([ef('evasiva', '-20'), ef('resistencia', '-20')])));
    });
    it('quando em_combate', () => {
        const efeito = ef('ca', 30, { quando: 'em_combate' });
        const fora = comPoder([efeito]);
        const dentro = ficha({ iniciativa: 12, poderes: [poder([efeito])] });
        expect(cas(fora)).toEqual(cas(ficha()));
        expect(cas(dentro)[0]).toBeGreaterThan(cas(ficha())[0]);
        expect(cas(dentro)[1]).toBeGreaterThan(cas(ficha())[1]);
    });
    it('ativo so com o Poder ligado; passivo sempre', () => {
        expect(somas(comPoder([ef('ca', 4)], [], { ativa: false }))).toEqual([0, 0]);
        expect(somas(comPoder([], [ef('ca', 4)], { ativa: false }))).toEqual([4, 4]);
        expect(somas(comPoder([ef('ca', 4)]))).toEqual([4, 4]);
    });
    it('item equipado (e nao equipado)', () => {
        const item = (equipado) => ficha({ inventario: [{ id: 'i', nome: 'Elmo', tipo: 'armadura', equipado, efeitos: [ef('ca', 3)], efeitosPassivos: [ef('ca', 1)] }] });
        expect(somas(item(true))).toEqual([4, 4]);
        expect(somas(item(false))).toEqual([0, 0]);
    });
    it('Forma ativa (config)', () => {
        const formas = [{ id: 'f', nome: 'F', configs: [{ id: 'c', efeitos: [ef('ca', 6)], efeitosPassivos: [] }] }];
        expect(somas(comPoder([], [], { formas, formaAtivaId: 'f', configAtivaId: 'c' }))).toEqual([6, 6]);
        expect(somas(comPoder([], [], { formas }))).toEqual([0, 0]);
    });
    it('buff temporario', () => {
        const f = ficha({ buffsTemporarios: [{ id: 'b', nome: 'Escudo', restantes: 2, efeitos: [ef('ca', 7)] }] });
        expect(somas(f)).toEqual([7, 7]);
    });
    it('Combo concluido', () => {
        const f = ficha({
            combos: [{ id: 'c1', nome: 'Serie', iniciador: { nome: 'g', buffs: [ef('ca', 4)] }, passos: [] }],
            combate: { comboEstado: { concluidos: ['c1'] } },
        });
        expect(somas(f)).toEqual([4, 4]);
    });
    it('normalizarBuff aceita ca e corrige a propriedade', () => {
        expect(normalizarBuff({ atributo: 'ca', propriedade: 'mbase', valor: 2 })).toMatchObject({ atributo: 'ca', propriedade: 'base', valor: 2 });
    });
    it('nao afeta acerto nem iniciativa; propriedade fora de base nao conta', () => {
        const f = comPoder([ef('ca', 9)]);
        expect(valoresDeEfeitos(f, 'acerto')).toEqual([]);
        expect(valoresDeEfeitos(f, 'iniciativa')).toEqual([]);
        expect(somas(comPoder([{ atributo: 'ca', propriedade: 'mbase', valor: 9 }]))).toEqual([0, 0]);
    });
    it('fontesDoEfeito cita a fonte nas duas defesas', () => {
        const f = comPoder([ef('ca', 2)]);
        expect(fontesDoEfeito(f, 'evasiva')).toEqual(['Manto']);
        expect(fontesDoEfeito(f, 'resistencia')).toEqual(['Manto']);
    });
    it('escala por movimento com teto', () => {
        const efeito = ef('ca', 0, { escalaMovimento: { fator: 2, max: 3 } });
        const andou = (q) => ficha({ iniciativa: 10, combate: { quadradosNoTurno: q }, poderes: [poder([efeito])] });
        expect(somas(andou(2))).toEqual([4, 4]);
        expect(somas(andou(10))).toEqual([6, 6]);
        expect(somas(andou(0))).toEqual([0, 0]);
    });
});

describe('valeParaInimigos com ca', () => {
    const npc = (efeitos, nome = 'Manto') => ficha({ isNPC: true, poderes: [poder(efeitos, [], { id: nome, nome })] });
    const pen = (atributo, valor) => ef(atributo, valor, { valeParaInimigos: true, quando: '' });
    const coletar = (personagens) => coletarEfeitosDeInimigos({ defensor: { dados: ficha(), nome: 'Heroi' }, personagens, cenario: { ativa: 'c1' }, cenaId: 'c1', avaliar: () => true });
    const total = (l, a) => l.filter(e => e.atributo === a).reduce((s, e) => s + Number(e.valor), 0);

    it('vira penalidade de evasiva e resistencia', () => {
        const r = coletar({ Vilao: npc([pen('ca', '-5')]) });
        expect([total(r, 'evasiva'), total(r, 'resistencia'), total(r, 'ca'), total(r, 'acerto')]).toEqual([-5, -5, 0, 0]);
    });
    it('teto -20 por atributo, junto com evasiva', () => {
        const r = coletar({ Vilao: npc([pen('evasiva', '-15'), pen('ca', '-15')]) });
        expect(total(r, 'evasiva')).toBe(-LIMITE_PENALIDADE_INIMIGOS);
        expect(total(r, 'resistencia')).toBe(-15);
    });
    it('teto entre portadores diferentes', () => {
        const r = coletar({ VilaoA: npc([pen('ca', '-14')], 'A'), VilaoB: npc([pen('ca', '-14')], 'B') });
        expect([total(r, 'evasiva'), total(r, 'resistencia')]).toEqual([-20, -20]);
    });
    it('ca positivo nao vira penalidade', () => {
        expect(coletar({ Vilao: npc([pen('ca', '5')]) })).toEqual([]);
    });
    it('nao vale para o proprio dono', () => {
        expect(somas(comPoder([pen('ca', '-5')]))).toEqual([0, 0]);
    });
    it('chega na CA do defensor pela mesa', () => {
        const d = ficha();
        useStore.setState({ personagens: { Vilao: npc([pen('ca', '-6')]), Heroi: d }, cenario: { ativa: 'c1' }, meuNome: 'Heroi', minhaFicha: d });
        const lista = coletarEfeitos(d, 'Heroi').filter(e => ['evasiva', 'resistencia'].includes(e.atributo));
        expect(lista.map(e => e.atributo).sort()).toEqual(['evasiva', 'resistencia']);
    });
});

describe('Sexta-Feira aceita ca', () => {
    it('normalizarPoder mantem ca, forca base, condicao, escala e marca de inimigos', () => {
        const { objeto } = normalizarPoder({ nome: 'Guarda', efeitos: [
            { atributo: 'ca', propriedade: 'base', valor: 2, quando: 'em_combate' },
            { atributo: 'ca', propriedade: 'base', valor: -3, valeParaInimigos: true },
            { atributo: 'ca', propriedade: 'base', valor: 1, escalaMovimento: { fator: 1, max: 4 } },
        ] });
        expect(objeto.efeitos.map(e => e.atributo)).toEqual(['ca', 'ca', 'ca']);
        expect(objeto.efeitos.every(e => e.propriedade === 'base')).toBe(true);
        expect(objeto.efeitos[0].quando).toBe('em_combate');
        expect(objeto.efeitos[1].valeParaInimigos).toBe(true);
        expect(objeto.efeitos[2].escalaMovimento).toEqual({ fator: 1, max: 4 });
    });
});
