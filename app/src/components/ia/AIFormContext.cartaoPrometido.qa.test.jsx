import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { renderHook, act, cleanup } from '@testing-library/react';

vi.mock('firebase/database', () => ({ ref: vi.fn((db, p) => p), onValue: vi.fn(), set: vi.fn(), get: vi.fn() }));
vi.mock('../../services/firebase-config', () => ({ db: {}, functions: {}, auth: {} }));
vi.mock('pdfjs-dist', () => ({ GlobalWorkerOptions: {}, version: '0', getDocument: vi.fn() }));
vi.mock('../../services/firebase-sync', () => ({ salvarFichaSilencioso: vi.fn() }));
vi.mock('../../services/sextaFeiraDados', () => ({
    LIMITE_MENSAGENS_CHAT_SALVAS: 60,
    carregarChat: vi.fn(), salvarChat: vi.fn(),
    carregarEventosFeedDesde: vi.fn(), carregarTranscricoesDesde: vi.fn(),
    memorizarFato: vi.fn(), apagarFato: vi.fn(), lerUltimoResumoEm: vi.fn(), gravarUltimoResumoEm: vi.fn(),
    anexarNaFicha: vi.fn(), enviarPendente: vi.fn(), registrarDecisao: vi.fn(), reivindicarPendente: vi.fn(),
}));
vi.mock('./DialogosSexta', () => ({ useDialogosSexta: () => ({ avisar: vi.fn(), confirmar: vi.fn(), pedirTexto: vi.fn(), pedirTextos: vi.fn() }), ModalSexta: () => null }));

// Gemini de verdade (services/sextaFeiraIA): só o fetch é falso.
import { AIFormProvider, useAIForm } from './AIFormContext';
import useStore from '../../stores/useStore';
import * as dados from '../../services/sextaFeiraDados';
import { podeNaInsistencia, mensagemInsistir, avisoSemCartao } from '../../core/cartaoPrometido';
import { definirEsperaPadraoInstavel, MAX_TENTATIVAS_REDE } from '../../services/sextaFeiraIA';

const PRODUCAO = 'Dá uma olhada no cartão que acabei de disparar… Quer que eu libere o resto? 🖤🔥⚡';
const HAB = { nome: 'Golpe Solar', categoria: 'habilidade', dadosQtd: 2, dadosFaces: 6, custoPercentual: 10 };

const sse = (parts) => ({ ok: true, text: async () => `data: ${JSON.stringify({ candidates: [{ content: { role: 'model', parts }, finishReason: 'STOP' }] })}\n` });
const texto = (t) => () => sse([{ text: t }]);
const chamada = (name, args) => () => sse([{ functionCall: { name, args } }]);
const semRede = () => { throw new Error('offline'); };

let corpos;
function roteiro(...passos) {
    const fetchMock = vi.fn(async (url, init) => {
        corpos.push(JSON.parse(init.body));
        const passo = passos.shift();
        if (!passo) throw new Error('requisição a mais');
        return passo();
    });
    vi.stubGlobal('fetch', fetchMock);
    return fetchMock;
}

const wrapper = ({ children }) => <AIFormProvider>{children}</AIFormProvider>;
async function enviar(msg = 'crie um golpe solar') {
    const r = renderHook(() => useAIForm(), { wrapper });
    act(() => r.result.current.setMensagem(msg));
    await act(async () => { await r.result.current.enviarMensagem(); });
    return r.result.current.historico.at(-1);
}
const nomes = (corpo) => corpo.tools[0].functionDeclarations.map(d => d.name);

beforeEach(() => {
    definirEsperaPadraoInstavel(0);
    corpos = [];
    localStorage.clear();
    vi.clearAllMocks();
    dados.carregarChat.mockResolvedValue(null);
    dados.salvarChat.mockResolvedValue();
    dados.carregarEventosFeedDesde.mockResolvedValue([]);
    dados.carregarTranscricoesDesde.mockResolvedValue([]);
    useStore.setState({
        meuNome: 'Mestre', minhaFicha: { bio: {}, poderes: [], inventario: [], passivas: [], ataquesElementais: [], combate: {} },
        isMestre: true, mesaId: 'M1', sextaFeiraConfig: { chaveGemini: 'K', modelo: 'm' }, registrosCompartilhados: false,
        sextaFeiraPendentes: {}, sextaFeiraDecisoes: {}, sextaFeiraMemoria: {}, personagens: {},
        resumoTurnoMapa: null, cenario: null, loreCapitulosPresente: [], loreCapitulosFuturo: [],
    });
});
afterEach(() => { definirEsperaPadraoInstavel(); cleanup(); vi.unstubAllGlobals(); });

