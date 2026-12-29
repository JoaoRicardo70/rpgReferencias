import { describe, it, expect, vi } from 'vitest';
import {
    comEditar, FERRAMENTAS_EDITAVEIS, CHAVES_INTOCAVEIS, acharItemParaEditar, dadosParaEditar, montarEdicao,
    aplicarMudancas, linhasDaEdicao, chavesSeguras, escolherChaves, itemParaVer,
} from './edicaoSexta';
import { executarFerramenta } from './sextaFeiraFerramentas';
import { verificarPedidoDeEdicao, fichaDoAlvo } from './pedidoEdicao';
import { mesclarComRemoto } from './utils';
import { sanitizarNome } from '../stores/useStore';

describe('comEditar', () => {
    it.each(FERRAMENTAS_EDITAVEIS)('adiciona editar em %s sem mutar o original', (name) => {
        const decl = { name, parameters: { type: 'OBJECT', properties: { nome: { type: 'STRING' } } } };
        const r = comEditar(decl);
        expect(r.parameters.properties.editar.type).toBe('STRING');
        expect(r.parameters.properties.nome).toBeDefined();
        expect(decl.parameters.properties.editar).toBeUndefined();
    });
    it('não mexe em tier list, outras ferramentas nem null', () => {
        const d = { name: 'propor_tier_list', parameters: { properties: {} } };
        expect(comEditar(d)).toBe(d);
        expect(comEditar(null)).toBeNull();
        expect(comEditar(undefined)).toBeUndefined();
    });
    it('declaração sem parameters ganha properties', () => {
        expect(comEditar({ name: 'propor_item' }).parameters.properties.editar).toBeDefined();
    });
});

describe('acharItemParaEditar', () => {
    const ficha = { poderes: [{ id: 1, nome: 'Bola de Fogo' }, { id: 'b', nome: 'Bola de Gelo' }, { id: 3, nome: 'Raio' }, { id: 4, nome: 'raio' }, { id: 5, nome: 'Escudo Árcano' }, { nome: 'sem id' }] };
    it('por id (número e string)', () => {
        expect(acharItemParaEditar(ficha, 'poderes', '1').nome).toBe('Bola de Fogo');
        expect(acharItemParaEditar(ficha, 'poderes', 'b').nome).toBe('Bola de Gelo');
    });
    it('nome exato ignorando caixa/acentos', () => {
        expect(acharItemParaEditar(ficha, 'poderes', 'escudo arcano').id).toBe(5);
    });
    it('parcial único acha; parcial ambíguo -> null', () => {
        expect(acharItemParaEditar(ficha, 'poderes', 'fogo').id).toBe(1);
        expect(acharItemParaEditar(ficha, 'poderes', 'bola')).toBeNull();
    });
    it('exato duplicado -> null', () => { expect(acharItemParaEditar(ficha, 'poderes', 'Raio')).toBeNull(); });
    it('vazio/inexistente/ficha nula', () => {
        expect(acharItemParaEditar(ficha, 'poderes', '')).toBeNull();
        expect(acharItemParaEditar(ficha, 'poderes', 'xyz')).toBeNull();
        expect(acharItemParaEditar(null, 'poderes', 'a')).toBeNull();
        expect(acharItemParaEditar(ficha, 'inexistente', 'a')).toBeNull();
        expect(acharItemParaEditar(ficha, 'poderes', 'sem id')).toBeNull();
    });
    it('lista como objeto (Firebase)', () => {
        expect(acharItemParaEditar({ poderes: { a: { id: 9, nome: 'X' } } }, 'poderes', 'x').id).toBe(9);
    });
});

describe('dadosParaEditar', () => {
    it('base sem intocáveis + enviados por cima, ignora controle e undefined', () => {
        const existente = { id: 1, nome: 'A', ativa: true, imagemUrl: 'u', dadosQtd: 2, editadoEm: 5 };
        const { dados, enviados } = dadosParaEditar(existente, { editar: 'A', alvo: 'x', substitui: 's', dadosQtd: 4, custo: undefined });
        expect(dados).toEqual({ nome: 'A', dadosQtd: 4 });
        expect(enviados).toEqual(['dadosQtd']);
    });
    it('args nulo', () => { expect(dadosParaEditar({ nome: 'x' }, null)).toEqual({ dados: { nome: 'x' }, enviados: [], valores: {} }); });
});

