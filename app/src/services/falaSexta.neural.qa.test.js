import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// Áudio de teste: WAV mono 24 kHz com N amostras (N identifica o trecho).
function wavB64(n) {
    const le32 = (v) => [v & 255, (v >> 8) & 255, (v >> 16) & 255, (v >>> 24) & 255];
    const dados = [];
    for (let i = 0; i < n; i++) dados.push(0x00, 0x20);
    const bytes = [0x52, 0x49, 0x46, 0x46, ...le32(36 + dados.length), 0x57, 0x41, 0x56, 0x45, 0x66, 0x6d, 0x74, 0x20, ...le32(16),
        1, 0, 1, 0, ...le32(24000), ...le32(48000), 2, 0, 16, 0, 0x64, 0x61, 0x74, 0x61, ...le32(dados.length), ...dados];
    return btoa(String.fromCharCode(...bytes));
}
const respAudio = (n) => ({ ok: true, status: 200, json: async () => ({ steps: [{ type: 'model_output', content: [{ type: 'audio', data: wavB64(n), mime_type: 'audio/wav' }] }] }) });
const respErro = (status, msg = 'x') => ({ ok: false, status, json: async () => ({ error: { message: msg } }) });

let tocados;   // { amostras, parado }
let falas;     // textos enviados ao speechSynthesis
let ctxEstado;
let resumeImpl;
let mod;
let eventos;

function instalarAudio() {
    tocados = [];
    window.AudioContext = function () {
        this.state = ctxEstado;
        this.destination = {};
        this.resume = () => resumeImpl(this);
        this.createBuffer = (c, len, taxa) => ({ len, taxa, getChannelData: () => ({ set: () => {} }) });
        this.createGain = () => ({ gain: { value: 1 }, connect: () => {} });
        this.createBufferSource = () => {
            const f = {
                connect: () => {}, buffer: null, parado: false,
                start() { tocados.push(f); setTimeout(() => { if (!f.parado) f.onended?.(); }, 0); },
                stop() { f.parado = true; },
            };
            return f;
        };
    };
}
function instalarSintese() {
    falas = [];
    window.speechSynthesis = {
        speak: vi.fn((u) => { falas.push(u.text); setTimeout(() => u.onend?.(), 0); }),
        cancel: vi.fn(), getVoices: () => [],
    };
    window.SpeechSynthesisUtterance = function (t) { this.text = t; };
}
const configurar = (cfg = { vozSexta: 'neural' }, chave = 'CHAVE') => {
    localStorage.setItem('rpg_config', JSON.stringify(cfg));
    mod.__store.setState({ sextaFeiraConfig: { chaveGemini: chave } });
};
const carregar = async () => {
    vi.resetModules();
    mod = await import('./falaSexta.js');
    mod.__store = (await import('../stores/useStore')).default;
    const meus = [];
    eventos = meus;
    mod.assinarFimDaFala((e) => meus.push(e)); // cada instância do módulo grava no seu próprio array
};

beforeEach(async () => {
    localStorage.clear();
    ctxEstado = 'running';
    resumeImpl = async (c) => { c.state = 'running'; };
    instalarAudio();
    instalarSintese();
    await carregar();
    configurar();
});
afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    delete window.AudioContext; delete window.speechSynthesis; delete window.SpeechSynthesisUtterance;
});

const esperarFim = () => vi.waitFor(() => expect(eventos).toContain('fim'), { timeout: 3000 });

