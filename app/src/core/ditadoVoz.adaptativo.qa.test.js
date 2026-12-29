import { describe, it, expect } from 'vitest';
import {
    modoDoDitado, avancarDetector, normalizarVolume,
    NIVEL_DE_FALA, NIVEL_MINIMO_DE_FALA, PISO_SILENCIO_DIGITAL, FATOR_SOBRE_O_PISO, ESPERA_SEM_FALA, SILENCIO_PARA_PARAR,
} from './ditadoVoz';

// Passa uma sequência de níveis pelo detector (um trecho a cada `passo` ms) e devolve o estado final.
const rodar = (niveis, { passo = 100, cfg, estado = null } = {}) => {
    let e = estado;
    niveis.forEach((n, i) => { e = avancarDetector(e, n, (i + 1) * passo, cfg); });
    return e;
};

describe('modoDoDitado com micEscolhido', () => {
    const base = { temReconhecimento: true, temGravacao: true, iaConfigurada: true, desktop: false, falhouAntes: false };
    it('mic escolhido + gravação + IA → gemini (mesmo com o reconhecimento do navegador disponível)', () => {
        expect(modoDoDitado({ ...base, micEscolhido: true })).toBe('gemini');
    });
    it('sem mic escolhido e sem chamada da mesa → navegador (comportamento antigo)', () => {
        expect(modoDoDitado(base)).toBe('navegador');
        expect(modoDoDitado({ ...base, micEscolhido: false, naChamadaDaMesa: false })).toBe('navegador');
    });
    it('na chamada da mesa → gemini (continua valendo)', () => {
        expect(modoDoDitado({ ...base, naChamadaDaMesa: true })).toBe('gemini');
    });
    it.each([
        ['sem gravação', { temGravacao: false }],
        ['sem IA configurada', { iaConfigurada: false }],
    ])('mic escolhido mas %s → cai no navegador', (_n, extra) => {
        expect(modoDoDitado({ ...base, micEscolhido: true, ...extra })).toBe('navegador');
    });
    it('mic escolhido sem gravação e sem reconhecimento → null', () => {
        expect(modoDoDitado({ ...base, temReconhecimento: false, temGravacao: false, micEscolhido: true })).toBeNull();
    });
    it('desktop/falhou antes sem mic escolhido → gemini como antes', () => {
        expect(modoDoDitado({ ...base, desktop: true })).toBe('gemini');
        expect(modoDoDitado({ ...base, falhouAntes: true })).toBe('gemini');
    });
    it('valores "truthy" não booleanos também contam', () => {
        expect(modoDoDitado({ ...base, micEscolhido: 'abc' })).toBe('gemini');
        expect(modoDoDitado({ ...base, micEscolhido: 0 })).toBe('navegador');
    });
});

describe('avancarDetector — piso e pico', () => {
    it('constantes coerentes', () => {
        expect(NIVEL_DE_FALA).toBe(0.02);
        expect(NIVEL_MINIMO_DE_FALA).toBe(0.006);
        expect(PISO_SILENCIO_DIGITAL).toBe(0.0005);
        expect(FATOR_SOBRE_O_PISO).toBe(4);
    });
    it('primeiro trecho audível vira o piso; pico guarda o maior nível', () => {
        const e = avancarDetector(null, 0.003, 100);
        expect(e.piso).toBe(0.003);
        expect(e.pico).toBe(0.003);
        const e2 = avancarDetector(e, 0.001, 200);
        expect(e2.piso).toBe(0.001);
        expect(e2.pico).toBe(0.003);
    });
    it('silêncio digital (< 0,0005) não mexe no piso, mas o pico ainda é calculado', () => {
        const e = rodar([0, 0.0001, 0.0004]);
        expect(e.piso).toBeUndefined();
        expect(e.pico).toBeCloseTo(0.0004);
        const e2 = rodar([0.002, 0, 0, 0], { estado: null });
        expect(e2.piso).toBe(0.002);
    });
    it('exatamente 0,0005 já conta para o piso', () => {
        expect(avancarDetector(null, PISO_SILENCIO_DIGITAL, 100).piso).toBe(PISO_SILENCIO_DIGITAL);
    });
    it('piso sobe no máximo 2% por trecho quando o ambiente fica mais barulhento', () => {
        let e = avancarDetector(null, 0.002, 100);
        e = avancarDetector(e, 0.01, 200);
        expect(e.piso).toBeCloseTo(0.002 * 1.02, 10);
        e = avancarDetector(e, 0.01, 300);
        expect(e.piso).toBeCloseTo(0.002 * 1.02 * 1.02, 10);
    });
    it('pico = 0 quando nunca chega som', () => {
        const e = rodar(new Array(10).fill(0));
        expect(e.pico).toBe(0);
        expect(e.falou).toBe(false);
    });
});

