import { describe, it, expect } from 'vitest';
import {
    HORAS, CLIMAS, climaDaCena, camposDoClima, misturar, ambienteComClima, quantidadeDeParticulas, textoDoClima,
} from './clima3D';
import { ambienteDaCena } from './arredores3D';

const HEX = /^#[0-9a-f]{6}$/;
const lum = (h) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)).reduce((a, b) => a + b, 0);
const BASE = { sol: '#fff1d0', forcaSol: 1.2, horizonte: '#bcd8f0', ceuTopo: '#4a8ad8', luzCeu: '#dfeeff', luzChao: '#506030', forcaAmbiente: 0.6 };

describe('clima3D - listas e climaDaCena', () => {
    it('HORAS e CLIMAS têm id e rótulo', () => {
        expect(HORAS.map(h => h.id)).toEqual(['dia', 'amanhecer', 'entardecer', 'noite']);
        expect(CLIMAS.map(c => c.id)).toEqual(['limpo', 'nublado', 'chuva', 'tempestade', 'neve', 'neblina']);
        [...HORAS, ...CLIMAS].forEach(x => expect(typeof x.rotulo).toBe('string'));
    });
    it('válidos passam; inválidos viram dia/limpo', () => {
        expect(climaDaCena({ hora: 'noite', clima: 'chuva' })).toEqual({ hora: 'noite', clima: 'chuva' });
        expect(climaDaCena({ hora: 'x', clima: 'y' })).toEqual({ hora: 'dia', clima: 'limpo' });
        expect(climaDaCena({ hora: 'noite' })).toEqual({ hora: 'noite', clima: 'limpo' });
        [null, undefined, {}, 'abc', 5].forEach(c => expect(climaDaCena(c)).toEqual({ hora: 'dia', clima: 'limpo' }));
    });
});

describe('clima3D - camposDoClima', () => {
    it('padrões viram null', () => {
        expect(camposDoClima('dia', 'limpo')).toEqual({ hora: null, clima: null });
        expect(camposDoClima()).toEqual({ hora: null, clima: null });
        expect(camposDoClima('lixo', 'lixo')).toEqual({ hora: null, clima: null });
    });
    it('não padrão é mantido', () => {
        expect(camposDoClima('noite', 'chuva')).toEqual({ hora: 'noite', clima: 'chuva' });
        expect(camposDoClima('dia', 'neve')).toEqual({ hora: null, clima: 'neve' });
        expect(camposDoClima('amanhecer', 'limpo')).toEqual({ hora: 'amanhecer', clima: null });
    });
});

describe('clima3D - misturar', () => {
    it('extremos e meio', () => {
        expect(misturar('#000000', '#ffffff', 0)).toBe('#000000');
        expect(misturar('#000000', '#ffffff', 1)).toBe('#ffffff');
        expect(misturar('#000000', '#ffffff', 0.5)).toBe('#808080');
        expect(misturar('#ff0000', '#0000ff', 0.5)).toBe('#800080');
    });
    it('t é limitado a 0..1 e não numérico vira 0', () => {
        expect(misturar('#102030', '#ffffff', -5)).toBe('#102030');
        expect(misturar('#102030', '#ffffff', 9)).toBe('#ffffff');
        expect(misturar('#102030', '#ffffff', NaN)).toBe('#102030');
        expect(misturar('#102030', '#ffffff', 'abc')).toBe('#102030');
    });
    it('cor inválida devolve a outra; as duas inválidas, preto', () => {
        expect(misturar('lixo', '#AABBCC', 0.5)).toBe('#aabbcc');
        expect(misturar('#AABBCC', 'lixo', 0.5)).toBe('#aabbcc');
        expect(misturar('x', 'y', 0.5)).toBe('#000000');
        expect(misturar(undefined, null, 1)).toBe('#000000');
        expect(misturar('#abc', '#123456', 1)).toBe('#123456');
    });
});

