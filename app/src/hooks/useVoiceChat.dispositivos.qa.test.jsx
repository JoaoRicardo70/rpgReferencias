import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest';
import { renderHook, act, cleanup } from '@testing-library/react';

// 🎧 Microfone/fone preferidos na chamada (core/dispositivosAudio.js + hooks/useVoiceChat.js).

const criados = vi.hoisted(() => []);
vi.mock('../core/iceServers', () => ({ montarIceServers: () => [], temTurnConfigurado: () => false }));
vi.mock('peerjs', () => ({
    default: class {
        constructor(id) { this.id = id; this.connections = {}; this.handlers = {}; this.destroyed = false; this.destroy = vi.fn(() => { this.destroyed = true; }); criados.push(this); }
        on(ev, cb) { (this.handlers[ev] = this.handlers[ev] || []).push(cb); }
        emit(ev, ...a) { (this.handlers[ev] || []).forEach(h => h(...a)); }
        call() { return null; }
        reconnect() {}
    }
}));

import { useVoiceChat, carregarPeerJs } from './useVoiceChat';
import { CHAVE_MIC, CHAVE_FONE } from '../core/dispositivosAudio';

const mic = (deviceId, label) => ({ kind: 'audioinput', deviceId, label, groupId: 'g' });
const saida = (deviceId, label) => ({ kind: 'audiooutput', deviceId, label, groupId: 'g' });

function criarTrilha(deviceId) {
    const t = {
        kind: 'audio', enabled: true, deviceId, stop: vi.fn(), clones: [],
        getSettings: () => ({ deviceId }),
        clone: vi.fn(() => { const c = criarTrilha(deviceId); t.clones.push(c); return c; }),
    };
    return t;
}
function criarStream(deviceId) {
    const trilha = criarTrilha(deviceId);
    return { deviceId, trilha, getTracks: () => [trilha], getAudioTracks: () => [trilha] };
}
function pendente() {
    let resolver; let rejeitar;
    const promessa = new Promise((res, rej) => { resolver = res; rejeitar = rej; });
    return { promessa, resolver, rejeitar };
}
function criarPc() {
    const sender = { track: { kind: 'audio' }, replaceTrack: vi.fn(() => Promise.resolve()) };
    return { sender, iceConnectionState: 'connected', oniceconnectionstatechange: null, getSenders: () => [{ track: { kind: 'video' }, replaceTrack: vi.fn() }, sender] };
}

const esvaziar = () => act(async () => { for (let i = 0; i < 6; i++) await Promise.resolve(); });
const salvar = (chave, v) => localStorage.setItem(chave, JSON.stringify(v));
const salvo = (chave) => JSON.parse(localStorage.getItem(chave));
const idPedido = (chamada) => chamada[0].audio.deviceId;

let aparelhos;
let getUserMedia;
let enumerateDevices;
let ouvintes;
let addEventListener;
let removeEventListener;
let streams;

// O "navegador": {ideal} abre o aparelho se estiver ligado (senão o 'default'); {exact} abre ele ou falha.
function abrirPadrao(constraints) {
    const d = constraints.audio.deviceId;
    let id = 'default';
    if (d && d.exact) {
        if (!aparelhos.some(a => a.deviceId === d.exact)) return Promise.reject(Object.assign(new Error('OverconstrainedError'), { name: 'OverconstrainedError' }));
        id = d.exact;
    } else if (d && d.ideal && aparelhos.some(a => a.deviceId === d.ideal)) id = d.ideal;
    const s = criarStream(id);
    streams.push(s);
    return Promise.resolve(s);
}

beforeAll(async () => { await carregarPeerJs(); });

