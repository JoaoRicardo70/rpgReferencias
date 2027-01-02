import { describe, it, expect } from 'vitest';
import { dadoPadrao, chaveDaRaridade, dadoAoTrocarRaridade, RARIDADES_PADRAO, ROTULO_RARIDADE, DADOS_POR_RARIDADE } from './danoRaridade';
import { catalogoBase, acharPorNome, montarCatalogo, normalizarEntrada, normalizarVersaoAvulsa, itemDoCatalogo, filtrarItens, quantidadeValida, normalizarTaxa, taxasSugeridas, raridadesDaEntrada, LIMITES_ITENS } from './catalogoItens';
import { CONSUMIVEIS_BASE, ARMAS_BASE, EXPLOSIVOS_BASE } from './catalogoItensBase';
import { retirarItens, juntarItens, trocarItens, quantidadeDe, quantosTem, normalizarGastos } from './mochilaItens';
import { normalizarPedido, normalizarTroca, listarPedidos } from './pedidosItens';
import { suporteDoItem, calcularCuraSuporte, calcularEscudoSuporte, rolarRestauraSuporte } from './suporte';
import { mesclarComRemoto } from './utils';
import { normalizarItem } from './sextaFeiraCriacao';
import { lerAjuste } from './criacaoGuiada';
import { dadosDaArma, raridadeDoTexto } from './criacaoItem';
import { argsDoNpc } from './npcGuiado';
import { executarLerAba } from './abasSexta';
import { resolverDestinoTela } from './telaSexta';
import { entenderLocal } from './sextaLocal';
import { responderLocal } from './sextaLocalRespostas';

const fb = (v) => { // ida e volta como o Firebase: apaga null, [] e {}
    const limpar = (x) => {
        if (x === null || x === undefined) return undefined;
        if (typeof x !== 'object') return x;
        const o = Array.isArray(x) ? x.map(limpar) : Object.fromEntries(Object.entries(x).map(([k, y]) => [k, limpar(y)]).filter(([, y]) => y !== undefined));
        return Object.keys(o).length ? o : undefined;
    };
    return limpar(JSON.parse(JSON.stringify(v)));
};

