import { describe, it, expect } from 'vitest';
import { fichaDoAlvo, verificarPedidoDeEdicao } from './pedidoEdicao';

describe('fichaDoAlvo', () => {
    const minha = { nome: 'minha' };
    const outra = { nome: 'outra' };
    const ctx = { meuNome: 'Heroi', minhaFicha: minha, personagens: { Aliado: outra, 'Vilao.2': { nome: 'v2' } } };
    it('o proprio nome devolve minhaFicha', () => {
        expect(fichaDoAlvo(ctx, 'Heroi')).toBe(minha);
    });
    it('outro personagem da mesa e achado pelo nome', () => {
        expect(fichaDoAlvo(ctx, 'Aliado')).toBe(outra);
    });
    it('compara pelo nome sanitizado (caracteres proibidos viram _)', () => {
        expect(fichaDoAlvo(ctx, 'Vilao_2')).toEqual({ nome: 'v2' });
        expect(fichaDoAlvo(ctx, 'Vilao.2')).toEqual({ nome: 'v2' });
        expect(fichaDoAlvo({ ...ctx, meuNome: 'He.roi' }, 'He#roi')).toBe(minha);
    });
    it('alvo vazio, nulo ou desconhecido devolve null', () => {
        expect(fichaDoAlvo(ctx, '')).toBeNull();
        expect(fichaDoAlvo(ctx, null)).toBeNull();
        expect(fichaDoAlvo(ctx, undefined)).toBeNull();
        expect(fichaDoAlvo(ctx, 'Fantasma')).toBeNull();
    });
    it('minhaFicha ausente devolve null; personagens ausente nao quebra', () => {
        expect(fichaDoAlvo({ meuNome: 'Heroi' }, 'Heroi')).toBeNull();
        expect(fichaDoAlvo({ meuNome: 'Heroi' }, 'Aliado')).toBeNull();
    });
    it('espacos nas pontas sao ignorados', () => {
        expect(fichaDoAlvo(ctx, '  Aliado  ')).toBe(outra);
    });
    it('meuNome vazio nunca casa com alvo vazio (alvo vazio ja e null)', () => {
        expect(fichaDoAlvo({ meuNome: '', minhaFicha: minha }, '')).toBeNull();
    });
});

