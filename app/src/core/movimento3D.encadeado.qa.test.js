import { describe, it, expect } from 'vitest';
import {
    RAIO_DO_TOKEN, ALTURA_DO_PASSO, DURACAO_MINIMA, DURACAO_MAXIMA,
    JANELA_DE_ENCADEAMENTO, RITMO_MINIMO, RITMO_MAXIMO, CAMINHO_CURTO_PARA_ENCADEAR, DURACAO_MINIMA_ENCADEADA,
    INCLINACAO_MAXIMA_NO_VOO, FOLGA_DO_ENCADEAMENTO,
    casasBloqueadas, pontosDeVoo, montarTrajeto, posicaoNoTrajeto, pulinhoNoTrajeto, progressoNoTrajeto,
    ritmoDoEncadeamento, inclinacaoDoVoo
} from './movimento3D';

const k = (x, y) => `${x}_${y}`;
const mulberry32 = (a) => () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const desvio = (v) => { const m = v.reduce((s, x) => s + x, 0) / v.length; return Math.sqrt(v.reduce((s, x) => s + (x - m) ** 2, 0) / v.length); };

describe('ritmoDoEncadeamento', () => {
    it('em movimento: emenda e devolve o intervalo desde o início anterior', () => {
        expect(ritmoDoEncadeamento({ emMovimento: true, desdeQueParou: Infinity, desdeOInicioAnterior: 0.3 })).toBeCloseTo(0.3, 10);
    });
    it('parou há pouco (dentro da janela): emenda; no limite da janela ainda emenda', () => {
        expect(ritmoDoEncadeamento({ emMovimento: false, desdeQueParou: 0.05, desdeOInicioAnterior: 0.4 })).toBeCloseTo(0.4, 10);
        expect(ritmoDoEncadeamento({ emMovimento: false, desdeQueParou: JANELA_DE_ENCADEAMENTO, desdeOInicioAnterior: 0.4 })).toBeCloseTo(0.4, 10);
    });
    it('parado há mais que a janela e sem movimento: null', () => {
        expect(ritmoDoEncadeamento({ emMovimento: false, desdeQueParou: JANELA_DE_ENCADEAMENTO + 0.001, desdeOInicioAnterior: 0.3 })).toBeNull();
    });
    it('sem argumentos / vazio: null', () => {
        expect(ritmoDoEncadeamento()).toBeNull();
        expect(ritmoDoEncadeamento({})).toBeNull();
    });
    it('limita entre RITMO_MINIMO e RITMO_MAXIMO', () => {
        expect(ritmoDoEncadeamento({ emMovimento: true, desdeOInicioAnterior: 0.01 })).toBe(RITMO_MINIMO);
        expect(ritmoDoEncadeamento({ emMovimento: true, desdeOInicioAnterior: 0 })).toBe(RITMO_MINIMO);
        expect(ritmoDoEncadeamento({ emMovimento: true, desdeOInicioAnterior: 10 })).toBe(RITMO_MAXIMO);
        expect(ritmoDoEncadeamento({ emMovimento: true, desdeOInicioAnterior: -5 })).toBe(RITMO_MINIMO);
    });
    it('intervalo infinito ou NaN não vira ritmo (null)', () => {
        expect(ritmoDoEncadeamento({ emMovimento: true, desdeOInicioAnterior: Infinity })).toBeNull();
        expect(ritmoDoEncadeamento({ emMovimento: true, desdeOInicioAnterior: NaN })).toBeNull();
        expect(ritmoDoEncadeamento({ emMovimento: true, desdeOInicioAnterior: 'x' })).toBeNull();
    });
    it('NaN em desdeQueParou não emenda', () => {
        expect(ritmoDoEncadeamento({ emMovimento: false, desdeQueParou: NaN, desdeOInicioAnterior: 0.3 })).toBeNull();
    });
});

