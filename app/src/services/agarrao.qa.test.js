import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('./firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(), enviarParaFeed: vi.fn(), salvarCenarioCompleto: vi.fn(), salvarCamposPersonagem: vi.fn(), salvarCaminhosDoCenario: vi.fn(),
    aplicarDanoDireto: vi.fn(), aplicarFadigaDireta: vi.fn(), aplicarElementoDireto: vi.fn(), aplicarElementoNivelDireto: vi.fn(),
}));

import useStore from '../stores/useStore';
import * as fb from './firebase-sync';
import { agarrar, soltar, reagarrar, pedirArremessoDoAgarrado } from './agarrao';
import { processarPedido, lerRegistro, reverterArremesso } from './arremesso';
import { agarrePor } from '../core/agarrao';

const barra = (b) => ({ base: b, mBase: 1, mGeral: 1, mFormas: 1, mAbsoluto: 1, mUnico: '1.0', atual: b });
const ficha = (x, y, extra = {}) => ({
    posicao: { x, y, z: 0, cenaId: 'default' }, vida: barra(5000000), mana: barra(1e6), aura: barra(1e6), chakra: barra(1e6), corpo: barra(1e6),
    forca: { base: 1000000 }, constituicao: { base: 1000000 }, divisores: {}, poderes: [], inventario: [], passivas: [], dominios: {}, combate: {}, ...extra,
});
const preso = (x, y, fonte = 'Alice', stacks = 1, extra = {}) => ficha(x, y, { isNPC: true, condicoes: [{ id: 'agarrado', stacks, fonte }], ...extra });
const st = () => useStore.getState();
const porCaminho = (obj, caminho, v) => {
    const partes = caminho.split('/');
    let no = obj;
    partes.slice(0, -1).forEach((k) => { if (!no[k]) no[k] = {}; no = no[k]; });
    if (v === null) delete no[partes.at(-1)]; else no[partes.at(-1)] = v;
};
function montar({ alice = ficha(4, 0), bruno = preso(5, 0), cenario = {}, obstaculos, meuNome = 'Mestre1', minhaFicha = ficha(20, 20) } = {}) {
    useStore.setState({
        meuNome, minhaFicha, mesaId: 'mesa-qa', isMestre: true, registroArremessos: [], personagens: { Alice: alice, Bruno: bruno },
        cenario: { ativa: 'default', lista: { default: { nome: 'Cena', escala: 1.5, ...(obstaculos ? { obstaculos } : {}) } }, ...cenario },
    });
}
const bruno = () => st().personagens.Bruno;
const pedidos = () => Object.values(st().cenario.empurroes || {});
const grip = (f = bruno()) => agarrePor(f, 'Alice');
const pedir = (extra) => pedirArremessoDoAgarrado({ atacante: 'Alice', alvo: 'Bruno', ...extra });
const rolar = (...d20) => {
    const fila = [...d20];
    vi.spyOn(Math, 'random').mockImplementation(() => (fila.length ? (fila.shift() - 1) / 20 + 0.001 : 0.5));
};
const soltarDados = () => { vi.mocked(Math.random).mockRestore(); };

beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    fb.salvarCaminhosDoCenario.mockImplementation((a) => {
        const c = JSON.parse(JSON.stringify(st().cenario || {}));
        Object.entries(a).forEach(([k, v]) => porCaminho(c, k, v));
        useStore.setState({ cenario: c });
        return Promise.resolve(true);
    });
    fb.salvarCamposPersonagem.mockImplementation((nome, campos) => {
        const p = JSON.parse(JSON.stringify(st().personagens[nome]));
        Object.entries(campos).forEach(([k, v]) => porCaminho(p, k, v));
        useStore.setState({ personagens: { ...st().personagens, [nome]: p } });
        return Promise.resolve(true);
    });
});
const mudar = (nome, fn) => { const p = JSON.parse(JSON.stringify(st().personagens[nome])); fn(p); useStore.setState({ personagens: { ...st().personagens, [nome]: p } }); };
beforeEach(() => {
    fb.aplicarDanoDireto.mockImplementation((nome, novo, o) => mudar(nome, p => { p.vida.atual = o ? p.vida.atual + novo - o.base : novo; }));
});
afterEach(() => { vi.restoreAllMocks(); useStore.setState({ personagens: {}, cenario: {}, registroArremessos: [] }); });

