import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import ClassificacaoPanel from './ClassificacaoPanel';
import useStore from '../../stores/useStore';
import { irParaCapitulo } from './testeNavegacaoFicha';

// QA — seções recolhíveis (SecaoClassificacao) do capítulo "Marcadores & Adaptação".

vi.mock('../../stores/useStore');
vi.mock('../../services/firebase-sync', () => ({ salvarFichaSilencioso: vi.fn() }));

const IDS = ['balanca', 'cofre', 'stacks', 'adaptacao'];
const NOMES = { balanca: 'Balança de Adaptação', cofre: 'Cofre de Evolução', stacks: 'Stacks por Turno', adaptacao: 'Adaptação' };
const chave = (id) => `rpgClassifSecao_${id}`;

function montar(ficha) {
    const state = { minhaFicha: ficha, updateFicha: vi.fn((cb) => cb(ficha)), isMestre: true };
    useStore.mockImplementation((selector) => (selector ? selector(state) : state));
    const r = render(<ClassificacaoPanel />);
    irParaCapitulo('acumulativo');
    return { ...r, ficha, atualizar: () => r.rerender(<ClassificacaoPanel />) };
}
const secao = (id) => [...document.querySelectorAll('details.classif-secao')]
    .find(d => d.querySelector(':scope > summary .classif-secao-nome').textContent.replace(/^\S+\s/, '') === NOMES[id]);
const chip = (id) => secao(id).querySelector(':scope > summary .classif-secao-valor').textContent;
const ativa = (id) => secao(id).classList.contains('classif-secao--ativa');
// jsdom não alterna no clique do summary: muda .open e dispara o toggle.
const alternar = (el, v) => act(() => { el.open = v; fireEvent(el, new Event('toggle')); });
// jsdom também dispara "toggle" sozinho (assíncrono) quando o atributo open muda.
const esperarToggle = () => act(async () => { await new Promise(r => setTimeout(r, 20)); });

const cheia = () => ({
    combate: { danoAbsorvido: 25000, danoTotalRecebido: 1234567, letalidadeTotalRecebida: 50, adaptacaoLigada: true, adaptacaoFator: 1.3125, adaptacaoTurnos: 2 },
    marcadores: [{ nome: 'A', bonus: 8, stacks: 1 }],
});

beforeEach(() => { localStorage.clear(); vi.clearAllMocks(); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); localStorage.clear(); });

describe('Seções — estado padrão e chips', () => {
    it.each([['ficha vazia', {}], ['combate/marcadores vazios', { combate: {}, marcadores: [] }], ['zeros', { combate: { danoAbsorvido: 0, danoTotalRecebido: 0, letalidadeTotalRecebida: 0, adaptacaoTurnos: 0, adaptacaoLigada: false } }]])(
        '%s: quatro seções fechadas, inativas, chips zerados e nada salvo', async (_n, ficha) => {
            montar(ficha);
            await esperarToggle();
            expect(document.querySelectorAll('details.classif-secao')).toHaveLength(4);
            for (const id of IDS) {
                expect(secao(id).open).toBe(false);
                expect(ativa(id)).toBe(false);
                expect(localStorage.getItem(chave(id))).toBeNull();
            }
            expect(chip('balanca')).toBe('Tanque 0 · +0%');
            expect(chip('cofre')).toBe('Dano 0 · Letalidade 0');
            expect(chip('stacks')).toBe('0 marcadores');
            expect(chip('adaptacao')).toBe('×1 · desligada');
        });
    it('ficha em uso: todas abertas e ativas, chips com o número, sem gravar escolha', async () => {
        montar(cheia());
        await esperarToggle();
        for (const id of IDS) {
            expect(secao(id).open).toBe(true);
            expect(ativa(id)).toBe(true);
            expect(localStorage.getItem(chave(id))).toBeNull();
        }
        expect(chip('balanca')).toBe(`Tanque ${(25000).toLocaleString('pt-BR')} · +2%`);
        expect(chip('cofre')).toBe(`Dano ${(1234567).toLocaleString('pt-BR')} · Letalidade 50`);
        expect(chip('stacks')).toBe('1 marcador');
        expect(chip('adaptacao')).toBe('×1,3125 · ligada');
    });
    it('plural com 2 marcadores', () => {
        montar({ marcadores: [{ nome: 'A', bonus: 1, stacks: 0 }, { nome: 'B', bonus: 2, stacks: 0 }] });
        expect(chip('stacks')).toBe('2 marcadores');
    });
    it.each([
        ['só dano total', { danoTotalRecebido: 1 }, 'cofre'],
        ['só letalidade', { letalidadeTotalRecebida: 1 }, 'cofre'],
        ['desligada mas com turnos', { adaptacaoTurnos: 1 }, 'adaptacao'],
        ['ligada sem turnos', { adaptacaoLigada: true }, 'adaptacao'],
        ['dano absorvido abaixo de um pacote', { danoAbsorvido: 1 }, 'balanca'],
    ])('%s ativa só a seção %s', (_n, combate, alvo) => {
        montar({ combate });
        for (const id of IDS) {
            expect(ativa(id)).toBe(id === alvo);
            expect(secao(id).open).toBe(id === alvo);
        }
    });
    it('títulos h2 e controles continuam no DOM com tudo fechado', () => {
        montar({});
        expect(document.querySelectorAll('h2.classif-secao-h2')).toHaveLength(4);
        for (const re of [/ABSORVER/, /Esvaziar Tanque/, /INJETAR BÔNUS/, /Zerar Cofre/, /REGISTRAR/, /Limpar Todos/, /Zerar \(sem converter\)/]) {
            expect(screen.getByText(re).closest('details.classif-secao').open).toBe(false);
        }
        expect(screen.getByLabelText('Ligar Adaptação')).toBeTruthy();
    });
});

