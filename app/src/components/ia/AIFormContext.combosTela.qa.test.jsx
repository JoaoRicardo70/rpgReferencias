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
const dialogos = vi.hoisted(() => ({ avisar: vi.fn(), confirmar: vi.fn(), pedirTexto: vi.fn(), pedirTextos: vi.fn() }));
vi.mock('./DialogosSexta', () => ({ useDialogosSexta: () => dialogos, ModalSexta: () => null }));

import { AIFormProvider, useAIForm } from './AIFormContext';
import useStore from '../../stores/useStore';
import { chamarGemini } from '../../services/sextaFeiraIA';
import * as dados from '../../services/sextaFeiraDados';

const buff = (atributo, valor) => ({ atributo, propriedade: 'base', valor });
const COMBO = { nome: 'Tempestade de Aço', iniciador: { nome: 'Corte', tipo: 'arma', acao: 'padrao', buffs: [buff('dano', 5)] }, passos: [{ nome: 'Giro', acao: 'bonus', buffs: [buff('dano', 10)] }] };
const FU = { nome: 'Perseguição', acao: 'reacao', quando: 'qualquer', niveis: [{ combos: 0, buffs: [buff('dano', 1)] }, { combos: 1, buffs: [buff('dano', 4)] }] };

const montar = () => renderHook(() => useAIForm(), { wrapper: ({ children }) => <AIFormProvider local="gaveta">{children}</AIFormProvider> });

beforeEach(() => {
    localStorage.clear(); vi.clearAllMocks();
    [chamarGemini, dados.anexarNaFicha].forEach(m => m.mockReset());
    dados.carregarChat.mockResolvedValue(null); dados.salvarChat.mockResolvedValue();
    dados.carregarEventosFeedDesde.mockResolvedValue([]); dados.carregarTranscricoesDesde.mockResolvedValue([]);
    useStore.setState({
        meuNome: 'Mestre', minhaFicha: { bio: {}, vida: { base: 1, atual: 1 }, poderes: [], inventario: [], combos: [], followUps: [], combate: {} }, isMestre: true, mesaId: 'M1',
        sextaFeiraConfig: { chaveGemini: 'K', modelo: 'm' }, registrosCompartilhados: false,
        sextaFeiraPendentes: {}, sextaFeiraDecisoes: {}, sextaFeiraMemoria: {}, personagens: {},
        abaAtiva: 'aba-mapa', sextaGavetaAberta: false, rascunhoSexta: null, rascunhosSexta: [], grimorioPaginaPedida: null, fichaPaginaPedida: null, destaqueSexta: null,
    });
});
afterEach(() => cleanup());

async function rodar(chamadas) {
    const res = [];
    chamarGemini.mockImplementationOnce(async ({ ferramentas }) => { for (const [n, a] of chamadas) res.push(await ferramentas.executar(n, a)); return 'ok'; });
    const { result: r } = montar();
    act(() => r.current.setMensagem('faz'));
    await act(async () => { await r.current.enviarMensagem(); });
    return res;
}

describe('propor combo/follow-up na própria ficha (gaveta)', () => {
    it('propor_combo cria rascunho e abre Ficha página 8 capítulo combos', async () => {
        const res = await rodar([['propor_combo', COMBO]]);
        expect(res[0].erro).toBeUndefined();
        const s = useStore.getState();
        expect(s.rascunhoSexta).toMatchObject({ tipo: 'combo', campo: 'combos', dono: 'Mestre' });
        expect(s.abaAtiva).toBe('aba-Ficha Def');
        expect(s.fichaPaginaPedida).toMatchObject({ pagina: 8, capitulo: 'combos' });
    });
    it('propor_follow_up cria rascunho followUps na mesma página', async () => {
        await rodar([['propor_follow_up', FU]]);
        const s = useStore.getState();
        expect(s.rascunhoSexta).toMatchObject({ tipo: 'followup', campo: 'followUps' });
        expect(s.fichaPaginaPedida).toMatchObject({ pagina: 8, capitulo: 'combos' });
    });
});
