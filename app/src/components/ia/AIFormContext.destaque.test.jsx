import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { renderHook, act, cleanup } from '@testing-library/react';

vi.mock('firebase/database', () => ({ ref: vi.fn((db, p) => p), onValue: vi.fn(), set: vi.fn(), get: vi.fn() }));
vi.mock('../../services/firebase-config', () => ({ db: {}, functions: {}, auth: {} }));
vi.mock('pdfjs-dist', () => ({ GlobalWorkerOptions: {}, version: '0', getDocument: vi.fn() }));
vi.mock('../../services/sextaFeiraIA', () => ({ chamarGemini: vi.fn(), traduzirErroGemini: vi.fn() }));
vi.mock('../../services/firebase-sync', () => ({ salvarFichaSilencioso: vi.fn() }));
vi.mock('../../services/sextaFeiraDados', () => ({
    LIMITE_MENSAGENS_CHAT_SALVAS: 60,
    carregarChat: vi.fn(), salvarChat: vi.fn(),
    carregarEventosFeedDesde: vi.fn(), carregarTranscricoesDesde: vi.fn(),
    memorizarFato: vi.fn(), apagarFato: vi.fn(), lerUltimoResumoEm: vi.fn(), gravarUltimoResumoEm: vi.fn(),
    anexarNaFicha: vi.fn(), enviarPendente: vi.fn(), registrarDecisao: vi.fn(), reivindicarPendente: vi.fn(),
}));
const dialogos = vi.hoisted(() => ({
    avisar: vi.fn(), confirmar: vi.fn(), pedirTexto: vi.fn(), pedirTextos: vi.fn(),
}));
vi.mock('./DialogosSexta', () => ({ useDialogosSexta: () => dialogos, ModalSexta: () => null }));

import { AIFormProvider, useAIForm } from './AIFormContext';
import useStore from '../../stores/useStore';
import { chamarGemini } from '../../services/sextaFeiraIA';
import { salvarFichaSilencioso } from '../../services/firebase-sync';
import * as dados from '../../services/sextaFeiraDados';

const fichaBase = (over = {}) => ({
    bio: { raca: 'Humano', classe: 'Guerreiro' },
    vida: { base: 5000000, atual: 5000000 }, mana: { base: 50000000, atual: 50000000 },
    aura: { base: 50000000, atual: 50000000 }, chakra: { base: 50000000, atual: 50000000 },
    corpo: { base: 50000000, atual: 50000000 }, forca: { base: 1000000 },
    poderes: [], inventario: [], passivas: [], seresSelados: [], ataquesElementais: [], combate: {}, supressaoPoder: 100,
    ...over,
});
const capitulos = () => [
    { id: 1, titulo: 'Cap Um', tierList: [], arcos: [{ id: 11, titulo: 'A1', texto: 't' }] },
    { id: 2, titulo: 'Cap Dois', tierList: [{ nome: 'Ana', avatar: 'av.png', rank: 'C' }], arcos: [{ id: 21, titulo: 'A2', texto: 't' }] },
];
const wrapper = ({ children }) => <AIFormProvider>{children}</AIFormProvider>;
const montar = () => renderHook(() => useAIForm(), { wrapper });

beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
    [chamarGemini, dados.anexarNaFicha, dados.enviarPendente, dados.registrarDecisao, dados.reivindicarPendente].forEach(m => m.mockReset());
    dados.carregarChat.mockResolvedValue(null);
    dados.salvarChat.mockResolvedValue();
    dados.carregarEventosFeedDesde.mockResolvedValue([]);
    dados.carregarTranscricoesDesde.mockResolvedValue([]);
    dados.anexarNaFicha.mockResolvedValue();
    dados.enviarPendente.mockResolvedValue({});
    dados.registrarDecisao.mockResolvedValue();
    dialogos.confirmar.mockResolvedValue(true);
    useStore.setState({
        meuNome: 'Mestre', minhaFicha: fichaBase(), isMestre: true, mesaId: 'M1',
        sextaFeiraConfig: { chaveGemini: 'K', modelo: 'm' }, registrosCompartilhados: false,
        sextaFeiraPendentes: {}, sextaFeiraDecisoes: {}, sextaFeiraMemoria: {},
        personagens: { Ana: fichaBase() },
        resumoTurnoMapa: null, cenario: null,
        loreCapitulosPresente: capitulos(), loreCapitulosFuturo: [],
        loreCapituloAtivoId: 1, loreArcoAtivoIdPresente: 11, loreCapFuturoAtivoId: null, loreArcoAtivoIdFuturo: null,
    });
});
afterEach(() => cleanup());