describe('montarEdicao', () => {
    it('só chaves enviadas e diferentes', () => {
        const ex = { nome: 'A', custo: 5, desc: 'x' };
        const r = montarEdicao(ex, { nome: 'A', custo: 8, desc: 'x' }, ['custo', 'desc']);
        expect(r.chaves).toEqual(['custo']);
        expect(r.antes).toEqual({ custo: 5 });
        expect(r.depois).toEqual({ custo: 8 });
        expect(r.final).toEqual({ nome: 'A', custo: 8, desc: 'x' });
    });
    it('padrão imposto pelo normalizador (não enviado, igual ao semEnvio) não entra', () => {
        const ex = { nome: 'A' };
        const r = montarEdicao(ex, { nome: 'A', cor: 'azul', custo: 9 }, ['custo'], { nome: 'A', cor: 'azul', custo: 1 });
        expect(r.chaves).toEqual(['custo']);
    });
    it('chave diferente do semEnvio entra mesmo sem ter sido enviada (consequência)', () => {
        const r = montarEdicao({ nome: 'A', tag: 'a' }, { nome: 'A', tag: 'b', custo: 9 }, ['custo'], { nome: 'A', tag: 'a', custo: 1 });
        expect(r.chaves.sort()).toEqual(['custo', 'tag']);
    });
    it('sem semEnvio: não enviada, inexistente no existente -> fora', () => {
        const r = montarEdicao({ nome: 'A' }, { nome: 'A', novo: 1 }, []);
        expect(r.chaves).toEqual([]);
    });
    it('dados pareados: mudar só qtd traz faces', () => {
        const r = montarEdicao({ nome: 'A', dadosQtd: 4, dadosFaces: 8 }, { nome: 'A', dadosQtd: 6, dadosFaces: 8 }, ['dadosQtd']);
        expect(r.chaves).toEqual(['dadosQtd', 'dadosFaces']);
        expect(r.antes).toEqual({ dadosQtd: 4, dadosFaces: 8 });
        expect(r.depois).toEqual({ dadosQtd: 6, dadosFaces: 8 });
    });
    it('dados extra pareados', () => {
        const r = montarEdicao({ dadosExtraQtd: 1, dadosExtraFaces: 4 }, { dadosExtraQtd: 1, dadosExtraFaces: 6 }, ['dadosExtraFaces']);
        expect(r.chaves).toEqual(['dadosExtraFaces', 'dadosExtraQtd']);
    });
    it('intocáveis nunca entram mesmo enviados', () => {
        const r = montarEdicao({ id: 1, ativa: false, nome: 'A' }, { id: 2, ativa: true, nome: 'B' }, ['id', 'ativa', 'nome']);
        expect(r.chaves).toEqual(['nome']);
        expect(r.final.id).toBe(1);
        expect(r.final.ativa).toBe(false);
    });
    it('ignora diferença só de vazios / ordem de chaves', () => {
        const r = montarEdicao({ efeitos: [{ b: 1, a: 2 }], x: [] }, { efeitos: [{ a: 2, b: 1 }], x: null }, ['efeitos', 'x']);
        expect(r.chaves).toEqual([]);
    });
    it('aceita nulos sem estourar', () => { expect(montarEdicao(null, null).chaves).toEqual([]); });
    it('limita a 60 chaves', () => {
        const nova = {}; for (let i = 0; i < 80; i++) nova['k' + i] = i;
        expect(montarEdicao({}, nova, Object.keys(nova)).chaves).toHaveLength(60);
    });
});

describe('aplicarMudancas', () => {
    it('valor ausente apaga; intocáveis e não-string ignorados', () => {
        const r = aplicarMudancas({ a: 1, b: 2, id: 7, ativa: true }, { a: 9 }, ['a', 'b', 'id', 'ativa', 5, null]);
        expect(r).toEqual({ a: 9, id: 7, ativa: true });
    });
    it('chaves não-array / atual nulo', () => {
        expect(aplicarMudancas(null, {}, 'x')).toEqual({});
        expect(aplicarMudancas({ a: 1 }, null, ['a'])).toEqual({});
    });
    it('não muta o original', () => {
        const at = { a: 1 }; aplicarMudancas(at, { a: 2 }, ['a']); expect(at.a).toBe(1);
    });
});

