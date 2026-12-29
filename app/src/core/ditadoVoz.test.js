import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
    ehAppDesktop, modoDoDitado, ditadoGeminiLembrado, lembrarDitadoGemini, CHAVE_DITADO_GEMINI,
    nivelDoTrecho, avancarDetector, juntarTrechos, reamostrar, wavDeAmostras, base64DeBytes, limparTranscricao,
    TAXA_DITADO, SILENCIO_PARA_PARAR, ESPERA_SEM_FALA, MAX_SEGUNDOS_DITADO,
} from './ditadoVoz';

const txt = (v, pos, n) => Array.from({ length: n }, (_, i) => String.fromCharCode(v.getUint8(pos + i))).join('');

describe('ehAppDesktop', () => {
    it('detecta Electron', () => {
        expect(ehAppDesktop('Mozilla/5.0 Foo/1.0 Electron/30.0.0 Safari/537')).toBe(true);
        expect(ehAppDesktop('mozilla electron')).toBe(true);
    });
    it('navegador comum, vazio e invalido: false', () => {
        expect(ehAppDesktop('Mozilla/5.0 Chrome/120 Safari/537')).toBe(false);
        expect(ehAppDesktop('')).toBe(false);
        expect(ehAppDesktop(undefined)).toBe(false);
        expect(ehAppDesktop(null)).toBe(false);
    });
});

describe('modoDoDitado', () => {
    const base = { temReconhecimento: false, temGravacao: false, iaConfigurada: false, desktop: false, falhouAntes: false };
    const m = (o) => modoDoDitado({ ...base, ...o });
    it('navegador com reconhecimento, sem falha: navegador', () => {
        expect(m({ temReconhecimento: true })).toBe('navegador');
        expect(m({ temReconhecimento: true, temGravacao: true, iaConfigurada: true })).toBe('navegador');
    });
    it('desktop com gravacao e IA: gemini', () => {
        expect(m({ temReconhecimento: true, desktop: true, temGravacao: true, iaConfigurada: true })).toBe('gemini');
    });
    it('falhou antes com gravacao e IA: gemini', () => {
        expect(m({ temReconhecimento: true, falhouAntes: true, temGravacao: true, iaConfigurada: true })).toBe('gemini');
    });
    it('desktop sem IA configurada: cai no navegador se existir', () => {
        expect(m({ temReconhecimento: true, desktop: true, temGravacao: true })).toBe('navegador');
    });
    it('desktop sem gravacao: navegador', () => {
        expect(m({ temReconhecimento: true, desktop: true, iaConfigurada: true })).toBe('navegador');
    });
    it('sem reconhecimento: gemini se puder, senao null', () => {
        expect(m({ temGravacao: true, iaConfigurada: true })).toBe('gemini');
        expect(m({ temGravacao: true })).toBeNull();
        expect(m({ iaConfigurada: true })).toBeNull();
        expect(m({})).toBeNull();
    });
});

describe('sessionStorage lembrado', () => {
    beforeEach(() => sessionStorage.clear());
    afterEach(() => vi.restoreAllMocks());
    it('false por padrao, true depois de lembrar', () => {
        expect(ditadoGeminiLembrado()).toBe(false);
        lembrarDitadoGemini();
        expect(sessionStorage.getItem(CHAVE_DITADO_GEMINI)).toBe('1');
        expect(ditadoGeminiLembrado()).toBe(true);
    });
    it('sessionStorage lancando nao quebra', () => {
        vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('x'); });
        vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('x'); });
        expect(ditadoGeminiLembrado()).toBe(false);
        expect(() => lembrarDitadoGemini()).not.toThrow();
    });
});

describe('nivelDoTrecho', () => {
    it('vazio/nulo = 0', () => {
        expect(nivelDoTrecho(new Float32Array(0))).toBe(0);
        expect(nivelDoTrecho(null)).toBe(0);
    });
    it('RMS correto', () => {
        expect(nivelDoTrecho(new Float32Array([0.5, -0.5, 0.5, -0.5]))).toBeCloseTo(0.5, 6);
        expect(nivelDoTrecho(new Float32Array(10))).toBe(0);
        expect(nivelDoTrecho([1, 0])).toBeCloseTo(Math.sqrt(0.5), 6);
    });
});

