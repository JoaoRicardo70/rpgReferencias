import { describe, it, expect, vi } from 'vitest';
import { executarFerramenta } from './sextaFeiraFerramentas.js';
import { acharPropostaAberta, diferencasProposta } from './revisaoProposta.js';

function fichaBase(over = {}) {
    return {
        bio: { raca: 'Humano', classe: 'Guerreiro' },
        vida: { base: 5000000, atual: 5000000 }, mana: { base: 50000000, atual: 50000000 },
        aura: { base: 50000000, atual: 50000000 }, chakra: { base: 50000000, atual: 50000000 },
        corpo: { base: 50000000, atual: 50000000 }, forca: { base: 1000000 },
        poderes: [], inventario: [], passivas: [], seresSelados: [], ataquesElementais: [], combos: [], followUps: [],
        combate: {}, supressaoPoder: 100,
        ...over,
    };
}
function estadoBase(over = {}) {
    return {
        meuNome: 'Ana', isMestre: false, podeVerFuturo: false,
        minhaFicha: fichaBase(),
        personagens: { Bruno: fichaBase() },
        resumoTurnoMapa: { ordem: [], turnoAtualIndex: 0 },
        cenario: { ativa: 'c1', lista: { c1: { nome: 'Floresta' } } },
        feedCombate: [], divisorPoderMesa: 1, capitulosPresente: [], capitulosFuturo: [],
        ...over,
    };
}

// Imita o registrarProposta do AIFormContext: ids unicos, substitui/raiz/versao, troca no turno, acharPropostaAberta na base.
let prefixo = 0;
function criarContexto(historicoBase = []) {
    const pre = `c${prefixo++}`;
    const propostasDoTurno = [];
    let seq = 0;
    const registrarProposta = vi.fn(async ({ substitui, ...p }) => {
        const id = `prop_${pre}_${seq++}`;
        const idx = substitui ? propostasDoTurno.findIndex(x => (x.id === substitui || x.substitui === substitui || x.raiz === substitui) && x.tipo === p.tipo) : -1;
        const anterior = idx >= 0 ? propostasDoTurno[idx] : acharPropostaAberta(historicoBase, substitui, p.tipo);
        if (anterior && (anterior.alvo || '') === (p.alvo || '')) {
            const versao = (anterior.versao || 1) + 1;
            const mudancas = diferencasProposta(anterior.objeto, p.objeto);
            const nova = { id, ...p, estado: 'nova', versao, mudancas, substitui: anterior.id, raiz: anterior.raiz || anterior.id };
            if (idx >= 0) propostasDoTurno.splice(idx, 1, nova); else propostasDoTurno.push(nova);
            return { id, versao, mudancas };
        }
        propostasDoTurno.push({ id, ...p, estado: 'nova' });
        return id;
    });
    const cartoesDaConversa = () => [...historicoBase.flatMap(m => (Array.isArray(m?.propostas) ? m.propostas : [])), ...propostasDoTurno];
    return { registrarProposta, cartoesDaConversa, propostasDoTurno };
}

const PODER = { nome: 'Golpe Trovão', categoria: 'habilidade', dadosQtd: 4, dadosFaces: 8, custoPercentual: 5, descricao: 'Um golpe.' };

