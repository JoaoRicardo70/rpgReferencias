import { describe, it, expect } from 'vitest';
import { evasaoDaFicha, danoComEvasao, textoDaEvasao, evasaoNoFeed, semComoEsquivar } from './evasao.js';
import { ajudasDaFicha, ajudasContra, somarAjuda, ajudasDepoisDoAtaque, passarTurnoDasAjudas, zerarAjudas, mesmoPersonagem, textoAjudaRecebida, LIMITE_AJUDAS, ALCANCE_AJUDAR } from './ajudar.js';
import { reacaoDeRedirecionar, redirecionarDisponivel, candidatosAoLado } from './redirecionar.js';
import { opcoesDeReacao, getReacoesDosEfeitos } from './reacoes.js';
import { lerPedidos, escolhasDoFeed, resolverPedido, REDIRECIONAR } from './escolhaDefesa.js';
import { passarTurnoDasRecargas, zerarRecargas } from './recargaPoder.js';
import { calcularAcerto } from './engine.js';

const ficha = (over = {}) => ({ poderes: [], passivas: [], inventario: [], ...over });
const comEvasao = (...valores) => ficha({ passivas: valores.map((v, i) => ({ nome: `Ev${i}`, efeitos: [{ atributo: 'evasao', propriedade: 'base', valor: v }] })) });
const comEstado = (f, id) => ({ ...f, condicoes: [{ id, stacks: 1 }] });