describe('dano padrão por raridade', () => {
    it('os dados são os que o Mestre mandou', () => {
        const t = (r) => `${dadoPadrao(r).qtd}d${dadoPadrao(r).faces}`;
        expect(['comum', 'rara', 'avançada', 'lendaria', 'lendaria (Longuinus)', 'espiritual', 'fantasma nobre'].map(t))
            .toEqual(['50d4', '75d5', '100d4', '125d4', '250d4', '250d4', '250d8']);
    });
    it.each([['  LENDÁRIA ', 'lendaria'], ['Raro', 'rara'], ['AVANCADO', 'avançada'], ['Lendária (Longinus)', 'lendaria (Longuinus)'], ['Fantasma Nobre', 'fantasma nobre'], ['', ''], [null, ''], [42, ''], ['épico', '']])('chave de %j', (a, b) => expect(chaveDaRaridade(a)).toBe(b));
    it('dadoPadrao devolve cópia (mexer nela não muda a mesa)', () => {
        const d = dadoPadrao('comum'); d.qtd = 1;
        expect(DADOS_POR_RARIDADE.comum.qtd).toBe(50);
    });
    it.each([[0, 4], [-1, 4], ['', ''], ['abc', 'x'], [1, 20], [50, 4], ['75', '5']])('%j d %j conta como padrão', (qtd, faces) => expect(dadoAoTrocarRaridade({ qtd, faces, nova: 'avançada' })).toEqual({ qtd: 100, faces: 4 }));
    it('dado próprio fica', () => expect(dadoAoTrocarRaridade({ qtd: '60', faces: '4', nova: 'lendaria' })).toEqual({ qtd: 60, faces: 4 }));
    it('NPC: a arma sai com o dado da raridade de cada ameaça', () => {
        ['lacaio', 'comum', 'forte', 'elite', 'chefe', 'calamidade'].forEach((ameaca) => {
            const a = argsDoNpc({ nome: 'X', ameaca, elementos: 'nenhum', tecnicas: 'nenhuma', arma: 'espada|Lâmina' }).itens[0];
            expect({ qtd: a.dadosQtd, faces: a.dadosFaces }).toEqual(dadoPadrao(a.raridade));
        });
    });
    it('criação guiada: força muda só a quantidade', () => {
        expect(dadosDaArma('fantasma nobre', 'leve')).toEqual({ qtd: 125, faces: 8 });
        expect(dadosDaArma('rara', 'maxima')).toEqual({ qtd: 113, faces: 5 });
        expect(raridadeDoTexto('uma lança Longinus')).toBe('lendaria (Longuinus)');
    });
    it('ajuste "raridade lendária": dado padrão acompanha, dado próprio fica', () => {
        const base = { nome: 'K', tipo: 'arma', raridade: 'comum', armaTipo: 'espada', dadosQtd: 50, dadosFaces: 4 };
        expect(lerAjuste('muda para raridade lendária', 'item', base).args).toMatchObject({ raridade: 'lendaria', dadosQtd: 125, dadosFaces: 4 });
        const proprio = lerAjuste('muda para raridade lendária', 'item', { ...base, dadosQtd: 60 }).args;
        expect(proprio.raridade).toBe('lendaria');
        expect(proprio.dadosQtd).toBeUndefined();
    });
    it('Sexta normalizarItem: o que não veio sai do padrão; o que veio fica', () => {
        expect(normalizarItem({ nome: 'K', tipo: 'arma', raridade: 'Lendária' }).objeto).toMatchObject({ raridade: 'lendaria', dadosQtd: 125, dadosFaces: 4 });
        expect(normalizarItem({ nome: 'K', tipo: 'arma', raridade: 'rara', dadosQtd: 10, dadosFaces: '' }).objeto).toMatchObject({ dadosQtd: 10, dadosFaces: 5 });
        expect(normalizarItem({ nome: 'A', tipo: 'armadura', raridade: 'rara' }).objeto).toMatchObject({ dadosQtd: 0, dadosFaces: 0 });
    });
    it.each(Object.entries(ROTULO_RARIDADE))('Sexta normalizarItem entende o rótulo que o app mostra para %s', (chave, rotulo) => {
        expect(normalizarItem({ nome: 'K', tipo: 'arma', raridade: rotulo }).objeto.raridade).toBe(chave);
    });
});

