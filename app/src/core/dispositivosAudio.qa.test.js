import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
    CHAVE_MIC, CHAVE_FONE, BLACKLIST_MIC, micEhVirtual, encontrarMelhorMic, lerDispositivoPreferido,
    salvarDispositivoPreferido, acharDispositivo, micParaUsar, foneParaUsar, podeEscolherSaida, rotuloDoDispositivo,
} from './dispositivosAudio';

const mic = (deviceId, label = '') => ({ kind: 'audioinput', deviceId, label });
const out = (deviceId, label = '') => ({ kind: 'audiooutput', deviceId, label });

beforeEach(() => localStorage.clear());
afterEach(() => vi.restoreAllMocks());

describe('dispositivosAudio - chaves', () => {
    it('usa o prefixo rpg nas chaves do localStorage', () => {
        expect(CHAVE_MIC).toBe('rpgMicPreferido');
        expect(CHAVE_FONE).toBe('rpgFonePreferido');
        expect(CHAVE_MIC).not.toBe(CHAVE_FONE);
    });
});

describe('micEhVirtual', () => {
    it.each(['Stereo Mix (Realtek)', 'Mixagem estéreo (Realtek Audio)', 'CABLE Output (VB-Audio Virtual Cable)', 'VoiceMeeter Output', 'What U Hear', 'Monitor of Built-in Audio', 'Wave Out Mix', 'Loopback Audio', 'WASAPI capture'])('"%s" é virtual', (r) => {
        expect(micEhVirtual(r)).toBe(true);
    });
    it('ignora maiúsculas/minúsculas', () => {
        expect(micEhVirtual('STEREO MIX')).toBe(true);
        expect(micEhVirtual('voicemeeter aux')).toBe(true);
    });
    it.each(['Microfone (HyperX Cloud II)', 'Headset Microphone (Logitech G435)', 'MacBook Pro Microphone', 'Microfone (Fifine) 🎙️'])('"%s" é microfone de verdade', (r) => {
        expect(micEhVirtual(r)).toBe(false);
    });
    it('vazio / null / undefined não são virtuais', () => {
        expect(micEhVirtual('')).toBe(false);
        expect(micEhVirtual(null)).toBe(false);
        expect(micEhVirtual(undefined)).toBe(false);
    });
    it('aceita não-string sem quebrar', () => {
        expect(micEhVirtual(123)).toBe(false);
        expect(micEhVirtual({})).toBe(false);
    });
    it('a blacklist está toda em minúsculas (comparação case-insensitive)', () => {
        BLACKLIST_MIC.forEach(b => expect(b).toBe(b.toLowerCase()));
    });
});

describe('encontrarMelhorMic', () => {
    it('pula entradas virtuais e devolve o primeiro mic de verdade', () => {
        expect(encontrarMelhorMic([mic('a', 'Stereo Mix'), mic('b', 'CABLE Output'), mic('c', 'Microfone USB')])).toBe('c');
    });
    it('pula entradas sem nome (sem permissão)', () => {
        expect(encontrarMelhorMic([mic('a', ''), mic('b', 'Microfone')])).toBe('b');
    });
    it('todas virtuais: devolve a primeira', () => {
        expect(encontrarMelhorMic([mic('a', 'Stereo Mix'), mic('b', 'VoiceMeeter')])).toBe('a');
    });
    it('todas sem nome: devolve a primeira', () => {
        expect(encontrarMelhorMic([mic('default'), mic('x')])).toBe('default');
    });
    it('lista vazia, null, não-array: null', () => {
        expect(encontrarMelhorMic([])).toBeNull();
        expect(encontrarMelhorMic(null)).toBeNull();
        expect(encontrarMelhorMic(undefined)).toBeNull();
        expect(encontrarMelhorMic('x')).toBeNull();
    });
    it('itens nulos no meio não quebram', () => {
        expect(encontrarMelhorMic([null, undefined, mic('b', 'Mic')])).toBe('b');
    });
    it('primeiro item sem deviceId: null', () => {
        expect(encontrarMelhorMic([{ label: '' }])).toBeNull();
    });
});

