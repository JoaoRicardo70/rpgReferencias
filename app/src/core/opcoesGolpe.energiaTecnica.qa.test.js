// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { aplicarConfigNaTecnica } from './opcoesGolpe';

// QA — ⇄ aplicarConfigNaTecnica (atalho ⚙️ do Mapa) grava a energia pela regra (core/energiaTecnica.js):
// flexível = energiaEscolhida, Kekkei = não muda, demais = troca a gravada.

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

describe('aplicarConfigNaTecnica — energia', () => {
    it('flexível: grava energiaEscolhida e mantém a marca', () => {
        const t = tecnica();
        expect(aplicarConfigNaTecnica(fichaBase(), t, { energiaCombustao: 'aura' })).not.toBe(false);
        expect(t).toMatchObject({ energiaCombustao: 'flexivel', energiaEscolhida: 'aura' });
    });
    it('flexível gravada como fixa (legado): vira flexivel com a escolha', () => {
        const t = tecnica({ energiaCombustao: 'mana' });
        aplicarConfigNaTecnica(fichaBase(), t, { energiaCombustao: 'chakra' });
        expect(t).toMatchObject({ energiaCombustao: 'flexivel', energiaEscolhida: 'chakra' });
    });
    it('Kekkei: a energia não muda', () => {
        const t = tecnica({ elemento: 'Elemento Madeira', energiaCombustao: 'chakra' });
        aplicarConfigNaTecnica(fichaBase(), t, { energiaCombustao: 'mana' });
        expect(t.energiaCombustao).toBe('chakra');
        expect(t).not.toHaveProperty('energiaEscolhida');
    });
    it('demais: troca a energia gravada; inválida é ignorada', () => {
        const t = tecnica({ elemento: 'Ki', energiaCombustao: 'aura' });
        aplicarConfigNaTecnica(fichaBase(), t, { energiaCombustao: 'corpo' });
        expect(t.energiaCombustao).toBe('corpo');
        aplicarConfigNaTecnica(fichaBase(), t, { energiaCombustao: 'pontosVitais' });
        expect(t.energiaCombustao).toBe('corpo');
        const f = tecnica();
        aplicarConfigNaTecnica(fichaBase(), f, { energiaCombustao: 'livre' }); // 'livre' não é ENERGIAS_GOLPE
        expect(f).not.toHaveProperty('energiaEscolhida');
    });
    it('sem energiaCombustao nas opções não mexe na energia', () => {
        const t = tecnica({ energiaEscolhida: 'aura' });
        aplicarConfigNaTecnica(fichaBase(), t, { percCusto: 5 });
        expect(t).toMatchObject({ energiaCombustao: 'flexivel', energiaEscolhida: 'aura' });
    });
});
