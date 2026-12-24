import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const fala = vi.hoisted(() => ({ falando: false, ouvinte: null, parar: null }));
vi.mock('./falaSexta', () => ({
    estaFalando: () => fala.falando,
    pararVoz: (...a) => { fala.parar?.(...a); fala.falando = false; },
    assinarFimDaFala: (fn) => { fala.ouvinte = fn; return () => {}; },
}));
vi.mock('./ditadoGemini', () => ({ podeGravarFala: () => false, gravarAteCalar: vi.fn(), transcreverFala: vi.fn() }));

import * as C from './chamadaSexta';
import { SILENCIO_PARA_DESLIGAR_MS, ESPERA_RECONEXAO_MS } from '../core/chamadaSexta';

let recs;
class FakeReco {
    constructor() { this.start = vi.fn(); this.stop = vi.fn(); this.abort = vi.fn(); recs.push(this); }
}
const ultimo = () => recs.at(-1);
const dizer = async (texto, rec = ultimo()) => {
    const r = [{ transcript: texto }]; r.isFinal = true;
    rec.onresult({ resultIndex: 0, results: [r] });
    rec.onend();
    await vi.advanceTimersByTimeAsync(0);
};
const falhar = (erro, rec = ultimo()) => { rec.onerror({ error: erro }); rec.onend(); };
const avancar = (ms) => vi.advanceTimersByTimeAsync(ms);

// Conversa falsa: o chat entrega como lê o próprio estado.
function criarConversa(extra = {}) {
    const c = {
        mensagem: '', carregando: false, nomeArquivo: '', iaConfigurada: true,
        sextaFeiraConfig: { chaveGemini: 'K', modelo: 'm' },
        setMensagem: vi.fn(),
        enviarMensagem: vi.fn(async () => true),
        dialogos: { avisar: vi.fn() },
        ...extra,
    };
    c.registrar = () => C.registrarConversa(() => c);
    return c;
}

beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T12:00:00Z'));
    recs = []; fala.falando = false; fala.parar = null;
    window.SpeechRecognition = FakeReco;
    delete window.webkitSpeechRecognition;
    localStorage.clear();
});
afterEach(() => {
    C.reiniciarChamadaParaTeste();
    vi.useRealTimers();
    vi.restoreAllMocks();
    delete window.SpeechRecognition;
    delete navigator.mediaDevices;
    delete window.AudioContext;
});

describe('ligar / desligar', () => {
    it('ligar abre o microfone e marca emChamada; alternar desliga', () => {
        const c = criarConversa(); c.registrar();
        expect(C.lerChamada().semChat).toBe(false);
        C.ligarChamada();
        expect(C.lerChamada().emChamada).toBe(true);
        expect(recs).toHaveLength(1);
        expect(ultimo().start).toHaveBeenCalled();
        expect(C.lerChamada().ouvindo).toBe(true);
        C.alternarChamada();
        expect(C.lerChamada().emChamada).toBe(false);
    });
    it('ligar duas vezes nao abre dois microfones', () => {
        criarConversa().registrar();
        C.ligarChamada(); C.ligarChamada();
        expect(recs).toHaveLength(1);
    });
    it('assinarChamada notifica e o cancelamento para de notificar', () => {
        const fn = vi.fn();
        const sair = C.assinarChamada(fn);
        criarConversa().registrar();
        expect(fn).toHaveBeenCalled();
        fn.mockClear(); sair();
        C.ligarChamada();
        expect(fn).not.toHaveBeenCalled();
    });
    it('ouvinte que lanca erro nao derruba a chamada', () => {
        const sair = C.assinarChamada(() => { throw new Error('x'); });
        criarConversa().registrar();
        expect(() => C.ligarChamada()).not.toThrow();
        expect(C.lerChamada().emChamada).toBe(true);
        sair();
    });
    it('desligar com texto avisa o chat; sem chamada nao avisa', () => {
        const c = criarConversa(); c.registrar();
        C.desligarChamada('tchau');
        expect(c.dialogos.avisar).not.toHaveBeenCalled();
        C.ligarChamada();
        C.desligarChamada('tchau', 'ok');
        expect(c.dialogos.avisar).toHaveBeenCalledWith('tchau', 'ok');
    });
});

