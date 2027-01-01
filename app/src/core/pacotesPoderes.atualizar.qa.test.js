import { describe, it, expect } from 'vitest';
import natsuPoderes from './pacotes/natsuPoderes.json';
import {
    PACOTES_PODERES, poderesDoPacote, efeitosQueFaltam, planoDeEntrega, adicionarPoderesNaFicha, passivasDaAtualizacao, semVazios,
} from './pacotesPoderes';
import { normalizarEscopoDoCusto } from './reducaoCustoEscopo';
import { normalizarAlvoDano } from './alvoDano';

const todos = () => PACOTES_PODERES.flatMap(poderesDoPacote);
const copia = (v) => JSON.parse(JSON.stringify(v));
const ef = (nome, atributo, valor = 1, extra = {}) => ({ nome, atributo, propriedade: 'base', valor, ...extra });
const custo = (nome, escopo, valor = 25) => ({ nome, atributo: 'todas_energias', propriedade: 'reducaocusto', valor, ...(escopo ? { escopo } : {}) });
const naFicha = (extra) => ({ id: 1, nome: 'P', descricao: 'meu', ...extra });

describe('atualizar: só mecânicas', () => {
    const pacote = { nome: 'P', efeitos: [
        ef('A', 'acerto'), ef('E', 'evasiva'), ef('R', 'resistencia'), ef('CA', 'ca'), ef('S', 'todos_status'), ef('M', 'mana'),
        ef('PD', 'poder_direto', 10, { propriedade: 'mgeral' }), ef('F', 'forca', 2, { propriedade: 'mbase' }),
        ef('V', 'vantagem', 1, { escopo: 'ataque' }), ef('RD', 'reducao_dano', 50, { escopo: 'fogo' }), ef('Acao', 'acao_padrao'), custo('Custo', 'pol:yin'),
    ] };
    it('entram só vantagem, redução de dano, ações e Redução de Custo', () => {
        expect(efeitosQueFaltam(naFicha(), pacote).efeitos.map(e => e.nome)).toEqual(['V', 'RD', 'Acao', 'Custo']);
    });
    it('sem nada a acrescentar devolve {}', () => {
        expect(efeitosQueFaltam(naFicha(), { nome: 'P', efeitos: [ef('A', 'acerto')] })).toEqual({});
        expect(efeitosQueFaltam(null, null)).toEqual({});
    });
    it('Poder direto do jogador não muda nem ganha outro', () => {
        const meu = ef('meu poder', 'poder_direto', 7, { propriedade: 'mabs' });
        const f = { poderes: [naFicha({ efeitosPassivos: [meu] })] };
        const p = { nome: 'P', efeitosPassivos: [ef('Outro', 'poder_direto', 50, { propriedade: 'mabs' }), ef('Status', 'todos_status', 50, { propriedade: 'mabs' })] };
        const antes = copia(f);
        expect(adicionarPoderesNaFicha(f, [p])).toEqual({ novos: 0, completados: 0, renomeados: 0, atualizados: 0 });
        expect(f).toEqual(antes);
    });
});

describe('atualizar: não duplica', () => {
    it('pelo nome, ignorando o sufixo " → Poder" e maiúsculas', () => {
        expect(efeitosQueFaltam(naFicha({ efeitos: [ef('visão → Poder', 'forca')] }), { efeitos: [ef('Visão', 'imune_sneak')] })).toEqual({});
    });
    it('pelo lugar (atributo + propriedade + escopo), mesmo com outro nome', () => {
        const p = { efeitosPassivos: [custo('Do pacote', 'pol:yin'), ef('Vant', 'vantagem', 1, { escopo: 'ataque' })] };
        expect(efeitosQueFaltam(naFicha({ efeitosPassivos: [custo('Minha', 'pol:yin', 10), ef('Minha2', 'vantagem', 3, { escopo: 'ATAQUE' })] }), p)).toEqual({});
    });
    it('escopo diferente é outro lugar', () => {
        const p = { efeitosPassivos: [custo('Yin', 'pol:yin')] };
        expect(efeitosQueFaltam(naFicha({ efeitosPassivos: [custo('Yang', 'pol:yang')] }), p).efeitosPassivos).toHaveLength(1);
    });
    it('duas Reduções do pacote no mesmo lugar entram as duas (Fênix Negra: 25 e 50)', () => {
        const p = { efeitosPassivos: [custo('a', 'pol:yin', 25), custo('b', 'pol:yin', 50)] };
        expect(efeitosQueFaltam(naFicha(), p).efeitosPassivos.map(e => e.valor)).toEqual([25, 50]);
    });
});

