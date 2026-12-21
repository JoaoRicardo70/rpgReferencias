import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const le32 = (v) => [v & 255, (v >> 8) & 255, (v >> 16) & 255, (v >>> 24) & 255];
function wavBytes(n) {
    const dados = [];
    for (let i = 0; i < n; i++) dados.push(0x00, 0x20);
    return new Uint8Array([0x52, 0x49, 0x46, 0x46, ...le32(36 + dados.length), 0x57, 0x41, 0x56, 0x45, 0x66, 0x6d, 0x74, 0x20, ...le32(16),
        1, 0, 1, 0, ...le32(24000), ...le32(48000), 2, 0, 16, 0, 0x64, 0x61, 0x74, 0x61, ...le32(dados.length), ...dados]);
}
const respWav = (n = 50) => ({ ok: true, status: 200, arrayBuffer: async () => wavBytes(n).buffer });
const respBytes = (bytes) => ({ ok: true, status: 200, arrayBuffer: async () => new Uint8Array(bytes).buffer });
const respErro = (status) => ({ ok: false, status, arrayBuffer: async () => new ArrayBuffer(0), json: async () => ({}) });
const geminiOk = (n = 50) => {
    const b = wavBytes(n);
    return { ok: true, status: 200, json: async () => ({ steps: [{ type: 'model_output', content: [{ type: 'audio', data: btoa(String.fromCharCode(...b)), mime_type: 'audio/wav' }] }] }) };
};

