import { describe, it, expect } from 'vitest';
import {
    INTERVALO_DO_PASSO, INTERVALO_DO_PASSO_NPC, TECLAS_DE_MOVIMENTO,
    acaoDaTecla, intencaoDasTeclas, passoNaGrade, metrosPorSubida, proximoPasso,
} from './teclado3D';
import { quadradosDoMovimento } from './movimentoNoTurno';
import { ALTURA_MAXIMA } from './obstaculos';

const z0 = (v) => v.map((n) => n + 0); // normaliza -0
const mapa = (o) => new Map(Object.entries(o));
const parado = { frente: 0, lado: 0, subir: 0 };

describe('teclado3D - constantes e acaoDaTecla', () => {
    it('intervalos: NPC mais lento que o normal', () => {
        expect(INTERVALO_DO_PASSO).toBe(0.3);
        expect(INTERVALO_DO_PASSO_NPC).toBe(0.5);
        expect(INTERVALO_DO_PASSO_NPC).toBeGreaterThan(INTERVALO_DO_PASSO);
    });
    it.each([
        ['KeyW', 'frente'], ['ArrowUp', 'frente'], ['KeyS', 'tras'], ['ArrowDown', 'tras'],
        ['KeyA', 'esquerda'], ['ArrowLeft', 'esquerda'], ['KeyD', 'direita'], ['ArrowRight', 'direita'],
        ['Space', 'subir'], ['ShiftLeft', 'descer'], ['ShiftRight', 'descer'], ['KeyC', 'descer'],
    ])('%s -> %s', (codigo, acao) => { expect(acaoDaTecla(codigo)).toBe(acao); });
    it.each([['KeyQ'], ['Enter'], ['Escape'], [''], [undefined], [null], ['keyw'], ['w'], ['Tab']])('tecla %j não é de movimento', (c) => {
        expect(acaoDaTecla(c)).toBeNull();
    });
    it('o mapa cobre 12 teclas', () => { expect(Object.keys(TECLAS_DE_MOVIMENTO)).toHaveLength(12); });
});

describe('intencaoDasTeclas', () => {
    it('vazio / inválido = tudo 0', () => {
        expect(intencaoDasTeclas(new Set())).toEqual(parado);
        expect(intencaoDasTeclas(null)).toEqual(parado);
        expect(intencaoDasTeclas(undefined)).toEqual(parado);
        expect(intencaoDasTeclas({})).toEqual(parado);
        expect(intencaoDasTeclas([])).toEqual(parado);
    });
    it('cada ação', () => {
        expect(intencaoDasTeclas(new Set(['frente']))).toEqual({ frente: 1, lado: 0, subir: 0 });
        expect(intencaoDasTeclas(new Set(['tras']))).toEqual({ frente: -1, lado: 0, subir: 0 });
        expect(intencaoDasTeclas(new Set(['direita']))).toEqual({ frente: 0, lado: 1, subir: 0 });
        expect(intencaoDasTeclas(new Set(['esquerda']))).toEqual({ frente: 0, lado: -1, subir: 0 });
        expect(intencaoDasTeclas(new Set(['subir']))).toEqual({ frente: 0, lado: 0, subir: 1 });
        expect(intencaoDasTeclas(new Set(['descer']))).toEqual({ frente: 0, lado: 0, subir: -1 });
    });
    it('opostas se anulam; combinações somam', () => {
        expect(intencaoDasTeclas(new Set(['frente', 'tras', 'esquerda', 'direita', 'subir', 'descer']))).toEqual(parado);
        expect(intencaoDasTeclas(new Set(['frente', 'direita', 'subir']))).toEqual({ frente: 1, lado: 1, subir: 1 });
    });
});