describe('propor_* com editar apontando para um cartao aberto (item simples)', () => {
    it('muda so o campo enviado e registra substitui = id do cartao', async () => {
        const ctx = criarContexto();
        const r1 = await executarFerramenta('propor_habilidade', PODER, estadoBase(), ctx);
        expect(r1.ok).toBe(true);
        const original = ctx.propostasDoTurno[0];
        const r2 = await executarFerramenta('propor_habilidade', { editar: 'golpe trovao', dadosQtd: 6 }, estadoBase(), ctx);
        expect(r2.ok).toBe(true);
        expect(r2.versao).toBe(2);
        expect(r2.mudou).toContain('Dados: 4d8 → 6d8');
        const chamada = ctx.registrarProposta.mock.calls[1][0];
        expect(chamada.substitui).toBe(original.id);
        expect(chamada.alvo).toBe('Ana');
        expect(chamada.tipo).toBe('poder');
        expect(chamada.objeto.dadosQtd).toBe(6);
        // so o campo mandado mudou
        const diff = Object.keys(chamada.objeto).filter(k => JSON.stringify(chamada.objeto[k]) !== JSON.stringify(original.objeto[k]));
        expect(diff).toEqual(['dadosQtd']);
        // cartao unico, versao seguinte substituiu a anterior
        expect(ctx.propostasDoTurno).toHaveLength(1);
        expect(ctx.propostasDoTurno[0]).toMatchObject({ versao: 2, raiz: original.id });
        // nao e uma edicao de item da ficha
        expect(chamada.edicao).toBeUndefined();
    });
    it('editar por id do cartao funciona', async () => {
        const ctx = criarContexto();
        await executarFerramenta('propor_habilidade', PODER, estadoBase(), ctx);
        const id = ctx.propostasDoTurno[0].id;
        const r = await executarFerramenta('propor_habilidade', { editar: id, dadosFaces: 10 }, estadoBase(), ctx);
        expect(r.ok).toBe(true);
        expect(r.mudou).toContain('Dados: 4d8 → 4d10');
    });
    it('dois ajustes seguidos na mesma resposta encadeiam (v3, mantem o 1o ajuste)', async () => {
        const ctx = criarContexto();
        await executarFerramenta('propor_habilidade', PODER, estadoBase(), ctx);
        const v1 = ctx.propostasDoTurno[0].id;
        await executarFerramenta('propor_habilidade', { editar: 'Golpe Trovão', dadosQtd: 6 }, estadoBase(), ctx);
        const r3 = await executarFerramenta('propor_habilidade', { editar: 'Golpe Trovão', custoPercentual: 9 }, estadoBase(), ctx);
        expect(r3.ok).toBe(true);
        expect(r3.versao).toBe(3);
        expect(ctx.propostasDoTurno).toHaveLength(1);
        expect(ctx.propostasDoTurno[0]).toMatchObject({ versao: 3, raiz: v1 });
        expect(ctx.propostasDoTurno[0].objeto).toMatchObject({ dadosQtd: 6, custoPercentual: 9 });
    });
    it('cartao de resposta anterior (historicoBase) e ajustado e vira v2', async () => {
        const ctx0 = criarContexto();
        await executarFerramenta('propor_habilidade', PODER, estadoBase(), ctx0);
        const historico = [{ propostas: [{ ...ctx0.propostasDoTurno[0] }] }];
        const ctx = criarContexto(historico);
        const r = await executarFerramenta('propor_habilidade', { editar: 'Golpe Trovão', dadosQtd: 7 }, estadoBase(), ctx);
        expect(r.ok).toBe(true);
        expect(r.versao).toBe(2);
        expect(ctx.registrarProposta.mock.calls[0][0].substitui).toBe(historico[0].propostas[0].id);
        // v1 da base + v2 do turno: proximo ajuste acha so a v2
        const r3 = await executarFerramenta('propor_habilidade', { editar: 'Golpe Trovão', custoPercentual: 8 }, estadoBase(), ctx);
        expect(r3.versao).toBe(3);
        expect(ctx.propostasDoTurno[0].objeto).toMatchObject({ dadosQtd: 7, custoPercentual: 8 });
    });
    it('valor igual ao atual: erro "Nada mudaria" e nao registra', async () => {
        const ctx = criarContexto();
        await executarFerramenta('propor_habilidade', PODER, estadoBase(), ctx);
        const r = await executarFerramenta('propor_habilidade', { editar: 'Golpe Trovão', dadosQtd: 4 }, estadoBase(), ctx);
        expect(r.erro).toMatch(/Nada mudaria/);
        expect(ctx.registrarProposta).toHaveBeenCalledTimes(1);
    });
    it('so editar (sem nenhum campo): Nada mudaria', async () => {
        const ctx = criarContexto();
        await executarFerramenta('propor_habilidade', PODER, estadoBase(), ctx);
        const r = await executarFerramenta('propor_habilidade', { editar: 'Golpe Trovão' }, estadoBase(), ctx);
        expect(r.erro).toMatch(/Nada mudaria/);
    });
    it('cartao enviada: erro explicito e nao registra', async () => {
        const ctx = criarContexto();
        await executarFerramenta('propor_habilidade', PODER, estadoBase(), ctx);
        ctx.propostasDoTurno[0].estado = 'enviada';
        const r = await executarFerramenta('propor_habilidade', { editar: 'Golpe Trovão', dadosQtd: 6 }, estadoBase(), ctx);
        expect(r.erro).toMatch(/já foi enviado ao Mestre/);
        expect(ctx.registrarProposta).toHaveBeenCalledTimes(1);
    });
    it('cartao aplicada/substituida nao e achado: cai no caminho da ficha (erro de nao achar)', async () => {
        const ctx = criarContexto();
        await executarFerramenta('propor_habilidade', PODER, estadoBase(), ctx);
        ctx.propostasDoTurno[0].estado = 'aplicada';
        const r = await executarFerramenta('propor_habilidade', { editar: 'Golpe Trovão', dadosQtd: 6 }, estadoBase(), ctx);
        expect(r.erro).toMatch(/Não achei/);
    });
    it('ajuste que deixa o cartao invalido: erro', async () => {
        const ctx = criarContexto();
        await executarFerramenta('propor_habilidade', PODER, estadoBase(), ctx);
        const r = await executarFerramenta('propor_habilidade', { editar: 'Golpe Trovão', nome: '' }, estadoBase(), ctx);
        expect(r.erro).toBeTruthy();
        expect(ctx.registrarProposta).toHaveBeenCalledTimes(1);
    });
    it('tipo diferente: cartao de poder nao e editado por propor_magia', async () => {
        const ctx = criarContexto();
        await executarFerramenta('propor_habilidade', PODER, estadoBase(), ctx);
        const r = await executarFerramenta('propor_magia', { editar: 'Golpe Trovão', dadosExtraQtd: 3 }, estadoBase(), ctx);
        expect(r.erro).toMatch(/Não achei/);
    });
    it('magia: ajusta dadosExtraQtd/dadosExtraFaces do cartao', async () => {
        const ctx = criarContexto();
        const r1 = await executarFerramenta('propor_magia', { nome: 'Chama Viva', elemento: 'Fogo', tipoMecanica: 'ataque', dadosExtraQtd: 2, dadosExtraFaces: 6 }, estadoBase(), ctx);
        expect(r1.ok).toBe(true);
        const r2 = await executarFerramenta('propor_magia', { editar: 'chama viva', dadosExtraQtd: 3 }, estadoBase(), ctx);
        expect(r2.ok).toBe(true);
        expect(r2.versao).toBe(2);
        expect(ctx.propostasDoTurno[0].objeto).toMatchObject({ dadosExtraQtd: 3, dadosExtraFaces: 6 });
    });
    it('item: ajusta raridade (valor valido de RARIDADES_ITEM)', async () => {
        const ctx = criarContexto();
        const r1 = await executarFerramenta('propor_item', { nome: 'Adaga Sombria', tipo: 'arma', armaTipo: 'adaga', raridade: 'comum' }, estadoBase(), ctx);
        expect(r1.ok).toBe(true);
        const r2 = await executarFerramenta('propor_item', { editar: 'Adaga Sombria', raridade: 'rara' }, estadoBase(), ctx);
        expect(r2.ok).toBe(true);
        expect(r2.mudou.join(' ')).toMatch(/Raridade: comum → rara/);
        expect(ctx.propostasDoTurno[0].objeto.raridade).toBe('rara');
    });
    it('poder: cartao tem que ter nome ao editar (nome vazio no cartao nao quebra)', async () => {
        const ctx = criarContexto();
        const r = await executarFerramenta('propor_habilidade', { editar: 'Nada', dadosQtd: 2 }, estadoBase(), ctx);
        expect(r.erro).toMatch(/Não achei/);
    });
});