describe('verificarPedidoDeEdicao', () => {
    const fichaComItem = (extra = {}) => ({ inventario: [{ id: 'i1', nome: 'Espada Antiga', tipo: 'arma', armaTipo: 'espada', raridade: 'comum', dadosQtd: 4, dadosFaces: 8, alcance: 1, bonusTipo: 'mult_dano', bonusValor: '0', elemento: 'Neutro', efeitos: [], efeitosPassivos: [], equipado: true, ...extra }] });
    const pedido = (objeto = {}, edicao = { id: 'i1', chaves: ['dadosQtd'] }, tipo = 'item') => ({ tipo, objeto: { nome: 'Espada Antiga', tipo: 'arma', dadosQtd: 6, dadosFaces: 8, ...objeto }, edicao });

    it('pedido sem edicao (ou nulo) nao e de edicao: null', () => {
        expect(verificarPedidoDeEdicao(null, fichaComItem())).toBeNull();
        expect(verificarPedidoDeEdicao(undefined, fichaComItem())).toBeNull();
        expect(verificarPedidoDeEdicao({ tipo: 'item', objeto: {} }, fichaComItem())).toBeNull();
        expect(verificarPedidoDeEdicao({ tipo: 'item', edicao: 'x' }, fichaComItem())).toBeNull();
        expect(verificarPedidoDeEdicao({ tipo: 'item', edicao: null }, fichaComItem())).toBeNull();
    });
    it('caminho feliz: calcula antes/depois da ficha real e inclui o par de dados', () => {
        const r = verificarPedidoDeEdicao(pedido(), fichaComItem());
        expect(r.erro).toBeUndefined();
        expect(r.campo).toBe('inventario');
        expect(r.id).toBe('i1');
        expect(r.nome).toBe('Espada Antiga');
        // dadosQtd mudou: dadosFaces acompanha para mostrar "4d8 -> 6d8"
        expect(r.chaves).toEqual(['dadosQtd', 'dadosFaces']);
        expect(r.antes).toEqual({ dadosQtd: 4, dadosFaces: 8 });
        expect(r.depois).toEqual({ dadosQtd: 6, dadosFaces: 8 });
        expect(r.objeto.nome).toBe('Espada Antiga');
    });
    it('ignora o antes/depois declarado no pedido: usa a ficha de verdade', () => {
        const p = { ...pedido(), antes: { dadosQtd: 99 }, depois: { dadosQtd: 1 } };
        const r = verificarPedidoDeEdicao(p, fichaComItem());
        expect(r.antes.dadosQtd).toBe(4);
        expect(r.depois.dadosQtd).toBe(6);
    });
    it('chaves sem mudanca real sao filtradas; sem nenhuma mudanca vira erro', () => {
        const r = verificarPedidoDeEdicao(pedido({ dadosQtd: 4 }), fichaComItem());
        expect(r).toEqual({ erro: 'O pedido de edição não muda nada.' });
    });
    it('chaves intocaveis (id, equipado, imagemUrl) e desconhecidas sao descartadas', () => {
        const r = verificarPedidoDeEdicao(pedido({ equipado: false }, { id: 'i1', chaves: ['id', 'equipado', 'imagemUrl', 'naoExiste', 'dadosQtd', 42, null] }), fichaComItem());
        expect(r.chaves).toEqual(['dadosQtd', 'dadosFaces']);
        const so = verificarPedidoDeEdicao(pedido({ equipado: false }, { id: 'i1', chaves: ['equipado', 'id'] }), fichaComItem());
        expect(so).toEqual({ erro: 'O pedido de edição não muda nada.' });
    });
    it('chaves nao-array ou ausentes viram "nao muda nada"', () => {
        expect(verificarPedidoDeEdicao(pedido({}, { id: 'i1' }), fichaComItem()).erro).toMatch(/não muda nada/);
        expect(verificarPedidoDeEdicao(pedido({}, { id: 'i1', chaves: 'dadosQtd' }), fichaComItem()).erro).toMatch(/não muda nada/);
    });
    it('tipo inexistente (ou sem campo na ficha, como tierlist/npc) e erro de tipo', () => {
        expect(verificarPedidoDeEdicao(pedido({}, { id: 'i1', chaves: [] }, 'xyz'), fichaComItem())).toEqual({ erro: 'Tipo de pedido inválido.' });
        expect(verificarPedidoDeEdicao(pedido({}, { id: 'i1', chaves: [] }, 'tierlist'), fichaComItem())).toEqual({ erro: 'Tipo de pedido inválido.' });
        expect(verificarPedidoDeEdicao({ ...pedido(), tipo: undefined }, fichaComItem())).toEqual({ erro: 'Tipo de pedido inválido.' });
    });
    it('objeto invalido (sem nome) e erro de conteudo', () => {
        expect(verificarPedidoDeEdicao(pedido({ nome: '' }), fichaComItem())).toEqual({ erro: 'O conteúdo do pedido é inválido.' });
        expect(verificarPedidoDeEdicao({ tipo: 'item', objeto: null, edicao: { id: 'i1', chaves: ['dadosQtd'] } }, fichaComItem())).toEqual({ erro: 'O conteúdo do pedido é inválido.' });
    });
    it('item que nao esta mais na ficha: erro', () => {
        const msg = { erro: 'O item que o pedido edita não está mais na ficha.' };
        expect(verificarPedidoDeEdicao(pedido({}, { id: 'zzz', chaves: ['dadosQtd'] }), fichaComItem())).toEqual(msg);
        expect(verificarPedidoDeEdicao(pedido({}, { chaves: ['dadosQtd'] }), fichaComItem())).toEqual(msg);
        expect(verificarPedidoDeEdicao(pedido({}, { id: null, chaves: ['dadosQtd'] }), fichaComItem())).toEqual(msg);
        expect(verificarPedidoDeEdicao(pedido(), null)).toEqual(msg);
        expect(verificarPedidoDeEdicao(pedido(), {})).toEqual(msg);
    });
    it('id numerico no pedido casa com id string na ficha', () => {
        const ficha = fichaComItem({ id: 7 });
        const r = verificarPedidoDeEdicao(pedido({}, { id: '7', chaves: ['dadosQtd'] }), ficha);
        expect(r.id).toBe(7);
        expect(verificarPedidoDeEdicao(pedido({}, { id: 7, chaves: ['dadosQtd'] }), fichaComItem({ id: '7' })).id).toBe('7');
    });
    it('id que so bate por nome parcial NAO e aceito (exige o id exato)', () => {
        const r = verificarPedidoDeEdicao(pedido({}, { id: 'Espada Antiga', chaves: ['dadosQtd'] }), fichaComItem());
        expect(r).toEqual({ erro: 'O item que o pedido edita não está mais na ficha.' });
    });
    it('mudanca so em faces tambem arrasta a quantidade', () => {
        const r = verificarPedidoDeEdicao(pedido({ dadosQtd: 4, dadosFaces: 12 }, { id: 'i1', chaves: ['dadosFaces'] }), fichaComItem());
        expect(r.chaves).toEqual(['dadosFaces', 'dadosQtd']);
        expect(r.antes).toEqual({ dadosFaces: 8, dadosQtd: 4 });
        expect(r.depois).toEqual({ dadosFaces: 12, dadosQtd: 4 });
    });
    it('nome do item ausente na ficha vira string vazia', () => {
        const ficha = fichaComItem(); delete ficha.inventario[0].nome;
        expect(verificarPedidoDeEdicao(pedido(), ficha).nome).toBe('');
    });
    it('nao muta o pedido nem a ficha', () => {
        const p = pedido(); const f = fichaComItem();
        const p0 = JSON.stringify(p); const f0 = JSON.stringify(f);
        verificarPedidoDeEdicao(p, f);
        expect(JSON.stringify(p)).toBe(p0);
        expect(JSON.stringify(f)).toBe(f0);
    });
    it('lista de itens guardada como objeto (formato do Firebase) tambem funciona', () => {
        const f = { inventario: { a: fichaComItem().inventario[0] } };
        expect(verificarPedidoDeEdicao(pedido(), f).id).toBe('i1');
    });
    it('chaves duplicadas no pedido nao repetem no resultado', () => {
        const r = verificarPedidoDeEdicao(pedido({}, { id: 'i1', chaves: ['dadosQtd', 'dadosQtd'] }), fichaComItem());
        expect(r.chaves.filter(k => k === 'dadosQtd')).toHaveLength(1);
    });
});