beforeEach(() => {
    criados.length = 0;
    streams = [];
    localStorage.clear();
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.stubGlobal('MediaStream', class { constructor(trilhas = []) { this.trilhas = trilhas; } getTracks() { return this.trilhas; } getAudioTracks() { return this.trilhas; } });
    aparelhos = [
        mic('default', 'Padrão - Microfone (Realtek)'),
        mic('realtek', 'Microfone (Realtek)'),
        mic('hx', 'HyperX Cloud'),
        mic('mix', 'Stereo Mix (Realtek)'),
        saida('default', 'Padrão - Alto-falantes'),
        saida('caixas', 'Alto-falantes (Realtek)'),
        saida('fone', 'Fone HyperX'),
    ];
    getUserMedia = vi.fn(abrirPadrao);
    enumerateDevices = vi.fn(() => Promise.resolve(aparelhos.slice()));
    ouvintes = {};
    addEventListener = vi.fn((ev, cb) => { (ouvintes[ev] = ouvintes[ev] || []).push(cb); });
    removeEventListener = vi.fn((ev, cb) => { ouvintes[ev] = (ouvintes[ev] || []).filter(h => h !== cb); });
    Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia, enumerateDevices, addEventListener, removeEventListener } });
});

afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

const montar = (presente = true, ativos = ['Alice']) => renderHook(({ p, a }) => useVoiceChat('Alice', a, p), { initialProps: { p: presente, a: ativos } });
async function entrar(ativos) {
    const h = montar(true, ativos);
    await esvaziar();
    return h;
}
const dispararDevicechange = async () => { await act(async () => { (ouvintes.devicechange || []).forEach(h => h()); }); await esvaziar(); };

describe('useVoiceChat - microfone salvo ao entrar na chamada', () => {
    it('sem microfone salvo: abre sem deviceId e mostra o que abriu', async () => {
        const { result } = await entrar();
        expect(getUserMedia).toHaveBeenCalledTimes(1);
        expect(idPedido(getUserMedia.mock.calls[0])).toBeUndefined();
        expect(result.current.selectedMic).toBe('default');
        expect(result.current.mics.map(m => m.deviceId)).toEqual(['default', 'realtek', 'hx', 'mix']);
        expect(result.current.speakers.map(m => m.deviceId)).toEqual(['default', 'caixas', 'fone']);
    });

    it('com microfone salvo: abre já com ele como {ideal} e não troca de novo', async () => {
        salvar(CHAVE_MIC, { deviceId: 'hx', label: 'HyperX Cloud' });
        const { result } = await entrar();
        expect(idPedido(getUserMedia.mock.calls[0])).toEqual({ ideal: 'hx' });
        expect(getUserMedia).toHaveBeenCalledTimes(1);
        expect(result.current.selectedMic).toBe('hx');
        expect(result.current.meuStream.deviceId).toBe('hx');
    });

    it('navegador abriu outro (id mudou): troca sozinha para o salvo achado pelo nome, sem regravar a preferência', async () => {
        salvar(CHAVE_MIC, { deviceId: 'id-antigo', label: 'hyperx cloud' });
        const segundo = pendente();
        getUserMedia.mockImplementationOnce(abrirPadrao).mockImplementationOnce(() => segundo.promessa);
        const { result } = await entrar();
        expect(idPedido(getUserMedia.mock.calls[0])).toEqual({ ideal: 'id-antigo' });
        // Enquanto troca, mostra o que está aberto.
        expect(result.current.selectedMic).toBe('default');
        expect(getUserMedia).toHaveBeenCalledTimes(2);
        expect(idPedido(getUserMedia.mock.calls[1])).toEqual({ exact: 'hx' });
        const novo = criarStream('hx');
        await act(async () => { segundo.resolver(novo); await segundo.promessa; });
        await esvaziar();
        expect(result.current.selectedMic).toBe('hx');
        expect(result.current.meuStream).toBe(novo);
        expect(streams[0].trilha.stop).toHaveBeenCalled();
        expect(salvo(CHAVE_MIC)).toEqual({ deviceId: 'id-antigo', label: 'hyperx cloud' });
    });

    it('sem preferência e o navegador abriu uma entrada virtual: troca para o mic de verdade sem salvar nada', async () => {
        aparelhos = [mic('mix', 'Stereo Mix (Realtek)'), mic('realtek', 'Microfone (Realtek)')];
        getUserMedia.mockImplementationOnce(() => { const s = criarStream('mix'); streams.push(s); return Promise.resolve(s); });
        const { result } = await entrar();
        expect(idPedido(getUserMedia.mock.calls[1])).toEqual({ exact: 'realtek' });
        expect(result.current.selectedMic).toBe('realtek');
        expect(localStorage.getItem(CHAVE_MIC)).toBeNull();
    });

    it('mic salvo desligado: fica no que abriu e não tenta trocar', async () => {
        salvar(CHAVE_MIC, { deviceId: 'sumiu', label: 'Mic Sumido' });
        const { result } = await entrar();
        expect(getUserMedia).toHaveBeenCalledTimes(1);
        expect(result.current.selectedMic).toBe('default');
        expect(salvo(CHAVE_MIC).deviceId).toBe('sumiu');
    });

    it('troca automática que falha mantém o microfone aberto e a seleção', async () => {
        salvar(CHAVE_MIC, { deviceId: 'hx', label: 'HyperX Cloud' });
        getUserMedia.mockImplementationOnce(() => { const s = criarStream('default'); streams.push(s); return Promise.resolve(s); })
            .mockImplementationOnce(() => Promise.reject(new Error('NotReadableError')));
        const { result } = await entrar();
        expect(getUserMedia).toHaveBeenCalledTimes(2);
        expect(result.current.selectedMic).toBe('default');
        expect(result.current.meuStream).toBe(streams[0]);
        expect(streams[0].trilha.stop).not.toHaveBeenCalled();
    });

    it('trilha sem getSettings: não troca e usa o alvo calculado', async () => {
        salvar(CHAVE_MIC, { deviceId: 'hx', label: 'HyperX Cloud' });
        getUserMedia.mockImplementationOnce(() => { const s = criarStream('x'); delete s.trilha.getSettings; streams.push(s); return Promise.resolve(s); });
        const { result } = await entrar();
        expect(getUserMedia).toHaveBeenCalledTimes(1);
        expect(result.current.selectedMic).toBe('hx');
    });
});

