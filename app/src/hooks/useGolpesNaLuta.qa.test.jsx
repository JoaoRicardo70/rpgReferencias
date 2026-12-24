import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act, cleanup } from '@testing-library/react';
import useStore from '../stores/useStore';
import useGolpesNaLuta from './useGolpesNaLuta';
import * as sync from '../services/firebase-sync';

vi.mock('../services/firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(),
    salvarFirebaseImediato: vi.fn(() => Promise.resolve()),
    salvarCamposPersonagem: vi.fn(),
    salvarFichaAlvoSilencioso: vi.fn(),
    enviarParaFeed: vi.fn(),
    chaveAgoraDoFeed: vi.fn(() => 'k0100'),
}));

const dano = (chave, extra = {}) => ({ tipo: 'dano', _chave: chave, ts: Date.now() - 1000, nome: 'Vilao', ...extra });
const gatilho = (acoes) => ({ id: 'g1', nome: 'Conta golpe', passivo: true, evento: { tipo: 'golpeNaLuta' }, acoes });
const SOMA = [{ tipo: 'contador', id: 'c1', op: 'somar', valor: 1 }];

// Heroi com um Poder de Estagios comandado por um contador que sobe a cada golpe da luta.
const fichaComGatilho = (extra = {}) => ({
    iniciativa: 5, vida: { base: 1000, atual: 1000 }, combate: {}, contadores: [{ id: 'c1', nome: 'Golpes', valor: 0, min: 0, max: 4, poderId: 1 }],
    poderes: [{ id: 1, nome: 'Furia', ativa: false, estagios: { habilitado: true, maximo: 5 }, estagioAtual: 1, gatilhos: [gatilho(SOMA)] }],
    ...extra,
});
const fichaSemGatilho = (extra = {}) => ({ iniciativa: 5, combate: {}, poderes: [{ id: 1, nome: 'Furia', ativa: false }], ...extra });
const npc = (extra = {}) => ({ ...fichaComGatilho(), isNPC: true, ...extra });

const montar = (estado = {}) => {
    useStore.setState({ meuNome: 'Heroi', minhaFicha: fichaComGatilho(), personagens: {}, feedCombate: [dano('k0010'), dano('k0020')], isMestre: false, userLogado: 'heroi@multiverso.rpg', mesaCriador: '', cenario: { ativa: 'c1' }, ...estado });
    return renderHook(() => useGolpesNaLuta());
};
const feed = (...novos) => act(() => { useStore.setState({ feedCombate: [...useStore.getState().feedCombate, ...novos] }); });
const ficha = () => useStore.getState().minhaFicha;
const contador = () => ficha().contadores[0].valor;
const marco = () => ficha().combate && ficha().combate.golpesVistos;
const mensagensSistema = () => sync.enviarParaFeed.mock.calls.map(c => c[0]).filter(e => e.tipo === 'sistema');

beforeEach(() => { vi.clearAllMocks(); sync.chaveAgoraDoFeed.mockReturnValue('k0100'); });
afterEach(() => cleanup());