describe('Seções — abrir sozinha ao passar a estar em uso', () => {
    it('sem escolha salva abre ao ativar, sem gravar; continua aberta ao desativar', async () => {
        const { ficha, atualizar } = montar({ combate: {} });
        ficha.combate.danoAbsorvido = 100;
        atualizar();
        await esperarToggle();
        expect(secao('balanca').open).toBe(true);
        expect(ativa('balanca')).toBe(true);
        expect(localStorage.getItem(chave('balanca'))).toBeNull();
        expect(secao('cofre').open).toBe(false);
        ficha.combate.danoAbsorvido = 0;
        atualizar();
        await esperarToggle();
        expect(secao('balanca').open).toBe(true);
        expect(ativa('balanca')).toBe(false);
    });
    it('com escolha "0" não abre ao ativar (mas ganha a classe ativa)', async () => {
        localStorage.setItem(chave('stacks'), '0');
        const { ficha, atualizar } = montar({});
        ficha.marcadores = [{ nome: 'A', bonus: 1, stacks: 1 }];
        atualizar();
        await esperarToggle();
        expect(secao('stacks').open).toBe(false);
        expect(ativa('stacks')).toBe(true);
        expect(chip('stacks')).toBe('1 marcador');
    });
});

describe('Seções — escolha do jogador', () => {
    it('fechar uma ativa grava "0" e vale após trocar de capítulo e remontar', async () => {
        const r = montar(cheia());
        await esperarToggle();
        alternar(secao('cofre'), false);
        await esperarToggle();
        expect(localStorage.getItem(chave('cofre'))).toBe('0');
        irParaCapitulo('registros');
        irParaCapitulo('acumulativo');
        expect(secao('cofre').open).toBe(false);
        expect(secao('balanca').open).toBe(true);
        r.unmount();
        montar(cheia());
        expect(secao('cofre').open).toBe(false);
    });
    it('abrir uma inativa grava "1", vence "ativa" e fechar depois grava "0"', async () => {
        const r = montar({});
        alternar(secao('adaptacao'), true);
        await esperarToggle();
        expect(localStorage.getItem(chave('adaptacao'))).toBe('1');
        r.unmount();
        montar({});
        expect(secao('adaptacao').open).toBe(true);
        expect(ativa('adaptacao')).toBe(false);
        alternar(secao('adaptacao'), false);
        await esperarToggle();
        expect(localStorage.getItem(chave('adaptacao'))).toBe('0');
    });
    it.each([[false], [true]])('"Como funciona" não mexe na escolha da seção (seção aberta=%s)', async (abertaSecao) => {
        montar(abertaSecao ? { combate: { adaptacaoLigada: true } } : {});
        const interno = secao('adaptacao').querySelector('details.grim-explicacao');
        alternar(interno, true);
        await esperarToggle();
        alternar(interno, false);
        await esperarToggle();
        expect(localStorage.getItem(chave('adaptacao'))).toBeNull();
        expect(secao('adaptacao').open).toBe(abertaSecao);
    });
    it('localStorage indisponível: não quebra, segue "ativa" e ainda alterna', async () => {
        vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('bloqueado'); });
        vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('bloqueado'); });
        montar({ combate: { danoAbsorvido: 5 } });
        expect(secao('balanca').open).toBe(true);
        alternar(secao('balanca'), false);
        await esperarToggle();
        expect(secao('balanca').open).toBe(false);
    });
});
