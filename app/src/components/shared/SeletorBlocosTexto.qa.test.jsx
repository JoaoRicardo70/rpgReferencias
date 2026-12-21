import { describe, it, expect, vi, afterEach } from 'vitest';
import React, { useState } from 'react';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import SeletorBlocosTexto, { SeletorBlocosCampo } from './SeletorBlocosTexto';

afterEach(cleanup);
const TEXTO = '# A\num\n# B\ndois\n# C\ntres';
const abrir = () => fireEvent.click(screen.getByRole('button', { name: /Escolher partes/ }));
const caixas = () => screen.getAllByRole('checkbox');
const usar = () => screen.getByRole('button', { name: /Usar só as marcadas/ });

describe('SeletorBlocosTexto', () => {
    it('some com menos de 3 seções', () => {
        for (const t of ['', '# A\num\n# B\ndois']) {
            const { container } = render(<SeletorBlocosTexto texto={t} onAplicar={() => {}} />);
            expect(container.innerHTML).toBe('');
            cleanup();
        }
    });
    it('tudo marcado; Nenhuma desabilita aplicar; Todas remarca', () => {
        const fn = vi.fn();
        render(<SeletorBlocosTexto texto={TEXTO} onAplicar={fn} />);
        abrir();
        expect(caixas().map(c => c.checked)).toEqual([true, true, true]);
        fireEvent.click(screen.getByText('Nenhuma'));
        expect(usar().disabled).toBe(true);
        expect(screen.getByText(/0 de 3/)).toBeTruthy();
        fireEvent.click(screen.getByText('Todas'));
        expect(caixas().every(c => c.checked)).toBe(true);
    });
    it('aplicar passa só o marcado e fecha o painel', () => {
        const fn = vi.fn();
        render(<SeletorBlocosTexto texto={TEXTO} onAplicar={fn} />);
        abrir();
        fireEvent.click(caixas()[1]);
        fireEvent.click(usar());
        expect(fn).toHaveBeenCalledWith('# A\num\n\n# C\ntres', { escolhidos: 2, total: 3 });
        expect(screen.queryByRole('checkbox')).toBeNull();
    });
    it('texto novo remarca tudo', () => {
        const { rerender } = render(<SeletorBlocosTexto texto={TEXTO} onAplicar={() => {}} />);
        abrir();
        fireEvent.click(screen.getByText('Nenhuma'));
        rerender(<SeletorBlocosTexto texto={`${TEXTO}\n# D\nx`} onAplicar={() => {}} />);
        expect(caixas()).toHaveLength(4);
        expect(caixas().every(c => c.checked)).toBe(true);
    });
    it('desativado não abre', () => {
        render(<SeletorBlocosTexto texto={TEXTO} onAplicar={() => {}} desativado />);
        expect(screen.getByRole('button').disabled).toBe(true);
    });
});

function Campo() {
    const [t, setT] = useState(TEXTO);
    return (<><textarea aria-label="campo" value={t} onChange={e => setT(e.target.value)} /><SeletorBlocosCampo texto={t} onTexto={setT} /></>);
}
const campo = () => screen.getByLabelText('campo');
const recortar = (indices) => {
    abrir();
    fireEvent.click(screen.getByText('Todas'));
    indices.forEach(i => fireEvent.click(caixas()[i]));
    fireEvent.click(usar());
};

describe('SeletorBlocosCampo', () => {
    it('troca o campo e ↩️ restaura o texto inteiro', () => {
        render(<Campo />);
        recortar([0, 1]);
        expect(campo().value).toBe('# C\ntres');
        fireEvent.click(screen.getByText('↩️ Texto inteiro'));
        expect(campo().value).toBe(TEXTO);
        expect(screen.queryByText('↩️ Texto inteiro')).toBeNull();
    });
    it('escolher de novo parte do texto inteiro', () => {
        render(<Campo />);
        recortar([0, 1]);
        recortar([1, 2]);
        expect(campo().value).toBe('# A\num');
        fireEvent.click(screen.getByText('↩️ Texto inteiro'));
        expect(campo().value).toBe(TEXTO);
    });
    it('editar o campo depois esquece o original', () => {
        render(<Campo />);
        recortar([0]);
        fireEvent.change(campo(), { target: { value: 'outra coisa' } });
        expect(screen.queryByText('↩️ Texto inteiro')).toBeNull();
        expect(campo().value).toBe('outra coisa');
    });
});