describe('silencio e 3 minutos', () => {
    it('no-speech reabre o microfone, sem derrubar', async () => {
        const c = criarConversa(); c.registrar();
        C.ligarChamada();
        falhar('no-speech');
        await avancar(400);
        expect(C.lerChamada().emChamada).toBe(true);
        expect(recs).toHaveLength(2);
        expect(c.dialogos.avisar).not.toHaveBeenCalled();
    });
    it('termina sem texto nenhum (onend vazio): tambem reabre', async () => {
        criarConversa().registrar();
        C.ligarChamada();
        ultimo().onend();
        await avancar(400);
        expect(recs).toHaveLength(2);
        expect(C.lerChamada().emChamada).toBe(true);
    });
    it('cai so depois de 3 min sem fala', async () => {
        const c = criarConversa(); c.registrar();
        C.ligarChamada();
        vi.setSystemTime(Date.now() + SILENCIO_PARA_DESLIGAR_MS - 1000);
        falhar('no-speech');
        await avancar(400);
        expect(C.lerChamada().emChamada).toBe(true);
        vi.setSystemTime(Date.now() + 1000);
        falhar('no-speech');
        await avancar(400);
        expect(C.lerChamada().emChamada).toBe(false);
        expect(c.dialogos.avisar).toHaveBeenCalledWith(expect.stringMatching(/ninguém falou/), 'ok');
    });
    it('falar renova o relogio dos 3 min', async () => {
        const c = criarConversa(); c.registrar();
        C.ligarChamada();
        vi.setSystemTime(Date.now() + SILENCIO_PARA_DESLIGAR_MS - 1000);
        await dizer('oi');
        await avancar(400);
        vi.setSystemTime(Date.now() + SILENCIO_PARA_DESLIGAR_MS - 1000);
        falhar('no-speech');
        await avancar(400);
        expect(C.lerChamada().emChamada).toBe(true);
    });
    it('fora da chamada, no-speech so avisa (nao reabre)', async () => {
        const c = criarConversa(); c.registrar();
        C.comecarAOuvir();
        falhar('no-speech');
        await avancar(1000);
        expect(recs).toHaveLength(1);
        expect(c.dialogos.avisar).toHaveBeenCalled();
    });
});

