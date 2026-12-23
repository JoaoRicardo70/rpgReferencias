import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// Fake fiel ao Realtime DB: `update` (salvarCamposPersonagem) aparece no store na hora; a transação da Vida
// (aplicarDanoDireto, applyLocally:false) só é registrada no "servidor" e NÃO muda o store.
const servidor = vi.hoisted(() => ({ vida: {}, store: null }));
vi.mock('./firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(), enviarParaFeed: vi.fn(), salvarCenarioCompleto: vi.fn(),
    aplicarFadigaDireta: vi.fn(), aplicarElementoDireto: vi.fn(), aplicarElementoNivelDireto: vi.fn(),
    aplicarDanoDireto: vi.fn((nome, novo, opcoes = {}) => {
        const atual = servidor.vida[nome] ?? Number(opcoes.base);
        servidor.vida[nome] = Number.isFinite(Number(opcoes.base)) ? Math.max(0, atual + (novo - Number(opcoes.base))) : novo;
    }),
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
import * as sync from './firebase-sync';
import { aplicarEfeitosDaHabilidade, habilidadeAgride, motivoNaoAgredir } from './habilidadesEfeitos';
import { normalizarHabilidade } from '../core/habilidadesPoder';
import { FATOR_EXIBICAO_VITAIS } from '../core/vitals';
import { getVidaMaxBrutaNpc } from '../core/gavetaNpc';

const F = FATOR_EXIBICAO_VITAIS;
const stat = (atual, base = 100000000) => ({ base, mBase: 1, mGeral: 1, mFormas: 1, mAbsoluto: 1, mUnico: '1.0', atual, regeneracao: 0 });
const nova = (extra = {}) => {
    const f = {
        vida: stat(0), mana: stat(100 * F), aura: stat(100 * F), chakra: stat(100 * F), corpo: stat(100 * F),
        poderes: [], inventario: [], passivas: [], combate: {}, ...extra,
    };
    if (!extra.vida) f.vida.atual = 5000 * F;
    return f;
};
const poder = { id: 'p1', nome: 'Arsenal' };
const hab = (extra) => normalizarHabilidade({ id: 'h1', nome: 'Rajada', tipo: 'acao', ...extra });
const montar = ({ meuNome = 'Aria', isMestre = false, minha = nova(), personagens = {} } = {}) => {
    useStore.setState({ meuNome, isMestre, minhaFicha: minha, personagens: { [meuNome]: minha, ...personagens }, cenario: {}, divisorPoderMesa: undefined });
    Object.entries(personagens).forEach(([n, f]) => { servidor.vida[n] = f.vida.atual; });
};
const eu = () => useStore.getState().minhaFicha;
const p = (n) => useStore.getState().personagens[n];
const comoEu = () => ({
    nome: useStore.getState().meuNome, souEuMesmo: true,
    updateFicha: useStore.getState().updateFicha, salvar: vi.fn(),
});
const comoNpc = (nome) => ({ nome, souEuMesmo: false, updateFicha: (fn) => useStore.getState().updateFichaAlvo(nome, fn), salvar: vi.fn() });
const aplicar = (h, alvos, usuario = comoEu(), rng) => aplicarEfeitosDaHabilidade({ hab: h, poder, alvos, usuario, rng });
const junto = (l) => l.join(' · ');
const penalidade = { buffs: [{ atributo: 'forca', propriedade: 'base', valor: -3 }] };
const bonus = { buffs: [{ atributo: 'forca', propriedade: 'base', valor: 3 }] };
const imune = { combate: { imunidadeTotal: { turnosRestantes: 2 } } };

beforeEach(() => { vi.clearAllMocks(); servidor.vida = {}; servidor.store = useStore; window.confirm = vi.fn(() => true); window.prompt = vi.fn(() => null); });
afterEach(() => { vi.restoreAllMocks(); useStore.setState({ personagens: {}, cenario: {}, isMestre: false }); });

const TETO = 1e8;
const rest = (r, extra = {}) => hab({ suporte: { restaura: r }, ...extra });

describe('Habilidade de Uso direto com restaura', () => {
    it('normalizarHabilidade mantem restaura valida e descarta a vazia do formulario', () => {
        expect(rest({ fixo: 50, energias: ['mana'] }).suporte.restaura).toEqual({ dadosQtd: 0, dadosFaces: 20, fixo: 50, perc: 0, energias: ['mana'] });
        const vazia = { dadosQtd: 0, dadosFaces: 8, fixo: 0, perc: 0, energias: ['mana', 'aura', 'chakra', 'corpo'] };
        expect(hab({ suporte: { restaura: vazia } }).suporte).toBeUndefined();
        expect(hab({ suporte: { cura: { fixo: 5 }, restaura: vazia } }).suporte).not.toHaveProperty('restaura');
    });
    it('em mim: grava na minha ficha (soma, limitada ao teto), numero publico', () => {
        montar({ minha: nova({ mana: stat(TETO - 30 * F) }) });
        const r = aplicar(rest({ fixo: 100, energias: ['mana', 'aura'] }, { alvo: 'si' }), ['Aria']);
        expect(eu().mana.atual).toBe(TETO);
        expect(eu().aura.atual).toBe(100 * F + 100 * F);
        expect(junto(r.textos)).toContain('Aria: recuperou 30 de Mana, 100 de Aura');
        expect(r.textosMestre).toEqual([]);
        expect(sync.salvarCamposPersonagem).not.toHaveBeenCalled();
    });
    it('em outro: grava so os campos de energia (nao toca Vida nem buffs)', () => {
        montar({ personagens: { Bruno: nova() } });
        const r = aplicar(rest({ fixo: 40, energias: ['chakra', 'corpo'] }), ['Bruno']);
        expect(sync.salvarCamposPersonagem).toHaveBeenCalledTimes(1);
        expect(sync.salvarCamposPersonagem).toHaveBeenCalledWith('Bruno', { 'chakra/atual': 140 * F, 'corpo/atual': 140 * F });
        expect(sync.aplicarDanoDireto).not.toHaveBeenCalled();
        expect(junto(r.textos)).toContain('Bruno: recuperou 40 de Chakra, 40 de Corpo');
    });
    it('perc>0 em outro: numero so no texto do Mestre; em mim continua publico', () => {
        const baixa = () => nova({ mana: stat(0) });
        montar({ minha: baixa(), personagens: { Bruno: baixa() } });
        const r = aplicar(rest({ perc: 10, energias: ['mana'] }, { alvo: 'varios' }), ['Bruno', 'Aria']);
        const bruno = r.textos.find(t => t.startsWith('✨ Bruno'));
        expect(bruno).toBe('✨ Bruno: recuperou Mana');
        expect(bruno).not.toMatch(/\d/);
        expect(r.textos.find(t => t.startsWith('✨ Aria'))).toBe('✨ Aria: recuperou 10.000 de Mana');
        expect(junto(r.textosMestre)).toContain('Bruno: Mana +10.000');
        expect(junto(r.textosMestre)).not.toContain('Aria');
        expect(sync.salvarCamposPersonagem).toHaveBeenCalledWith('Bruno', { 'mana/atual': 10_000 * F });
    });
    it('so fixo/dados em outro: numero publico', () => {
        montar({ personagens: { Bruno: nova() } });
        const r = aplicar(rest({ dadosQtd: 2, dadosFaces: 6, fixo: 5, energias: ['aura'] }), ['Bruno'], comoEu(), () => 0.5);
        // rng 0.5 em d6 => 4; 2 dados = 8 + 5
        expect(junto(r.textos)).toContain('Bruno: recuperou 13 de Aura');
        expect(r.textosMestre).toEqual([]);
    });
    it('perc e fixo juntos: a regra de ocultar vale para todos os numeros da energia', () => {
        montar({ personagens: { Bruno: nova({ mana: stat(0) }) } });
        const r = aplicar(rest({ fixo: 5, perc: 1, energias: ['mana'] }), ['Bruno']);
        expect(r.textos.join(' ')).not.toMatch(/\d+ de Mana/);
        expect(junto(r.textosMestre)).toContain('Mana +1.005');
    });
    it('alvo cheio: nada grava e nada aparece', () => {
        montar({ personagens: { Bruno: nova({ mana: stat(TETO) }) } });
        const r = aplicar(rest({ fixo: 100, perc: 5, energias: ['mana'] }), ['Bruno']);
        expect(sync.salvarCamposPersonagem).not.toHaveBeenCalled();
        expect(junto(r.textos)).not.toMatch(/recuperou/);
        expect(r.textosMestre).toEqual([]);
    });
    it('alvo sem o campo da energia: ignora sem quebrar', () => {
        const semMana = nova(); delete semMana.mana;
        montar({ personagens: { Bruno: semMana } });
        expect(() => aplicar(rest({ fixo: 100, energias: ['mana', 'aura'] }), ['Bruno'])).not.toThrow();
        expect(sync.salvarCamposPersonagem).toHaveBeenCalledWith('Bruno', { 'aura/atual': 200 * F });
    });
    it('acima do teto nao baixa', () => {
        montar({ minha: nova({ aura: stat(TETO * 3) }) });
        aplicar(rest({ fixo: 100, energias: ['aura'] }, { alvo: 'si' }), ['Aria']);
        expect(eu().aura.atual).toBe(TETO * 3);
    });
    it('energia + cura no mesmo uso: os dois aplicam', () => {
        montar({ personagens: { Bruno: nova() } });
        const r = aplicar(hab({ suporte: { cura: { fixo: 200 }, restaura: { fixo: 10, energias: ['mana'] } } }), ['Bruno']);
        expect(sync.aplicarDanoDireto).toHaveBeenCalled();
        expect(sync.salvarCamposPersonagem).toHaveBeenCalledWith('Bruno', { 'mana/atual': 110 * F });
        expect(junto(r.textos)).toMatch(/Bruno: curou 200 \+ recuperou 10 de Mana/);
    });
    it('compatibilidade: suporte sem restaura nao grava campos de energia e o texto e o de antes', () => {
        montar({ personagens: { Bruno: nova() } });
        const r = aplicar(hab({ suporte: { cura: { fixo: 200 } } }), ['Bruno']);
        expect(sync.salvarCamposPersonagem).not.toHaveBeenCalled();
        expect(r.textos.find(t => t.startsWith('✨ Bruno'))).toBe('✨ Bruno: curou 200');
    });
    it('compatibilidade: bonus em outro grava apenas buffsTemporarios (sem chaves de energia)', () => {
        montar({ personagens: { Bruno: nova() } });
        aplicar(hab({ suporte: bonus }), ['Bruno']);
        expect(Object.keys(sync.salvarCamposPersonagem.mock.calls[0][1])).toEqual(['buffsTemporarios']);
    });
});