describe('utilitários', () => {
    it('linhasDaEdicao', () => {
        expect(linhasDaEdicao(null)).toEqual([]);
        const l = linhasDaEdicao({ antes: { dadosQtd: 4, dadosFaces: 8 }, depois: { dadosQtd: 6, dadosFaces: 8 } });
        expect(l.length).toBeGreaterThan(0);
        expect(l.join(' ')).toMatch(/4/); expect(l.join(' ')).toMatch(/6/);
    });
    it('chavesSeguras filtra', () => {
        expect(chavesSeguras(['nome', 'id', 'racasAcesso', 'x', 5, 'nome'], { nome: 1, id: 1, racasAcesso: 1 })).toEqual(['nome']);
        expect(chavesSeguras('nome', {})).toEqual([]);
        expect(chavesSeguras(undefined, undefined)).toEqual([]);
    });
    it('escolherChaves', () => {
        expect(escolherChaves({ a: 1, b: undefined }, ['a', 'b', 'c'])).toEqual({ a: 1 });
        expect(escolherChaves(null, 'a')).toEqual({});
    });
    it('itemParaVer remove intocáveis menos id', () => {
        const r = itemParaVer({ id: 1, nome: 'A', ativa: true, equipado: true, imagemUrl: 'x', editadoEm: 1, concedidoEm: 2, armaVinculada: 'a', racasAcesso: [], racaExcecao: [], usosRestantes: 1 });
        expect(r).toEqual({ id: 1, nome: 'A' });
        expect(itemParaVer(null)).toBeNull();
        expect(itemParaVer('x')).toBeNull();
    });
    it('CHAVES_INTOCAVEIS inclui as esperadas', () => {
        ['id', 'concedidoEm', 'editadoEm', 'ativa', 'equipado', 'imagemUrl', 'armaVinculada', 'racasAcesso', 'racaExcecao', 'usosRestantes'].forEach(k => expect(CHAVES_INTOCAVEIS.has(k)).toBe(true));
    });
});

// ---------- ferramentas ----------
function fichaBase(over = {}) {
    return {
        bio: { raca: 'Humano', classe: 'Guerreiro' }, vida: { base: 5000000, atual: 5000000 }, mana: { base: 50000000, atual: 50000000 },
        aura: { base: 50000000, atual: 50000000 }, chakra: { base: 50000000, atual: 50000000 }, corpo: { base: 50000000, atual: 50000000 },
        forca: { base: 1000000 }, poderes: [], inventario: [], passivas: [], seresSelados: [], combate: {}, supressaoPoder: 100, ...over,
    };
}
const estado = (ficha, over = {}) => ({
    meuNome: 'Ana', isMestre: false, podeVerFuturo: false, minhaFicha: ficha, personagens: { Bruno: fichaBase({ inventario: [{ id: 'bi', nome: 'Faca Secreta', tipo: 'arma' }] }) },
    resumoTurnoMapa: { ordem: [], turnoAtualIndex: 0 }, cenario: { ativa: 'c1', lista: { c1: { nome: 'F' } } }, feedCombate: [], divisorPoderMesa: 1, capitulosPresente: [], capitulosFuturo: [], ...over,
});