describe('montarTrajeto com ritmo', () => {
    const chao = { x: 3, y: 3, alt: 0 };
    it('passo curto a pé: encadeado, duração = ritmo por PASSO (com a folga), não por casa', () => {
        const t = montarTrajeto(chao, { x: 4, y: 3, alt: 0 }, { ritmo: 0.3 });
        expect(t.encadeado).toBe(true);
        expect(t.voando).toBe(false);
        expect(t.duracao).toBeCloseTo(0.3 * FOLGA_DO_ENCADEAMENTO, 10);
        expect(t.duracao).toBeLessThan(DURACAO_MINIMA); // sem o piso de 0,35 s
    });
    it('partida fracionária (replanejo no meio do passo) continua encadeada', () => {
        const t = montarTrajeto({ x: 3.4, y: 3, alt: 0 }, { x: 5, y: 3, alt: 0 }, { ritmo: 0.3 });
        expect(t.encadeado).toBe(true);
        expect(t.duracao).toBeCloseTo(0.3 * FOLGA_DO_ENCADEAMENTO, 10);
    });
    it('passos maiores que uma casa (diagonal, subir 2 m) duram o mesmo ritmo: o atraso não cresce', () => {
        const diagonal = montarTrajeto(chao, { x: 4, y: 4, alt: 0 }, { ritmo: 0.3 });
        const subida = montarTrajeto({ x: 3, y: 3, alt: 2 }, { x: 3, y: 3, alt: 2 + 4 / 3 }, { ritmo: 0.3 });
        expect(diagonal.duracao).toBeCloseTo(0.3 * FOLGA_DO_ENCADEAMENTO, 10);
        expect(subida.encadeado).toBe(true);
        expect(subida.duracao).toBeCloseTo(0.3 * FOLGA_DO_ENCADEAMENTO, 10);
    });
    it('duração é limitada (mínimo encadeado e DURACAO_MAXIMA)', () => {
        const curtinho = montarTrajeto({ x: 3, y: 3, alt: 0 }, { x: 3.05, y: 3, alt: 0 }, { ritmo: RITMO_MINIMO });
        expect(curtinho.duracao).toBeGreaterThanOrEqual(DURACAO_MINIMA_ENCADEADA);
        const t = montarTrajeto(chao, { x: 5, y: 3, alt: 0 }, { ritmo: RITMO_MAXIMO });
        expect(t.duracao).toBeLessThanOrEqual(DURACAO_MAXIMA);
    });
    it('no ar: encadeado e sem a barriguinha (altitude constante em voo livre)', () => {
        const t = montarTrajeto({ x: 3, y: 3, alt: 4 }, { x: 4, y: 3, alt: 4 }, { ritmo: 0.3 });
        expect(t.voando).toBe(true);
        expect(t.encadeado).toBe(true);
        for (let i = 0; i <= 20; i++) expect(posicaoNoTrajeto(t, i / 20)[1]).toBeCloseTo(4, 10);
        const sem = montarTrajeto({ x: 3, y: 3, alt: 4 }, { x: 5, y: 3, alt: 4 });
        const alturas = [];
        for (let i = 0; i <= 20; i++) alturas.push(posicaoNoTrajeto(sem, i / 20)[1]);
        expect(Math.max(...alturas)).toBeGreaterThan(4); // sem ritmo a barriguinha continua
    });
    it('movimento longo (> CAMINHO_CURTO_PARA_ENCADEAR) não encadeia, mesmo com ritmo', () => {
        const longe = { x: 3 + Math.ceil(CAMINHO_CURTO_PARA_ENCADEAR) + 1, y: 3, alt: 0 };
        const t = montarTrajeto(chao, longe, { ritmo: 0.3 });
        expect(t.encadeado).toBeUndefined();
        expect(t.duracao).toBe(montarTrajeto(chao, longe).duracao);
        const voo = montarTrajeto({ x: 3, y: 3, alt: 4 }, { x: 12, y: 3, alt: 4 }, { ritmo: 0.3 });
        expect(voo.encadeado).toBeUndefined();
        expect(voo.pontos).toEqual(montarTrajeto({ x: 3, y: 3, alt: 4 }, { x: 12, y: 3, alt: 4 }).pontos);
    });
    it('caminho a pé longo por causa de uma parede (reta curta) não encadeia', () => {
        const alturas = new Map([[k(4, 2), 3], [k(4, 3), 3], [k(4, 4), 3], [k(4, 1), 3], [k(4, 5), 3]]);
        const t = montarTrajeto({ x: 3, y: 3, alt: 0 }, { x: 5, y: 3, alt: 0 }, { alturas, mapSize: 20, ritmo: 0.3 });
        expect(t.comprimento).toBeGreaterThan(CAMINHO_CURTO_PARA_ENCADEAR);
        expect(t.encadeado).toBeUndefined();
    });
    it('sem ritmo (ausente, null, 0, negativo, NaN) o resultado é idêntico ao antigo', () => {
        const base = montarTrajeto(chao, { x: 4, y: 4, alt: 0 });
        expect(base.encadeado).toBeUndefined();
        for (const ritmo of [null, undefined, 0, -1, NaN]) {
            expect(montarTrajeto(chao, { x: 4, y: 4, alt: 0 }, { ritmo })).toEqual(base);
        }
        const ar = montarTrajeto({ x: 3, y: 3, alt: 4 }, { x: 4, y: 3, alt: 4 });
        expect(montarTrajeto({ x: 3, y: 3, alt: 4 }, { x: 4, y: 3, alt: 4 }, { ritmo: null })).toEqual(ar);
        expect(ar.encadeado).toBeUndefined();
    });
    it('mesmo lugar e teleporte continuam null com ritmo', () => {
        expect(montarTrajeto(chao, chao, { ritmo: 0.3 })).toBeNull();
        expect(montarTrajeto(chao, { x: 80, y: 3, alt: 0 }, { ritmo: 0.3 })).toBeNull();
        expect(montarTrajeto(null, chao, { ritmo: 0.3 })).toBeNull();
    });
    it('a posição final continua exata nas regras', () => {
        const t = montarTrajeto({ x: 3.3, y: 3.7, alt: 2.2 }, { x: 4, y: 4, alt: 3 }, { ritmo: 0.3 });
        expect(posicaoNoTrajeto(t, 1)).toEqual([4.5, 3, 4.5]);
    });
});

