import { describe, it, expect, vi, beforeEach } from 'vitest';

// Controle sobre os calculos de vitais/poder: `ctl.on` liga os falsos; desligado, usa o codigo real.
const ctl = vi.hoisted(() => ({ on: false, max: {}, fator: {} }));
vi.mock('./vitals', async () => {
    const real = await vi.importActual('./vitals');
    return {
        ...real,
        getVitalMax: (k, f) => (ctl.on ? (ctl.max[k] ?? 0) : real.getVitalMax(k, f)),
        getVitalMaxEstavel: (k, f) => (ctl.on ? (ctl.max[k] ?? 0) : real.getVitalMaxEstavel(k, f)),
    };
});
vi.mock('./poder', async () => {
    const real = await vi.importActual('./poder');
    return { ...real, calcularFatorMultiplicadorForca: (f, k) => (ctl.on ? (ctl.fator[k] ?? 1) : real.calcularFatorMultiplicadorForca(f, k)) };
});

import useStore from '../stores/useStore';
import { FATOR_EXIBICAO_VITAIS } from './vitals';
import { posicaoNaCena, retratosDaIniciativa, vitaisDoCartao, porcentagem, dentroDaZona, etiquetasDoPersonagem, movimentoDoPainel } from './hud3D';

beforeEach(() => { ctl.on = false; ctl.max = {}; ctl.fator = {}; });

describe('posicaoNaCena', () => {
    it('formato novo posicoes[cenaId]', () => {
        const pos = { x: 1, y: 2 };
        expect(posicaoNaCena({ posicoes: { a: pos } }, 'a')).toBe(pos);
        expect(posicaoNaCena({ posicoes: { a: pos } }, 'b')).toBeNull();
    });
    it('formato antigo posicao.cenaId', () => {
        const pos = { cenaId: 'a', x: 1 };
        expect(posicaoNaCena({ posicao: pos }, 'a')).toBe(pos);
        expect(posicaoNaCena({ posicao: pos }, 'b')).toBeNull();
    });
    it('cena default: posicao sem cenaId', () => {
        const pos = { x: 1 };
        expect(posicaoNaCena({ posicao: pos }, 'default')).toBe(pos);
        expect(posicaoNaCena({ posicao: pos }, 'a')).toBeNull();
    });
    it('o formato novo vence o antigo', () => {
        const nova = { x: 9 };
        expect(posicaoNaCena({ posicoes: { a: nova }, posicao: { cenaId: 'a', x: 1 } }, 'a')).toBe(nova);
    });
    it('ficha nula/vazia', () => {
        expect(posicaoNaCena(null, 'a')).toBeNull();
        expect(posicaoNaCena(undefined, 'a')).toBeNull();
        expect(posicaoNaCena({}, 'a')).toBeNull();
    });
});

