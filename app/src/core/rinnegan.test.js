import { describe, it, expect } from 'vitest';
import {
    normalizarAnula, normalizarAnulacoes, atributoAnulado, itemAnulado, motivoItemAnulado, itensAnulaveis,
    adicionarAnulacao, removerAnulacao, descreverAnulacao, expirarAnulacoesNoTurno, idAtributoAnulavel,
} from './anulacao.js';
import { normalizarMarcas, marcasDasFontes, bloqueioPorImunidade, imunidadeExceto } from './marcas.js';
import {
    normalizarInvoca, rolarQuantidade, nomeDaInvocacao, invocacoesDe, ocultoPara, casasLivresAoRedor, montarInvocacoes, descreverInvocacao,
} from './invocacao.js';
import { getBuffs, getMultiplicadorTotal } from './attributes.js';
import { normalizarHabilidade, precisaDeAlvos } from './habilidadesPoder.js';
import { normalizarProposta } from './sextaFeiraCriacao.js';

describe('🚫 Anulação', () => {
    it('normalizarAnula aceita só flags verdadeiras', () => {
        expect(normalizarAnula({ habilidade: true, atributo: true })).toEqual({ habilidade: true, atributo: true });
        expect(normalizarAnula({ habilidade: 'sim' })).toBeNull();
        expect(normalizarAnula(null)).toBeNull();
        expect(normalizarAnula([])).toBeNull();
    });

    it('idAtributoAnulavel aceita rótulo com acento e id', () => {
        expect(idAtributoAnulavel('Força')).toBe('forca');
        expect(idAtributoAnulavel('energiaesp')).toBe('energiaEsp');
        expect(idAtributoAnulavel('Sorte')).toBe('');
    });

    it('adicionarAnulacao exige uma escolha e respeita o que a habilidade permite', () => {
        expect(adicionarAnulacao([], { fonte: 'Natsu' }).erro).toBeTruthy();
        const r = adicionarAnulacao([], { fonte: 'Natsu', ref: { campo: 'poderes', id: 7, nome: 'Genjutsu' }, atributo: 'Força', agora: 1000 });
        expect(r.lista).toHaveLength(1);
        expect(r.nova).toMatchObject({ fonte: 'Natsu', ref: { campo: 'poderes', id: 7, nome: 'Genjutsu' }, atributo: 'forca' });
        const soAtributo = adicionarAnulacao([], { ref: { campo: 'poderes', id: 7 }, atributo: 'forca', permitir: { atributo: true } });
        expect(soAtributo.nova.ref).toBeUndefined();
        expect(soAtributo.nova.atributo).toBe('forca');
        expect(adicionarAnulacao([], { ref: { campo: 'inventario', id: 1 } }).erro).toBeTruthy();
    });

    it('normalizarAnulacoes descarta lixo e limita a quantidade', () => {
        const muitas = Array.from({ length: 15 }, (_, i) => ({ id: `a${i}`, atributo: 'forca' }));
        expect(normalizarAnulacoes(muitas)).toHaveLength(10);
        expect(normalizarAnulacoes([{ id: 'x' }, null, 'lixo'])).toEqual([]);
    });

    it('detecta item e atributo anulados e explica o motivo', () => {
        const ficha = { anulacoes: [{ id: 'a', fonte: 'Natsu', ref: { campo: 'poderes', id: 7, nome: 'Genjutsu' }, atributo: 'energiaEsp' }] };
        expect(atributoAnulado(ficha, 'energiaesp')).toBe(true);
        expect(atributoAnulado(ficha, 'forca')).toBe(false);
        expect(itemAnulado(ficha, 'poderes', '7')).toBe(true);
        expect(itemAnulado(ficha, 'ataquesElementais', 7)).toBe(false);
        expect(motivoItemAnulado(ficha, 'poderes', { id: 7, nome: 'Genjutsu' })).toContain('anulada por Natsu');
        expect(motivoItemAnulado(ficha, 'poderes', { id: 8, nome: 'Outro' })).toBe('');
        expect(descreverAnulacao(ficha.anulacoes[0])).toContain('Energia Espiritual');
    });

    it('itensAnulaveis lista Poderes e Técnicas do alvo', () => {
        const alvo = { poderes: [{ id: 1, nome: 'Sharingan' }, { id: 2, nome: '' }], ataquesElementais: { x: { id: 3, nome: 'Katon' } } };
        expect(itensAnulaveis(alvo)).toEqual([{ campo: 'poderes', id: 1, nome: 'Sharingan' }, { campo: 'ataquesElementais', id: 3, nome: 'Katon' }]);
        expect(itensAnulaveis(alvo, (x) => x.nome === 'Katon')).toEqual([{ campo: 'poderes', id: 1, nome: 'Sharingan' }]);
    });

    it('removerAnulacao e expirarAnulacoesNoTurno', () => {
        const lista = [{ id: 'a', atributo: 'forca' }, { id: 'b', ref: { campo: 'poderes', id: 1, nome: 'Sharingan' } }];
        expect(removerAnulacao(lista, 'a').map(a => a.id)).toEqual(['b']);
        const ficha = { anulacoes: lista };
        const txt = expirarAnulacoesNoTurno(ficha);
        expect(ficha.anulacoes).toBeUndefined();
        expect(txt).toContain('Força');
        expect(txt).toContain('Sharingan');
        expect(expirarAnulacoesNoTurno({})).toBe('');
        const secreta = { anulacoes: [{ id: 'c', ref: { campo: 'poderes', id: 2, nome: 'Tsukuyomi', secreta: true } }] };
        expect(normalizarAnulacoes(secreta.anulacoes)[0].ref.secreta).toBe(true);
        const t2 = expirarAnulacoesNoTurno(secreta);
        expect(t2).toContain('uma habilidade');
        expect(t2).not.toContain('Tsukuyomi');
    });

    it('atributo anulado perde bônus e multiplicadores (fica só a base)', () => {
        const ficha = { forca: { base: 10, mBase: 2, mGeral: 3 } };
        const antes = getMultiplicadorTotal(ficha, 'forca');
        ficha.anulacoes = [{ id: 'a', atributo: 'forca' }];
        expect(antes).toBeGreaterThan(1);
        expect(getMultiplicadorTotal(ficha, 'forca')).toBe(1);
        expect(getMultiplicadorTotal(ficha, 'destreza')).toBe(1);
        const b = getBuffs(ficha, 'forca');
        expect(b._anulado).toBe(true);
    });
});

