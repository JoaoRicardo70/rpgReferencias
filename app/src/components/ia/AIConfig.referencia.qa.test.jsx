import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';

vi.mock('firebase/database', () => ({ ref: vi.fn(() => 'REF'), onValue: vi.fn(), set: vi.fn(), get: vi.fn(), update: vi.fn(), runTransaction: vi.fn() }));
vi.mock('../../services/firebase-config', () => ({ db: {}, functions: {}, auth: {} }));
vi.mock('pdfjs-dist', () => ({ GlobalWorkerOptions: {}, version: '0', getDocument: vi.fn() }));
vi.mock('./AIFormContext', () => ({ useAIForm: vi.fn() }));

import { AIConfig } from './AIConfig';
import { useAIForm } from './AIFormContext';
import useStore from '../../stores/useStore';

let ctx;
const registro = { texto: '# Fogo\nx\n# Água\ny\n# Terra\nz' };
beforeEach(() => {
    ctx = {
        isMestre: true, sextaFeiraConfig: null, sextaFeiraMemoria: {}, dialogos: { confirmar: vi.fn().mockResolvedValue(true) },
        carregarReferencia: vi.fn().mockResolvedValue(null), guardarReferencia: vi.fn().mockResolvedValue({ ok: true }),
        removerReferencia: vi.fn().mockResolvedValue(true),
    };
    useAIForm.mockImplementation(() => ctx);
    useStore.setState({ isMestre: true, meuNome: 'Mestre', personagens: {} });
});
afterEach(() => cleanup());
const montar = async () => { await act(async () => { render(<AIConfig />); }); };
const campo = () => screen.getByLabelText('Texto da ficha de referência');

describe('FichaReferenciaConfig', () => {
    it('vazia: aviso e Guardar desabilitado; colar + Guardar chama e mostra resumo e seções', async () => {
        await montar();
        expect(screen.getByText(/Nenhuma ficha guardada para Mestre/)).toBeTruthy();
        expect(screen.getByText('💾 Guardar').disabled).toBe(true);
        ctx.carregarReferencia.mockResolvedValue(registro);
        fireEvent.change(campo(), { target: { value: registro.texto } });
        await act(async () => { fireEvent.click(screen.getByText('💾 Guardar')); });
        expect(ctx.guardarReferencia).toHaveBeenCalledWith('Mestre', registro.texto, { abas: [] });
        expect(screen.getByText(/✅ Guardada:.*3 seções/)).toBeTruthy();
        expect([...document.querySelectorAll('.sexta-referencia-secoes .sexta-referencia-secao-titulo')].map(l => l.textContent)).toEqual(['Fogo', 'Água', 'Terra']);
        expect(campo().value).toBe('');
    });
    it('erro ao guardar mantém o texto', async () => {
        ctx.guardarReferencia.mockResolvedValue({ ok: false, erro: 'Sem rede' });
        await montar();
        fireEvent.change(campo(), { target: { value: 'abc' } });
        await act(async () => { fireEvent.click(screen.getByText('💾 Guardar')); });
        expect(screen.getByRole('status').textContent).toContain('Sem rede');
        expect(campo().value).toBe('abc');
    });
    it.each([[true, 1], [false, 0]])('Apagar com confirmação=%s', async (ok, vezes) => {
        ctx.carregarReferencia.mockResolvedValue(registro);
        ctx.dialogos.confirmar.mockResolvedValue(ok);
        await montar();
        await act(async () => { fireEvent.click(screen.getByText('🗑️ Apagar')); });
        expect(ctx.dialogos.confirmar).toHaveBeenCalled();
        expect(ctx.removerReferencia).toHaveBeenCalledTimes(vezes);
        expect(!!screen.queryByText(/Nenhuma ficha guardada/)).toBe(ok);
    });
    it('Mestre escolhe o personagem', async () => {
        useStore.setState({ personagens: { Bruno: {}, Ana: {} } });
        await montar();
        const sel = screen.getByRole('combobox', { name: 'Personagem' });
        expect([...sel.options].map(o => o.value)).toEqual(['Ana', 'Bruno', 'Mestre']);
        await act(async () => { fireEvent.change(sel, { target: { value: 'Bruno' } }); });
        expect(ctx.carregarReferencia).toHaveBeenLastCalledWith('Bruno');
        fireEvent.change(campo(), { target: { value: 'z' } });
        await act(async () => { fireEvent.click(screen.getByText('💾 Guardar')); });
        expect(ctx.guardarReferencia).toHaveBeenCalledWith('Bruno', 'z', { abas: [] });
    });
    it('jogador também acessa a própria ficha de referência em Config', async () => {
        ctx.isMestre = false;
        useStore.setState({ isMestre: false, meuNome: 'Ana' });
        await montar();
        expect(screen.queryByText('📄 Ficha de referência')).toBeTruthy();
    });
});
