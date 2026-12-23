// @vitest-environment node
import { describe, it, expect } from 'vitest';
import {
    normalizarBloqueioDepois, bloqueiosDaFicha, turnosQueFaltam, motivoEnergiaBloqueada, motivoCustosBloqueados, motivoTecnicasBloqueadas,
    iniciarBloqueioDepois, passarTurnoDosBloqueios, zerarBloqueios, semBloqueios, removerBloqueio, descreverBloqueioDepois, textoBloqueioIniciado,
    descreverBloqueioAtivo, LIMITE_TURNOS_BLOQUEIO,
} from './bloqueioDepois';

const heroi = (extra = {}) => ({ id: 'h1', nome: 'Modo Heroi', bloqueioDepois: { turnos: 4, energias: ['chakra'] }, ...extra });
const fichaCom = (bloqueios) => ({ combate: { bloqueios } });
const semUndefined = (v) => expect(JSON.stringify(v)).not.toMatch(/undefined|NaN|null/);

describe('normalizarBloqueioDepois', () => {
    it('config valida simples', () => {
        expect(normalizarBloqueioDepois({ turnos: 4, energias: ['chakra'] })).toEqual({ turnos: 4, energias: ['chakra'] });
    });
    it('so tecnicas (sem energias) e valido e nao grava energias vazias', () => {
        const r = normalizarBloqueioDepois({ turnos: 2, tecnicas: true });
        expect(r).toEqual({ turnos: 2, tecnicas: true });
        expect(r).not.toHaveProperty('energias');
    });
    it('energias em ordem canonica, sem duplicata e sem lixo; caixa/espaco ignorados', () => {
        expect(normalizarBloqueioDepois({ turnos: 1, energias: ['corpo', ' MANA ', 'mana', 'xis', null, 5] })).toEqual({ turnos: 1, energias: ['mana', 'corpo'] });
    });
    it('energias como objeto (Firebase)', () => {
        expect(normalizarBloqueioDepois({ turnos: 3, energias: { 0: 'aura', 1: 'chakra' } })).toEqual({ turnos: 3, energias: ['aura', 'chakra'] });
    });
    it('turnos: string, virgula, fracao, teto 99', () => {
        expect(normalizarBloqueioDepois({ turnos: '5', tecnicas: true }).turnos).toBe(5);
        expect(normalizarBloqueioDepois({ turnos: '2,9', tecnicas: true }).turnos).toBe(2);
        expect(normalizarBloqueioDepois({ turnos: 3.99, tecnicas: true }).turnos).toBe(3);
        expect(normalizarBloqueioDepois({ turnos: 100000, tecnicas: true }).turnos).toBe(LIMITE_TURNOS_BLOQUEIO);
        expect(normalizarBloqueioDepois({ turnos: 99, tecnicas: true }).turnos).toBe(99);
    });
    it.each([[0], [-1], [NaN], [Infinity], ['abc'], [''], [null], [undefined], [{}], [[]], [false]])('turnos invalido %j -> null', (t) => {
        // Infinity vira o teto (valor finito apos Math.floor? nao: Number.isFinite(Infinity) e falso)
        expect(normalizarBloqueioDepois({ turnos: t, energias: ['mana'] })).toBeNull();
    });
    it('turnos sem nada para bloquear -> null; tecnicas diferente de true nao conta', () => {
        expect(normalizarBloqueioDepois({ turnos: 3 })).toBeNull();
        expect(normalizarBloqueioDepois({ turnos: 3, energias: [] })).toBeNull();
        expect(normalizarBloqueioDepois({ turnos: 3, tecnicas: 'true' })).toBeNull();
        expect(normalizarBloqueioDepois({ turnos: 3, tecnicas: 1 })).toBeNull();
        expect(normalizarBloqueioDepois({ turnos: 3, energias: ['vida'] })).toBeNull();
    });
    it.each([[null], [undefined], ['texto'], [42], [true], [[]], [[{ turnos: 1, energias: ['mana'] }]]])('entrada invalida %j -> null', (v) => {
        expect(normalizarBloqueioDepois(v)).toBeNull();
    });
    it('descarta campos extras e nunca grava undefined', () => {
        const r = normalizarBloqueioDepois({ turnos: 2, energias: ['aura'], restam: 9, poderId: 'x', lixo: 1 });
        expect(r).toEqual({ turnos: 2, energias: ['aura'] });
        semUndefined(r);
    });
    it('nao muta o objeto de entrada', () => {
        const e = { turnos: '3', energias: ['mana', 'aura'], tecnicas: true };
        const copia = JSON.stringify(e);
        normalizarBloqueioDepois(e);
        expect(JSON.stringify(e)).toBe(copia);
    });
});

