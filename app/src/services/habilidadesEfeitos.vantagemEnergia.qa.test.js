import { describe, it, expect, vi, beforeEach } from 'vitest';
import useStore from '../stores/useStore';
import { aplicarEfeitosDaHabilidade } from './habilidadesEfeitos';
import { normalizarHabilidade } from '../core/habilidadesPoder';

// QA - Habilidade de uso direto x vantagem entre energias.
vi.mock('../core/disputaPoder', async (o) => ({ ...(await o()), calcularDisputaPoder: vi.fn(() => ({ ativa: false })), aplicarDisputaAoDano: vi.fn((d) => d) }));
vi.mock('./firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(), enviarParaFeed: vi.fn(), salvarCenarioCompleto: vi.fn(), salvarCamposPersonagem: vi.fn(),
    aplicarFadigaDireta: vi.fn(), aplicarElementoDireto: vi.fn(), aplicarElementoNivelDireto: vi.fn(), aplicarDanoDireto: vi.fn(),
}));

const stat = (atual) => ({ base: 100000000, atual, mBase: 1, mGeral: 1, mFormas: 1, mAbsoluto: 1, mUnico: '1.0' });
const forma = (e) => ({ id: e, nome: 'Manto', ativa: true, custoPorTurno: { energia: e, valor: 5, modo: 'fixo' } });
const ficha = (extra = {}) => ({ vida: stat(5000000), mana: stat(100000), poderes: [], inventario: [], passivas: [], combate: {}, ...extra });
const usar = (custo, { minha = ficha(), poder = { id: 'p', nome: 'Arsenal' }, alvo = 'mana' } = {}) => {
    useStore.setState({ meuNome: 'Heroi', isMestre: true, minhaFicha: minha, personagens: { Heroi: minha, Goblin: ficha({ isNPC: true, poderes: [forma(alvo)] }) }, cenario: {} });
    const hab = normalizarHabilidade({ id: 'h', nome: 'Rajada', tipo: 'acao', dano: { valor: '1000' }, ...(custo ? { custo: { energia: custo, valor: 10, modo: 'fixo' } } : {}) });
    const r = aplicarEfeitosDaHabilidade({ hab, poder, alvos: ['Goblin'], usuario: { nome: 'Heroi', souEuMesmo: true, updateFicha: vi.fn(), salvar: vi.fn() } });
    const texto = r.textos.join(' | ');
    const mestre = r.textosMestre.join(' | ');
    return { texto, mestre, avisos: r.avisosEnergia, dano: Number(((texto.match(/sofreu (\d+) de dano/) || mestre.match(/Goblin: (\d+)/)) || [])[1]) };
};
const esconderAura = [{ nome: 'Ocultar', efeitos: [{ atributo: 'esconder_aura', propriedade: 'base', valor: 1 }] }];

beforeEach(() => vi.clearAllMocks());

describe('Habilidade x energia do alvo', () => {
    it('custo de Aura contra Mana: +25%, sem dizer as energias', () => {
        const r = usar('aura');
        expect(r.dano).toBe(1250);
        expect(r.texto).toContain('Goblin sofreu o golpe');
        expect(r.texto).not.toMatch(/energia|aura|1250/i);
        expect(r.mestre).toContain('Vantagem de energia: Aura contra Mana');
        expect(r.avisos).toEqual([{ texto: 'Goblin: Vantagem de energia: Aura contra Mana (+25%)' }]);
    });
    it('Chakra -25%; sem custo neutro', () => {
        expect(usar('chakra').dano).toBe(750);
        expect(usar(null).dano).toBe(1000);
    });
    it('sem custo próprio vale a energia do Poder', () => {
        expect(usar(null, { poder: { id: 'p', nome: 'Arsenal', custoPercentual: 10, energiaCombustao: 'aura' } }).dano).toBe(1250);
    });
    it('esconder_aura: conta e não cita', () => {
        const r = usar('aura', { minha: ficha({ passivas: esconderAura }) });
        expect(r.dano).toBe(1250);
        expect(r.texto).not.toMatch(/aura/i);
        expect(r.avisos[0].oculta).toBe(true);
    });
    it('Poder Elemental inato (gasta as três energias) é neutro, como no Ataque e na energia do alvo', () => {
        const poder = { id: 'p', nome: 'Ciclone', vertente: 'Elemental', custoPercentual: 10 };
        expect(usar(null, { poder, alvo: 'chakra' }).dano).toBe(1000);
    });
});