describe('core/evasao.js', () => {
    it('sem efeito a Evasao e 0', () => {
        expect(evasaoDaFicha(ficha())).toBe(0);
    });
    it('le a % do efeito', () => {
        expect(evasaoDaFicha(comEvasao(50))).toBe(50);
    });
    it('varios efeitos: vale o maior, nunca a soma', () => {
        expect(evasaoDaFicha(comEvasao(30, 50, 20))).toBe(50);
        expect(evasaoDaFicha(comEvasao(60, 60))).toBe(60);
    });
    it('limita em 100 e ignora valores 0, negativos e lixo', () => {
        expect(evasaoDaFicha(comEvasao(250))).toBe(100);
        expect(evasaoDaFicha(comEvasao(0))).toBe(0);
        expect(evasaoDaFicha(comEvasao(-40))).toBe(0);
        expect(evasaoDaFicha(comEvasao('abc'))).toBe(0);
        expect(evasaoDaFicha(comEvasao(33.9))).toBe(33);
    });
    it('imobilizado ou incapacitado: Evasao 0 mesmo com efeito', () => {
        expect(evasaoDaFicha(comEstado(comEvasao(50), 'imobilizado'))).toBe(0);
        expect(evasaoDaFicha(comEstado(comEvasao(50), 'incapacitado'))).toBe(0);
        expect(semComoEsquivar(comEstado(ficha(), 'imobilizado'))).toBe(true);
        expect(semComoEsquivar(ficha())).toBe(false);
    });
    it('lento ainda tem Evasao', () => {
        expect(evasaoDaFicha(comEstado(comEvasao(50), 'lento'))).toBe(50);
    });
    it('ficha nula ou invalida devolve 0 sem estourar', () => {
        [null, undefined, 'x', 5].forEach(f => expect(evasaoDaFicha(f)).toBe(0));
    });
    it('danoComEvasao: metade, total, zero e arredondamento para baixo', () => {
        expect(danoComEvasao(100, 50)).toBe(50);
        expect(danoComEvasao(101, 50)).toBe(50);
        expect(danoComEvasao(100, 0)).toBe(100);
        expect(danoComEvasao(100, 100)).toBe(0);
        expect(danoComEvasao(100, 500)).toBe(0);
        expect(danoComEvasao(100, undefined)).toBe(100);
        expect(danoComEvasao(100, -10)).toBe(100);
        expect(danoComEvasao(-5, 50)).toBe(0);
        expect(danoComEvasao('abc', 50)).toBe(0);
    });
    it('textoDaEvasao cita nome e % limitada', () => {
        expect(textoDaEvasao('Heroi', 50)).toBe('Evasão: Heroi escapou de 50% do dano');
        expect(textoDaEvasao('Heroi', 900)).toMatch(/100%/);
    });
    describe('evasaoNoFeed', () => {
        const acerto = (over = {}) => ({ tipo: 'acerto', ts: 77, nome: 'Vilao', alvosArea: [{ nome: 'Heroi', acertou: true, evasao: 50 }, { nome: 'Aliado', acertou: false, evasao: 40 }], ...over });
        const golpe = { nome: 'Vilao', golpeAcertoTs: 77 };
        it('acha a % do Acerto apontado por golpeAcertoTs', () => {
            expect(evasaoNoFeed([acerto()], golpe, 'Heroi')).toBe(50);
        });
        it('compara o nome sem caixa nem espacos nas pontas', () => {
            expect(evasaoNoFeed([acerto()], golpe, '  heroi ')).toBe(50);
        });
        it('quem nao foi atingido nao tem Evasao', () => {
            expect(evasaoNoFeed([acerto()], golpe, 'Aliado')).toBe(0);
        });
        it('sem golpeAcertoTs, sem golpe ou sem nome devolve 0', () => {
            expect(evasaoNoFeed([acerto()], { nome: 'Vilao' }, 'Heroi')).toBe(0);
            expect(evasaoNoFeed([acerto()], null, 'Heroi')).toBe(0);
            expect(evasaoNoFeed([acerto()], golpe, '')).toBe(0);
            expect(evasaoNoFeed([acerto()], golpe, undefined)).toBe(0);
        });
        it('Acerto de outro atacante ou de outro ts nao vale', () => {
            expect(evasaoNoFeed([acerto({ nome: 'Outro' })], golpe, 'Heroi')).toBe(0);
            expect(evasaoNoFeed([acerto({ ts: 78 })], golpe, 'Heroi')).toBe(0);
        });
        it('feed nulo, vazio ou com lixo devolve 0', () => {
            [null, undefined, [], {}, [null, undefined, 3]].forEach(f => expect(evasaoNoFeed(f, golpe, 'Heroi')).toBe(0));
        });
        it('item sem alvosArea ou sem evasao devolve 0', () => {
            expect(evasaoNoFeed([acerto({ alvosArea: undefined })], golpe, 'Heroi')).toBe(0);
            expect(evasaoNoFeed([acerto({ alvosArea: [{ nome: 'Heroi', acertou: true }] })], golpe, 'Heroi')).toBe(0);
        });
        it('entrada que nao e Acerto e ignorada', () => {
            expect(evasaoNoFeed([{ ...acerto(), tipo: 'dano' }], golpe, 'Heroi')).toBe(0);
        });
    });
});

describe('core/escolhaDefesa.js > resolverPedido com evasao', () => {
    const alvo = (over = {}) => ({ nome: 'Heroi', escolher: true, automatico: { evasiva: false, resistencia: false }, extras: {}, ...over });
    const pedido = (a, over = {}) => ({ acertoTotal: 15, naturalD20: null, poderAtacante: null, alvos: [a], ...over });
    const com = (evasao, defesa = 10) => () => ({ defesa, poderAlvo: null, evasao });
    it('atingido (defesa menor que o Acerto): item leva a evasao', () => {
        const { itens } = resolverPedido(pedido(alvo()), { Heroi: { escolha: 'evasiva' } }, com(50));
        expect(itens[0]).toMatchObject({ acertou: true, evasao: 50 });
    });
    it('quem escapou do golpe (nao atingido) nao leva evasao', () => {
        const { itens } = resolverPedido(pedido(alvo()), { Heroi: { escolha: 'evasiva' } }, com(50, 99));
        expect(itens[0].acertou).toBe(false);
        expect(itens[0].evasao).toBeUndefined();
    });
    it('acerto automatico (Indesviavel) nao recebe evasao', () => {
        const a = alvo({ automatico: { evasiva: true, resistencia: false } });
        const { itens } = resolverPedido(pedido(a, { acertoTotal: 0 }), { Heroi: { escolha: 'evasiva' } }, com(50, 99));
        expect(itens[0]).toMatchObject({ acertou: true, automatico: true });
        expect(itens[0].evasao).toBeUndefined();
    });
    it('evasao 0 ou ausente nao grava o campo', () => {
        const a = resolverPedido(pedido(alvo()), { Heroi: { escolha: 'evasiva' } }, com(0));
        const b = resolverPedido(pedido(alvo()), { Heroi: { escolha: 'evasiva' } }, () => ({ defesa: 10, poderAlvo: null }));
        expect(a.itens[0].evasao).toBeUndefined();
        expect(b.itens[0].evasao).toBeUndefined();
    });
});

