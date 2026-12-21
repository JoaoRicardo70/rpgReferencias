import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const le32 = (v) => [v & 255, (v >> 8) & 255, (v >> 16) & 255, (v >>> 24) & 255];
function wavBytes(n) {
    const dados = [];
    for (let i = 0; i < n; i++) dados.push(0x00, 0x20);
    return new Uint8Array([0x52, 0x49, 0x46, 0x46, ...le32(36 + dados.length), 0x57, 0x41, 0x56, 0x45, 0x66, 0x6d, 0x74, 0x20, ...le32(16),
        1, 0, 1, 0, ...le32(24000), ...le32(48000), 2, 0, 16, 0, 0x64, 0x61, 0x74, 0x61, ...le32(dados.length), ...dados]);
}
const geminiOk = (n = 50) => {
    const b = wavBytes(n);
    return { ok: true, status: 200, json: async () => ({ steps: [{ type: 'model_output', content: [{ type: 'audio', data: btoa(String.fromCharCode(...b)), mime_type: 'audio/wav' }] }] }) };
};

let tocados, falas, mod, eventos, store, buffers, azureCalls, geminiCalls;
function instalarAudio() {
    tocados = []; buffers = [];
    window.AudioContext = function () {
        this.state = 'running'; this.destination = {};
        this.resume = async () => { this.state = 'running'; };
        this.createBuffer = (c, len, taxa) => { buffers.push(len); return { len, taxa, getChannelData: () => ({ set: () => {} }) }; };
        this.createGain = () => ({ gain: { value: 1 }, connect: () => {} });
        this.createBufferSource = () => {
            const f = { connect: () => {}, buffer: null, parado: false,
                start() { tocados.push(f); setTimeout(() => { if (!f.parado) f.onended?.(); }, 0); },
                stop() { f.parado = true; } };
            return f;
        };
    };
}
function instalarSintese() {
    falas = [];
    window.speechSynthesis = { speak: vi.fn((u) => { falas.push(u.text); setTimeout(() => u.onend?.(), 0); }), cancel: vi.fn(), getVoices: () => [] };
    window.SpeechSynthesisUtterance = function (t) { this.text = t; };
}
const cfg = (c = {}) => localStorage.setItem('rpg_config', JSON.stringify(c));
const creds = (extra = {}) => store.setState({ sextaFeiraConfig: { chaveAzure: 'AZKEY', regiaoAzure: 'eastus', chaveGemini: 'GKEY', ...extra } });
const ehAzure = (u) => String(u).includes('tts.speech.microsoft.com');
const frase = (c) => `${c.repeat(209)}.`;
const letraAzure = (init) => /<prosody[^>]*>(.)/.exec(init.body)[1];
const letraGemini = (init) => /([A-E])\1{9}/.exec(init.body)[1];

// Azure: a resposta chega, mas o corpo fica parado ate liberar() -> a vaga fica presa (o prazo do pedido nao a solta).
function instalarFetch({ azureTrava = true } = {}) {
    azureCalls = []; geminiCalls = [];
    const f = vi.fn(async (url, init) => {
        if (ehAzure(url)) {
            const letra = letraAzure(init);
            const c = { letra, liberado: false };
            const corpo = new Promise((r) => { c.liberar = () => { c.liberado = true; r(wavBytes(letra.charCodeAt(0)).buffer); }; });
            azureCalls.push(c);
            if (!azureTrava) c.liberar();
            return { ok: true, status: 200, arrayBuffer: () => corpo };
        }
        const letra = letraGemini(init);
        geminiCalls.push(letra);
        return geminiOk(letra.charCodeAt(0) + 100);
    });
    vi.stubGlobal('fetch', f);
    return f;
}