describe('seguranca e compatibilidade', () => {
    it('jogador nao alcanca cartao de outro personagem (alvo Bruno recusado antes)', async () => {
        const ctx = criarContexto();
        const mestre = estadoBase({ isMestre: true, meuNome: 'Mestre', minhaFicha: fichaBase() });
        await executarFerramenta('propor_habilidade', { ...PODER, alvo: 'Bruno' }, mestre, ctx);
        const jogador = estadoBase();
        const r = await executarFerramenta('propor_habilidade', { editar: 'Golpe Trovão', alvo: 'Bruno', dadosQtd: 9 }, jogador, ctx);
        expect(r.erro).toMatch(/próprio personagem/);
        expect(ctx.registrarProposta).toHaveBeenCalledTimes(1);
    });
    it('jogador editando sem alvo nao acha cartao do Bruno (alvo = ele mesmo)', async () => {
        const ctx = criarContexto();
        const mestre = estadoBase({ isMestre: true, meuNome: 'Mestre', minhaFicha: fichaBase() });
        await executarFerramenta('propor_habilidade', { ...PODER, alvo: 'Bruno' }, mestre, ctx);
        const r = await executarFerramenta('propor_habilidade', { editar: 'Golpe Trovão', dadosQtd: 9 }, estadoBase(), ctx);
        expect(r.erro).toMatch(/Não achei/);
        expect(ctx.registrarProposta).toHaveBeenCalledTimes(1);
    });
    it('Mestre edita cartao do alvo Bruno', async () => {
        const ctx = criarContexto();
        const mestre = estadoBase({ isMestre: true, meuNome: 'Mestre', minhaFicha: fichaBase() });
        await executarFerramenta('propor_habilidade', { ...PODER, alvo: 'Bruno' }, mestre, ctx);
        const r = await executarFerramenta('propor_habilidade', { editar: 'Golpe Trovão', alvo: 'Bruno', dadosQtd: 9 }, mestre, ctx);
        expect(r.ok).toBe(true);
        expect(r.alvo).toBe('Bruno');
        expect(r.versao).toBe(2);
    });
    it('sem cartoesDaConversa: comportamento antigo (edita item da ficha, edicao presente)', async () => {
        const ficha = fichaBase({ poderes: [{ id: 'p1', nome: 'Soco', categoria: 'habilidade', dadosQtd: 2, dadosFaces: 6, custoPercentual: 5 }] });
        const registrarProposta = vi.fn(async () => 'prop_x');
        const r = await executarFerramenta('propor_habilidade', { editar: 'Soco', dadosQtd: 3 }, estadoBase({ minhaFicha: ficha }), { registrarProposta });
        expect(r.ok).toBe(true);
        expect(r.edicao).toBe('Soco');
        expect(registrarProposta.mock.calls[0][0].edicao).toMatchObject({ id: 'p1' });
    });
    it('sem cartoesDaConversa e sem item na ficha: erro de nao achar', async () => {
        const r = await executarFerramenta('propor_habilidade', { editar: 'Fantasma', dadosQtd: 3 }, estadoBase(), { registrarProposta: vi.fn() });
        expect(r.erro).toMatch(/Não achei/);
    });
    it('cartoesDaConversa que lanca ou devolve null nao quebra', async () => {
        const registrarProposta = vi.fn();
        const a = await executarFerramenta('propor_habilidade', { editar: 'X', dadosQtd: 3 }, estadoBase(), { registrarProposta, cartoesDaConversa: () => { throw new Error('x'); } });
        const b = await executarFerramenta('propor_habilidade', { editar: 'X', dadosQtd: 3 }, estadoBase(), { registrarProposta, cartoesDaConversa: () => null });
        expect(a.erro).toMatch(/Não achei/);
        expect(b.erro).toMatch(/Não achei/);
    });
    it('cartao aberto com o mesmo nome de item da ficha: o cartao tem prioridade', async () => {
        const ficha = fichaBase({ poderes: [{ id: 'p1', nome: 'Golpe Trovão', categoria: 'habilidade', dadosQtd: 1, dadosFaces: 4, custoPercentual: 5 }] });
        const ctx = criarContexto();
        await executarFerramenta('propor_habilidade', PODER, estadoBase({ minhaFicha: ficha }), ctx);
        const r = await executarFerramenta('propor_habilidade', { editar: 'Golpe Trovão', dadosQtd: 6 }, estadoBase({ minhaFicha: ficha }), ctx);
        expect(r.versao).toBe(2);
        expect(r.mudou).toContain('Dados: 4d8 → 6d8');
        expect(ctx.registrarProposta.mock.calls[1][0].edicao).toBeUndefined();
    });
});

