import React from 'react';
import { render, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';

let fichaMock = {};
const adicionarAviso = vi.fn();
const enviarEnsinamento = vi.fn(() => Promise.resolve({ ok: true }));
vi.mock('../Ficha Def/FichaAlvoContext', () => ({
    useFichaAtiva: () => ({ nome: 'Prof', souEuMesmo: true, ficha: fichaMock }),
}));
vi.mock('../../stores/useStore', () => ({
    default: (sel) => sel({ personagens: { Prof: {}, Aluno: {} }, adicionarAviso, cenario: {} }),
    sanitizarNome: (n) => String(n || ''),
}));
vi.mock('../../services/ensinar', () => ({ enviarEnsinamento: (...a) => enviarEnsinamento(...a) }));

import EnsinarBotao from './EnsinarBotao';

const raiz = { id: 1, nome: 'Raiz', categoria: 'habilidade' };
const filha = { id: 2, nome: 'Filha', categoria: 'habilidade', nasceDe: { tipo: 'poder', id: 1 } };
const tec = { id: 9, nome: 'Tec', nasceDe: { tipo: 'poder', id: 1 } };

beforeEach(() => { fichaMock = { poderes: [raiz, filha], ataquesElementais: [tec] }; });
afterEach(() => { cleanup(); vi.clearAllMocks(); });

const abrir = () => {
    render(<EnsinarBotao tipo="poder" item={raiz} />);
    fireEvent.click(screen.getByText(/🎓 Ensinar/));
    fireEvent.click(screen.getByLabelText(/Aluno/, { selector: 'input' }));
};

describe('EnsinarBotao com derivadas', () => {
    it('lista as derivadas marcadas', () => {
        render(<EnsinarBotao tipo="poder" item={raiz} />);
        fireEvent.click(screen.getByText(/🎓 Ensinar/));
        const cb = screen.getByLabelText('Filha');
        expect(cb.checked).toBe(true);
        expect(screen.getByLabelText('Tec').checked).toBe(true);
    });
    it('envia o principal e as derivadas com semFeed', async () => {
        abrir();
        fireEvent.click(screen.getByText('Enviar oferta'));
        await waitFor(() => expect(enviarEnsinamento).toHaveBeenCalledTimes(3));
        const [c1, c2, c3] = enviarEnsinamento.mock.calls.map(c => c[0]);
        expect(c1.item).toBe(raiz);
        expect(c1.semFeed).toBeUndefined();
        expect(c2).toMatchObject({ tipo: 'poder', item: filha, semFeed: true, alunos: ['Aluno'] });
        expect(c3).toMatchObject({ tipo: 'tecnica', item: tec, semFeed: true });
        await waitFor(() => expect(adicionarAviso).toHaveBeenCalled());
        expect(adicionarAviso.mock.calls[0][0]).toContain('2 derivada');
    });
    it('desmarcar pula a derivada', async () => {
        abrir();
        fireEvent.click(screen.getByLabelText('Filha'));
        expect(screen.getByLabelText('Filha').checked).toBe(false);
        fireEvent.click(screen.getByText('Enviar oferta'));
        await waitFor(() => expect(enviarEnsinamento).toHaveBeenCalledTimes(2));
        expect(enviarEnsinamento.mock.calls.map(c => c[0].item)).toEqual([raiz, tec]);
    });
    it('falha do principal nao envia derivadas', async () => {
        enviarEnsinamento.mockResolvedValueOnce({ ok: false, erro: 'ruim' });
        abrir();
        fireEvent.click(screen.getByText('Enviar oferta'));
        await waitFor(() => expect(adicionarAviso).toHaveBeenCalledWith('ruim', 'alerta'));
        expect(enviarEnsinamento).toHaveBeenCalledTimes(1);
    });
    it('sem derivadas nao mostra o grupo', () => {
        fichaMock = { poderes: [raiz] };
        render(<EnsinarBotao tipo="poder" item={raiz} />);
        fireEvent.click(screen.getByText(/🎓 Ensinar/));
        expect(screen.queryByRole('group', { name: /Derivadas/ })).toBeNull();
    });
    it('derivada Singularidade (nao copiavel) nao e listada', () => {
        fichaMock = { poderes: [raiz, { ...filha, categoria: 'singularidade' }] };
        render(<EnsinarBotao tipo="poder" item={raiz} />);
        fireEvent.click(screen.getByText(/🎓 Ensinar/));
        expect(screen.queryByLabelText('Filha')).toBeNull();
    });
});
