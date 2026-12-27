import React from 'react';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { ElementosImportadorIA } from './ElementosSubComponents';
import { lerRespostaTecnicas, prepararImportacaoTecnicas } from '../../core/importadorTecnicas';

const ELEMS = ['Fogo', 'Agua', 'Neutro'];
const ctx = { lerImportacao: null, confirmarImportacao: null, nomesElementos: ELEMS, elemSelecionado: 'Neutro' };
vi.mock('./ElementosFormContext', async (importOriginal) => {
    const actual = await importOriginal();
    return { ...actual, useElementosForm: () => ctx };
});
vi.mock('../../stores/useStore');
vi.mock('../../services/firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(), salvarFirebaseImediato: vi.fn(() => Promise.resolve()), uploadImagem: vi.fn(),
}));

const JSON_IA = JSON.stringify({ ataquesElementais: [{ nome: 'Bola', elemento: 'Fogo', danoQtd: 2, danoFaces: 6 }] });
const DIRETO = 'Já tenho o Código Arcano (JSON): colar direto';
const caixaJson = () => screen.queryByPlaceholderText('Cole o Código Arcano (JSON) devolvido pela IA...');
const colar = (value) => fireEvent.change(caixaJson(), { target: { value } });
const ler = () => fireEvent.click(screen.getByText('2. Ler resposta e ver a prévia'));
function abrirDireto() {
    render(<ElementosImportadorIA />);
    fireEvent.click(screen.getByText('Abrir Círculo de Invocação (IA)'));
    fireEvent.click(screen.getByText(DIRETO));
}

beforeEach(() => {
    window.alert = vi.fn();
    Object.assign(navigator, { clipboard: { writeText: vi.fn(() => Promise.resolve()) } });
    ctx.lerImportacao = vi.fn((txt, chave) => {
        const l = lerRespostaTecnicas(txt);
        return l.ok ? { ok: true, itens: prepararImportacaoTecnicas(l.itens, { elementos: ELEMS, elementoPadrao: 'Neutro' }, chave) } : l;
    });
    ctx.confirmarImportacao = vi.fn(() => 1);
});
afterEach(() => cleanup());

describe('ElementosImportadorIA - colar direto', () => {
    it('abre a caixa do JSON sem gerar prompt nem copiar nada', () => {
        abrirDireto();
        expect(caixaJson()).toBeTruthy();
        expect(caixaJson().value).toBe('');
        expect(screen.queryByLabelText('Instrução para a IA')).toBeNull();
        expect(navigator.clipboard.writeText).not.toHaveBeenCalled();
        expect(window.alert).not.toHaveBeenCalled();
        expect(ctx.lerImportacao).not.toHaveBeenCalled();
    });
    it('JSON válido chama lerImportacao e mostra a prévia', () => {
        abrirDireto();
        colar(JSON_IA);
        ler();
        expect(ctx.lerImportacao).toHaveBeenCalledExactlyOnceWith(JSON_IA, 1);
        expect(screen.getByText(/1 de 1 marcados/)).toBeTruthy();
        expect(screen.getByDisplayValue('Bola')).toBeTruthy();
        expect(caixaJson()).toBeNull();
        expect(window.alert).not.toHaveBeenCalled();
    });
    it('JSON inválido alerta o erro e mantém a caixa com o texto', () => {
        abrirDireto();
        colar('lixo {');
        ler();
        const erro = ctx.lerImportacao.mock.results[0].value.erro;
        expect(erro).toBeTruthy();
        expect(window.alert).toHaveBeenCalledExactlyOnceWith(erro);
        expect(caixaJson().value).toBe('lixo {');
        expect(screen.queryByText(/marcados\)/)).toBeNull();
    });
    it('Voltar retorna à fase 1', () => {
        abrirDireto();
        fireEvent.click(screen.getByText('Voltar'));
        expect(screen.getByPlaceholderText(/Cole aqui os manuscritos/)).toBeTruthy();
        expect(screen.getByText(DIRETO)).toBeTruthy();
        expect(caixaJson()).toBeNull();
    });
});