describe('falhas passageiras e definitivas', () => {
    it('network: reconectando, tenta de novo em 2,5 s', async () => {
        const c = criarConversa(); c.registrar();
        C.ligarChamada();
        falhar('aborted-x');
        expect(C.lerChamada().reconectando).toBe(true);
        await avancar(ESPERA_RECONEXAO_MS - 100);
        expect(recs).toHaveLength(1);
        await avancar(100 + 300);
        expect(C.lerChamada().reconectando).toBe(false);
        expect(recs).toHaveLength(2);
        expect(C.lerChamada().emChamada).toBe(true);
    });
    it('3 falhas seguidas derrubam a chamada e avisam', async () => {
        const c = criarConversa(); c.registrar();
        C.ligarChamada();
        falhar('falha-x'); await avancar(ESPERA_RECONEXAO_MS + 400);
        falhar('falha-x'); await avancar(ESPERA_RECONEXAO_MS + 400);
        expect(C.lerChamada().emChamada).toBe(true);
        falhar('falha-x');
        expect(C.lerChamada().emChamada).toBe(false);
        expect(C.lerChamada().reconectando).toBe(false);
        expect(c.dialogos.avisar).toHaveBeenCalledWith(expect.stringMatching(/Chamada encerrada/), 'erro');
    });
    it('uma fala boa zera o contador de falhas', async () => {
        criarConversa().registrar();
        C.ligarChamada();
        falhar('falha-x'); await avancar(ESPERA_RECONEXAO_MS + 400);
        falhar('falha-x'); await avancar(ESPERA_RECONEXAO_MS + 400);
        await dizer('oi'); await avancar(400);
        falhar('falha-x'); await avancar(ESPERA_RECONEXAO_MS + 400);
        falhar('falha-x'); await avancar(ESPERA_RECONEXAO_MS + 400);
        expect(C.lerChamada().emChamada).toBe(true);
    });
    it.each(['not-allowed', 'service-not-allowed', 'audio-capture'])('erro definitivo %s derruba na hora', (erro) => {
        const c = criarConversa(); c.registrar();
        C.ligarChamada();
        ultimo().onerror({ error: erro });
        expect(C.lerChamada().emChamada).toBe(false);
        expect(c.dialogos.avisar).toHaveBeenCalledTimes(1);
        ultimo().onend(); // o onend que vem depois nao avisa de novo
        expect(c.dialogos.avisar).toHaveBeenCalledTimes(1);
    });
    it('start() que lanca na chamada conta como falha passageira', () => {
        criarConversa().registrar();
        window.SpeechRecognition = class extends FakeReco { constructor() { super(); this.start = () => { throw new Error('x'); }; } };
        C.ligarChamada();
        expect(C.lerChamada().reconectando).toBe(true);
        expect(C.lerChamada().emChamada).toBe(true);
    });
    it('erro "aborted" e ignorado', () => {
        const c = criarConversa(); c.registrar();
        C.ligarChamada();
        ultimo().onerror({ error: 'aborted' });
        expect(C.lerChamada().emChamada).toBe(true);
        expect(c.dialogos.avisar).not.toHaveBeenCalled();
    });
});

describe('envio e falha da IA', () => {
    it('fala e enviada com porVoz, campo limpo, e reabre depois', async () => {
        const c = criarConversa(); c.registrar();
        C.ligarChamada();
        await dizer('quem é o Natsu');
        expect(c.setMensagem).toHaveBeenCalledWith('');
        expect(c.enviarMensagem).toHaveBeenCalledWith('quem é o Natsu', { porVoz: true });
        await avancar(400);
        expect(recs).toHaveLength(2);
    });
    it('junta texto digitado com a fala', async () => {
        const c = criarConversa({ mensagem: 'olha só' }); c.registrar();
        C.ligarChamada();
        await dizer('me explica');
        expect(c.enviarMensagem).toHaveBeenCalledWith('olha só me explica', { porVoz: true });
    });
    it('enviarMensagem false: na 1ª falha avisa e volta a ouvir; na 2ª seguida derruba a chamada', async () => {
        const c = criarConversa({ enviarMensagem: vi.fn(async () => false) }); c.registrar();
        C.ligarChamada();
        await dizer('oi');
        expect(C.lerChamada().emChamada).toBe(true);
        expect(C.lerChamada().enviando).toBe(false);
        await avancar(1000);
        expect(recs).toHaveLength(2);
        await dizer('de novo');
        expect(C.lerChamada().emChamada).toBe(false);
        await avancar(1000);
        expect(recs).toHaveLength(2);
    });
    it('uma resposta boa no meio zera a conta das falhas', async () => {
        let n = 0;
        const c = criarConversa({ enviarMensagem: vi.fn(async () => (++n === 2 ? true : false)) }); c.registrar();
        C.ligarChamada();
        await dizer('um');
        await avancar(1000);
        await dizer('dois');
        await avancar(1000);
        await dizer('tres');
        expect(C.lerChamada().emChamada).toBe(true);
    });
    it('enviarMensagem que lanca conta como falha (2 seguidas derrubam); undefined nao derruba', async () => {
        const c = criarConversa({ enviarMensagem: vi.fn(async () => { throw new Error('boom'); }) }); c.registrar();
        C.ligarChamada();
        await dizer('oi');
        expect(C.lerChamada().emChamada).toBe(true);
        await avancar(1000);
        await dizer('oi');
        expect(C.lerChamada().emChamada).toBe(false);
        C.reiniciarChamadaParaTeste();

        const c2 = criarConversa({ enviarMensagem: vi.fn(async () => undefined) }); c2.registrar();
        C.ligarChamada();
        await dizer('oi');
        expect(C.lerChamada().emChamada).toBe(true);
    });
    it('sem anexo/ia: texto fica no campo e a chamada cai (anexo)', async () => {
        const c = criarConversa({ nomeArquivo: 'a.pdf' }); c.registrar();
        C.ligarChamada();
        await dizer('resuma');
        expect(c.enviarMensagem).not.toHaveBeenCalled();
        expect(c.setMensagem).toHaveBeenCalledWith('resuma');
        expect(C.lerChamada().emChamada).toBe(false);
    });
});