describe('useGolpesNaLuta: a propria ficha', () => {
    it('o historico do Feed nao conta ao montar: so grava o marco do "agora"', () => {
        montar();
        expect(contador()).toBe(0);
        expect(marco()).toBe('k0100');
        expect(sync.salvarFichaSilencioso).toHaveBeenCalled();
    });

    it('golpe novo conta uma vez e sobe o Estagio do Poder', () => {
        montar();
        feed(dano('k0101'));
        expect(contador()).toBe(1);
        expect(marco()).toBe('k0101');
        expect(ficha().poderes[0].estagioAtual).toBe(2);
    });

    it('golpe de qualquer lado conta igual (o autor do golpe nao importa)', () => {
        montar();
        feed(dano('k0101', { nome: 'Heroi' }));
        feed(dano('k0102', { nome: 'Aliado' }));
        feed(dano('k0103', { nome: 'Vilao' }));
        expect(contador()).toBe(3);
        expect(ficha().poderes[0].estagioAtual).toBe(4);
    });

    it('varios golpes que chegam juntos contam cada um', () => {
        montar();
        feed(dano('k0101'), dano('k0102'), dano('k0103'));
        expect(contador()).toBe(3);
        expect(marco()).toBe('k0103');
        expect(ficha().poderes[0].estagioAtual).toBe(4);
    });

    it('golpes juntos mas fora de ordem no Feed contam todos e o marco e o maior', () => {
        montar();
        feed(dano('k0103'), dano('k0101'), dano('k0102'));
        expect(contador()).toBe(3);
        expect(marco()).toBe('k0103');
    });

    it('respeita o maximo do contador/estagio (nao passa de 4 / estagio 5)', () => {
        montar();
        feed(...['k0101', 'k0102', 'k0103', 'k0104', 'k0105', 'k0106'].map(k => dano(k)));
        expect(contador()).toBe(4);
        expect(ficha().poderes[0].estagioAtual).toBe(5);
    });

    it('re-render e novo array com as mesmas entradas nao recontam', () => {
        const { rerender } = montar();
        feed(dano('k0101'));
        expect(contador()).toBe(1);
        rerender();
        act(() => { useStore.setState({ feedCombate: [...useStore.getState().feedCombate] }); });
        act(() => { useStore.setState({ feedCombate: useStore.getState().feedCombate.map(e => ({ ...e })) }); });
        expect(contador()).toBe(1);
    });

    it('mudanca sem relacao na ficha nao reconta', () => {
        montar();
        feed(dano('k0101'));
        act(() => { useStore.getState().updateFicha((f) => { f.notas = 'oi'; }); });
        expect(contador()).toBe(1);
    });

    it('cada golpe conta uma so vez ao longo de varias chegadas', () => {
        montar();
        feed(dano('k0101'));
        feed(dano('k0102'));
        feed(dano('k0103'), dano('k0104'));
        expect(contador()).toBe(4);
    });

    it('copia antiga da ficha com marco velho (sync atrasado) nao reconta', () => {
        montar();
        feed(dano('k0101'), dano('k0102'));
        expect(contador()).toBe(2);
        // chega do Firebase uma copia anterior: marco k0100 e contador 0
        sync.enviarParaFeed.mockClear();
        act(() => { useStore.setState({ minhaFicha: fichaComGatilho({ combate: { golpesVistos: 'k0100' } }) }); });
        expect(contador()).toBe(0); // a copia velha vale como ficha, mas...
        expect(sync.enviarParaFeed).not.toHaveBeenCalled();
        // ...os golpes k0101/k0102 NAO sao contados de novo (o marco em memoria e mais novo)
        expect(contador()).toBe(0);
        // so o golpe realmente novo conta, uma vez
        feed(dano('k0103'));
        expect(contador()).toBe(1);
        expect(marco()).toBe('k0103');
    });

    it('entrada velha (mais de 2 horas) nao dispara', () => {
        montar();
        feed(dano('k0101', { ts: Date.now() - 3 * 60 * 60 * 1000 }));
        expect(contador()).toBe(0);
    });

    it('entradas que nao sao dano nao contam (sistema, skill, ataque, rolagem)', () => {
        montar();
        feed({ tipo: 'sistema', _chave: 'k0101', ts: Date.now(), texto: 'x' }, { tipo: 'skill', _chave: 'k0102', ts: Date.now() }, { tipo: 'ataque', _chave: 'k0103', ts: Date.now() }, { tipo: 'rolagem', _chave: 'k0104', ts: Date.now() });
        expect(contador()).toBe(0);
        feed(dano('k0105'));
        expect(contador()).toBe(1);
    });

    it('entrada com chave menor ou igual ao marco (historico que chega atrasado) nao conta', () => {
        montar();
        feed(dano('k0099'), dano('k0100'));
        expect(contador()).toBe(0);
    });

    it('sair da luta (iniciativa 0) limpa o marco e para de contar', () => {
        montar();
        expect(marco()).toBe('k0100');
        act(() => { useStore.getState().updateFicha((f) => { f.iniciativa = 0; }); });
        expect(marco()).toBeUndefined();
        expect(ficha().combate).not.toHaveProperty('golpesVistos');
        feed(dano('k0101'));
        expect(contador()).toBe(0);
    });

    it('voltar para a luta recomeca do zero: golpes de enquanto estava fora nao contam', () => {
        montar();
        act(() => { useStore.getState().updateFicha((f) => { f.iniciativa = 0; }); });
        feed(dano('k0101'), dano('k0102'));
        sync.chaveAgoraDoFeed.mockReturnValue('k0200');
        act(() => { useStore.getState().updateFicha((f) => { f.iniciativa = 7; }); });
        expect(contador()).toBe(0);
        expect(marco()).toBe('k0200');
        feed(dano('k0201'));
        expect(contador()).toBe(1);
    });

    it('sem o gatilho na ficha: nada e gravado, nem marco, nem salvamento', () => {
        montar({ minhaFicha: fichaSemGatilho() });
        feed(dano('k0101'));
        expect(ficha().combate).toEqual({});
        expect(sync.salvarFichaSilencioso).not.toHaveBeenCalled();
        expect(sync.enviarParaFeed).not.toHaveBeenCalled();
    });

    it('perder o gatilho (Poder removido) apaga um marco que sobrou', () => {
        montar({ minhaFicha: fichaSemGatilho({ combate: { golpesVistos: 'k0050' } }) });
        expect(marco()).toBeUndefined();
    });

    it('gatilho nao passivo com o Poder desligado nao conta; ao ligar, comeca do agora', () => {
        const g = { ...gatilho(SOMA), passivo: false };
        const f = fichaComGatilho(); f.poderes[0].gatilhos = [g];
        montar({ minhaFicha: f });
        expect(marco()).toBeUndefined();
        feed(dano('k0101'));
        expect(contador()).toBe(0);
        sync.chaveAgoraDoFeed.mockReturnValue('k0150');
        act(() => { useStore.getState().updateFicha((x) => { x.poderes[0].ativa = true; }); });
        expect(marco()).toBe('k0150');
        expect(contador()).toBe(0);
        feed(dano('k0151'));
        expect(contador()).toBe(1);
    });

    it('sem iniciativa e sem gatilho ao mesmo tempo nao quebra com ficha minima', () => {
        expect(() => montar({ minhaFicha: { poderes: [] } })).not.toThrow();
    });

    it('sem nome ou sem ficha: nao faz nada nem quebra', () => {
        expect(() => montar({ meuNome: '' })).not.toThrow();
        expect(marco()).toBeUndefined();
        cleanup();
        expect(() => montar({ minhaFicha: null })).not.toThrow();
    });

    it('sem chave "agora" (offline/sem mesa): nao grava marco e nao conta o historico', () => {
        sync.chaveAgoraDoFeed.mockReturnValue('');
        montar();
        expect(marco()).toBeUndefined();
        feed(dano('k0101'));
        expect(contador()).toBe(0);
    });

    it('a mensagem do gatilho vai ao Feed como "sistema", uma por golpe', () => {
        const f = fichaComGatilho(); f.poderes[0].gatilhos = [gatilho([{ tipo: 'mensagem', texto: 'Furia cresce' }])];
        montar({ minhaFicha: f });
        feed(dano('k0101'), dano('k0102'));
        const msgs = mensagensSistema();
        expect(msgs).toHaveLength(2);
        msgs.forEach(m => expect(m.texto).toContain('Furia cresce'));
    });

    it('gatilho que nao produz texto nao polui o Feed', () => {
        montar();
        feed(dano('k0101'));
        // o contador gera texto "Golpes 0 -> 1"; sem contador existente nao haveria texto
        const f = fichaComGatilho({ contadores: [] });
        cleanup(); vi.clearAllMocks();
        montar({ minhaFicha: f });
        feed(dano('k0101'));
        expect(mensagensSistema()).toEqual([]);
    });

    it('trocar de personagem (meuNome) nao herda o marco em memoria do anterior', () => {
        montar();
        feed(dano('k0101'));
        expect(marco()).toBe('k0101');
        sync.chaveAgoraDoFeed.mockReturnValue('k0300');
        act(() => { useStore.setState({ meuNome: 'Aliado', minhaFicha: fichaComGatilho() }); });
        expect(marco()).toBe('k0300');
        expect(contador()).toBe(0);
    });

    it('desmontar o hook e remontar nao conta o que ja foi contado (marco vem da ficha)', () => {
        const { unmount } = montar();
        feed(dano('k0101'));
        unmount();
        renderHook(() => useGolpesNaLuta());
        expect(contador()).toBe(1);
        expect(marco()).toBe('k0101');
    });
});