describe('retratosDaIniciativa', () => {
    const P = { x: 0, y: 0 };
    const jogadores = {
        Ana: { iniciativa: 10, posicoes: { c1: P } },
        Bia: { iniciativa: 20, posicoes: { c1: P } },
        Caio: { iniciativa: 15, posicao: { cenaId: 'c1' } },
        Zero: { iniciativa: 0, posicoes: { c1: P } },
        Fora: { iniciativa: 99, posicoes: { c2: P } },
    };
    const nomes = (r) => r.map(e => e.nome);

    it('filtra por cena e ordena por iniciativa decrescente', () => {
        expect(nomes(retratosDaIniciativa({ jogadores, cenaId: 'c1' }))).toEqual(['Bia', 'Caio', 'Ana', 'Zero']);
    });
    it('entradas trazem nome, ficha, init, oculto, rolou e vez', () => {
        const [bia] = retratosDaIniciativa({ jogadores, cenaId: 'c1' });
        expect(bia).toMatchObject({ nome: 'Bia', init: 20, oculto: false, rolou: true, vez: false });
        expect(bia.ficha).toBe(jogadores.Bia);
    });
    it('iniciativa 0 ou invalida: rolou=false', () => {
        const r = retratosDaIniciativa({ jogadores: { X: { iniciativa: 'abc', posicoes: { c1: P } }, Y: { posicoes: { c1: P } } }, cenaId: 'c1' });
        expect(r.every(e => e.init === 0 && e.rolou === false)).toBe(true);
    });
    it('jogadores nulo ou sem args da lista vazia', () => {
        expect(retratosDaIniciativa({ jogadores: null, cenaId: 'c1' })).toEqual([]);
        expect(retratosDaIniciativa()).toEqual([]);
    });
    describe('ocultos', () => {
        it('jogador nao ve token oculto', () => {
            expect(nomes(retratosDaIniciativa({ jogadores, cenaId: 'c1', tokensOcultos: ['Bia'], isMestre: false }))).toEqual(['Caio', 'Ana', 'Zero']);
        });
        it('Mestre ve e recebe a flag oculto', () => {
            const r = retratosDaIniciativa({ jogadores, cenaId: 'c1', tokensOcultos: ['Bia'], isMestre: true });
            expect(nomes(r)).toContain('Bia');
            expect(r.find(e => e.nome === 'Bia').oculto).toBe(true);
            expect(r.find(e => e.nome === 'Ana').oculto).toBe(false);
        });
        it('tokensOcultos que nao e array e ignorado', () => {
            expect(retratosDaIniciativa({ jogadores, cenaId: 'c1', tokensOcultos: { Bia: true } })).toHaveLength(4);
            expect(retratosDaIniciativa({ jogadores, cenaId: 'c1', tokensOcultos: null })).toHaveLength(4);
        });
    });
    describe('naoDistingue (cego)', () => {
        it('mostra so o proprio', () => {
            expect(nomes(retratosDaIniciativa({ jogadores, cenaId: 'c1', naoDistingue: true, meuNome: 'Ana' }))).toEqual(['Ana']);
        });
        it('sem estar na cena, nao mostra ninguem', () => {
            expect(retratosDaIniciativa({ jogadores, cenaId: 'c1', naoDistingue: true, meuNome: 'Fora' })).toEqual([]);
        });
    });
    describe('vez', () => {
        const ordem = [{ nome: 'Bia' }, { nome: 'Caio' }, { nome: 'Ana' }];
        const vez = (turnoIndex, extra = {}) => retratosDaIniciativa({ jogadores, cenaId: 'c1', ordem, turnoIndex, ...extra }).filter(e => e.vez).map(e => e.nome);
        it('ordem[turnoIndex]', () => {
            expect(vez(0)).toEqual(['Bia']);
            expect(vez(1)).toEqual(['Caio']);
            expect(vez(2)).toEqual(['Ana']);
        });
        it('indice alem do tamanho da a volta', () => {
            expect(vez(3)).toEqual(['Bia']);
            expect(vez(7)).toEqual(['Caio']);
        });
        it('indice negativo da a volta', () => {
            expect(vez(-1)).toEqual(['Ana']);
            expect(vez(-4)).toEqual(['Ana']);
        });
        it('indice invalido cai em 0', () => {
            expect(vez(undefined)).toEqual(['Bia']);
            expect(vez('x')).toEqual(['Bia']);
        });
        it('ordem vazia ou invalida: ninguem tem a vez', () => {
            expect(retratosDaIniciativa({ jogadores, cenaId: 'c1', ordem: [], turnoIndex: 0 }).some(e => e.vez)).toBe(false);
            expect(retratosDaIniciativa({ jogadores, cenaId: 'c1', ordem: null }).some(e => e.vez)).toBe(false);
        });
        it('quem nao rolou (init 0) nunca tem a vez', () => {
            const r = retratosDaIniciativa({ jogadores, cenaId: 'c1', ordem: [{ nome: 'Zero' }], turnoIndex: 0 });
            expect(r.find(e => e.nome === 'Zero').vez).toBe(false);
            expect(r.find(e => e.nome === 'Zero').rolou).toBe(false);
        });
        it('da vez fora da cena: ninguem aparece com a vez', () => {
            expect(vez(0, { ordem: [{ nome: 'Fora' }] })).toEqual([]);
        });
    });
});

