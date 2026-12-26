import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, act, within } from '@testing-library/react';

const salvarFichaSilencioso = vi.fn();
const salvarFichaAlvoSilencioso = vi.fn();
vi.mock('../../services/firebase-sync', () => ({
    salvarFichaSilencioso: (...a) => salvarFichaSilencioso(...a),
    salvarFichaAlvoSilencioso: (...a) => salvarFichaAlvoSilencioso(...a),
    salvarFichaAlvoImediato: vi.fn(), salvarFirebaseImediato: vi.fn(),
    iniciarSincronizacaoFichaAlvo: vi.fn(), pararSincronizacaoFichaAlvo: vi.fn(), enviarParaFeed: vi.fn()
}));

import AjustesPanel from './AjustesPanel';
import { FichaAlvoProvider } from './FichaAlvoContext';
import { STATS, ENERGIAS } from '../ficha/FichaFormContext';
import useStore from '../../stores/useStore';

const fichaBase = (forca = 50000) => ({
    bio: { classe: '', mesa: 'presente' },
    forca: { base: forca, mBase: 1, regeneracaoPct: 0 },
    mana: { base: 1000, mBase: 1, atual: 1000 },
    dano: { mBase: 1, mPotencial: 1, mGeral: 1, mFormas: 1, mAbsoluto: 1, mUnico: '1.0', danoBruto: 10 }
});

const ficha = () => useStore.getState().minhaFicha;
const porFora = (fn) => act(() => { useStore.getState().updateFicha(fn); });
const blocoAttr = () => within(screen.getByText(/Editor de Atributos/).closest('section'));
const blocoMult = () => within(screen.getByText(/Multiplicadores de Poder/).closest('section'));
const base = () => blocoAttr().getByLabelText(/^Base/);
const multBase = () => blocoAttr().getByLabelText(/Mult Base/);
const regen = () => blocoAttr().getByLabelText(/Regeneração/);
const digitar = (el, value) => fireEvent.change(el, { target: { value } });
const escolher = (value) => digitar(screen.getByLabelText('Atributo a editar'), value);
const salvarAttr = () => fireEvent.click(blocoAttr().getByText('SALVAR ATRIBUTOS'));
const salvarMult = () => fireEvent.click(blocoMult().getByText('SALVAR MULTIPLICADORES'));

beforeEach(() => {
    salvarFichaSilencioso.mockClear();
    salvarFichaAlvoSilencioso.mockClear();
    useStore.setState({ meuNome: 'Ana', minhaFicha: fichaBase(), personagens: {}, isMestre: false });
});
afterEach(() => cleanup());

describe('Ajustes: Base de Status decimal', () => {
    it.each([['1.5', 1500], ['0.001', 1], ['2.25', 2250], ['0', 0], ['', 0]])('Força "%s" grava %d', (digitado, gravado) => {
        render(<AjustesPanel />);
        digitar(base(), digitado);
        salvarAttr();
        expect(ficha().forca.base).toBe(gravado);
    });

    it('1,5 gravado volta a aparecer como 1.5 e sobrevive a um save sem tocar', () => {
        useStore.setState({ minhaFicha: fichaBase(1500) });
        render(<AjustesPanel />);
        expect(base().value).toBe('1.5');
        salvarAttr();
        expect(ficha().forca.base).toBe(1500);
    });

    it('energia (Mana) grava sem o fator 1000', () => {
        render(<AjustesPanel />);
        escolher('mana');
        expect(base().value).toBe('1000');
        digitar(base(), '2500');
        salvarAttr();
        expect(ficha().mana.base).toBe(2500);
    });
});

describe('Ajustes: edição preservada com mudança por fora (Atributos)', () => {
    it('mantém o campo digitado e atualiza os não tocados', () => {
        render(<AjustesPanel />);
        digitar(base(), '80');
        porFora((f) => { f.forca.mBase = 3; f.forca.regeneracaoPct = 7; });
        expect(base().value).toBe('80');
        expect(multBase().value).toBe('3');
        expect(regen().value).toBe('7');
        salvarAttr();
        expect(ficha().forca).toMatchObject({ base: 80000, mBase: 3, regeneracaoPct: 7 });
    });

    it('Mult Base digitado sobrevive à mudança da Base por fora', () => {
        render(<AjustesPanel />);
        digitar(multBase(), '4');
        porFora((f) => { f.forca.base = 90000; f.forca.mBase = 2; });
        expect(multBase().value).toBe('4');
        expect(base().value).toBe('90');
        salvarAttr();
        expect(ficha().forca).toMatchObject({ base: 90000, mBase: 4 });
    });

    it('Regeneração digitada sobrevive; acima de 100 é limitada ao salvar', () => {
        render(<AjustesPanel />);
        digitar(regen(), '150');
        porFora((f) => { f.forca.regeneracaoPct = 5; });
        expect(regen().value).toBe('150');
        salvarAttr();
        expect(ficha().forca.regeneracaoPct).toBe(100);
    });

    it('mudança por fora sem edição pendente não acende o aviso', () => {
        render(<AjustesPanel />);
        porFora((f) => { f.forca.base = 70000; f.dano.danoBruto = 33; });
        expect(base().value).toBe('70');
        expect(screen.queryByText(/Alterações não salvas/)).toBeNull();
    });
});

