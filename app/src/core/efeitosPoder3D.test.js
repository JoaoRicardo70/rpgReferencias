import { describe, it, expect } from 'vitest';
import {
    COR_NEUTRA, COR_CINETICO, IDADE_MAXIMA_DO_EVENTO_MS, NOVOS_POR_VEZ, LIMITE_DE_EFEITOS, VOO_MINIMO, VOO_MAXIMO, DURACAO_DO_CORTE,
    corDoElemento, nivelDoGolpe, alvosDaEntrada, numeroDoDano, efeitoDaEntrada, entradasNovas, juntarEfeitos,
    formaDoTrajeto, duracaoDaChegada, destinoDoErro, pontoNoVoo, explosaoDoImpacto, faiscasDoImpacto, posicaoDaFaisca,
    opacidadeAoSumir, duracaoTotal, peitoDe,
} from './efeitosPoder3D';

describe('corDoElemento', () => {
    it('usa a cor da lista do sistema', () => {
        expect(corDoElemento('fogo')).toBe('#ff4444');
        expect(corDoElemento('Elemento Raio')).toBe('#ffcc00');
        expect(corDoElemento('Gelo Verdadeiro')).toBe('#00ffff');
    });
    it('Cinético é branco e o resto cai na neutra', () => {
        expect(corDoElemento('fisico')).toBe(COR_CINETICO);
        expect(corDoElemento('')).toBe(COR_NEUTRA);
        expect(corDoElemento(null)).toBe(COR_NEUTRA);
        expect(corDoElemento('elemento inventado')).toBe(COR_NEUTRA);
    });
});

describe('nivelDoGolpe', () => {
    it('lê golpeNivel e cai no golpeCritico do feed antigo', () => {
        expect(nivelDoGolpe({ golpeNivel: 'fatal' })).toBe('fatal');
        expect(nivelDoGolpe({ golpeNivel: 'qualquer', golpeCritico: true })).toBe('critico');
        expect(nivelDoGolpe({})).toBe('normal');
        expect(nivelDoGolpe(null)).toBe('normal');
    });
});

describe('alvosDaEntrada', () => {
    it('acerto: cada alvo da área com acertou, pelo id pj:', () => {
        const e = { tipo: 'acerto', alvosArea: [{ alvoId: 'pj:Bruno', nome: 'Bruno', acertou: true }, { alvoId: 'pj:Caio', nome: 'x', acertou: false }] };
        expect(alvosDaEntrada(e)).toEqual([{ nome: 'Bruno', acertou: true }, { nome: 'Caio', acertou: false }]);
    });
    it('dano: alvosAplicados (área) ou alvoNome (único), sem repetidos nem vazios', () => {
        expect(alvosDaEntrada({ tipo: 'dano', alvosAplicados: ['A', 'B', 'A', ''] })).toEqual([{ nome: 'A', acertou: true }, { nome: 'B', acertou: true }]);
        expect(alvosDaEntrada({ tipo: 'dano', alvoNome: 'Bruno' })).toEqual([{ nome: 'Bruno', acertou: true }]);
        expect(alvosDaEntrada({ tipo: 'dano' })).toEqual([]);
    });
    it('outros tipos não têm alvo', () => {
        expect(alvosDaEntrada({ tipo: 'sistema', alvoNome: 'X' })).toEqual([]);
        expect(alvosDaEntrada(null)).toEqual([]);
    });
});

describe('numeroDoDano', () => {
    it('jogador vê o dano do golpe; Mestre com alvo único vê o aplicado', () => {
        const e = { tipo: 'dano', dano: 1500, danoAplicado: 900, alvoNome: 'B' };
        expect(numeroDoDano(e)).toBe((1500).toLocaleString('pt-BR'));
        expect(numeroDoDano(e, { isMestre: true })).toBe((900).toLocaleString('pt-BR'));
        expect(numeroDoDano({ tipo: 'dano', dano: 10, danoAplicado: 3, alvosAplicados: ['a'] }, { isMestre: true })).toBe('10');
    });
    it('sem número válido ou fora do dano: null', () => {
        expect(numeroDoDano({ tipo: 'dano', dano: 'x' })).toBeNull();
        expect(numeroDoDano({ tipo: 'dano', dano: -5 })).toBeNull();
        expect(numeroDoDano({ tipo: 'acerto', dano: 5 })).toBeNull();
    });
});