describe('core/escolhaDefesa.js > pedido com area e redirecionar', () => {
    it('lerPedidos guarda area e semRedirecionar so quando verdadeiros', () => {
        const base = { tipo: 'sistema', nome: 'Vilao', ts: 1 };
        const [a] = lerPedidos([{ ...base, defesaPedido: { id: 'a', alvos: ['Heroi'], area: true, semRedirecionar: true } }]);
        expect(a).toMatchObject({ area: true, semRedirecionar: true });
        const [b] = lerPedidos([{ ...base, defesaPedido: { id: 'b', alvos: ['Heroi'] } }]);
        expect('area' in b).toBe(false);
        expect('semRedirecionar' in b).toBe(false);
    });
    it('escolha redirecionar com destino e lida; sem destino e ignorada', () => {
        const pedido = { tipo: 'sistema', nome: 'Vilao', ts: 1, defesaPedido: { id: 'p', alvos: ['Heroi'] } };
        const [ok] = lerPedidos([pedido, { defesaEscolha: { id: 'p', alvo: 'Heroi', escolha: REDIRECIONAR, para: 'Aliado' } }]);
        expect(ok.escolhas.Heroi).toEqual({ escolha: 'redirecionar', para: 'Aliado', porMestre: false });
        const [sem] = lerPedidos([pedido, { defesaEscolha: { id: 'p', alvo: 'Heroi', escolha: REDIRECIONAR } }]);
        expect(sem.escolhas).toEqual({});
    });
    it('a primeira escolha vence', () => {
        const feed = [{ defesaEscolha: { id: 'p', alvo: 'Heroi', escolha: 'evasiva' } }, { defesaEscolha: { id: 'p', alvo: 'Heroi', escolha: REDIRECIONAR, para: 'Aliado' } }];
        expect(escolhasDoFeed(feed, 'p', ['Heroi']).Heroi.escolha).toBe('evasiva');
    });
    it('escolhasDoFeed le redirecionar', () => {
        const feed = [{ defesaEscolha: { id: 'p', alvo: 'Heroi', escolha: REDIRECIONAR, para: 'Aliado' } }];
        expect(escolhasDoFeed(feed, 'p', ['Heroi']).Heroi).toMatchObject({ escolha: 'redirecionar', para: 'Aliado' });
    });
    it('escolha invalida qualquer continua ignorada', () => {
        expect(escolhasDoFeed([{ defesaEscolha: { id: 'p', alvo: 'Heroi', escolha: 'foo', para: 'x' } }], 'p', ['Heroi'])).toEqual({});
    });
});

