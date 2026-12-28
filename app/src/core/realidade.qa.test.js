import { describe, it, expect } from 'vitest';
import {
    TECNICAS_REALIDADE, AUTORIDADES_REALIDADE, tecnicaDeRealidade, autoridadeDeRealidade, nivelAutoridadeRealidade,
    infoAutoridade, infoTecnica, manipulaRealidade, compararRealidade,
} from './realidade.js';
import { coletarEfeitosDasLeis, decretarLei } from './leisDaCena.js';
import { capitulosDaParte, partesVisiveisClassificacao, LABEL_CAPITULO_CLASSIFICACAO } from './partesClassificacao.js';

// QA — Manipulação de Realidade: core puro, Leis da Cena e capítulo da Classificação.

const r = (autoridade, tecnica, extra = {}) => ({ hierarquia: { realidadeAutoridade: autoridade, realidadeTecnica: tecnica, ...extra } });

describe('tabelas', () => {
    it('Técnicas 0..4 e Autoridades em ordem crescente', () => {
        expect(TECNICAS_REALIDADE.map(t => t.nivel)).toEqual([0, 1, 2, 3, 4]);
        expect(AUTORIDADES_REALIDADE.map(a => a.id)).toEqual(['comum', 'filho', 'singularidade', 'divindade']);
        expect(AUTORIDADES_REALIDADE.map(a => a.nivel)).toEqual([0, 1, 2, 3]);
    });
});

describe('tecnicaDeRealidade / infoTecnica', () => {
    it.each([[undefined, 0], [null, 0], ['', 0], ['abc', 0], [NaN, 0], [Infinity, 0], [-3, 0], [0, 0], [1, 1], ['3', 3], [2.9, 2], [4, 4], [99, 4]])('%s => %s', (v, esperado) => {
        expect(tecnicaDeRealidade({ hierarquia: { realidadeTecnica: v } })).toBe(esperado);
    });
    it('ficha ausente => 0', () => {
        expect(tecnicaDeRealidade(null)).toBe(0);
        expect(tecnicaDeRealidade({})).toBe(0);
    });
    it('infoTecnica limita a faixa', () => {
        expect(infoTecnica(-1).nivel).toBe(0);
        expect(infoTecnica(50).nivel).toBe(4);
        expect(infoTecnica('2').rotulo).toBe('Intermediária');
        expect(infoTecnica(undefined).rotulo).toBe('Nenhuma');
    });
});

describe('autoridadeDeRealidade', () => {
    it('sem marcação: comum; Grau 0 => singularidade; outros Graus => comum', () => {
        expect(autoridadeDeRealidade(null)).toBe('comum');
        expect(autoridadeDeRealidade({ hierarquia: { singularidade: '0' } })).toBe('singularidade');
        expect(autoridadeDeRealidade({ hierarquia: { singularidade: 0 } })).toBe('singularidade');
        for (const g of ['1', '2', '3', '']) expect(autoridadeDeRealidade({ hierarquia: { singularidade: g } })).toBe('comum');
    });
    it('marcação vence o Grau 0 (para cima e para baixo)', () => {
        expect(autoridadeDeRealidade(r('divindade', 0, { singularidade: '0' }))).toBe('divindade');
        expect(autoridadeDeRealidade(r('comum', 0, { singularidade: '0' }))).toBe('comum');
    });
    it.each(['', 'toString', '__proto__', 'constructor', 'hasOwnProperty', 'DIVINDADE', 'x'])('id inválido "%s" => padrão', (id) => {
        expect(autoridadeDeRealidade(r(id, 0))).toBe('comum');
        expect(autoridadeDeRealidade(r(id, 0, { singularidade: '0' }))).toBe('singularidade');
        expect(nivelAutoridadeRealidade(r(id, 0))).toBe(0);
        expect(infoAutoridade(id).id).toBe('comum');
    });
    it('manipulaRealidade: Técnica ou Autoridade acima de comum', () => {
        expect(manipulaRealidade(null)).toBe(false);
        expect(manipulaRealidade(r('comum', 0))).toBe(false);
        expect(manipulaRealidade(r('', 1))).toBe(true);
        expect(manipulaRealidade(r('filho', 0))).toBe(true);
        expect(manipulaRealidade({ hierarquia: { singularidade: '0' } })).toBe(true);
    });
});