describe('bloqueiosDaFicha', () => {
    it('ficha sem o campo -> []', () => {
        [null, undefined, {}, { combate: {} }, { combate: { bloqueios: null } }, { combate: { bloqueios: 0 } }, { combate: { bloqueios: '' } }].forEach(f => expect(bloqueiosDaFicha(f)).toEqual([]));
    });
    it('le lista valida e completa campos', () => {
        const r = bloqueiosDaFicha(fichaCom([{ poderId: 'a', nome: 'Modo', turnos: 4, restam: 5, energias: ['chakra'] }]));
        expect(r).toEqual([{ poderId: 'a', nome: 'Modo', turnos: 4, restam: 5, energias: ['chakra'] }]);
    });
    it('objeto vindo do Firebase (chaves numericas) funciona', () => {
        const r = bloqueiosDaFicha(fichaCom({ 0: { poderId: 'a', nome: 'M', turnos: 2, restam: 2, tecnicas: true } }));
        expect(r).toHaveLength(1);
        expect(r[0].energias).toEqual([]);
        expect(r[0].tecnicas).toBe(true);
    });
    it('descarta itens invalidos: sem restam, restam 0, sem config, null, string', () => {
        const r = bloqueiosDaFicha(fichaCom([null, 'x', 7, {}, { turnos: 2, energias: ['mana'] }, { turnos: 2, energias: ['mana'], restam: 0 }, { turnos: 2, restam: 2 }, { poderId: 'ok', turnos: 1, restam: 1, energias: ['aura'] }]));
        expect(r.map(b => b.poderId)).toEqual(['ok']);
    });
    it('restam acima do limite e cortado em 100; nome padrao e truncado', () => {
        const r = bloqueiosDaFicha(fichaCom([{ poderId: 1, turnos: 5, restam: 5000, energias: ['mana'], nome: 'N'.repeat(300) }, { poderId: 2, turnos: 5, restam: 3, energias: ['mana'] }]));
        expect(r[0].restam).toBe(100);
        expect(r[0].nome.length).toBe(80);
        expect(r[1].nome).toBe('uma Habilidade');
        expect(r[0].poderId).toBe('1');
    });
    it('poderId ausente vira string vazia (nao "undefined")', () => {
        const r = bloqueiosDaFicha(fichaCom([{ turnos: 1, restam: 1, energias: ['mana'] }]));
        expect(r[0].poderId).toBe('');
    });
    it('nao muta a ficha', () => {
        const f = fichaCom({ 0: { poderId: 'a', turnos: 2, restam: 2, energias: ['mana'] } });
        const c = JSON.stringify(f);
        bloqueiosDaFicha(f);
        expect(JSON.stringify(f)).toBe(c);
    });
});

