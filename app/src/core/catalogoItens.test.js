import { describe, it, expect } from 'vitest';
import { dadoPadrao, textoDadoPadrao, chaveDaRaridade, dadoAoTrocarRaridade, dadoPadraoDaReliquia, RARIDADES_PADRAO } from './danoRaridade';
import { catalogoBase, montarCatalogo, filtrarItens, normalizarEntrada, itemDoCatalogo, resumoDoItem, acharPorNome, raridadesDaEntrada, taxasSugeridas, normalizarTaxa, tipoDoGrupo, LIMITES_ITENS, normalizarVersaoAvulsa } from './catalogoItens';
import { TIPOS_ARMA } from './requisitosHabilidade';
import { RARIDADES } from '../components/arsenal/ArsenalFormContext';
import { ESTADOS } from './condicoes';
import { retirarItens, juntarItens, trocarItens, quantosTem, quantidadeDe, materiaisDaMochila } from './mochilaItens';
import { mesclarComRemoto } from './utils';
import { entenderLocal } from './sextaLocal';
import { normalizarPedido, normalizarTroca, quantosEsperam, trocasVisiveis } from './pedidosItens';

describe('dano padrão por raridade', () => {
    it('os valores que o Mestre definiu', () => {
        expect(Object.fromEntries(RARIDADES_PADRAO.map(r => [r, textoDadoPadrao(r)]))).toEqual({
            comum: '50d4', rara: '75d5', 'avançada': '100d4', lendaria: '125d4', 'lendaria (Longuinus)': '250d4', espiritual: '250d4', 'fantasma nobre': '250d8',
        });
        expect(RARIDADES_PADRAO).toEqual(RARIDADES); // as mesmas do Arsenal
    });
    it('reconhece jeitos de escrever; o que não conhece é comum', () => {
        expect(['Lendária', 'raro', 'Longinus', 'AVANÇADA', 'épico', ''].map(chaveDaRaridade)).toEqual(['lendaria', 'rara', 'lendaria (Longuinus)', 'avançada', '', '']);
        expect(dadoPadrao('épico')).toEqual({ qtd: 50, faces: 4 });
    });
    it('trocar a raridade só troca um dado que ainda é padrão', () => {
        expect(dadoAoTrocarRaridade({ qtd: 50, faces: 4, nova: 'rara' })).toEqual({ qtd: 75, faces: 5 });
        expect(dadoAoTrocarRaridade({ qtd: 1, faces: 20, nova: 'lendaria' })).toEqual({ qtd: 125, faces: 4 });
        expect(dadoAoTrocarRaridade({ qtd: 33, faces: 6, nova: 'rara' })).toEqual({ qtd: 33, faces: 6 });
    });
    it('relíquias', () => { expect(dadoPadraoDaReliquia('armaEspiritual')).toBe('250d4'); expect(dadoPadraoDaReliquia('fantasmaNobre')).toBe('250d8'); });
});

describe('catálogo que vem com o app', () => {
    const base = catalogoBase();
    it('ids únicos, e toda linha sobrevive à normalização sem mudar', () => {
        expect(new Set(base.map(e => e.id)).size).toBe(base.length);
        base.forEach((e) => { expect(normalizarEntrada(e).versoes, e.nome).toEqual(e.versoes); expect(e.estilos.length, e.nome).toBeGreaterThan(0); });
    });
    it('armas: tipo que existe, dado da raridade e estados que existem', () => {
        const tipos = new Set(TIPOS_ARMA.map(t => t.id));
        const estados = new Set(ESTADOS.map(s => s.id));
        base.filter(e => tipoDoGrupo(e.grupo) === 'arma').forEach(e => raridadesDaEntrada(e).forEach((r) => {
            const v = e.versoes[r];
            expect(tipos.has(v.armaTipo), `${e.nome}: ${v.armaTipo}`).toBe(true);
            expect(`${v.dadosQtd}d${v.dadosFaces}`).toBe(textoDadoPadrao(r));
            (v.aplicaEstados || []).forEach(x => expect(estados.has(x.id), `${e.nome}: ${x.id}`).toBe(true));
        }));
    });
    it('poções usam só %: nada de número fixo de Vida ou energia', () => {
        base.filter(e => tipoDoGrupo(e.grupo) === 'consumivel').forEach(e => Object.values(e.versoes).forEach((v) => {
            const s = v.suporte;
            if (!s) return;
            if (s.cura) expect([s.cura.fixo, s.cura.dadosQtd], e.nome).toEqual([0, 0]);
            if (s.restaura) expect([s.restaura.fixo, s.restaura.dadosQtd], e.nome).toEqual([0, 0]);
            if (s.escudo) expect(s.escudo.valor, e.nome).toBe(0);
        }));
        expect(resumoDoItem(acharPorNome(base, 'pocao de vida').versoes.rara)).toEqual(['cura 25% da Vida']);
    });
    it('as taxas sugeridas usam nomes do catálogo', () => taxasSugeridas().forEach((t) => { expect(normalizarTaxa(t)).toEqual(t); expect(acharPorNome(base, t.de), t.de).toBeTruthy(); expect(acharPorNome(base, t.para), t.para).toBeTruthy(); }));
});