describe('passoNaGrade', () => {
    it('giro 0: frente = [0,-1], trás = [0,1], direita = [1,0], esquerda = [-1,0]', () => {
        expect(z0(passoNaGrade(1, 0, 0))).toEqual([0, -1]);
        expect(z0(passoNaGrade(-1, 0, 0))).toEqual([0, 1]);
        expect(z0(passoNaGrade(0, 1, 0))).toEqual([1, 0]);
        expect(z0(passoNaGrade(0, -1, 0))).toEqual([-1, 0]);
    });
    it('giro 0: diagonais', () => {
        expect(z0(passoNaGrade(1, 1, 0))).toEqual([1, -1]);
        expect(z0(passoNaGrade(1, -1, 0))).toEqual([-1, -1]);
        expect(z0(passoNaGrade(-1, 1, 0))).toEqual([1, 1]);
        expect(z0(passoNaGrade(-1, -1, 0))).toEqual([-1, 1]);
    });
    it('giro pi/2 (olha para -X): frente [-1,0]; direita [0,-1]', () => {
        expect(z0(passoNaGrade(1, 0, Math.PI / 2))).toEqual([-1, 0]);
        expect(z0(passoNaGrade(0, 1, Math.PI / 2))).toEqual([0, -1]);
    });
    it('giro pi (olha para +Z): frente [0,1]; giro -pi/2 (olha +X): frente [1,0]', () => {
        expect(z0(passoNaGrade(1, 0, Math.PI))).toEqual([0, 1]);
        expect(z0(passoNaGrade(1, 0, -Math.PI / 2))).toEqual([1, 0]);
    });
    it('arredonda para a direção mais próxima (giro 0.3 rad ainda é "norte"; 0.5 vira diagonal)', () => {
        expect(z0(passoNaGrade(1, 0, 0.3))).toEqual([0, -1]);
        expect(z0(passoNaGrade(1, 0, 0.5))).toEqual([-1, -1]);
    });
    it('sempre dá componentes em -1..1 inteiros, para qualquer giro', () => {
        for (let g = -7; g <= 7; g += 0.37) {
            [[1, 0], [0, 1], [1, 1], [-1, 1], [-1, 0], [0, -1]].forEach(([f, l]) => {
                const [dx, dy] = passoNaGrade(f, l, g);
                expect(Number.isInteger(dx) && Number.isInteger(dy)).toBe(true);
                expect(Math.abs(dx) <= 1 && Math.abs(dy) <= 1).toBe(true);
                expect(dx !== 0 || dy !== 0).toBe(true);
            });
        }
    });
    it('sem intenção, opostas anuladas, ou lixo = [0,0]', () => {
        expect(z0(passoNaGrade(0, 0, 1.2))).toEqual([0, 0]);
        expect(z0(passoNaGrade(NaN, undefined, 0))).toEqual([0, 0]);
        expect(z0(passoNaGrade(null, null, 'x'))).toEqual([0, 0]);
    });
    it('giro inválido conta como 0', () => {
        expect(z0(passoNaGrade(1, 0, undefined))).toEqual([0, -1]);
        expect(z0(passoNaGrade(1, 0, NaN))).toEqual([0, -1]);
    });
});

describe('metrosPorSubida', () => {
    it.each([[1, 1], [1.2, 2], [1.4, 2], [1.5, 2], [2, 2], [2.4, 3], [2.5, 3], [3, 3]])('escala %s -> %s m', (e, m) => {
        expect(metrosPorSubida(e)).toBe(m);
    });
    it('escala inválida usa 1,5 (2 m); escala < 1 dá 1', () => {
        [undefined, null, 0, -3, NaN, 'abc'].forEach((e) => expect(metrosPorSubida(e)).toBe(2));
        expect(metrosPorSubida(0.5)).toBe(1);
        expect(metrosPorSubida(0.01)).toBe(1);
    });
    it.each([1, 1.2, 1.4, 1.5, 2, 2.4, 2.5, 3])('um passo vertical sozinho conta >= 1 quadrado no turno (escala %s), subindo e descendo', (e) => {
        const m = metrosPorSubida(e);
        expect(quadradosDoMovimento({ x: 3, y: 3, z: 0 }, { x: 3, y: 3, z: m }, e)).toBeGreaterThanOrEqual(1);
        expect(quadradosDoMovimento({ x: 3, y: 3, z: m }, { x: 3, y: 3, z: 0 }, e)).toBeGreaterThanOrEqual(1);
    });
    it('proximoPasso sozinho (Espaço) também conta >= 1 quadrado', () => {
        [1, 1.2, 1.4, 1.5, 2, 2.4, 2.5].forEach((e) => {
            const p = proximoPasso({ x: 3, y: 3, z: 0 }, { ...parado, subir: 1 }, 0, { escala: e });
            expect(quadradosDoMovimento({ x: 3, y: 3, z: 0 }, p, e)).toBeGreaterThanOrEqual(1);
        });
    });
});

