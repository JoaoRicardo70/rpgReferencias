import { describe, it, expect } from 'vitest';
import {
    estiloDaVoz, montarPedidoVoz, extrairAudio, agruparFrases, base64ParaBytes, ehWav, taxaDoMime,
    pcmParaAmostras, lerWav, decodificarAudio, pausaDepoisDoErro, IDS_VOZES_NEURAIS, MODELO_VOZ_NEURAL, VOZ_NEURAL_PADRAO, TAXA_PADRAO,
} from './vozNeural';

const b64 = (bytes) => btoa(String.fromCharCode(...bytes));
function wav({ canais = 1, taxa = 24000, bits = 16, amostras = [0, 16384, -16384], tamData = null, extra = false }) {
    const dados = [];
    amostras.forEach(v => { const u = v & 0xffff; dados.push(u & 255, u >> 8); });
    const le32 = (n) => [n & 255, (n >> 8) & 255, (n >> 16) & 255, (n >>> 24) & 255];
    const le16 = (n) => [n & 255, (n >> 8) & 255];
    const fmt = [...le16(1), ...le16(canais), ...le32(taxa), ...le32(taxa * canais * 2), ...le16(canais * 2), ...le16(bits)];
    const out = [0x52, 0x49, 0x46, 0x46, ...le32(0), 0x57, 0x41, 0x56, 0x45, 0x66, 0x6d, 0x74, 0x20, ...le32(16), ...fmt];
    if (extra) out.push(0x4c, 0x49, 0x53, 0x54, ...le32(3), 1, 2, 3, 0); // chunk com tamanho ímpar (+ pad)
    out.push(0x64, 0x61, 0x74, 0x61, ...le32(tamData === null ? dados.length : tamData), ...dados);
    return new Uint8Array(out);
}

describe('estiloDaVoz', () => {
    it('muda o ritmo conforme a velocidade', () => {
        expect(estiloDaVoz(0.8)).toMatch(/Ritmo calmo/);
        expect(estiloDaVoz(1)).toMatch(/Ritmo natural/);
        expect(estiloDaVoz(1.2)).toMatch(/Ritmo ágil/);
        expect(estiloDaVoz(2)).toMatch(/Ritmo bem rápido/);
    });
    it('velocidade inválida/0 cai em 1 (natural); sem argumento usa 1.2', () => {
        expect(estiloDaVoz('x')).toMatch(/natural/);
        expect(estiloDaVoz(0)).toMatch(/natural/);
        expect(estiloDaVoz()).toMatch(/ágil/);
        expect(estiloDaVoz()).toMatch(/Português do Brasil/);
    });
});

describe('montarPedidoVoz', () => {
    it('monta o corpo da Interactions API', () => {
        const p = montarPedidoVoz({ texto: 'Oi', voz: 'Kore', estilo: 'calma' });
        expect(p.model).toBe(MODELO_VOZ_NEURAL);
        expect(p.input).toEqual([{ type: 'user_input', content: [{ type: 'text', text: 'Oi', annotations: [{ type: 'speech_metadata', style: 'calma' }] }] }]);
        expect(p.response_format).toEqual({ type: 'audio' });
        expect(p.generation_config.speech_config).toEqual([{ voice: 'Kore' }]);
    });
    it('sem estilo não manda annotations; voz desconhecida cai na padrão; texto nulo vira ""', () => {
        const p = montarPedidoVoz({ texto: null, voz: 'Zzz' });
        expect(p.input[0].content[0]).toEqual({ type: 'text', text: '' });
        expect(p.generation_config.speech_config[0].voice).toBe(VOZ_NEURAL_PADRAO);
    });
    it('sem argumentos não lança; modelo vazio cai no padrão; modelo custom é respeitado', () => {
        expect(() => montarPedidoVoz()).not.toThrow();
        expect(montarPedidoVoz({ modelo: '' }).model).toBe(MODELO_VOZ_NEURAL);
        expect(montarPedidoVoz({ modelo: 'm' }).model).toBe('m');
    });
    it('todas as vozes oferecidas são aceitas', () => {
        IDS_VOZES_NEURAIS.forEach(v => expect(montarPedidoVoz({ texto: 'a', voz: v }).generation_config.speech_config[0].voice).toBe(v));
    });
});