describe('avancarDetector', () => {
    it('estado inicial sem fala e cedo: nao para', () => {
        const e = avancarDetector(null, 0, 100);
        expect(e).toMatchObject({ falou: false, ultimaFala: 0, parar: null });
    });
    it('voz marca falou e ultimaFala', () => {
        const e = avancarDetector(null, 0.1, 500);
        expect(e.falou).toBe(true); expect(e.ultimaFala).toBe(500); expect(e.parar).toBeNull();
    });
    it('silencio apos fala: para so apos o tempo', () => {
        let e = avancarDetector(null, 0.1, 500);
        e = avancarDetector(e, 0, 500 + SILENCIO_PARA_PARAR - 1);
        expect(e.parar).toBeNull();
        e = avancarDetector(e, 0, 500 + SILENCIO_PARA_PARAR);
        expect(e.parar).toBe('silencio');
    });
    it('voz renova o relogio do silencio', () => {
        let e = avancarDetector(null, 0.1, 500);
        e = avancarDetector(e, 0.1, 1500);
        e = avancarDetector(e, 0, 1500 + SILENCIO_PARA_PARAR - 1);
        expect(e.parar).toBeNull();
    });
    it('sem fala: desiste em ESPERA_SEM_FALA', () => {
        let e = avancarDetector(null, 0.001, ESPERA_SEM_FALA - 1);
        expect(e.parar).toBeNull();
        e = avancarDetector(e, 0.001, ESPERA_SEM_FALA);
        expect(e.parar).toBe('sem-fala');
    });
    it('limite vence', () => {
        let e = avancarDetector(null, 0.5, 1000);
        e = avancarDetector(e, 0.5, MAX_SEGUNDOS_DITADO * 1000);
        expect(e.parar).toBe('limite');
    });
    it('limite mesmo sem fala', () => {
        expect(avancarDetector(null, 0, MAX_SEGUNDOS_DITADO * 1000).parar).toBe('limite');
    });
    it('depois de parar o estado nao muda', () => {
        const e = avancarDetector({ falou: true, ultimaFala: 1, parar: 'silencio' }, 0.9, 99999);
        expect(e.parar).toBe('silencio'); expect(e.ultimaFala).toBe(1);
    });
    it('cfg customizada e limiar exato', () => {
        const e = avancarDetector(null, 0.5, 10, { nivelDeFala: 0.5 });
        expect(e.falou).toBe(true);
        const f = avancarDetector({ falou: true, ultimaFala: 0 }, 0, 100, { silencioParaParar: 100 });
        expect(f.parar).toBe('silencio');
        expect(avancarDetector(null, 0, 2000, { maxSegundos: 1 }).parar).toBe('limite');
    });
    it('nao muta o estado recebido', () => {
        const antes = { falou: false, ultimaFala: 0, parar: null };
        avancarDetector(antes, 0.9, 10);
        expect(antes.falou).toBe(false);
    });
});

describe('juntarTrechos', () => {
    it('concatena', () => {
        const r = juntarTrechos([new Float32Array([1, 2]), new Float32Array([3])]);
        expect(Array.from(r)).toEqual([1, 2, 3]);
    });
    it('entradas invalidas', () => {
        expect(juntarTrechos([]).length).toBe(0);
        expect(juntarTrechos(null).length).toBe(0);
        expect(Array.from(juntarTrechos([null, new Float32Array([4])]))).toEqual([4]);
    });
});

describe('reamostrar', () => {
    it('48k -> 16k tem 1/3 do tamanho', () => {
        const r = reamostrar(new Float32Array(48000).fill(0.3), 48000, 16000);
        expect(r.length).toBe(16000);
        expect(r[100]).toBeCloseTo(0.3, 5);
    });
    it('taxa igual devolve o mesmo array', () => {
        const a = new Float32Array([1, 2, 3]);
        expect(reamostrar(a, 16000, 16000)).toBe(a);
    });
    it('interpola linearmente', () => {
        const r = reamostrar(new Float32Array([0, 1, 2, 3]), 4, 2);
        expect(Array.from(r)).toEqual([0, 2]);
    });
    it('vazio / taxa invalida', () => {
        expect(reamostrar(new Float32Array(0), 48000).length).toBe(0);
        expect(reamostrar(null, 48000).length).toBe(0);
        const a = new Float32Array([1]);
        expect(reamostrar(a, 0)).toBe(a);
    });
    it('taxa menor que a destino (upsample) funciona e nao passa do fim', () => {
        const r = reamostrar(new Float32Array([0, 1]), 8000, 16000);
        expect(r.length).toBe(4);
        r.forEach(v => expect(Number.isFinite(v)).toBe(true));
    });
    it('trecho curtinho gera ao menos 1 amostra', () => {
        expect(reamostrar(new Float32Array([0.5, 0.5]), 48000, 16000).length).toBe(1);
    });
});