describe('proximoPasso - andar', () => {
    const frente = { ...parado, frente: 1 };
    it('anda uma casa na direção (giro 0 = y-1)', () => {
        expect(proximoPasso({ x: 5, y: 5, z: 0 }, frente, 0)).toEqual({ x: 5, y: 4, z: 0 });
        expect(proximoPasso({ x: 5, y: 5, z: 0 }, { ...parado, lado: 1 }, 0)).toEqual({ x: 6, y: 5, z: 0 });
    });
    it('diagonal livre', () => {
        expect(proximoPasso({ x: 5, y: 5, z: 0 }, { frente: 1, lado: 1, subir: 0 }, 0)).toEqual({ x: 6, y: 4, z: 0 });
    });
    it('sem intenção, de/intencao ausentes -> null', () => {
        expect(proximoPasso({ x: 5, y: 5, z: 0 }, parado, 0)).toBeNull();
        expect(proximoPasso(null, frente, 0)).toBeNull();
        expect(proximoPasso({ x: 1, y: 1, z: 0 }, null, 0)).toBeNull();
        expect(proximoPasso(undefined, undefined, 0)).toBeNull();
    });
    it('opções ausentes/ null não quebram; posição fracionária/ inválida é arredondada', () => {
        expect(proximoPasso({ x: 5.4, y: 5.6, z: 0.2 }, frente, 0)).toEqual({ x: 5, y: 5, z: 0 });
        expect(proximoPasso({ x: 'a', y: undefined, z: null }, { ...parado, lado: 1 }, 0)).toEqual({ x: 1, y: 0, z: 0 });
        expect(() => proximoPasso({ x: 1, y: 1, z: 0 }, frente, 0, { alturas: null })).not.toThrow();
    });
    it('limites do mapa: não sai por nenhuma borda', () => {
        const o = { mapSize: 5 };
        expect(proximoPasso({ x: 0, y: 0, z: 0 }, frente, 0, o)).toBeNull(); // y -1
        expect(proximoPasso({ x: 0, y: 3, z: 0 }, { ...parado, lado: -1 }, 0, o)).toBeNull(); // x -1
        expect(proximoPasso({ x: 4, y: 3, z: 0 }, { ...parado, lado: 1 }, 0, o)).toBeNull(); // x 5
        expect(proximoPasso({ x: 3, y: 4, z: 0 }, { ...parado, frente: -1 }, 0, o)).toBeNull(); // y 5
        expect(proximoPasso({ x: 3, y: 3, z: 0 }, { ...parado, lado: 1 }, 0, o)).toEqual({ x: 4, y: 3, z: 0 });
        expect(proximoPasso({ x: 4, y: 0, z: 0 }, { frente: 1, lado: 1, subir: 0 }, 0, o)).toBeNull(); // diagonal para fora
    });
    it('mapSize 0 (desconhecido) só impede coordenadas negativas', () => {
        expect(proximoPasso({ x: 99, y: 99, z: 0 }, { ...parado, lado: 1 }, 0)).toEqual({ x: 100, y: 99, z: 0 });
        expect(proximoPasso({ x: 0, y: 0, z: 0 }, { ...parado, lado: -1 }, 0)).toBeNull();
    });
});