describe('fila durante a resposta', () => {
    it('fala durante a resposta: fila, junta, e retomarChamada envia tudo junto', async () => {
        let resolver;
        const c = criarConversa({ enviarMensagem: vi.fn(() => new Promise((r) => { resolver = r; })) });
        c.registrar();
        C.ligarChamada();
        await dizer('primeira');
        expect(c.enviarMensagem).toHaveBeenCalledTimes(1);
        expect(C.lerChamada().enviando).toBe(true);
        await avancar(400);
        expect(recs).toHaveLength(1); // nao reabre enquanto envia
        // Reabre manualmente o microfone (ex.: toque) e fala duas vezes por cima
        C.comecarAOuvir();
        await dizer('segunda');
        C.comecarAOuvir();
        await dizer('terceira');
        expect(c.enviarMensagem).toHaveBeenCalledTimes(1);
        resolver(true);
        await avancar(0);
        expect(c.enviarMensagem).toHaveBeenCalledTimes(2);
        expect(c.enviarMensagem).toHaveBeenLastCalledWith('segunda terceira', { porVoz: true });
    });
    it('fila corta a fala antiga da Sexta', async () => {
        const parar = vi.fn(); fala.parar = parar;
        let resolver;
        const c = criarConversa({ enviarMensagem: vi.fn(() => new Promise((r) => { resolver = r; })) });
        c.registrar();
        C.ligarChamada();
        await dizer('um');
        C.comecarAOuvir();
        await dizer('dois');
        parar.mockClear();
        resolver(true); await avancar(0);
        expect(parar).toHaveBeenCalled();
    });
    it('retomarChamada fora de chamada nao faz nada', () => {
        criarConversa().registrar();
        C.retomarChamada();
        expect(recs).toHaveLength(0);
    });
    it('nao reabre enquanto ela fala; reabre quando a fala acaba', async () => {
        criarConversa().registrar();
        C.ligarChamada();
        await dizer('oi');
        fala.falando = true;
        await avancar(400);
        expect(recs).toHaveLength(1);
        fala.falando = false;
        fala.ouvinte('fim');
        await avancar(400);
        expect(recs).toHaveLength(2);
    });
});

describe('falaPendente', () => {
    it('em chamada, fala sem chat vai para o proximo chat registrado', async () => {
        const a = criarConversa(); const sairA = a.registrar();
        C.ligarChamada();
        const rec = ultimo();
        sairA();
        expect(C.lerChamada().semChat).toBe(true);
        expect(C.lerChamada().emChamada).toBe(true);
        await dizer('quem sou eu', rec);
        const b = criarConversa(); b.registrar();
        await avancar(10);
        expect(b.enviarMensagem).toHaveBeenCalledWith('quem sou eu', { porVoz: true });
    });
    it('fora da chamada, fala sem chat e descartada', async () => {
        const a = criarConversa(); const sairA = a.registrar();
        C.comecarAOuvir();
        const rec = ultimo();
        // sai da tela: no 🎤 avulso aborta a captura; mesmo que o onend atrasado chegue, nada e enviado
        sairA();
        expect(rec.abort).toHaveBeenCalled();
        const b = criarConversa(); b.registrar();
        await avancar(50);
        expect(b.enviarMensagem).not.toHaveBeenCalled();
    });
    it('desligar limpa a fala pendente', async () => {
        const a = criarConversa(); const sairA = a.registrar();
        C.ligarChamada(); const rec = ultimo();
        sairA();
        await dizer('guardada', rec);
        C.desligarChamada();
        const b = criarConversa(); b.registrar();
        await avancar(50);
        expect(b.enviarMensagem).not.toHaveBeenCalled();
    });
});

