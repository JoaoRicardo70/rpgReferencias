import React from 'react';
import { render, cleanup, screen } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import ReacaoPrompt from './ReacaoPrompt';
import ComboPrompt from '../combos/ComboPrompt';
import FeedCombate from '../feed/FeedCombate';
import useStore from '../../stores/useStore';
import { normalizarCombo } from '../../core/combos';

// QA - golpe cancelado por contra-ataque: ReacaoPrompt ignora, ComboPrompt avisa com texto proprio, Feed mostra o cancelamento.
vi.mock('../../stores/useStore', async (importOriginal) => {
    const actual = await importOriginal();
    return { ...actual, default: vi.fn() };
});
vi.mock('../../services/firebase-sync', () => ({ enviarParaFeed: vi.fn(), salvarFichaSilencioso: vi.fn(), revelarEntradaFeed: vi.fn() }));

const acoes = () => ({ padrao: { max: 2, atual: 2, extra: 0 }, bonus: { max: 2, atual: 2, extra: 0 }, reacao: { max: 2, atual: 2, extra: 0 } });
const montarCom = (state, Comp) => {
    useStore.mockImplementation((sel) => (typeof sel === 'function' ? sel(state) : state));
    return render(<Comp />);
};

beforeEach(() => { vi.clearAllMocks(); });
afterEach(() => cleanup());

describe('ReacaoPrompt com golpe cancelado', () => {
    const deflexao = { id: 5, nome: 'Deflexao', ativa: true, efeitosPassivos: [{ atributo: 'reacao_errou', propriedade: 'rerolar_ataque', valor: 0 }], efeitos: [] };
    const golpe = (over = {}) => ({ tipo: 'acerto', nome: 'Vilao', ts: Date.now(), alvosArea: [{ nome: 'Heroi', acertou: false }], ...over });
    function montar(feed) {
        const ficha = { poderes: [deflexao], ataquesElementais: [], acoes: acoes(), combate: {} };
        return montarCom({ feedCombate: feed, meuNome: 'Heroi', minhaFicha: ficha, personagens: {}, updateFicha: vi.fn((cb) => cb(ficha)), adicionarAviso: vi.fn() }, ReacaoPrompt);
    }
    it('controle: golpe que errou comum abre o pedido (Deflexao)', () => {
        montar([golpe()]);
        expect(screen.queryByRole('dialog')).not.toBeNull();
    });
    it('golpeCancelado nao abre pedido de Reacao', () => {
        montar([golpe({ golpeCancelado: 'Heroi', alvosArea: [{ nome: 'Heroi', acertou: false, cancelado: true }] })]);
        expect(screen.queryByRole('dialog')).toBeNull();
    });
    it('golpeCancelado, mesmo com alvo marcado como acertou, nao abre', () => {
        montar([golpe({ golpeCancelado: 'Heroi', alvosArea: [{ nome: 'Heroi', acertou: true }] })]);
        expect(screen.queryByRole('dialog')).toBeNull();
    });
    it('golpeCancelado seguido de um golpe normal: so o normal abre', () => {
        montar([golpe({ golpeCancelado: 'Heroi' }), golpe({ ts: Date.now() + 1 })]);
        expect(screen.queryByRole('dialog')).not.toBeNull();
    });
});

