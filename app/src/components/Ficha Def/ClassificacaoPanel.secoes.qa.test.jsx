import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import ClassificacaoPanel from './ClassificacaoPanel';
import useStore from '../../stores/useStore';
import { irParaCapitulo, comCapituloAcumulativo } from './testeNavegacaoFicha';

// QA — seções recolhíveis (SecaoClassificacao) do capítulo "Marcadores & Adaptação".

vi.mock('../../stores/useStore');
vi.mock('../../services/firebase-sync', () => ({ salvarFichaSilencioso: vi.fn() }));

// Balança de Adaptação e Cofre de Evolução saíram (pedido do usuário): ficam Stacks por Turno e Adaptação.
const IDS = ['stacks', 'adaptacao'];
const NOMES = { stacks: 'Stacks por Turno', adaptacao: 'Adaptação' };
const chave = (id) => `rpgClassifSecao_${id}`;

function montar(ficha) {
    comCapituloAcumulativo(ficha); // o capítulo é do Acumulativo (testeNavegacaoFicha.js)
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
    combate: { adaptacaoLigada: true, adaptacaoFator: 1.3125, adaptacaoTurnos: 2 },
    marcadores: [{ nome: 'A', alvo: 'acerto', bonus: 8, stacks: 1, aprovado: true }],
});

beforeEach(() => { localStorage.clear(); vi.clearAllMocks(); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); localStorage.clear(); });

describe('Seções — estado padrão e chips', () => {
    it.each([['ficha vazia', {}], ['combate/marcadores vazios', { combate: {}, marcadores: [] }], ['zeros', { combate: { adaptacaoTurnos: 0, adaptacaoLigada: false } }]])(
        '%s: duas seções fechadas, inativas, chips zerados e nada salvo', async (_n, ficha) => {
            montar(ficha);
            await esperarToggle();
            expect(document.querySelectorAll('details.classif-secao')).toHaveLength(2);
            for (const id of IDS) {
                expect(secao(id).open).toBe(false);
                expect(ativa(id)).toBe(false);
                expect(localStorage.getItem(chave(id))).toBeNull();
            }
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
        expect(chip('stacks')).toBe('1 marcador');
        expect(chip('adaptacao')).toBe('×1,3125 · ligada');
    });
    it('plural com 2 marcadores', () => {
        montar({ marcadores: [{ nome: 'A', alvo: 'acerto', bonus: 1, stacks: 0, aprovado: true }, { nome: 'B', alvo: 'acerto', bonus: 2, stacks: 0, aprovado: true }] });
        expect(chip('stacks')).toBe('2 marcadores');
    });
    it.each([
        ['desligada mas com turnos', { combate: { adaptacaoTurnos: 1 } }, 'adaptacao'],
        ['ligada sem turnos', { combate: { adaptacaoLigada: true } }, 'adaptacao'],
        ['um marcador', { marcadores: [{ nome: 'A', alvo: 'acerto', bonus: 1, stacks: 0, aprovado: true }] }, 'stacks'],
    ])('%s ativa só a seção %s', (_n, ficha, alvo) => {
        montar(ficha);
        for (const id of IDS) {
            expect(ativa(id)).toBe(id === alvo);
            expect(secao(id).open).toBe(id === alvo);
        }
    });
    it('títulos h2 e controles continuam no DOM com tudo fechado', () => {
        montar({});
        expect(document.querySelectorAll('h2.classif-secao-h2')).toHaveLength(2);
        for (const re of [/Limpar todos/, /Inscrever/, /Zerar \(sem converter\)/]) {
            expect(screen.getByText(re).closest('details.classif-secao').open).toBe(false);
        }
        expect(screen.getByLabelText('Ligar Adaptação')).toBeTruthy();
    });
});

describe('Seções — abrir sozinha ao passar a estar em uso', () => {
    it('sem escolha salva abre ao ativar, sem gravar; continua aberta ao desativar', async () => {
        const { ficha, atualizar } = montar({ combate: {} });
        ficha.combate.adaptacaoLigada = true;
        atualizar();
        await esperarToggle();
        expect(secao('adaptacao').open).toBe(true);
        expect(ativa('adaptacao')).toBe(true);
        expect(localStorage.getItem(chave('adaptacao'))).toBeNull();
        expect(secao('stacks').open).toBe(false);
        ficha.combate.adaptacaoLigada = false;
        atualizar();
        await esperarToggle();
        expect(secao('adaptacao').open).toBe(true);
        expect(ativa('adaptacao')).toBe(false);
    });
    it('com escolha "0" não abre ao ativar (mas ganha a classe ativa)', async () => {
        localStorage.setItem(chave('stacks'), '0');
        const { ficha, atualizar } = montar({});
        ficha.marcadores = [{ nome: 'A', alvo: 'acerto', bonus: 1, stacks: 1, aprovado: true }];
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
        alternar(secao('stacks'), false);
        await esperarToggle();
        expect(localStorage.getItem(chave('stacks'))).toBe('0');
        irParaCapitulo('poder');
        irParaCapitulo('acumulativo');
        expect(secao('stacks').open).toBe(false);
        expect(secao('adaptacao').open).toBe(true);
        r.unmount();
        montar(cheia());
        expect(secao('stacks').open).toBe(false);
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
        montar({ combate: { adaptacaoLigada: true } });
        expect(secao('adaptacao').open).toBe(true);
        alternar(secao('adaptacao'), false);
        await esperarToggle();
        expect(secao('adaptacao').open).toBe(false);
    });
});
