import React from 'react';
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('../../services/firebase-sync', async (importOriginal) => ({
    ...(await importOriginal()),
    salvarFichaSilencioso: vi.fn(), salvarFichaAlvoSilencioso: vi.fn(), enviarParaFeed: vi.fn(),
}));
vi.mock('../../services/habilidadesEfeitos', () => ({
    aplicarEfeitosDaHabilidade: vi.fn(() => ({ textos: [], textosMestre: [] })),
    habilidadeAgride: () => false, motivoNaoAgredir: () => '',
}));
vi.mock('../../services/invocacao', () => ({
    invocarCopias: vi.fn(() => Promise.resolve({ nomes: ['a', 'b'], quantidade: 2, rolagem: '' })),
    dispensarInvocacoes: vi.fn(() => Promise.resolve(['a'])),
}));
vi.mock('../../hooks/useGastarAcao', () => ({ default: () => () => true }));
vi.mock('../shared/useCegueira', () => ({ default: () => null, useNomeNaTela: () => (n) => n, mascararNomesAgora: (t) => t }));

import useStore from '../../stores/useStore';
import { salvarFichaSilencioso, enviarParaFeed } from '../../services/firebase-sync';
import { aplicarEfeitosDaHabilidade } from '../../services/habilidadesEfeitos';
import { invocarCopias, dispensarInvocacoes } from '../../services/invocacao';
import EfeitosHabilidadeCampos, { efeitosParaFormulario } from './EfeitosHabilidadeCampos';
import { UsoDiretoUsar } from './UsoDireto';
import AnulacoesNaFicha from '../ficha/AnulacoesNaFicha';
import MarcasEditor from '../shared/MarcasEditor';

const base = useStore.getState();
beforeEach(() => { vi.clearAllMocks(); useStore.setState(base, true); });
afterEach(() => cleanup());

describe('EfeitosHabilidadeCampos anula/invoca', () => {
    const Caixa = ({ inicial = {}, ver, com = true }) => {
        const [f, setF] = React.useState(() => efeitosParaFormulario(inicial));
        ver.f = f;
        return <EfeitosHabilidadeCampos f={f} mudar={(c, v) => setF(a => ({ ...a, [c]: v }))} comAnulaInvoca={com} />;
    };
    const abrir = () => fireEvent.click(screen.getByRole('button', { name: /Efeitos automáticos/ }));

    it('sem comAnulaInvoca não mostra os campos', () => {
        render(<Caixa ver={{}} com={false} />);
        abrir();
        expect(screen.queryByText(/Anula no alvo/)).toBeNull();
        expect(screen.queryByLabelText(/Invoca cópias/)).toBeNull();
    });
    it('marca as duas anulações', () => {
        const ver = {};
        render(<Caixa ver={ver} />);
        abrir();
        fireEvent.click(screen.getByLabelText('uma habilidade'));
        fireEvent.click(screen.getByLabelText(/um atributo/));
        expect(ver.f.anula).toEqual({ habilidade: true, atributo: true });
    });
    it('invoca: liga com padrão, edita e desliga', () => {
        const ver = {};
        render(<Caixa ver={ver} />);
        abrir();
        fireEvent.click(screen.getByLabelText(/Invoca cópias/));
        expect(ver.f.invoca).toEqual({ quantidade: '1d4', nome: 'Sombra', imunidade: 'nenhuma' });
        fireEvent.change(screen.getByLabelText('Quantas cópias'), { target: { value: '3' } });
        fireEvent.change(screen.getByLabelText('Nome das cópias'), { target: { value: 'Clone' } });
        fireEvent.click(screen.getByLabelText('invisíveis'));
        fireEvent.change(screen.getByLabelText('Imunidade das cópias'), { target: { value: 'exceto_selo' } });
        expect(ver.f.invoca).toEqual({ quantidade: '3', nome: 'Clone', invisivel: true, imunidade: 'exceto_selo' });
        fireEvent.click(screen.getByLabelText(/Invoca cópias/));
        expect(ver.f.invoca).toBeNull();
    });
    it('já configurado abre sozinho', () => {
        render(<Caixa ver={{}} inicial={{ anula: { atributo: true } }} />);
        expect(screen.getByLabelText(/um atributo/).checked).toBe(true);
    });
});