describe('turnosQueFaltam e motivos', () => {
    it('turnosQueFaltam = min(restam, turnos)', () => {
        expect(turnosQueFaltam({ restam: 5, turnos: 4 })).toBe(4);
        expect(turnosQueFaltam({ restam: 2, turnos: 4 })).toBe(2);
    });
    it('motivoEnergiaBloqueada: genero e plural/singular', () => {
        const f = fichaCom([{ poderId: 'a', nome: 'Modo Heroi', turnos: 4, restam: 5, energias: ['chakra', 'mana'] }]);
        expect(motivoEnergiaBloqueada(f, 'chakra')).toBe('Chakra bloqueado por Modo Heroi: faltam 4 turnos.');
        expect(motivoEnergiaBloqueada(f, 'mana')).toBe('Mana bloqueada por Modo Heroi: faltam 4 turnos.');
        const g = fichaCom([{ poderId: 'a', nome: 'X', turnos: 4, restam: 1, energias: ['aura'] }]);
        expect(motivoEnergiaBloqueada(g, 'aura')).toBe('Aura bloqueada por X: falta 1 turno.');
        expect(motivoEnergiaBloqueada(f, 'corpo')).toBe('');
        expect(motivoEnergiaBloqueada(f, 'vida')).toBe('');
        expect(motivoEnergiaBloqueada(null, 'mana')).toBe('');
    });
    it('dois bloqueios na mesma energia: vale o que dura mais', () => {
        const f = fichaCom([
            { poderId: 'a', nome: 'Curto', turnos: 2, restam: 2, energias: ['chakra'] },
            { poderId: 'b', nome: 'Longo', turnos: 6, restam: 5, energias: ['chakra'] },
        ]);
        expect(motivoEnergiaBloqueada(f, 'chakra')).toContain('Longo');
        expect(motivoEnergiaBloqueada(f, 'chakra')).toContain('faltam 5 turnos');
    });
    it('dois bloqueios em energias diferentes: cada um so a sua', () => {
        const f = fichaCom([
            { poderId: 'a', nome: 'A', turnos: 2, restam: 2, energias: ['chakra'] },
            { poderId: 'b', nome: 'B', turnos: 3, restam: 3, energias: ['mana'] },
        ]);
        expect(motivoEnergiaBloqueada(f, 'chakra')).toContain('por A');
        expect(motivoEnergiaBloqueada(f, 'mana')).toContain('por B');
        expect(motivoEnergiaBloqueada(f, 'aura')).toBe('');
    });
    it('motivoCustosBloqueados: ignora valor 0/negativo/invalido, devolve o primeiro bloqueado', () => {
        const f = fichaCom([{ poderId: 'a', nome: 'A', turnos: 2, restam: 2, energias: ['chakra'] }]);
        expect(motivoCustosBloqueados(f, [{ energia: 'chakra', valor: 0 }])).toBe('');
        expect(motivoCustosBloqueados(f, [{ energia: 'chakra', valor: -5 }])).toBe('');
        expect(motivoCustosBloqueados(f, [{ energia: 'chakra', valor: NaN }])).toBe('');
        expect(motivoCustosBloqueados(f, [null, undefined, { energia: 'mana', valor: 5 }])).toBe('');
        expect(motivoCustosBloqueados(f, [{ energia: 'mana', valor: 5 }, { energia: 'chakra', valor: 1 }])).toMatch(/Chakra bloqueado/);
        expect(motivoCustosBloqueados(f, null)).toBe('');
        expect(motivoCustosBloqueados(f, undefined)).toBe('');
        expect(motivoCustosBloqueados({}, [{ energia: 'chakra', valor: 9 }])).toBe('');
    });
    it('motivoTecnicasBloqueadas: so com tecnicas true', () => {
        const f = fichaCom([{ poderId: 'a', nome: 'A', turnos: 2, restam: 2, energias: ['chakra'] }, { poderId: 'b', nome: 'B', turnos: 3, restam: 2, tecnicas: true }]);
        expect(motivoTecnicasBloqueadas(f)).toBe('Técnicas bloqueadas por B: faltam 2 turnos.');
        expect(motivoTecnicasBloqueadas(fichaCom([{ poderId: 'a', nome: 'A', turnos: 2, restam: 2, energias: ['chakra'] }]))).toBe('');
        expect(motivoTecnicasBloqueadas({})).toBe('');
    });
});