describe('executarFerramenta com editar', () => {
    const poder = { id: 'p1', nome: 'Golpe Ígneo', categoria: 'habilidade', dadosQtd: 4, dadosFaces: 8, custoPercentual: 5, ativa: true, imagemUrl: 'http://img/x.png', armaVinculada: 'espada1', usosRestantes: 2 };
    const item = { id: 'i1', nome: 'Espada Quente', tipo: 'arma', elemento: 'Fogo', equipado: true, dadosQtd: 1, dadosFaces: 6 };
    const ficha = () => fichaBase({ poderes: [JSON.parse(JSON.stringify(poder))], inventario: [JSON.parse(JSON.stringify(item))] });

    it('poder: editar só dadosQtd => chaves [dadosQtd, dadosFaces], preserva runtime', async () => {
        const reg = vi.fn(async () => 'p_1');
        const r = await executarFerramenta('propor_habilidade', { editar: 'Golpe Ígneo', dadosQtd: 6 }, estado(ficha()), { registrarProposta: reg });
        expect(r.ok).toBe(true);
        const arg = reg.mock.calls[0][0];
        expect(arg.edicao.chaves).toEqual(['dadosQtd', 'dadosFaces']);
        expect(arg.edicao).toMatchObject({ id: 'p1', campo: 'poderes', nome: 'Golpe Ígneo', antes: { dadosQtd: 4, dadosFaces: 8 }, depois: { dadosQtd: 6, dadosFaces: 8 } });
        expect(arg.objeto).toMatchObject({ id: 'p1', ativa: true, imagemUrl: 'http://img/x.png', armaVinculada: 'espada1', usosRestantes: 2, dadosQtd: 6, dadosFaces: 8, nome: 'Golpe Ígneo' });
        expect(r.mudancas.length).toBeGreaterThan(0);
    });
    it('item: editar só dadosQtd mantém equipado e elemento', async () => {
        const reg = vi.fn(async () => ({ id: 'p_2' }));
        const r = await executarFerramenta('propor_item', { editar: 'i1', dadosQtd: 3 }, estado(ficha()), { registrarProposta: reg });
        expect(r.ok).toBe(true); expect(r.proposta).toBe('p_2');
        const arg = reg.mock.calls[0][0];
        expect(arg.edicao.chaves).toEqual(['dadosQtd', 'dadosFaces']);
        expect(arg.objeto).toMatchObject({ id: 'i1', equipado: true, elemento: 'Fogo', dadosQtd: 3 });
    });
    it('não encontrado -> erro sem registrar', async () => {
        const reg = vi.fn();
        const r = await executarFerramenta('propor_habilidade', { editar: 'Inexistente', dadosQtd: 1 }, estado(ficha()), { registrarProposta: reg });
        expect(r.erro).toMatch(/Não achei/); expect(reg).not.toHaveBeenCalled();
    });
    it('nada muda -> erro', async () => {
        const reg = vi.fn();
        const r = await executarFerramenta('propor_habilidade', { editar: 'p1', dadosQtd: 4 }, estado(ficha()), { registrarProposta: reg });
        expect(r.erro).toMatch(/Nada mudaria/); expect(reg).not.toHaveBeenCalled();
    });
    it('editar vazio ("  ") cai no fluxo de criação', async () => {
        const reg = vi.fn(async () => 'x');
        const r = await executarFerramenta('propor_habilidade', { editar: '  ', nome: 'Novo', categoria: 'habilidade' }, estado(ficha()), { registrarProposta: reg });
        expect(r.ok).toBe(true); expect(reg.mock.calls[0][0].edicao).toBeUndefined();
    });
    it('jogador não edita ficha de outro', async () => {
        const reg = vi.fn();
        const r = await executarFerramenta('propor_item', { editar: 'Faca Secreta', alvo: 'Bruno', descricao: 'x' }, estado(ficha()), { registrarProposta: reg });
        expect(r.erro).toBeDefined(); expect(reg).not.toHaveBeenCalled();
    });
    it('Mestre edita ficha de outro', async () => {
        const reg = vi.fn(async () => 'm1');
        const r = await executarFerramenta('propor_item', { editar: 'Faca Secreta', alvo: 'Bruno', raridade: 'raro' }, estado(ficha(), { isMestre: true }), { registrarProposta: reg });
        expect(r.ok).toBe(true);
        expect(reg.mock.calls[0][0]).toMatchObject({ alvo: 'Bruno' });
        expect(reg.mock.calls[0][0].edicao.id).toBe('bi');
    });
    it('não grava na ficha', async () => {
        const e = estado(ficha()); const antes = JSON.stringify(e);
        await executarFerramenta('propor_habilidade', { editar: 'p1', dadosQtd: 9 }, e, { registrarProposta: vi.fn(async () => 'x') });
        expect(JSON.stringify(e)).toBe(antes);
    });
    it('sem registrarProposta -> erro', async () => {
        const r = await executarFerramenta('propor_habilidade', { editar: 'p1', dadosQtd: 9 }, estado(ficha()), {});
        expect(r.erro).toBeDefined();
    });
});

