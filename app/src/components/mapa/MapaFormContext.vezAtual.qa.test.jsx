import React from 'react';
import { render, cleanup, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { MapaFormProvider, useMapaForm, nomeNoAnuncioDaVez } from './MapaFormContext';
import useStore from '../../stores/useStore';
import * as fb from '../../services/firebase-sync';
import * as gatilhos from '../../services/gatilhosEventos';

// ---------------------------------------------------------------------------
// QA — MapaFormContext.jsx: de quem é a vez pela chave gravada (cenario.vezAtualChave/Indice/Ordem),
// passar o turno quando quem estava na vez saiu, iniciarCombate, gravarOrdemTurno (aba Mestre),
// anúncio "É a vez de X" para tokens ocultos e rolarIniciativaDosNpcs.
// Mesmo padrão de mock de MapaFormContext.controleTurnoMestre.test.jsx.
// ---------------------------------------------------------------------------

vi.mock('../../stores/useStore', () => ({ default: vi.fn() }));
vi.mock('../../services/firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(),
    enviarParaFeed: vi.fn(),
    salvarCamposPersonagem: vi.fn(),
    uploadImagem: vi.fn(() => Promise.resolve('https://exemplo.com/img.png')),
    salvarCenarioCompleto: vi.fn(),
    zerarIniciativaGlobal: vi.fn(),
}));
vi.mock('../../services/gatilhosEventos', async (importOriginal) => {
    const real = await importOriginal();
    return { ...real, dispararEventoEmPersonagem: vi.fn((...a) => real.dispararEventoEmPersonagem(...a)) };
});

let storeState;
function mockUseStore(state) {
    storeState = state;
    useStore.mockImplementation((selector) => (typeof selector === 'function' ? selector(storeState) : storeState));
    useStore.getState = () => storeState;
}

function fichaComVital(overrides = {}) {
    return {
        iniciativa: 0,
        posicao: { x: 0, y: 0, z: 0 },
        acoes: { padrao: { max: 1, atual: 0 }, bonus: { max: 1, atual: 0 }, reacao: { max: 1, atual: 0 } },
        vida: { base: 100000000, mBase: 1.0, mGeral: 1.0, mFormas: 1.0, mAbsoluto: 1.0, mUnico: '1.0', atual: 1, regeneracao: 0 },
        poderes: [], inventario: [], passivas: [],
        combate: { fadigaTurnos: 0, fadigaPorTurno: 5 },
        ...overrides,
    };
}

const cenaBase = (extra = {}) => ({ ativa: 'default', combates: { default: { ativo: true, rodada: 1 } }, lista: { default: { nome: 'Cena', escala: 1.5 } }, turnoAtualIndex: 0, ...extra });

// Ordem por iniciativa: Heroi(20) idx0, Goblin(15) idx1, Aliado(5) idx2.
function baseState({ cenario = cenaBase(), goblinIni = 15, aliadoIni = 5, extraPersonagens = {}, ...overrides } = {}) {
    const minhaFicha = fichaComVital({ iniciativa: 20 });
    return {
        minhaFicha,
        meuNome: 'Heroi',
        personagens: {
            Goblin: fichaComVital({ isNPC: true, iniciativa: goblinIni, posicao: { x: 3, y: 3, z: 0 } }),
            Aliado: fichaComVital({ iniciativa: aliadoIni, posicao: { x: 4, y: 4, z: 0 } }),
            ...extraPersonagens,
        },
        updateFicha: vi.fn((cb) => cb(minhaFicha)),
        feedCombate: [], isMestre: true, mesaCriador: '', alvoSelecionado: null, abaAtiva: 'mapa',
        cenario,
        setAcaoAvancarTurnoMapa: vi.fn(), setResumoTurnoMapa: vi.fn(), acaoAvancarTurnoMapa: null,
        setAcoesOrdemTurnoMapa: vi.fn(), acoesOrdemTurnoMapa: null,
        adicionarAviso: vi.fn(),
        ...overrides,
    };
}

let probe;
function Harness() { probe = useMapaForm(); return null; }
function montar(state) {
    mockUseStore(state);
    probe = undefined;
    return render(<MapaFormProvider><Harness /></MapaFormProvider>);
}
const ultimoCenario = () => fb.salvarCenarioCompleto.mock.calls[fb.salvarCenarioCompleto.mock.calls.length - 1][0];
const textosFeed = () => fb.enviarParaFeed.mock.calls.map(c => c[0].texto);
const turnoFimDe = () => gatilhos.dispararEventoEmPersonagem.mock.calls.filter(c => c[1] && c[1].tipo === 'turnoFim').map(c => c[0]);

