import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { criarTranscritorDaMesa } from './transcricaoMesa';
import { SEGMENTO_TRANSCRICAO_MS } from '../core/transcricaoMesa';

class RecFalso {
    static instancias = [];
    static isTypeSupported(t) { return t === 'audio/webm;codecs=opus'; }
    constructor(stream, op) { this.stream = stream; this.op = op; this.state = 'inactive'; RecFalso.instancias.push(this); }
    start() { this.state = 'recording'; }
    stop() { this.state = 'inactive'; this.ondataavailable({ data: new Blob(['audio'], { type: 'audio/webm' }) }); this.onstop(); }
}
const trilha = { kind: 'audio' };
const streamFalso = () => ({ getAudioTracks: () => [trilha] });

beforeEach(() => {
    RecFalso.instancias = [];
    vi.stubGlobal('MediaRecorder', RecFalso);
    vi.stubGlobal('MediaStream', class { constructor(t) { this.t = t; } getAudioTracks() { return this.t; } });
    // Sem AudioContext: o motor manda todo pedaço (não perde fala).
    delete window.AudioContext; delete window.webkitAudioContext;
});
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

describe('📝 motor da transcrição da mesa', () => {
    it('uma gravação só de áudio por voz; no fim transcreve cada uma com o nome certo e junta', async () => {
        const chamar = vi.fn(async ({ contents }) => {
            const prompt = contents[0].parts[1].text;
            return prompt.includes('Natsu') ? '[{"inicio":"00:02","texto":"Eu ataco"}]' : '[{"inicio":"00:01","texto":"Rolem iniciativa"}]';
        });
        const t = criarTranscritorDaMesa({ obterConfig: () => ({ chaveGemini: 'k', modelo: 'm' }), chamar });
        t.sincronizar([{ chave: 'local:1', nome: 'Natsu', stream: streamFalso() }, { chave: 'anime-rpg-mestre:2', nome: 'Mestre', stream: streamFalso() }]);
        expect(RecFalso.instancias).toHaveLength(2);
        expect(RecFalso.instancias[0].op).toMatchObject({ mimeType: 'audio/webm;codecs=opus', audioBitsPerSecond: 24000 });
        const r = await t.finalizar();
        expect(chamar).toHaveBeenCalledTimes(2);
        expect(chamar.mock.calls[0][0].contents[0].parts[0].inlineData.mimeType).toBe('audio/webm');
        expect(chamar.mock.calls[0][0].configuracaoGeracao).toMatchObject({ responseMimeType: 'application/json' });
        expect(r.linhas.map(l => `${l.nome}: ${l.texto}`).sort()).toEqual(['Mestre: Rolem iniciativa', 'Natsu: Eu ataco']);
        expect(r.participantes.sort()).toEqual(['Mestre', 'Natsu']);
        expect(r.pendentes).toEqual([]);
    });
    it('corta em pedaços durante a sessão (cada um vai para a IA sem esperar o fim)', async () => {
        vi.useFakeTimers();
        const chamar = vi.fn(async () => '[{"inicio":"00:00","texto":"oi"}]');
        const aoTranscrever = vi.fn();
        const t = criarTranscritorDaMesa({ obterConfig: () => ({ chaveGemini: 'k' }), chamar, aoTranscrever });
        t.sincronizar([{ chave: 'local:1', nome: 'Natsu', stream: streamFalso() }]);
        await vi.advanceTimersByTimeAsync(SEGMENTO_TRANSCRICAO_MS + 10);
        expect(chamar).toHaveBeenCalledTimes(1);
        expect(aoTranscrever).toHaveBeenCalledTimes(1);
        expect(RecFalso.instancias).toHaveLength(2);
        expect(RecFalso.instancias[1].state).toBe('recording');
        vi.useRealTimers();
        const r = await t.finalizar();
        expect(r.linhas).toHaveLength(2);
    });
    it('quem sai da chamada fecha o pedaço dele; quem não tem áudio é ignorado', async () => {
        const chamar = vi.fn(async () => '[]');
        const t = criarTranscritorDaMesa({ obterConfig: () => ({ chaveGemini: 'k' }), chamar });
        t.sincronizar([{ chave: 'a', nome: 'A', stream: streamFalso() }, { chave: 'b', nome: 'B', stream: { getAudioTracks: () => [] } }]);
        expect(RecFalso.instancias).toHaveLength(1);
        t.sincronizar([]);
        expect(RecFalso.instancias[0].state).toBe('inactive');
        await t.finalizar();
        expect(chamar).toHaveBeenCalledTimes(1);
    });
    it('sem chave ou com a IA falhando, o trecho fica pendente e dá para tentar de novo depois', async () => {
        let config = null;
        const chamar = vi.fn(async () => '[{"inicio":"00:03","texto":"voltou"}]');
        const t = criarTranscritorDaMesa({ obterConfig: () => config, chamar, esperaErroMs: 0 });
        t.sincronizar([{ chave: 'a', nome: 'A', stream: streamFalso() }]);
        const r = await t.finalizar();
        expect(chamar).not.toHaveBeenCalled();
        expect(r.pendentes).toHaveLength(1);
        expect(r.pendentes[0].motivo).toBe('sem-chave');
        config = { chaveGemini: 'k' };
        const r2 = await t.tentarPendentes();
        expect(r2.pendentes).toHaveLength(0);
        expect(r2.linhas[0].texto).toBe('voltou');

        const falha = vi.fn(async () => { throw new Error('429 cota'); });
        const t2 = criarTranscritorDaMesa({ obterConfig: () => ({ chaveGemini: 'k' }), chamar: falha, esperaErroMs: 0, pausaLimiteMs: 0 });
        t2.sincronizar([{ chave: 'a', nome: 'A', stream: streamFalso() }, { chave: 'b', nome: 'B', stream: streamFalso() }]);
        const r3 = await t2.finalizar();
        // Limite de pedidos: pausa e tenta de novo; três pausas seguidas = cota do dia acabou, e o resto nem é enviado.
        expect(falha).toHaveBeenCalledTimes(3);
        expect(r3.pendentes).toHaveLength(2);
        expect(r3.pendentes[0].motivo).toContain('429');
        expect(r3.pendentes[1].motivo).toContain('não enviado');

        let n = 0;
        const limiteCurto = vi.fn(async () => { n += 1; if (n === 1) { const e = new Error('limite'); e.status = 429; throw e; } return '[{"inicio":"00:00","texto":"passou"}]'; });
        const t4 = criarTranscritorDaMesa({ obterConfig: () => ({ chaveGemini: 'k' }), chamar: limiteCurto, esperaErroMs: 0, pausaLimiteMs: 0 });
        t4.sincronizar([{ chave: 'a', nome: 'A', stream: streamFalso() }]);
        const r5 = await t4.finalizar();
        expect(r5.linhas[0].texto).toBe('passou'); // um 429 passageiro só pausa, não desliga a transcrição

        const recusada = vi.fn(async () => { const e = new Error('API key not valid'); e.status = 403; throw e; });
        const t5 = criarTranscritorDaMesa({ obterConfig: () => ({ chaveGemini: 'k' }), chamar: recusada, esperaErroMs: 0 });
        t5.sincronizar([{ chave: 'a', nome: 'A', stream: streamFalso() }, { chave: 'b', nome: 'B', stream: streamFalso() }]);
        await t5.finalizar();
        expect(recusada).toHaveBeenCalledTimes(1); // chave recusada: para na hora

        const rede = vi.fn(async () => { throw new Error('Failed to fetch'); });
        const t3 = criarTranscritorDaMesa({ obterConfig: () => ({ chaveGemini: 'k' }), chamar: rede, esperaErroMs: 0 });
        t3.sincronizar([{ chave: 'a', nome: 'A', stream: streamFalso() }, { chave: 'b', nome: 'B', stream: streamFalso() }]);
        const r4 = await t3.finalizar();
        expect(rede).toHaveBeenCalledTimes(6); // falha de rede: insiste as 3 vezes em cada trecho
        expect(r4.pendentes).toHaveLength(2);
    });
});