describe('useVoiceChat - fone salvo ao entrar', () => {
    it('fone salvo ligado é usado', async () => {
        salvar(CHAVE_FONE, { deviceId: 'fone', label: 'Fone HyperX' });
        const { result } = await entrar();
        expect(result.current.selectedSpeaker).toBe('fone');
    });
    it('fone salvo com id novo é achado pelo nome', async () => {
        salvar(CHAVE_FONE, { deviceId: 'velho', label: 'FONE HYPERX' });
        const { result } = await entrar();
        expect(result.current.selectedSpeaker).toBe('fone');
    });
    it('fone salvo desligado (ou nenhum): a primeira saída', async () => {
        salvar(CHAVE_FONE, { deviceId: 'x', label: 'Sumido' });
        const { result } = await entrar();
        expect(result.current.selectedSpeaker).toBe('default');
    });
    it('sem saídas listadas: string vazia', async () => {
        aparelhos = aparelhos.filter(a => a.kind === 'audioinput');
        const { result } = await entrar();
        expect(result.current.selectedSpeaker).toBe('');
    });
});

describe('useVoiceChat - trocarMicrofone', () => {
    it('salva a escolha com o nome e só muda a seleção depois de abrir', async () => {
        const { result } = await entrar();
        const d = pendente();
        getUserMedia.mockImplementationOnce(() => d.promessa);
        let p;
        act(() => { p = result.current.trocarMicrofone('hx'); });
        expect(salvo(CHAVE_MIC)).toEqual({ deviceId: 'hx', label: 'HyperX Cloud' });
        expect(idPedido(getUserMedia.mock.calls[1])).toEqual({ exact: 'hx' });
        expect(result.current.selectedMic).toBe('default');
        const novo = criarStream('hx');
        await act(async () => { d.resolver(novo); await p; });
        expect(result.current.selectedMic).toBe('hx');
        expect(result.current.meuStream).toBe(novo);
    });

    it('{salvar:false} não mexe na preferência', async () => {
        salvar(CHAVE_MIC, { deviceId: 'realtek', label: 'Microfone (Realtek)' });
        const { result } = await entrar();
        await act(async () => { await result.current.trocarMicrofone('hx', { salvar: false }); });
        expect(result.current.selectedMic).toBe('hx');
        expect(salvo(CHAVE_MIC)).toEqual({ deviceId: 'realtek', label: 'Microfone (Realtek)' });
    });

    it("trocar para '' (Padrão do sistema) apaga a preferência", async () => {
        salvar(CHAVE_MIC, { deviceId: 'hx', label: 'HyperX Cloud' });
        const { result } = await entrar();
        await act(async () => { await result.current.trocarMicrofone(''); });
        expect(localStorage.getItem(CHAVE_MIC)).toBeNull();
        expect(idPedido(getUserMedia.mock.calls.at(-1))).toBeUndefined();
    });

    it('falha ao abrir mantém a seleção, o stream e não para o microfone antigo', async () => {
        const { result } = await entrar();
        const antigo = result.current.meuStream;
        getUserMedia.mockImplementationOnce(() => Promise.reject(new Error('NotAllowedError')));
        await act(async () => { await result.current.trocarMicrofone('hx'); });
        expect(result.current.selectedMic).toBe('default');
        expect(result.current.meuStream).toBe(antigo);
        expect(antigo.trilha.stop).not.toHaveBeenCalled();
        expect(console.error).toHaveBeenCalled();
    });

    it('para o microfone anterior e o clone do portão de ruído, e cria um portão novo', async () => {
        const { result } = await entrar();
        const antigo = result.current.meuStream;
        const cloneAntigo = antigo.trilha.clones[0];
        const analisadorAntigo = result.current.streamAnalisador;
        expect(cloneAntigo).toBeTruthy();
        await act(async () => { await result.current.trocarMicrofone('hx'); });
        expect(antigo.trilha.stop).toHaveBeenCalled();
        expect(cloneAntigo.stop).toHaveBeenCalled();
        expect(result.current.streamAnalisador).not.toBe(analisadorAntigo);
        expect(result.current.streamAnalisador.getTracks()[0]).toBe(result.current.meuStream.trilha.clones[0]);
        expect(result.current.meuStream.trilha.clones[0].stop).not.toHaveBeenCalled();
    });

    it('duas trocas seguidas: a mais nova vence mesmo se a antiga responder depois', async () => {
        const { result } = await entrar();
        const dA = pendente(); const dB = pendente();
        getUserMedia.mockImplementationOnce(() => dA.promessa).mockImplementationOnce(() => dB.promessa);
        let pA; let pB;
        act(() => { pA = result.current.trocarMicrofone('realtek'); pB = result.current.trocarMicrofone('hx'); });
        const sA = criarStream('realtek'); const sB = criarStream('hx');
        await act(async () => { dB.resolver(sB); await pB; });
        await act(async () => { dA.resolver(sA); await pA; });
        expect(result.current.selectedMic).toBe('hx');
        expect(result.current.meuStream).toBe(sB);
        expect(sA.trilha.stop).toHaveBeenCalled();
        expect(sB.trilha.stop).not.toHaveBeenCalled();
        expect(salvo(CHAVE_MIC).deviceId).toBe('hx');
    });

    it('duas trocas seguidas: a antiga respondendo primeiro também é descartada', async () => {
        const { result } = await entrar();
        const dA = pendente(); const dB = pendente();
        getUserMedia.mockImplementationOnce(() => dA.promessa).mockImplementationOnce(() => dB.promessa);
        let pA; let pB;
        act(() => { pA = result.current.trocarMicrofone('realtek'); pB = result.current.trocarMicrofone('hx'); });
        const sA = criarStream('realtek'); const sB = criarStream('hx');
        await act(async () => { dA.resolver(sA); await pA; });
        expect(sA.trilha.stop).toHaveBeenCalled();
        expect(result.current.selectedMic).toBe('default');
        await act(async () => { dB.resolver(sB); await pB; });
        expect(result.current.selectedMic).toBe('hx');
        expect(result.current.meuStream).toBe(sB);
    });

    it('sair da chamada durante a troca descarta o microfone novo', async () => {
        const { result, rerender } = await entrar();
        const d = pendente();
        getUserMedia.mockImplementationOnce(() => d.promessa);
        let p;
        act(() => { p = result.current.trocarMicrofone('hx'); });
        rerender({ p: false, a: ['Alice'] });
        const s = criarStream('hx');
        await act(async () => { d.resolver(s); await p; });
        expect(s.trilha.stop).toHaveBeenCalled();
        expect(result.current.meuStream).toBeNull();
    });

    it('sair e voltar durante a troca: a troca antiga não substitui o microfone da nova entrada', async () => {
        const { result, rerender } = await entrar();
        const d = pendente();
        getUserMedia.mockImplementationOnce(() => d.promessa);
        let p;
        act(() => { p = result.current.trocarMicrofone('hx'); });
        rerender({ p: false, a: ['Alice'] });
        rerender({ p: true, a: ['Alice'] });
        await esvaziar();
        const daNovaEntrada = result.current.meuStream;
        expect(daNovaEntrada).toBeTruthy();
        const s = criarStream('hx');
        await act(async () => { d.resolver(s); await p; });
        expect(s.trilha.stop).toHaveBeenCalled();
        expect(result.current.meuStream).toBe(daNovaEntrada);
        expect(daNovaEntrada.trilha.stop).not.toHaveBeenCalled();
    });

    it('estando mutado, a trilha nova nasce muda (o clone do portão não)', async () => {
        const { result } = await entrar();
        act(() => { result.current.toggleMute(); });
        await act(async () => { await result.current.trocarMicrofone('hx'); });
        expect(result.current.meuStream.trilha.enabled).toBe(false);
        expect(result.current.meuStream.trilha.clones[0].enabled).toBe(true);
    });
});

