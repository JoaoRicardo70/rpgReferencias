import { describe, it, expect } from 'vitest';
import { golpesDepoisDe, temGatilhoDeGolpeNaLuta, estaNaLuta, EVENTO_GOLPE_NA_LUTA, JANELA_GOLPES_MS } from './golpesNaLuta';
import { normalizarGatilhos, coletarGatilhos, descreverEventoGatilho, descreverGatilho, EVENTOS_GATILHO } from './gatilhos';

const AGORA = 1_700_000_000_000;
const dano = (chave, extra = {}) => ({ tipo: 'dano', _chave: chave, ts: AGORA - 1000, ...extra });
const gat = (evento = { tipo: 'golpeNaLuta' }, extra = {}) => ({ id: 'g1', nome: 'Contar golpe', evento, acoes: [{ tipo: 'mensagem', texto: 'ok' }], passivo: true, ...extra });
const fichaCom = (gatilhos, extra = {}) => ({ iniciativa: 5, poderes: [{ id: 'p1', nome: 'Aura', ativa: false, gatilhos }], ...extra });

describe('golpesDepoisDe', () => {
    it('devolve so as chaves maiores que o marco, em ordem crescente mesmo com feed desordenado', () => {
        const feed = [dano('k5'), dano('k2'), dano('k9'), dano('k1'), dano('k7')];
        expect(golpesDepoisDe(feed, 'k2', AGORA)).toEqual(['k5', 'k7', 'k9']);
    });
    it('a chave igual ao marco nao conta de novo', () => {
        expect(golpesDepoisDe([dano('k3')], 'k3', AGORA)).toEqual([]);
    });
    it('so conta entradas do tipo dano', () => {
        const feed = [{ tipo: 'sistema', _chave: 'k5', ts: AGORA }, { tipo: 'skill', _chave: 'k6', ts: AGORA }, { tipo: 'ataque', _chave: 'k7', ts: AGORA }, dano('k8')];
        expect(golpesDepoisDe(feed, 'k1', AGORA)).toEqual(['k8']);
    });
    it('sem marco devolve vazio (nada do historico conta)', () => {
        expect(golpesDepoisDe([dano('k5')], '', AGORA)).toEqual([]);
        expect(golpesDepoisDe([dano('k5')], undefined, AGORA)).toEqual([]);
        expect(golpesDepoisDe([dano('k5')], null, AGORA)).toEqual([]);
    });
    it('entrada velha (mais de 2h) e ignorada; no limite exato ainda conta', () => {
        const feed = [dano('k5', { ts: AGORA - JANELA_GOLPES_MS - 1 }), dano('k6', { ts: AGORA - JANELA_GOLPES_MS }), dano('k7', { ts: AGORA - 60_000 })];
        expect(golpesDepoisDe(feed, 'k1', AGORA)).toEqual(['k6', 'k7']);
    });
    it('janela e de 2 horas', () => { expect(JANELA_GOLPES_MS).toBe(7_200_000); });
    it('entrada sem ts conta (nao e tratada como velha)', () => {
        const feed = [{ tipo: 'dano', _chave: 'k5' }, { tipo: 'dano', _chave: 'k6', ts: undefined }, { tipo: 'dano', _chave: 'k8', ts: 'lixo' }];
        expect(golpesDepoisDe(feed, 'k1', AGORA)).toEqual(['k5', 'k6', 'k8']);
    });
    // DEFEITO CONHECIDO (golpesNaLuta.js:19): Number(null) = 0, entao ts:null parece de 1970 e o golpe e descartado. it.fails: passa a falhar quando for corrigido.
    it('entrada com ts null deveria contar como sem ts', () => {
        expect(golpesDepoisDe([{ tipo: 'dano', _chave: 'k7', ts: null }], 'k1', AGORA)).toEqual(['k7']);
    });
    it('feed invalido ou com entradas nulas nao quebra', () => {
        expect(golpesDepoisDe(null, 'k1', AGORA)).toEqual([]);
        expect(golpesDepoisDe(undefined, 'k1', AGORA)).toEqual([]);
        expect(golpesDepoisDe('x', 'k1', AGORA)).toEqual([]);
        expect(golpesDepoisDe({}, 'k1', AGORA)).toEqual([]);
        expect(golpesDepoisDe([null, undefined, 7, 'a', dano('k5')], 'k1', AGORA)).toEqual(['k5']);
    });
    it('entrada sem _chave e ignorada', () => {
        expect(golpesDepoisDe([{ tipo: 'dano', ts: AGORA }, dano('k5')], 'k1', AGORA)).toEqual(['k5']);
    });
    it('nao muta o feed', () => {
        const feed = [dano('k9'), dano('k5')];
        const copia = JSON.parse(JSON.stringify(feed));
        golpesDepoisDe(feed, 'k1', AGORA);
        expect(feed).toEqual(copia);
    });
    it('agora padrao e Date.now()', () => {
        const feed = [dano('k5', { ts: Date.now() - 1000 }), dano('k6', { ts: Date.now() - JANELA_GOLPES_MS - 5000 })];
        expect(golpesDepoisDe(feed, 'k1')).toEqual(['k5']);
    });
    it('chaves reais do Firebase (push ids) ordenam por tempo', () => {
        const feed = [dano('-Nzzz2'), dano('-Nzzz1'), dano('-Nzzz3')];
        expect(golpesDepoisDe(feed, '-Nzzz1', AGORA)).toEqual(['-Nzzz2', '-Nzzz3']);
    });
});

