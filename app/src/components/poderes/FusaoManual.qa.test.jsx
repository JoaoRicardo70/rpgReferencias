import React from 'react';
import { render, screen, cleanup, act, fireEvent, within } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import PoderesPanel from './PoderesPanel';
import { FusaoNoCartao } from './FusaoPoder';
import useStore, { fichaPadrao } from '../../stores/useStore';
import { criarFusao, definirFusaoPerfeita } from '../../core/fusao';
import { getPoderDiretoMultiplier } from '../../core/poder';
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

const forma = (id, nome, efeitos) => ({ id, nome, categoria: 'forma', ativa: false, efeitos, efeitosPassivos: [] });
const ef = (propriedade, valor) => ({ nome: 'Poder', atributo: 'poder_direto', propriedade, valor: String(valor) });
const semear = (efeitos = () => [ef('mformas', 50)], isMestre = false) => {
    const ficha = { ...JSON.parse(JSON.stringify(fichaPadrao)), poderes: [forma(1, 'Espírito do Vento', efeitos()), forma(2, 'Espírito do Gelo', efeitos())] };
    useStore.setState({ minhaFicha: ficha, meuNome: 'Heroi', isMestre, pastasAbertasPoder: {}, rascunhosPoder: {}, poderEditandoId: null, destaqueSexta: null, personagens: {}, avisosAcao: [] });
    useStore.getState().updateFicha((f) => { criarFusao(f, { ids: ['1', '2'], nome: 'Mergulho Duplo', agora: 900 }); });
};
const fusao = () => useStore.getState().minhaFicha.poderes.find(p => p.fusao);
const mult = () => {
    const f = JSON.parse(JSON.stringify(useStore.getState().minhaFicha));
    f.poderes.forEach(p => { p.ativa = !!p.fusao; });
    return getPoderDiretoMultiplier(f);
};
const Cartao = () => { const p = useStore(s => s.minhaFicha.poderes.find(x => x.fusao)); return <FusaoNoCartao poder={p} />; };
const campos = () => screen.queryAllByRole('textbox');
const campo = () => screen.getByRole('textbox');
const digitar = (v, el = campo()) => { fireEvent.change(el, { target: { value: v } }); fireEvent.blur(el); };
const salvou = () => sync.salvarFichaSilencioso.mock.calls.length;
const avisos = () => useStore.getState().avisosAcao;

