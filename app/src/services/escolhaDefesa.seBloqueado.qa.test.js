import { describe, it, expect, vi, beforeEach } from 'vitest';
import useStore from '../stores/useStore';
import { abrirPedidoDeDefesa, lerPendentes } from './escolhaDefesa';

vi.mock('./firebase-sync', () => ({ enviarParaFeed: vi.fn(), salvarCamposPersonagem: vi.fn(), salvarFichaSilencioso: vi.fn(), salvarCenarioCompleto: vi.fn() }));
vi.mock('./gatilhosEventos', () => ({ dispararResultadoDoAcerto: vi.fn(() => []) }));

const ficha = (o = {}) => ({ poderes: [], passivas: [], inventario: [], vida: { atual: 10 }, ...o });
const tec = (seBloqueado) => ({ id: 't', nome: 'T', equipado: true, seBloqueado });
const abrir = (fichaAtacante) => abrirPedidoDeDefesa({ feedData: { tipo: 'acerto', ts: 1, nome: 'Heroi', acertoTotal: 10 }, itens: [{ nome: 'Vilao' }], fichaAtacante, poderAtacante: 1 });

beforeEach(() => {
    localStorage.clear(); vi.clearAllMocks();
    useStore.setState({ mesaId: 'm', meuNome: 'Heroi', fichaDono: 'Heroi', isMestre: false, feedCombate: [], cenario: { ativa: 'default', lista: { default: { escala: 1.5 } } }, minhaFicha: ficha(), personagens: { Vilao: ficha() } });
});

describe('o pedido guarda seBloqueado', () => {
    it('guarda normalizado', () => {
        expect(abrir(ficha({ ataquesElementais: [tec({ dano: '50' })] }))).toBe(true);
        expect(lerPendentes()[0].seBloqueado).toEqual({ dano: 50, efeitos: 'reduzidos' });
    });
    it.each([undefined, { dano: 0 }, 'x'])('sem valor valido (%o) o campo nao existe', (v) => {
        abrir(ficha({ ataquesElementais: [tec(v)] }));
        expect('seBloqueado' in lerPendentes()[0]).toBe(false);
    });
    it('atacante sem ficha', () => {
        abrir(null);
        expect('seBloqueado' in lerPendentes()[0]).toBe(false);
    });
});