describe('pontosDeVoo semEnfeite', () => {
    it('sem obstáculo e mesma altitude: nenhum ponto passa da altitude', () => {
        const p = pontosDeVoo([3.5, 3.5], [4.5, 3.5], 4, 4, new Map(), { semEnfeite: true });
        expect(Math.max(...p.map(q => q[1]))).toBe(4);
        const com = pontosDeVoo([3.5, 3.5], [10.5, 3.5], 4, 4, new Map());
        expect(Math.max(...com.map(q => q[1]))).toBeGreaterThan(4);
    });
    it('com obstáculo ainda sobe acima dele', () => {
        const alturas = new Map([[k(5, 3), 6]]);
        const p = pontosDeVoo([3.5, 3.5], [7.5, 3.5], 1, 1, alturas, { semEnfeite: true });
        expect(Math.max(...p.map(q => q[1]))).toBeGreaterThan(6);
    });
});

describe('progressoNoTrajeto', () => {
    it('encadeado é linear; arremesso e normal não', () => {
        for (const t of [0, 0.1, 0.25, 0.5, 0.9, 1]) expect(progressoNoTrajeto({ encadeado: true }, t)).toBeCloseTo(t, 12);
        expect(progressoNoTrajeto({}, 0.25)).toBeCloseTo(0.25 * 0.25 * (3 - 0.5), 12);
        expect(progressoNoTrajeto({ arremesso: true }, 0.25)).toBeGreaterThan(0.25);
        expect(progressoNoTrajeto({ arremesso: true, encadeado: true }, 0.25)).toBeGreaterThan(0.25); // arremesso tem prioridade
    });
    it('limita t fora de 0..1 e trata lixo', () => {
        expect(progressoNoTrajeto({ encadeado: true }, -1)).toBe(0);
        expect(progressoNoTrajeto({ encadeado: true }, 7)).toBe(1);
        expect(progressoNoTrajeto({ encadeado: true }, NaN)).toBe(0);
        expect(progressoNoTrajeto(null, 0.5)).toBeCloseTo(0.5, 12);
        expect(progressoNoTrajeto(undefined, 1)).toBe(1);
    });
});

