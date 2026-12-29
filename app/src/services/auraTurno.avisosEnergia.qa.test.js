import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('./firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(), enviarParaFeed: vi.fn(), salvarCenarioCompleto: vi.fn(),
    aplicarFadigaDireta: vi.fn(), aplicarElementoDireto: vi.fn(), aplicarElementoNivelDireto: vi.fn(),
    aplicarDanoDireto: vi.fn(), salvarCamposPersonagem: vi.fn(),
}));
vi.mock('./empurrao', async (original) => ({ ...(await original()), pedirEmpurrao: vi.fn(() => []) }));

import useStore from '../stores/useStore';
import * as sync from './firebase-sync';
import { aplicarAurasNoTurno } from './auraTurno';

// QA - a aura por turno repassa avisosEnergia ao Feed, fora do texto público.
const stat = (atual) => ({ base: 100000000, mBase: 1, mGeral: 1, mFormas: 1, mAbsoluto: 1, mUnico: '1.0', atual, regeneracao: 0 });
const pos = (x) => ({ x, y: 0, z: 0, cenaId: 'c1' });
const ficha = (extra = {}) => ({ vida: stat(100000000), mana: stat(1000), aura: stat(1000), chakra: stat(1000), corpo: stat(1000), poderes: [], inventario: [], passivas: [], combate: {}, iniciativa: 0, ...extra });

const rodar = (energia) => {
    const poder = { id: 'a1', nome: 'Anel', ativa: true, custoPorTurno: { energia, valor: 5, modo: 'fixo' }, auraTurno: { raio: 3, alvos: 'inimigos', efeitos: { dano: { valor: '1000' } } } };
    const minha = ficha({ posicao: pos(0), poderes: [poder] });
    const vilao = ficha({ isNPC: true, posicao: pos(1), poderes: [{ id: 'm', nome: 'Manto', ativa: true, custoPorTurno: { energia: 'mana', valor: 5, modo: 'fixo' } }] });
    useStore.setState({ meuNome: 'Heroi', isMestre: false, minhaFicha: minha, personagens: { Heroi: minha, Vilao: vilao }, cenario: { ativa: 'c1', lista: { c1: { escala: 1.5 } } }, divisorPoderMesa: undefined });
    aplicarAurasNoTurno('Vilao', 'c1');
    return sync.enviarParaFeed.mock.calls[0][0];
};
beforeEach(() => { vi.clearAllMocks(); window.confirm = vi.fn(() => true); });
afterEach(() => useStore.setState({ personagens: {}, cenario: {}, meuNome: '' }));

describe('aura e energia', () => {
    it('Aura contra Mana: aviso à parte; texto público sem energia nem número', () => {
        const f = rodar('aura');
        expect(f.avisosEnergia).toEqual([{ texto: 'Vilao: Vantagem de energia: Aura contra Mana (+25%)' }]);
        expect(f.texto).toContain('sofreu o golpe');
        expect(f.texto).not.toMatch(/energia|mana|1250/i);
        expect(f.textoMestre).toContain('1250');
    });
    it('mesma energia: sem o campo', () => {
        const f = rodar('mana');
        expect(f).not.toHaveProperty('avisosEnergia');
        expect(`${f.texto} ${f.textoMestre || ''}`).toMatch(/1000/);
    });
});