describe('lista que vem com o app', () => {
    const base = catalogoBase();
    it('ids e nomes são únicos e aceitos pelo normalizador', () => {
        expect(new Set(base.map(e => e.id)).size).toBe(base.length);
        expect(new Set(base.map(e => e.nome.toLowerCase())).size).toBe(base.length);
        base.forEach(e => expect(normalizarEntrada(e), e.nome).toBeTruthy());
    });
    it('todo consumível com efeito continua usável depois de entregue e voltar do banco', () => {
        CONSUMIVEIS_BASE.forEach(([nome, , , , , efeito]) => {
            const e = acharPorNome(base, nome);
            raridadesDaEntrada(e).forEach((r) => {
                const item = fb(juntarItens(undefined, [itemDoCatalogo(e, r, 2)], 1000))[0];
                const s = suporteDoItem(item);
                const rot = `${nome} ${r}`;
                if (efeito.cura) expect(calcularCuraSuporte(s, { vidaMaxExibida: 1000 }).total, rot).toBeGreaterThan(0);
                if (efeito.energia) { const x = rolarRestauraSuporte(s); expect(x.perc, rot).toBeGreaterThan(0); expect(x.energias, rot).toEqual(expect.arrayContaining(efeito.energia.quais)); }
                if (efeito.escudo || efeito.vidaTemp) expect(calcularEscudoSuporte(s, 1000).total, rot).toBeGreaterThan(0);
                if (efeito.buffs) expect(s.buffs, rot).toHaveLength(efeito.buffs.length);
            });
        });
    });
    it('toda arma tem o dado da raridade e todos os estados declarados', () => {
        [...ARMAS_BASE, ...EXPLOSIVOS_BASE].forEach(([nome, , , , , , , estados]) => {
            const e = acharPorNome(base, nome);
            raridadesDaEntrada(e).forEach((r) => {
                const v = e.versoes[r];
                expect({ qtd: v.dadosQtd, faces: v.dadosFaces }).toEqual(dadoPadrao(r));
                expect((v.aplicaEstados || []).length, nome).toBe((estados || []).length);
            });
        });
    });
    it('abrir e salvar sem mudar nada (ida e volta no banco) não separa a pilha nem muda números', () => {
        const falhas = [];
        base.forEach((e) => {
            const salvo = normalizarEntrada(fb(normalizarEntrada(e)));
            raridadesDaEntrada(e).forEach((r) => {
                const lista = juntarItens(fb(juntarItens([], [itemDoCatalogo(e, r, 1)], 10)), [itemDoCatalogo(salvo, r, 1)], 20);
                const pilha = ['consumivel', 'mundano'].includes(e.versoes[r].tipo);
                if (pilha && lista.length !== 1) falhas.push(`${e.nome} ${r}`);
                if (!pilha) expect(salvo.versoes[r].dadosQtd).toBe(e.versoes[r].dadosQtd);
            });
        });
        expect(falhas).toEqual([]);
    });
    it('taxas sugeridas apontam para itens que existem', () => {
        taxasSugeridas().forEach((t) => { expect(normalizarTaxa(t)).toBeTruthy(); expect(acharPorNome(base, t.de), t.de).toBeTruthy(); expect(acharPorNome(base, t.para), t.para).toBeTruthy(); });
    });
    it('busca e nome ignoram acento, caixa e espaços', () => {
        expect(acharPorNome(base, '  pOCAO   DE VIDA ').nome).toBe('Poção de vida');
        expect(filtrarItens(base, { busca: 'POÇÃO VIDA' }).map(e => e.nome)).toContain('Poção de vida');
        expect(acharPorNome(base, '')).toBeNull();
    });
});