describe('o catálogo da mesa', () => {
    const ferro = acharPorNome(catalogoBase(), 'Ferro');
    it('o do Mestre vale no lugar da base, esconder some, criar acrescenta', () => {
        const meu = { id: 'item_1_2', nome: 'Peitoral do Norte', grupo: 'armaduras', versoes: { rara: { efeitosPassivos: [{ atributo: 'resistencia', propriedade: 'base', valor: 5 }] } } };
        const mesa = { catalogo: { [ferro.id]: { ...ferro, desc: 'Ferro das minas' }, item_1_2: meu, lixo: { id: 'x' } }, ocultos: { base_katana: true } };
        const lista = montarCatalogo(mesa);
        expect(acharPorNome(lista, 'Ferro')).toMatchObject({ desc: 'Ferro das minas', editado: true, doApp: true });
        expect(acharPorNome(lista, 'Katana')).toBeNull();
        expect(acharPorNome(montarCatalogo(mesa, { comOcultos: true }), 'Katana').oculto).toBe(true);
        expect(acharPorNome(lista, 'Peitoral do Norte').versoes.rara).toMatchObject({ tipo: 'armadura', raridade: 'rara', dadosQtd: 0, equipado: false });
        expect(lista).toHaveLength(catalogoBase().length);
    });
    it('filtros combinam, e a busca ignora acento', () => {
        const achados = filtrarItens(catalogoBase(), { busca: 'POÇAO de', raridade: 'rara', estilo: 'medieval' });
        expect(achados.length).toBeGreaterThan(5);
        expect(achados.every(e => e.versoes.rara && e.estilos.includes('medieval'))).toBe(true);
    });
    it('entrada sem nome, sem versão ou com id estranho não vale; copiar da ficha não leva o que é do dono', () => {
        expect(normalizarEntrada({ id: 'item_1', nome: ' ', versoes: { comum: {} } })).toBeNull();
        expect(normalizarEntrada({ id: 'item_1', nome: 'X', versoes: {} })).toBeNull();
        expect(normalizarEntrada({ id: 'a/b', nome: 'X', versoes: { comum: {} } })).toBeNull();
        const v = normalizarEntrada({ id: 'item_1', nome: 'X', grupo: 'armas', versoes: { comum: { id: 7, quantidade: 3, concedidoEm: 1, equipado: true, dadosQtd: 9, dadosFaces: 6, aoAcertar: [{ tipo: 'curarAtacante' }] } } }).versoes.comum;
        expect(v).toMatchObject({ equipado: false, dadosQtd: 9, dadosFaces: 6, aoAcertar: [{ tipo: 'curarAtacante' }] });
        expect([v.id, v.quantidade, v.concedidoEm]).toEqual([undefined, undefined, undefined]);
    });
    it('itemDoCatalogo devolve cópia com a quantidade; raridade que não existe é null', () => {
        const i = itemDoCatalogo(ferro, 'comum', 5000);
        expect(i.quantidade).toBe(LIMITES_ITENS.quantidade);
        i.nome = 'mudei';
        expect(ferro.versoes.comum.nome).toBe('Ferro');
        expect(itemDoCatalogo(ferro, 'lendaria')).toBeNull();
    });
    it('a peça da Forja sai pronta para o inventário', () => {
        expect(normalizarVersaoAvulsa({ armaTipo: 'espada', alcance: 2 }, { nome: 'Aurora', tipo: 'arma', raridade: 'rara', desc: 'd' })).toMatchObject({ nome: 'Aurora', dadosQtd: 75, dadosFaces: 5, alcance: 2, quantidade: 1 });
        expect(normalizarVersaoAvulsa({}, { nome: ' ', tipo: 'arma' })).toBeNull();
    });
});