describe('pulinhoNoTrajeto', () => {
    it('passo inteiro (não encadeado): igual à fórmula antiga e termina em 0', () => {
        const t = montarTrajeto({ x: 3, y: 3, alt: 0 }, { x: 4, y: 3, alt: 0 });
        for (let i = 0; i < 20; i++) {
            const u = i / 20;
            const antigo = ALTURA_DO_PASSO * Math.abs(Math.sin(u * u * (3 - 2 * u) * t.comprimento * Math.PI));
            expect(pulinhoNoTrajeto(t, u)).toBeCloseTo(antigo, 9);
        }
        expect(pulinhoNoTrajeto(t, 1)).toBe(0);
    });
    it('0 no ar, sem trajeto e dentro de 0..ALTURA_DO_PASSO', () => {
        expect(pulinhoNoTrajeto(null, 0.5)).toBe(0);
        expect(pulinhoNoTrajeto(montarTrajeto({ x: 3, y: 3, alt: 4 }, { x: 4, y: 3, alt: 4 }, { ritmo: 0.3 }), 0.5)).toBe(0);
        const t = montarTrajeto({ x: 3, y: 3, alt: 0 }, { x: 5, y: 3, alt: 0 }, { ritmo: 0.3 });
        for (let i = 0; i <= 50; i++) {
            const v = pulinhoNoTrajeto(t, i / 50);
            expect(v).toBeGreaterThanOrEqual(0);
            expect(v).toBeLessThanOrEqual(ALTURA_DO_PASSO + 1e-12);
        }
    });
    it('replanejo encadeado em linha reta continua o pulinho sem salto', () => {
        // anda 1 casa em linha reta; no instante do replanejo, o novo passo parte da posição fracionária até a casa seguinte
        const ritmo = 0.3;
        let trajeto = montarTrajeto({ x: 3, y: 3, alt: 0 }, { x: 4, y: 3, alt: 0 }, { ritmo });
        let alvo = 4;
        let maiorSalto = 0;
        const h = 0.002; // quadros
        let relogio = 0; let inicio = 0;
        let ultimo = pulinhoNoTrajeto(trajeto, 0);
        const passos = [0.2, 0.5, 0.8, 1.1, 1.4];
        let i = 0;
        for (; relogio < 1.8; relogio += h) {
            if (i < passos.length && relogio >= passos[i]) {
                const pos = posicaoNoTrajeto(trajeto, (relogio - inicio) / trajeto.duracao);
                alvo += 1; i++;
                trajeto = montarTrajeto({ x: pos[0] - 0.5, y: pos[2] - 0.5, alt: pos[1] }, { x: alvo, y: 3, alt: 0 }, { ritmo });
                inicio = relogio;
                const novo = pulinhoNoTrajeto(trajeto, 0);
                maiorSalto = Math.max(maiorSalto, Math.abs(novo - ultimo));
            }
            const t = (relogio - inicio) / trajeto.duracao;
            const v = pulinhoNoTrajeto(trajeto, Math.min(t, 0.999999));
            if (relogio > 0) maiorSalto = Math.max(maiorSalto, Math.abs(v - ultimo));
            ultimo = v;
        }
        // variação por quadro de 2 ms fica pequena (nenhum salto de tamanho ALTURA_DO_PASSO)
        expect(maiorSalto).toBeLessThan(ALTURA_DO_PASSO * 0.1);
    });
});