// Faz o "Gemini" chamar a ferramenta de verdade e devolver um texto.
function gemini(chamadas) {
    chamarGemini.mockImplementation(async ({ ferramentas }) => {
        for (const [nome, args] of chamadas) await ferramentas.executar(nome, args);
        return 'Preparei.';
    });
}
async function pedir(r, chamadas, texto = 'crie algo') {
    gemini(chamadas);
    act(() => r.current.setMensagem(texto));
    await act(async () => { await r.current.enviarMensagem(); });
    const idx = r.current.historico.length - 1;
    return { idx, msg: r.current.historico[idx], proposta: r.current.historico[idx].propostas?.[0] };
}
const HAB = ['propor_habilidade', { nome: 'Golpe Solar', categoria: 'habilidade', dadosQtd: 2, dadosFaces: 6, custoPercentual: 10 }];


const ITEM = ['propor_item', { nome: 'Espada', tipo: 'arma' }];
const MAGIA = ['propor_magia', { nome: 'Chama', elemento: 'Fogo' }];

describe('destaque da Sexta-Feira ao montar na propria ficha', () => {
    beforeEach(() => { useStore.setState({ destaqueSexta: null, abaAtiva: 'aba-mapa', fichaPaginaPedida: null }); });
    afterEach(() => { vi.useRealTimers(); });

    it('poder: grava destaque { campo, id, em } e vai para o Grimorio', async () => {
        const { result } = montar();
        const { idx, proposta } = await pedir(result, [HAB]);
        await act(async () => { await result.current.aplicarProposta(idx, proposta.id); });
        const poder = useStore.getState().minhaFicha.poderes[0];
        const d = useStore.getState().destaqueSexta;
        expect(d).toMatchObject({ campo: 'poderes', id: poder.id });
        expect(typeof d.em).toBe('number');
        expect(useStore.getState().abaAtiva).toBe('aba-grimorio');
    });
    it('magia: destaque em ataquesElementais e aba do Grimorio', async () => {
        const { result } = montar();
        const { idx, proposta } = await pedir(result, [MAGIA]);
        await act(async () => { await result.current.aplicarProposta(idx, proposta.id); });
        const m = useStore.getState().minhaFicha.ataquesElementais[0];
        expect(useStore.getState().destaqueSexta).toMatchObject({ campo: 'ataquesElementais', id: m.id });
        expect(useStore.getState().abaAtiva).toBe('aba-grimorio');
    });
    it('item: destaque em inventario e abre a Ficha na pagina 5', async () => {
        const { result } = montar();
        const { idx, proposta } = await pedir(result, [ITEM]);
        await act(async () => { await result.current.aplicarProposta(idx, proposta.id); });
        const it0 = useStore.getState().minhaFicha.inventario[0];
        expect(useStore.getState().destaqueSexta).toMatchObject({ campo: 'inventario', id: it0.id });
        expect(useStore.getState().fichaPaginaPedida).toMatchObject({ pagina: 5 });
        expect(useStore.getState().abaAtiva).toBe('aba-Ficha Def');
    });
    it('na ficha de OUTRO jogador: nao destaca nem navega', async () => {
        const { result } = montar();
        const { idx, proposta } = await pedir(result, [['propor_habilidade', { nome: 'Raio', alvo: 'Ana' }]]);
        await act(async () => { await result.current.aplicarProposta(idx, proposta.id); });
        expect(dados.anexarNaFicha).toHaveBeenCalled();
        expect(useStore.getState().destaqueSexta).toBeNull();
        expect(useStore.getState().abaAtiva).toBe('aba-mapa');
    });
    it('Tier List: nao destaca nem navega', async () => {
        const { result } = montar();
        const { idx, proposta } = await pedir(result, [['propor_tier_list', { ranks: [{ nome: 'Ana', rank: 'S' }] }]]);
        await act(async () => { await result.current.aplicarProposta(idx, proposta.id); });
        expect(useStore.getState().destaqueSexta).toBeNull();
        expect(useStore.getState().abaAtiva).toBe('aba-mapa');
    });
    it('some sozinho depois de 8 s', async () => {
        const { result } = montar();
        const { idx, proposta } = await pedir(result, [HAB]);
        vi.useFakeTimers();
        await act(async () => { await result.current.aplicarProposta(idx, proposta.id); });
        expect(useStore.getState().destaqueSexta).not.toBeNull();
        act(() => { vi.advanceTimersByTime(7900); });
        expect(useStore.getState().destaqueSexta).not.toBeNull();
        act(() => { vi.advanceTimersByTime(200); });
        expect(useStore.getState().destaqueSexta).toBeNull();
    });
    it('um destaque mais novo nao e apagado pelo timer do anterior', async () => {
        const { result } = montar();
        const a = await pedir(result, [HAB]);
        const b = await pedir(result, [['propor_habilidade', { nome: 'Outro', categoria: 'habilidade' }]]);
        vi.useFakeTimers();
        await act(async () => { await result.current.aplicarProposta(a.idx, a.proposta.id); });
        act(() => { vi.advanceTimersByTime(5000); });
        await act(async () => { await result.current.aplicarProposta(b.idx, b.proposta.id); });
        const poderes = useStore.getState().minhaFicha.poderes;
        expect(poderes).toHaveLength(2);
        expect(String(useStore.getState().destaqueSexta.id)).toBe(String(poderes[1].id));
        act(() => { vi.advanceTimersByTime(3100); }); // 8,1 s do primeiro: seu timer ja disparou
        expect(String(useStore.getState().destaqueSexta?.id)).toBe(String(poderes[1].id));
        act(() => { vi.advanceTimersByTime(5000); });
        expect(useStore.getState().destaqueSexta).toBeNull();
    });
});