describe('troca de chat (handoff)', () => {
    it('a chamada sobrevive e a fala vai para o chat B', async () => {
        const a = criarConversa(); const sairA = a.registrar();
        C.ligarChamada();
        sairA();
        const b = criarConversa(); b.registrar();
        expect(C.lerChamada().emChamada).toBe(true);
        expect(C.lerChamada().semChat).toBe(false);
        await dizer('oi B');
        expect(a.enviarMensagem).not.toHaveBeenCalled();
        expect(b.enviarMensagem).toHaveBeenCalledWith('oi B', { porVoz: true });
    });
    it('o ultimo registrado vence; sair dele devolve ao anterior', async () => {
        const a = criarConversa(); a.registrar();
        const b = criarConversa(); const sairB = b.registrar();
        C.ligarChamada();
        await dizer('para b'); await avancar(400);
        expect(b.enviarMensagem).toHaveBeenCalledTimes(1);
        sairB();
        await dizer('para a');
        expect(a.enviarMensagem).toHaveBeenCalledWith('para a', { porVoz: true });
    });
    it('microfone parado na troca: registrar o novo chat reabre', async () => {
        const a = criarConversa(); const sairA = a.registrar();
        C.ligarChamada();
        const rec = ultimo();
        sairA();
        rec.onend(); // sem fala e sem chat: o mic fecha
        await avancar(400);
        const antes = recs.length;
        const b = criarConversa(); b.registrar();
        await avancar(400);
        expect(recs.length).toBeGreaterThan(antes);
        expect(C.lerChamada().ouvindo).toBe(true);
    });
    it('sair o ultimo chat durante a chamada nao aborta o microfone', () => {
        const a = criarConversa(); const sairA = a.registrar();
        C.ligarChamada();
        sairA();
        expect(ultimo().abort).not.toHaveBeenCalled();
    });
    it('obter que lanca e tratado como sem chat', async () => {
        C.registrarConversa(() => { throw new Error('x'); });
        C.ligarChamada();
        await dizer('oi');
        expect(C.lerChamada().emChamada).toBe(true);
    });
});

describe('redial apos desligar ouvindo', () => {
    it('desligar enquanto ouve descarta o que foi falado', async () => {
        const c = criarConversa(); c.registrar();
        C.ligarChamada();
        const rec = ultimo();
        C.desligarChamada();
        expect(rec.stop).toHaveBeenCalled();
        const r = [{ transcript: 'ignorar' }]; r.isFinal = true;
        rec.onresult({ resultIndex: 0, results: [r] }); rec.onend();
        await avancar(500);
        expect(c.enviarMensagem).not.toHaveBeenCalled();
        expect(C.lerChamada().emChamada).toBe(false);
    });
    it('religar antes do onend atrasado: descarta a fala antiga e volta a ouvir', async () => {
        const c = criarConversa(); c.registrar();
        C.ligarChamada();
        const rec = ultimo();
        C.desligarChamada();
        C.ligarChamada(); // o reconhecedor antigo ainda esta aberto: nao abre outro
        expect(recs).toHaveLength(1);
        const r = [{ transcript: 'antiga' }]; r.isFinal = true;
        rec.onresult({ resultIndex: 0, results: [r] }); rec.onend();
        await avancar(400);
        expect(c.enviarMensagem).not.toHaveBeenCalled();
        expect(C.lerChamada().emChamada).toBe(true);
        expect(recs).toHaveLength(2);
        expect(C.lerChamada().ouvindo).toBe(true);
    });
});

