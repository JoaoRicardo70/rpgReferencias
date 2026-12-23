import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';

vi.mock('firebase/database', () => ({ ref: vi.fn((db, p) => p), onValue: vi.fn(), set: vi.fn(), get: vi.fn(), update: vi.fn(), runTransaction: vi.fn() }));
vi.mock('../../services/firebase-config', () => ({ db: {}, functions: {}, auth: {} }));
vi.mock('./AIFormContext', async (orig) => ({ ...(await orig()), useAIForm: vi.fn() }));

import { AIConfig } from './AIConfig';
import * as modulo from './AIFormContext';
import useStore from '../../stores/useStore';

let ctx;
beforeEach(() => {
    localStorage.clear();
    useStore.setState({ isMestre: false, meuNome: 'Ana', mesaId: 'M1', minhaFicha: {}, personagens: {}, sextaFeiraConfig: null, sextaFeiraMemoria: {}, feedCombate: [] });
    ctx = {
        isMestre: false, sextaFeiraConfig: null, sextaFeiraMemoria: {}, dialogos: { confirmar: vi.fn().mockResolvedValue(true) },
        carregarReferencia: vi.fn().mockResolvedValue(null), removerReferencia: vi.fn(),
        guardarReferencia: vi.fn().mockResolvedValue({ ok: true, abasMarcadas: 2 }),
    };
    modulo.useAIForm.mockImplementation(() => ctx);
});
afterEach(() => cleanup());

const arq = (nome, texto, caminho) => {
    const f = new File([texto], nome);
    f.text = vi.fn().mockResolvedValue(texto);
    if (caminho) Object.defineProperty(f, 'webkitRelativePath', { value: caminho });
    return f;
};
const campo = () => screen.getByLabelText('Texto da ficha de referência');
const status = () => screen.getByRole('status').textContent;
const montar = () => act(async () => { render(<AIConfig />); });
const inputPasta = () => screen.getByLabelText('Abrir pasta de notas');
const inputArquivo = () => screen.getByText('📎 Abrir arquivo').querySelector('input');
const escolher = (input, files) => act(async () => { fireEvent.change(input, { target: { files } }); });
const guardar = () => act(async () => { fireEvent.click(screen.getByText('💾 Guardar')); });

describe('FichaReferenciaConfig - pasta de notas', () => {
    it('pasta: monta uma seção por nota, ignora o que não serve (sem ler) e guarda com { abas }', async () => {
        await montar();
        const png = arq('f.png', 'x', 'Cofre/f.png');
        const oculto = arq('w.md', 'x', 'Cofre/.obsidian/w.md');
        await escolher(inputPasta(), [arq('Katon.md', 'fogo', 'Cofre/Técnicas/Katon.md'), arq('Bio.md', 'ninja', 'Cofre/Bio.md'), png, oculto]);
        const texto = '# Bio\n\nninja\n\n# Técnicas / Katon\n\nfogo';
        expect(campo().value).toBe(texto);
        expect(status()).toContain('📁 2 nota(s) carregada(s)');
        expect(status()).toContain('2 arquivo(s) que não são nota');
        expect(png.text).not.toHaveBeenCalled();
        expect(oculto.text).not.toHaveBeenCalled();
        await guardar();
        expect(ctx.guardarReferencia).toHaveBeenCalledWith('Ana', texto, { abas: ['Bio', 'Técnicas / Katon'] });
    });
    it('"Abrir arquivo" com várias notas (sem webkitRelativePath)', async () => {
        await montar();
        await escolher(inputArquivo(), [arq('b.md', 'B'), arq('a.txt', 'A')]);
        expect(campo().value).toBe('# a\n\nA\n\n# b\n\nB');
        expect(status()).toContain('📁 2 nota(s)');
        await guardar();
        expect(ctx.guardarReferencia).toHaveBeenCalledWith('Ana', '# a\n\nA\n\n# b\n\nB', { abas: ['a', 'b'] });
    });
    it('um arquivo só continua no caminho antigo (sem abas)', async () => {
        await montar();
        await escolher(inputArquivo(), [arq('a.md', 'conteúdo')]);
        expect(campo().value).toBe('conteúdo');
        expect(status()).toContain('📎 a.md carregado');
        await guardar();
        expect(ctx.guardarReferencia).toHaveBeenCalledWith('Ana', 'conteúdo', { abas: [] });
    });
    it('texto editado depois de abrir a pasta: guarda sem abas', async () => {
        await montar();
        await escolher(inputPasta(), [arq('a.md', 'A', 'C/a.md')]);
        fireEvent.change(campo(), { target: { value: 'outro' } });
        await guardar();
        expect(ctx.guardarReferencia).toHaveBeenCalledWith('Ana', 'outro', { abas: [] });
    });
    it('pasta sem notas: avisa e não apaga o que estava digitado', async () => {
        await montar();
        fireEvent.change(campo(), { target: { value: 'rascunho' } });
        await escolher(inputPasta(), [arq('f.png', 'x', 'C/f.png'), arq('v.md', '  ', 'C/v.md')]);
        expect(status()).toContain('Não achei notas com texto');
        expect(campo().value).toBe('rascunho');
    });
    it('escolha vazia não faz nada', async () => {
        await montar();
        await escolher(inputPasta(), []);
        expect(screen.queryByRole('status')).toBeNull();
    });
    it('erro de leitura avisa', async () => {
        await montar();
        const f = arq('a.md', 'x', 'C/a.md');
        f.text = () => Promise.reject(new Error('x'));
        await escolher(inputPasta(), [f]);
        expect(status()).toContain('Não consegui ler essas notas');
    });
    it('acima do limite: avisa quantas ficaram de fora', async () => {
        await montar();
        await escolher(inputPasta(), Array.from({ length: 302 }, (_, i) => arq(`n${i}.md`, 'x', `C/n${i}.md`)));
        expect(status()).toContain('300 nota(s)');
        expect(status()).toContain('2 nota(s) passaram do limite de 300');
    });
    it('mestre troca de personagem durante a leitura: descarta o resultado', async () => {
        useStore.setState({ isMestre: true, personagens: { Bia: {}, Ana: {} } });
        ctx.isMestre = true;
        await montar();
        let soltar;
        const f = arq('a.md', 'x', 'C/a.md');
        f.text = () => new Promise(r => { soltar = r; });
        await escolher(inputPasta(), [f]);
        fireEvent.change(screen.getByRole('combobox', { name: 'Personagem' }), { target: { value: 'Bia' } });
        await act(async () => { soltar('segredo da Ana'); });
        expect(campo().value).toBe('');
    });
});