describe('extrairAudio', () => {
    it('pega o último áudio do passo model_output', () => {
        const r = { steps: [
            { type: 'model_output', content: [{ type: 'audio', data: 'A1', mime_type: 'audio/wav' }, { type: 'text', text: 'x' }, { type: 'audio', data: 'A2', mimeType: 'audio/l16;rate=16000' }] },
        ] };
        expect(extrairAudio(r)).toEqual({ data: 'A2', mimeType: 'audio/l16;rate=16000' });
    });
    it('prefere model_output a outros passos; aceita passo sem tipo como reserva', () => {
        const r = { steps: [{ type: 'thought', content: [{ type: 'audio', data: 'OUTRO' }] }, { type: 'model_output', content: [{ type: 'audio', data: 'CERTO' }] }] };
        expect(extrairAudio(r).data).toBe('CERTO');
        expect(extrairAudio({ steps: [{ content: [{ type: 'audio', data: 'X', mime_type: 'audio/wav' }] }] })).toEqual({ data: 'X', mimeType: 'audio/wav' });
    });
    it('devolve null para respostas sem áudio / malformadas', () => {
        [null, undefined, {}, { steps: 'x' }, { steps: [] }, { steps: [null, { type: 'model_output' }] },
            { steps: [{ type: 'model_output', content: [{ type: 'audio', data: '' }, { type: 'audio' }, { type: 'text', text: 'a' }] }] }]
            .forEach(r => expect(extrairAudio(r)).toBeNull());
    });
    it('mimeType ausente vira string vazia', () => {
        expect(extrairAudio({ steps: [{ type: 'model_output', content: [{ type: 'audio', data: 'Z' }] }] }).mimeType).toBe('');
    });
});

describe('agruparFrases', () => {
    it('a primeira vai sozinha e as seguintes se juntam', () => {
        expect(agruparFrases(['A.', 'B.', 'C.', 'D.'])).toEqual(['A.', 'B. C. D.']);
    });
    it('primeiraSozinha=false junta desde o início', () => {
        expect(agruparFrases(['A.', 'B.'], { primeiraSozinha: false })).toEqual(['A. B.']);
    });
    it('respeita o limite máximo de caracteres', () => {
        const f = 'x'.repeat(200);
        const g = agruparFrases([f, f, f, f, f], { primeiraSozinha: false });
        expect(g.every(t => t.length <= 420)).toBe(true);
        expect(g.join(' ')).toBe([f, f, f, f, f].join(' '));
        expect(g.length).toBe(3);
        expect(agruparFrases(['aa', 'bb', 'cc'], { primeiraSozinha: false, max: 5 })).toEqual(['aa bb', 'cc']);
    });
    it('frase maior que o limite fica inteira; vazios/não-array são ignorados', () => {
        expect(agruparFrases(['y'.repeat(600)])).toEqual(['y'.repeat(600)]);
        expect(agruparFrases(['  ', '', null, ' A '])).toEqual(['A']);
        expect(agruparFrases(null)).toEqual([]);
        expect(agruparFrases('abc')).toEqual([]);
    });
    it('mantém a ordem', () => {
        const r = agruparFrases(['1', '2', '3', '4', '5']).join(' ');
        expect(r).toBe('1 2 3 4 5');
    });
});

describe('base64ParaBytes / ehWav / taxaDoMime', () => {
    it('decodifica base64 (com espaços/quebras) e vazio', () => {
        expect(Array.from(base64ParaBytes(b64([1, 2, 255])))).toEqual([1, 2, 255]);
        expect(Array.from(base64ParaBytes(`${b64([1, 2, 3, 4])}`.replace(/(.{4})/, '$1\n ')))).toEqual([1, 2, 3, 4]);
        expect(base64ParaBytes('').length).toBe(0);
        expect(base64ParaBytes(null).length).toBe(0);
    });
    it('ehWav', () => {
        expect(ehWav(wav({}))).toBe(true);
        expect(ehWav(new Uint8Array(20))).toBe(false);
        expect(ehWav(new Uint8Array(5))).toBe(false);
        expect(ehWav(null)).toBe(false);
    });
    it('taxaDoMime', () => {
        expect(taxaDoMime('audio/l16;rate=16000')).toBe(16000);
        expect(taxaDoMime('audio/L16; RATE=44100')).toBe(44100);
        expect(taxaDoMime('audio/l16')).toBe(TAXA_PADRAO);
        expect(taxaDoMime('audio/l16;rate=100')).toBe(TAXA_PADRAO);
        expect(taxaDoMime('audio/l16;rate=999999')).toBe(TAXA_PADRAO);
        expect(taxaDoMime(undefined)).toBe(TAXA_PADRAO);
    });
});

