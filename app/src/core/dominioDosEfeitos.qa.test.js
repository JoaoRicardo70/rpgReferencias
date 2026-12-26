import { describe, it, expect } from 'vitest';
import { produce, freeze } from 'immer';
import { bonusDominioDosEfeitos } from './dominioDosEfeitos.js';
import { getNivelDominio, getNivelDominioSemEfeitos, getNivelDominioTreinado } from './dominios.js';
import { ELEMENTOS_SISTEMA } from './elementos.js';
import { GRUPOS_ELEMENTO_DESTINO, textoContraDoEfeito, normalizarAlvoDoEfeito } from './alvoDano.js';
import { criarFusao, definirFusaoPerfeita } from './fusao.js';
import { escalarPorFator } from './estagios.js';
import { getPropriedadesDoAtributo, ATRIBUTOS_AGRUPADOS, ATRIBUTOS_AGRUPADOS_SEM_ESTADO, ATRIBUTOS_AGRUPADOS_ITEM_SEM_ESTADO } from './efeitos-constants.js';
import { normalizarBuff, ATRIBUTOS_BUFF } from './combos.js';
import { normalizarEfeitoEntropia, ATRIBUTOS_ENTROPIA } from './entropia.js';
import { normalizarSuporte } from './suporte.js';
import { CAMPOS_HABILIDADE_PROMPT } from './importadorHabilidades.js';
import { ATRIBUTOS_EFEITO, ATRIBUTOS_EFEITO_PODER, normalizarPoder, normalizarComboProposta, normalizarFollowUpProposta } from './sextaFeiraCriacao.js';

// QA - efeito dominio_elemental: niveis somados ao Dominio de um elemento. Contas feitas a mao.

const ef = (valor, escopo = 'fogo', extra = {}) => ({ atributo: 'dominio_elemental', propriedade: 'base', valor, ...(escopo === null ? {} : { escopo }), ...extra });
const forma = (id, nome, efeitos, extra = {}) => ({ id, nome, categoria: 'forma', ativa: true, efeitos, efeitosPassivos: [], ...extra });
const ficha = (poderes = [], dominios = {}, extra = {}) => ({ poderes, dominios, ...extra });
const dom = (nivel) => ({ nivel, categoria: 'elementos_basicos' });
const com = (efeitos, treinado = 0, elemento = 'Fogo') => ficha([forma(1, 'Forma do Vento', efeitos)], treinado ? { [elemento]: dom(treinado) } : {});

describe('somar aos niveis', () => {
    it('treinado 3 + Forma ligada 2 = 5; o treinado continua 3', () => {
        const f = com([ef(2)], 3);
        expect(getNivelDominio(f, 'Fogo')).toBe(5);
        expect(getNivelDominioSemEfeitos(f, 'Fogo')).toBe(3);
        expect(getNivelDominioTreinado(f, 'Fogo')).toBe(3);
        expect(f.dominios.Fogo.nivel).toBe(3);
    });
    it('Forma desligada nao conta o efeito ativo; o passivo conta', () => {
        const f = ficha([forma(1, 'Forma do Vento', [ef(4)], { ativa: false, efeitosPassivos: [ef(1)] })], { Fogo: dom(2) });
        expect(getNivelDominio(f, 'Fogo')).toBe(3);
    });
    it('duas Formas no mesmo elemento somam (1 + 2 + 3 = 6) e outro elemento nao recebe', () => {
        const f = ficha([forma(1, 'Forma do Vento', [ef(2)]), forma(2, 'Forma do Gelo', [ef(3)])], { Fogo: dom(1) });
        expect(getNivelDominio(f, 'Fogo')).toBe(6);
        expect(getNivelDominio(f, 'Gelo')).toBe(0);
    });
    it('item equipado conta; desequipado nao; passiva conta', () => {
        const item = (equipado) => ({ id: 9, nome: 'Anel', equipado, efeitos: [ef(2)], efeitosPassivos: [] });
        expect(bonusDominioDosEfeitos({ inventario: [item(true)] }, 'Fogo')).toBe(2);
        expect(bonusDominioDosEfeitos({ inventario: [item(false)] }, 'Fogo')).toBe(0);
        expect(bonusDominioDosEfeitos({ passivas: [{ nome: 'P', efeitos: [ef(3)] }] }, 'Fogo')).toBe(3);
    });
    it.each([['Água', 'agua'], ['AGUA', 'Água'], ['água', 'AGUA'], ['Éter', 'ether'], ['Vácuo', 'vacuo']])('Dominio "%s" com escopo "%s"', (nome, escopo) => {
        expect(getNivelDominio(com([ef(2, escopo)]), nome)).toBe(2);
    });
    it('todo elemento do seletor sobe o Dominio pelo nome de exibicao e pelo id', () => {
        const ids = GRUPOS_ELEMENTO_DESTINO.flatMap(g => g.itens.map(i => i.id));
        expect(ids.length).toBeGreaterThan(30);
        ids.forEach(id => {
            const el = ELEMENTOS_SISTEMA.find(e => e.id === id);
            const f = com([ef(2, id)]);
            expect([id, getNivelDominio(f, el.nome)]).toEqual([id, 2]);
            expect([id, getNivelDominio(f, el.id)]).toEqual([id, 2]);
        });
    });
    it('soma sobre o piso da Hierarquia: max(2, 6) + 2 = 8; max(8, 6) + 1 = 9', () => {
        const h = { infinity: true, infinityVertente: 'Elemental', infinityElemento: 'Fogo' };
        expect(getNivelDominio({ ...com([ef(2)], 2), hierarquia: h }, 'Fogo')).toBe(8);
        expect(getNivelDominio({ ...com([ef(1)], 8), hierarquia: h }, 'Fogo')).toBe(9);
    });
    it('teto 10', () => {
        expect(getNivelDominio(com([ef(7)], 6), 'Fogo')).toBe(10);
        expect(getNivelDominio(com([ef(999)]), 'Fogo')).toBe(10);
        expect(getNivelDominio(ficha([forma(1, 'A', [ef(6)]), forma(2, 'B', [ef(6)])]), 'Fogo')).toBe(10);
    });
});