describe('inclinacaoDoVoo', () => {
    it('sinal: indo para a direita da câmera inclina negativo (topo para a direita no three.js); esquerda positivo', () => {
        expect(inclinacaoDoVoo(2)).toBeLessThan(0);
        expect(inclinacaoDoVoo(-2)).toBeGreaterThan(0);
        expect(inclinacaoDoVoo(2)).toBeCloseTo(-inclinacaoDoVoo(-2), 12);
    });
    it('zero parado, e valores inválidos viram 0 (sem NaN e sem -0 problemático)', () => {
        expect(Math.abs(inclinacaoDoVoo(0))).toBe(0);
        for (const v of [NaN, undefined, null, 'abc']) expect(Math.abs(inclinacaoDoVoo(v))).toBe(0);
    });
    it('limita em ±INCLINACAO_MAXIMA_NO_VOO e é monotônica', () => {
        expect(inclinacaoDoVoo(1000)).toBeCloseTo(-INCLINACAO_MAXIMA_NO_VOO, 12);
        expect(inclinacaoDoVoo(-1000)).toBeCloseTo(INCLINACAO_MAXIMA_NO_VOO, 12);
        expect(inclinacaoDoVoo(Infinity)).toBeCloseTo(-INCLINACAO_MAXIMA_NO_VOO, 12);
        let anterior = Infinity;
        for (let v = -10; v <= 10; v += 0.5) { const r = inclinacaoDoVoo(v); expect(r).toBeLessThanOrEqual(anterior); anterior = r; }
    });
    it('a direção "direita da câmera" usada pelo token bate com o produto vetorial do three.js (câmera em +z olhando para -z: direita = +x)', () => {
        const cam = { x: 0, z: 10 }; const x = 0; const z = 0;
        const fx = x - cam.x; const fz = z - cam.z; const d = Math.hypot(fx, fz);
        const direita = [-fz / d, fx / d]; // mesmo cálculo de TokenAnimado3D
        expect(direita[0]).toBeCloseTo(1, 12);
        expect(direita[1]).toBeCloseTo(0, 12);
    });
});

// Simula o teclado: um passo novo chega a cada `intervalo` s; replaneja a partir da posição desenhada, como o TokenAnimado3D.
function simular({ intervalo, altitude, passos = 12, quadro = 1 / 120, alturas = new Map(), mapSize = 60, encadear = true }) {
    let relogio = 0; let inicio = 0; let fim = -Infinity;
    let trajeto = null;
    let pos = [10.5, altitude, 10.5];
    let alvo = 10;
    let proximo = 0; let n = 0;
    const amostras = []; // { vel, alt, durante }
    let anterior = pos.slice();
    const total = passos * intervalo + 1;
    for (; relogio < total; relogio += quadro) {
        let pulinho = 0;
        if (trajeto) {
            const t = (relogio - inicio) / trajeto.duracao;
            pos = posicaoNoTrajeto(trajeto, t);
            pulinho = pulinhoNoTrajeto(trajeto, t);
            if (t >= 1) { trajeto = null; fim = relogio; }
        }
        const alt = pos[1] + pulinho;
        const vel = Math.hypot(pos[0] - anterior[0], pos[2] - anterior[2]) / quadro;
        amostras.push({ vel, alt, t: relogio, durante: n >= 3 && n >= 3 && relogio >= 2 * intervalo && relogio <= (passos - 1) * intervalo });
        anterior = pos.slice();
        if (n < passos && relogio >= proximo) {
            alvo += 1; n++; proximo += intervalo;
            const ritmo = encadear ? ritmoDoEncadeamento({ emMovimento: !!trajeto, desdeQueParou: relogio - fim, desdeOInicioAnterior: relogio - inicio }) : null;
            const novo = montarTrajeto({ x: pos[0] - 0.5, y: pos[2] - 0.5, alt: pos[1] }, { x: alvo, y: 10, alt: altitude }, { alturas, mapSize, ritmo });
            trajeto = novo; inicio = relogio;
        }
    }
    return { amostras, pos, alvo };
}

