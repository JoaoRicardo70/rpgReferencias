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
const capitulos = () => [{ id: 1, titulo: 'Cap Um', tierList: [], arcos: [{ id: 11, titulo: 'A1', texto: 't' }] }];
const montar = (local) => renderHook(() => useAIForm(), {
    wrapper: ({ children }) => (local ? <AIFormProvider local={local}>{children}</AIFormProvider> : <AIFormProvider>{children}</AIFormProvider>),
});

beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
    [chamarGemini, dados.anexarNaFicha, dados.enviarPendente, dados.registrarDecisao, dados.reivindicarPendente].forEach(m => m.mockReset());
    dados.carregarChat.mockResolvedValue(null);
    dados.salvarChat.mockResolvedValue();
    dados.carregarEventosFeedDesde.mockResolvedValue([]);
    dados.carregarTranscricoesDesde.mockResolvedValue([]);
    dialogos.confirmar.mockResolvedValue(true);
    useStore.setState({
        meuNome: 'Mestre', minhaFicha: fichaBase({ poderes: [{ id: 'p1', nome: 'Barreira' }] }), isMestre: true, mesaId: 'M1',
        sextaFeiraConfig: { chaveGemini: 'K', modelo: 'm' }, registrosCompartilhados: false,
        sextaFeiraPendentes: {}, sextaFeiraDecisoes: {}, sextaFeiraMemoria: {},
        personagens: { Ana: fichaBase() },
        resumoTurnoMapa: null, cenario: null,
        loreCapitulosPresente: capitulos(), loreCapitulosFuturo: [],
        loreCapituloAtivoId: 1, loreArcoAtivoIdPresente: 11, loreCapFuturoAtivoId: null, loreArcoAtivoIdFuturo: null,
        abaAtiva: 'aba-Ficha Def', sextaGavetaAberta: false, rascunhoSexta: null, rascunhosSexta: [], grimorioPaginaPedida: null, fichaPaginaPedida: null, destaqueSexta: null,
    });
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

// Turno que chama as ferramentas e só termina quando `liberar()` é chamado.
function turnoPendente(chamadas, resposta = 'Pronto.') {
    let liberar; const trava = new Promise(res => { liberar = res; });
    const resultados = [];
    chamarGemini.mockImplementationOnce(async ({ ferramentas }) => {
        for (const [nome, args] of chamadas) resultados.push(await ferramentas.executar(nome, args));
        await trava;
        return resposta;
    });
    return { liberar: () => liberar(), resultados };
}
async function enviar(r, texto = 'pedido') {
    act(() => r.current.setMensagem(texto));
    let p;
    await act(async () => { p = r.current.enviarMensagem(); await Promise.resolve(); });
    return { p };
}
async function turnoCompleto(r, chamadas, resposta) {
    const t = turnoPendente(chamadas, resposta); t.liberar();
    const { p } = await enviar(r);
    await act(async () => { await p; });
    return t.resultados;
}

describe('abrir_na_tela — local "gaveta" (imediato)', () => {
    it('muda de aba na hora, sem esperar a resposta e sem tocar na gaveta', async () => {
        const { result: r } = montar('gaveta');
        const t = turnoPendente([['abrir_na_tela', { destino: 'combate' }]]);
        const { p } = await enviar(r);
        await act(async () => { await Promise.resolve(); await Promise.resolve(); });
        expect(r.current.carregando).toBe(true);
        expect(useStore.getState().abaAtiva).toBe('aba-combate');
        expect(useStore.getState().sextaGavetaAberta).toBe(false);
        expect(t.resultados[0]).toMatchObject({ ok: true });
        await act(async () => { t.liberar(); await p; });
    });
    it('Grimório + página pede a página', async () => {
        const { result: r } = montar('gaveta');
        await turnoCompleto(r, [['abrir_na_tela', { destino: 'grimorio', pagina: 'elementos' }]]);
        const s = useStore.getState();
        expect(s.abaAtiva).toBe('aba-grimorio');
        expect(s.grimorioPaginaPedida).toMatchObject({ pagina: 2 });
    });
    it('Ficha + página usa abrirFichaNaPagina', async () => {
        useStore.setState({ abaAtiva: 'aba-mapa' });
        const { result: r } = montar('gaveta');
        await turnoCompleto(r, [['abrir_na_tela', { destino: 'ficha', pagina: 'pactos' }]]);
        const s = useStore.getState();
        expect(s.abaAtiva).toBe('aba-Ficha Def');
        expect(s.fichaPaginaPedida).toMatchObject({ pagina: 6 });
    });
    it('item: abre onde fica e destaca', async () => {
        const { result: r } = montar('gaveta');
        await turnoCompleto(r, [['abrir_na_tela', { item: 'Barreira' }]]);
        const s = useStore.getState();
        expect(s.abaAtiva).toBe('aba-grimorio');
        expect(s.destaqueSexta).toMatchObject({ campo: 'poderes', id: 'p1' });
    });
    it('erro devolvido à IA e a tela não muda', async () => {
        const { result: r } = montar('gaveta');
        const res = await turnoCompleto(r, [['abrir_na_tela', { destino: 'inexistente' }]]);
        expect(res[0].erro).toBeTruthy();
        expect(useStore.getState().abaAtiva).toBe('aba-Ficha Def');
    });
    it('jogador não abre o painel do Mestre', async () => {
        useStore.setState({ isMestre: false, meuNome: 'Joao' });
        const { result: r } = montar('gaveta');
        const res = await turnoCompleto(r, [['abrir_na_tela', { destino: 'mestre' }]]);
        expect(res[0].erro).toMatch(/Mestre/);
        expect(useStore.getState().abaAtiva).toBe('aba-Ficha Def');
    });
    it('com a mesa desligada ainda abre abas, mas não procura itens', async () => {
        localStorage.setItem('rpgSextaFeira_preferencias', JSON.stringify({ mesa: false, lore: true, memoria: true, voz: false }));
        const { result: r } = montar('gaveta');
        const res = await turnoCompleto(r, [['abrir_na_tela', { destino: 'mapa' }], ['abrir_na_tela', { item: 'Barreira' }]]);
        expect(res[0].ok).toBe(true);
        expect(res[1].erro).toMatch(/desligados/);
        expect(useStore.getState().abaAtiva).toBe('aba-mapa');
    });
});