beforeEach(async () => {
    localStorage.clear(); instalarAudio(); instalarSintese();
    vi.resetModules();
    mod = await import('./falaSexta.js');
    store = (await import('../stores/useStore')).default;
    eventos = [];
    mod.assinarFimDaFala((e) => eventos.push(e));
    cfg({}); creds();
});
afterEach(() => {
    vi.useRealTimers(); vi.unstubAllGlobals();
    delete window.AudioContext; delete window.speechSynthesis; delete window.SpeechSynthesisUtterance;
});
const passar = (ms) => vi.advanceTimersByTimeAsync(ms);
const LONGAS = `${frase('A')} ${frase('B')} ${frase('C')} ${frase('D')} ${frase('E')}`;

describe('vez do azure com prazo', () => {
    it('exporta o prazo de 15 s', () => {
        expect(mod.PRAZO_VEZ_AZURE_MS).toBe(15000);
    });

    it('a 3a frase espera a vez: so 2 pedidos azure no ar ate liberar uma vaga', async () => {
        vi.useFakeTimers();
        instalarFetch();
        mod.falar(LONGAS);
        await passar(14000);
        expect(azureCalls).toHaveLength(2);
        expect(geminiCalls).toHaveLength(0);
        azureCalls[0].liberar();
        await passar(10);
        expect(azureCalls).toHaveLength(3);
        expect(azureCalls[2].letra).toBe('C'); // a vez vai para a proxima da fila, na ordem
    });

    it('desiste aos 15 s: as que esperavam saem no Gemini, tudo toca na ordem, azure nao entra em descanso', async () => {
        vi.useFakeTimers();
        instalarFetch();
        mod.falar(LONGAS);
        await passar(14900);
        expect(geminiCalls).toHaveLength(0);
        await passar(200); // passou de 15 s
        expect(geminiCalls.sort()).toEqual(['C', 'D', 'E']);
        expect(azureCalls).toHaveLength(2);
        expect(mod.ordemDasVozes()).toEqual(['azure', 'neural']);
        expect(mod.erroVozNeural()).toMatch(/ocupada/);
        // nada tocou ainda: a 1a frase (azure) ainda nao chegou
        expect(tocados).toHaveLength(0);
        azureCalls[1].liberar(); // fora de ordem
        await passar(50);
        expect(tocados).toHaveLength(0);
        azureCalls[0].liberar();
        await passar(200);
        expect(buffers).toEqual([65, 66, 67 + 100, 68 + 100, 69 + 100]);
        expect(eventos.filter((e) => e === 'fim')).toHaveLength(1);
        expect(mod.estaFalando()).toBe(false);
    });

    it('sem Gemini: as frases que desistiram saem na voz do navegador, na ordem', async () => {
        vi.useFakeTimers();
        creds({ chaveGemini: '' });
        instalarFetch();
        mod.falar(LONGAS);
        await passar(15200);
        expect(azureCalls).toHaveLength(2);
        azureCalls[0].liberar(); azureCalls[1].liberar();
        await passar(300);
        expect(buffers).toEqual([65, 66]);
        expect(falas).toEqual([frase('C'), frase('D'), frase('E')]);
        expect(eventos.filter((e) => e === 'fim')).toHaveLength(1);
        expect(mod.ordemDasVozes()).toEqual(['azure']); // sem descanso
    });

    it('antes dos 15 s ninguem desiste (14,9 s) e a vaga liberada tarde ainda vai para a fila se alguem espera', async () => {
        vi.useFakeTimers();
        instalarFetch();
        mod.falar(LONGAS);
        await passar(14900);
        expect(mod.erroVozNeural()).toBe('');
        azureCalls[0].liberar();
        await passar(10);
        expect(azureCalls.map((c) => c.letra)).toEqual(['A', 'B', 'C']);
    });

    it('pararVoz enquanto espera: libera os que esperam na hora, sem aviso de erro, sem pedido novo', async () => {
        vi.useFakeTimers();
        instalarFetch();
        mod.falar(LONGAS);
        await passar(1000);
        expect(azureCalls).toHaveLength(2);
        mod.pararVoz();
        await passar(50);
        expect(mod.erroVozNeural()).toBe('');
        expect(mod.ordemDasVozes()).toEqual(['azure', 'neural']);
        expect(geminiCalls).toHaveLength(0);
        expect(azureCalls).toHaveLength(2);
        expect(eventos).toContain('parada');
        expect(eventos).not.toContain('fim');
        // passou o prazo antigo: o timer da espera foi limpo (nada aparece depois)
        await passar(20000);
        expect(mod.erroVozNeural()).toBe('');
        expect(geminiCalls).toHaveLength(0);
    });

    it('as vagas continuam utilizaveis depois de abortos e desistencias', async () => {
        vi.useFakeTimers();
        instalarFetch();
        mod.falar(LONGAS);
        await passar(1000);
        mod.pararVoz(); // 3 esperando abortadas
        azureCalls[0].liberar(); azureCalls[1].liberar(); // as 2 vagas voltam
        await passar(50);
        const antes = azureCalls.length;
        mod.falar(LONGAS);
        await passar(100);
        expect(azureCalls.length - antes).toBe(2); // as 2 vagas livres, a 3a espera
        // desistencia por prazo e depois nova fala
        await passar(16000);
        expect(geminiCalls.length).toBe(3);
        azureCalls.forEach((c) => c.liberar());
        await passar(300);
        mod.pararVoz();
        const antes2 = azureCalls.length;
        mod.falar(LONGAS);
        await passar(100);
        expect(azureCalls.length - antes2).toBe(2);
    });

    it('vaga liberada depois de alguem ter desistido vai para o proximo da fila (nao para quem saiu)', async () => {
        vi.useFakeTimers();
        instalarFetch();
        const g = mod.comecarFalaGradual();
        g.acrescentar(`${frase('A')} ${frase('B')} ${frase('C')} `);
        await passar(100);
        const emAzure = azureCalls.length;
        expect(emAzure).toBe(2);
        await passar(10000); // t ~ 10 s
        g.acrescentar(`${frase('A')} ${frase('B')} ${frase('C')} ${frase('D')} ${frase('E')} `);
        await passar(100);
        // C desistiu em ~15 s; D entra na fila em ~10 s e desiste so em ~25 s
        await passar(5100);
        expect(geminiCalls).toContain('C');
        expect(geminiCalls).not.toContain('D');
        const antes = azureCalls.length;
        azureCalls[0].liberar();
        await passar(50);
        expect(azureCalls.length - antes).toBe(1);
        expect(azureCalls[azureCalls.length - 1].letra).toBe('D'); // C ja saiu; a vaga e do D
        // sem vaga vazando: liberando as outras, uma nova fala pega as 2 vagas
        azureCalls.forEach((c) => c.liberar());
        await passar(300);
    });

    it('timeout da fila nao pausa o azure: a fala seguinte tenta o azure de novo', async () => {
        vi.useFakeTimers();
        instalarFetch();
        mod.falar(LONGAS);
        await passar(15500);
        expect(geminiCalls.length).toBe(3);
        azureCalls.forEach((c) => c.liberar());
        await passar(300);
        const antes = azureCalls.length;
        mod.falar('Oi de novo.');
        await passar(100);
        expect(azureCalls.length - antes).toBe(1);
        azureCalls[azureCalls.length - 1].liberar();
        await passar(300);
        expect(eventos.filter((e) => e === 'fim').length).toBe(2);
    });

    it('fala cortada antes de pegar a vez: sinal ja abortado nao entra na fila', async () => {
        vi.useFakeTimers();
        instalarFetch();
        const g = mod.comecarFalaGradual();
        g.acrescentar(`${frase('A')} ${frase('B')} ${frase('C')} `);
        await passar(100);
        mod.pararVoz();
        g.acrescentar(`${frase('A')} ${frase('B')} ${frase('C')} ${frase('D')} `); // fala velha: ignorada
        await passar(20000);
        expect(azureCalls).toHaveLength(2);
        expect(geminiCalls).toHaveLength(0);
        expect(mod.erroVozNeural()).toBe('');
    });
});