describe('useGolpesNaLuta: NPCs', () => {
    const comoCriador = (extra = {}) => ({ isMestre: true, userLogado: 'mestre@multiverso.rpg', mesaCriador: 'mestre@multiverso.rpg', ...extra });
    const gravacoes = () => sync.salvarCamposPersonagem.mock.calls.filter(c => c[0] === 'Capanga');

    it('so o app do criador da mesa dispara: NPC com o gatilho, golpe novo grava na ficha dele', () => {
        montar({ ...comoCriador(), minhaFicha: fichaSemGatilho(), personagens: { Capanga: npc() } });
        feed(dano('k0101'));
        expect(gravacoes()).toHaveLength(1);
        expect(JSON.stringify(gravacoes()[0][1])).toContain('contadores');
    });

    it('o historico do Feed nao conta para o NPC ao montar', () => {
        montar({ ...comoCriador(), minhaFicha: fichaSemGatilho(), personagens: { Capanga: npc() } });
        expect(gravacoes()).toHaveLength(0);
    });

    it('Mestre que nao e o criador (segundo Mestre) nao dispara', () => {
        montar({ isMestre: true, userLogado: 'outro@multiverso.rpg', mesaCriador: 'mestre@multiverso.rpg', minhaFicha: fichaSemGatilho(), personagens: { Capanga: npc() } });
        feed(dano('k0101'));
        expect(gravacoes()).toHaveLength(0);
    });

    it('jogador comum nao dispara por NPC', () => {
        montar({ isMestre: false, userLogado: 'mestre@multiverso.rpg', mesaCriador: 'mestre@multiverso.rpg', minhaFicha: fichaSemGatilho(), personagens: { Capanga: npc() } });
        feed(dano('k0101'));
        expect(gravacoes()).toHaveLength(0);
    });

    it('sem userLogado ou sem mesaCriador nao dispara', () => {
        montar({ isMestre: true, userLogado: null, mesaCriador: '', minhaFicha: fichaSemGatilho(), personagens: { Capanga: npc() } });
        feed(dano('k0101'));
        expect(gravacoes()).toHaveLength(0);
    });

    it('Mestre em Modo Jogador (isMestre efetivo falso) nao dispara', () => {
        montar({ ...comoCriador({ isMestre: false }), minhaFicha: fichaSemGatilho(), personagens: { Capanga: npc() } });
        feed(dano('k0101'));
        expect(gravacoes()).toHaveLength(0);
    });

    it('varios golpes juntos contam cada um para o NPC (um disparo por golpe)', () => {
        montar({ ...comoCriador(), minhaFicha: fichaSemGatilho(), personagens: { Capanga: npc() } });
        feed(dano('k0101'), dano('k0102'), dano('k0103'));
        expect(gravacoes()).toHaveLength(3);
    });

    it('re-render e novo array do Feed nao recontam para o NPC', () => {
        montar({ ...comoCriador(), minhaFicha: fichaSemGatilho(), personagens: { Capanga: npc() } });
        feed(dano('k0101'));
        act(() => { useStore.setState({ feedCombate: [...useStore.getState().feedCombate] }); });
        act(() => { useStore.setState({ personagens: { Capanga: npc() } }); });
        expect(gravacoes()).toHaveLength(1);
    });

    it('NPC fora da luta ou sem gatilho nao dispara', () => {
        montar({ ...comoCriador(), minhaFicha: fichaSemGatilho(), personagens: { Capanga: npc({ iniciativa: 0 }), Guarda: { ...fichaSemGatilho(), isNPC: true } } });
        feed(dano('k0101'));
        expect(sync.salvarCamposPersonagem).not.toHaveBeenCalled();
    });

    it('personagem que nao e NPC (jogador) nunca e disparado pelo Mestre', () => {
        montar({ ...comoCriador(), minhaFicha: fichaSemGatilho(), personagens: { Aliado: fichaComGatilho() } });
        feed(dano('k0101'));
        expect(sync.salvarCamposPersonagem).not.toHaveBeenCalled();
    });

    it('NPC marcado por bio.mesa === "npc" tambem vale', () => {
        montar({ ...comoCriador(), minhaFicha: fichaSemGatilho(), personagens: { Capanga: { ...fichaComGatilho(), bio: { mesa: 'npc' } } } });
        feed(dano('k0101'));
        expect(gravacoes()).toHaveLength(1);
    });

    it('NPC que sai da luta perde o marco em memoria: ao voltar, comeca do agora', () => {
        montar({ ...comoCriador(), minhaFicha: fichaSemGatilho(), personagens: { Capanga: npc() } });
        act(() => { useStore.setState({ personagens: { Capanga: npc({ iniciativa: 0 }) } }); });
        feed(dano('k0101'), dano('k0102'));
        sync.chaveAgoraDoFeed.mockReturnValue('k0200');
        act(() => { useStore.setState({ personagens: { Capanga: npc() } }); });
        expect(gravacoes()).toHaveLength(0);
        feed(dano('k0201'));
        expect(gravacoes()).toHaveLength(1);
    });

    it('perder o papel de criador limpa os marcos: ao recuperar, nao conta o que passou', () => {
        montar({ ...comoCriador(), minhaFicha: fichaSemGatilho(), personagens: { Capanga: npc() } });
        act(() => { useStore.setState({ isMestre: false }); });
        feed(dano('k0101'));
        sync.chaveAgoraDoFeed.mockReturnValue('k0200');
        act(() => { useStore.setState({ isMestre: true }); });
        expect(gravacoes()).toHaveLength(0);
    });

    it('o proprio personagem do Mestre nao e tratado como NPC pelo ramo dos NPCs', () => {
        montar({ ...comoCriador(), meuNome: 'Capanga', minhaFicha: fichaSemGatilho(), personagens: { Capanga: npc() } });
        feed(dano('k0101'));
        expect(sync.salvarCamposPersonagem).not.toHaveBeenCalled();
    });

    it('nao grava marco no store para NPC (so em memoria)', () => {
        montar({ ...comoCriador(), minhaFicha: fichaSemGatilho(), personagens: { Capanga: npc() } });
        feed(dano('k0101'));
        expect(JSON.stringify(sync.salvarCamposPersonagem.mock.calls)).not.toContain('golpesVistos');
    });
});