describe('abrir_na_tela — local "aba" (passagem para a gaveta)', () => {
    it('espera a resposta terminar e então abre a gaveta e muda de aba; padrão é "aba"', async () => {
        const { result: r } = montar(); // sem prop => 'aba'
        const t = turnoPendente([['abrir_na_tela', { destino: 'grimorio', pagina: 'estados' }]]);
        const { p } = await enviar(r);
        await act(async () => { await Promise.resolve(); await Promise.resolve(); });
        expect(r.current.carregando).toBe(true);
        expect(t.resultados[0].instrucao).toMatch(/assim que terminar/);
        expect(useStore.getState().abaAtiva).toBe('aba-Ficha Def');
        expect(useStore.getState().sextaGavetaAberta).toBe(false);
        await act(async () => { t.liberar(); await p; });
        await act(async () => { await Promise.resolve(); });
        const s = useStore.getState();
        expect(s.sextaGavetaAberta).toBe(true);
        expect(s.abaAtiva).toBe('aba-grimorio');
        expect(s.grimorioPaginaPedida).toMatchObject({ pagina: 3 });
    });
    it('grava a conversa em localStorage antes de passar', async () => {
        const { result: r } = montar('aba');
        await turnoCompleto(r, [['abrir_na_tela', { destino: 'mapa' }]], 'Abrindo o mapa.');
        const salvo = JSON.parse(localStorage.getItem('rpgSextaFeira_chat_M1_Mestre'));
        expect(salvo.some(m => m.texto === 'Abrindo o mapa.')).toBe(true);
        expect(useStore.getState().sextaGavetaAberta).toBe(true);
        expect(useStore.getState().abaAtiva).toBe('aba-mapa');
    });
    it('turno com erro: a navegação pendente ainda é executada ao fim (carregando=false) sem travar', async () => {
        chamarGemini.mockImplementationOnce(async ({ ferramentas }) => { await ferramentas.executar('abrir_na_tela', { destino: 'mapa' }); throw new Error('falhou'); });
        const { result: r } = montar('aba');
        const { p } = await enviar(r);
        await act(async () => { await p; });
        expect(r.current.carregando).toBe(false);
    });
});