describe('Ajustes: edição preservada (Multiplicadores)', () => {
    it('edita Mult Potencial enquanto Dano Bruto muda de 10 para 50; salvar mantém 50', () => {
        render(<AjustesPanel />);
        digitar(screen.getByLabelText(/Mult Potencial/), '3');
        porFora((f) => { f.dano.danoBruto = 50; f.dano.mGeral = 2; });
        expect(screen.getByLabelText(/Mult Potencial/).value).toBe('3');
        expect(screen.getByLabelText(/Dano Bruto/).value).toBe('50');
        expect(screen.getByLabelText(/Mult Geral/).value).toBe('2');
        salvarMult();
        expect(ficha().dano).toMatchObject({ mPotencial: 3, danoBruto: 50, mGeral: 2 });
        expect(salvarFichaSilencioso).toHaveBeenCalledTimes(1);
    });

    it('salvar Atributos não descarta edição pendente dos Multiplicadores', () => {
        render(<AjustesPanel />);
        digitar(screen.getByLabelText(/Mult Potencial/), '3');
        digitar(base(), '80');
        salvarAttr();
        expect(screen.getByLabelText(/Mult Potencial/).value).toBe('3');
        expect(ficha().dano.mPotencial).toBe(1);
    });
});

describe('Ajustes: aviso e Desfazer', () => {
    const casos = [
        ['Atributos', base, '80', '50', blocoAttr, salvarAttr],
        ['Multiplicadores', () => screen.getByLabelText(/Mult Potencial/), '3', '1', blocoMult, salvarMult]
    ];
    describe.each(casos)('%s', (_n, campo, novo, original, bloco, salvar) => {
        const aviso = () => bloco().queryByText(/Alterações não salvas/);

        it('aparece ao mudar e some ao voltar ao valor original', () => {
            render(<AjustesPanel />);
            expect(aviso()).toBeNull();
            digitar(campo(), novo);
            expect(aviso()).not.toBeNull();
            digitar(campo(), original);
            expect(aviso()).toBeNull();
            expect(bloco().queryByText(/Desfazer/)).toBeNull();
        });

        it('Desfazer restaura o gravado ATUAL sem salvar', () => {
            render(<AjustesPanel />);
            digitar(campo(), novo);
            fireEvent.click(bloco().getByText(/Desfazer/));
            expect(campo().value).toBe(original);
            expect(aviso()).toBeNull();
            expect(salvarFichaSilencioso).not.toHaveBeenCalled();
        });

        it('some depois de salvar', () => {
            render(<AjustesPanel />);
            digitar(campo(), novo);
            salvar();
            expect(aviso()).toBeNull();
            expect(campo().value).toBe(novo);
        });
    });

    it('Desfazer depois de mudança por fora mostra o valor novo da ficha', () => {
        render(<AjustesPanel />);
        digitar(base(), '80');
        porFora((f) => { f.forca.base = 60000; });
        fireEvent.click(blocoAttr().getByText(/Desfazer/));
        expect(base().value).toBe('60');
    });
});

describe('Ajustes: troca de atributo', () => {
    it('descarta a edição pendente, inclusive ao voltar para o atributo anterior', () => {
        render(<AjustesPanel />);
        digitar(base(), '80');
        digitar(multBase(), '9');
        escolher('mana');
        expect(base().value).toBe('1000');
        expect(multBase().value).toBe('1');
        expect(blocoAttr().queryByText(/Alterações não salvas/)).toBeNull();
        escolher('forca');
        expect(base().value).toBe('50');
        salvarAttr();
        expect(ficha().forca).toMatchObject({ base: 50000, mBase: 1 });
    });
});

describe('Ajustes: troca de personagem com edição pendente', () => {
    it('minhaFicha/meuNome trocados no store: não grava números do anterior', () => {
        render(<AjustesPanel />);
        digitar(base(), '999');
        digitar(multBase(), '9');
        digitar(screen.getByLabelText(/Mult Potencial/), '9');
        act(() => { useStore.setState({ meuNome: 'Bia', minhaFicha: fichaBase(7000) }); });
        expect(base().value).toBe('7');
        expect(screen.getByLabelText(/Mult Potencial/).value).toBe('1');
        expect(screen.queryByText(/Alterações não salvas/)).toBeNull();
        salvarAttr();
        salvarMult();
        expect(ficha().forca).toMatchObject({ base: 7000, mBase: 1 });
        expect(ficha().dano.mPotencial).toBe(1);
    });

    it('Troca Rápida do Mestre (FichaAlvoProvider): a edição de Bia não cai em Caio', () => {
        useStore.setState({ personagens: { Bia: fichaBase(2000), Caio: fichaBase(3000) } });
        const tela = (nome) => <FichaAlvoProvider nome={nome}><AjustesPanel /></FichaAlvoProvider>;
        const { rerender } = render(tela('Bia'));
        digitar(base(), '999');
        digitar(screen.getByLabelText(/Mult Potencial/), '9');
        rerender(tela('Caio'));
        expect(base().value).toBe('3');
        salvarAttr();
        salvarMult();
        const { personagens } = useStore.getState();
        expect(personagens.Caio.forca.base).toBe(3000);
        expect(personagens.Caio.dano.mPotencial).toBe(1);
        expect(personagens.Bia.forca.base).toBe(2000);
        expect(ficha().forca.base).toBe(50000);
        expect(salvarFichaAlvoSilencioso).toHaveBeenCalledWith('Caio');
        expect(salvarFichaSilencioso).not.toHaveBeenCalled();
    });
});