describe('agarrar / soltar / reagarrar', () => {
    it('agarrar grava o estado com a fonte; soltar devolve o que havia; reagarrar restaura', () => {
        montar({ bruno: ficha(5, 0) });
        expect(agarrar('Alice', 'Bruno')).toBe(true);
        expect(grip()).toBe(1);
        const antes = soltar('Bruno');
        expect(antes).toEqual({ agarrador: 'Alice', stacks: 1, duracao: null });
        expect(grip()).toBe(0);
        reagarrar('Bruno', antes);
        expect(grip()).toBe(1);
    });
    it('reagarrar preserva stacks e duração e não sobrescreve um agarrão novo', () => {
        montar({ bruno: preso(5, 0, 'Alice', 3, { duracaoEstados: { agarrado: 2 } }) });
        const antes = soltar('Bruno');
        reagarrar('Bruno', antes);
        expect(grip()).toBe(3);
        expect(bruno().duracaoEstados.agarrado).toBe(2);
        montar({ bruno: preso(5, 0, 'Golem') });
        reagarrar('Bruno', { agarrador: 'Alice', stacks: 2, duracao: null });
        expect(agarrePor(bruno(), 'Golem')).toBe(1);
    });
    it('recusa: a si mesmo, sem nome, desconhecido, imune; soltar quem não está preso = null', () => {
        montar({ bruno: ficha(5, 0, { combate: { imunidadeTotal: { turnosRestantes: 1 } } }) });
        expect(agarrar('Alice', 'Alice')).toBe(false);
        expect(agarrar('', 'Alice')).toBe(false);
        expect(agarrar('Alice', 'Orc')).toBe(false);
        expect(agarrar('Alice', 'Bruno')).toBe(false);
        expect(soltar('Alice')).toBeNull();
        expect(soltar('Orc')).toBeNull();
        expect(fb.salvarCamposPersonagem).not.toHaveBeenCalled();
    });
    it('no meu personagem muda a minha ficha', () => {
        montar({ meuNome: 'Carla', minhaFicha: ficha(5, 0) });
        agarrar('Alice', 'Carla');
        expect(agarrePor(st().minhaFicha, 'Alice')).toBe(1);
        expect(fb.salvarFichaSilencioso).toHaveBeenCalled();
        soltar('Carla');
        expect(agarrePor(st().minhaFicha, 'Alice')).toBe(0);
    });
});

describe('pedirArremessoDoAgarrado', () => {
    it('gasta 1 Ação e cria o pedido automático', () => {
        montar();
        expect(pedir({ direcao: 'n' })).toBe('');
        expect(st().personagens.Alice.acoes.padrao.atual).toBe(1);
        expect(pedidos()).toHaveLength(1);
        expect(pedidos()[0]).toMatchObject({ atacante: 'Alice', alvo: 'Bruno', auto: true, agarrao: true, direcao: 'n', casas: 4, fonte: 'Agarrão', cenaId: 'default' });
    });
    it('não duplica nem gasta outra Ação enquanto há um pedido esperando', () => {
        montar();
        pedir();
        expect(pedir()).toMatch(/Já há um arremesso/);
        expect(pedidos()).toHaveLength(1);
        expect(st().personagens.Alice.acoes.padrao.atual).toBe(1);
    });
    it.each([
        ['não agarrado', { bruno: ficha(5, 0) }, /não está mais agarrado/],
        ['preso por outro', { bruno: preso(5, 0, 'Golem') }, /não está mais agarrado/],
        ['alvo fora do Mapa', { bruno: preso(5, 0, 'Alice', 1, { posicao: undefined }) }, /no Mapa/],
        ['atacante fora do Mapa', { alice: ficha(4, 0, { posicao: undefined }) }, /no Mapa/],
        ['imune', { bruno: preso(5, 0, 'Alice', 1, { combate: { imunidadeTotal: { turnosRestantes: 1 } } }) }, /Imunidade/],
        ['sem Ação', { alice: ficha(4, 0, { acoes: { padrao: { max: 2, atual: 0, extra: 0 } } }) }, /não tem Ação/],
    ])('%s: avisa e não faz nada', (_, cfg, msg) => {
        montar(cfg);
        expect(pedir()).toMatch(msg);
        expect(pedidos()).toEqual([]);
        expect(fb.salvarCamposPersonagem).not.toHaveBeenCalled();
    });
});