describe('rascunho na ficha (propor_*)', () => {
    const HAB = ['propor_habilidade', { nome: 'Golpe Solar', categoria: 'habilidade', dadosQtd: 2, dadosFaces: 6, custoPercentual: 10 }];
    const ITEM = ['propor_item', { nome: 'Espada', tipo: 'arma' }];
    const MAGIA = ['propor_magia', { nome: 'Chama', elemento: 'Fogo' }];

    it('poder: cria rascunho com dono, parciais durante o turno, navega (gaveta)', async () => {
        const { result: r } = montar('gaveta');
        const t = turnoPendente([HAB]);
        const { p } = await enviar(r);
        await act(async () => { await Promise.resolve(); await Promise.resolve(); });
        const s = useStore.getState();
        expect(r.current.carregando).toBe(true);
        expect(s.rascunhoSexta).toMatchObject({ tipo: 'poder', campo: 'poderes', dono: 'Mestre' });
        expect(s.rascunhoSexta.objeto.nome).toBe('Golpe Solar');
        expect(s.abaAtiva).toBe('aba-grimorio');
        expect(s.grimorioPaginaPedida).toMatchObject({ pagina: 1 });
        expect(r.current.propostasParciais).toHaveLength(1);
        await act(async () => { t.liberar(); await p; });
        await act(async () => { await Promise.resolve(); });
        expect(useStore.getState().rascunhoSexta).not.toBeNull(); // cartão ainda 'nova'
        expect(r.current.historico.at(-1).propostas).toHaveLength(1);
    });
    it('magia vai para Elementos; item para Arsenal (Ficha pág. 5)', async () => {
        const { result: r } = montar('gaveta');
        await turnoCompleto(r, [MAGIA]);
        expect(useStore.getState().rascunhoSexta).toMatchObject({ tipo: 'magia', campo: 'ataquesElementais' });
        expect(useStore.getState().grimorioPaginaPedida).toMatchObject({ pagina: 2 });
        await turnoCompleto(r, [ITEM]);
        expect(useStore.getState().rascunhoSexta).toMatchObject({ tipo: 'item', campo: 'inventario' });
        expect(useStore.getState().fichaPaginaPedida).toMatchObject({ pagina: 5 });
        expect(useStore.getState().abaAtiva).toBe('aba-Ficha Def');
    });
    it('local "aba": rascunho aparece na hora, navegação só no fim', async () => {
        useStore.setState({ abaAtiva: 'aba-oraculo' });
        const { result: r } = montar('aba');
        const t = turnoPendente([HAB]);
        const { p } = await enviar(r);
        await act(async () => { await Promise.resolve(); await Promise.resolve(); });
        expect(useStore.getState().rascunhoSexta).not.toBeNull();
        expect(useStore.getState().abaAtiva).toBe('aba-oraculo');
        expect(useStore.getState().sextaGavetaAberta).toBe(false);
        await act(async () => { t.liberar(); await p; });
        await act(async () => { await Promise.resolve(); });
        expect(useStore.getState().abaAtiva).toBe('aba-grimorio');
        expect(useStore.getState().sextaGavetaAberta).toBe(true);
        expect(useStore.getState().rascunhoSexta).not.toBeNull();
    });
    it('proposta para outro personagem (alvo) não cria rascunho', async () => {
        const { result: r } = montar('gaveta');
        await turnoCompleto(r, [['propor_habilidade', { nome: 'Raio', categoria: 'habilidade', alvo: 'Ana' }]]);
        expect(useStore.getState().rascunhoSexta).toBeNull();
        expect(useStore.getState().abaAtiva).toBe('aba-Ficha Def');
    });
    it('propor_tier_list não cria rascunho', async () => {
        const { result: r } = montar('gaveta');
        await turnoCompleto(r, [['propor_tier_list', { ranks: [{ nome: 'Ana', rank: 'S' }] }]]);
        expect(useStore.getState().rascunhoSexta).toBeNull();
    });
    it('limpa quando o cartão deixa de ser "nova"', async () => {
        const { result: r } = montar('gaveta');
        await turnoCompleto(r, [HAB]);
        expect(useStore.getState().rascunhoSexta).not.toBeNull();
        const idx = r.current.historico.length - 1;
        const prop = r.current.historico[idx].propostas[0];
        await act(async () => {
            r.current.setHistorico(h => h.map((m, i) => (i === idx ? { ...m, propostas: [{ ...prop, estado: 'descartada' }] } : m)));
        });
        expect(useStore.getState().rascunhoSexta).toBeNull();
    });
    it('limpa quando o cartão some de qualquer mensagem do histórico', async () => {
        const { result: r } = montar('gaveta');
        await turnoCompleto(r, [HAB]);
        const idx = r.current.historico.length - 1;
        await act(async () => {
            r.current.setHistorico(h => h.map((m, i) => (i === idx ? { role: 'ai', texto: 'refeita' } : m)));
        });
        expect(useStore.getState().rascunhoSexta).toBeNull();
    });
    it('limpa quando o turno falha', async () => {
        chamarGemini.mockImplementationOnce(async ({ ferramentas }) => { await ferramentas.executar(...HAB); throw new Error('quebrou'); });
        const { result: r } = montar('gaveta');
        const { p } = await enviar(r);
        await act(async () => { await p; });
        expect(useStore.getState().rascunhoSexta).toBeNull();
    });
    it('limparChat remove o rascunho', async () => {
        const { result: r } = montar('gaveta');
        await turnoCompleto(r, [HAB]);
        expect(useStore.getState().rascunhoSexta).not.toBeNull();
        await act(async () => { await r.current.limparChat(); });
        expect(useStore.getState().rascunhoSexta).toBeNull();
    });
    it('rascunho de outro dono não é apagado pelo efeito de limpeza', async () => {
        useStore.setState({ rascunhoSexta: { id: 'x', tipo: 'poder', campo: 'poderes', objeto: { nome: 'Z' }, versao: 1, em: Date.now(), dono: 'Outro' } });
        const { result: r } = montar('gaveta');
        await turnoCompleto(r, [['abrir_na_tela', { destino: 'mapa' }]]);
        expect(useStore.getState().rascunhoSexta).not.toBeNull();
    });
    it('ajuste (substitui) reescreve o rascunho como v2', async () => {
        const { result: r } = montar('gaveta');
        const [r1] = await turnoCompleto(r, [HAB]);
        const id1 = r1.proposta;
        await turnoCompleto(r, [['propor_habilidade', { ...HAB[1], dadosQtd: 6, substitui: id1 }]]);
        const rs = useStore.getState().rascunhoSexta;
        expect(rs.versao).toBe(2);
        expect(rs.objeto.dadosQtd).toBe(6);
    });
});