describe('useVoiceChat - trocarMicrofone troca a trilha nas ligações abertas', () => {
    it('replaceTrack em todas as ligações da antena, uma vez cada', async () => {
        const { result } = await entrar();
        const pc1 = criarPc(); const pc2 = criarPc();
        act(() => { criados[0].emit('open', 'anime-rpg-alice'); });
        criados[0].connections = { 'anime-rpg-bob': [{ peerConnection: pc1 }, { peerConnection: pc1 }], 'anime-rpg-caio': [{ peerConnection: pc2 }, { peerConnection: null }], vazio: null };
        await act(async () => { await result.current.trocarMicrofone('hx'); });
        const nova = result.current.meuStream.trilha;
        expect(pc1.sender.replaceTrack).toHaveBeenCalledTimes(1);
        expect(pc1.sender.replaceTrack).toHaveBeenCalledWith(nova);
        expect(pc2.sender.replaceTrack).toHaveBeenCalledTimes(1);
    });

    it('antena que abre durante a troca também recebe a trilha nova (lê a antena atual depois do await)', async () => {
        const { result } = await entrar();
        const d = pendente();
        getUserMedia.mockImplementationOnce(() => d.promessa);
        let p;
        act(() => { p = result.current.trocarMicrofone('hx'); });
        const pc = criarPc();
        act(() => { criados[0].emit('open', 'anime-rpg-alice'); });
        criados[0].connections = { 'anime-rpg-bob': [{ peerConnection: pc }] };
        const s = criarStream('hx');
        await act(async () => { d.resolver(s); await p; });
        expect(pc.sender.replaceTrack).toHaveBeenCalledWith(s.trilha);
    });

    it('ligação atendida durante a troca recebe replaceTrack (e a mesma pc da antena não duplica)', async () => {
        const { result } = await entrar(['Alice', 'Bob']);
        act(() => { criados[0].emit('open', 'anime-rpg-alice'); });
        const d = pendente();
        getUserMedia.mockImplementationOnce(() => d.promessa);
        let p;
        act(() => { p = result.current.trocarMicrofone('hx'); });
        const pc = criarPc();
        const chamada = { peer: 'anime-rpg-bob', peerConnection: pc, answer: vi.fn(), on: vi.fn(), close: vi.fn() };
        act(() => { criados[0].emit('call', chamada); });
        expect(chamada.answer).toHaveBeenCalledWith(result.current.meuStream);
        // O PeerJS também guarda a mesma ligação em connections.
        criados[0].connections = { 'anime-rpg-bob': [chamada] };
        const s = criarStream('hx');
        await act(async () => { d.resolver(s); await p; });
        expect(pc.sender.replaceTrack).toHaveBeenCalledTimes(1);
        expect(pc.sender.replaceTrack).toHaveBeenCalledWith(s.trilha);
    });

    it('ligação atendida fora de connections (só no mapa de chamadas) também troca', async () => {
        const { result } = await entrar(['Alice', 'Bob']);
        act(() => { criados[0].emit('open', 'anime-rpg-alice'); });
        const pc = criarPc();
        const chamada = { peer: 'anime-rpg-bob', peerConnection: pc, answer: vi.fn(), on: vi.fn(), close: vi.fn() };
        act(() => { criados[0].emit('call', chamada); });
        await act(async () => { await result.current.trocarMicrofone('hx'); });
        expect(pc.sender.replaceTrack).toHaveBeenCalledTimes(1);
    });

    it('troca descartada não faz replaceTrack', async () => {
        const { result } = await entrar(['Alice', 'Bob']);
        act(() => { criados[0].emit('open', 'anime-rpg-alice'); });
        const pc = criarPc();
        criados[0].connections = { 'anime-rpg-bob': [{ peerConnection: pc }] };
        const dA = pendente();
        getUserMedia.mockImplementationOnce(() => dA.promessa);
        let pA; let pB;
        act(() => { pA = result.current.trocarMicrofone('realtek'); });
        await act(async () => { pB = result.current.trocarMicrofone('hx'); await pB; });
        const sA = criarStream('realtek');
        await act(async () => { dA.resolver(sA); await pA; });
        expect(pc.sender.replaceTrack).toHaveBeenCalledTimes(1);
        expect(pc.sender.replaceTrack).not.toHaveBeenCalledWith(sA.trilha);
    });
});

