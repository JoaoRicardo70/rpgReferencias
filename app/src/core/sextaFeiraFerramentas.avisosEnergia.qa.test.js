import { describe, it, expect } from 'vitest';
import { executarFerramenta } from './sextaFeiraFerramentas';

// QA - feed_recente da Sexta não entrega a vantagem de energia a um jogador.
const aviso = 'Vantagem de energia: Aura contra Mana (+25%)';
const feed = [
    { tipo: 'sistema', nome: 'SISTEMA', texto: 'Goblin sofreu o golpe', textoMestre: 'Goblin: 1250 (−25% Vantagem de energia: Aura contra Mana)', avisosEnergia: [{ texto: aviso }] },
    { tipo: 'dano', nome: 'Heroi', alvoNome: 'Goblin', dano: 1000, danoAplicado: 1250, textoReducao: aviso, avisosEnergia: { 0: { texto: aviso, oculta: true } } },
];
const chamar = async (isMestre) => {
    const estado = { meuNome: 'Aliado', isMestre, feedCombate: feed, minhaFicha: {}, personagens: {} };
    return JSON.stringify(await executarFerramenta('feed_recente', {}, estado));
};

describe('feed_recente e energia', () => {
    it('jogador não recebe o aviso nem a conta', async () => {
        const t = await chamar(false);
        expect(t).toContain('Goblin sofreu o golpe');
        expect(t).toContain('dano: 1000');
        expect(t).not.toMatch(/energia|aura|mana|1250|25%/i);
    });
    it('Mestre recebe a conta', async () => {
        expect(await chamar(true)).toContain('Vantagem de energia: Aura contra Mana');
    });
});