describe('cartao que e edicao de item da ficha (card.edicao)', () => {
    const itemFicha = { id: 'p1', nome: 'Soco Forte', categoria: 'habilidade', dadosQtd: 2, dadosFaces: 6, custoPercentual: 5, descricao: 'Soco.' };
    const estadoComItem = (over = {}) => estadoBase({ minhaFicha: fichaBase({ poderes: [itemFicha] }), ...over });

    it('encadeia: mantem a 1a mudanca, soma a 2a e calcula antes a partir do item da ficha', async () => {
        const ctx = criarContexto();
        const r1 = await executarFerramenta('propor_habilidade', { editar: 'Soco Forte', dadosQtd: 5 }, estadoComItem(), ctx);
        expect(r1.ok).toBe(true);
        const cartao1 = ctx.propostasDoTurno[0];
        expect(cartao1.edicao.id).toBe('p1');
        const r2 = await executarFerramenta('propor_habilidade', { editar: 'Soco Forte', custoPercentual: 9 }, estadoComItem(), ctx);
        expect(r2.ok).toBe(true);
        const reg = ctx.registrarProposta.mock.calls[1][0];
        expect(reg.substitui).toBe(cartao1.id);
        expect(reg.edicao.id).toBe('p1');
        expect(reg.edicao.chaves).toEqual(expect.arrayContaining(['dadosQtd', 'dadosFaces', 'custoPercentual']));
        expect(reg.edicao.antes).toMatchObject({ dadosQtd: 2, dadosFaces: 6, custoPercentual: 5 });
        expect(reg.edicao.depois).toMatchObject({ dadosQtd: 5, dadosFaces: 6, custoPercentual: 9 });
        expect(reg.objeto).toMatchObject({ id: 'p1', dadosQtd: 5, custoPercentual: 9 });
        expect(ctx.propostasDoTurno).toHaveLength(1);
        expect(ctx.propostasDoTurno[0].versao).toBe(2);
        // chaves antigas nao viram "antes" do cartao anterior: antes vem da ficha
        expect(reg.edicao.antes.dadosQtd).toBe(2);
    });
    it('encadeia revertendo uma mudanca para o valor da ficha: sai das chaves', async () => {
        const ctx = criarContexto();
        await executarFerramenta('propor_habilidade', { editar: 'Soco Forte', dadosQtd: 5, custoPercentual: 8 }, estadoComItem(), ctx);
        const r = await executarFerramenta('propor_habilidade', { editar: 'Soco Forte', dadosQtd: 2 }, estadoComItem(), ctx);
        expect(r.ok).toBe(true);
        const reg = ctx.registrarProposta.mock.calls[1][0];
        expect(reg.edicao.chaves).not.toContain('dadosQtd');
        expect(reg.edicao.chaves).toContain('custoPercentual');
    });
    it('item da ficha apagado: erro, sem registrar', async () => {
        const ctx = criarContexto();
        await executarFerramenta('propor_habilidade', { editar: 'Soco Forte', dadosQtd: 5 }, estadoComItem(), ctx);
        const r = await executarFerramenta('propor_habilidade', { editar: 'Soco Forte', custoPercentual: 9 }, estadoBase(), ctx);
        expect(r.erro).toMatch(/não está mais na ficha/);
        expect(ctx.registrarProposta).toHaveBeenCalledTimes(1);
    });
    it('item apagado e id numerico que casa parcialmente com o nome de OUTRO item: nao cai nele', async () => {
        const numerico = { ...itemFicha, id: 12 };
        const ctx = criarContexto();
        await executarFerramenta('propor_habilidade', { editar: 'Soco Forte', dadosQtd: 5 }, estadoBase({ minhaFicha: fichaBase({ poderes: [numerico] }) }), ctx);
        expect(ctx.propostasDoTurno[0].edicao.id).toBe(12);
        const outro = { id: 99, nome: 'Golpe 12 Luas', categoria: 'habilidade', dadosQtd: 1, dadosFaces: 4, custoPercentual: 5 };
        const r = await executarFerramenta('propor_habilidade', { editar: 'Soco Forte', custoPercentual: 9 }, estadoBase({ minhaFicha: fichaBase({ poderes: [outro] }) }), ctx);
        expect(r.erro).toMatch(/não está mais na ficha/);
        expect(ctx.registrarProposta).toHaveBeenCalledTimes(1);
    });
    it('id numerico presente na ficha: encadeia normalmente (compara como string)', async () => {
        const numerico = { ...itemFicha, id: 12 };
        const est = () => estadoBase({ minhaFicha: fichaBase({ poderes: [numerico] }) });
        const ctx = criarContexto();
        await executarFerramenta('propor_habilidade', { editar: 'Soco Forte', dadosQtd: 5 }, est(), ctx);
        const r = await executarFerramenta('propor_habilidade', { editar: 'Soco Forte', custoPercentual: 9 }, est(), ctx);
        expect(r.ok).toBe(true);
        expect(ctx.registrarProposta.mock.calls[1][0].edicao.chaves).toEqual(expect.arrayContaining(['dadosQtd', 'custoPercentual']));
    });
    it('argumento substitui mandado pelo modelo nao desvia o encadeamento', async () => {
        const ctx = criarContexto();
        await executarFerramenta('propor_habilidade', { editar: 'Soco Forte', dadosQtd: 5 }, estadoComItem(), ctx);
        const id = ctx.propostasDoTurno[0].id;
        await executarFerramenta('propor_habilidade', { editar: 'Soco Forte', custoPercentual: 9, substitui: 'outro_id' }, estadoComItem(), ctx);
        expect(ctx.registrarProposta.mock.calls[1][0].substitui).toBe(id);
    });
});

