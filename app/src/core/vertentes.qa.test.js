import { describe, it, expect } from 'vitest';
import {
    idVertente, nivelLiberado, nivelHierarquico, vertentesDaFicha, nivelDaVertente, ganhoDeStacksPorTurno, maximoDeLeis,
    capacidadeDaMatriz, pisoDominioElemental, textoInfluencia, chaveDeUnicidade, conflitosDeUnicidade, infoVertente,
} from './vertentes.js';

// QA — Vertentes por nível (Poder, Infinity, Singularidade), influência e unicidade.

const ficha = (h = {}) => ({ hierarquia: h });

describe('idVertente', () => {
    it('aceita id, rótulo, acentos e maiúsculas', () => {
        expect(idVertente('Utilitário')).toBe('Utilitario');
        expect(idVertente('utilitario')).toBe('Utilitario');
        expect(idVertente('ELEMENTAL')).toBe('Elemental');
        expect(idVertente('  conceitual ')).toBe('Conceitual');
        expect(idVertente('acumulativo')).toBe('Acumulativo');
    });
    it('valor desconhecido, vazio ou nulo => ""', () => {
        expect(idVertente('Fogo')).toBe('');
        expect(idVertente('')).toBe('');
        expect(idVertente(null)).toBe('');
        expect(idVertente(undefined)).toBe('');
        expect(idVertente(42)).toBe('');
    });
    it('infoVertente devolve o objeto ou null', () => {
        expect(infoVertente('elemental')?.icone).toBe('🌪️');
        expect(infoVertente('x')).toBeNull();
    });
});

describe('nivelLiberado', () => {
    it('poder e infinity só com true estrito', () => {
        expect(nivelLiberado(ficha({ poder: true }), 'poder')).toBe(true);
        expect(nivelLiberado(ficha({ poder: 'true' }), 'poder')).toBe(false);
        expect(nivelLiberado(ficha({ infinity: 1 }), 'infinity')).toBe(false);
        expect(nivelLiberado(ficha({ infinity: true }), 'infinity')).toBe(true);
    });
    it('singularidade liberada por grau "0".."3" (string ou número)', () => {
        ['0', '1', '2', '3', 0, 3].forEach(g => expect(nivelLiberado(ficha({ singularidade: g }), 'singularidade')).toBe(true));
        ['', '4', '-1', null, undefined, true, false].forEach(g => expect(nivelLiberado(ficha({ singularidade: g }), 'singularidade')).toBe(false));
    });
    it('ficha nula ou sem hierarquia => false', () => {
        expect(nivelLiberado(null, 'poder')).toBe(false);
        expect(nivelLiberado({}, 'singularidade')).toBe(false);
    });
});

describe('nivelHierarquico', () => {
    it('0 mundano; maior nível liberado', () => {
        expect(nivelHierarquico(null)).toBe(0);
        expect(nivelHierarquico(ficha())).toBe(0);
        expect(nivelHierarquico(ficha({ poder: true }))).toBe(1);
        expect(nivelHierarquico(ficha({ poder: true, infinity: true }))).toBe(2);
        expect(nivelHierarquico(ficha({ infinity: true, singularidade: '2' }))).toBe(3);
        expect(nivelHierarquico(ficha({ singularidade: '0' }))).toBe(3);
    });
});

describe('vertentesDaFicha', () => {
    it('só níveis liberados e com Vertente válida', () => {
        const f = ficha({
            poder: true, poderVertente: 'elemental', poderElemento: ' Fogo ', poderNome: ' Chamas ',
            infinity: false, infinityVertente: 'Conceitual',
            singularidade: '1', singularidadeVertente: 'Nada',
        });
        expect(vertentesDaFicha(f)).toEqual([{ nivelId: 'poder', nivel: 1, vertente: 'Elemental', elemento: 'Fogo', nome: 'Chamas' }]);
    });
    it('lista os três quando liberados', () => {
        const f = ficha({ poder: true, poderVertente: 'Acumulativo', infinity: true, infinityVertente: 'Utilitário', singularidade: '3', singularidadeVertente: 'Conceitual' });
        expect(vertentesDaFicha(f).map(v => [v.nivelId, v.vertente])).toEqual([['poder', 'Acumulativo'], ['infinity', 'Utilitario'], ['singularidade', 'Conceitual']]);
    });
    it('ficha nula => []', () => { expect(vertentesDaFicha(null)).toEqual([]); });
});