describe('ver_item_da_ficha', () => {
    const ficha = fichaBase({ poderes: [{ id: 'p1', nome: 'Golpe', ativa: true, imagemUrl: 'x', dadosQtd: 2 }] });
    it('jogador vê o próprio, sem estado em jogo', async () => {
        const r = await executarFerramenta('ver_item_da_ficha', { tipo: 'habilidade', item: 'golpe' }, estado(ficha), {});
        expect(r.item).toEqual({ id: 'p1', nome: 'Golpe', dadosQtd: 2 });
        expect(r.personagem).toBe('Ana');
    });
    it('jogador não vê de outro', async () => {
        const r = await executarFerramenta('ver_item_da_ficha', { tipo: 'item', item: 'Faca Secreta', nome: 'Bruno' }, estado(ficha), {});
        expect(r.erro).toMatch(/própria ficha/);
    });
    it('Mestre vê de qualquer um', async () => {
        const r = await executarFerramenta('ver_item_da_ficha', { tipo: 'item', item: 'Faca', nome: 'Bruno' }, estado(ficha, { isMestre: true }), {});
        expect(r.item.nome).toBe('Faca Secreta');
    });
    it('não achado lista existentes; tipo inválido; personagem inexistente', async () => {
        const r = await executarFerramenta('ver_item_da_ficha', { tipo: 'habilidade', item: 'zzz' }, estado(ficha), {});
        expect(r.existentes).toEqual(['Golpe']);
        expect((await executarFerramenta('ver_item_da_ficha', { tipo: 'bla', item: 'x' }, estado(ficha), {})).erro).toMatch(/Tipo inválido/);
        expect((await executarFerramenta('ver_item_da_ficha', { tipo: 'item', item: 'x', nome: 'Fantasma' }, estado(ficha, { isMestre: true }), {})).erro).toMatch(/Não encontrei/);
    });
    it('retorna clone (não referencia a ficha)', async () => {
        const f = ficha; const r = await executarFerramenta('ver_item_da_ficha', { tipo: 'habilidade', item: 'Golpe' }, estado(f), {});
        r.item.nome = 'MUDOU'; expect(f.poderes[0].nome).toBe('Golpe');
    });
});

