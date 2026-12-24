import { describe, it, expect, vi, afterEach } from 'vitest';
import { criarTranscritorDaMesa } from './transcricaoMesa';
import { formatarTranscricaoTxt, lerLinhasDaTranscricao } from '../core/transcricaoMesa';

class Rec {
    static isTypeSupported() { return false; }
    constructor() { this.state = 'inactive'; }
    start() { this.state = 'recording'; }
    stop() { this.state = 'inactive'; this.ondataavailable({ data: new Blob(['a']) }); this.onstop(); }
}
const stream = () => ({ getAudioTracks: () => [{}] });
afterEach(() => vi.unstubAllGlobals());

describe('junção entre vozes', () => {
    it('falas de duas pessoas saem intercaladas por horário no .txt', async () => {
        vi.stubGlobal('MediaRecorder', Rec);
        vi.stubGlobal('MediaStream', class {});
        const chamar = vi.fn(async ({ contents }) => contents[0].parts[1].text.includes('Ana')
            ? '[{"inicio":"00:01","texto":"um"},{"inicio":"00:09","texto":"tres"}]'
            : '[{"inicio":"00:05","texto":"dois"}]');
        const t = criarTranscritorDaMesa({ obterConfig: () => ({ chaveGemini: 'k' }), chamar });
        const inicio = Date.now();
        t.sincronizar([{ chave: 'a', nome: 'Ana', stream: stream() }, { chave: 'b', nome: 'Bia', stream: stream() }]);
        const r = await t.finalizar();
        const txt = formatarTranscricaoTxt({ linhas: r.linhas, inicioMs: inicio, fimMs: inicio + 10000, participantes: r.participantes });
        expect(txt.split('\n').filter(l => l.startsWith('[')).map(l => l.split(': ')[1])).toEqual(['um', 'dois', 'tres']);
    });
    it('resposta que não é lista ou tem itens nulos não quebra', () => {
        expect(lerLinhasDaTranscricao('{"a":1}', {})).toEqual([]);
        expect(lerLinhasDaTranscricao('[null, {"texto":"   "}, {"texto":"ok"}]', { inicioMs: 5 })).toEqual([{ t: 5, nome: '', texto: 'ok' }]);
    });
});