describe('avancarDetector — limiar adaptativo', () => {
    it('sem piso medido vale o teto (0,02): 0,019 não conta, 0,02 conta na hora', () => {
        expect(rodar([0, 0.019, 0.019]).falou).toBe(false);
        // Primeiro trecho audível já em 0,02: piso = 0,02 → limiar = min(0,02, 0,08) = 0,02 → conta.
        const e = avancarDetector(null, 0.02, 100);
        expect(e.falou).toBe(true);
        expect(e.ultimaFala).toBe(100);
    });
    it('fala baixa num quarto silencioso conta depois de 2 trechos seguidos acima do limiar adaptativo', () => {
        // piso 0,002 → limiar 0,008; voz a 0,01 (abaixo do teto antigo).
        let e = avancarDetector(null, 0.002, 100);
        e = avancarDetector(e, 0.01, 200);
        expect(e.falou).toBe(false);
        expect(e.acima).toBe(1);
        e = avancarDetector(e, 0.01, 300);
        expect(e.falou).toBe(true);
        expect(e.ultimaFala).toBe(300);
    });
    it('um estalo isolado na faixa baixa não vira fala (contador zera abaixo do limiar)', () => {
        const e = rodar([0.002, 0.01, 0.002, 0.01, 0.002, 0.01]);
        expect(e.falou).toBe(false);
        expect(e.acima).toBe(1);
    });
    it('contador `acima` zera quando cai abaixo do limiar', () => {
        let e = rodar([0.002, 0.01]);
        expect(e.acima).toBe(1);
        e = avancarDetector(e, 0.001, 300);
        expect(e.acima).toBe(0);
    });
    it('limiar nunca desce abaixo de 0,006 (piso muito baixo)', () => {
        // piso 0,001 → 4x = 0,004 → clamp para 0,006.
        expect(rodar([0.001, 0.0055, 0.0055, 0.0055]).falou).toBe(false);
        expect(rodar([0.001, 0.006, 0.006]).falou).toBe(true);
    });
    it('limiar nunca passa de 0,02 (ambiente barulhento)', () => {
        // piso 0,01 → 4x = 0,04 → clamp para 0,02: voz a 0,02 conta na hora.
        const e = rodar([0.01, 0.02]);
        expect(e.falou).toBe(true);
        expect(rodar([0.01, 0.019, 0.019, 0.019]).falou).toBe(false);
    });
    it('nível ≥ 0,02 conta na hora mesmo com o adaptativo mais baixo', () => {
        const e = rodar([0.002, 0.03]);
        expect(e.falou).toBe(true);
        expect(e.acima).toBe(1);
    });
    it('primeiro trecho audível já é a voz baixa: o piso fica alto e ela não conta (volta ao teto antigo)', () => {
        expect(rodar([0, 0, 0.01, 0.01, 0.01]).falou).toBe(false);
    });
    it('com cfg.nivelDeFala fixo conta na hora (sem exigir 2 trechos)', () => {
        const e = avancarDetector(null, 0.01, 100, { nivelDeFala: 0.01 });
        expect(e.falou).toBe(true);
        expect(avancarDetector(null, 0.009, 100, { nivelDeFala: 0.01 }).falou).toBe(false);
    });
    it('cfg.nivelDeFala fixo ignora o piso (um limiar alto não é rebaixado)', () => {
        expect(rodar([0.002, 0.03, 0.03], { cfg: { nivelDeFala: 0.05 } }).falou).toBe(false);
    });
    it('cfg.nivelDeFala = 0 (falsy, mas definido) é respeitado', () => {
        expect(avancarDetector(null, 0, 100, { nivelDeFala: 0 }).falou).toBe(true);
    });
});

