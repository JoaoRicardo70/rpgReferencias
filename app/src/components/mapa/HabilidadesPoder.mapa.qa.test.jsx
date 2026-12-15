import React from 'react';
import { render, screen, cleanup, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { MapaFormProvider, useMapaForm } from './MapaFormContext';
import { MapaTecnicasRapidas } from './MapaCombate';
import { PoderesFormProvider, usePoderesForm } from '../poderes/PoderesFormContext';
import { PoderesLista } from '../poderes/PoderesSubComponents';
import useStore from '../../stores/useStore';
import * as sync from '../../services/firebase-sync';
import { FATOR_EXIBICAO_VITAIS } from '../../core/vitals';

vi.mock('../../stores/useStore', () => ({ default: vi.fn(), sanitizarNome: (n) => String(n || '') }));
vi.mock('../../services/firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(), salvarFirebaseImediato: vi.fn(() => Promise.resolve()), enviarParaFeed: vi.fn(),
    salvarCamposPersonagem: vi.fn(), uploadImagem: vi.fn(), salvarCenarioCompleto: vi.fn(), zerarIniciativaGlobal: vi.fn(),
}));

const F = FATOR_EXIBICAO_VITAIS;
const stat = (atual) => ({ base: 100000000, mBase: 1, mGeral: 1, mFormas: 1, mAbsoluto: 1, mUnico: '1.0', atual, regeneracao: 0 });
const ficha = (extra = {}) => ({
    iniciativa: 10, posicao: { x: 0, y: 0, z: 0 },
    acoes: { padrao: { max: 1, atual: 1 }, bonus: { max: 1, atual: 1 }, reacao: { max: 1, atual: 1 } },
    vida: stat(1), mana: stat(100 * F), aura: stat(100 * F), chakra: stat(100 * F), corpo: stat(100 * F),
    poderes: [], inventario: [], passivas: [], combate: { fadigaTurnos: 0 }, ...extra,
});
let st;
function montarStore(minha, extra = {}) {
    st = {
        minhaFicha: minha, meuNome: 'Aria', isMestre: false, mesaCriador: '', feedCombate: [], alvoSelecionado: null, abaAtiva: 'mapa',
        updateFicha: vi.fn((cb) => cb(minha)), setAbaAtiva: vi.fn(),
        efeitosTemp: [], setEfeitosTemp: vi.fn(), efeitosTempPassivos: [], setEfeitosTempPassivos: vi.fn(),
        poderEditandoId: null, setPoderEditandoId: vi.fn(), pastasFechadasMapaTecnicas: {}, setPastasFechadasMapaTecnicas: vi.fn(),
        cenario: { ativa: 'default', combates: { default: { ativo: true, rodada: 1 } }, lista: { default: { nome: 'Cena', escala: 1.5 } }, turnoAtualIndex: 0 },
        ...extra,
        personagens: { Filler: { nome: 'Filler', iniciativa: 20, posicao: { x: 5, y: 5, z: 0 } }, ...(extra.personagens || {}) },
    };
    useStore.mockImplementation((sel) => (typeof sel === 'function' ? sel(st) : st));
    useStore.getState = () => st;
}
let probe;
function Harness() { probe = useMapaForm(); return null; }
const turno = () => act(() => { probe.avancarTurno(); });