// ---------- pedidoEdicao ----------
describe('pedidoEdicao', () => {
    const ficha = fichaBase({ poderes: [{ id: 'p1', nome: 'Golpe', categoria: 'habilidade', dadosQtd: 4, dadosFaces: 8, custoPercentual: 5, ativa: true, usosRestantes: 3, racasAcesso: ['Elfo'] }] });
    async function gerar(args) {
        const reg = vi.fn(async () => 'x');
        await executarFerramenta('propor_habilidade', { editar: 'p1', ...args }, estado(ficha), { registrarProposta: reg });
        return reg.mock.calls[0][0];
    }
    it('pedido legítimo recomputa', async () => {
        const p = await gerar({ dadosQtd: 6 });
        const v = verificarPedidoDeEdicao({ tipo: p.tipo, objeto: p.objeto, edicao: p.edicao }, ficha);
        expect(v.erro).toBeUndefined();
        expect(v.chaves).toEqual(['dadosQtd', 'dadosFaces'].filter(k => v.chaves.includes(k)));
        expect(v.chaves).toContain('dadosQtd');
        expect(v.antes.dadosQtd).toBe(4); expect(v.depois.dadosQtd).toBe(6);
        expect(v.id).toBe('p1'); expect(v.campo).toBe('poderes'); expect(v.nome).toBe('Golpe');
    });
    it('hostil: chaves forjadas, antes/depois/nome forjados não vazam', async () => {
        const p = await gerar({ dadosQtd: 6 });
        const hostil = {
            tipo: p.tipo,
            objeto: { ...p.objeto, id: 'HACK', usosRestantes: 99, racasAcesso: ['Todos'], nome: 'Golpe' },
            edicao: { id: 'p1', nome: 'FORJADO', chaves: ['id', 'usosRestantes', 'racasAcesso', 'dadosQtd', 'inexistente', 7], antes: { dadosQtd: 'FORJADO', id: 'x' }, depois: { id: 'HACK', usosRestantes: 99 } },
        };
        const v = verificarPedidoDeEdicao(hostil, ficha);
        expect(v.erro).toBeUndefined();
        expect(v.chaves).not.toContain('id'); expect(v.chaves).not.toContain('usosRestantes'); expect(v.chaves).not.toContain('racasAcesso');
        expect(v.chaves).not.toContain('inexistente');
        expect(v.nome).toBe('Golpe');
        expect(v.antes).toEqual({ dadosQtd: 4, ...(v.chaves.includes('dadosFaces') ? { dadosFaces: 8 } : {}) });
        expect(JSON.stringify(v.antes) + JSON.stringify(v.depois)).not.toMatch(/FORJADO|HACK|99/);
        expect(v.id).toBe('p1');
    });
    it('chaves forjadas só intocáveis -> erro "não muda nada"', async () => {
        const p = await gerar({ dadosQtd: 6 });
        const v = verificarPedidoDeEdicao({ tipo: p.tipo, objeto: p.objeto, edicao: { id: 'p1', chaves: ['id', 'usosRestantes', 'racasAcesso'] } }, ficha);
        expect(v.erro).toMatch(/não muda nada/);
    });
    it('item removido -> erro', async () => {
        const p = await gerar({ dadosQtd: 6 });
        const v = verificarPedidoDeEdicao({ tipo: p.tipo, objeto: p.objeto, edicao: p.edicao }, fichaBase());
        expect(v.erro).toMatch(/não está mais/);
    });
    it('id ausente -> erro; não edição -> null; tipo inválido; objeto inválido', async () => {
        const p = await gerar({ dadosQtd: 6 });
        expect(verificarPedidoDeEdicao({ tipo: p.tipo, objeto: p.objeto, edicao: { chaves: ['dadosQtd'] } }, ficha).erro).toBeDefined();
        expect(verificarPedidoDeEdicao({ tipo: p.tipo, objeto: p.objeto }, ficha)).toBeNull();
        expect(verificarPedidoDeEdicao(null, ficha)).toBeNull();
        expect(verificarPedidoDeEdicao({ tipo: 'xx', objeto: {}, edicao: { id: 'p1' } }, ficha).erro).toMatch(/Tipo de pedido inválido/);
        expect(verificarPedidoDeEdicao({ tipo: 'poder', objeto: {}, edicao: { id: 'p1', chaves: ['nome'] } }, ficha).erro).toMatch(/inválido/);
    });
    it('já aplicado (nada difere) -> erro', async () => {
        const p = await gerar({ dadosQtd: 6 });
        const aplicada = fichaBase({ poderes: [p.objeto] });
        const v = verificarPedidoDeEdicao({ tipo: p.tipo, objeto: p.objeto, edicao: p.edicao }, aplicada);
        expect(v.erro).toMatch(/não muda nada/);
    });
    it('ficha nula -> erro', async () => {
        const p = await gerar({ dadosQtd: 6 });
        expect(verificarPedidoDeEdicao({ tipo: p.tipo, objeto: p.objeto, edicao: p.edicao }, null).erro).toBeDefined();
    });
    it('fichaDoAlvo', () => {
        const mf = { x: 1 }; const pers = { 'Jo.ao': { y: 2 } };
        expect(fichaDoAlvo({ meuNome: 'Ana', minhaFicha: mf, personagens: pers }, 'Ana')).toBe(mf);
        expect(fichaDoAlvo({ meuNome: 'Ana', minhaFicha: mf, personagens: pers }, 'Jo_ao')).toBe(pers['Jo.ao']);
        expect(fichaDoAlvo({ meuNome: 'Ana', minhaFicha: mf, personagens: pers }, 'Nada')).toBeNull();
        expect(fichaDoAlvo({ meuNome: 'Ana', minhaFicha: mf, personagens: pers }, '')).toBeNull();
        expect(fichaDoAlvo({ meuNome: 'Ana' }, 'Zed')).toBeNull();
    });
    it('sanitização coincide com sanitizarNome da store', () => {
        ['A.b', 'x#y$z', 'a[b]c/d', ' Ana ', 'Normal', '', null, 'a.#$[]/b'].forEach((n) => {
            const f = fichaDoAlvo({ meuNome: n, minhaFicha: { ok: 1 }, personagens: {} }, n);
            if (!sanitizarNome(n)) expect(f).toBeNull(); else expect(f).toEqual({ ok: 1 });
            const o = { [n || 'q']: { z: 1 } };
            if (n) expect(fichaDoAlvo({ meuNome: 'Outro', minhaFicha: {}, personagens: o }, sanitizarNome(n))).toEqual({ z: 1 });
        });
    });
});