describe('proximoPasso - obstáculos (escala 1,5; folga 0,75 m)', () => {
    const frente = { ...parado, frente: 1 };
    it('obstáculo baixo (0,4 casa = 0,6 m) não bloqueia; alto (0,6 casa = 0,9 m) bloqueia', () => {
        expect(proximoPasso({ x: 5, y: 5, z: 0 }, frente, 0, { alturas: mapa({ '5_4': 0.4 }) })).toEqual({ x: 5, y: 4, z: 0 });
        expect(proximoPasso({ x: 5, y: 5, z: 0 }, frente, 0, { alturas: mapa({ '5_4': 0.6 }) })).toBeNull();
    });
    it('a chave é "x_y" em casas; outra casa não interfere', () => {
        expect(proximoPasso({ x: 5, y: 5, z: 0 }, frente, 0, { alturas: mapa({ '4_5': 9, '5_6': 9 }) })).toEqual({ x: 5, y: 4, z: 0 });
    });
    it('o limite de bloqueio (0,5 casa) vale em qualquer escala', () => {
        [0.3, 1.5, 3].forEach((escala) => {
            expect(proximoPasso({ x: 5, y: 5, z: 0 }, frente, 0, { alturas: mapa({ '5_4': 0.4 }), escala })).toEqual({ x: 5, y: 4, z: 0 });
            expect(proximoPasso({ x: 5, y: 5, z: 0 }, frente, 0, { alturas: mapa({ '5_4': 0.6 }), escala })).toBeNull();
        });
    });
    it('mais alto que a altitude + folga bloqueia; voando alto passa por cima', () => {
        const alturas = mapa({ '5_4': 2 }); // 3 m
        expect(proximoPasso({ x: 5, y: 5, z: 2 }, frente, 0, { alturas })).toBeNull(); // 3 > 2,75
        expect(proximoPasso({ x: 5, y: 5, z: 3 }, frente, 0, { alturas })).toEqual({ x: 5, y: 4, z: 3 });
    });
    it('diagonal bloqueada se QUALQUER vizinho ortogonal bloqueia', () => {
        const diag = { frente: 1, lado: 1, subir: 0 }; // de (5,5) -> (6,4); vizinhos (6,5) e (5,4)
        expect(proximoPasso({ x: 5, y: 5, z: 0 }, diag, 0, { alturas: mapa({ '6_5': 2 }) })).toBeNull();
        expect(proximoPasso({ x: 5, y: 5, z: 0 }, diag, 0, { alturas: mapa({ '5_4': 2 }) })).toBeNull();
        expect(proximoPasso({ x: 5, y: 5, z: 0 }, diag, 0, { alturas: mapa({ '6_4': 2 }) })).toBeNull(); // o destino
        expect(proximoPasso({ x: 5, y: 5, z: 0 }, diag, 0, { alturas: mapa({ '4_4': 2, '6_6': 2 }) })).toEqual({ x: 6, y: 4, z: 0 });
    });
    it('diagonal passa por cima de quinas se está alto o bastante', () => {
        const diag = { frente: 1, lado: 1, subir: 0 };
        expect(proximoPasso({ x: 5, y: 5, z: 4 }, diag, 0, { alturas: mapa({ '6_5': 2, '5_4': 2 }) })).toEqual({ x: 6, y: 4, z: 4 });
    });
    it('bloqueado, mas subindo ao mesmo tempo: o degrau vertical vale', () => {
        const r = proximoPasso({ x: 5, y: 5, z: 0 }, { frente: 1, lado: 0, subir: 1 }, 0, { alturas: mapa({ '5_4': 2 }) });
        expect(r).toEqual({ x: 5, y: 5, z: 2 }); // sobe 2 m (ainda 3 > 2,75), não anda
    });
    it('W + Espaço: sobe primeiro e, no passo seguinte, passa por cima', () => {
        const alturas = mapa({ '5_4': 2 });
        const i = { frente: 1, lado: 0, subir: 1 };
        const p1 = proximoPasso({ x: 5, y: 5, z: 0 }, i, 0, { alturas });
        expect(p1).toEqual({ x: 5, y: 5, z: 2 });
        const p2 = proximoPasso(p1, i, 0, { alturas });
        expect(p2).toEqual({ x: 5, y: 4, z: 4 });
    });
    it('W + Espaço com obstáculo baixo: sobe E anda no mesmo passo', () => {
        expect(proximoPasso({ x: 5, y: 5, z: 0 }, { frente: 1, lado: 0, subir: 1 }, 0, { alturas: mapa({ '5_4': 0.4 }) })).toEqual({ x: 5, y: 4, z: 2 });
    });
});