describe('core/ajudar.js', () => {
    const f = (ajudas) => ({ combate: { ajudas } });
    it('constantes', () => {
        expect(ALCANCE_AJUDAR).toBe(1);
        expect(LIMITE_AJUDAS).toBe(5);
    });
    it('somarAjuda adiciona com restam 2', () => {
        expect(somarAjuda(ficha(), { de: 'Aliado', alvo: 'Vilao' })).toEqual([{ de: 'Aliado', alvo: 'Vilao', restam: 2 }]);
    });
    it('mesma pessoa contra o mesmo inimigo renova e nao empilha', () => {
        const antes = f([{ de: 'Aliado', alvo: 'Vilao', restam: 1 }]);
        const depois = somarAjuda(antes, { de: 'aliado', alvo: 'VILAO' });
        expect(depois).toHaveLength(1);
        expect(depois[0].restam).toBe(2);
    });
    it('pessoas ou inimigos diferentes somam', () => {
        let lista = somarAjuda(ficha(), { de: 'A1', alvo: 'Vilao' });
        lista = somarAjuda(f(lista), { de: 'A2', alvo: 'Vilao' });
        lista = somarAjuda(f(lista), { de: 'A1', alvo: 'Outro' });
        expect(lista).toHaveLength(3);
    });
    it('limita em 5 mantendo as mais recentes', () => {
        let lista = [];
        for (let i = 1; i <= 7; i++) lista = somarAjuda(f(lista), { de: `A${i}`, alvo: 'Vilao' });
        expect(lista).toHaveLength(5);
        expect(lista.map(a => a.de)).toEqual(['A3', 'A4', 'A5', 'A6', 'A7']);
    });
    it('ajudasDaFicha: filtra lixo, limita restam a 2 e aceita objeto do Firebase', () => {
        expect(ajudasDaFicha(null)).toEqual([]);
        expect(ajudasDaFicha(f('x'))).toEqual([]);
        expect(ajudasDaFicha(f([null, { de: 'A', alvo: 'B', restam: 0 }, { de: '', alvo: 'B', restam: 1 }, { de: 'A', alvo: 'B', restam: 9 }]))).toEqual([{ de: 'A', alvo: 'B', restam: 2 }]);
        expect(ajudasDaFicha(f({ 0: { de: 'A', alvo: 'B', restam: 1 } }))).toEqual([{ de: 'A', alvo: 'B', restam: 1 }]);
    });
    it('ajudasContra so devolve as do alvo (sem caixa)', () => {
        const ficha1 = f([{ de: 'A', alvo: 'Vilao', restam: 2 }, { de: 'B', alvo: 'Outro', restam: 2 }]);
        expect(ajudasContra(ficha1, 'vilao')).toHaveLength(1);
        expect(ajudasContra(ficha1, '')).toEqual([]);
        expect(ajudasContra(ficha1, undefined)).toEqual([]);
    });
    it('ajudasDepoisDoAtaque tira so as daquele alvo', () => {
        const ficha1 = f([{ de: 'A', alvo: 'Vilao', restam: 2 }, { de: 'B', alvo: 'Outro', restam: 2 }]);
        expect(ajudasDepoisDoAtaque(ficha1, 'Vilao')).toEqual([{ de: 'B', alvo: 'Outro', restam: 2 }]);
    });
    it('mesmoPersonagem normaliza chars proibidos do Firebase e rejeita vazio', () => {
        expect(mesmoPersonagem('A.B', 'a_b')).toBe(true);
        expect(mesmoPersonagem('', '')).toBe(false);
        expect(mesmoPersonagem(null, undefined)).toBe(false);
    });
    it('passarTurno: restam 2 vira 1 e restam 1 some; devolve quantas havia', () => {
        const x = f([{ de: 'A', alvo: 'V', restam: 2 }, { de: 'B', alvo: 'V', restam: 1 }]);
        expect(passarTurnoDasAjudas(x)).toBe(2);
        expect(x.combate.ajudas).toEqual([{ de: 'A', alvo: 'V', restam: 1 }]);
        expect(passarTurnoDasAjudas(x)).toBe(1);
        expect(x.combate.ajudas).toEqual([]);
        expect(passarTurnoDasAjudas(x)).toBe(0);
        expect(x.combate.ajudas).toEqual([]);
    });
    it('passarTurno sem ajudas nao cria o campo e tolera ficha invalida', () => {
        const x = ficha({ combate: {} });
        expect(passarTurnoDasAjudas(x)).toBe(0);
        expect('ajudas' in x.combate).toBe(false);
        expect(passarTurnoDasAjudas(null)).toBe(0);
        expect(passarTurnoDasAjudas({})).toBe(0);
    });
    it('zerarAjudas apaga o campo e tolera ficha invalida', () => {
        const x = f([{ de: 'A', alvo: 'V', restam: 2 }]);
        zerarAjudas(x);
        expect('ajudas' in x.combate).toBe(false);
        expect(() => { zerarAjudas(null); zerarAjudas({}); }).not.toThrow();
    });
    it('recarga: o turno do dono passa as ajudas e o descanso as zera', () => {
        const x = f([{ de: 'A', alvo: 'V', restam: 2 }]);
        expect(passarTurnoDasRecargas(x)).toBeGreaterThanOrEqual(1);
        expect(x.combate.ajudas).toEqual([{ de: 'A', alvo: 'V', restam: 1 }]);
        passarTurnoDasRecargas(x);
        expect(x.combate.ajudas).toEqual([]);
        const y = f([{ de: 'A', alvo: 'V', restam: 2 }]);
        zerarRecargas(y);
        expect(y.combate.ajudas).toBeUndefined();
    });
    it('textoAjudaRecebida cita de e alvo', () => {
        expect(textoAjudaRecebida({ de: 'Aliado', alvo: 'Vilao' })).toMatch(/Aliado ajuda contra Vilao/);
    });
});

