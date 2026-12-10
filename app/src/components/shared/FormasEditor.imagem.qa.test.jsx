import React from 'react';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import FormasEditor from './FormasEditor';

vi.mock('../../services/midia-sync', () => ({ reduzirImagem: vi.fn(async (a) => a) }));

const formas = [{ id: 'f1', nome: 'Forma Teste', acumulaFormaBase: true, configs: [{ id: 'c1', nome: 'Padrão', efeitos: [], efeitosPassivos: [] }] }];
const png = new File([new Uint8Array(10)], 'a.png', { type: 'image/png' });

function abrirEdicao() {
    const onSalvarForma = vi.fn();
    const r = render(<FormasEditor formas={formas} onSalvarForma={onSalvarForma} onAtivarForma={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: /FORMAS MÍSTICAS/ }));
    fireEvent.click(screen.getByRole('button', { name: 'EDITAR' }));
    const arquivos = () => r.container.querySelectorAll('input[type="file"]');
    const salvar = () => fireEvent.click(screen.getByRole('button', { name: 'SALVAR FORMA NO COMPÊNDIO' }));
    return { onSalvarForma, arquivos, salvar };
}

beforeEach(() => { window.alert = vi.fn(); });
afterEach(() => cleanup());

describe('FormasEditor - anexar imagem', () => {
    it('imagem da Forma e gravada em imagemUrl', async () => {
        const { onSalvarForma, arquivos, salvar } = abrirEdicao();
        fireEvent.change(arquivos()[0], { target: { files: [png] } });
        await waitFor(() => expect(screen.getByAltText('Preview Forma')).toBeDefined());
        salvar();
        expect(onSalvarForma.mock.calls[0][0].imagemUrl).toMatch(/^data:image\/png;base64,/);
    });
    it('imagem do Modo e gravada na config certa, sem tocar na da Forma', async () => {
        const { onSalvarForma, arquivos, salvar } = abrirEdicao();
        fireEvent.change(arquivos()[1], { target: { files: [png] } });
        await waitFor(() => expect(screen.getByAltText('Preview Modo')).toBeDefined());
        salvar();
        const forma = onSalvarForma.mock.calls[0][0];
        expect(forma.configs[0].imagemUrl).toMatch(/^data:image\/png/);
        expect(forma.imagemUrl).toBe('');
    });
    it('o que foi digitado enquanto a imagem processava nao se perde', async () => {
        const { onSalvarForma, arquivos, salvar } = abrirEdicao();
        fireEvent.change(arquivos()[0], { target: { files: [png] } });
        fireEvent.change(screen.getByPlaceholderText('Ex: Forma dos Pecados'), { target: { value: 'Nome Novo' } });
        await waitFor(() => expect(screen.getByAltText('Preview Forma')).toBeDefined());
        salvar();
        expect(onSalvarForma.mock.calls[0][0]).toMatchObject({ nome: 'Nome Novo', imagemUrl: expect.stringMatching(/^data:/) });
    });
    it('arquivo invalido avisa e nao grava imagem', async () => {
        const { onSalvarForma, arquivos, salvar } = abrirEdicao();
        fireEvent.change(arquivos()[0], { target: { files: [new File(['x'], 'a.txt', { type: 'text/plain' })] } });
        await waitFor(() => expect(window.alert).toHaveBeenCalledWith(expect.stringContaining('PNG, JPG, GIF ou WEBP')));
        salvar();
        expect(onSalvarForma.mock.calls[0][0].imagemUrl).toBe('');
    });
});