let tocados, falas, mod, eventos, store;
function instalarAudio() {
    tocados = [];
    window.AudioContext = function () {
        this.state = 'running'; this.destination = {};
        this.resume = async () => { this.state = 'running'; };
        this.createBuffer = (c, len, taxa) => ({ len, taxa, getChannelData: () => ({ set: () => {} }) });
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
const creds = (extra = {}) => store.setState({ sextaFeiraConfig: { chaveAzure: 'AZKEY', regiaoAzure: 'Brazil South', chaveGemini: 'GKEY', ...extra } });
const carregar = async () => {
    vi.resetModules();
    mod = await import('./falaSexta.js');
    store = (await import('../stores/useStore')).default;
    const meus = []; eventos = meus;
    mod.assinarFimDaFala((e) => meus.push(e));
};
const ehAzure = (u) => String(u).includes('tts.speech.microsoft.com');
const ssmlTexto = (init) => init.body;
// Frases longas (~250 chars) -> cada uma vira um pedido separado.
const frase = (c) => `${c.repeat(240)}.`;
const LONGAS = `${frase('A')} ${frase('B')} ${frase('C')} ${frase('D')} ${frase('E')}`;

beforeEach(async () => {
    localStorage.clear(); instalarAudio(); instalarSintese(); await carregar(); cfg({}); creds();
});
afterEach(() => {
    vi.useRealTimers(); vi.unstubAllGlobals();
    delete window.AudioContext; delete window.speechSynthesis; delete window.SpeechSynthesisUtterance;
});
const esperarFim = () => vi.waitFor(() => expect(eventos).toContain('fim'), { timeout: 3000 });

describe('ordem das vozes', () => {
    it('padrao: azure primeiro, depois gemini', () => {
        expect(mod.ordemDasVozes()).toEqual(['azure', 'neural']);
    });
    it('vozSexta neural: gemini primeiro', () => {
        cfg({ vozSexta: 'neural' });
        expect(mod.ordemDasVozes()).toEqual(['neural', 'azure']);
    });
    it('navegador: nenhuma; podeVozNeural false', () => {
        cfg({ vozSexta: 'navegador' });
        expect(mod.ordemDasVozes()).toEqual([]);
        expect(mod.podeVozNeural()).toBe(false);
    });
    it('so as com credenciais', () => {
        creds({ chaveGemini: '' });
        expect(mod.ordemDasVozes()).toEqual(['azure']);
        store.setState({ sextaFeiraConfig: { chaveGemini: 'G' } });
        expect(mod.ordemDasVozes()).toEqual(['neural']);
        store.setState({ sextaFeiraConfig: { chaveAzure: 'K', regiaoAzure: '!!' } });
        expect(mod.ordemDasVozes()).toEqual([]);
        store.setState({ sextaFeiraConfig: { chaveAzure: 'K' } });
        expect(mod.ordemDasVozes()).toEqual([]);
        store.setState({ sextaFeiraConfig: null });
        expect(mod.ordemDasVozes()).toEqual([]);
    });
    it('sem AudioContext nenhuma voz natural', () => {
        delete window.AudioContext;
        expect(mod.ordemDasVozes()).toEqual([]);
    });
});

describe('azure - caminho feliz', () => {
    it('POST na regiao normalizada com SSML, chave no header, toca e emite inicio/fim', async () => {
        const f = vi.fn(async () => respWav());
        vi.stubGlobal('fetch', f);
        cfg({ vozAzureNome: 'pt-BR-LeilaNeural', velocidadeSexta: 120 });
        expect(mod.falar('Olá & mundo.')).toBe(true);
        await esperarFim();
        expect(f).toHaveBeenCalledTimes(1);
        const [url, init] = f.mock.calls[0];
        expect(url).toBe('https://brazilsouth.tts.speech.microsoft.com/cognitiveservices/v1');
        expect(init.method).toBe('POST');
        expect(init.headers['Ocp-Apim-Subscription-Key']).toBe('AZKEY');
        expect(init.headers['Content-Type']).toBe('application/ssml+xml');
        expect(init.body).toContain('pt-BR-LeilaNeural');
        expect(init.body).toContain('rate="+20%"');
        expect(init.body).toContain('Olá &amp; mundo.');
        expect(url).not.toContain('AZKEY');
        expect(tocados).toHaveLength(1);
        expect(falas).toEqual([]);
        expect(eventos).toEqual(['inicio', 'fim']);
        expect(mod.erroVozNeural()).toBe('');
    });
});

describe('cadeia de fallback', () => {
    it('azure falha (500) -> gemini fala; navegador nao e usado', async () => {
        const f = vi.fn(async (url) => (ehAzure(url) ? respErro(500) : geminiOk()));
        vi.stubGlobal('fetch', f);
        mod.falar('Oi.');
        await esperarFim();
        expect(f.mock.calls.map(c => ehAzure(c[0]))).toEqual([true, false]);
        expect(tocados).toHaveLength(1);
        expect(falas).toEqual([]);
        expect(mod.erroVozNeural()).toMatch(/Microsoft/);
    });
    it('gemini primeiro quando vozSexta neural; falha -> azure', async () => {
        cfg({ vozSexta: 'neural' });
        const f = vi.fn(async (url) => (ehAzure(url) ? respWav() : { ok: false, status: 500, json: async () => ({}) }));
        vi.stubGlobal('fetch', f);
        mod.falar('Oi.');
        await esperarFim();
        expect(f.mock.calls.map(c => ehAzure(c[0]))).toEqual([false, true]);
        expect(tocados).toHaveLength(1);
        expect(falas).toEqual([]);
    });
    it('ambas falham -> voz do navegador, com um unico fim', async () => {
        vi.stubGlobal('fetch', vi.fn(async () => respErro(500)));
        mod.falar('Oi.');
        await esperarFim();
        expect(falas).toEqual(['Oi.']);
        expect(tocados).toHaveLength(0);
        expect(eventos.filter(e => e === 'fim')).toHaveLength(1);
    });
    it('fetch rejeita (rede) em ambas -> navegador', async () => {
        vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('net'); }));
        mod.falar('Oi.');
        await esperarFim();
        expect(falas).toEqual(['Oi.']);
        expect(mod.erroVozNeural()).toMatch(/Sem conexão/);
    });
    it('azure em back-off nao e pedido de novo na fala seguinte (vai direto ao gemini)', async () => {
        const f = vi.fn(async (url) => (ehAzure(url) ? respErro(401) : geminiOk()));
        vi.stubGlobal('fetch', f);
        mod.falar('Um.'); await esperarFim();
        eventos.length = 0; f.mockClear();
        mod.falar('Dois.'); await esperarFim();
        expect(f.mock.calls.every(c => !ehAzure(c[0]))).toBe(true);
        expect(f).toHaveBeenCalledTimes(1);
        expect(mod.ordemDasVozes()).toEqual(['neural']);
    });
    it('so azure configurado e falhou -> navegador', async () => {
        creds({ chaveGemini: '' });
        vi.stubGlobal('fetch', vi.fn(async () => respErro(403)));
        mod.falar('Oi.'); await esperarFim();
        expect(falas).toEqual(['Oi.']);
    });
    it('navegador escolhido: nenhum fetch', async () => {
        cfg({ vozSexta: 'navegador' });
        const f = vi.fn(); vi.stubGlobal('fetch', f);
        mod.falar('Oi.'); await esperarFim();
        expect(f).not.toHaveBeenCalled();
        expect(falas).toEqual(['Oi.']);
    });
    it('sem voz alguma (sem speechSynthesis e sem creds): falar devolve false e emite fim', () => {
        delete window.speechSynthesis;
        store.setState({ sextaFeiraConfig: null });
        expect(mod.falar('Oi.')).toBe(false);
        expect(eventos).toContain('fim');
    });
});

