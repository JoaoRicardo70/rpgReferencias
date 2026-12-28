import React from 'react';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('../../services/firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(), salvarFichaAlvoSilencioso: vi.fn(), salvarFirebaseImediato: vi.fn(() => Promise.resolve()),
    salvarFichaAlvoImediato: vi.fn(() => Promise.resolve()), salvarCamposPersonagem: vi.fn(),
}));

import useStore from '../../stores/useStore';
import * as sync from '../../services/firebase-sync';
import ClassificacaoPanel from './ClassificacaoPanel';
import { irParaCapitulo, partesVisiveis } from './testeNavegacaoFicha';

// QA — Partes da Classificação e A Singularidade (Grau 0): acesso, Despertares, redução e Arquivo.

const entrada = (id, extra = {}) => ({ id, origem: 'visto', estado: 'pendente', dono: 'Goku', tipo: 'poder', itemId: `p_${id}`, nome: `Item ${id}`, categoria: 'habilidade', ts: 1, ...extra });
const natsu = (extra = {}, h = {}) => ({
    divisorPoder: '3000000', poderes: [], ataquesElementais: [],
    hierarquia: { singularidade: '0', singularidadeAcesso: 10, singularidadeNome: 'A Singularidade', ...h }, ...extra,
});
const goku = () => ({
    poderes: [
        { id: 'p_hab', nome: 'Instinto Superior', categoria: 'habilidade', ativa: true },
        { id: 'p_inf', nome: 'Infinito Zero', categoria: 'infinity' },
    ],
});

function montar(ficha, { isMestre = true, personagens = { Goku: goku() } } = {}) {
    useStore.setState({ meuNome: 'Natsu', minhaFicha: ficha, isMestre, personagens, divisorPoderMesa: 1, avisosAcao: [] });
    return render(<ClassificacaoPanel />);
}
const ficha = () => useStore.getState().minhaFicha;
const q = (l) => screen.queryByLabelText(l);
const capitulosAbas = () => Array.from(document.querySelectorAll('[data-capitulo]')).map(b => b.dataset.capitulo);
const selos = () => screen.queryByRole('group', { name: /Selos da Hierarquia/ });
const seloInput = (rotulo) => Array.from(selos().querySelectorAll('label')).find(l => l.textContent.includes(rotulo)).querySelector('input');
const avisos = () => useStore.getState().avisosAcao.map(a => a.texto);

beforeEach(() => { vi.clearAllMocks(); localStorage.clear(); });
afterEach(() => { cleanup(); useStore.setState({ isMestre: false, personagens: {}, avisosAcao: [] }); });

describe('Partes e abas', () => {
    it('jogador sem selos e sem nada em uso: nenhuma parte, só o aviso', () => {
        montar({ hierarquia: {} }, { isMestre: false });
        expect(partesVisiveis()).toEqual([]);
        expect(capitulosAbas()).toEqual([]);
        expect(screen.getByText(/Nada da Hierarquia da Alma liberado ainda/)).toBeTruthy();
    });
    it('jogador sem selos com Stacks em uso: Marcadores & Adaptação continua', () => {
        montar({ hierarquia: {}, marcadores: [{ id: 'm1', nome: 'Fúria', alvo: 'acerto', bonus: 2, stacks: 1, aprovado: true }] }, { isMestre: false });
        expect(capitulosAbas()[0]).toBe('acumulativo');
    });
    it('jogador Grau 0: Singularidade + Comum; a parte tem Singularidade e Arquivo', () => {
        montar(natsu(), { isMestre: false });
        expect(partesVisiveis()).toEqual(['singularidade', 'comum']);
        const botao = document.querySelector('[data-parte="singularidade"]');
        expect(botao.dataset.parteCapitulos).toBe('singularidade arquivo');
        fireEvent.click(botao);
        expect(capitulosAbas()).toEqual(['singularidade', 'arquivo']);
    });
    it('jogador Grau 1: sem Arquivo', () => {
        montar(natsu({}, { singularidade: '1' }), { isMestre: false });
        // Só a Singularidade (Grau 1 não manipula a Realidade e nada do Comum está em uso): sem botões de parte.
        expect(partesVisiveis()).toEqual([]);
        expect(capitulosAbas()).not.toContain('arquivo');
        expect(capitulosAbas()).not.toContain('acumulativo');
    });
    it('Mestre vê as quatro partes, as seladas com 🔒', () => {
        montar(natsu());
        expect(partesVisiveis()).toEqual(['poder', 'infinity', 'singularidade', 'comum']);
        expect(document.querySelector('[data-parte="poder"]').classList.contains('relicario-parte--selada')).toBe(true);
        expect(document.querySelector('[data-parte="singularidade"]').classList.contains('relicario-parte--selada')).toBe(false);
        expect(document.querySelector('[data-parte="comum"]').classList.contains('relicario-parte--selada')).toBe(false);
    });
    it('Poder liberado com Vertente leva o capítulo dela', () => {
        montar(natsu({}, { poder: true, poderVertente: 'Conceitual' }), { isMestre: false });
        fireEvent.click(document.querySelector('[data-parte="poder"]'));
        expect(capitulosAbas()).toEqual(['poder', 'conceitual']);
    });
});