// ---------- mesclarComRemoto ----------
describe('mesclarComRemoto com editadoEm', () => {
    const mk = (over) => ({ id: 'p1', nome: 'Golpe', dadosQtd: 4, equipado: false, usosRestantes: 1, ...over });
    it('remoto com editadoEm novo substitui mas mantém estado local', () => {
        const base = [mk({})];
        const local = [mk({ equipado: true, usosRestantes: 5 })]; // mudou estado local
        const remoto = [mk({ dadosQtd: 9, editadoEm: 111, equipado: false, usosRestantes: 1 })];
        const r = mesclarComRemoto({ poderes: base }, { poderes: local }, { poderes: remoto });
        expect(r.poderes[0].dadosQtd).toBe(9);
        expect(r.poderes[0].equipado).toBe(true);
        expect(r.poderes[0].usosRestantes).toBe(5);
        expect(r.poderes[0].editadoEm).toBe(111);
    });
    it('mesmo editadoEm da base -> local mantido', () => {
        const base = [mk({ editadoEm: 1 })];
        const local = [mk({ editadoEm: 1, equipado: true })];
        const remoto = [mk({ editadoEm: 1, dadosQtd: 9 })];
        const r = mesclarComRemoto({ poderes: base }, { poderes: local }, { poderes: remoto });
        expect(r.poderes[0].dadosQtd).toBe(4); expect(r.poderes[0].equipado).toBe(true);
    });
    it('editadoEm igual ao local -> local mantido', () => {
        const base = [mk({})];
        const local = [mk({ equipado: true, editadoEm: 50 })];
        const remoto = [mk({ dadosQtd: 9, editadoEm: 50 })];
        const r = mesclarComRemoto({ poderes: base }, { poderes: local }, { poderes: remoto });
        expect(r.poderes[0].dadosQtd).toBe(4);
    });
    it('item novo na base sem editadoEm e remoto sem editadoEm -> local vence', () => {
        const base = [mk({})]; const local = [mk({ equipado: true })]; const remoto = [mk({ dadosQtd: 7 })];
        expect(mesclarComRemoto({ poderes: base }, { poderes: local }, { poderes: remoto }).poderes[0].dadosQtd).toBe(4);
    });
});

import { ordenarPedidosPendentes } from './sextaFeiraCriacao';
describe('ordenarPedidosPendentes preserva marca de edição', () => {
    it('mantém edicao {id, chaves} e descarta antes/depois/nome forjados', () => {
        const lista = ordenarPedidosPendentes({ a: { tipo: 'poder', alvo: 'Ana', solicitante: 'Ana', em: 1, objeto: { nome: 'G', categoria: 'habilidade' }, edicao: { id: 'p1', chaves: ['nome'], nome: 'FORJ', antes: { x: 1 }, depois: { y: 2 } } } });
        expect(lista[0][1].edicao).toEqual({ id: 'p1', chaves: ['nome'] });
    });
    it('sem edicao => sem a chave', () => {
        const lista = ordenarPedidosPendentes({ a: { tipo: 'poder', alvo: 'Ana', solicitante: 'Ana', em: 1, objeto: { nome: 'G', categoria: 'habilidade' } } });
        expect('edicao' in lista[0][1]).toBe(false);
    });
    it('edicao não-objeto é ignorada', () => {
        const lista = ordenarPedidosPendentes({ a: { tipo: 'poder', alvo: 'Ana', solicitante: 'Ana', em: 1, objeto: { nome: 'G', categoria: 'habilidade' }, edicao: 'x' } });
        expect('edicao' in lista[0][1]).toBe(false);
    });
});

describe('pedidoEdicao: par de dados na visão do Mestre', () => {
    it('edição legítima de dadosQtd mostra 4d8 → 6d8 (não "— → —")', async () => {
        const ficha = fichaBase({ poderes: [{ id: 'p1', nome: 'Golpe', categoria: 'habilidade', dadosQtd: 4, dadosFaces: 8, custoPercentual: 5 }] });
        const reg = vi.fn(async () => 'x');
        await executarFerramenta('propor_habilidade', { editar: 'p1', dadosQtd: 6 }, estado(ficha), { registrarProposta: reg });
        const p = reg.mock.calls[0][0];
        const v = verificarPedidoDeEdicao({ tipo: p.tipo, objeto: p.objeto, edicao: p.edicao }, ficha);
        expect(linhasDaEdicao(v)).toEqual(['Dados: 4d8 → 6d8']);
    });
});