describe('resposta que nao e WAV', () => {
    it.each([
        ['MP3 (ID3)', [0x49, 0x44, 0x33, 4, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]],
        ['vazio', []],
        ['texto/JSON de erro', Array.from(new TextEncoder().encode('{"error":"boom boom"}'))],
        ['RIFF curto demais', [0x52, 0x49, 0x46, 0x46, 0, 0]],
    ])('%s e falha: cai no gemini e azure descansa', async (_n, bytes) => {
        const f = vi.fn(async (url) => (ehAzure(url) ? respBytes(bytes) : geminiOk()));
        vi.stubGlobal('fetch', f);
        mod.falar('Oi.'); await esperarFim();
        expect(f.mock.calls.map(c => ehAzure(c[0]))).toEqual([true, false]);
        expect(tocados).toHaveLength(1);
        expect(mod.ordemDasVozes()).toEqual(['neural']);
        expect(mod.erroVozNeural()).toMatch(/sem áudio/);
    });
    it('WAV valido sem amostras e falha', async () => {
        const f = vi.fn(async (url) => (ehAzure(url) ? respWav(0) : geminiOk()));
        vi.stubGlobal('fetch', f);
        mod.falar('Oi.'); await esperarFim();
        expect(f).toHaveBeenCalledTimes(2);
    });
});

describe('HTTP 400 e timbre', () => {
    it('timbre nao padrao: 400 -> retry com Francisca, toca, e lembra o timbre recusado', async () => {
        cfg({ vozAzureNome: 'pt-BR-LeilaNeural' });
        const f = vi.fn(async (url, init) => (init.body.includes('pt-BR-LeilaNeural') ? respErro(400) : respWav()));
        vi.stubGlobal('fetch', f);
        mod.falar('Um.'); await esperarFim();
        expect(f).toHaveBeenCalledTimes(2);
        expect(f.mock.calls[1][1].body).toContain('pt-BR-FranciscaNeural');
        expect(tocados).toHaveLength(1);
        expect(mod.ordemDasVozes()).toEqual(['azure', 'neural']); // sem descanso
        // proxima fala vai direto na Francisca
        eventos.length = 0; f.mockClear();
        mod.falar('Dois.'); await esperarFim();
        expect(f).toHaveBeenCalledTimes(1);
        expect(f.mock.calls[0][1].body).toContain('pt-BR-FranciscaNeural');
    });
    it('400 com Francisca (padrao): sem retry, azure descansa', async () => {
        const f = vi.fn(async (url) => (ehAzure(url) ? respErro(400) : geminiOk()));
        vi.stubGlobal('fetch', f);
        mod.falar('Oi.'); await esperarFim();
        expect(f.mock.calls.filter(c => ehAzure(c[0]))).toHaveLength(1);
        expect(mod.ordemDasVozes()).toEqual(['neural']);
    });
    it('400 no timbre e 400 na Francisca: so uma retentativa, timbre NAO e marcado recusado', async () => {
        cfg({ vozAzureNome: 'pt-BR-LeilaNeural' });
        const f = vi.fn(async (url) => (ehAzure(url) ? respErro(400) : geminiOk()));
        vi.stubGlobal('fetch', f);
        mod.falar('Oi.'); await esperarFim();
        expect(f.mock.calls.filter(c => ehAzure(c[0]))).toHaveLength(2);
        // Depois de testar a chave nova o azure volta; timbre original ainda e pedido (nao foi marcado)
        const g = vi.fn(async () => respWav());
        vi.stubGlobal('fetch', g);
        const r = await mod.testarVozAzure({ chave: 'K', regiao: 'eastus', voz: 'pt-BR-LeilaNeural' });
        expect(r).toEqual({ ok: true });
        eventos.length = 0; g.mockClear();
        mod.falar('Dois.'); await esperarFim();
        expect(g.mock.calls[0][1].body).toContain('pt-BR-LeilaNeural');
    });
    it('retry da Francisca devolve 429: so uma retentativa e sem loop', async () => {
        cfg({ vozAzureNome: 'pt-BR-LeilaNeural' });
        const f = vi.fn(async (url, init) => {
            if (!ehAzure(url)) return geminiOk();
            return init.body.includes('Leila') ? respErro(400) : respErro(429);
        });
        vi.stubGlobal('fetch', f);
        mod.falar('Oi.'); await esperarFim();
        expect(f.mock.calls.filter(c => ehAzure(c[0]))).toHaveLength(2);
        expect(tocados).toHaveLength(1);
    });
});