describe('AnulacoesNaFicha', () => {
    const preparar = (isMestre, anulacoes) => useStore.setState({ meuNome: 'H', isMestre, minhaFicha: { ...base.minhaFicha, ...(anulacoes ? { anulacoes } : {}) } });
    const lista = [{ id: 'a', atributo: 'forca', fonte: 'Natsu' }, { id: 'b', atributo: 'destreza' }];

    it('sem anulações não renderiza', () => {
        preparar(true);
        expect(render(<AnulacoesNaFicha />).container.innerHTML).toBe('');
    });
    it('jogador vê mas não tira', () => {
        preparar(false, lista);
        render(<AnulacoesNaFicha />);
        expect(screen.getByText(/Força anulado\(a\) por Natsu/)).toBeTruthy();
        expect(screen.queryByRole('button')).toBeNull();
    });
    it('Mestre tira uma a uma; a última apaga o campo e salva', () => {
        preparar(true, lista);
        render(<AnulacoesNaFicha />);
        fireEvent.click(screen.getAllByRole('button')[0]);
        expect(useStore.getState().minhaFicha.anulacoes.map(a => a.id)).toEqual(['b']);
        fireEvent.click(screen.getByRole('button'));
        expect('anulacoes' in useStore.getState().minhaFicha).toBe(false);
        expect(salvarFichaSilencioso).toHaveBeenCalledTimes(2);
    });
});

describe('MarcasEditor', () => {
    const preparar = (marcas) => useStore.setState({ meuNome: 'H', minhaFicha: { ...base.minhaFicha, inventario: [{ id: 5, nome: 'Kunai', ...(marcas ? { marcas } : {}) }] } });
    const item = () => useStore.getState().minhaFicha.inventario[0];

    it('marca e desmarca, apagando o campo', () => {
        preparar();
        render(<MarcasEditor colecao="inventario" itemId="5" />);
        fireEvent.click(screen.getByRole('checkbox'));
        expect(item().marcas).toEqual(['selo']);
        fireEvent.click(screen.getByRole('checkbox'));
        expect('marcas' in item()).toBe(false);
        expect(salvarFichaSilencioso).toHaveBeenCalledTimes(2);
    });
    it('sinônimo salvo aparece marcado; item inexistente não renderiza', () => {
        preparar(['Fuuinjutsu']);
        render(<MarcasEditor colecao="inventario" itemId={5} />);
        expect(screen.getByRole('checkbox').checked).toBe(true);
        cleanup();
        expect(render(<MarcasEditor colecao="inventario" itemId={99} />).container.innerHTML).toBe('');
    });
});