describe('proximoPasso - vertical', () => {
    const subir = { ...parado, subir: 1 }; const descer = { ...parado, subir: -1 };
    it('Espaço sobe metrosPorSubida; Shift desce', () => {
        expect(proximoPasso({ x: 1, y: 1, z: 0 }, subir, 0)).toEqual({ x: 1, y: 1, z: 2 });
        expect(proximoPasso({ x: 1, y: 1, z: 5 }, descer, 0)).toEqual({ x: 1, y: 1, z: 3 });
        expect(proximoPasso({ x: 1, y: 1, z: 0 }, subir, 0, { escala: 1 })).toEqual({ x: 1, y: 1, z: 1 });
        expect(proximoPasso({ x: 1, y: 1, z: 0 }, subir, 0, { escala: 2.4 })).toEqual({ x: 1, y: 1, z: 3 });
    });
    it('Shift no chão: null; não fica negativo', () => {
        expect(proximoPasso({ x: 1, y: 1, z: 0 }, descer, 0)).toBeNull();
        expect(proximoPasso({ x: 1, y: 1, z: 1 }, descer, 0)).toEqual({ x: 1, y: 1, z: 0 });
    });
    it('Espaço + Shift se anulam', () => {
        expect(proximoPasso({ x: 1, y: 1, z: 3 }, { ...parado, subir: 0 }, 0)).toBeNull();
    });
    it('Shift não desce para dentro do telhado da casa atual', () => {
        const alturas = mapa({ '1_1': 2 }); // 3 m
        expect(proximoPasso({ x: 1, y: 1, z: 3 }, descer, 0, { alturas })).toBeNull();
        expect(proximoPasso({ x: 1, y: 1, z: 5 }, descer, 0, { alturas })).toEqual({ x: 1, y: 1, z: 3 });
        expect(proximoPasso({ x: 1, y: 1, z: 4 }, descer, 0, { alturas })).toEqual({ x: 1, y: 1, z: 3 });
    });
    it('telhado fracionário arredonda o piso para cima (1,1 casa = 1,65 m -> 2 m)', () => {
        expect(proximoPasso({ x: 1, y: 1, z: 3 }, descer, 0, { alturas: mapa({ '1_1': 1.1 }) })).toEqual({ x: 1, y: 1, z: 2 });
        expect(proximoPasso({ x: 1, y: 1, z: 2 }, descer, 0, { alturas: mapa({ '1_1': 1.1 }) })).toBeNull();
    });
    it('já dentro do obstáculo (abaixo do telhado), Shift não afunda mais', () => {
        expect(proximoPasso({ x: 1, y: 1, z: 1 }, descer, 0, { alturas: mapa({ '1_1': 2 }) })).toBeNull();
    });
    it('teto ALTURA_MAXIMA', () => {
        expect(proximoPasso({ x: 1, y: 1, z: ALTURA_MAXIMA }, subir, 0)).toBeNull();
        expect(proximoPasso({ x: 1, y: 1, z: ALTURA_MAXIMA - 1 }, subir, 0)).toEqual({ x: 1, y: 1, z: ALTURA_MAXIMA });
    });
    it('z negativo/ausente conta como arredondado (não cria z negativo ao descer)', () => {
        const r = proximoPasso({ x: 1, y: 1, z: -3 }, descer, 0);
        expect(r === null || r.z >= 0).toBe(true);
    });
    it('retorna null quando nada muda, objeto novo quando muda (sem mutar a entrada)', () => {
        const de = { x: 2, y: 2, z: 0 };
        const r = proximoPasso(de, subir, 0);
        expect(r).not.toBe(de);
        expect(de).toEqual({ x: 2, y: 2, z: 0 });
    });
});
