import { describe, it, expect } from 'vitest';
import {
    VOZ_AZURE_PADRAO, VOZES_AZURE, IDS_VOZES_AZURE, normalizarRegiaoAzure, urlVozAzure, limparParaXml, escaparXml, ritmoAzure,
    montarSsmlAzure, cabecalhosAzure, pausaDepoisDoErroAzure, mensagemErroAzure, FORMATO_AZURE,
} from './vozAzure';
import { pausaDepoisDoErro } from './vozNeural';
import { PADROES_CONFIG, OPCOES_ENUM_CONFIG, lerConfig } from './configuracoes';

describe('regiao e url', () => {
    it.each([['Brazil South', 'brazilsouth'], ['brazil-south', 'brazilsouth'], ['brazilsouth', 'brazilsouth'], ['  EastUS ', 'eastus'], ['eastus2', 'eastus2']])('%s -> %s', (i, o) => {
        expect(normalizarRegiaoAzure(i)).toBe(o);
    });
    it.each([[''], [null], [undefined], ['ab'], ['1abc'], ['---'], ['a'.repeat(31)], [123456]])('invalida %s', (i) => {
        expect(normalizarRegiaoAzure(i)).toBe('');
    });
    it('regiao com injecao de host nao passa', () => {
        expect(normalizarRegiaoAzure('evil.com/x')).toBe('evilcomx');
        expect(urlVozAzure('evil.com/x')).toBe('https://evilcomx.tts.speech.microsoft.com/cognitiveservices/v1');
    });
    it('url', () => {
        expect(urlVozAzure('Brazil South')).toBe('https://brazilsouth.tts.speech.microsoft.com/cognitiveservices/v1');
        expect(urlVozAzure('')).toBe('');
    });
});

describe('xml', () => {
    it('escapa os 5 caracteres', () => {
        expect(escaparXml(`<a href="x">Tom & 'Jerry'</a>`)).toBe('&lt;a href=&quot;x&quot;&gt;Tom &amp; &apos;Jerry&apos;&lt;/a&gt;');
    });
    it('& nao dupla-escapa ordem correta', () => {
        expect(escaparXml('&lt;')).toBe('&amp;lt;');
    });
    it('remove controles e surrogates soltos, mantem emoji e quebras', () => {
        expect(limparParaXml('a\u0000b\u0008c\u000Bd\u001Fe')).toBe('a b c d e');
        expect(limparParaXml('a\tb\nc\rd')).toBe('a\tb\nc\rd');
        expect(limparParaXml('x\uD800y')).toBe('x y');
        expect(limparParaXml('x\uDC00y')).toBe('x y');
        expect(limparParaXml('ok 😀 ação')).toBe('ok 😀 ação');
        expect(limparParaXml('a\uFFFEb\uFFFFc')).toBe('a b c');
    });
    it('null/undefined/numero', () => {
        expect(limparParaXml(null)).toBe('');
        expect(escaparXml(undefined)).toBe('');
        expect(escaparXml(42)).toBe('42');
    });
});

describe('ritmo', () => {
    it.each([[1, '+0%'], [1.2, '+20%'], [0.8, '-20%'], [5, '+80%'], [0.1, '-40%'], [0, '+0%'], [-1, '+0%'], ['x', '+0%'], [NaN, '+0%'], [undefined, '+0%'], [Infinity, '+0%']])('%s -> %s', (v, r) => {
        expect(ritmoAzure(v)).toBe(r);
    });
});

describe('ssml', () => {
    it('monta com voz valida e ritmo', () => {
        const s = montarSsmlAzure({ texto: 'Oi & tchau', voz: 'pt-BR-ThalitaMultilingualNeural', velocidade: 1.2 });
        expect(s).toContain('<voice name="pt-BR-ThalitaMultilingualNeural">');
        expect(s).toContain('rate="+20%"');
        expect(s).toContain('Oi &amp; tchau');
        expect(s).toContain('xml:lang="pt-BR"');
    });
    it('voz fora da whitelist (inclusive injecao) vira Francisca', () => {
        const s = montarSsmlAzure({ texto: 'x', voz: '"><evil/>' });
        expect(s).toContain(`name="${VOZ_AZURE_PADRAO}"`);
        expect(s).not.toContain('evil');
        expect(montarSsmlAzure()).toContain(VOZ_AZURE_PADRAO);
    });
    it('texto com tags nao quebra o xml', () => {
        const s = montarSsmlAzure({ texto: '</prosody><x/>' });
        expect(s).not.toContain('<x/>');
    });
    it('todas as vozes da lista sao aceitas', () => {
        VOZES_AZURE.forEach(v => expect(montarSsmlAzure({ texto: 'a', voz: v.id })).toContain(`name="${v.id}"`));
        expect(IDS_VOZES_AZURE).toContain(VOZ_AZURE_PADRAO);
    });
});