describe('estaNaLuta / temGatilhoDeGolpeNaLuta', () => {
    it('iniciativa > 0 esta na luta', () => {
        expect(estaNaLuta({ iniciativa: 1 })).toBe(true);
        expect(estaNaLuta({ iniciativa: '12' })).toBe(true);
    });
    it.each([[0], [-3], [undefined], [null], ['abc'], [NaN]])('iniciativa %j nao esta na luta', (i) => {
        expect(estaNaLuta({ iniciativa: i })).toBe(false);
    });
    it('ficha nula nao esta na luta', () => { expect(estaNaLuta(null)).toBe(false); expect(estaNaLuta(undefined)).toBe(false); });
    it('detecta gatilho passivo de golpeNaLuta mesmo com o Poder desligado', () => {
        expect(temGatilhoDeGolpeNaLuta(fichaCom([gat()]))).toBe(true);
    });
    it('gatilho nao passivo so conta com o Poder ligado', () => {
        const g = gat({ tipo: 'golpeNaLuta' }, { passivo: false });
        expect(temGatilhoDeGolpeNaLuta(fichaCom([g]))).toBe(false);
        const f = fichaCom([g]); f.poderes[0].ativa = true;
        expect(temGatilhoDeGolpeNaLuta(f)).toBe(true);
    });
    it('gatilho de outro evento nao conta', () => {
        expect(temGatilhoDeGolpeNaLuta(fichaCom([gat({ tipo: 'turnoInicio' })]))).toBe(false);
    });
    it('ficha vazia ou nula nao quebra', () => {
        expect(temGatilhoDeGolpeNaLuta({})).toBe(false);
        expect(temGatilhoDeGolpeNaLuta(null)).toBe(false);
    });
    it('constante do evento', () => { expect(EVENTO_GOLPE_NA_LUTA).toBe('golpeNaLuta'); });
});

describe('gatilhos.js: evento golpeNaLuta', () => {
    it('esta no catalogo na fase depois', () => {
        const e = EVENTOS_GATILHO.find(x => x.id === 'golpeNaLuta');
        expect(e).toBeTruthy();
        expect(e.fase).toBe('depois');
        expect(e.rotulo).toBe('Quando qualquer um acertar um golpe na luta');
    });
    it('normaliza mantendo so o tipo (campos extras caem)', () => {
        const { gatilhos, descartados } = normalizarGatilhos([gat({ tipo: 'golpeNaLuta', nivel: 'fatal', lixo: 1 })]);
        expect(descartados).toEqual([]);
        expect(gatilhos).toHaveLength(1);
        expect(gatilhos[0].evento).toEqual({ tipo: 'golpeNaLuta' });
    });
    it('nao e descartado como evento desconhecido', () => {
        expect(normalizarGatilhos([gat()]).descartados).toEqual([]);
    });
    it('descreve o evento em texto', () => {
        expect(descreverEventoGatilho({ tipo: 'golpeNaLuta' })).toBe('Quando qualquer um acertar um golpe na luta');
    });
    it('descreverGatilho inclui a frase do evento', () => {
        const g = normalizarGatilhos([gat()]).gatilhos[0];
        expect(descreverGatilho(g)).toContain('Quando qualquer um acertar um golpe na luta');
    });
    it('coletarGatilhos o devolve com a fonte do Poder', () => {
        const l = coletarGatilhos(fichaCom([gat()]));
        expect(l).toHaveLength(1);
        expect(l[0].gatilho.evento.tipo).toBe('golpeNaLuta');
        expect(l[0].fonte).toMatchObject({ tipo: 'poder', id: 'p1' });
    });
});
