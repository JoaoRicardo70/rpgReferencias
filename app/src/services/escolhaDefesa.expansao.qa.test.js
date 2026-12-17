import { describe, it, expect, vi, beforeEach } from 'vitest';
import useStore from '../stores/useStore';
import { abrirPedidoDeDefesa, lerPendentes } from './escolhaDefesa';

vi.mock('./firebase-sync', () => ({ enviarParaFeed: vi.fn(), salvarFichaSilencioso: vi.fn() }));
vi.mock('./gatilhosEventos', () => ({ dispararResultadoDoAcerto: vi.fn(() => []) }));

const ficha = (x, y, extra = {}) => ({ poderes: [], passivas: [], inventario: [], posicoes: { c1: { x, y } }, ...extra });
const expansao = (extra = {}) => ({ id: 'e1', nome: 'Dominio', categoria: 'expansao', ativa: true, expansaoAtiva: { cenaId: 'c1', x: 5, y: 5, z: 0, raio: 3, em: 1, atingidos: [] }, ...extra });
const feedData = () => ({ tipo: 'acerto', ts: 1000, nome: 'Atacante', acertoTotal: 20, naturalD20: 10, alvosArea: [] });

function abrir(atacante, defensor) {
    useStore.setState({ mesaId: 'mesa-teste', meuNome: 'Atacante', fichaDono: 'Atacante', isMestre: false, minhaFicha: atacante, personagens: { Defensor: defensor }, cenario: { ativa: 'c1' } });
    return abrirPedidoDeDefesa({ feedData: feedData(), itens: [{ nome: 'Defensor', alvoId: 'pj:Defensor' }], fichaAtacante: atacante, poderAtacante: null });
}

beforeEach(() => { localStorage.clear(); vi.clearAllMocks(); });

describe('abrirPedidoDeDefesa com Expansao de Dominio', () => {
    it('alvo dentro da Expansao aberta: automatico em TODAS as defesas', () => {
        expect(abrir(ficha(5, 5, { poderes: [expansao()] }), ficha(6, 6))).toBe(true);
        const [p] = lerPendentes();
        expect(p.alvos[0].automatico).toEqual({ evasiva: true, resistencia: true });
    });
    it('alvo fora da area: nada automatico', () => {
        abrir(ficha(5, 5, { poderes: [expansao()] }), ficha(30, 30));
        expect(lerPendentes()[0].alvos[0].automatico).toEqual({ evasiva: false, resistencia: false });
    });
    it('sem Expansao aberta (so ligada) nao garante', () => {
        const x = expansao(); delete x.expansaoAtiva;
        abrir(ficha(5, 5, { poderes: [x] }), ficha(6, 6));
        expect(lerPendentes()[0].alvos[0].automatico).toEqual({ evasiva: false, resistencia: false });
    });
    it('Expansao desligada nao garante', () => {
        abrir(ficha(5, 5, { poderes: [expansao({ ativa: false })] }), ficha(6, 6));
        expect(lerPendentes()[0].alvos[0].automatico).toEqual({ evasiva: false, resistencia: false });
    });
    it('Expansao de outro (defensor) nao beneficia o atacante', () => {
        abrir(ficha(5, 5), ficha(6, 6, { poderes: [expansao()] }));
        expect(lerPendentes()[0].alvos[0].automatico).toEqual({ evasiva: false, resistencia: false });
    });
});