describe('cabecalhos, pausas, mensagens', () => {
    it('cabecalhos', () => {
        expect(cabecalhosAzure('  K  ')).toEqual({ 'Ocp-Apim-Subscription-Key': 'K', 'Content-Type': 'application/ssml+xml', 'X-Microsoft-OutputFormat': FORMATO_AZURE });
        expect(cabecalhosAzure(null)['Ocp-Apim-Subscription-Key']).toBe('');
    });
    it('pausas', () => {
        expect(pausaDepoisDoErroAzure(429)).toBe(20000);
        expect(pausaDepoisDoErroAzure(401)).toBe(600000);
        expect(pausaDepoisDoErroAzure(403)).toBe(600000);
        expect(pausaDepoisDoErroAzure(400)).toBe(600000);
        expect(pausaDepoisDoErroAzure(404)).toBe(600000);
        expect(pausaDepoisDoErroAzure(500)).toBe(15000);
        expect(pausaDepoisDoErroAzure(0)).toBe(15000);
    });
    it('mensagens', () => {
        [401, 403, 429, 400, 404].forEach(s => expect(mensagemErroAzure(s)).toMatch(/\S{3,}/));
        expect(mensagemErroAzure(401)).toMatch(/chave/);
        expect(mensagemErroAzure(404)).toMatch(/regi/);
        expect(mensagemErroAzure(503)).toBe('erro 503');
        expect(mensagemErroAzure(0)).toBe('sem conexão');
        expect(mensagemErroAzure()).toBe('sem conexão');
    });
});

describe('pausaDepoisDoErro (Gemini) - cota diaria', () => {
    it.each(['Quota exceeded per day', 'GenerateRequestsPerDay limit', 'daily quota', 'limite por dia', 'RequestsPerDayPerProject'])('429 + "%s" = 1h', (m) => {
        expect(pausaDepoisDoErro(429, m)).toBe(3600000);
    });
    it('429 sem mensagem ou mensagem por minuto = 1 min', () => {
        expect(pausaDepoisDoErro(429)).toBe(60000);
        expect(pausaDepoisDoErro(429, 'per minute')).toBe(60000);
        expect(pausaDepoisDoErro(429, null)).toBe(60000);
    });
    it('outros status ignoram a mensagem diaria', () => {
        expect(pausaDepoisDoErro(500, 'per day')).toBe(15000);
        expect(pausaDepoisDoErro(403, 'daily')).toBe(600000);
    });
});

describe('configuracoes - voz', () => {
    it('padroes e enums', () => {
        expect(PADROES_CONFIG.vozSexta).toBe('azure');
        expect(PADROES_CONFIG.vozAzureNome).toBe(VOZ_AZURE_PADRAO);
        expect(OPCOES_ENUM_CONFIG.vozSexta).toEqual(['azure', 'neural', 'navegador']);
        expect(OPCOES_ENUM_CONFIG.vozAzureNome).toEqual(IDS_VOZES_AZURE);
    });
    it('lerConfig usa defaults, aceita validos e rejeita invalidos', () => {
        localStorage.clear();
        expect(lerConfig().vozSexta).toBe('azure');
        localStorage.setItem('rpg_config', JSON.stringify({ vozSexta: 'neural', vozAzureNome: 'pt-BR-LeilaNeural' }));
        expect(lerConfig()).toMatchObject({ vozSexta: 'neural', vozAzureNome: 'pt-BR-LeilaNeural' });
        localStorage.setItem('rpg_config', JSON.stringify({ vozSexta: 'xyz', vozAzureNome: 'en-US-Foo' }));
        expect(lerConfig()).toMatchObject({ vozSexta: 'azure', vozAzureNome: VOZ_AZURE_PADRAO });
        localStorage.setItem('rpg_config', JSON.stringify({ vozSexta: 'navegador' }));
        expect(lerConfig().vozSexta).toBe('navegador');
        localStorage.clear();
    });
});