describe('iniciarBloqueioDepois', () => {
    it('grava restam = turnos + 1 em ficha.combate.bloqueios', () => {
        const f = {};
        expect(iniciarBloqueioDepois(f, heroi())).toBe(true);
        expect(f.combate.bloqueios).toEqual([{ poderId: 'h1', nome: 'Modo Heroi', restam: 5, turnos: 4, energias: ['chakra'] }]);
        semUndefined(f);
    });
    it('sem config / config invalida / poder ou ficha nulos: false e NADA escrito', () => {
        const casos = [{ id: 1, nome: 'x' }, { id: 1, bloqueioDepois: { turnos: 0, energias: ['mana'] } }, { id: 1, bloqueioDepois: { turnos: 3 } }, { id: 1, bloqueioDepois: 'x' }, null, undefined];
        casos.forEach((p) => { const f = {}; expect(iniciarBloqueioDepois(f, p)).toBe(false); expect(f).toEqual({}); });
        expect(iniciarBloqueioDepois(null, heroi())).toBe(false);
        expect(iniciarBloqueioDepois(undefined, heroi())).toBe(false);
    });
    it('religar e desligar de novo reinicia sem duplicar', () => {
        const f = {};
        iniciarBloqueioDepois(f, heroi());
        f.combate.bloqueios[0].restam = 2;
        iniciarBloqueioDepois(f, heroi());
        expect(f.combate.bloqueios).toHaveLength(1);
        expect(f.combate.bloqueios[0].restam).toBe(5);
    });
    it('id numerico e string do mesmo poder contam como o mesmo', () => {
        const f = {};
        iniciarBloqueioDepois(f, heroi({ id: 7 }));
        iniciarBloqueioDepois(f, heroi({ id: '7' }));
        expect(f.combate.bloqueios).toHaveLength(1);
    });
    it('dois poderes diferentes na mesma energia ficam ambos', () => {
        const f = {};
        iniciarBloqueioDepois(f, heroi());
        iniciarBloqueioDepois(f, heroi({ id: 'h2', nome: 'Outro', bloqueioDepois: { turnos: 2, energias: ['chakra'] } }));
        expect(f.combate.bloqueios).toHaveLength(2);
        expect(motivoEnergiaBloqueada(f, 'chakra')).toContain('Modo Heroi');
    });
    it('religar nao apaga bloqueio de OUTRO poder, e preserva campos de combate', () => {
        const f = { combate: { fadigaTurnos: 3 } };
        iniciarBloqueioDepois(f, heroi());
        iniciarBloqueioDepois(f, heroi({ id: 'h2', bloqueioDepois: { turnos: 1, tecnicas: true } }));
        expect(f.combate.fadigaTurnos).toBe(3);
        expect(f.combate.bloqueios.map(b => b.poderId)).toEqual(['h1', 'h2']);
    });
    it('limpa lixo preexistente ao reescrever e parte de objeto do Firebase', () => {
        const f = fichaCom({ 0: { poderId: 'z', turnos: 2, restam: 2, energias: ['mana'] }, 1: 'lixo' });
        iniciarBloqueioDepois(f, heroi());
        expect(Array.isArray(f.combate.bloqueios)).toBe(true);
        expect(f.combate.bloqueios.map(b => b.poderId)).toEqual(['z', 'h1']);
    });
    it('limite de 20 bloqueios: os mais antigos saem', () => {
        const f = {};
        for (let i = 0; i < 25; i++) iniciarBloqueioDepois(f, heroi({ id: `p${i}` }));
        expect(f.combate.bloqueios).toHaveLength(20);
        expect(f.combate.bloqueios[19].poderId).toBe('p24');
        expect(f.combate.bloqueios[0].poderId).toBe('p5');
    });
    it('nome ausente vira "Habilidade"; nome gigante e cortado', () => {
        const f = {};
        iniciarBloqueioDepois(f, { id: 1, bloqueioDepois: { turnos: 1, energias: ['mana'] } });
        expect(f.combate.bloqueios[0].nome).toBe('Habilidade');
        iniciarBloqueioDepois(f, { id: 2, nome: 'a'.repeat(500), bloqueioDepois: { turnos: 1, energias: ['mana'] } });
        expect(f.combate.bloqueios[1].nome.length).toBe(80);
    });
    it('poder com id undefined nao grava "undefined" como objeto, mas string', () => {
        const f = {};
        iniciarBloqueioDepois(f, { nome: 'sem id', bloqueioDepois: { turnos: 1, energias: ['mana'] } });
        expect(typeof f.combate.bloqueios[0].poderId).toBe('string');
    });
});

