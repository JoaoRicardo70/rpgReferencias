import { render, screen, fireEvent, cleanup, within } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import MarcadosPanel from './Marcados';
import useStore from '../../stores/useStore';

vi.mock('../../stores/useStore');
vi.mock('../shared/useVidaFalsa', () => ({ default: vi.fn(() => null) }));
vi.mock('../../services/firebase-sync', () => ({
    uploadImagem: vi.fn(), salvarFichaSilencioso: vi.fn(), salvarFirebaseImediato: vi.fn(() => Promise.resolve()),
    salvarDivisorPoderMesa: vi.fn(() => Promise.resolve(true)),
}));

const CHAVE = 'rpg_ficha_analise_visao';
const STATS = ['forca', 'destreza', 'inteligencia', 'sabedoria', 'energiaEsp', 'carisma', 'stamina', 'constituicao'];

function montar({ extra = {}, isMestre = false } = {}) {
    const ficha = {
        vida: { base: 0 }, mana: { base: 0 }, aura: { base: 0 }, chakra: { base: 0 }, corpo: { base: 0 },
        divisores: {}, bio: {}, estetica: {}, labels: {}, ascensaoBase: 1,
    };
    STATS.forEach(s => { ficha[s] = { base: 50000 }; });
    Object.assign(ficha, extra);
    const state = {
        minhaFicha: ficha, updateFicha: vi.fn((cb) => cb(ficha)), meuNome: 'Testador', importarDaAbaStatus: vi.fn(),
        isMestre, personagens: {}, divisorPoderMesa: 1, setDivisorPoderMesa: vi.fn(),
        efeitosTempArsenal: [], efeitosTempPassivosArsenal: [], fichaPaginaPedida: { pagina: 2, capitulo: null },
    };
    useStore.mockImplementation((s) => (s ? s(state) : state));
    useStore.getState = vi.fn(() => state);
    return { ficha, state, ...render(<MarcadosPanel />) };
}

const grupo = () => screen.getByRole('group', { name: 'Visão do radar' });
const botao = (nome) => within(grupo()).getByRole('button', { name: nome });
const linhas = (c) => [...c.querySelectorAll('.analise-linha:not(.analise-linha--cabecalho)')];
const titulo = (c) => c.querySelector('.analise-titulo input').value;
const pilula = (row) => row.querySelector('.ficha-poder-pilula').textContent;
const radares = (c) => [...c.querySelectorAll('.analise-painel > svg')];

