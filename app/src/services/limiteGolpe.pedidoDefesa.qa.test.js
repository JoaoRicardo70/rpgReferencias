import { describe, it, expect, vi, beforeEach } from 'vitest';
import useStore from '../stores/useStore';
import { enviarParaFeed } from './firebase-sync';
import { abrirPedidoDeDefesa, resolverPendentes, lerPendentes } from './escolhaDefesa';
import { resolverPedido } from '../core/escolhaDefesa';

// QA - o pedido de defesa guarda o limite do bonus de Classe e o usa ao resolver.
vi.mock('./firebase-sync', () => ({ enviarParaFeed: vi.fn(), salvarFichaSilencioso: vi.fn(), salvarCamposPersonagem: vi.fn(), salvarCenarioCompleto: vi.fn() }));
vi.mock('./gatilhosEventos', () => ({ dispararResultadoDoAcerto: vi.fn(() => []) }));

const ficha = (over = {}) => ({ poderes: [], passivas: [], inventario: [], ...over });
const assassino = () => ficha({ bio: { classe: 'assassin' }, ocultacaoPoder: 50 });
const LIMITE = { fator: 10, limite: 1.5 };

beforeEach(() => { localStorage.clear(); vi.clearAllMocks(); useStore.setState({ mesaId: 'm', meuNome: 'Heroi', fichaDono: 'Heroi', isMestre: false, minhaFicha: ficha(), personagens: { Goblin: ficha() } }); });

describe('resolverPedido com limitePoder', () => {
    const pendente = (limitePoder) => ({ acertoTotal: 12, poderAtacante: 10000, limitePoder, alvos: [{ nome: 'Goblin', escolher: true }] });
    const def = () => ({ defesa: 20, poderAlvo: 1000 });
    const resolver = (p) => resolverPedido(p, { Goblin: 'evasiva' }, def);
    it('com limite erra (+2), sem limite (pedido antigo) acerta (+10)', () => {
        expect(JSON.stringify(resolver(pendente(LIMITE)))).toContain('"acertou":false');
        expect(JSON.stringify(resolver(pendente(undefined)))).toContain('"acertou":true');
        expect(JSON.stringify(resolver(pendente(null)))).toContain('"acertou":true');
    });
});

describe('abrirPedidoDeDefesa grava o limite do atacante', () => {
    const abrir = (atacante) => abrirPedidoDeDefesa({ feedData: { tipo: 'acerto', ts: 1, nome: 'Heroi', acertoTotal: 12 }, itens: [{ nome: 'Goblin', alvoId: 'pj:Goblin' }], fichaAtacante: atacante, poderAtacante: 10000 });
    it('Assassin ocultado: {fator, limite}; o limite nao vai no Feed do pedido', () => {
        expect(abrir(assassino())).toBe(true);
        expect(lerPendentes()[0].limitePoder).toEqual(LIMITE);
        expect(JSON.stringify(enviarParaFeed.mock.calls[0][0])).not.toContain('limitePoder');
    });
    it('sem Classe: null', () => {
        abrir(ficha());
        expect(lerPendentes()[0].limitePoder).toBeNull();
    });
});