describe('nivelDaVertente e derivados', () => {
    const f = ficha({ poder: true, poderVertente: 'Acumulativo', infinity: true, infinityVertente: 'Acumulativo' });
    it('maior nível em que a Vertente aparece', () => {
        expect(nivelDaVertente(f, 'acumulativo')).toBe(2);
        expect(nivelDaVertente(f, 'Elemental')).toBe(0);
        expect(nivelDaVertente(f, 'xpto')).toBe(0);
    });
    it('ganhoDeStacksPorTurno = 1 + nível do Acumulativo', () => {
        expect(ganhoDeStacksPorTurno(ficha())).toBe(1);
        expect(ganhoDeStacksPorTurno(ficha({ poder: true, poderVertente: 'Acumulativo' }))).toBe(2);
        expect(ganhoDeStacksPorTurno(f)).toBe(3);
        expect(ganhoDeStacksPorTurno(ficha({ singularidade: '0', singularidadeVertente: 'Acumulativo' }))).toBe(4);
        expect(ganhoDeStacksPorTurno(null)).toBe(1);
    });
    it('maximoDeLeis = nível do Conceitual', () => {
        expect(maximoDeLeis(ficha())).toBe(0);
        expect(maximoDeLeis(ficha({ infinity: true, infinityVertente: 'Conceitual' }))).toBe(2);
        expect(maximoDeLeis(ficha({ singularidade: '2', singularidadeVertente: 'conceitual' }))).toBe(3);
    });
    it('capacidadeDaMatriz 0/2/4/6', () => {
        expect(capacidadeDaMatriz(ficha())).toBe(0);
        expect(capacidadeDaMatriz(ficha({ poder: true, poderVertente: 'Utilitário' }))).toBe(2);
        expect(capacidadeDaMatriz(ficha({ infinity: true, infinityVertente: 'Utilitario' }))).toBe(4);
        expect(capacidadeDaMatriz(ficha({ singularidade: '3', singularidadeVertente: 'Utilitario' }))).toBe(6);
    });
    it('Vertente de nível selado não conta', () => {
        expect(capacidadeDaMatriz(ficha({ poder: false, poderVertente: 'Utilitario' }))).toBe(0);
        expect(maximoDeLeis(ficha({ singularidade: '', singularidadeVertente: 'Conceitual' }))).toBe(0);
    });
});

describe('pisoDominioElemental', () => {
    it('3/6/9 por nível', () => {
        expect(pisoDominioElemental(ficha({ poder: true, poderVertente: 'Elemental', poderElemento: 'Fogo' }), 'Fogo')).toBe(3);
        expect(pisoDominioElemental(ficha({ infinity: true, infinityVertente: 'Elemental', infinityElemento: 'Fogo' }), 'Fogo')).toBe(6);
        expect(pisoDominioElemental(ficha({ singularidade: '1', singularidadeVertente: 'Elemental', singularidadeElemento: 'Fogo' }), 'Fogo')).toBe(9);
    });
    it('vale o maior entre os níveis do mesmo elemento', () => {
        const f = ficha({ poder: true, poderVertente: 'Elemental', poderElemento: 'Fogo', infinity: true, infinityVertente: 'Elemental', infinityElemento: 'Fogo' });
        expect(pisoDominioElemental(f, 'Fogo')).toBe(6);
    });
    it('comparação sem acento e sem caixa', () => {
        const f = ficha({ poder: true, poderVertente: 'Elemental', poderElemento: 'Água' });
        expect(pisoDominioElemental(f, 'agua')).toBe(3);
        expect(pisoDominioElemental(f, 'ÁGUA')).toBe(3);
    });
    it('outro elemento, Vertente não Elemental, elemento vazio => 0', () => {
        const f = ficha({ poder: true, poderVertente: 'Elemental', poderElemento: 'Fogo', infinity: true, infinityVertente: 'Conceitual', infinityElemento: 'Gelo' });
        expect(pisoDominioElemental(f, 'Gelo')).toBe(0);
        expect(pisoDominioElemental(f, 'Raio')).toBe(0);
        expect(pisoDominioElemental(f, '')).toBe(0);
        expect(pisoDominioElemental(f, null)).toBe(0);
        expect(pisoDominioElemental(null, 'Fogo')).toBe(0);
    });
});

describe('textoInfluencia', () => {
    it('Acumulativo', () => { expect(textoInfluencia('Acumulativo', 2)).toContain('+3 por turno'); });
    it('Elemental com e sem elemento', () => {
        expect(textoInfluencia('Elemental', 3, 'Fogo')).toBe('O Domínio de Fogo nunca fica abaixo do nível 9.');
        expect(textoInfluencia('elemental', 1)).toContain('seu elemento');
        expect(textoInfluencia('elemental', 1)).toContain('nível 3');
    });
    it('Conceitual: singular/plural, força e autoridade', () => {
        expect(textoInfluencia('Conceitual', 1)).toContain('Até 1 Lei da Cena');
        expect(textoInfluencia('Conceitual', 1)).toContain('força 3');
        expect(textoInfluencia('Conceitual', 1)).toContain('acima de Poder');
        expect(textoInfluencia('Conceitual', 3)).toContain('Até 3 Leis da Cena');
        expect(textoInfluencia('Conceitual', 3)).toContain('força 10');
        expect(textoInfluencia('Conceitual', 2)).toContain('acima de Infinity');
    });
    it('Utilitário', () => { expect(textoInfluencia('Utilitário', 2)).toBe('A Matriz guarda até 4 cópias com efeito.'); });
    it('sem Vertente ou nível => ""', () => {
        expect(textoInfluencia('', 2)).toBe('');
        expect(textoInfluencia('Elemental', 0)).toBe('');
        expect(textoInfluencia('Elemental', 'x')).toBe('');
    });
});