describe('core/engine.js > calcularAcerto com ajudas', () => {
    const rolar = (alvo, extra = {}, minha = {}) => calcularAcerto({ qD: 1, fD: 20, prof: 0, bonus: 0, sels: ['destreza'], itensEquipados: [], minhaFicha: ficha({ combate: { ajudas: [{ de: 'Aliado', alvo: 'Vilao', restam: 2 }] }, ...minha }), alvo, ...extra });
    it('sem alvo nao soma', () => {
        expect(rolar(null).vantagemLiquida).toBeUndefined();
        expect(rolar(null).detalhe ?? rolar(null).rolagem ?? '').not.toMatch(/Ajuda de/);
    });
    it('alvo certo soma 1 vantagem e explica', () => {
        const r = rolar({ nome: 'Vilao', personagemNome: 'Vilao' });
        const txt = JSON.stringify(r);
        expect(txt).toMatch(/Ajuda de Aliado: \+1 vantagem/);
        expect(r.vantagemLiquida).toBe(1);
    });
    it('outro alvo nao ganha a vantagem', () => {
        expect(JSON.stringify(rolar({ nome: 'Outro', personagemNome: 'Outro' }))).not.toMatch(/Ajuda de/);
    });
    it('golpe em area (aplicarDesvantagemDoAlvo false) nunca soma', () => {
        expect(JSON.stringify(rolar({ nome: 'Vilao', personagemNome: 'Vilao' }, { aplicarDesvantagemDoAlvo: false }))).not.toMatch(/Ajuda de/);
    });
    it('duas ajudas somam 2', () => {
        const r = rolar({ nome: 'Vilao', personagemNome: 'Vilao' }, {}, { combate: { ajudas: [{ de: 'A1', alvo: 'Vilao', restam: 2 }, { de: 'A2', alvo: 'Vilao', restam: 1 }] } });
        expect(JSON.stringify(r)).toMatch(/\+2 vantagem/);
        expect(r.vantagemLiquida).toBe(2);
    });
    it('alvo que e string nao estoura', () => {
        expect(() => rolar('Vilao')).not.toThrow();
    });
    it('nome do aliado com HTML e escapado', () => {
        const r = rolar({ nome: 'Vilao', personagemNome: 'Vilao' }, {}, { combate: { ajudas: [{ de: '<b>X</b>', alvo: 'Vilao', restam: 2 }] } });
        expect(JSON.stringify(r)).not.toMatch(/<b>X<\/b>/);
    });
});

