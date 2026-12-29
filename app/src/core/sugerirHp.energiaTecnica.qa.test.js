// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from 'vitest';

// QA — sugerirHp monta o skillCfg da Técnica com energiaDaTecnica (core/energiaTecnica.js): a flexível entra com energia real.
const chamadas = vi.hoisted(() => []);
vi.mock('./configGolpe', async (importOriginal) => {
    const real = await importOriginal();
    return { ...real, montarHabilidadesDoGolpe: (args) => { chamadas.push(args); return real.montarHabilidadesDoGolpe(args); } };
});

import { simularDanoMedio } from './sugerirHp';

const stat = (base, extra = {}) => ({ base, mBase: 1, mGeral: 1, mFormas: 1, mUnico: '1.0', mAbsoluto: 1, reducaoCusto: 0, regeneracao: 0, ...extra });
const ficha = (extra = {}) => ({
    vida: { ...stat(1000000), atual: 1000000 }, forca: stat(100000), inteligencia: stat(1000),
    mana: { ...stat(10000000), atual: 10000000 }, aura: { ...stat(10000000), atual: 10000000 }, chakra: { ...stat(10000000), atual: 10000000 },
    poderes: [], inventario: [], passivas: [], ataquesElementais: [], combate: {}, dominios: {}, ataqueConfig: {}, ...extra,
});
const tec = (extra = {}) => ({ id: 't1', nome: 'Bola', equipado: true, elemento: 'Fogo', energiaCombustao: 'flexivel', custoValor: 5, dadosExtraQtd: 1, dadosExtraFaces: 1, ...extra });
const simular = (magias) => simularDanoMedio({ atacante: ficha({ ataquesElementais: magias }), nomeNpc: 'Chefe', npc: ficha({ isNPC: true }), divisorPoderMesa: 1, amostras: 1 });
const cfgUsado = () => chamadas.at(-1).skillCfg;

beforeEach(() => { chamadas.length = 0; });

describe('sugerirHp — energia da Técnica no golpe simulado', () => {
    it('flexível sem escolha: mana (nunca "flexivel")', () => {
        const r = simular([tec()]);
        expect(r.erro).toBeUndefined();
        expect(cfgUsado().t1.energiaCombustao).toBe('mana');
    });
    it('flexível com energiaEscolhida: a escolhida', () => {
        simular([tec({ energiaEscolhida: 'aura' })]);
        expect(cfgUsado().t1.energiaCombustao).toBe('aura');
    });
    it('Kekkei: a energia fixa (flexivel gravada → chakra)', () => {
        simular([tec({ elemento: 'Elemento Madeira' })]);
        expect(cfgUsado().t1.energiaCombustao).toBe('chakra');
    });
    it('demais categorias: a gravada', () => {
        simular([tec({ elemento: 'Ki', energiaCombustao: 'aura' })]);
        expect(cfgUsado().t1.energiaCombustao).toBe('aura');
    });
});