describe('atualizar: entrega', () => {
    it('acrescenta cópias no fim, sem tocar o resto; 2ª entrega não muda nada', () => {
        const pac = { nome: 'P', descricao: 'd', efeitos: [ef('Acao', 'acao_padrao')], efeitosPassivos: [custo('C', 'pol:yin')] };
        const meu = ef('Meu', 'acerto', 9);
        const f = { poderes: [naFicha({ efeitos: [meu], ativa: true })] };
        expect(planoDeEntrega(f, [pac]).atualizar).toHaveLength(1);
        expect(adicionarPoderesNaFicha(f, [pac])).toEqual({ novos: 0, completados: 0, renomeados: 0, atualizados: 1 });
        expect(f.poderes).toEqual([naFicha({ efeitos: [meu, pac.efeitos[0]], efeitosPassivos: [pac.efeitosPassivos[0]], ativa: true })]);
        expect(f.poderes[0].efeitos[1]).not.toBe(pac.efeitos[0]);
        const antes = copia(f);
        expect(adicionarPoderesNaFicha(f, [pac]).atualizados).toBe(0);
        expect(f).toEqual(antes);
    });
    it('ficha com todos os pacotes sem as mecânicas: atualiza uma vez; depois do round trip do Firebase não muda', () => {
        const f = { poderes: todos().map((p, i) => ({ id: i + 1, nome: p.nome, descricao: 'meu' })) };
        const r = adicionarPoderesNaFicha(f, todos());
        expect(r.novos).toBe(0);
        expect(r.atualizados).toBeGreaterThan(0);
        const volta = semVazios(f);
        const antes = copia(volta);
        expect(adicionarPoderesNaFicha(volta, todos())).toEqual({ novos: 0, completados: 0, renomeados: 0, atualizados: 0 });
        expect(volta).toEqual(antes);
    });
});

describe('passivasDaAtualizacao', () => {
    it('lista só as passivas acrescentadas, com o nome do poder na ficha', () => {
        const f = { poderes: [naFicha({ nome: 'p' })] };
        const pac = { nome: 'P', efeitos: [ef('Acao', 'acao_padrao')], efeitosPassivos: [custo('C', 'pol:yin')] };
        expect(passivasDaAtualizacao(planoDeEntrega(f, [pac]).atualizar)).toEqual([{ nome: 'p', efeitos: ['C (todas_energias) +25'] }]);
    });
    it('só efeitos ativos ou entrada inválida = []', () => {
        const f = { poderes: [naFicha()] };
        expect(passivasDaAtualizacao(planoDeEntrega(f, [{ nome: 'P', efeitos: [ef('Acao', 'acao_padrao')] }]).atualizar)).toEqual([]);
        [null, undefined, [], [null, {}, { faltam: {} }]].forEach(v => expect(passivasDaAtualizacao(v)).toEqual([]));
    });
});

describe('dados de natsuPoderes.json', () => {
    const brutos = natsuPoderes.poderes.flatMap(p => [...(p.efeitos || []), ...(p.efeitosPassivos || [])].map(e => [p.nome, e]));
    const custos = brutos.filter(([, e]) => e.propriedade === 'reducaocusto');
    it('Reduções de Custo: energia válida, 1 a 100, escopo canônico', () => {
        expect(custos.length).toBeGreaterThan(0);
        custos.forEach(([p, e]) => {
            expect([p, ['todas_energias', 'mana', 'aura', 'chakra', 'corpo'].includes(e.atributo)]).toEqual([p, true]);
            expect(e.valor).toBeGreaterThan(0);
            expect(e.valor).toBeLessThanOrEqual(100);
            expect([p, normalizarEscopoDoCusto(e.escopo)]).toEqual([p, e.escopo || '']);
        });
    });
    it('os valores pedidos', () => {
        expect(custos.map(([p, e]) => [p, e.valor, e.escopo || '', e.atributo])).toEqual([
            ['Fênix Negra', 25, 'pol:yin', 'todas_energias'], ['Fênix Negra', 50, 'pol:yin', 'todas_energias'],
            ['Fênix Branca', 25, 'pol:yang', 'todas_energias'], ['Réquiem da Singularidade', 100, 'pol:yin', 'todas_energias'],
            ['Oto Patama', 50, '', 'aura'],
        ]);
    });
    it('Redução de Dano: alvo existente no sistema e até 100', () => {
        brutos.filter(([, e]) => e.atributo === 'reducao_dano').forEach(([p, e]) => {
            expect([p, normalizarAlvoDano(e.escopo)]).toEqual([p, e.escopo || '']);
            expect(e.valor).toBeLessThanOrEqual(100);
        });
    });
    it('nenhuma mecânica do JSON se perde na importação, e o escopo é mantido', () => {
        const finais = Object.fromEntries(todos().map(p => [p.nome, [...(p.efeitos || []), ...(p.efeitosPassivos || [])]]));
        brutos.filter(([, e]) => e.atributo !== 'poder_direto' && !/^m/.test(e.propriedade)).forEach(([p, e]) => {
            const achado = finais[p].find(x => x.nome === e.nome && x.atributo === e.atributo);
            expect([p, e.nome, achado && Number(achado.valor), achado && (achado.escopo || '')]).toEqual([p, e.nome, e.valor, e.escopo || '']);
        });
    });
});

// Nome e lugar valem para o poder inteiro: o mesmo efeito na outra lista (ativo x passivo) não entra de novo.
describe('efeitosQueFaltam: compara as duas listas do poder da ficha', () => {
    const rc = { nome: 'Custo Yin', atributo: 'todas_energias', propriedade: 'reducaocusto', valor: 25, escopo: 'pol:yin' };
    it('a Redução já está nos efeitos ativos: a do pacote nos passivos não entra (não somaria 50)', () => {
        const naFicha = { nome: 'X', efeitos: [{ ...rc, nome: 'Outro nome' }], efeitosPassivos: [] };
        expect(efeitosQueFaltam(naFicha, { nome: 'X', efeitosPassivos: [rc] })).toEqual({});
    });
    it('com o mesmo nome na outra lista também não entra', () => {
        const naFicha = { nome: 'X', efeitosPassivos: [{ ...rc, atributo: 'mana' }] };
        expect(efeitosQueFaltam(naFicha, { nome: 'X', efeitos: [rc] })).toEqual({});
    });
});