describe('core/redirecionar.js', () => {
    const poderRedirecionar = (valor = 2, gatilho = 'sempre', extra = {}) => ({ id: 'p1', nome: 'Desorientar', efeitosPassivos: [{ atributo: `reacao_${gatilho}`, propriedade: 'redirecionar', valor }], ...extra });
    const comPoder = (poder, over = {}) => ficha({ poderes: [poder], ...over });
    it('sem poder nao ha reacao', () => {
        expect(reacaoDeRedirecionar(ficha())).toBeNull();
        expect(reacaoDeRedirecionar(null)).toBeNull();
        expect(redirecionarDisponivel(ficha())).toBeNull();
    });
    it('le nome e alcance do efeito passivo', () => {
        expect(reacaoDeRedirecionar(comPoder(poderRedirecionar(3)))).toEqual({ nome: 'Desorientar', alcance: 3 });
    });
    it('valor vazio, 0 ou negativo vira alcance 1; fracao arredonda para baixo', () => {
        expect(reacaoDeRedirecionar(comPoder(poderRedirecionar(0))).alcance).toBe(1);
        expect(reacaoDeRedirecionar(comPoder(poderRedirecionar(-4))).alcance).toBe(1);
        expect(reacaoDeRedirecionar(comPoder(poderRedirecionar(2.9))).alcance).toBe(2);
    });
    it('gatilhos sempre, acertou e errou valem; aliado nao', () => {
        ['sempre', 'acertou', 'errou'].forEach(g => expect(reacaoDeRedirecionar(comPoder(poderRedirecionar(1, g)))).not.toBeNull());
        expect(reacaoDeRedirecionar(comPoder(poderRedirecionar(1, 'aliado')))).toBeNull();
    });
    it('efeito ativo so vale com o poder ligado', () => {
        const ativo = { id: 'p1', nome: 'X', efeitos: [{ atributo: 'reacao_sempre', propriedade: 'redirecionar', valor: 2 }] };
        expect(reacaoDeRedirecionar(comPoder({ ...ativo, ativa: false }))).toBeNull();
        expect(reacaoDeRedirecionar(comPoder({ ...ativo, ativa: true }))).not.toBeNull();
    });
    it('varias fontes: fica o maior alcance', () => {
        const f2 = ficha({ poderes: [poderRedirecionar(2), { ...poderRedirecionar(5), id: 'p2', nome: 'Longe' }] });
        expect(reacaoDeRedirecionar(f2)).toEqual({ nome: 'Longe', alcance: 5 });
    });
    it('tecnica elemental equipada com Reacao redirecionar conta; desequipada nao', () => {
        const t = { id: 't1', nome: 'Tec', equipado: true, tipoAcao: 'reacao', reacaoGatilho: 'sempre', reacaoEfeito: 'redirecionar', reacaoValor: 4 };
        expect(reacaoDeRedirecionar(ficha({ ataquesElementais: [t] }))).toEqual({ nome: 'Tec', alcance: 4 });
        expect(reacaoDeRedirecionar(ficha({ ataquesElementais: [{ ...t, equipado: false }] }))).toBeNull();
    });
    it('disponivel: sem Reacao restante nao ha', () => {
        const f2 = comPoder(poderRedirecionar(2), { acoes: { reacao: { atual: 0 } } });
        expect(redirecionarDisponivel(f2)).toBeNull();
        expect(redirecionarDisponivel(comPoder(poderRedirecionar(2)))).not.toBeNull();
    });
    it('disponivel: imobilizado ou incapacitado nao redireciona', () => {
        expect(redirecionarDisponivel(comEstado(comPoder(poderRedirecionar(2)), 'imobilizado'))).toBeNull();
        expect(redirecionarDisponivel(comEstado(comPoder(poderRedirecionar(2)), 'incapacitado'))).toBeNull();
    });
    describe('candidatosAoLado', () => {
        const pos = (x, y, cenaId = 'default') => ({ posicao: { x, y, cenaId } });
        const vivo = (x, y, cena) => ficha({ vida: { atual: 10 }, ...pos(x, y, cena) });
        const fichas = () => ({ Heroi: vivo(5, 5), Aliado: vivo(6, 5), Longe: vivo(9, 9), Vilao: vivo(5, 6), Caido: ficha({ vida: { atual: 0 }, ...pos(5, 4) }), OutraCena: vivo(5, 5, 'outra'), SemPos: ficha({ vida: { atual: 5 } }) });
        it('devolve so quem esta ao lado, de pe, na mesma cena, ordenado, sem o proprio alvo', () => {
            expect(candidatosAoLado({ alvoNome: 'Heroi', fichas: fichas() })).toEqual(['Aliado', 'Vilao']);
        });
        it('alcance maior inclui mais gente', () => {
            expect(candidatosAoLado({ alvoNome: 'Heroi', fichas: fichas(), alcance: 4 })).toEqual(['Aliado', 'Longe', 'Vilao']);
        });
        it('o permitido exclui (atacante, PvP, oculto)', () => {
            expect(candidatosAoLado({ alvoNome: 'Heroi', fichas: fichas(), permitido: (n) => n !== 'Vilao' })).toEqual(['Aliado']);
        });
        it('alvo sem posicao, ausente ou em outra cena: lista vazia', () => {
            expect(candidatosAoLado({ alvoNome: 'SemPos', fichas: fichas() })).toEqual([]);
            expect(candidatosAoLado({ alvoNome: 'Ninguem', fichas: fichas() })).toEqual([]);
            expect(candidatosAoLado({ alvoNome: 'OutraCena', fichas: fichas() })).toEqual([]);
            expect(candidatosAoLado({ alvoNome: 'Heroi', fichas: undefined })).toEqual([]);
        });
        it('cena ativa diferente da dos tokens: ninguem', () => {
            expect(candidatosAoLado({ alvoNome: 'Heroi', fichas: fichas(), cenaId: 'outra' })).toEqual([]);
        });
        it('altura (z) conta na distancia pela escala', () => {
            const f2 = { Heroi: vivo(5, 5), Alto: { vida: { atual: 5 }, posicao: { x: 5, y: 5, z: 9, cenaId: 'default' } } };
            expect(candidatosAoLado({ alvoNome: 'Heroi', fichas: f2, escala: 1.5 })).toEqual([]);
            expect(candidatosAoLado({ alvoNome: 'Heroi', fichas: f2, escala: 1.5, alcance: 6 })).toEqual(['Alto']);
        });
        it('vida ausente conta como caido', () => {
            expect(candidatosAoLado({ alvoNome: 'Heroi', fichas: { Heroi: vivo(5, 5), X: ficha({ ...pos(5, 6) }) } })).toEqual([]);
        });
    });
});