describe('Ajustes: gravação em lote', () => {
    it('TODOS OS STATUS grava em todos os STATS (com fator) e não toca energias', () => {
        render(<AjustesPanel />);
        escolher('todos_status');
        digitar(base(), '1.5');
        digitar(multBase(), '2');
        digitar(regen(), '3');
        salvarAttr();
        STATS.forEach(s => expect(ficha()[s], s).toMatchObject({ base: 1500, mBase: 2, regeneracaoPct: 3, regeneracao: 0 }));
        expect(ficha().mana.base).toBe(1000);
    });

    it('TODAS AS ENERGIAS grava em todas as ENERGIAS (sem fator) e não toca status', () => {
        render(<AjustesPanel />);
        escolher('todas_energias');
        digitar(base(), '2500');
        digitar(multBase(), '2');
        digitar(regen(), '4');
        salvarAttr();
        ENERGIAS.forEach(e => expect(ficha()[e], e).toMatchObject({ base: 2500, mBase: 2, regeneracaoPct: 4, regeneracao: 0 }));
        expect(ficha().forca.base).toBe(50000);
    });
});

describe('Ajustes: Conjurar como Poder', () => {
    const caixa = () => screen.getByLabelText(/Liberado para este personagem/);
    const titulo = () => screen.getByRole('heading', { name: /Conjurar como Poder/ });

    it('Mestre marca e desmarca, com o estado no título', () => {
        useStore.setState({ isMestre: true });
        render(<AjustesPanel />);
        expect(titulo().textContent).toMatch(/Bloqueado/);
        fireEvent.click(caixa());
        expect(ficha().combate.conjuraComoPoder).toBe(true);
        expect(titulo().textContent).toMatch(/Liberado/);
        fireEvent.click(caixa());
        expect(ficha().combate.conjuraComoPoder).toBe(false);
        expect(titulo().textContent).toMatch(/Bloqueado/);
        expect(salvarFichaSilencioso).toHaveBeenCalledTimes(2);
    });

    it.each([[false, 'Bloqueado'], [true, 'Liberado']])('jogador (conjura=%s) vê "%s" e não muda', (valor, texto) => {
        useStore.setState({ minhaFicha: { ...fichaBase(), combate: { conjuraComoPoder: valor } } });
        render(<AjustesPanel />);
        expect(titulo().textContent).toContain(texto);
        expect(caixa().disabled).toBe(true);
        fireEvent.click(caixa());
        expect(ficha().combate.conjuraComoPoder).toBe(valor);
        expect(caixa().checked).toBe(valor);
        expect(salvarFichaSilencioso).not.toHaveBeenCalled();
    });
});

describe('Ajustes: Origem dos Buffs fora do label do Mult Geral', () => {
    it('getByLabelText(/Mult Geral/) acha um input só, mesmo com fontes de buff', () => {
        useStore.setState({
            minhaFicha: {
                ...fichaBase(),
                passivas: [{ nome: 'Aura Teste', ativa: true, efeitos: [{ atributo: 'dano', propriedade: 'mgeral', valor: 2 }] }]
            }
        });
        render(<AjustesPanel />);
        const origem = screen.getByText(/Origem dos Buffs do Mult Geral/);
        expect(origem.closest('label')).toBeNull();
        const achados = screen.getAllByLabelText(/Mult Geral/);
        expect(achados).toHaveLength(1);
        expect(achados[0].tagName).toBe('INPUT');
    });
});

describe('Ajustes: campo tocado que voltou ao original', () => {
    it('sem aviso pendente, o campo segue a ficha ao vivo e salvar não desfaz a mudança de fora', () => {
        render(<AjustesPanel />);
        digitar(screen.getByLabelText(/Mult Potencial/), '3');
        digitar(screen.getByLabelText(/Mult Potencial/), '1');
        expect(screen.queryByText(/Alterações não salvas/)).toBeNull();
        porFora((f) => { f.dano.mPotencial = 5; });
        expect(screen.getByLabelText(/Mult Potencial/).value).toBe('5');
        salvarMult();
        expect(ficha().dano.mPotencial).toBe(5);
    });
});