describe('vitaisDoCartao', () => {
    it('ficha nula ou nao-objeto', () => {
        expect(vitaisDoCartao(null)).toEqual({ vida: null, energias: [] });
        expect(vitaisDoCartao(undefined)).toEqual({ vida: null, energias: [] });
        expect(vitaisDoCartao('x')).toEqual({ vida: null, energias: [] });
    });
    it('ficha padrao da loja: vida com max > 0 e energias com max > 0', () => {
        const ficha = useStore.getState().minhaFicha;
        const { vida, energias } = vitaisDoCartao(ficha);
        expect(vida).toBeTruthy();
        expect(vida.max).toBeGreaterThan(0);
        expect(Number.isFinite(vida.atual)).toBe(true);
        expect(energias.every(e => e.max > 0 && ['mana', 'aura', 'chakra', 'corpo'].includes(e.chave) && e.rotulo)).toBe(true);
        expect(energias.length).toBeGreaterThan(0);
    });
    describe('com maximos controlados', () => {
        it('divide por FATOR_EXIBICAO_VITAIS e derruba energias com max 0', () => {
            ctl.on = true;
            ctl.max = { vida: 100, mana: 50, aura: 0, chakra: 20, corpo: 0 };
            const r = vitaisDoCartao({ vida: { atual: 40 }, mana: { atual: 25 }, chakra: { atual: 5 } });
            expect(r.vida.max).toBeGreaterThan(0);
            expect(r.energias.map(e => e.chave)).toEqual(['mana', 'chakra']);
            expect(r.energias.map(e => e.rotulo)).toEqual(['Mana', 'Chakra']);
            const mana = r.energias[0];
            expect(mana.atual).toBeCloseTo(25 / FATOR_EXIBICAO_VITAIS);
            expect(mana.max).toBeGreaterThan(0);
        });
        it('sem nenhuma energia: lista vazia', () => {
            ctl.on = true;
            ctl.max = { vida: 100 };
            expect(vitaisDoCartao({ vida: { atual: 1 } }).energias).toEqual([]);
        });
        it('vida com max 0 vira null', () => {
            ctl.on = true;
            ctl.max = { vida: 0, mana: 10 };
            const r = vitaisDoCartao({ vida: { atual: 0 } });
            expect(r.vida).toBeNull();
            expect(r.energias).toHaveLength(1);
        });
        it('energia sem atual conta como 0', () => {
            ctl.on = true;
            ctl.max = { aura: 10 };
            expect(vitaisDoCartao({}).energias[0].atual).toBe(0);
        });
        it('o fator de forca multiplica o maximo exibido', () => {
            ctl.on = true;
            ctl.max = { mana: 100 };
            const base = vitaisDoCartao({}).energias[0].max;
            ctl.fator = { mana: 3 };
            expect(vitaisDoCartao({}).energias[0].max).toBeCloseTo(base * 3);
        });
    });
});

describe('porcentagem', () => {
    it('calcula', () => expect(porcentagem(50, 200)).toBe(25));
    it('limita em 0..100', () => {
        expect(porcentagem(300, 100)).toBe(100);
        expect(porcentagem(-5, 100)).toBe(0);
    });
    it('max 0, negativo ou invalido: 0', () => {
        expect(porcentagem(10, 0)).toBe(0);
        expect(porcentagem(10, -3)).toBe(0);
        expect(porcentagem(10, undefined)).toBe(0);
    });
    it('atual invalido: 0', () => expect(porcentagem('abc', 10)).toBe(0));
});