describe('contagem exata de turnos', () => {
    it('N=3: bloqueia nos turnos 1..3 do dono e libera no 4o', () => {
        const f = {};
        iniciarBloqueioDepois(f, heroi({ bloqueioDepois: { turnos: 3, energias: ['chakra'] } }));
        expect(motivoEnergiaBloqueada(f, 'chakra')).not.toBe(''); // resto do turno em que desligou
        const estado = [];
        for (let t = 1; t <= 5; t++) { passarTurnoDosBloqueios(f); estado.push(motivoEnergiaBloqueada(f, 'chakra') !== ''); }
        expect(estado).toEqual([true, true, true, false, false]);
    });
    it('N=1: bloqueia so o turno seguinte inteiro', () => {
        const f = {};
        iniciarBloqueioDepois(f, heroi({ bloqueioDepois: { turnos: 1, energias: ['chakra'] } }));
        passarTurnoDosBloqueios(f);
        expect(motivoEnergiaBloqueada(f, 'chakra')).toContain('falta 1 turno');
        passarTurnoDosBloqueios(f);
        expect(motivoEnergiaBloqueada(f, 'chakra')).toBe('');
    });
    it('a lista fica (vazia) depois de acabar, para gravar a limpeza', () => {
        const f = {};
        iniciarBloqueioDepois(f, heroi({ bloqueioDepois: { turnos: 1, energias: ['chakra'] } }));
        passarTurnoDosBloqueios(f); passarTurnoDosBloqueios(f);
        expect(f.combate.bloqueios).toEqual([]);
    });
    it('passarTurno devolve quantos existiam; sem campo devolve 0 e nao escreve', () => {
        const f = { combate: { fadigaTurnos: 1 } };
        expect(passarTurnoDosBloqueios(f)).toBe(0);
        expect(f).toEqual({ combate: { fadigaTurnos: 1 } });
        expect(passarTurnoDosBloqueios({})).toBe(0);
        expect(passarTurnoDosBloqueios(null)).toBe(0);
        expect(passarTurnoDosBloqueios(undefined)).toBe(0);
        iniciarBloqueioDepois(f, heroi());
        expect(passarTurnoDosBloqueios(f)).toBe(1);
    });
    it('dois bloqueios com prazos diferentes caem em paralelo', () => {
        const f = {};
        iniciarBloqueioDepois(f, heroi({ id: 'a', bloqueioDepois: { turnos: 1, energias: ['mana'] } }));
        iniciarBloqueioDepois(f, heroi({ id: 'b', bloqueioDepois: { turnos: 3, energias: ['mana', 'aura'] } }));
        passarTurnoDosBloqueios(f); passarTurnoDosBloqueios(f);
        expect(f.combate.bloqueios.map(b => b.poderId)).toEqual(['b']);
        expect(motivoEnergiaBloqueada(f, 'mana')).toContain('por Modo Heroi');
    });
    it('passarTurno em lista so com lixo vira [] sem lancar; em objeto Firebase vira lista', () => {
        const f = fichaCom({ 0: 'lixo' });
        expect(() => passarTurnoDosBloqueios(f)).not.toThrow();
        expect(f.combate.bloqueios).toEqual([]);
        const g = fichaCom({ 0: { poderId: 'a', turnos: 3, restam: 3, energias: ['mana'] } });
        passarTurnoDosBloqueios(g);
        expect(g.combate.bloqueios).toEqual([{ poderId: 'a', nome: 'uma Habilidade', turnos: 3, restam: 2, energias: ['mana'] }]);
    });
    it('nunca grava NaN nem undefined ao passar turno', () => {
        const f = fichaCom([{ poderId: 'a', nome: 'x', turnos: '3', restam: '4', energias: ['mana'] }]);
        passarTurnoDosBloqueios(f);
        expect(f.combate.bloqueios[0].restam).toBe(3);
        semUndefined(f.combate.bloqueios);
    });
});