describe('clima3D - ambienteComClima', () => {
    it('dia/limpo: base inalterada nas cores, sol padrão, sem partículas/estrelas/relâmpagos', () => {
        const a = ambienteComClima(BASE);
        expect(a.direcaoSol).toEqual([0.6, 1.4, 0.35]);
        expect(a.estrelas).toBe(false);
        expect(a.particulas).toBeNull();
        expect(a.relampagos).toBe(false);
        expect(a.nevoa).toEqual({ perto: 1, longe: 1 });
        expect(a.horizonte).toBe(BASE.horizonte);
        expect(a.forcaSol).toBe(BASE.forcaSol);
        expect(a.forcaAmbiente).toBe(BASE.forcaAmbiente);
    });
    it('sem argumentos ou com hora/clima desconhecidos não quebra', () => {
        expect(() => ambienteComClima()).not.toThrow();
        expect(() => ambienteComClima(null, { hora: 'x', clima: 'y' })).not.toThrow();
        const a = ambienteComClima(BASE, { hora: 'x', clima: 'y' });
        expect(a.direcaoSol).toEqual([0.6, 1.4, 0.35]);
        expect(a.particulas).toBeNull();
    });
    it('estrelas só à noite com limpo/neblina', () => {
        expect(ambienteComClima(BASE, { hora: 'noite', clima: 'limpo' }).estrelas).toBe(true);
        expect(ambienteComClima(BASE, { hora: 'noite', clima: 'neblina' }).estrelas).toBe(true);
        ['nublado', 'chuva', 'tempestade', 'neve'].forEach(c => expect(ambienteComClima(BASE, { hora: 'noite', clima: c }).estrelas).toBe(false));
        ['dia', 'amanhecer', 'entardecer'].forEach(h => expect(ambienteComClima(BASE, { hora: h, clima: 'limpo' }).estrelas).toBe(false));
    });
    it('direcaoSol muda por hora', () => {
        const dir = (h) => ambienteComClima(BASE, { hora: h }).direcaoSol;
        expect(new Set([dir('dia'), dir('amanhecer'), dir('entardecer'), dir('noite')].map(d => d.join())).size).toBe(4);
    });
    it('multiplicadores de névoa: neblina é a mais densa de longe; limpo é 1', () => {
        expect(ambienteComClima(BASE, { clima: 'limpo' }).nevoa).toEqual({ perto: 1, longe: 1 });
        const n = ambienteComClima(BASE, { clima: 'neblina' }).nevoa;
        expect(n.perto).toBeCloseTo(0.45); expect(n.longe).toBeCloseTo(0.7);
        const t = ambienteComClima(BASE, { clima: 'tempestade' }).nevoa;
        expect(t.perto).toBeCloseTo(0.5);
    });
    it('partículas e relâmpagos por clima', () => {
        expect(ambienteComClima(BASE, { clima: 'chuva' }).particulas).toEqual({ tipo: 'chuva', quantidade: 1600 });
        expect(ambienteComClima(BASE, { clima: 'neve' }).particulas).toEqual({ tipo: 'neve', quantidade: 1800 });
        const t = ambienteComClima(BASE, { clima: 'tempestade' });
        expect(t.particulas.tipo).toBe('chuva');
        expect(t.particulas.quantidade).toBeGreaterThan(ambienteComClima(BASE, { clima: 'chuva' }).particulas.quantidade);
        expect(t.relampagos).toBe(true);
        expect(ambienteComClima(BASE, { clima: 'chuva' }).relampagos).toBe(false);
        expect(ambienteComClima(BASE, { clima: 'nublado' }).particulas).toBeNull();
        expect(ambienteComClima(BASE, { clima: 'neblina' }).particulas).toBeNull();
    });
    it('noite escurece o horizonte e o topo do céu; reduz forcaSol', () => {
        const dia = ambienteComClima(BASE, { hora: 'dia' });
        const noite = ambienteComClima(BASE, { hora: 'noite' });
        expect(lum(noite.horizonte)).toBeLessThan(lum(dia.horizonte));
        expect(lum(noite.ceuTopo)).toBeLessThan(lum(dia.ceuTopo));
        expect(noite.forcaSol).toBeLessThan(dia.forcaSol);
    });
    it('escala forcaSol e forcaAmbiente; padrões quando base não os tem', () => {
        const a = ambienteComClima(BASE, { hora: 'noite', clima: 'chuva' });
        expect(a.forcaSol).toBeCloseTo(1.2 * 0.45 * 0.35);
        expect(a.forcaAmbiente).toBeCloseTo(0.6 * 0.8 * 1.05);
        const b = ambienteComClima({}, { hora: 'noite' });
        expect(b.forcaSol).toBeCloseTo(0.45);
        expect(b.forcaAmbiente).toBeCloseTo(0.6 * 0.8);
    });
    it('clima cinzenta o céu (tempestade escurece o dia)', () => {
        const limpo = ambienteComClima(BASE, { clima: 'limpo' });
        const temp = ambienteComClima(BASE, { clima: 'tempestade' });
        expect(temp.horizonte).not.toBe(limpo.horizonte);
        expect(lum(temp.ceuTopo)).toBeLessThan(lum(limpo.ceuTopo));
    });
    it('não muta a entrada', () => {
        const copia = JSON.parse(JSON.stringify(BASE));
        const a = ambienteComClima(BASE, { hora: 'noite', clima: 'tempestade' });
        expect(BASE).toEqual(copia);
        expect(a).not.toBe(BASE);
    });
    it('todas as combinações hora × clima: cores #rrggbb e números finitos (base fixa e base real de cada bioma)', () => {
        const bases = [BASE, ambienteDaCena({ fundo: { bioma: 'floresta', semente: 1, detalhe: 'simples' } }, false), ambienteDaCena({}, false)];
        bases.forEach(base => HORAS.forEach(h => CLIMAS.forEach(c => {
            const a = ambienteComClima(base, { hora: h.id, clima: c.id });
            ['sol', 'horizonte', 'ceuTopo', 'luzCeu'].forEach(k => expect(a[k], `${h.id}/${c.id}/${k}`).toMatch(HEX));
            if (a.luzChao) expect(a.luzChao).toMatch(HEX);
            [a.forcaSol, a.forcaAmbiente, a.nevoa.perto, a.nevoa.longe, ...a.direcaoSol].forEach(n => expect(Number.isFinite(n)).toBe(true));
            expect(a.nevoa.perto).toBeGreaterThan(0);
            expect(a.nevoa.longe).toBeGreaterThan(0);
            expect(a.direcaoSol).toHaveLength(3);
            if (a.particulas) { expect(['chuva', 'neve']).toContain(a.particulas.tipo); expect(a.particulas.quantidade).toBeGreaterThan(0); }
        })));
    });
});