describe('dentroDaZona', () => {
    const zona = { x: 5, y: 5, z: 0, raio: 2 };
    it('dentro e na borda do raio', () => {
        expect(dentroDaZona({ x: 5, y: 5, z: 0 }, zona)).toBe(true);
        expect(dentroDaZona({ x: 7, y: 5, z: 0 }, zona)).toBe(true);
        expect(dentroDaZona({ x: 5, y: 3, z: 0 }, zona)).toBe(true);
    });
    it('fora do raio em x ou y', () => {
        expect(dentroDaZona({ x: 8, y: 5, z: 0 }, zona)).toBe(false);
        expect(dentroDaZona({ x: 5, y: 8, z: 0 }, zona)).toBe(false);
    });
    it('usa a maior diferenca (nao a soma)', () => expect(dentroDaZona({ x: 7, y: 7, z: 0 }, zona)).toBe(true));
    it('altura convertida pela escala (floor): 1.5 por quadrado', () => {
        expect(dentroDaZona({ x: 5, y: 5, z: 4.4 }, zona)).toBe(true);   // floor(4.4/1.5)=2
        expect(dentroDaZona({ x: 5, y: 5, z: 4.5 }, zona)).toBe(false);  // 3
        expect(dentroDaZona({ x: 5, y: 5, z: 3 }, zona, 1)).toBe(false); // 3 quadrados com escala 1
        expect(dentroDaZona({ x: 5, y: 5, z: 2 }, zona, 1)).toBe(true);
    });
    it('altura abaixo da zona tambem conta (modulo)', () => {
        expect(dentroDaZona({ x: 5, y: 5, z: -4.5 }, zona)).toBe(false);
        expect(dentroDaZona({ x: 5, y: 5, z: -3 }, zona)).toBe(true);
    });
    it('escala invalida cai em 1.5', () => {
        expect(dentroDaZona({ x: 5, y: 5, z: 4.5 }, zona, 0)).toBe(false);
        expect(dentroDaZona({ x: 5, y: 5, z: 4.4 }, zona, -2)).toBe(true);
    });
    it('raio 0 so acerta a propria celula', () => {
        expect(dentroDaZona({ x: 1, y: 1, z: 0 }, { x: 1, y: 1, z: 0, raio: 0 })).toBe(true);
        expect(dentroDaZona({ x: 2, y: 1, z: 0 }, { x: 1, y: 1, z: 0, raio: 0 })).toBe(false);
    });
    it('pos ou zona ausentes: false', () => {
        expect(dentroDaZona(null, zona)).toBe(false);
        expect(dentroDaZona({ x: 0, y: 0 }, null)).toBe(false);
    });
    it('z ausente conta como 0', () => expect(dentroDaZona({ x: 5, y: 5 }, { x: 5, y: 5, raio: 1 })).toBe(true));
});

describe('etiquetasDoPersonagem', () => {
    const base = { ficha: {}, nome: 'Ana', pos: { x: 5, y: 5, z: 0 }, cenaId: 'c1' };
    const textos = (args) => etiquetasDoPersonagem({ ...base, ...args }).map(t => t.texto);

    it('sem nada: lista vazia', () => {
        expect(etiquetasDoPersonagem(base)).toEqual([]);
        expect(etiquetasDoPersonagem()).toEqual([]);
    });
    describe('Voando', () => {
        it('so com z > 0', () => {
            expect(textos({ pos: { x: 0, y: 0, z: 0 } })).toEqual([]);
            expect(textos({ pos: { x: 0, y: 0, z: -3 } })).toEqual([]);
            expect(textos({ pos: { x: 0, y: 0 } })).toEqual([]);
            expect(etiquetasDoPersonagem({ ...base, pos: { x: 0, y: 0, z: 6 } })).toEqual([{ id: 'voando', tipo: 'voando', texto: 'Voando 6 m' }]);
        });
    });
    describe('Oculto', () => {
        it('so com verOculto e na lista', () => {
            expect(textos({ tokensOcultos: ['Ana'], verOculto: true })).toEqual(['Oculto']);
            expect(textos({ tokensOcultos: ['Ana'], verOculto: false })).toEqual([]);
            expect(textos({ tokensOcultos: ['Bia'], verOculto: true })).toEqual([]);
            expect(textos({ tokensOcultos: null, verOculto: true })).toEqual([]);
        });
    });
    describe('zonas', () => {
        const zona = { id: 'z1', nome: 'Lava', cenaId: 'c1', x: 5, y: 5, z: 0, raio: 1 };
        it('dentro da zona da mesma cena', () => {
            expect(etiquetasDoPersonagem({ ...base, zonas: [zona] })).toEqual([{ id: 'zonaz1', tipo: 'zona', texto: 'Na zona: Lava' }]);
        });
        it('zona de outra cena nao conta', () => expect(textos({ zonas: [{ ...zona, cenaId: 'c2' }] })).toEqual([]));
        it('zona sem cenaId e da cena default', () => {
            const { cenaId, ...semCena } = zona;
            expect(textos({ zonas: [semCena], cenaId: 'default' })).toEqual(['Na zona: Lava']);
            expect(textos({ zonas: [semCena] })).toEqual([]);
        });
        it('fora do raio nao conta', () => expect(textos({ zonas: [{ ...zona, x: 20 }] })).toEqual([]));
        it('altura convertida pela escala', () => {
            const alta = { ...zona, raio: 2 };
            expect(textos({ pos: { x: 5, y: 5, z: 3 }, zonas: [alta], escala: 1.5 })).toContain('Na zona: Lava');
            expect(textos({ pos: { x: 5, y: 5, z: 3 }, zonas: [alta], escala: 1 })).not.toContain('Na zona: Lava');
        });
        it('sem nome vira Zona; sem id usa o indice; entradas nulas ignoradas', () => {
            const r = etiquetasDoPersonagem({ ...base, zonas: [null, { cenaId: 'c1', x: 5, y: 5, z: 0, raio: 1 }] });
            expect(r).toEqual([{ id: 'zona0', tipo: 'zona', texto: 'Na zona: Zona' }]);
        });
        it('varias zonas, varias etiquetas', () => {
            expect(textos({ zonas: [zona, { ...zona, id: 'z2', nome: 'Gelo' }] })).toEqual(['Na zona: Lava', 'Na zona: Gelo']);
        });
        it('zonas que nao e array e ignorado', () => expect(textos({ zonas: { a: 1 } })).toEqual([]));
        it('sem pos nao ha zona', () => expect(etiquetasDoPersonagem({ ...base, pos: null, zonas: [zona] })).toEqual([]));
    });
    describe('estados', () => {
        it('usa o nome de ESTADOS e x stacks', () => {
            const r = etiquetasDoPersonagem({ ...base, ficha: { condicoes: [{ id: 'sangrando', stacks: 1 }, { id: 'queimado', stacks: 3 }] } });
            expect(r).toEqual([
                { id: 'estado-sangrando', tipo: 'estado', texto: 'Sangrando' },
                { id: 'estado-queimado', tipo: 'estado', texto: 'Queimado ×3' },
            ]);
        });
        it('ids invalidos e stacks 0 sao ignorados', () => {
            expect(textos({ ficha: { condicoes: [{ id: 'nao-existe', stacks: 2 }, { id: 'lento', stacks: 0 }] } })).toEqual([]);
        });
    });
    it('ordem: Voando, Oculto, zona, estados', () => {
        const r = etiquetasDoPersonagem({ ...base, pos: { x: 5, y: 5, z: 3 }, tokensOcultos: ['Ana'], verOculto: true, zonas: [{ id: 1, nome: 'Z', cenaId: 'c1', x: 5, y: 5, z: 3, raio: 1 }], ficha: { condicoes: [{ id: 'lento', stacks: 2 }] } });
        expect(r.map(t => t.tipo)).toEqual(['voando', 'oculto', 'zona', 'estado']);
    });
});