describe('avancarDetector — paradas com a faixa baixa', () => {
    it('falou baixo e calou → silencio depois de SILENCIO_PARA_PARAR', () => {
        let e = rodar([0.002, 0.01, 0.01]); // falou em 300
        e = avancarDetector(e, 0.002, 300 + SILENCIO_PARA_PARAR - 1);
        expect(e.parar).toBeNull();
        e = avancarDetector(e, 0.002, 300 + SILENCIO_PARA_PARAR);
        expect(e.parar).toBe('silencio');
    });
    it('ruído baixo sem voz → sem-fala no tempo de espera', () => {
        let e = rodar([0.002, 0.003, 0.002]);
        e = avancarDetector(e, 0.002, ESPERA_SEM_FALA);
        expect(e.parar).toBe('sem-fala');
        expect(e.pico).toBe(0.003);
    });
    it('depois de parar, o estado congela (piso e pico não mudam)', () => {
        const parado = { falou: false, ultimaFala: 0, parar: 'sem-fala', piso: 0.002, pico: 0.003 };
        const e = avancarDetector(parado, 0.5, 99999);
        expect(e).toEqual(parado);
    });
});

describe('normalizarVolume', () => {
    it('fala baixa sobe até ~0,9 de pico', () => {
        const a = new Float32Array([0.1, -0.05, 0.02]);
        const s = normalizarVolume(a);
        expect(s).not.toBe(a);
        expect(s[0]).toBeCloseTo(0.9, 5);
        expect(s[1]).toBeCloseTo(-0.45, 5);
        expect(s[2]).toBeCloseTo(0.18, 5);
    });
    it('pico negativo também conta', () => {
        const s = normalizarVolume(new Float32Array([-0.1, 0.05]));
        expect(s[0]).toBeCloseTo(-0.9, 5);
    });
    it('nunca passa de 20x', () => {
        const s = normalizarVolume(new Float32Array([0.01, -0.005]));
        expect(s[0]).toBeCloseTo(0.2, 5);
        expect(s[1]).toBeCloseTo(-0.1, 5);
    });
    it('não mexe no que já está alto (pico ≥ alvo/3): devolve o mesmo array', () => {
        const a = new Float32Array([0.3, -0.1]);
        expect(normalizarVolume(a)).toBe(a);
        const b = new Float32Array([0.8]);
        expect(normalizarVolume(b)).toBe(b);
    });
    it('logo abaixo de alvo/3 já sobe', () => {
        const a = new Float32Array([0.29]);
        const s = normalizarVolume(a);
        expect(s).not.toBe(a);
        expect(s[0]).toBeCloseTo(0.9, 5);
    });
    it('só zeros → devolve o mesmo array', () => {
        const a = new Float32Array(10);
        expect(normalizarVolume(a)).toBe(a);
    });
    it('não altera a entrada', () => {
        const a = new Float32Array([0.1, 0.05]);
        normalizarVolume(a);
        expect(Array.from(a)).toEqual([Math.fround(0.1), Math.fround(0.05)]);
    });
    it('vazio / null / undefined', () => {
        const vazio = new Float32Array(0);
        expect(normalizarVolume(vazio)).toBe(vazio);
        expect(normalizarVolume(null)).toBeInstanceOf(Float32Array);
        expect(normalizarVolume(null)).toHaveLength(0);
        expect(normalizarVolume(undefined)).toHaveLength(0);
    });
    it('alvo e ganho máximo personalizados', () => {
        expect(normalizarVolume(new Float32Array([0.1]), 0.6)[0]).toBeCloseTo(0.6, 5);
        expect(normalizarVolume(new Float32Array([0.01]), 0.9, 5)[0]).toBeCloseTo(0.05, 5);
    });
    it('aceita array comum (sem Float32Array) e devolve Float32Array', () => {
        const s = normalizarVolume([0.1, 0.05]);
        expect(s).toBeInstanceOf(Float32Array);
        expect(s[0]).toBeCloseTo(0.9, 5);
    });
});