describe('voz neural - caminho feliz', () => {
    it('podeVozNeural e temVoz verdadeiros com config + chave + AudioContext', () => {
        expect(mod.podeVozNeural()).toBe(true);
        expect(mod.temVoz()).toBe(true);
    });
    it('temVoz é true só com neural, mesmo sem speechSynthesis', () => {
        delete window.speechSynthesis;
        expect(mod.temVoz()).toBe(true);
    });
    it('pede o áudio (POST, chave no header, voz e estilo) e toca; não usa a voz do navegador', async () => {
        const f = vi.fn(async () => respAudio(100));
        vi.stubGlobal('fetch', f);
        localStorage.setItem('rpg_config', JSON.stringify({ vozSexta: 'neural', vozNeuralNome: 'Kore' }));
        expect(mod.falar('Olá mundo.')).toBe(true);
        await esperarFim();
        expect(f).toHaveBeenCalledTimes(1);
        const [url, init] = f.mock.calls[0];
        expect(url).toMatch(/interactions$/);
        expect(init.method).toBe('POST');
        expect(init.headers['x-goog-api-key']).toBe('CHAVE');
        const b = JSON.parse(init.body);
        expect(b.generation_config.speech_config[0].voice).toBe('Kore');
        expect(b.input[0].content[0].text).toBe('Olá mundo.');
        expect(tocados).toHaveLength(1);
        expect(falas).toEqual([]);
        expect(eventos).toEqual(['inicio', 'fim']);
        expect(mod.estaFalando()).toBe(false);
    });
    it('vários trechos: pedidos em paralelo e tocados NA ORDEM mesmo se o 2º chegar antes', async () => {
        let liberar1;
        const f = vi.fn((url, init) => {
            const txt = JSON.parse(init.body).input[0].content[0].text;
            if (txt === 'Primeira.') return new Promise((r) => { liberar1 = () => r(respAudio(111)); });
            return Promise.resolve(respAudio(222));
        });
        vi.stubGlobal('fetch', f);
        mod.falar('Primeira. Segunda. Terceira.');
        await vi.waitFor(() => expect(f).toHaveBeenCalledTimes(2)); // 1ª sozinha + (2ª+3ª) juntas, sem esperar a 1ª
        expect(JSON.parse(f.mock.calls[1][1].body).input[0].content[0].text).toBe('Segunda. Terceira.');
        await new Promise(r => setTimeout(r, 30));
        expect(tocados).toHaveLength(0); // 2º já chegou, mas espera o 1º
        liberar1();
        await esperarFim();
        expect(tocados).toHaveLength(2);
        expect(eventos.filter(e => e === 'fim')).toHaveLength(1);
        expect(eventos[0]).toBe('inicio');
    });
    it('usa a velocidade nas configurações no estilo', async () => {
        const f = vi.fn(async () => respAudio(10));
        vi.stubGlobal('fetch', f);
        localStorage.setItem('rpg_config', JSON.stringify({ vozSexta: 'neural', velocidadeSexta: 80 }));
        mod.falar('Oi.');
        await esperarFim();
        expect(JSON.parse(f.mock.calls[0][1].body).input[0].content[0].annotations[0].style).toMatch(/calmo/);
    });
    it('comecarFalaGradual usa o mesmo caminho neural e termina com um só "fim"', async () => {
        const f = vi.fn(async () => respAudio(50));
        vi.stubGlobal('fetch', f);
        const g = mod.comecarFalaGradual();
        g.acrescentar('Uma frase pronta. Outra pen');
        g.terminar('Uma frase pronta. Outra pensando.');
        await esperarFim();
        expect(falas).toEqual([]);
        expect(tocados.length).toBeGreaterThanOrEqual(2);
        expect(eventos.filter(e => e === 'fim')).toHaveLength(1);
    });
});

describe('voz neural - falhas e fallback', () => {
    it('resposta de erro: trecho sai na voz do navegador, avisa fim e entra em back-off', async () => {
        const f = vi.fn(async () => respErro(429, 'cota'));
        vi.stubGlobal('fetch', f);
        mod.falar('Oi.');
        await esperarFim();
        expect(falas).toEqual(['Oi.']);
        expect(tocados).toHaveLength(0);
        expect(mod.podeVozNeural()).toBe(false);
        expect(mod.erroVozNeural()).toMatch(/429.*cota/);
        expect(mod.temVoz()).toBe(true); // speechSynthesis ainda existe
        // próxima fala: caminho do navegador, sem novo fetch
        eventos.length = 0;
        mod.falar('De novo.');
        await esperarFim();
        expect(f).toHaveBeenCalledTimes(1);
        expect(falas).toEqual(['Oi.', 'De novo.']);
    });
    it('back-off acaba depois do tempo (429 = 60 s)', async () => {
        vi.useFakeTimers();
        vi.stubGlobal('fetch', vi.fn(async () => respErro(429)));
        mod.falar('Oi.');
        await vi.advanceTimersByTimeAsync(50);
        expect(mod.podeVozNeural()).toBe(false);
        await vi.advanceTimersByTimeAsync(59000);
        expect(mod.podeVozNeural()).toBe(false);
        await vi.advanceTimersByTimeAsync(2000);
        expect(mod.podeVozNeural()).toBe(true);
    });
    it('sem áudio na resposta (JSON vazio) cai no navegador e faz back-off', async () => {
        vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ steps: [] }) })));
        mod.falar('Oi.');
        await esperarFim();
        expect(falas).toEqual(['Oi.']);
        expect(mod.podeVozNeural()).toBe(false);
        expect(mod.erroVozNeural()).toMatch(/sem áudio/);
    });
    it('fetch que lança (rede) cai no navegador', async () => {
        vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('Failed to fetch'); }));
        mod.falar('Oi.');
        await esperarFim();
        expect(falas).toEqual(['Oi.']);
        expect(mod.erroVozNeural()).toMatch(/Sem conexão/);
    });
    it('falha só no 1º trecho: 1º no navegador, 2º continua neural, ordem preservada', async () => {
        const ordem = [];
        vi.stubGlobal('fetch', vi.fn(async (u, init) => {
            const t = JSON.parse(init.body).input[0].content[0].text;
            return t === 'Um.' ? respErro(500) : respAudio(77);
        }));
        window.speechSynthesis.speak.mockImplementation((u) => { ordem.push(`nav:${u.text}`); falas.push(u.text); setTimeout(() => u.onend?.(), 0); });
        mod.falar('Um. Dois. Tres.');
        await esperarFim();
        expect(falas).toEqual(['Um.']);
        expect(tocados).toHaveLength(1); // "Dois. Tres." já tinha sido pedido em paralelo
        expect(eventos.filter(e => e === 'fim')).toHaveLength(1);
    });
    it('sem speechSynthesis e com falha: não trava, ainda avisa fim', async () => {
        delete window.speechSynthesis;
        vi.stubGlobal('fetch', vi.fn(async () => respErro(500)));
        mod.falar('Oi.');
        await esperarFim();
        expect(mod.estaFalando()).toBe(false);
    });
});

