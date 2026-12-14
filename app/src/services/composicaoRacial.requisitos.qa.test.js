import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('./firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(), salvarCamposPersonagem: vi.fn(() => Promise.resolve(true)), enviarParaFeed: vi.fn(), salvarCenarioCompleto: vi.fn(),
}));
import { desligarHabilidadesBloqueadas } from './composicaoRacial';

const cenario = { racas: [{ id: 'saiyajin', nome: 'Saiyajin' }] };
const lig = (id) => ({ tipo: 'ligado', ref: { tipo: 'poder', id } });
const racial = (extra = {}) => ({ id: 7, nome: 'Habilidade Racial', categoria: 'habilidadeRaca', racasAcesso: ['saiyajin'], ativa: true, bloqueio: { ativo: true, requisito: 'x' }, ...extra });
const ficha = (poderes, extra = {}) => ({ bio: { raca: 'Saiyajin', racaId: 'saiyajin' }, poderes, ...extra });

beforeEach(() => vi.clearAllMocks());

describe.each(['eu', 'outro'])('desligarHabilidadesBloqueadas (%s) com cascata de requisitos', (tipo) => {
    it('desliga a racial bloqueada e as dependentes, devolvendo todas nos caminhos', () => {
        const f = ficha([
            racial(),
            { id: 8, nome: 'Filha', ativa: true, requisitos: [lig('7')] },
            { id: 9, nome: 'Neta', ativa: true, requisitos: [lig('8')] },
            { id: 10, nome: 'Independente', ativa: true },
        ]);
        const caminhos = desligarHabilidadesBloqueadas(f, cenario, { tipo, nome: 'Heroi' });
        expect(f.poderes.map(p => p.ativa)).toEqual([false, false, false, true]);
        expect(caminhos.map(c => String(c.poderId)).sort()).toEqual(['7', '8', '9']);
        expect(caminhos.every(c => c.campo === 'ativa')).toBe(true);
        expect(new Set(caminhos.map(c => String(c.poderId))).size).toBe(caminhos.length);
    });
    it('sem bloqueio: nada muda, caminhos vazios, dependente continua ligada', () => {
        const f = ficha([racial({ bloqueio: { ativo: false } }), { id: 8, nome: 'Filha', ativa: true, requisitos: [lig('7')] }]);
        expect(desligarHabilidadesBloqueadas(f, cenario, { tipo })).toEqual([]);
        expect(f.poderes.map(p => p.ativa)).toEqual([true, true]);
    });
    it('dependente que ja estava desligada nao entra nos caminhos', () => {
        const f = ficha([racial(), { id: 8, nome: 'Filha', ativa: false, requisitos: [lig('7')] }]);
        const caminhos = desligarHabilidadesBloqueadas(f, cenario, { tipo });
        expect(caminhos.map(c => String(c.poderId))).toEqual(['7']);
    });
    it('dependente liberada pelo Mestre continua ligada', () => {
        const f = ficha([racial(), { id: 8, nome: 'Filha', ativa: true, requisitosLiberados: true, requisitos: [lig('7')] }]);
        const caminhos = desligarHabilidadesBloqueadas(f, cenario, { tipo });
        expect(f.poderes[1].ativa).toBe(true);
        expect(caminhos.map(c => String(c.poderId))).toEqual(['7']);
    });
    it('tecnica que dependia tambem desequipa', () => {
        const f = ficha([racial()], { ataquesElementais: [{ id: 't', nome: 'Tec', equipado: true, requisitos: [lig('7')] }] });
        desligarHabilidadesBloqueadas(f, cenario, { tipo });
        expect(f.ataquesElementais[0].equipado).toBe(false);
    });
    it('ficha sem poderes', () => {
        expect(desligarHabilidadesBloqueadas({}, cenario, { tipo })).toEqual([]);
        expect(desligarHabilidadesBloqueadas(null, cenario, { tipo })).toEqual([]);
    });
});
