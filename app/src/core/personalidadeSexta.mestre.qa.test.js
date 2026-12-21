import { describe, it, expect } from 'vitest';
import { tomDaSexta, fraseDoAviso, climaDaConversa, ehCriador } from './personalidadeSexta';
import { avisosNovos } from './avisosSexta';

describe('tom mestre', () => {
    it('Mestre comum = mestre; jogador = jogador; criador vence; perigo vence tudo', () => {
        expect(tomDaSexta({ meuNome: 'Zé', isMestre: true })).toBe('mestre');
        expect(tomDaSexta({ meuNome: 'Zé' })).toBe('jogador');
        expect(tomDaSexta({ meuNome: 'Natsu', isMestre: true })).toBe('criador');
        expect(tomDaSexta({ meuNome: 'Zé', isMestre: true, vidaPct: 10 })).toBe('perigo');
        expect(tomDaSexta({ meuNome: 'Zé', isMestre: true, vidaPct: 80 })).toBe('mestre');
        expect(tomDaSexta()).toBe('jogador');
        expect(ehCriador('Natsu Dragneel')).toBe(false);
    });
    it('frases do tom mestre existem e citam o Mestre', () => {
        ['combate', 'vida', 'vez', 'proximo'].forEach((tipo) => {
            expect(fraseDoAviso(tipo, 'mestre', { pct: 20, sorteio: 0 })).toContain('Mestre');
        });
        expect(fraseDoAviso('vida', 'mestre', { pct: 0, sorteio: 0 })).toContain('zerada');
        expect(fraseDoAviso('vida', 'mestre', { pct: 40, sorteio: 0.99 })).toContain('40%');
        expect(fraseDoAviso('combate', 'mestre', { sorteio: 0 })).toContain('Mestre');
    });
    it('climaDaConversa descreve parceira do Mestre', () => {
        const c = climaDaConversa({ meuNome: 'Zé', isMestre: true });
        expect(JSON.stringify(c)).toContain('parceira do Mestre');
    });
});

describe('avisosNovos com isMestre', () => {
    const antes = { meuNome: 'Zé', emCombate: false, vida: { atual: 100, pct: 100 } };
    const agora = { meuNome: 'Zé', emCombate: true, vida: { atual: 100, pct: 100 } };
    it('combate usa tom mestre quando isMestre', () => {
        const a = avisosNovos(antes, agora, { isMestre: true, sorteio: () => 0 });
        expect(a).toHaveLength(1);
        expect(a[0].tom).toBe('mestre');
        expect(a[0].texto).toContain('Mestre');
    });
    it('sem isMestre usa jogador', () => {
        expect(avisosNovos(antes, agora, { sorteio: () => 0 })[0].tom).toBe('jogador');
    });
    it('vida baixa vira perigo mesmo sendo Mestre', () => {
        const a = avisosNovos({ ...antes, vida: { atual: 100, pct: 100 } }, { ...agora, emCombate: false, vida: { atual: 20, pct: 20 } }, { isMestre: true, sorteio: () => 0 });
        expect(a.every(x => x.tom === 'perigo')).toBe(true);
        expect(a.length).toBeGreaterThan(0);
    });
});
