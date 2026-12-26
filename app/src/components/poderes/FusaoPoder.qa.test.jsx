import React from 'react';
import { render, screen, cleanup, act, fireEvent, within } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import PoderesPanel from './PoderesPanel';
import { FusaoPainel, FusaoNoCartao } from './FusaoPoder';
import { FichaAlvoProvider } from '../Ficha Def/FichaAlvoContext';
import useStore, { fichaPadrao } from '../../stores/useStore';
import { definirFusaoPerfeita } from '../../core/fusao';
import * as sync from '../../services/firebase-sync';

vi.mock('../../services/firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(),
    salvarFirebaseImediato: vi.fn(() => Promise.resolve()),
    salvarFichaAlvoSilencioso: vi.fn(),
    salvarFichaAlvoImediato: vi.fn(() => Promise.resolve()),
    iniciarSincronizacaoFichaAlvo: vi.fn(),
    pararSincronizacaoFichaAlvo: vi.fn(),
    uploadImagem: vi.fn(() => Promise.resolve('https://exemplo.com/img.png')),
    enviarParaFeed: vi.fn(),
}));

const NOMES = ['Espírito do Vento', 'Espírito do Gelo', 'Chama', 'Terra', 'Raio'];
const forma = (i, valor = 50) => ({ id: i + 1, nome: NOMES[i], categoria: 'forma', ativa: false, efeitos: [{ nome: 'Poder', atributo: 'poder_direto', propriedade: 'mformas', valor: String(valor) }], efeitosPassivos: [] });
const fichaDe = (poderes) => ({ ...JSON.parse(JSON.stringify(fichaPadrao)), poderes });
function semear(n = 2, extra = {}) {
    useStore.setState({ minhaFicha: fichaDe(Array.from({ length: n }, (_, i) => forma(i))), meuNome: 'Heroi', isMestre: false, pastasAbertasPoder: {}, rascunhosPoder: {}, poderEditandoId: null, destaqueSexta: null, personagens: {}, avisosAcao: [], ...extra });
}
const poderes = () => useStore.getState().minhaFicha.poderes;
const fusao = () => poderes().find(p => p.fusao);
const abrir = () => fireEvent.click(screen.getByRole('button', { name: /Fundir Poderes e Formas/ }));
const marcar = (nome) => fireEvent.click(screen.getByRole('checkbox', { name: new RegExp(nome) }));
const nomear = (v) => fireEvent.change(screen.getByLabelText('Nome da Fusão'), { target: { value: v } });
const botaoFundir = () => screen.getByRole('button', { name: '🔀 Fundir' });
const criar = (nome = 'Mergulho Duplo') => { abrir(); marcar(NOMES[0]); marcar(NOMES[1]); nomear(nome); fireEvent.click(botaoFundir()); };
const Cartao = () => { const p = useStore(s => s.minhaFicha.poderes.find(x => x.fusao)); return p ? <FusaoNoCartao poder={p} /> : null; };
const Tudo = () => <><FusaoPainel /><Cartao /></>;