beforeEach(() => { vi.clearAllMocks(); localStorage.clear(); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('Análise de Poder: alternância Base / Atual', () => {
    it('padrão é Atual: um painel, um radar, 8 linhas + cabeçalho', () => {
        const { container } = montar();
        expect(container.querySelectorAll('.analise-painel')).toHaveLength(1);
        expect(botao('Atual (c/ Formas)').getAttribute('aria-pressed')).toBe('true');
        expect(botao('Base').getAttribute('aria-pressed')).toBe('false');
        expect(titulo(container)).toBe('Poder Atual (c/ Formas)');
        expect(radares(container)).toHaveLength(1);
        expect(linhas(container)).toHaveLength(8);
        expect(container.querySelectorAll('.analise-linha--cabecalho')).toHaveLength(1);
        linhas(container).forEach(r => {
            expect(r.querySelectorAll('.ficha-poder-pilula')).toHaveLength(1);
            expect(r.querySelectorAll('.analise-base')).toHaveLength(1);
            expect(r.querySelectorAll('.analise-atual')).toHaveLength(1);
        });
    });

    it('trocar para Base e voltar atualiza título, aria-pressed e localStorage', () => {
        const { container, state } = montar();
        fireEvent.click(botao('Base'));
        expect(botao('Base').getAttribute('aria-pressed')).toBe('true');
        expect(botao('Atual (c/ Formas)').getAttribute('aria-pressed')).toBe('false');
        expect(titulo(container)).toBe('Status (Rank Base)');
        expect(localStorage.getItem(CHAVE)).toBe('base');
        expect(radares(container)).toHaveLength(1);
        fireEvent.click(botao('Atual (c/ Formas)'));
        expect(titulo(container)).toBe('Poder Atual (c/ Formas)');
        expect(localStorage.getItem(CHAVE)).toBe('atual');
        expect(state.updateFicha).not.toHaveBeenCalled(); // visão é só local
    });

    it.each([['base', 'Base'], ['atual', 'Atual (c/ Formas)'], ['lixo', 'Atual (c/ Formas)'], ['', 'Atual (c/ Formas)']])(
        'valor salvo "%s" abre em %s', (salvo, nome) => {
            localStorage.setItem(CHAVE, salvo);
            montar();
            expect(botao(nome).getAttribute('aria-pressed')).toBe('true');
        });

    it('localStorage indisponível não quebra', () => {
        vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('bloqueado'); });
        vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('bloqueado'); });
        montar();
        fireEvent.click(botao('Base'));
        expect(botao('Base').getAttribute('aria-pressed')).toBe('true');
    });

    it('cada visão usa o seu rótulo customizado e edita a própria chave', () => {
        const { container, ficha } = montar({ extra: { labels: { tituloAnaliseAtual: 'Fúria', tituloAnaliseBase: 'Raiz' } } });
        expect(titulo(container)).toBe('Fúria');
        fireEvent.click(botao('Base'));
        expect(titulo(container)).toBe('Raiz');
        fireEvent.change(container.querySelector('.analise-titulo input'), { target: { value: 'Tronco' } });
        expect(ficha.labels).toEqual({ tituloAnaliseAtual: 'Fúria', tituloAnaliseBase: 'Tronco' });
    });

    it('com Forma: pílula segue a visão; Base/Atual ficam iguais e só o atributo aumentado ganha --subiu', () => {
        const { container } = montar({ extra: { forca: { base: 50000000, mFormas: 3 } } });
        const [forca, destreza] = linhas(container);
        const valores = () => [forca.querySelector('.analise-base input').value, forca.querySelector('.analise-atual').textContent];
        const antes = valores();
        const pAtual = pilula(forca);
        const pDes = pilula(destreza);
        expect(forca.querySelector('.analise-atual').classList.contains('analise-atual--subiu')).toBe(true);
        expect(destreza.querySelector('.analise-atual').classList.contains('analise-atual--subiu')).toBe(false);
        fireEvent.click(botao('Base'));
        expect(pilula(forca)).not.toBe(pAtual);
        expect(pilula(destreza)).toBe(pDes);
        expect(valores()).toEqual(antes);
        expect(forca.querySelector('.analise-atual').classList.contains('analise-atual--subiu')).toBe(true);
    });

    it('atributo vazio e zerado: sem --subiu', () => {
        const { container } = montar({ extra: { forca: { base: '' }, destreza: { base: 0 } } });
        linhas(container).slice(0, 2).forEach(r => {
            expect(r.querySelector('.analise-atual').textContent).toBe('0');
            expect(r.querySelector('.analise-atual--subiu')).toBeNull();
        });
    });

    it.each(['Base', 'Atual (c/ Formas)'])('controles de Pool e edição da base funcionam na visão %s', (nome) => {
        const { container, ficha } = montar({ extra: { statusPool: 10, statusPoolAlocado: { forca: 5000 }, statusPoolGasto: 5 } });
        fireEvent.click(botao(nome));
        const [forca, destreza] = linhas(container);
        expect(within(forca.querySelector('.analise-base')).getByRole('button', { name: '+ Pool' })).toBeTruthy();
        expect(within(forca.querySelector('.analise-base')).getByRole('button', { name: '− Pool' })).toBeTruthy();
        expect(within(destreza).queryByRole('button', { name: '− Pool' })).toBeNull();
        const campo = destreza.querySelector('.analise-base input');
        fireEvent.focus(campo);
        fireEvent.change(campo, { target: { value: '70' } });
        expect(ficha.destreza.base).toBe(70000);
    });

    it('rótulo editável do atributo é o salvo na ficha', () => {
        montar({ extra: { labels: { lblFor: 'Poderio' } } });
        expect(screen.getByDisplayValue('Poderio').closest('.analise-linha')).toBeTruthy();
    });
});

describe('Prestígio: barra de progresso até Ascender', () => {
    const barra = (k) => screen.getByRole('progressbar', { name: `Prestígio de ${k} até Ascender` });
    const conferir = (k, agora) => {
        const b = barra(k);
        expect(b.getAttribute('aria-valuemin')).toBe('0');
        expect(b.getAttribute('aria-valuemax')).toBe('100');
        expect(b.getAttribute('aria-valuenow')).toBe(String(agora));
        expect(b.style.getPropertyValue('--progresso')).toBe(`${agora}%`);
        expect(b.classList.contains('prestigio-progresso--cheio')).toBe(agora === 100);
    };

    it.each([['jogador', false], ['mestre', true]])('seis barras, uma por categoria (%s)', (_, isMestre) => {
        montar({ isMestre, extra: { vida: { base: 100000000 }, mana: { base: 100000000 }, aura: { base: 990000000 }, chakra: { base: 9000000000 } } });
        const nomes = ['vida', 'mana', 'aura', 'chakra', 'corpo', 'status'];
        nomes.forEach(k => expect(barra(k)).toBeTruthy());
        conferir('vida', 100);
        conferir('mana', 10);
        conferir('aura', 99);
        conferir('chakra', 100); // 900 pontos, limitado a 100
        conferir('corpo', 0);
    });

    it.each([[undefined, 0], [-5, 0], [50.9, 50], [100, 100], [250, 100]])('status com prestígio %s mostra %s', (p, esperado) => {
        montar({ extra: { statusPrestigioAplicado: p } });
        conferir('status', esperado);
    });
});