describe('salvar/lerDispositivoPreferido', () => {
    it('salva e lê {deviceId,label}', () => {
        salvarDispositivoPreferido(CHAVE_MIC, { deviceId: 'abc', label: 'HyperX' });
        expect(JSON.parse(localStorage.getItem(CHAVE_MIC))).toEqual({ deviceId: 'abc', label: 'HyperX' });
        expect(lerDispositivoPreferido(CHAVE_MIC)).toEqual({ deviceId: 'abc', label: 'HyperX' });
    });
    it('mic e fone ficam separados', () => {
        salvarDispositivoPreferido(CHAVE_MIC, { deviceId: 'm', label: 'Mic' });
        salvarDispositivoPreferido(CHAVE_FONE, { deviceId: 'f', label: 'Fone' });
        expect(lerDispositivoPreferido(CHAVE_MIC).deviceId).toBe('m');
        expect(lerDispositivoPreferido(CHAVE_FONE).deviceId).toBe('f');
    });
    it('label ausente vira string vazia', () => {
        salvarDispositivoPreferido(CHAVE_MIC, { deviceId: 'abc' });
        expect(lerDispositivoPreferido(CHAVE_MIC)).toEqual({ deviceId: 'abc', label: '' });
    });
    it('converte para string', () => {
        salvarDispositivoPreferido(CHAVE_MIC, { deviceId: 42, label: 7 });
        expect(lerDispositivoPreferido(CHAVE_MIC)).toEqual({ deviceId: '42', label: '7' });
    });
    it.each([[null], [undefined], [{ deviceId: '' }], [{ deviceId: 'default', label: 'Padrão' }], [{ label: 'só nome' }]])('salvar %j apaga a preferência', (v) => {
        salvarDispositivoPreferido(CHAVE_MIC, { deviceId: 'abc', label: 'X' });
        salvarDispositivoPreferido(CHAVE_MIC, v);
        expect(localStorage.getItem(CHAVE_MIC)).toBeNull();
        expect(lerDispositivoPreferido(CHAVE_MIC)).toBeNull();
    });
    it('sem nada salvo: null', () => {
        expect(lerDispositivoPreferido(CHAVE_MIC)).toBeNull();
    });
    it('JSON inválido: null (sem lançar)', () => {
        localStorage.setItem(CHAVE_MIC, '{quebrado');
        expect(() => lerDispositivoPreferido(CHAVE_MIC)).not.toThrow();
        expect(lerDispositivoPreferido(CHAVE_MIC)).toBeNull();
    });
    it.each(['"texto"', '42', 'null', 'true', '{}', '{"deviceId":"","label":""}', '[]'])('valor salvo %s sem id nem nome: null', (bruto) => {
        localStorage.setItem(CHAVE_MIC, bruto);
        expect(lerDispositivoPreferido(CHAVE_MIC)).toBeNull();
    });
    it('só com nome (id esquecido) ainda vale', () => {
        localStorage.setItem(CHAVE_MIC, JSON.stringify({ label: 'HyperX' }));
        expect(lerDispositivoPreferido(CHAVE_MIC)).toEqual({ deviceId: '', label: 'HyperX' });
    });
    it('localStorage indisponível: ler devolve null e salvar não lança', () => {
        vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('bloqueado'); });
        vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('cheio'); });
        expect(lerDispositivoPreferido(CHAVE_MIC)).toBeNull();
        expect(() => salvarDispositivoPreferido(CHAVE_MIC, { deviceId: 'a', label: 'b' })).not.toThrow();
    });
    it('rótulo unicode/longo é preservado', () => {
        const longo = '🎧 Fone Ção '.repeat(200);
        salvarDispositivoPreferido(CHAVE_FONE, { deviceId: 'f', label: longo });
        expect(lerDispositivoPreferido(CHAVE_FONE).label).toBe(longo);
    });
});

describe('acharDispositivo', () => {
    const lista = [mic('id1', 'Microfone USB'), mic('id2', 'HyperX Cloud')];
    it('acha pelo id', () => {
        expect(acharDispositivo(lista, { deviceId: 'id2', label: 'outro nome' })).toBe('id2');
    });
    it('id mudou: acha pelo nome (sem diferenciar maiúsculas nem espaços nas pontas)', () => {
        expect(acharDispositivo(lista, { deviceId: 'velho', label: '  hyperx CLOUD ' })).toBe('id2');
    });
    it('id tem prioridade sobre o nome', () => {
        expect(acharDispositivo(lista, { deviceId: 'id1', label: 'HyperX Cloud' })).toBe('id1');
    });
    it('não ligado: null', () => {
        expect(acharDispositivo(lista, { deviceId: 'x', label: 'Outro' })).toBeNull();
    });
    it('nome vazio não casa com aparelho sem nome', () => {
        expect(acharDispositivo([mic('a', '')], { deviceId: 'x', label: '' })).toBeNull();
    });
    it('preferido null / lista inválida: null', () => {
        expect(acharDispositivo(lista, null)).toBeNull();
        expect(acharDispositivo(null, { deviceId: 'id1' })).toBeNull();
        expect(acharDispositivo('lista', { deviceId: 'id1' })).toBeNull();
    });
    it('itens nulos na lista não quebram', () => {
        expect(acharDispositivo([null, mic('a', 'X')], { deviceId: 'zz', label: 'x' })).toBe('a');
    });
});

