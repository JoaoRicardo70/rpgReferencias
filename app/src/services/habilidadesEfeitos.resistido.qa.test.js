import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const servidor = vi.hoisted(() => ({ vida: {}, store: null }));
vi.mock('./firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(), enviarParaFeed: vi.fn(), salvarCenarioCompleto: vi.fn(),
    aplicarFadigaDireta: vi.fn(), aplicarElementoDireto: vi.fn(), aplicarElementoNivelDireto: vi.fn(),
    aplicarDanoDireto: vi.fn((nome, novo) => { servidor.vida[nome] = novo; }),
    salvarCamposPersonagem: vi.fn((nome, campos) => {
        const ficha = JSON.parse(JSON.stringify(servidor.store.getState().personagens[nome]));
        Object.entries(campos).forEach(([caminho, valor]) => {
            const partes = caminho.split('/');
            const ultima = partes.pop();
            const no = partes.reduce((o, k) => { if (!o[k]) o[k] = {}; return o[k]; }, ficha);
            if (valor === null) delete no[ultima]; else no[ultima] = JSON.parse(JSON.stringify(valor));
        });
        servidor.store.setState(s => ({ personagens: { ...s.personagens, [nome]: ficha } }));
    }),
}));

import useStore from '../stores/useStore';
import { aplicarEfeitosDaHabilidade } from './habilidadesEfeitos';
import { normalizarHabilidade } from '../core/habilidadesPoder';
import { FATOR_EXIBICAO_VITAIS } from '../core/vitals';
import { registrarEstadosDaMesa } from '../core/condicoes';

const F = FATOR_EXIBICAO_VITAIS;
const vital = (atual, base = 100000000) => ({ base, mBase: 1, mGeral: 1, mFormas: 1, mAbsoluto: 1, mUnico: '1.0', atual, regeneracao: 0 });
const atr = (base) => ({ base, mBase: 1, mGeral: 1, mFormas: 1, mAbsoluto: 1, mUnico: '1.0' });
const nova = (forca, extra = {}) => ({
    vida: vital(5000 * F), mana: vital(100 * F), aura: vital(100 * F), chakra: vital(100 * F), corpo: vital(100 * F),
    forca: atr(forca), poderes: [], inventario: [], passivas: [], combate: {}, ...extra,
});
const poder = { id: 'p1', nome: 'Arsenal' };
const hab = (extra) => normalizarHabilidade({ id: 'h1', nome: 'Rajada', tipo: 'acao', ...extra });
const montar = ({ minha, personagens }) => {
    useStore.setState({ meuNome: 'Heroi', isMestre: false, minhaFicha: minha, personagens: { Heroi: minha, ...personagens }, cenario: { ativa: 'cena1' }, divisorPoderMesa: undefined });
    Object.entries(personagens).forEach(([n, f]) => { servidor.vida[n] = f.vida.atual; });
};
const p = (n) => useStore.getState().personagens[n];
const comoEu = () => ({ nome: 'Heroi', souEuMesmo: true, updateFicha: useStore.getState().updateFicha, salvar: vi.fn() });
const temLento = (n) => (p(n).condicoes || []).some(c => c.id === 'lento');
const resistido = (extra = {}) => hab({ estados: [{ id: 'lento', stacks: 1, teste: { atributo: 'forca', contra: 'forca' } }], ...extra });
// d20 = floor(r*20)+1
const dado = (n) => (n - 1) / 20 + 0.001;

beforeEach(() => { vi.clearAllMocks(); servidor.vida = {}; servidor.store = useStore; window.confirm = vi.fn(() => true); window.prompt = vi.fn(() => null); });
afterEach(() => { vi.restoreAllMocks(); registrarEstadosDaMesa({}); useStore.setState({ personagens: {}, cenario: {}, isMestre: false }); });

