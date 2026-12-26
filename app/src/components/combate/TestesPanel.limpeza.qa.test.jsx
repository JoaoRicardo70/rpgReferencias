import React from 'react';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import useStore from '../../stores/useStore';
import { enviarParaFeed, salvarFichaSilencioso } from '../../services/firebase-sync';
import TestesPanel from './TestesPanel';
import { SAVES, SKILLS } from './TestesFormContext';

vi.mock('../../services/firebase-sync', () => ({ enviarParaFeed: vi.fn(), salvarFichaSilencioso: vi.fn() }));

const ficha = () => useStore.getState().minhaFicha;
const feed = () => enviarParaFeed.mock.calls.at(-1)[0];
const montar = (extra = {}) => {
    useStore.setState({ minhaFicha: { forca: { base: 100 }, proficienciaBase: 2, ...extra }, meuNome: 'Ana', setAbaAtiva: vi.fn(), alvoSelecionado: null });
    return render(<TestesPanel />);
};
const num = (rotulo) => screen.getByLabelText(rotulo);
const mudar = (el, value) => fireEvent.change(el, { target: { value } });

beforeEach(() => vi.clearAllMocks());
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('Testes - modificadores globais', () => {
    it('Rolar d20 Puro', () => {
        montar();
        vi.spyOn(Math, 'random').mockReturnValue(0.5);
        fireEvent.click(screen.getByRole('button', { name: /Rolar d20 Puro/ }));
        expect(feed()).toMatchObject({ nomeTeste: 'd20 Puro', total: 11 });
    });
    it('Qtd, Faces e Bonus entram na rolagem', () => {
        montar();
        mudar(num('Qtd. Dados'), '3');
        mudar(num('Faces (d)'), '10');
        mudar(num('Bonus Fixo Extra (+)'), '7');
        vi.spyOn(Math, 'random').mockReturnValue(0);
        fireEvent.click(screen.getByTitle(`Rolar ${SAVES[0].label}`));
        expect(feed().detalheCalc).toContain('Dados: [1, 1, 1]');
        expect(feed().detalheCalc).toContain('Bonus (7)');
    });
    it('Usar o modificador de e O teste gasta valem para a rolagem e depois zeram', () => {
        const { container } = montar();
        const usar = num('Usar o modificador de');
        const gasta = num('O teste gasta');
        mudar(usar, SAVES[0].id);
        mudar(gasta, 'padrao');
        expect(usar.value).toBe(SAVES[0].id);
        expect(gasta.value).toBe('padrao');
        fireEvent.click([...container.querySelectorAll('.testes-pericia-rolar')].at(-1));
        expect(feed().detalheCalc).toContain('Com o modificador de');
        expect(feed().detalheCalc).toContain('Gastou');
        expect(ficha().acoes.padrao.atual).toBe(ficha().acoes.padrao.max - 1);
        expect(usar.value).toBe('');
        expect(gasta.value).toBe('');
    });
    it('proficiencia base e por energia (no details) gravam e aparecem no resumo', () => {
        const { container } = montar();
        const d = container.querySelector('details.testes-prof');
        expect(d.open).toBe(false);
        const base = num('Sua Proficiencia (Base)');
        expect(d.contains(base)).toBe(true);
        mudar(base, '4');
        mudar(num(/Proficiência em Mana/), '6');
        expect(ficha().proficienciaBase).toBe(4);
        expect(ficha().proficienciaPorEnergia).toEqual({ mana: 6 });
        expect(salvarFichaSilencioso).toHaveBeenCalled();
        expect(d.querySelector('summary').textContent).toMatch(/\+4.*Mana \+6/);
    });
});

describe('Testes - Saving Throws', () => {
    it('rola como saving e alterna a proficiencia', () => {
        const { container } = montar();
        fireEvent.click(screen.getByTitle(`Rolar ${SAVES[0].label}`));
        expect(feed()).toMatchObject({ tipo: 'saving', nomeTeste: SAVES[0].label });
        const prof = () => container.querySelector('.testes-save-prof');
        expect(prof().textContent).toBe('S/ Prof.');
        fireEvent.click(prof());
        expect(prof().textContent).toBe('Proficiente');
        fireEvent.click(prof());
        expect(prof().textContent).toBe('Expertise (x2)');
        fireEvent.click(prof());
        expect(prof().textContent).toBe('S/ Prof.');
    });
});

describe('Testes - Pericias', () => {
    it('busca filtra e avisa quando nada casa', () => {
        const { container } = montar();
        mudar(num('Buscar Perícia'), SKILLS[0].label.toUpperCase());
        expect(container.querySelectorAll('.testes-pericia').length).toBeGreaterThanOrEqual(1);
        expect(container.querySelectorAll('.testes-pericia').length).toBeLessThan(SKILLS.length);
        mudar(num('Buscar Perícia'), 'zzzz');
        expect(screen.getByText('Nenhuma pericia encontrada.')).toBeTruthy();
    });
    it('rola e alterna O/P/E', () => {
        const { container } = montar();
        fireEvent.click(container.querySelector('.testes-pericia-rolar'));
        expect(feed()).toMatchObject({ tipo: 'skill', nomeTeste: SKILLS[0].label });
        const b = () => container.querySelector('.testes-pericia-prof');
        for (const letra of ['O', 'P', 'E', 'O']) {
            expect(b().textContent).toBe(letra);
            fireEvent.click(b());
        }
        expect(salvarFichaSilencioso).toHaveBeenCalled();
    });
});
