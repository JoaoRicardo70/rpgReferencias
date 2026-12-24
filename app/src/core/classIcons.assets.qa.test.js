import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import { iconeUrlPadraoDaClasse, getClassIconById, MOLDURAS_DO_SITE } from './classIcons';
import { classeDaFicha, CLASSES_REGULARES_BASE, CLASSES_EXTRA_BASE } from './classesFicha';

const PUBLIC = path.resolve(__dirname, '../../public');

// Lê o cabeçalho RIFF/WEBP sem decodificar: VP8X (flag 0x10) ou VP8L (bit alpha_is_used).
function lerWebp(arquivo) {
    const b = fs.readFileSync(arquivo);
    expect(b.toString('ascii', 0, 4)).toBe('RIFF');
    expect(b.toString('ascii', 8, 12)).toBe('WEBP');
    expect(b.readUInt32LE(4) + 8).toBe(b.length);
    const chunk = b.toString('ascii', 12, 16);
    if (chunk === 'VP8X') return { alpha: (b[20] & 0x10) !== 0, w: b.readUIntLE(24, 3) + 1, h: b.readUIntLE(27, 3) + 1 };
    if (chunk === 'VP8L') {
        const v = b.readUInt32LE(21);
        return { alpha: ((v >>> 28) & 1) === 1, w: (v & 0x3fff) + 1, h: ((v >>> 14) & 0x3fff) + 1 };
    }
    return { alpha: false, chunk };
}

describe('arquivos WEBP do site', () => {
    const icones = fs.readdirSync(path.join(PUBLIC, 'classes'));
    const molduras = fs.readdirSync(path.join(PUBLIC, 'molduras'));

    it('há exatamente 16 ícones e nenhum arquivo órfão', () => {
        const ids = [...CLASSES_REGULARES_BASE, ...CLASSES_EXTRA_BASE].map(c => c.id).filter(i => i !== 'desconhecido');
        expect(icones.sort()).toEqual(ids.map(i => `${i}.webp`).sort());
        expect(molduras.sort()).toEqual(MOLDURAS_DO_SITE.map(m => path.basename(m.url)).sort());
    });

    it.each(icones)('ícone %s é WEBP quadrado com alfa', (f) => {
        const info = lerWebp(path.join(PUBLIC, 'classes', f));
        expect(info.alpha).toBe(true);
        expect(info.w).toBe(info.h);
    });

    it.each(molduras)('moldura %s é WEBP 600x1024 com alfa', (f) => {
        expect(lerWebp(path.join(PUBLIC, 'molduras', f))).toMatchObject({ alpha: true, w: 600, h: 1024 });
    });
});

describe('iconeUrlPadraoDaClasse: casos de borda', () => {
    it.each([null, undefined, 0, false, '', '   ', '?', '!!!', 'desconhecido', 'sabers', 'constructor', '__proto__', {}, []])('%j -> vazio', (v) => {
        expect(iconeUrlPadraoDaClasse(v)).toBe('');
    });
    it.each([['SABER', 'saber'], ['  saber  ', 'saber'], ['Moon Cancer', 'mooncancer'], ['alter-ego', 'alterego'], ['../saber', 'saber']])('%j -> %s', (v, id) => {
        expect(iconeUrlPadraoDaClasse(v)).toBe(`/classes/${id}.webp`);
    });
    it('não muda o símbolo emoji de reserva', () => {
        expect(getClassIconById('saber')).toBe('⚔️');
        expect(getClassIconById('ninja')).toBe('');
    });
});

describe('classeDaFicha: merge base + override', () => {
    const f = (classe, classes) => ({ bio: { classe }, ...(classes ? { compendioOverrides: { classes } } : {}) });

    it('override parcial por chave (sem nome) é mesclado sobre a base', () => {
        expect(classeDaFicha(f('saber'), { saber: { habilidadeGrand: 'X' } })).toMatchObject({ id: 'saber', nome: 'Saber', cor: '#0088ff', habilidadeGrand: 'X', iconeUrl: '/classes/saber.webp' });
    });
    it('o da ficha vence o global na mesma chave e, sem ícone próprio, volta ao do site', () => {
        const r = classeDaFicha(f('saber', { saber: { nome: 'Saber', iconeUrl: '' } }), { saber: { nome: 'Saber', iconeUrl: 'g.png' } });
        expect(r.iconeUrl).toBe('/classes/saber.webp');
    });
    it('override global deletado + override da ficha válido: vale o da ficha', () => {
        expect(classeDaFicha(f('saber', { saber: { iconeUrl: 'm.png' } }), { saber: { deletado: true } }).iconeUrl).toBe('m.png');
    });
    it('não altera as listas base nem o override', () => {
        const glob = { saber: { nome: 'Outro', iconeUrl: '' } };
        classeDaFicha(f('saber'), glob);
        expect(glob.saber).toEqual({ nome: 'Outro', iconeUrl: '' });
        expect(CLASSES_REGULARES_BASE[0].nome).toBe('Saber');
    });
    it('"?" continua sem ícone, a não ser que o Mestre suba um', () => {
        expect(classeDaFicha(f('desconhecido'), {}).iconeUrl).toBe('');
        expect(classeDaFicha(f('desconhecido'), { desconhecido: { iconeUrl: 'q.png' } }).iconeUrl).toBe('q.png');
    });
});