describe('clima3D - quantidadeDeParticulas', () => {
    it('30×30 qualidade alta: a própria base', () => {
        expect(quantidadeDeParticulas(1600, 30, 1)).toBe(1600);
        expect(quantidadeDeParticulas(1600)).toBe(1600);
    });
    it('cresce com a área e cai com o fator', () => {
        expect(quantidadeDeParticulas(1000, 60, 1)).toBe(4000);
        expect(quantidadeDeParticulas(1000, 30, 0.5)).toBe(500);
        expect(quantidadeDeParticulas(1600, 30, 0.3)).toBe(480);
        expect(quantidadeDeParticulas(1000, 15, 1)).toBe(250);
    });
    it('teto de 12000', () => {
        expect(quantidadeDeParticulas(2800, 200, 1)).toBe(12000);
    });
    it('entradas inválidas: 0 ou padrões, nunca negativo/NaN', () => {
        expect(quantidadeDeParticulas(0, 30, 1)).toBe(0);
        expect(quantidadeDeParticulas(undefined, 30, 1)).toBe(0);
        expect(quantidadeDeParticulas(1000, 30, -1)).toBe(0);
        expect(quantidadeDeParticulas(1000, 30, 0)).toBe(0);
        expect(quantidadeDeParticulas(-500, 30, 1)).toBe(0);
        expect(quantidadeDeParticulas(900, 'x', 1)).toBe(900);
        expect(quantidadeDeParticulas(900, -4, 1)).toBeGreaterThanOrEqual(0);
    });
    it('tempestade tem mais partículas que chuva no mesmo mapa', () => {
        const q = (c) => quantidadeDeParticulas(ambienteComClima(BASE, { clima: c }).particulas.quantidade, 30, 1);
        expect(q('tempestade')).toBeGreaterThan(q('chuva'));
    });
});

describe('clima3D - textoDoClima', () => {
    it('rótulo combinado', () => {
        expect(textoDoClima({ hora: 'noite', clima: 'chuva' })).toBe('🌙 Noite · 🌧️ Chuva');
        expect(textoDoClima({})).toBe('☀️ Dia · 🌤️ Limpo');
        expect(textoDoClima(null)).toBe('☀️ Dia · 🌤️ Limpo');
        expect(textoDoClima({ hora: 'zzz', clima: 'neve' })).toBe('☀️ Dia · 🌨️ Neve');
    });
});
