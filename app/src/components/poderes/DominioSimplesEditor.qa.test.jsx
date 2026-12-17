import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import useStore from '../../stores/useStore';
import DominioSimplesEditor from './DominioSimplesEditor';
import { salvarFichaSilencioso } from '../../services/firebase-sync';

vi.mock('../../services/firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(),
    salvarFichaAlvoSilencioso: vi.fn(),
    salvarFichaAlvoImediato: vi.fn(),
    salvarFirebaseImediato: vi.fn(),
    iniciarSincronizacaoFichaAlvo: vi.fn(),
    pararSincronizacaoFichaAlvo: vi.fn(),
    enviarParaFeed: vi.fn(),
}));

const item = (extra = {}) => ({ id: 'h1', nome: 'Barreira', categoria: 'habilidade', ...extra });
const Envoltorio = () => { const poder = useStore(s => s.minhaFicha.poderes[0]); return <DominioSimplesEditor poder={poder} />; };
const montar = (poder) => {
    useStore.setState({ meuNome: 'Heroi', minhaFicha: { bio: {}, poderes: [poder] }, personagens: {}, cenario: { ativa: 'c1' } });
    return render(<Envoltorio />);
};
const salvo = () => useStore.getState().minhaFicha.poderes[0].dominioSimples;
const BOTAO = /Tornar um Domínio Simples/;

beforeEach(() => { vi.clearAllMocks(); });
afterEach(() => cleanup());

describe('DominioSimplesEditor', () => {
    it('botao aparece em Habilidade e Habilidade de Raca sem config', () => {
        montar(item());
        expect(screen.getByText(BOTAO)).toBeTruthy();
        cleanup();
        montar(item({ categoria: 'habilidadeRaca' }));
        expect(screen.getByText(BOTAO)).toBeTruthy();
    });
    it('categoria ausente conta como habilidade', () => {
        montar({ id: 'h1', nome: 'X' });
        expect(screen.getByText(BOTAO)).toBeTruthy();
    });
    it('oculto em outras categorias sem config', () => {
        ['poder', 'tecnica', 'forma'].forEach((c) => {
            const { container } = montar(item({ categoria: c }));
            expect(container.innerHTML).toBe('');
            cleanup();
        });
    });
    it('oculto para Expansao e para uso direto', () => {
        let r = montar(item({ categoria: 'expansao' }));
        expect(r.container.innerHTML).toBe('');
        cleanup();
        r = montar(item({ uso: 'direto' }));
        expect(r.container.innerHTML).toBe('');
        cleanup();
        r = montar(item({ uso: 'direto', dominioSimples: { raio: 3 } }));
        expect(r.container.innerHTML).toBe('');
    });
    it('oculto para poder nulo', () => {
        const { container } = render(<DominioSimplesEditor poder={null} />);
        expect(container.innerHTML).toBe('');
    });
    it('salvar grava { raio } padrao 2 e chama salvamento', () => {
        montar(item());
        fireEvent.click(screen.getByText(BOTAO));
        fireEvent.click(screen.getByText('Salvar'));
        expect(salvo()).toEqual({ raio: 2 });
        expect(salvarFichaSilencioso).toHaveBeenCalled();
        expect(screen.getByText('Área de 2 casa(s) em volta')).toBeTruthy();
    });
    it('raio digitado e gravado (floor) e limitado a 10', () => {
        montar(item());
        fireEvent.click(screen.getByText(BOTAO));
        fireEvent.change(screen.getByLabelText(/Área em volta/), { target: { value: '5.8' } });
        fireEvent.click(screen.getByText('Salvar'));
        expect(salvo()).toEqual({ raio: 5 });
        cleanup();
        montar(item());
        fireEvent.click(screen.getByText(BOTAO));
        fireEvent.change(screen.getByLabelText(/Área em volta/), { target: { value: '999' } });
        fireEvent.click(screen.getByText('Salvar'));
        expect(salvo()).toEqual({ raio: 10 });
    });
    it('raio invalido ou negativo cai no padrao', () => {
        montar(item());
        fireEvent.click(screen.getByText(BOTAO));
        fireEvent.change(screen.getByLabelText(/Área em volta/), { target: { value: '-3' } });
        fireEvent.click(screen.getByText('Salvar'));
        expect(salvo()).toEqual({ raio: 2 });
    });
    it('cancelar nao grava', () => {
        montar(item());
        fireEvent.click(screen.getByText(BOTAO));
        fireEvent.click(screen.getByText('Cancelar'));
        expect(salvo()).toBeUndefined();
        expect(salvarFichaSilencioso).not.toHaveBeenCalled();
        expect(screen.getByText(BOTAO)).toBeTruthy();
    });
    it('item configurado mostra selo e selo Ativo quando ligado', () => {
        montar(item({ dominioSimples: { raio: 4 }, ativa: true }));
        expect(screen.getByText('Área de 4 casa(s) em volta')).toBeTruthy();
        expect(screen.getByText('Ativo')).toBeTruthy();
        expect(screen.queryByText(BOTAO)).toBeNull();
    });
    it('item configurado aparece em qualquer categoria', () => {
        montar(item({ categoria: 'poder', dominioSimples: { raio: 4 } }));
        expect(screen.getByText('Área de 4 casa(s) em volta')).toBeTruthy();
    });
    it('desligado nao mostra selo Ativo', () => {
        montar(item({ dominioSimples: { raio: 4 }, ativa: false }));
        expect(screen.queryByText('Ativo')).toBeNull();
    });
    it('editar reabre com o raio atual e salva novo', () => {
        montar(item({ dominioSimples: { raio: 4 } }));
        fireEvent.click(screen.getByText(/🛡️ Domínio Simples/));
        expect(screen.getByLabelText(/Área em volta/).value).toBe('4');
        fireEvent.change(screen.getByLabelText(/Área em volta/), { target: { value: '7' } });
        fireEvent.click(screen.getByText('Salvar'));
        expect(salvo()).toEqual({ raio: 7 });
    });
    it('Deixar de ser Dominio Simples remove o campo', () => {
        montar(item({ dominioSimples: { raio: 4 } }));
        fireEvent.click(screen.getByText(/🛡️ Domínio Simples/));
        fireEvent.click(screen.getByText('Deixar de ser Domínio Simples'));
        expect('dominioSimples' in useStore.getState().minhaFicha.poderes[0]).toBe(false);
        expect(salvarFichaSilencioso).toHaveBeenCalled();
    });
    it('botao de remover so existe quando ja configurado', () => {
        montar(item());
        fireEvent.click(screen.getByText(BOTAO));
        expect(screen.queryByText('Deixar de ser Domínio Simples')).toBeNull();
    });
});