beforeEach(() => { vi.clearAllMocks(); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('nomeNoAnuncioDaVez', () => {
    it('nome oculto vira "alguém"; os outros passam', () => {
        expect(nomeNoAnuncioDaVez('Sombra', { tokensOcultos: ['Sombra'] })).toBe('alguém');
        expect(nomeNoAnuncioDaVez('Orc', { tokensOcultos: ['Sombra'] })).toBe('Orc');
    });
    it('cenário nulo ou tokensOcultos não-array não quebra', () => {
        expect(nomeNoAnuncioDaVez('Orc', null)).toBe('Orc');
        expect(nomeNoAnuncioDaVez('Orc', { tokensOcultos: 'Orc' })).toBe('Orc');
    });
});

describe('turnoAtualIndex resolvido pela chave gravada', () => {
    it('sem chave: usa o índice gravado', () => {
        montar(baseState({ cenario: cenaBase({ turnoAtualIndex: 1 }) }));
        expect(probe.turnoAtualIndex).toBe(1);
        expect(probe.jogadorDaVez.nome).toBe('Goblin');
    });
    it('alguém entrou na frente de quem está na vez: a vez continua com ele (índice acompanha a chave)', () => {
        // Gravado com Heroi, Aliado (Aliado na vez, índice 1); depois o Goblin rolou 15 e entrou no meio.
        montar(baseState({ cenario: cenaBase({ turnoAtualIndex: 1, vezAtualChave: 'p:Aliado', vezAtualIndice: 1, vezAtualOrdem: ['p:Heroi', 'p:Aliado'] }) }));
        expect(probe.turnoAtualIndex).toBe(2);
        expect(probe.jogadorDaVez.nome).toBe('Aliado');
    });
    it('chave velha (vezAtualIndice != turnoAtualIndex) é ignorada', () => {
        montar(baseState({ cenario: cenaBase({ turnoAtualIndex: 2, vezAtualChave: 'p:Heroi', vezAtualIndice: 0, vezAtualOrdem: ['p:Heroi', 'p:Goblin', 'p:Aliado'] }) }));
        expect(probe.turnoAtualIndex).toBe(2);
        expect(probe.jogadorDaVez.nome).toBe('Aliado');
    });
    it('quem estava na vez saiu: o herdeiro (próximo da ordem gravada) aparece como da vez', () => {
        montar(baseState({ goblinIni: 0, cenario: cenaBase({ turnoAtualIndex: 1, vezAtualChave: 'p:Goblin', vezAtualIndice: 1, vezAtualOrdem: ['p:Heroi', 'p:Goblin', 'p:Aliado'] }) }));
        expect(probe.ordemIniciativa.map(e => e.nome)).toEqual(['Heroi', 'Aliado']);
        expect(probe.turnoAtualIndex).toBe(1);
        expect(probe.jogadorDaVez.nome).toBe('Aliado');
    });
});

describe('avancarTurno', () => {
    it('grava camposDaVez junto com o novo turnoAtualIndex', async () => {
        montar(baseState());
        await act(async () => { probe.avancarTurno(); });
        const c = ultimoCenario();
        expect(c.turnoAtualIndex).toBe(1);
        expect(c.vezAtualChave).toBe('p:Goblin');
        expect(c.vezAtualIndice).toBe(1);
        expect(c.vezAtualOrdem).toEqual(['p:Heroi', 'p:Goblin', 'p:Aliado']);
        expect(turnoFimDe()).toEqual(['Heroi']);
        expect(textosFeed()).toContain('🔄 É a vez de Goblin agir!');
    });
    it('parte de quem está na vez de verdade (chave), não do índice cru', async () => {
        montar(baseState({ cenario: cenaBase({ turnoAtualIndex: 1, vezAtualChave: 'p:Aliado', vezAtualIndice: 1, vezAtualOrdem: ['p:Heroi', 'p:Aliado'] }) }));
        await act(async () => { probe.avancarTurno(); });
        const c = ultimoCenario();
        // Aliado (idx 2) acaba -> Heroi (idx 0), deu a volta: Rodada 2.
        expect(turnoFimDe()).toEqual(['Aliado']);
        expect(c.turnoAtualIndex).toBe(0);
        expect(c.vezAtualChave).toBe('p:Heroi');
        expect(c.combates.default.rodada).toBe(2);
        expect(textosFeed()).toContain('🔁 RODADA 2');
    });
    it('quem estava na vez saiu: o herdeiro começa o turno AGORA, ninguém dispara turnoFim, rodada não sobe (herdeiro vinha depois)', async () => {
        montar(baseState({ goblinIni: 0, cenario: cenaBase({ turnoAtualIndex: 1, vezAtualChave: 'p:Goblin', vezAtualIndice: 1, vezAtualOrdem: ['p:Heroi', 'p:Goblin', 'p:Aliado'] }) }));
        await act(async () => { probe.avancarTurno(); });
        const c = ultimoCenario();
        expect(turnoFimDe()).toEqual([]);
        expect(c.turnoAtualIndex).toBe(1);
        expect(c.vezAtualChave).toBe('p:Aliado');
        expect(c.vezAtualOrdem).toEqual(['p:Heroi', 'p:Aliado']);
        expect(c.combates.default.rodada).toBe(1);
        expect(textosFeed()).toContain('🔄 É a vez de Aliado agir!');
        expect(textosFeed()).not.toContain('🔁 RODADA 2');
        // O início de turno do herdeiro (outro jogador) é gravado direto no nó dele.
        expect(fb.salvarCamposPersonagem.mock.calls.some(([n]) => n === 'Aliado')).toBe(true);
    });
    it('quem saiu era o último da ordem gravada: o herdeiro é o primeiro e a rodada sobe', async () => {
        montar(baseState({ aliadoIni: 0, cenario: cenaBase({ turnoAtualIndex: 2, vezAtualChave: 'p:Aliado', vezAtualIndice: 2, vezAtualOrdem: ['p:Heroi', 'p:Goblin', 'p:Aliado'] }) }));
        expect(probe.jogadorDaVez.nome).toBe('Heroi');
        await act(async () => { probe.avancarTurno(); });
        const c = ultimoCenario();
        expect(turnoFimDe()).toEqual([]);
        expect(c.turnoAtualIndex).toBe(0);
        expect(c.vezAtualChave).toBe('p:Heroi');
        expect(c.combates.default.rodada).toBe(2);
        // Herdeiro sou eu: início de turno aplicado localmente.
        expect(storeState.updateFicha).toHaveBeenCalled();
    });
    it('depois de o herdeiro assumir, o próximo clique segue normal (herdeiro acaba, o seguinte começa)', async () => {
        const state = baseState({ goblinIni: 0, cenario: cenaBase({ turnoAtualIndex: 1, vezAtualChave: 'p:Goblin', vezAtualIndice: 1, vezAtualOrdem: ['p:Heroi', 'p:Goblin', 'p:Aliado'] }) });
        const { rerender } = montar(state);
        await act(async () => { probe.avancarTurno(); });
        const gravado = ultimoCenario();
        await act(async () => { await Promise.resolve(); });
        vi.clearAllMocks();
        state.cenario = gravado;
        rerender(<MapaFormProvider><Harness /></MapaFormProvider>);
        await act(async () => { probe.avancarTurno(); });
        const c = ultimoCenario();
        expect(turnoFimDe()).toEqual(['Aliado']);
        expect(c.turnoAtualIndex).toBe(0);
        expect(c.vezAtualChave).toBe('p:Heroi');
        expect(c.combates.default.rodada).toBe(2);
    });
    it('chave velha (aba antiga) não é tratada como "saiu": passa normal a partir do índice gravado', async () => {
        montar(baseState({ cenario: cenaBase({ turnoAtualIndex: 1, vezAtualChave: 'p:Fantasma', vezAtualIndice: 0, vezAtualOrdem: ['p:Fantasma', 'p:Heroi'] }) }));
        await act(async () => { probe.avancarTurno(); });
        expect(turnoFimDe()).toEqual(['Goblin']);
        expect(ultimoCenario().turnoAtualIndex).toBe(2);
    });
    it('próximo oculto: o Feed anuncia "alguém"', async () => {
        montar(baseState({ cenario: cenaBase({ tokensOcultos: ['Goblin'] }) }));
        await act(async () => { probe.avancarTurno(); });
        expect(textosFeed()).toContain('🔄 É a vez de alguém agir!');
        expect(textosFeed().some(t => t.includes('É a vez de Goblin'))).toBe(false);
    });
    it('sem combate ativo não grava nada (só avisa)', async () => {
        montar(baseState({ cenario: cenaBase({ combates: {} }) }));
        await act(async () => { probe.avancarTurno(); });
        expect(fb.salvarCenarioCompleto).not.toHaveBeenCalled();
        expect(textosFeed()).toContain('⚠️ Inicie o combate primeiro');
    });
});

describe('iniciarCombate', () => {
    it('grava camposDaVez do primeiro da ordem e anuncia; oculto vira "alguém"', async () => {
        vi.spyOn(window, 'confirm').mockReturnValue(true);
        montar(baseState({ goblinIni: 30, cenario: cenaBase({ combates: undefined, turnoAtualIndex: 2, vezAtualChave: 'p:Aliado', vezAtualIndice: 2, tokensOcultos: ['Goblin'] }) }));
        let ok;
        await act(async () => { ok = probe.iniciarCombate(); });
        expect(ok).toBe(true);
        const c = ultimoCenario();
        expect(c.turnoAtualIndex).toBe(0);
        expect(c.vezAtualChave).toBe('p:Goblin');
        expect(c.vezAtualIndice).toBe(0);
        expect(c.vezAtualOrdem).toEqual(['p:Goblin', 'p:Heroi', 'p:Aliado']);
        expect(c.combates.default.ativo).toBe(true);
        expect(textosFeed()).toContain('🔄 É a vez de alguém agir!');
    });
});

describe('gravarOrdemTurno (aba Mestre)', () => {
    const acoes = () => storeState.setAcoesOrdemTurnoMapa.mock.calls[0][0];

    it('reordenar mantém a vez com quem está jogando e regrava camposDaVez na ordem nova', async () => {
        montar(baseState({ cenario: cenaBase({ turnoAtualIndex: 1, vezAtualChave: 'p:Goblin', vezAtualIndice: 1, vezAtualOrdem: ['p:Heroi', 'p:Goblin', 'p:Aliado'] }) }));
        await act(async () => { acoes().reordenar('p:Goblin', 0); });
        const c = ultimoCenario();
        expect(c.ordemTurnoManual.default).toEqual(['p:Goblin', 'p:Heroi', 'p:Aliado']);
        expect(c.turnoAtualIndex).toBe(0);
        expect(c).toMatchObject({ vezAtualChave: 'p:Goblin', vezAtualIndice: 0, vezAtualOrdem: ['p:Goblin', 'p:Heroi', 'p:Aliado'] });
    });
    it('usa o dono da vez RESOLVIDO pela chave (não o índice cru) ao reordenar', async () => {
        // Índice cru 1 = Goblin, mas a chave diz Aliado (o Goblin entrou depois no meio).
        montar(baseState({ cenario: cenaBase({ turnoAtualIndex: 1, vezAtualChave: 'p:Aliado', vezAtualIndice: 1, vezAtualOrdem: ['p:Heroi', 'p:Aliado'] }) }));
        await act(async () => { acoes().reordenar('p:Heroi', 2); });
        const c = ultimoCenario();
        expect(c.ordemTurnoManual.default).toEqual(['p:Goblin', 'p:Aliado', 'p:Heroi']);
        expect(c.turnoAtualIndex).toBe(1);
        expect(c.vezAtualChave).toBe('p:Aliado');
    });
    it('adicionar alguém na frente não tira a vez de quem está jogando', async () => {
        const state = baseState({ extraPersonagens: { Novo: fichaComVital({ isNPC: true, iniciativa: 0, posicao: { x: 6, y: 6, z: 0 } }) }, cenario: cenaBase({ turnoAtualIndex: 2, vezAtualChave: 'p:Aliado', vezAtualIndice: 2, vezAtualOrdem: ['p:Heroi', 'p:Goblin', 'p:Aliado'] }) });
        montar(state);
        await act(async () => { acoes().adicionar({ id: 'Novo' }, 0); });
        const c = ultimoCenario();
        expect(c.ordemTurnoManual.default).toEqual(['p:Novo', 'p:Heroi', 'p:Goblin', 'p:Aliado']);
        expect(c.turnoAtualIndex).toBe(3);
        expect(c.vezAtualChave).toBe('p:Aliado');
    });
    it('remover quem está na vez pelo painel do Mestre: o herdeiro deve COMEÇAR o turno no próximo "Passar Turno" (igual a "Sair")', async () => {
        const state = baseState({ cenario: cenaBase({ turnoAtualIndex: 1, vezAtualChave: 'p:Goblin', vezAtualIndice: 1, vezAtualOrdem: ['p:Heroi', 'p:Goblin', 'p:Aliado'] }) });
        const { rerender } = montar(state);
        await act(async () => { acoes().remover({ id: 'Goblin' }); });
        const gravado = ultimoCenario();
        expect(gravado.ordemTurnoManual.default).toEqual(['p:Heroi', 'p:Aliado']);
        expect(gravado.turnoAtualIndex).toBe(1); // Aliado herda
        // Simula o Firebase devolvendo: Goblin com iniciativa 0 e o cenário gravado.
        state.personagens = { ...state.personagens, Goblin: { ...state.personagens.Goblin, iniciativa: 0 } };
        state.cenario = gravado;
        rerender(<MapaFormProvider><Harness /></MapaFormProvider>);
        expect(probe.jogadorDaVez.nome).toBe('Aliado');
        vi.clearAllMocks();
        await act(async () => { probe.avancarTurno(); });
        const c = ultimoCenario();
        // Esperado (mesma regra do herdeiro quando alguém dá "Sair"): Aliado começa agora, sem turnoFim.
        expect(turnoFimDe()).toEqual([]);
        expect(c.vezAtualChave).toBe('p:Aliado');
    });
});

describe('rolarIniciativaDosNpcs', () => {
    const npcSemIni = (extra = {}) => fichaComVital({ isNPC: true, iniciativa: 0, posicao: { x: 7, y: 7, z: 0 }, ...extra });

    it('rola só para NPCs da cena sem iniciativa e não caídos; ocultos rolam mas ficam fora do Feed', async () => {
        vi.spyOn(Math, 'random').mockReturnValue((12 - 0.5) / 20);
        montar(baseState({
            extraPersonagens: {
                Orc: npcSemIni(),
                Sombra: npcSemIni(),
                Morto: npcSemIni({ vida: { ...fichaComVital().vida, atual: 0 } }),
                Longe: npcSemIni({ posicao: undefined, posicoes: { outra: { x: 1, y: 1 } } }),
                Jogador2: fichaComVital({ iniciativa: 0, posicao: { x: 8, y: 8, z: 0 } }),
            },
            cenario: cenaBase({ tokensOcultos: ['Sombra'] }),
        }));
        let n;
        await act(async () => { n = probe.rolarIniciativaDosNpcs(); });
        expect(n).toBe(2);
        const gravados = fb.salvarCamposPersonagem.mock.calls.map(([nome, campos]) => [nome, campos]);
        expect(gravados).toEqual([['Orc', { iniciativa: 12 }], ['Sombra', { iniciativa: 12 }]]);
        const linha = textosFeed().find(t => t.startsWith('🎲 Iniciativa dos NPCs'));
        expect(linha).toBe('🎲 Iniciativa dos NPCs: Orc 12 = 12');
        expect(textosFeed().join(' ')).not.toContain('Sombra');
        expect(storeState.adicionarAviso).toHaveBeenCalledWith(expect.stringContaining('1 NPC(s) oculto(s)'), 'info');
        // Não mexe no cenário (a vez não pula).
        expect(fb.salvarCenarioCompleto).not.toHaveBeenCalled();
    });
    it('todos ocultos: nenhuma linha de Feed com nomes, só o aviso local', async () => {
        montar(baseState({ extraPersonagens: { Sombra: npcSemIni() }, cenario: cenaBase({ tokensOcultos: ['Sombra'] }) }));
        await act(async () => { probe.rolarIniciativaDosNpcs(); });
        expect(fb.enviarParaFeed).not.toHaveBeenCalled();
        expect(storeState.adicionarAviso).toHaveBeenCalledTimes(1);
    });
    it('nenhum NPC sem iniciativa: avisa no Feed e devolve 0', async () => {
        montar(baseState());
        let n;
        await act(async () => { n = probe.rolarIniciativaDosNpcs(); });
        expect(n).toBe(0);
        expect(fb.salvarCamposPersonagem).not.toHaveBeenCalled();
        expect(textosFeed()).toContain('🎲 Nenhum NPC da cena está sem iniciativa.');
    });
    it('quem não é Mestre não rola nada', async () => {
        montar(baseState({ isMestre: false, extraPersonagens: { Orc: npcSemIni() } }));
        let n;
        await act(async () => { n = probe.rolarIniciativaDosNpcs(); });
        expect(n).toBe(0);
        expect(fb.salvarCamposPersonagem).not.toHaveBeenCalled();
        expect(fb.enviarParaFeed).not.toHaveBeenCalled();
    });
    it('sem adicionarAviso na store não quebra', async () => {
        montar(baseState({ adicionarAviso: undefined, extraPersonagens: { Sombra: npcSemIni() }, cenario: cenaBase({ tokensOcultos: ['Sombra'] }) }));
        await act(async () => { expect(() => probe.rolarIniciativaDosNpcs()).not.toThrow(); });
    });
});
