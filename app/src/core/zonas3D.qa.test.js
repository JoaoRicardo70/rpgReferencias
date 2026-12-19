import { describe, it, expect, vi, afterEach } from 'vitest';
import { corDaZona, volumeDaZona, zonasParaO3D, textoDaZona, destacarZona, EVENTO_DESTAQUE_DA_ZONA } from './zonas3D';
import { dentroDaZona } from './hud3D';

// PRNG determinístico
function prng(seed) { let s = seed; return () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; }; }

describe('corDaZona', () => {
    it('converte rgb em hex', () => {
        expect(corDaZona('255,0,60')).toBe('#ff003c');
        expect(corDaZona(' 0, 255 ,16 ')).toBe('#00ff10');
    });
    it('inválido cai no vermelho padrão', () => {
        for (const v of [undefined, null, '', 'abc', '1,2', '1,2,3,4', '1,x,3']) expect(corDaZona(v)).toBe('#ff003c');
    });
    it('limita valores fora de 0..255', () => {
        expect(corDaZona('300,-5,128')).toBe('#ff0080');
    });
});

describe('volumeDaZona', () => {
    it('quadrado de 2r+1 casas no chão e altura em casas', () => {
        const v = volumeDaZona({ x: 10, y: 10, z: 3, raio: 2 }, { escala: 1.5, mapSize: 30 });
        expect(v).toMatchObject({ x0: 8, x1: 13, z0: 8, z1: 13, base: 0, topo: 5 });
        expect(v.centro).toEqual([10.5, 2, 10.5]);
    });
    it('base = alt - (r+1) quando positiva', () => {
        const v = volumeDaZona({ x: 5, y: 5, z: 30, raio: 1 }, { escala: 1.5 });
        expect(v.base).toBeCloseTo(18); expect(v.topo).toBeCloseTo(22);
    });
    it('raio 0 ocupa uma casa', () => {
        const v = volumeDaZona({ x: 4, y: 7, z: 0, raio: 0 });
        expect(v).toMatchObject({ x0: 4, x1: 5, z0: 7, z1: 8, base: 0, topo: 1 });
    });
    it('recorta nas bordas', () => {
        const v = volumeDaZona({ x: 0, y: 29, raio: 3 }, { mapSize: 30 });
        expect(v).toMatchObject({ x0: 0, x1: 4, z0: 26, z1: 30 });
    });
    it('totalmente fora do tabuleiro → null', () => {
        expect(volumeDaZona({ x: 40, y: 5, raio: 2 }, { mapSize: 30 })).toBeNull();
        expect(volumeDaZona({ x: -10, y: 5, raio: 2 }, { mapSize: 30 })).toBeNull();
        expect(volumeDaZona({ x: 5, y: 35, raio: 4 }, { mapSize: 30 })).toBeNull();
    });
    it('sem posição ou zona nula → null', () => {
        expect(volumeDaZona(null)).toBeNull();
        expect(volumeDaZona({ raio: 2 })).toBeNull();
        expect(volumeDaZona({ x: 'a', y: 1 })).toBeNull();
    });
    it('escala inválida/ausente usa 1.5; z negativo vira 0', () => {
        const a = volumeDaZona({ x: 5, y: 5, z: 3, raio: 1 });
        const b = volumeDaZona({ x: 5, y: 5, z: 3, raio: 1 }, { escala: 0 });
        expect(a.centro[1]).toBeCloseTo(2); expect(b.centro[1]).toBeCloseTo(2);
        expect(volumeDaZona({ x: 5, y: 5, z: -9, raio: 1 }).centro[1]).toBe(0);
    });
    it('raio inválido/negativo vira 0', () => {
        expect(volumeDaZona({ x: 5, y: 5, raio: -3 })).toMatchObject({ x0: 5, x1: 6 });
        expect(volumeDaZona({ x: 5, y: 5, raio: 'x' })).toMatchObject({ x0: 5, x1: 6 });
    });
});