describe('concorrencia do azure', () => {
    it('nunca mais de 2 fetches azure pendentes; ordem de reproducao preservada; um so fim', async () => {
        let noAr = 0, pico = 0;
        const pend = [];
        const f = vi.fn((url, init) => {
            noAr++; pico = Math.max(pico, noAr);
            const letra = /<prosody[^>]*>(.)/.exec(init.body)[1];
            return new Promise((r) => pend.push({ letra, fim: () => { noAr--; r(respWav(letra.charCodeAt(0))); } }));
        });
        vi.stubGlobal('fetch', f);
        mod.falar(LONGAS);
        await vi.waitFor(() => expect(f).toHaveBeenCalledTimes(2));
        await new Promise(r => setTimeout(r, 40));
        expect(f).toHaveBeenCalledTimes(2);
        expect(pico).toBe(2);
        // libera sempre o mais recente primeiro (fora de ordem)
        let guard = 0;
        while (pend.length || f.mock.calls.length < 5 || noAr) {
            if (pend.length) pend.pop().fim();
            await new Promise(r => setTimeout(r, 5));
            if (++guard > 200) break;
        }
        await esperarFim();
        expect(f).toHaveBeenCalledTimes(5);
        expect(pico).toBeLessThanOrEqual(2);
        expect(tocados).toHaveLength(5);
        expect(eventos.filter(e => e === 'fim')).toHaveLength(1);
        expect(eventos[0]).toBe('inicio');
    });
    it('ordem das amostras tocadas segue a ordem do texto mesmo com respostas invertidas', async () => {
        const buffers = [];
        const Antigo = window.AudioContext;
        window.AudioContext = function () {
            const c = new Antigo();
            const cb = c.createBuffer;
            c.createBuffer = (ch, len, t) => { buffers.push(len); return cb(ch, len, t); };
            return c;
        };
        let i = 0;
        const f = vi.fn(async () => {
            const k = i++; // pedidos saem na ordem do texto: o 1o responde por ultimo
            await new Promise(r => setTimeout(r, k === 0 ? 40 : 0));
            return respWav(100 + k);
        });
        vi.stubGlobal('fetch', f);
        mod.falar(LONGAS.split(' ').slice(0, 3).join(' '));
        await esperarFim();
        expect(f.mock.calls.length).toBeGreaterThanOrEqual(3);
        expect(buffers).toEqual(f.mock.calls.map((_, k) => 100 + k));
    });
    it('falha de um pedido libera a vaga (nao trava fila)', async () => {
        let n = 0;
        const f = vi.fn(async (url) => {
            if (!ehAzure(url)) return geminiOk();
            n++;
            if (n === 1) throw new TypeError('x');
            return respWav();
        });
        vi.stubGlobal('fetch', f);
        mod.falar(LONGAS);
        await esperarFim();
        expect(eventos.filter(e => e === 'fim')).toHaveLength(1);
        expect(mod.estaFalando()).toBe(false);
    });
});

describe('pararVoz', () => {
    it('no meio da fila: emite parada, sem fim, e NAO coloca azure em back-off', async () => {
        const pend = [];
        const f = vi.fn((url, init) => new Promise((resolve, reject) => {
            pend.push(resolve);
            init.signal?.addEventListener('abort', () => reject(Object.assign(new Error('abort'), { name: 'AbortError' })));
        }));
        vi.stubGlobal('fetch', f);
        mod.falar(LONGAS);
        await vi.waitFor(() => expect(f).toHaveBeenCalledTimes(2));
        mod.pararVoz();
        await new Promise(r => setTimeout(r, 50));
        expect(eventos).toContain('parada');
        expect(eventos).not.toContain('fim');
        expect(mod.estaFalando()).toBe(false);
        expect(mod.ordemDasVozes()).toEqual(['azure', 'neural']);
        expect(mod.erroVozNeural()).toBe('');
        expect(f).toHaveBeenCalledTimes(2); // os que estavam na espera nao saem depois do stop
        // vagas liberadas: nova fala pede normalmente
        const g = vi.fn(async () => respWav());
        vi.stubGlobal('fetch', g);
        eventos.length = 0;
        mod.falar('Nova.'); await esperarFim();
        expect(g).toHaveBeenCalledTimes(1);
        expect(tocados).toHaveLength(1);
    });
    it('pararVoz com 429 chegando depois nao pausa azure', async () => {
        let liberar;
        const f = vi.fn(() => new Promise((r) => { liberar = () => r(respErro(429)); }));
        vi.stubGlobal('fetch', f);
        mod.falar('Oi.');
        await vi.waitFor(() => expect(f).toHaveBeenCalled());
        mod.pararVoz();
        liberar();
        await new Promise(r => setTimeout(r, 30));
        expect(mod.ordemDasVozes()).toContain('azure');
        expect(mod.erroVozNeural()).toBe('');
    });
});

