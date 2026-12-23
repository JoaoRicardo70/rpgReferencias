import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const le32 = (v) => [v & 255, (v >> 8) & 255, (v >> 16) & 255, (v >>> 24) & 255];
const wav = () => {
    const dados = [0, 32, 0, 32];
    return new Uint8Array([0x52, 0x49, 0x46, 0x46, ...le32(36 + dados.length), 0x57, 0x41, 0x56, 0x45, 0x66, 0x6d, 0x74, 0x20, ...le32(16),
        1, 0, 1, 0, ...le32(24000), ...le32(48000), 2, 0, 16, 0, 0x64, 0x61, 0x74, 0x61, ...le32(dados.length), ...dados]);
};
const okAzure = () => ({ ok: true, status: 200, arrayBuffer: async () => wav().buffer });
const okGemini = () => ({ ok: true, status: 200, json: async () => ({ steps: [{ type: 'model_output', content: [{ type: 'audio', data: btoa(String.fromCharCode(...wav())), mime_type: 'audio/wav' }] }] }) });

let mod, store, eventos;
beforeEach(async () => {
    localStorage.clear();
    window.AudioContext = function () {
        this.state = 'running'; this.destination = {};
        this.createBuffer = () => ({ getChannelData: () => ({ set: () => {} }) });
        this.createGain = () => ({ gain: { value: 1 }, connect: () => {} });
        this.createBufferSource = () => { const f = { connect: () => {}, start() { setTimeout(() => f.onended?.(), 0); }, stop() {} }; return f; };
    };
    window.speechSynthesis = { speak: vi.fn((u) => setTimeout(() => u.onend?.(), 0)), cancel: vi.fn(), getVoices: () => [] };
    window.SpeechSynthesisUtterance = function (t) { this.text = t; };
    vi.resetModules();
    mod = await import('./falaSexta.js');
    store = (await import('../stores/useStore')).default;
    eventos = [];
    const meus = eventos;
    mod.assinarFimDaFala((e) => meus.push(e));
    store.setState({ isMestre: true, personaIAEscolhida: 'bb', sextaFeiraConfig: { chaveAzure: 'A', regiaoAzure: 'brazilsouth', chaveGemini: 'G' } });
});
afterEach(() => {
    vi.unstubAllGlobals();
    delete window.AudioContext; delete window.speechSynthesis; delete window.SpeechSynthesisUtterance;
});

const config = (c) => localStorage.setItem('rpg_config', JSON.stringify(c));
const falar = async (fetchImpl) => {
    const f = vi.fn(fetchImpl);
    vi.stubGlobal('fetch', f);
    eventos.length = 0;
    mod.falar('Olá.');
    await vi.waitFor(() => expect(eventos).toContain('fim'), { timeout: 3000 });
    return f;
};
const vozNoSsml = (f, i = 0) => f.mock.calls[i][1].body.match(/pt-BR-\w+Neural/)[0];
const vozGemini = (f) => JSON.parse(f.mock.calls[0][1].body).generation_config.speech_config[0].voice;

describe('voz por persona - Azure', () => {
    it('BB usa Brenda', async () => {
        config({ vozAzureNome: 'pt-BR-LeilaNeural' });
        expect(vozNoSsml(await falar(async () => okAzure()))).toBe('pt-BR-BrendaNeural');
    });
    it('Sexta usa a voz das Configurações', async () => {
        config({ vozAzureNome: 'pt-BR-LeilaNeural' });
        store.setState({ personaIAEscolhida: 'sexta' });
        expect(vozNoSsml(await falar(async () => okAzure()))).toBe('pt-BR-LeilaNeural');
    });
    it('jogador com bb salvo usa a voz da Sexta', async () => {
        config({ vozAzureNome: 'pt-BR-LeilaNeural' });
        store.setState({ isMestre: false });
        expect(vozNoSsml(await falar(async () => okAzure()))).toBe('pt-BR-LeilaNeural');
    });
    it('Sexta configurada com Brenda: BB usa a reserva', async () => {
        config({ vozAzureNome: 'pt-BR-BrendaNeural' });
        expect(vozNoSsml(await falar(async () => okAzure()))).toBe('pt-BR-ThalitaMultilingualNeural');
    });
    it('região recusa a Brenda (400): cai na Francisca, lembra disso e não afeta a voz da Sexta', async () => {
        config({ vozAzureNome: 'pt-BR-LeilaNeural' });
        const f = await falar(async (u, init) => (init.body.includes('Brenda') ? { ok: false, status: 400 } : okAzure()));
        expect([vozNoSsml(f, 0), vozNoSsml(f, 1)]).toEqual(['pt-BR-BrendaNeural', 'pt-BR-FranciscaNeural']);
        const depois = await falar(async () => okAzure());
        expect(vozNoSsml(depois)).toBe('pt-BR-FranciscaNeural');
        store.setState({ personaIAEscolhida: 'sexta' });
        expect(vozNoSsml(await falar(async () => okAzure()))).toBe('pt-BR-LeilaNeural');
    });
});

describe('voz por persona - Gemini', () => {
    it('BB usa Zephyr', async () => {
        config({ vozSexta: 'neural', vozNeuralNome: 'Kore' });
        expect(vozGemini(await falar(async () => okGemini()))).toBe('Zephyr');
    });
    it('Sexta mantém a voz escolhida', async () => {
        config({ vozSexta: 'neural', vozNeuralNome: 'Kore' });
        store.setState({ personaIAEscolhida: 'sexta' });
        expect(vozGemini(await falar(async () => okGemini()))).toBe('Kore');
    });
    it('Sexta configurada com Zephyr: BB usa Aoede', async () => {
        config({ vozSexta: 'neural', vozNeuralNome: 'Zephyr' });
        expect(vozGemini(await falar(async () => okGemini()))).toBe('Aoede');
    });
});