describe('efeitoDaEntrada', () => {
    it('dano vira efeito com cor, nível, forma, número e morte', () => {
        const ef = efeitoDaEntrada({ tipo: 'dano', ts: 5, nome: 'Alice', alvoNome: 'Bruno', elemento: 'fogo', golpeNivel: 'critico', dano: 10, tipoGolpe: 'projetil', alvoSobreviveu: false });
        expect(ef).toMatchObject({ id: 'dano|5|Alice', tipo: 'dano', atacante: 'Alice', cor: '#ff4444', nivel: 'critico', forma: 'projetil', numero: '10', morreu: true, area: 0 });
    });
    it('acerto é neutro, sem número e sempre normal', () => {
        const ef = efeitoDaEntrada({ tipo: 'acerto', ts: 1, nome: 'A', golpeNivel: 'fatal', alvosArea: [{ alvoId: 'pj:B', acertou: false }] });
        expect(ef).toMatchObject({ cor: COR_NEUTRA, nivel: 'normal', numero: null, morreu: false, forma: '' });
    });
    it('área com vários alvos tem onda de pelo menos 1 casa', () => {
        expect(efeitoDaEntrada({ tipo: 'dano', ts: 1, nome: 'A', alvosAplicados: ['B', 'C'] }).area).toBe(1);
        expect(efeitoDaEntrada({ tipo: 'dano', ts: 1, nome: 'A', alvosAplicados: ['B', 'C'], areaEf: 3 }).area).toBe(3);
    });
    it('usa _chave no id quando existe', () => {
        expect(efeitoDaEntrada({ tipo: 'dano', _chave: 'k1', nome: 'A', alvoNome: 'B' }).id).toBe('dano|k1');
    });
    it('sem atacante, sem alvo, golpe em si mesmo ou outro tipo: null', () => {
        expect(efeitoDaEntrada({ tipo: 'dano', alvoNome: 'B' })).toBeNull();
        expect(efeitoDaEntrada({ tipo: 'dano', nome: 'A' })).toBeNull();
        expect(efeitoDaEntrada({ tipo: 'dano', nome: 'A', alvoNome: 'A' })).toBeNull();
        expect(efeitoDaEntrada({ tipo: 'sistema', nome: 'A', alvoNome: 'B' })).toBeNull();
    });
});

describe('entradasNovas', () => {
    const agora = 1_000_000;
    const feed = [1, 2, 3, 4, 5, 6].map(i => ({ tipo: 'dano', ts: agora - i * 100 }));
    it('pega só as que chegaram, recentes, no máximo NOVOS_POR_VEZ', () => {
        expect(entradasNovas(feed, 6, 6, agora)).toEqual([]);
        expect(entradasNovas(feed, 5, 6, agora)).toEqual([feed[5]]);
        expect(entradasNovas(feed, 0, 6, agora)).toHaveLength(NOVOS_POR_VEZ);
    });
    it('feed velho (carregado agora), sem ts ou do futuro distante não anima', () => {
        const velho = [{ ts: agora - IDADE_MAXIMA_DO_EVENTO_MS - 1 }, { tipo: 'dano' }, { ts: agora + IDADE_MAXIMA_DO_EVENTO_MS + 1 }, { ts: agora }];
        expect(entradasNovas(velho, 0, 4, agora)).toEqual([{ ts: agora }]);
    });
    it('conta com o feed podado (descartados) e entradas vazias', () => {
        expect(entradasNovas([null, { ts: agora }], 10, 12, agora)).toEqual([{ ts: agora }]);
        expect(entradasNovas(null, 0, 3, agora)).toEqual([]);
    });
});

describe('juntarEfeitos', () => {
    it('não repete id e guarda só os mais recentes', () => {
        expect(juntarEfeitos([{ id: 'a' }], [{ id: 'a' }, { id: 'b' }, null])).toEqual([{ id: 'a' }, { id: 'b' }]);
        const muitos = Array.from({ length: LIMITE_DE_EFEITOS + 3 }, (_, i) => ({ id: `e${i}` }));
        const r = juntarEfeitos([], muitos);
        expect(r).toHaveLength(LIMITE_DE_EFEITOS);
        expect(r[0].id).toBe('e3');
    });
});