describe('chaveDeUnicidade', () => {
    it('Elemental pelo elemento (sem acento)', () => {
        expect(chaveDeUnicidade('Elemental', 'Água', 'Mar')).toBe('elemental:agua');
    });
    it('Elemental sem elemento cai no nome; outras pelo nome', () => {
        expect(chaveDeUnicidade('Elemental', '', 'Mar Eterno')).toBe('nome:mar eterno');
        expect(chaveDeUnicidade('Conceitual', 'Fogo', 'Lei Única')).toBe('nome:lei unica');
    });
    it('sem nome nem elemento => ""', () => {
        expect(chaveDeUnicidade('Conceitual', 'Fogo', '')).toBe('');
        expect(chaveDeUnicidade('Elemental', '', '  ')).toBe('');
    });
});

describe('conflitosDeUnicidade', () => {
    const infFogo = (nome = 'X') => ficha({ infinity: true, infinityVertente: 'Elemental', infinityElemento: 'Fogo', infinityNome: nome });
    it('Infinity Elemental do mesmo elemento conflita (por elemento, nome diferente)', () => {
        const eu = infFogo('Chama A');
        const r = conflitosDeUnicidade(eu, { Eu: eu, Rival: infFogo('Chama B') }, 'Eu');
        expect(r).toEqual([{ nivelId: 'infinity', rotulo: 'Infinity de Fogo', outros: ['Rival'] }]);
    });
    it('elemento com acento diferente ainda conflita', () => {
        const eu = ficha({ infinity: true, infinityVertente: 'Elemental', infinityElemento: 'Água' });
        const r = conflitosDeUnicidade(eu, { Outro: ficha({ infinity: true, infinityVertente: 'Elemental', infinityElemento: 'agua' }) });
        expect(r[0].outros).toEqual(['Outro']);
    });
    it('outras Vertentes por nome (Singularidade)', () => {
        const eu = ficha({ singularidade: '1', singularidadeVertente: 'Conceitual', singularidadeNome: 'Lei Única' });
        const outro = ficha({ singularidade: '2', singularidadeVertente: 'Conceitual', singularidadeNome: 'lei unica' });
        expect(conflitosDeUnicidade(eu, { B: outro })).toEqual([{ nivelId: 'singularidade', rotulo: 'Singularidade "Lei Única"', outros: ['B'] }]);
    });
    it('nomes diferentes não conflitam; níveis diferentes não conflitam', () => {
        const eu = ficha({ singularidade: '1', singularidadeVertente: 'Conceitual', singularidadeNome: 'A' });
        expect(conflitosDeUnicidade(eu, { B: ficha({ singularidade: '1', singularidadeVertente: 'Conceitual', singularidadeNome: 'B' }) })).toEqual([]);
        expect(conflitosDeUnicidade(infFogo(), { B: ficha({ singularidade: '1', singularidadeVertente: 'Elemental', singularidadeElemento: 'Fogo' }) })).toEqual([]);
    });
    it('Poder nunca conflita', () => {
        const p = () => ficha({ poder: true, poderVertente: 'Elemental', poderElemento: 'Fogo', poderNome: 'Igual' });
        expect(conflitosDeUnicidade(p(), { B: p(), C: p() })).toEqual([]);
    });
    it('ignora a própria ficha (mesma referência) e o próprio nome sanitizado', () => {
        const eu = infFogo();
        expect(conflitosDeUnicidade(eu, { qualquer: eu })).toEqual([]);
        expect(conflitosDeUnicidade(eu, { 'Dr_ Who': infFogo() }, 'Dr. Who')).toEqual([]);
        expect(conflitosDeUnicidade(eu, { 'Dr_ Who': infFogo() }, 'Outro')[0].outros).toEqual(['Dr_ Who']);
    });
    it('outro nível selado não conflita; vários outros são listados', () => {
        const selado = ficha({ infinity: false, infinityVertente: 'Elemental', infinityElemento: 'Fogo' });
        expect(conflitosDeUnicidade(infFogo(), { S: selado })).toEqual([]);
        expect(conflitosDeUnicidade(infFogo(), { A: infFogo(), B: infFogo(), C: null })[0].outros).toEqual(['A', 'B']);
    });
    it('sem chave (sem nome nem elemento) ou sem personagens => []', () => {
        const semNome = ficha({ infinity: true, infinityVertente: 'Conceitual' });
        expect(conflitosDeUnicidade(semNome, { B: ficha({ infinity: true, infinityVertente: 'Conceitual' }) })).toEqual([]);
        expect(conflitosDeUnicidade(infFogo(), null)).toEqual([]);
        expect(conflitosDeUnicidade(null, { B: infFogo() })).toEqual([]);
    });
});