describe('Selos (só Mestre)', () => {
    it('jogador não vê os selos', () => {
        montar(natsu(), { isMestre: false });
        expect(selos()).toBeNull();
    });
    it('Mestre liga/desliga Poder e salva', () => {
        montar(natsu());
        fireEvent.click(seloInput('Poder'));
        expect(ficha().hierarquia.poder).toBe(true);
        expect(sync.salvarFichaSilencioso).toHaveBeenCalled();
        fireEvent.click(seloInput('Poder'));
        expect(ficha().hierarquia.poder).toBe(false);
    });
    it('selar a Singularidade guarda o Grau e religar volta no Grau 0', () => {
        montar(natsu());
        fireEvent.click(seloInput('Singularidade'));
        expect(ficha().hierarquia).toMatchObject({ singularidade: '', singularidadeGrauAnterior: '0' });
        fireEvent.click(seloInput('Singularidade'));
        expect(ficha().hierarquia.singularidade).toBe('0');
    });
});

describe('Página da Singularidade (Grau 0)', () => {
    it('mostra acesso, Despertares e próximo degrau', () => {
        montar(natsu({ poderes: [{ nome: 'x', despertarSingularidade: { entradaId: 'e', em: 1 } }] }), { isMestre: false });
        irParaCapitulo('singularidade');
        const bloco = screen.getByTestId('singularidade-acesso');
        expect(bloco.querySelector('.singular-acesso-valor').textContent).toBe('10%');
        expect(bloco.textContent).toContain('1 Despertar livre');
        expect(bloco.textContent).toContain('1/2 usados');
        expect(bloco.textContent).toContain('Próximo degrau: 15% → +1 Despertar.');
        expect(screen.getByRole('meter', { name: 'Acesso à Singularidade' }).getAttribute('aria-valuenow')).toBe('10');
    });
    it('jogador não tem +/− nem botão da redução', () => {
        montar(natsu(), { isMestre: false });
        irParaCapitulo('singularidade');
        expect(q('Aumentar o acesso em 5%')).toBeNull();
        expect(q('Diminuir o acesso em 5%')).toBeNull();
        expect(screen.queryByText(/^Ligar \(calibra/)).toBeNull();
        expect(screen.getByTestId('singularidade-acesso').textContent).toContain('desligada: vale o Divisor de Poder do personagem (÷3.000.000)');
    });
    it('Mestre muda o acesso de 5 em 5', () => {
        montar(natsu());
        irParaCapitulo('singularidade');
        fireEvent.click(q('Aumentar o acesso em 5%'));
        expect(ficha().hierarquia.singularidadeAcesso).toBe(15);
        fireEvent.click(q('Diminuir o acesso em 5%'));
        fireEvent.click(q('Diminuir o acesso em 5%'));
        expect(ficha().hierarquia.singularidadeAcesso).toBe(5);
        expect(sync.salvarFichaSilencioso).toHaveBeenCalledTimes(3);
    });
    it('limites dos botões e acesso efetivo depois de 75%', () => {
        montar(natsu({}, { singularidadeAcesso: 100 }));
        irParaCapitulo('singularidade');
        expect(q('Aumentar o acesso em 5%').disabled).toBe(true);
        expect(screen.getByTestId('singularidade-acesso').textContent).toContain('Acesso efetivo 200%');
        cleanup();
        montar(natsu({}, { singularidadeAcesso: 0 }));
        irParaCapitulo('singularidade');
        expect(q('Diminuir o acesso em 5%').disabled).toBe(true);
    });
    it('Mestre liga a redução (calibra no divisor atual) e desliga', () => {
        montar(natsu());
        irParaCapitulo('singularidade');
        fireEvent.click(screen.getByText('Ligar (calibra em 10% com o divisor atual)'));
        expect(ficha().hierarquia.singularidadeReducao).toEqual({ ligada: true, acessoRef: 10, divisorRef: 3000000 });
        expect(screen.getByTestId('singularidade-acesso').textContent).toMatch(/ligada: o Scouter divide o Poder por ÷3\.000\.000 agora \(3\.000\.000 em 10%/);
        fireEvent.click(q('Aumentar o acesso em 5%'));
        expect(screen.getByTestId('singularidade-acesso').textContent).not.toContain('÷3.000.000 agora');
        fireEvent.click(screen.getByText('Desligar'));
        expect(ficha().hierarquia.singularidadeReducao.ligada).toBe(false);
    });
    it('Grau 1 não mostra o bloco do acesso', () => {
        montar(natsu({}, { singularidade: '1' }));
        irParaCapitulo('singularidade');
        expect(screen.queryByTestId('singularidade-acesso')).toBeNull();
    });
});

describe('Arquivo', () => {
    it('jogador vê pendente como "aguardando o Mestre", sem confirmar nem escrever', () => {
        montar(natsu({ singularidade: { arquivo: [entrada('a')] } }), { isMestre: false });
        irParaCapitulo('arquivo');
        expect(screen.getByText('aguardando o Mestre')).toBeTruthy();
        expect(q('Confirmar que conhece Item a')).toBeNull();
        expect(q('Descartar Item a')).toBeNull();
        expect(screen.queryByText(/Escrever no Arquivo/)).toBeNull();
    });
    it('Mestre confirma e descarta', () => {
        montar(natsu({ singularidade: { arquivo: [entrada('a'), entrada('b')] } }));
        irParaCapitulo('arquivo');
        expect(screen.getByText('👁️ Vistos, a confirmar (2)')).toBeTruthy();
        fireEvent.click(q('Confirmar que conhece Item a'));
        expect(ficha().singularidade.arquivo.find(e => e.id === 'a').estado).toBe('conhecido');
        fireEvent.click(q('Descartar Item b'));
        expect(ficha().singularidade.arquivo.map(e => e.id)).toEqual(['a']);
        expect(screen.getByText('📖 Conhecido (1)')).toBeTruthy();
        expect(screen.getByText('Habilidade · visto em Goku')).toBeTruthy();
    });
    it('Mestre escreve entrada livre (já conhecida)', () => {
        montar(natsu());
        irParaCapitulo('arquivo');
        const botao = screen.getByText('+ Adicionar ao Arquivo');
        expect(botao.disabled).toBe(true);
        fireEvent.change(screen.getByPlaceholderText('Nome (Ex: Lei da Inexistência)'), { target: { value: 'Lei da Inexistência' } });
        fireEvent.change(q('Categoria da entrada'), { target: { value: 'infinity' } });
        fireEvent.change(screen.getByPlaceholderText('O que ela faz...'), { target: { value: 'apaga' } });
        fireEvent.click(screen.getByText(/Extrauniversal/).querySelector('input') || screen.getByRole('checkbox', { name: /Extrauniversal/ }));
        fireEvent.click(screen.getByText('+ Adicionar ao Arquivo'));
        expect(ficha().singularidade.arquivo).toHaveLength(1);
        expect(ficha().singularidade.arquivo[0]).toMatchObject({ origem: 'livre', estado: 'conhecido', nome: 'Lei da Inexistência', categoria: 'infinity', descricao: 'apaga', extrauniversal: true });
        expect(screen.getByPlaceholderText('Nome (Ex: Lei da Inexistência)').value).toBe('');
        expect(screen.getByText('Infinity · extrauniversal')).toBeTruthy();
    });
    it('Desbloquear desabilitado com motivo (marco do Infinity)', () => {
        montar(natsu({ singularidade: { arquivo: [entrada('inf', { estado: 'conhecido', nome: 'Infinito Zero', categoria: 'infinity' })] } }), { isMestre: false });
        irParaCapitulo('arquivo');
        const b = q('Desbloquear Infinito Zero');
        expect(b.disabled).toBe(true);
        expect(b.title).toMatch(/Infinities só a partir de 50%/);
        expect(screen.getByText(/Infinities só a partir de 50%/)).toBeTruthy();
    });
    it('Desbloquear desabilitado: fonte sumiu / sem Despertar', () => {
        montar(natsu({ singularidade: { arquivo: [entrada('x', { estado: 'conhecido', itemId: 'zz', nome: 'Sumiu' })] } }), { isMestre: false });
        irParaCapitulo('arquivo');
        expect(q('Desbloquear Sumiu').title).toMatch(/ficha de origem não tem mais/);
        cleanup();
        montar(natsu({ singularidade: { arquivo: [entrada('hab', { estado: 'conhecido', nome: 'Instinto Superior' })] } }, { singularidadeAcesso: 0 }), { isMestre: false });
        irParaCapitulo('arquivo');
        expect(q('Desbloquear Instinto Superior').title).toMatch(/Sem Despertar livre/);
    });
    it('Desbloquear funciona: item entra de vez, gasta Despertar e mostra desbloqueado', () => {
        montar(natsu({ singularidade: { arquivo: [entrada('hab', { estado: 'conhecido', nome: 'Instinto Superior' })] } }), { isMestre: false });
        irParaCapitulo('arquivo');
        expect(document.querySelector('.singular-numeros').textContent).toContain('2 Despertares livres');
        const b = q('Desbloquear Instinto Superior');
        expect(b.disabled).toBe(false);
        fireEvent.click(b);
        const p = ficha().poderes;
        expect(p).toHaveLength(1);
        expect(p[0]).toMatchObject({ nome: 'Instinto Superior', categoria: 'habilidade', ativa: false });
        expect(p[0].despertarSingularidade).toMatchObject({ entradaId: 'hab', de: 'Goku' });
        expect(p[0].id).toBeTruthy();
        expect(screen.getByText('🔓 desbloqueado')).toBeTruthy();
        expect(q('Desbloquear Instinto Superior')).toBeNull();
        expect(document.querySelector('.singular-numeros').textContent).toContain('1 Despertar livre');
        expect(avisos()).toContain('🌌 Instinto Superior desbloqueado pela Singularidade.');
        expect(sync.salvarFichaSilencioso).toHaveBeenCalled();
        // o original do Goku não muda
        expect(useStore.getState().personagens.Goku.poderes[0].ativa).toBe(true);
    });
    it('Mestre tira entrada conhecida do Arquivo; desbloqueada não tem "Tirar"', () => {
        montar(natsu({
            singularidade: { arquivo: [entrada('a', { estado: 'conhecido', nome: 'Instinto Superior' }), entrada('b', { estado: 'conhecido', nome: 'Feito' })] },
            poderes: [{ nome: 'Feito', despertarSingularidade: { entradaId: 'b', em: 1 } }],
        }));
        irParaCapitulo('arquivo');
        expect(q('Tirar Feito do Arquivo')).toBeNull();
        fireEvent.click(q('Tirar Instinto Superior do Arquivo'));
        expect(ficha().singularidade.arquivo.map(e => e.id)).toEqual(['b']);
    });
    it('Arquivo vazio', () => {
        montar(natsu(), { isMestre: false });
        irParaCapitulo('arquivo');
        expect(screen.getByText('O Arquivo ainda está vazio.')).toBeTruthy();
        expect(screen.getByText(/Nada novo/)).toBeTruthy();
    });
});
