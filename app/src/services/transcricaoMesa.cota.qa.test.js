import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { criarTranscritorDaMesa } from './transcricaoMesa';
import { chamarGemini, esquecerSubstitutosDeModelo } from './sextaFeiraIA';

class RecFalso {
    static isTypeSupported(t) { return t === 'audio/webm;codecs=opus'; }
    constructor() { this.state = 'inactive'; }
    start() { this.state = 'recording'; }
    stop() { this.state = 'inactive'; this.ondataavailable({ data: new Blob(['audio']) }); this.onstop(); }
}
const stream = { getAudioTracks: () => [{ kind: 'audio' }] };

beforeEach(() => {
    esquecerSubstitutosDeModelo();
    vi.stubGlobal('MediaRecorder', RecFalso);
    vi.stubGlobal('MediaStream', class { getAudioTracks() { return []; } });
    delete window.AudioContext; delete window.webkitAudioContext;
});
afterEach(() => { vi.unstubAllGlobals(); });

const transcrever = async (opcoes) => {
    const t = criarTranscritorDaMesa({ obterConfig: () => ({ chaveGemini: 'k', modelo: 'gemini-3.8-flash' }), pausaLimiteMs: 0, esperaErroMs: 0, ...opcoes });
    t.sincronizar([{ chave: 'a', nome: 'A', stream }]);
    return t.finalizar();
};

describe('transcrição da mesa e a cota', () => {
    it('passa preferirLeve: true e o modelo do chat em toda tentativa', async () => {
        const chamar = vi.fn().mockRejectedValueOnce(new Error('instável')).mockResolvedValue('[]');
        await transcrever({ chamar });
        expect(chamar).toHaveBeenCalledTimes(2);
        chamar.mock.calls.forEach(([o]) => expect(o).toMatchObject({ preferirLeve: true, modelo: 'gemini-3.8-flash', chave: 'k' }));
    });
    it('com o chamarGemini de verdade: usa o lite; sem cota nele, o trecho fica pendente sem tocar no chat', async () => {
        const f = vi.fn(async (url) => (url.includes('pageSize')
            ? { ok: true, status: 200, json: async () => ({ models: ['gemini-3.8-flash', 'gemini-3.5-flash-lite'].map(id => ({ name: `models/${id}`, supportedGenerationMethods: ['generateContent'] })) }) }
            : { ok: false, status: 429, json: async () => ({ error: { message: 'q', details: [{ violations: [{ quotaId: 'PerDay' }] }] } }) }));
        const r = await transcrever({ chamar: (o) => chamarGemini({ ...o, fetchImpl: f }) });
        const usados = f.mock.calls.map(c => String(c[0])).filter(u => !u.includes('pageSize'));
        expect(usados).toHaveLength(1);
        expect(usados[0]).toContain('gemini-3.5-flash-lite:');
        expect(r.pendentes).toHaveLength(1);
    });
});