describe('🔏 Marcas e imunidade exceto', () => {
    it('normaliza sinônimos de selo', () => {
        expect(normalizarMarcas(['Selos', 'fuuinjutsu', 'xyz'])).toEqual(['selo']);
        expect(normalizarMarcas(null)).toEqual([]);
    });

    it('marcasDasFontes junta as marcas de todas as fontes', () => {
        expect(marcasDasFontes([{ marcas: ['selo'] }, null, { nome: 'x' }])).toEqual(['selo']);
        expect(marcasDasFontes([])).toEqual([]);
    });

    it('bloqueia golpe sem Selo em quem é imune exceto Selo', () => {
        const sombra = { combate: { imuneExceto: { marcas: ['selo'], origem: 'Limbo' } } };
        expect(imunidadeExceto(sombra).marcas).toEqual(['selo']);
        expect(bloqueioPorImunidade(sombra, [], 'Sombra 1')).toContain('Selo');
        expect(bloqueioPorImunidade(sombra, ['selo'], 'Sombra 1')).toBe('');
        expect(bloqueioPorImunidade({}, [], 'X')).toBe('');
        expect(bloqueioPorImunidade({ combate: { imuneExceto: { marcas: [] } } }, ['selo'])).toContain('imune a qualquer golpe');
    });
});