describe('tirarRegraDaProposta', () => {
    const COM_NOTAS = ['propor_habilidade', { nome: 'Golpe', categoria: 'habilidade', notasIA: '- Só de dia\n- Dobra no eclipse' }];
    it('tira a linha pedida do notasIA do cartao aberto', async () => {
        const { result } = montar();
        const { idx, proposta } = await pedir(result, [COM_NOTAS]);
        expect(proposta.objeto.notasIA).toContain('Só de dia');
        act(() => result.current.tirarRegraDaProposta(idx, proposta.id, 'Só de dia'));
        expect(result.current.historico[idx].propostas[0].objeto.notasIA).toBe('Dobra no eclipse');
        expect(result.current.historico[idx].propostas[0].estado).toBe('nova');
    });
    it('nao mexe em cartao que nao esta nova', async () => {
        const { result } = montar();
        const { idx, proposta } = await pedir(result, [COM_NOTAS]);
        act(() => result.current.descartarProposta(idx, proposta.id));
        const antes = result.current.historico[idx].propostas[0].objeto.notasIA;
        act(() => result.current.tirarRegraDaProposta(idx, proposta.id, 'Só de dia'));
        expect(result.current.historico[idx].propostas[0].objeto.notasIA).toBe(antes);
    });
    it('id inexistente: nao quebra', async () => {
        const { result } = montar();
        const { idx } = await pedir(result, [COM_NOTAS]);
        expect(() => act(() => result.current.tirarRegraDaProposta(idx, 'prop_nada', 'x'))).not.toThrow();
        expect(() => act(() => result.current.tirarRegraDaProposta(99, 'prop_nada', 'x'))).not.toThrow();
    });
});