describe('simulação de passos encadeados (tecla segurada)', () => {
    for (const [nome, intervalo] of [['jogador 0,3 s', 0.3], ['NPC 0,5 s', 0.5]]) {
        it(`no chão (${nome}): velocidade quase constante e chegada exata`, () => {
            const com = simular({ intervalo, altitude: 0 });
            const sem = simular({ intervalo, altitude: 0, encadear: false });
            const vCom = com.amostras.filter(a => a.durante).map(a => a.vel);
            const vSem = sem.amostras.filter(a => a.durante).map(a => a.vel);
            expect(desvio(vCom)).toBeLessThan(0.15);
            expect(desvio(vCom)).toBeLessThan(desvio(vSem) / 3);
            const media = vCom.reduce((s, v) => s + v, 0) / vCom.length;
            expect(media).toBeCloseTo(1 / intervalo, 0);
            expect(com.pos[0]).toBeCloseTo(com.alvo + 0.5, 9);
        }, 30000);
        it(`no ar, altitude 4 (${nome}): sem sobe-e-desce e velocidade constante`, () => {
            const com = simular({ intervalo, altitude: 4 });
            const sem = simular({ intervalo, altitude: 4, encadear: false });
            const aCom = com.amostras.filter(a => a.durante).map(a => a.alt);
            const aSem = sem.amostras.filter(a => a.durante).map(a => a.alt);
            expect(Math.max(...aCom) - Math.min(...aCom)).toBeLessThan(0.1);
            expect(Math.max(...aSem) - Math.min(...aSem)).toBeGreaterThan(0.05);
            const vCom = com.amostras.filter(a => a.durante).map(a => a.vel);
            expect(desvio(vCom)).toBeLessThan(0.15);
            expect(com.pos[1]).toBeCloseTo(4, 9);
        }, 30000);
    }
    it('passos esparsos (> janela de parada) não emendam: cada um é um passo normal', () => {
        const t = ritmoDoEncadeamento({ emMovimento: false, desdeQueParou: 1.2, desdeOInicioAnterior: 1.5 });
        expect(t).toBeNull();
    });
});

describe('PROPRIEDADE: voos encadeados também nunca atravessam obstáculos', () => {
    const distCasa = (px, pz, cx, cz) => Math.hypot(Math.max(cx - px, 0, px - (cx + 1)), Math.max(cz - pz, 0, pz - (cz + 1)));
    it('1500 mapas aleatórios com ritmo e passos curtos', () => {
        const rnd = mulberry32(777);
        const violacoes = []; let voos = 0; let encadeados = 0; let pe = 0;
        for (let m = 0; m < 1500; m++) {
            const lado = 20 + Math.floor(rnd() * 11);
            const alturas = new Map();
            for (let x = 0; x < lado; x++) for (let y = 0; y < lado; y++) if (rnd() < 0.18) alturas.set(k(x, y), 0.6 + rnd() * 8);
            const px0 = 2 + Math.floor(rnd() * (lado - 4)); const py0 = 2 + Math.floor(rnd() * (lado - 4));
            const de = { x: px0, y: py0, alt: rnd() < 0.6 ? rnd() * 12 : 0 };
            const para = { x: px0 + Math.floor(rnd() * 5) - 2, y: py0 + Math.floor(rnd() * 5) - 2, alt: rnd() < 0.6 ? rnd() * 12 : 0 };
            const ritmo = RITMO_MINIMO + rnd() * (RITMO_MAXIMO - RITMO_MINIMO);
            const t = montarTrajeto(de, para, { alturas, mapSize: lado, ritmo });
            if (!t) continue;
            const ctx = `mapa ${m}`;
            const fim = [para.x + 0.5, para.alt, para.y + 0.5];
            const pf = posicaoNoTrajeto(t, 1);
            if (pf[0] !== fim[0] || pf[1] !== fim[1] || pf[2] !== fim[2]) violacoes.push(`${ctx}: fim ${pf} != ${fim}`);
            if (t.encadeado) encadeados++;
            const cs = k(Math.round(de.x), Math.round(de.y)); const ce = k(para.x, para.y);
            if (t.voando) {
                voos++;
                for (let i = 0; i <= 200; i++) {
                    const [px, py, pz] = posicaoNoTrajeto(t, i / 200);
                    for (let cx = Math.floor(px - 1); cx <= Math.floor(px + 1); cx++) {
                        for (let cz = Math.floor(pz - 1); cz <= Math.floor(pz + 1); cz++) {
                            const kk = k(cx, cz);
                            if (kk === cs || kk === ce) continue;
                            const h = alturas.get(kk);
                            if (h > 0 && distCasa(px, pz, cx, cz) <= RAIO_DO_TOKEN && py < h - 1e-9) violacoes.push(`${ctx}: voo ${py.toFixed(3)} < ${h.toFixed(3)} em ${kk}`);
                        }
                    }
                }
            } else {
                pe++;
                const bloq = casasBloqueadas(alturas);
                for (let i = 0; i <= 200; i++) {
                    const [px, , pz] = posicaoNoTrajeto(t, i / 200);
                    for (const kk of bloq) {
                        if (kk === cs || kk === ce) continue;
                        const [cx, cz] = kk.split('_').map(Number);
                        if (px > cx + 1e-6 && px < cx + 1 - 1e-6 && pz > cz + 1e-6 && pz < cz + 1 - 1e-6) violacoes.push(`${ctx}: a pé dentro de ${kk}`);
                    }
                }
            }
            if (violacoes.length > 15) break;
        }
        expect(violacoes.slice(0, 15)).toEqual([]);
        expect(voos).toBeGreaterThan(100);
        expect(pe).toBeGreaterThan(50);
        expect(encadeados).toBeGreaterThan(100);
    }, 120000);
});