beforeEach(() => { vi.clearAllMocks(); vi.spyOn(window, 'confirm').mockReturnValue(true); vi.spyOn(window, 'alert').mockImplementation(() => {}); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('FusaoPainel', () => {
    it('com menos de dois itens não aparece', () => {
        semear(1);
        render(<FusaoPainel />);
        expect(screen.queryByRole('button')).toBeNull();
    });

    it('escolher mostra a prévia dos dois estados', () => {
        semear();
        const { container } = render(<FusaoPainel />);
        abrir();
        expect(container.querySelector('.fusao-previa')).toBeNull();
        expect(screen.queryByRole('alert')).toBeNull();
        expect(botaoFundir().disabled).toBe(true);
        marcar(NOMES[0]);
        expect(container.querySelector('.fusao-previa')).toBeNull();
        marcar(NOMES[1]);
        const [imp, perf] = container.querySelectorAll('.fusao-previa-lado');
        expect(imp.querySelectorAll('li')).toHaveLength(2);
        expect(perf.querySelectorAll('li')).toHaveLength(1);
        expect(perf.textContent).toContain('2500');
        expect(botaoFundir().disabled).toBe(true);
        nomear('   ');
        expect(botaoFundir().disabled).toBe(true);
        nomear('X');
        expect(botaoFundir().disabled).toBe(false);
    });

    it('limite de quatro: o quinto trava e libera ao desmarcar', () => {
        semear(5);
        render(<FusaoPainel />);
        abrir();
        NOMES.slice(0, 4).forEach(marcar);
        const quinto = () => screen.getByRole('checkbox', { name: /Raio/ });
        expect(quinto().disabled).toBe(true);
        expect(screen.getByRole('checkbox', { name: /Chama/ }).disabled).toBe(false);
        marcar('Chama');
        expect(quinto().disabled).toBe(false);
    });

    it('criar grava, salva, avisa e fecha', () => {
        semear();
        render(<FusaoPainel />);
        criar();
        expect(fusao()).toMatchObject({ nome: 'Mergulho Duplo', ativa: false, categoria: 'forma' });
        expect(sync.salvarFichaSilencioso).toHaveBeenCalledTimes(1);
        expect(useStore.getState().avisosAcao.at(-1).texto).toContain('Mergulho Duplo');
        expect(screen.queryByRole('checkbox')).toBeNull();
    });

    it('nome repetido: avisa, não salva e mantém o escolhido', () => {
        semear();
        render(<FusaoPainel />);
        criar('espirito do vento');
        expect(poderes()).toHaveLength(2);
        expect(sync.salvarFichaSilencioso).not.toHaveBeenCalled();
        expect(useStore.getState().avisosAcao.at(-1).tipo).toBe('alerta');
        expect(screen.getByRole('checkbox', { name: /Gelo/ }).checked).toBe(true);
    });

    it('sobreposição (Fusão + origem): mostra o motivo e trava o botão', () => {
        semear();
        render(<FusaoPainel />);
        criar();
        abrir(); marcar('Mergulho Duplo'); marcar(NOMES[0]); nomear('Outra');
        expect(screen.getByRole('alert').textContent).toContain('origem em comum');
        expect(botaoFundir().disabled).toBe(true);
    });

    it('categorias: Infinity trava a escolha; Singularidade nem aparece', () => {
        semear(3);
        useStore.getState().updateFicha((f) => { f.poderes[0].categoria = 'infinity'; f.poderes[2].categoria = 'singularidade'; });
        render(<FusaoPainel />);
        abrir();
        expect(screen.queryByRole('checkbox', { name: /Chama/ })).toBeNull();
        marcar(NOMES[0]); marcar(NOMES[1]); nomear('X');
        const vira = screen.getByLabelText('Vira');
        expect([...vira.options].map(o => o.value)).toEqual(['infinity']);
        fireEvent.click(botaoFundir());
        expect(fusao().categoria).toBe('infinity');
    });

    it('cancelar limpa a escolha e o nome', () => {
        semear();
        render(<FusaoPainel />);
        abrir(); marcar(NOMES[0]); nomear('Rascunho');
        fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
        abrir();
        expect(screen.getByRole('checkbox', { name: /Vento/ }).checked).toBe(false);
        expect(screen.getByLabelText('Nome da Fusão').value).toBe('');
    });

    it('ficha de outro personagem: cria e libera na ficha dele', () => {
        semear(2, { isMestre: true, personagens: { Vilao: fichaDe([forma(2, 3), forma(3, 4)]) } });
        const DoAlvo = () => { const p = useStore(s => s.personagens.Vilao.poderes.find(x => x.fusao)); return p ? <FusaoNoCartao poder={p} /> : null; };
        render(<FichaAlvoProvider nome="Vilao"><FusaoPainel /><DoAlvo /></FichaAlvoProvider>);
        abrir(); marcar('Chama'); marcar('Terra'); nomear('Do Vilao'); fireEvent.click(botaoFundir());
        const doAlvo = () => useStore.getState().personagens.Vilao.poderes.find(p => p.fusao);
        expect(doAlvo().nome).toBe('Do Vilao');
        expect(poderes()).toHaveLength(2);
        expect(sync.salvarFichaAlvoSilencioso).toHaveBeenCalledWith('Vilao');
        fireEvent.click(screen.getByRole('button', { name: /Liberar Fusão Perfeita/ }));
        expect(doAlvo().fusao.perfeita).toBe(true);
        expect(sync.salvarFichaSilencioso).not.toHaveBeenCalled();
    });
});

describe('FusaoNoCartao', () => {
    it('jogador não vê o botão de liberar', () => {
        semear();
        render(<Tudo />);
        criar();
        expect(screen.getByText(/Fusão Imperfeita: Espírito do Vento \+ Espírito do Gelo/)).toBeTruthy();
        expect(screen.queryByRole('button', { name: /Liberar|Voltar para/ })).toBeNull();
        expect(screen.getByRole('button', { name: /Refazer/ })).toBeTruthy();
    });

    it('Mestre libera e volta', () => {
        semear(2, { isMestre: true });
        render(<Tudo />);
        criar();
        fireEvent.click(screen.getByRole('button', { name: /Liberar Fusão Perfeita/ }));
        expect(fusao().fusao.perfeita).toBe(true);
        expect(screen.getByText(/Fusão Perfeita: /)).toBeTruthy();
        fireEvent.click(screen.getByRole('button', { name: 'Voltar para Imperfeita' }));
        expect(fusao().fusao.perfeita).toBe(false);
        expect(sync.salvarFichaSilencioso).toHaveBeenCalledTimes(3);
    });

    it('refazer: recusar não muda; aceitar usa os valores novos', () => {
        semear();
        render(<Tudo />);
        criar();
        act(() => { useStore.getState().updateFicha((f) => { f.poderes[0].efeitos[0].valor = '70'; }); });
        sync.salvarFichaSilencioso.mockClear();
        window.confirm.mockReturnValueOnce(false);
        fireEvent.click(screen.getByRole('button', { name: /Refazer/ }));
        expect(window.confirm.mock.calls[0][0]).toContain('Mergulho Duplo');
        expect(fusao().efeitos[0].valor).toBe('50');
        expect(sync.salvarFichaSilencioso).not.toHaveBeenCalled();
        fireEvent.click(screen.getByRole('button', { name: /Refazer/ }));
        expect(fusao().efeitos[0].valor).toBe('70');
        expect(sync.salvarFichaSilencioso).toHaveBeenCalledTimes(1);
    });

    it('refazer com origem apagada: avisa e não salva', () => {
        semear();
        render(<Tudo />);
        criar();
        act(() => { useStore.getState().updateFicha((f) => { f.poderes.splice(0, 1); }); });
        sync.salvarFichaSilencioso.mockClear();
        fireEvent.click(screen.getByRole('button', { name: /Refazer/ }));
        expect(useStore.getState().avisosAcao.at(-1).texto).toContain('não está mais na ficha');
        expect(sync.salvarFichaSilencioso).not.toHaveBeenCalled();
    });
});

describe('Grimório (PoderesPanel)', () => {
    const irParaFormas = () => {
        fireEvent.click(screen.getByRole('tab', { name: /Formas/ }));
        const pasta = screen.getByRole('button', { name: /Sem Pasta/ });
        if (pasta.getAttribute('aria-expanded') !== 'true') fireEvent.click(pasta);
    };
    const cartao = (nome) => screen.getByRole('article', { name: nome });
    const botao = (nome) => cartao(nome).querySelector('button[aria-pressed].grimorio-btn');
    const ligados = () => poderes().filter(p => p.ativa).map(p => p.nome);
    const reescrever = (nome) => {
        const art = cartao(nome);
        fireEvent.click(within(art).getByRole('button', { name: /Gerenciar/ }));
        fireEvent.click(within(art).getByRole('button', { name: 'Reescrever' }));
        return screen.getByRole('button', { name: /Concluir Revisão/ });
    };

    it('o botão do cartão: a Fusão desliga as origens e vice-versa', () => {
        semear(3);
        render(<PoderesPanel />);
        criar();
        irParaFormas();
        NOMES.slice(0, 3).forEach(n => fireEvent.click(botao(n)));
        fireEvent.click(botao('Mergulho Duplo'));
        expect(ligados().sort()).toEqual(['Chama', 'Mergulho Duplo']);
        fireEvent.click(botao(NOMES[1]));
        expect(ligados().sort()).toEqual(['Chama', NOMES[1]].sort());
        expect(within(cartao('Mergulho Duplo')).getByText(/Fusão Imperfeita/)).toBeTruthy();
    });

    it('o cartão mostra 2500 com a Perfeita liberada', () => {
        semear(2, { isMestre: true });
        render(<PoderesPanel />);
        criar();
        irParaFormas();
        expect(cartao('Mergulho Duplo').textContent).not.toContain('2500');
        fireEvent.click(within(cartao('Mergulho Duplo')).getByRole('button', { name: /Liberar Fusão Perfeita/ }));
        expect(cartao('Mergulho Duplo').textContent).toContain('2500');
    });

    it('Perfeita liberada no meio da edição: salvar não perde nada', async () => {
        semear();
        render(<PoderesPanel />);
        criar();
        irParaFormas();
        const antes = JSON.parse(JSON.stringify(fusao()));
        const salvar = reescrever('Mergulho Duplo');
        act(() => { useStore.getState().updateFicha((f) => { definirFusaoPerfeita(f, antes.id, true); }); });
        await act(async () => { fireEvent.click(salvar); });
        expect(poderes()).toHaveLength(3);
        expect(fusao().fusao).toEqual({ ...antes.fusao, perfeita: true });
        expect(fusao().efeitos).toEqual(antes.efeitos);
    });

    it('renomear a origem pelo formulário atualiza o nome na Fusão', async () => {
        semear();
        render(<PoderesPanel />);
        criar();
        irParaFormas();
        const salvar = reescrever(NOMES[0]);
        fireEvent.change(screen.getAllByDisplayValue(NOMES[0])[0], { target: { value: 'Brisa' } });
        await act(async () => { fireEvent.click(salvar); });
        expect(fusao().fusao.origens.map(o => o.nome)).toEqual(['Brisa', NOMES[1]]);
    });
});