describe('voz neural - fetch que nunca responde (timeout de 15 s)', () => {
    it('fetch que respeita o abort: após 15 s o trecho sai no navegador e a fila termina com "fim"', async () => {
        vi.useFakeTimers();
        const f = vi.fn((u, init) => new Promise((_, rej) => {
            init.signal?.addEventListener('abort', () => rej(Object.assign(new Error('abortado'), { name: 'AbortError' })));
        }));
        vi.stubGlobal('fetch', f);
        mod.falar('Fala travada.');
        await vi.advanceTimersByTimeAsync(14000);
        expect(eventos).not.toContain('fim');
        expect(falas).toEqual([]);
        await vi.advanceTimersByTimeAsync(1500);
        await vi.advanceTimersByTimeAsync(50);
        expect(falas).toEqual(['Fala travada.']);
        expect(eventos).toContain('fim');
        expect(mod.estaFalando()).toBe(false);
        expect(mod.podeVozNeural()).toBe(false);
        expect(mod.erroVozNeural()).toMatch(/demorou demais/);
    });
    it('fetch que NUNCA resolve nem respeita o sinal (promessa eterna): a fila ainda termina com "fim" via navegador', async () => {
        vi.useFakeTimers();
        vi.stubGlobal('fetch', vi.fn(() => new Promise(() => {})));
        mod.falar('Uma. Duas.');
        await vi.advanceTimersByTimeAsync(16000);
        await vi.advanceTimersByTimeAsync(100);
        expect(eventos).toContain('fim');
        expect(falas.join(' ')).toContain('Uma.');
        expect(mod.estaFalando()).toBe(false);
    });
});

describe('voz neural - AudioContext', () => {
    it('contexto suspenso que não retoma em 2 s => voz do navegador', async () => {
        vi.useFakeTimers();
        ctxEstado = 'suspended';
        resumeImpl = () => new Promise(() => {});
        vi.stubGlobal('fetch', vi.fn(async () => respAudio(40)));
        mod.falar('Oi.');
        await vi.advanceTimersByTimeAsync(1500);
        expect(falas).toEqual([]);
        await vi.advanceTimersByTimeAsync(700);
        await vi.advanceTimersByTimeAsync(50);
        expect(tocados).toHaveLength(0);
        expect(falas).toEqual(['Oi.']);
        expect(eventos).toContain('fim');
    });
    it('contexto suspenso que retoma toca normalmente', async () => {
        ctxEstado = 'suspended';
        resumeImpl = async (c) => { c.state = 'running'; };
        vi.stubGlobal('fetch', vi.fn(async () => respAudio(40)));
        mod.falar('Oi.');
        await esperarFim();
        expect(tocados).toHaveLength(1);
        expect(falas).toEqual([]);
    });
    it('resume que rejeita => navegador', async () => {
        ctxEstado = 'suspended';
        resumeImpl = async () => { throw new Error('bloqueado'); };
        vi.stubGlobal('fetch', vi.fn(async () => respAudio(40)));
        mod.falar('Oi.');
        await esperarFim();
        expect(falas).toEqual(['Oi.']);
    });
    it('sem AudioContext => podeVozNeural false e caminho antigo do navegador (sem fetch)', async () => {
        delete window.AudioContext;
        const f = vi.fn();
        vi.stubGlobal('fetch', f);
        expect(mod.podeVozNeural()).toBe(false);
        mod.falar('Oi.');
        expect(window.speechSynthesis.speak).toHaveBeenCalledTimes(1);
        expect(f).not.toHaveBeenCalled();
    });
});