describe('valores', () => {
    it('negativo e zero nao contam (nem abatem um positivo)', () => {
        expect(getNivelDominio(com([ef(-3)], 5), 'Fogo')).toBe(5);
        expect(getNivelDominio(com([ef(2), ef(-5), ef(0)], 5), 'Fogo')).toBe(7);
    });
    it('a parte decimal da SOMA e descartada: 1.5 + 1.6 = 3; um 2.9 = 2; 0.5 + 0.5 = 1', () => {
        expect(bonusDominioDosEfeitos(com([ef(1.5), ef(1.6)]), 'Fogo')).toBe(3);
        expect(bonusDominioDosEfeitos(com([ef('2.9')]), 'Fogo')).toBe(2);
        expect(bonusDominioDosEfeitos(com([ef(0.5), ef(0.5)]), 'Fogo')).toBe(1);
    });
    it('1.1 + 4.1 + 1.8 = 7 niveis (sem erro de ponto flutuante)', () => {
        expect(bonusDominioDosEfeitos(com([ef(1.1), ef(4.1), ef(1.8)]), 'Fogo')).toBe(7);
    });
    it('texto numerico conta; texto nao numerico, vazio, null e Infinity nao', () => {
        expect(bonusDominioDosEfeitos(com([ef('3')]), 'Fogo')).toBe(3);
        ['abc', '', null, undefined, Infinity, NaN, {}].forEach(v => expect(bonusDominioDosEfeitos(com([ef(v)]), 'Fogo')).toBe(0));
    });
});

describe('escopo', () => {
    it.each([null, '', 'todos', 'fisico', 'cat:elementos-basicos', 'dano:cortante', 'pol:yin', 'tipo:golpe', 'banana', 'ataque'])('escopo %j nao faz nada', (escopo) => {
        const f = com([ef(3, escopo)], 2);
        ['Fogo', 'Cinético', 'fisico', 'Elementos Básicos'].forEach(n => expect(bonusDominioDosEfeitos(f, n)).toBe(0));
        expect(getNivelDominio(f, 'Fogo')).toBe(2);
    });
    it('textos do efeito', () => {
        expect(textoContraDoEfeito(ef(2, 'fogo'))).toBe(' em Fogo');
        expect(textoContraDoEfeito(ef(2, null))).toBe(' (falta escolher o elemento)');
        expect(normalizarAlvoDoEfeito('dominio_elemental', 'fisico')).toBeNull();
    });
    it('so existe a propriedade base', () => {
        expect(getPropriedadesDoAtributo('dominio_elemental')).toEqual(['base']);
    });
});