describe('entradas tortas do banco', () => {
    it('catálogo: lixo é ignorado sem derrubar a lista', () => {
        const lista = montarCatalogo({ catalogo: { a: null, b: 'x', c: 5, d: {}, e: { id: 'item_1', nome: '   ', versoes: { comum: {} } }, f: { id: 'x/y', nome: 'A', versoes: { comum: {} } }, g: { id: 'item_2', nome: 'B', versoes: { epica: {} } } }, ocultos: null });
        expect(lista).toHaveLength(catalogoBase().length);
    });
    it('números tortos na versão ficam dentro dos limites', () => {
        const v = normalizarEntrada({ id: 'item_1', nome: 'n'.repeat(500), grupo: 'armas', peso: '-3', versoes: { comum: { dadosQtd: 'abc', dadosFaces: 99999, alcance: '1,5', efeitos: 'x', aplicaEstados: 'y' } } });
        expect(v.nome).toHaveLength(LIMITES_ITENS.nome);
        expect(v.peso).toBe(0);
        expect(v.versoes.comum).toMatchObject({ dadosQtd: 50, dadosFaces: 1000, alcance: 1.5, efeitos: [] });
    });
    it('bônus passivos devolvidos como objeto pelo Firebase não se perdem', () => {
        const buff = { atributo: 'resistencia', propriedade: 'base', valor: 5 };
        const e = normalizarEntrada({ id: 'item_1', nome: 'Elmo', grupo: 'armaduras', versoes: { comum: { efeitosPassivos: { 1: buff } } } });
        expect(e.versoes.comum.efeitosPassivos).toHaveLength(1);
    });
    it('quantidadeValida e quantidadeDe', () => {
        expect([0, -5, 'x', '', null, 2.9, 1e9, '3'].map(quantidadeValida)).toEqual([1, 1, 1, 1, 1, 2, 999, 3]);
        expect([0, -5, 'x', 2.555, undefined, ''].map(q => quantidadeDe({ quantidade: q }))).toEqual([0, 0, 0, 2.56, 1, 1]);
    });
    it('gastos com zero, negativo, texto e vazio são descartados; listas como objeto valem', () => {
        expect(normalizarGastos({ a: { id: 1, qtd: 0 }, b: { id: 1, qtd: -2 }, c: { id: 1, qtd: 'x' }, d: null, e: { nome: ' ', qtd: 1 }, f: { id: 2, qtd: '1.5' } })).toEqual([{ id: 2, qtd: 1.5 }]);
    });
    it('décimos somam sem sobrar poeira', () => {
        let lista = [{ id: 1, nome: 'Mithril', tipo: 'mundano', quantidade: 0.3 }];
        for (let i = 0; i < 3; i++) lista = retirarItens(lista, [{ id: 1, qtd: 0.1 }], 100 + i).lista;
        expect(lista).toEqual([]);
    });
    it('o mesmo item pedido duas vezes (id e nome) não sai em dobro', () => {
        const r = retirarItens([{ id: 1, nome: 'Ferro', tipo: 'mundano', quantidade: 5 }], [{ id: 1, qtd: 4 }, { nome: 'FERRO', qtd: 2 }]);
        expect(r.ok).toBe(false);
    });
    it('dois pedidos do mesmo nome (qualquer raridade + comum) que a mochila cobre são atendidos', () => {
        const bolsa = [{ id: 1, nome: 'Katana', tipo: 'arma', raridade: 'comum' }, { id: 2, nome: 'Katana', tipo: 'arma', raridade: 'rara' }];
        expect(retirarItens(bolsa, [{ nome: 'Katana', qtd: 1 }, { nome: 'Katana', qtd: 1, raridade: 'comum' }]).ok).toBe(true);
    });
    it('item equipado nunca sai; entrar não muta a lista original', () => {
        const bolsa = [{ id: 1, nome: 'Elmo', tipo: 'armadura', equipado: true }];
        expect(retirarItens(bolsa, [{ id: 1, qtd: 1 }]).ok).toBe(false);
        const copia = JSON.stringify(bolsa);
        trocarItens(bolsa, { entram: [{ nome: 'Elmo', tipo: 'armadura' }] }, 1);
        expect(JSON.stringify(bolsa)).toBe(copia);
    });
    it('ids novos nunca colidem no mesmo milissegundo', () => {
        const l = juntarItens([{ id: 5, nome: 'a', tipo: 'arma' }], Array(20).fill({ nome: 'K', tipo: 'arma' }), 5);
        expect(new Set(l.map(i => i.id)).size).toBe(21);
    });
    it('pedidos e trocas quebrados são ignorados', () => {
        expect(listarPedidos({ a: null, b: { id: 'ped_1', de: 'A', tipo: 'item', itemId: 'x', raridade: 'zzz' }, c: { id: 'ped_2', de: 'A', tipo: 'forja', nome: 'n' }, d: 'lixo' })).toEqual([]);
        expect(normalizarPedido({ id: 'ped_1', de: 'A', tipo: 'item', itemId: 'x', raridade: 'Rara', qtd: '-3' })).toMatchObject({ raridade: 'rara', qtd: 1 });
        expect(normalizarTroca({ id: 'tro_1', de: 'A', para: 'A', oferta: [{ nome: 'x' }] })).toBeNull();
        expect(normalizarTroca({ id: 'tro_1', de: 'A', para: 'B', oferta: { 3: { nome: 'x' } } }).oferta).toHaveLength(1);
    });
    it('peça da Forja: sem nome não sai; poção forjada é usável', () => {
        expect(normalizarVersaoAvulsa({}, { nome: '  ', tipo: 'arma' })).toBeNull();
        const p = normalizarVersaoAvulsa({ suporte: { cura: { percVida: '30' }, alvos: 'si' } }, { nome: 'Tônico', tipo: 'consumivel', raridade: 'rara' });
        const item = fb(juntarItens([], [p], 1))[0];
        expect(calcularCuraSuporte(suporteDoItem(item), { vidaMaxExibida: 200 }).total).toBe(60);
    });
});