describe('equivalência com dentroDaZona (hud3D)', () => {
    it.each([1.5, 1, 2, 0.5])('escala %s: volume 3D == regra do jogo', (escala) => {
        const rnd = prng(42 + escala * 10);
        const mapSize = 30;
        let dentroCount = 0;
        for (let i = 0; i < 4000; i++) {
            const r = Math.floor(rnd() * 5);
            // zona no meio do mapa e longe do chão para ignorar recortes
            const zona = { x: 10 + Math.floor(rnd() * 10), y: 10 + Math.floor(rnd() * 10), z: (6 + rnd() * 30) * escala * (rnd() < 0.5 ? 1 : 1), raio: r };
            if (rnd() < 0.5) zona.z = Math.round(zona.z / 1.5) * 1.5;
            const alt0 = zona.z / escala;
            if (alt0 - (r + 1) < 0) continue; // ignora o recorte da base em 0
            const v = volumeDaZona(zona, { escala, mapSize });
            const pos = { x: Math.floor(rnd() * mapSize), y: Math.floor(rnd() * mapSize), z: rnd() < 0.5 ? Math.round(rnd() * 60 * escala / 1.5) * 1.5 : rnd() * 60 * escala };
            const regra = dentroDaZona(pos, zona, escala);
            const alt = pos.z / escala;
            const noChao = pos.x >= v.x0 && pos.x < v.x1 && pos.y >= v.z0 && pos.y < v.z1;
            const naAltura = alt > v.base && alt < v.topo;
            // fronteira de ponto flutuante: ignora quando |Δalt| está a ~1e-9 do limite
            const d = Math.abs(alt - alt0);
            if (Math.abs(d - (r + 1)) < 1e-9) continue;
            expect(noChao && naAltura, JSON.stringify({ zona, pos, escala })).toBe(regra);
            if (regra) dentroCount++;
        }
        expect(dentroCount).toBeGreaterThan(5);
    });
    it('chão: todo ponto inteiro do tabuleiro bate com a regra (z igual ao da zona)', () => {
        const zona = { x: 2, y: 27, z: 0, raio: 3 };
        const v = volumeDaZona(zona, { mapSize: 30 });
        for (let x = 0; x < 30; x++) for (let y = 0; y < 30; y++) {
            const dentro = x >= v.x0 && x < v.x1 && y >= v.z0 && y < v.z1;
            expect(dentro).toBe(dentroDaZona({ x, y, z: 0 }, zona, 1.5));
        }
    });
    it('r=0: só a própria casa e só no nível dela (altura < 1.5 m de diferença)', () => {
        const zona = { x: 5, y: 5, z: 4.5, raio: 0 };
        const v = volumeDaZona(zona);
        expect(dentroDaZona({ x: 5, y: 5, z: 4.5 }, zona)).toBe(true);
        expect(dentroDaZona({ x: 5, y: 5, z: 6 }, zona)).toBe(false);
        expect(v.base).toBeCloseTo(2); expect(v.topo).toBeCloseTo(4);
        expect(3.1 > v.base && 3.1 < v.topo).toBe(true); // 4.65 m
    });
});

describe('zonasParaO3D', () => {
    const lista = [
        { id: 'a', nome: 'Névoa', x: 5, y: 5, z: 0, raio: 2, rgb: '0,255,0', duracao: 3, cenaId: 'default' },
        { id: 'b', nome: 'Outra', x: 5, y: 5, raio: 1, cenaId: 'cena2' },
        { id: 'c', nome: 'Fora', x: 99, y: 99, raio: 1 },
        { x: 3, y: 3, raio: 0 },
    ];
    it('filtra pela cena (cenaId ausente = default) e descarta as fora do tabuleiro', () => {
        const r = zonasParaO3D(lista, { cenaId: 'default' });
        expect(r.map(z => z.id)).toEqual(['a', 'zona-2']); // índice do fallback é o da lista já filtrada pela cena
        expect(r[0]).toMatchObject({ nome: 'Névoa', cor: '#00ff00', raio: 2, duracao: 3, semNome: false });
        expect(r[1].nome).toBe('Zona'); expect(r[1].duracao).toBeNull();
        expect(zonasParaO3D(lista, { cenaId: 'cena2' }).map(z => z.id)).toEqual(['b']);
    });
    it('cenaId null não filtra; entrada inválida → []', () => {
        expect(zonasParaO3D(lista, { cenaId: null }).map(z => z.id)).toEqual(['a', 'b', 'zona-3']);
        expect(zonasParaO3D(null)).toEqual([]);
        expect(zonasParaO3D([null, undefined])).toEqual([]);
    });
    it('semNome troca o nome por "?"', () => {
        const r = zonasParaO3D(lista, { cenaId: 'default', semNome: true });
        expect(r.every(z => z.nome === '?' && z.semNome)).toBe(true);
    });
});

describe('textoDaZona', () => {
    it('nome, raio e turnos', () => {
        expect(textoDaZona({ nome: 'Névoa Tóxica', raio: 3, duracao: 2 })).toBe('Névoa Tóxica · raio 3 · 2 turnos');
        expect(textoDaZona({ nome: 'X', raio: 1, duracao: 1 })).toBe('X · raio 1 · 1 turno');
        expect(textoDaZona({ nome: 'X', raio: 1, duracao: 0 })).toBe('X · raio 1 · 0 turnos');
        expect(textoDaZona({ nome: 'X', raio: 1, duracao: null })).toBe('X · raio 1');
    });
    it('semNome mostra só o nome; nulo → ""', () => {
        expect(textoDaZona({ nome: '?', raio: 3, duracao: 2, semNome: true })).toBe('?');
        expect(textoDaZona(null)).toBe('');
        expect(textoDaZona({ raio: 1, duracao: null })).toBe('Zona · raio 1');
    });
});

describe('destacarZona', () => {
    afterEach(() => vi.restoreAllMocks());
    it('dispara CustomEvent na janela com o id ou null', () => {
        const fn = vi.fn();
        window.addEventListener(EVENTO_DESTAQUE_DA_ZONA, fn);
        destacarZona('z1'); destacarZona(null); destacarZona();
        window.removeEventListener(EVENTO_DESTAQUE_DA_ZONA, fn);
        expect(fn.mock.calls.map(c => c[0].detail.id)).toEqual(['z1', null, null]);
    });
});