describe('UsoDiretoUsar - anular e invocar', () => {
    const alvo = { poderes: [{ id: 1, nome: 'Sharingan' }, { id: 2, nome: 'Tsukuyomi', secreta: true }], ataquesElementais: [{ id: 3, nome: 'Katon' }] };
    const preparar = (direto, { isMestre = false, personagens = {} } = {}) => {
        const poder = { id: 9, nome: 'Rinnegan', uso: 'direto', direto };
        useStore.setState({ meuNome: 'H', isMestre, minhaFicha: { ...base.minhaFicha, poderes: [poder] }, personagens: { V: alvo, ...personagens }, cenario: {} });
        render(<UsoDiretoUsar poder={poder} />);
        return poder;
    };
    const mirar = () => {
        fireEvent.click(screen.getByRole('button', { name: /Usar Rinnegan/ }));
        fireEvent.click(screen.getByRole('button', { name: 'V' }));
    };
    const anula = { anula: { habilidade: true, atributo: true } };
    const confirmar = () => fireEvent.click(screen.getByRole('button', { name: 'Confirmar' }));
    const habilidades = () => screen.getByLabelText(/Habilidade/);
    const opcoes = () => [...habilidades().options].map(o => o.textContent);

    it('jogador não vê habilidade secreta do alvo', () => {
        preparar(anula);
        mirar();
        expect(opcoes()).toEqual(['— nenhuma —', 'Sharingan', 'Katon (Técnica)']);
    });
    it('sem escolher nada, avisa e não usa', () => {
        preparar(anula);
        mirar();
        confirmar();
        expect(screen.getByRole('status').textContent).toContain('Escolha');
        expect(aplicarEfeitosDaHabilidade).not.toHaveBeenCalled();
    });
    it('Mestre escolhe a secreta: vai marcada como secreta, com alvoRef', async () => {
        preparar(anula, { isMestre: true });
        mirar();
        fireEvent.change(habilidades(), { target: { value: 'poderes:2' } });
        confirmar();
        await waitFor(() => expect(aplicarEfeitosDaHabilidade).toHaveBeenCalled());
        expect(aplicarEfeitosDaHabilidade.mock.calls[0][0].anulacao).toEqual({ ref: { campo: 'poderes', id: 2, nome: 'Tsukuyomi', secreta: true }, alvoRef: 'V' });
    });
    it('habilidade pública + atributo', async () => {
        preparar(anula);
        mirar();
        fireEvent.change(habilidades(), { target: { value: 'ataquesElementais:3' } });
        fireEvent.change(screen.getByLabelText(/Atributo/), { target: { value: 'forca' } });
        confirmar();
        await waitFor(() => expect(aplicarEfeitosDaHabilidade).toHaveBeenCalled());
        expect(aplicarEfeitosDaHabilidade.mock.calls[0][0].anulacao).toEqual({ ref: { campo: 'ataquesElementais', id: 3, nome: 'Katon' }, alvoRef: 'V', atributo: 'forca' });
    });
    it('invoca com o alvo designado e conta no Feed', async () => {
        preparar({ invoca: { quantidade: 2 } });
        mirar();
        confirmar();
        await waitFor(() => expect(enviarParaFeed).toHaveBeenCalled());
        expect(invocarCopias.mock.calls[0][0]).toMatchObject({ dono: 'H', alvo: 'V' });
        expect(enviarParaFeed.mock.calls[0][0].texto).toContain('2 Sombras atacam V');
    });
    it('invisíveis: o Feed público não conta; vai no texto do Mestre', async () => {
        preparar({ invoca: { quantidade: 2, invisivel: true } });
        mirar();
        confirmar();
        await waitFor(() => expect(enviarParaFeed).toHaveBeenCalled());
        const msg = enviarParaFeed.mock.calls[0][0];
        expect(msg.texto).not.toContain('Sombra');
        expect(msg.textoMestre).toContain('2 Sombras');
    });
    it('erro da invocação aparece no aviso', async () => {
        invocarCopias.mockResolvedValueOnce({ erro: 'Sem conexão com a mesa.' });
        preparar({ invoca: { quantidade: 1 } });
        mirar();
        confirmar();
        await waitFor(() => expect(screen.getByRole('status').textContent).toContain('Sem conexão'));
    });
    it('botão Dispensar: invisíveis não contam quantas no Feed', async () => {
        preparar({ invoca: { quantidade: 1, invisivel: true } }, { personagens: { C: { invocacao: { dono: 'H', fonte: { id: 9 } } } } });
        fireEvent.click(screen.getByRole('button', { name: /Dispensar 1/ }));
        await waitFor(() => expect(enviarParaFeed).toHaveBeenCalled());
        expect(dispensarInvocacoes).toHaveBeenCalledWith('H', 9);
        expect(enviarParaFeed.mock.calls[0][0].texto).toBe('👥 H dispensou as cópias de Rinnegan.');
    });
});