describe('micParaUsar', () => {
    const lista = [mic('default', 'Padrão - Stereo Mix'), mic('real', 'Microfone USB'), mic('cabo', 'CABLE Output'), mic('hx', 'HyperX')];
    it('preferido ligado vence o aberto', () => {
        expect(micParaUsar(lista, { deviceId: 'hx', label: 'HyperX' }, 'real')).toBe('hx');
    });
    it('preferido com id novo é achado pelo nome', () => {
        expect(micParaUsar(lista, { deviceId: 'antigo', label: 'hyperx' }, 'real')).toBe('hx');
    });
    it('preferido desligado: mantém o aberto se for de verdade', () => {
        expect(micParaUsar(lista, { deviceId: 'sumiu', label: 'Sumiu' }, 'real')).toBe('real');
    });
    it('sem preferido: mantém o aberto se for de verdade', () => {
        expect(micParaUsar(lista, null, 'hx')).toBe('hx');
    });
    it('aberto é virtual: vai para o melhor mic de verdade', () => {
        expect(micParaUsar(lista, null, 'cabo')).toBe('real');
        expect(micParaUsar(lista, null, 'default')).toBe('real');
    });
    it('aberto não está na lista: melhor mic de verdade', () => {
        expect(micParaUsar(lista, null, 'fantasma')).toBe('real');
    });
    it('aberto sem nome (sem permissão) é mantido', () => {
        expect(micParaUsar([mic('a', ''), mic('b', '')], null, 'b')).toBe('b');
    });
    it('lista vazia: devolve o aberto, ou null', () => {
        expect(micParaUsar([], null, 'x')).toBe('x');
        expect(micParaUsar([], null, '')).toBeNull();
        expect(micParaUsar(null, null, undefined)).toBeNull();
    });
    it('todas virtuais e aberto virtual: a primeira da lista', () => {
        expect(micParaUsar([mic('a', 'Stereo Mix'), mic('b', 'CABLE')], null, 'b')).toBe('a');
    });
});

describe('foneParaUsar', () => {
    const saidas = [out('default', 'Padrão'), out('fone', 'Headset'), out('cx', 'Caixas')];
    it('preferido ligado', () => {
        expect(foneParaUsar(saidas, { deviceId: 'cx', label: 'Caixas' })).toBe('cx');
    });
    it('preferido pelo nome', () => {
        expect(foneParaUsar(saidas, { deviceId: 'velho', label: 'HEADSET' })).toBe('fone');
    });
    it('preferido desligado ou ausente: a primeira saída', () => {
        expect(foneParaUsar(saidas, { deviceId: 'x', label: 'y' })).toBe('default');
        expect(foneParaUsar(saidas, null)).toBe('default');
    });
    it('sem saídas: string vazia (padrão do sistema)', () => {
        expect(foneParaUsar([], null)).toBe('');
        expect(foneParaUsar(null, { deviceId: 'x' })).toBe('');
        expect(foneParaUsar([{ label: 'sem id' }], null)).toBe('');
    });
});

describe('podeEscolherSaida', () => {
    let original;
    beforeEach(() => { original = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'setSinkId'); });
    afterEach(() => {
        if (original) Object.defineProperty(HTMLMediaElement.prototype, 'setSinkId', original);
        else delete HTMLMediaElement.prototype.setSinkId;
    });
    it('true quando HTMLMediaElement tem setSinkId', () => {
        HTMLMediaElement.prototype.setSinkId = function () { return Promise.resolve(); };
        expect(podeEscolherSaida()).toBe(true);
    });
    it('false sem setSinkId', () => {
        delete HTMLMediaElement.prototype.setSinkId;
        expect(podeEscolherSaida()).toBe(false);
    });
    it('false quando setSinkId não é função', () => {
        HTMLMediaElement.prototype.setSinkId = 'nope';
        expect(podeEscolherSaida()).toBe(false);
    });
});

describe('rotuloDoDispositivo', () => {
    it('devolve o nome do aparelho pelo id', () => {
        expect(rotuloDoDispositivo([mic('a', 'Mic A'), mic('b', 'Mic B')], 'b')).toBe('Mic B');
    });
    it('id desconhecido, lista inválida ou sem nome: string vazia', () => {
        expect(rotuloDoDispositivo([mic('a', 'Mic A')], 'z')).toBe('');
        expect(rotuloDoDispositivo(null, 'a')).toBe('');
        expect(rotuloDoDispositivo([mic('a')], 'a')).toBe('');
        expect(rotuloDoDispositivo([null, mic('a', 'X')], 'a')).toBe('X');
    });
});