beforeEach(() => { vi.clearAllMocks(); window.alert = vi.fn(); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('inicio de turno - recargas de habilidades', () => {
    it('minha ficha: cai 1 e fica {} ao zerar', () => {
        const minha = ficha({ combate: { fadigaTurnos: 0, recargasHab: { a: 2, b: 1 } } });
        montarStore(minha);
        render(<MapaFormProvider><Harness /></MapaFormProvider>);
        turno();
        expect(minha.combate.recargasHab).toEqual({ a: 1 });
    });
    it('outro jogador: grava o mapa (inclusive vazio) sem mutar o espelho', () => {
        const amigo = ficha({ iniciativa: 15, combate: { fadigaTurnos: 0, recargasHab: { a: 1 } } });
        const minha = ficha();
        montarStore(minha, { personagens: { Aria: minha, Borin: amigo } });
        render(<MapaFormProvider><Harness /></MapaFormProvider>);
        turno();
        const [nome, campos] = sync.salvarCamposPersonagem.mock.calls[0];
        expect(nome).toBe('Borin');
        expect(campos['combate/recargasHab']).toEqual({});
        expect(amigo.combate.recargasHab).toEqual({ a: 1 });
    });
    it('outro jogador sem recargas: o caminho nem e gravado', () => {
        const minha = ficha();
        montarStore(minha, { personagens: { Aria: minha, Borin: ficha({ iniciativa: 15 }) } });
        render(<MapaFormProvider><Harness /></MapaFormProvider>);
        turno();
        expect('combate/recargasHab' in sync.salvarCamposPersonagem.mock.calls[0][1]).toBe(false);
    });
});


// Itens de uso direto (core/usoDireto.js): nao ligam, ficam na lista "Uso direto" com o botao Usar.
const direto = (id, nome, extra = {}) => ({ id, nome, categoria: 'habilidade', uso: 'direto', ativa: false, efeitos: [], efeitosPassivos: [], tipoAcao: 'livre', direto: { dano: { valor: '300' }, alvo: 'um' }, ...extra });
const poderes = [
    { id: 1, nome: 'Olho Rubro', categoria: 'ocular', ativa: true, efeitos: [], efeitosPassivos: [] },
    direto('d1', 'Visao Rubra', { requisitos: [{ tipo: 'ligado', ref: { tipo: 'poder', id: 1, nome: 'Olho Rubro' } }] }),
    direto('d2', 'Barreira'),
    direto('d3', 'Aura Fixa', { direto: { passiva: true } }),
    { id: 4, nome: 'Simples', categoria: 'habilidade', ativa: true, efeitos: [], efeitosPassivos: [] },
    null,
];

describe('painel de tecnicas do Mapa - uso direto', () => {
    it('lista os de uso direto (menos passivos) com botao Usar, fora dos chips de ligar', () => {
        montarStore(ficha({ poderes }));
        const { container } = render(<PoderesFormProvider><MapaTecnicasRapidas /></PoderesFormProvider>);
        ['Visao Rubra', 'Barreira'].forEach(n => expect(screen.getByRole('button', { name: `Usar ${n}` })).toBeTruthy());
        expect(screen.queryByRole('button', { name: 'Usar Aura Fixa' })).toBeNull();
        expect(screen.queryByRole('button', { name: /^Editar/ })).toBeNull();
        expect(document.querySelectorAll('.uso-direto-lista')).toHaveLength(1);
        const chips = [...container.querySelectorAll('.mapa-tecnica-chip')].map(c => c.textContent);
        expect(chips.some(t => t.includes('Olho Rubro'))).toBe(true);
        expect(chips.some(t => t.includes('Simples'))).toBe(true);
        ['Visao Rubra', 'Barreira', 'Aura Fixa'].forEach(n => expect(chips.some(t => t.includes(n))).toBe(false));
    });
    it('so itens de uso direto: nao mostra o aviso de "nenhuma tecnica" e mostra a lista', () => {
        montarStore(ficha({ poderes: [direto('d2', 'Barreira')] }));
        render(<PoderesFormProvider><MapaTecnicasRapidas /></PoderesFormProvider>);
        expect(screen.getByRole('button', { name: 'Usar Barreira' })).toBeTruthy();
    });
    it('so passivos de uso direto: nenhuma lista de Uso direto', () => {
        montarStore(ficha({ poderes: [direto('d3', 'Aura Fixa', { direto: { passiva: true } })] }));
        render(<PoderesFormProvider><MapaTecnicasRapidas /></PoderesFormProvider>);
        expect(document.querySelectorAll('.uso-direto-lista')).toHaveLength(0);
    });
    it('sem poderes: continua o aviso de lista vazia', () => {
        montarStore(ficha({ poderes: [] }));
        const { container } = render(<PoderesFormProvider><MapaTecnicasRapidas /></PoderesFormProvider>);
        expect(container.textContent).toContain('Minhas Técnicas');
        expect(document.querySelectorAll('.uso-direto-lista')).toHaveLength(0);
    });
    it('ficha com Habilidades antigas dentro do Poder: migra ao abrir o Livro e nao repete', () => {
        const minha = ficha({ poderes: [{ id: 7, nome: 'Olho Rubro', categoria: 'ocular', ativa: true, efeitos: [], efeitosPassivos: [], habilidades: [{ id: 'h1', nome: 'Limbo', tipo: 'acao', dano: { valor: '5' } }] }] });
        montarStore(minha);
        const { unmount } = render(<PoderesFormProvider><MapaTecnicasRapidas /></PoderesFormProvider>);
        expect(minha.poderes).toHaveLength(2);
        expect(minha.poderes[0]).not.toHaveProperty('habilidades');
        expect(minha.poderes[1]).toMatchObject({ id: 'hbm_7_h1', uso: 'direto' });
        expect(sync.salvarFichaSilencioso).toHaveBeenCalled();
        unmount();
        render(<PoderesFormProvider><MapaTecnicasRapidas /></PoderesFormProvider>);
        expect(minha.poderes).toHaveLength(2);
    });
});

describe('Grimorio - cartoes de itens de uso direto', () => {
    it('uso direto mostra Usar e o editor de efeitos, sem o botao de ligar', () => {
        montarStore(ficha({ poderes: [direto('d1', 'Rajada')] }));
        render(<PoderesFormProvider><PoderesLista /></PoderesFormProvider>);
        expect(screen.getByRole('button', { name: 'Usar Rajada' })).toBeTruthy();
        expect(screen.getByRole('button', { name: /Efeitos do uso direto/ })).toBeTruthy();
        expect(screen.queryByText('Desativada')).toBeNull();
        expect(screen.queryByText('★ ATIVADA')).toBeNull();
    });
    it('item comum mostra o botao de ligar e nenhum Usar nem editor de uso direto', () => {
        montarStore(ficha({ poderes: [{ id: 9, nome: 'Golpe', categoria: 'habilidade', ativa: false, efeitos: [], efeitosPassivos: [] }] }));
        render(<PoderesFormProvider><PoderesLista /></PoderesFormProvider>);
        expect(screen.getByText('Desativada')).toBeTruthy();
        expect(screen.queryByRole('button', { name: /^Usar / })).toBeNull();
        expect(screen.queryByRole('button', { name: /Efeitos do uso direto/ })).toBeNull();
    });
    it('todo cartao tem o criador de Habilidades que nascem do item (sem a secao antiga)', () => {
        montarStore(ficha({ poderes: [{ id: 9, nome: 'Golpe', categoria: 'habilidade', ativa: false, efeitos: [], efeitosPassivos: [] }] }));
        render(<PoderesFormProvider><PoderesLista /></PoderesFormProvider>);
        expect(screen.getByRole('button', { name: /\+ Habilidade que nasce daqui/ })).toBeTruthy();
        expect(screen.queryByRole('button', { name: /Habilidades \(0\)/ })).toBeNull();
    });
});

describe('togglePoder - guarda de uso direto', () => {
    let probe;
    function Sonda() { probe = usePoderesForm(); return null; }
    it('nao liga um item de uso direto: alerta, ativa continua false e nada e gravado', () => {
        const minha = ficha({ poderes: [direto('d1', 'Rajada', { usosMax: 3, usosPor: 'cena' })] });
        montarStore(minha);
        render(<PoderesFormProvider><Sonda /></PoderesFormProvider>);
        act(() => { probe.togglePoder('d1'); });
        expect(window.alert).toHaveBeenCalledTimes(1);
        expect(window.alert.mock.calls[0][0]).toContain('Rajada');
        expect(window.alert.mock.calls[0][0]).toContain('uso direto');
        expect(minha.poderes[0].ativa).toBe(false);
        expect(minha.combate.usosPoderes).toBeUndefined();
        expect(st.updateFicha).not.toHaveBeenCalled();
        expect(sync.salvarFichaSilencioso).not.toHaveBeenCalled();
    });
    it('item comum continua ligando normalmente', () => {
        const minha = ficha({ poderes: [{ id: 4, nome: 'Simples', categoria: 'habilidade', ativa: false, efeitos: [], efeitosPassivos: [] }] });
        montarStore(minha);
        render(<PoderesFormProvider><Sonda /></PoderesFormProvider>);
        act(() => { probe.togglePoder(4); });
        expect(minha.poderes[0].ativa).toBe(true);
        expect(window.alert).not.toHaveBeenCalled();
    });
    it('item de uso direto que estava ligado (dado antigo) ainda pode ser desligado', () => {
        const minha = ficha({ poderes: [direto('d1', 'Rajada', { ativa: true })] });
        montarStore(minha);
        render(<PoderesFormProvider><Sonda /></PoderesFormProvider>);
        act(() => { probe.togglePoder('d1'); });
        expect(minha.poderes[0].ativa).toBe(false);
        expect(window.alert).not.toHaveBeenCalled();
    });
});