describe('Estagio e Fusao', () => {
    const estagios = { habilitado: true, maximo: 5, crescimento: 100 };
    it('Estagio 2 com crescimento 100%: dominio continua 2, forca dobra', () => {
        const efs = [ef(2), { atributo: 'forca', propriedade: 'base', valor: 10 }];
        const f = ficha([forma(1, 'Forma do Vento', efs, { estagios, estagioAtual: 2 })]);
        expect(getNivelDominio(f, 'Fogo')).toBe(2);
        const escalados = escalarPorFator(efs, 2);
        expect(Number(escalados[0].valor)).toBe(2);
        expect(Number(escalados[1].valor)).toBe(20);
    });
    it('Fusao de duas Formas com elementos diferentes: cada elemento sobe o seu, Perfeita ou nao', () => {
        const vital = () => ({ base: 1000000, mBase: 1, mGeral: 1, mFormas: 1, mAbsoluto: 1, mUnico: '1.0', atual: 100 });
        const f = ficha([
            forma(1, 'Forma do Vento', [ef(2, 'vento')], { ativa: false }),
            forma(2, 'Forma do Gelo', [ef(3, 'gelo')], { ativa: false }),
        ], {}, { vida: vital(), mana: vital(), aura: vital(), chakra: vital(), corpo: vital(), combate: {} });
        expect(criarFusao(f, { ids: ['1', '2'], nome: 'Nevasca', agora: 900 }).ok).toBe(true);
        const fus = f.poderes.find(p => p.id === 900);
        expect(getNivelDominio(f, 'Vento')).toBe(0);
        fus.ativa = true;
        expect([getNivelDominio(f, 'Vento'), getNivelDominio(f, 'Gelo')]).toEqual([2, 3]);
        definirFusaoPerfeita(f, 900, true);
        expect([getNivelDominio(f, 'Vento'), getNivelDominio(f, 'Gelo')]).toEqual([2, 3]);
    });
});

describe('ficha nula ou malformada', () => {
    it.each([null, undefined, 0, '', 'x', 5, {}, [], { poderes: {}, inventario: 'x', passivas: 3, seresSelados: null }, { poderes: [null, 1, { ativa: true }], inventario: [null], passivas: [null, {}], dominios: null }])('%j nao quebra', (f) => {
        expect(bonusDominioDosEfeitos(f, 'Fogo')).toBe(0);
        expect(getNivelDominio(f, 'Fogo')).toBe(0);
    });
    it('sem nome de Dominio = 0', () => {
        ['', null, undefined].forEach(n => expect(bonusDominioDosEfeitos(com([ef(2)]), n)).toBe(0));
    });
});

describe('memoria', () => {
    it('ficha congelada: varios elementos e leituras repetidas', () => {
        const f = freeze(com([ef(2), ef(3, 'gelo')]), true);
        for (let i = 0; i < 3; i++) expect([bonusDominioDosEfeitos(f, 'Fogo'), bonusDominioDosEfeitos(f, 'Gelo'), bonusDominioDosEfeitos(f, 'Raio')]).toEqual([2, 3, 0]);
    });
    it('duas fichas congeladas alternadas na mesma execucao nao se misturam', () => {
        const a = freeze(com([ef(2)]), true);
        const b = freeze(com([ef(5)]), true);
        expect([a, b, a, b].map(f => bonusDominioDosEfeitos(f, 'Fogo'))).toEqual([2, 5, 2, 5]);
    });
    it('Immer: desligar e religar a Forma muda o resultado na hora', () => {
        const a = produce(com([ef(2)], 1), () => {});
        const fria = freeze(a, true);
        expect(getNivelDominio(fria, 'Fogo')).toBe(3);
        const b = produce(fria, d => { d.poderes[0].ativa = false; });
        expect(getNivelDominio(b, 'Fogo')).toBe(1);
        expect(getNivelDominio(fria, 'Fogo')).toBe(3);
        const c = produce(b, d => { d.poderes[0].ativa = true; });
        expect(getNivelDominio(c, 'Fogo')).toBe(3);
    });
    it('rascunho nao congelado nao fica guardado', () => {
        const f = com([ef(2)]);
        expect(bonusDominioDosEfeitos(f, 'Fogo')).toBe(2);
        f.poderes[0].efeitos[0].valor = 4;
        expect(bonusDominioDosEfeitos(f, 'Fogo')).toBe(4);
    });
});

