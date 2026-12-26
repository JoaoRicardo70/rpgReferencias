import React from 'react';
import { render, screen, cleanup, fireEvent, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import ElementosPanel from './ElementosPanel';
import useStore, { fichaPadrao } from '../../stores/useStore';

vi.mock('../forca/ForcaPainel', () => ({ default: ({ modo }) => <div data-testid="painel-forca">{modo}</div> }));
vi.mock('../../services/firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(), salvarFichaAlvoSilencioso: vi.fn(), salvarFirebaseImediato: vi.fn(() => Promise.resolve()),
    salvarFichaAlvoImediato: vi.fn(() => Promise.resolve()), iniciarSincronizacaoFichaAlvo: vi.fn(),
    pararSincronizacaoFichaAlvo: vi.fn(), enviarParaFeed: vi.fn(), salvarCamposPersonagem: vi.fn(),
}));

const nova = (acesso) => {
    const f = JSON.parse(JSON.stringify(fichaPadrao));
    if (acesso) f.forcaConexao = { acesso: true, tecnicas: {} };
    return f;
};
const montar = (ficha, isMestre = false) => {
    useStore.setState({ minhaFicha: ficha, meuNome: 'Heroi', isMestre, destaqueSexta: null, rascunhoSexta: null, personagens: {} });
    return render(<ElementosPanel />);
};
const seletor = () => screen.getByRole('combobox', { name: 'Capítulo' });
const opcoes = () => Array.from(seletor().options);
const abrirForca = () => fireEvent.change(seletor(), { target: { value: 'forca' } });

beforeEach(() => vi.clearAllMocks());
afterEach(() => { cleanup(); useStore.setState({ isMestre: false }); });

describe('QA Grimório > Elementos: capítulo A Força', () => {
    it('jogador sem acesso não vê o capítulo', () => {
        montar(nova(false));
        expect(opcoes().map(o => o.value)).not.toContain('forca');
    });
    it.each([['jogador com acesso', true, false], ['Mestre sem acesso na ficha', false, true]])('%s: Capítulo 14 de 14, por último', (_, acesso, mestre) => {
        montar(nova(acesso), mestre);
        expect(opcoes()).toHaveLength(14);
        expect(opcoes().at(-1).value).toBe('forca');
        expect(opcoes().at(-1).textContent).toBe('Capítulo 14 de 14: A Força');
    });
    it('com Pergaminhos Perdidos, a Força vem logo antes', () => {
        const f = nova(true);
        f.ataquesElementais = [{ id: 1, nome: 'X', elemento: 'ElementoInventado' }];
        montar(f);
        expect(opcoes().map(o => o.value).slice(-2)).toEqual(['forca', 'extras']);
    });
    it('escolher o capítulo mostra só o ForcaPainel; voltar traz os elementos', () => {
        montar(nova(true));
        const temElementos = () => !!document.querySelector('.el-afinidades');
        expect(temElementos()).toBe(true);
        abrirForca();
        expect(screen.getByTestId('painel-forca').textContent).toBe('completo');
        expect(temElementos()).toBe(false);
        expect(document.querySelector('form')).toBeNull();
        expect(screen.getByRole('button', { name: 'Próximo capítulo' }).disabled).toBe(true);
        fireEvent.click(screen.getByRole('button', { name: 'Capítulo anterior' }));
        expect(screen.queryByTestId('painel-forca')).toBeNull();
        expect(temElementos()).toBe(true);
    });
    it('Mestre conecta a ficha: o capítulo aparece sem remontar', () => {
        montar(nova(false));
        act(() => { useStore.setState({ minhaFicha: nova(true) }); });
        expect(opcoes().at(-1).value).toBe('forca');
    });
    it('perder o acesso com o capítulo aberto não quebra a tela', () => {
        montar(nova(true));
        abrirForca();
        act(() => { useStore.setState({ minhaFicha: nova(false) }); });
        expect(screen.queryByTestId('painel-forca')).toBeNull();
        expect(seletor()).toBeTruthy();
    });
});
