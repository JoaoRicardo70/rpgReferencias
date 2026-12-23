import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('./firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(), enviarParaFeed: vi.fn(), salvarCenarioCompleto: vi.fn(),
    aplicarFadigaDireta: vi.fn(), aplicarElementoDireto: vi.fn(), aplicarElementoNivelDireto: vi.fn(),
    aplicarDanoDireto: vi.fn(), salvarCamposPersonagem: vi.fn(),
}));
vi.mock('./empurrao', () => ({ pedirEmpurrao: vi.fn(({ alvos }) => alvos) }));

import useStore from '../stores/useStore';
import { pedirEmpurrao } from './empurrao';
import { aplicarEfeitosDaHabilidade, habilidadeAgride } from './habilidadesEfeitos';
import { normalizarHabilidade } from '../core/habilidadesPoder';

const ficha = (extra = {}) => ({ poderes: [], inventario: [], passivas: [], combate: {}, ...extra });
const hab = (extra = {}) => normalizarHabilidade({ id: 'h1', nome: 'Palma', tipo: 'acao', empurrao: 4, ...extra });
const montar = (personagens = {}, { isMestre = false, minha = ficha() } = {}) => {
    useStore.setState({ meuNome: 'Alice', isMestre, minhaFicha: minha, personagens: { Alice: minha, ...personagens }, cenario: {} });
};
const aplicar = (h, alvos) => aplicarEfeitosDaHabilidade({ hab: h, poder: { id: 'p1' }, alvos, usuario: { nome: 'Alice', souEuMesmo: true, updateFicha: vi.fn(), salvar: vi.fn() } });
const imune = { combate: { imunidadeTotal: { turnosRestantes: 2 } } };
const npc = (extra = {}) => ficha({ isNPC: true, ...extra });

beforeEach(() => vi.clearAllMocks());
afterEach(() => useStore.setState({ personagens: {}, cenario: {}, isMestre: false }));

describe('aplicarEfeitosDaHabilidade - empurrão', () => {
    it('empurrar é agressão', () => expect(habilidadeAgride(hab())).toBe(true));

    it('com o automático desligado, pede o empurrão com atacante, alvos, casas e nome da Habilidade, e avisa no texto', () => {
        montar({ Golem: npc(), Orc: npc() });
        useStore.setState({ cenario: { arremessoManual: true } });
        const r = aplicar(hab({ alvo: 'varios' }), ['Golem', 'Orc']);
        expect(pedirEmpurrao).toHaveBeenCalledTimes(1);
        expect(pedirEmpurrao).toHaveBeenCalledWith({ atacante: 'Alice', alvos: ['Golem', 'Orc'], casas: 4, fonte: 'Palma', dados: expect.any(Object), marcas: [] });
        expect(r.textos.join(' ')).toContain('👊 Golem, Orc: empurrão de 4 casa(s)');
    });
    it('PvP: jogador fora de combate não é empurrado', () => {
        montar({ Bruno: ficha(), Golem: npc() });
        const r = aplicar(hab({ alvo: 'varios' }), ['Bruno', 'Golem']);
        expect(pedirEmpurrao.mock.calls[0][0].alvos).toEqual(['Golem']);
        expect(r.textos.join(' ')).toContain('Bruno: Jogadores só podem atacar');
    });
    it('PvP: em combate o jogador é empurrado', () => {
        montar({ Bruno: ficha({ iniciativa: 5 }) }, { minha: ficha({ iniciativa: 10 }) });
        aplicar(hab(), ['Bruno']);
        expect(pedirEmpurrao.mock.calls[0][0].alvos).toEqual(['Bruno']);
    });
    it('Mestre empurra jogador mesmo fora de combate', () => {
        montar({ Bruno: ficha() }, { isMestre: true });
        aplicar(hab(), ['Bruno']);
        expect(pedirEmpurrao.mock.calls[0][0].alvos).toEqual(['Bruno']);
    });
    it('Imunidade total não é empurrado', () => {
        montar({ Golem: npc(imune), Orc: npc() });
        aplicar(hab({ alvo: 'varios' }), ['Golem', 'Orc']);
        expect(pedirEmpurrao.mock.calls[0][0].alvos).toEqual(['Orc']);
    });
    it('quem usa nunca se empurra e alvo desconhecido é ignorado', () => {
        montar({ Golem: npc() });
        aplicar(hab({ alvo: 'varios' }), ['Alice', 'Golem', 'Ninguem']);
        expect(pedirEmpurrao.mock.calls[0][0].alvos).toEqual(['Golem']);
    });
    it('se ninguém entrou no pedido, não há texto de empurrão', () => {
        montar({ Golem: npc() });
        pedirEmpurrao.mockReturnValueOnce([]);
        expect(aplicar(hab(), ['Golem']).textos.join(' ')).not.toContain('👊');
    });
    it('Habilidade sem empurrão não chama o pedido', () => {
        montar({ Golem: npc() });
        aplicar(hab({ empurrao: 0, estados: [{ id: 'lento' }] }), ['Golem']);
        expect(pedirEmpurrao).not.toHaveBeenCalled();
    });
});