describe('voz neural - pararVoz', () => {
    it('no meio da fila: aborta fetches, cala o trecho, avisa "parada" e nunca "fim"; sem back-off', async () => {
        const sinais = [];
        vi.stubGlobal('fetch', vi.fn((u, init) => { sinais.push(init.signal); return new Promise((_, rej) => init.signal.addEventListener('abort', () => rej(Object.assign(new Error('a'), { name: 'AbortError' })))); }));
        mod.falar('Um. Dois. Tres.');
        await vi.waitFor(() => expect(sinais).toHaveLength(2));
        expect(mod.estaFalando()).toBe(true);
        mod.pararVoz();
        expect(sinais.every(s => s.aborted)).toBe(true);
        expect(mod.estaFalando()).toBe(false);
        await new Promise(r => setTimeout(r, 50));
        expect(eventos).toEqual(['inicio', 'parada']);
        expect(falas).toEqual([]);
        expect(mod.podeVozNeural()).toBe(true);
        expect(mod.erroVozNeural()).toBe('');
    });
    it('durante a reprodução: para a fonte atual', async () => {
        vi.useFakeTimers();
        vi.stubGlobal('fetch', vi.fn(async () => respAudio(2000)));
        // fonte que nunca termina sozinha (o "ended" só vem do limite de segurança)
        window.AudioContext.prototype = {};
        const base = window.AudioContext;
        window.AudioContext = function () {
            base.call(this);
            const criar = this.createBufferSource;
            this.createBufferSource = () => { const s = criar(); s.start = () => { tocados.push(s); }; return s; };
        };
        mod.falar('Fala longa.');
        await vi.advanceTimersByTimeAsync(100);
        expect(tocados).toHaveLength(1);
        mod.pararVoz();
        expect(tocados[0].parado).toBe(true);
        await vi.advanceTimersByTimeAsync(10000);
        expect(eventos).toEqual(['inicio', 'parada']);
        expect(falas).toEqual([]);
    });
    it('erro de uma fala antiga não gera back-off', async () => {
        let liberar;
        vi.stubGlobal('fetch', vi.fn(() => new Promise((r) => { liberar = () => r(respErro(500)); })));
        mod.falar('Oi.');
        await vi.waitFor(() => expect(liberar).toBeTypeOf('function'));
        mod.pararVoz();
        liberar();
        await new Promise(r => setTimeout(r, 30));
        expect(mod.podeVozNeural()).toBe(true);
        expect(mod.erroVozNeural()).toBe('');
        expect(falas).toEqual([]);
        expect(eventos).not.toContain('fim');
    });
    it('uma fala nova depois de parar funciona (nova geração)', async () => {
        vi.stubGlobal('fetch', vi.fn(async () => respAudio(30)));
        mod.falar('Antiga.');
        mod.pararVoz();
        eventos.length = 0;
        mod.falar('Nova.');
        await esperarFim();
        expect(tocados).toHaveLength(1);
        expect(eventos).toEqual(['inicio', 'fim']);
    });
    it('pararVoz sem nada falando não avisa nada', () => {
        mod.pararVoz();
        expect(eventos).toEqual([]);
    });
});

describe('voz do navegador (comportamento antigo)', () => {
    it("vozSexta 'navegador' nunca chama fetch nem cria áudio", async () => {
        configurar({ vozSexta: 'navegador' });
        const f = vi.fn();
        vi.stubGlobal('fetch', f);
        expect(mod.podeVozNeural()).toBe(false);
        mod.falar('Um. Dois.');
        expect(window.speechSynthesis.speak).toHaveBeenCalledTimes(2);
        expect(falas).toEqual(['Um.', 'Dois.']);
        await esperarFim();
        const g = mod.comecarFalaGradual();
        g.acrescentar('Frase. Outra. ');
        g.terminar('Frase. Outra. Fim.');
        await vi.waitFor(() => expect(eventos.filter(e => e === 'fim').length).toBe(2));
        expect(f).not.toHaveBeenCalled();
        expect(tocados).toHaveLength(0);
    });
    it('sem chave do Gemini também usa só o navegador', async () => {
        configurar({ vozSexta: 'neural' }, '   ');
        const f = vi.fn();
        vi.stubGlobal('fetch', f);
        expect(mod.podeVozNeural()).toBe(false);
        mod.falar('Oi.');
        expect(falas).toEqual(['Oi.']);
        await esperarFim();
        expect(f).not.toHaveBeenCalled();
    });
    it('sem nenhum recurso de voz: falar devolve false e avisa fim', () => {
        configurar({ vozSexta: 'navegador' });
        delete window.speechSynthesis;
        expect(mod.temVoz()).toBe(false);
        expect(mod.falar('Oi.')).toBe(false);
        expect(eventos).toContain('fim');
    });
});