describe('habilidadesEfeitos: estado com teste resistido', () => {
    it('quem usa rola UMA vez: mesma CD para todos os alvos', () => {
        montar({ minha: nova(30), personagens: { Vilao1: nova(10, { isNPC: true }), Vilao2: nova(90, { isNPC: true }) } });
        const rnd = vi.spyOn(Math, 'random');
        // 1ª rolagem = atacante (20 -> CD 50); depois cada alvo rola 10 (Vilao1: 10+10=20 < 50 entra; Vilao2: 10+90=100 >= 50 resiste)
        rnd.mockReturnValueOnce(dado(20)).mockReturnValue(dado(10));
        const r = aplicarEfeitosDaHabilidade({ hab: resistido(), poder, alvos: ['Vilao1', 'Vilao2'], usuario: comoEu() });
        expect(temLento('Vilao1')).toBe(true);
        expect(temLento('Vilao2')).toBe(false);
        const texto = JSON.stringify(r);
        expect(texto).toContain('50 de quem golpeou');
    });
    it('a rolagem do atacante não se repete por alvo (3 alvos = d20 do atacante + 3 dos alvos)', () => {
        montar({ minha: nova(30), personagens: { A: nova(1, { isNPC: true }), B: nova(1, { isNPC: true }), C: nova(1, { isNPC: true }) } });
        const rnd = vi.spyOn(Math, 'random').mockReturnValue(dado(10));
        aplicarEfeitosDaHabilidade({ hab: resistido(), poder, alvos: ['A', 'B', 'C'], usuario: comoEu() });
        const sorteios = rnd.mock.calls.length;
        // referência: o mesmo golpe com CD fixa gasta só os dos alvos
        rnd.mockClear();
        montar({ minha: nova(30), personagens: { A: nova(1, { isNPC: true }), B: nova(1, { isNPC: true }), C: nova(1, { isNPC: true }) } });
        aplicarEfeitosDaHabilidade({ hab: hab({ estados: [{ id: 'lento', stacks: 1, teste: { atributo: 'forca', cd: 50 } }] }), poder, alvos: ['A', 'B', 'C'], usuario: comoEu() });
        expect(sorteios - rnd.mock.calls.length).toBe(1);
    });
    it('empate no golpe de Habilidade é de quem resiste', () => {
        // atacante: 10 + 30 = 40; alvo: 20 + 20 = 40 -> resiste
        montar({ minha: nova(30), personagens: { Vilao1: nova(20, { isNPC: true }) } });
        vi.spyOn(Math, 'random').mockReturnValueOnce(dado(10)).mockReturnValue(dado(20));
        aplicarEfeitosDaHabilidade({ hab: resistido(), poder, alvos: ['Vilao1'], usuario: comoEu() });
        expect(temLento('Vilao1')).toBe(false);
    });
    it('um ponto abaixo do empate o estado entra', () => {
        montar({ minha: nova(30), personagens: { Vilao1: nova(20, { isNPC: true }) } });
        vi.spyOn(Math, 'random').mockReturnValueOnce(dado(10)).mockReturnValue(dado(19));
        aplicarEfeitosDaHabilidade({ hab: resistido(), poder, alvos: ['Vilao1'], usuario: comoEu() });
        expect(temLento('Vilao1')).toBe(true);
    });
    it('Habilidade com CD fixa continua igual (alvo fraco recebe, forte resiste)', () => {
        montar({ minha: nova(30), personagens: { Fraco: nova(1, { isNPC: true }), Forte: nova(99, { isNPC: true }) } });
        vi.spyOn(Math, 'random').mockReturnValue(dado(5));
        aplicarEfeitosDaHabilidade({ hab: hab({ estados: [{ id: 'lento', stacks: 1, teste: { atributo: 'forca', cd: 30 } }] }), poder, alvos: ['Fraco', 'Forte'], usuario: comoEu() });
        expect(temLento('Fraco')).toBe(true);
        expect(temLento('Forte')).toBe(false);
    });
    it('usuário sem ficha no store e sem alvos não quebra', () => {
        montar({ minha: nova(30), personagens: {} });
        expect(() => aplicarEfeitosDaHabilidade({ hab: resistido(), poder, alvos: [], usuario: comoEu() })).not.toThrow();
    });
    it('não muta a lista de estados da Habilidade (sem cd gravado nela)', () => {
        montar({ minha: nova(30), personagens: { A: nova(1, { isNPC: true }) } });
        const h = resistido();
        const antes = JSON.stringify(h.estados);
        aplicarEfeitosDaHabilidade({ hab: h, poder, alvos: ['A'], usuario: comoEu() });
        expect(JSON.stringify(h.estados)).toBe(antes);
    });
});
