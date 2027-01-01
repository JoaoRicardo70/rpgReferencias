import { describe, it, expect } from 'vitest';
import { comentario, reacaoAoMomento, dataEspecial, falaDeConversa, TIPOS_DE_CONVERSA, FALA_CUIDADO } from './falasSexta';

const TIPOS = ['cheia', 'boa', 'media', 'critica', 'energiaBaixa', 'energiaCheia', 'fadigaBaixa', 'fadigaMedia', 'fadigaAlta', 'poder', 'pontosSobrando', 'semPontos', 'minhaVez', 'naoEMinha', 'semCombate', 'noAlcance', 'foraDoAlcance', 'limpo', 'comEstado', 'nadaLigado', 'feito', 'memoria', 'dadoAlto', 'dadoBaixo', 'naoSei'];
const SEMPRE = ['feito', 'critica', 'naoSei', 'dadoAlto', 'dadoBaixo'];
const COM_PERIGO = ['critica', 'energiaBaixa', 'fadigaAlta', 'foraDoAlcance', 'comEstado'];
const SEM_MESTRE = ['critica', 'noAlcance', 'foraDoAlcance', 'comEstado', 'nadaLigado'];
const VOZES = [['criador', 'sexta'], ['mestre', 'sexta'], ['jogador', 'sexta'], ['mestre', 'bb'], ['perigo', 'sexta']];
const esperado = (tipo, tom, persona) => {
    if (tom === 'perigo') return COM_PERIGO.includes(tipo);
    if (tipo === 'critica') return false;
    return !(tom === 'mestre' && persona === 'sexta' && SEM_MESTRE.includes(tipo));
};
// Tratamento dirigido à pessoa ("..., chefe." / "Mestre, ...").
const TRATA = /(?:,\s*(?:Mestre|chefe|Senpai)(?=[.!?~…,]|$))|(?:^(?:Mestre|Chefe|Senpai)\b)/;
const drenar = (fn) => {
    const ditas = [];
    for (let i = 0; i < 20; i++) {
        const f = fn(ditas);
        if (!f || ditas.includes(f)) break;
        ditas.push(f);
    }
    return ditas;
};
const momentos = {
    suaVez: { suaVez: true }, azar: { errosSeguidos: 4 }, sorteBoa: { acertosSeguidos: 5 }, cansaco: { fadigaPct: 81.4 },
    anoNovo: { agora: new Date(2027, 0, 1, 12) }, natal: { agora: new Date(2026, 11, 25, 12) }, halloween: { agora: new Date(2026, 9, 31, 12) },
    sexta13: { agora: new Date(2026, 10, 13, 12) }, sexta: { agora: new Date(2027, 0, 8, 12) }, madrugada: { periodo: 'madrugada' },
};

describe('comentario', () => {
    it.each(TIPOS)('%s: fala ou silêncio por tom, sem repetir e sem placeholder', (tipo) => {
        for (const [tom, persona] of VOZES) {
            const ditas = drenar((recentes) => comentario(tipo, { tom, persona, sorteio: 0, recentes }));
            expect(ditas.length > 0, `${tipo}/${tom}/${persona}`).toBe(esperado(tipo, tom, persona));
            ditas.forEach(f => expect(f).not.toMatch(/[{}]|undefined/));
            if (tom === 'jogador' || tom === 'perigo') ditas.forEach(f => expect(f).not.toMatch(TRATA));
            const depois = comentario(tipo, { tom, persona, sorteio: 0, recentes: ditas });
            // Esgotou: quem comenta sempre recomeça; os outros ficam quietos.
            expect(!!depois).toBe(SEMPRE.includes(tipo) && ditas.length > 0);
        }
    });
    it('sorteio >= 0.5 cala, menos nos de sempre; tipo desconhecido é silêncio', () => {
        for (const tipo of TIPOS.filter(t => t !== 'critica')) expect(!!comentario(tipo, { tom: 'criador', sorteio: 0.7 })).toBe(SEMPRE.includes(tipo));
        expect(comentario('nada', { sorteio: 0 })).toBe('');
        expect(comentario('feito', { sorteio: 1, recentes: 'x' })).toBeTruthy();
    });
});