describe('prazo do pedido', () => {
    it('fetch que nunca responde: cai no navegador depois do prazo (15 s)', async () => {
        vi.useFakeTimers();
        creds({ chaveGemini: '' });
        vi.stubGlobal('fetch', vi.fn(() => new Promise(() => {})));
        mod.falar('Oi.');
        await vi.advanceTimersByTimeAsync(16000);
        await vi.advanceTimersByTimeAsync(10);
        expect(falas).toEqual(['Oi.']);
        expect(mod.erroVozNeural()).toMatch(/demorou/);
    });
});

describe('testarVozAzure', () => {
    it('sucesso toca e limpa o erro/descanso', async () => {
        vi.stubGlobal('fetch', vi.fn(async () => respErro(401)));
        mod.falar('Oi.'); await esperarFim();
        expect(mod.erroVozNeural()).toMatch(/Microsoft/);
        const f = vi.fn(async () => respWav());
        vi.stubGlobal('fetch', f);
        const r = await mod.testarVozAzure({ chave: ' K ', regiao: 'Brazil South', voz: 'pt-BR-ElzaNeural' });
        expect(r).toEqual({ ok: true });
        expect(f.mock.calls[0][0]).toBe('https://brazilsouth.tts.speech.microsoft.com/cognitiveservices/v1');
        expect(f.mock.calls[0][1].headers['Ocp-Apim-Subscription-Key']).toBe('K');
        expect(f.mock.calls[0][1].body).toContain('pt-BR-ElzaNeural');
        expect(tocados).toHaveLength(1);
        expect(mod.erroVozNeural()).not.toMatch(/Microsoft/);
        expect(mod.ordemDasVozes()).toContain('azure');
    });
    it('sem chave / regiao invalida / sem AudioContext nao chamam fetch', async () => {
        const f = vi.fn(); vi.stubGlobal('fetch', f);
        expect(await mod.testarVozAzure({ chave: '  ', regiao: 'eastus' })).toEqual({ ok: false, erro: expect.stringMatching(/chave/i) });
        expect(await mod.testarVozAzure({ chave: 'K', regiao: '!!' })).toEqual({ ok: false, erro: expect.stringMatching(/Região inválida/) });
        expect(await mod.testarVozAzure()).toMatchObject({ ok: false });
        delete window.AudioContext;
        expect(await mod.testarVozAzure({ chave: 'K', regiao: 'eastus' })).toMatchObject({ ok: false, erro: expect.stringMatching(/áudio/) });
        expect(f).not.toHaveBeenCalled();
    });
    it.each([[401, /chave ou a região/], [403, /acesso negado/], [429, /muitos pedidos/], [404, /região não encontrada/], [400, /recusado/]])('HTTP %s', async (st, re) => {
        vi.stubGlobal('fetch', vi.fn(async () => respErro(st)));
        const r = await mod.testarVozAzure({ chave: 'K', regiao: 'eastus' });
        expect(r.ok).toBe(false);
        expect(r.erro).toMatch(re);
    });
    it('resposta nao-WAV', async () => {
        vi.stubGlobal('fetch', vi.fn(async () => respBytes([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13])));
        expect(await mod.testarVozAzure({ chave: 'K', regiao: 'eastus' })).toEqual({ ok: false, erro: 'O Azure respondeu sem áudio.' });
    });
    it('rede caiu', async () => {
        vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('x'); }));
        expect((await mod.testarVozAzure({ chave: 'K', regiao: 'eastus' })).erro).toMatch(/Sem conexão/);
    });
    it('abort -> demorou demais', async () => {
        vi.stubGlobal('fetch', vi.fn(async () => { throw Object.assign(new Error('a'), { name: 'AbortError' }); }));
        expect((await mod.testarVozAzure({ chave: 'K', regiao: 'eastus' })).erro).toMatch(/demorou/);
    });
    it('contexto bloqueado: ok false com dica de clique', async () => {
        const Antigo = window.AudioContext;
        window.AudioContext = function () { const c = new Antigo(); c.state = 'suspended'; c.resume = async () => {}; return c; };
        vi.stubGlobal('fetch', vi.fn(async () => respWav()));
        const r = await mod.testarVozAzure({ chave: 'K', regiao: 'eastus' });
        expect(r.ok).toBe(false);
        expect(r.erro).toMatch(/Clique/);
    });
});
