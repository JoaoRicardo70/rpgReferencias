import { describe, it, expect } from 'vitest';
import {
    decidirMira, nomeDoAlvoMirado,
    MIRA_NADA, MIRA_MIRAR, MIRA_SOLTAR, MIRA_MIRAR_FANTASMA, MIRA_SOLTAR_FANTASMA, MIRA_BLOQUEADA,
} from './miraNoMapa';

const jogador = (iniciativa = 0) => ({ iniciativa });
const npc = () => ({ isNPC: true });

describe('decidirMira', () => {
    it('mira em quem foi clicado (id pj:)', () => {
        expect(decidirMira({ nome: 'Goblin', fichaAlvo: npc(), fichaAtor: jogador() })).toEqual({ acao: MIRA_MIRAR, id: 'pj:Goblin' });
    });
    it('clicar de novo no mirado solta', () => {
        expect(decidirMira({ nome: 'Goblin', alvoAtual: 'pj:Goblin', fichaAlvo: npc() }).acao).toBe(MIRA_SOLTAR);
    });
    it('nunca mira em si mesmo nem no NPC que está atuando', () => {
        expect(decidirMira({ nome: 'Alice', proprios: ['Alice'] }).acao).toBe(MIRA_NADA);
        expect(decidirMira({ nome: 'Orc', proprios: ['Mestre', 'Orc'] }).acao).toBe(MIRA_NADA);
        expect(decidirMira({ nome: '' }).acao).toBe(MIRA_NADA);
        expect(decidirMira().acao).toBe(MIRA_NADA);
    });
    it('regra de PvP: jogador fora do combate não mira outro jogador (com o motivo)', () => {
        const d = decidirMira({ nome: 'Bruno', fichaAlvo: jogador(0), fichaAtor: jogador(0) });
        expect(d.acao).toBe(MIRA_BLOQUEADA);
        expect(d.motivo).toMatch(/combate/);
    });
    it('PvP liberado em combate e para o Mestre', () => {
        expect(decidirMira({ nome: 'Bruno', fichaAlvo: jogador(12), fichaAtor: jogador(8) }).acao).toBe(MIRA_MIRAR);
        expect(decidirMira({ nome: 'Bruno', fichaAlvo: jogador(0), fichaAtor: jogador(0), atorEhMestre: true }).acao).toBe(MIRA_MIRAR);
    });
    it('soltar não passa pela regra de PvP (dá sempre para soltar)', () => {
        expect(decidirMira({ nome: 'Bruno', alvoAtual: 'pj:Bruno', fichaAlvo: jogador(0), fichaAtor: jogador(0) }).acao).toBe(MIRA_SOLTAR);
    });
    it('figura falsa: mira/solta como fantasma e segue a regra de quem ela imita', () => {
        expect(decidirMira({ nome: 'clone', fantasma: true, fichaAlvo: npc() })).toEqual({ acao: MIRA_MIRAR_FANTASMA, id: 'clone' });
        expect(decidirMira({ nome: 'clone', fantasma: true, miradoFantasma: 'clone' }).acao).toBe(MIRA_SOLTAR_FANTASMA);
        expect(decidirMira({ nome: 'clone', fantasma: true, fichaAlvo: jogador(0), fichaAtor: jogador(0) }).acao).toBe(MIRA_BLOQUEADA);
    });
});

describe('nomeDoAlvoMirado', () => {
    it('lê o alvoSelecionado pj: ou a figura falsa mirada', () => {
        expect(nomeDoAlvoMirado('pj:Bruno', null)).toBe('Bruno');
        expect(nomeDoAlvoMirado(null, 'clone')).toBe('clone');
        expect(nomeDoAlvoMirado('pj:Bruno', 'clone')).toBe('Bruno');
    });
    it('sem alvo ou id estranho: null', () => {
        expect(nomeDoAlvoMirado(null, null)).toBeNull();
        expect(nomeDoAlvoMirado('pj:', '')).toBeNull();
        expect(nomeDoAlvoMirado('x:Bruno', undefined)).toBeNull();
    });
});