describe('processarPedido do agarrão', () => {
    const criar = (cfg, extra) => { montar(cfg); pedir(extra); vi.clearAllMocks_ = null; return pedidos()[0]; };
    it('voa, solta, registra o agarre antigo e o Reverter devolve posição e agarre', () => {
        const p = criar();
        rolar(20, 1);
        processarPedido(p);
        soltarDados();
        expect(bruno().posicao.x).toBe(9);
        expect(grip()).toBe(0);
        expect(pedidos()).toEqual([]);
        const e = lerRegistro()[0];
        expect(e).toMatchObject({ motivo: 'agarrao', casas: 4, solto: { stacks: 1, duracao: null } });
        expect(reverterArremesso(e.id)).toBe(true);
        expect(bruno().posicao.x).toBe(5);
        expect(grip()).toBe(1);
    });
    it('resistiu: continua agarrado e o Reverter não se aplica', () => {
        const p = criar();
        rolar(1, 20);
        expect(processarPedido(p).resistiu).toBe(true);
        expect(grip()).toBe(1);
        expect(bruno().posicao.x).toBe(5);
        expect(reverterArremesso(lerRegistro()[0].id)).toBe(false);
    });
    it('agarre desfeito antes de executar: o pedido some sem arremessar', () => {
        const p = criar();
        soltar('Bruno');
        expect(processarPedido(p)).toBeNull();
        expect(pedidos()).toEqual([]);
        expect(bruno().posicao.x).toBe(5);
        expect(lerRegistro()).toEqual([]);
    });
    it('contra o chão: impacto inteiro, no máximo 30%, e o Reverter devolve a Vida', () => {
        const p = criar({ bruno: preso(5, 0, 'Alice', 3) }, { direcao: 'chao' });
        processarPedido(p);
        const e = lerRegistro()[0];
        expect(e.impacto).toBe('Chão');
        expect(e.dano.pct).toBeGreaterThan(0);
        expect(e.dano.pct).toBeLessThanOrEqual(30);
        expect(bruno().vida.atual).toBeLessThan(5000000);
        reverterArremesso(e.id);
        expect(bruno().vida.atual).toBe(5000000);
        expect(grip()).toBe(3);
    });
    it('"para longe" na mesma casa: fica para o Mestre, ainda agarrado', () => {
        const p = criar({ alice: ficha(5, 0) });
        expect(processarPedido(p)).toBeNull();
        expect(pedidos()[0].manual).toBe(true);
        expect(grip()).toBe(1);
    });
    it('alvo jogador agarrado: espera a tentativa e mantém o agarre', () => {
        const p = criar({ bruno: preso(5, 0, 'Alice', 1, { isNPC: false }) });
        expect(processarPedido(p)).toBeNull();
        expect(pedidos()[0].tentativa).toEqual({ estado: 'aguardando' });
        expect(grip()).toBe(1);
        processarPedido(pedidos()[0], { decisao: 'sucesso' });
        expect(grip()).toBe(1);
        expect(pedidos()).toEqual([]);
    });
    it('golpe comum de quem segura também solta quem voa', () => {
        montar({ bruno: preso(5, 0, 'Alice', 3) });
        processarPedido({ id: 'e1', atacante: 'Alice', alvo: 'Bruno', casas: 3, pct: 30, cenaId: 'default', auto: true });
        expect(bruno().posicao.x).toBe(8);
        expect(grip()).toBe(0);
    });
});

describe('pedirArremessoDoAgarrado: quem pode', () => {
    it.each([
        ['longe demais', { bruno: preso(6, 0) }, /longe demais/],
        ['muito acima', { bruno: preso(5, 0, 'Alice', 1, { posicao: { x: 5, y: 0, z: 2, cenaId: 'default' } }) }, /longe demais/],
        ...['paralisado', 'inconsciente', 'atordoado', 'incapacitado'].map(id => [`agarrador ${id}`, { alice: ficha(4, 0, { condicoes: [{ id, stacks: 1 }] }) }, /não consegue agir/]),
    ])('%s: avisa e não gasta Ação', (_, cfg, msg) => {
        montar(cfg);
        expect(pedir()).toMatch(msg);
        expect(pedidos()).toEqual([]);
        expect(fb.salvarCamposPersonagem).not.toHaveBeenCalled();
    });
    it('na diagonal e uma escala acima ainda alcança', () => {
        montar({ bruno: preso(5, 1, 'Alice', 1, { posicao: { x: 5, y: 1, z: 1.5, cenaId: 'default' } }) });
        expect(pedir()).toBe('');
    });
    it('PvP: jogador não arremessa jogador fora de combate', () => {
        montar({ bruno: preso(5, 0, 'Alice', 1, { isNPC: false }) });
        useStore.setState({ isMestre: false });
        expect(pedir()).not.toBe('');
        expect(pedidos()).toEqual([]);
    });
    it('agarrar de novo não afrouxa um agarre firme', () => {
        montar({ bruno: preso(5, 0, 'Alice', 3) });
        expect(agarrar('Alice', 'Bruno')).toBe(true);
        expect(grip()).toBe(3);
    });
});