describe('entrar e sair do inventário', () => {
    const inv = () => [
        { id: 1, nome: 'Ferro', tipo: 'mundano', raridade: 'comum', quantidade: 5 }, { id: 2, nome: 'ferro', tipo: 'mundano', quantidade: 4, desc: 'velho' },
        { id: 3, nome: 'Espada', tipo: 'arma', equipado: true }, { id: 4, nome: 'Adaga', tipo: 'arma' }, null,
    ];
    it('gasta de várias pilhas pelo nome e some com a que zerou', () => {
        const r = retirarItens(inv(), [{ nome: 'FERRO', qtd: 7 }], 100);
        expect(r.ok).toBe(true);
        expect(r.lista.map(i => [i.id, quantidadeDe(i)])).toEqual([[2, 2], [3, 1], [4, 1]]);
        expect(r.saiu.map(i => i.quantidade)).toEqual([5, 2]);
        expect(r.lista[0].editadoEm).toBe(100);
    });
    it('falta qualquer coisa: nada muda, e diz o que falta', () => {
        const antes = inv();
        const r = retirarItens(antes, [{ nome: 'Ferro', qtd: 2 }, { nome: 'Prata', qtd: 1 }, { id: 1, qtd: 50 }]);
        expect(r).toMatchObject({ ok: false, falta: [{ nome: 'Ferro', precisa: 50 }, { nome: 'Prata', tem: 0, precisa: 1 }] });
        expect(antes).toEqual(inv());
    });
    it('material gasto inteiro não volta com uma mudança local pendente na ficha do dono', () => {
        const base = [{ id: 1, nome: 'Ferro', tipo: 'mundano', quantidade: 10 }, { id: 2, nome: 'Espada', tipo: 'arma', equipado: false }, { id: 3, nome: 'Prata', tipo: 'mundano', quantidade: 2 }];
        const remoto = trocarItens(base, { saem: [{ id: 1, qtd: 10 }], entram: [{ nome: 'Aurora', tipo: 'arma' }] }).lista;
        const local = base.map(i => (i.id === 2 ? { ...i, equipado: true } : i.id === 1 ? { ...i, quantidade: 9 } : i));
        const fica = mesclarComRemoto({ inventario: base }, { inventario: local }, { inventario: remoto }).inventario;
        expect(fica.map(i => i.nome)).toEqual(['Espada', 'Prata', 'Aurora']);
        expect(fica[0].equipado).toBe(true);
        // Item que o dono reescreveu, ou acabou de criar, não some.
        const editado = [{ ...base[0], nome: 'Ferro negro' }, ...base.slice(1), { id: 9, nome: 'Novo', tipo: 'mundano' }];
        expect(mesclarComRemoto({ inventario: base }, { inventario: editado }, { inventario: remoto }).inventario.map(i => i.nome)).toEqual(['Ferro negro', 'Espada', 'Prata', 'Novo', 'Aurora']);
    });
    it('equipado não sai', () => expect(retirarItens(inv(), [{ id: 3, qtd: 1 }]).ok).toBe(false));
    it('pilha igual soma; raridade, efeito ou descrição diferentes, e armas, entram separadas', () => {
        const pocao = itemDoCatalogo(acharPorNome(catalogoBase(), 'Poção de vida'), 'rara', 2);
        let l = juntarItens(null, [pocao], 10);
        l = juntarItens(l, [pocao], 20);
        expect(l).toHaveLength(1);
        expect(l[0]).toMatchObject({ quantidade: 4, concedidoEm: 10, editadoEm: 20 });
        l = juntarItens(l, [itemDoCatalogo(acharPorNome(catalogoBase(), 'Poção de vida'), 'comum')], 20);
        const arma = itemDoCatalogo(acharPorNome(catalogoBase(), 'Katana'), 'comum');
        l = juntarItens(l, [arma, arma], 20);
        expect(l).toHaveLength(4);
        expect(new Set(l.map(i => i.id)).size).toBe(4);
    });
    it('o Firebase devolve outra ordem de chaves e sem listas vazias: a pilha ainda é a mesma', () => {
        const p = itemDoCatalogo(acharPorNome(catalogoBase(), 'Poção de vida'), 'rara');
        const doServidor = { ...Object.fromEntries(Object.entries(p).reverse()), id: 1, suporte: Object.fromEntries(Object.entries(p.suporte).filter(([k]) => k !== 'buffs').reverse()) };
        expect(juntarItens({ 0: doServidor }, [p])).toHaveLength(1);
    });
    it('trocar: sem o pagamento, o item não entra', () => {
        const aco = { nome: 'Aço', tipo: 'mundano', quantidade: 1 };
        expect(trocarItens(inv(), { saem: [{ nome: 'Ferro', qtd: 99 }], entram: [aco] }).ok).toBe(false);
        const r = trocarItens(inv(), { saem: [{ nome: 'Ferro', qtd: 9 }], entram: [aco] });
        expect([quantosTem(r.lista, 'Ferro'), quantosTem(r.lista, 'aco')]).toEqual([0, 1]);
    });
    it('materiais: só o que é da mochila e ainda tem', () => expect(materiaisDaMochila([...inv(), { id: 9, nome: 'Vazio', tipo: 'consumivel', quantidade: 0 }]).map(i => i.id)).toEqual([1, 2]));
});

