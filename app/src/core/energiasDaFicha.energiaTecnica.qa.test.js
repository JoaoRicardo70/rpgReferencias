// @vitest-environment node
import { describe, it, expect, vi, afterEach } from 'vitest';
import { montarHabilidadesDoGolpe } from './configGolpe';
import { calcularDano } from './engine.js';
import { energiasDeclaradas } from './energiasDaFicha';

// QA — ⇄ A energia da Técnica chega ao golpe pela regra (core/energiaTecnica.js): flexível = escolha real, Kekkei = fixa.
// energiasDeclaradas declara a energia real da técnica flexível (antes declarava 'flexivel').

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

describe('energiasDeclaradas — técnica flexível', () => {
    const ficha = (magias) => fichaBase({ ataquesElementais: magias });
    it('flexível gravada sem escolha: declara mana (antes declarava "flexivel")', () => {
        expect(energiasDeclaradas(ficha([tecnica()]))).toEqual(['mana']);
    });
    it('flexível com energiaEscolhida: declara a escolhida', () => {
        expect(energiasDeclaradas(ficha([tecnica({ energiaEscolhida: 'aura' })]))).toEqual(['aura']);
    });
    it('Kekkei flexivel: chakra; Ki: a gravada', () => {
        expect(energiasDeclaradas(ficha([tecnica({ elemento: 'Elemento Madeira' })]))).toEqual(['chakra']);
        expect(energiasDeclaradas(ficha([tecnica({ elemento: 'Ki', energiaCombustao: 'aura' })]))).toEqual(['aura']);
    });
    it('bate com os drenos do calcularDano', () => {
        const magias = [tecnica({ energiaEscolhida: 'chakra' })];
        const f = ficha(magias);
        expect(energiasDeclaradas(f)).toEqual(golpe(f, magias).drenos.map(d => d.key));
    });
    it('desequipada ou de suporte não declara', () => {
        expect(energiasDeclaradas(ficha([tecnica({ equipado: false }), tecnica({ id: 'm2', tipoMecanica: 'suporte' })]))).toEqual([]);
    });
});

