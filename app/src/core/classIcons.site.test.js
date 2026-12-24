import { describe, it, expect } from 'vitest';
import { iconeUrlPadraoDaClasse, MOLDURAS_DO_SITE } from './classIcons';
import { CLASSES_REGULARES_BASE, CLASSES_EXTRA_BASE, classeDaFicha } from './classesFicha';
import fs from 'fs';
import path from 'path';

const PUBLIC = path.resolve(__dirname, '../../public');

describe('🖼️ ícones das classes que vêm com o site', () => {
    it('as 16 classes com ícone apontam para um arquivo que existe em app/public', () => {
        const ids = [...CLASSES_REGULARES_BASE, ...CLASSES_EXTRA_BASE].map(c => c.id).filter(id => id !== 'desconhecido');
        expect(ids).toHaveLength(16);
        ids.forEach(id => {
            const url = iconeUrlPadraoDaClasse(id);
            expect(url).toBe(`/classes/${id}.webp`);
            expect(fs.existsSync(path.join(PUBLIC, url))).toBe(true);
        });
    });
    it('aceita o nome com espaço/maiúscula e não inventa ícone para "?" nem classe nova', () => {
        expect(iconeUrlPadraoDaClasse('Alter Ego')).toBe('/classes/alterego.webp');
        expect(iconeUrlPadraoDaClasse('desconhecido')).toBe('');
        expect(iconeUrlPadraoDaClasse('Ninja')).toBe('');
        expect(iconeUrlPadraoDaClasse('')).toBe('');
    });
    it('as listas base já trazem o ícone do site', () => {
        expect(CLASSES_REGULARES_BASE.find(c => c.id === 'saber').iconeUrl).toBe('/classes/saber.webp');
        expect(CLASSES_EXTRA_BASE.find(c => c.id === 'desconhecido').iconeUrl).toBe('');
    });
    it('as molduras prontas existem em app/public', () => {
        expect(MOLDURAS_DO_SITE.length).toBeGreaterThan(0);
        MOLDURAS_DO_SITE.forEach(m => expect(fs.existsSync(path.join(PUBLIC, m.url))).toBe(true));
    });
});

describe('classeDaFicha com o ícone do site', () => {
    it('sem edição no Compêndio: a classe padrão com o ícone do site', () => {
        expect(classeDaFicha({ bio: { classe: 'caster' } }, {}).iconeUrl).toBe('/classes/caster.webp');
    });
    it('classe editada no Compêndio SEM ícone próprio (iconeUrl vazio) mantém o ícone do site e as mudanças da mesa', () => {
        const c = classeDaFicha({ bio: { classe: 'caster' } }, { caster: { nome: 'Caster', titulo: 'Novo título', iconeUrl: '' } });
        expect(c.iconeUrl).toBe('/classes/caster.webp');
        expect(c.titulo).toBe('Novo título');
        expect(c.cor).toBe('#cc00ff');
    });
    it('ícone próprio do Mestre vence o do site', () => {
        expect(classeDaFicha({ bio: { classe: 'caster' } }, { caster: { nome: 'Caster', iconeUrl: 'data:image/png;base64,AAA' } }).iconeUrl).toBe('data:image/png;base64,AAA');
    });
    it('classe criada no Compêndio (sem base) segue igual', () => {
        const c = classeDaFicha({ bio: { classe: 'Ninja' } }, { ninja: { nome: 'Ninja', iconeUrl: 'n.png' } });
        expect(c).toEqual({ nome: 'Ninja', iconeUrl: 'n.png' });
    });
});

describe('classeDaFicha acha a edição do Compêndio pela chave', () => {
    it('classe padrão renomeada pelo Mestre: a ficha (bio.classe = id) continua achando a edição e o ícone próprio', () => {
        const c = classeDaFicha({ bio: { classe: 'saber' } }, { saber: { nome: 'Espadachim', iconeUrl: 'meu.png' } });
        expect(c.nome).toBe('Espadachim');
        expect(c.iconeUrl).toBe('meu.png');
    });
    it('edição apagada (deletado) não vale: fica a classe padrão', () => {
        expect(classeDaFicha({ bio: { classe: 'saber' } }, { saber: { nome: 'Saber', deletado: true } }).iconeUrl).toBe('/classes/saber.webp');
    });
});