describe('mesclarComRemoto: item gasto na mesa não volta', () => {
    const ferro = { id: 1, nome: 'Ferro', tipo: 'mundano', quantidade: 5 };
    const espada = { id: 2, nome: 'Espada', tipo: 'arma', equipado: false };
    const local = (extra) => [...extra, { id: 99, nome: 'Novo local', tipo: 'mundano' }];
    const inv = (b, l, r) => mesclarComRemoto({ inventario: b }, { inventario: l }, r === undefined ? {} : { inventario: r }).inventario;
    it('gasto inteiro some mesmo com outra mudança local', () => expect(inv([ferro, espada], local([ferro, espada]), [espada]).map(i => i.id)).toEqual([2, 99]));
    it('lista que ficou vazia na mesa', () => expect(inv([ferro], local([ferro]), undefined).map(i => i.id)).toEqual([99]));
    it('equipar ou mexer na quantidade não ressuscita', () => expect(inv([ferro, espada], local([{ ...ferro, quantidade: 2 }, { ...espada, equipado: true }]), []).map(i => i.id)).toEqual([99]));
    it('gasto parcial: vale a quantidade da mesa', () => expect(inv([ferro], local([ferro]), [{ ...ferro, quantidade: 1, editadoEm: 7 }])[0].quantidade).toBe(1));
    it('item renomeado localmente fica', () => expect(inv([ferro], [{ ...ferro, nome: 'Ferro meu' }], [])).toHaveLength(1));
    it('poderes e técnicas removidos na mesa seguem a regra antiga (ficam)', () => {
        const p = { id: 3, nome: 'Bola', tipo: 'poder' };
        const t = { id: 4, nome: 'Corte' };
        const r = mesclarComRemoto({ poderes: [p], ataquesElementais: [t] }, { poderes: [p, { id: 5 }], ataquesElementais: [t, { id: 6 }] }, {});
        expect(r.poderes).toHaveLength(2);
        expect(r.ataquesElementais).toHaveLength(2);
    });
});

describe('Sexta-Feira e o Catálogo', () => {
    const mesa = { pedidos: { 1: { id: 'ped_1', de: 'Ana', tipo: 'forja', nome: 'SegredoDaAna', ideia: 'i' }, 2: { id: 'ped_2', de: 'Bia', tipo: 'forja', nome: 'SegredoDaBia', ideia: 'i' } } };
    const ler = async (estado, args = {}, carregar = async () => mesa) => JSON.stringify(await executarLerAba({ aba: 'itens', ...args }, estado, { carregarItens: carregar }));
    it('jogador só vê os próprios pedidos; Mestre vê todos; sem nome não vê nenhum', async () => {
        const ana = await ler({ meuNome: 'Ana' });
        expect(ana).toContain('SegredoDaAna'); expect(ana).not.toContain('SegredoDaBia');
        const gm = await ler({ meuNome: 'GM', isMestre: true });
        expect(gm).toContain('SegredoDaBia');
        expect(await ler({})).not.toContain('Segredo');
    });
    it('leitura falhou: avisa e responde com a lista do app', async () => {
        const r = await ler({ meuNome: 'Ana' }, { busca: 'poção de vida' }, async () => { throw new Error('x'); });
        expect(r).toContain('Não consegui ler');
        expect(r).toContain('cura 10% da Vida');
    });
    it('abre o destino "itens" e os apelidos', () => {
        expect(resolverDestinoTela({ destino: 'itens' }, {})).toMatchObject({ secaoCompendio: 'itens' });
        ['forja', 'catálogo', 'Itens'].forEach(pagina => expect(resolverDestinoTela({ destino: 'lore', pagina }, {})).toMatchObject({ secaoCompendio: 'itens' }));
    });
    it('responde quanto cura um item genérico sem IA', async () => {
        const plano = entenderLocal('quanto cura a poção de vida?', {});
        expect(plano).toMatchObject({ id: 'itemCatalogo', args: { nome: 'Poção de vida' } });
        const r = await responderLocal(plano, { estado: {}, executar: async () => ({}) });
        expect(JSON.stringify(r)).toContain('cura 25% da Vida');
    });
});