describe('Elemento Verdadeiro: o bonus nao cria o Dominio do zero', () => {
    const raio = (dominios, extra = {}) => ({ ...com([ef(3, 'raio')]), dominios, ...extra });
    it.each(['Raio Verdadeiro', 'RAIO VERDADEIRO', 'Raio Verdadeira'])('sem Dominio em "%s" continua 0, mesmo com Raio treinado', (nome) => {
        expect(getNivelDominio(raio({}), nome)).toBe(0);
        expect(getNivelDominio(raio({ Raio: dom(5) }), nome)).toBe(0);
    });
    it('treinado na forma Verdadeira: 2 + 3 = 5 (e o Raio comum tambem sobe)', () => {
        const f = raio({ 'Raio Verdadeiro': dom(2) });
        expect(getNivelDominio(f, 'Raio Verdadeiro')).toBe(5);
        expect(getNivelDominio(f, 'Raio')).toBe(3);
    });
    it('piso da Hierarquia na forma Verdadeira tambem conta: 6 + 3 = 9', () => {
        const f = raio({}, { hierarquia: { infinity: true, infinityVertente: 'Elemental', infinityElemento: 'Raio Verdadeiro' } });
        expect(getNivelDominio(f, 'Raio Verdadeiro')).toBe(9);
    });
    it('teto e Agua Verdadeira com acento', () => {
        const f = { ...com([ef(9, 'agua')]), dominios: { 'Água Verdadeira': dom(4) } };
        expect(getNivelDominio(f, 'Agua Verdadeira')).toBe(10);
    });
});

describe('quem guarda o elemento oferece o atributo; os outros nao oferecem nem aceitam', () => {
    const buff = { nome: 'B', atributo: 'dominio_elemental', propriedade: 'base', valor: 2, escopo: 'fogo' };
    const atributos = (grupos) => grupos.flatMap(g => g.options);
    it('oferecido em itens/Formas de item e aceito pela Sexta/importador', () => {
        expect(atributos(ATRIBUTOS_AGRUPADOS_ITEM_SEM_ESTADO)).toContain('dominio_elemental');
        expect(ATRIBUTOS_EFEITO).toContain('dominio_elemental');
        expect(ATRIBUTOS_EFEITO_PODER).toContain('dominio_elemental');
    });
    it('fora das listas de buffs, Pactos, Combos e Entropia', () => {
        [atributos(ATRIBUTOS_AGRUPADOS), atributos(ATRIBUTOS_AGRUPADOS_SEM_ESTADO), ATRIBUTOS_BUFF, ATRIBUTOS_ENTROPIA].forEach(l => expect(l).not.toContain('dominio_elemental'));
        expect(CAMPOS_HABILIDADE_PROMPT).not.toContain('dominio_elemental');
    });
    it('Combo, Entropia e Suporte descartam', () => {
        expect(normalizarBuff(buff)).toBeNull();
        expect(normalizarEfeitoEntropia(buff)).toBeNull();
        expect(normalizarSuporte({ buffs: [buff], duracao: 3 })).toBeNull();
    });
    it('propostas da Sexta (Combo e Follow Up) descartam e avisam', () => {
        const combo = normalizarComboProposta({ nome: 'C', iniciador: { nome: 'a', buffs: [buff] }, passos: [{ nome: 'b' }] });
        expect(combo.objeto.iniciador.buffs).toEqual([]);
        expect(combo.avisos.join(' ')).toMatch(/descartados/);
        const fu = normalizarFollowUpProposta({ nome: 'F', niveis: [{ combos: 1, buffs: [buff] }] });
        expect(fu.objeto.niveis.flatMap(n => n.buffs)).toEqual([]);
        expect(fu.avisos.join(' ')).toMatch(/descartados/);
    });
    it('Suporte proposto pela Sexta descarta e avisa', () => {
        const forca = { atributo: 'forca', propriedade: 'base', valor: 5 };
        const { objeto, avisos } = normalizarPoder({ nome: 'P', categoria: 'habilidade', suporte: { buffs: [buff, forca], duracao: 3 } });
        expect(objeto.suporte.buffs.map(b => b.atributo)).toEqual(['forca']);
        expect(avisos.join(' ')).toMatch(/Suporte/);
    });
});