describe('cartão prometido: nova tentativa', () => {
    it('(a) texto sem functionCall -> insiste -> cartão registrado e as duas respostas na mensagem', async () => {
        const f = roteiro(texto(PRODUCAO), chamada('propor_habilidade', HAB), texto('Agora o cartão está aí.'));
        const msg = await enviar();
        expect(f).toHaveBeenCalledTimes(3);
        expect(msg.role).toBe('ai');
        expect(msg.propostas).toHaveLength(1);
        expect(msg.propostas[0].objeto.nome).toBe('Golpe Solar');
        expect(msg.texto).toBe(`${PRODUCAO}\n\nAgora o cartão está aí.`);

        const segundo = corpos[1];
        expect(segundo.contents.at(-1)).toEqual({ role: 'user', parts: [{ text: mensagemInsistir([]) }] });
        expect(segundo.contents.at(-2)).toEqual({ role: 'model', parts: [{ text: PRODUCAO }] });
        const n = nomes(segundo);
        expect(n).toContain('propor_habilidade');
        expect(n).toContain('consultar_ficha');
        expect(n.filter(x => !podeNaInsistencia(x))).toEqual([]);
        expect(nomes(corpos[0]).some(x => !podeNaInsistencia(x))).toBe(true);
    });

    it('(a2) na insistência, ferramenta fora da lista não roda', async () => {
        roteiro(texto(PRODUCAO), chamada('memorizar_fato', { texto: 'x' }), texto('Qual o dano?'));
        const msg = await enviar();
        expect(dados.memorizarFato).not.toHaveBeenCalled();
        expect(JSON.stringify(corpos[2].contents.at(-1))).toContain('Agora só a criação');
        expect(msg.texto).toBe(`${PRODUCAO}\n\nQual o dano?`);
    });

    it('(b) nova tentativa falha -> primeira resposta + aviso', async () => {
        const f = roteiro(texto(PRODUCAO), semRede, semRede, semRede);
        const msg = await enviar();
        // A queda de rede é tentada de novo (services/sextaFeiraIA.js) antes de a nova tentativa desistir.
        // O último pedido é a lista de modelos da chave: ela procura outro para assumir e também não consegue.
        expect(f).toHaveBeenCalledTimes(3 + MAX_TENTATIVAS_REDE);
        expect(msg.role).toBe('ai');
        expect(msg.texto).toBe(`${PRODUCAO}\n\n${avisoSemCartao([])}`);
        expect(msg.propostas).toBeUndefined();
    });

    it('(c) nova tentativa sem cartão e sem pergunta -> aviso', async () => {
        const f = roteiro(texto(PRODUCAO), texto('Tudo certo por aqui.'));
        const msg = await enviar();
        expect(f).toHaveBeenCalledTimes(2);
        expect(msg.texto).toBe(`${PRODUCAO}\n\nTudo certo por aqui.\n\n${avisoSemCartao([])}`);
    });

    it('(c2) nova tentativa repete a promessa terminando em pergunta -> aviso', async () => {
        roteiro(texto(PRODUCAO), texto(PRODUCAO));
        expect((await enviar()).texto).toContain(avisoSemCartao([]));
    });

    it('(d) pergunta de esclarecimento sem promessa: uma requisição, sem aviso', async () => {
        const f = roteiro(texto('Antes de montar o cartão: dano ou suporte?'));
        const msg = await enviar();
        expect(f).toHaveBeenCalledTimes(1);
        expect(msg.texto).toBe('Antes de montar o cartão: dano ou suporte?');
    });

    it('(e) criação normal: sem nova tentativa', async () => {
        const f = roteiro(chamada('propor_habilidade', HAB), texto('Preparei o cartão!'));
        const msg = await enviar();
        expect(f).toHaveBeenCalledTimes(2);
        expect(msg.texto).toBe('Preparei o cartão!');
        expect(msg.propostas).toHaveLength(1);
    });

    it('recusa de permissão: não insiste, mas avisa se ela falar como se o cartão existisse', async () => {
        useStore.setState({ isMestre: false, meuNome: 'Ana' });
        const f = roteiro(chamada('propor_habilidade', { ...HAB, alvo: 'Zed' }), texto('Preparei o cartão.'));
        useStore.setState({ personagens: { Zed: { bio: {} } } });
        const msg = await enviar();
        expect(f).toHaveBeenCalledTimes(2);
        expect(msg.texto).toContain('O cartão não foi criado (Jogadores só podem');
    });
});