describe('useVoiceChat - trocarSpeaker', () => {
    it('salva com o nome e muda a seleção', async () => {
        const { result } = await entrar();
        act(() => { result.current.trocarSpeaker('fone'); });
        expect(result.current.selectedSpeaker).toBe('fone');
        expect(salvo(CHAVE_FONE)).toEqual({ deviceId: 'fone', label: 'Fone HyperX' });
    });
    it("'' apaga a preferência", async () => {
        salvar(CHAVE_FONE, { deviceId: 'fone', label: 'Fone HyperX' });
        const { result } = await entrar();
        act(() => { result.current.trocarSpeaker(''); });
        expect(result.current.selectedSpeaker).toBe('');
        expect(localStorage.getItem(CHAVE_FONE)).toBeNull();
    });
    it('id desconhecido salva com nome vazio (não quebra)', async () => {
        const { result } = await entrar();
        act(() => { result.current.trocarSpeaker('desconhecido'); });
        expect(salvo(CHAVE_FONE)).toEqual({ deviceId: 'desconhecido', label: '' });
    });
});

describe('useVoiceChat - devicechange', () => {
    it('fora da chamada não escuta devicechange', () => {
        montar(false);
        expect(addEventListener).not.toHaveBeenCalledWith('devicechange', expect.any(Function));
    });

    it('na chamada escuta; ao sair remove o ouvinte', async () => {
        const { rerender } = await entrar();
        expect(addEventListener).toHaveBeenCalledWith('devicechange', expect.any(Function));
        const h = addEventListener.mock.calls.find(c => c[0] === 'devicechange')[1];
        rerender({ p: false, a: ['Alice'] });
        expect(removeEventListener).toHaveBeenCalledWith('devicechange', h);
        expect(ouvintes.devicechange).toHaveLength(0);
    });

    it('desmontar remove o ouvinte', async () => {
        const { unmount } = await entrar();
        unmount();
        expect(ouvintes.devicechange || []).toHaveLength(0);
    });

    it('atualiza as listas quando um aparelho é ligado', async () => {
        const { result } = await entrar();
        aparelhos = [...aparelhos, mic('usb', 'Mic USB'), saida('bt', 'Fone Bluetooth')];
        await dispararDevicechange();
        expect(result.current.mics.map(m => m.deviceId)).toContain('usb');
        expect(result.current.speakers.map(m => m.deviceId)).toContain('bt');
    });

    it('o mic salvo aparece: troca para ele sem regravar a preferência', async () => {
        salvar(CHAVE_MIC, { deviceId: 'usb-velho', label: 'Mic USB' });
        const { result } = await entrar();
        expect(result.current.selectedMic).toBe('default');
        expect(getUserMedia).toHaveBeenCalledTimes(1);
        aparelhos = [...aparelhos, mic('usb', 'Mic USB')];
        await dispararDevicechange();
        expect(idPedido(getUserMedia.mock.calls[1])).toEqual({ exact: 'usb' });
        expect(result.current.selectedMic).toBe('usb');
        expect(salvo(CHAVE_MIC)).toEqual({ deviceId: 'usb-velho', label: 'Mic USB' });
    });

    it('sem preferência salva: não troca de microfone sozinho', async () => {
        const { result } = await entrar();
        aparelhos = [...aparelhos, mic('usb', 'Mic USB')];
        await dispararDevicechange();
        expect(getUserMedia).toHaveBeenCalledTimes(1);
        expect(result.current.selectedMic).toBe('default');
    });

    it('já no mic salvo: não reabre', async () => {
        salvar(CHAVE_MIC, { deviceId: 'hx', label: 'HyperX Cloud' });
        await entrar();
        await dispararDevicechange();
        expect(getUserMedia).toHaveBeenCalledTimes(1);
    });

    it('o fone salvo aparece: passa a usá-lo; some: volta para a primeira saída', async () => {
        salvar(CHAVE_FONE, { deviceId: 'bt', label: 'Fone Bluetooth' });
        const { result } = await entrar();
        expect(result.current.selectedSpeaker).toBe('default');
        aparelhos = [...aparelhos, saida('bt', 'Fone Bluetooth')];
        await dispararDevicechange();
        expect(result.current.selectedSpeaker).toBe('bt');
        aparelhos = aparelhos.filter(a => a.deviceId !== 'bt');
        await dispararDevicechange();
        expect(result.current.selectedSpeaker).toBe('default');
    });

    it('enumerateDevices falhando no devicechange não quebra nem limpa as listas', async () => {
        const { result } = await entrar();
        enumerateDevices.mockImplementationOnce(() => Promise.reject(new Error('x')));
        await dispararDevicechange();
        expect(result.current.mics).toHaveLength(4);
    });

    it('mediaDevices sem addEventListener (navegador antigo): entra na chamada normalmente', async () => {
        Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia, enumerateDevices } });
        const { result } = await entrar();
        expect(result.current.meuStream).toBeTruthy();
    });
});