describe('reacaoAoMomento', () => {
    it.each(Object.keys(momentos))('%s: preenchido, uma vez por tema, perigo só a vez', (tema) => {
        for (const [tom, persona] of VOZES) {
            const o = { tom, persona, sorteio: 0 };
            const f = reacaoAoMomento(momentos[tema], o);
            expect(!!f, `${tema}/${tom}/${persona}`).toBe(tom !== 'perigo' || tema === 'suaVez');
            if (!f) continue;
            expect(f).not.toMatch(/[{}]|undefined/);
            if (tom === 'jogador' || tom === 'perigo') expect(f).not.toMatch(TRATA);
            expect(reacaoAoMomento(momentos[tema], { ...o, sorteio: 0.99, recentes: [`Algo. ${f}`] })).toBe('');
        }
    });
    it('prioridade: vez > azar > cansaço > data > madrugada; exceto pula', () => {
        const m = { suaVez: true, errosSeguidos: 3, fadigaPct: 90, agora: new Date(2026, 9, 31, 3), periodo: 'madrugada' };
        const o = { tom: 'jogador', sorteio: 0 };
        const so = (chave) => reacaoAoMomento(momentos[chave], o);
        expect(reacaoAoMomento(m, o)).toBe(so('suaVez'));
        expect(reacaoAoMomento(m, { ...o, exceto: ['suaVez'] })).toContain('3 erros');
        expect(reacaoAoMomento(m, { ...o, exceto: ['suaVez', 'azar'] })).toContain('90%');
        expect(reacaoAoMomento(m, { ...o, exceto: ['suaVez', 'azar', 'cansaco'] })).toBe(so('halloween'));
        expect(reacaoAoMomento(m, { ...o, exceto: ['suaVez', 'azar', 'cansaco', 'halloween'] })).toBe(so('madrugada'));
        // Tema já dito nas recentes: cai no próximo.
        expect(reacaoAoMomento(m, { ...o, recentes: [so('suaVez')] })).toContain('3 erros');
    });
    it('limiares, valores ruins e ano novo já desejado', () => {
        expect(reacaoAoMomento({ errosSeguidos: 2, acertosSeguidos: 2, fadigaPct: 69 }, { sorteio: 0 })).toBe('');
        for (const m of [null, undefined, 'x', {}, { agora: new Date('x') }, { errosSeguidos: 'muitos' }]) expect(reacaoAoMomento(m)).toBe('');
        const dito = falaDeConversa('anoNovo', { tom: 'criador', sorteio: 0 });
        expect(reacaoAoMomento(momentos.anoNovo, { tom: 'criador', recentes: [dito] })).toBe('');
    });
});

describe('dataEspecial', () => {
    it.each([
        [[2027, 0, 1], 'anoNovo'], [[2026, 11, 24], 'natal'], [[2026, 11, 25], 'natal'], [[2026, 9, 31], 'halloween'],
        [[2026, 10, 13], 'sexta13'], [[2027, 0, 8], 'sexta'], [[2027, 0, 2], null], [[2026, 11, 31], null], [[2027, 0, 13], null],
    ])('%j -> %s', (d, r) => expect(dataEspecial(new Date(...d, 12))).toBe(r));
    it('data inválida', () => { for (const d of [null, 'hoje', new Date('x')]) expect(dataEspecial(d)).toBeNull(); });
});

describe('falaDeConversa', () => {
    it.each(TIPOS_DE_CONVERSA)('%s: sempre responde, sem repetir enquanto há outra', (tipo) => {
        for (const [tom, persona] of VOZES) {
            const o = { tom, persona, sorteio: 0 };
            const ditas = drenar((recentes) => falaDeConversa(tipo, { ...o, recentes }));
            expect(ditas.length).toBeGreaterThan(0);
            expect(falaDeConversa(tipo, { ...o, recentes: ditas })).toBeTruthy();
            ditas.forEach(f => {
                expect(f).not.toMatch(/[{}]|undefined/);
                if (tom === 'jogador' || tom === 'perigo') expect(f).not.toMatch(TRATA);
            });
        }
    });
    it('cuidado é sempre a mesma, em qualquer tom, mesmo já dita', () => {
        for (const [tom, persona] of VOZES) expect(falaDeConversa('cuidado', { tom, persona, recentes: [FALA_CUIDADO], momento: momentos.natal })).toBe(FALA_CUIDADO);
        expect(FALA_CUIDADO).toContain('188');
    });
    it('oi na data/madrugada tem fala própria uma vez; perigo não', () => {
        const momento = { agora: new Date(2027, 0, 1, 3), periodo: 'madrugada' };
        const o = { tom: 'criador', sorteio: 0, momento };
        const a = falaDeConversa('oi', o);
        expect(a).toContain('Feliz ano novo');
        const b = falaDeConversa('oi', { ...o, recentes: [a] });
        expect(b).toMatch(/hora|acordado/i);
        expect(falaDeConversa('oi', { ...o, tom: 'perigo' })).toContain('Vida baixa');
    });
});