describe('trajeto', () => {
    const de = [0, 0.7, 0];
    it('forma declarada vale; sem ela, perto é corte e longe é projétil', () => {
        expect(formaDoTrajeto('projetil', de, [1, 0.7, 0])).toBe('projetil');
        expect(formaDoTrajeto('golpe', de, [9, 0.7, 0])).toBe('golpe');
        expect(formaDoTrajeto('', de, [1, 0.7, 1])).toBe('golpe');
        expect(formaDoTrajeto('', de, [5, 0.7, 0])).toBe('projetil');
        expect(formaDoTrajeto('', null, [5, 0.7, 0])).toBe('golpe');
    });
    it('a chegada respeita os limites e sem atacante é imediata', () => {
        expect(duracaoDaChegada('projetil', de, [1, 0.7, 0])).toBe(VOO_MINIMO);
        expect(duracaoDaChegada('projetil', de, [500, 0.7, 0])).toBe(VOO_MAXIMO);
        expect(duracaoDaChegada('golpe', de, [1, 0.7, 0])).toBe(DURACAO_DO_CORTE);
        expect(duracaoDaChegada('projetil', null, [1, 0.7, 0])).toBe(0);
    });
    it('peito fica acima dos pés', () => {
        expect(peitoDe([1, 2, 3])[1]).toBeGreaterThan(2);
        expect(peitoDe(null)).toBeNull();
    });
    it('o voo começa e termina nos pontos e faz arco no meio', () => {
        const para = [10, 0.7, 0];
        expect(pontoNoVoo(de, para, 0)).toEqual(de);
        expect(pontoNoVoo(de, para, 1)[0]).toBeCloseTo(10);
        expect(pontoNoVoo(de, para, 1)[1]).toBeCloseTo(0.7);
        expect(pontoNoVoo(de, para, 0.5)[1]).toBeGreaterThan(0.7);
        expect(pontoNoVoo(de, para, 7)[0]).toBeCloseTo(10);
    });
    it('quem esquivou: o projétil passa além e para o lado, sempre do mesmo jeito', () => {
        const para = [10, 0.7, 0];
        const d = destinoDoErro(de, para, 'Caio');
        expect(d[0]).toBeGreaterThan(10);
        expect(Math.abs(d[2])).toBeGreaterThan(0.5);
        expect(destinoDoErro(de, para, 'Caio')).toEqual(d);
        expect(destinoDoErro(null, para, 'x')).toBe(para);
    });
});

describe('impacto', () => {
    it('a explosão cresce, some e é maior no fatal', () => {
        expect(explosaoDoImpacto(-0.1).visivel).toBe(false);
        expect(explosaoDoImpacto(5).visivel).toBe(false);
        const a = explosaoDoImpacto(0.1); const b = explosaoDoImpacto(0.5);
        expect(b.raio).toBeGreaterThan(a.raio);
        expect(b.opacidade).toBeLessThan(a.opacidade);
        expect(explosaoDoImpacto(0.3, 'fatal').raio).toBeGreaterThan(explosaoDoImpacto(0.3, 'normal').raio);
    });
    it('faíscas são fixas pela semente e caem com o tempo', () => {
        const f = faiscasDoImpacto(42, 5);
        expect(f).toHaveLength(5);
        expect(faiscasDoImpacto(42, 5)).toEqual(f);
        expect(faiscasDoImpacto(42, -1)).toEqual([]);
        expect(posicaoDaFaisca(f[0], 0)).toEqual([0, 0, 0]);
        expect(posicaoDaFaisca(f[0], 3)[1]).toBeLessThan(0);
    });
    it('opacidadeAoSumir: inteira até 2/3 e zero no fim', () => {
        expect(opacidadeAoSumir(0.1, 1)).toBe(1);
        expect(opacidadeAoSumir(0.9, 1)).toBeCloseTo(0.3);
        expect(opacidadeAoSumir(1, 1)).toBe(0);
        expect(opacidadeAoSumir(-1, 1)).toBe(0);
    });
    it('o efeito de dano dura mais que o voo e o número', () => {
        expect(duracaoTotal({ tipo: 'dano' })).toBeGreaterThan(VOO_MAXIMO + 1.5);
        expect(duracaoTotal({ tipo: 'acerto' })).toBeGreaterThan(VOO_MAXIMO);
    });
});