describe('subida segurando Espaço (passos de 2 m numa escala de 1,5 m, a cada 0,3 s)', () => {
    it('sobe contínuo: sem quadro parado, velocidade estável e o atraso não cresce até parar de emendar', () => {
        let atual = [3.5, 0, 3.5]; let traj = null; let inicio = 0; let fim = -Infinity; let relogio = 0; let curto = false;
        const vels = []; let alvo = 0; const dt = 1 / 60; let proximo = 0; let passos = 0; let maiorTrajeto = 0;
        while (passos < 15 || traj) {
            if (relogio >= proximo && passos < 15) {
                passos++; proximo = relogio + 0.3; alvo += 4 / 3;
                const ritmo = curto ? ritmoDoEncadeamento({ emMovimento: !!traj, desdeQueParou: relogio - fim, desdeOInicioAnterior: relogio - inicio }) : null;
                const n = montarTrajeto({ x: 3, y: 3, alt: atual[1] }, { x: 3, y: 3, alt: alvo }, { alturas: new Map(), mapSize: 30, ritmo });
                if (n) { traj = n; inicio = relogio; curto = n.comprimento <= CAMINHO_CURTO_PARA_ENCADEAR; if (relogio > 1) maiorTrajeto = Math.max(maiorTrajeto, n.comprimento); }
            }
            relogio += dt; const antes = atual[1];
            if (traj) { const t = (relogio - inicio) / traj.duracao; atual = posicaoNoTrajeto(traj, t); if (t >= 1) { traj = null; fim = relogio; } }
            if (relogio > 1 && passos < 15) vels.push((atual[1] - antes) / dt);
            if (relogio > 20) break;
        }
        expect(Math.min(...vels)).toBeGreaterThan(0); // nunca para no meio
        expect(desvio(vels)).toBeLessThan(0.15 * (vels.reduce((a, b) => a + b, 0) / vels.length));
        expect(maiorTrajeto).toBeLessThan(CAMINHO_CURTO_PARA_ENCADEAR); // continua emendando
        expect(atual[1]).toBeCloseTo(alvo, 10); // termina exatamente na altura das regras
    });
});