describe('zerar, remover, semBloqueios', () => {
    it('zerarBloqueios apaga a chave; sem campo nao escreve', () => {
        const f = fichaCom([{ poderId: 'a', turnos: 1, restam: 1, energias: ['mana'] }]);
        zerarBloqueios(f);
        expect(f.combate).toEqual({});
        expect(() => { zerarBloqueios(null); zerarBloqueios({}); zerarBloqueios({ combate: {} }); }).not.toThrow();
        const g = {}; zerarBloqueios(g); expect(g).toEqual({});
    });
    it('removerBloqueio tira so o pedido; ao ficar vazio apaga a chave', () => {
        const f = {};
        iniciarBloqueioDepois(f, heroi({ id: 'a' }));
        iniciarBloqueioDepois(f, heroi({ id: 'b' }));
        removerBloqueio(f, 'a');
        expect(f.combate.bloqueios.map(b => b.poderId)).toEqual(['b']);
        removerBloqueio(f, 'b');
        expect(f.combate).not.toHaveProperty('bloqueios');
    });
    it('removerBloqueio aceita id numerico; id inexistente mantem os outros; sem campo nao escreve', () => {
        const f = {};
        iniciarBloqueioDepois(f, heroi({ id: 5 }));
        removerBloqueio(f, 999);
        expect(f.combate.bloqueios).toHaveLength(1);
        removerBloqueio(f, 5);
        expect(f.combate.bloqueios).toBeUndefined();
        const g = { combate: {} };
        removerBloqueio(g, 1); removerBloqueio(null, 1); removerBloqueio({}, 1);
        expect(g).toEqual({ combate: {} });
    });
    it('semBloqueios: sem bloqueio devolve a MESMA ficha; com bloqueio devolve copia sem mutar o original', () => {
        const a = { combate: {} };
        expect(semBloqueios(a)).toBe(a);
        expect(semBloqueios(null)).toBeNull();
        const f = {}; iniciarBloqueioDepois(f, heroi());
        const c = semBloqueios(f);
        expect(c).not.toBe(f);
        expect(bloqueiosDaFicha(c)).toEqual([]);
        expect(motivoEnergiaBloqueada(c, 'chakra')).toBe('');
        expect(f.combate.bloqueios).toHaveLength(1);
    });
});

describe('textos', () => {
    it('descreverBloqueioDepois e textoBloqueioIniciado', () => {
        expect(descreverBloqueioDepois(heroi())).toBe('depois: sem Chakra por 4 turnos');
        expect(descreverBloqueioDepois({ bloqueioDepois: { turnos: 1, energias: ['mana', 'aura'], tecnicas: true } })).toBe('depois: sem Mana, Aura, Técnicas por 1 turno');
        expect(textoBloqueioIniciado(heroi(), 'Fulano')).toBe('⛔ Fulano fica sem Chakra por 4 turnos (Modo Heroi)');
        expect(textoBloqueioIniciado(heroi(), '')).toContain('O personagem');
    });
    it('sem config devolve string vazia, nunca lanca', () => {
        [null, undefined, {}, { bloqueioDepois: null }, { bloqueioDepois: { turnos: 0 } }].forEach((p) => {
            expect(descreverBloqueioDepois(p)).toBe('');
            expect(textoBloqueioIniciado(p, 'X')).toBe('');
        });
    });
    it('descreverBloqueioAtivo', () => {
        const [b] = bloqueiosDaFicha(fichaCom([{ poderId: 'a', nome: 'Modo', turnos: 2, restam: 3, energias: ['chakra'], tecnicas: true }]));
        expect(descreverBloqueioAtivo(b)).toBe('⛔ Sem Chakra, Técnicas: 2 turnos (Modo)');
    });
    it('nome com HTML/unicode passa como texto simples', () => {
        const t = textoBloqueioIniciado(heroi({ nome: '<b>Fogo</b> 🔥 日本' }), 'Heroi');
        expect(t).toContain('<b>Fogo</b> 🔥 日本');
    });
});