describe('ComboPrompt com golpe cancelado', () => {
    const buff = (atributo, valor) => ({ atributo, propriedade: 'base', valor });
    const combo = normalizarCombo({ id: 'cmb1', nome: 'Danca', iniciador: { nome: 'Corte', acao: 'padrao', buffs: [buff('dano', 5)] }, passos: [{ nome: 'Giro', acao: 'bonus', buffs: [buff('dano', 10)] }] });
    const meu = (over = {}) => ({ tipo: 'acerto', nome: 'Heroi', ts: Date.now(), alvosArea: [{ nome: 'Goblin', acertou: false }], ...over });
    function montar(feed, ativo = true) {
        const ficha = { combos: [combo], followUps: [], acoes: acoes(), iniciativa: 5, combate: ativo ? { comboEstado: { ativo: { comboId: 'cmb1', passo: 0 } } } : {} };
        const state = { feedCombate: feed, meuNome: 'Heroi', minhaFicha: ficha, updateFicha: vi.fn((cb) => cb(ficha)), adicionarAviso: vi.fn() };
        montarCom(state, ComboPrompt);
        return state;
    }
    it('golpe cancelado com Combo ativo: aviso diz que foi cancelado por contra-ataque', () => {
        const s = montar([meu({ golpeCancelado: 'Goblin', alvosArea: [{ nome: 'Goblin', acertou: false, cancelado: true }] })]);
        expect(s.adicionarAviso).toHaveBeenCalledTimes(1);
        expect(s.adicionarAviso.mock.calls[0][0]).toMatch(/cancelado por um contra-ataque/);
        expect(s.adicionarAviso.mock.calls[0][0]).toMatch(/interrompa na Ficha > Combate > Combos/);
        expect(s.adicionarAviso.mock.calls[0][1]).toBe('alerta');
    });
    it('golpe que simplesmente errou: texto antigo continua', () => {
        const s = montar([meu()]);
        expect(s.adicionarAviso.mock.calls[0][0]).toMatch(/^O golpe errou\./);
    });
    it('golpe cancelado sem Combo ativo: sem aviso e sem pedido', () => {
        const s = montar([meu({ golpeCancelado: 'Goblin' })], false);
        expect(s.adicionarAviso).not.toHaveBeenCalled();
        expect(screen.queryByRole('dialog')).toBeNull();
    });
});

describe('FeedCombate com golpe cancelado', () => {
    const montar = (feed, isMestre = false) => {
        const state = { feedCombate: feed, isMestre, minhaFicha: {} };
        return montarCom(state, FeedCombate).container;
    };
    const acerto = (alvosArea, over = {}) => ({ tipo: 'acerto', ts: 1, nome: 'Vilao', atributosUsados: 'Forca', acertoTotal: 20, alvosArea, ...over });
    it('mostra "Cancelado antes de atingir" com o nome do alvo, sem Superou/Falhou', () => {
        const c = montar([acerto([{ nome: 'Heroi', acertou: false, cancelado: true }], { golpeCancelado: 'Heroi', areaEf: 0 })]);
        expect(c.textContent).toContain('Cancelado antes de atingir Heroi');
        expect(c.textContent).not.toMatch(/Superou|Falhou/);
    });
    it('area cancelada: um aviso por alvo', () => {
        const c = montar([acerto([{ nome: 'Heroi', cancelado: true, acertou: false }, { nome: 'Aliado', cancelado: true, acertou: false }], { golpeCancelado: 'Heroi' })]);
        expect(c.textContent).toContain('Cancelado antes de atingir Heroi');
        expect(c.textContent).toContain('Cancelado antes de atingir Aliado');
    });
    it('Mestre ve o mesmo texto', () => {
        const c = montar([acerto([{ nome: 'Heroi', cancelado: true, acertou: false }], { golpeCancelado: 'Heroi' })], true);
        expect(c.textContent).toContain('Cancelado antes de atingir Heroi');
    });
    it('alvos normais continuam: Superou e Falhou', () => {
        const c = montar([acerto([{ nome: 'Heroi', acertou: true, defesa: 10 }, { nome: 'Aliado', acertou: false, defesa: 30 }])]);
        expect(c.textContent).toContain('Superou Heroi (Def: 10)');
        expect(c.textContent).toContain('Falhou vs Aliado (Def: 30)');
        expect(c.textContent).not.toContain('Cancelado antes');
    });
    it('nome do alvo com HTML nao quebra (texto puro)', () => {
        const c = montar([acerto([{ nome: '<b>X</b>', cancelado: true, acertou: false }], { golpeCancelado: 'Heroi' })]);
        expect(c.querySelector('b')).toBeNull();
    });
});