describe('core/reacoes.js e redirecionar', () => {
    const f = ficha({ poderes: [{ id: 'p1', nome: 'Desorientar', efeitosPassivos: [{ atributo: 'reacao_sempre', propriedade: 'redirecionar', valor: 2 }, { atributo: 'reacao_sempre', propriedade: 'reduzir_dano', valor: 20 }] }] });
    it('getReacoesDosEfeitos reconhece redirecionar', () => {
        expect(getReacoesDosEfeitos(f.poderes[0]).map(r => r.efeito)).toEqual(['redirecionar', 'reduzir_dano']);
    });
    it('opcoesDeReacao nunca lista redirecionar (acertou ou errou)', () => {
        [{ acertou: true }, { acertou: false }, { acertou: true, alvoEhAliado: true }].forEach((ctx) => {
            expect(opcoesDeReacao(f, ctx).some(o => o.efeito === 'redirecionar')).toBe(false);
        });
    });
    it('as outras reacoes do mesmo poder continuam la', () => {
        expect(opcoesDeReacao(f, { acertou: true }).some(o => o.efeito === 'reduzir_dano')).toBe(true);
    });
    it('tecnica elemental com redirecionar tambem fica fora', () => {
        const t = { id: 't1', nome: 'Tec', equipado: true, tipoAcao: 'reacao', reacaoGatilho: 'sempre', reacaoEfeito: 'redirecionar', reacaoValor: 2 };
        expect(opcoesDeReacao(ficha({ ataquesElementais: [t] }), { acertou: true }).some(o => o.efeito === 'redirecionar')).toBe(false);
    });
});