describe('monitor de interromper falando', () => {
    function prepararAudio({ falharEm } = {}) {
        const trilha = { stop: vi.fn() };
        const stream = { getTracks: () => [trilha] };
        const fecha = vi.fn();
        navigator.mediaDevices = { getUserMedia: vi.fn(async () => stream) };
        window.AudioContext = class {
            constructor() { this.close = fecha; }
            createAnalyser() {
                if (falharEm === 'analisador') throw new Error('sem analisador');
                return { fftSize: 0, getFloatTimeDomainData: (a) => a.fill(0.5) };
            }
            createMediaStreamSource() { return { connect: vi.fn() }; }
        };
        return { trilha, fecha };
    }
    const comConfig = () => localStorage.setItem('rpg_config', JSON.stringify({ interromperFalando: true }));

    it('desligado por padrao: nao abre o microfone', async () => {
        prepararAudio();
        criarConversa().registrar(); C.ligarChamada();
        fala.falando = true; fala.ouvinte('inicio');
        await avancar(10);
        expect(navigator.mediaDevices.getUserMedia).not.toHaveBeenCalled();
    });
    it('ligado: voz alta por 350 ms interrompe e passa a ouvir', async () => {
        comConfig();
        const { trilha } = prepararAudio();
        criarConversa().registrar(); C.ligarChamada();
        ultimo().onend(); // fecha o microfone atual
        await avancar(0);
        const antes = recs.length;
        fala.falando = true; fala.ouvinte('inicio');
        await avancar(10);
        expect(navigator.mediaDevices.getUserMedia).toHaveBeenCalledTimes(1);
        await avancar(600);
        expect(trilha.stop).toHaveBeenCalled();
        expect(recs.length).toBeGreaterThan(antes);
    });
    it('falha no meio (AudioContext/analisador) libera stream e contexto', async () => {
        comConfig();
        const { trilha, fecha } = prepararAudio({ falharEm: 'analisador' });
        criarConversa().registrar(); C.ligarChamada();
        fala.falando = true; fala.ouvinte('inicio');
        await avancar(10);
        expect(trilha.stop).toHaveBeenCalled();
        expect(fecha).toHaveBeenCalled();
        // pode tentar de novo depois (monitor foi zerado)
        fala.ouvinte('inicio'); await avancar(10);
        expect(navigator.mediaDevices.getUserMedia).toHaveBeenCalledTimes(2);
    });
    it('getUserMedia negado: nao quebra a chamada', async () => {
        comConfig();
        prepararAudio();
        navigator.mediaDevices.getUserMedia = vi.fn(async () => { throw Object.assign(new Error('n'), { name: 'NotAllowedError' }); });
        criarConversa().registrar(); C.ligarChamada();
        fala.falando = true; fala.ouvinte('inicio');
        await avancar(10);
        expect(C.lerChamada().emChamada).toBe(true);
    });
    it('fim da fala antes do getUserMedia resolver: solta o stream', async () => {
        comConfig();
        const { trilha } = prepararAudio();
        let liberar;
        navigator.mediaDevices.getUserMedia = vi.fn(() => new Promise((r) => { liberar = r; }));
        criarConversa().registrar(); C.ligarChamada();
        fala.falando = true; fala.ouvinte('inicio');
        fala.falando = false; fala.ouvinte('parada');
        liberar({ getTracks: () => [trilha] });
        await avancar(10);
        expect(trilha.stop).toHaveBeenCalled();
    });
    it('desligar a chamada solta o monitor', async () => {
        comConfig();
        const { trilha } = prepararAudio();
        criarConversa().registrar(); C.ligarChamada();
        fala.falando = true; fala.ouvinte('inicio');
        await avancar(10);
        C.desligarChamada();
        expect(trilha.stop).toHaveBeenCalled();
    });
});

describe('podeOuvir', () => {
    it('com reconhecimento do navegador, pode', () => {
        expect(C.podeOuvir(false)).toBe(true);
    });
    it('sem reconhecimento nem gravacao, nao pode', () => {
        delete window.SpeechRecognition;
        expect(C.podeOuvir(true)).toBe(false);
    });
});