describe('compararRealidade', () => {
    const nomes = { a: 'Ana', b: 'Bia' };
    it('Autoridade vence mesmo com Técnica menor (nos dois lados)', () => {
        const x = compararRealidade(r('filho', 0), r('comum', 4), nomes);
        expect(x).toMatchObject({ vencedor: 'a', pelo: 'autoridade' });
        expect(x.texto).toBe('Ana prevalece: Filho da Realidade está acima de Comum.');
        const y = compararRealidade(r('singularidade', 4), r('divindade', 1), nomes);
        expect(y.vencedor).toBe('b');
        expect(y.texto).toBe('Bia prevalece: Divindade está acima de A Singularidade.');
    });
    it('Autoridade igual: decide a Técnica', () => {
        const x = compararRealidade(r('filho', 1), r('filho', 3), nomes);
        expect(x).toMatchObject({ vencedor: 'b', pelo: 'tecnica' });
        expect(x.texto).toBe('Bia prevalece: mesma Autoridade, Técnica Avançada contra Básica.');
        expect(compararRealidade(r('', 2), r('', 0), nomes).vencedor).toBe('a');
    });
    it('tudo empatado: Disputa de Poder (inclusive fichas vazias)', () => {
        for (const [a, b] of [[r('filho', 2), r('filho', 2)], [null, undefined]]) {
            expect(compararRealidade(a, b)).toEqual({ vencedor: 'disputa', pelo: '', texto: 'Mesma Autoridade e mesma Técnica: decide a Disputa de Poder.' });
        }
    });
    it('nomes padrão A/B e Grau 0 automático', () => {
        expect(compararRealidade({ hierarquia: { singularidade: '0' } }, r('filho', 4)).texto).toMatch(/^A prevalece: A Singularidade/);
    });
});

describe('Leis da Cena x Autoridade de Realidade', () => {
    const lei = (nivel = 2, extra = {}) => ({ id: 'l1', texto: 'x', tipo: 'peso', alcance: 'todos', estado: 'ativa', nivel, ...extra });
    const naC1 = (h = {}, leis = []) => ({ posicoes: { c1: { x: 1, y: 1 } }, hierarquia: h, combate: { leis } });
    const rodar = (alvo, personagens) => coletarEfeitosDasLeis({ alvo: { dados: alvo, nome: 'Alvo' }, personagens, cenario: { ativa: 'c1' }, cenaId: 'c1' });
    const A = (autoridade, ...args) => ({ Autor: naC1({ realidadeAutoridade: autoridade }, [lei(...args)]) });

    it.each([
        ['filho', 'comum', 0], ['comum', 'comum', 1], ['filho', 'filho', 1], ['comum', 'filho', 1],
        ['singularidade', 'filho', 0], ['singularidade', 'divindade', 1], ['divindade', 'singularidade', 0], ['divindade', 'divindade', 1],
    ])('alvo %s x autor %s => %s efeito(s)', (alvo, autor, n) => {
        expect(rodar(naC1({ realidadeAutoridade: alvo }), A(autor))).toHaveLength(n);
    });
    it('Lei do Mestre (nível 0) vale para a Divindade', () => {
        expect(rodar(naC1({ realidadeAutoridade: 'divindade' }), A('comum', 0))).toHaveLength(1);
    });
    it('Grau 0 automático escapa de autor comum, mas não de autor com autoridade igual', () => {
        expect(rodar(naC1({ singularidade: '0' }), A('', 3))).toEqual([]);
        expect(rodar(naC1({ singularidade: '0' }), A('singularidade', 3))).toHaveLength(1);
    });
    it('Técnica não livra ninguém', () => {
        expect(rodar(naC1({ realidadeTecnica: 4 }), A(''))).toHaveLength(1);
    });
    it('o filtro é por autor: a Lei mais fraca de um autor com mais autoridade continua valendo', () => {
        const res = rodar(naC1({ realidadeAutoridade: 'filho' }), {
            Forte: naC1({}, [lei(3)]),
            Alto: naC1({ realidadeAutoridade: 'divindade' }, [lei(1)]),
        });
        expect(res).toHaveLength(1);
        expect(res[0].valor).toBe(-3);
    });
    it('comportamento atual: Lei que o Mestre decreta numa ficha COM Vertente Conceitual ganha nível > 0 e pode ser ignorada', () => {
        const dono = naC1({ infinity: true, infinityVertente: 'Conceitual' });
        const l = decretarLei(dono, { texto: 'do Mestre', tipo: 'peso' }, { isMestre: true });
        expect(l.nivel).toBe(2);
        expect(rodar(naC1({ realidadeAutoridade: 'filho' }), { Dono: dono })).toEqual([]);
    });
});

describe('capítulo Manipulação de Realidade', () => {
    it('só quem manipula (Mestre também); sempre no fim da parte comum', () => {
        // Sem Acumulativo nem nada em uso o Comum fica vazio (Marcadores & Adaptação é capítulo do Acumulativo).
        expect(capitulosDaParte('comum', {}, false)).toEqual([]);
        expect(capitulosDaParte('comum', r('comum', 0), false)).toEqual([]);
        expect(capitulosDaParte('comum', r('toString', 0), false)).toEqual([]);
        expect(capitulosDaParte('comum', {}, true)).toEqual([]);
        expect(capitulosDaParte('comum', r('', 1), true).at(-1)).toBe('realidade');
        for (const f of [r('', 1), r('filho', 0), { hierarquia: { singularidade: '0' } }]) {
            expect(capitulosDaParte('comum', f, false).at(-1)).toBe('realidade');
        }
    });
    it('não aparece nas outras partes e tem rótulo', () => {
        const partes = partesVisiveisClassificacao(r('divindade', 4, { poder: true, infinity: true, singularidade: '1' }), true);
        expect(partes.filter(p => p.capitulos.includes('realidade')).map(p => p.id)).toEqual(['comum']);
        expect(LABEL_CAPITULO_CLASSIFICACAO.realidade.label).toBe('Manipulação de Realidade');
    });
});