beforeEach(() => { vi.clearAllMocks(); vi.spyOn(window, 'confirm').mockReturnValue(true); vi.spyOn(window, 'alert').mockImplementation(() => {}); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('campo do valor da Imperfeita', () => {
    it('começa vazio com a soma de sugestão; digitar e sair grava e salva uma vez', () => {
        semear();
        render(<Cartao />);
        expect(campo().value).toBe('');
        expect(campo().placeholder).toBe('100');
        fireEvent.change(campo(), { target: { value: '300' } });
        expect(salvou()).toBe(0);
        fireEvent.blur(campo());
        expect(salvou()).toBe(1);
        expect(mult()).toBe(300);
        expect(campo().value).toBe('300');
        fireEvent.blur(campo());
        expect(salvou()).toBe(1);
        expect(avisos()).toHaveLength(0);
    });

    it('Enter grava; outra tecla não', () => {
        semear();
        render(<Cartao />);
        campo().focus();
        fireEvent.change(campo(), { target: { value: '2,5' } });
        fireEvent.keyDown(campo(), { key: 'a' });
        expect(salvou()).toBe(0);
        fireEvent.keyDown(campo(), { key: 'Enter' });
        expect(salvou()).toBe(1);
        expect(campo().value).toBe('2,5');
        expect(mult()).toBe(2.5);
    });

    it.each(['0', '0,5', 'abc', 'Infinity', '-4'])('inválido "%s": avisa, volta ao anterior e não salva', (v) => {
        semear();
        render(<Cartao />);
        digitar(v);
        expect(campo().value).toBe('');
        digitar('300');
        sync.salvarFichaSilencioso.mockClear();
        useStore.setState({ avisosAcao: [] });
        digitar(v);
        expect(campo().value).toBe('300');
        expect(avisos()).toHaveLength(1);
        expect(avisos()[0].tipo).toBe('alerta');
        expect(salvou()).toBe(0);
        expect(mult()).toBe(300);
    });

    it('"300,0" igual ao atual não avisa nem salva; vazio sem manual também não', () => {
        semear();
        render(<Cartao />);
        digitar('  ');
        expect(salvou()).toBe(0);
        expect(campo().value).toBe('');
        digitar('300');
        digitar('300,0');
        expect(campo().value).toBe('300');
        expect(salvou()).toBe(1);
        expect(avisos()).toHaveLength(0);
    });

    it('apagar volta à soma e salva', () => {
        semear();
        render(<Cartao />);
        digitar('300');
        digitar('');
        expect(salvou()).toBe(2);
        expect(fusao().fusao).not.toHaveProperty('manuais');
        expect(mult()).toBe(100);
    });

    it('some na Perfeita e volta preenchido na Imperfeita', () => {
        semear(undefined, true);
        render(<Cartao />);
        digitar('300');
        fireEvent.click(screen.getByRole('button', { name: /Liberar Fusão Perfeita/ }));
        expect(campos()).toHaveLength(0);
        expect(mult()).toBe(2500);
        fireEvent.click(screen.getByRole('button', { name: 'Voltar para Imperfeita' }));
        expect(campo().value).toBe('300');
        expect(mult()).toBe(300);
    });

    it('acompanha mudança vinda de fora (sincronização)', () => {
        semear();
        render(<Cartao />);
        digitar('300');
        act(() => { useStore.getState().updateFicha((f) => { f.poderes[2].fusao.manuais[0].valor = '900'; }); });
        expect(campo().value).toBe('900');
        act(() => { useStore.getState().updateFicha((f) => { delete f.poderes[2].fusao.manuais; }); });
        expect(campo().value).toBe('');
    });

    it('dois multiplicadores: dois campos independentes; Refazer mantém os dois', () => {
        semear(() => [ef('mformas', 50), ef('mabs', 3)]);
        render(<Cartao />);
        expect(campos().map(c => c.placeholder)).toEqual(['100', '6']);
        digitar('300', campos()[0]);
        digitar('10', campos()[1]);
        expect(mult()).toBe(3000);
        fireEvent.click(screen.getByRole('button', { name: /Refazer/ }));
        expect(campos().map(c => c.value)).toEqual(['300', '10']);
    });
});

describe('campo: decimais e rótulos', () => {
    it('sair sem mudar um valor com três casas não o transforma em milhar', () => {
        semear();
        render(<Cartao />);
        digitar('2,125');
        const antes = salvou();
        fireEvent.blur(campo());
        expect(campo().value).toBe('2,125');
        expect(mult()).toBe(2.125);
        expect(salvou()).toBe(antes);
    });

    it('multiplicadores que só diferem na condição têm nomes diferentes', () => {
        semear(() => [ef('mformas', 50), { ...ef('mformas', 2), quando: 'em_combate' }]);
        render(<Cartao />);
        expect(screen.getAllByLabelText(/MFORMAS na Imperfeita/)).toHaveLength(1);
        expect(screen.getAllByLabelText(/MFORMAS \(quando em combate\) na Imperfeita/)).toHaveLength(1);
    });
});

describe('Grimório: o manual aparece no cartão e sobrevive à edição', () => {
    const abrirCartao = () => {
        fireEvent.click(screen.getByRole('tab', { name: /Formas/ }));
        const pasta = screen.getByRole('button', { name: /Sem Pasta/ });
        if (pasta.getAttribute('aria-expanded') !== 'true') fireEvent.click(pasta);
        return screen.getByRole('article', { name: 'Mergulho Duplo' });
    };

    it('Reescrever e concluir sem mudar nada não perde o valor manual', async () => {
        semear();
        render(<PoderesPanel />);
        const art = abrirCartao();
        digitar('300', within(art).getByLabelText(/na Imperfeita/));
        expect(art.textContent).toContain('300');
        fireEvent.click(within(art).getByRole('button', { name: /Gerenciar/ }));
        fireEvent.click(within(art).getByRole('button', { name: 'Reescrever' }));
        await act(async () => { fireEvent.click(screen.getByRole('button', { name: /Concluir Revisão/ })); });
        expect(fusao().fusao.manuais).toHaveLength(1);
        expect(mult()).toBe(300);
    });
});