describe('wavDeAmostras', () => {
    it('cabecalho RIFF/WAVE/fmt/data correto', () => {
        const n = 100;
        const w = wavDeAmostras(new Float32Array(n), 16000);
        const v = new DataView(w.buffer);
        expect(w.length).toBe(44 + n * 2);
        expect(txt(v, 0, 4)).toBe('RIFF');
        expect(v.getUint32(4, true)).toBe(36 + n * 2);
        expect(txt(v, 8, 4)).toBe('WAVE');
        expect(txt(v, 12, 4)).toBe('fmt ');
        expect(v.getUint32(16, true)).toBe(16);
        expect(v.getUint16(20, true)).toBe(1);
        expect(v.getUint16(22, true)).toBe(1);
        expect(v.getUint32(24, true)).toBe(16000);
        expect(v.getUint32(28, true)).toBe(32000);
        expect(v.getUint16(32, true)).toBe(2);
        expect(v.getUint16(34, true)).toBe(16);
        expect(txt(v, 36, 4)).toBe('data');
        expect(v.getUint32(40, true)).toBe(n * 2);
    });
    it('taxa customizada', () => {
        const v = new DataView(wavDeAmostras(new Float32Array(1), 8000).buffer);
        expect(v.getUint32(24, true)).toBe(8000);
        expect(v.getUint32(28, true)).toBe(16000);
    });
    it('clamp e conversao das amostras', () => {
        const w = wavDeAmostras(new Float32Array([2, -2, 1, -1, 0, 0.5, NaN]));
        const v = new DataView(w.buffer);
        const s = (i) => v.getInt16(44 + i * 2, true);
        expect(s(0)).toBe(32767);
        expect(s(1)).toBe(-32768);
        expect(s(2)).toBe(32767);
        expect(s(3)).toBe(-32768);
        expect(s(4)).toBe(0);
        expect(s(5)).toBe(16383);
        expect(s(6)).toBe(0);
    });
    it('vazio: so cabecalho com data=0', () => {
        const w = wavDeAmostras(new Float32Array(0));
        expect(w.length).toBe(44);
        expect(new DataView(w.buffer).getUint32(40, true)).toBe(0);
        expect(wavDeAmostras(null).length).toBe(44);
    });
});

describe('base64DeBytes', () => {
    it('round-trip via atob', () => {
        const bytes = new Uint8Array(256).map((_, i) => i);
        const bin = atob(base64DeBytes(bytes));
        expect(bin.length).toBe(256);
        for (let i = 0; i < 256; i++) expect(bin.charCodeAt(i)).toBe(i);
    });
    it('buffers grandes (mais de um passo de 0x8000)', () => {
        const bytes = new Uint8Array(100000).map((_, i) => i % 251);
        const bin = atob(base64DeBytes(bytes));
        expect(bin.length).toBe(100000);
        expect(bin.charCodeAt(99999)).toBe(99999 % 251);
    });
    it('vazio', () => { expect(base64DeBytes(new Uint8Array(0))).toBe(''); });
    it('wav inteiro comeca com RIFF em base64', () => {
        expect(base64DeBytes(wavDeAmostras(new Float32Array(10)))).toMatch(/^UklGR/);
    });
});

describe('limparTranscricao', () => {
    it('tira espacos e aspas', () => {
        expect(limparTranscricao('  "quem é o Natsu"  ')).toBe('quem é o Natsu');
        expect(limparTranscricao('“oi”')).toBe('oi');
        expect(limparTranscricao("'oi'")).toBe('oi');
    });
    it('vazios e marcadores', () => {
        expect(limparTranscricao('')).toBe('');
        expect(limparTranscricao(null)).toBe('');
        expect(limparTranscricao(undefined)).toBe('');
        expect(limparTranscricao('   ')).toBe('');
        expect(limparTranscricao('""')).toBe('');
        expect(limparTranscricao('(vazio)')).toBe('');
        expect(limparTranscricao('Vazio.')).toBe('');
        expect(limparTranscricao('sem fala')).toBe('');
        expect(limparTranscricao('(Nenhuma fala)')).toBe('');
    });
    it('frase que contem "vazio" e preservada', () => {
        expect(limparTranscricao('o copo está vazio')).toBe('o copo está vazio');
    });
    it('TAXA_DITADO e 16000', () => { expect(TAXA_DITADO).toBe(16000); });
});