describe('pcmParaAmostras', () => {
    it('converte s16le com sinal', () => {
        const a = pcmParaAmostras(new Uint8Array([0x00, 0x40, 0x00, 0xc0, 0xff, 0x7f, 0x00, 0x80]));
        expect(a[0]).toBeCloseTo(0.5); expect(a[1]).toBeCloseTo(-0.5);
        expect(a[2]).toBeCloseTo(32767 / 32768); expect(a[3]).toBe(-1);
    });
    it('ignora byte sobrando; vazio/nulo => vazio', () => {
        expect(pcmParaAmostras(new Uint8Array([0, 0, 1])).length).toBe(1);
        expect(pcmParaAmostras(new Uint8Array(0)).length).toBe(0);
        expect(pcmParaAmostras(null).length).toBe(0);
    });
});

describe('lerWav', () => {
    it('mono 16 bits', () => {
        const r = lerWav(wav({ taxa: 22050, amostras: [0, 16384, -16384] }));
        expect(r.taxa).toBe(22050);
        expect(Array.from(r.amostras)).toEqual([0, 0.5, -0.5]);
    });
    it('estéreo vira mono (primeiro canal)', () => {
        const r = lerWav(wav({ canais: 2, amostras: [16384, -16384, 8192, -8192] }));
        expect(Array.from(r.amostras)).toEqual([0.5, 0.25]);
    });
    it('data com tamanho 0 vale até o fim; tamanho maior que o arquivo também', () => {
        expect(lerWav(wav({ tamData: 0 })).amostras.length).toBe(3);
        expect(lerWav(wav({ tamData: 0xffffffff })).amostras.length).toBe(3);
    });
    it('tamanho menor que o conteúdo corta no tamanho', () => {
        expect(lerWav(wav({ tamData: 2 })).amostras.length).toBe(1);
    });
    it('pula chunks desconhecidos (com padding)', () => {
        expect(lerWav(wav({ extra: true })).amostras.length).toBe(3);
    });
    it('retorna null: não-WAV, 8 bits, sem chunk data', () => {
        expect(lerWav(new Uint8Array(30))).toBeNull();
        expect(lerWav(wav({ bits: 8 }))).toBeNull();
        expect(lerWav(wav({}).subarray(0, 36))).toBeNull();
    });
});

describe('decodificarAudio', () => {
    it('vazio/nulo => null', () => {
        expect(decodificarAudio(null)).toBeNull();
        expect(decodificarAudio(new Uint8Array(0))).toBeNull();
    });
    it('WAV usa o cabeçalho; PCM cru usa a taxa do mime', () => {
        expect(decodificarAudio(wav({ taxa: 16000 })).taxa).toBe(16000);
        const r = decodificarAudio(new Uint8Array([0, 64, 0, 64]), 'audio/l16;rate=16000');
        expect(r.taxa).toBe(16000);
        expect(r.amostras.length).toBe(2);
        expect(decodificarAudio(new Uint8Array([0, 64])).taxa).toBe(TAXA_PADRAO);
    });
});

describe('pausaDepoisDoErro', () => {
    it('tempos por status', () => {
        expect(pausaDepoisDoErro(429)).toBe(60000);
        [401, 403, 404, 400].forEach(s => expect(pausaDepoisDoErro(s)).toBe(600000));
        [0, 500, 503, undefined].forEach(s => expect(pausaDepoisDoErro(s)).toBe(15000));
    });
});
