import React from 'react';
import { cleanup, renderHook, render, screen, fireEvent, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import useStore from '../../stores/useStore';
import { enviarParaFeed } from '../../services/firebase-sync';
import { TestesFormProvider, useTestesForm } from './TestesFormContext';
import { TestesModificadoresGlobais } from './TestesSubComponents';

vi.mock('../../services/firebase-sync', () => ({
    enviarParaFeed: vi.fn(), salvarFichaSilencioso: vi.fn(), salvarCamposPersonagem: vi.fn(), salvarFichaAlvoSilencioso: vi.fn(), salvarFirebaseImediato: vi.fn(),
}));

const wrapper = ({ children }) => <TestesFormProvider>{children}</TestesFormProvider>;
const ef = (atributo, valor, extra = {}) => ({ nome: 'e', atributo, propriedade: 'base', valor, ...extra });
const acoes = (padrao = 2, bonus = 2, reacao = 2) => ({ padrao: { max: 2, atual: padrao, extra: 0 }, bonus: { max: 2, atual: bonus, extra: 0 }, reacao: { max: 2, atual: reacao, extra: 0 } });
const avisar = vi.fn();
function montar(ficha = {}, extra = {}) {
    useStore.setState({ minhaFicha: { passivas: [], proficienciaBase: 3, combate: {}, acoes: acoes(), sabedoria: { base: 1000000 }, inteligencia: { base: 5000000 }, ...ficha }, meuNome: 'Heroi', personagens: {}, alvoSelecionado: null, setAbaAtiva: vi.fn(), adicionarAviso: avisar, ...extra });
    return renderHook(() => useTestesForm(), { wrapper }).result;
}
const atuais = () => { const a = useStore.getState().minhaFicha.acoes; return [a.padrao.atual, a.bonus.atual, a.reacao.atual]; };
const rolar = (r, skill = 'medicina', attr = 'inteligencia') => { enviarParaFeed.mockClear(); act(() => { r.current.executarRolagem(skill, 'Teste', attr, false); }); return enviarParaFeed.mock.calls[0]?.[0]; };
const definir = (r, mod, gasta) => act(() => { r.current.setUsarModDe(mod); r.current.setAcaoGasta(gasta); });

beforeEach(() => { vi.clearAllMocks(); vi.spyOn(Math, 'random').mockReturnValue(9.5 / 20); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('sem opcoes', () => {
    it('rolagem igual a antes: nao gasta Acao nem cita opcoes', () => {
        const r = montar({ proficiencias: { medicina: 1 } });
        const e = rolar(r);
        const mod = r.current.getModificadorDoisDigitos('inteligencia');
        expect(e.total).toBe(10 + mod + 3);
        expect(e.detalheCalc).not.toMatch(/Gastou|modificador de/);
        expect(atuais()).toEqual([2, 2, 2]);
    });
});

describe('Usar o modificador de', () => {
    it('troca modificador e proficiencia; volta ao padrao depois', () => {
        const r = montar({ proficiencias: { medicina: 1, percepcao: 2 } });
        definir(r, 'percepcao', '');
        const e = rolar(r);
        const mod = r.current.getModificadorDoisDigitos('sabedoria');
        expect(mod).not.toBe(r.current.getModificadorDoisDigitos('inteligencia'));
        expect(e.total).toBe(10 + mod + 6);
        expect(e.detalheCalc).toContain('Com o modificador de Percepção');
        expect(e.detalheCalc).toContain('Expertise (+6)');
        expect(r.current.usarModDe).toBe('');
        expect(rolar(r).total).toBe(10 + r.current.getModificadorDoisDigitos('inteligencia') + 3);
    });
    it('proficiencia emprestada por efeito de expertise', () => {
        const r = montar({ passivas: [{ efeitos: [ef('expertise', 2, { escopo: 'teste:percepcao' })] }] });
        definir(r, 'percepcao', '');
        expect(rolar(r).detalheCalc).toContain('Expertise (+6)');
        expect(rolar(r).detalheCalc).toContain('S/ Prof');
    });
});

describe('O teste gasta', () => {
    it.each([['padrao', [1, 2, 2]], ['bonus', [2, 1, 2]], ['reacao', [2, 2, 1]]])('%s', (tipo, esperado) => {
        const r = montar();
        definir(r, '', tipo);
        expect(rolar(r).detalheCalc).toContain('Gastou');
        expect(atuais()).toEqual(esperado);
        expect(r.current.acaoGasta).toBe('');
        rolar(r);
        expect(atuais()).toEqual(esperado);
    });
    it('Bonus sem sobra vira Acao', () => {
        const r = montar({ acoes: acoes(2, 0, 2) });
        definir(r, '', 'bonus');
        expect(rolar(r).detalheCalc).toContain('Gastou Ação');
        expect(atuais()).toEqual([1, 0, 2]);
    });
    it('credito de Acao segurada paga a Acao', () => {
        const r = montar({ acoes: acoes(0, 0, 0), combate: { acaoSeguradaCredito: 1 } });
        definir(r, '', 'padrao');
        expect(rolar(r)).toBeTruthy();
        expect(atuais()).toEqual([0, 0, 0]);
        expect(useStore.getState().minhaFicha.combate.acaoSeguradaCredito).toBe(0);
    });
    it('credito segurado tambem cobre Bonus sem sobra', () => {
        const r = montar({ acoes: acoes(0, 0, 0), combate: { acaoSeguradaCredito: 1 } });
        definir(r, '', 'bonus');
        expect(rolar(r)).toBeTruthy();
        expect(useStore.getState().minhaFicha.combate.acaoSeguradaCredito).toBe(0);
    });
    it.each(['padrao', 'bonus', 'reacao'])('sem %s: recusa, nao rola e as opcoes ficam', (tipo) => {
        const r = montar({ acoes: acoes(0, 0, 0) });
        definir(r, 'percepcao', tipo);
        expect(rolar(r)).toBeUndefined();
        expect(avisar).toHaveBeenCalledTimes(1);
        expect(r.current.acaoGasta).toBe(tipo);
        expect(r.current.usarModDe).toBe('percepcao');
    });
});

describe('alvo dificil de detectar', () => {
    const alvo = { personagens: { Vilao: { poderes: [], inventario: [], passivas: [{ efeitos: [ef('dificil_de_detectar', 1)] }], vida: { base: 100, atual: 100 } } }, alvoSelecionado: 'pj:Vilao' };
    const dois = () => { Math.random.mockReset(); Math.random.mockReturnValueOnce(17.5 / 20).mockReturnValueOnce(17.5 / 20).mockReturnValueOnce(2.5 / 20).mockReturnValue(2.5 / 20); };
    it('desvantagem em Percepcao', () => {
        const r = montar({}, alvo);
        dois();
        const e = rolar(r, 'percepcao', 'sabedoria');
        expect(e.detalheCalc).toContain('alvo difícil de detectar');
        expect(e.total).toBe(3 + r.current.getModificadorDoisDigitos('sabedoria'));
    });
    it('nao afeta outra pericia, nem sem alvo', () => {
        const r = montar({}, alvo);
        expect(rolar(r, 'intuicao', 'sabedoria').detalheCalc).not.toContain('difícil de detectar');
        const semAlvo = montar({}, { personagens: alvo.personagens });
        expect(rolar(semAlvo, 'percepcao', 'sabedoria').detalheCalc).not.toContain('difícil de detectar');
    });
});

describe('selects na tela', () => {
    it('mostram as opcoes e alteram o contexto', () => {
        useStore.setState({ minhaFicha: { passivas: [], acoes: acoes() }, meuNome: 'Heroi' });
        let ctx;
        const Probe = () => { ctx = useTestesForm(); return null; };
        render(<TestesFormProvider><TestesModificadoresGlobais /><Probe /></TestesFormProvider>);
        fireEvent.change(screen.getByLabelText('Usar o modificador de'), { target: { value: 'percepcao' } });
        fireEvent.change(screen.getByLabelText('O teste gasta'), { target: { value: 'reacao' } });
        expect(ctx.usarModDe).toBe('percepcao');
        expect(ctx.acaoGasta).toBe('reacao');
    });
});