describe('a Sexta e o catálogo', () => {
    const ficha = { inventario: [{ id: 1, nome: 'Katana do Trovão', tipo: 'arma' }] };
    const plano = (t, f = ficha) => entenderLocal(t, { ficha: f, nomes: ['Ana'], semIA: true });
    it('o item da ficha vale antes do genérico', () => {
        expect(plano('o que faz a katana?')).toEqual({ id: 'item', args: { item: 'Katana do Trovão' } });
        expect(plano('qual o dano da katana?')).toEqual({ id: 'item', args: { item: 'Katana do Trovão' } });
        expect(plano('o que é kunai?')).toEqual({ id: 'itemCatalogo', args: { nome: 'Kunai' } });
    });
    it('dano padrão por raridade, sem roubar a regra geral de dano', () => {
        expect(plano('quanto dano tem uma arma rara?').args.temas).toEqual(['dano_raridade']);
        expect(plano('como funciona o dano?').args.temas).toEqual(['tipos_dano']);
        expect(plano('abre o catálogo').args.destino).toBe('itens');
    });
});

describe('pedidos e trocas', () => {
    it('pedido torto não vale', () => {
        expect(normalizarPedido({ id: 'ped_1_1', de: 'Ana', tipo: 'item', itemId: 'base_ferro', raridade: 'mítica' })).toBeNull();
        expect(normalizarPedido({ id: 'ped_1_1', de: 'Ana', tipo: 'forja', nome: 'X', ideia: '' })).toBeNull();
        expect(normalizarPedido({ id: '../x', de: 'Ana', tipo: 'item', itemId: 'a', raridade: 'comum' })).toBeNull();
        expect(normalizarPedido({ id: 'ped_1_1', de: 'Ana', tipo: 'item', itemId: 'a', raridade: 'comum', qtd: -5 }).qtd).toBe(1);
    });
    it('troca sem oferta ou consigo mesmo não vale; cada um vê as suas', () => {
        const t = { id: 'tro_1_1', de: 'Ana', para: 'Bia', oferta: [{ nome: 'Ferro', quantidade: 2 }] };
        expect(normalizarTroca({ ...t, oferta: [] })).toBeNull();
        expect(normalizarTroca({ ...t, para: 'Ana' })).toBeNull();
        expect(trocasVisiveis({ a: t }, 'Caio')).toHaveLength(0);
        expect(trocasVisiveis({ a: t }, 'Caio', true)).toHaveLength(1);
        const mesa = { trocas: { a: t }, pedidos: { b: { id: 'ped_1_1', de: 'Caio', tipo: 'item', itemId: 'x', raridade: 'comum' } } };
        expect([quantosEsperam(mesa, 'Bia'), quantosEsperam(mesa, 'Ana'), quantosEsperam(mesa, 'Natsu', true)]).toEqual([1, 0, 1]);
    });
});
