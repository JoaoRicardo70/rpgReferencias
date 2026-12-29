// @vitest-environment node
import { describe, it, expect, vi, afterEach } from 'vitest';
import { montarHabilidadesDoGolpe, custoDoGolpe } from './configGolpe';
import { calcularDano } from './engine.js';
import { energiasDeclaradas } from './energiasDaFicha';
import { aplicarConfigNaTecnica } from './opcoesGolpe';

// QA — ⇄ A energia da Técnica chega ao golpe pela regra (core/energiaTecnica.js): flexível = escolha real, Kekkei = fixa.
// Antes, 'flexivel' chegava ao calcularDano como chave de energia e o golpe não cobrava nada.

afterEach(() => { vi.restoreAllMocks(); });

const vital = (base, atual) => ({ base, nome: 'v', atual, mBase: 1, mGeral: 1, mFormas: 1, mAbsoluto: 1, mUnico: '1.0', reducaoCusto: 0, regeneracao: 0 });
function fichaBase(extra = {}) {
    return {
        forca: vital(100), destreza: vital(80), inteligencia: vital(100), vida: vital(1000), corpo: vital(500),
        mana: vital(1000, 1e9), aura: vital(1000, 1e9), chakra: vital(1000, 1e9),
        dano: { base: 0, mBase: 1, mGeral: 1, mFormas: 1, mAbsoluto: 1, mPotencial: 1, mUnico: '1.0' },
        poderes: [], inventario: [], ataquesElementais: [], bio: {}, combate: {}, hierarquia: {}, ...extra
    };
}
const tecnica = (extra = {}) => ({ id: 'm1', nome: 'Bola', equipado: true, elemento: 'Fogo', energiaCombustao: 'flexivel', custoValor: 5, dadosExtraQtd: 1, dadosExtraFaces: 6, ...extra });
const habs = (ficha, magias, skillCfg = {}) => montarHabilidadesDoGolpe({ ficha, magias, skillCfg });
const golpe = (ficha, magias, skillCfg) => calcularDano({
    minhaFicha: ficha, configArma: { statusUsados: ['forca'], energiaCombustao: 'mana', percEnergia: 0 }, configHabilidades: habs(ficha, magias, skillCfg), itensEquipados: []
});

describe('montarHabilidadesDoGolpe — energia da Técnica', () => {
    it('flexível sem escolha: energia real (mana), nunca "flexivel"', () => {
        const [h] = habs(fichaBase(), [tecnica()]);
        expect(h.energiaCombustao).toBe('mana');
    });
    it('flexível: a escolha do golpe (skillCfg) vence a gravada', () => {
        const [h] = habs(fichaBase(), [tecnica({ energiaEscolhida: 'chakra' })], { m1: { energiaCombustao: 'aura' } });
        expect(h.energiaCombustao).toBe('aura');
    });
    it('flexível: sem skillCfg usa a energiaEscolhida gravada', () => {
        expect(habs(fichaBase(), [tecnica({ energiaEscolhida: 'chakra' })])[0].energiaCombustao).toBe('chakra');
    });
    it('flexível: skillCfg "flexivel" (vindo do salvo antigo) não vira energia', () => {
        expect(habs(fichaBase(), [tecnica({ energiaEscolhida: 'aura' })], { m1: { energiaCombustao: 'flexivel' } })[0].energiaCombustao).toBe('aura');
    });
    it('flexível sem Mana na ficha: a primeira que a ficha tem', () => {
        const f = fichaBase(); delete f.mana;
        expect(habs(f, [tecnica()])[0].energiaCombustao).toBe('aura');
    });
    it('Kekkei ignora a energia do skillCfg', () => {
        const [h] = habs(fichaBase(), [tecnica({ elemento: 'Elemento Madeira', energiaCombustao: 'chakra' })], { m1: { energiaCombustao: 'mana' } });
        expect(h.energiaCombustao).toBe('chakra');
    });
    it('Kekkei gravada como flexivel: Chakra', () => {
        expect(habs(fichaBase(), [tecnica({ elemento: 'Elemento Veneno' })], { m1: { energiaCombustao: 'aura' } })[0].energiaCombustao).toBe('chakra');
    });
    it('demais categorias: a escolha do skillCfg ainda vale', () => {
        expect(habs(fichaBase(), [tecnica({ elemento: 'Ki', energiaCombustao: 'aura' })], { m1: { energiaCombustao: 'chakra' } })[0].energiaCombustao).toBe('chakra');
        expect(habs(fichaBase(), [tecnica({ elemento: 'Ki', energiaCombustao: 'aura' })])[0].energiaCombustao).toBe('aura');
    });
});

describe('calcularDano — a técnica flexível agora cobra a energia escolhida', () => {
    it('flexível com custo > 0 drena Mana (padrão)', () => {
        const r = golpe(fichaBase(), [tecnica()]);
        expect(r.erro).toBeUndefined();
        expect(r.drenos).toHaveLength(1);
        expect(r.drenos[0].key).toBe('mana');
        expect(r.drenos[0].valor).toBeGreaterThan(0);
        expect(r.drenos.some(d => d.key === 'flexivel')).toBe(false);
    });
    it('flexível com escolha Aura drena Aura', () => {
        const r = golpe(fichaBase(), [tecnica()], { m1: { energiaCombustao: 'aura' } });
        expect(r.drenos.map(d => d.key)).toEqual(['aura']);
        expect(r.drenos[0].valor).toBeGreaterThan(0);
    });
    it('flexível com energiaEscolhida Chakra gravada drena Chakra', () => {
        const r = golpe(fichaBase(), [tecnica({ energiaEscolhida: 'chakra' })]);
        expect(r.drenos.map(d => d.key)).toEqual(['chakra']);
    });
    it('o dreno é o mesmo de uma técnica gravada direto em Mana (mesma conta)', () => {
        const flex = golpe(fichaBase(), [tecnica()]).drenos[0].valor;
        const fixa = golpe(fichaBase(), [tecnica({ elemento: 'Ki', energiaCombustao: 'mana', custoValor: 5 })]).drenos;
        expect(fixa[0].key).toBe('mana');
        expect(flex).toBe(fixa[0].valor);
    });
    it('Kekkei: drena a gravada mesmo com outra energia no skillCfg', () => {
        const r = golpe(fichaBase(), [tecnica({ elemento: 'Elemento Madeira', energiaCombustao: 'chakra', custoValor: 25 })], { m1: { energiaCombustao: 'mana' } });
        expect(r.drenos.map(d => d.key)).toEqual(['chakra']);
    });
    it('flexível com escolha Livre não drena (Livre não é energia da ficha)', () => {
        const r = golpe(fichaBase(), [tecnica()], { m1: { energiaCombustao: 'livre' } });
        expect(r.drenos).toEqual([]);
    });
});

describe('custoDoGolpe — técnica usa a regra; não-técnica segue igual', () => {
    const tec = tecnica({ custoValor: 5, custoValorMax: 10 });
    it('flexível: "flexivel" não é energia (antes caía no min); agora paga o % escolhido da Mana', () => {
        const r = custoDoGolpe(fichaBase(), tec, { percCusto: 8 }, { tecnica: true });
        expect(r.extra).toBe(3);
        expect(r.pago).toBe(3);
    });
    it('sem tecnica:true, a energia "flexivel" da fonte continua sem cobrar extra (comportamento das Habilidades)', () => {
        expect(custoDoGolpe(fichaBase(), tec, { percCusto: 8 }).extra).toBe(0);
    });
});
