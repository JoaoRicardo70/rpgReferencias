import React from 'react';
import { render, screen, cleanup, fireEvent, within, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import MarcadosPanel from './Marcados';
import useStore from '../../stores/useStore';
import { irParaPagina } from './testeNavegacaoFicha';
import { salvarFirebaseImediato } from '../../services/firebase-sync';

// QA — Página III (Domínios): filtros por grupo, busca, sugestões da Lore, ordem e resumo.
// O mock do store troca a referência da ficha a cada update (como o Immer) e re-renderiza.

vi.mock('../../stores/useStore');
vi.mock('../../services/firebase-sync', () => ({
    uploadImagem: vi.fn(),
    salvarFichaSilencioso: vi.fn(),
    salvarFirebaseImediato: vi.fn(() => Promise.resolve()),
    salvarDivisorPoderMesa: vi.fn(),
}));

const CHAVE = 'rpg_ficha_dominios_grupo';
const STATS = ['vida', 'mana', 'aura', 'chakra', 'corpo', 'forca', 'destreza', 'inteligencia', 'sabedoria', 'energiaEsp', 'carisma', 'stamina', 'constituicao'];
const CURA = 'Atributos de Cura e Suporte';
const d = (categoria, nivel = 1) => ({ categoria, nivel });

let store;
function abrir(dominios = {}) {
    const ficha = { ascensaoBase: 1, divisores: {}, bio: {}, estetica: {}, labels: {}, poderes: [], inventario: [], seresSelados: [], ataquesElementais: [], dominios };
    STATS.forEach(s => { ficha[s] = { base: 1000000, mBase: 1, mGeral: 1, mFormas: 1, mUnico: '1.0', mAbsoluto: 1, reducaoCusto: 0, regeneracao: 0 }; });
    const ouvintes = new Set();
    store = {
        minhaFicha: ficha, meuNome: 'Testador', importarDaAbaStatus: vi.fn(), isMestre: true, // só o Mestre edita os Domínios
        updateFicha: vi.fn(cb => {
            const nova = structuredClone(store.minhaFicha);
            cb(nova);
            store = { ...store, minhaFicha: nova };
            ouvintes.forEach(f => f());
        }),
    };
    useStore.mockImplementation(sel => React.useSyncExternalStore(
        f => { ouvintes.add(f); return () => ouvintes.delete(f); },
        () => (sel ? sel(store) : store),
    ));
    const utils = render(<MarcadosPanel />);
    irParaPagina(3);
    return utils;
}

const titulos = () => Array.from(document.querySelectorAll('.dominio-quadrante-titulo')).map(h => h.textContent.replace(/^\S+\s+/, '').trim());
const filtros = () => screen.getByRole('group', { name: 'Filtrar categorias' });
const filtro = (re) => within(filtros()).getByRole('button', { name: re });
const num = (re) => filtro(re).querySelector('.dominios-filtro-num')?.textContent;
const busca = () => screen.getByRole('searchbox', { name: 'Buscar ou adicionar domínio' });
const buscar = (t) => fireEvent.change(busca(), { target: { value: t } });
const sugestoes = () => screen.queryAllByRole('button', { name: /^Adicionar .+ em / }).filter(b => b.classList.contains('dominios-sugestao'));
const resumo = () => document.querySelector('.dominios-resumo').textContent;
const cartao = (t) => screen.getByRole('heading', { level: 3, name: new RegExp(t) }).closest('.dominio-quadrante');

beforeEach(() => { vi.clearAllMocks(); localStorage.clear(); window.alert = vi.fn(); window.confirm = vi.fn(() => true); });
afterEach(async () => { cleanup(); vi.restoreAllMocks(); localStorage.clear(); await act(() => new Promise(r => setTimeout(r, 450))); });

describe('filtros por grupo', () => {
    it('sem domínios: Tudo ativo, 13 categorias, Meus desabilitado e dica no resumo', () => {
        abrir();
        expect(filtro(/^Tudo$/).getAttribute('aria-pressed')).toBe('true');
        expect(filtro(/^Tudo$/).querySelector('.dominios-filtro-num')).toBeNull();
        expect(filtro(/^Meus/).disabled).toBe(true);
        expect(titulos()).toHaveLength(13);
        expect(resumo()).toMatch(/Nenhum domínio ainda/);
    });

    it.each([[/Elementos/, 4], [/Energias/, 5], [/Combate/, 2], [/Suporte/, 2]])('grupo %s mostra %i categorias e persiste', (re, n) => {
        abrir();
        fireEvent.click(filtro(re));
        expect(titulos()).toHaveLength(n);
        expect(filtro(re).getAttribute('aria-pressed')).toBe('true');
        expect(filtro(/^Tudo$/).getAttribute('aria-pressed')).toBe('false');
        expect(localStorage.getItem(CHAVE)).toBeTruthy();
    });

    it('contagens por grupo, Meus só com domínios e resumo', () => {
        abrir({ Proprio: d('cura', 3), Fogo: d('elementos_basicos', 7), Outro: d('armas', 2) });
        expect([num(/^Meus/), num(/Elementos/), num(/Energias/), num(/Combate/), num(/Suporte/)]).toEqual(['3', '1', '0', '1', '1']);
        expect(resumo()).toBe('3 domínios · maior nível Lv 7');
        fireEvent.click(filtro(/^Meus/));
        expect(titulos()).toEqual(['Elementos Básicos', 'Maestria de Armas (Kenjutsu)', CURA]);
    });

    it('singular no resumo', () => {
        abrir({ Proprio: d('cura', 4) });
        expect(resumo()).toBe('1 domínio · maior nível Lv 4');
    });

    it('restaura o grupo salvo ao remontar', () => {
        abrir();
        fireEvent.click(filtro(/Combate/));
        cleanup();
        abrir();
        expect(filtro(/Combate/).getAttribute('aria-pressed')).toBe('true');
        expect(titulos()).toHaveLength(2);
    });

    it.each(['lixo', '', 'meus'])('valor salvo "%s" sem domínios cai em Tudo', (v) => {
        localStorage.setItem(CHAVE, v);
        abrir();
        expect(filtro(/^Tudo$/).getAttribute('aria-pressed')).toBe('true');
        expect(titulos()).toHaveLength(13);
    });

    it('remover o último domínio em Meus volta para Tudo', () => {
        abrir({ Proprio: d('cura') });
        fireEvent.click(filtro(/^Meus/));
        fireEvent.click(screen.getByRole('button', { name: '✖' }));
        expect(filtro(/^Tudo$/).getAttribute('aria-pressed')).toBe('true');
        expect(filtro(/^Meus/).disabled).toBe(true);
        expect(titulos()).toHaveLength(13);
    });

    it('localStorage indisponível não quebra', () => {
        vi.spyOn(Storage.prototype, 'getItem').mockImplementation(k => { if (k === CHAVE) throw new Error('x'); return null; });
        vi.spyOn(Storage.prototype, 'setItem').mockImplementation(k => { if (k === CHAVE) throw new Error('x'); });
        abrir();
        fireEvent.click(filtro(/Suporte/));
        expect(titulos()).toHaveLength(2);
    });
});

describe('ordem das categorias', () => {
    it('as com domínios vêm primeiro, mantendo a ordem original entre si', () => {
        abrir({ A: d('summons'), B: d('mana') });
        expect(titulos().slice(0, 3)).toEqual(['Artes de Mana (Grimório)', 'Contratos & Invocações', 'Elementos Básicos']);
        expect(titulos()).toHaveLength(13);
    });
});

describe('busca', () => {
    const base = () => ({ 'Luz Ançã': d('cura', 2), 'Outra Coisa': d('cura'), Espada: d('armas') });

    it.each(['anca', 'ANÇÃ', '  Luz an  '])('ignora caixa/acento/espaços: "%s"', (t) => {
        abrir(base());
        buscar(t);
        expect(titulos()).toEqual([CURA]);
        expect(within(cartao(CURA)).getByRole('checkbox', { name: 'Luz Ançã' })).toBeDefined();
        expect(within(cartao(CURA)).queryByRole('checkbox', { name: 'Outra Coisa' })).toBeNull();
        expect(within(cartao(CURA)).getByLabelText('2 domínios')).toBeDefined();
        buscar('');
        expect(titulos()).toHaveLength(13);
    });

    it('respeita o filtro de grupo', () => {
        abrir(base());
        fireEvent.click(filtro(/Combate/));
        buscar('anca');
        expect(titulos()).toEqual([]);
        expect(document.querySelector('.dominios-nada').textContent).toMatch(/^Nada encontrado para “anca”/);
    });

    it('sem resultado nem sugestão mostra "Nada encontrado"', () => {
        abrir(base());
        buscar('zzzqqq');
        expect(document.querySelector('.dominios-nada').textContent).toBe('Nada encontrado para “zzzqqq”.');
        expect(sugestoes()).toHaveLength(0);
    });

    it('sugestões exigem 2+ caracteres e são no máximo 8', () => {
        abrir();
        buscar('a');
        expect(sugestoes()).toHaveLength(0);
        buscar(' a ');
        expect(sugestoes()).toHaveLength(0);
        buscar('ma');
        expect(sugestoes()).toHaveLength(8);
    });

    it('não sugere o que já foi aprendido', () => {
        abrir({ 'Cura Celular': d('cura', 5) });
        buscar('cura cel');
        expect(sugestoes()).toHaveLength(0);
        expect(titulos()).toEqual([CURA]);
    });

    it('clicar na sugestão adiciona nível 1 na categoria, salva e mostra o item', async () => {
        abrir();
        buscar('purificacao');
        expect(document.querySelector('.dominios-nada').textContent).toMatch(/adicione uma das sugestões/);
        fireEvent.click(screen.getByRole('button', { name: `Adicionar Purificação em ${CURA}` }));
        expect(store.minhaFicha.dominios).toEqual({ 'Purificação': { nivel: 1, categoria: 'cura' } });
        expect(sugestoes()).toHaveLength(0);
        expect(within(cartao(CURA)).getByRole('checkbox', { name: 'Purificação' })).toBeDefined();
        expect(resumo()).toBe('1 domínio · maior nível Lv 1');
        await vi.waitFor(() => expect(salvarFirebaseImediato).toHaveBeenCalled());
    });

    it('"Selecionar Todos" com busca só altera os itens à vista', () => {
        abrir({ 'Teste A1': d('cura'), 'Teste A2': d('cura'), 'Teste B': d('cura') });
        buscar('teste a');
        fireEvent.click(screen.getByRole('checkbox', { name: /Selecionar Todos/ }));
        fireEvent.change(screen.getByRole('checkbox', { name: /Selecionar Todos/ }).closest('div').querySelector('select'), { target: { value: '9' } });
        fireEvent.click(screen.getByRole('button', { name: /APLICAR A 2 SELECIONADOS/ }));
        expect(Object.values(store.minhaFicha.dominios).map(x => x.nivel)).toEqual([9, 9, 1]);
    });
});

// Defeitos achados pelo QA e já corrigidos: estes testes garantem que não voltem.
describe('defeitos conhecidos', () => {
    it('o botão em massa conta só os itens marcados que a busca deixa à vista', () => {
        abrir({ 'Teste A1': d('cura'), 'Teste A2': d('cura'), 'Teste B': d('cura') });
        fireEvent.click(screen.getByRole('checkbox', { name: /Selecionar Todos/ }));
        buscar('teste a');
        expect(screen.getByRole('button', { name: /APLICAR A/ }).textContent).toMatch(/APLICAR A 2 /);
    });

    it('adicionar pela sugestão com um filtro que esconde a categoria volta para "Tudo" e mostra o domínio novo', () => {
        abrir({ Rasengan: d('chakra', 2) });
        fireEvent.click(within(screen.getByRole('group', { name: 'Filtrar categorias' })).getByRole('button', { name: /Combate/ }));
        buscar('fogo');
        fireEvent.click(screen.getByRole('button', { name: /^Adicionar Fogo em / }));
        expect(within(screen.getByRole('group', { name: 'Filtrar categorias' })).getByRole('button', { name: /^Tudo/ }).getAttribute('aria-pressed')).toBe('true');
        expect(screen.queryByText(/Nada encontrado/)).toBeNull();
    });

    it('domínio da Lore movido para outra categoria conta uma vez só no resumo', () => {
        abrir({ Fogo: d('cura', 2) });
        expect(resumo()).toBe('1 domínio · maior nível Lv 2');
    });
});