describe('ver_item_da_ficha com cartoes', () => {
    it('devolve o cartao aberto antes da ficha', async () => {
        const ctx = criarContexto();
        await executarFerramenta('propor_habilidade', PODER, estadoBase(), ctx);
        const r = await executarFerramenta('ver_item_da_ficha', { tipo: 'habilidade', item: 'golpe trovao' }, estadoBase(), { cartoesDaConversa: ctx.cartoesDaConversa });
        expect(r.personagem).toBe('Ana');
        expect(r.cartao).toBe(ctx.propostasDoTurno[0].id);
        expect(r.situacao).toMatch(/Cartão aberto/);
        expect(r.item).toMatchObject({ nome: 'Golpe Trovão', dadosQtd: 4 });
    });
    it('cartao enviado: situacao diz que nao da para editar', async () => {
        const ctx = criarContexto();
        await executarFerramenta('propor_habilidade', PODER, estadoBase(), ctx);
        ctx.propostasDoTurno[0].estado = 'enviada';
        const r = await executarFerramenta('ver_item_da_ficha', { tipo: 'habilidade', item: 'Golpe Trovão' }, estadoBase(), { cartoesDaConversa: ctx.cartoesDaConversa });
        expect(r.situacao).toMatch(/enviado ao Mestre/);
        expect(r.cartao).toBeTruthy();
    });
    it('versao nova: devolve a v2 (com o dado novo)', async () => {
        const ctx = criarContexto();
        await executarFerramenta('propor_habilidade', PODER, estadoBase(), ctx);
        await executarFerramenta('propor_habilidade', { editar: 'Golpe Trovão', dadosQtd: 6 }, estadoBase(), ctx);
        const r = await executarFerramenta('ver_item_da_ficha', { tipo: 'habilidade', item: 'Golpe Trovão' }, estadoBase(), { cartoesDaConversa: ctx.cartoesDaConversa });
        expect(r.item.dadosQtd).toBe(6);
        expect(r.cartao).toBe(ctx.propostasDoTurno[0].id);
    });
    it('mapeia tipos: magia, item', async () => {
        const ctx = criarContexto();
        await executarFerramenta('propor_magia', { nome: 'Chama Viva', elemento: 'Fogo', tipoMecanica: 'ataque', dadosExtraQtd: 2, dadosExtraFaces: 6 }, estadoBase(), ctx);
        await executarFerramenta('propor_item', { nome: 'Adaga Sombria', tipo: 'arma', armaTipo: 'adaga' }, estadoBase(), ctx);
        const m = await executarFerramenta('ver_item_da_ficha', { tipo: 'magia', item: 'Chama Viva' }, estadoBase(), ctx);
        const i = await executarFerramenta('ver_item_da_ficha', { tipo: 'item', item: 'Adaga Sombria' }, estadoBase(), ctx);
        expect(m.cartao).toBeTruthy();
        expect(i.cartao).toBeTruthy();
    });
    it('sem cartao correspondente: caminho antigo da ficha', async () => {
        const ficha = fichaBase({ poderes: [{ id: 'p1', nome: 'Soco', categoria: 'habilidade', dadosQtd: 2, dadosFaces: 6, custoPercentual: 5 }] });
        const r = await executarFerramenta('ver_item_da_ficha', { tipo: 'habilidade', item: 'Soco' }, estadoBase({ minhaFicha: ficha }), { cartoesDaConversa: () => [] });
        expect(r.cartao).toBeUndefined();
        expect(r.item || r).toBeTruthy();
        const r2 = await executarFerramenta('ver_item_da_ficha', { tipo: 'habilidade', item: 'Soco' }, estadoBase({ minhaFicha: ficha }));
        expect(r2).toEqual(r);
    });
    it('jogador nao ve cartao de outro personagem', async () => {
        const ctx = criarContexto();
        const mestre = estadoBase({ isMestre: true, meuNome: 'Mestre' });
        await executarFerramenta('propor_habilidade', { ...PODER, alvo: 'Bruno' }, mestre, ctx);
        const r = await executarFerramenta('ver_item_da_ficha', { tipo: 'habilidade', nome: 'Bruno', item: 'Golpe Trovão' }, estadoBase(), { cartoesDaConversa: ctx.cartoesDaConversa });
        expect(r.erro).toMatch(/própria ficha/);
        expect(r.cartao).toBeUndefined();
    });
    it('Mestre ve cartao do Bruno; cartao da Ana nao aparece para nome=Bruno', async () => {
        const ctx = criarContexto();
        const mestre = estadoBase({ isMestre: true, meuNome: 'Mestre', minhaFicha: fichaBase() });
        await executarFerramenta('propor_habilidade', { ...PODER, alvo: 'Bruno' }, mestre, ctx);
        const ok = await executarFerramenta('ver_item_da_ficha', { tipo: 'habilidade', nome: 'Bruno', item: 'Golpe' }, mestre, { cartoesDaConversa: ctx.cartoesDaConversa });
        expect(ok.personagem).toBe('Bruno');
        expect(ok.cartao).toBeTruthy();
        const outro = await executarFerramenta('ver_item_da_ficha', { tipo: 'habilidade', nome: 'Mestre', item: 'Golpe' }, mestre, { cartoesDaConversa: ctx.cartoesDaConversa });
        expect(outro.cartao).toBeUndefined();
    });
    it('o item devolvido e um clone (mutar nao altera o cartao)', async () => {
        const ctx = criarContexto();
        await executarFerramenta('propor_habilidade', PODER, estadoBase(), ctx);
        const r = await executarFerramenta('ver_item_da_ficha', { tipo: 'habilidade', item: 'Golpe Trovão' }, estadoBase(), { cartoesDaConversa: ctx.cartoesDaConversa });
        r.item.dadosQtd = 999;
        expect(ctx.propostasDoTurno[0].objeto.dadosQtd).toBe(4);
    });
});
