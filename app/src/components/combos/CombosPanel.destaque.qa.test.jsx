import React from 'react';
import { render, cleanup } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import CombosPanel from './CombosPanel';
import { FichaAlvoProvider } from '../Ficha Def/FichaAlvoContext';
import useStore from '../../stores/useStore';
import { normalizarCombo, normalizarFollowUp } from '../../core/combos';

vi.mock('../../stores/useStore', async (importOriginal) => {
    const actual = await importOriginal();
    return { ...actual, default: vi.fn() };
});
vi.mock('../../services/firebase-sync', () => ({
    enviarParaFeed: vi.fn(), salvarFichaSilencioso: vi.fn(), salvarFichaAlvoSilencioso: vi.fn(), salvarFichaAlvoImediato: vi.fn(),
    salvarFirebaseImediato: vi.fn(), iniciarSincronizacaoFichaAlvo: vi.fn(), pararSincronizacaoFichaAlvo: vi.fn(),
}));

const acoes = () => ({ padrao: { max: 2, atual: 2, extra: 0 }, bonus: { max: 2, atual: 2, extra: 0 }, reacao: { max: 2, atual: 2, extra: 0 } });
const mk = (id, nome) => normalizarCombo({ id, nome, iniciador: { nome: 'A', acao: 'padrao' }, passos: [{ nome: 'B', acao: 'bonus' }] });
const fu = normalizarFollowUp({ id: 'fu1', nome: 'Seguir', acao: 'reacao', quando: 'qualquer', niveis: [{ combos: 0, buffs: [] }] });
let state;
function montar(destaqueSexta, rascunhoSexta = null, alvo = null) {
    const minha = { combos: [mk('c1', 'Um'), mk('c2', 'Dois')], followUps: [fu], acoes: acoes(), poderes: [], ataquesElementais: [], inventario: [], combate: {} };
    const outro = { combos: [mk('c1', 'DoOutro')], followUps: [fu], acoes: acoes(), poderes: [], ataquesElementais: [], inventario: [], combate: {} };
    state = { minhaFicha: minha, meuNome: 'Heroi', isMestre: false, personagens: { Outro: outro }, destaqueSexta, rascunhoSexta,
        updateFicha: vi.fn(), updateFichaAlvo: vi.fn(), adicionarAviso: vi.fn(), setRascunhoSexta: vi.fn() };
    useStore.mockImplementation((sel) => (typeof sel === 'function' ? sel(state) : state));
    return render(alvo ? <FichaAlvoProvider nome={alvo}><CombosPanel /></FichaAlvoProvider> : <CombosPanel />);
}
beforeEach(() => { Element.prototype.scrollIntoView = vi.fn(); });
afterEach(() => cleanup());

describe('CombosPanel destaque-sexta', () => {
    it('destaca só o combo marcado na própria ficha', () => {
        const { container } = montar({ campo: 'combos', id: 'c2', em: Date.now() });
        const d = container.querySelectorAll('.destaque-sexta');
        expect(d).toHaveLength(1);
        expect(d[0].textContent).toContain('Dois');
    });
    it('destaca o follow-up', () => {
        const { container } = montar({ campo: 'followUps', id: 'fu1', em: Date.now() });
        const d = container.querySelectorAll('.destaque-sexta');
        expect(d).toHaveLength(1);
        expect(d[0].textContent).toContain('Seguir');
    });
    it('sem destaque, nada destacado', () => {
        expect(montar(null).container.querySelectorAll('.destaque-sexta')).toHaveLength(0);
    });
    it('na ficha de outro personagem não destaca', () => {
        expect(montar({ campo: 'combos', id: 'c1', em: Date.now() }, null, 'Outro').container.querySelectorAll('.destaque-sexta')).toHaveLength(0);
    });
    it('renderiza o rascunho de combo na própria ficha e não na alheia', () => {
        const r = { id: 'x', tipo: 'combo', campo: 'combos', objeto: { nome: 'Rascunhado', iniciador: { nome: 'I' }, passos: [] }, versao: 1, em: Date.now(), dono: 'Heroi' };
        window.matchMedia = () => ({ matches: true });
        const a = montar(null, r);
        expect(a.container.textContent).toContain('Rascunhado');
        cleanup();
        const b = montar(null, r, 'Outro');
        expect(b.container.textContent).not.toContain('Rascunhado');
    });
});