describe('👥 Invocação', () => {
    it('normalizarInvoca: dado ou número, nome e imunidade', () => {
        expect(normalizarInvoca({ quantidade: '1d4', nome: 'Sombra', invisivel: true, imunidade: 'exceto_selo' }))
            .toEqual({ quantidade: '1d4', nome: 'Sombra', invisivel: true, imunidade: 'exceto_selo' });
        expect(normalizarInvoca({ quantidade: 50, imunidade: 'blah' })).toEqual({ quantidade: 10, nome: 'Sombra', imunidade: 'nenhuma' });
        expect(normalizarInvoca(null)).toBeNull();
    });

    it('rolarQuantidade usa o dado e respeita o limite', () => {
        expect(rolarQuantidade('1d4', () => 3)).toBe(3);
        expect(rolarQuantidade('5d6', () => 6)).toBe(10);
        expect(rolarQuantidade(2)).toBe(2);
        expect(rolarQuantidade('lixo')).toBe(1);
    });

    it('nomeDaInvocacao é seguro para o Firebase e curto', () => {
        expect(nomeDaInvocacao('Sombra', 2, 'Natsu')).toBe('Sombra 2 de Natsu');
        expect(nomeDaInvocacao('A.b#c', 1, 'x/y')).not.toMatch(/[.#$[\]/]/);
        expect(nomeDaInvocacao('x'.repeat(40), 1, 'y'.repeat(40)).length).toBeLessThanOrEqual(50);
    });

    it('invocacoesDe e ocultoPara', () => {
        const personagens = {
            'Sombra 1 de Natsu': { invocacao: { dono: 'Natsu', fonte: { id: 5 } } },
            'Sombra 2 de Natsu': { invocacao: { dono: 'Natsu', fonte: { id: 6 } } },
            Joao: {},
        };
        expect(invocacoesDe(personagens, 'Natsu')).toEqual(['Sombra 1 de Natsu', 'Sombra 2 de Natsu']);
        expect(invocacoesDe(personagens, 'Natsu', 5)).toEqual(['Sombra 1 de Natsu']);
        const base = { nome: 'Sombra 1 de Natsu', ficha: personagens['Sombra 1 de Natsu'], tokensOcultos: ['Sombra 1 de Natsu'] };
        expect(ocultoPara({ ...base, meuNome: 'Joao' })).toBe(true);
        expect(ocultoPara({ ...base, meuNome: 'Natsu' })).toBe(false);
        expect(ocultoPara({ ...base, meuNome: 'Joao', isMestre: true })).toBe(false);
        expect(ocultoPara({ ...base, tokensOcultos: [], meuNome: 'Joao' })).toBe(false);
    });

    it('casasLivresAoRedor evita casas ocupadas e negativas', () => {
        const casas = casasLivresAoRedor({ x: 0, y: 0 }, [{ x: 1, y: 0 }], 2);
        expect(casas).toHaveLength(2);
        casas.forEach(c => { expect(c.x).toBeGreaterThanOrEqual(0); expect(c.y).toBeGreaterThanOrEqual(0); });
        expect(casas).not.toContainEqual({ x: 1, y: 0 });
    });

    it('montarInvocacoes copia o dono sem o estado de combate', () => {
        const fichaDono = { bio: { nome: 'Natsu' }, vida: { atual: 0, base: 100 }, mana: { atual: 5, base: 50 }, posicoes: { default: { x: 5, y: 5 } }, anulacoes: [{ id: 'a', atributo: 'forca' }],
            poderes: [{ id: 1, nome: 'Rinnegan', direto: { invoca: { quantidade: 2 } }, habilidades: [{ nome: 'Limbo', invoca: { quantidade: '1d4' } }] }] };
        const encher = (f) => { f.vida.atual = f.vida.base * 2; f.mana.atual = f.mana.base * 2; };
        const copias = montarInvocacoes({ fichaDono, dono: 'Natsu', fonte: { id: 9, nome: 'Limbo' }, invoca: { quantidade: '1d4', invisivel: true, imunidade: 'exceto_selo' }, quantidade: 3, alvo: 'Joao', posicaoDono: { x: 5, y: 5 }, encher, nomesUsados: ['Sombra 1 de Natsu'] });
        expect(copias).toHaveLength(3);
        const [c] = copias;
        expect(c.ficha.isNPC).toBe(true);
        expect(c.ficha.vida.atual).toBe(200);
        expect(c.ficha.mana.atual).toBe(100);
        expect(copias.map(x => x.nome)).toEqual(['Sombra 2 de Natsu', 'Sombra 3 de Natsu', 'Sombra 4 de Natsu']);
        expect(c.ficha.poderes[0].direto.invoca).toBeUndefined();
        expect(c.ficha.poderes[0].habilidades[0].invoca).toBeUndefined();
        expect(fichaDono.poderes[0].direto.invoca).toBeTruthy();
        expect(c.ficha.anulacoes).toBeUndefined();
        expect(c.ficha.invocacao).toMatchObject({ dono: 'Natsu', fonte: { id: 9, nome: 'Limbo' }, alvo: 'Joao' });
        expect(c.ficha.combate.imuneExceto.marcas).toEqual(['selo']);
        expect(c.ficha.condicoes[0].id).toBe('invisivel');
        expect(c.ficha.posicoes.default).toBeTruthy();
        expect(c.ficha.poderes[0].nome).toBe('Rinnegan');
        expect(fichaDono.vida.atual).toBe(0);
        expect(descreverInvocacao({ nome: 'Sombra', invisivel: true, imunidade: 'exceto_selo' }, 3, 'Joao')).toBe('👥 3 Sombras (invisíveis, imunes exceto a Selo) atacam Joao');
    });
});

describe('Habilidade e Sexta-Feira', () => {
    it('a Habilidade guarda anula/invoca e pede alvo', () => {
        const h = normalizarHabilidade({ nome: 'Anulação', tipo: 'reacao', anula: { habilidade: true, atributo: true }, invoca: { quantidade: '1d4', imunidade: 'exceto_selo' } });
        expect(h.anula).toEqual({ habilidade: true, atributo: true });
        expect(h.invoca.quantidade).toBe('1d4');
        expect(precisaDeAlvos(h)).toBe(true);
        const passiva = normalizarHabilidade({ nome: 'P', tipo: 'passiva', anula: { habilidade: true } });
        expect(passiva.anula).toBeUndefined();
    });

    it('a Sexta marca Selo em Poderes e Técnicas e avisa marca desconhecida', () => {
        const poder = normalizarProposta('poder', { nome: 'Fuuinjutsu', marcas: ['Selo'] }, {});
        expect(poder.objeto.marcas).toEqual(['selo']);
        const magia = normalizarProposta('magia', { nome: 'Selo de Fogo', marcas: ['laser'] });
        expect(magia.objeto.marcas).toBeUndefined();
        expect(magia.avisos.join(' ')).toContain('laser');
    });
});