describe('movimentoDoPainel', () => {
    it('ficha vazia: neutro, altitude da posicao', () => {
        expect(movimentoDoPainel({}, 'Ana', { z: 4 })).toEqual({ emCombate: false, quadrados: 0, velocidadeZero: false, bonus: 0, mult: 1, altitude: 4 });
    });
    it('sem argumentos', () => {
        expect(movimentoDoPainel()).toEqual({ emCombate: false, quadrados: 0, velocidadeZero: false, bonus: 0, mult: 1, altitude: 0 });
    });
    it('pos sem z ou nula: altitude 0', () => {
        expect(movimentoDoPainel({}, 'Ana', {}).altitude).toBe(0);
        expect(movimentoDoPainel({}, 'Ana', null).altitude).toBe(0);
    });
    it('iniciativa > 0: emCombate', () => expect(movimentoDoPainel({ iniciativa: 12 }, 'Ana').emCombate).toBe(true));
    it('quadrados percorridos no turno vindos da ficha', () => {
        const m = movimentoDoPainel({ iniciativa: 5, combate: { quadradosNoTurno: 4 } }, 'Ana');
        expect(m.emCombate).toBe(true);
        expect(m.quadrados).toBeGreaterThanOrEqual(0);
    });
    it('estado Imobilizado: velocidadeZero', () => {
        expect(movimentoDoPainel({ condicoes: [{ id: 'imobilizado', stacks: 1 }] }, 'Ana').velocidadeZero).toBe(true);
    });
    it('estado Lento muda o multiplicador', () => {
        expect(movimentoDoPainel({ condicoes: [{ id: 'lento', stacks: 1 }] }, 'Ana').mult).toBeLessThan(1);
    });
    it('ficha nula: neutro', () => expect(movimentoDoPainel(null, 'Ana', { z: 2 })).toMatchObject({ emCombate: false, velocidadeZero: false, mult: 1, altitude: 2 }));
});
