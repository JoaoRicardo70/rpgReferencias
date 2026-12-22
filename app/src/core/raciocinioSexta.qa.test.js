import { describe, it, expect } from 'vitest';
import {
    NIVEIS_RACIOCINIO, ROTULOS_RACIOCINIO, DICAS_RACIOCINIO, RODADAS_NORMAIS, RODADAS_PROFUNDAS,
    nivelDoPedido, familiaDoModelo, configuracaoDePensamento, rodadasDoNivel, pensamentoLongo, erroDePensamento,
} from './raciocinioSexta';

describe('constantes', () => {
    it('todo nivel tem rotulo e dica', () => {
        NIVEIS_RACIOCINIO.forEach(n => { expect(ROTULOS_RACIOCINIO[n]).toBeTruthy(); expect(DICAS_RACIOCINIO[n]).toBeTruthy(); });
    });
});

describe('nivelDoPedido', () => {
    it.each(['oi', 'Oii!', 'olá', 'oi sexta', 'Oi, Sexta-Feira!', 'bom dia', 'boa noite sexta', 'obrigada', 'muito obrigada', 'Muito obrigado, Sexta!', 'valeu', 'kkkk', 'até mais', 'e aí', '  tchau  '])
    ('cumprimento "%s" -> rapido', (t) => expect(nivelDoPedido(t)).toBe('rapido'));
    it.each(['sim', 'ok', 'pode aplicar', 'não', 'quem está na cena?'])('"%s" -> equilibrado', (t) => expect(nivelDoPedido(t)).toBe('equilibrado'));
    it.each(['crie um npc', 'faz uma técnica de fogo', 'faz isso', 'FAÇA agora', 'criação nova', 'calcule o dano', 'qual o cálculo?', 'compare os dois', 'qual a estratégia?', 'análise da mesa', 'mecânica nova', 'por que isso?', 'porquê', 'como funciona a fadiga', 'me dá follow-ups', 'tier list', 'várias coisas', 'oi, crie um item', '(crie)', 'TÉCNICAS'])
    ('"%s" -> profundo', (t) => expect(nivelDoPedido(t)).toBe('profundo'));
    it.each(['a montanha é alta', 'a criança chorou', 'o gerente saiu', 'que façanha', 'satisfaz', 'danoninho', 'recriação'])
    ('parecida "%s" nao e profundo', (t) => expect(nivelDoPedido(t)).toBe('equilibrado'));
    it('limite de 280 caracteres (depois do trim)', () => {
        expect(nivelDoPedido('x'.repeat(280))).toBe('equilibrado');
        expect(nivelDoPedido('x'.repeat(281))).toBe('profundo');
        expect(nivelDoPedido(`  ${'x'.repeat(280)}  `)).toBe('equilibrado');
    });
    it('anexo -> profundo, mesmo sem texto ou com cumprimento', () => {
        expect(nivelDoPedido('', { comAnexo: true })).toBe('profundo');
        expect(nivelDoPedido('oi', { comAnexo: true })).toBe('profundo');
    });
    it.each([undefined, null, '', '   '])('vazio (%s) -> equilibrado', (t) => expect(nivelDoPedido(t)).toBe('equilibrado'));
    it('preferencia fixa vence o conteudo e o anexo', () => {
        expect(nivelDoPedido('crie um npc', { preferencia: 'rapido', comAnexo: true })).toBe('rapido');
        expect(nivelDoPedido('oi', { preferencia: 'profundo' })).toBe('profundo');
        expect(nivelDoPedido('oi', { preferencia: 'equilibrado' })).toBe('equilibrado');
    });
    it.each(['auto', 'turbo', '', null, undefined])('preferencia %s decide pelo conteudo', (p) => expect(nivelDoPedido('oi', { preferencia: p })).toBe('rapido'));
});

describe('familiaDoModelo', () => {
    it.each([['gemini-3.8-flash', 'g3'], ['gemini-3-pro', 'g3'], ['gemini-4.0', 'g3'], ['GEMINI-2.5-Flash', 'g25'], ['models/gemini-2.5-pro', 'g25'],
        ['gemini-2.0-flash', 'antigo'], ['gemini-2-flash', 'antigo'], ['gemini-1.5-pro', 'antigo'], ['gemini-flash-latest', 'g3'], ['', 'g3'], [null, 'g3']])
    ('%s -> %s', (m, f) => expect(familiaDoModelo(m)).toBe(f));
});

describe('configuracaoDePensamento', () => {
    it.each([['rapido', 'low'], ['equilibrado', 'medium'], ['profundo', 'high'], ['lixo', 'medium'], [undefined, 'medium']])
    ('g3 %s -> %s', (n, l) => expect(configuracaoDePensamento('gemini-3.8-flash', n)).toEqual({ thinkingConfig: { thinkingLevel: l } }));
    it.each([
        ['gemini-2.5-flash', 'rapido', 1024], ['gemini-2.5-flash', 'equilibrado', -1], ['gemini-2.5-flash', 'profundo', 24576],
        ['gemini-2.5-pro', 'rapido', -1], ['gemini-2.5-pro', 'profundo', 24576],
        ['gemini-2.5-flash-lite', 'rapido', 0], ['gemini-2.5-flash-lite', 'equilibrado', -1], ['gemini-2.5-flash-lite', 'profundo', 24576],
        ['gemini-2.5-flash-preview-05-20', 'rapido', 1024],
    ])('%s %s -> %i', (m, n, b) => expect(configuracaoDePensamento(m, n)).toEqual({ thinkingConfig: { thinkingBudget: b } }));
    it.each(['gemini-2.0-flash', 'gemini-1.5-pro'])('antigo %s -> null', (m) => expect(configuracaoDePensamento(m, 'profundo')).toBeNull());
});

describe('rodadasDoNivel / pensamentoLongo / erroDePensamento', () => {
    it('rodadas', () => {
        expect(rodadasDoNivel('profundo')).toBe(RODADAS_PROFUNDAS);
        ['rapido', 'equilibrado', undefined].forEach(n => expect(rodadasDoNivel(n)).toBe(RODADAS_NORMAIS));
    });
    it('pensamentoLongo', () => {
        expect(pensamentoLongo({ thinkingConfig: { thinkingLevel: 'high' } })).toBe(true);
        expect(pensamentoLongo({ thinkingConfig: { thinkingLevel: 'HIGH' } })).toBe(true);
        expect(pensamentoLongo({ thinkingConfig: { thinkingBudget: 24576 } })).toBe(true);
        [null, undefined, {}, { thinkingConfig: {} }, { thinkingConfig: { thinkingLevel: 'medium' } }, { thinkingConfig: { thinkingBudget: -1 } }, { thinkingConfig: { thinkingBudget: 8192 } }]
            .forEach(g => expect(pensamentoLongo(g)).toBe(false));
    });
    it('erroDePensamento', () => {
        expect(erroDePensamento(400, 'Thinking level is not supported')).toBe(true);
        expect(erroDePensamento('400', 'thinkingBudget out of range')).toBe(true);
        expect(erroDePensamento(400, 'API key not valid')).toBe(false);
        expect(erroDePensamento(500, 'thinking')).toBe(false);
        expect(erroDePensamento(400)).toBe(false);
    });
});
